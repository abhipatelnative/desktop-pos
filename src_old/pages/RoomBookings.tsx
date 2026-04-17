import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Calendar,
  Clock,
  User,
  Mail,
  Phone,
  MessageCircle,
  Search,
  Plus,
  Bed,
  X,
  Receipt,
  Download,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import PaymentModal from "@/components/PaymentModal";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";

import jsPDF from "jspdf";
import { formatDateToIndian } from "@/utils/dateFormat";

interface RoomBooking {
  id: string;
  room_id: string;
  customer_id?: string;
  guest_name: string;
  guest_email?: string;
  guest_phone?: string;
  guest_whatsapp?: string;
  guest_address?: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time?: string;
  check_out_time?: string;
  adults: number;
  children: number;
  rate: number;
  advance_amount: number;
  discount_percentage: number;
  tax_percentage: number;
  total_amount: number;
  status: string;
  room_number: string;
  room_type: string;
  property_name: string;
  created_at: string;
  booking_group_id?: string;
  customers?: {
    id: string;
    name: string;
    email?: string;
    contact?: string;
    whatsapp?: string;
    address?: string;
  };
}

interface GroupedBooking {
  id: string;
  bookings: RoomBooking[];
  guest_name: string;
  guest_email?: string;
  guest_phone?: string;
  guest_whatsapp?: string;
  check_in_date: string;
  check_out_date: string;
  adults: number;
  children: number;
  total_amount: number;
  status: string;
  property_name: string;
  created_at: string;
  room_numbers: string[];
  customers?: {
    id: string;
    name: string;
    email?: string;
    contact?: string;
    whatsapp?: string;
    address?: string;
  };
}

const RoomBookings = () => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<RoomBooking[]>([]);
  const [groupedBookings, setGroupedBookings] = useState<GroupedBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(12);
  const [paymentModal, setPaymentModal] = useState<{
    isOpen: boolean;
    billing: any;
  }>({ isOpen: false, billing: null });
  const [existingBillings, setExistingBillings] = useState<{
    [key: string]: any;
  }>({});
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  useEffect(() => {
    fetchBookings();
    fetchExistingBillings();
    fetchCompanyConfig();
  }, []);

  useEffect(() => {
    if (bookings.length > 0) {
      groupBookings();
    }
  }, [bookings]);

  const fetchBookings = async () => {
    try {
      const { data, error } = await supabase
        .from("room_bookings")
        .select(
          `
          *,
          customers (
            id,
            name,
            email,
            contact,
            whatsapp,
            address
          )
        `
        )
        .order("created_at", { ascending: false });

      if (error) throw error;
      setBookings(data || []);
    } catch (error) {
      console.error("Error fetching room bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const groupBookings = () => {
    const bookingGroups = new Map<string, RoomBooking[]>();

    bookings.forEach((booking) => {
      const groupKey = booking.booking_group_id || booking.id;
      if (!bookingGroups.has(groupKey)) {
        bookingGroups.set(groupKey, []);
      }
      bookingGroups.get(groupKey)!.push(booking);
    });

    const grouped: GroupedBooking[] = Array.from(bookingGroups.entries()).map(
      ([groupId, bookingList]) => {
        const firstBooking = bookingList[0];
        const totalAmount = bookingList.reduce(
          (sum, booking) => sum + (booking.total_amount || 0),
          0
        );
        const totalAdults = bookingList.reduce(
          (sum, booking) => sum + booking.adults,
          0
        );
        const totalChildren = bookingList.reduce(
          (sum, booking) => sum + booking.children,
          0
        );
        const roomNumbers = bookingList
          .map((booking) => booking.room_number)
          .sort();

        return {
          id: groupId,
          bookings: bookingList,
          guest_name: firstBooking.guest_name,
          guest_email: firstBooking.guest_email,
          guest_phone: firstBooking.guest_phone,
          guest_whatsapp: firstBooking.guest_whatsapp,
          check_in_date: firstBooking.check_in_date,
          check_out_date: firstBooking.check_out_date,
          adults: totalAdults,
          children: totalChildren,
          total_amount: totalAmount,
          status: firstBooking.status,
          property_name: firstBooking.property_name,
          created_at: firstBooking.created_at,
          room_numbers: roomNumbers,
          customers: firstBooking.customers,
        };
      }
    );

    setGroupedBookings(grouped);
  };

  const fetchExistingBillings = async () => {
    try {
      const { data, error } = await supabase.from("room_billing").select(`
          *,
          room_bookings (
            guest_name,
            guest_email,
            guest_phone,
            room_number,
            property_name,
            check_in_date,
            check_out_date
          )
        `);

      if (error) {
        console.log("Room billing table may not exist yet:", error);
        return;
      }

      const billingMap: { [key: string]: any } = {};
      data?.forEach((billing) => {
        billingMap[billing.booking_id] = billing;
      });
      setExistingBillings(billingMap);
    } catch (error) {
      console.error("Error fetching existing billings:", error);
    }
  };

  const fetchCompanyConfig = async () => {
    try {
      const { data, error } = await supabase
        .from("company_configuration")
        .select("setting_key, setting_value");

      if (error) throw error;

      const config: any = {};
      data?.forEach((item) => {
        config[item.setting_key] = item.setting_value;
      });
      setCompanyConfig(config);
    } catch (error) {
      console.error("Error fetching company config:", error);
    }
  };

  const generatePDF = async (booking: RoomBooking, billing: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const balance =
      billing.final_amount - billing.paid_amount - billing.advance_amount;

    // Add background image
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = "/JalsaInn.jpeg";
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      doc.addImage(img, "JPEG", 0, 0, pageWidth, pageHeight, undefined, "FAST");
    } catch (error) {
      console.warn("Could not load background image:", error);
    }

    // Invoice Info
    doc.setFillColor(245, 245, 245);
    doc.rect(20, 55, pageWidth - 40, 35, "F");
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.5);
    doc.rect(20, 55, pageWidth - 40, 35);

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    doc.text(`Invoice #: ${billing.id.slice(0, 8).toUpperCase()}`, 25, 65);
    doc.text(`Date: ${formatDateToIndian(billing.created_at)}`, 25, 72);
    doc.text(`Status: ${billing.payment_status.toUpperCase()}`, 25, 79);
    if (companyConfig.company_gst) {
      doc.text(`GST: ${companyConfig.company_gst}`, 25, 86);
    }

    // Guest Details
    doc.setFillColor(248, 250, 252);
    doc.rect(20, 95, pageWidth - 40, 30, "F");
    doc.setDrawColor(200, 200, 200);
    doc.rect(20, 95, pageWidth - 40, 30);

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("BILL TO:", 25, 107);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(booking.guest_name, 25, 115);
    if (booking.guest_email) doc.text(booking.guest_email, 25, 121);

    // Room Details
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("ROOM:", pageWidth / 2 + 10, 107);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Room ${booking.room_number} - ${booking.property_name}`,
      pageWidth / 2 + 10,
      115
    );
    if (booking.guest_phone)
      doc.text(`Phone: ${booking.guest_phone}`, pageWidth / 2 + 10, 121);

    // Billing Table
    const tableY = 130;
    doc.setFillColor(100, 100, 100);
    doc.rect(20, tableY, pageWidth - 40, 12, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("DESCRIPTION", 25, tableY + 8);
    doc.text("AMOUNT", pageWidth - 50, tableY + 8);

    // Billing Items
    let currentY = tableY + 20;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");

    doc.text(`Room ${booking.room_number} - Accommodation`, 25, currentY);
    doc.text(
      `Rs. ${billing.total_amount.toLocaleString()}`,
      pageWidth - 50,
      currentY,
      { align: "right" }
    );
    currentY += 12;

    if (billing.discount_amount > 0) {
      doc.setTextColor(0, 0, 0);
      doc.text("Discount Applied", 25, currentY);
      doc.text(
        `Rs. ${billing.discount_amount.toLocaleString()}`,
        pageWidth - 50,
        currentY,
        { align: "right" }
      );
      currentY += 12;
    }

    if (billing.tax_amount > 0) {
      doc.setTextColor(0, 0, 0);
      doc.text("Tax Amount", 25, currentY);
      doc.text(
        `Rs. ${billing.tax_amount.toLocaleString()}`,
        pageWidth - 50,
        currentY,
        { align: "right" }
      );
      currentY += 12;
    }

    // Final Amount
    doc.setDrawColor(200, 200, 200);
    doc.line(20, currentY, pageWidth - 20, currentY);
    currentY += 8;

    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("TOTAL AMOUNT:", 25, currentY);
    doc.text(
      `Rs. ${billing.final_amount.toLocaleString()}`,
      pageWidth - 50,
      currentY,
      { align: "right" }
    );
    currentY += 15;

    // Payment Summary
    doc.setFillColor(248, 250, 252);
    doc.rect(20, currentY, pageWidth - 40, 35, "F");
    doc.setDrawColor(200, 200, 200);
    doc.rect(20, currentY, pageWidth - 40, 35);

    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("PAYMENT SUMMARY:", 25, currentY + 10);

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Advance Payment: Rs. ${billing.advance_amount.toLocaleString()}`,
      25,
      currentY + 18
    );
    doc.text(
      `Paid: Rs. ${billing.paid_amount.toLocaleString()}`,
      25,
      currentY + 25
    );
    doc.text(
      `Total Amount: Rs. ${billing.final_amount.toLocaleString()}`,
      25,
      currentY + 32
    );

    // Balance Due
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    if (balance > 0) {
      doc.setTextColor(220, 38, 38);
      doc.text(`BALANCE DUE:`, pageWidth - 80, currentY + 25);
      doc.text(
        `Rs. ${balance.toLocaleString()}`,
        pageWidth - 80,
        currentY + 33
      );
    } else {
      doc.setTextColor(0, 0, 0);
      doc.text("FULLY PAID", pageWidth - 60, currentY + 29);
    }

    // Open PDF in new window
    const pdfBlob = doc.output("blob");
    const pdfUrl = URL.createObjectURL(pdfBlob);
    window.open(pdfUrl, "_blank");
  };

  const updateBookingStatus = async (bookingId: string, status: string) => {
    try {
      const { error } = await supabase
        .from("room_bookings")
        .update({ status })
        .eq("id", bookingId);

      if (error) throw error;
      fetchBookings();
    } catch (error) {
      console.error("Error updating booking status:", error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "confirmed":
        return "bg-blue-100 text-blue-800";
      case "checked_in":
        return "bg-green-100 text-green-800";
      case "checked_out":
        return "bg-gray-100 text-gray-800";
      case "cancelled":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  // Calculate statistics
  const today = new Date();
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const weekStart = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

  const stats = {
    total: groupedBookings.length,
    confirmed: groupedBookings.filter(
      (booking) => booking.status === "confirmed"
    ).length,
    cancelled: groupedBookings.filter(
      (booking) => booking.status === "cancelled"
    ).length,
    today: groupedBookings.filter(
      (booking) => new Date(booking.created_at) >= todayStart
    ).length,
    thisWeek: groupedBookings.filter(
      (booking) => new Date(booking.created_at) >= weekStart
    ).length,
  };

  const filteredBookings = groupedBookings.filter((booking) => {
    const guestName = booking.guest_name || booking.customers?.name || "";
    const guestEmail = booking.guest_email || booking.customers?.email || "";
    const guestPhone = booking.guest_phone || booking.customers?.contact || "";
    const roomNumbers = booking.room_numbers.join(" ");

    const matchesSearch =
      guestName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      roomNumbers.toLowerCase().includes(searchTerm.toLowerCase()) ||
      booking.property_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      guestEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
      guestPhone.includes(searchTerm);

    let matchesFilter = true;
    if (filterStatus === "today") {
      matchesFilter = new Date(booking.created_at) >= todayStart;
    } else if (filterStatus === "week") {
      matchesFilter = new Date(booking.created_at) >= weekStart;
    } else if (filterStatus !== "all") {
      matchesFilter = booking.status === filterStatus;
    }

    return matchesSearch && matchesFilter;
  });

  const handleStatClick = (status: string) => {
    setFilterStatus(status);
    setCurrentPage(1);
  };

  // Pagination logic
  const totalPages = Math.ceil(filteredBookings.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentBookings = filteredBookings.slice(startIndex, endIndex);

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterStatus]);

  if (loading || permissionsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading room bookings...</div>
      </div>
    );
  }

  return (
    <PermissionGuard module="room_booking" action="view">
      <div className="mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
              Room Bookings
            </h1>
            <p className="text-gray-600 mt-1 text-sm sm:text-base">
              Manage room reservations and bookings
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="text-sm px-3 py-1">
              <Bed className="w-4 h-4 mr-1" />
              {filteredBookings.length} booking groups
            </Badge>
            {hasPermission("room_booking", "add") && (
              <Button onClick={() => navigate("/room-booking")}>
                <Plus className="w-4 h-4 mr-2" />
                Add Booking
              </Button>
            )}
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
          <Card
            className={`cursor-pointer transition-all duration-200 hover:shadow-md ${
              filterStatus === "all"
                ? "ring-2 ring-blue-500 bg-blue-50"
                : "hover:bg-gray-50"
            }`}
            onClick={() => handleStatClick("all")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-600">Total</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {stats.total}
                  </p>
                </div>
                <Bed className="h-8 w-8 text-blue-600" />
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-200 hover:shadow-md ${
              filterStatus === "confirmed"
                ? "ring-2 ring-blue-500 bg-blue-50"
                : "hover:bg-gray-50"
            }`}
            onClick={() => handleStatClick("confirmed")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-600">Confirmed</p>
                  <p className="text-2xl font-bold text-blue-600">
                    {stats.confirmed}
                  </p>
                </div>
                <Calendar className="h-8 w-8 text-blue-600" />
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-200 hover:shadow-md ${
              filterStatus === "cancelled"
                ? "ring-2 ring-red-500 bg-red-50"
                : "hover:bg-gray-50"
            }`}
            onClick={() => handleStatClick("cancelled")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-600">Cancelled</p>
                  <p className="text-2xl font-bold text-red-600">
                    {stats.cancelled}
                  </p>
                </div>
                <X className="h-8 w-8 text-red-600" />
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-200 hover:shadow-md ${
              filterStatus === "today"
                ? "ring-2 ring-purple-500 bg-purple-50"
                : "hover:bg-gray-50"
            }`}
            onClick={() => handleStatClick("today")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-600">Today</p>
                  <p className="text-2xl font-bold text-purple-600">
                    {stats.today}
                  </p>
                </div>
                <Clock className="h-8 w-8 text-purple-600" />
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-200 hover:shadow-md ${
              filterStatus === "week"
                ? "ring-2 ring-indigo-500 bg-indigo-50"
                : "hover:bg-gray-50"
            }`}
            onClick={() => handleStatClick("week")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-600">This Week</p>
                  <p className="text-2xl font-bold text-indigo-600">
                    {stats.thisWeek}
                  </p>
                </div>
                <TrendingUp className="h-8 w-8 text-indigo-600" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-lg border p-4 mb-6">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
              <Input
                type="text"
                placeholder="Search by guest name, room number, or phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 h-10"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 rounded-md border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm min-w-[120px]"
              >
                <option value="all">All Status</option>
                <option value="confirmed">Confirmed</option>
                <option value="checked_in">Checked In</option>
                <option value="checked_out">Checked Out</option>
                <option value="cancelled">Cancelled</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
              </select>
            </div>
          </div>
        </div>

        {/* Bookings List */}
        <div className="bg-white rounded-lg border overflow-hidden mb-6">
          {loading ? (
            <div className="p-8 text-center">
              <div className="animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-1/4 mx-auto mb-4"></div>
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-16 bg-gray-100 rounded"></div>
                  ))}
                </div>
              </div>
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="p-8 text-center">
              <Bed className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                No room bookings found
              </h3>
              <p className="text-gray-600">
                {searchTerm || filterStatus !== "all"
                  ? "Try adjusting your search or filter criteria."
                  : "Room bookings will appear here when created."}
              </p>
            </div>
          ) : (
            <>
              {/* Table Header - Hidden on mobile */}
              <div className="hidden lg:block bg-gray-50 border-b">
                <div className="grid grid-cols-12 gap-4 p-4 text-sm font-medium text-gray-700">
                  <div className="col-span-3">Guest & Room</div>
                  <div className="col-span-3">Contact</div>
                  <div className="col-span-2">Booking Details</div>
                  <div className="col-span-2">Status & Amount</div>
                  <div className="col-span-2">Actions</div>
                </div>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-gray-200">
                {currentBookings.map((booking, index) => (
                  <div
                    key={booking.id}
                    className={`p-4 hover:bg-gray-50 transition-colors ${
                      booking.bookings.length > 1
                        ? "bg-gradient-to-r from-blue-50 to-indigo-50 border-l-4 border-blue-500"
                        : index % 2 === 0
                        ? "bg-white"
                        : "bg-gray-50/50"
                    }`}
                  >
                    {/* Desktop View */}
                    <div className="hidden lg:grid lg:grid-cols-12 lg:gap-4 lg:items-center">
                      {/* Guest & Room */}
                      <div className="col-span-3">
                        <div className="flex items-center gap-2">
                          <div className="font-medium text-gray-900">
                            {booking.guest_name}
                          </div>
                          {booking.bookings.length > 1 && (
                            <Badge className="bg-blue-100 text-blue-800 text-xs px-2 py-1">
                              Group Booking
                            </Badge>
                          )}
                        </div>
                        <div className="text-sm text-emerald-700 flex items-center gap-1 mt-1">
                          <Bed className="w-3 h-3" />
                          {booking.room_numbers.length > 1
                            ? `Rooms ${booking.room_numbers.join(", ")} - ${
                                booking.property_name
                              }`
                            : `Room ${booking.room_numbers[0]} - ${booking.property_name}`}
                        </div>
                        <div className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                          <Calendar className="w-3 h-3" />
                          {formatDateToIndian(booking.created_at)}
                        </div>
                        {booking.bookings.length > 1 && (
                          <div className="text-xs text-blue-700 font-medium mt-1 flex items-center gap-1">
                            <User className="w-3 h-3" />
                            {booking.bookings.length} rooms • Total ₹
                            {booking.total_amount.toLocaleString()}
                          </div>
                        )}
                      </div>

                      {/* Contact */}
                      <div className="col-span-3">
                        <div className="space-y-1">
                          {(booking.guest_email ||
                            booking.customers?.email) && (
                            <div className="text-sm flex items-center gap-1">
                              <Mail className="w-3 h-3 text-gray-400" />
                              <span className="truncate">
                                {booking.guest_email ||
                                  booking.customers?.email}
                              </span>
                            </div>
                          )}
                          {(booking.guest_phone ||
                            booking.customers?.contact) && (
                            <div className="text-sm flex items-center gap-1">
                              <Phone className="w-3 h-3 text-gray-400" />
                              <span>
                                {booking.guest_phone ||
                                  booking.customers?.contact}
                              </span>
                            </div>
                          )}
                          {(booking.guest_whatsapp ||
                            booking.customers?.whatsapp) && (
                            <div className="text-sm flex items-center gap-1">
                              <MessageCircle className="w-3 h-3 text-gray-400" />
                              <span>
                                {booking.guest_whatsapp ||
                                  booking.customers?.whatsapp}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Booking Details */}
                      <div className="col-span-2">
                        <div className="text-sm">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-gray-400" />
                            {formatDateToIndian(booking.check_in_date)}
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            to {formatDateToIndian(booking.check_out_date)}
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            {booking.adults} adults, {booking.children} children
                          </div>
                        </div>
                      </div>

                      {/* Status & Amount */}
                      <div className="col-span-2">
                        <Badge
                          className={`${getStatusColor(
                            booking.status
                          )} capitalize text-xs mb-1`}
                        >
                          {booking.status.replace("_", " ")}
                        </Badge>
                        <div className="text-sm font-medium text-gray-900">
                          ₹{(booking.total_amount || 0).toLocaleString()}
                        </div>
                        {existingBillings[booking.id] && (
                          <div className="text-xs text-gray-500 mt-1">
                            {existingBillings[booking.id].payment_status ===
                            "paid"
                              ? "Paid"
                              : "Pending"}
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="col-span-2">
                        <div className="flex gap-1">
                          {hasPermission("room_booking", "edit") &&
                            (booking.bookings.some(
                              (b) =>
                                existingBillings[b.id]?.payment_status ===
                                "paid"
                            ) ? (
                              <Button
                                size="sm"
                                className="text-xs px-2 py-1 h-7 bg-green-600"
                                disabled
                              >
                                <Receipt className="w-3 h-3" />
                              </Button>
                            ) : booking.bookings.some(
                                (b) => existingBillings[b.id]
                              ) ? (
                              <Button
                                size="sm"
                                className="text-xs px-2 py-1 h-7 bg-yellow-600 hover:bg-yellow-700"
                                onClick={() => {
                                  const firstBilling = booking.bookings.find(
                                    (b) => existingBillings[b.id]
                                  );
                                  if (firstBilling)
                                    setPaymentModal({
                                      isOpen: true,
                                      billing:
                                        existingBillings[firstBilling.id],
                                    });
                                }}
                              >
                                <Receipt className="w-3 h-3" />
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                className="text-xs px-2 py-1 h-7 bg-emerald-600 hover:bg-emerald-700"
                                disabled={booking.status === "cancelled"}
                                onClick={() =>
                                  navigate("/create-room-invoice", {
                                    state: {
                                      bookingId: booking.bookings[0].id,
                                    },
                                  })
                                }
                              >
                                <Receipt className="w-3 h-3" />
                              </Button>
                            ))}
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs px-2 py-1 h-7"
                            onClick={() =>
                              window.open(
                                `tel:${
                                  booking.guest_phone ||
                                  booking.customers?.contact
                                }`
                              )
                            }
                          >
                            <Phone className="w-3 h-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs px-2 py-1 h-7"
                            onClick={() =>
                              window.open(
                                `mailto:${
                                  booking.guest_email ||
                                  booking.customers?.email
                                }`
                              )
                            }
                          >
                            <Mail className="w-3 h-3" />
                          </Button>
                          {booking.bookings.some(
                            (b) => existingBillings[b.id]
                          ) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs px-2 py-1 h-7"
                              onClick={() => {
                                const firstBookingWithBilling =
                                  booking.bookings.find(
                                    (b) => existingBillings[b.id]
                                  );
                                if (firstBookingWithBilling)
                                  generatePDF(
                                    firstBookingWithBilling,
                                    existingBillings[firstBookingWithBilling.id]
                                  );
                              }}
                            >
                              <Download className="w-3 h-3" />
                            </Button>
                          )}
                          {booking.status === "confirmed" &&
                            hasPermission("room_booking", "edit") && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-red-600 hover:text-red-700 text-xs px-2 py-1 h-7"
                                onClick={() => {
                                  booking.bookings.forEach((b) =>
                                    updateBookingStatus(b.id, "cancelled")
                                  );
                                }}
                              >
                                <X className="w-3 h-3" />
                              </Button>
                            )}
                        </div>
                      </div>
                    </div>

                    {/* Mobile View */}
                    <div className="lg:hidden">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-medium text-gray-900">
                              {booking.guest_name}
                            </h3>
                            {booking.bookings.length > 1 && (
                              <Badge className="bg-blue-100 text-blue-800 text-xs px-2 py-1">
                                Group
                              </Badge>
                            )}
                          </div>
                          <div className="text-sm text-emerald-700 flex items-center gap-1 mt-1">
                            <Bed className="w-3 h-3" />
                            {booking.room_numbers.length > 1
                              ? `Rooms ${booking.room_numbers.join(", ")} - ${
                                  booking.property_name
                                }`
                              : `Room ${booking.room_numbers[0]} - ${booking.property_name}`}
                          </div>
                          <div className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                            <Calendar className="w-3 h-3" />
                            {formatDateToIndian(booking.check_in_date)}
                            {` - ${formatDateToIndian(booking.check_out_date)}`}
                          </div>
                          {booking.bookings.length > 1 && (
                            <div className="text-xs text-blue-700 font-medium mt-1 flex items-center gap-1">
                              <User className="w-3 h-3" />
                              {booking.bookings.length} rooms • {booking.adults}{" "}
                              adults, {booking.children} children
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col gap-1 flex-shrink-0">
                          <Badge
                            className={`${getStatusColor(
                              booking.status
                            )} capitalize text-xs`}
                          >
                            {booking.status.replace("_", " ")}
                          </Badge>
                          <div
                            className={`text-sm font-medium text-right ${
                              booking.bookings.length > 1
                                ? "text-blue-900"
                                : "text-gray-900"
                            }`}
                          >
                            ₹{(booking.total_amount || 0).toLocaleString()}
                          </div>
                          {booking.bookings.length > 1 && (
                            <div className="text-xs text-blue-600 text-right">
                              {booking.bookings.length} rooms
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 text-sm mb-3">
                        {(booking.guest_email || booking.customers?.email) && (
                          <div className="flex items-center gap-2">
                            <Mail className="w-4 h-4 text-gray-400" />
                            <span className="truncate">
                              {booking.guest_email || booking.customers?.email}
                            </span>
                          </div>
                        )}
                        {(booking.guest_phone ||
                          booking.customers?.contact) && (
                          <div className="flex items-center gap-2">
                            <Phone className="w-4 h-4 text-gray-400" />
                            <span>
                              {booking.guest_phone ||
                                booking.customers?.contact}
                            </span>
                          </div>
                        )}
                        <div className="text-xs text-gray-500">
                          {booking.adults} adults, {booking.children} children
                        </div>
                      </div>

                      <div className="flex gap-2">
                        {hasPermission("room_booking", "edit") &&
                          (booking.bookings.some(
                            (b) =>
                              existingBillings[b.id]?.payment_status === "paid"
                          ) ? (
                            <Button
                              size="sm"
                              className="flex-1 text-xs bg-green-600"
                              disabled
                            >
                              <Receipt className="w-3 h-3 mr-1" />
                              Paid
                            </Button>
                          ) : booking.bookings.some(
                              (b) => existingBillings[b.id]
                            ) ? (
                            <Button
                              size="sm"
                              className="flex-1 text-xs bg-yellow-600 hover:bg-yellow-700"
                              onClick={() => {
                                const firstBilling = booking.bookings.find(
                                  (b) => existingBillings[b.id]
                                );
                                if (firstBilling)
                                  setPaymentModal({
                                    isOpen: true,
                                    billing: existingBillings[firstBilling.id],
                                  });
                              }}
                            >
                              <Receipt className="w-3 h-3 mr-1" />
                              Pay
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              className="flex-1 text-xs bg-emerald-600 hover:bg-emerald-700"
                              disabled={booking.status === "cancelled"}
                              onClick={() =>
                                navigate("/create-room-invoice", {
                                  state: { bookingId: booking.bookings[0].id },
                                })
                              }
                            >
                              <Receipt className="w-3 h-3 mr-1" />
                              Invoice
                            </Button>
                          ))}
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs px-2"
                          onClick={() =>
                            window.open(
                              `tel:${
                                booking.guest_phone ||
                                booking.customers?.contact
                              }`
                            )
                          }
                        >
                          <Phone className="w-3 h-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs px-2"
                          onClick={() =>
                            window.open(
                              `mailto:${
                                booking.guest_email || booking.customers?.email
                              }`
                            )
                          }
                        >
                          <Mail className="w-3 h-3" />
                        </Button>
                        {booking.bookings.some(
                          (b) => existingBillings[b.id]
                        ) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs px-2"
                            onClick={() => {
                              const firstBookingWithBilling =
                                booking.bookings.find(
                                  (b) => existingBillings[b.id]
                                );
                              if (firstBookingWithBilling)
                                generatePDF(
                                  firstBookingWithBilling,
                                  existingBillings[firstBookingWithBilling.id]
                                );
                            }}
                          >
                            <Download className="w-3 h-3" />
                          </Button>
                        )}
                        {booking.status === "confirmed" &&
                          hasPermission("room_booking", "edit") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-600 hover:text-red-700 text-xs px-2"
                              onClick={() => {
                                booking.bookings.forEach((b) =>
                                  updateBookingStatus(b.id, "cancelled")
                                );
                              }}
                            >
                              <X className="w-3 h-3" />
                            </Button>
                          )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white border rounded-lg p-4 mb-6">
            <div className="text-sm text-gray-700">
              Showing {startIndex + 1} to{" "}
              {Math.min(endIndex, filteredBookings.length)} of{" "}
              {filteredBookings.length} bookings
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="h-8 px-3"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline ml-1">Previous</span>
              </Button>

              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const pageNum = i + 1;
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(pageNum)}
                      className="h-8 w-8 p-0"
                    >
                      {pageNum}
                    </Button>
                  );
                })}
                {totalPages > 5 && (
                  <>
                    <span className="px-2 text-gray-500">...</span>
                    <Button
                      variant={
                        currentPage === totalPages ? "default" : "outline"
                      }
                      size="sm"
                      onClick={() => setCurrentPage(totalPages)}
                      className="h-8 w-8 p-0"
                    >
                      {totalPages}
                    </Button>
                  </>
                )}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setCurrentPage((prev) => Math.min(prev + 1, totalPages))
                }
                disabled={currentPage === totalPages}
                className="h-8 px-3"
              >
                <span className="hidden sm:inline mr-1">Next</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}

        <PaymentModal
          isOpen={paymentModal.isOpen}
          onClose={() => setPaymentModal({ isOpen: false, billing: null })}
          billing={paymentModal.billing}
          onPaymentUpdated={() => {
            fetchExistingBillings();
            setPaymentModal({ isOpen: false, billing: null });
          }}
        />
      </div>
    </PermissionGuard>
  );
};

export default RoomBookings;
