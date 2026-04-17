import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Receipt,
  Calculator,
  CreditCard,
  FileText,
  IndianRupee,
} from "lucide-react";
import { formatDateToIndian } from "@/utils/dateFormat";

interface BillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  customerName: string;
  propertyName: string;
  onBillingCreated: () => void;
  existingBilling?: any;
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

const BillingModal: React.FC<BillingModalProps> = ({
  isOpen,
  onClose,
  bookingId,
  customerName,
  propertyName,
  onBillingCreated,
  existingBilling,
}) => {
  const [formData, setFormData] = useState<BillingData>({
    total_amount: 0,
    advance_amount: 0,
    paid_amount: 0,
    discount_amount: 0,
    discount_percentage: 0,
    tax_percentage: 0,
    tax_amount: 0,
    extra_charge: 0,
    final_amount: 0,
    payment_status: "unpaid",
    notes: "",
  });
  const [loading, setLoading] = useState(false);
  const [bookingRate, setBookingRate] = useState(0);
  const [isUpdate, setIsUpdate] = useState(false);
  const [discountType, setDiscountType] = useState<"percentage" | "amount">(
    "amount"
  );

  useEffect(() => {
    if (isOpen) {
      if (existingBilling) {
        loadExistingBilling();
        setIsUpdate(true);
      } else {
        fetchBookingRate();
        setIsUpdate(false);
      }
    }
  }, [isOpen, bookingId, existingBilling]);

  useEffect(() => {
    calculateAmounts();
  }, [
    formData.total_amount,
    formData.discount_amount,
    formData.discount_percentage,
    formData.paid_amount,
    formData.advance_amount,
    formData.tax_percentage,
    formData.extra_charge,
    discountType,
  ]);

  const fetchBookingRate = async () => {
    try {
      const { data, error } = await supabase
        .from("property_bookings")
        .select("rate")
        .eq("id", bookingId)
        .single();

      if (error) throw error;

      const rate = data?.rate || 0;
      setBookingRate(rate);
      setFormData((prev) => ({ ...prev, total_amount: rate }));
    } catch (error) {
      console.error("Error fetching booking rate:", error);
    }
  };

  const loadExistingBilling = async () => {
    try {
      const { data, error } = await supabase
        .from("property_billing")
        .select("*")
        .eq("booking_id", bookingId)
        .single();

      if (error) throw error;

      setFormData({
        total_amount: data.total_amount,
        advance_amount: data.advance_amount,
        paid_amount: data.paid_amount,
        discount_amount: data.discount_amount,
        discount_percentage: data.discount_percentage || 0,
        tax_percentage: data.tax_percentage || 0,
        tax_amount: data.tax_amount || 0,
        extra_charge: data.extra_charge || 0,
        final_amount: data.final_amount,
        payment_status: data.payment_status,
        notes: data.notes || "",
      });
    } catch (error) {
      console.error("Error loading existing billing:", error);
    }
  };

  const calculateAmounts = () => {
    const baseAmount = formData.total_amount + formData.extra_charge;
    let discountAmount = 0;

    if (discountType === "percentage") {
      discountAmount = (baseAmount * formData.discount_percentage) / 100;
    } else {
      discountAmount = formData.discount_amount;
    }

    const subtotal = baseAmount - discountAmount;
    const taxAmount = (subtotal * formData.tax_percentage) / 100;
    const final = subtotal + taxAmount;
    const totalPaid = formData.advance_amount + formData.paid_amount;

    let status = "unpaid";
    if (totalPaid >= final && final > 0) {
      status = "paid";
    } else if (totalPaid > 0) {
      status = "partial";
    }

    setFormData((prev) => ({
      ...prev,
      discount_amount: Math.max(0, discountAmount),
      tax_amount: Math.max(0, taxAmount),
      final_amount: Math.max(0, final),
      payment_status: status,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isUpdate) {
        const { error } = await supabase
          .from("property_billing")
          .update(formData)
          .eq("booking_id", bookingId);

        if (error) throw error;
        toast.success("Payment updated successfully");
      } else {
        const { error } = await supabase.from("property_billing").insert({
          booking_id: bookingId,
          ...formData,
        });

        if (error) throw error;
        toast.success("Billing created successfully");
      }

      onBillingCreated();
      onClose();
      resetForm();
    } catch (error) {
      console.error("Error saving billing:", error);
      toast.error("Failed to save billing");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      total_amount: 0,
      advance_amount: 0,
      paid_amount: 0,
      discount_amount: 0,
      discount_percentage: 0,
      tax_percentage: 0,
      tax_amount: 0,
      extra_charge: 0,
      final_amount: 0,
      payment_status: "unpaid",
      notes: "",
    });
    setDiscountType("amount");
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="text-center pb-4">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Receipt className="h-8 w-8 text-emerald-600" />
            <DialogTitle className="text-2xl font-bold text-gray-800">
              {isUpdate ? "Update Payment" : "Create Invoice"}
            </DialogTitle>
          </div>
          <div className="bg-emerald-50 rounded-lg p-3">
            <p className="text-lg font-semibold text-emerald-800">
              {customerName}
            </p>
            <p className="text-sm text-emerald-600">{propertyName}</p>
            <Badge variant="secondary" className="mt-1">
              Invoice Date: {formatDateToIndian(new Date())}
            </Badge>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Billing Details Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Calculator className="h-5 w-5 text-blue-600" />
                Billing Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label
                    htmlFor="total_amount"
                    className="flex items-center gap-1 text-sm font-medium"
                  >
                    <IndianRupee className="h-4 w-4" />
                    Total Amount
                  </Label>
                  <Input
                    id="total_amount"
                    type="text"
                    value={formData.total_amount || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        total_amount: parseFloat(e.target.value) || 0,
                      }))
                    }
                    placeholder="0.00"
                    className="text-lg font-semibold"
                    required
                  />
                </div>

                <div>
                  <Label
                    htmlFor="advance_amount"
                    className="flex items-center gap-1 text-sm font-medium"
                  >
                    <CreditCard className="h-4 w-4" />
                    Advance Paid
                  </Label>
                  <Input
                    id="advance_amount"
                    type="text"
                    value={formData.advance_amount || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        advance_amount: parseFloat(e.target.value) || 0,
                      }))
                    }
                    placeholder="0.00"
                    className="text-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <Label
                    htmlFor="extra_charge"
                    className="text-sm font-medium text-purple-700"
                  >
                    Extra Charge
                  </Label>
                  <Input
                    id="extra_charge"
                    type="text"
                    value={formData.extra_charge || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        extra_charge: parseFloat(e.target.value) || 0,
                      }))
                    }
                    placeholder="0.00"
                    className="text-lg border-purple-200 focus:border-purple-400"
                  />
                </div>

                <div>
                  <Label
                    htmlFor="paid_amount"
                    className="text-sm font-medium text-blue-700"
                  >
                    Amount Paid
                  </Label>
                  <Input
                    id="paid_amount"
                    type="text"
                    value={formData.paid_amount || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        paid_amount: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="text-lg border-blue-200 focus:border-blue-400"
                    placeholder="Enter paid amount"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Label className="text-sm font-medium text-green-700">
                      Discount
                    </Label>
                    <select
                      value={discountType}
                      onChange={(e) =>
                        setDiscountType(
                          e.target.value as "percentage" | "amount"
                        )
                      }
                      className="text-xs px-2 py-1 rounded border border-green-300"
                    >
                      <option value="amount">Amount</option>
                      <option value="percentage">%</option>
                    </select>
                  </div>
                  <Input
                    type="text"
                    value={
                      discountType === "percentage"
                        ? formData.discount_percentage || ""
                        : formData.discount_amount || ""
                    }
                    onChange={(e) => {
                      const value = parseFloat(e.target.value) || 0;
                      if (discountType === "percentage") {
                        setFormData((prev) => ({
                          ...prev,
                          discount_percentage: value,
                        }));
                      } else {
                        setFormData((prev) => ({
                          ...prev,
                          discount_amount: value,
                        }));
                      }
                    }}
                    placeholder={discountType === "percentage" ? "0" : "0.00"}
                    className="text-lg border-green-200 focus:border-green-400"
                  />
                </div>

                <div>
                  <Label
                    htmlFor="tax_percentage"
                    className="text-sm font-medium text-orange-700"
                  >
                    Tax (%)
                  </Label>
                  <Input
                    id="tax_percentage"
                    type="text"
                    value={formData.tax_percentage || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        tax_percentage: parseFloat(e.target.value) || 0,
                      }))
                    }
                    placeholder="0"
                    className="text-lg border-orange-200 focus:border-orange-400"
                    max="100"
                  />
                </div>
              </div>

              <Separator />

              {/* Auto Calculation Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-blue-50 rounded-lg p-3 text-center">
                  <Label className="text-sm font-medium text-blue-700">
                    Final Amount
                  </Label>
                  <div className="flex items-center justify-center gap-1 mt-1">
                    <IndianRupee className="h-4 w-4 text-blue-600" />
                    <span className="text-xl font-bold text-blue-600">
                      {formData.final_amount.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="bg-yellow-50 rounded-lg p-3 text-center">
                  <Label className="text-sm font-medium text-yellow-700">
                    Balance Due
                  </Label>
                  <div className="flex items-center justify-center gap-1 mt-1">
                    <IndianRupee className="h-4 w-4 text-yellow-600" />
                    <span className="text-xl font-bold text-yellow-600">
                      {Math.max(
                        0,
                        formData.final_amount -
                          formData.advance_amount -
                          formData.paid_amount
                      ).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div
                  className={`rounded-lg p-3 text-center ${
                    formData.payment_status === "paid"
                      ? "bg-green-50"
                      : formData.payment_status === "partial"
                      ? "bg-yellow-50"
                      : "bg-red-50"
                  }`}
                >
                  <Label
                    className={`text-sm font-medium ${
                      formData.payment_status === "paid"
                        ? "text-green-700"
                        : formData.payment_status === "partial"
                        ? "text-yellow-700"
                        : "text-red-700"
                    }`}
                  >
                    Auto Status
                  </Label>
                  <div className="mt-1">
                    <span
                      className={`text-sm font-bold capitalize ${
                        formData.payment_status === "paid"
                          ? "text-green-600"
                          : formData.payment_status === "partial"
                          ? "text-yellow-600"
                          : "text-red-600"
                      }`}
                    >
                      {formData.payment_status.replace("_", " ")}
                    </span>
                  </div>
                </div>
              </div>

              {/* Calculation Breakdown */}
              <div className="bg-gray-50 rounded-lg p-3">
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  Calculation Breakdown
                </Label>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span>Total Amount:</span>
                    <span>₹{formData.total_amount.toLocaleString()}</span>
                  </div>
                  {formData.discount_amount > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span>Less: Discount:</span>
                      <span>-₹{formData.discount_amount.toLocaleString()}</span>
                    </div>
                  )}
                  {formData.extra_charge > 0 && (
                    <div className="flex justify-between text-purple-600">
                      <span>Add: Extra Charge:</span>
                      <span>+₹{formData.extra_charge.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t pt-1">
                    <span>Subtotal:</span>
                    <span>
                      ₹
                      {(
                        formData.total_amount -
                        formData.discount_amount +
                        formData.extra_charge
                      ).toLocaleString()}
                    </span>
                  </div>
                  {formData.tax_percentage > 0 && (
                    <div className="flex justify-between text-orange-600">
                      <span>Tax ({formData.tax_percentage}%):</span>
                      <span>+₹{formData.tax_amount.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold border-t pt-1">
                    <span>Final Amount:</span>
                    <span>₹{formData.final_amount.toLocaleString()}</span>
                  </div>
                  {formData.advance_amount > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span>Advance Paid:</span>
                      <span>₹{formData.advance_amount.toLocaleString()}</span>
                    </div>
                  )}
                  {formData.paid_amount > 0 && (
                    <div className="flex justify-between text-blue-600">
                      <span>Additional Paid:</span>
                      <span>₹{formData.paid_amount.toLocaleString()}</span>
                    </div>
                  )}
                  {(formData.advance_amount > 0 ||
                    formData.paid_amount > 0) && (
                    <div className="flex justify-between text-purple-600 font-medium">
                      <span>Total Paid:</span>
                      <span>
                        ₹
                        {(
                          formData.advance_amount + formData.paid_amount
                        ).toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-lg border-t pt-1">
                    <span>Balance Due:</span>
                    <span
                      className={
                        Math.max(
                          0,
                          formData.final_amount -
                            formData.advance_amount -
                            formData.paid_amount
                        ) === 0
                          ? "text-green-600"
                          : "text-red-600"
                      }
                    >
                      ₹
                      {Math.max(
                        0,
                        formData.final_amount -
                          formData.advance_amount -
                          formData.paid_amount
                      ).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Payment Status Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <CreditCard className="h-5 w-5 text-purple-600" />
                Payment Status
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Select
                value={formData.payment_status}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, payment_status: value }))
                }
              >
                <SelectTrigger className="text-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unpaid">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-red-500"></div>
                      Unpaid
                    </div>
                  </SelectItem>
                  <SelectItem value="partial">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                      Partial Payment
                    </div>
                  </SelectItem>
                  <SelectItem value="paid">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-green-500"></div>
                      Fully Paid
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {/* Notes Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <FileText className="h-5 w-5 text-gray-600" />
                Additional Notes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                id="notes"
                value={formData.notes}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Add any special instructions, terms, or notes for this invoice..."
                className="min-h-[80px] text-base"
              />
            </CardContent>
          </Card>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="flex-1 h-12"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="flex-1 h-12 bg-emerald-600 hover:bg-emerald-700 text-lg font-semibold"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Creating Invoice...
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Receipt className="h-5 w-5" />
                  {isUpdate ? "Update Payment" : "Create Invoice"}
                </div>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default BillingModal;
