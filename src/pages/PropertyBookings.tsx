import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Calendar,
  Clock,
  User,
  Mail,
  Phone,
  MessageCircle,
  MapPin,
  Search,
  Plus,
  Home,
  X,
  Receipt,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Users,
  TrendingUp,
  UserCheck,
  UserX,
  Eye,
  Edit,
  Printer,
  Trash2,
  MoreHorizontal,
} from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import PaymentModal from "@/components/PaymentModal";
import EditBookingModal from "@/components/EditBookingModal";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import jsPDF from "jspdf";
import {
  DateFilter,
  DateRange,
  filterByDateRange,
} from "@/components/ui/date-filter";
import { formatDateToIndian } from "@/utils/dateFormat";

interface PropertyBooking {
  id: string;
  lead_id?: string;
  customer_id?: string;
  property_id?: string;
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

const PropertyBookings = () => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<PropertyBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(12);
  const [paymentModal, setPaymentModal] = useState<{
    isOpen: boolean;
    billing: any;
  }>({ isOpen: false, billing: null });
  const [editModal, setEditModal] = useState<{
    isOpen: boolean;
    booking: any;
  }>({ isOpen: false, booking: null });
  const [existingBillings, setExistingBillings] = useState<{
    [key: string]: any;
  }>({});
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const [dateFilter, setDateFilter] = useState("all");
  const [customDateRange, setCustomDateRange] = useState<DateRange>({
    from: "",
    to: "",
  });
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  useEffect(() => {
    fetchBookings();
    fetchExistingBillings();
    fetchCompanyConfig();
  }, []);

  const fetchBookings = async () => {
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
        .order("created_at", { ascending: false });

      if (error) throw error;
      setBookings(data || []);
    } catch (error) {
      console.error("Error fetching bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchExistingBillings = async () => {
    try {
      const { data, error } = await supabase.from("property_billing").select(`
          *,
          property_bookings (
            customer_name,
            customer_email,
            customer_contact,
            property_name,
            check_in_date,
            check_out_date
          )
        `);

      if (error) throw error;

      // Group billings by booking_id, but handle multiple billings per customer
      const billingMap: { [key: string]: any } = {};
      data?.forEach((billing) => {
        const bookingId = billing.booking_id;
        if (!billingMap[bookingId]) {
          billingMap[bookingId] = [];
        }
        billingMap[bookingId].push(billing);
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

  const generatePDF = async (
    booking: PropertyBooking,
    billing: any,
    mode: "print" | "download" = "download",
    includeGST: boolean = false
  ) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;

    // Fetch individual payments from booking_payments table
    let allPayments: any[] = [];
    try {
      const { data: paymentsData, error: paymentsError } = await supabase
        .from("booking_payments")
        .select("*")
        .eq("property_booking_id", booking.id)
        .order("payment_date", { ascending: true });

      if (!paymentsError && paymentsData) {
        allPayments = paymentsData;
      }
    } catch (err) {
      console.error("Error fetching payments:", err);
    }

    const checkOutFormatted = booking.check_out_date
      ? formatDateToIndian(booking.check_out_date)
      : "N/A";
    // Helper function to calculate property price and tax for TAX-INCLUSIVE amounts
    // The final_amount is tax-inclusive, so we extract the base price and tax from it
    const calculatePropertyPriceAndTax = (
      finalAmountInclusive: number,
      taxPercentage: number
    ) => {
      // For tax-inclusive calculation:
      // basePrice = finalAmountInclusive / (1 + taxRate)
      // taxAmount = finalAmountInclusive - basePrice
      const taxDivisor = 1 + (taxPercentage / 100);
      const propertyPrice = taxPercentage > 0 ? finalAmountInclusive / taxDivisor : finalAmountInclusive;
      const taxTotal = finalAmountInclusive - propertyPrice;
      // CGST and SGST are equal halves
      const cgst = taxTotal / 2;
      const sgst = taxTotal / 2;

      return {
        propertyPrice: Math.round(propertyPrice * 100) / 100, // Round to 2 decimals
        taxTotal: Math.round(taxTotal * 100) / 100,
        cgst: Math.round(cgst * 100) / 100,
        sgst: Math.round(sgst * 100) / 100,
      };
    };

    // Add background image only for download mode
    if (mode === "download") {
      try {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = "/JalsaInn.jpeg";
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
        });
        doc.addImage(
          img,
          "JPEG",
          0,
          0,
          pageWidth,
          pageHeight,
          undefined,
          "FAST"
        );
      } catch (error) {
        console.warn("Could not load background image:", error);
      }
    }

    // Use customerData or fall back to booking guest details
    const customerName = booking.customers?.name || booking.customer_name;
    const customerEmail = booking.customers?.email || booking.customer_email;
    const customerPhone =
      booking.customers?.contact || booking.customer_contact;
    const customerCompany = booking.customers?.company_name || null;
    // Only show GST number if includeGST parameter is true
    const customerGST = includeGST ? booking.customers?.gst_no || null : null;

    // BILL TO section at top left
    const leftBoxX = 20;
    const rightBoxX = pageWidth - 100;

    // BILL TO section (left) - no box, clean text only
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("BILL TO:", leftBoxX + 5, 50);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    let leftY = 58;

    // Add date details
    doc.text(
      `Date:  ${checkOutFormatted}`,
      leftBoxX + 5,
      leftY
    );
    leftY += 5; // Extra gap before name

    // Add customer details
    doc.text(customerName, leftBoxX + 5, leftY);
    leftY += 5;
    if (customerEmail) {
      doc.text(customerEmail, leftBoxX + 5, leftY);
      leftY += 5;
    }
    if (customerPhone) {
      doc.text(`Phone: ${customerPhone}`, leftBoxX + 5, leftY);
      leftY += 5;
    }
    if (customerCompany) {
      doc.text(`${customerCompany}`, leftBoxX + 5, leftY);
      leftY += 5;
    }
    if (customerGST) {
      doc.text(`GST: ${customerGST}`, leftBoxX + 5, leftY);
    }

    // Invoice # and company details (right) - no box, clean text only
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    let rightY = 50;

    // Add invoice number and status
    doc.text(
      `Invoice #: ${billing.invoice_number || billing.id.slice(0, 8).toUpperCase()
      }`,
      rightBoxX,
      rightY
    );
    rightY += 6;
    doc.text(
      `Status: ${billing.payment_status.toUpperCase()}`,
      rightBoxX,
      rightY
    );
    rightY += 6;

    // Initialize currentY with spacing after invoice/bank details sections
    // Multi-line customer info can end around Y=85+, so we start property details lower
    let currentY = 80;

    let propertyText = "";
    const checkInFormatted = formatDateToIndian(booking.check_in_date);

    // Use snapshotted GST from billing record
    const masterGst = billing.company_gst_number || null;
    const companyGstDisplay = masterGst ? `GST: ${masterGst}` : "";

    // Fetch master property name AND bank details
    let masterPropertyName: string | null = null;
    let masterBankDetails: {
      bank_name?: string;
      bank_account_holder_name?: string;
      bank_account_number?: string;
      bank_ifsc_code?: string;
      bank_branch?: string;
    } = {};
    try {
      if (booking.property_id) {
        const { data: masterData } = await supabase
          .from("properties_admin")
          .select("master_properties(name)")
          .eq("id", booking.property_id)
          .single();
          
        if (masterData?.master_properties?.name) {
          masterPropertyName = masterData.master_properties.name;
        }
      }
    } catch (error) {
      console.error("Error fetching master property details:", error);
    }

    // Use snapshotted bank details from billing record (same pattern as company_gst_number)
    masterBankDetails = {
      bank_name: billing.bank_name || undefined,
      bank_account_holder_name: billing.bank_account_holder_name || undefined,
      bank_account_number: billing.bank_account_number || undefined,
      bank_ifsc_code: billing.bank_ifsc_code || undefined,
      bank_branch: billing.bank_branch || undefined,
    };

    // Add company details if available
    if (masterPropertyName || companyGstDisplay) {
      if (masterPropertyName) {
        doc.text(`${masterPropertyName}`, rightBoxX, rightY);
        rightY += 7;
      }

      if (companyGstDisplay) {
        doc.text(companyGstDisplay, rightBoxX, rightY);
      }
    }

    propertyText = `${booking.property_name}\nStay Period: ${checkInFormatted} - ${checkOutFormatted}`;

    // Layout constants
    const boxStartX = 20;
    const boxStartY = currentY;
    const boxEndX = pageWidth - 20;
    const boxWidth = boxEndX - boxStartX;
    const topPadding = 8;
    const bottomPadding = 8;
    const headerToContentGap = 6;
    const lineHeight = 7;
    const leftColumnX = 25;
    const rightColumnX = boxStartX + boxWidth / 2 + 5;
    // Calculate column width: from column start to middle point minus gap
    // Each column gets approximately half the box width minus margins and gap
    const columnWidth = pageWidth - leftColumnX - 30;

    // Header position (fixed relative to box top)
    const headerY = boxStartY + topPadding + 4;

    // Split text to fit within column width
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const propertyTextLines = doc.splitTextToSize(propertyText, columnWidth);
    const customerGSTLines = customerGST
      ? doc.splitTextToSize(`GST: ${customerGST}`, columnWidth)
      : [];

    // Calculate required height
    // Count content lines for each side
    const leftContentLines = Math.max(
      propertyTextLines.length + (customerPhone ? 1 : 0),
      1
    );
    const rightContentLines = 0; // Right column is now empty
    const maxContentLines = Math.max(leftContentLines, rightContentLines);

    // Calculate box height
    // From box top to header: topPadding + small gap = 8 + 4 = 12
    // Header to content start: headerToContentGap = 6
    // Content area: maxContentLines * lineHeight
    // Bottom padding: bottomPadding = 8
    const spaceAboveHeader = 4; // Space from box top to header
    const contentHeight = maxContentLines * lineHeight;
    const boxHeight =
      topPadding +
      spaceAboveHeader +
      headerToContentGap +
      contentHeight +
      bottomPadding;

    // No box - clean whitespace layout only

    // Property details section (left side)
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("PROPERTY DETAILS:", leftColumnX, headerY);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    let contentY = headerY + headerToContentGap;

    // Left column content - property details only
    propertyTextLines.forEach((line: string) => {
      doc.text(line, leftColumnX, contentY);
      contentY += lineHeight;
    });
    if (customerPhone) {
      doc.text(`Phone: ${customerPhone}`, leftColumnX, contentY);
    }

    // Right column is now empty or can be used for additional info if needed

    // Calculate table start position dynamically based on box height
    const tableY = boxStartY + boxHeight - 7;

    // Helper function to draw minimal table header
    const drawTableHeader = (yPos: number) => {
      // Draw thin line only
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.5);
      doc.line(boxStartX, yPos + 10, pageWidth - 20, yPos + 10);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.text("DESCRIPTION", 25, yPos + 8);
      doc.text("AMOUNT", pageWidth - 40, yPos + 8);
    };

    drawTableHeader(tableY);

    currentY = tableY + 20;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");

    // Property accommodation - Calculate price using TAX-INCLUSIVE logic
    // final_amount is the tax-inclusive amount after discount
    const finalAmountInclusive = Number(billing.final_amount) || Number(billing.total_amount) || Number(booking.rate) || 0;
    const taxPercentage = Number(billing.tax_percentage) || 0;
    const { propertyPrice, cgst, sgst, taxTotal } = calculatePropertyPriceAndTax(
      finalAmountInclusive,
      taxPercentage
    );

    doc.text(`${booking.property_name} - Accommodation`, 25, currentY);
    doc.text(
      `Rs. ${propertyPrice.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      pageWidth - 50,
      currentY,
      { align: "right" }
    );
    currentY += 7;



    // Extra charges - try different field names
    const extraCharges =
      billing.extra_charges ||
      billing.extra_charge ||
      billing.additional_charges ||
      0;


    // Calculate gross amount (base price excluding tax)
    const grossAmount = propertyPrice;

    // Show gross amount at end of table
    currentY += 45;
    doc.setDrawColor(200, 200, 200);
    doc.line(20, currentY, pageWidth - 20, currentY);
    currentY += 8;

    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("Gross Amount:", 25, currentY);
    doc.text(
      `Rs. ${grossAmount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      pageWidth - 40,
      currentY,
      { align: "center" }
    );
    currentY += 10;

    // Total amount is the final_amount (tax-inclusive)
    // Note: final_amount already includes discount deduction, so we don't subtract it again
    // Extra charges are already included in final_amount from CreateInvoice calculation
    let calculatedTotal = finalAmountInclusive;

    // Helper: convert number to Indian currency words (Rupees / Paise)
    const numberToWordsBelowThousand = (num: number): string => {
      const units = [
        "",
        "One",
        "Two",
        "Three",
        "Four",
        "Five",
        "Six",
        "Seven",
        "Eight",
        "Nine",
      ];
      const teens = [
        "Ten",
        "Eleven",
        "Twelve",
        "Thirteen",
        "Fourteen",
        "Fifteen",
        "Sixteen",
        "Seventeen",
        "Eighteen",
        "Nineteen",
      ];
      const tens = [
        "",
        "",
        "Twenty",
        "Thirty",
        "Forty",
        "Fifty",
        "Sixty",
        "Seventy",
        "Eighty",
        "Ninety",
      ];

      let words = "";
      const hundred = Math.floor(num / 100);
      const remainder = num % 100;

      if (hundred > 0) {
        words += `${units[hundred]} Hundred`;
        if (remainder > 0) {
          words += " ";
        }
      }

      if (remainder > 0) {
        if (remainder < 10) {
          words += units[remainder];
        } else if (remainder < 20) {
          words += teens[remainder - 10];
        } else {
          const ten = Math.floor(remainder / 10);
          const unit = remainder % 10;
          words += tens[ten];
          if (unit > 0) {
            words += ` ${units[unit]}`;
          }
        }
      }

      return words;
    };

    const numberToIndianWords = (num: number): string => {
      if (num === 0) return "Zero";

      const scales = ["", "Thousand", "Lakh", "Crore"];
      const parts: string[] = [];
      let scaleIndex = 0;
      let n = Math.floor(num);

      while (n > 0 && scaleIndex < scales.length) {
        let chunk: number;
        if (scaleIndex === 0) {
          // Last 3 digits
          chunk = n % 1000;
          n = Math.floor(n / 1000);
        } else {
          // Next 2-digit groups
          chunk = n % 100;
          n = Math.floor(n / 100);
        }

        if (chunk > 0) {
          let chunkWords = numberToWordsBelowThousand(chunk);
          const scale = scales[scaleIndex];
          if (scale) {
            chunkWords += ` ${scale}`;
          }
          parts.unshift(chunkWords);
        }

        scaleIndex += 1;
      }

      return parts.join(" ").trim();
    };

    const amountToIndianCurrencyWords = (amount: number): string => {
      const rupees = Math.floor(amount);
      const paise = Math.round((amount - rupees) * 100);

      let result = "";
      if (rupees > 0) {
        result += `${numberToIndianWords(rupees)} Rupees`;
      }
      if (paise > 0) {
        const paiseWords = numberToIndianWords(paise);
        result += result ? ` and ${paiseWords} Paise` : `${paiseWords} Paise`;
      }

      return result || "Zero Rupees";
    };

    // Combined box: left (Bank Details + Payment Summary), right (Summary of Charges)
    currentY += 5;
    const boxX = 25;
    const summaryBoxWidth = pageWidth - 50;
    const boxY = currentY;
    const colWidth = summaryBoxWidth / 2;
    const rightColX = boxX + colWidth;
    const rowHeight = 6;

    let leftBoxY = boxY;
    let rightBoxY = boxY;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);

    // Right column: Summary of Charges
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("Summary of Charges", rightColX + 2, rightBoxY + 5);
    rightBoxY += rowHeight + 1;
    doc.line(rightColX, rightBoxY, rightColX + colWidth, rightBoxY);

    // Gross Amount
    rightBoxY += rowHeight;
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.text("Gross Amt:", rightColX + 2, rightBoxY);
    doc.text(
      grossAmount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightBoxY,
      { align: "right" }
    );

    // Tot.Discount
    rightBoxY += rowHeight;
    doc.text("Tot.Discount:", rightColX + 2, rightBoxY);
    doc.text(
      (Number(billing.discount_amount) || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightBoxY,
      { align: "right" }
    );

    // CGST (always show)
    rightBoxY += rowHeight;
    const halfTaxPercentage = taxPercentage > 0 ? taxPercentage / 2 : 0;
    const cgstLabel = halfTaxPercentage > 0 ? `CGST (${halfTaxPercentage}%):` : "CGST:";
    doc.text(cgstLabel, rightColX + 2, rightBoxY);
    doc.text(
      (taxPercentage > 0 && finalAmountInclusive > 0 ? cgst : 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightBoxY,
      { align: "right" }
    );

    // SGST (always show)
    rightBoxY += rowHeight;
    const sgstLabel = halfTaxPercentage > 0 ? `SGST (${halfTaxPercentage}%):` : "SGST:";
    doc.text(sgstLabel, rightColX + 2, rightBoxY);
    doc.text(
      (taxPercentage > 0 && finalAmountInclusive > 0 ? sgst : 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightBoxY,
      { align: "right" }
    );

    // Add charges (always show)
    rightBoxY += rowHeight;
    doc.text("Add charges:", rightColX + 2, rightBoxY);
    doc.text(
      (Number(extraCharges) || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightBoxY,
      { align: "right" }
    );

    // Separator line before total
    rightBoxY += rowHeight;
    doc.line(rightColX, rightBoxY, rightColX + colWidth, rightBoxY);

    // Total Amt
    rightBoxY += rowHeight;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("Total Amt:", rightColX + 2, rightBoxY);
    doc.text(
      calculatedTotal.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightBoxY,
      { align: "right" }
    );

    // Amount in words (just below Total Amt, smaller font)
    const amountInWords = amountToIndianCurrencyWords(calculatedTotal);
    const amountInWordsText = `Amt in words: ${amountInWords} Only`;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    const wordsLines = doc.splitTextToSize(amountInWordsText, colWidth - 4);
    const wordsStartY = rightBoxY + rowHeight - 1;
    wordsLines.forEach((line, index) => {
      doc.text(line, rightColX + 2, wordsStartY + index * (rowHeight - 1));
    });

    // Keep a small margin below words, avoid big empty space
    const rightBottomY = wordsStartY + wordsLines.length * (rowHeight - 1) + 2;

    // Left column: Bank Details (top) + Payment Summary (below)
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("Bank Details", boxX + 2, leftBoxY + 5);
    leftBoxY += rowHeight + 1;
    doc.line(boxX, leftBoxY, boxX + colWidth, leftBoxY);

    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");

    if (
      masterBankDetails.bank_name ||
      masterBankDetails.bank_branch ||
      masterBankDetails.bank_account_number ||
      masterBankDetails.bank_ifsc_code
    ) {
      // Bank Name
      leftBoxY += rowHeight;
      const bankNameText = masterBankDetails.bank_name
        ? `Bank Name : ${masterBankDetails.bank_name}`
        : "Bank Name : -";
      doc.text(bankNameText, boxX + 2, leftBoxY);

      // Branch Name
      leftBoxY += rowHeight;
      const branchText = masterBankDetails.bank_branch
        ? `Branch Name : ${masterBankDetails.bank_branch}`
        : "Branch Name : -";
      doc.text(branchText, boxX + 2, leftBoxY);

      // Account No
      leftBoxY += rowHeight;
      const accountText = masterBankDetails.bank_account_number
        ? `A/c No : ${masterBankDetails.bank_account_number}`
        : "A/c No : -";
      doc.text(accountText, boxX + 2, leftBoxY);

      // IFSC Code
      leftBoxY += rowHeight;
      const ifscText = masterBankDetails.bank_ifsc_code
        ? `IFSC Code : ${masterBankDetails.bank_ifsc_code}`
        : "IFSC Code : -";
      doc.text(ifscText, boxX + 2, leftBoxY);
    } else {
      // No bank info
      leftBoxY += rowHeight;
      doc.text("Bank details not available", boxX + 2, leftBoxY);
    }

    // Small gap before Payment Summary section
    leftBoxY += rowHeight;
    doc.line(boxX, leftBoxY, boxX + colWidth, leftBoxY);

    // Payment Summary header
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    leftBoxY += rowHeight;
    doc.text("Payment Summary", boxX + 2, leftBoxY);
    // Bottom border for Payment Summary heading (like other headings)
    const paymentHeaderBottomY = leftBoxY + 2;
    doc.line(boxX, paymentHeaderBottomY, boxX + colWidth, paymentHeaderBottomY);

    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");

    // Calculate balance due (total amount - advance payment - paid amount)
    const calculatedBalance =
      calculatedTotal -
      (Number(billing.advance_amount) || 0) -
      (Number(billing.paid_amount) || 0);

    let paymentY = leftBoxY + rowHeight;

    // Aggregate payments by date and type for the summary
    const groupedPayments: any[] = [];
    allPayments.forEach((payment) => {
      const pDate = formatDateToIndian(payment.payment_date, {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
      });
      const type = payment.payment_type;
      const key = `${pDate}_${type}`;

      const existing = groupedPayments.find((p) => p.key === key);
      if (existing) {
        existing.amount += Number(payment.amount) || 0;
      } else {
        groupedPayments.push({
          key,
          pDate,
          type,
          amount: Number(payment.amount) || 0,
        });
      }
    });

    // Use aggregate payments if available
    if (groupedPayments.length > 0) {
      groupedPayments.forEach((payment) => {
        const label =
          payment.type === "advance"
            ? `(-) Advance Payment (${payment.pDate}):`
            : `(-) Paid Amount (${payment.pDate}):`;

        doc.text(label, boxX + 2, paymentY);
        doc.text(
          (Number(payment.amount) || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
          boxX + colWidth - 2,
          paymentY,
          { align: "right" }
        );
        paymentY += rowHeight;
      });
    } else {
      // Fallback for billings with no records in booking_payments
      // Advance Payment
      if (Number(billing.advance_amount) > 0) {
        const advanceDate = formatDateToIndian(booking.created_at, {
          day: "2-digit",
          month: "2-digit",
          year: "2-digit",
        });
        doc.text(`(-) Advance Payment (${advanceDate}):`, boxX + 2, paymentY);
        doc.text(
          (Number(billing.advance_amount) || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
          boxX + colWidth - 2,
          paymentY,
          { align: "right" }
        );
        paymentY += rowHeight;
      }

      // Paid Amount
      if (Number(billing.paid_amount) > 0) {
        const paidDate = formatDateToIndian(billing.created_at, {
          day: "2-digit",
          month: "2-digit",
          year: "2-digit",
        });
        doc.text(`(-) Paid Amount (${paidDate}):`, boxX + 2, paymentY);
        doc.text(
          (Number(billing.paid_amount) || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
          boxX + colWidth - 2,
          paymentY,
          { align: "right" }
        );
        paymentY += rowHeight;
      }
    }

    // Balance line
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    paymentY += rowHeight;
    if (calculatedBalance > 0) {
      doc.setTextColor(220, 38, 38);
      doc.text(`Balance Due:`, boxX + 2, paymentY);
      doc.text(
        calculatedBalance.toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
        boxX + colWidth - 2,
        paymentY,
        { align: "right" }
      );
    } else {
      doc.setTextColor(34, 197, 94);
      doc.text("Fully Paid", boxX + 2, paymentY);
    }

    // Reset text color for anything after this box
    doc.setTextColor(0, 0, 0);

    const leftBottomY = paymentY + rowHeight;

    // Draw outer borders for combined box (50-50 layout)
    const boxBottomY = Math.max(leftBottomY, rightBottomY);
    const rightEdgeX = boxX + summaryBoxWidth;

    // Top and bottom
    doc.line(boxX, boxY, rightEdgeX, boxY);
    doc.line(boxX, boxBottomY, rightEdgeX, boxBottomY);
    // Left, middle, right verticals
    doc.line(boxX, boxY, boxX, boxBottomY);
    doc.line(rightColX, boxY, rightColX, boxBottomY);
    doc.line(rightEdgeX, boxY, rightEdgeX, boxBottomY);

    // Move cursor below the combined box
    currentY = boxBottomY + 10;

    // Handle PDF based on mode
    const pdfBlob = doc.output("blob");
    const pdfUrl = URL.createObjectURL(pdfBlob);

    if (mode === "print") {
      // For print mode, open in new window without background image (user can manually print)
      window.open(pdfUrl, "_blank");
    } else {
      // For download mode, open in new window for viewing/downloading with background image
      window.open(pdfUrl, "_blank");
    }
  };

  const updateBookingStatus = async (bookingId: string, status: string) => {
    try {
      const { error } = await supabase
        .from("property_bookings")
        .update({ status })
        .eq("id", bookingId);

      if (error) throw error;
      fetchBookings();
    } catch (error) {
      console.error("Error updating booking status:", error);
    }
  };

  const deleteBooking = async (bookingId: string) => {
    if (
      !confirm(
        "Are you sure you want to delete this booking? This action cannot be undone."
      )
    ) {
      return;
    }

    try {
      // Delete from property_billing first (though CASCADE should handle this)
      await supabase
        .from("property_billing")
        .delete()
        .eq("booking_id", bookingId);

      // Delete the booking
      const { error } = await supabase
        .from("property_bookings")
        .delete()
        .eq("id", bookingId);

      if (error) throw error;
      fetchBookings();
      fetchExistingBillings();
    } catch (error) {
      console.error("Error deleting booking:", error);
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

  // Calculate statistics
  const today = new Date();
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const weekStart = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

  const stats = {
    total: bookings.length,
    booked: bookings.filter((booking) => booking.status === "booked").length,
    cancelled: bookings.filter((booking) => booking.status === "cancelled")
      .length,
    today: bookings.filter(
      (booking) => new Date(booking.created_at) >= todayStart
    ).length,
    thisWeek: bookings.filter(
      (booking) => new Date(booking.created_at) >= weekStart
    ).length,
  };

  const filteredBookings = filterByDateRange(
    bookings.filter((booking) => {
      const customerName =
        booking.customer_name || booking.customers?.name || "";
      const customerEmail =
        booking.customer_email || booking.customers?.email || "";
      const customerContact =
        booking.customer_contact || booking.customers?.contact || "";

      const matchesSearch =
        customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        booking.property_name
          .toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        customerEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
        customerContact.includes(searchTerm);

      let matchesFilter = true;
      if (filterStatus === "today") {
        matchesFilter = new Date(booking.created_at) >= todayStart;
      } else if (filterStatus === "week") {
        matchesFilter = new Date(booking.created_at) >= weekStart;
      } else if (filterStatus !== "all") {
        matchesFilter = booking.status === filterStatus;
      }

      return matchesSearch && matchesFilter;
    }),
    "created_at",
    dateFilter,
    customDateRange
  );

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

  return (
    <PermissionGuard module="property_booking" action="view">
      <div className="mx-auto space-y-6">
        {/* Elegant Page Header */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30">
          {/* Decorative gradients */}
          <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
          <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl" />

          <div className="relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex-1">
                <h1
                  className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Property <span className="text-[#81928d]">Bookings</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Manage property reservations and bookings
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Home className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">
                      {filteredBookings.length}
                    </span>
                    <span className="text-sm text-slate-300">bookings</span>
                  </div>
                </div>
                {hasPermission("property_booking", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => navigate("/create-booking")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-xl font-medium"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Booking
                    </Button>
                  </motion.div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 xl:gap-3">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Card
              className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${filterStatus === "all"
                ? "ring-2 ring-[#81928d] bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 shadow-lg shadow-[#81928d]/20"
                : "hover:ring-2 hover:ring-[#81928d]/30 hover:-translate-y-1"
                }`}
              onClick={() => handleStatClick("all")}
            >
              <CardContent className="p-3 xl:p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-600">Total</p>
                    <p
                      className="text-xl xl:text-2xl font-bold text-[#1e2a23]"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      {stats.total}
                    </p>
                  </div>
                  <div className="p-1.5 xl:p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl">
                    <Home className="h-4 h-4 xl:h-6 xl:w-6 text-[#81928d]" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <Card
              className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${filterStatus === "booked"
                ? "ring-2 ring-blue-500 bg-gradient-to-br from-blue-50 to-blue-100/50 shadow-lg shadow-blue-500/20"
                : "hover:ring-2 hover:ring-blue-300 hover:-translate-y-1"
                }`}
              onClick={() => handleStatClick("booked")}
            >
              <CardContent className="p-3 xl:p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-600">Booked</p>
                    <p
                      className="text-xl xl:text-2xl font-bold text-blue-700"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      {stats.booked}
                    </p>
                  </div>
                  <div className="p-1.5 xl:p-2 bg-gradient-to-br from-blue-500/20 to-blue-500/10 rounded-xl">
                    <Calendar className="h-4 w-4 xl:h-6 xl:w-6 text-blue-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <Card
              className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${filterStatus === "cancelled"
                ? "ring-2 ring-red-500 bg-gradient-to-br from-red-50 to-red-100/50 shadow-lg shadow-red-500/20"
                : "hover:ring-2 hover:ring-red-300 hover:-translate-y-1"
                }`}
              onClick={() => handleStatClick("cancelled")}
            >
              <CardContent className="p-3 xl:p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-600">
                      Cancelled
                    </p>
                    <p
                      className="text-xl xl:text-2xl font-bold text-red-700"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      {stats.cancelled}
                    </p>
                  </div>
                  <div className="p-1.5 xl:p-2 bg-gradient-to-br from-red-500/20 to-red-500/10 rounded-xl">
                    <X className="h-4 w-4 xl:h-6 xl:w-6 text-red-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <Card
              className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${filterStatus === "today"
                ? "ring-2 ring-purple-500 bg-gradient-to-br from-purple-50 to-purple-100/50 shadow-lg shadow-purple-500/20"
                : "hover:ring-2 hover:ring-purple-300 hover:-translate-y-1"
                }`}
              onClick={() => handleStatClick("today")}
            >
              <CardContent className="p-3 xl:p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-600">Today</p>
                    <p
                      className="text-xl xl:text-2xl font-bold text-purple-700"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      {stats.today}
                    </p>
                  </div>
                  <div className="p-1.5 xl:p-2 bg-gradient-to-br from-purple-500/20 to-purple-500/10 rounded-xl">
                    <Clock className="h-4 w-4 xl:h-6 xl:w-6 text-purple-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
          >
            <Card
              className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${filterStatus === "week"
                ? "ring-2 ring-indigo-500 bg-gradient-to-br from-indigo-50 to-indigo-100/50 shadow-lg shadow-indigo-500/20"
                : "hover:ring-2 hover:ring-indigo-300 hover:-translate-y-1"
                }`}
              onClick={() => handleStatClick("week")}
            >
              <CardContent className="p-3 xl:p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-600">
                      This Week
                    </p>
                    <p
                      className="text-xl xl:text-2xl font-bold text-indigo-700"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      {stats.thisWeek}
                    </p>
                  </div>
                  <div className="p-1.5 xl:p-2 bg-gradient-to-br from-indigo-500/20 to-indigo-500/10 rounded-xl">
                    <TrendingUp className="h-4 w-4 xl:h-6 xl:w-6 text-indigo-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 p-4 xl:p-5 shadow-sm ring-1 ring-[#81928d]/10">
          <div className="flex flex-col lg:flex-row gap-3 xl:gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search by customer name, property, or phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 h-10 xl:h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white text-sm"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2 xl:gap-3">
              <DateFilter
                value={dateFilter}
                onChange={setDateFilter}
                customRange={customDateRange}
                onCustomRangeChange={setCustomDateRange}
              />
              <div className="relative group">
                <div className="absolute inset-0 bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="relative appearance-none px-3 xl:px-4 py-2 xl:py-2.5 pr-8 xl:pr-10 rounded-xl border border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] text-xs xl:text-sm min-w-[120px] xl:min-w-[140px] bg-white/95 backdrop-blur-sm transition-all duration-300 cursor-pointer hover:border-[#81928d]/60 hover:shadow-lg hover:shadow-[#81928d]/10 hover:-translate-y-0.5 focus:bg-white focus:shadow-xl focus:shadow-[#81928d]/20"
                >
                  <option value="all" className="bg-white text-[#1e2a23] py-2">
                    All Status
                  </option>
                  <option
                    value="booked"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Booked
                  </option>
                  <option
                    value="cancelled"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Cancelled
                  </option>
                  <option
                    value="today"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Today
                  </option>
                  <option value="week" className="bg-white text-[#1e2a23] py-2">
                    This Week
                  </option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-2 xl:pr-3 pointer-events-none">
                  <motion.div
                    className="p-1 rounded-lg bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 ring-1 ring-[#81928d]/20"
                    whileHover={{ scale: 1.1 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ChevronDown className="w-3 h-3 xl:w-4 xl:h-4 text-[#81928d]" />
                  </motion.div>
                </div>
                {/* Decorative elements */}
                <div className="absolute -top-1 -right-1 w-2 h-2 bg-gradient-to-br from-emerald-400 to-emerald-500 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-500 delay-100"></div>
                <div className="absolute -bottom-1 -left-1 w-1.5 h-1.5 bg-gradient-to-br from-amber-400 to-amber-500 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-500 delay-200"></div>
              </div>
            </div>
          </div>
        </div>

        {/* Bookings List */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
          {loading ? (
            <div className="p-8 text-center">
              <div className="animate-pulse">
                <div className="h-4 bg-gradient-to-r from-[#81928d]/20 to-[#81928d]/10 rounded-xl w-1/4 mx-auto mb-4"></div>
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 bg-gradient-to-r from-slate-100 to-slate-50 rounded-xl"
                    ></div>
                  ))}
                </div>
              </div>
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="p-12 text-center">
              <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                <Home className="h-12 w-12 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                No bookings found
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                {searchTerm || filterStatus !== "all"
                  ? "Try adjusting your search or filter criteria."
                  : "Property bookings will appear here when created."}
              </p>
            </div>
          ) : (
            <>
              {/* Table Header - Hidden on mobile */}
              <div className="hidden lg:block bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20">
                <div className="grid grid-cols-12 gap-2 xl:gap-4 p-3 xl:p-4 text-xs xl:text-sm font-semibold text-[#1e2a23]">
                  <div className="col-span-1">#</div>
                  <div className="col-span-2">Customer & Property</div>
                  <div className="col-span-2">Contact</div>
                  <div className="col-span-2">Booking Details</div>
                  <div className="col-span-2">Status</div>
                  <div className="col-span-3">Actions</div>
                </div>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-[#81928d]/10">
                {currentBookings.map((booking, index) => (
                  <motion.div
                    key={booking.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className={`p-4 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent transition-all duration-300 ${index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                      }`}
                  >
                    {/* Desktop View */}
                    <div className="hidden lg:grid lg:grid-cols-12 lg:gap-2 xl:gap-4 lg:items-center">
                      {/* Index Number */}
                      <div className="col-span-1">
                        <div className="flex items-center justify-center w-6 h-6 xl:w-8 xl:h-8 rounded-lg bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 ring-1 ring-[#81928d]/30">
                          <span className="text-xs xl:text-sm font-bold text-[#1e2a23]">
                            {startIndex + index + 1}
                          </span>
                        </div>
                      </div>

                      {/* Customer & Property */}
                      <div className="col-span-2">
                        <div className="font-semibold text-[#1e2a23] text-sm xl:text-base truncate">
                          {booking.customers?.name || booking.customer_name}
                        </div>
                        {booking.customers?.gst_no && (
                          <div className="text-xs text-blue-700 flex items-center gap-1 mt-1">
                            <Receipt className="w-3 h-3 text-blue-600" />
                            <span className="truncate">
                              GST: {booking.customers.gst_no}
                            </span>
                          </div>
                        )}
                        <div className="text-xs xl:text-sm text-emerald-700 flex items-center gap-1 mt-1">
                          <Home className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d]" />
                          <span className="truncate">
                            {booking.property_name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                          <Calendar className="w-3 h-3 text-[#81928d]" />
                          {formatDateToIndian(booking.created_at)}
                        </div>
                      </div>

                      {/* Contact */}
                      <div className="col-span-2">
                        <div className="space-y-1">
                          {(booking.customer_email ||
                            booking.customers?.email) && (
                              <div className="text-xs xl:text-sm flex items-center gap-1 xl:gap-2">
                                <Mail className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d] flex-shrink-0" />
                                <span className="truncate text-slate-700">
                                  {booking.customer_email ||
                                    booking.customers?.email}
                                </span>
                              </div>
                            )}
                          {(booking.customer_contact ||
                            booking.customers?.contact) && (
                              <div className="text-xs xl:text-sm flex items-center gap-1 xl:gap-2">
                                <Phone className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d] flex-shrink-0" />
                                <span className="truncate text-slate-700">
                                  {booking.customer_contact ||
                                    booking.customers?.contact}
                                </span>
                              </div>
                            )}
                          {(booking.customer_whatsapp ||
                            booking.customers?.whatsapp) && (
                              <div className="text-xs xl:text-sm flex items-center gap-1 xl:gap-2">
                                <MessageCircle className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d] flex-shrink-0" />
                                <span className="truncate text-slate-700">
                                  {booking.customer_whatsapp ||
                                    booking.customers?.whatsapp}
                                </span>
                              </div>
                            )}
                        </div>
                      </div>

                      {/* Booking Details */}
                      <div className="col-span-2">
                        <div className="text-xs xl:text-sm">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d]" />
                            <span className="text-slate-700">
                              {formatDateToIndian(booking.check_in_date)}
                            </span>
                          </div>
                          {booking.check_out_date && (
                            <div className="text-xs text-slate-600 mt-1">
                              to {formatDateToIndian(booking.check_out_date)}
                            </div>
                          )}
                          {booking.check_in_time && (
                            <div className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                              <Clock className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d]" />
                              <span>{booking.check_in_time}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Status & Rate */}
                      <div className="col-span-2">
                        <Badge
                          className={`${getStatusColor(
                            booking.status
                          )} capitalize text-xs mb-1 w-fit`}
                        >
                          {booking.status.replace("_", " ")}
                        </Badge>
                        {booking.rate > 0 && (
                          <div className="text-xs xl:text-sm font-semibold text-[#1e2a23]">
                            ₹{booking.rate.toLocaleString()}
                          </div>
                        )}
                        {/* {existingBillings[booking.id] && (
                          <Badge
                            variant="outline"
                            className="text-xs mt-1 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 border-[#81928d]/30 text-[#1e2a23] font-medium"
                          >
                            {Array.isArray(existingBillings[booking.id])
                              ? (() => {
                                  const billings = existingBillings[booking.id];
                                  const allFullyPaid = billings.every(
                                    (billing: any) => {
                                      const totalPaid =
                                        (billing.advance_amount || 0) +
                                        (billing.paid_amount || 0);
                                      return (
                                        totalPaid >= (billing.final_amount || 0)
                                      );
                                    }
                                  );
                                  const somePartiallyPaid = billings.some(
                                    (billing: any) => {
                                      const totalPaid =
                                        (billing.advance_amount || 0) +
                                        (billing.paid_amount || 0);
                                      return (
                                        totalPaid > 0 &&
                                        totalPaid < (billing.final_amount || 0)
                                      );
                                    }
                                  );
                                  return allFullyPaid
                                    ? "Paid"
                                    : somePartiallyPaid
                                    ? "Partial"
                                    : "Pending";
                                })()
                              : (() => {
                                  const billing = existingBillings[booking.id];
                                  const totalPaid =
                                    (billing.advance_amount || 0) +
                                    (billing.paid_amount || 0);
                                  const finalAmount = billing.final_amount || 0;
                                  return totalPaid >= finalAmount
                                    ? "Paid"
                                    : totalPaid > 0
                                    ? "Partial"
                                    : "Pending";
                                })()}
                          </Badge>
                        )} */}

                        {/* Multiple Billing Details */}
                        {existingBillings[booking.id] &&
                          Array.isArray(existingBillings[booking.id]) &&
                          existingBillings[booking.id].length > 1 && (
                            <div className="mt-2 p-2 bg-gray-50 rounded border text-xs">
                              <div className="font-medium text-gray-700 mb-1">
                                Billing Details:
                              </div>
                              {existingBillings[booking.id].map(
                                (billing: any, index: number) => (
                                  <div
                                    key={index}
                                    className="flex justify-between text-gray-600"
                                  >
                                    <span>
                                      {billing.property_bookings
                                        ?.property_name ||
                                        `Property ${index + 1}`}
                                    </span>
                                    <span className="font-medium">
                                      ₹
                                      {billing.final_amount?.toLocaleString() ||
                                        "0"}
                                    </span>
                                  </div>
                                )
                              )}
                            </div>
                          )}
                      </div>

                      {/* Actions */}
                      <div className="col-span-3">
                        <div className="flex gap-1 xl:gap-1.5">
                          {/* Primary Action Button */}
                          {hasPermission("property_booking", "edit") &&
                            (() => {
                              const billing = existingBillings[booking.id];
                              if (!billing) {
                                return (
                                  <Button
                                    size="sm"
                                    className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                    disabled={booking.status === "cancelled"}
                                    onClick={() =>
                                      navigate("/create-invoice", {
                                        state: { bookingId: booking.id },
                                      })
                                    }
                                  >
                                    <Receipt className="w-3 h-3 xl:w-3.5 xl:h-3.5 mr-1 xl:mr-1.5" />
                                    <span className="hidden xl:inline">
                                      Invoice
                                    </span>
                                  </Button>
                                );
                              }

                              // Handle array of billings (multiple properties)
                              if (Array.isArray(billing)) {
                                const allPaid = billing.every((b: any) => {
                                  const totalPaid =
                                    (b.advance_amount || 0) +
                                    (b.paid_amount || 0);
                                  return totalPaid >= (b.final_amount || 0);
                                });
                                const hasUnpaid = billing.some((b: any) => {
                                  const totalPaid =
                                    (b.advance_amount || 0) +
                                    (b.paid_amount || 0);
                                  return totalPaid < (b.final_amount || 0);
                                });

                                if (allPaid) {
                                  return (
                                    <Button
                                      size="sm"
                                      className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-lg font-medium"
                                      disabled
                                    >
                                      <span className="hidden xl:inline">
                                        Paid
                                      </span>
                                    </Button>
                                  );
                                } else if (hasUnpaid) {
                                  return (
                                    <Button
                                      size="sm"
                                      className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                      onClick={() =>
                                        setPaymentModal({
                                          isOpen: true,
                                          billing: billing[0],
                                        })
                                      }
                                    >
                                      <span className="hidden xl:inline">
                                        Payment
                                      </span>
                                    </Button>
                                  );
                                }
                                return null;
                              }

                              // Handle single billing
                              const totalPaid =
                                (billing.advance_amount || 0) +
                                (billing.paid_amount || 0);
                              const finalAmount = billing.final_amount || 0;
                              const balance = Math.max(
                                0,
                                finalAmount - totalPaid
                              );
                              if (balance === 0) {
                                return (
                                  <Button
                                    size="sm"
                                    className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-lg font-medium"
                                    disabled
                                  >
                                    <Receipt className="w-3 h-3 xl:w-3.5 xl:h-3.5 mr-1 xl:mr-1.5" />
                                    <span className="hidden xl:inline">
                                      Paid
                                    </span>
                                  </Button>
                                );
                              } else if (balance > 0) {
                                return (
                                  <Button
                                    size="sm"
                                    className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                    onClick={() =>
                                      setPaymentModal({
                                        isOpen: true,
                                        billing: billing,
                                      })
                                    }
                                  >
                                    <Receipt className="w-3 h-3 xl:w-3.5 xl:h-3.5 mr-1 xl:mr-1.5" />
                                    <span className="hidden xl:inline">
                                      Payment
                                    </span>
                                  </Button>
                                );
                              }
                              return null;
                            })()}

                          {/* Edit Button */}
                          {hasPermission("property_booking", "edit") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 border-[#81928d]/30 text-[#81928d] hover:bg-[#81928d]/10 transition-all duration-300 rounded-lg font-medium"
                              onClick={() =>
                                setEditModal({ isOpen: true, booking })
                              }
                            >
                              <Edit className="w-3 h-3 xl:w-3.5 xl:h-3.5" />
                            </Button>
                          )}

                          {/* View Button */}
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 border-[#81928d]/30 text-[#81928d] hover:bg-[#81928d]/10 transition-all duration-300 rounded-lg font-medium"
                            onClick={() =>
                              navigate(`/booking-view/${booking.id}`)
                            }
                          >
                            <Eye className="w-3 h-3 xl:w-3.5 xl:h-3.5" />
                          </Button>

                          {/* Download Dropdown */}
                          {existingBillings[booking.id] && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs px-1.5 xl:px-2.5 py-1 h-7 xl:h-8 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                                >
                                  <Download className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d]" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem
                                  onClick={() => {
                                    const billing =
                                      existingBillings[booking.id];
                                    const billingToUse = Array.isArray(billing)
                                      ? billing[0]
                                      : billing;
                                    // Automatically include GST if customer has GST number
                                    const includeGST =
                                      !!booking.customers?.gst_no;
                                    generatePDF(
                                      booking,
                                      billingToUse,
                                      "print",
                                      includeGST
                                    );
                                  }}
                                  className="cursor-pointer"
                                >
                                  (No Background)
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => {
                                    const billing =
                                      existingBillings[booking.id];
                                    const billingToUse = Array.isArray(billing)
                                      ? billing[0]
                                      : billing;
                                    // Automatically include GST if customer has GST number
                                    const includeGST =
                                      !!booking.customers?.gst_no;
                                    generatePDF(
                                      booking,
                                      billingToUse,
                                      "download",
                                      includeGST
                                    );
                                  }}
                                  className="cursor-pointer"
                                >
                                  (With Background)
                                </DropdownMenuItem>
                                {/* Commented out: With GST options - GST is now automatically shown if customer has GST number */}
                                {/* {booking.customers?.gst_no && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onClick={() => {
                                        const billing =
                                          existingBillings[booking.id];
                                        const billingToUse = Array.isArray(
                                          billing
                                        )
                                          ? billing[0]
                                          : billing;
                                        generatePDF(
                                          booking,
                                          billingToUse,
                                          "print",
                                          true
                                        );
                                      }}
                                      className="cursor-pointer"
                                    >
                                      With GST (No Background)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => {
                                        const billing =
                                          existingBillings[booking.id];
                                        const billingToUse = Array.isArray(
                                          billing
                                        )
                                          ? billing[0]
                                          : billing;
                                        generatePDF(
                                          booking,
                                          billingToUse,
                                          "download",
                                          true
                                        );
                                      }}
                                      className="cursor-pointer"
                                    >
                                      With GST (With Background)
                                    </DropdownMenuItem>
                                  </>
                                )} */}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}

                          {/* Actions Dropdown */}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-xs px-1.5 xl:px-2.5 py-1 h-7 xl:h-8 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                              >
                                <MoreHorizontal className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d]" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem
                                onClick={() =>
                                  window.open(
                                    `tel:${booking.customer_contact ||
                                    booking.customers?.contact
                                    }`
                                  )
                                }
                                className="cursor-pointer"
                              >
                                <Phone className="w-4 h-4 mr-2 text-green-600" />
                                Call Guest
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() =>
                                  window.open(
                                    `mailto:${booking.customer_email ||
                                    booking.customers?.email
                                    }`
                                  )
                                }
                                className="cursor-pointer"
                              >
                                <Mail className="w-4 h-4 mr-2 text-blue-600" />
                                Email Guest
                              </DropdownMenuItem>

                              {booking.status === "booked" &&
                                hasPermission("property_booking", "edit") && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onClick={() =>
                                        updateBookingStatus(
                                          booking.id,
                                          "cancelled"
                                        )
                                      }
                                      className="cursor-pointer text-red-600"
                                    >
                                      <X className="w-4 h-4 mr-2" />
                                      Cancel Booking
                                    </DropdownMenuItem>
                                  </>
                                )}

                              {hasPermission("property_booking", "delete") && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => deleteBooking(booking.id)}
                                    className="cursor-pointer text-red-600"
                                  >
                                    <Trash2 className="w-4 h-4 mr-2" />
                                    Delete Booking
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    </div>

                    {/* Mobile View */}
                    <div className="lg:hidden">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          {/* Mobile Index Badge */}
                          <div className="flex-shrink-0 mt-1">
                            <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 ring-1 ring-[#81928d]/30">
                              <span className="text-xs font-bold text-[#1e2a23]">
                                {startIndex + index + 1}
                              </span>
                            </div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="font-semibold text-[#1e2a23]">
                              {booking.customer_name}
                            </h3>
                            {booking.customers?.gst_no && (
                              <div className="text-xs text-blue-700 flex items-center gap-1 mt-1">
                                <Receipt className="w-3 h-3 text-blue-600" />
                                <span>GST: {booking.customers.gst_no}</span>
                              </div>
                            )}
                            <div className="text-sm text-emerald-700 flex items-center gap-1 mt-1">
                              <Home className="w-3 h-3 text-[#81928d]" />
                              {booking.property_name}
                            </div>
                            <div className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                              <Calendar className="w-3 h-3 text-[#81928d]" />
                              {formatDateToIndian(booking.check_in_date)}
                              {booking.check_out_date &&
                                ` - ${formatDateToIndian(
                                  booking.check_out_date
                                )}`}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col gap-1.5 flex-shrink-0 ml-2">
                          <Badge
                            className={`${getStatusColor(
                              booking.status
                            )} capitalize text-xs rounded-lg w-fit`}
                          >
                            {booking.status.replace("_", " ")}
                          </Badge>
                          {booking.rate > 0 && (
                            <div className="text-sm font-semibold text-[#1e2a23] text-right">
                              ₹{booking.rate.toLocaleString()}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 text-sm mb-3">
                        {(booking.customer_email ||
                          booking.customers?.email) && (
                            <div className="flex items-center gap-2">
                              <Mail className="w-4 h-4 text-[#81928d]" />
                              <span className="truncate text-slate-700">
                                {booking.customer_email ||
                                  booking.customers?.email}
                              </span>
                            </div>
                          )}
                        {(booking.customer_contact ||
                          booking.customers?.contact) && (
                            <div className="flex items-center gap-2">
                              <Phone className="w-4 h-4 text-[#81928d]" />
                              <span className="text-slate-700">
                                {booking.customer_contact ||
                                  booking.customers?.contact}
                              </span>
                            </div>
                          )}
                      </div>

                      <div className="flex gap-2">
                        {/* Primary Action Button */}
                        {hasPermission("property_booking", "edit") &&
                          (() => {
                            const billing = existingBillings[booking.id];
                            if (!billing) {
                              return (
                                <Button
                                  size="sm"
                                  className="flex-1 text-xs bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                  disabled={booking.status === "cancelled"}
                                  onClick={() =>
                                    navigate("/create-invoice", {
                                      state: { bookingId: booking.id },
                                    })
                                  }
                                >
                                  <Receipt className="w-3.5 h-3.5 mr-1.5" />
                                  Invoice
                                </Button>
                              );
                            }

                            // Handle array of billings (multiple properties)
                            if (Array.isArray(billing)) {
                              const allPaid = billing.every((b: any) => {
                                const totalPaid =
                                  (b.advance_amount || 0) +
                                  (b.paid_amount || 0);
                                return totalPaid >= (b.final_amount || 0);
                              });
                              const hasUnpaid = billing.some((b: any) => {
                                const totalPaid =
                                  (b.advance_amount || 0) +
                                  (b.paid_amount || 0);
                                return totalPaid < (b.final_amount || 0);
                              });

                              if (allPaid) {
                                return (
                                  <Button
                                    size="sm"
                                    className="flex-1 text-xs bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-lg font-medium"
                                    disabled
                                  >
                                    <Receipt className="w-3.5 h-3.5 mr-1.5" />
                                    Paid
                                  </Button>
                                );
                              } else if (hasUnpaid) {
                                return (
                                  <Button
                                    size="sm"
                                    className="flex-1 text-xs bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                    onClick={() =>
                                      setPaymentModal({
                                        isOpen: true,
                                        billing: billing[0],
                                      })
                                    }
                                  >
                                    <Receipt className="w-3.5 h-3.5 mr-1.5" />
                                    Payment
                                  </Button>
                                );
                              }
                              return null;
                            }

                            // Handle single billing
                            const totalPaid =
                              (billing.advance_amount || 0) +
                              (billing.paid_amount || 0);
                            const finalAmount = billing.final_amount || 0;
                            const balance = Math.max(
                              0,
                              finalAmount - totalPaid
                            );
                            if (balance === 0) {
                              return (
                                <Button
                                  size="sm"
                                  className="flex-1 text-xs bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-lg font-medium"
                                  disabled
                                >
                                  <Receipt className="w-3.5 h-3.5 mr-1.5" />
                                  Paid
                                </Button>
                              );
                            } else if (balance > 0) {
                              return (
                                <Button
                                  size="sm"
                                  className="flex-1 text-xs bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                  onClick={() =>
                                    setPaymentModal({
                                      isOpen: true,
                                      billing: billing,
                                    })
                                  }
                                >
                                  <Receipt className="w-3.5 h-3.5 mr-1.5" />
                                  Payment
                                </Button>
                              );
                            }
                            return null;
                          })()}

                        {/* Edit Button */}
                        {hasPermission("property_booking", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs px-2 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                            onClick={() =>
                              setEditModal({ isOpen: true, booking })
                            }
                          >
                            <Edit className="w-3.5 h-3.5 text-[#81928d]" />
                          </Button>
                        )}

                        {/* View Button */}
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs px-2 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                          onClick={() =>
                            navigate(`/booking-view/${booking.id}`)
                          }
                        >
                          <Eye className="w-3.5 h-3.5 text-[#81928d]" />
                        </Button>

                        {/* Download Dropdown */}
                        {existingBillings[booking.id] && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-xs px-2 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                              >
                                <Download className="w-3.5 h-3.5 text-[#81928d]" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem
                                onClick={() => {
                                  const billing = existingBillings[booking.id];
                                  const billingToUse = Array.isArray(billing)
                                    ? billing[0]
                                    : billing;
                                  // Automatically include GST if customer has GST number
                                  const includeGST =
                                    !!booking.customers?.gst_no;
                                  generatePDF(
                                    booking,
                                    billingToUse,
                                    "print",
                                    includeGST
                                  );
                                }}
                                className="cursor-pointer"
                              >
                                (No Background)
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  const billing = existingBillings[booking.id];
                                  const billingToUse = Array.isArray(billing)
                                    ? billing[0]
                                    : billing;
                                  // Automatically include GST if customer has GST number
                                  const includeGST =
                                    !!booking.customers?.gst_no;
                                  generatePDF(
                                    booking,
                                    billingToUse,
                                    "download",
                                    includeGST
                                  );
                                }}
                                className="cursor-pointer"
                              >
                                (With Background)
                              </DropdownMenuItem>
                              {/* Commented out: With GST options - GST is now automatically shown if customer has GST number */}
                              {/* {booking.customers?.gst_no && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => {
                                      const billing =
                                        existingBillings[booking.id];
                                      const billingToUse = Array.isArray(
                                        billing
                                      )
                                        ? billing[0]
                                        : billing;
                                      generatePDF(
                                        booking,
                                        billingToUse,
                                        "print",
                                        true
                                      );
                                    }}
                                    className="cursor-pointer"
                                  >
                                    With GST (No Background)
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      const billing =
                                        existingBillings[booking.id];
                                      const billingToUse = Array.isArray(
                                        billing
                                      )
                                        ? billing[0]
                                        : billing;
                                      generatePDF(
                                        booking,
                                        billingToUse,
                                        "download",
                                        true
                                      );
                                    }}
                                    className="cursor-pointer"
                                  >
                                    With GST (With Background)
                                  </DropdownMenuItem>
                                </>
                              )} */}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}

                        {/* Actions Dropdown */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs px-2 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5 text-[#81928d]" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem
                              onClick={() =>
                                window.open(
                                  `tel:${booking.customer_contact ||
                                  booking.customers?.contact
                                  }`
                                )
                              }
                              className="cursor-pointer"
                            >
                              <Phone className="w-4 h-4 mr-2 text-green-600" />
                              Call Guest
                            </DropdownMenuItem>

                            <DropdownMenuItem
                              onClick={() =>
                                window.open(
                                  `mailto:${booking.customer_email ||
                                  booking.customers?.email
                                  }`
                                )
                              }
                              className="cursor-pointer"
                            >
                              <Mail className="w-4 h-4 mr-2 text-blue-600" />
                              Email Guest
                            </DropdownMenuItem>

                            {booking.status === "booked" &&
                              hasPermission("property_booking", "edit") && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() =>
                                      updateBookingStatus(
                                        booking.id,
                                        "cancelled"
                                      )
                                    }
                                    className="cursor-pointer text-red-600"
                                  >
                                    <X className="w-4 h-4 mr-2" />
                                    Cancel Booking
                                  </DropdownMenuItem>
                                </>
                              )}

                            {hasPermission("property_booking", "delete") && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => deleteBooking(booking.id)}
                                  className="cursor-pointer text-red-600"
                                >
                                  <Trash2 className="w-4 h-4 mr-2" />
                                  Delete Booking
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white border border-[#81928d]/20 rounded-2xl p-5 shadow-sm ring-1 ring-[#81928d]/10">
            <div className="text-sm text-slate-700 font-medium">
              Showing{" "}
              <span className="text-[#1e2a23] font-semibold">
                {startIndex + 1}
              </span>{" "}
              to{" "}
              <span className="text-[#1e2a23] font-semibold">
                {Math.min(endIndex, filteredBookings.length)}
              </span>{" "}
              of{" "}
              <span className="text-[#1e2a23] font-semibold">
                {filteredBookings.length}
              </span>{" "}
              bookings
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="h-9 px-4 rounded-xl border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
              >
                <ChevronLeft className="w-4 h-4 text-[#81928d]" />
                <span className="hidden sm:inline ml-1 text-[#1e2a23]">
                  Previous
                </span>
              </Button>

              <div className="flex items-center gap-1.5">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const pageNum = i + 1;
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(pageNum)}
                      className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${currentPage === pageNum
                        ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-md hover:shadow-lg"
                        : "border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] text-[#1e2a23]"
                        }`}
                    >
                      {pageNum}
                    </Button>
                  );
                })}
                {totalPages > 5 && (
                  <>
                    <span className="px-2 text-slate-500">...</span>
                    <Button
                      variant={
                        currentPage === totalPages ? "default" : "outline"
                      }
                      size="sm"
                      onClick={() => setCurrentPage(totalPages)}
                      className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${currentPage === totalPages
                        ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-md hover:shadow-lg"
                        : "border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] text-[#1e2a23]"
                        }`}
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
                className="h-9 px-4 rounded-xl border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
              >
                <span className="hidden sm:inline mr-1 text-[#1e2a23]">
                  Next
                </span>
                <ChevronRight className="w-4 h-4 text-[#81928d]" />
              </Button>
            </div>
          </div>
        )}

        <PaymentModal
          isOpen={paymentModal.isOpen}
          onClose={() => setPaymentModal({ isOpen: false, billing: null })}
          billing={paymentModal.billing}
          allBillings={
            paymentModal.billing &&
              Array.isArray(existingBillings[paymentModal.billing.booking_id])
              ? existingBillings[paymentModal.billing.booking_id]
              : undefined
          }
          onPaymentUpdated={() => {
            fetchExistingBillings();
            setPaymentModal({ isOpen: false, billing: null });
          }}
        />

        <EditBookingModal
          isOpen={editModal.isOpen}
          onClose={() => setEditModal({ isOpen: false, booking: null })}
          booking={editModal.booking}
          onBookingUpdated={() => {
            fetchBookings();
            fetchExistingBillings();
            setEditModal({ isOpen: false, booking: null });
          }}
        />
      </div>
    </PermissionGuard>
  );
};

export default PropertyBookings;
