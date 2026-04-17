import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  Bed,
  IndianRupee,
  Save,
  X,
  AlertTriangle,
} from "lucide-react";

interface EditRoomBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: any;
  bookings?: any[]; // For group editing
  onBookingUpdated: () => void;
}

interface RoomBookingData {
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  guest_whatsapp: string;
  guest_address: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string;
  check_out_time: string;
  adults: number;
  children: number;
  rate: number;
  advance_amount: number;
  discount_percentage: number;
  discount_amount: number;
  discount_type: "percentage" | "amount";
  tax_percentage: number;
  total_amount: number;
  status: string;
  room_id: string;
}

interface BillingData {
  id?: string;
  total_amount: number;
  discount_amount: number;
  discount_percentage: number;
  discount_type: "percentage" | "amount";
  tax_amount: number;
  extra_charge: number;
  final_amount: number;
  advance_amount: number;
  paid_amount: number;
  payment_status: string;
}

const EditRoomBookingModal: React.FC<EditRoomBookingModalProps> = ({
  isOpen,
  onClose,
  booking,
  bookings, // For group editing
  onBookingUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [bookingData, setBookingData] = useState<RoomBookingData>({
    guest_name: "",
    guest_email: "",
    guest_phone: "",
    guest_whatsapp: "",
    guest_address: "",
    check_in_date: "",
    check_out_date: "",
    check_in_time: "14:00",
    check_out_time: "11:00",
    adults: 1,
    children: 0,
    rate: 0,
    advance_amount: 0,
    discount_percentage: 0,
    discount_amount: 0,
    discount_type: "percentage",
    tax_percentage: 0,
    total_amount: 0,
    status: "confirmed",
  });

  const [billingData, setBillingData] = useState<BillingData>({
    total_amount: 0,
    discount_amount: 0,
    discount_percentage: 0,
    discount_type: "amount",
    tax_amount: 0,
    extra_charge: 0,
    final_amount: 0,
    advance_amount: 0,
    paid_amount: 0,
    payment_status: "pending",
  });

  // For group editing - store all bookings data
  const [allBookingsData, setAllBookingsData] = useState<RoomBookingData[]>([]);
  const [allBillingsData, setAllBillingsData] = useState<BillingData[]>([]);
  const isGroupMode = bookings && bookings.length > 1;

  const [existingBilling, setExistingBilling] = useState<any>(null);
  const [availableRooms, setAvailableRooms] = useState<any[]>([]);
  const [currentRoom, setCurrentRoom] = useState<any>(null);
  const [propertyMetadata, setPropertyMetadata] = useState<any>({
    is_gst_inclusive: false,
    gst_rules: null,
  });
  const [groupPropertyMetadata, setGroupPropertyMetadata] = useState<any[]>([]);

  useEffect(() => {
    if (isOpen && booking) {
      if (isGroupMode && bookings) {
        initializeGroupFormData();
      } else {
        initializeFormData();
        fetchBillingData();
      }
      fetchAvailableRooms();
    }
  }, [isOpen, booking, bookings]);

  // Refetch available rooms when dates change
  useEffect(() => {
    if (
      bookingData.check_in_date &&
      bookingData.check_out_date &&
      currentRoom
    ) {
      fetchAvailableRooms();
    }
  }, [bookingData.check_in_date, bookingData.check_out_date]);

  const fetchAvailableRooms = async () => {
    if (!booking?.room_id) return;

    try {
      // Get current room details
      const { data: roomData, error: roomError } = await supabase
        .from("rooms")
        .select(
          `
          *,
          room_types(name, code),
          properties_admin(name, master_properties(gst_rules, is_gst_inclusive))
        `
        )
        .eq("id", booking.room_id)
        .single();

      if (roomError) throw roomError;
      setCurrentRoom(roomData);
      
      const masterProps = roomData.properties_admin?.master_properties;
      setPropertyMetadata({
        is_gst_inclusive: masterProps?.is_gst_inclusive || false,
        gst_rules: masterProps?.gst_rules || null,
      });

      // Get all rooms from the same property
      const { data: allRooms, error } = await supabase
        .from("rooms")
        .select(
          `
          *,
          room_types(name, code)
        `
        )
        .eq("property_id", roomData.property_id)
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("room_number");

      if (error) throw error;

      // Filter rooms based on availability during selected dates
      const availableRooms = await filterAvailableRooms(
        allRooms || [],
        roomData.property_id
      );
      setAvailableRooms(availableRooms);
    } catch (error) {
      console.error("Error fetching available rooms:", error);
    }
  };

  const filterAvailableRooms = async (allRooms: any[], propertyId: string) => {
    if (!bookingData.check_in_date || !bookingData.check_out_date) {
      return allRooms; // Return all rooms if dates not selected
    }

    try {
      // Get conflicting bookings for the selected date range
      const { data: conflictingBookings, error } = await supabase
        .from("room_bookings")
        .select("room_id")
        .neq("id", booking.id) // Exclude current booking
        .in("status", ["confirmed", "checked_in"])
        .or(
          `and(check_in_date.lte.${bookingData.check_out_date},check_out_date.gte.${bookingData.check_in_date})`
        );

      if (error) throw error;

      const occupiedRoomIds = new Set(
        conflictingBookings?.map((b) => b.room_id) || []
      );

      // Filter out occupied rooms, but always include current room
      return allRooms.filter(
        (room) => !occupiedRoomIds.has(room.id) || room.id === booking.room_id
      );
    } catch (error) {
      console.error("Error filtering available rooms:", error);
      return allRooms; // Return all rooms on error
    }
  };

  const fetchBillingData = async () => {
    if (!booking?.id) return;

    try {
      const { data, error } = await supabase
        .from("room_billing")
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
          extra_charge: data.extra_charge || 0,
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

  const fetchAllBillingsData = async () => {
    if (!bookings || bookings.length === 0) return;

    try {
      const bookingIds = bookings.map((b) => b.id);
      const { data, error } = await supabase
        .from("room_billing")
        .select("*")
        .in("booking_id", bookingIds);

      if (error) throw error;

      const billingsMap = new Map();
      data?.forEach((billing) => {
        billingsMap.set(billing.booking_id, billing);
      });

      const billingsArray = bookings.map((booking) => {
        const billing = billingsMap.get(booking.id);
        return billing
          ? {
              id: billing.id,
              total_amount: billing.total_amount || 0,
              discount_amount: billing.discount_amount || 0,
              discount_percentage: billing.discount_percentage || 0,
              discount_type:
                billing.discount_percentage > 0 ? "percentage" : "amount",
              tax_amount: billing.tax_amount || 0,
              extra_charge: billing.extra_charge || 0,
              final_amount: billing.final_amount || 0,
              advance_amount: billing.advance_amount || 0,
              paid_amount: billing.paid_amount || 0,
              payment_status: billing.payment_status || "pending",
            }
          : {
              total_amount: 0,
              discount_amount: 0,
              discount_percentage: 0,
              discount_type: "amount" as const,
              tax_amount: 0,
              extra_charge: 0,
              final_amount: 0,
              advance_amount: 0,
              paid_amount: 0,
              payment_status: "pending",
            };
      });

      setAllBillingsData(billingsArray);
    } catch (error) {
      console.error("Error fetching all billings data:", error);
    }
  };

  const initializeGroupFormData = async () => {
    if (!bookings || bookings.length === 0) return;

    const bookingsDataArray = bookings.map((booking) => ({
      guest_name: booking.customers?.name || booking.guest_name || "",
      guest_email: booking.customers?.email || booking.guest_email || "",
      guest_phone: booking.customers?.contact || booking.guest_phone || "",
      guest_whatsapp:
        booking.customers?.whatsapp || booking.guest_whatsapp || "",
      guest_address: booking.customers?.address || booking.guest_address || "",
      check_in_date: booking.check_in_date || "",
      check_out_date: booking.check_out_date || "",
      check_in_time: booking.check_in_time || "14:00",
      check_out_time: booking.check_out_time || "11:00",
      adults: booking.adults || 1,
      children: booking.children || 0,
      rate: booking.rate || 0,
      advance_amount: booking.advance_amount || 0,
      discount_percentage: booking.discount_percentage || 0,
      discount_amount: booking.discount_amount || 0,
      discount_type: booking.discount_amount > 0 ? "amount" : "percentage",
      tax_percentage: booking.tax_percentage || 0,
      total_amount: booking.total_amount || 0,
      status: booking.status || "confirmed",
      room_id: booking.room_id || "",
    }));

    setAllBookingsData(bookingsDataArray);

    // Use first booking for main form (for guest info which is shared)
    setBookingData(bookingsDataArray[0]);

    // Fetch all billings
    await fetchAllBillingsData();

    // Fetch rooms to get property_ids
    const roomIds = bookings.map((b) => b.room_id).filter(Boolean);
    const { data: rooms } = await supabase
      .from("rooms")
      .select("id, property_id")
      .in("id", roomIds);

    const propertyIds = rooms?.map((r) => r.property_id).filter(Boolean) || [];
    
    // Fetch property metadata for all rooms in group
    const { data: propertiesDetails } = await supabase
      .from("properties_admin")
      .select("id, master_properties(gst_rules, is_gst_inclusive)")
      .in("id", propertyIds);

    const metadataArray = bookings.map((booking) => {
      const room = rooms?.find(r => r.id === booking.room_id);
      const details = propertiesDetails?.find(p => p.id === room?.property_id);
      const masterProps = details?.master_properties as any;
      return {
        is_gst_inclusive: masterProps?.is_gst_inclusive || false,
        gst_rules: masterProps?.gst_rules || null,
      };
    });
    setGroupPropertyMetadata(metadataArray);
  };

  const initializeFormData = () => {
    if (!booking) return;

    setBookingData({
      guest_name: booking.customers?.name || booking.guest_name || "",
      guest_email: booking.customers?.email || booking.guest_email || "",
      guest_phone: booking.customers?.contact || booking.guest_phone || "",
      guest_whatsapp:
        booking.customers?.whatsapp || booking.guest_whatsapp || "",
      guest_address: booking.customers?.address || booking.guest_address || "",
      check_in_date: booking.check_in_date || "",
      check_out_date: booking.check_out_date || "",
      check_in_time: booking.check_in_time || "14:00",
      check_out_time: booking.check_out_time || "11:00",
      adults: booking.adults || 1,
      children: booking.children || 0,
      rate: booking.rate || 0,
      advance_amount: booking.advance_amount || 0,
      discount_percentage: booking.discount_percentage || 0,
      discount_amount: booking.discount_amount || 0,
      discount_type: booking.discount_amount > 0 ? "amount" : "percentage",
      tax_percentage: booking.tax_percentage || 0,
      total_amount: booking.total_amount || 0,
      status: booking.status || "confirmed",
      room_id: booking.room_id || "",
    });
  };

  const calculateBilling = () => {
    const rate = parseFloat(bookingData.rate.toString()) || 0;
    const taxAmount = parseFloat(billingData.tax_amount.toString()) || 0;
    const extraCharge = parseFloat(billingData.extra_charge.toString()) || 0;

    let discountAmount = 0;
    if (billingData.discount_type === "percentage") {
      const discountPercentage =
        parseFloat(billingData.discount_percentage.toString()) || 0;
      discountAmount = (rate * discountPercentage) / 100;
    } else {
      discountAmount = parseFloat(billingData.discount_amount.toString()) || 0;
    }

    const totalAmount = rate;
    let finalAmount = 0;
    let calculatedTaxAmount = taxAmount;

    if (propertyMetadata.is_gst_inclusive) {
      // Method A: Discount on Base Price (Applied on tax-exclusive amount)
      const taxPercent = parseFloat(bookingData.tax_percentage.toString()) || 0;
      const taxDivisor = 1 + (taxPercent / 100);
      const amountForCalculation = rate + extraCharge;
      const totalBaseExclGst = amountForCalculation / taxDivisor;

      let discountAmountExclGst = 0;
      if (billingData.discount_type === "percentage") {
        const discountPercentage = parseFloat(billingData.discount_percentage.toString()) || 0;
        discountAmountExclGst = (totalBaseExclGst * discountPercentage) / 100;
        discountAmount = (amountForCalculation * discountPercentage) / 100;
      } else {
        discountAmountExclGst = parseFloat(billingData.discount_amount.toString()) || 0;
        discountAmount = discountAmountExclGst; 
      }

      const finalBaseExclGst = Math.max(0, totalBaseExclGst - discountAmountExclGst);
      calculatedTaxAmount = finalBaseExclGst * (taxPercent / 100);
      finalAmount = finalBaseExclGst + calculatedTaxAmount;
    } else {
      finalAmount = totalAmount - discountAmount + taxAmount + extraCharge;
    }

    setBillingData((prev) => ({
      ...prev,
      total_amount: totalAmount,
      discount_amount: discountAmount,
      tax_amount: propertyMetadata.is_gst_inclusive 
        ? Math.round(calculatedTaxAmount * 100) / 100
        : prev.tax_amount,
      final_amount: Math.max(0, Math.round(finalAmount * 100) / 100),
    }));
  };

  useEffect(() => {
    if (bookingData.rate) {
      calculateBilling();
    }
  }, [bookingData.rate]);

  useEffect(() => {
    if (bookingData.rate) {
      calculateBilling();
    }
  }, [
    bookingData.rate,
    billingData.discount_percentage,
    billingData.discount_amount,
    billingData.discount_type,
    billingData.tax_amount,
    billingData.extra_charge,
  ]);

  const handleBookingChange = (
    field: keyof RoomBookingData,
    value: string | number
  ) => {
    setBookingData((prev) => ({ ...prev, [field]: value }));
  };

  const handleBillingChange = (
    field: keyof BillingData,
    value: number | string
  ) => {
    setBillingData((prev) => ({ ...prev, [field]: value }));
  };

  const handleGroupBillingChange = (
    index: number,
    field: keyof BillingData,
    value: number | string
  ) => {
    setAllBillingsData((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleGroupBookingChange = (
    index: number,
    field: keyof RoomBookingData,
    value: string | number
  ) => {
    setAllBookingsData((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isGroupMode && bookings && allBookingsData.length > 0) {
        // Group editing mode - update all bookings
        for (let i = 0; i < bookings.length; i++) {
          const originalBooking = bookings[i];
          const bookingDataItem = allBookingsData[i];

          // Update room status if room changed
          if (bookingDataItem.room_id !== originalBooking.room_id) {
            // Set old room to available
            await supabase
              .from("rooms")
              .update({ status: "AVAILABLE" })
              .eq("id", originalBooking.room_id);

            // Set new room to occupied
            await supabase
              .from("rooms")
              .update({ status: "OCCUPIED" })
              .eq("id", bookingDataItem.room_id);
          }

          // Update room booking
          const bookingUpdateData = {
            guest_name: bookingData.guest_name, // Use shared guest info
            guest_email: bookingData.guest_email,
            guest_phone: bookingData.guest_phone,
            guest_whatsapp: bookingData.guest_whatsapp,
            guest_address: bookingData.guest_address,
            check_in_date: bookingDataItem.check_in_date,
            check_out_date: bookingDataItem.check_out_date,
            check_in_time: bookingDataItem.check_in_time,
            check_out_time: bookingDataItem.check_out_time,
            adults: bookingDataItem.adults,
            children: bookingDataItem.children,
            rate: bookingDataItem.rate,
            advance_amount: bookingDataItem.advance_amount,
            discount_percentage:
              bookingDataItem.discount_type === "percentage"
                ? bookingDataItem.discount_percentage
                : 0,
            discount_amount:
              bookingDataItem.discount_type === "amount"
                ? bookingDataItem.discount_amount
                : 0,
            tax_percentage: bookingDataItem.tax_percentage,
            total_amount: bookingDataItem.total_amount,
            status: bookingDataItem.status,
            room_id: bookingDataItem.room_id,
          };

          const { error: bookingError } = await supabase
            .from("room_bookings")
            .update(bookingUpdateData)
            .eq("id", originalBooking.id);

          if (bookingError) throw bookingError;

          // Update or create billing if exists
          const billingItem = allBillingsData[i];
          if (billingItem && billingItem.id) {
            const rate = parseFloat(bookingDataItem.rate.toString()) || 0;
            const taxAmount =
              parseFloat(billingItem.tax_amount.toString()) || 0;
            const extraCharge =
              parseFloat(billingItem.extra_charge.toString()) || 0;

            let discountAmount = 0;
            if (billingItem.discount_type === "percentage") {
              const discountPercentage =
                parseFloat(billingItem.discount_percentage.toString()) || 0;
              discountAmount = (rate * discountPercentage) / 100;
            } else {
              discountAmount =
                parseFloat(billingItem.discount_amount.toString()) || 0;
            }

            const totalAmount = rate;
            let finalAmount = 0;
            let finalTaxAmount = taxAmount;
            const metadata = groupPropertyMetadata[i] || { is_gst_inclusive: false };

            if (metadata.is_gst_inclusive) {
              const taxPercent = parseFloat(bookingDataItem.tax_percentage.toString()) || 0;
              const taxDivisor = 1 + (taxPercent / 100);
              const amountForCalculation = rate + extraCharge;
              const totalBaseExclGst = amountForCalculation / taxDivisor;

              let discountAmountExclGst = 0;
              if (billingItem.discount_type === "percentage") {
                const discountPercentage = parseFloat(billingItem.discount_percentage.toString()) || 0;
                discountAmountExclGst = (totalBaseExclGst * discountPercentage) / 100;
                discountAmount = (amountForCalculation * discountPercentage) / 100;
              } else {
                discountAmountExclGst = parseFloat(billingItem.discount_amount.toString()) || 0;
                discountAmount = discountAmountExclGst;
              }

              const finalBaseExclGst = Math.max(0, totalBaseExclGst - discountAmountExclGst);
              finalTaxAmount = finalBaseExclGst * (taxPercent / 100);
              finalAmount = finalBaseExclGst + finalTaxAmount;
            } else {
              finalAmount = totalAmount - discountAmount + taxAmount + extraCharge;
            }

            const billingUpdateData = {
              total_amount: totalAmount,
              discount_amount: discountAmount,
              discount_percentage:
                billingItem.discount_type === "percentage"
                  ? parseFloat(billingItem.discount_percentage.toString()) || 0
                  : 0,
              tax_amount: Math.round(finalTaxAmount * 100) / 100,
              extra_charge: extraCharge,
              final_amount: Math.max(0, Math.round(finalAmount * 100) / 100),
              advance_amount:
                parseFloat(billingItem.advance_amount.toString()) || 0,
              paid_amount: parseFloat(billingItem.paid_amount.toString()) || 0,
              payment_status: billingItem.payment_status,
            };

            const { error: billingError } = await supabase
              .from("room_billing")
              .update(billingUpdateData)
              .eq("id", billingItem.id);

            if (billingError) throw billingError;
          }
        }

        // Update customer if exists (use first booking's customer_id)
        if (bookings[0].customer_id) {
          const { error: customerError } = await supabase
            .from("customers")
            .update({
              name: bookingData.guest_name,
              email: bookingData.guest_email,
              contact: bookingData.guest_phone,
              whatsapp: bookingData.guest_whatsapp,
              address: bookingData.guest_address,
            })
            .eq("id", bookings[0].customer_id);

          if (customerError) throw customerError;
        }
      } else {
        // Single booking mode
        // Update room status if room changed
        if (bookingData.room_id !== booking.room_id) {
          // Set old room to available
          await supabase
            .from("rooms")
            .update({ status: "AVAILABLE" })
            .eq("id", booking.room_id);

          // Set new room to occupied
          await supabase
            .from("rooms")
            .update({ status: "OCCUPIED" })
            .eq("id", bookingData.room_id);
        }

        // Update room booking
        const bookingUpdateData = {
          guest_name: bookingData.guest_name,
          guest_email: bookingData.guest_email,
          guest_phone: bookingData.guest_phone,
          guest_whatsapp: bookingData.guest_whatsapp,
          guest_address: bookingData.guest_address,
          check_in_date: bookingData.check_in_date,
          check_out_date: bookingData.check_out_date,
          check_in_time: bookingData.check_in_time,
          check_out_time: bookingData.check_out_time,
          adults: bookingData.adults,
          children: bookingData.children,
          rate: bookingData.rate,
          advance_amount: bookingData.advance_amount,
          discount_percentage:
            bookingData.discount_type === "percentage"
              ? bookingData.discount_percentage
              : 0,
          discount_amount:
            bookingData.discount_type === "amount"
              ? bookingData.discount_amount
              : 0,
          tax_percentage: bookingData.tax_percentage,
          total_amount: bookingData.total_amount,
          status: bookingData.status,
          room_id: bookingData.room_id,
        };

        const { error: bookingError } = await supabase
          .from("room_bookings")
          .update(bookingUpdateData)
          .eq("id", booking.id);

        if (bookingError) throw bookingError;

        // Update or create billing
        const rate = parseFloat(bookingData.rate.toString()) || 0;
        const taxAmount = parseFloat(billingData.tax_amount.toString()) || 0;
        const extraCharge =
          parseFloat(billingData.extra_charge.toString()) || 0;

        let discountAmount = 0;
        if (billingData.discount_type === "percentage") {
          const discountPercentage =
            parseFloat(billingData.discount_percentage.toString()) || 0;
          discountAmount = (rate * discountPercentage) / 100;
        } else {
          discountAmount =
            parseFloat(billingData.discount_amount.toString()) || 0;
        }

        const totalAmount = rate;
        let finalAmount = 0;
        let finalTaxAmount = taxAmount;

        if (propertyMetadata.is_gst_inclusive) {
          const taxPercent = parseFloat(bookingData.tax_percentage.toString()) || 0;
          const taxDivisor = 1 + (taxPercent / 100);
          const amountForCalculation = rate + extraCharge;
          const totalBaseExclGst = amountForCalculation / taxDivisor;

          let discountAmountExclGst = 0;
          if (billingData.discount_type === "percentage") {
            const discountPercentage = parseFloat(billingData.discount_percentage.toString()) || 0;
            discountAmountExclGst = (totalBaseExclGst * discountPercentage) / 100;
            discountAmount = (amountForCalculation * discountPercentage) / 100;
          } else {
            discountAmountExclGst = parseFloat(billingData.discount_amount.toString()) || 0;
            discountAmount = discountAmountExclGst;
          }

          const finalBaseExclGst = Math.max(0, totalBaseExclGst - discountAmountExclGst);
          finalTaxAmount = finalBaseExclGst * (taxPercent / 100);
          finalAmount = finalBaseExclGst + finalTaxAmount;
        } else {
          finalAmount = totalAmount - discountAmount + taxAmount + extraCharge;
        }

        const billingUpdateData = {
          total_amount: totalAmount,
          discount_amount: discountAmount,
          discount_percentage:
            billingData.discount_type === "percentage"
              ? parseFloat(billingData.discount_percentage.toString()) || 0
              : 0,
          tax_amount: Math.round(finalTaxAmount * 100) / 100,
          extra_charge: extraCharge,
          final_amount: Math.max(0, Math.round(finalAmount * 100) / 100),
          advance_amount:
            parseFloat(billingData.advance_amount.toString()) || 0,
          paid_amount: parseFloat(billingData.paid_amount.toString()) || 0,
          payment_status: billingData.payment_status || "pending",
        };

        if (existingBilling) {
          // Update existing billing
          const { error: billingError } = await supabase
            .from("room_billing")
            .update(billingUpdateData)
            .eq("id", existingBilling.id);

          if (billingError) throw billingError;
        } else if (
          extraCharge > 0 ||
          taxAmount > 0 ||
          discountAmount > 0 ||
          billingData.advance_amount > 0
        ) {
          // Create new billing if user has entered billing information
          const { error: billingError } = await supabase
            .from("room_billing")
            .insert({
              booking_id: booking.id,
              ...billingUpdateData,
            });

          if (billingError) throw billingError;
        }

        // Update customer if exists
        if (booking.customer_id) {
          const { error: customerError } = await supabase
            .from("customers")
            .update({
              name: bookingData.guest_name,
              email: bookingData.guest_email,
              contact: bookingData.guest_phone,
              whatsapp: bookingData.guest_whatsapp,
              address: bookingData.guest_address,
            })
            .eq("id", booking.customer_id);

          if (customerError) throw customerError;
        }
      }

      onBookingUpdated();
      onClose();
    } catch (error) {
      console.error("Error updating room booking:", error);
      alert("Failed to update room booking. Please try again.");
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
            <Bed className="w-5 h-5 text-[#81928d]" />
            Edit Room Booking
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Guest Information */}
          <Card className="border-[#81928d]/20">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 text-[#1e2a23]">
                <User className="w-5 h-5 text-[#81928d]" />
                Guest Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Guest Name *
                  </Label>
                  <Input
                    value={bookingData.guest_name}
                    onChange={(e) =>
                      handleBookingChange("guest_name", e.target.value)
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
                    value={bookingData.guest_email}
                    onChange={(e) =>
                      handleBookingChange("guest_email", e.target.value)
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Phone *
                  </Label>
                  <Input
                    value={bookingData.guest_phone}
                    onChange={(e) =>
                      handleBookingChange("guest_phone", e.target.value)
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
                    value={bookingData.guest_whatsapp}
                    onChange={(e) =>
                      handleBookingChange("guest_whatsapp", e.target.value)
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
                  value={bookingData.guest_address}
                  onChange={(e) =>
                    handleBookingChange("guest_address", e.target.value)
                  }
                  className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                />
              </div>
            </CardContent>
          </Card>

          {/* Booking Information */}
          <Card className="border-[#81928d]/20">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 text-[#1e2a23]">
                <Calendar className="w-5 h-5 text-[#81928d]" />
                {isGroupMode
                  ? `Booking Information (${bookings?.length || 0} Rooms)`
                  : "Booking Information"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isGroupMode && allBookingsData.length > 0 ? (
                // Group mode - show all rooms
                <div className="space-y-6">
                  {allBookingsData.map((bookingItem, index) => {
                    const originalBooking = bookings?.[index];
                    const billingItem = allBillingsData[index] || billingData;
                    return (
                      <div
                        key={originalBooking?.id || index}
                        className="border border-[#81928d]/20 rounded-lg p-4 bg-gradient-to-br from-blue-50/50 to-indigo-50/50"
                      >
                        <div className="flex items-center justify-between mb-4">
                          <h4 className="font-semibold text-[#1e2a23] flex items-center gap-2">
                            <Bed className="w-4 h-4 text-[#81928d]" />
                            Room{" "}
                            {originalBooking?.room_number ||
                              bookingItem.room_id}
                          </h4>
                          <Badge className="bg-blue-100 text-blue-800">
                            Room {index + 1} of {allBookingsData.length}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                          <div>
                            <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              Check-in Date *
                            </Label>
                            <Input
                              type="date"
                              value={bookingItem.check_in_date}
                              onChange={(e) =>
                                handleGroupBookingChange(
                                  index,
                                  "check_in_date",
                                  e.target.value
                                )
                              }
                              className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                              required
                            />
                          </div>
                          <div>
                            <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              Check-out Date *
                            </Label>
                            <Input
                              type="date"
                              value={bookingItem.check_out_date}
                              onChange={(e) =>
                                handleGroupBookingChange(
                                  index,
                                  "check_out_date",
                                  e.target.value
                                )
                              }
                              min={bookingItem.check_in_date}
                              className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                              required
                            />
                          </div>
                          <div>
                            <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                              <Clock className="w-4 h-4" />
                              Check-in Time
                            </Label>
                            <Input
                              type="time"
                              value={bookingItem.check_in_time}
                              onChange={(e) =>
                                handleGroupBookingChange(
                                  index,
                                  "check_in_time",
                                  e.target.value
                                )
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
                              value={bookingItem.check_out_time}
                              onChange={(e) =>
                                handleGroupBookingChange(
                                  index,
                                  "check_out_time",
                                  e.target.value
                                )
                              }
                              className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                          <div>
                            <Label className="text-sm font-medium text-gray-700">
                              Adults *
                            </Label>
                            <Input
                              type="number"
                              min="1"
                              value={bookingItem.adults}
                              onChange={(e) =>
                                handleGroupBookingChange(
                                  index,
                                  "adults",
                                  parseInt(e.target.value) || 1
                                )
                              }
                              className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                              required
                            />
                          </div>
                          <div>
                            <Label className="text-sm font-medium text-gray-700">
                              Children
                            </Label>
                            <Input
                              type="number"
                              min="0"
                              value={bookingItem.children}
                              onChange={(e) =>
                                handleGroupBookingChange(
                                  index,
                                  "children",
                                  parseInt(e.target.value) || 0
                                )
                              }
                              className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                            />
                          </div>
                          <div>
                            <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                              <IndianRupee className="w-4 h-4" />
                              Rate (₹) *
                            </Label>
                            <Input
                              type="number"
                              value={bookingItem.rate}
                              onChange={(e) =>
                                handleGroupBookingChange(
                                  index,
                                  "rate",
                                  parseFloat(e.target.value) || 0
                                )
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
                              value={bookingItem.status}
                              onChange={(e) =>
                                handleGroupBookingChange(
                                  index,
                                  "status",
                                  e.target.value
                                )
                              }
                              className="w-full mt-1 px-3 py-2 border border-[#81928d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                            >
                              <option value="confirmed">Confirmed</option>
                              <option value="checked_in">Checked In</option>
                              <option value="checked_out">Checked Out</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </div>
                        </div>

                        {/* Billing for this room */}
                        {billingItem && billingItem.id && (
                          <div className="mt-4 pt-4 border-t border-[#81928d]/20">
                            <h5 className="font-semibold text-sm text-[#1e2a23] mb-3">
                              Billing for Room {originalBooking?.room_number}
                            </h5>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <Label className="text-sm font-medium text-gray-700">
                                  Tax Amount (₹)
                                </Label>
                                <Input
                                  type="number"
                                  value={billingItem.tax_amount || ""}
                                  onChange={(e) =>
                                    handleGroupBillingChange(
                                      index,
                                      "tax_amount",
                                      e.target.value
                                    )
                                  }
                                  className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                                  placeholder="0"
                                />
                              </div>
                              <div>
                                <Label className="text-sm font-medium text-gray-700">
                                  Extra Charge (₹)
                                </Label>
                                <Input
                                  type="number"
                                  value={billingItem.extra_charge || ""}
                                  onChange={(e) =>
                                    handleGroupBillingChange(
                                      index,
                                      "extra_charge",
                                      e.target.value
                                    )
                                  }
                                  className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                                  placeholder="0"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                // Single booking mode
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        Check-in Date *
                      </Label>
                      <Input
                        type="date"
                        value={bookingData.check_in_date}
                        onChange={(e) =>
                          handleBookingChange("check_in_date", e.target.value)
                        }
                        className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        Check-out Date *
                      </Label>
                      <Input
                        type="date"
                        value={bookingData.check_out_date}
                        onChange={(e) =>
                          handleBookingChange("check_out_date", e.target.value)
                        }
                        min={bookingData.check_in_date}
                        className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        Check-in Time
                      </Label>
                      <Input
                        type="time"
                        value={bookingData.check_in_time}
                        onChange={(e) =>
                          handleBookingChange("check_in_time", e.target.value)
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
                        value={bookingData.check_out_time}
                        onChange={(e) =>
                          handleBookingChange("check_out_time", e.target.value)
                        }
                        className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                        <Bed className="w-4 h-4" />
                        Room *
                      </Label>
                      <select
                        value={bookingData.room_id}
                        onChange={(e) =>
                          handleBookingChange("room_id", e.target.value)
                        }
                        className="w-full mt-1 px-3 py-2 border border-[#81928d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                        required
                      >
                        <option value="">Select Room</option>
                        {availableRooms.map((room) => (
                          <option key={room.id} value={room.id}>
                            Room {room.room_number} - {room.room_types?.name} (
                            {room.status})
                          </option>
                        ))}
                      </select>
                      {currentRoom && (
                        <div className="mt-1 text-xs text-gray-500">
                          Current: Room {currentRoom.room_number} -{" "}
                          {currentRoom.room_types?.name}
                        </div>
                      )}
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700">
                        Status
                      </Label>
                      <select
                        value={bookingData.status}
                        onChange={(e) =>
                          handleBookingChange("status", e.target.value)
                        }
                        className="w-full mt-1 px-3 py-2 border border-[#81928d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="checked_in">Checked In</option>
                        <option value="checked_out">Checked Out</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-700">
                        Adults *
                      </Label>
                      <Input
                        type="number"
                        min="1"
                        value={bookingData.adults}
                        onChange={(e) =>
                          handleBookingChange(
                            "adults",
                            parseInt(e.target.value) || 1
                          )
                        }
                        className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700">
                        Children
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        value={bookingData.children}
                        onChange={(e) =>
                          handleBookingChange(
                            "children",
                            parseInt(e.target.value) || 0
                          )
                        }
                        className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                      />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700 flex items-center gap-1">
                        <IndianRupee className="w-4 h-4" />
                        Rate (₹) *
                      </Label>
                      <Input
                        type="number"
                        value={bookingData.rate}
                        onChange={(e) =>
                          handleBookingChange(
                            "rate",
                            parseFloat(e.target.value) || 0
                          )
                        }
                        className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700">
                        Property
                      </Label>
                      <Input
                        value={
                          currentRoom?.properties_admin?.name || "Loading..."
                        }
                        className="mt-1 border-[#81928d]/30 bg-gray-50"
                        disabled
                      />
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Billing Information */}
          <Card className="border-[#81928d]/20">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 text-[#1e2a23]">
                <IndianRupee className="w-5 h-5 text-[#81928d]" />
                Billing Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Advance Amount (₹)
                  </Label>
                  <Input
                    type="number"
                    value={bookingData.advance_amount}
                    onChange={(e) =>
                      handleBookingChange(
                        "advance_amount",
                        parseFloat(e.target.value) || 0
                      )
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Tax (%)
                  </Label>
                  <Input
                    type="number"
                    value={bookingData.tax_percentage}
                    onChange={(e) =>
                      handleBookingChange(
                        "tax_percentage",
                        parseFloat(e.target.value) || 0
                      )
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Extra Charge (₹)
                  </Label>
                  <Input
                    type="number"
                    value={billingData.extra_charge || ""}
                    onChange={(e) =>
                      handleBillingChange("extra_charge", e.target.value)
                    }
                    className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Discount Type
                  </Label>
                  <select
                    value={bookingData.discount_type}
                    onChange={(e) => {
                      handleBookingChange("discount_type", e.target.value);
                      // Reset discount values when switching type
                      if (e.target.value === "percentage") {
                        handleBookingChange("discount_amount", 0);
                      } else {
                        handleBookingChange("discount_percentage", 0);
                      }
                    }}
                    className="w-full mt-1 px-3 py-2 border border-[#81928d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="amount">Amount (₹)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {bookingData.discount_type === "percentage" ? (
                    <div>
                      <Label className="text-sm font-medium text-gray-700">
                        Discount (%)
                      </Label>
                      <Input
                        type="number"
                        max="100"
                        min="0"
                        value={bookingData.discount_percentage}
                        onChange={(e) =>
                          handleBookingChange(
                            "discount_percentage",
                            parseFloat(e.target.value) || 0
                          )
                        }
                        className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                      />
                    </div>
                  ) : (
                    <div>
                      <Label className="text-sm font-medium text-gray-700">
                        Discount Amount (₹)
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        max={bookingData.rate}
                        value={bookingData.discount_amount}
                        onChange={(e) =>
                          handleBookingChange(
                            "discount_amount",
                            parseFloat(e.target.value) || 0
                          )
                        }
                        className="mt-1 border-[#81928d]/30 focus:border-[#81928d]"
                      />
                    </div>
                  )}

                  <div>
                    <Label className="text-sm font-medium text-gray-700">
                      Calculated Discount (₹)
                    </Label>
                    <Input
                      type="number"
                      value={(() => {
                        if (bookingData.discount_type === "percentage") {
                          return ((bookingData.rate * bookingData.discount_percentage) / 100).toFixed(2);
                        } else {
                          if (propertyMetadata.is_gst_inclusive) {
                            // Logic matches Method A for amount: Final Amount Reduction is exactly the discount amount
                            // However, let's just show the entered amount for clarity in this specific field
                            return bookingData.discount_amount.toFixed(2);
                          }
                          return bookingData.discount_amount.toFixed(2);
                        }
                      })()}
                      className="mt-1 border-[#81928d]/30 bg-gray-50"
                      disabled
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Advanced Billing Information */}
          {existingBilling && (
            <Card className="border-[#81928d]/20">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2 text-[#1e2a23]">
                  <IndianRupee className="w-5 h-5 text-[#81928d]" />
                  Advanced Billing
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
                      Extra Charge (₹)
                    </Label>
                    <Input
                      type="number"
                      value={billingData.extra_charge || ""}
                      onChange={(e) =>
                        handleBillingChange("extra_charge", e.target.value)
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

export default EditRoomBookingModal;
