import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Home,
  User,
  Clock,
  CalendarDays,
} from "lucide-react";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateToIndian } from "@/utils/dateFormat";

interface Booking {
  id: string;
  customer_name: string;
  property_name: string;
  check_in_date: string;
  check_out_date?: string;
  check_in_time?: string;
  check_out_time?: string;
  status: string;
  rate: number;
}

const BookingCalendar = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [showTodayBookings, setShowTodayBookings] = useState(false);
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  useEffect(() => {
    // Set loading to true whenever the date changes to show feedback
    setLoading(true);
    fetchBookings();
  }, [currentDate]);

  const fetchBookings = async () => {
    try {
      const startOfMonth = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth(),
        1
      );
      const endOfMonth = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth() + 1,
        0
      );
      const startStr = startOfMonth.toISOString().split("T")[0];
      const endStr = endOfMonth.toISOString().split("T")[0];

      // Fetch bookings that overlap with current month
      const { data, error } = await supabase
        .from("property_bookings")
        .select("*")
        .lte("check_in_date", endStr)
        .or(`check_out_date.gte.${startStr},check_out_date.is.null`)
        .in("status", ["booked", "checked_in", "checked_out"])
        .order("check_in_date");

      if (error) throw error;
      console.log("Fetched bookings:", data); // Debug log
      setBookings(data || []);
    } catch (error) {
      console.error("Error fetching bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const getDaysInMonth = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    // Use 0 for Sunday, 1 for Monday, etc. consistent with getDay()
    const startingDayOfWeek = firstDay.getDay();

    const days = [];

    // Fill in the blank days for the grid view
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }

    // Add all the actual days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day));
    }

    return days;
  };

  const getBookingsForDate = (date: Date | null) => {
    if (!date) return [];
    const dateStr = date.toISOString().split("T")[0];
    const filtered = bookings.filter((booking) => {
      const checkIn = booking.check_in_date;
      let checkOut = booking.check_out_date || booking.check_in_date;

      // Handle invalid data: if checkout is before checkin, use checkin date
      if (checkOut < checkIn) {
        console.warn(
          `Invalid booking data: checkout (${checkOut}) before checkin (${checkIn}) for booking ${booking.id}`
        );
        checkOut = checkIn;
      }

      const isInRange = dateStr >= checkIn && dateStr <= checkOut;

      // Debug log
      if (dateStr.includes("2025-10-07") || dateStr.includes("2025-10-05")) {
        console.log(
          `Date: ${dateStr}, Booking: ${booking.id}, CheckIn: ${checkIn}, CheckOut: ${checkOut}, InRange: ${isInRange}`
        );
      }

      return isInRange;
    });

    return filtered.sort((a, b) => {
      const timeA = a.check_in_time || "00:00";
      const timeB = b.check_in_time || "00:00";
      return timeA.localeCompare(timeB);
    });
  };

  const getBookingDisplayType = (booking: Booking, currentDate: string) => {
    const checkIn = booking.check_in_date;
    let checkOut = booking.check_out_date || booking.check_in_date;

    // Handle invalid data
    if (checkOut < checkIn) {
      checkOut = checkIn;
    }

    if (currentDate === checkIn && currentDate === checkOut) return "single";
    if (currentDate === checkIn) return "start";
    if (currentDate === checkOut) return "end";
    return "middle";
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case "booked":
        return "border-l-4 border-blue-500 bg-blue-50/50 hover:bg-blue-100/60";
      case "checked_in":
        return "border-l-4 border-green-500 bg-green-50/50 hover:bg-green-100/60";
      case "checked_out":
        return "border-l-4 border-gray-400 bg-gray-50/50 hover:bg-gray-100/60";
      default:
        return "border-l-4 border-gray-400 bg-gray-50/50 hover:bg-gray-100/60";
    }
  };

  const navigateMonth = (direction: "prev" | "next") => {
    setCurrentDate((prev) => {
      const newDate = new Date(prev);
      newDate.setDate(1); // Set to the first of the month to avoid day-of-month issues
      if (direction === "prev") {
        newDate.setMonth(prev.getMonth() - 1);
      } else {
        newDate.setMonth(prev.getMonth() + 1);
      }
      return newDate;
    });
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  const getTodayBookings = () => {
    const today = new Date().toISOString().split("T")[0];
    return bookings
      .filter((booking) => booking.check_in_date === today)
      .sort((a, b) => {
        const timeA = a.check_in_time || "00:00";
        const timeB = b.check_in_time || "00:00";
        return timeA.localeCompare(timeB);
      });
  };

  const toggleTodayBookings = () => {
    setShowTodayBookings(!showTodayBookings);
  };

  const monthNames = [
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

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  if (loading || permissionsLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="text-lg font-medium text-gray-600">
            Loading Bookings...
          </p>
        </div>
      </div>
    );
  }

  return (
    <PermissionGuard module="booking_calender" action="view">
      <div className="min-h-screen bg-gray-50/50">
        <div className="container mx-auto p-4 md:p-6">
          {/* === HEADER === */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-white border rounded-lg shadow-sm">
                <CalendarDays className="w-7 h-7 text-blue-600" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-800">
                  Booking Calendar
                </h1>
                <p className="text-gray-500">
                  A visual overview of property bookings.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between md:justify-end gap-2">
              <Button variant="outline" onClick={goToToday}>
                <Calendar className="w-4 h-4 mr-2" /> Today
              </Button>
              <Button variant="outline" onClick={toggleTodayBookings}>
                <CalendarDays className="w-4 h-4 mr-2" /> Today Bookings
              </Button>
              <div className="flex items-center gap-1 bg-white border rounded-lg p-1 shadow-sm">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigateMonth("prev")}
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-5 h-5" />
                </Button>
                <span className="w-32 text-center font-semibold text-gray-700">
                  {monthNames[currentDate.getMonth()]}{" "}
                  {currentDate.getFullYear()}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigateMonth("next")}
                  aria-label="Next month"
                >
                  <ChevronRight className="w-5 h-5" />
                </Button>
              </div>
            </div>
          </div>

          {/* === MAIN CONTENT === */}
          <div className="flex flex-col lg:flex-row gap-6">
            {/* === CALENDAR CARD === */}
            <div
              className={`${
                showTodayBookings ? "lg:w-2/3" : "w-full"
              } transition-all duration-300`}
            >
              <Card className="overflow-hidden border-gray-200 shadow-md">
                {/* Day Headers for Desktop View */}
                <div className="hidden md:grid grid-cols-7 bg-gray-100 border-b-2">
                  {dayNames.map((day) => (
                    <div
                      key={day}
                      className="p-3 text-center font-semibold text-sm text-gray-600 tracking-wider"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                {/* Calendar Grid - Responsive */}
                <div className="grid grid-cols-1 md:grid-cols-7">
                  {getDaysInMonth().map((date, index) => {
                    const dayBookings = getBookingsForDate(date);
                    const isToday =
                      date && date.toDateString() === new Date().toDateString();
                    const isPast = date && date < new Date() && !isToday;

                    if (!date) {
                      // Render empty cells only for the desktop grid
                      return (
                        <div
                          key={`empty-${index}`}
                          className="hidden md:block border-r border-b bg-gray-50/50"
                        ></div>
                      );
                    }

                    return (
                      <div
                        key={index}
                        className={`relative min-h-[160px] p-2 border-b border-gray-200 md:border-r transition-colors duration-200 group ${
                          isToday ? "bg-blue-50" : "bg-white"
                        } ${isPast ? "opacity-75" : ""} hover:bg-blue-50/50`}
                      >
                        {/* Date Number */}
                        <div
                          className={`flex items-center justify-between mb-2 text-sm font-semibold ${
                            isToday ? "text-blue-700" : "text-gray-700"
                          }`}
                        >
                          <span
                            className={`flex items-center justify-center w-7 h-7 rounded-full ${
                              isToday ? "bg-blue-600 text-white font-bold" : ""
                            }`}
                          >
                            {date.getDate()}
                          </span>
                          {dayBookings.length > 0 && (
                            <Badge
                              variant="secondary"
                              className="text-xs bg-gray-200 text-gray-600 hover:bg-gray-300"
                            >
                              {dayBookings.length}
                            </Badge>
                          )}
                        </div>

                        {/* Bookings Container with Scroll & Fade */}
                        <div className="relative space-y-1 max-h-[120px] overflow-y-auto pr-1">
                          {dayBookings.map((booking) => {
                            const dateStr = date.toISOString().split("T")[0];
                            const displayType = getBookingDisplayType(
                              booking,
                              dateStr
                            );
                            const isCheckInDay =
                              dateStr === booking.check_in_date;
                            const isCheckOutDay =
                              dateStr === booking.check_out_date;

                            return (
                              <div
                                key={`${booking.id}-${dateStr}`}
                                className={`relative text-xs p-2 transition-all duration-200 cursor-pointer ${
                                  booking.status === "booked"
                                    ? "bg-blue-100 border-l-4 border-blue-500"
                                    : booking.status === "checked_in"
                                    ? "bg-green-100 border-l-4 border-green-500"
                                    : "bg-gray-100 border-l-4 border-gray-400"
                                } ${
                                  displayType === "single"
                                    ? "rounded-md"
                                    : displayType === "start"
                                    ? "rounded-l-md"
                                    : displayType === "end"
                                    ? "rounded-r-md"
                                    : "rounded-none"
                                } hover:opacity-80`}
                                title={`${booking.property_name} - ${booking.customer_name} (${booking.status})`}
                              >
                                {/* Booking bar for multi-day visual */}
                                {displayType !== "single" && (
                                  <div
                                    className={`absolute top-0 left-0 right-0 h-1 ${
                                      booking.status === "booked"
                                        ? "bg-blue-500"
                                        : booking.status === "checked_in"
                                        ? "bg-green-500"
                                        : "bg-gray-400"
                                    }`}
                                  ></div>
                                )}

                                <div className="font-semibold text-gray-800 truncate text-xs">
                                  {isCheckInDay && "▶ "}
                                  {booking.property_name}
                                  {isCheckOutDay && " ◀"}
                                </div>

                                <div className="truncate text-gray-600 text-xs mt-0.5">
                                  {booking.customer_name}
                                </div>

                                {isCheckInDay && booking.check_in_time && (
                                  <div className="text-xs text-blue-600 font-medium mt-0.5">
                                    In: {booking.check_in_time}
                                  </div>
                                )}

                                {isCheckOutDay && booking.check_out_time && (
                                  <div className="text-xs text-red-600 font-medium mt-0.5">
                                    Out: {booking.check_out_time}
                                  </div>
                                )}

                                {!isCheckInDay && !isCheckOutDay && (
                                  <div className="text-xs text-gray-500 mt-0.5 font-medium">
                                    Staying
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>

            {/* === TODAY BOOKINGS SIDEBAR === */}
            {showTodayBookings && (
              <div className="lg:w-1/3">
                <Card className="border-gray-200 shadow-md">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <CalendarDays className="w-5 h-5 text-blue-600" />
                        Today's Bookings
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={toggleTodayBookings}
                        className="lg:hidden"
                      >
                        ×
                      </Button>
                    </CardTitle>
                    <p className="text-sm text-gray-500">
                      {formatDateToIndian(new Date(), {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
                  </CardHeader>
                  <CardContent className="pt-0">
                    {getTodayBookings().length === 0 ? (
                      <div className="text-center py-8 text-gray-500">
                        <CalendarDays className="w-12 h-12 mx-auto mb-3 opacity-50" />
                        <p>No bookings for today</p>
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-[600px] overflow-y-auto">
                        {getTodayBookings().map((booking) => (
                          <div
                            key={booking.id}
                            className={`p-4 rounded-lg transition-all duration-200 ${getStatusClass(
                              booking.status
                            )}`}
                          >
                            <div className="flex items-start justify-between mb-2">
                              <div className="font-semibold text-gray-800 flex items-center gap-2">
                                <Home className="w-4 h-4 flex-shrink-0" />
                                <span className="truncate">
                                  {booking.property_name}
                                </span>
                              </div>
                              <Badge
                                variant="secondary"
                                className={`text-xs ${
                                  booking.status === "booked"
                                    ? "bg-blue-100 text-blue-700"
                                    : booking.status === "checked_in"
                                    ? "bg-green-100 text-green-700"
                                    : "bg-gray-100 text-gray-700"
                                }`}
                              >
                                {booking.status.replace("_", " ")}
                              </Badge>
                            </div>

                            <div className="space-y-2 text-sm text-gray-600">
                              <div className="flex items-center gap-2">
                                <User className="w-4 h-4 flex-shrink-0" />
                                <span className="truncate">
                                  {booking.customer_name}
                                </span>
                              </div>

                              {booking.check_in_time && (
                                <div className="flex items-center gap-2">
                                  <Clock className="w-4 h-4 flex-shrink-0" />
                                  <span>{booking.check_in_time}</span>
                                </div>
                              )}

                              <div className="flex items-center gap-2 font-medium text-green-600">
                                <span>₹{booking.rate}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </div>

          {/* === LEGEND === */}
          <Card className="mt-6">
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
                <span className="text-sm font-semibold text-gray-700">
                  Status Legend:
                </span>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                  <span className="text-sm text-gray-600">Booked</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-green-500"></div>
                  <span className="text-sm text-gray-600">Checked In</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-gray-400"></div>
                  <span className="text-sm text-gray-600">Checked Out</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </PermissionGuard>
  );
};

export default BookingCalendar;
