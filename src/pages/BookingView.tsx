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
  Home,
  ArrowLeft,
  IndianRupee,
  Receipt,
} from "lucide-react";
import { motion } from "framer-motion";
import { formatDateTimeToIndian, formatDateToIndian } from "@/utils/dateFormat";

interface PropertyBooking {
  id: string;
  lead_id?: string;
  customer_id?: string;
  customer_name: string;
  customer_email?: string;
  customer_contact?: string;
  customer_whatsapp?: string;
  customer_address?: string;
  property_name: string;
  check_in_date: string;
  check_out_date?: string;
  check_in_time?: string;
  check_out_time?: string;
  rate: number;
  status: string;
  created_at: string;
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

const BookingView = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [booking, setBooking] = useState<PropertyBooking | null>(null);
  const [billings, setBillings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      fetchBooking();
      fetchBillings();
    }
  }, [id]);

  const fetchBooking = async () => {
    try {
      const { data, error } = await supabase
        .from("property_bookings")
        .select(
          `
          *,
          customers!fk_property_bookings_customer (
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
    } catch (error) {
      console.error("Error fetching booking:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchBillings = async () => {
    try {
      const { data, error } = await supabase
        .from("property_billing")
        .select("*")
        .eq("booking_id", id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setBillings(data || []);
    } catch (error) {
      console.error("Error fetching billings:", error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "booked":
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
          <Button onClick={() => navigate("/property-bookings")}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Bookings
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            onClick={() => navigate("/property-bookings")}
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
              Booking Details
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
          <Card className="rounded-2xl border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-[#1e2a23]">
                <User className="w-5 h-5 text-[#81928d]" />
                Customer Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Name
                </label>
                <p className="text-base font-semibold text-[#1e2a23]">
                  {booking.customers?.name || booking.customer_name}
                </p>
              </div>

              {(booking.customer_email || booking.customers?.email) && (
                <div>
                  <label className="text-sm font-medium text-slate-600">
                    Email
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <Mail className="w-4 h-4 text-[#81928d]" />
                    <p className="text-base text-slate-700">
                      {booking.customer_email || booking.customers?.email}
                    </p>
                  </div>
                </div>
              )}

              {(booking.customer_contact || booking.customers?.contact) && (
                <div>
                  <label className="text-sm font-medium text-slate-600">
                    Phone
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <Phone className="w-4 h-4 text-[#81928d]" />
                    <p className="text-base text-slate-700">
                      {booking.customer_contact || booking.customers?.contact}
                    </p>
                  </div>
                </div>
              )}

              {(booking.customer_whatsapp || booking.customers?.whatsapp) && (
                <div>
                  <label className="text-sm font-medium text-slate-600">
                    WhatsApp
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <MessageCircle className="w-4 h-4 text-[#81928d]" />
                    <p className="text-base text-slate-700">
                      {booking.customer_whatsapp || booking.customers?.whatsapp}
                    </p>
                  </div>
                </div>
              )}

              {(booking.customer_address || booking.customers?.address) && (
                <div>
                  <label className="text-sm font-medium text-slate-600">
                    Address
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <MapPin className="w-4 h-4 text-[#81928d]" />
                    <p className="text-base text-slate-700">
                      {booking.customer_address || booking.customers?.address}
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
                    <Home className="w-4 h-4 text-[#81928d]" />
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
            </CardContent>
          </Card>
        </motion.div>

        {/* Property Information */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <Card className="rounded-2xl border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-[#1e2a23]">
                <Home className="w-5 h-5 text-[#81928d]" />
                Property Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Property Name
                </label>
                <p className="text-base font-semibold text-[#1e2a23]">
                  {booking.property_name}
                </p>
              </div>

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

              {booking.check_out_date && (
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
              )}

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

              {booking.rate > 0 && (
                <div>
                  <label className="text-sm font-medium text-slate-600">
                    Rate
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <IndianRupee className="w-4 h-4 text-[#81928d]" />
                    <p className="text-base font-semibold text-[#1e2a23]">
                      {booking.rate.toLocaleString()}
                    </p>
                  </div>
                </div>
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
          <Card className="rounded-2xl border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-[#1e2a23]">
                <Calendar className="w-5 h-5 text-[#81928d]" />
                Booking Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Booking ID
                </label>
                <p className="text-base font-mono text-slate-700">
                  {booking.id.slice(0, 8).toUpperCase()}
                </p>
              </div>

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

              {booking.lead_id && (
                <div>
                  <label className="text-sm font-medium text-slate-600">
                    Lead ID
                  </label>
                  <p className="text-base font-mono text-slate-700">
                    {booking.lead_id.slice(0, 8).toUpperCase()}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Billing Details */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          <Card className="rounded-2xl border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-[#1e2a23]">
                <Receipt className="w-5 h-5 text-[#81928d]" />
                Billing Details
              </CardTitle>
            </CardHeader>
            <CardContent>
              {billings.length > 0 ? (
                <div className="space-y-4">
                  {billings.map((billing, index) => (
                    <div
                      key={billing.id}
                      className="p-4 bg-slate-50 rounded-xl border border-slate-200"
                    >
                      <div className="grid grid-cols-2 gap-4">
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
                            Status
                          </label>
                          <Badge variant="outline" className="text-xs mt-1">
                            {billing.payment_status}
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
                              billing.paid_amount + billing.advance_amount
                            )?.toLocaleString() || "0"}
                          </p>
                        </div>
                        {billing.discount_percentage > 0 && (
                          <div>
                            <label className="text-sm font-medium text-slate-600">
                              Discount
                            </label>
                            <p className="text-sm font-semibold text-orange-700">
                              {billing.discount_percentage}% (₹
                              {billing.discount_amount?.toLocaleString() || "0"}
                              )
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
                            {(
                              billing.final_amount -
                              billing.paid_amount -
                              billing.advance_amount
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
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Receipt className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                  <p className="text-slate-600">No billing records found</p>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
};

export default BookingView;
