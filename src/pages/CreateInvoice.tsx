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
} from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import { formatDateToIndian } from "@/utils/dateFormat";
import { resolveTaxPercentage } from "@/utils/taxUtils";

interface BookingData {
  id?: string;
  property_id?: string;
  customer_name: string;
  customer_email?: string;
  customer_contact?: string;
  property_name: string;
  check_in_date: string;
  check_out_date?: string;
  rate: number;
  customer_id?: string;
  lead_id?: string;
  status?: string;
  check_in_time?: string;
  check_out_time?: string;
  customer_whatsapp?: string;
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

interface PropertyBillingData {
  property_id?: string;
  property_name: string;
  check_in_date: string;
  check_out_date?: string;
  rate: number;
  billing: BillingData;
  gst_rules?: any;
  is_gst_inclusive?: boolean;
  company_gst_number?: string | null;
  bank_name?: string | null;
  bank_account_holder_name?: string | null;
  bank_account_number?: string | null;
  bank_ifsc_code?: string | null;
  bank_branch?: string | null;
}

const CreateInvoice = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const urlParams = new URLSearchParams(window.location.search);
  const bookingId = location.state?.bookingId || urlParams.get("bookingId");
  const bookingData = location.state?.bookingData;
  const allBookingsData = location.state?.allBookingsData;
  const leadId = location.state?.leadId;

  const [booking, setBooking] = useState<BookingData | null>(null);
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
  const [propertyBillingData, setPropertyBillingData] = useState<
    PropertyBillingData[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [generatedInvoiceNumber, setGeneratedInvoiceNumber] = useState<string | null>(null);
  const [discountType, setDiscountType] = useState<"percentage" | "amount">(
    "amount"
  );
  const [propertyPaymentTypes, setPropertyPaymentTypes] = useState<
    ("advance" | "total" | "unpaid")[]
  >([]);
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const [propertyTaxSlabs, setPropertyTaxSlabs] = useState<
    Array<{ min: number; max: number | null; tax_percentage: number }>
  >([]);



  const propertySummary = useMemo(() => {
    return propertyBillingData.reduce(
      (acc, property) => {
        const billing = property.billing;
        const final = Number(billing.final_amount) || 0;
        const advance = Number(billing.advance_amount) || 0;
        const paid = Number(billing.paid_amount) || 0;
        const discount = Number(billing.discount_amount) || 0;
        const tax = Number(billing.tax_amount) || 0;
        const extra = Number(billing.extra_charge) || 0;
        const outstanding = Math.max(0, final - advance - paid);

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
        totalFinal: 0,
        totalAdvance: 0,
        totalPaid: 0,
        totalDiscount: 0,
        totalTax: 0,
        totalExtra: 0,
        totalOutstanding: 0,
      }
    );
  }, [propertyBillingData]);

  const syncFormDataWithProperties = (properties: PropertyBillingData[]) => {
    if (properties.length === 0) return;

    const totals = properties.reduce(
      (acc, property) => {
        const billing = property.billing;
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

  const firstProperty = propertyBillingData[0];

  useEffect(() => {
    if (bookingData && allBookingsData) {
      // Use booking data from CreateBooking form
      setBooking(bookingData);

      // Initialize property billing data for each property
      initializePropertyBillingData(allBookingsData);

      // Auto-calculate total based on all properties
      const totalAmount = calculateTotalAmount(allBookingsData);
      setFormData((prev) => ({ ...prev, total_amount: totalAmount }));
    } else if (bookingId) {
      // Fetch existing booking data
      fetchBookingData();
    } else {
      navigate("/property-bookings");
      return;
    }
    fetchCompanyConfig();
  }, [bookingId, bookingData, allBookingsData]);

  useEffect(() => {
    if (propertyBillingData.length > 0) return;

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
    propertyBillingData.length,
  ]);

  const fetchBookingData = async () => {
    try {
      const { data, error } = await supabase
        .from("property_bookings")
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
      initializePropertyBillingData([data]);
    } catch (error) {
      console.error("Error fetching booking:", error);
      toast.error("Failed to load booking data");
      navigate("/property-bookings");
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

      // Apply default tax % from property slabs to each property's billing (no formula changes)
      const propertySlabsRaw = config["property_tax_slabs"];
      let propertySlabs: Array<{
        min: number;
        max: number | null;
        tax_percentage: number;
      }> | null = null;
      try {
        propertySlabs = propertySlabsRaw ? JSON.parse(propertySlabsRaw) : null;
      } catch {
        propertySlabs = null;
      }

      setPropertyTaxSlabs(propertySlabs || []);
    } catch (error) {
      console.error("Error fetching company config:", error);
    }
  };



  const initializePropertyBillingData = async (bookingsData: any[]) => {
    const propertyIds = bookingsData.map((b) => b.property_id).filter(Boolean);

    const { data: propertiesDetails } = await supabase
      .from("properties_admin")
      .select("id, master_properties(gst_rules, is_gst_inclusive, gst_number, bank_name, bank_account_holder_name, bank_account_number, bank_ifsc_code, bank_branch)")
      .in("id", propertyIds);

    const propertyBilling = bookingsData.map((property: any) => {
      const rate = parseFloat(property.rate) || 0;

      const details = propertiesDetails?.find(p => p.id === property.property_id);
      const masterProps = details?.master_properties as any;
      const isGstInclusive = masterProps?.is_gst_inclusive || false;
      const masterGstRules = masterProps?.gst_rules;
      const masterGstNumber = masterProps?.gst_number || null;
      const masterBankName = masterProps?.bank_name || null;
      const masterBankAccountHolderName = masterProps?.bank_account_holder_name || null;
      const masterBankAccountNumber = masterProps?.bank_account_number || null;
      const masterBankIfscCode = masterProps?.bank_ifsc_code || null;
      const masterBankBranch = masterProps?.bank_branch || null;

      // Resolve initial tax percentage based on rate and rules
      const taxResolution = resolveTaxPercentage(rate, masterGstRules, propertyTaxSlabs);
      const initialTaxPercentage = taxResolution.taxPercentage;

      const initialBilling = {
        total_amount: rate,
        advance_amount: 0,
        paid_amount: 0,
        discount_amount: 0,
        discount_percentage: 0,
        tax_percentage: initialTaxPercentage,
        tax_amount: 0,
        extra_charge: 0,
        final_amount: rate,
        payment_status: "unpaid" as const,
        notes: "",
      };

      return {
        property_id: property.property_id,
        property_name: property.property_name,
        check_in_date: property.check_in_date,
        check_out_date: property.check_out_date,
        rate: rate,
        gst_rules: masterGstRules,
        is_gst_inclusive: isGstInclusive,
        company_gst_number: masterGstNumber,
        bank_name: masterBankName,
        bank_account_holder_name: masterBankAccountHolderName,
        bank_account_number: masterBankAccountNumber,
        bank_ifsc_code: masterBankIfscCode,
        bank_branch: masterBankBranch,
        billing: calculatePropertyAmounts(
          initialBilling,
          discountType,
          "advance",
          isGstInclusive,
          masterGstRules,
          initialTaxPercentage // Pass initial resolved tax
        ),
      };
    });

    setPropertyBillingData(propertyBilling);
    setPropertyPaymentTypes(propertyBilling.map(() => "advance"));
    syncFormDataWithProperties(propertyBilling);
  };

  const calculatePropertyAmounts = (
    propertyBilling: BillingData,
    propertyDiscountType: "percentage" | "amount",
    paymentMode: "advance" | "total" | "unpaid",
    isGstInclusive: boolean = false,
    gstRules?: any,
    manualTaxPercent?: number
  ) => {
    // 1. Resolve Tax Percentage based on current total_amount/rate
    const currentRate = propertyBilling.total_amount || 0;
    const taxPercent = manualTaxPercent !== undefined 
      ? manualTaxPercent 
      : resolveTaxPercentage(currentRate, gstRules, propertyTaxSlabs).taxPercentage;

    const extraCharge = propertyBilling.extra_charge || 0;
    const amountForCalculation = currentRate + extraCharge;

    let discountAmount = 0;
    if (propertyDiscountType === "percentage") {
      discountAmount = (amountForCalculation * (propertyBilling.discount_percentage || 0)) / 100;
    } else {
      discountAmount = propertyBilling.discount_amount || 0;
    }

    const amountAfterDiscount = Math.max(0, amountForCalculation - discountAmount);

    let taxAmount = 0;
    let finalAmount = 0;

    if (isGstInclusive) {
      // Method A: Discount on Base Price (Applied on tax-exclusive amount)
      const taxDivisor = 1 + (taxPercent / 100);
      const totalBaseExclGst = amountForCalculation / taxDivisor;

      let discountAmountExclGst = 0;
      if (propertyDiscountType === "percentage") {
        discountAmountExclGst = (totalBaseExclGst * (propertyBilling.discount_percentage || 0)) / 100;
      } else {
        discountAmountExclGst = propertyBilling.discount_amount || 0;
      }

      const finalBaseExclGst = Math.max(0, totalBaseExclGst - discountAmountExclGst);
      taxAmount = finalBaseExclGst * (taxPercent / 100);
      finalAmount = finalBaseExclGst + taxAmount;
    } else {
      // CASE: EXCLUSIVE (Base is fixed, Tax is added on top)
      taxAmount = (amountAfterDiscount * taxPercent) / 100;
      finalAmount = amountAfterDiscount + taxAmount;
    }

    const totalPaid = (propertyBilling.advance_amount || 0) + (propertyBilling.paid_amount || 0);

    let status = "unpaid";
    if (totalPaid >= finalAmount && finalAmount > 0) {
      status = "paid";
    } else if (totalPaid > 0) {
      status = "partial";
    }

    const updatedBilling = {
      ...propertyBilling,
      tax_percentage: taxPercent,
      discount_amount: Math.max(0, discountAmount),
      tax_amount: Math.max(0, Math.round(taxAmount * 100) / 100),
      final_amount: Math.max(0, Math.round(finalAmount * 100) / 100),
      payment_status: status as any,
    };

    if (paymentMode === "total") {
      updatedBilling.paid_amount = updatedBilling.final_amount;
      updatedBilling.advance_amount = 0;
      updatedBilling.payment_status =
        updatedBilling.final_amount > 0 ? "paid" : ("unpaid" as any);
    }

    return updatedBilling;
  };

  const updatePropertyBilling = (
    propertyIndex: number,
    field: keyof BillingData,
    value: any
  ) => {
    setPropertyBillingData((prev) => {
      const updated = [...prev];
      updated[propertyIndex] = {
        ...updated[propertyIndex],
        billing: {
          ...updated[propertyIndex].billing,
          [field]: value,
        },
      };

      // Recalculate amounts for this property
      // If we are changing total_amount (rate), we re-resolve tax.
      // If we are changing tax_percentage, we use the new value.
      // Otherwise, we keep the current tax_percentage.
      const isRateChange = field === "total_amount";
      const isTaxChange = field === "tax_percentage";
      const currentTax = updated[propertyIndex].billing.tax_percentage;
      
      const taxToUse = isTaxChange ? value : (isRateChange ? undefined : currentTax);

      updated[propertyIndex].billing = calculatePropertyAmounts(
        updated[propertyIndex].billing,
        discountType,
        propertyPaymentTypes[propertyIndex] ?? "advance",
        updated[propertyIndex].is_gst_inclusive,
        updated[propertyIndex].gst_rules,
        taxToUse
      );

      syncFormDataWithProperties(updated);

      return updated;
    });
  };

  useEffect(() => {
    if (propertyBillingData.length === 0) return;
    if (propertyBillingData.length === propertyPaymentTypes.length) return;

    setPropertyPaymentTypes(
      propertyBillingData.map((property) => {
        const billing = property.billing;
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
  }, [propertyBillingData, propertyPaymentTypes.length]);

  const calculateTotalAmount = (bookingsData: any[]) => {
    if (!bookingsData || bookingsData.length === 0) return 0;

    let total = 0;
    for (const booking of bookingsData) {
      const rate = parseFloat(booking.rate?.toString()) || 0;
      total += rate;
    }
    return total;
  };

  const handlePropertyPaymentTypeChange = (
    propertyIndex: number,
    type: "advance" | "total" | "unpaid"
  ) => {
    setPropertyPaymentTypes((prev) => {
      const updated = [...prev];
      updated[propertyIndex] = type;
      return updated;
    });

    setPropertyBillingData((prev) => {
      const updated = [...prev];
      if (!updated[propertyIndex]) return prev;

      let billing = { ...updated[propertyIndex].billing };

      if (type === "total") {
        billing.advance_amount = 0;
        billing.paid_amount = billing.final_amount;
      } else if (type === "unpaid") {
        billing.advance_amount = 0;
        billing.paid_amount = 0;
      } else {
        billing.paid_amount = 0;
      }

      billing = calculatePropertyAmounts(
        billing,
        discountType,
        type,
        updated[propertyIndex].is_gst_inclusive,
        updated[propertyIndex].gst_rules,
        billing.tax_percentage
      );

      updated[propertyIndex] = {
        ...updated[propertyIndex],
        billing,
      };

      syncFormDataWithProperties(updated);

      return updated;
    });
  };

  const checkAndUpdateLeadStatus = async (leadId: string) => {
    try {
      const { data: leadData } = await supabase
        .from("leads")
        .select("properties")
        .eq("id", leadId)
        .single();

      if (!leadData) return;

      const { data: bookings } = await supabase
        .from("property_bookings")
        .select("property_name")
        .eq("lead_id", leadId);

      const bookedPropertyNames = bookings?.map((b) => b.property_name) || [];
      const leadPropertyNames =
        leadData.properties?.map((p: any) => p.name) || [];

      const allPropertiesBooked = leadPropertyNames.every((name: string) =>
        bookedPropertyNames.includes(name)
      );

      if (allPropertiesBooked && leadPropertyNames.length > 0) {
        await supabase
          .from("leads")
          .update({ status: "converted" })
          .eq("id", leadId);
      }
    } catch (error) {
      console.error("Error updating lead status:", error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      let finalBookingId = bookingId;

      // If we have booking data from CreateBooking form, create the booking first
      if (allBookingsData && !bookingId) {
        const { data: insertedBookings, error: bookingError } = await supabase
          .from("property_bookings")
          .insert(allBookingsData)
          .select("id");

        if (bookingError) throw bookingError;

        // Update lead status if booking was created from a lead
        if (leadId) {
          await checkAndUpdateLeadStatus(leadId);
        }

        const billingRecords =
          insertedBookings?.map((booking, index) => {
            const propertyBilling =
              propertyBillingData[index]?.billing ?? formData;
            return {
              booking_id: booking.id,
              total_amount: propertyBilling.total_amount,
              advance_amount: propertyBilling.advance_amount,
              paid_amount: propertyBilling.paid_amount,
              discount_amount: propertyBilling.discount_amount,
              discount_percentage: propertyBilling.discount_percentage,
              tax_percentage: propertyBilling.tax_percentage,
              tax_amount: propertyBilling.tax_amount,
              extra_charge: propertyBilling.extra_charge,
              final_amount: propertyBilling.final_amount,
              payment_status: propertyBilling.payment_status,
              notes: propertyBilling.notes,
              company_name: allBookingsData[index]?.company_name || null,
              gst_no: allBookingsData[index]?.gst_no || null,
              company_gst_number: propertyBillingData[index]?.company_gst_number || null,
              bank_name: propertyBillingData[index]?.bank_name || null,
              bank_account_holder_name: propertyBillingData[index]?.bank_account_holder_name || null,
              bank_account_number: propertyBillingData[index]?.bank_account_number || null,
              bank_ifsc_code: propertyBillingData[index]?.bank_ifsc_code || null,
              bank_branch: propertyBillingData[index]?.bank_branch || null,
            };
          }) || [];

        const { data: insertedBillings, error: billingError } = await supabase
          .from("property_billing")
          .insert(billingRecords)
          .select("id, invoice_number");

        if (billingError) throw billingError;

        // Log payment transactions to booking_payments
        if (insertedBillings && insertedBillings.length > 0) {
          const paymentTransactions = [];

          insertedBillings.forEach((billing, index) => {
            const propertyBilling = propertyBillingData[index]?.billing ?? formData;
            const bookingId = insertedBookings[index]?.id;

            if (bookingId) {
              // Advance Payment
              if (propertyBilling.advance_amount > 0) {
                paymentTransactions.push({
                  property_booking_id: bookingId,
                  property_billing_id: billing.id,
                  amount: propertyBilling.advance_amount,
                  payment_type: 'advance',
                  notes: 'Advance payment recorded during bulk invoice creation'
                });
              }

              // Paid Amount
              if (propertyBilling.paid_amount > 0) {
                paymentTransactions.push({
                  property_booking_id: bookingId,
                  property_billing_id: billing.id,
                  amount: propertyBilling.paid_amount,
                  payment_type: 'final',
                  notes: 'Payment recorded during bulk invoice creation'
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

        // Show success message with invoice number(s)
        if (insertedBillings && insertedBillings.length > 0) {
          const invoiceNumbers = insertedBillings
            .map((b) => b.invoice_number)
            .filter(Boolean);
          const uniqueInvoiceNumbers = [...new Set(invoiceNumbers)];

          if (uniqueInvoiceNumbers.length === 1) {
            setGeneratedInvoiceNumber(uniqueInvoiceNumbers[0]);
            toast.success(
              `Property booking and invoice created successfully! Invoice #: ${uniqueInvoiceNumbers[0]}`
            );
          } else if (uniqueInvoiceNumbers.length > 1) {
            toast.success(
              `Property booking and invoice created successfully! Invoice #s: ${uniqueInvoiceNumbers.join(", ")}`
            );
          } else {
            toast.success("Property booking and invoice created successfully!");
          }
        } else {
          toast.success("Property booking and invoice created successfully!");
        }
      } else {
        // Create single invoice for existing booking
        const singleBilling = propertyBillingData[0]?.billing ?? formData;
        const { data: insertedBilling, error } = await supabase
          .from("property_billing")
          .insert({
            booking_id: finalBookingId,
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
            company_gst_number: propertyBillingData[0]?.company_gst_number || null,
            bank_name: propertyBillingData[0]?.bank_name || null,
            bank_account_holder_name: propertyBillingData[0]?.bank_account_holder_name || null,
            bank_account_number: propertyBillingData[0]?.bank_account_number || null,
            bank_ifsc_code: propertyBillingData[0]?.bank_ifsc_code || null,
            bank_branch: propertyBillingData[0]?.bank_branch || null,
          })
          .select("id, invoice_number")
          .single();

        if (error) throw error;

        // Log payment transactions to booking_payments
        const paymentTransactions = [];

        // Advance Payment
        if (singleBilling.advance_amount > 0) {
          paymentTransactions.push({
            property_booking_id: finalBookingId,
            property_billing_id: insertedBilling.id,
            amount: singleBilling.advance_amount,
            payment_type: 'advance',
            notes: 'Advance payment recorded during invoice creation'
          });
        }

        // Paid Amount
        if (singleBilling.paid_amount > 0) {
          paymentTransactions.push({
            property_booking_id: finalBookingId,
            property_billing_id: insertedBilling.id,
            amount: singleBilling.paid_amount,
            payment_type: 'final',
            notes: 'Payment recorded during invoice creation'
          });
        }

        if (paymentTransactions.length > 0) {
          const { error: paymentError } = await supabase
            .from('booking_payments')
            .insert(paymentTransactions);

          if (paymentError) {
            console.error("Error logging payment transaction:", paymentError);
            // Don't throw error here to avoid blocking invoice creation
          }
        }

        // Show success message with invoice number
        if (insertedBilling?.invoice_number) {
          setGeneratedInvoiceNumber(insertedBilling.invoice_number);
          toast.success(
            `Property booking and invoice created successfully! Invoice #: ${insertedBilling.invoice_number}`
          );
        } else {
          toast.success("Property booking and invoice created successfully!");
        }
      }

      // Navigate to property bookings
      navigate("/property-bookings");
    } catch (error) {
      console.error("Error creating booking and invoice:", error);
      toast.error("Failed to create booking and invoice");
    } finally {
      setLoading(false);
    }
  };

  const generatePDF = async () => {
    if (!booking) return;

    let masterGst = null;
    let masterPropertyName = null;
    try {
      const { data, error } = await supabase
        .from('properties_admin')
        .select(`master_properties(name, gst_number)`)
        .eq('id', booking.property_id)
        .single();

      if (!error && data?.master_properties) {
        if (data.master_properties.gst_number) {
          masterGst = data.master_properties.gst_number;
        }
        if (data.master_properties.name) {
          masterPropertyName = data.master_properties.name;
        }
      }
    } catch (err) {
      console.error("Error fetching master info for invoice:", err);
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
      masterGst ? `GST: ${masterGst}` : "",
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

    // Customer Details - Use customers table data
    doc.setFillColor(248, 250, 252);
    doc.rect(20, 90, pageWidth - 40, 30, "F");
    doc.setDrawColor(200, 200, 200);
    doc.rect(20, 90, pageWidth - 40, 30);

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("BILL TO:", 25, 102);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const customerName = booking.customers?.name || booking.customer_name;
    const customerEmail = booking.customers?.email || booking.customer_email;
    const company = booking.customers?.company_name || booking.company_name;
    const gstNo = booking.customers?.gst_no || booking.gst_no;

    doc.text(customerName, 25, 110);
    let nextY = 116;
    if (customerEmail) {
      doc.text(customerEmail, 25, nextY);
      nextY += 6;
    }
    if (company) {
      doc.text(`Company: ${company}`, 25, nextY);
      nextY += 6;
    }
    if (gstNo) {
      doc.text(`GST: ${gstNo}`, 25, nextY);
    }

    // Property Details
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("PROPERTY:", pageWidth / 2 + 10, 102);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(booking.property_name, pageWidth / 2 + 10, 110);

    // Check-in details
    if (booking.check_in_date) {
      doc.text(
        `Check-in: ${formatDateToIndian(booking.check_in_date)}`,
        pageWidth / 2 + 10,
        116
      );
    }

    // Check-in time
    if (booking.check_in_time) {
      doc.text(`Time: ${booking.check_in_time}`, pageWidth / 2 + 10, 122);
    }

    // Check-out details if available
    if (booking.check_out_date) {
      doc.text(
        `Check-out: ${formatDateToIndian(booking.check_out_date)}`,
        pageWidth / 2 + 10,
        128
      );

      if (booking.check_out_time) {
        doc.text(`Time: ${booking.check_out_time}`, pageWidth / 2 + 10, 134);
      }
    }

    // Billing Table - adjust position based on property details
    const tableY = booking.check_out_date ? 145 : 135;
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

    // Property accommodation with dates
    const checkInDate = formatDateToIndian(booking.check_in_date);
    const checkOutDate = booking.check_out_date
      ? formatDateToIndian(booking.check_out_date)
      : "Open";

    doc.text(`${booking.property_name} - Accommodation`, 25, currentY);
    doc.text(
      `Rs. ${formData.total_amount.toLocaleString()}`,
      pageWidth - 50,
      currentY,
      { align: "right" }
    );
    currentY += 8;

    // Add date range as sub-item
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text(`${checkInDate} to ${checkOutDate}`, 30, currentY);
    if (booking.check_in_time) {
      doc.text(`Check-in: ${booking.check_in_time}`, 30, currentY + 6);
    }
    if (booking.check_out_time) {
      doc.text(
        `Check-out: ${booking.check_out_time}`,
        booking.check_in_time ? 90 : 30,
        booking.check_in_time ? currentY + 6 : currentY + 6
      );
    }

    currentY += booking.check_in_time || booking.check_out_time ? 18 : 12;
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);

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

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-slate-100">
      <div className="mx-auto px-4 sm:px-6 lg:px-8 py-6 ">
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
                  navigate("/create-booking", {
                    state: {
                      formData: {
                        selectedCustomerId: bookingData.customer_id,
                        customerData: {
                          customer_name: bookingData.customer_name,
                          customer_email: bookingData.customer_email || "",
                          customer_contact: bookingData.customer_contact || "",
                          customer_whatsapp:
                            bookingData.customer_whatsapp || "",
                          customer_address: bookingData.customer_address || "",
                          status: bookingData.status || "booked",
                        },
                        properties: allBookingsData.map((booking) => ({
                          property_id: booking.property_id || "",
                          property_name: booking.property_name,
                          check_in_date: booking.check_in_date,
                          check_out_date: booking.check_out_date || "",
                          check_in_time: booking.check_in_time || "14:00",
                          check_out_time: booking.check_out_time || "11:00",
                          rate: booking.rate || "",
                          warning: "",
                          isCheckOutDisabled: false,
                        })),
                      },
                    },
                  });
                } else {
                  navigate("/property-bookings");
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
                  Create <span className="text-[#81928d]">Invoice</span>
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
                Booking Details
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

        {/* Booking Summary */}
        <Card className="mb-8 shadow-xl border border-[#81928d]/20 bg-white rounded-2xl overflow-hidden ring-1 ring-[#81928d]/10">
          <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white">
            <CardTitle className="flex items-center gap-3 text-xl">
              <div className="p-2 bg-[#81928d]/20 rounded-lg">
                <Receipt className="w-6 h-6" />
              </div>
              Property Booking Summary ({allBookingsData?.length || 1}{" "}
              properties)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 lg:p-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
              <div className="bg-gradient-to-r from-blue-50 to-emerald-50 rounded-xl p-4 sm:p-6 border border-blue-100">
                <Label className="text-sm font-medium text-gray-600 flex items-center gap-2 mb-3">
                  <Receipt className="w-4 h-4 text-blue-600" />
                  Customer Information
                </Label>
                <p className="text-lg sm:text-xl font-bold text-gray-800 mb-2">
                  {booking.customers?.name || booking.customer_name}
                </p>
                {(booking.customers?.email || booking.customer_email) && (
                  <p className="text-sm text-gray-600 mb-1">
                    {booking.customers?.email || booking.customer_email}
                  </p>
                )}
                {(booking.customers?.contact || booking.customer_contact) && (
                  <p className="text-sm text-gray-600">
                    {booking.customers?.contact || booking.customer_contact}
                  </p>
                )}
                {(booking.customers?.company_name || booking.company_name) && (
                  <p className="text-sm font-medium text-emerald-700 mt-1">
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
                  <Receipt className="w-4 h-4 text-emerald-600" />
                  Property Details
                </Label>
                {propertyBillingData.length > 1 ? (
                  <div>
                    <p className="text-lg sm:text-xl font-bold text-gray-800 mb-2">
                      {propertyBillingData.length} Properties
                    </p>
                    <div className="text-sm text-gray-600 space-y-1">
                      {propertyBillingData
                        .slice(0, 3)
                        .map((property, index: number) => (
                          <div key={index}>{property.property_name}</div>
                        ))}
                      {propertyBillingData.length > 3 && (
                        <div className="text-gray-500">
                          +{propertyBillingData.length - 3} more properties
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-lg sm:text-xl font-bold text-gray-800 mb-2">
                      {firstProperty?.property_name || booking.property_name}
                    </p>
                    <p className="text-sm text-gray-600 mb-1">
                      Check-in:{" "}
                      {formatDateToIndian(
                        firstProperty?.check_in_date || booking.check_in_date
                      )}
                    </p>
                    {(() => {
                      const checkOutValue =
                        firstProperty?.check_out_date || booking.check_out_date;
                      if (!checkOutValue) return null;
                      return (
                        <p className="text-sm text-gray-600">
                          Check-out: {formatDateToIndian(checkOutValue)}
                        </p>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>

            {/* Property breakdown */}
            {propertyBillingData.length > 0 && (
              <div className="mt-6 pt-4 border-t">
                <h4 className="text-sm font-medium text-gray-600 mb-3">
                  Property Rate Breakdown
                </h4>
                <div className="space-y-2">
                  {propertyBillingData.map((property, index: number) => {
                    const propertyRate = property.rate || 0;
                    return (
                      <div key={index} className="flex justify-between text-sm">
                        <span>
                          {property.property_name}
                          {property.check_in_date &&
                            ` (${formatDateToIndian(property.check_in_date)})`}
                        </span>
                        <span className="font-medium">
                          ₹{propertyRate.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                  <div className="flex justify-between text-base font-bold pt-2 border-t">
                    <span>Total Property Amount</span>
                    <span>₹{formData.total_amount.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <form onSubmit={handleSubmit} className="space-y-6">
          {propertyBillingData.length > 0 && (
            <Card className="mb-8 shadow-xl border border-[#81928d]/20 bg-white rounded-2xl overflow-hidden ring-1 ring-[#81928d]/10">
              <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white p-6 sm:p-8">
                <CardTitle className="flex items-center justify-between gap-4 text-lg sm:text-2xl font-semibold">
                  <span className="flex items-center gap-3">
                    <div className="p-2 sm:p-3 bg-white/15 rounded-xl">
                      <Calculator className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>
                    {propertyBillingData.length > 1
                      ? "Billing Details - All Properties"
                      : "Billing Details - Property"}
                  </span>
                  <Badge className="bg-white/15 text-white px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium">
                    {propertyBillingData.length} property
                    {propertyBillingData.length > 1 ? "ies" : ""}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6 p-4 sm:p-6 lg:p-8 bg-gradient-to-br from-white via-slate-50 to-white">
                {propertyBillingData.map((propertyData, propertyIndex) => {
                  const currentPaymentType =
                    propertyPaymentTypes[propertyIndex] ?? "advance";
                  const amountCollected =
                    (propertyData.billing.advance_amount || 0) +
                    (propertyData.billing.paid_amount || 0);
                  const outstanding = Math.max(
                    0,
                    (propertyData.billing.final_amount || 0) - amountCollected
                  );
                  const taxAmount = propertyData.billing.tax_amount || 0;
                  const halfTax = taxAmount / 2;

                  return (
                    <div
                      key={`${propertyData.property_name}-${propertyIndex}`}
                      className="rounded-2xl border border-slate-200 shadow-lg hover:shadow-xl transition-all bg-white overflow-hidden"
                    >
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 px-5 pt-5 pb-4 bg-gradient-to-r from-slate-50 to-white border-b border-slate-200">
                        <div>
                          <p className="text-lg sm:text-xl font-semibold text-[#1e2a23]">
                            {propertyData.property_name}
                          </p>
                          <p className="text-sm text-slate-600">
                            Check-in:{" "}
                            {formatDateToIndian(propertyData.check_in_date)}
                            {propertyData.check_out_date
                              ? ` • Check-out: ${formatDateToIndian(
                                propertyData.check_out_date
                              )}`
                              : ""}
                          </p>
                        </div>
                        <div className="text-right text-sm text-slate-500">
                          Base Rate: ₹{propertyData.rate.toLocaleString()}
                          <br />
                          Final Amount: ₹
                          {propertyData.billing.final_amount.toLocaleString()}
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-4 space-y-4">
                        <div className="bg-gradient-to-r from-blue-50 to-emerald-50 rounded-xl p-4 border border-blue-100">
                          <Label className="text-sm font-medium text-gray-700 flex items-center gap-2 mb-2">
                            <IndianRupee className="w-4 h-4 text-blue-600" />
                            Total Property Amount (Auto-calculated)
                          </Label>
                          <Input
                            type="text"
                            value={`₹${propertyData.billing.total_amount.toLocaleString()}`}
                            readOnly
                            className="h-10 sm:h-11 text-base font-semibold border-gray-300 bg-gray-50 cursor-not-allowed"
                          />
                          <div className="text-xs text-gray-600 mt-1">
                            {propertyData.property_name}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                          <div>
                            <Label className="text-sm font-medium text-gray-700 mb-2 block">
                              Extra Charge
                            </Label>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              value={propertyData.billing.extra_charge || ""}
                              onChange={(e) => {
                                const value = e.target.value;
                                if (value === "" || /^\d*\.?\d*$/.test(value)) {
                                  updatePropertyBilling(
                                    propertyIndex,
                                    "extra_charge",
                                    value === "" ? 0 : parseFloat(value)
                                  );
                                }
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
                                    ? propertyData.billing
                                      .discount_percentage || ""
                                    : propertyData.billing.discount_amount || ""
                                }
                                onChange={(e) => {
                                  const value = e.target.value;
                                  const numValue =
                                    value === "" ? 0 : parseFloat(value);
                                  if (discountType === "percentage") {
                                    updatePropertyBilling(
                                      propertyIndex,
                                      "discount_percentage",
                                      numValue
                                    );
                                  } else {
                                    updatePropertyBilling(
                                      propertyIndex,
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

                          <div>
                            <Label className="text-sm font-medium text-gray-700 mb-2 block">
                              Tax (%)
                            </Label>
                            <Input
                              type="number"
                              step="any"
                              min="0"
                              value={propertyData.billing.tax_percentage || ""}
                              onChange={(e) => {
                                const value = e.target.value;
                                updatePropertyBilling(
                                  propertyIndex,
                                  "tax_percentage",
                                  value === "" ? 0 : parseFloat(value)
                                );
                              }}
                              className="h-12 text-base font-medium border-gray-300 focus:border-purple-500 focus:ring-purple-500 rounded-xl"
                              placeholder="Tax %"
                            />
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
                                handlePropertyPaymentTypeChange(
                                  propertyIndex,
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
                                    propertyData.billing.advance_amount || ""
                                  }
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    if (/^\d*\.?\d*$/.test(value)) {
                                      updatePropertyBilling(
                                        propertyIndex,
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
                                    value={`₹${propertyData.billing.final_amount.toLocaleString()}`}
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

                        <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 sm:gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                          <div className="text-center md:text-left">
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                              Base (Excl. GST)
                            </p>
                            <p className="text-lg font-bold text-indigo-700">
                              ₹
                              {(
                                (propertyData.billing.final_amount || 0) - taxAmount
                              ).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </p>
                          </div>
                          <div className="text-center md:text-left">
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                              Final Amount
                            </p>
                            <p className="text-lg font-bold text-slate-900">
                              ₹
                              {(
                                propertyData.billing.final_amount || 0
                              ).toLocaleString()}
                            </p>
                          </div>
                          <div className="text-center md:text-left">
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                              Collected
                            </p>
                            <p className="text-lg font-bold text-emerald-700">
                              ₹{amountCollected.toLocaleString()}
                            </p>
                          </div>
                          <div className="text-center md:text-left">
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                              Outstanding
                            </p>
                            <p className="text-lg font-bold text-amber-600">
                              ₹{outstanding.toLocaleString()}
                            </p>
                          </div>
                          <div className="text-center md:text-left">
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                              GST ({propertyData.billing.tax_percentage || 0}%)
                            </p>
                            <p className="text-lg font-bold text-blue-700">
                              ₹{taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </p>
                            <p className="text-xs text-slate-600 mt-1">
                              CGST (
                              {(propertyData.billing.tax_percentage || 0) / 2}
                              %): ₹{halfTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              <br />
                              SGST (
                              {(propertyData.billing.tax_percentage || 0) / 2}
                              %): ₹{halfTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </p>
                          </div>
                        </div>

                        <Separator className="my-4" />
                      </div>
                    </div>
                  );
                })}
                <div className="border-t pt-4 sm:pt-5">
                  <div className="rounded-2xl border border-slate-200 bg-white shadow-md px-4 sm:px-6 py-5 space-y-4">
                    <h3 className="text-base font-semibold text-[#1e2a23] flex items-center gap-2">
                      <Calculator className="w-5 h-5 text-[#81928d]" />
                      Overall Payment Summary
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 sm:gap-4">
                      <div className="rounded-xl bg-gradient-to-br from-indigo-100 to-indigo-200 p-4 text-center shadow-sm">
                        <p className="text-xs font-medium text-indigo-800 mb-1 uppercase tracking-wide">
                          Base Price (Excl. GST)
                        </p>
                        <div className="flex items-center justify-center gap-1 text-indigo-900 font-bold text-xl">
                          <IndianRupee className="w-4 h-4" />
                          {(propertySummary.totalFinal - propertySummary.totalTax).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </div>
                      <div className="rounded-xl bg-gradient-to-br from-blue-100 to-blue-200 p-4 text-center shadow-sm">
                        <p className="text-xs font-medium text-blue-800 mb-1 uppercase tracking-wide">
                          Total Final Amount
                        </p>
                        <div className="flex items-center justify-center gap-1 text-blue-900 font-bold text-xl">
                          <IndianRupee className="w-4 h-4" />
                          {propertySummary.totalFinal.toLocaleString()}
                        </div>
                      </div>
                      <div className="rounded-xl bg-gradient-to-br from-green-100 to-green-200 p-4 text-center shadow-sm">
                        <p className="text-xs font-medium text-green-800 mb-1 uppercase tracking-wide">
                          Amount Collected
                        </p>
                        <div className="flex items-center justify-center gap-1 text-green-900 font-bold text-xl">
                          <IndianRupee className="w-4 h-4" />
                          {(
                            propertySummary.totalAdvance +
                            propertySummary.totalPaid
                          ).toLocaleString()}
                        </div>
                      </div>
                      <div className="rounded-xl bg-gradient-to-br from-orange-100 to-orange-200 p-4 text-center shadow-sm">
                        <p className="text-xs font-medium text-orange-800 mb-1 uppercase tracking-wide">
                          Outstanding Balance
                        </p>
                        <div className="flex items-center justify-center gap-1 text-orange-900 font-bold text-xl">
                          <IndianRupee className="w-4 h-4" />
                          {propertySummary.totalOutstanding.toLocaleString()}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-xs sm:text-sm text-slate-600">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="font-semibold text-[#1e2a23] mb-1">
                          Total Discount
                        </p>
                        <p className="font-bold text-amber-700 text-base">
                          ₹{propertySummary.totalDiscount.toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="font-semibold text-[#1e2a23] mb-1">
                          Total GST
                        </p>
                        <p className="font-bold text-blue-700 text-base">
                          ₹{propertySummary.totalTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                        <p className="text-xs text-slate-600 mt-1">
                          CGST: ₹
                          {(propertySummary.totalTax / 2).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          <br />
                          SGST: ₹
                          {(propertySummary.totalTax / 2).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="font-semibold text-[#1e2a23] mb-1">
                          Extra Charges
                        </p>
                        <p className="font-bold text-purple-700 text-base">
                          ₹{propertySummary.totalExtra.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 pt-8 border-t border-[#81928d]/20">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (bookingData && allBookingsData) {
                  navigate("/create-booking", {
                    state: {
                      formData: {
                        selectedCustomerId: bookingData.customer_id,
                        customerData: {
                          customer_name: bookingData.customer_name,
                          customer_email: bookingData.customer_email || "",
                          customer_contact: bookingData.customer_contact || "",
                          customer_whatsapp:
                            bookingData.customer_whatsapp || "",
                          customer_address: bookingData.customer_address || "",
                          status: bookingData.status || "booked",
                        },
                        properties: allBookingsData.map((booking) => ({
                          property_id: booking.property_id || "",
                          property_name: booking.property_name,
                          check_in_date: booking.check_in_date,
                          check_out_date: booking.check_out_date || "",
                          check_in_time: booking.check_in_time || "14:00",
                          check_out_time: booking.check_out_time || "11:00",
                          rate: booking.rate || "",
                          warning: "",
                          isCheckOutDisabled: false,
                        })),
                      },
                    },
                  });
                } else {
                  navigate("/property-bookings");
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

export default CreateInvoice;
