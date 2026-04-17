import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ArrowLeft,
  CreditCard,
  Calculator,
  IndianRupee,
  Wallet,
  CheckCircle,
  User,
  Home,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateToIndian } from "@/utils/dateFormat";

const normalizeCurrency = (value: number) =>
  Math.max(0, Math.round(value * 100) / 100);

const toInputString = (value: number) => {
  const normalized = normalizeCurrency(value);
  return Number.isFinite(normalized) ? normalized.toString() : "0";
};

const UpdatePayment = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { billing, allBillings, returnPath } = location.state || {};

  const [paymentAmount, setPaymentAmount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [groupDiscountMode, setGroupDiscountMode] = useState<
    "amount" | "percent"
  >("amount");
  const [groupDiscount, setGroupDiscount] = useState(0);
  const [groupDiscountPercent, setGroupDiscountPercent] = useState(0);
  const [groupTaxMode, setGroupTaxMode] = useState<"amount" | "percent">(
    "amount"
  );
  const [groupTax, setGroupTax] = useState(0);
  const [groupTaxPercent, setGroupTaxPercent] = useState(0);
  const [groupExtra, setGroupExtra] = useState(0);
  const [adjustmentsInitialized, setAdjustmentsInitialized] = useState(false);
  const [paymentInitialized, setPaymentInitialized] = useState(false);
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const [propertyTaxSlabs, setPropertyTaxSlabs] = useState<
    Array<{ min: number; max: number | null; tax_percentage: number }>
  >([]);
  const [roomTaxSlabs, setRoomTaxSlabs] = useState<
    Array<{ min: number; max: number | null; tax_percentage: number }>
  >([]);

  const [paymentAmountInput, setPaymentAmountInput] = useState("0");
  const [groupDiscountInput, setGroupDiscountInput] = useState("0");
  const [groupDiscountPercentInput, setGroupDiscountPercentInput] =
    useState("0");
  const [groupTaxInput, setGroupTaxInput] = useState("0");
  const [groupTaxPercentInput, setGroupTaxPercentInput] = useState("0");
  const [groupExtraInput, setGroupExtraInput] = useState("0");

  const updatePaymentAmountValue = useCallback(
    (amount: number) => {
      const normalized = normalizeCurrency(amount);
      setPaymentAmount(normalized);
      setPaymentAmountInput(toInputString(normalized));
    },
    [setPaymentAmount, setPaymentAmountInput]
  );

  const getBillingTableName = (record: any) =>
    record?.property_bookings ? "property_billing" : "room_billing";

  const primaryBilling = useMemo(() => {
    if (billing) return billing;
    if (allBillings && allBillings.length > 0) return allBillings[0];
    return null;
  }, [billing, allBillings]);

  const billingGroup = useMemo(() => {
    if (allBillings && allBillings.length > 0) {
      return allBillings;
    }
    return primaryBilling ? [primaryBilling] : [];
  }, [allBillings, primaryBilling]);

  const isGroupMode = billingGroup.length > 1;

  // Helper: pick tax % from slabs by amount
  const pickTaxFromSlabs = (
    amount: number,
    slabs: Array<{
      min: number;
      max: number | null;
      tax_percentage: number;
    }> | null
  ): number | null => {
    if (!slabs || slabs.length === 0 || !isFinite(amount)) return null;
    for (const slab of slabs) {
      const minOk = amount >= (Number(slab.min) || 0);
      const maxVal =
        slab.max === null || slab.max === undefined
          ? Infinity
          : Number(slab.max);
      const maxOk = amount <= maxVal;
      if (minOk && maxOk) {
        const p = Number(slab.tax_percentage);
        return isNaN(p) ? null : p;
      }
    }
    return null;
  };

  // Fetch company configuration and tax slabs
  useEffect(() => {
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

        // Fetch property tax slabs
        const propertySlabsRaw = config["property_tax_slabs"];
        let propertySlabs: Array<{
          min: number;
          max: number | null;
          tax_percentage: number;
        }> | null = null;
        try {
          propertySlabs = propertySlabsRaw
            ? JSON.parse(propertySlabsRaw)
            : null;
        } catch {
          propertySlabs = null;
        }
        setPropertyTaxSlabs(propertySlabs || []);

        // Fetch room tax slabs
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

    fetchCompanyConfig();
  }, []);

  useEffect(() => {
    if (billingGroup.length === 0 || adjustmentsInitialized) return;

    let initialDiscount = 0;
    let initialTax = 0;
    let initialExtra = 0;
    let initialBaseTotal = 0;

    billingGroup.forEach((record: any) => {
      initialDiscount += Number(record.discount_amount) || 0;
      initialTax += Number(record.tax_amount) || 0;
      initialExtra += Number(record.extra_charge) || 0;
      const finalAmount = Number(record.final_amount) || 0;
      const discountAmount = Number(record.discount_amount) || 0;
      const taxAmount = Number(record.tax_amount) || 0;
      const extraCharge = Number(record.extra_charge) || 0;
      const storedTotal = Number(record.total_amount);
      const baseAmount = Number.isFinite(storedTotal)
        ? Math.max(0, storedTotal)
        : Math.max(0, finalAmount - taxAmount + discountAmount - extraCharge);
      initialBaseTotal += baseAmount;
    });

    setGroupDiscount(initialDiscount);
    const discountPercent =
      initialBaseTotal > 0 ? (initialDiscount / initialBaseTotal) * 100 : 0;
    setGroupDiscountPercent(
      Math.max(0, Math.round(discountPercent * 100) / 100)
    );
    setGroupDiscountInput(toInputString(initialDiscount));
    setGroupDiscountPercentInput(toInputString(discountPercent));

    // Apply tax calculation logic matching CreateRoomInvoice.tsx and CreateInvoice.tsx
    // Tax is calculated on total_amount (base amount), not on final amount
    // Determine if this is room booking or property booking
    const isRoomBooking = billingGroup.some(
      (record: any) => record.room_bookings
    );
    const taxSlabsToUse = isRoomBooking ? roomTaxSlabs : propertyTaxSlabs;

    if (isGroupMode) {
      // In group mode, calculate tax for each billing and sum them up
      let totalTaxFromBillings = 0;
      billingGroup.forEach((record: any) => {
        const baseAmount = Number(record.total_amount) || 0;
        let taxPercent = Number(record.tax_percentage) || 0;

        // If no existing tax percentage, try to get from slabs
        if (taxPercent === 0 && taxSlabsToUse.length > 0) {
          const slabTax = pickTaxFromSlabs(baseAmount, taxSlabsToUse);
          taxPercent = slabTax || 0;
        }

        // Calculate tax on base amount (matching CreateRoomInvoice/CreateInvoice)
        const billingTax = (baseAmount * taxPercent) / 100;
        totalTaxFromBillings += billingTax;
      });

      setGroupTax(totalTaxFromBillings);
      const totalTaxPercent =
        initialBaseTotal > 0
          ? (totalTaxFromBillings / initialBaseTotal) * 100
          : 0;
      setGroupTaxPercent(Math.max(0, Math.round(totalTaxPercent * 100) / 100));
      setGroupTaxInput(toInputString(totalTaxFromBillings));
      setGroupTaxPercentInput(toInputString(totalTaxPercent));
    } else {
      // In single mode, use existing tax or get from slabs
      const record = billingGroup[0];
      const baseAmount = Number(record.total_amount) || 0;
      let taxPercent = Number(record.tax_percentage) || 0;

      // If no existing tax percentage, try to get from slabs
      if (taxPercent === 0 && taxSlabsToUse.length > 0) {
        const slabTax = pickTaxFromSlabs(baseAmount, taxSlabsToUse);
        taxPercent = slabTax || 0;
      }

      // Calculate tax on base amount (matching CreateRoomInvoice/CreateInvoice)
      const calculatedTax = (baseAmount * taxPercent) / 100;
      setGroupTax(calculatedTax);
      setGroupTaxPercent(taxPercent);
      setGroupTaxInput(toInputString(calculatedTax));
      setGroupTaxPercentInput(toInputString(taxPercent));
    }

    setGroupExtra(initialExtra);
    setGroupExtraInput(toInputString(initialExtra));
    setAdjustmentsInitialized(true);
  }, [
    billingGroup,
    adjustmentsInitialized,
    isGroupMode,
    propertyTaxSlabs,
    roomTaxSlabs,
  ]);

  // Auto-apply tax slabs when they become available (matching CreateRoomInvoice/CreateInvoice)
  useEffect(() => {
    if (
      (!propertyTaxSlabs.length && !roomTaxSlabs.length) ||
      !billingGroup.length ||
      adjustmentsInitialized
    )
      return;

    const isRoomBooking = billingGroup.some(
      (record: any) => record.room_bookings
    );
    const taxSlabsToUse = isRoomBooking ? roomTaxSlabs : propertyTaxSlabs;

    if (!taxSlabsToUse.length) return;

    // Check if any billing needs tax percentage from slabs
    let needsUpdate = false;
    billingGroup.forEach((record: any) => {
      const baseAmount = Number(record.total_amount) || 0;
      const existingTaxPercent = Number(record.tax_percentage) || 0;
      if (existingTaxPercent === 0 && baseAmount > 0) {
        const slabTax = pickTaxFromSlabs(baseAmount, taxSlabsToUse);
        if (slabTax !== null && slabTax > 0) {
          needsUpdate = true;
        }
      }
    });

    // If tax slabs can be applied, trigger recalculation by resetting adjustments
    if (needsUpdate && !adjustmentsInitialized) {
      setAdjustmentsInitialized(false);
    }
  }, [propertyTaxSlabs, roomTaxSlabs, billingGroup, adjustmentsInitialized]);

  const baseBillingData = useMemo(() => {
    return billingGroup.map((record: any) => {
      const finalAmount = Number(record.final_amount) || 0;
      const discountAmount = Number(record.discount_amount) || 0;
      const taxAmount = Number(record.tax_amount) || 0;
      const extraCharge = Number(record.extra_charge) || 0;
      const storedTotal = Number(record.total_amount);

      const baseAmount = Number.isFinite(storedTotal)
        ? Math.max(0, storedTotal)
        : Math.max(0, finalAmount - taxAmount + discountAmount - extraCharge);

      return {
        record,
        baseAmount,
        advanceAmount: Number(record.advance_amount) || 0,
        paidAmount: Number(record.paid_amount) || 0,
      };
    });
  }, [billingGroup]);

  const baseTotal = useMemo(
    () => baseBillingData.reduce((sum, item) => sum + item.baseAmount, 0),
    [baseBillingData]
  );

  const adjustedBillings = useMemo(() => {
    if (baseBillingData.length === 0) return [];

    // Allocate amounts proportionally based on baseAmount (matching CreateRoomInvoice.tsx)
    const allocateAmounts = (total: number) => {
      const count = baseBillingData.length;
      if (count === 0) return [];

      let allocated = 0;

      return baseBillingData.map((item, index) => {
        let share =
          baseTotal > 0
            ? (total * item.baseAmount) / baseTotal
            : count > 0
              ? total / count
              : 0;

        share = Number.isFinite(share) ? share : 0;

        if (index === count - 1) {
          share = total - allocated;
        }

        share = Math.max(0, Math.round(share * 100) / 100);
        allocated = Math.round((allocated + share) * 100) / 100;
        return share;
      });
    };

    // Allocate extra charges proportionally
    const extraAllocations = allocateAmounts(groupExtra);

    // For discount: if percentage mode, calculate total discount on total grossAmount then distribute; if amount mode, distribute proportionally
    // Matching CreateRoomInvoice.tsx calculation formula: discount = (grossAmount * discount_percentage) / 100
    let discountAllocations: number[] = [];
    if (groupDiscountMode === "percent") {
      // Calculate total grossAmount (sum of all baseAmount + extra)
      const totalGrossAmount = baseBillingData.reduce((sum, item, idx) => {
        return sum + item.baseAmount + (extraAllocations[idx] ?? 0);
      }, 0);

      // Apply discount percentage to total grossAmount
      const totalDiscountAmount =
        (totalGrossAmount * groupDiscountPercent) / 100;

      // Distribute the total discount proportionally based on each billing's grossAmount
      discountAllocations = baseBillingData.map((item, idx) => {
        const extra = extraAllocations[idx] ?? 0;
        const grossAmount = item.baseAmount + extra;
        if (totalGrossAmount === 0) return 0;
        const proportion = grossAmount / totalGrossAmount;
        return totalDiscountAmount * proportion;
      });
    } else {
      // In amount mode, distribute proportionally based on baseAmount (matching CreateRoomInvoice.tsx line 161)
      discountAllocations = allocateAmounts(groupDiscount);
    }

    // Tax is always calculated on baseAmount (total_amount), matching CreateRoomInvoice.tsx line 405-407
    // Tax = total_amount * (tax_percentage / 100)
    let taxAllocations: number[] = [];
    if (groupTaxMode === "percent") {
      // In percentage mode, calculate total tax first, then distribute proportionally
      // This ensures the total tax matches: baseTotal * (groupTaxPercent / 100)
      const totalTaxAmount = (baseTotal * groupTaxPercent) / 100;
      // Distribute the total tax amount proportionally based on baseAmount
      taxAllocations = allocateAmounts(totalTaxAmount);
    } else {
      // In amount mode, distribute tax amount proportionally based on baseAmount
      taxAllocations = allocateAmounts(groupTax);
    }

    return baseBillingData.map((item, index) => {
      const discount = discountAllocations[index] ?? 0;
      const tax = taxAllocations[index] ?? 0;
      const extra = extraAllocations[index] ?? 0;

      // Match the exact formula from CreateRoomInvoice.tsx:
      // grossAmount = total_amount + extra_charge
      // discountAmount is calculated on grossAmount (if percentage) or distributed amount (if amount)
      // taxAmount = total_amount * (tax_percentage / 100) - tax is calculated on baseAmount, not grossAmount
      // final_amount = grossAmount - discountAmount (tax is NOT added to final_amount)
      const grossAmount = item.baseAmount + extra;
      const adjustedFinalAmount = Math.max(0, grossAmount - discount);

      const outstanding = Math.max(
        0,
        adjustedFinalAmount - item.advanceAmount - item.paidAmount
      );

      return {
        record: item.record,
        baseAmount: item.baseAmount,
        adjustment: {
          discount,
          tax,
          extra,
        },
        adjustedFinalAmount,
        advanceAmount: item.advanceAmount,
        paidAmount: item.paidAmount,
        outstanding,
      };
    });
  }, [
    baseBillingData,
    baseTotal,
    groupDiscount,
    groupDiscountPercent,
    groupDiscountMode,
    groupTax,
    groupTaxPercent,
    groupTaxMode,
    groupExtra,
  ]);

  const totals = useMemo(() => {
    const summary = adjustedBillings.reduce(
      (acc, item) => {
        acc.finalAmount += item.adjustedFinalAmount;
        acc.advanceAmount += item.advanceAmount;
        acc.paidAmount += item.paidAmount;
        acc.discountAmount += item.adjustment.discount;
        acc.taxAmount += item.adjustment.tax;
        acc.extraCharge += item.adjustment.extra;
        return acc;
      },
      {
        finalAmount: 0,
        advanceAmount: 0,
        paidAmount: 0,
        discountAmount: 0,
        taxAmount: 0,
        extraCharge: 0,
      }
    );

    summary.balance = Math.max(
      0,
      summary.finalAmount - summary.advanceAmount - summary.paidAmount
    );

    return summary;
  }, [adjustedBillings]);

  const unpaidAdjustedBillings = useMemo(
    () => adjustedBillings.filter((item) => item.outstanding > 0),
    [adjustedBillings]
  );

  const balance = totals.balance;

  useEffect(() => {
    if (!primaryBilling) {
      toast.error("Invalid billing data");
      navigate(-1);
      return;
    }
    if (!paymentInitialized) {
      updatePaymentAmountValue(balance);
      setPaymentInitialized(true);
    } else if (paymentAmount > balance) {
      updatePaymentAmountValue(balance);
    }
  }, [
    primaryBilling,
    balance,
    navigate,
    paymentInitialized,
    paymentAmount,
    updatePaymentAmountValue,
  ]);

  const handleAdjustmentAmountChange = (
    field: "discount" | "tax" | "extra",
    value: string,
    skipModeUpdate: boolean = false
  ) => {
    if (value !== "" && !/^\d*\.?\d*$/.test(value)) {
      return;
    }

    const numericValue = parseFloat(value);
    const safeValue = Number.isNaN(numericValue)
      ? 0
      : normalizeCurrency(numericValue);

    if (field === "discount") {
      setGroupDiscountInput(value === "" ? "" : toInputString(safeValue));
      setGroupDiscount(safeValue);
      const percent = baseTotal > 0 ? (safeValue / baseTotal) * 100 : 0;
      const roundedPercent = normalizeCurrency(percent);
      setGroupDiscountPercent(roundedPercent);
      setGroupDiscountPercentInput(
        value === "" ? "" : toInputString(roundedPercent)
      );
      if (!skipModeUpdate) {
        setGroupDiscountMode("amount");
      }
    } else if (field === "tax") {
      setGroupTaxInput(value === "" ? "" : toInputString(safeValue));
      setGroupTax(safeValue);
      // Tax percentage is calculated based on baseTotal (total_amount), matching CreateRoomInvoice/CreateInvoice
      const percent = baseTotal > 0 ? (safeValue / baseTotal) * 100 : 0;
      const roundedPercent = normalizeCurrency(percent);
      setGroupTaxPercent(roundedPercent);
      setGroupTaxPercentInput(
        value === "" ? "" : toInputString(roundedPercent)
      );
      if (!skipModeUpdate) {
        setGroupTaxMode("amount");
      }
    } else if (field === "extra") {
      setGroupExtraInput(value === "" ? "" : toInputString(safeValue));
      setGroupExtra(safeValue);
    }
  };

  const handleAdjustmentPercentChange = (
    field: "discount" | "tax",
    value: string,
    skipModeUpdate: boolean = false
  ) => {
    if (value !== "" && !/^\d*\.?\d*$/.test(value)) {
      return;
    }

    const numericValue = parseFloat(value);
    const safePercent = Number.isNaN(numericValue)
      ? 0
      : normalizeCurrency(numericValue);

    if (field === "discount") {
      setGroupDiscountPercentInput(
        value === "" ? "" : toInputString(safePercent)
      );
      setGroupDiscountPercent(safePercent);
      const amount = baseTotal > 0 ? (safePercent / 100) * baseTotal : 0;
      const roundedAmount = normalizeCurrency(amount);
      setGroupDiscount(roundedAmount);
      setGroupDiscountInput(value === "" ? "" : toInputString(roundedAmount));
      if (!skipModeUpdate) {
        setGroupDiscountMode("percent");
      }
    } else if (field === "tax") {
      setGroupTaxPercentInput(value === "" ? "" : toInputString(safePercent));
      setGroupTaxPercent(safePercent);
      // Tax amount is calculated on baseTotal (total_amount), matching CreateRoomInvoice/CreateInvoice
      // Formula: tax_amount = total_amount * (tax_percentage / 100)
      const amount = baseTotal > 0 ? (safePercent / 100) * baseTotal : 0;
      const roundedAmount = normalizeCurrency(amount);
      setGroupTax(roundedAmount);
      setGroupTaxInput(value === "" ? "" : toInputString(roundedAmount));
      if (!skipModeUpdate) {
        setGroupTaxMode("percent");
      }
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const targetBillings =
        unpaidAdjustedBillings.length > 0
          ? unpaidAdjustedBillings
          : adjustedBillings;
      if (targetBillings.length === 0) {
        throw new Error("Billing information is unavailable.");
      }

      const updatesMap = new Map<
        string,
        {
          id: string;
          tableName: string;
          paidAmount: number;
          advanceAmount: number;
          finalAmount: number;
          discountAmount: number;
          taxAmount: number;
          taxPercentage: number;
          totalAmount: number;
          extraCharge: number;
          paymentStatus: string;
        }
      >();

      adjustedBillings.forEach((item) => {
        updatesMap.set(item.record.id, {
          id: item.record.id,
          tableName: getBillingTableName(item.record),
          paidAmount: item.paidAmount,
          advanceAmount: item.advanceAmount,
          finalAmount: item.adjustedFinalAmount,
          discountAmount: item.adjustment.discount,
          taxAmount: item.adjustment.tax,
          // Calculate current tax percentage for this billing
          taxPercentage: item.baseAmount > 0 ? (item.adjustment.tax / item.baseAmount) * 100 : 0,
          totalAmount: item.baseAmount,
          extraCharge: item.adjustment.extra,
          paymentStatus: item.record.payment_status || "unpaid",
        });
      });

      if (paymentAmount > 0 && targetBillings.length > 0) {
        const totalOutstanding = targetBillings.reduce(
          (sum, item) => sum + item.outstanding,
          0
        );

        if (totalOutstanding <= 0) {
          throw new Error("No outstanding balance selected for payment.");
        }

        let remainingPayment = paymentAmount;

        targetBillings.forEach((item, index) => {
          const update = updatesMap.get(item.record.id);
          if (!update) return;

          let paymentForThisBilling = 0;
          if (totalOutstanding > 0) {
            if (index === targetBillings.length - 1) {
              paymentForThisBilling = Math.min(
                remainingPayment,
                item.outstanding
              );
            } else {
              paymentForThisBilling = Math.min(
                item.outstanding,
                (paymentAmount * item.outstanding) / totalOutstanding
              );
              paymentForThisBilling = Math.min(
                paymentForThisBilling,
                remainingPayment
              );
            }
          }

          remainingPayment = Math.max(
            0,
            remainingPayment - paymentForThisBilling
          );

          if (paymentForThisBilling > 0) {
            (update as any).newPayment = paymentForThisBilling;
          }

          update.paidAmount =
            (Number(item.record.paid_amount) || 0) + paymentForThisBilling;
        });
      }

      updatesMap.forEach((update) => {
        const totalPaid = update.paidAmount + update.advanceAmount;
        if (update.finalAmount <= 0) {
          update.paymentStatus = "paid";
        } else if (totalPaid >= update.finalAmount) {
          update.paymentStatus = "paid";
        } else if (totalPaid > 0) {
          update.paymentStatus = "partial";
        } else {
          update.paymentStatus = "unpaid";
        }
      });

      const paymentTransactions = [];

      for (const update of updatesMap.values()) {
        const { advanceAmount, ...payload } = update;
        const { error } = await supabase
          .from(payload.tableName)
          .update({
            paid_amount: payload.paidAmount,
            payment_status: payload.paymentStatus,
            final_amount: payload.finalAmount,
            total_amount: payload.totalAmount,
            discount_amount: payload.discountAmount,
            tax_percentage: payload.taxPercentage,
            tax_amount: payload.taxAmount,
            extra_charge: payload.extraCharge,
          })
          .eq("id", payload.id);

        if (error) throw error;

        // Prepare transaction log
        const newPayment = (update as any).newPayment || 0;
        if (newPayment > 0) {
          const isRoom = payload.tableName === "room_billing";
          const transactionData: any = {
            amount: newPayment,
            payment_type: 'partial', // Default to partial for updates unless it completes the payment
            notes: 'Payment updated'
          };

          if (isRoom) {
            transactionData.room_billing_id = update.id;
            const record = adjustedBillings.find(b => b.record.id === update.id)?.record;
            transactionData.room_booking_id = record?.booking_id || record?.room_bookings?.id;
          } else {
            transactionData.property_billing_id = update.id;
            const record = adjustedBillings.find(b => b.record.id === update.id)?.record;
            transactionData.property_booking_id = record?.booking_id || record?.property_bookings?.id;
          }

          if (update.paymentStatus === 'paid') {
            transactionData.payment_type = 'final';
          }

          paymentTransactions.push(transactionData);
        }
      }

      if (paymentTransactions.length > 0) {
        const { error: paymentError } = await supabase
          .from('booking_payments')
          .insert(paymentTransactions);

        if (paymentError) {
          console.error("Error logging payment transactions:", paymentError);
        }
      }

      toast.success("Payment updated successfully");
      navigate(returnPath || -1);
    } catch (error) {
      console.error("Error updating payment:", error);
      toast.error("Failed to update payment");
    } finally {
      setLoading(false);
    }
  };

  if (!primaryBilling) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading billing data...</div>
      </div>
    );
  }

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
              onClick={() => navigate(returnPath || -1)}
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
                  Update <span className="text-[#81928d]">Payment</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Process payment for outstanding balance
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <CreditCard className="w-5 h-5 text-[#81928d]" />
                    <span className="text-sm text-slate-300">
                      Payment Update
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Customer and Property Info */}
            <div className="mt-6 bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-slate-700" />
                  <p className="text-base font-semibold text-slate-800">
                    {primaryBilling.property_bookings?.customer_name ||
                      primaryBilling.room_bookings?.guest_name}
                  </p>
                </div>
                <span className="text-xs text-slate-600">
                  {formatDateToIndian(new Date())}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <Home className="w-4 h-4 text-slate-600" />
                <p className="text-sm text-slate-600">
                  {primaryBilling.property_bookings?.property_name ||
                    (primaryBilling.room_bookings
                      ? `Room ${primaryBilling.room_bookings.room_number} - ${primaryBilling.room_bookings.property_name}`
                      : "")}
                </p>
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handlePayment} className="space-y-6">
          {/* Payment Summary */}
          <Card className="shadow-xl border border-[#81928d]/20 bg-white rounded-2xl overflow-hidden ring-1 ring-[#81928d]/10">
            <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white p-4 sm:p-6">
              <CardTitle className="flex items-center gap-2 sm:gap-3 text-lg sm:text-xl">
                <div className="p-1.5 sm:p-2 bg-[#81928d]/20 rounded-lg">
                  <Calculator className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                Payment Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 lg:p-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 sm:gap-6">
                <div className="bg-slate-50 rounded-xl p-4 sm:p-6 border border-slate-200">
                  <Label className="text-xs sm:text-sm font-medium text-slate-600 mb-2 block">
                    Final Amount
                  </Label>
                  <div className="flex items-center gap-1">
                    <IndianRupee className="h-4 w-4 sm:h-5 sm:w-5 text-slate-700" />
                    <span className="text-lg sm:text-2xl font-bold text-slate-800">
                      {totals.finalAmount.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="bg-green-50 rounded-xl p-4 sm:p-6 border border-green-200">
                  <Label className="text-xs sm:text-sm font-medium text-green-700 mb-2 block">
                    Already Paid
                  </Label>
                  <div className="flex items-center gap-1">
                    <IndianRupee className="h-4 w-4 sm:h-5 sm:w-5 text-green-700" />
                    <span className="text-lg sm:text-2xl font-bold text-green-700">
                      {totals.paidAmount.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="bg-red-50 rounded-xl p-4 sm:p-6 border border-red-200">
                  <Label className="text-xs sm:text-sm font-medium text-red-700 mb-2 block">
                    Balance Due
                  </Label>
                  <div className="flex items-center gap-1">
                    <IndianRupee className="h-4 w-4 sm:h-5 sm:w-5 text-red-700" />
                    <span className="text-lg sm:text-2xl font-bold text-red-700">
                      {balance.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="bg-amber-50 rounded-xl p-4 sm:p-6 border border-amber-200">
                  <Label className="text-xs sm:text-sm font-medium text-amber-700 mb-2 block">
                    Discount Applied
                  </Label>
                  <div className="flex items-center gap-1">
                    <IndianRupee className="h-4 w-4 sm:h-5 sm:w-5 text-amber-700" />
                    <span className="text-lg sm:text-2xl font-bold text-amber-700">
                      {totals.discountAmount > 0
                        ? `-${totals.discountAmount.toLocaleString()}`
                        : totals.discountAmount.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="bg-blue-50 rounded-xl p-4 sm:p-6 border border-blue-200">
                  <Label className="text-xs sm:text-sm font-medium text-blue-700 mb-2 block">
                    Tax
                  </Label>
                  <div className="flex items-center gap-1">
                    <IndianRupee className="h-4 w-4 sm:h-5 sm:w-5 text-blue-700" />
                    <span className="text-lg sm:text-2xl font-bold text-blue-700">
                      {totals.taxAmount.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="bg-purple-50 rounded-xl p-4 sm:p-6 border border-purple-200">
                  <Label className="text-xs sm:text-sm font-medium text-purple-700 mb-2 block">
                    Extra Charges
                  </Label>
                  <div className="flex items-center gap-1">
                    <IndianRupee className="h-4 w-4 sm:h-5 sm:w-5 text-purple-700" />
                    <span className="text-lg sm:text-2xl font-bold text-purple-700">
                      {totals.extraCharge.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Calculation Breakdown */}
              <div className="bg-slate-50 rounded-xl p-4 sm:p-6 border border-slate-200 space-y-3">
                <div className="flex justify-between items-center py-2 border-b border-slate-200">
                  <span className="text-sm sm:text-base text-slate-700">
                    Final Amount:
                  </span>
                  <span className="text-sm sm:text-base font-semibold text-slate-800">
                    ₹{totals.finalAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-slate-200">
                  <span className="text-sm sm:text-base text-slate-700">
                    Discount:
                  </span>
                  <span className="text-sm sm:text-base font-semibold text-amber-700">
                    -₹{totals.discountAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-slate-200">
                  <span className="text-sm sm:text-base text-slate-700">
                    Tax:
                  </span>
                  <span className="text-sm sm:text-base font-semibold text-blue-700">
                    +₹{totals.taxAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-slate-200">
                  <span className="text-sm sm:text-base text-slate-700">
                    Extra Charges:
                  </span>
                  <span className="text-sm sm:text-base font-semibold text-purple-700">
                    +₹{totals.extraCharge.toLocaleString()}
                  </span>
                </div>
                {totals.advanceAmount > 0 && (
                  <div className="flex justify-between items-center py-2 border-b border-slate-200">
                    <span className="text-sm sm:text-base text-slate-700">
                      Advance Paid:
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-slate-800">
                      ₹{totals.advanceAmount.toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center py-2 border-b border-slate-200">
                  <span className="text-sm sm:text-base text-slate-700">
                    Additional Paid:
                  </span>
                  <span className="text-sm sm:text-base font-semibold text-slate-800">
                    ₹{totals.paidAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center py-3 bg-red-50 rounded-lg px-4 border border-red-200">
                  <span className="text-sm sm:text-base font-semibold text-red-800">
                    Outstanding:
                  </span>
                  <span className="text-base sm:text-lg font-bold text-red-700">
                    ₹{balance.toLocaleString()}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Payment Amount */}
          <Card className="shadow-xl border border-[#81928d]/20 bg-white rounded-2xl overflow-hidden ring-1 ring-[#81928d]/10">
            <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white p-4 sm:p-6">
              <CardTitle className="flex items-center gap-2 sm:gap-3 text-lg sm:text-xl">
                <div className="p-1.5 sm:p-2 bg-[#81928d]/20 rounded-lg">
                  <Wallet className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                Payment Amount
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 lg:p-8 space-y-6">
              <div className="space-y-2">
                <Label
                  htmlFor="payment_amount"
                  className="text-sm sm:text-base font-medium text-slate-700"
                >
                  Amount to Pay
                </Label>
                <Input
                  id="payment_amount"
                  type="text"
                  value={paymentAmountInput}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "" || /^\d*\.?\d*$/.test(value)) {
                      setPaymentAmountInput(value);
                      const numericValue = parseFloat(value);
                      setPaymentAmount(
                        Number.isNaN(numericValue)
                          ? 0
                          : Math.max(0, numericValue)
                      );
                    }
                  }}
                  placeholder="Enter payment amount"
                  className="h-12 sm:h-14 text-lg sm:text-xl font-semibold border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 bg-white rounded-xl"
                  required
                />
                <p className="text-xs sm:text-sm text-slate-600">
                  Maximum: ₹{balance.toLocaleString()}
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <Label
                    htmlFor="group_discount"
                    className="text-sm sm:text-base font-medium text-slate-700"
                  >
                    Discount
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3 mt-1.5">
                    <Select
                      value={groupDiscountMode}
                      onValueChange={(value: "amount" | "percent") => {
                        setGroupDiscountMode(value);
                        if (value === "amount") {
                          handleAdjustmentAmountChange(
                            "discount",
                            groupDiscountInput !== ""
                              ? groupDiscountInput
                              : groupDiscount > 0
                                ? toInputString(groupDiscount)
                                : "",
                            true
                          );
                        } else {
                          handleAdjustmentPercentChange(
                            "discount",
                            groupDiscountPercentInput !== ""
                              ? groupDiscountPercentInput
                              : groupDiscountPercent > 0
                                ? toInputString(groupDiscountPercent)
                                : "",
                            true
                          );
                        }
                      }}
                    >
                      <SelectTrigger className="h-12 sm:h-14 text-sm font-medium border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 bg-white rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="amount">Amount (₹)</SelectItem>
                        <SelectItem value="percent">Percent (%)</SelectItem>
                      </SelectContent>
                    </Select>
                    {groupDiscountMode === "amount" ? (
                      <Input
                        id="group_discount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={groupDiscountInput}
                        onChange={(e) =>
                          handleAdjustmentAmountChange(
                            "discount",
                            e.target.value
                          )
                        }
                        className="h-12 sm:h-14 text-base font-semibold border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 bg-white rounded-xl"
                        placeholder="Amount (₹)"
                      />
                    ) : (
                      <Input
                        id="group_discount_percent"
                        type="number"
                        min="0"
                        step="0.01"
                        value={groupDiscountPercentInput}
                        onChange={(e) =>
                          handleAdjustmentPercentChange(
                            "discount",
                            e.target.value
                          )
                        }
                        className="h-12 sm:h-14 text-base font-semibold border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 bg-white rounded-xl"
                        placeholder="Percent (%)"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <Label
                    htmlFor="group_tax"
                    className="text-sm sm:text-base font-medium text-slate-700"
                  >
                    Tax
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3 mt-1.5">
                    <Select
                      value={groupTaxMode}
                      onValueChange={(value: "amount" | "percent") => {
                        setGroupTaxMode(value);
                        if (value === "amount") {
                          handleAdjustmentAmountChange(
                            "tax",
                            groupTaxInput !== ""
                              ? groupTaxInput
                              : groupTax > 0
                                ? toInputString(groupTax)
                                : "",
                            true
                          );
                        } else {
                          handleAdjustmentPercentChange(
                            "tax",
                            groupTaxPercentInput !== ""
                              ? groupTaxPercentInput
                              : groupTaxPercent > 0
                                ? toInputString(groupTaxPercent)
                                : "",
                            true
                          );
                        }
                      }}
                    >
                      <SelectTrigger className="h-12 sm:h-14 text-sm font-medium border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 bg-white rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="amount">Amount (₹)</SelectItem>
                        <SelectItem value="percent">Percent (%)</SelectItem>
                      </SelectContent>
                    </Select>
                    {groupTaxMode === "amount" ? (
                      <Input
                        id="group_tax"
                        type="number"
                        min="0"
                        step="0.01"
                        value={groupTaxInput}
                        onChange={(e) =>
                          handleAdjustmentAmountChange("tax", e.target.value)
                        }
                        className="h-12 sm:h-14 text-base font-semibold border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 bg-white rounded-xl"
                        placeholder="Amount (₹)"
                      />
                    ) : (
                      <Input
                        id="group_tax_percent"
                        type="number"
                        min="0"
                        step="0.01"
                        value={groupTaxPercentInput}
                        onChange={(e) =>
                          handleAdjustmentPercentChange("tax", e.target.value)
                        }
                        className="h-12 sm:h-14 text-base font-semibold border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 bg-white rounded-xl"
                        placeholder="Percent (%)"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <Label
                    htmlFor="group_extra"
                    className="text-sm sm:text-base font-medium text-slate-700"
                  >
                    Extra Charges (₹)
                  </Label>
                  <Input
                    id="group_extra"
                    type="number"
                    min="0"
                    step="0.01"
                    value={groupExtraInput}
                    onChange={(e) =>
                      handleAdjustmentAmountChange("extra", e.target.value)
                    }
                    className="mt-1.5 h-12 sm:h-14 text-base font-semibold border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 bg-white rounded-xl"
                    placeholder="Amount (₹)"
                  />
                </div>

                <p className="text-xs sm:text-sm text-slate-500">
                  Adjustments update the group total and are distributed
                  proportionally across all selected rooms when payment is
                  saved.
                </p>
              </div>

              {/* Quick Amount Buttons */}
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => updatePaymentAmountValue(balance / 2)}
                  className="h-14 sm:h-16 border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] rounded-xl transition-all duration-300"
                >
                  <div>
                    <div className="text-sm sm:text-base font-medium">
                      Half Payment
                    </div>
                    <div className="text-xs sm:text-sm text-[#81928d]">
                      ₹{(balance / 2).toLocaleString()}
                    </div>
                  </div>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => updatePaymentAmountValue(balance)}
                  className="h-14 sm:h-16 border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] rounded-xl transition-all duration-300"
                >
                  <div>
                    <div className="text-sm sm:text-base font-medium">
                      Full Payment
                    </div>
                    <div className="text-xs sm:text-sm text-[#81928d]">
                      ₹{balance.toLocaleString()}
                    </div>
                  </div>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 pt-6 sm:pt-8 border-t border-[#81928d]/20">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(returnPath || -1)}
              className="flex-1 px-6 sm:px-8 py-3 text-base sm:text-lg hover:bg-slate-50 border-[#81928d]/30 hover:border-[#81928d] rounded-xl transition-all duration-300"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading || paymentAmount < 0 || paymentAmount > balance}
              className="flex-1 px-6 sm:px-8 py-3 text-base sm:text-lg bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl rounded-xl transition-all duration-300 font-medium disabled:opacity-50"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Processing...</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 sm:h-6 sm:w-6" />
                  <span>Make Payment</span>
                </div>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UpdatePayment;
