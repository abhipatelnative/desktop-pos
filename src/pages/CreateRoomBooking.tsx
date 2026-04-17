import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Calendar,
  Clock,
  User,
  ArrowLeft,
  AlertTriangle,
  IndianRupee,
  Bed,
  Users,
  ChevronLeft,
  ChevronRight,
  Table,
  Grid,
  Search,
} from "lucide-react";
import CustomerDropdown, {
  createCustomerInline,
} from "@/components/CustomerDropdown";
import { formatDateToIndian } from "@/utils/dateFormat";

interface Room {
  id: string;
  room_number: string;
  floor: number;
  wing: string;
  status: string;
  room_type_id: string;
  property_id: string;
  final_price?: number;
  room_types?: {
    name: string;
    code: string;
  };
  properties_admin?: {
    name: string;
  };
}

interface RoomBookingItem {
  room_id: string;
  room_number: string;
  property_name: string;
  room_type: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string;
  check_out_time: string;
  rate: string | number;
  warning?: string;
}

const CreateRoomBooking = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const selectedRooms = location.state?.selectedRooms as Room[] | undefined;
  const restoredFormData = location.state?.formData;

  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCustomerData, setNewCustomerData] = useState({
    name: "",
    email: "",
    contact: "",
    whatsapp: "",
    address: "",
    id_proof_type: "",
    id_proof_image_url: "",
    gst_no: "",
    company_name: "",
  });
  const [customerData, setCustomerData] = useState({
    guest_name: "",
    guest_email: "",
    guest_phone: "",
    guest_whatsapp: "",
    guest_address: "",
    company_name: "",
    gst_no: "",
    status: "confirmed",
  });

  const [roomBookings, setRoomBookings] = useState<RoomBookingItem[]>([]);
  const [bookingDetails, setBookingDetails] = useState({
    adults: 1,
    children: 0,
    special_requests: "",
  });

  const [guestData, setGuestData] = useState({
    adult_guests: [] as Array<{ name: string; age: string }>,
    child_guests: [] as Array<{ name: string; age: string }>,
  });

  const [loading, setLoading] = useState(false);
  const [syncDatesAndTimes, setSyncDatesAndTimes] = useState(false);
  const [customerValidationError, setCustomerValidationError] = useState("");
  const [selectedRoomIndex, setSelectedRoomIndex] = useState<number>(0);
  const [showGuestDetails, setShowGuestDetails] = useState(false);
  const [visibleGuestsCount, setVisibleGuestsCount] = useState(3);
  const guestsPerBatch = 3;

  const isMultiRoom = roomBookings.length > 1;

  const handleSyncToggle = (checked: boolean) => {
    setSyncDatesAndTimes(checked);

    if (roomBookings.length > 1) {
      if (checked) {
        // Sync all rooms with first room's data
        const firstRoom = roomBookings[0];
        const updatedBookings = roomBookings.map((booking) => ({
          ...booking,
          check_in_date: firstRoom.check_in_date,
          check_out_date: firstRoom.check_out_date,
          check_in_time: firstRoom.check_in_time,
          check_out_time: firstRoom.check_out_time,
          rate: firstRoom.rate,
          warning: "",
        }));
        setRoomBookings(updatedBookings);
      } else {
        // Clear dates and times from all rooms except the first one
        const updatedBookings = roomBookings.map((booking, index) =>
          index === 0
            ? booking
            : {
              ...booking,
              check_in_date: "",
              check_out_date: "",
              check_in_time: "14:00",
              check_out_time: "11:00",
              warning: "",
            }
        );
        setRoomBookings(updatedBookings);
      }
    }
  };

  useEffect(() => {
    if (restoredFormData) {
      setSelectedCustomerId(restoredFormData.selectedCustomerId || "");
      setCustomerData(restoredFormData.customerData);
      setRoomBookings(restoredFormData.roomBookings);
      setBookingDetails(restoredFormData.bookingDetails);
      setGuestData(
        restoredFormData.guestData || {
          adult_guests: [],
          child_guests: [],
        }
      );
    } else if (selectedRooms && selectedRooms.length > 0) {
      const initialBookings = selectedRooms.map((room) => ({
        room_id: room.id,
        room_number: room.room_number,
        property_name: room.properties_admin?.name || "",
        room_type: room.room_types?.name || "",
        check_in_date: "",
        check_out_date: "",
        check_in_time: "14:00",
        check_out_time: "11:00",
        rate: "",
        warning: "",
      }));
      setRoomBookings(initialBookings);
    } else {
      navigate("/room-booking");
      return;
    }
  }, [selectedRooms, restoredFormData]);

  // Ensure selectedRoomIndex is valid when rooms change
  useEffect(() => {
    if (roomBookings.length > 0 && selectedRoomIndex >= roomBookings.length) {
      setSelectedRoomIndex(0);
    }
  }, [roomBookings.length, selectedRoomIndex]);

  // Sync guest data arrays with bookingDetails counts
  useEffect(() => {
    const currentAdults = guestData.adult_guests.length;
    const currentChildren = guestData.child_guests.length;

    if (bookingDetails.adults > currentAdults) {
      // Add new adult guests
      const newAdults = Array.from(
        { length: bookingDetails.adults - currentAdults },
        () => ({ name: "", age: "" })
      );
      setGuestData((prev) => ({
        ...prev,
        adult_guests: [...prev.adult_guests, ...newAdults],
      }));
    } else if (bookingDetails.adults < currentAdults) {
      // Remove excess adult guests
      setGuestData((prev) => ({
        ...prev,
        adult_guests: prev.adult_guests.slice(0, bookingDetails.adults),
      }));
    }

    if (bookingDetails.children > currentChildren) {
      // Add new child guests
      const newChildren = Array.from(
        { length: bookingDetails.children - currentChildren },
        () => ({ name: "", age: "" })
      );
      setGuestData((prev) => ({
        ...prev,
        child_guests: [...prev.child_guests, ...newChildren],
      }));
    } else if (bookingDetails.children < currentChildren) {
      // Remove excess child guests
      setGuestData((prev) => ({
        ...prev,
        child_guests: prev.child_guests.slice(0, bookingDetails.children),
      }));
    }
  }, [bookingDetails.adults, bookingDetails.children]);

  // Load 3 more guests
  const loadMoreGuests = () => {
    setVisibleGuestsCount((prev) => prev + guestsPerBatch);
  };

  // Handle adding guest details (toggle)
  const handleAddGuestDetails = () => {
    const newShowDetails = !showGuestDetails;
    setShowGuestDetails(newShowDetails);
    if (newShowDetails) {
      const totalGuests = bookingDetails.adults + bookingDetails.children;
      if (totalGuests > visibleGuestsCount) {
        setVisibleGuestsCount(
          Math.min(
            Math.ceil(totalGuests / guestsPerBatch) * guestsPerBatch,
            totalGuests
          )
        );
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomerValidationError("");
    setLoading(true);

    try {
      // Validate customer selection
      if (!selectedCustomerId && !showCreateForm) {
        setCustomerValidationError(
          "Please select a customer or create a new one to continue."
        );
        setLoading(false);
        return;
      }

      // If creating new customer, validate required fields
      if (
        showCreateForm &&
        (!newCustomerData?.name?.trim() || !newCustomerData?.contact?.trim())
      ) {
        setCustomerValidationError(
          "Please fill in the required customer details (Name and Contact) to continue."
        );
        setLoading(false);
        return;
      }

      const missingCheckOutDates = roomBookings.filter(
        (booking) => !booking.check_out_date
      );
      if (missingCheckOutDates.length > 0) {
        alert("Please select check-out date for all rooms before proceeding.");
        setLoading(false);
        return;
      }

      let customerId: string;
      let finalCustomerData = { ...customerData };

      if (selectedCustomerId) {
        customerId = selectedCustomerId;

        const { data: customerInfo, error: fetchError } = await supabase
          .from("customers")
          .select("name, email, contact, whatsapp, address, company_name, gst_no")
          .eq("id", selectedCustomerId)
          .single();

        if (fetchError) throw fetchError;

        finalCustomerData = {
          guest_name: customerInfo.name,
          guest_email: customerInfo.email || "",
          guest_phone: customerInfo.contact || "",
          guest_whatsapp: customerInfo.whatsapp || "",
          guest_address: customerInfo.address || "",
          company_name: (customerInfo as any).company_name || "",
          gst_no: (customerInfo as any).gst_no || "",
          status: customerData.status,
        };
      } else if (showCreateForm) {
        customerId = await createCustomerInline(newCustomerData);

        finalCustomerData = {
          guest_name: newCustomerData.name,
          guest_email: newCustomerData.email,
          guest_phone: newCustomerData.contact,
          guest_whatsapp: newCustomerData.whatsapp,
          guest_address: newCustomerData.address,
          company_name: newCustomerData.company_name,
          gst_no: newCustomerData.gst_no,
          status: customerData.status,
        };
      } else {
        throw new Error("Please select a customer or create a new one");
      }

      const bookingsData = roomBookings.map((booking) => {
        const rate = parseFloat(booking.rate.toString()) || 0;
        const nights = calculateNights(booking.check_in_date, booking.check_out_date) || 1;
        const taxPercentage = 18; // Default tax percentage from RoomBookingForm
        const subtotal = rate * nights;
        const taxAmount = (subtotal * taxPercentage) / 100;
        const totalAmount = subtotal + taxAmount;

        return {
          room_id: booking.room_id,
          customer_id: customerId,
          ...finalCustomerData,
          check_in_date: booking.check_in_date,
          check_out_date: booking.check_out_date,
          check_in_time: booking.check_in_time,
          check_out_time: booking.check_out_time,
          adults: bookingDetails.adults,
          children: bookingDetails.children,
          adult_guests: JSON.stringify(guestData.adult_guests),
          child_guests: JSON.stringify(guestData.child_guests),
          rate: rate,
          room_number: booking.room_number,
          property_name: booking.property_name,
          room_type: booking.room_type,
          special_requests: bookingDetails.special_requests,
          advance_amount: 0,
          // Jalsa Schema Compatibility Fields
          discount_amount: 0,
          discount_percentage: 0,
          tax_percentage: taxPercentage,
          total_amount: totalAmount,
        };
      });

      navigate("/create-room-invoice", {
        state: {
          bookingData: bookingsData[0],
          allBookingsData: bookingsData,
        },
      });
    } catch (error) {
      console.error("Error preparing booking data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCustomerChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    setCustomerData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleRoomBookingChange = (
    index: number,
    field: keyof RoomBookingItem,
    value: string | number
  ) => {
    let updatedBookings;

    if (
      syncDatesAndTimes &&
      roomBookings.length > 1 &&
      (field === "check_in_date" ||
        field === "check_out_date" ||
        field === "check_in_time" ||
        field === "check_out_time" ||
        field === "rate")
    ) {
      // Sync the field across all rooms
      updatedBookings = roomBookings.map((booking) => ({
        ...booking,
        [field]: value,
        warning: "",
      }));
    } else {
      // Update only the specific room
      updatedBookings = roomBookings.map((booking, i) =>
        i === index ? { ...booking, [field]: value, warning: "" } : booking
      );
    }

    // If check-in date is cleared, also clear check-out date
    if (field === "check_in_date" && !value) {
      updatedBookings = updatedBookings.map((booking, i) =>
        i === index ? { ...booking, check_out_date: "", warning: "" } : booking
      );
    }

    setRoomBookings(updatedBookings);

    if (
      field === "check_in_date" ||
      field === "check_out_date" ||
      field === "check_in_time" ||
      field === "check_out_time"
    ) {
      const booking = updatedBookings[index];
      if (booking.check_in_date && booking.check_out_date) {
        validateBooking(index, booking);
      }
    }
  };

  const validateBooking = async (index: number, booking: RoomBookingItem) => {
    try {
      let warnings: string[] = [];

      // Validate check-in and check-out dates
      if (booking.check_out_date && booking.check_in_date) {
        const checkInDate = new Date(booking.check_in_date);
        const checkOutDate = new Date(booking.check_out_date);

        if (checkOutDate <= checkInDate) {
          warnings.push("Check-out date must be after check-in date.");
        }

        // Check if same date and check-out time is before check-in time
        if (booking.check_in_date === booking.check_out_date) {
          const checkInTime = booking.check_in_time || "14:00";
          const checkOutTime = booking.check_out_time || "11:00";

          // Convert times to minutes for comparison
          const [inHour, inMin] = checkInTime.split(":").map(Number);
          const [outHour, outMin] = checkOutTime.split(":").map(Number);
          const checkInMinutes = inHour * 60 + inMin;
          const checkOutMinutes = outHour * 60 + outMin;

          if (checkOutMinutes <= checkInMinutes) {
            warnings.push(
              "⚠️ Same-day booking error: Check-out time must be after check-in time when booking for the same date. " +
              "If you want to check out the next day at this time, please select tomorrow's date as check-out date."
            );
          }
        }
      }

      // Only check for conflicts if we have a check-in date
      if (booking.check_in_date) {
        const { data: existingBookings } = await supabase
          .from("room_bookings")
          .select(
            "guest_name, check_in_date, check_out_date, check_in_time, check_out_time"
          )
          .eq("room_id", booking.room_id)
          .in("status", ["confirmed", "checked_in"]);

        if (existingBookings && existingBookings.length > 0) {
          const formatDate = (date: string) => formatDateToIndian(date);
          const formatTime = (time: string) => {
            const [hours, minutes] = time.split(":");
            const hour = parseInt(hours);
            const ampm = hour >= 12 ? "PM" : "AM";
            const displayHour = hour % 12 || 12;
            return `${displayHour}:${minutes} ${ampm}`;
          };

          const bookingsOnCheckInDate = [];

          for (const existingBooking of existingBookings) {
            const existingCheckIn = existingBooking.check_in_date;
            const existingCheckOut =
              existingBooking.check_out_date || existingBooking.check_in_date;

            // Check if the selected check-in date conflicts with existing bookings
            // A conflict occurs if the check-in date falls within an existing booking period
            if (
              booking.check_in_date >= existingCheckIn &&
              booking.check_in_date < existingCheckOut
            ) {
              const conflictDate = formatDate(existingCheckIn);
              const conflictStartTime = formatTime(
                existingBooking.check_in_time || "00:00"
              );
              const conflictEndTime =
                existingCheckOut !== existingCheckIn
                  ? `${formatDate(existingCheckOut)} ${formatTime(
                    existingBooking.check_out_time || "23:59"
                  )}`
                  : formatTime(existingBooking.check_out_time || "23:59");

              bookingsOnCheckInDate.push(
                `${conflictDate} from ${conflictStartTime} to ${conflictEndTime} (${existingBooking.guest_name})`
              );
            }
          }

          if (bookingsOnCheckInDate.length > 0) {
            warnings.push(
              `This room is already booked during your selected check-in date:\n${bookingsOnCheckInDate
                .map((booking) => `• ${booking}`)
                .join("\n")}`
            );
          }
        }
      }

      setRoomBookings((prev) =>
        prev.map((booking, i) =>
          i === index
            ? {
              ...booking,
              warning: warnings.length > 0 ? warnings.join(" ") : "",
            }
            : booking
        )
      );
    } catch (error) {
      console.error("Error validating booking:", error);
    }
  };

  const calculateNights = (checkIn: string, checkOut: string) => {
    if (checkIn && checkOut) {
      const checkInDate = new Date(checkIn);
      const checkOutDate = new Date(checkOut);
      const diffTime = checkOutDate.getTime() - checkInDate.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return Math.max(0, diffDays);
    }
    return 0;
  };

  if (roomBookings.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">
          No rooms selected. Please go back and select rooms.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-slate-100">
      <div className="w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="mx-auto">
          {/* Elegant Page Header */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30 mb-6">
            {/* Decorative gradients */}
            <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
            <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl" />

            <div className="relative z-10">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate("/room-booking")}
                className="mb-4 text-white hover:bg-white/10 border border-white/20"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Room Selection
              </Button>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex-1">
                  <h1
                    className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Create Room <span className="text-[#81928d]">Booking</span>
                  </h1>
                  <p className="text-slate-300 text-sm sm:text-base">
                    Step 1 of 2 • Guest & Room Details
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                    <div className="flex items-center gap-2 text-white">
                      <Bed className="w-5 h-5 text-[#81928d]" />
                      <span className="text-sm text-slate-300">
                        Room Booking
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Progress Steps */}
          <div className="mb-6">
            <div className="flex items-center justify-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white flex items-center justify-center font-bold shadow-lg">
                  1
                </div>
                <span className="text-sm font-medium text-[#1e2a23]">
                  Room Details
                </span>
              </div>
              <div className="w-16 h-1 bg-gradient-to-r from-[#81928d]/30 to-slate-300 rounded-full"></div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-400 flex items-center justify-center font-bold">
                  2
                </div>
                <span className="text-sm font-medium text-slate-400">
                  Invoice & Payment
                </span>
              </div>
            </div>
          </div>

          <Card className="shadow-xl border border-[#81928d]/20 bg-white rounded-2xl overflow-hidden ring-1 ring-[#81928d]/10">
            <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white p-4 sm:p-6">
              <CardTitle className="flex items-center gap-2 sm:gap-3 text-lg sm:text-xl">
                <div className="p-1.5 sm:p-2 bg-[#81928d]/20 rounded-lg">
                  <Bed className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                Room Booking Information
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-6 lg:p-8 bg-gradient-to-br from-white to-slate-50">
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Customer Information */}
                <div className="space-y-4 sm:space-y-6">
                  <div className="bg-slate-50 rounded-xl p-4 sm:p-6 border border-slate-200">
                    <h3 className="text-lg sm:text-xl font-semibold flex items-center gap-2 sm:gap-3 text-slate-800 mb-3 sm:mb-4">
                      <div className="p-1.5 sm:p-2 bg-slate-200 rounded-lg">
                        <User className="w-4 h-4 sm:w-5 sm:h-5 text-slate-700" />
                      </div>
                      Guest Information
                    </h3>

                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-2 block">
                        Customer *
                      </Label>
                      <CustomerDropdown
                        value={selectedCustomerId}
                        onChange={(customerId) => {
                          setSelectedCustomerId(customerId);
                          if (customerId) {
                            setCustomerValidationError("");
                          }
                        }}
                        showCreateForm={showCreateForm}
                        onCreateFormToggle={(show) => {
                          setShowCreateForm(show);
                          setCustomerValidationError("");
                          // Clear selected customer when creating new
                          if (show) {
                            setSelectedCustomerId("");
                          }
                        }}
                        newCustomerData={newCustomerData}
                        onNewCustomerChange={(data) => {
                          setNewCustomerData(data);
                          // Clear error when user starts typing in create form
                          setCustomerValidationError("");
                        }}
                      />
                      {customerValidationError && (
                        <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                          <div className="flex items-center gap-2 text-red-800">
                            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                            <span className="text-sm font-medium">
                              {customerValidationError}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Room Bookings Information */}
                  <div className="space-y-4 sm:space-y-6">
                    <div className="bg-gradient-to-br from-slate-50 to-gray-50 rounded-xl p-4 sm:p-6 border border-[#81928d]/20 ring-1 ring-[#81928d]/10">
                      <div className="flex items-center justify-between mb-4 sm:mb-6">
                        <h3 className="text-lg sm:text-xl font-semibold flex items-center gap-2 sm:gap-3 text-[#1e2a23]">
                          <div className="p-1.5 sm:p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                            <Bed className="w-4 h-4 sm:w-5 sm:h-5 text-[#1e2a23]" />
                          </div>
                          Room Information ({roomBookings.length} rooms)
                        </h3>

                        {roomBookings.length > 1 && (
                          <div className="flex items-center gap-2">
                            <Label className="text-sm font-medium text-slate-700">
                              Sync dates, times & price
                            </Label>
                            <div className="relative">
                              <input
                                type="checkbox"
                                id="sync-toggle"
                                checked={syncDatesAndTimes}
                                onChange={(e) =>
                                  handleSyncToggle(e.target.checked)
                                }
                                className="sr-only"
                              />
                              <label
                                htmlFor="sync-toggle"
                                className={`block w-12 h-6 rounded-full cursor-pointer transition-colors duration-200 ${syncDatesAndTimes
                                  ? "bg-[#81928d]"
                                  : "bg-gray-300"
                                  }`}
                              >
                                <span
                                  className={`block w-5 h-5 bg-white rounded-full shadow-md transform transition-transform duration-200 mt-0.5 ${syncDatesAndTimes
                                    ? "translate-x-6 ml-0.5"
                                    : "translate-x-0.5"
                                    }`}
                                />
                              </label>
                            </div>
                          </div>
                        )}
                      </div>

                      {isMultiRoom ? (
                        // Multi-Room Layout: Split view with room details on left and room selector on right
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
                          {/* Left Side: Selected Room Details */}
                          <div>
                            {(() => {
                              const booking = roomBookings[selectedRoomIndex];
                              if (!booking) return null;

                              return (
                                <Card className="border-2 border-[#81928d]/30 hover:border-[#81928d] transition-all duration-300 shadow-lg hover:shadow-xl bg-white rounded-xl overflow-hidden">
                                  <CardHeader className="pb-3 sm:pb-4 bg-gradient-to-r from-slate-50 to-gray-50 p-3 sm:p-6 border-b border-[#81928d]/20">
                                    <div className="flex items-center justify-between gap-3">
                                      <h4 className="font-semibold text-base sm:text-lg flex items-center gap-2 text-[#1e2a23]">
                                        <div className="w-6 h-6 sm:w-8 sm:h-8 bg-gradient-to-br from-[#81928d] to-[#6d7d78] rounded-full flex items-center justify-center shadow-md">
                                          <span className="text-white font-bold text-xs sm:text-sm">
                                            {selectedRoomIndex + 1}
                                          </span>
                                        </div>
                                        <span>Room {booking.room_number}</span>
                                      </h4>
                                      <div className="text-sm text-slate-600">
                                        {booking.property_name} -{" "}
                                        {booking.room_type}
                                      </div>
                                    </div>
                                  </CardHeader>
                                  <CardContent className="space-y-4 sm:space-y-6 p-3 sm:p-6 bg-gradient-to-br from-white to-slate-50">
                                    {booking.warning && (
                                      <div className="mt-3 p-3 sm:p-4 bg-gradient-to-r from-red-50 via-orange-50 to-red-50 border-2 border-red-300 rounded-xl shadow-lg ring-1 ring-red-200">
                                        <div className="flex items-start gap-2 sm:gap-3">
                                          <div className="p-1.5 bg-gradient-to-br from-red-500 to-orange-500 rounded-full mt-0.5 shadow-md">
                                            <AlertTriangle className="w-3 h-3 sm:w-4 sm:h-4 text-white flex-shrink-0" />
                                          </div>
                                          <div className="text-xs sm:text-sm text-red-900 whitespace-pre-line font-medium leading-relaxed">
                                            {booking.warning}
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                      <div className="space-y-2">
                                        <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                          <Calendar className="w-4 h-4 text-slate-600" />
                                          Check-in Date *
                                        </Label>
                                        <Input
                                          type="date"
                                          value={booking.check_in_date}
                                          onChange={(e) =>
                                            handleRoomBookingChange(
                                              selectedRoomIndex,
                                              "check_in_date",
                                              e.target.value
                                            )
                                          }
                                          className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                                          required
                                        />
                                      </div>
                                      <div className="space-y-2">
                                        <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                          <Calendar className="w-4 h-4 text-slate-600" />
                                          Check-out Date *
                                        </Label>
                                        <Input
                                          type="date"
                                          value={booking.check_out_date}
                                          onChange={(e) =>
                                            handleRoomBookingChange(
                                              selectedRoomIndex,
                                              "check_out_date",
                                              e.target.value
                                            )
                                          }
                                          min={
                                            booking.check_in_date
                                              ? new Date(
                                                new Date(
                                                  booking.check_in_date
                                                ).getTime() +
                                                24 * 60 * 60 * 1000
                                              )
                                                .toISOString()
                                                .split("T")[0]
                                              : undefined
                                          }
                                          disabled={!booking.check_in_date}
                                          className={`h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl ${!booking.check_in_date
                                            ? "bg-gray-100 cursor-not-allowed opacity-60"
                                            : ""
                                            }`}
                                          required
                                        />
                                        {!booking.check_in_date && (
                                          <p className="text-xs text-gray-500 mt-1">
                                            Please select check-in date first
                                          </p>
                                        )}
                                      </div>
                                      <div className="space-y-2">
                                        <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                          <Clock className="w-4 h-4 text-slate-600" />
                                          Check-in Time
                                        </Label>
                                        <Input
                                          type="time"
                                          value={booking.check_in_time}
                                          onChange={(e) =>
                                            handleRoomBookingChange(
                                              selectedRoomIndex,
                                              "check_in_time",
                                              e.target.value
                                            )
                                          }
                                          className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                                        />
                                      </div>
                                      <div className="space-y-2">
                                        <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                          <Clock className="w-4 h-4 text-slate-600" />
                                          Check-out Time
                                        </Label>
                                        <Input
                                          type="time"
                                          value={booking.check_out_time}
                                          onChange={(e) =>
                                            handleRoomBookingChange(
                                              selectedRoomIndex,
                                              "check_out_time",
                                              e.target.value
                                            )
                                          }
                                          className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                                        />
                                      </div>
                                    </div>

                                    <div className="space-y-2">
                                      <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                        <IndianRupee className="w-4 h-4 text-slate-600" />
                                        Rate per Night (₹)
                                      </Label>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={booking.rate || ""}
                                        onChange={(e) => {
                                          const value = e.target.value;
                                          handleRoomBookingChange(
                                            selectedRoomIndex,
                                            "rate",
                                            value
                                          );
                                        }}
                                        placeholder="Enter rate per night"
                                        className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-base sm:text-lg font-semibold rounded-xl"
                                      />
                                    </div>

                                    {booking.check_in_date &&
                                      booking.check_out_date && (
                                        <div className="bg-blue-50 p-3 rounded-lg">
                                          <div className="text-sm text-blue-800">
                                            <strong>Nights:</strong>{" "}
                                            {calculateNights(
                                              booking.check_in_date,
                                              booking.check_out_date
                                            )}
                                            {booking.rate && (
                                              <>
                                                <br />
                                                <strong>
                                                  Total for this room:
                                                </strong>{" "}
                                                ₹
                                                {(
                                                  parseFloat(
                                                    booking.rate.toString()
                                                  ) *
                                                  calculateNights(
                                                    booking.check_in_date,
                                                    booking.check_out_date
                                                  )
                                                ).toLocaleString()}
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      )}
                                  </CardContent>
                                </Card>
                              );
                            })()}
                          </div>

                          {/* Right Side: Room Selector Grid */}
                          <div className="lg:sticky lg:top-4 lg:self-start">
                            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4">
                              <h3 className="text-sm font-semibold text-gray-700 mb-4">
                                Select Room ({roomBookings.length} rooms)
                              </h3>
                              <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-4 gap-3 max-h-[500px] overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100 pr-2">
                                {roomBookings.map((bookingItem, roomIndex) => {
                                  const isSelected =
                                    selectedRoomIndex === roomIndex;
                                  const nights = calculateNights(
                                    bookingItem.check_in_date,
                                    bookingItem.check_out_date
                                  );
                                  const totalAmount =
                                    bookingItem.rate && nights > 0
                                      ? parseFloat(
                                        bookingItem.rate.toString()
                                      ) * nights
                                      : 0;

                                  return (
                                    <button
                                      key={bookingItem.room_id ?? roomIndex}
                                      type="button"
                                      onClick={() =>
                                        setSelectedRoomIndex(roomIndex)
                                      }
                                      className={`
                                        w-full h-20 p-2 rounded-lg border-2 transition-all duration-200
                                        flex flex-col items-center justify-center gap-1
                                        ${isSelected
                                          ? "bg-blue-500 border-blue-600 text-white shadow-lg scale-105"
                                          : "bg-white border-slate-300 hover:border-blue-400 hover:shadow-md text-gray-700"
                                        }
                                      `}
                                    >
                                      <span
                                        className={`text-xs font-bold truncate w-full text-center ${isSelected
                                          ? "text-white"
                                          : "text-gray-700"
                                          }`}
                                      >
                                        {bookingItem.room_number}
                                      </span>
                                      {totalAmount > 0 && (
                                        <span
                                          className={`text-[9px] font-medium leading-tight truncate w-full text-center ${isSelected
                                            ? "text-blue-100"
                                            : "text-gray-600"
                                            }`}
                                        >
                                          ₹{totalAmount.toLocaleString()}
                                        </span>
                                      )}
                                      {bookingItem.warning && (
                                        <span
                                          className={`text-[8px] font-medium leading-tight truncate w-full text-center ${isSelected
                                            ? "text-amber-200"
                                            : "text-amber-600"
                                            }`}
                                        >
                                          ⚠️
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        // Single Room Layout: Show all details directly
                        roomBookings.map((booking, index) => (
                          <Card
                            key={index}
                            className="border-2 border-[#81928d]/30 hover:border-[#81928d] transition-all duration-300 shadow-lg hover:shadow-xl bg-white mb-4 rounded-xl overflow-hidden"
                          >
                            <CardHeader className="pb-3 sm:pb-4 bg-gradient-to-r from-slate-50 to-gray-50 p-3 sm:p-6 border-b border-[#81928d]/20">
                              <div className="flex items-center justify-between gap-3">
                                <h4 className="font-semibold text-base sm:text-lg flex items-center gap-2 text-[#1e2a23]">
                                  <div className="w-6 h-6 sm:w-8 sm:h-8 bg-gradient-to-br from-[#81928d] to-[#6d7d78] rounded-full flex items-center justify-center shadow-md">
                                    <span className="text-white font-bold text-xs sm:text-sm">
                                      {index + 1}
                                    </span>
                                  </div>
                                  <span>Room {booking.room_number}</span>
                                </h4>
                                <div className="text-sm text-slate-600">
                                  {booking.property_name} - {booking.room_type}
                                </div>
                              </div>
                            </CardHeader>
                            <CardContent className="space-y-4 sm:space-y-6 p-3 sm:p-6 bg-gradient-to-br from-white to-slate-50">
                              {booking.warning && (
                                <div className="mt-3 p-3 sm:p-4 bg-gradient-to-r from-red-50 via-orange-50 to-red-50 border-2 border-red-300 rounded-xl shadow-lg ring-1 ring-red-200">
                                  <div className="flex items-start gap-2 sm:gap-3">
                                    <div className="p-1.5 bg-gradient-to-br from-red-500 to-orange-500 rounded-full mt-0.5 shadow-md">
                                      <AlertTriangle className="w-3 h-3 sm:w-4 sm:h-4 text-white flex-shrink-0" />
                                    </div>
                                    <div className="text-xs sm:text-sm text-red-900 whitespace-pre-line font-medium leading-relaxed">
                                      {booking.warning}
                                    </div>
                                  </div>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                <div className="space-y-2">
                                  <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                    <Calendar className="w-4 h-4 text-slate-600" />
                                    Check-in Date *
                                  </Label>
                                  <Input
                                    type="date"
                                    value={booking.check_in_date}
                                    onChange={(e) =>
                                      handleRoomBookingChange(
                                        index,
                                        "check_in_date",
                                        e.target.value
                                      )
                                    }
                                    className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                                    required
                                  />
                                </div>
                                <div className="space-y-2">
                                  <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                    <Calendar className="w-4 h-4 text-slate-600" />
                                    Check-out Date *
                                  </Label>
                                  <Input
                                    type="date"
                                    value={booking.check_out_date}
                                    onChange={(e) =>
                                      handleRoomBookingChange(
                                        index,
                                        "check_out_date",
                                        e.target.value
                                      )
                                    }
                                    min={
                                      booking.check_in_date
                                        ? new Date(
                                          new Date(
                                            booking.check_in_date
                                          ).getTime() +
                                          24 * 60 * 60 * 1000
                                        )
                                          .toISOString()
                                          .split("T")[0]
                                        : undefined
                                    }
                                    disabled={!booking.check_in_date}
                                    className={`h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl ${!booking.check_in_date
                                      ? "bg-gray-100 cursor-not-allowed opacity-60"
                                      : ""
                                      }`}
                                    required
                                  />
                                  {!booking.check_in_date && (
                                    <p className="text-xs text-gray-500 mt-1">
                                      Please select check-in date first
                                    </p>
                                  )}
                                </div>
                                <div className="space-y-2">
                                  <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-slate-600" />
                                    Check-in Time
                                  </Label>
                                  <Input
                                    type="time"
                                    value={booking.check_in_time}
                                    onChange={(e) =>
                                      handleRoomBookingChange(
                                        index,
                                        "check_in_time",
                                        e.target.value
                                      )
                                    }
                                    className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                                  />
                                </div>
                                <div className="space-y-2">
                                  <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-slate-600" />
                                    Check-out Time
                                  </Label>
                                  <Input
                                    type="time"
                                    value={booking.check_out_time}
                                    onChange={(e) =>
                                      handleRoomBookingChange(
                                        index,
                                        "check_out_time",
                                        e.target.value
                                      )
                                    }
                                    className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                                  />
                                </div>
                              </div>

                              <div className="space-y-2">
                                <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                  <IndianRupee className="w-4 h-4 text-slate-600" />
                                  Rate per Night (₹)
                                </Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={booking.rate || ""}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    handleRoomBookingChange(
                                      index,
                                      "rate",
                                      value
                                    );
                                  }}
                                  placeholder="Enter rate per night"
                                  className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-base sm:text-lg font-semibold rounded-xl"
                                />
                              </div>

                              {booking.check_in_date &&
                                booking.check_out_date && (
                                  <div className="bg-blue-50 p-3 rounded-lg">
                                    <div className="text-sm text-blue-800">
                                      <strong>Nights:</strong>{" "}
                                      {calculateNights(
                                        booking.check_in_date,
                                        booking.check_out_date
                                      )}
                                      {booking.rate && (
                                        <>
                                          <br />
                                          <strong>
                                            Total for this room:
                                          </strong>{" "}
                                          ₹
                                          {(
                                            parseFloat(
                                              booking.rate.toString()
                                            ) *
                                            calculateNights(
                                              booking.check_in_date,
                                              booking.check_out_date
                                            )
                                          ).toLocaleString()}
                                        </>
                                      )}
                                    </div>
                                  </div>
                                )}
                            </CardContent>
                          </Card>
                        ))
                      )}

                      {/* Guest Details */}
                      <div className="mt-6 space-y-4">
                        <div>
                          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2 mb-4">
                            <Users className="w-5 h-5 text-slate-600" />
                            Guest Information
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                <Users className="w-4 h-4 text-slate-600" />
                                Number of Adults
                              </Label>
                              <Input
                                type="number"
                                min="0"
                                value={bookingDetails.adults}
                                onChange={(e) => {
                                  const value = parseInt(e.target.value) || 0;
                                  setBookingDetails((prev) => ({
                                    ...prev,
                                    adults: value,
                                  }));
                                }}
                                className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                <Users className="w-4 h-4 text-slate-600" />
                                Number of Children
                              </Label>
                              <Input
                                type="number"
                                min="0"
                                value={bookingDetails.children}
                                onChange={(e) => {
                                  const value = parseInt(e.target.value) || 0;
                                  setBookingDetails((prev) => ({
                                    ...prev,
                                    children: value,
                                  }));
                                }}
                                className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                              />
                            </div>
                          </div>

                          {/* Add Guest Details Button */}
                          {(bookingDetails.adults > 0 ||
                            bookingDetails.children > 0) && (
                              <div className="mt-4">
                                <Button
                                  type="button"
                                  variant={
                                    showGuestDetails ? "default" : "outline"
                                  }
                                  onClick={handleAddGuestDetails}
                                  className={`h-10 px-4 ${showGuestDetails
                                    ? "bg-[#81928d] hover:bg-[#6d7d78] text-white"
                                    : "border-[#81928d]/30 hover:border-[#81928d] hover:bg-[#81928d]/10"
                                    }`}
                                >
                                  <Users className="w-4 h-4 mr-2" />
                                  {showGuestDetails
                                    ? `Hide Guest Details (${bookingDetails.adults +
                                    bookingDetails.children
                                    } guests)`
                                    : `Add Guest Details (${bookingDetails.adults +
                                    bookingDetails.children
                                    } guests)`}
                                </Button>
                                {showGuestDetails && (
                                  <p className="text-xs text-slate-500 mt-2">
                                    Optional: Add names and ages for each guest
                                  </p>
                                )}
                              </div>
                            )}
                        </div>

                        {/* Guest Details - Show only if showGuestDetails is true and there are guests */}
                        {showGuestDetails &&
                          (guestData.adult_guests.length > 0 ||
                            guestData.child_guests.length > 0) && (
                            <div className="mt-6 space-y-6">
                              {/* All Guests Combined - Show in batches of 3 */}
                              {(() => {
                                const allGuests = [
                                  ...guestData.adult_guests.map((g, i) => ({
                                    ...g,
                                    type: "adult" as const,
                                    index: i,
                                  })),
                                  ...guestData.child_guests.map((g, i) => ({
                                    ...g,
                                    type: "child" as const,
                                    index: i,
                                  })),
                                ];
                                const visibleGuests = allGuests.slice(
                                  0,
                                  visibleGuestsCount
                                );
                                const hasMore =
                                  allGuests.length > visibleGuestsCount;

                                return (
                                  <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                      {visibleGuests.map((guest, idx) => {
                                        const isAdult = guest.type === "adult";
                                        const guestNumber = idx + 1;

                                        return (
                                          <div
                                            key={`${guest.type}-${guest.index}`}
                                            className={`bg-white rounded-lg p-4 border-2 ${isAdult
                                              ? "border-blue-200 bg-blue-50/30"
                                              : "border-green-200 bg-green-50/30"
                                              }`}
                                          >
                                            <div className="flex items-center justify-between mb-3">
                                              <h5
                                                className={`font-medium ${isAdult
                                                  ? "text-blue-700"
                                                  : "text-green-700"
                                                  }`}
                                              >
                                                {isAdult ? "Adult" : "Child"}{" "}
                                                {guestNumber}
                                              </h5>
                                              <Badge
                                                className={
                                                  isAdult
                                                    ? "bg-blue-100 text-blue-700"
                                                    : "bg-green-100 text-green-700"
                                                }
                                              >
                                                {isAdult ? "18+" : "0-17"}
                                              </Badge>
                                            </div>
                                            <div className="space-y-3">
                                              <div>
                                                <Label className="text-sm font-medium text-slate-600">
                                                  Name
                                                </Label>
                                                <Input
                                                  type="text"
                                                  value={guest.name}
                                                  onChange={(e) => {
                                                    if (isAdult) {
                                                      const newAdultGuests = [
                                                        ...guestData.adult_guests,
                                                      ];
                                                      newAdultGuests[
                                                        guest.index
                                                      ] = {
                                                        ...guest,
                                                        name: e.target.value,
                                                      };
                                                      setGuestData((prev) => ({
                                                        ...prev,
                                                        adult_guests:
                                                          newAdultGuests,
                                                      }));
                                                    } else {
                                                      const newChildGuests = [
                                                        ...guestData.child_guests,
                                                      ];
                                                      newChildGuests[
                                                        guest.index
                                                      ] = {
                                                        ...guest,
                                                        name: e.target.value,
                                                      };
                                                      setGuestData((prev) => ({
                                                        ...prev,
                                                        child_guests:
                                                          newChildGuests,
                                                      }));
                                                    }
                                                  }}
                                                  placeholder="Enter name"
                                                  className={`h-10 border-slate-300 focus:${isAdult
                                                    ? "border-blue-500 focus:ring-blue-500"
                                                    : "border-green-500 focus:ring-green-500"
                                                    }`}
                                                />
                                              </div>
                                              <div>
                                                <Label className="text-sm font-medium text-slate-600">
                                                  Age
                                                </Label>
                                                <Input
                                                  type="number"
                                                  min={isAdult ? "18" : "0"}
                                                  max={
                                                    isAdult ? undefined : "17"
                                                  }
                                                  value={guest.age}
                                                  onChange={(e) => {
                                                    if (isAdult) {
                                                      const newAdultGuests = [
                                                        ...guestData.adult_guests,
                                                      ];
                                                      newAdultGuests[
                                                        guest.index
                                                      ] = {
                                                        ...guest,
                                                        age: e.target.value,
                                                      };
                                                      setGuestData((prev) => ({
                                                        ...prev,
                                                        adult_guests:
                                                          newAdultGuests,
                                                      }));
                                                    } else {
                                                      const newChildGuests = [
                                                        ...guestData.child_guests,
                                                      ];
                                                      newChildGuests[
                                                        guest.index
                                                      ] = {
                                                        ...guest,
                                                        age: e.target.value,
                                                      };
                                                      setGuestData((prev) => ({
                                                        ...prev,
                                                        child_guests:
                                                          newChildGuests,
                                                      }));
                                                    }
                                                  }}
                                                  placeholder="Enter age"
                                                  className={`h-10 border-slate-300 focus:${isAdult
                                                    ? "border-blue-500 focus:ring-blue-500"
                                                    : "border-green-500 focus:ring-green-500"
                                                    }`}
                                                />
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>

                                    {/* Load More Button */}
                                    {hasMore && (
                                      <div className="flex justify-center pt-4">
                                        <Button
                                          type="button"
                                          variant="outline"
                                          onClick={loadMoreGuests}
                                          className="px-6 border-[#81928d]/30 hover:border-[#81928d]"
                                        >
                                          Load 3 More Guests (
                                          {allGuests.length -
                                            visibleGuestsCount}{" "}
                                          remaining)
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                      </div>

                      <div className="mt-4 sm:mt-6">
                        <Label
                          htmlFor="status"
                          className="text-sm font-medium text-slate-700 mb-2 block"
                        >
                          Booking Status
                        </Label>
                        <select
                          id="status"
                          name="status"
                          value={customerData.status}
                          onChange={handleCustomerChange}
                          className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border border-[#81928d]/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white shadow-sm transition-all duration-200 text-sm sm:text-base hover:border-[#81928d]/50"
                        >
                          <option value="confirmed">Confirmed</option>
                          <option value="checked_in">Checked In</option>
                          <option value="checked_out">Checked Out</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row justify-end gap-3 sm:gap-4 pt-6 sm:pt-8 border-t border-[#81928d]/20">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate("/room-booking")}
                    className="px-4 sm:px-8 py-2.5 sm:py-3 text-sm sm:text-base hover:bg-slate-50 border-[#81928d]/30 hover:border-[#81928d] w-full sm:w-auto order-2 sm:order-1 rounded-xl transition-all duration-300"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={loading}
                    className="px-4 sm:px-8 py-2.5 sm:py-3 text-sm sm:text-base bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl w-full sm:w-auto order-1 sm:order-2 rounded-xl transition-all duration-300 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        Creating...
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        Next Step
                        <ArrowLeft className="w-4 h-4 rotate-180" />
                      </div>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default CreateRoomBooking;
