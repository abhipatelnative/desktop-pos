import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  ChevronLeft,
  ChevronRight,
  X,
  Calendar,
  Clock,
  User,
  Home,
  MapPin,
  ChevronDown,
  Check,
} from "lucide-react";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateToIndian } from "@/utils/dateFormat";

interface Booking {
  id: string;
  customer_name?: string;
  guest_name?: string;
  property_name?: string;
  room_number?: string;
  room_type?: string;
  check_in_date: string;
  check_out_date?: string;
  check_in_time?: string;
  check_out_time?: string;
  status: string;
  rate: number;
  phone?: string;
  email?: string;
  guest_phone?: string;
  guest_email?: string;
  booking_type: "property" | "room";
}

interface DayBooking {
  booking: Booking;
  isStart: boolean;
  isEnd: boolean;
  isMiddle: boolean;
  spanDays: number;
}

const CustomBookingCalendar = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [showRoomBookings, setShowRoomBookings] = useState(false);
  const [showPropertyBookings, setShowPropertyBookings] = useState(true);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentView, setCurrentView] = useState<"day" | "week" | "month">(
    "week"
  );
  const [roomMasterEnabled, setRoomMasterEnabled] = useState(false);
  const [propertyColorMap, setPropertyColorMap] = useState<Map<string, string>>(
    new Map()
  );
  const [selectedProperties, setSelectedProperties] = useState<string[]>([]);
  const [availableProperties, setAvailableProperties] = useState<string[]>([]);
  const [showPropertyDropdown, setShowPropertyDropdown] = useState(false);
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // Property color mapping
  const propertyColors = [
    "bg-blue-500", // Blue
    "bg-green-500", // Green
    "bg-purple-500", // Purple
    "bg-red-500", // Red
    "bg-yellow-500", // Yellow
    "bg-indigo-500", // Indigo
    "bg-pink-500", // Pink
    "bg-teal-500", // Teal
    "bg-orange-500", // Orange
    "bg-cyan-500", // Cyan
    "bg-emerald-500", // Emerald
    "bg-violet-500", // Violet
    "bg-rose-500", // Rose
    "bg-lime-500", // Lime
    "bg-amber-500", // Amber
  ];

  const getPropertyColor = (propertyName: string, status: string) => {
    // Override color based on status for checked in/out
    if (status === "checked_in") {
      return "bg-green-500";
    } else if (status === "checked_out") {
      return "bg-gray-500";
    }

    // Return the pre-assigned color for this property
    return propertyColorMap.get(propertyName) || "bg-gray-400";
  };

  useEffect(() => {
    fetchRoomMasterSetting();
  }, []);

  useEffect(() => {
    fetchBookings();
  }, [
    showRoomBookings,
    showPropertyBookings,
    roomMasterEnabled,
    selectedProperties,
  ]);

  const assignColorsToProperties = (bookings: Booking[]) => {
    const uniqueProperties = new Set(
      bookings.map((booking) => booking.property_name)
    );
    const newColorMap = new Map<string, string>();
    const usedColors = new Set<string>();

    uniqueProperties.forEach((propertyName) => {
      // Find an available color
      let availableColor = propertyColors.find(
        (color) => !usedColors.has(color)
      );

      // If all colors are used, cycle through them with a hash-based offset
      if (!availableColor) {
        let hash = 0;
        for (let i = 0; i < propertyName.length; i++) {
          hash = propertyName.charCodeAt(i) + ((hash << 5) - hash);
        }
        const colorIndex = Math.abs(hash) % propertyColors.length;
        availableColor = propertyColors[colorIndex];
      }

      newColorMap.set(propertyName, availableColor);
      usedColors.add(availableColor);
    });

    setPropertyColorMap(newColorMap);
  };

  const fetchRoomMasterSetting = async () => {
    try {
      const { data, error } = await supabase
        .from("company_configuration")
        .select("setting_value")
        .eq("setting_key", "room_master_enabled")
        .single();

      if (error) {
        console.error("Error fetching room master setting:", error);
        setRoomMasterEnabled(false);
        return;
      }

      if (data) {
        setRoomMasterEnabled(
          data.setting_value === "true" || data.setting_value === true
        );
      }
    } catch (error) {
      console.error("Error fetching room master setting:", error);
      setRoomMasterEnabled(false);
    }
  };

  const fetchBookings = async () => {
    try {
      const promises = [];

      // Fetch property bookings
      if (showPropertyBookings) {
        promises.push(
          supabase
            .from("property_bookings")
            .select("*")
            .in("status", ["booked", "checked_in", "checked_out"])
            .order("check_in_date")
        );
      }

      // Fetch room bookings (only if room master is enabled)
      if (showRoomBookings && roomMasterEnabled) {
        promises.push(
          supabase
            .from("room_bookings")
            .select("*")
            .in("status", ["confirmed", "checked_in", "checked_out"])
            .order("check_in_date")
        );
      }

      const results = await Promise.all(promises);
      let allBookings: Booking[] = [];

      let resultIndex = 0;
      if (showPropertyBookings) {
        const { data: propertyData, error: propertyError } =
          results[resultIndex++];
        if (propertyError) throw propertyError;
        allBookings = allBookings.concat(
          (propertyData || []).map((booking) => ({
            ...booking,
            booking_type: "property" as const,
          }))
        );
      }

      if (showRoomBookings && roomMasterEnabled) {
        const { data: roomData, error: roomError } = results[resultIndex++];
        if (roomError) throw roomError;
        allBookings = allBookings.concat(
          (roomData || []).map((booking) => ({
            ...booking,
            customer_name: booking.guest_name,
            property_name: `${booking.property_name || "Room"} - ${
              booking.room_number || booking.room_type || "N/A"
            }`,
            phone: booking.guest_phone,
            email: booking.guest_email,
            booking_type: "room" as const,
          }))
        );
      }

      // Sort all bookings by check-in date
      allBookings.sort((a, b) =>
        a.check_in_date.localeCompare(b.check_in_date)
      );

      // Get unique properties for filter
      const uniqueProps = [
        ...new Set(allBookings.map((b) => b.property_name).filter(Boolean)),
      ];
      setAvailableProperties(uniqueProps);

      // Filter bookings by selected properties
      const filteredBookings =
        selectedProperties.length > 0
          ? allBookings.filter((booking) =>
              selectedProperties.includes(booking.property_name || "")
            )
          : allBookings;

      // Assign unique colors to all properties
      assignColorsToProperties(filteredBookings);

      setBookings(filteredBookings);
    } catch (error) {
      console.error("Error fetching bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const getDaysInMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  };

  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const isDateInRange = (date: string, startDate: string, endDate: string) => {
    return date >= startDate && date <= endDate;
  };

  const getBookingsForDate = (date: string): DayBooking[] => {
    const dayBookings: DayBooking[] = [];

    bookings.forEach((booking) => {
      const checkIn = booking.check_in_date;
      const checkOut = booking.check_out_date || booking.check_in_date;

      if (isDateInRange(date, checkIn, checkOut)) {
        const startDate = new Date(checkIn);
        const endDate = new Date(checkOut);
        const currentDateObj = new Date(date);

        const spanDays =
          Math.ceil(
            (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
          ) + 1;

        dayBookings.push({
          booking,
          isStart: date === checkIn,
          isEnd: date === checkOut,
          isMiddle: date !== checkIn && date !== checkOut,
          spanDays,
        });
      }
    });

    return dayBookings.sort((a, b) => {
      const timeA = a.booking.check_in_time || "00:00";
      const timeB = b.booking.check_in_time || "00:00";
      return timeA.localeCompare(timeB);
    });
  };

  const getWeekBookingsWithPositions = (weekDates: Date[]) => {
    // Get all unique bookings that appear in this week
    const allBookingIds = new Set<string>();
    weekDates.forEach((date) => {
      const dateString = formatDate(date);
      const dayBookings = getBookingsForDate(dateString);
      dayBookings.forEach((db) => allBookingIds.add(db.booking.id));
    });

    // Create a consistent row order based on check-in time and date
    const sortedBookings = Array.from(allBookingIds)
      .map((id) => bookings.find((booking) => booking.id === id)!)
      .sort((a, b) => {
        // First sort by check-in time
        const timeA = a.check_in_time || "00:00";
        const timeB = b.check_in_time || "00:00";
        if (timeA !== timeB) return timeA.localeCompare(timeB);

        // Then by check-in date
        return a.check_in_date.localeCompare(b.check_in_date);
      });

    console.log(
      "Sorted bookings for week:",
      sortedBookings.map((b) => ({
        id: b.id,
        customer: b.customer_name,
        property: b.property_name,
        checkIn: b.check_in_date,
        checkOut: b.check_out_date,
        time: b.check_in_time,
      }))
    );

    // Create position mapping
    const bookingToRow = new Map<string, number>();
    sortedBookings.forEach((booking, index) => {
      bookingToRow.set(booking.id, index);
    });

    // Build the result: each day gets an array with bookings in consistent positions
    const result = new Map<string, (DayBooking | null)[]>();
    const maxRows = sortedBookings.length;

    weekDates.forEach((date) => {
      const dateString = formatDate(date);
      const dayBookings = getBookingsForDate(dateString);

      // Initialize array with nulls
      const rowBookings: (DayBooking | null)[] = new Array(maxRows).fill(null);

      // Place each booking in its assigned row
      dayBookings.forEach((dayBooking) => {
        const rowIndex = bookingToRow.get(dayBooking.booking.id);
        if (rowIndex !== undefined) {
          rowBookings[rowIndex] = dayBooking;
        }
      });

      result.set(dateString, rowBookings);
    });

    return result;
  };

  const navigateDate = (direction: "prev" | "next") => {
    setCurrentDate((prev) => {
      const newDate = new Date(prev);
      if (currentView === "day") {
        newDate.setDate(prev.getDate() + (direction === "prev" ? -1 : 1));
      } else if (currentView === "week") {
        newDate.setDate(prev.getDate() + (direction === "prev" ? -7 : 7));
      } else {
        newDate.setMonth(prev.getMonth() + (direction === "prev" ? -1 : 1));
      }
      return newDate;
    });
  };

  const getWeekDates = (date: Date) => {
    const week = [];
    const startOfWeek = new Date(date);
    startOfWeek.setDate(date.getDate() - date.getDay());

    for (let i = 0; i < 7; i++) {
      const day = new Date(startOfWeek);
      day.setDate(startOfWeek.getDate() + i);
      week.push(day);
    }
    return week;
  };

  const getViewTitle = () => {
    if (currentView === "day") {
      return formatDateToIndian(currentDate, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } else if (currentView === "week") {
      const weekDates = getWeekDates(currentDate);
      const start = formatDateToIndian(weekDates[0], {
        month: "short",
        day: "numeric",
      });
      const end = formatDateToIndian(weekDates[6], {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      return `${start} - ${end}`;
    } else {
      return `${months[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
    }
  };

  const renderCalendarDays = () => {
    const daysInMonth = getDaysInMonth(currentDate);
    const firstDay = getFirstDayOfMonth(currentDate);
    const days = [];

    // Empty cells for days before the first day of the month
    for (let i = 0; i < firstDay; i++) {
      days.push(
        <div key={`empty-${i}`} className="h-32 border border-gray-100"></div>
      );
    }

    // Days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth(),
        day
      );
      const dateString = formatDate(date);
      const dayBookings = getBookingsForDate(dateString);
      const isToday = dateString === formatDate(new Date());

      days.push(
        <div
          key={day}
          className={`h-24 sm:h-32 border border-gray-100 p-1 overflow-visible min-w-[85px] sm:min-w-0 ${
            isToday ? "bg-blue-50" : "bg-white"
          }`}
        >
          <div
            className={`text-sm font-medium mb-1 ${
              isToday ? "text-blue-600" : "text-gray-700"
            }`}
          >
            {day}
          </div>
          <div
            className={`space-y-1 ${
              dayBookings.length > 2 ? "overflow-y-scroll h-18 sm:h-24" : ""
            }`}
            style={
              dayBookings.length > 2
                ? {
                    scrollbarWidth: "none",
                    msOverflowStyle: "none",
                  }
                : {}
            }
          >
            {dayBookings.map((dayBooking, index) => (
              <div
                key={`${dayBooking.booking.id}-${index}`}
                onClick={() => setSelectedBooking(dayBooking.booking)}
                className={`
                  text-xs p-1 cursor-pointer transition-all hover:shadow-md text-white
                  ${dayBooking.isStart && dayBooking.isEnd ? "rounded-md" : ""}
                  ${
                    dayBooking.isStart && !dayBooking.isEnd
                      ? "rounded-l-md rounded-r-none -mr-px"
                      : ""
                  }
                  ${
                    dayBooking.isEnd && !dayBooking.isStart
                      ? "rounded-r-md rounded-l-none -ml-px"
                      : ""
                  }
                  ${dayBooking.isMiddle ? "rounded-none -mx-px" : ""}
                  ${getPropertyColor(
                    dayBooking.booking.property_name,
                    dayBooking.booking.status
                  )}
                `}
              >
                {dayBookings.length > 1 ? (
                  <span className="font-semibold">
                    {index + 1}. {dayBooking.booking.property_name}
                    {dayBooking.booking.check_in_time && dayBooking.isStart && (
                      <span className="ml-1 text-xs opacity-90">
                        ({dayBooking.booking.check_in_time})
                      </span>
                    )}
                    {dayBooking.booking.check_out_time && dayBooking.isEnd && (
                      <span className="ml-1 text-xs opacity-90">
                        ({dayBooking.booking.check_out_time})
                      </span>
                    )}
                  </span>
                ) : (
                  <div>
                    <div className="font-semibold truncate">
                      {dayBooking.booking.property_name}
                    </div>
                    <div className="truncate text-xs opacity-90">
                      {dayBooking.booking.customer_name}
                      {dayBooking.booking.check_in_time &&
                        dayBooking.isStart && (
                          <span className="ml-1">
                            ({dayBooking.booking.check_in_time})
                          </span>
                        )}
                      {dayBooking.booking.check_out_time &&
                        dayBooking.isEnd && (
                          <span className="ml-1">
                            ({dayBooking.booking.check_out_time})
                          </span>
                        )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    return days;
  };

  const BookingPopup = () => {
    if (!selectedBooking) return null;

    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between p-4 border-b">
            <h3 className="text-lg font-semibold text-gray-800">
              Booking Details
            </h3>
            <button
              onClick={() => setSelectedBooking(null)}
              className="p-1 hover:bg-gray-100 rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 space-y-4">
            <div className="flex items-center gap-3">
              <Home className="w-5 h-5 text-blue-600" />
              <div>
                <p className="font-semibold text-gray-800">
                  {selectedBooking.property_name}
                </p>
                <p className="text-sm text-gray-600">
                  {selectedBooking.booking_type === "room"
                    ? "Room"
                    : "Property"}
                </p>
              </div>
            </div>

            {selectedBooking.booking_type === "room" &&
              selectedBooking.room_type && (
                <div className="flex items-center gap-3">
                  <MapPin className="w-5 h-5 text-indigo-600" />
                  <div>
                    <p className="font-semibold text-gray-800">
                      {selectedBooking.room_type}
                    </p>
                    <p className="text-sm text-gray-600">Room Type</p>
                  </div>
                </div>
              )}

            <div className="flex items-center gap-3">
              <User className="w-5 h-5 text-green-600" />
              <div>
                <p className="font-semibold text-gray-800">
                  {selectedBooking.customer_name || selectedBooking.guest_name}
                </p>
                <p className="text-sm text-gray-600">Guest Name</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-purple-600" />
              <div>
                <p className="font-semibold text-gray-800">
                  {formatDateToIndian(selectedBooking.check_in_date)}
                  {selectedBooking.check_out_date &&
                    selectedBooking.check_out_date !==
                      selectedBooking.check_in_date && (
                      <span>
                        {" "}
                        - {formatDateToIndian(selectedBooking.check_out_date)}
                      </span>
                    )}
                </p>
                <p className="text-sm text-gray-600">
                  {selectedBooking.check_out_date &&
                  selectedBooking.check_out_date !==
                    selectedBooking.check_in_date
                    ? "Check-in - Check-out"
                    : "Check-in Date"}
                </p>
              </div>
            </div>

            {selectedBooking.check_in_time && (
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-orange-600" />
                <div>
                  <p className="font-semibold text-gray-800">
                    {selectedBooking.check_in_time}
                    {selectedBooking.check_out_time && (
                      <span> - {selectedBooking.check_out_time}</span>
                    )}
                  </p>
                  <p className="text-sm text-gray-600">Time</p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <div
                className={`w-5 h-5 rounded-full ${
                  selectedBooking.status === "booked"
                    ? "bg-blue-500"
                    : selectedBooking.status === "checked_in"
                    ? "bg-green-500"
                    : "bg-gray-500"
                }`}
              ></div>
              <div>
                <p className="font-semibold text-gray-800 capitalize">
                  {selectedBooking.status === "confirmed"
                    ? "Booked"
                    : selectedBooking.status.replace("_", " ")}
                </p>
                <p className="text-sm text-gray-600">Status</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-green-600 font-bold text-lg">₹</span>
              <div>
                <p className="font-semibold text-gray-800">
                  ₹{selectedBooking.rate.toLocaleString()}
                </p>
                <p className="text-sm text-gray-600">Total Amount</p>
              </div>
            </div>

            {(selectedBooking.phone || selectedBooking.email) && (
              <div className="border-t pt-4">
                <h4 className="font-semibold text-gray-800 mb-2">
                  Contact Information
                </h4>
                {selectedBooking.phone && (
                  <p className="text-sm text-gray-600">
                    Phone: {selectedBooking.phone}
                  </p>
                )}
                {selectedBooking.email && (
                  <p className="text-sm text-gray-600">
                    Email: {selectedBooking.email}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (loading || permissionsLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="text-lg font-medium text-gray-600">
            Loading Calendar...
          </p>
        </div>
      </div>
    );
  }

  return (
    <PermissionGuard module="booking_calender" action="view">
      <style>{`
        .overflow-y-auto::-webkit-scrollbar {
          width: 8px;
        }
        .overflow-y-auto::-webkit-scrollbar-track {
          background: #F7FAFC;
        }
        .overflow-y-auto::-webkit-scrollbar-thumb {
          background: #CBD5E0;
          border-radius: 4px;
        }
        .overflow-y-auto::-webkit-scrollbar-thumb:hover {
          background: #A0AEC0;
        }
      `}</style>
      <div className="min-h-screen bg-gray-50 p-2 sm:p-4">
        <div className=" mx-auto">
          {/* Header */}
          <div className="bg-white rounded-lg shadow-sm border p-3 sm:p-6 mb-4 sm:mb-6">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="p-2 sm:p-3 bg-blue-100 rounded-lg">
                  <Calendar className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600" />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-gray-800">
                    Booking Calendar
                  </h1>
                  <p className="text-sm sm:text-base text-gray-600">
                    Manage your property bookings
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 w-full lg:w-auto">
                {/* Booking Type Switches */}
                <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                  <label className="flex items-center gap-2 text-sm">
                    <div className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showPropertyBookings}
                        onChange={(e) =>
                          setShowPropertyBookings(e.target.checked)
                        }
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </div>
                    <span>Properties</span>
                  </label>
                  {roomMasterEnabled && (
                    <label className="flex items-center gap-2 text-sm">
                      <div className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showRoomBookings}
                          onChange={(e) =>
                            setShowRoomBookings(e.target.checked)
                          }
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      </div>
                      <span>Rooms</span>
                    </label>
                  )}
                </div>

                {/* Property Filter Dropdown */}
                {availableProperties.length > 0 && (
                  <div className="relative w-full sm:w-auto">
                    <button
                      onClick={() =>
                        setShowPropertyDropdown(!showPropertyDropdown)
                      }
                      className="w-full sm:w-48 px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent flex items-center justify-between"
                    >
                      <span className="truncate">
                        {selectedProperties.length === 0
                          ? "All Properties"
                          : selectedProperties.length === 1
                          ? selectedProperties[0]
                          : `${selectedProperties.length} Properties`}
                      </span>
                      <ChevronDown className="w-4 h-4 ml-2 flex-shrink-0" />
                    </button>

                    {showPropertyDropdown && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-300 rounded-lg shadow-lg z-50 max-h-60 overflow-y-auto">
                        <div
                          className="px-3 py-2 text-sm hover:bg-gray-50 cursor-pointer flex items-center justify-between"
                          onClick={() => {
                            setSelectedProperties([]);
                            setShowPropertyDropdown(false);
                          }}
                        >
                          <span>All Properties</span>
                          {selectedProperties.length === 0 && (
                            <Check className="w-4 h-4 text-blue-600" />
                          )}
                        </div>
                        {availableProperties.map((property) => (
                          <div
                            key={property}
                            className="px-3 py-2 text-sm hover:bg-gray-50 cursor-pointer flex items-center justify-between"
                            onClick={() => {
                              const isSelected =
                                selectedProperties.includes(property);
                              if (isSelected) {
                                setSelectedProperties((prev) =>
                                  prev.filter((p) => p !== property)
                                );
                              } else {
                                setSelectedProperties((prev) => [
                                  ...prev,
                                  property,
                                ]);
                              }
                            }}
                          >
                            <span className="truncate">{property}</span>
                            {selectedProperties.includes(property) && (
                              <Check className="w-4 h-4 text-blue-600 flex-shrink-0" />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* View Filter Buttons */}
                <div className="flex bg-gray-100 rounded-lg p-1 w-full sm:w-auto">
                  {["day", "week", "month"].map((view) => (
                    <button
                      key={view}
                      onClick={() =>
                        setCurrentView(view as "day" | "week" | "month")
                      }
                      className={`flex-1 sm:flex-none px-2 sm:px-3 py-1 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                        currentView === view
                          ? "bg-white text-blue-600 shadow-sm"
                          : "text-gray-600 hover:text-gray-800"
                      }`}
                    >
                      {view.charAt(0).toUpperCase() + view.slice(1)}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto justify-between sm:justify-start">
                  <button
                    onClick={() => navigateDate("prev")}
                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <h2 className="text-sm sm:text-xl font-semibold text-gray-800 text-center flex-1 sm:min-w-[200px] lg:min-w-[250px]">
                    {getViewTitle()}
                  </h2>

                  <button
                    onClick={() => navigateDate("next")}
                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Calendar */}
          <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
            {currentView === "month" && (
              <>
                {/* Mobile Month View */}
                <div className="block sm:hidden">
                  <div className="overflow-x-auto">
                    <div className="min-w-[600px]">
                      {/* Week days header */}
                      <div className="grid grid-cols-7 bg-gray-50 border-b">
                        {weekDays.map((day) => (
                          <div
                            key={day}
                            className="p-3 text-center font-semibold text-gray-700 border-r last:border-r-0 text-sm min-w-[85px]"
                          >
                            {day}
                          </div>
                        ))}
                      </div>
                      {/* Calendar grid */}
                      <div className="grid grid-cols-7">
                        {renderCalendarDays()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Desktop Month View */}
                <div className="hidden sm:block">
                  {/* Week days header */}
                  <div className="grid grid-cols-7 bg-gray-50 border-b">
                    {weekDays.map((day) => (
                      <div
                        key={day}
                        className="p-4 text-center font-semibold text-gray-700 border-r last:border-r-0 text-sm"
                      >
                        {day}
                      </div>
                    ))}
                  </div>
                  {/* Calendar grid */}
                  <div className="grid grid-cols-7">{renderCalendarDays()}</div>
                </div>
              </>
            )}

            {currentView === "week" && (
              <>
                {/* Mobile Week View */}
                <div className="block sm:hidden">
                  <div className="overflow-x-auto">
                    <div className="min-w-[600px]">
                      <div className="grid grid-cols-7 bg-gray-50 border-b">
                        {getWeekDates(currentDate).map((date, index) => (
                          <div
                            key={index}
                            className="p-3 text-center font-semibold text-gray-700 border-r last:border-r-0 min-w-[85px]"
                          >
                            <div className="text-sm">{weekDays[index]}</div>
                            <div className="text-sm font-normal">
                              {date.getDate()}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div
                        className="overflow-y-auto"
                        style={{
                          maxHeight: "350px",
                          scrollbarWidth: "thin",
                          scrollbarColor: "#CBD5E0 #F7FAFC",
                        }}
                      >
                        <div className="grid grid-cols-7">
                          {(() => {
                            const weekDates = getWeekDates(currentDate);
                            const weekBookingsMap =
                              getWeekBookingsWithPositions(weekDates);

                            return weekDates.map((date, index) => {
                              const dateString = formatDate(date);
                              const dayBookings =
                                weekBookingsMap.get(dateString) || [];
                              const isToday =
                                dateString === formatDate(new Date());
                              return (
                                <div
                                  key={index}
                                  className={`border border-gray-100 p-1 relative min-w-[85px] ${
                                    isToday ? "bg-blue-50" : "bg-white"
                                  }`}
                                >
                                  <div className="space-y-1">
                                    {dayBookings.map(
                                      (dayBooking, bookingIndex) =>
                                        dayBooking ? (
                                          <div
                                            key={`${dayBooking.booking.id}-${bookingIndex}`}
                                            onClick={() =>
                                              setSelectedBooking(
                                                dayBooking.booking
                                              )
                                            }
                                            className={`text-xs p-2 cursor-pointer transition-all duration-300 h-12 text-white ${
                                              dayBooking.isStart &&
                                              dayBooking.isEnd
                                                ? "rounded-lg"
                                                : dayBooking.isStart &&
                                                  !dayBooking.isEnd
                                                ? "rounded-l-lg rounded-r-none -mr-px"
                                                : dayBooking.isEnd &&
                                                  !dayBooking.isStart
                                                ? "rounded-r-lg rounded-l-none -ml-px"
                                                : "rounded-none -mx-px"
                                            } ${getPropertyColor(
                                              dayBooking.booking.property_name,
                                              dayBooking.booking.status
                                            )}`}
                                          >
                                            <div className="font-semibold truncate text-xs">
                                              {dayBooking.booking.property_name}
                                            </div>
                                            <div className="truncate text-xs opacity-90">
                                              {dayBooking.booking.customer_name}
                                            </div>
                                          </div>
                                        ) : (
                                          <div
                                            key={`empty-${bookingIndex}`}
                                            className="text-xs p-2 mb-1 invisible h-12"
                                          >
                                            <div className="font-semibold">
                                              .
                                            </div>
                                          </div>
                                        )
                                    )}
                                  </div>
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Desktop Week View */}
                <div className="hidden sm:block">
                  <div className="grid grid-cols-7 bg-gray-50 border-b">
                    {getWeekDates(currentDate).map((date, index) => (
                      <div
                        key={index}
                        className="p-4 text-center font-semibold text-gray-700 border-r last:border-r-0"
                      >
                        <div className="text-sm">{weekDays[index]}</div>
                        <div className="text-sm font-normal">
                          {date.getDate()}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div
                    className="overflow-y-auto"
                    style={{
                      maxHeight: "80vh",
                      scrollbarWidth: "thin",
                      scrollbarColor: "#CBD5E0 #F7FAFC",
                    }}
                  >
                    <div className="grid grid-cols-7">
                      {(() => {
                        const weekDates = getWeekDates(currentDate);
                        const weekBookingsMap =
                          getWeekBookingsWithPositions(weekDates);

                        return weekDates.map((date, index) => {
                          const dateString = formatDate(date);
                          const dayBookings =
                            weekBookingsMap.get(dateString) || [];
                          const isToday = dateString === formatDate(new Date());
                          return (
                            <div
                              key={index}
                              className={`border border-gray-100 p-1 relative ${
                                isToday ? "bg-blue-50" : "bg-white"
                              }`}
                            >
                              <div className="space-y-1">
                                {dayBookings.map((dayBooking, bookingIndex) =>
                                  dayBooking ? (
                                    <div
                                      key={`${dayBooking.booking.id}-${bookingIndex}`}
                                      onClick={() =>
                                        setSelectedBooking(dayBooking.booking)
                                      }
                                      className={`text-xs p-1 sm:p-2 cursor-pointer transition-all duration-300 h-10 sm:h-12 text-white ${
                                        dayBooking.isStart && dayBooking.isEnd
                                          ? "rounded-lg"
                                          : dayBooking.isStart &&
                                            !dayBooking.isEnd
                                          ? "rounded-l-lg rounded-r-none -mr-px"
                                          : dayBooking.isEnd &&
                                            !dayBooking.isStart
                                          ? "rounded-r-lg rounded-l-none -ml-px"
                                          : "rounded-none -mx-px"
                                      } ${getPropertyColor(
                                        dayBooking.booking.property_name,
                                        dayBooking.booking.status
                                      )}`}
                                    >
                                      <div className="font-semibold truncate">
                                        {dayBooking.booking.property_name}
                                      </div>
                                      <div className="truncate text-xs opacity-90">
                                        {dayBooking.booking.customer_name}
                                        {dayBooking.booking.check_in_time &&
                                          dayBooking.isStart && (
                                            <span className="ml-1">
                                              (
                                              {dayBooking.booking.check_in_time}
                                              )
                                            </span>
                                          )}
                                        {dayBooking.booking.check_out_time &&
                                          dayBooking.isEnd && (
                                            <span className="ml-1">
                                              (
                                              {
                                                dayBooking.booking
                                                  .check_out_time
                                              }
                                              )
                                            </span>
                                          )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div
                                      key={`empty-${bookingIndex}`}
                                      className="text-xs p-1 sm:p-2 mb-1 invisible h-10 sm:h-12"
                                    >
                                      <div className="font-semibold">.</div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </div>
              </>
            )}

            {currentView === "day" && (
              <div className="p-3 sm:p-6">
                <div
                  className={`rounded-lg p-3 sm:p-4 mb-4 ${
                    formatDate(currentDate) === formatDate(new Date())
                      ? "bg-blue-50"
                      : "bg-gray-50"
                  }`}
                >
                  <h3 className="text-base sm:text-lg font-semibold mb-4">
                    Bookings for{" "}
                    {formatDateToIndian(currentDate, {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </h3>
                  {getBookingsForDate(formatDate(currentDate)).length === 0 ? (
                    <p className="text-gray-500">No bookings for this day</p>
                  ) : (
                    <div className="space-y-3">
                      {getBookingsForDate(formatDate(currentDate)).map(
                        (dayBooking, index) => (
                          <div
                            key={`${dayBooking.booking.id}-${index}`}
                            onClick={() =>
                              setSelectedBooking(dayBooking.booking)
                            }
                            className={`p-3 sm:p-4 rounded-lg cursor-pointer transition-all hover:shadow-md text-white ${getPropertyColor(
                              dayBooking.booking.property_name,
                              dayBooking.booking.status
                            )}`}
                          >
                            <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                              <div className="flex-1">
                                <h4 className="font-semibold text-sm sm:text-base">
                                  {dayBooking.booking.property_name}
                                </h4>
                              </div>
                              <div className="text-left sm:text-right">
                                <p className="font-semibold text-sm sm:text-base">
                                  ₹{dayBooking.booking.rate.toLocaleString()}
                                </p>
                                <p className="text-xs sm:text-sm opacity-90 capitalize">
                                  {dayBooking.booking.status.replace("_", " ")}
                                </p>
                              </div>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Legend */}
          {/* <div className="mt-4 sm:mt-6 bg-white rounded-lg shadow-sm border p-3 sm:p-4">
            <h3 className="font-semibold text-gray-800 mb-3 text-sm sm:text-base">
              Color Legend
            </h3>
            <div className="space-y-3">
              <div>
                <p className="text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  Property Colors:
                </p>
                <p className="text-xs text-gray-600">
                  Each property has a unique color. Multi-day bookings maintain
                  the same color across all days.
                </p>
              </div>
              <div>
                <p className="text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  Status Override:
                </p>
                <div className="flex flex-wrap gap-3 sm:gap-4">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 sm:w-4 sm:h-4 bg-green-500 rounded"></div>
                    <span className="text-xs sm:text-sm text-gray-600">
                      Checked In
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 sm:w-4 sm:h-4 bg-gray-500 rounded"></div>
                    <span className="text-xs sm:text-sm text-gray-600">
                      Checked Out
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div> */}
        </div>

        <BookingPopup />

        {/* Click outside to close dropdown */}
        {showPropertyDropdown && (
          <div
            className="fixed inset-0 z-40"
            onClick={() => setShowPropertyDropdown(false)}
          />
        )}
      </div>
    </PermissionGuard>
  );
};

export default CustomBookingCalendar;
