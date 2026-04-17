import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import {
  Building,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  CalendarDays,
  Search,
} from "lucide-react";
import { motion } from "framer-motion";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import { format } from "date-fns";
import { formatDateToIndian } from "@/utils/dateFormat";

interface MasterGroup {
  id: string;
  name: string;
}

interface Property {
  id: string;
  name: string;
  city: string;
  state: string;
  master_property_id: string | null;
}

interface AvailabilityCheck {
  property_name: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string;
  check_out_time: string;
  isAvailable: boolean;
  conflictingBookings: string[];
  availableSlotsByDate: { [date: string]: string[] };
  warning: string;
}

const PropertyAvailability: React.FC = () => {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();

  const [properties, setProperties] = useState<Property[]>([]);
  const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
  const [selectedMasterGroup, setSelectedMasterGroup] = useState<string>("all");
  const [selectedProperty, setSelectedProperty] = useState<string>("");
  const [availabilityCheck, setAvailabilityCheck] = useState<AvailabilityCheck>(
    {
      property_name: "",
      check_in_date: "",
      check_out_date: "",
      check_in_time: "14:00",
      check_out_time: "11:00",
      isAvailable: false,
      conflictingBookings: [],
      availableSlotsByDate: {},
      warning: "",
    }
  );
  const [loading, setLoading] = useState(false);
  const [hasChecked, setHasChecked] = useState(false);

  useEffect(() => {
    fetchMasterGroups();
    fetchProperties();
  }, []);

  const fetchMasterGroups = async () => {
    try {
      const { data, error } = await supabase
        .from("master_properties")
        .select("id, name")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name", { ascending: true });

      if (error) throw error;
      setMasterGroups(data || []);
    } catch (error) {
      console.error("Error fetching master groups:", error);
    }
  };

  const handleMasterGroupChange = (value: string) => {
    setSelectedMasterGroup(value);
    // Reset property selection when master group changes
    setSelectedProperty("");
    handleInputChange("property_name", "");
  };

  const filteredProperties = selectedMasterGroup === "all"
    ? properties
    : properties.filter((p) => p.master_property_id === selectedMasterGroup);

  const fetchProperties = async () => {
    try {
      // First get all active, non-deleted properties
      const { data: properties, error: propError } = await supabase
        .from("properties_admin")
        .select("id, name, city, state, master_property_id")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name", { ascending: true });

      if (propError) throw propError;

      if (!properties || properties.length === 0) {
        setProperties([]);
        return;
      }

      // Get properties that have rooms
      const { data: propertiesWithRooms, error: roomError } = await supabase
        .from("rooms")
        .select("property_id")
        .in(
          "property_id",
          properties.map((p) => p.id)
        )
        .eq("is_active", true)
        .eq("is_deleted", false);

      if (roomError) throw roomError;

      // Filter out properties that have rooms
      const propertyIdsWithRooms = new Set(
        propertiesWithRooms?.map((r) => r.property_id) || []
      );
      const propertiesWithoutRooms = properties.filter(
        (property) => !propertyIdsWithRooms.has(property.id)
      );

      setProperties(propertiesWithoutRooms);
    } catch (error) {
      console.error("Error fetching properties:", error);
      toast({
        title: "Error",
        description: "Failed to fetch properties",
        variant: "destructive",
      });
    }
  };

  const checkAvailability = async () => {
    if (!availabilityCheck.property_name || !availabilityCheck.check_in_date) {
      toast({
        title: "Missing Information",
        description: "Please select property and check-in date",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    setHasChecked(false);

    try {
      let warnings: string[] = [];
      let conflictingBookings: string[] = [];

      // Validate dates and times
      if (availabilityCheck.check_out_date && availabilityCheck.check_in_date) {
        const checkInDate = new Date(availabilityCheck.check_in_date);
        const checkOutDate = new Date(availabilityCheck.check_out_date);
        if (checkOutDate < checkInDate) {
          warnings.push("Check-out date must be after check-in date.");
        }

        // Check if same date and check-out time is before check-in time
        if (
          availabilityCheck.check_in_date === availabilityCheck.check_out_date
        ) {
          const checkInTime = availabilityCheck.check_in_time || "14:00";
          const checkOutTime = availabilityCheck.check_out_time || "11:00";

          // Convert times to minutes for comparison
          const [inHour, inMin] = checkInTime.split(":").map(Number);
          const [outHour, outMin] = checkOutTime.split(":").map(Number);
          const checkInMinutes = inHour * 60 + inMin;
          const checkOutMinutes = outHour * 60 + outMin;

          if (checkOutMinutes <= checkInMinutes) {
            warnings.push(
              "Check-out time must be after check-in time when booking for the same date. " +
              "If you want to check out the next day at this time, please select tomorrow's date as check-out date."
            );
          }
        }
      }

      // Check for existing bookings
      const { data: existingBookings } = await supabase
        .from("property_bookings")
        .select("check_in_date, check_out_date, check_in_time, check_out_time")
        .eq("property_name", availabilityCheck.property_name)
        .in("status", ["booked", "checked_in", "checked_out"]);

      if (existingBookings && existingBookings.length > 0) {
        const formatDate = (date: string) => formatDateToIndian(date);
        const formatTime = (time: string) => {
          const [hours, minutes] = time.split(":");
          const hour = parseInt(hours);
          const ampm = hour >= 12 ? "PM" : "AM";
          const displayHour = hour % 12 || 12;
          return `${displayHour}:${minutes} ${ampm}`;
        };

        // Create datetime objects for the new booking
        const newCheckIn = new Date(
          `${availabilityCheck.check_in_date}T${availabilityCheck.check_in_time || "00:00"
          }`
        );

        // Handle check-out time logic
        let newCheckOut;
        if (
          availabilityCheck.check_out_date &&
          availabilityCheck.check_out_date !== availabilityCheck.check_in_date
        ) {
          newCheckOut = new Date(
            `${availabilityCheck.check_out_date}T${availabilityCheck.check_out_time || "23:59"
            }`
          );
        } else {
          const checkOutTime = availabilityCheck.check_out_time || "23:59";
          const checkInTime = availabilityCheck.check_in_time || "00:00";

          if (checkOutTime <= checkInTime) {
            const nextDay = new Date(availabilityCheck.check_in_date);
            nextDay.setDate(nextDay.getDate() + 1);
            newCheckOut = new Date(
              `${nextDay.toISOString().split("T")[0]}T${checkOutTime}`
            );
          } else {
            newCheckOut = new Date(
              `${availabilityCheck.check_in_date}T${checkOutTime}`
            );
          }
        }

        for (const booking of existingBookings) {
          const existingCheckIn = new Date(
            `${booking.check_in_date}T${booking.check_in_time || "00:00"}`
          );

          let existingCheckOut;
          if (
            booking.check_out_date &&
            booking.check_out_date !== booking.check_in_date
          ) {
            existingCheckOut = new Date(
              `${booking.check_out_date}T${booking.check_out_time || "23:59"}`
            );
          } else {
            const checkOutTime = booking.check_out_time || "23:59";
            const checkInTime = booking.check_in_time || "00:00";

            if (checkOutTime <= checkInTime) {
              const nextDay = new Date(booking.check_in_date);
              nextDay.setDate(nextDay.getDate() + 1);
              existingCheckOut = new Date(
                `${nextDay.toISOString().split("T")[0]}T${checkOutTime}`
              );
            } else {
              existingCheckOut = new Date(
                `${booking.check_in_date}T${checkOutTime}`
              );
            }
          }

          const hasOverlap =
            newCheckIn < existingCheckOut && existingCheckIn < newCheckOut;
          const exactEndTime =
            newCheckIn.getTime() === existingCheckOut.getTime();
          const finalHasOverlap = hasOverlap && !exactEndTime;

          if (finalHasOverlap) {
            const conflictDate = formatDate(booking.check_in_date);
            const conflictStartTime = formatTime(
              booking.check_in_time || "00:00"
            );
            const conflictEndTime =
              booking.check_out_date &&
                booking.check_out_date !== booking.check_in_date
                ? `${formatDate(booking.check_out_date)} ${formatTime(
                  booking.check_out_time || "23:59"
                )}`
                : formatTime(booking.check_out_time || "23:59");

            conflictingBookings.push(
              `${conflictDate} from ${conflictStartTime} to ${conflictEndTime}`
            );
          }
        }

        if (conflictingBookings.length > 0) {
          warnings.push(
            `This property is already booked on:\n${conflictingBookings
              .map((booking) => `• ${booking}`)
              .join("\n")}`
          );
        }
      }

      const isAvailable =
        warnings.length === 0 ||
        !warnings.some((w) => w.includes("already booked"));

      // Calculate available time slots for all dates in range
      const availableSlotsByDate = calculateAvailableSlotsForRange(
        existingBookings || [],
        availabilityCheck.check_in_date,
        availabilityCheck.check_out_date
      );

      setAvailabilityCheck((prev) => ({
        ...prev,
        isAvailable,
        conflictingBookings,
        availableSlotsByDate,
        warning: warnings.join(" "),
      }));

      setHasChecked(true);
    } catch (error) {
      console.error("Error checking availability:", error);
      toast({
        title: "Error",
        description: "Failed to check availability",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const calculateAvailableSlotsForRange = (
    bookings: any[],
    startDate: string,
    endDate?: string
  ) => {
    const result: { [date: string]: string[] } = {};

    // Get all dates in range
    const dates = [];
    const start = new Date(startDate);
    const end = endDate ? new Date(endDate) : new Date(startDate);

    for (
      let date = new Date(start);
      date <= end;
      date.setDate(date.getDate() + 1)
    ) {
      dates.push(date.toISOString().split("T")[0]);
    }

    // Calculate slots for each date
    dates.forEach((date) => {
      result[date] = calculateAvailableSlots(bookings, date);
    });

    return result;
  };

  const calculateAvailableSlots = (bookings: any[], date: string) => {
    if (!bookings.length) {
      return ["Available all day (00:00 - 23:59)"];
    }

    const slots: string[] = [];
    const checkDate = new Date(date);

    // Get all bookings that affect this specific date
    const dayBookings = bookings.filter((booking) => {
      const bookingStart = new Date(booking.check_in_date);
      const bookingEnd = new Date(
        booking.check_out_date || booking.check_in_date
      );

      // Check if the date falls within the booking period
      return checkDate >= bookingStart && checkDate <= bookingEnd;
    });

    if (!dayBookings.length) {
      return ["Available all day (00:00 - 23:59)"];
    }

    // Create time blocks for this specific date
    const timeBlocks: { start: string; end: string; isBooked: boolean }[] = [];

    for (const booking of dayBookings) {
      const bookingStartDate = new Date(booking.check_in_date);
      const bookingEndDate = new Date(
        booking.check_out_date || booking.check_in_date
      );

      // Determine the actual start and end times for this specific date
      let startTime: string;
      let endTime: string;

      if (bookingStartDate.getTime() === checkDate.getTime()) {
        // Booking starts on this date
        startTime = booking.check_in_time || "00:00";
      } else {
        // Booking started on a previous date, so it's occupied from midnight
        startTime = "00:00";
      }

      if (bookingEndDate.getTime() === checkDate.getTime()) {
        // Booking ends on this date
        endTime = booking.check_out_time || "23:59";
      } else {
        // Booking ends on a future date, so it's occupied until midnight
        endTime = "23:59";
      }

      timeBlocks.push({
        start: startTime,
        end: endTime,
        isBooked: true,
      });
    }

    // Sort time blocks by start time
    timeBlocks.sort((a, b) => a.start.localeCompare(b.start));

    // Merge overlapping time blocks
    const mergedBlocks: { start: string; end: string; isBooked: boolean }[] =
      [];
    for (const block of timeBlocks) {
      if (mergedBlocks.length === 0) {
        mergedBlocks.push(block);
      } else {
        const lastBlock = mergedBlocks[mergedBlocks.length - 1];
        if (block.start <= lastBlock.end) {
          // Overlapping or adjacent blocks - merge them
          lastBlock.end = block.end > lastBlock.end ? block.end : lastBlock.end;
        } else {
          mergedBlocks.push(block);
        }
      }
    }

    // Find available slots between booked blocks
    let currentTime = "00:00";

    for (const block of mergedBlocks) {
      // Check if there's a gap before this booking
      if (currentTime < block.start) {
        slots.push(`${formatTime(currentTime)} - ${formatTime(block.start)}`);
      }

      // Update current time to end of this booking
      currentTime = block.end;
    }

    // Check if there's time available after the last booking
    if (currentTime < "23:59") {
      slots.push(`${formatTime(currentTime)} - ${formatTime("23:59")}`);
    }

    return slots.length ? slots : ["No available time slots"];
  };

  const handleInputChange = (field: keyof AvailabilityCheck, value: string) => {
    setAvailabilityCheck((prev) => ({
      ...prev,
      [field]: value,
      warning: "",
      isAvailable: false,
      conflictingBookings: [],
      availableSlotsByDate: {},
    }));
    setHasChecked(false);
  };

  const formatTime = (timeString?: string) => {
    if (!timeString) return "N/A";
    try {
      const timeParts = timeString.split(":");
      const hours = parseInt(timeParts[0]);
      const minutes = timeParts[1];
      const ampm = hours >= 12 ? "PM" : "AM";
      const displayHours = hours % 12 || 12;
      return `${displayHours}:${minutes} ${ampm}`;
    } catch {
      return timeString;
    }
  };

  return (
    <PermissionGuard module="Properties" action="view">
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-slate-100">
        <div className="w-full px-3 sm:px-4 md:px-6 lg:px-8 py-4 sm:py-6">
          <div className="mx-auto">
            {/* Elegant Page Header */}
            <div className="relative overflow-hidden rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-4 sm:p-6 lg:p-8 text-white ring-1 ring-[#81928d]/30">
              {/* Decorative gradients */}
              <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
              <div className="absolute -top-10 -right-10 w-20 h-20 sm:w-40 sm:h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
              <div className="absolute -bottom-10 -left-10 w-16 h-16 sm:w-32 sm:h-32 bg-amber-500/10 rounded-full blur-3xl" />

              <div className="relative z-10">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
                  <div className="flex-1">
                    <h1
                      className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-bold mb-1 sm:mb-2 text-white leading-tight"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      Property{" "}
                      <span className="text-[#81928d]">Availability</span>
                    </h1>
                    <p className="text-slate-300 text-xs sm:text-sm md:text-base">
                      Check property availability for specific dates and times
                    </p>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3">
                    <div className="px-3 py-1.5 sm:px-4 sm:py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg sm:rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                      <div className="flex items-center gap-1.5 sm:gap-2 text-white">
                        <Search className="w-4 h-4 sm:w-5 sm:h-5 text-[#81928d]" />
                        <span className="text-xs sm:text-sm text-slate-300 hidden sm:inline">
                          Availability Check
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Availability Check Form */}
            <Card className="border-[#81928d]/20 bg-white shadow-sm ring-1 ring-[#81928d]/10 rounded-xl sm:rounded-2xl">
              <CardHeader className="pb-3 sm:pb-4 p-4 sm:p-6">
                <CardTitle className="flex items-center gap-2 sm:gap-3 text-base sm:text-lg font-semibold">
                  <div className="p-1.5 sm:p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                    <Search className="h-4 w-4 sm:h-5 sm:w-5 text-[#1e2a23]" />
                  </div>
                  <span
                    className="text-[#1e2a23]"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Check Availability
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 sm:space-y-6 p-4 sm:p-6">
                {/* Master Group Selection */}
                <div className="space-y-2">
                  <label className="text-xs sm:text-sm font-medium text-slate-700">
                    Master Group
                  </label>
                  <Select
                    value={selectedMasterGroup}
                    onValueChange={handleMasterGroupChange}
                  >
                    <SelectTrigger className="w-full h-10 sm:h-12 rounded-lg sm:rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white text-sm sm:text-base">
                      <SelectValue placeholder="Select a master group" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Master Groups</SelectItem>
                      {masterGroups.map((group) => (
                        <SelectItem key={group.id} value={group.id}>
                          {group.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Property Selection */}
                <div className="space-y-2">
                  <label className="text-xs sm:text-sm font-medium text-slate-700">
                    Property *
                  </label>
                  <Select
                    value={availabilityCheck.property_name}
                    onValueChange={(value) =>
                      handleInputChange("property_name", value)
                    }
                  >
                    <SelectTrigger className="w-full h-10 sm:h-12 rounded-lg sm:rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white text-sm sm:text-base">
                      <SelectValue placeholder="Choose a property" />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredProperties.map((property) => (
                        <SelectItem key={property.id} value={property.name}>
                          <div className="flex items-center gap-2">
                            <Building className="w-3 h-3 sm:w-4 sm:h-4" />
                            <span className="text-sm">{property.name}</span>
                            <span className="text-gray-500 text-xs hidden sm:inline">
                              - {property.city}, {property.state}
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Date and Time Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-700 flex items-center gap-1.5 sm:gap-2">
                      <Calendar className="w-3 h-3 sm:w-4 sm:h-4 text-slate-600" />
                      Check-in Date *
                    </label>
                    <Input
                      type="date"
                      value={availabilityCheck.check_in_date}
                      onChange={(e) =>
                        handleInputChange("check_in_date", e.target.value)
                      }
                      className="h-10 sm:h-12 rounded-lg sm:rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white transition-all duration-200 text-sm sm:text-base"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-700 flex items-center gap-1.5 sm:gap-2">
                      <Calendar className="w-3 h-3 sm:w-4 sm:h-4 text-slate-600" />
                      Check-out Date
                    </label>
                    <Input
                      type="date"
                      value={availabilityCheck.check_out_date}
                      onChange={(e) =>
                        handleInputChange("check_out_date", e.target.value)
                      }
                      min={availabilityCheck.check_in_date}
                      className="h-10 sm:h-12 rounded-lg sm:rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white transition-all duration-200 text-sm sm:text-base"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-700 flex items-center gap-1.5 sm:gap-2">
                      <Clock className="w-3 h-3 sm:w-4 sm:h-4 text-slate-600" />
                      Check-in Time
                    </label>
                    <Input
                      type="time"
                      value={availabilityCheck.check_in_time}
                      onChange={(e) =>
                        handleInputChange("check_in_time", e.target.value)
                      }
                      className="h-10 sm:h-12 rounded-lg sm:rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white transition-all duration-200 text-sm sm:text-base"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-700 flex items-center gap-1.5 sm:gap-2">
                      <Clock className="w-3 h-3 sm:w-4 sm:h-4 text-slate-600" />
                      Check-out Time
                    </label>
                    <Input
                      type="time"
                      value={availabilityCheck.check_out_time}
                      onChange={(e) =>
                        handleInputChange("check_out_time", e.target.value)
                      }
                      className="h-10 sm:h-12 rounded-lg sm:rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white transition-all duration-200 text-sm sm:text-base"
                    />
                  </div>
                </div>

                {/* Check Availability Button */}
                <Button
                  onClick={checkAvailability}
                  disabled={
                    loading ||
                    !availabilityCheck.property_name ||
                    !availabilityCheck.check_in_date
                  }
                  className="w-full h-10 sm:h-12 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-lg sm:rounded-xl font-medium text-sm sm:text-base"
                >
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span className="hidden sm:inline">Checking...</span>
                      <span className="sm:hidden">...</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Search className="w-4 h-4" />
                      <span className="hidden sm:inline">
                        Check Availability
                      </span>
                      <span className="sm:hidden">Check</span>
                    </div>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* Availability Result */}
            {hasChecked && (
              <Card className="border-[#81928d]/20 bg-white shadow-sm ring-1 ring-[#81928d]/10 rounded-xl sm:rounded-2xl">
                <CardHeader className="pb-3 sm:pb-4 p-4 sm:p-6">
                  <CardTitle className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 text-base sm:text-lg font-semibold">
                    <div className="flex items-center gap-2 sm:gap-3">
                      <div className="p-1.5 sm:p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                        {availabilityCheck.isAvailable ? (
                          <CheckCircle className="h-4 w-4 sm:h-5 sm:w-5 text-green-600" />
                        ) : (
                          <XCircle className="h-4 w-4 sm:h-5 sm:w-5 text-red-600" />
                        )}
                      </div>
                      <span
                        className="text-[#1e2a23]"
                        style={{ fontFamily: "'Cormorant Garamond', serif" }}
                      >
                        Availability Result
                      </span>
                    </div>
                    <Badge
                      variant="outline"
                      className={`font-medium text-xs sm:text-sm ${availabilityCheck.isAvailable
                          ? "bg-green-100 border-green-300 text-green-800"
                          : "bg-red-100 border-red-300 text-red-800"
                        }`}
                    >
                      {availabilityCheck.isAvailable
                        ? "Available"
                        : "Not Available"}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 sm:p-6">
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                    className="space-y-4 sm:space-y-6"
                  >
                    {/* Property and Date Summary */}
                    <div className="p-4 sm:p-6 bg-gradient-to-br from-slate-50 to-white rounded-lg sm:rounded-xl border border-[#81928d]/20">
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="space-y-2 sm:space-y-3">
                          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600">
                            <Building className="w-3 h-3 sm:w-4 sm:h-4 text-[#81928d] flex-shrink-0" />
                            <span className="font-medium text-[#1e2a23] break-words">
                              {availabilityCheck.property_name}
                            </span>
                          </div>
                          <div className="flex items-start gap-2 text-xs sm:text-sm text-slate-600">
                            <Calendar className="w-3 h-3 sm:w-4 sm:h-4 text-green-600 flex-shrink-0 mt-0.5" />
                            <span className="break-words">
                              Check-in:{" "}
                              {format(
                                new Date(availabilityCheck.check_in_date),
                                "dd MMM yyyy"
                              )}{" "}
                              at {formatTime(availabilityCheck.check_in_time)}
                            </span>
                          </div>
                          {availabilityCheck.check_out_date && (
                            <div className="flex items-start gap-2 text-xs sm:text-sm text-slate-600">
                              <Calendar className="w-3 h-3 sm:w-4 sm:h-4 text-red-600 flex-shrink-0 mt-0.5" />
                              <span className="break-words">
                                Check-out:{" "}
                                {format(
                                  new Date(availabilityCheck.check_out_date),
                                  "dd MMM yyyy"
                                )}{" "}
                                at{" "}
                                {formatTime(availabilityCheck.check_out_time)}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-center mt-4 lg:mt-0">
                          <div
                            className={`p-3 sm:p-4 rounded-full ${availabilityCheck.isAvailable
                                ? "bg-green-100"
                                : "bg-red-100"
                              }`}
                          >
                            {availabilityCheck.isAvailable ? (
                              <CheckCircle className="w-8 h-8 sm:w-12 sm:h-12 text-green-600" />
                            ) : (
                              <XCircle className="w-8 h-8 sm:w-12 sm:h-12 text-red-600" />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Availability Status */}
                    {availabilityCheck.isAvailable ? (
                      <div className="p-4 sm:p-6 bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-200 rounded-lg sm:rounded-xl">
                        <div className="flex items-start gap-2 sm:gap-3">
                          <div className="p-1.5 sm:p-2 bg-green-500 rounded-full flex-shrink-0">
                            <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                          </div>
                          <div className="flex-1">
                            <h3 className="text-base sm:text-lg font-semibold text-green-800 mb-1 sm:mb-2">
                              Property is Available!
                            </h3>
                            <p className="text-xs sm:text-sm text-green-700">
                              This property is available for the selected dates
                              and times. You can proceed with the booking.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 sm:p-6 bg-gradient-to-r from-red-50 to-orange-50 border-2 border-red-200 rounded-lg sm:rounded-xl">
                        <div className="flex items-start gap-2 sm:gap-3">
                          <div className="p-1.5 sm:p-2 bg-red-500 rounded-full flex-shrink-0">
                            <XCircle className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                          </div>
                          <div className="flex-1">
                            <h3 className="text-base sm:text-lg font-semibold text-red-800 mb-1 sm:mb-2">
                              Property is Not Available
                            </h3>
                            <p className="text-xs sm:text-sm text-red-700 mb-2 sm:mb-3">
                              This property is not available for the selected
                              dates and times due to existing bookings.
                            </p>
                            {availabilityCheck.warning && (
                              <div className="mt-2 sm:mt-3 p-2 sm:p-3 bg-white/50 rounded-lg">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle className="w-3 h-3 sm:w-4 sm:h-4 text-red-600 mt-0.5 flex-shrink-0" />
                                  <div className="text-xs sm:text-sm text-red-800 whitespace-pre-line break-words">
                                    {availabilityCheck.warning}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Available Time Slots */}
                    {Object.keys(availabilityCheck.availableSlotsByDate)
                      .length > 0 && (
                        <div className="p-4 sm:p-6 bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-lg sm:rounded-xl">
                          <div className="flex items-start gap-2 sm:gap-3">
                            <div className="p-1.5 sm:p-2 bg-blue-500 rounded-full flex-shrink-0">
                              <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                            </div>
                            <div className="flex-1">
                              <h3 className="text-base sm:text-lg font-semibold text-blue-800 mb-2 sm:mb-3">
                                Available Time Slots
                              </h3>
                              <div className="space-y-3 sm:space-y-4">
                                {Object.entries(
                                  availabilityCheck.availableSlotsByDate
                                ).map(([date, slots]) => (
                                  <div
                                    key={date}
                                    className="bg-white/50 rounded-lg p-3 sm:p-4 border border-blue-200"
                                  >
                                    <h4 className="text-sm sm:text-md font-semibold text-blue-800 mb-2">
                                      {format(new Date(date), "dd MMM yyyy")}
                                    </h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {slots.map((slot, index) => (
                                        <div
                                          key={index}
                                          className="p-2 bg-white rounded border border-blue-100"
                                        >
                                          <div className="flex items-center gap-1.5 sm:gap-2">
                                            <Clock className="w-3 h-3 text-blue-600 flex-shrink-0" />
                                            <span className="text-xs font-medium text-blue-800 break-words">
                                              {slot}
                                            </span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                  </motion.div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </PermissionGuard>
  );
};

export default PropertyAvailability;
