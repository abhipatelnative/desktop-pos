import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  Clock,
  User,
  Mail,
  Phone,
  MessageCircle,
  MapPin,
  Bed,
  ArrowLeft,
  Receipt,
  Users,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { motion } from "framer-motion";
import { formatDateTimeToIndian, formatDateToIndian } from "@/utils/dateFormat";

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
    company_name?: string;
    gst_no?: string;
  };
}

const RoomBookingView = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [booking, setBooking] = useState<RoomBooking | null>(null);
  const [groupBookings, setGroupBookings] = useState<RoomBooking[]>([]);
  const [billing, setBilling] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [expandedCards, setExpandedCards] = useState<{
    guest: boolean;
    room: boolean;
    booking: boolean;
    billing: boolean;
  }>({
    guest: false,
    room: false,
    booking: false,
    billing: false,
  });

  useEffect(() => {
    if (id) {
      fetchBooking();
      fetchBilling();
    }
  }, [id]);

  const fetchBooking = async () => {
    try {
      const { data, error } = await supabase
        .from("room_bookings")
        .select(
          `
          *,
          customers!room_bookings_customer_id_fkey (
            id,
            name,
            email,
            contact,
            whatsapp,
            address,
            company_name,
            gst_no
          )
        `
        )
        .eq("id", id)
        .single();

      if (error) throw error;
      setBooking(data);

      // If this booking has a group_id, fetch all bookings in the group
      if (data?.booking_group_id) {
        const { data: groupData, error: groupError } = await supabase
          .from("room_bookings")
          .select(
            `
            *,
            customers!room_bookings_customer_id_fkey (
              id,
              name,
              email,
              contact,
              whatsapp,
              address,
              company_name,
              gst_no
            )
          `
          )
          .eq("booking_group_id", data.booking_group_id)
          .order("room_number");

        if (!groupError && groupData) {
          setGroupBookings(groupData);
        }
      } else {
        setGroupBookings([data]);
      }
    } catch (error) {
      console.error("Error fetching booking:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchBilling = async () => {
    try {
      const { data, error } = await supabase
        .from("room_billing")
        .select("*")
        .eq("booking_id", id)
        .single();

      if (error && error.code !== "PGRST116") {
        // PGRST116 is "no rows returned" which is fine
        console.error("Error fetching billing:", error);
      } else if (data) {
        setBilling(data);
      }
    } catch (error) {
      console.error("Error fetching billing:", error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "confirmed":
        return "bg-gradient-to-br from-blue-50 to-blue-100 text-blue-800 ring-1 ring-blue-300 font-semibold";
      case "checked_in":
        return "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300 font-semibold";
      case "checked_out":
        return "bg-gradient-to-br from-slate-50 to-slate-100 text-slate-800 ring-1 ring-slate-300 font-semibold";
      case "cancelled":
        return "bg-gradient-to-br from-red-50 to-red-100 text-red-800 ring-1 ring-red-300 font-semibold";
      default:
        return "bg-gradient-to-br from-slate-50 to-slate-100 text-slate-800 ring-1 ring-slate-300 font-semibold";
    }
  };

  if (loading) {
    return (
      <div className="mx-auto space-y-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gradient-to-r from-[#81928d]/20 to-[#81928d]/10 rounded-xl w-1/3 mb-6"></div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-48 bg-gradient-to-r from-slate-100 to-slate-50 rounded-xl"
              ></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto space-y-6">
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold text-[#1e2a23] mb-4">
            Booking Not Found
          </h2>
          <Button
            onClick={() => navigate("/room-bookings-list")}
            className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Bookings
          </Button>
        </div>
      </div>
    );
  }

  const totalAdults = groupBookings.reduce((sum, b) => sum + b.adults, 0);
  const totalChildren = groupBookings.reduce((sum, b) => sum + b.children, 0);

  const toggleCard = (cardName: keyof typeof expandedCards) => {
    setExpandedCards((prev) => ({
      ...prev,
      [cardName]: !prev[cardName],
    }));
  };

  // Check if cards need "see more" functionality
  const guestFields = [
    booking.guest_email || booking.customers?.email,
    booking.guest_phone || booking.customers?.contact,
    booking.guest_whatsapp || booking.customers?.whatsapp,
    booking.guest_address || booking.customers?.address,
  ].filter(Boolean).length;

  const needsSeeMore = {
    guest: guestFields > 2,
    room:
      groupBookings.length > 1 ||
      (booking.check_in_time && booking.check_out_time),
    booking: booking.booking_group_id !== undefined,
    billing: billing && Object.keys(billing).length > 6,
  };

  return (
    <div className="mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            onClick={() => navigate("/room-bookings-list")}
            className="border-[#81928d]/30 text-[#81928d] hover:bg-[#81928d]/10"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div>
            <h1
              className="text-2xl font-bold text-[#1e2a23]"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              Room Booking Details
            </h1>
            <p className="text-slate-600">View booking information</p>
          </div>
        </div>
        <Badge
          className={`${getStatusColor(
            booking.status
          )} capitalize text-sm px-3 py-1`}
        >
          {booking.status.replace("_", " ")}
        </Badge>
      </div>

      {/* Booking Information */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Customer Information */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Card className="rounded-2xl border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10 h-full flex flex-col">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-[#1e2a23]">
                <User className="w-5 h-5 text-[#81928d]" />
                Guest Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 flex-1 flex flex-col">
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Name
                </label>
                <p className="text-base font-semibold text-[#1e2a23]">
                  {booking.customers?.name || booking.guest_name}
                </p>
              </div>

              <div
                className={`space-y-4 ${
                  !expandedCards.guest && needsSeeMore.guest
                    ? "overflow-hidden"
                    : ""
                }`}
              >
                {(booking.guest_email || booking.customers?.email) && (
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Email
                    </label>
                    <div className="flex items-center gap-2 mt-1">
                      <Mail className="w-4 h-4 text-[#81928d]" />
                      <p className="text-base text-slate-700">
                        {booking.guest_email || booking.customers?.email}
                      </p>
                    </div>
                  </div>
                )}

                {(booking.guest_phone || booking.customers?.contact) && (
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Phone
                    </label>
                    <div className="flex items-center gap-2 mt-1">
                      <Phone className="w-4 h-4 text-[#81928d]" />
                      <p className="text-base text-slate-700">
                        {booking.guest_phone || booking.customers?.contact}
                      </p>
                    </div>
                  </div>
                )}

                {expandedCards.guest && (
                  <>
                    {(booking.guest_whatsapp ||
                      booking.customers?.whatsapp) && (
                      <div>
                        <label className="text-sm font-medium text-slate-600">
                          WhatsApp
                        </label>
                        <div className="flex items-center gap-2 mt-1">
                          <MessageCircle className="w-4 h-4 text-[#81928d]" />
                          <p className="text-base text-slate-700">
                            {booking.guest_whatsapp ||
                              booking.customers?.whatsapp}
                          </p>
                        </div>
                      </div>
                    )}

                    {(booking.guest_address || booking.customers?.address) && (
                      <div>
                        <label className="text-sm font-medium text-slate-600">
                          Address
                        </label>
                        <div className="flex items-center gap-2 mt-1">
                          <MapPin className="w-4 h-4 text-[#81928d]" />
                          <p className="text-base text-slate-700">
                            {booking.guest_address ||
                              booking.customers?.address}
                          </p>
                        </div>
                      </div>
                    )}

                    {booking.customers?.company_name && (
                      <div>
                        <label className="text-sm font-medium text-slate-600">
                          Company Name
                        </label>
                        <div className="flex items-center gap-2 mt-1">
                          <User className="w-4 h-4 text-[#81928d]" />
                          <p className="text-base text-slate-700">
                            {booking.customers.company_name}
                          </p>
                        </div>
                      </div>
                    )}

                    {booking.customers?.gst_no && (
                      <div>
                        <label className="text-sm font-medium text-slate-600">
                          GST Number
                        </label>
                        <div className="flex items-center gap-2 mt-1">
                          <Receipt className="w-4 h-4 text-[#81928d]" />
                          <p className="text-base font-mono text-slate-700">
                            {booking.customers.gst_no}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {needsSeeMore.guest && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleCard("guest")}
                  className="mt-auto w-full text-[#81928d] hover:text-[#81928d] hover:bg-[#81928d]/10"
                >
                  {expandedCards.guest ? (
                    <>
                      <ChevronUp className="w-4 h-4 mr-2" />
                      See Less
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4 mr-2" />
                      See More
                    </>
                  )}
                </Button>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Room Information */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <Card className="rounded-2xl border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10 h-full flex flex-col">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-[#1e2a23]">
                <Bed className="w-5 h-5 text-[#81928d]" />
                Room Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 flex-1 flex flex-col">
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Property
                </label>
                <p className="text-base font-semibold text-[#1e2a23]">
                  {booking.property_name}
                </p>
              </div>

              <div
                className={`space-y-4 ${
                  !expandedCards.room && needsSeeMore.room
                    ? "overflow-hidden"
                    : ""
                }`}
              >
                {groupBookings.length > 1 ? (
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Rooms
                    </label>
                    <div className="space-y-2 mt-2">
                      {groupBookings
                        .slice(0, expandedCards.room ? groupBookings.length : 1)
                        .map((b) => (
                          <div
                            key={b.id}
                            className="p-3 bg-slate-50 rounded-lg border border-slate-200"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="font-medium text-[#1e2a23]">
                                  Room {b.room_number}
                                </p>
                                <p className="text-sm text-slate-600">
                                  {b.room_type}
                                </p>
                              </div>
                              <Badge variant="outline" className="text-xs">
                                ₹{b.total_amount?.toLocaleString() || "0"}
                              </Badge>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="text-sm font-medium text-slate-600">
                        Room Number
                      </label>
                      <p className="text-base font-semibold text-[#1e2a23]">
                        Room {booking.room_number}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-slate-600">
                        Room Type
                      </label>
                      <p className="text-base text-slate-700">
                        {booking.room_type}
                      </p>
                    </div>
                  </>
                )}

                <div>
                  <label className="text-sm font-medium text-slate-600">
                    Check-in Date
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <Calendar className="w-4 h-4 text-[#81928d]" />
                    <p className="text-base text-slate-700">
                      {formatDateToIndian(booking.check_in_date, {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-600">
                    Check-out Date
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <Calendar className="w-4 h-4 text-[#81928d]" />
                    <p className="text-base text-slate-700">
                      {formatDateToIndian(booking.check_out_date, {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                </div>

                {expandedCards.room && (
                  <>
                    {booking.check_in_time && (
                      <div>
                        <label className="text-sm font-medium text-slate-600">
                          Check-in Time
                        </label>
                        <div className="flex items-center gap-2 mt-1">
                          <Clock className="w-4 h-4 text-[#81928d]" />
                          <p className="text-base text-slate-700">
                            {booking.check_in_time}
                          </p>
                        </div>
                      </div>
                    )}

                    {booking.check_out_time && (
                      <div>
                        <label className="text-sm font-medium text-slate-600">
                          Check-out Time
                        </label>
                        <div className="flex items-center gap-2 mt-1">
                          <Clock className="w-4 h-4 text-[#81928d]" />
                          <p className="text-base text-slate-700">
                            {booking.check_out_time}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {needsSeeMore.room && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleCard("room")}
                  className="mt-auto w-full text-[#81928d] hover:text-[#81928d] hover:bg-[#81928d]/10"
                >
                  {expandedCards.room ? (
                    <>
                      <ChevronUp className="w-4 h-4 mr-2" />
                      See Less
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4 mr-2" />
                      See More
                    </>
                  )}
                </Button>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Booking Details */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <Card className="rounded-2xl border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10 h-full flex flex-col">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-[#1e2a23]">
                <Calendar className="w-5 h-5 text-[#81928d]" />
                Booking Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 flex-1 flex flex-col">
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Booking ID
                </label>
                <p className="text-base font-mono text-slate-700">
                  {booking.id.slice(0, 8).toUpperCase()}
                </p>
              </div>

              <div
                className={`space-y-4 ${
                  !expandedCards.booking && needsSeeMore.booking
                    ? "overflow-hidden"
                    : ""
                }`}
              >
                {booking.booking_group_id && (
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Group Booking ID
                    </label>
                    <p className="text-base font-mono text-slate-700">
                      {booking.booking_group_id.slice(0, 8).toUpperCase()}
                    </p>
                  </div>
                )}

                <div>
                  <label className="text-sm font-medium text-slate-600">
                    Status
                  </label>
                  <div className="mt-1">
                    <Badge
                      className={`${getStatusColor(booking.status)} capitalize`}
                    >
                      {booking.status.replace("_", " ")}
                    </Badge>
                  </div>
                </div>

                {expandedCards.booking && (
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Created Date
                    </label>
                    <p className="text-base text-slate-700">
                      {formatDateTimeToIndian(booking.created_at, {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: true,
                      })}
                    </p>
                  </div>
                )}

                <div>
                  <label className="text-sm font-medium text-slate-600">
                    Guests
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <Users className="w-4 h-4 text-[#81928d]" />
                    <p className="text-base text-slate-700">
                      {totalAdults} {totalAdults === 1 ? "adult" : "adults"}
                      {totalChildren > 0 &&
                        `, ${totalChildren} ${
                          totalChildren === 1 ? "child" : "children"
                        }`}
                    </p>
                  </div>
                </div>
              </div>

              {needsSeeMore.booking && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleCard("booking")}
                  className="mt-auto w-full text-[#81928d] hover:text-[#81928d] hover:bg-[#81928d]/10"
                >
                  {expandedCards.booking ? (
                    <>
                      <ChevronUp className="w-4 h-4 mr-2" />
                      See Less
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4 mr-2" />
                      See More
                    </>
                  )}
                </Button>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Billing Details */}
        {billing && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <Card className="rounded-2xl border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10 h-full flex flex-col">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-[#1e2a23]">
                  <Receipt className="w-5 h-5 text-[#81928d]" />
                  Billing Details
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col">
                <div
                  className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${
                    !expandedCards.billing && needsSeeMore.billing
                      ? "overflow-hidden"
                      : ""
                  }`}
                >
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Invoice ID
                    </label>
                    <p className="text-sm font-mono text-slate-700">
                      {billing.id.slice(0, 8).toUpperCase()}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Payment Status
                    </label>
                    <Badge
                      variant="outline"
                      className={`text-xs mt-1 ${
                        billing.payment_status === "paid"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      {billing.payment_status.toUpperCase()}
                    </Badge>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Total Amount
                    </label>
                    <p className="text-sm font-semibold text-[#1e2a23]">
                      ₹{billing.final_amount?.toLocaleString() || "0"}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Paid Amount
                    </label>
                    <p className="text-sm font-semibold text-emerald-700">
                      ₹
                      {(
                        (billing.paid_amount || 0) +
                        (billing.advance_amount || 0)
                      )?.toLocaleString() || "0"}
                    </p>
                  </div>
                  {expandedCards.billing && (
                    <>
                      {billing.extra_charge > 0 && (
                        <div>
                          <label className="text-sm font-medium text-slate-600">
                            Extra Charges
                          </label>
                          <p className="text-sm font-semibold text-blue-700">
                            ₹{billing.extra_charge?.toLocaleString() || "0"}
                          </p>
                        </div>
                      )}
                      {billing.discount_amount > 0 && (
                        <div>
                          <label className="text-sm font-medium text-slate-600">
                            Discount Amount
                          </label>
                          <p className="text-sm font-semibold text-orange-700">
                            ₹{billing.discount_amount?.toLocaleString() || "0"}
                          </p>
                        </div>
                      )}
                      {billing.tax_amount > 0 && (
                        <div>
                          <label className="text-sm font-medium text-slate-600">
                            Tax Amount
                          </label>
                          <p className="text-sm font-semibold text-blue-700">
                            ₹{billing.tax_amount?.toLocaleString() || "0"}
                          </p>
                        </div>
                      )}
                      <div>
                        <label className="text-sm font-medium text-slate-600">
                          Balance
                        </label>
                        <p className="text-sm font-semibold text-red-700">
                          ₹
                          {Math.max(
                            0,
                            (billing.final_amount || 0) -
                              (billing.paid_amount || 0) -
                              (billing.advance_amount || 0)
                          )?.toLocaleString() || "0"}
                        </p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-slate-600">
                          Created Date
                        </label>
                        <p className="text-sm text-slate-700">
                          {formatDateToIndian(billing.created_at)}
                        </p>
                      </div>
                    </>
                  )}
                </div>
                {needsSeeMore.billing && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleCard("billing")}
                    className="mt-4 w-full text-[#81928d] hover:text-[#81928d] hover:bg-[#81928d]/10"
                  >
                    {expandedCards.billing ? (
                      <>
                        <ChevronUp className="w-4 h-4 mr-2" />
                        See Less
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-4 h-4 mr-2" />
                        See More
                      </>
                    )}
                  </Button>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default RoomBookingView;
