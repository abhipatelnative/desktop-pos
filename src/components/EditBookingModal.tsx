import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Calendar,
  Clock,
  User,
  Mail,
  Phone,
  MessageCircle,
  MapPin,
  IndianRupee,
  Save,
  X,
  AlertTriangle,
} from "lucide-react";
import { formatDateToIndian } from "@/utils/dateFormat";

interface EditBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: any;
  onBookingUpdated: () => void;
}

interface PropertyItem {
  property_id: string;
  property_name: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string;
  check_out_time: string;
  rate: string | number;
  warning?: string;
}

interface BillingData {
  id?: string;
  total_amount: number;
  discount_amount: number;
  discount_percentage: number;
  discount_type: "percentage" | "amount";
  tax_amount: number;
  final_amount: number;
  advance_amount: number;
  paid_amount: number;
  payment_status: string;
}

const EditBookingModal: React.FC<EditBookingModalProps> = ({
  isOpen,
  onClose,
  booking,
  onBookingUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [customerData, setCustomerData] = useState({
    customer_name: "",
    customer_email: "",
    customer_contact: "",
    customer_whatsapp: "",
    customer_address: "",
    status: "booked",
  });

  const [propertyData, setPropertyData] = useState<PropertyItem>({
    property_id: "",
    property_name: "",
    check_in_date: "",
    check_out_date: "",
    check_in_time: "14:00",
    check_out_time: "11:00",
    rate: "",
    warning: "",
  });

  const [billingData, setBillingData] = useState<BillingData>({
    total_amount: 0,
    discount_amount: 0,
    discount_percentage: 0,
    discount_type: "amount",
    tax_amount: 0,
    final_amount: 0,
    advance_amount: 0,
    paid_amount: 0,
    payment_status: "pending",
  });

  const [availableProperties, setAvailableProperties] = useState<any[]>([]);
  const [existingBilling, setExistingBilling] = useState<any>(null);

  useEffect(() => {
    if (isOpen && booking) {
      initializeFormData();
      fetchProperties();
      fetchBillingData();
    }
  }, [isOpen, booking]);

  const fetchProperties = async () => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select("id, name")
        .eq("is_deleted", false)
        .order("name");

      if (error) throw error;
      setAvailableProperties(data || []);
    } catch (error) {
      console.error("Error fetching properties:", error);
    }
  };

  const fetchBillingData = async () => {
    if (!booking?.id) return;

    try {
      const { data, error } = await supabase
        .from("property_billing")
        .select("*")
        .eq("booking_id", booking.id)
        .maybeSingle();

      if (error && error.code !== "PGRST116") throw error;

      if (data) {
        setExistingBilling(data);
        setBillingData({
          id: data.id,
          total_amount: data.total_amount || 0,
          discount_amount: data.discount_amount || 0,
          discount_percentage: data.discount_percentage || 0,
          discount_type: data.discount_percentage > 0 ? "percentage" : "amount",
          tax_amount: data.tax_amount || 0,
          final_amount: data.final_amount || 0,
          advance_amount: data.advance_amount || 0,
          paid_amount: data.paid_amount || 0,
          payment_status: data.payment_status || "pending",
        });
      }
    } catch (error) {
      console.error("Error fetching billing data:", error);
    }
  };

  const initializeFormData = () => {
    if (!booking) return;

    setCustomerData({
      customer_name: booking.customers?.name || booking.customer_name || "",
      customer_email: booking.customers?.email || booking.customer_email || "",
      customer_contact:
        booking.customers?.contact || booking.customer_contact || "",
      customer_whatsapp:
        booking.customers?.whatsapp || booking.customer_whatsapp || "",
      customer_address:
        booking.customers?.address || booking.customer_address || "",
      status: booking.status || "booked",
    });

    setPropertyData({
      property_id: booking.property_id || "",
      property_name: booking.property_name || "",
      check_in_date: booking.check_in_date || "",
      check_out_date: booking.check_out_date || "",
      check_in_time: booking.check_in_time || "14:00",
      check_out_time: booking.check_out_time || "11:00",
      rate: booking.rate || "",
      warning: "",
    });
  };

  const calculateBilling = () => {
    const rate = parseFloat(propertyData.rate.toString()) || 0;
    const taxAmount = parseFloat(billingData.tax_amount.toString()) || 0;

    let discountAmount = 0;
    if (billingData.discount_type === "percentage") {
      const discountPercentage =
        parseFloat(billingData.discount_percentage.toString()) || 0;
      discountAmount = (rate * discountPercentage) / 100;
    } else {
      discountAmount = parseFloat(billingData.discount_amount.toString()) || 0;
    }

    const totalAmount = rate;
    const finalAmount = totalAmount - discountAmount + taxAmount;

    setBillingData((prev) => ({
      ...prev,
      total_amount: totalAmount,
      discount_amount: discountAmount,
      final_amount: Math.max(0, finalAmount),
    }));
  };

  useEffect(() => {
    if (propertyData.rate) {
      calculateBilling();
    }
  }, [propertyData.rate]);

  useEffect(() => {
    if (propertyData.rate) {
      calculateBilling();
    }
  }, [
    propertyData.rate,
    billingData.discount_percentage,
    billingData.discount_amount,
    billingData.discount_type,
    billingData.tax_amount,
  ]);

  const validateBooking = async (): Promise<boolean> => {
    if (!propertyData.property_id || !propertyData.check_in_date) {
      return true;
    }

    try {
      const { data: existingBookings } = await supabase
        .from("property_bookings")
        .select(
          "id, check_in_date, check_out_date, check_in_time, check_out_time"
        )
        .eq("property_id", propertyData.property_id)
        .neq("id", booking.id) // Exclude current booking
        .in("status", ["booked", "checked_in", "checked_out"]);

      if (!existingBookings || existingBookings.length === 0) {
        setPropertyData((prev) => ({ ...prev, warning: "" }));
        return true;
      }

      const newCheckIn = new Date(
        `${propertyData.check_in_date}T${propertyData.check_in_time || "00:00"}`
      );

      let newCheckOut;
      if (
        propertyData.check_out_date &&
        propertyData.check_out_date !== propertyData.check_in_date
      ) {
        newCheckOut = new Date(
          `${propertyData.check_out_date}T${
            propertyData.check_out_time || "23:59"
          }`
        );
      } else {
        const checkOutTime = propertyData.check_out_time || "23:59";
        const checkInTime = propertyData.check_in_time || "00:00";

        if (checkOutTime <= checkInTime) {
          const nextDay = new Date(propertyData.check_in_date);
          nextDay.setDate(nextDay.getDate() + 1);
          newCheckOut = new Date(
            `${nextDay.toISOString().split("T")[0]}T${checkOutTime}`
          );
        } else {
          newCheckOut = new Date(
            `${propertyData.check_in_date}T${checkOutTime}`
          );
        }
      }

      const conflictingBookings = [];

      for (const existingBooking of existingBookings) {
        const existingCheckIn = new Date(
          `${existingBooking.check_in_date}T${
            existingBooking.check_in_time || "00:00"
          }`
        );

        let existingCheckOut;
        if (
          existingBooking.check_out_date &&
          existingBooking.check_out_date !== existingBooking.check_in_date
        ) {
          existingCheckOut = new Date(
            `${existingBooking.check_out_date}T${
              existingBooking.check_out_time || "23:59"
            }`
          );
        } else {
          const checkOutTime = existingBooking.check_out_time || "23:59";
          const checkInTime = existingBooking.check_in_time || "00:00";

          if (checkOutTime <= checkInTime) {
            const nextDay = new Date(existingBooking.check_in_date);
            nextDay.setDate(nextDay.getDate() + 1);
            existingCheckOut = new Date(
              `${nextDay.toISOString().split("T")[0]}T${checkOutTime}`
            );
          } else {
            existingCheckOut = new Date(
              `${existingBooking.check_in_date}T${checkOutTime}`
            );
          }
        }

        const hasOverlap =
          newCheckIn < existingCheckOut && existingCheckIn < newCheckOut;
        const exactEndTime =
          newCheckIn.getTime() === existingCheckOut.getTime();

        if (hasOverlap && !exactEndTime) {
          const formatDate = (date: string) => formatDateToIndian(date);
          const formatTime = (time: string) => {
            const [hours, minutes] = time.split(":");
            const hour = parseInt(hours);
            const ampm = hour >= 12 ? "PM" : "AM";
            const displayHour = hour % 12 || 12;
            return `${displayHour}:${minutes} ${ampm}`;
          };

          const conflictDate = formatDate(existingBooking.check_in_date);
          const conflictStartTime = formatTime(
            existingBooking.check_in_time || "00:00"
          );
          const conflictEndTime =
            existingBooking.check_out_date &&
            existingBooking.check_out_date !== existingBooking.check_in_date
              ? `${formatDate(existingBooking.check_out_date)} ${formatTime(
                  existingBooking.check_out_time || "23:59"
                )}`
              : formatTime(existingBooking.check_out_time || "23:59");

          conflictingBookings.push(
            `${conflictDate} from ${conflictStartTime} to ${conflictEndTime}`
          );
        }
      }

      if (conflictingBookings.length > 0) {
        setPropertyData((prev) => ({
          ...prev,
          warning: `This property is already booked on:\n${conflictingBookings
            .map((booking) => `• ${booking}`)
            .join("\n")}`,
        }));
        return false;
      }

      setPropertyData((prev) => ({ ...prev, warning: "" }));
      return true;
    } catch (error) {
      console.error("Error validating booking:", error);
      return true;
    }
  };

  const handlePropertyChange = async (
    field: keyof PropertyItem,
    value: string | number
  ) => {
    setPropertyData((prev) => ({ ...prev, [field]: value, warning: "" }));

    if (
      field === "property_name" ||
      field === "check_in_date" ||
      field === "check_out_date" ||
      field === "check_in_time" ||
      field === "check_out_time"
    ) {
      setTimeout(() => validateBooking(), 100);
    }
  };

  const handleBillingChange = (
    field: keyof BillingData,
    value: number | string
  ) => {
    setBillingData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Validate booking conflicts
      const isValid = await validateBooking();
      if (!isValid && propertyData.warning) {
        alert("Please resolve booking conflicts before saving.");
        setLoading(false);
        return;
      }

      // Update booking
      const bookingUpdateData = {
        property_id: propertyData.property_id,
        property_name: propertyData.property_name,
        customer_name: customerData.customer_name,
        customer_email: customerData.customer_email,
        customer_contact: customerData.customer_contact,
        customer_whatsapp: customerData.customer_whatsapp,
        customer_address: customerData.customer_address,
        check_in_date: propertyData.check_in_date,
        check_out_date: propertyData.check_out_date || null,
        check_in_time: propertyData.check_in_time,
        check_out_time: propertyData.check_out_time,
        rate: parseFloat(propertyData.rate.toString()) || 0,
        status: customerData.status,
      };

      const { error: bookingError } = await supabase
        .from("property_bookings")
        .update(bookingUpdateData)
        .eq("id", booking.id);

      if (bookingError) throw bookingError;

      // Update or create billing if exists
      if (existingBilling) {
        const billingUpdateData = {
          total_amount: parseFloat(billingData.total_amount.toString()) || 0,
          discount_amount:
            parseFloat(billingData.discount_amount.toString()) || 0,
          discount_percentage:
            billingData.discount_type === "percentage"
              ? parseFloat(billingData.discount_percentage.toString()) || 0
              : 0,
          tax_amount: parseFloat(billingData.tax_amount.toString()) || 0,
          final_amount: parseFloat(billingData.final_amount.toString()) || 0,
          advance_amount:
            parseFloat(billingData.advance_amount.toString()) || 0,
          paid_amount: parseFloat(billingData.paid_amount.toString()) || 0,
          payment_status: billingData.payment_status,
        };

        console.log("Updating billing with data:", billingUpdateData);

        const { error: billingError } = await supabase
          .from("property_billing")
          .update(billingUpdateData)
          .eq("id", existingBilling.id);

        if (billingError) {
          console.error("Billing update error:", billingError);
          throw billingError;
        }
      }

      // Update customer if exists
      if (booking.customer_id) {
        const { error: customerError } = await supabase
          .from("customers")
          .update({
            name: customerData.customer_name,
            email: customerData.customer_email,
            contact: customerData.customer_contact,
            whatsapp: customerData.customer_whatsapp,
            address: customerData.customer_address,
          })
          .eq("id", booking.customer_id);

        if (customerError) throw customerError;
      }

      onBookingUpdated();
      onClose();
    } catch (error) {
      console.error("Error updating booking:", error);
      alert("Failed to update booking. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!booking) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold text-[#1e2a23] flex items-center gap-2">
            <User className="w-5 h-5 text-[#81928d]" />
            Edit Booking
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Customer Information */}
          <Card className="border-[#81928d]/20">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 text-[#1e2a23]">
                <User className="w-5 h-5 text-[#81928d]" />
                Customer Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Customer Name *
                  </Label>
                  <Input
                    value={customerData.customer_name}
                    onChange={(e) =>
                      setCustomerData((prev) => ({
                        ...prev,
                        customer_name: e.target.value,
                      }))
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                    required
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Email
                  </Label>
                  <Input
                    type="email"
                    value={customerData.customer_email}
                    onChange={(e) =>
                      setCustomerData((prev) => ({
                        ...prev,
                        customer_email: e.target.value,
                      }))
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Contact *
                  </Label>
                  <Input
                    value={customerData.customer_contact}
                    onChange={(e) =>
                      setCustomerData((prev) => ({
                        ...prev,
                        customer_contact: e.target.value,
                      }))
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                    required
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    WhatsApp
                  </Label>
                  <Input
                    value={customerData.customer_whatsapp}
                    onChange={(e) =>
                      setCustomerData((prev) => ({
                        ...prev,
                        customer_whatsapp: e.target.value,
                      }))
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                  />
                </div>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">
                  Address
                </Label>
                <Input
                  value={customerData.customer_address}
                  onChange={(e) =>
                    setCustomerData((prev) => ({
                      ...prev,
                      customer_address: e.target.value,
                    }))
                  }
                  className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                />
              </div>
            </CardContent>
          </Card>

          {/* Property Information */}
          <Card className="border-[#81928d]/20">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 text-[#1e2a23]">
                <MapPin className="w-5 h-5 text-[#81928d]" />
                Property Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">
                  Property Name *
                </Label>
                <select
                  value={propertyData.property_id}
                  onChange={(e) => {
                    const selectedProp = availableProperties.find(p => p.id === e.target.value);
                    setPropertyData(prev => ({
                      ...prev,
                      property_id: e.target.value,
                      property_name: selectedProp?.name || "",
                      warning: "",
                    }));
                    setTimeout(() => validateBooking(), 100);
                  }}
                  className="w-full mt-1 px-3 py-2 border border-[#81928d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                  required
                >
                  <option value="">Select Property</option>
                  {availableProperties.map((prop) => (
                    <option key={prop.id} value={prop.id}>
                      {prop.name}
                    </option>
                  ))}
                </select>
                {propertyData.warning && (
                  <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
                      <div className="text-sm text-red-700 whitespace-pre-line">
                        {propertyData.warning}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                    <Calendar className="w-4 h-4" />
                    Check-in Date *
                  </Label>
                  <Input
                    type="date"
                    value={propertyData.check_in_date}
                    onChange={(e) =>
                      handlePropertyChange("check_in_date", e.target.value)
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                    required
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                    <Calendar className="w-4 h-4" />
                    Check-out Date
                  </Label>
                  <Input
                    type="date"
                    value={propertyData.check_out_date}
                    onChange={(e) =>
                      handlePropertyChange("check_out_date", e.target.value)
                    }
                    min={propertyData.check_in_date}
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                    <Clock className="w-4 h-4" />
                    Check-in Time
                  </Label>
                  <Input
                    type="time"
                    value={propertyData.check_in_time}
                    onChange={(e) =>
                      handlePropertyChange("check_in_time", e.target.value)
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                    <Clock className="w-4 h-4" />
                    Check-out Time
                  </Label>
                  <Input
                    type="time"
                    value={propertyData.check_out_time}
                    onChange={(e) =>
                      handlePropertyChange("check_out_time", e.target.value)
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                    <IndianRupee className="w-4 h-4" />
                    Rate (₹) *
                  </Label>
                  <Input
                    type="number"
                    value={propertyData.rate}
                    onChange={(e) =>
                      handlePropertyChange("rate", e.target.value)
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                    required
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Status
                  </Label>
                  <select
                    value={customerData.status}
                    onChange={(e) =>
                      setCustomerData((prev) => ({
                        ...prev,
                        status: e.target.value,
                      }))
                    }
                    className="w-full mt-1 px-3 py-2 border border-[#81928d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                  >
                    <option value="booked">Booked</option>
                    <option value="checked_in">Checked In</option>
                    <option value="checked_out">Checked Out</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Billing Information */}
          {existingBilling && (
            <Card className="border-[#81928d]/20">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2 text-[#1e2a23]">
                  <IndianRupee className="w-5 h-5 text-[#81928d]" />
                  Billing Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Total Amount (₹)
                    </Label>
                    <Input
                      type="number"
                      value={billingData.total_amount}
                      className="mt-1 border-[#81928d]/30 bg-gray-50"
                      disabled
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Discount Type
                    </Label>
                    <select
                      value={billingData.discount_type}
                      onChange={(e) => {
                        const newType = e.target.value as
                          | "percentage"
                          | "amount";
                        setBillingData((prev) => ({
                          ...prev,
                          discount_type: newType,
                          discount_amount: 0,
                          discount_percentage: 0,
                        }));
                      }}
                      className="w-full mt-1 px-3 py-2 border border-[#81928d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                    >
                      <option value="amount">Amount (₹)</option>
                      <option value="percentage">Percentage (%)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      {billingData.discount_type === "percentage"
                        ? "Discount Percentage (%)"
                        : "Discount Amount (₹)"}
                    </Label>
                    <Input
                      type="number"
                      value={
                        billingData.discount_type === "percentage"
                          ? billingData.discount_percentage || ""
                          : billingData.discount_amount || ""
                      }
                      onChange={(e) => {
                        const field =
                          billingData.discount_type === "percentage"
                            ? "discount_percentage"
                            : "discount_amount";
                        handleBillingChange(field, e.target.value);
                      }}
                      className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                      placeholder="0"
                      max={
                        billingData.discount_type === "percentage"
                          ? "100"
                          : undefined
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Calculated Discount (₹)
                    </Label>
                    <Input
                      type="number"
                      value={billingData.discount_amount}
                      className="mt-1 border-[#81928d]/30 bg-gray-50 font-semibold"
                      disabled
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Tax Amount (₹)
                    </Label>
                    <Input
                      type="number"
                      value={billingData.tax_amount || ""}
                      onChange={(e) =>
                        handleBillingChange("tax_amount", e.target.value)
                      }
                      className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Final Amount (₹)
                    </Label>
                    <Input
                      type="number"
                      value={billingData.final_amount}
                      className="mt-1 border-[#81928d]/30 bg-gray-50 font-semibold"
                      disabled
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Advance Amount (₹)
                    </Label>
                    <Input
                      type="number"
                      value={billingData.advance_amount || ""}
                      onChange={(e) =>
                        handleBillingChange("advance_amount", e.target.value)
                      }
                      className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Paid Amount (₹)
                    </Label>
                    <Input
                      type="number"
                      value={billingData.paid_amount || ""}
                      onChange={(e) =>
                        handleBillingChange("paid_amount", e.target.value)
                      }
                      className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                      placeholder="0"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Payment Status
                    </Label>
                    <select
                      value={billingData.payment_status}
                      onChange={(e) =>
                        handleBillingChange("payment_status", e.target.value)
                      }
                      className="w-full mt-1 px-3 py-2 border border-[#81928d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                    >
                      <option value="pending">Pending</option>
                      <option value="partial">Partial</option>
                      <option value="paid">Paid</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Balance Due (₹)
                    </Label>
                    <Input
                      type="number"
                      value={Math.max(
                        0,
                        billingData.final_amount -
                          (parseFloat(billingData.advance_amount.toString()) ||
                            0) -
                          (parseFloat(billingData.paid_amount.toString()) || 0)
                      )}
                      className="mt-1 border-[#81928d]/30 bg-gray-50 font-semibold text-red-600"
                      disabled
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4 border-t border-[#81928d]/20">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="px-6 border-[#81928d]/30 hover:border-[#81928d]"
            >
              <X className="w-4 h-4 mr-2" />
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="px-6 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Saving...
                </div>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EditBookingModal;
