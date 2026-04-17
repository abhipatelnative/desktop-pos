import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Receipt,
  Calculator,
  CreditCard,
  FileText,
  IndianRupee,
  ArrowLeft,
  Download,
  Bed,
  Calendar,
  User,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import { formatDateToIndian } from "@/utils/dateFormat";
import { resolveTaxPercentage } from "@/utils/taxUtils";

interface RoomBookingData {
  id?: string;
  guest_name: string;
  guest_email?: string;
  guest_phone?: string;
  guest_whatsapp?: string;
  guest_address?: string;
  room_number: string;
  property_name: string;
  room_type: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time?: string;
  check_out_time?: string;
  adults: number;
  children: number;
  rate: number;
  customer_id?: string;
  room_id?: string;
  property_id?: string;
  status?: string;
  special_requests?: string;
  company_name?: string;
  gst_no?: string;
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

interface BillingData {
  total_amount: number;
  advance_amount: number;
  paid_amount: number;
  discount_amount: number;
  discount_percentage: number;
  tax_percentage: number;
  tax_amount: number;
  extra_charge: number;
  final_amount: number;
  payment_status: string;
  notes: string;
}

interface RoomBillingData {
  room_id: string;
  room_number: string;
  property_name: string;
  room_type: string;
  rate: number;
  nights: number;
  billing: BillingData;
  gst_rules?: any[];
  is_gst_inclusive?: boolean;
  company_gst_number?: string | null;
  bank_name?: string | null;
  bank_account_holder_name?: string | null;
  bank_account_number?: string | null;
  bank_ifsc_code?: string | null;
  bank_branch?: string | null;
}

const CreateRoomInvoice = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const urlParams = new URLSearchParams(window.location.search);
  const bookingId = location.state?.bookingId || urlParams.get("bookingId");
  const bookingData = location.state?.bookingData;
  const allBookingsData = location.state?.allBookingsData;

  const [booking, setBooking] = useState<RoomBookingData | null>(null);
  const [formData, setFormData] = useState<BillingData>({
    total_amount: 0,
    advance_amount: 0,
    paid_amount: 0,
    discount_amount: 0,
    discount_percentage: 0,
    tax_percentage: 18,
    tax_amount: 0,
    extra_charge: 0,
    final_amount: 0,
    payment_status: "unpaid",
    notes: "",
  });
  const [roomBillingData, setRoomBillingData] = useState<RoomBillingData[]>([]);
  const [loading, setLoading] = useState(false);
  const [generatedInvoiceNumber, setGeneratedInvoiceNumber] = useState<string | null>(null);
  const [discountType, setDiscountType] = useState<"percentage" | "amount">(
    "amount"
  );
  const [roomPaymentTypes, setRoomPaymentTypes] = useState<
    ("advance" | "total" | "unpaid")[]
  >([]);
  const [combinedExtraCharge, setCombinedExtraCharge] = useState<number>(0);
  const [combinedDiscountAmount, setCombinedDiscountAmount] =
    useState<number>(0);
  const [combinedDiscountPercentage, setCombinedDiscountPercentage] =
    useState<number>(0);
  const [combinedPaymentType, setCombinedPaymentType] = useState<
    "advance" | "total" | "unpaid"
  >("advance");
  const [combinedPaymentAmount, setCombinedPaymentAmount] = useState<number>(0);
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const [roomTaxSlabs, setRoomTaxSlabs] = useState<
    Array<{ min: number; max: number | null; tax_percentage: number }>
  >([]);
  const [selectedRoomIndex, setSelectedRoomIndex] = useState<number>(0);

  const isMultiRoom = useMemo(() => {
    const countFromState = roomBillingData.length;
    const countFromProps = allBookingsData?.length ?? 0;
    return Math.max(countFromState, countFromProps) > 1;
  }, [roomBillingData, allBookingsData]);

  // Calculate total base amount for proportional distribution
  const totalBaseAmount = useMemo(() => {
    return roomBillingData.reduce((sum, room) => {
      return sum + (room.billing.total_amount || 0);
    }, 0);
  }, [roomBillingData]);

  // Effect to distribute combined values when they change (only for multiple rooms)
  useEffect(() => {
    if (!isMultiRoom || totalBaseAmount === 0) return;

    setRoomBillingData((prev) => {
      const updated = prev.map((room) => {
        const roomBaseAmount = room.billing.total_amount || 0;
        const proportion =
          totalBaseAmount > 0 ? roomBaseAmount / totalBaseAmount : 0;

        // Distribute extra charge
        const distributedExtraCharge = combinedExtraCharge * proportion;

        // Distribute discount
        let distributedDiscountAmount = 0;
        let distributedDiscountPercentage = 0;
        if (discountType === "percentage") {
          // Divide percentage by number of rooms for equal distribution
          distributedDiscountPercentage =
            combinedDiscountPercentage / prev.length;
        } else {
          distributedDiscountAmount = combinedDiscountAmount * proportion;
        }

        // Distribute payment
        const distributedPaymentAmount =
          combinedPaymentType === "total"
            ? 0 // Will be set to final_amount after recalculation
            : combinedPaymentAmount * proportion;

        // Update billing with distributed values
        const updatedBilling = {
          ...room.billing,
          extra_charge: distributedExtraCharge,
          discount_amount: distributedDiscountAmount,
          discount_percentage: distributedDiscountPercentage,
        };

        // Recalculate amounts first
        const recalculatedBilling = calculateRoomAmounts(
          updatedBilling,
          discountType,
          combinedPaymentType,
          room.gst_rules,
          room.is_gst_inclusive,
          room.billing.tax_percentage,
          room.rate // Pass per-night rate for GST slab resolution
        );

        // Set payment amounts based on payment type (after recalculation)
        if (combinedPaymentType === "total") {
          recalculatedBilling.advance_amount = 0;
          recalculatedBilling.paid_amount = recalculatedBilling.final_amount;
        } else if (combinedPaymentType === "advance") {
          recalculatedBilling.advance_amount = distributedPaymentAmount;
          recalculatedBilling.paid_amount = 0;
        } else {
          recalculatedBilling.advance_amount = 0;
          recalculatedBilling.paid_amount = 0;
        }

        return {
          ...room,
          billing: recalculatedBilling,
        };
      });

      // Update payment types array
      setRoomPaymentTypes(updated.map(() => combinedPaymentType));

      syncFormDataWithRooms(updated);
      return updated;
    });
  }, [
    combinedExtraCharge,
    combinedDiscountAmount,
    combinedDiscountPercentage,
    combinedPaymentType,
    combinedPaymentAmount,
    discountType,
    totalBaseAmount,
    isMultiRoom,
  ]);

  // Ensure selectedRoomIndex is valid when rooms change
  useEffect(() => {
    if (
      roomBillingData.length > 0 &&
      selectedRoomIndex >= roomBillingData.length
    ) {
      setSelectedRoomIndex(0);
    }
  }, [roomBillingData.length, selectedRoomIndex]);

  const multiRoomSummary = useMemo(() => {
    return roomBillingData.reduce(
      (acc, room) => {
        const billing = room.billing;
        const total = Number(billing.total_amount) || 0;
        const final = Number(billing.final_amount) || 0;
        const advance = Number(billing.advance_amount) || 0;
        const paid = Number(billing.paid_amount) || 0;
        const discount = Number(billing.discount_amount) || 0;
        const tax = Number(billing.tax_amount) || 0;
        const extra = Number(billing.extra_charge) || 0;
        const outstanding = Math.max(0, final - advance - paid);

        acc.totalAmount += total;
        acc.totalFinal += final;
        acc.totalAdvance += advance;
        acc.totalPaid += paid;
        acc.totalDiscount += discount;
        acc.totalTax += tax;
        acc.totalExtra += extra;
        acc.totalOutstanding += outstanding;

        return acc;
      },
      {
        totalAmount: 0,
        totalFinal: 0,
        totalAdvance: 0,
        totalPaid: 0,
        totalDiscount: 0,
        totalTax: 0,
        totalExtra: 0,
        totalOutstanding: 0,
      }
    );
  }, [roomBillingData]);


  const syncFormDataWithRooms = (rooms: RoomBillingData[]) => {
    if (rooms.length === 0) return;

    const totals = rooms.reduce(
      (acc, room) => {
        const billing = room.billing;
        acc.total_amount += billing.total_amount || 0;
        acc.advance_amount += billing.advance_amount || 0;
        acc.paid_amount += billing.paid_amount || 0;
        acc.discount_amount += billing.discount_amount || 0;
        acc.tax_amount += billing.tax_amount || 0;
        acc.extra_charge += billing.extra_charge || 0;
        acc.final_amount += billing.final_amount || 0;
        return acc;
      },
      {
        total_amount: 0,
        advance_amount: 0,
        paid_amount: 0,
        discount_amount: 0,
        tax_amount: 0,
        extra_charge: 0,
        final_amount: 0,
      }
    );

    const totalCollected = totals.advance_amount + totals.paid_amount;
    let paymentStatus: BillingData["payment_status"] = "unpaid";
    if (totalCollected >= totals.final_amount && totals.final_amount > 0) {
      paymentStatus = "paid";
    } else if (totalCollected > 0) {
      paymentStatus = "partial";
    }

    setFormData((prev) => ({
      ...prev,
      total_amount: totals.total_amount,
      advance_amount: totals.advance_amount,
      paid_amount: totals.paid_amount,
      discount_amount: totals.discount_amount,
      discount_percentage: prev.discount_percentage,
      tax_percentage: prev.tax_percentage,
      tax_amount: totals.tax_amount,
      extra_charge: totals.extra_charge,
      final_amount: totals.final_amount,
      payment_status: paymentStatus,
    }));
  };

  const calculateNights = (checkIn: string, checkOut: string) => {
    if (!checkIn || !checkOut) return 0;
    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    const diffTime = checkOutDate.getTime() - checkInDate.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(1, diffDays);
  };

  const initializeRoomBillingData = async (bookingsData: any[]) => {
    try {
      // 1. Get room IDs and fetch their property IDs + Master details
      const roomIds = bookingsData.map(b => b.room_id).filter(Boolean);

      const { data: roomsWithMaster, error: roomError } = await supabase
        .from('rooms')
        .select(`
          id,
          property_id,
          properties_admin (
            master_property_id,
            master_properties (
              gst_rules,
              is_gst_inclusive,
              gst_number,
              bank_name,
              bank_account_holder_name,
              bank_account_number,
              bank_ifsc_code,
              bank_branch
            )
          )
        `)
        .in('id', roomIds);

      const masterDetailsMap = new Map();
      roomsWithMaster?.forEach((r: any) => {
        const master = r.properties_admin?.master_properties;
        masterDetailsMap.set(r.id, {
          gst_rules: master?.gst_rules || [],
          is_gst_inclusive: master?.is_gst_inclusive || false,
          gst_number: master?.gst_number || null,
          bank_name: master?.bank_name || null,
          bank_account_holder_name: master?.bank_account_holder_name || null,
          bank_account_number: master?.bank_account_number || null,
          bank_ifsc_code: master?.bank_ifsc_code || null,
          bank_branch: master?.bank_branch || null,
        });
      });

      const roomBilling = bookingsData.map((room: any) => {
        const nights = calculateNights(room.check_in_date, room.check_out_date);
        const rate = parseFloat(room.rate) || 0;
        const totalAmount = rate * nights;

        const master = masterDetailsMap.get(room.room_id) || { gst_rules: [], is_gst_inclusive: false };

        return {
          room_id: room.room_id,
          room_number: room.room_number,
          property_name: room.property_name,
          room_type: room.room_type,
          rate: rate,
          nights: nights,
          gst_rules: master.gst_rules,
          is_gst_inclusive: master.is_gst_inclusive,
          company_gst_number: master.gst_number,
          bank_name: master.bank_name || null,
          bank_account_holder_name: master.bank_account_holder_name || null,
          bank_account_number: master.bank_account_number || null,
          bank_ifsc_code: master.bank_ifsc_code || null,
          bank_branch: master.bank_branch || null,
          billing: calculateRoomAmounts(
            {
              total_amount: totalAmount,
              advance_amount: 0,
              paid_amount: 0,
              discount_amount: 0,
              discount_percentage: 0,
              tax_percentage: room.tax_percentage || 18,
              tax_amount: 0,
              extra_charge: 0,
              final_amount: totalAmount,
              payment_status: "unpaid",
              notes: "",
            },
            discountType,
            "advance",
            master.gst_rules,
            master.is_gst_inclusive,
            room.tax_percentage, // Pass initial tax if exists
            rate // Pass per-night rate for GST slab resolution
          ),
        };
      });

      setRoomBillingData(roomBilling);
      setRoomPaymentTypes(roomBilling.map(() => "advance"));
      syncFormDataWithRooms(roomBilling);
    } catch (err) {
      console.error("Error initializing room billing data:", err);
      toast.error("Failed to initialize billing details");
    }
  };

  const calculateRoomAmounts = (
    roomBilling: BillingData,
    roomDiscountType: "percentage" | "amount",
    paymentMode: "advance" | "total" | "unpaid",
    gstRules: any[] = [],
    isGstInclusive: boolean = false,
    
    manualTaxPercent?: number,
    perNightRate?: number // NEW: Per-night rate for GST slab resolution
  ) => {
    // 1. Resolve Tax % from Master Rules or Fallback
    // Use per-night rate for GST slab determination (not total amount)
    const taxPercent = manualTaxPercent !== undefined
      ? manualTaxPercent
      : resolveTaxPercentage(
        perNightRate ?? roomBilling.total_amount ?? 0, // Use per-night rate if available
        gstRules,
        roomTaxSlabs
      ).taxPercentage;
    const baseEntered = roomBilling.total_amount || 0;
    const extraCharge = roomBilling.extra_charge || 0;

    let finalAmountInclusive = 0;
    let taxAmount = 0;
    let baseRateExclGst = 0;

    if (isGstInclusive) {
      // Method A: Discount on Base Price (Applied on tax-exclusive amount)
      const totalAmountInclusive = baseEntered + extraCharge;
      const taxDivisor = 1 + (taxPercent / 100);
      const totalBaseRateExclGst = totalAmountInclusive / taxDivisor;

      let discountAmountExclGst = 0;
      if (roomDiscountType === "percentage") {
        discountAmountExclGst = (totalBaseRateExclGst * (roomBilling.discount_percentage || 0)) / 100;
      } else {
        discountAmountExclGst = roomBilling.discount_amount || 0;
      }

      baseRateExclGst = Math.max(0, totalBaseRateExclGst - discountAmountExclGst);
      taxAmount = baseRateExclGst * (taxPercent / 100);
      finalAmountInclusive = baseRateExclGst + taxAmount;
    } else {
      // Case B: Rate entered is TAX-EXCLUSIVE (e.g. 3500 + GST)
      const baseTotal = baseEntered + extraCharge;

      let discountAmountExcl = 0;
      if (roomDiscountType === "percentage") {
        discountAmountExcl = (baseTotal * (roomBilling.discount_percentage || 0)) / 100;
      } else {
        discountAmountExcl = roomBilling.discount_amount || 0;
      }

      baseRateExclGst = Math.max(0, baseTotal - discountAmountExcl);
      taxAmount = baseRateExclGst * (taxPercent / 100);
      finalAmountInclusive = baseRateExclGst + taxAmount;
    }

    const totalPaid = (roomBilling.advance_amount || 0) + (roomBilling.paid_amount || 0);

    let status = "unpaid";
    if (totalPaid >= finalAmountInclusive && finalAmountInclusive > 0) {
      status = "paid";
    } else if (totalPaid > 0) {
      status = "partial";
    }

    // Compute the actual discount rupee amount so it's always saved correctly
    const computedDiscountAmount = isGstInclusive
      ? (roomDiscountType === "percentage"
        ? Math.max(0, Math.round(((roomBilling.total_amount + roomBilling.extra_charge || 0) / (1 + taxPercent / 100) * (roomBilling.discount_percentage || 0) / 100) * 100) / 100)
        : roomBilling.discount_amount || 0)
      : (roomDiscountType === "percentage"
        ? Math.max(0, Math.round(((roomBilling.total_amount + roomBilling.extra_charge || 0) * (roomBilling.discount_percentage || 0) / 100) * 100) / 100)
        : roomBilling.discount_amount || 0);

    const updatedBilling = {
      ...roomBilling,
      tax_percentage: taxPercent,
      tax_amount: Math.max(0, Math.round(taxAmount * 100) / 100),
      final_amount: Math.max(0, Math.round(finalAmountInclusive * 100) / 100),
      payment_status: status,
      discount_amount: computedDiscountAmount,
    };

    // If payment type is total, ensure paid amount equals final amount
    if (paymentMode === "total") {
      updatedBilling.paid_amount = updatedBilling.final_amount;
      updatedBilling.advance_amount = 0;
      updatedBilling.payment_status =
        updatedBilling.final_amount > 0 ? "paid" : "unpaid";
    }

    return updatedBilling;
  };

  const updateRoomBilling = (
    roomIndex: number,
    field: keyof BillingData,
    value: any
  ) => {
    setRoomBillingData((prev) => {
      const updated = [...prev];
      updated[roomIndex] = {
        ...updated[roomIndex],
        billing: {
          ...updated[roomIndex].billing,
          [field]: value,
        },
      };

      // Recalculate amounts for this room
      // If we are changing total_amount (rate), we re-resolve tax.
      // If we are changing tax_percentage, we use the new value.
      // Otherwise, we keep the current tax_percentage.
      const isRateChange = field === "total_amount";
      const isTaxChange = field === "tax_percentage";
      const currentTax = updated[roomIndex].billing.tax_percentage;

      const taxToUse = isTaxChange ? value : (isRateChange ? undefined : currentTax);

      updated[roomIndex].billing = calculateRoomAmounts(
        updated[roomIndex].billing,
        discountType,
        roomPaymentTypes[roomIndex] ?? "advance",
        updated[roomIndex].gst_rules,
        updated[roomIndex].is_gst_inclusive,
        taxToUse,
        updated[roomIndex].rate // Pass per-night rate for GST slab resolution
      );

      // If payment type is total, auto-set paid amount to final amount
      if ((roomPaymentTypes[roomIndex] ?? "advance") === "total") {
        updated[roomIndex].billing.paid_amount =
          updated[roomIndex].billing.final_amount;
        updated[roomIndex].billing.advance_amount = 0;
      }

      syncFormDataWithRooms(updated);

      return updated;
    });
  };

  useEffect(() => {
    if (roomBillingData.length === 0) return;
    if (roomBillingData.length === roomPaymentTypes.length) return;

    setRoomPaymentTypes(
      roomBillingData.map((room) => {
        const billing = room.billing;
        if (
          billing.final_amount > 0 &&
          (Number(billing.paid_amount) || 0) >= Number(billing.final_amount)
        ) {
          return "total" as const;
        }
        if ((Number(billing.advance_amount) || 0) > 0) {
          return "advance" as const;
        }
        return "unpaid" as const;
      })
    );
  }, [roomBillingData, roomPaymentTypes.length]);

  const handleRoomPaymentTypeChange = (
    roomIndex: number,
    type: "advance" | "total" | "unpaid"
  ) => {
    setRoomPaymentTypes((prev) => {
      const updated = [...prev];
      updated[roomIndex] = type;
      return updated;
    });

    setRoomBillingData((prev) => {
      const updated = [...prev];
      if (!updated[roomIndex]) return prev;

      let billing = { ...updated[roomIndex].billing };

      if (type === "total") {
        billing.advance_amount = 0;
        billing.paid_amount = billing.final_amount;
      } else if (type === "unpaid") {
        billing.advance_amount = 0;
        billing.paid_amount = 0;
      } else {
        // advance mode should leave advance amount editable but reset paid amount
        billing.paid_amount = 0;
      }

      billing = calculateRoomAmounts(
        billing,
        discountType,
        type,
        updated[roomIndex].gst_rules,
        updated[roomIndex].is_gst_inclusive,
        billing.tax_percentage,
        updated[roomIndex].rate // Pass per-night rate for GST slab resolution
      );

      updated[roomIndex] = {
        ...updated[roomIndex],
        billing,
      };

      syncFormDataWithRooms(updated);

      return updated;
    });
  };

  useEffect(() => {
    if (bookingData && allBookingsData) {
      // Use booking data from CreateRoomBooking form
      setBooking(bookingData);

      // Initialize room billing data for each room
      initializeRoomBillingData(allBookingsData);

      // Auto-calculate total based on all rooms
      const totalAmount = calculateTotalAmount(allBookingsData);
      setFormData((prev) => ({ ...prev, total_amount: totalAmount }));
    } else if (bookingId) {
      // Fetch existing booking data
      fetchBookingData();
    } else {
      navigate("/room-bookings");
      return;
    }
    fetchCompanyConfig();
  }, [bookingId, bookingData, allBookingsData]);

  useEffect(() => {
    if (roomBillingData.length > 0) return;

    // Rate entered is TAX-INCLUSIVE
    const taxPercent = formData.tax_percentage;
    const totalAmountInclusive = formData.total_amount + formData.extra_charge;

    // Method A: Discount on Base Price
    const taxDivisor = 1 + (taxPercent / 100);
    const totalBaseExclGst = totalAmountInclusive / taxDivisor;

    let discountAmountExclGst = 0;
    let discountAmount = 0;
    if (discountType === "percentage") {
      discountAmountExclGst = (totalBaseExclGst * formData.discount_percentage) / 100;
      discountAmount = (totalAmountInclusive * formData.discount_percentage) / 100;
    } else {
      discountAmountExclGst = formData.discount_amount;
      discountAmount = formData.discount_amount;
    }

    // Final amount after discount
    const finalBaseExclGst = Math.max(0, totalBaseExclGst - discountAmountExclGst);
    const taxAmount = finalBaseExclGst * (taxPercent / 100);
    const finalAmountInclusive = finalBaseExclGst + taxAmount;

    const totalPaid = formData.advance_amount + formData.paid_amount;

    let status = "unpaid";
    if (totalPaid >= finalAmountInclusive && finalAmountInclusive > 0) {
      status = "paid";
    } else if (totalPaid > 0) {
      status = "partial";
    }

    // Only update if values actually changed to prevent infinite loops
    setFormData((prev) => {
      const newData = {
        ...prev,
        discount_amount: Math.max(0, discountAmount),
        tax_amount: Math.max(0, Math.round(taxAmount * 100) / 100),
        final_amount: Math.max(0, finalAmountInclusive),
        payment_status: status,
      };

      // Check if anything actually changed
      if (
        prev.discount_amount === newData.discount_amount &&
        prev.tax_amount === newData.tax_amount &&
        prev.final_amount === newData.final_amount &&
        prev.payment_status === newData.payment_status
      ) {
        return prev; // No change, return previous state to avoid re-render
      }

      return newData;
    });
  }, [
    formData.total_amount,
    formData.discount_amount,
    formData.discount_percentage,
    formData.paid_amount,
    formData.advance_amount,
    formData.tax_percentage,
    formData.extra_charge,
    discountType,
    roomBillingData.length,
  ]);

  const fetchBookingData = async () => {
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
        .eq("id", bookingId)
        .single();

      if (error) throw error;

      setBooking(data);
      await initializeRoomBillingData([data]);
    } catch (error) {
      console.error("Error fetching booking:", error);
      toast.error("Failed to load booking data");
      navigate("/room-bookings");
    }
  };

  const fetchCompanyConfig = async () => {
    try {
      const { data, error } = await supabase
        .from("company_configuration")
        .select("setting_key, setting_value")
        .eq("setting_category", "tax_settings");

      if (error) throw error;

      const config: any = {};
      data?.forEach((item) => {
        config[item.setting_key] = item.setting_value;
      });
      setCompanyConfig(config);

      // Apply default tax % from room slabs to each room billing (no formula changes)
      const roomSlabsRaw = config["room_tax_slabs"];
      let roomSlabs: Array<{
        min: number;
        max: number | null;
        tax_percentage: number;
      }> | null = null;
      try {
        roomSlabs = roomSlabsRaw ? JSON.parse(roomSlabsRaw) : null;
      } catch {
        roomSlabs = null;
      }

      setRoomTaxSlabs(roomSlabs || []);
    } catch (error) {
      console.error("Error fetching company config:", error);
    }
  };

  // After both slabs and billing are available, apply once where needed
  useEffect(() => {
    if (!roomBillingData.length) return;
    setRoomBillingData((prev) => {
      let changed = false;
      const next = prev.map((r, index) => {
        // Recalculate using dynamic resolution
        const recalculatedBilling = calculateRoomAmounts(
          r.billing,
          discountType,
          roomPaymentTypes[index] ?? "advance",
          r.gst_rules,
          r.is_gst_inclusive,
          undefined, // manualTaxPercent
          r.rate // Pass per-night rate for GST slab resolution
        );

        if (recalculatedBilling.tax_percentage === r.billing.tax_percentage && recalculatedBilling.tax_amount === r.billing.tax_amount) {
          return r;
        }

        changed = true;
        return {
          ...r,
          billing: recalculatedBilling,
        };
      });
      if (changed) {
        syncFormDataWithRooms(next);
        return next;
      }
      return prev;
    });
  }, [roomBillingData.length, discountType, roomPaymentTypes]);

  const calculateTotalAmount = (bookingsData: any[]) => {
    if (!bookingsData || bookingsData.length === 0) return 0;

    let total = 0;
    for (const booking of bookingsData) {
      const rate = parseFloat(booking.rate) || 0;
      const nights = calculateNights(
        booking.check_in_date,
        booking.check_out_date
      );
      total += rate * nights;
    }
    return total;
  };

  const validateBookingData = () => {
    if (!allBookingsData || allBookingsData.length === 0) {
      return "No room bookings found.";
    }

    for (const booking of allBookingsData) {
      if (!booking.check_in_date || !booking.check_out_date) {
        return "Please select both check-in and check-out dates.";
      }

      const checkInDate = new Date(booking.check_in_date);
      const checkOutDate = new Date(booking.check_out_date);

      if (checkOutDate < checkInDate) {
        return "Invalid date selection.";
      }

      if (!booking.rate || parseFloat(booking.rate) <= 0) {
        return "Room price or count is missing. Please verify the details.";
      }
    }

    return null;
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate booking data
    const validationError = validateBookingData();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setLoading(true);

    try {
      let finalBookingId = bookingId;

      // If we have booking data from CreateRoomBooking form, create the booking first
      if (allBookingsData && !bookingId) {
        const cleanBookingsData = allBookingsData.map((booking: any, index: number) => {
          const { discount_percentage, ...cleanBooking } = booking;
          const roomBilling = roomBillingData[index]?.billing;
          return {
            ...cleanBooking,
            rate: parseFloat(booking.rate) || 0,
            total_amount: roomBilling?.final_amount ?? cleanBooking.total_amount,
            tax_percentage: roomBilling?.tax_percentage ?? cleanBooking.tax_percentage,
            discount_amount: roomBilling?.discount_amount ?? 0,
            discount_percentage: roomBilling?.discount_percentage ?? 0,
            advance_amount: roomBilling?.advance_amount ?? 0,
          };
        });

        const { data: insertedBookings, error: bookingError } = await supabase
          .from("room_bookings")
          .insert(cleanBookingsData)
          .select("id, customer_id, check_in_date, check_out_date, created_at");

        if (bookingError) throw bookingError;

        // Calculate proportional billing for each room
        const totalRoomAmount = allBookingsData.reduce(
          (sum: number, booking: any) => {
            const rate = parseFloat(booking.rate) || 0;
            const nights = calculateNights(
              booking.check_in_date,
              booking.check_out_date
            );
            return sum + rate * nights;
          },
          0
        );


        // Use individual room billing data for multiple rooms
        // For single room, use formData
        // All bookings in the same group get the same invoice number
        const billingRecords =
          insertedBookings?.map((booking, index) => {
            const roomBilling = roomBillingData[index]?.billing;
            const billingSource = roomBilling ?? formData;
            return {
              booking_id: booking.id,
              invoice_number: null, // Let database handle generation via trigger
              total_amount: billingSource.total_amount,
              advance_amount: billingSource.advance_amount,
              paid_amount: billingSource.paid_amount,
              discount_amount: billingSource.discount_amount,
              discount_percentage: billingSource.discount_percentage,
              tax_percentage: billingSource.tax_percentage,
              tax_amount: billingSource.tax_amount,
              extra_charge: billingSource.extra_charge,
              final_amount: billingSource.final_amount,
              payment_status: billingSource.payment_status,
              notes: billingSource.notes,
              company_name: allBookingsData[index]?.company_name || null,
              gst_no: allBookingsData[index]?.gst_no || null,
              company_gst_number: roomBillingData[index]?.company_gst_number || null,
              bank_name: roomBillingData[index]?.bank_name || null,
              bank_account_holder_name: roomBillingData[index]?.bank_account_holder_name || null,
              bank_account_number: roomBillingData[index]?.bank_account_number || null,
              bank_ifsc_code: roomBillingData[index]?.bank_ifsc_code || null,
              bank_branch: roomBillingData[index]?.bank_branch || null,
            };
          }) || [];

        const { data: insertedBillings, error: billingError } = await supabase
          .from("room_billing")
          .insert(billingRecords)
          .select("id, invoice_number");

        if (billingError) throw billingError;

        // Log payment transactions to booking_payments
        if (insertedBillings && insertedBillings.length > 0) {
          const paymentTransactions = [];

          insertedBillings.forEach((billing, index) => {
            const roomBilling = roomBillingData[index]?.billing;
            const billingSource = roomBilling ?? formData;
            const bookingId = insertedBookings[index]?.id;

            if (bookingId) {
              // Advance Payment
              if (billingSource.advance_amount > 0) {
                paymentTransactions.push({
                  room_booking_id: bookingId,
                  room_billing_id: billing.id,
                  amount: billingSource.advance_amount,
                  payment_type: 'advance',
                  notes: 'Advance payment recorded during bulk room invoice creation'
                });
              }

              // Paid Amount
              if (billingSource.paid_amount > 0) {
                paymentTransactions.push({
                  room_booking_id: bookingId,
                  room_billing_id: billing.id,
                  amount: billingSource.paid_amount,
                  payment_type: 'final',
                  notes: 'Payment recorded during bulk room invoice creation'
                });
              }
            }
          });

          if (paymentTransactions.length > 0) {
            const { error: paymentError } = await supabase
              .from('booking_payments')
              .insert(paymentTransactions);

            if (paymentError) {
              console.error("Error logging payment transactions:", paymentError);
            }
          }
        }

        if (insertedBillings && insertedBillings.length > 0) {
          const invoiceNum = insertedBillings?.[0]?.invoice_number;
          if (invoiceNum) {
            setGeneratedInvoiceNumber(invoiceNum);
            toast.success(
              `Room booking and invoice created successfully! Invoice #: ${invoiceNum}`
            );
          } else {
            toast.success("Room booking and invoice created successfully!");
          }
        } else {
          toast.success("Room booking and invoice created successfully!");
        }
        // Update room statuses to occupied
        const roomIds = allBookingsData.map((booking: any) => booking.room_id);
        await supabase
          .from("rooms")
          .update({ status: "OCCUPIED" })
          .in("id", roomIds);
      } else {
        // Create single invoice for existing booking
        const singleBilling = roomBillingData[0]?.billing ?? formData;


        const { data: insertedBilling, error } = await supabase
          .from("room_billing")
          .insert({
            booking_id: finalBookingId,
            invoice_number: null, // Let database handle generation via trigger
            total_amount: singleBilling.total_amount,
            advance_amount: singleBilling.advance_amount,
            paid_amount: singleBilling.paid_amount,
            discount_amount: singleBilling.discount_amount,
            discount_percentage: singleBilling.discount_percentage,
            tax_percentage: singleBilling.tax_percentage,
            tax_amount: singleBilling.tax_amount,
            extra_charge: singleBilling.extra_charge,
            final_amount: singleBilling.final_amount,
            payment_status: singleBilling.payment_status,
            notes: singleBilling.notes,
            company_name: booking?.customers?.company_name || booking?.company_name || null,
            gst_no: booking?.customers?.gst_no || booking?.gst_no || null,
            company_gst_number: roomBillingData[0]?.company_gst_number || null,
            bank_name: roomBillingData[0]?.bank_name || null,
            bank_account_holder_name: roomBillingData[0]?.bank_account_holder_name || null,
            bank_account_number: roomBillingData[0]?.bank_account_number || null,
            bank_ifsc_code: roomBillingData[0]?.bank_ifsc_code || null,
            bank_branch: roomBillingData[0]?.bank_branch || null,
          })
          .select("id, invoice_number")
          .single();

        if (error) throw error;

        // Log payment transactions to booking_payments
        const paymentTransactions = [];

        // Advance Payment
        if (singleBilling.advance_amount > 0) {
          paymentTransactions.push({
            room_booking_id: finalBookingId,
            room_billing_id: insertedBilling.id,
            amount: singleBilling.advance_amount,
            payment_type: 'advance',
            notes: 'Advance payment recorded during room invoice creation'
          });
        }

        // Paid Amount
        if (singleBilling.paid_amount > 0) {
          paymentTransactions.push({
            room_booking_id: finalBookingId,
            room_billing_id: insertedBilling.id,
            amount: singleBilling.paid_amount,
            payment_type: 'final',
            notes: 'Payment recorded during room invoice creation'
          });
        }

        if (paymentTransactions.length > 0) {
          const { error: paymentError } = await supabase
            .from('booking_payments')
            .insert(paymentTransactions);

          if (paymentError) {
            console.error("Error logging payment transaction:", paymentError);
          }
        }

        // Show success message with invoice number
        if (insertedBilling?.invoice_number) {
          toast.success(
            `Room booking and invoice created successfully! Invoice #: ${insertedBilling.invoice_number}`
          );
        } else {
          toast.success("Room booking and invoice created successfully!");
        }
      }

      // Navigate to room bookings list
      navigate("/room-bookings-list");
    } catch (error) {
      console.error("Error creating booking and invoice:", error);
      toast.error("Failed to create booking and invoice");
    } finally {
      setLoading(false);
    }
  };

  const generatePDF = async () => {
    if (!booking) return;

    let masterPropertyName = null;
    try {
      const { data, error } = await supabase
        .from('properties_admin')
        .select(`master_properties(name)`)
        .eq('id', booking.property_id)
        .single();
        
      if (!error && data?.master_properties?.name) {
        masterPropertyName = data.master_properties.name;
      }
    } catch (err) {
      console.error("Error fetching master property name for invoice:", err);
    }

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const balance =
      formData.final_amount - formData.paid_amount - formData.advance_amount;

    // Company Header Background
    doc.setFillColor(129, 146, 141);
    doc.rect(0, 0, pageWidth, 50, "F");

    // Company Name
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    doc.text(companyConfig.company_name || "MEADOW DE JALSA", 20, 25);

    // Company Details
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    const companyDetails = [
      companyConfig.company_address || "",
      companyConfig.company_phone || "",
      companyConfig.company_email || "",
    ]
      .filter(Boolean)
      .join(" | ");
    doc.text(companyDetails, 20, 35);

    // Invoice Info Box
    doc.setFillColor(245, 245, 245);
    doc.rect(pageWidth - 80, 55, 70, 32, "F"); // Increased height to fit master property name
    doc.setDrawColor(129, 146, 141);
    doc.setLineWidth(0.5);
    doc.rect(pageWidth - 80, 55, 70, 32);

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    const invoiceIdText = generatedInvoiceNumber || bookingId?.toString().slice(0, 8).toUpperCase() || "PREVIEW";
    doc.text(
      `Invoice #: ${invoiceIdText}`,
      pageWidth - 75,
      62
    );
    doc.text(`Date: ${formatDateToIndian(new Date())}`, pageWidth - 75, 68);
    doc.text(
      `Status: ${formData.payment_status.toUpperCase()}`,
      pageWidth - 75,
      74
    );
    if (masterPropertyName) {
      doc.text(
        masterPropertyName,
        pageWidth - 75,
        80
      );
    }

    // Guest Details - Use customers table data
    doc.setFillColor(248, 250, 252);
    doc.rect(20, 90, pageWidth - 40, 30, "F");
    doc.setDrawColor(200, 200, 200);
    doc.rect(20, 90, pageWidth - 40, 30);

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("BILL TO:", 25, 102);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const guestName = booking.customers?.name || booking.guest_name;
    const guestEmail = booking.customers?.email || booking.guest_email;
    const guestCompany = booking.customers?.company_name || booking.company_name;
    const guestGST = booking.customers?.gst_no || booking.gst_no;

    doc.text(guestName, 25, 110);
    let currentGuestY = 116;
    if (guestEmail) {
      doc.text(guestEmail, 25, currentGuestY);
      currentGuestY += 6;
    }
    if (guestCompany) {
      doc.text(`Co: ${guestCompany}`, 25, currentGuestY);
      currentGuestY += 6;
    }
    if (guestGST) {
      doc.text(`GST: ${guestGST}`, 25, currentGuestY);
    }

    // Room Details
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("ROOM:", pageWidth / 2 + 10, 102);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Room ${booking.room_number} - ${booking.property_name}`,
      pageWidth / 2 + 10,
      110
    );
    const guestPhone = booking.customers?.contact || booking.guest_phone;
    if (guestPhone) doc.text(`Phone: ${guestPhone}`, pageWidth / 2 + 10, 116);

    // Billing Table
    const tableY = 130;
    doc.setFillColor(129, 146, 141);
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
      `Rs. ${formData.total_amount.toLocaleString()}`,
      pageWidth - 50,
      currentY,
      { align: "right" }
    );
    currentY += 12;

    if (formData.extra_charge > 0) {
      doc.setTextColor(0, 0, 0);
      doc.text("Extra Charges", 25, currentY);
      doc.text(
        `Rs. ${formData.extra_charge.toLocaleString()}`,
        pageWidth - 50,
        currentY,
        { align: "right" }
      );
      currentY += 12;
    }

    if (formData.discount_amount > 0) {
      doc.setTextColor(0, 150, 0);
      doc.text("Discount Applied", 25, currentY);
      doc.text(
        `Rs. ${formData.discount_amount.toLocaleString()}`,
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
      `Rs. ${formData.final_amount.toLocaleString()}`,
      pageWidth - 50,
      currentY,
      { align: "right" }
    );

    // Open PDF in new window
    const pdfBlob = doc.output("blob");
    const pdfUrl = URL.createObjectURL(pdfBlob);
    window.open(pdfUrl, "_blank");
  };

  if (!booking) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading booking data...</div>
      </div>
    );
  }

  const nights = calculateNights(booking.check_in_date, booking.check_out_date);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-slate-100">
      <div className="mx-auto px-4 sm:px-6 lg:px-8 py-6">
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
              onClick={() => {
                if (bookingData && allBookingsData) {
                  navigate("/create-room-booking", {
                    state: {
                      formData: {
                        selectedCustomerId: bookingData.customer_id,
                        customerData: {
                          guest_name: bookingData.guest_name,
                          guest_email: bookingData.guest_email || "",
                          guest_phone: bookingData.guest_phone || "",
                          guest_whatsapp: bookingData.guest_whatsapp || "",
                          guest_address: bookingData.guest_address || "",
                          status: bookingData.status || "confirmed",
                        },
                        roomBookings: allBookingsData.map((booking: any) => ({
                          room_id: booking.room_id,
                          room_number: booking.room_number,
                          property_name: booking.property_name,
                          room_type: booking.room_type,
                          check_in_date: booking.check_in_date,
                          check_out_date: booking.check_out_date || "",
                          check_in_time: booking.check_in_time || "14:00",
                          check_out_time: booking.check_out_time || "11:00",
                          rate: booking.rate || "",
                          warning: "",
                        })),
                        bookingDetails: {
                          adults: bookingData.adults || 1,
                          children: bookingData.children || 0,
                          special_requests: bookingData.special_requests || "",
                        },
                      },
                    },
                  });
                } else {
                  navigate("/room-bookings");
                }
              }}
              className="mb-4 text-white hover:bg-white/10 border border-white/20"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex-1">
                <h1
                  className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Create Room <span className="text-[#81928d]">Invoice</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Step 2 of 2 • Billing & Payment Details
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Receipt className="w-5 h-5 text-[#81928d]" />
                    <span className="text-sm text-slate-300">
                      Invoice Generation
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
              <div className="w-8 h-8 rounded-full bg-green-500 text-white flex items-center justify-center font-bold shadow-lg">
                ✓
              </div>
              <span className="text-sm font-medium text-green-600">
                Room Details
              </span>
            </div>
            <div className="w-16 h-1 bg-gradient-to-r from-green-500 to-[#81928d] rounded-full"></div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white flex items-center justify-center font-bold shadow-lg">
                2
              </div>
              <span className="text-sm font-medium text-[#1e2a23]">
                Invoice & Payment
              </span>
            </div>
          </div>
        </div>

        {/* Validation Error */}
        {(() => {
          const validationError = validateBookingData();
          if (validationError) {
            return (
              <Card className="mb-8 shadow-lg border border-red-200 bg-red-50">
                <CardContent className="p-4 sm:p-6">
                  <div className="flex items-center gap-3 text-red-800">
                    <AlertTriangle className="w-5 h-5" />
                    <span className="font-medium">{validationError}</span>
                  </div>
                </CardContent>
              </Card>
            );
          }
          return null;
        })()}

        {/* Booking Summary */}
        <Card className="mb-8 shadow-xl border border-[#81928d]/20 bg-white rounded-2xl overflow-hidden ring-1 ring-[#81928d]/10">
          <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white">
            <CardTitle className="flex items-center gap-3 text-xl">
              <div className="p-2 bg-[#81928d]/20 rounded-lg">
                <Receipt className="w-6 h-6" />
              </div>
              Room Booking Summary (
              {roomBillingData.length || allBookingsData?.length || 1} rooms)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 lg:p-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
              <div className="bg-gradient-to-r from-blue-50 to-emerald-50 rounded-xl p-4 sm:p-6 border border-blue-100">
                <Label className="text-sm font-medium text-gray-600 flex items-center gap-2 mb-3">
                  <User className="w-4 h-4 text-blue-600" />
                  Guest Information
                </Label>
                <p className="text-lg sm:text-xl font-bold text-gray-800 mb-2">
                  {booking.customers?.name || booking.guest_name}
                </p>
                {(booking.customers?.email || booking.guest_email) && (
                  <p className="text-sm text-gray-600 mb-1">
                    {booking.customers?.email || booking.guest_email}
                  </p>
                )}
                {(booking.customers?.contact || booking.guest_phone) && (
                  <p className="text-sm text-gray-600">
                    {booking.customers?.contact || booking.guest_phone}
                  </p>
                )}
                {(booking.customers?.company_name || booking.company_name) && (
                  <p className="text-sm font-medium text-blue-700 mt-1">
                    🏢 {booking.customers?.company_name || booking.company_name}
                  </p>
                )}
                {(booking.customers?.gst_no || booking.gst_no) && (
                  <p className="text-xs text-slate-500 mt-1">
                    GST: {booking.customers?.gst_no || booking.gst_no}
                  </p>
                )}
              </div>
              <div className="bg-gradient-to-r from-emerald-50 to-blue-50 rounded-xl p-4 sm:p-6 border border-emerald-100">
                <Label className="text-sm font-medium text-gray-600 flex items-center gap-2 mb-3">
                  <Bed className="w-4 h-4 text-emerald-600" />
                  Room Details
                </Label>
                {roomBillingData.length > 1 ? (
                  <div>
                    <p className="text-lg sm:text-xl font-bold text-gray-800 mb-2">
                      {roomBillingData.length} Rooms
                    </p>
                    <div className="text-sm text-gray-600 space-y-1">
                      {roomBillingData
                        .slice(0, 3)
                        .map((room, index: number) => (
                          <div key={index}>
                            Room {room.room_number} - {room.property_name}
                          </div>
                        ))}
                      {roomBillingData.length > 3 && (
                        <div className="text-gray-500">
                          +{roomBillingData.length - 3} more rooms
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-lg sm:text-xl font-bold text-gray-800 mb-2">
                      Room{" "}
                      {roomBillingData[0]?.room_number || booking.room_number}
                    </p>
                    <p className="text-sm text-gray-600 mb-1">
                      {roomBillingData[0]?.property_name ||
                        booking.property_name}
                    </p>
                    <p className="text-sm text-gray-600">
                      {roomBillingData[0]?.room_type ||
                        booking.room_type ||
                        "Standard Room"}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 pt-4 border-t">
              <div className="text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Calendar className="w-4 h-4 text-gray-500" />
                  <span className="text-sm font-medium">Check-in</span>
                </div>
                <div className="text-lg font-bold">
                  {formatDateToIndian(booking.check_in_date)}
                </div>
              </div>
              <div className="text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Calendar className="w-4 h-4 text-gray-500" />
                  <span className="text-sm font-medium">Check-out</span>
                </div>
                <div className="text-lg font-bold">
                  {formatDateToIndian(booking.check_out_date)}
                </div>
              </div>
              <div className="text-center">
                <div className="text-sm font-medium text-gray-500 mb-1">
                  Guests & Nights
                </div>
                <div className="text-lg font-bold">
                  {booking.adults} adults, {booking.children} children
                </div>
                <div className="text-sm text-gray-600">
                  {nights} night{nights !== 1 ? "s" : ""}
                </div>
              </div>
            </div>

            {/* Room breakdown */}
            {/* {roomBillingData.length > 0 && (
              <div className="mt-6 pt-4 border-t">
                <h4 className="text-sm font-medium text-gray-600 mb-3">
                  Room Rate Breakdown
                </h4>
                <div className="space-y-2">
                  {roomBillingData.map((room, index: number) => {
                    const roomTotal = room.billing.total_amount || 0;
                    return (
                      <div key={index} className="flex justify-between text-sm">
                        <span>
                          Room {room.room_number} (₹
                          {room.rate.toLocaleString()} × {room.nights} nights)
                        </span>
                        <span className="font-medium">
                          ₹{roomTotal.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                  <div className="flex justify-between text-base font-bold pt-2 border-t">
                    <span>Total Room Amount</span>
                    <span>₹{formData.total_amount.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            )} */}
          </CardContent>
        </Card>

        <form onSubmit={handleSubmit} className="space-y-6">
          {roomBillingData.length > 0 && (
            <Card className="mb-8 shadow-xl border border-slate-200 bg-white rounded-2xl overflow-hidden ring-1 ring-slate-100/60">
              <CardHeader className="bg-gradient-to-r from-[#1e2a23] via-[#1f2a25] to-[#172119] text-white p-6 sm:p-8">
                <CardTitle className="flex items-center justify-between gap-4 text-lg sm:text-2xl font-semibold">
                  <span className="flex items-center gap-3">
                    <div className="p-2 sm:p-3 bg-white/15 rounded-xl">
                      <Calculator className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>
                    {roomBillingData.length > 1
                      ? "Billing Details - All Rooms"
                      : "Billing Details - Room"}
                  </span>
                  <Badge className="bg-white/15 text-white px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium">
                    {roomBillingData.length} room
                    {roomBillingData.length > 1 ? "s" : ""}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6 p-4 sm:p-6 lg:p-8 bg-gradient-to-br from-white via-slate-50 to-white">
                {isMultiRoom ? (
                  // Multi-Room Layout: Split view with calculation on left and room selector on right
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Left Side: Selected Room Details */}
                    <div>
                      {(() => {
                        const roomData = roomBillingData[selectedRoomIndex];
                        if (!roomData) return null;

                        const roomIndex = selectedRoomIndex;
                        const currentPaymentType =
                          roomPaymentTypes[roomIndex] ?? "advance";
                        const amountCollected =
                          (roomData.billing.advance_amount || 0) +
                          (roomData.billing.paid_amount || 0);
                        const outstanding = Math.max(
                          0,
                          (roomData.billing.final_amount || 0) - amountCollected
                        );
                        const taxAmount = roomData.billing.tax_amount || 0;
                        const halfTax = taxAmount / 2;

                        return (
                          <div className="rounded-2xl border border-slate-200 shadow-lg bg-white overflow-hidden">
                            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 px-5 pt-5 pb-4 bg-gradient-to-r from-slate-50 to-white border-b border-slate-200">
                              <div>
                                <p className="text-lg sm:text-xl font-semibold text-[#1e2a23]">
                                  Room {roomData.room_number}
                                </p>
                                <p className="text-sm text-slate-600">
                                  {roomData.property_name} ·{" "}
                                  {roomData.room_type}
                                </p>
                              </div>
                              <div className="text-right text-sm text-slate-500">
                                Nights: {roomData.nights}
                                <br />
                                Total Rate: ₹
                                {roomData.billing.total_amount.toLocaleString()}
                              </div>
                            </div>

                            <div className="px-5 pb-5 pt-4 space-y-4">
                              {/* Total Room Amount and Tax side by side */}
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="bg-gradient-to-r from-blue-50 to-emerald-50 rounded-xl p-4 border border-blue-100">
                                  <Label className="text-sm font-medium text-gray-700 flex items-center gap-2 mb-2">
                                    <IndianRupee className="w-4 h-4 text-blue-600" />
                                    Total Room Amount (Auto-calculated)
                                  </Label>
                                  <Input
                                    type="text"
                                    value={`₹${roomData.billing.total_amount.toLocaleString()}`}
                                    readOnly
                                    className="h-10 sm:h-11 text-base font-semibold border-gray-300 bg-gray-50 cursor-not-allowed"
                                  />
                                  <div className="text-xs text-gray-600 mt-1">
                                    Room {roomData.room_number} -{" "}
                                    {roomData.property_name} × {roomData.nights}{" "}
                                    nights
                                  </div>
                                </div>

                                <div>
                                  <Label className="text-sm font-medium text-gray-700 mb-2 block">
                                    Tax (%)
                                  </Label>
                                  <Input
                                    type="number"
                                    step="any"
                                    min="0"
                                    value={
                                      roomData.billing.tax_percentage || ""
                                    }
                                    onChange={(e) => {
                                      const value = e.target.value;
                                      updateRoomBilling(
                                        roomIndex,
                                        "tax_percentage",
                                        value === "" ? 0 : parseFloat(value)
                                      );
                                    }}
                                    className="h-12 text-base font-medium border-gray-300 focus:border-purple-500 focus:ring-purple-500 rounded-xl"
                                    placeholder="Tax %"
                                  />
                                </div>
                              </div>

                              {/* Extra Charge and Discount for single room */}
                              {!isMultiRoom && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <div>
                                    <Label className="text-sm font-medium text-gray-700 mb-2 block">
                                      Extra Charge
                                    </Label>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={
                                        roomData.billing.extra_charge || ""
                                      }
                                      onChange={(e) => {
                                        const value = e.target.value;
                                        updateRoomBilling(
                                          roomIndex,
                                          "extra_charge",
                                          value === "" ? 0 : parseFloat(value)
                                        );
                                      }}
                                      className="h-12 text-base font-medium border-gray-300 focus:border-emerald-500 focus:ring-emerald-500 rounded-xl"
                                    />
                                  </div>

                                  <div>
                                    <Label className="text-sm font-medium text-gray-700 mb-2 block">
                                      Discount
                                    </Label>
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                      <Input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={
                                          discountType === "percentage"
                                            ? roomData.billing
                                              .discount_percentage || ""
                                            : roomData.billing
                                              .discount_amount || ""
                                        }
                                        onChange={(e) => {
                                          const value = e.target.value;
                                          const numValue =
                                            value === ""
                                              ? 0
                                              : parseFloat(value);
                                          if (discountType === "percentage") {
                                            updateRoomBilling(
                                              roomIndex,
                                              "discount_percentage",
                                              numValue
                                            );
                                          } else {
                                            updateRoomBilling(
                                              roomIndex,
                                              "discount_amount",
                                              numValue
                                            );
                                          }
                                        }}
                                        className="flex-1 h-12 text-base font-medium border-gray-300 focus:border-orange-500 focus:ring-orange-500 rounded-xl"
                                        placeholder={
                                          discountType === "percentage"
                                            ? "Discount %"
                                            : "Discount ₹"
                                        }
                                      />
                                      <select
                                        value={discountType}
                                        onChange={(e) =>
                                          setDiscountType(
                                            e.target.value as
                                            | "percentage"
                                            | "amount"
                                          )
                                        }
                                        className="h-12 px-4 border border-[#81928d]/30 rounded-xl text-sm font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[#81928d]/40"
                                      >
                                        <option value="amount">
                                          Amount (₹)
                                        </option>
                                        <option value="percentage">
                                          Percentage (%)
                                        </option>
                                      </select>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {!isMultiRoom && (
                                <div>
                                  <Label className="text-sm font-medium text-gray-700 mb-2 block">
                                    Payment Type & Amounts
                                  </Label>
                                  <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                                    <select
                                      value={currentPaymentType}
                                      onChange={(e) =>
                                        handleRoomPaymentTypeChange(
                                          roomIndex,
                                          e.target.value as
                                          | "advance"
                                          | "total"
                                          | "unpaid"
                                        )
                                      }
                                      className="w-full lg:w-auto min-w-[180px] px-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#81928d] focus:border-[#81928d] bg-white shadow-sm transition-all duration-200 h-12 text-sm font-medium"
                                    >
                                      <option value="advance">
                                        Advance Payment
                                      </option>
                                      <option value="total">Total Paid</option>
                                      <option value="unpaid">Unpaid</option>
                                    </select>

                                    {currentPaymentType === "advance" && (
                                      <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                                        <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide sm:w-32">
                                          Advance Amount
                                        </span>
                                        <Input
                                          type="text"
                                          value={
                                            roomData.billing.advance_amount ||
                                            ""
                                          }
                                          onChange={(e) => {
                                            const value = e.target.value;
                                            if (/^\d*\.?\d*$/.test(value)) {
                                              updateRoomBilling(
                                                roomIndex,
                                                "advance_amount",
                                                parseFloat(value) || 0
                                              );
                                            }
                                          }}
                                          className="h-12 text-base font-medium border-gray-300 focus:border-green-500 focus:ring-green-500 rounded-xl flex-1"
                                          placeholder="Advance amount"
                                        />
                                      </div>
                                    )}

                                    {currentPaymentType === "total" && (
                                      <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                                        <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide sm:w-32">
                                          Amount Paid
                                        </span>
                                        <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                                          <Input
                                            type="text"
                                            value={`₹${roomData.billing.final_amount.toLocaleString()}`}
                                            readOnly
                                            disabled
                                            className="h-12 text-base font-medium border-gray-300 bg-gray-50 cursor-not-allowed rounded-xl sm:max-w-xs"
                                          />
                                          <span className="text-xs text-gray-600">
                                            Full payment amount auto-calculated
                                          </span>
                                        </div>
                                      </div>
                                    )}

                                    {currentPaymentType === "unpaid" && (
                                      <div className="flex-1 flex items-center text-xs text-slate-500 h-12">
                                        No payment collected yet.
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

                              {/* Part 2: Extra Charge, Discount, Payment Summary */}
                              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                                  <div className="flex items-center gap-2">
                                    <span className="text-blue-600 font-medium min-w-[100px]">
                                      Extra Charge:
                                    </span>
                                    <span className="text-blue-900 font-semibold">
                                      ₹
                                      {roomData.billing.extra_charge.toLocaleString()}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-blue-600 font-medium min-w-[80px]">
                                      Discount:
                                    </span>
                                    <span className="text-blue-900 font-semibold">
                                      ₹
                                      {roomData.billing.discount_amount.toLocaleString()}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-blue-600 font-medium min-w-[80px]">
                                      Payment:
                                    </span>
                                    <span className="text-blue-900 font-semibold">
                                      {isMultiRoom
                                        ? combinedPaymentType === "advance"
                                          ? `₹${roomData.billing.advance_amount.toLocaleString()} (Advance)`
                                          : combinedPaymentType === "total"
                                            ? `₹${roomData.billing.paid_amount.toLocaleString()} (Full)`
                                            : "₹0 (Unpaid)"
                                        : currentPaymentType === "advance"
                                          ? `₹${roomData.billing.advance_amount.toLocaleString()} (Advance)`
                                          : currentPaymentType === "total"
                                            ? `₹${roomData.billing.paid_amount.toLocaleString()} (Full)`
                                            : "₹0 (Unpaid)"}
                                    </span>
                                  </div>
                                </div>
                                {isMultiRoom && (
                                  <p className="text-xs text-blue-600 mt-3 pt-2 border-t border-blue-200">
                                    Values distributed proportionally from
                                    combined inputs above
                                  </p>
                                )}
                              </div>

                              {/* Part 3: Calculation Breakdown - Organized Grid */}
                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                                <div className="space-y-3">
                                  <div className="grid grid-cols-2 gap-4">
                                    <div className="flex justify-between items-center">
                                      <span className="text-gray-600 font-medium">
                                        Base Price (Excl. GST):
                                      </span>
                                      <span className="font-bold text-indigo-700 text-lg">
                                        ₹
                                        {(
                                          (roomData.billing.final_amount || 0) -
                                          taxAmount
                                        ).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                      <span className="text-gray-600 font-medium">
                                        GST ({roomData.billing.tax_percentage || 0}%):
                                      </span>
                                      <span className="font-bold text-blue-700 text-lg">
                                        ₹{taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="pl-4 text-xs text-gray-500 border-l-2 border-gray-300">
                                    CGST: ₹{halfTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} | SGST: ₹
                                    {halfTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </div>
                                  <div className="border-t border-gray-300 pt-3">
                                    <div className="grid grid-cols-2 gap-4">
                                      <div className="flex justify-between items-center">
                                        <span className="text-gray-700 font-semibold">
                                          Final Amount:
                                        </span>
                                        <span className="font-bold text-slate-900 text-xl">
                                          ₹
                                          {(
                                            roomData.billing.final_amount || 0
                                          ).toLocaleString()}
                                        </span>
                                      </div>
                                      <div className="flex justify-between items-center">
                                        <span className="text-gray-600 font-medium">
                                          Collected:
                                        </span>
                                        <span className="font-bold text-emerald-700 text-lg">
                                          ₹{amountCollected.toLocaleString()}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex justify-between items-center pt-2 border-t border-gray-300">
                                    <span className="text-gray-600 font-medium">
                                      Outstanding:
                                    </span>
                                    <span className="font-bold text-amber-600 text-lg">
                                      ₹{outstanding.toLocaleString()}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Right Side: Room Selector Grid */}
                    <div className="lg:sticky lg:top-4 lg:self-start">
                      <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">
                          Select Room ({roomBillingData.length} rooms)
                        </h3>
                        <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-4 gap-3 max-h-[500px] overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100 pr-2">
                          {roomBillingData.map((roomData, roomIndex) => {
                            const isSelected = selectedRoomIndex === roomIndex;
                            const amountCollected =
                              (roomData.billing.advance_amount || 0) +
                              (roomData.billing.paid_amount || 0);
                            const outstanding = Math.max(
                              0,
                              (roomData.billing.final_amount || 0) -
                              amountCollected
                            );

                            return (
                              <button
                                key={roomData.room_id ?? roomIndex}
                                type="button"
                                onClick={() => setSelectedRoomIndex(roomIndex)}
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
                                  className={`text-xs font-bold truncate w-full text-center ${isSelected ? "text-white" : "text-gray-700"
                                    }`}
                                >
                                  {roomData.room_number}
                                </span>
                                <span
                                  className={`text-[9px] font-medium leading-tight truncate w-full text-center ${isSelected
                                    ? "text-blue-100"
                                    : "text-gray-600"
                                    }`}
                                >
                                  ₹
                                  {(
                                    roomData.billing.final_amount || 0
                                  ).toLocaleString()}
                                </span>
                                {outstanding > 0 && (
                                  <span
                                    className={`text-[8px] font-medium leading-tight truncate w-full text-center ${isSelected
                                      ? "text-amber-200"
                                      : "text-amber-600"
                                      }`}
                                  >
                                    ₹{outstanding.toLocaleString()}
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
                  roomBillingData.map((roomData, roomIndex) => {
                    const currentPaymentType =
                      roomPaymentTypes[roomIndex] ?? "advance";
                    const amountCollected =
                      (roomData.billing.advance_amount || 0) +
                      (roomData.billing.paid_amount || 0);
                    const outstanding = Math.max(
                      0,
                      (roomData.billing.final_amount || 0) - amountCollected
                    );
                    const taxAmount = roomData.billing.tax_amount || 0;
                    const halfTax = taxAmount / 2;

                    return (
                      <div
                        key={roomData.room_id ?? roomIndex}
                        className="rounded-2xl border border-slate-200 shadow-lg hover:shadow-xl transition-all bg-white overflow-hidden"
                      >
                        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 px-5 pt-5 pb-4 bg-gradient-to-r from-slate-50 to-white border-b border-slate-200">
                          <div>
                            <p className="text-lg sm:text-xl font-semibold text-[#1e2a23]">
                              Room {roomData.room_number}
                            </p>
                            <p className="text-sm text-slate-600">
                              {roomData.property_name} · {roomData.room_type}
                            </p>
                          </div>
                          <div className="text-right text-sm text-slate-500">
                            Nights: {roomData.nights}
                            <br />
                            Total Rate: ₹
                            {roomData.billing.total_amount.toLocaleString()}
                          </div>
                        </div>

                        <div className="px-5 pb-5 pt-4 space-y-4">
                          {/* Total Room Amount and Tax side by side */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="bg-gradient-to-r from-blue-50 to-emerald-50 rounded-xl p-4 border border-blue-100">
                              <Label className="text-sm font-medium text-gray-700 flex items-center gap-2 mb-2">
                                <IndianRupee className="w-4 h-4 text-blue-600" />
                                Total Room Amount (Auto-calculated)
                              </Label>
                              <Input
                                type="text"
                                value={`₹${roomData.billing.total_amount.toLocaleString()}`}
                                readOnly
                                className="h-10 sm:h-11 text-base font-semibold border-gray-300 bg-gray-50 cursor-not-allowed"
                              />
                              <div className="text-xs text-gray-600 mt-1">
                                Room {roomData.room_number} -{" "}
                                {roomData.property_name} × {roomData.nights}{" "}
                                nights
                              </div>
                            </div>

                            <div>
                              <Label className="text-sm font-medium text-gray-700 mb-2 block">
                                Tax (%)
                              </Label>
                              <Input
                                type="number"
                                step="any"
                                min="0"
                                value={roomData.billing.tax_percentage || ""}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  updateRoomBilling(
                                    roomIndex,
                                    "tax_percentage",
                                    value === "" ? 0 : parseFloat(value)
                                  );
                                }}
                                className="h-12 text-base font-medium border-gray-300 focus:border-purple-500 focus:ring-purple-500 rounded-xl"
                                placeholder="Tax %"
                              />
                            </div>
                          </div>

                          {/* Extra Charge and Discount for single room */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <Label className="text-sm font-medium text-gray-700 mb-2 block">
                                Extra Charge
                              </Label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={roomData.billing.extra_charge || ""}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  updateRoomBilling(
                                    roomIndex,
                                    "extra_charge",
                                    value === "" ? 0 : parseFloat(value)
                                  );
                                }}
                                className="h-12 text-base font-medium border-gray-300 focus:border-emerald-500 focus:ring-emerald-500 rounded-xl"
                              />
                            </div>

                            <div>
                              <Label className="text-sm font-medium text-gray-700 mb-2 block">
                                Discount
                              </Label>
                              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={
                                    discountType === "percentage"
                                      ? roomData.billing.discount_percentage ||
                                      ""
                                      : roomData.billing.discount_amount || ""
                                  }
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    const numValue =
                                      value === "" ? 0 : parseFloat(value);
                                    if (discountType === "percentage") {
                                      updateRoomBilling(
                                        roomIndex,
                                        "discount_percentage",
                                        numValue
                                      );
                                    } else {
                                      updateRoomBilling(
                                        roomIndex,
                                        "discount_amount",
                                        numValue
                                      );
                                    }
                                  }}
                                  className="flex-1 h-12 text-base font-medium border-gray-300 focus:border-orange-500 focus:ring-orange-500 rounded-xl"
                                  placeholder={
                                    discountType === "percentage"
                                      ? "Discount %"
                                      : "Discount ₹"
                                  }
                                />
                                <select
                                  value={discountType}
                                  onChange={(e) =>
                                    setDiscountType(
                                      e.target.value as "percentage" | "amount"
                                    )
                                  }
                                  className="h-12 px-4 border border-[#81928d]/30 rounded-xl text-sm font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[#81928d]/40"
                                >
                                  <option value="amount">Amount (₹)</option>
                                  <option value="percentage">
                                    Percentage (%)
                                  </option>
                                </select>
                              </div>
                            </div>
                          </div>

                          <div>
                            <Label className="text-sm font-medium text-gray-700 mb-2 block">
                              Payment Type & Amounts
                            </Label>
                            <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                              <select
                                value={currentPaymentType}
                                onChange={(e) =>
                                  handleRoomPaymentTypeChange(
                                    roomIndex,
                                    e.target.value as
                                    | "advance"
                                    | "total"
                                    | "unpaid"
                                  )
                                }
                                className="w-full lg:w-auto min-w-[180px] px-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#81928d] focus:border-[#81928d] bg-white shadow-sm transition-all duration-200 h-12 text-sm font-medium"
                              >
                                <option value="advance">Advance Payment</option>
                                <option value="total">Total Paid</option>
                                <option value="unpaid">Unpaid</option>
                              </select>

                              {currentPaymentType === "advance" && (
                                <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                                  <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide sm:w-32">
                                    Advance Amount
                                  </span>
                                  <Input
                                    type="text"
                                    value={
                                      roomData.billing.advance_amount || ""
                                    }
                                    onChange={(e) => {
                                      const value = e.target.value;
                                      if (/^\d*\.?\d*$/.test(value)) {
                                        updateRoomBilling(
                                          roomIndex,
                                          "advance_amount",
                                          parseFloat(value) || 0
                                        );
                                      }
                                    }}
                                    className="h-12 text-base font-medium border-gray-300 focus:border-green-500 focus:ring-green-500 rounded-xl flex-1"
                                    placeholder="Advance amount"
                                  />
                                </div>
                              )}

                              {currentPaymentType === "total" && (
                                <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                                  <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide sm:w-32">
                                    Amount Paid
                                  </span>
                                  <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                                    <Input
                                      type="text"
                                      value={`₹${roomData.billing.final_amount.toLocaleString()}`}
                                      readOnly
                                      disabled
                                      className="h-12 text-base font-medium border-gray-300 bg-gray-50 cursor-not-allowed rounded-xl sm:max-w-xs"
                                    />
                                    <span className="text-xs text-gray-600">
                                      Full payment amount auto-calculated
                                    </span>
                                  </div>
                                </div>
                              )}

                              {currentPaymentType === "unpaid" && (
                                <div className="flex-1 flex items-center text-xs text-slate-500 h-12">
                                  No payment collected yet.
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Part 2: Extra Charge, Discount, Payment Summary */}
                          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                              <span className="text-blue-800 font-medium">
                                Extra Charge: ₹
                                {roomData.billing.extra_charge.toLocaleString()}
                              </span>
                              <span className="text-blue-400">|</span>
                              <span className="text-blue-800 font-medium">
                                Discount: ₹
                                {roomData.billing.discount_amount.toLocaleString()}
                              </span>
                              <span className="text-blue-400">|</span>
                              <span className="text-blue-800 font-medium">
                                Payment:{" "}
                                {currentPaymentType === "advance"
                                  ? `₹${roomData.billing.advance_amount.toLocaleString()} (Advance)`
                                  : currentPaymentType === "total"
                                    ? `₹${roomData.billing.paid_amount.toLocaleString()} (Full)`
                                    : "₹0 (Unpaid)"}
                              </span>
                            </div>
                          </div>

                          {/* Part 3: Calculation Breakdown - Side by Side */}
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-base">
                              <span className="text-gray-600 font-medium">
                                Base (Excl. GST):
                              </span>
                              <span className="font-bold text-indigo-700 text-lg">
                                ₹
                                {(
                                  (roomData.billing.final_amount || 0) -
                                  taxAmount
                                ).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                              <span className="text-gray-400">|</span>
                              <span className="text-gray-600 font-medium">
                                GST ({roomData.billing.tax_percentage || 0}%):
                              </span>
                              <span className="font-bold text-blue-700 text-lg">
                                ₹{taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                              <span className="text-xs text-gray-400">
                                (CGST: ₹{halfTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, SGST: ₹
                                {halfTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                              </span>
                              <span className="text-gray-400">|</span>
                              <span className="text-gray-700 font-semibold">
                                Final:
                              </span>
                              <span className="font-bold text-slate-900 text-xl">
                                ₹
                                {(
                                  roomData.billing.final_amount || 0
                                ).toLocaleString()}
                              </span>
                              <span className="text-gray-400">|</span>
                              <span className="text-gray-600 font-medium">
                                Collected:
                              </span>
                              <span className="font-bold text-emerald-700 text-lg">
                                ₹{amountCollected.toLocaleString()}
                              </span>
                              <span className="text-gray-400">|</span>
                              <span className="text-gray-600 font-medium">
                                Outstanding:
                              </span>
                              <span className="font-bold text-amber-600 text-lg">
                                ₹{outstanding.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          )}

          {/* Combined Adjustments and Overall Payment Summary - Below the card */}
          {isMultiRoom && (
            <div className="mb-8 space-y-6">
              {/* Combined Adjustments for Multiple Rooms */}
              <Card className="shadow-xl border border-slate-200 bg-white rounded-2xl overflow-hidden ring-1 ring-slate-100/60">
                <CardHeader className="bg-gradient-to-r from-[#1e2a23] via-[#1f2a25] to-[#172119] text-white p-6">
                  <CardTitle className="flex items-center gap-3 text-lg font-semibold">
                    <div className="p-2 bg-white/15 rounded-xl">
                      <Calculator className="w-5 h-5" />
                    </div>
                    Combined Adjustments
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-2 block">
                        Extra Charge
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={combinedExtraCharge || ""}
                        onChange={(e) => {
                          const value = e.target.value;
                          setCombinedExtraCharge(
                            value === "" ? 0 : parseFloat(value)
                          );
                        }}
                        className="h-11 text-base border-gray-300 focus:border-emerald-500 focus:ring-emerald-500 rounded-lg"
                        placeholder="0.00"
                      />
                    </div>

                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-2 block">
                        Discount
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={
                            discountType === "percentage"
                              ? combinedDiscountPercentage || ""
                              : combinedDiscountAmount || ""
                          }
                          onChange={(e) => {
                            const value = e.target.value;
                            const numValue =
                              value === "" ? 0 : parseFloat(value);
                            if (discountType === "percentage") {
                              setCombinedDiscountPercentage(numValue);
                            } else {
                              setCombinedDiscountAmount(numValue);
                            }
                          }}
                          className="flex-1 h-11 text-base border-gray-300 focus:border-orange-500 focus:ring-orange-500 rounded-lg"
                          placeholder={
                            discountType === "percentage" ? "0" : "0.00"
                          }
                        />
                        <select
                          value={discountType}
                          onChange={(e) =>
                            setDiscountType(
                              e.target.value as "percentage" | "amount"
                            )
                          }
                          className="h-11 px-3 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#81928d]"
                        >
                          <option value="amount">₹</option>
                          <option value="percentage">%</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-2 block">
                        Payment
                      </Label>
                      <div className="space-y-2">
                        <select
                          value={combinedPaymentType}
                          onChange={(e) =>
                            setCombinedPaymentType(
                              e.target.value as "advance" | "total" | "unpaid"
                            )
                          }
                          className="w-full h-11 px-3 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#81928d] focus:border-[#81928d]"
                        >
                          <option value="advance">Advance</option>
                          <option value="total">Full Payment</option>
                          <option value="unpaid">Unpaid</option>
                        </select>
                        {combinedPaymentType === "advance" && (
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={combinedPaymentAmount || ""}
                            onChange={(e) => {
                              const value = e.target.value;
                              setCombinedPaymentAmount(
                                value === "" ? 0 : parseFloat(value)
                              );
                            }}
                            className="h-11 text-base border-gray-300 focus:border-green-500 focus:ring-green-500 rounded-lg"
                            placeholder="0.00"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Overall Payment Summary */}
              <Card className="shadow-xl border border-slate-200 bg-white rounded-2xl overflow-hidden ring-1 ring-slate-100/60">
                <CardHeader className="bg-gradient-to-r from-[#1e2a23] via-[#1f2a25] to-[#172119] text-white p-6">
                  <CardTitle className="flex items-center gap-3 text-lg font-semibold">
                    <div className="p-2 bg-white/15 rounded-xl">
                      <Calculator className="w-5 h-5" />
                    </div>
                    Overall Payment Summary
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 sm:gap-4">
                    <div className="rounded-xl bg-gradient-to-br from-indigo-100 to-indigo-200 p-4 text-center shadow-sm">
                      <p className="text-xs font-medium text-indigo-800 mb-1 uppercase tracking-wide">
                        Base Price (Excl. GST)
                      </p>
                      <div className="flex items-center justify-center gap-1 text-indigo-900 font-bold text-xl">
                        <IndianRupee className="w-4 h-4" />
                        {(
                          multiRoomSummary.totalFinal -
                          multiRoomSummary.totalTax
                        ).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div className="rounded-xl bg-gradient-to-br from-blue-100 to-blue-200 p-4 text-center shadow-sm">
                      <p className="text-xs font-medium text-blue-800 mb-1 uppercase tracking-wide">
                        Total Final Amount
                      </p>
                      <div className="flex items-center justify-center gap-1 text-blue-900 font-bold text-xl">
                        <IndianRupee className="w-4 h-4" />
                        {multiRoomSummary.totalFinal.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-xl bg-gradient-to-br from-green-100 to-green-200 p-4 text-center shadow-sm">
                      <p className="text-xs font-medium text-green-800 mb-1 uppercase tracking-wide">
                        Amount Collected
                      </p>
                      <div className="flex items-center justify-center gap-1 text-green-900 font-bold text-xl">
                        <IndianRupee className="w-4 h-4" />
                        {(
                          multiRoomSummary.totalAdvance +
                          multiRoomSummary.totalPaid
                        ).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-xl bg-gradient-to-br from-red-100 to-amber-200 p-4 text-center shadow-sm">
                      <p className="text-xs font-medium text-red-800 mb-1 uppercase tracking-wide">
                        Outstanding Balance
                      </p>
                      <div className="flex items-center justify-center gap-1 text-red-900 font-bold text-xl">
                        <IndianRupee className="w-4 h-4" />
                        {multiRoomSummary.totalOutstanding.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 pt-8 border-t border-[#81928d]/20">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (bookingData && allBookingsData) {
                  navigate("/create-room-booking", {
                    state: {
                      formData: {
                        selectedCustomerId: bookingData.customer_id,
                        customerData: {
                          guest_name: bookingData.guest_name,
                          guest_email: bookingData.guest_email || "",
                          guest_phone: bookingData.guest_phone || "",
                          guest_whatsapp: bookingData.guest_whatsapp || "",
                          guest_address: bookingData.guest_address || "",
                          status: bookingData.status || "confirmed",
                        },
                        roomBookings: allBookingsData.map((booking: any) => ({
                          room_id: booking.room_id,
                          room_number: booking.room_number,
                          property_name: booking.property_name,
                          room_type: booking.room_type,
                          check_in_date: booking.check_in_date,
                          check_out_date: booking.check_out_date || "",
                          check_in_time: booking.check_in_time || "14:00",
                          check_out_time: booking.check_out_time || "11:00",
                          rate: booking.rate || "",
                          warning: "",
                        })),
                        bookingDetails: {
                          adults: bookingData.adults || 1,
                          children: bookingData.children || 0,
                          special_requests: bookingData.special_requests || "",
                        },
                      },
                    },
                  });
                } else {
                  navigate("/room-bookings");
                }
              }}
              className="flex-1 px-5 sm:px-6 py-2.5 text-sm sm:text-base hover:bg-slate-50 border-[#81928d]/30 hover:border-[#81928d] rounded-lg transition-all duration-300"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            {/* <Button
              type="button"
              variant="outline"
              onClick={generatePDF}
              className="flex-1 px-6 sm:px-8 py-3 text-base sm:text-lg hover:bg-slate-50 border-slate-300 text-slate-700"
            >
              <Download className="w-4 h-4 sm:w-5 sm:h-5 mr-2" />
              <span className="hidden sm:inline">Preview PDF</span>
              <span className="sm:hidden">PDF</span>
            </Button> */}
            <Button
              type="submit"
              disabled={loading}
              className="flex-1 px-5 sm:px-6 py-2.5 text-sm sm:text-base bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl rounded-lg transition-all duration-300 font-medium"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span className="hidden sm:inline">Creating...</span>
                  <span className="sm:hidden">...</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="hidden sm:inline">Create Invoice</span>
                  <span className="sm:hidden">Create</span>
                </div>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateRoomInvoice;
