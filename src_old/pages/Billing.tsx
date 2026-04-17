import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Receipt, Search, Download, Calendar, User, Home } from "lucide-react";
import jsPDF from "jspdf";
import PaymentModal from "@/components/PaymentModal";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateTimeToIndian, formatDateToIndian } from "@/utils/dateFormat";

interface BillingRecord {
  id: string;
  booking_id: string;
  total_amount: number;
  advance_amount: number;
  paid_amount: number;
  discount_amount: number;
  final_amount: number;
  payment_status: string;
  notes?: string;
  created_at: string;
  property_bookings: {
    customer_name: string;
    customer_email?: string;
    customer_contact?: string;
    property_name: string;
    check_in_date: string;
    check_out_date?: string;
  };
}

const Billing = () => {
  const [billings, setBillings] = useState<BillingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const [paymentModal, setPaymentModal] = useState<{
    isOpen: boolean;
    billing: any;
  }>({ isOpen: false, billing: null });
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  useEffect(() => {
    fetchBillings();
    fetchCompanyConfig();
  }, []);

  const fetchBillings = async () => {
    try {
      const { data, error } = await supabase
        .from("property_billing")
        .select(
          `
          *,
          property_bookings (
            customer_name,
            customer_email,
            customer_contact,
            property_name,
            check_in_date,
            check_out_date
          )
        `
        )
        .order("created_at", { ascending: false });

      if (error) throw error;
      setBillings(data || []);
    } catch (error) {
      console.error("Error fetching billings:", error);
    } finally {
      setLoading(false);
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case "paid":
        return "bg-green-100 text-green-800";
      case "partial":
        return "bg-yellow-100 text-yellow-800";
      case "unpaid":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const generatePDF = async (billing: BillingRecord) => {
    const doc = new jsPDF();
    const booking = billing.property_bookings;
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const balance = billing.final_amount - billing.paid_amount;

    // Company Header Background
    doc.setFillColor(129, 146, 141);
    doc.rect(0, 0, pageWidth, 50, "F");

    // Add Company Logo if available
    if (companyConfig.company_logo) {
      try {
        const img = new Image();
        img.crossOrigin = "anonymous";
        await new Promise((resolve) => {
          img.onload = () => {
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
            canvas.width = img.width;
            canvas.height = img.height;
            ctx?.drawImage(img, 0, 0);
            const dataURL = canvas.toDataURL("image/jpeg", 0.8);
            doc.addImage(dataURL, "JPEG", 20, 10, 30, 30);
            resolve(true);
          };
          img.onerror = () => resolve(false);
          img.src = companyConfig.company_logo;
        });
      } catch (error) {
        console.log("Logo loading failed:", error);
      }
    }

    // Company Name (next to logo)
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    doc.text(companyConfig.company_name || "MEADOW DE JALSA", 60, 25);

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
    const detailsText = doc.splitTextToSize(companyDetails, pageWidth - 70);
    doc.text(detailsText, 60, 32);

    // Invoice Info Box (below header)
    doc.setFillColor(245, 245, 245);
    doc.rect(pageWidth - 80, 55, 70, 25, "F");
    doc.setDrawColor(129, 146, 141);
    doc.setLineWidth(0.5);
    doc.rect(pageWidth - 80, 55, 70, 25);

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Invoice #: ${billing.id.slice(0, 8).toUpperCase()}`,
      pageWidth - 75,
      62
    );
    doc.text(
      `Date: ${formatDateToIndian(billing.created_at)}`,
      pageWidth - 75,
      68
    );
    doc.text(
      `Status: ${billing.payment_status.toUpperCase()}`,
      pageWidth - 75,
      74
    );

    // Customer Details Section
    doc.setFillColor(248, 250, 252);
    doc.rect(20, 90, pageWidth - 40, 30, "F");
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.5);
    doc.rect(20, 90, pageWidth - 40, 30);

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text("BILL TO:", 25, 102);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(booking.customer_name, 25, 110);
    if (booking.customer_email) doc.text(booking.customer_email, 25, 116);

    // Property Details (right side)
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("PROPERTY:", pageWidth / 2 + 10, 102);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const propertyText = doc.splitTextToSize(
      booking.property_name,
      pageWidth / 2 - 30
    );
    doc.text(propertyText, pageWidth / 2 + 10, 110);
    if (booking.customer_contact)
      doc.text(`Phone: ${booking.customer_contact}`, pageWidth / 2 + 10, 116);

    // Billing Table Header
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

    // Property booking charge
    const descText = doc.splitTextToSize(
      `${booking.property_name} - Accommodation`,
      pageWidth - 100
    );
    doc.text(descText, 25, currentY);
    doc.text(
      `Rs. ${billing.total_amount.toLocaleString()}`,
      pageWidth - 50,
      currentY,
      { align: "right" }
    );
    currentY += 12;

    if (billing.discount_amount > 0) {
      doc.setTextColor(0, 150, 0);
      doc.text("Discount Applied", 25, currentY);
      doc.text(
        `Rs. ${billing.discount_amount.toLocaleString()}`,
        pageWidth - 50,
        currentY,
        { align: "right" }
      );
      currentY += 12;
    }

    // Subtotal line
    doc.setDrawColor(200, 200, 200);
    doc.line(20, currentY, pageWidth - 20, currentY);
    currentY += 8;

    // Final Amount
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

    // Payment Summary Box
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
      `Advance Paid: Rs. ${billing.advance_amount.toLocaleString()}`,
      25,
      currentY + 18
    );
    doc.text(
      `Total Paid: Rs. ${billing.paid_amount.toLocaleString()}`,
      25,
      currentY + 25
    );

    // Balance Due (right side)
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    if (balance > 0) {
      doc.setTextColor(220, 38, 38);
      doc.text(`BALANCE DUE:`, pageWidth - 80, currentY + 18);
      doc.text(
        `Rs. ${balance.toLocaleString()}`,
        pageWidth - 80,
        currentY + 26
      );
    } else {
      doc.setTextColor(34, 197, 94);
      doc.text("FULLY PAID", pageWidth - 60, currentY + 22);
    }
    currentY += 40;

    // Notes Section
    if (billing.notes && currentY < pageHeight - 60) {
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.text("NOTES:", 25, currentY + 5);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      const notesText = doc.splitTextToSize(billing.notes, pageWidth - 50);
      doc.text(notesText, 25, currentY + 12);
      currentY += 20;
    }

    // Footer
    const footerY = pageHeight - 25;
    doc.setDrawColor(129, 146, 141);
    doc.setLineWidth(0.5);
    doc.line(20, footerY - 5, pageWidth - 20, footerY - 5);

    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text("Thank you for choosing our services!", 25, footerY + 5);
    doc.text(
      `Generated on ${formatDateToIndian(new Date())}`,
      pageWidth - 60,
      footerY + 5,
      { align: "right" }
    );

    // Open PDF in new window
    const pdfBlob = doc.output("blob");
    const pdfUrl = URL.createObjectURL(pdfBlob);
    window.open(pdfUrl, "_blank");
  };

  const filteredBillings = billings.filter((billing) => {
    const matchesSearch =
      billing.property_bookings.customer_name
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      billing.property_bookings.property_name
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
    const matchesFilter =
      filterStatus === "all" || billing.payment_status === filterStatus;

    return matchesSearch && matchesFilter;
  });

  if (loading || permissionsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading billings...</div>
      </div>
    );
  }

  return (
    <PermissionGuard module="billing_management" action="view">
      <div className="container mx-auto p-6 max-w-7xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Billing Management
            </h1>
            <p className="text-gray-600 mt-1">
              Manage property billing and invoices
            </p>
          </div>
          <Badge variant="secondary" className="text-sm">
            <Receipt className="w-4 h-4 mr-1" />
            {filteredBillings.length} billings
          </Badge>
        </div>

        {/* Search and Filter */}
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
            <Input
              type="text"
              placeholder="Search by customer name or property..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          >
            <option value="all">All Status</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
          </select>
        </div>

        {/* Billings Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredBillings.map((billing) => (
            <Card
              key={billing.id}
              className="hover:shadow-lg transition-shadow"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-lg">
                      {billing.property_bookings.customer_name}
                    </CardTitle>
                    <p className="text-sm text-gray-600 flex items-center gap-1 mt-1">
                      <Calendar className="w-3 h-3" />
                      {formatDateToIndian(billing.created_at)}
                    </p>
                  </div>
                  <Badge
                    className={`${getStatusColor(
                      billing.payment_status
                    )} capitalize`}
                  >
                    {billing.payment_status}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Property Information */}
                <div className="bg-emerald-50 rounded p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <Home className="w-4 h-4 text-emerald-600" />
                    <span className="font-medium text-emerald-900">
                      {billing.property_bookings.property_name}
                    </span>
                  </div>
                  <div className="text-sm text-emerald-700">
                    Check-in:{" "}
                    {formatDateToIndian(
                      billing.property_bookings.check_in_date
                    )}
                  </div>
                </div>

                {/* Billing Summary */}
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Total Amount:</span>
                    <span className="font-medium">
                      ₹{billing.total_amount.toLocaleString()}
                    </span>
                  </div>
                  {billing.discount_amount > 0 && (
                    <div className="flex justify-between text-sm text-green-600">
                      <span>Discount:</span>
                      <span>-₹{billing.discount_amount.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-medium border-t pt-2">
                    <span>Final Amount:</span>
                    <span>₹{billing.final_amount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Paid Amount:</span>
                    <span className="text-green-600">
                      ₹{billing.paid_amount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Balance:</span>
                    <span className="text-red-600">
                      ₹
                      {Math.max(
                        0,
                        billing.final_amount -
                          billing.advance_amount -
                          billing.paid_amount
                      ).toLocaleString()}
                    </span>
                  </div>
                </div>

                {billing.notes && (
                  <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded">
                    <strong>Notes:</strong> {billing.notes}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="space-y-2">
                  {billing.payment_status !== "paid" &&
                    Math.max(
                      0,
                      billing.final_amount -
                        billing.advance_amount -
                        billing.paid_amount
                    ) > 0 &&
                    hasPermission("billing_management", "edit") && (
                      <Button
                        size="sm"
                        className="w-full bg-yellow-600 hover:bg-yellow-700"
                        onClick={() =>
                          setPaymentModal({ isOpen: true, billing })
                        }
                      >
                        <Receipt className="w-3 h-3 mr-1" />
                        Make Payment
                      </Button>
                    )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() => generatePDF(billing)}
                  >
                    <Download className="w-3 h-3 mr-1" />
                    Download PDF
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {filteredBillings.length === 0 && (
          <div className="text-center py-12">
            <Receipt className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No billings found
            </h3>
            <p className="text-gray-600">
              {searchTerm || filterStatus !== "all"
                ? "Try adjusting your search or filter criteria."
                : "Billing records will appear here when created."}
            </p>
          </div>
        )}

        <PaymentModal
          isOpen={paymentModal.isOpen}
          onClose={() => setPaymentModal({ isOpen: false, billing: null })}
          billing={paymentModal.billing}
          onPaymentUpdated={() => {
            fetchBillings();
            setPaymentModal({ isOpen: false, billing: null });
          }}
        />
      </div>
    </PermissionGuard>
  );
};

export default Billing;
