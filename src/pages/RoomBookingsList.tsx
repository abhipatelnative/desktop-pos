import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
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
  Users,
  Mail,
  Phone,
  MessageCircle,
  Search,
  Plus,
  Bed,
  X,
  Receipt,
  Download,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Edit,
  CheckCircle,
  UserCheck,
  UserX,
  ChevronDown,
  Printer,
  Eye,
  Trash2,
  MoreHorizontal,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import PaymentModal from "@/components/PaymentModal";
import EditRoomBookingModal from "@/components/EditRoomBookingModal";
import { usePermissions } from "@/hooks/usePermissions";
import { useRoomMasterFlag } from "@/hooks/useRoomMasterFlag";
import { toast } from "@/hooks/use-toast";
import jsPDF from "jspdf";
import * as XLSX from "xlsx";
import { PermissionGuard } from "@/components/PermissionGuard";
import { formatDateToIndian } from "@/utils/dateFormat";

interface RoomBooking {
  id: string;
  room_id: string;
  customer_id?: string;
  guest_name: string;
  guest_email?: string;
  guest_phone?: string;
  guest_whatsapp?: string;
  guest_address?: string;
  company_name?: string;
  gst_no?: string;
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

interface GroupedBooking {
  id: string;
  bookings: RoomBooking[];
  guest_name: string;
  guest_email?: string;
  guest_phone?: string;
  guest_whatsapp?: string;
  company_name?: string;
  gst_no?: string;
  check_in_date: string;
  check_out_date: string;
  adults: number;
  children: number;
  total_amount: number;
  status: string;
  property_name: string;
  created_at: string;
  room_numbers: string[];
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

const RoomBookingsList = () => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<RoomBooking[]>([]);
  const [groupedBookings, setGroupedBookings] = useState<GroupedBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [viewMode, setViewMode] = useState<"group" | "single">("group");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(12);
  const [paymentModal, setPaymentModal] = useState<{
    isOpen: boolean;
    billing: any;
    allBillings: any[];
  }>({ isOpen: false, billing: null, allBillings: [] });
  const [statusModal, setStatusModal] = useState<{
    isOpen: boolean;
    booking: GroupedBooking | null;
  }>({ isOpen: false, booking: null });
  const [editModal, setEditModal] = useState<{
    isOpen: boolean;
    booking: any;
    bookings?: any[];
  }>({ isOpen: false, booking: null });
  const [existingBillings, setExistingBillings] = useState<{
    [key: string]: any;
  }>({});
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const { hasPermission, loading: permissionsLoading } = usePermissions();
  const { isRoomMasterEnabled, loading: flagLoading } = useRoomMasterFlag();

  // Redirect to dashboard if room master is disabled
  useEffect(() => {
    if (!flagLoading && !isRoomMasterEnabled) {
      toast({
        title: "Access Denied",
        description: "Room Master module is currently disabled.",
        variant: "destructive",
      });
      navigate("/dashboard");
    }
  }, [isRoomMasterEnabled, flagLoading, navigate]);

  useEffect(() => {
    fetchBookings();
    fetchExistingBillings();
    fetchCompanyConfig();
  }, []);

  useEffect(() => {
    groupBookings();
  }, [bookings]);

  const fetchBookings = async () => {
    try {
      // First, try with gst_no included
      let query = supabase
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
            address,
            company_name,
            gst_no
          )
        `
        )
        .order("created_at", { ascending: false });

      const { data, error } = await query;

      // If error is about missing gst_no column, retry without it
      if (
        error &&
        error.code === "42703" &&
        error.message?.includes("gst_no")
      ) {
        console.warn(
          "gst_no column not found, fetching without it. Please run migration 20250125000042_add_gst_no_to_customers.sql"
        );
        const { data: dataWithoutGst, error: errorWithoutGst } = await supabase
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
              address,
              company_name,
              gst_no
            )
          `
          )
          .order("created_at", { ascending: false });

        if (errorWithoutGst) throw errorWithoutGst;
        setBookings(dataWithoutGst || []);
      } else {
        if (error) throw error;
        setBookings(data || []);
      }
    } catch (error) {
      console.error("Error fetching room bookings:", error);
      toast({
        title: "Error",
        description:
          "Failed to fetch room bookings. Please ensure all migrations are applied.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const groupBookings = () => {
    const bookingGroups = new Map<string, RoomBooking[]>();

    bookings.forEach((booking) => {
      // Group by customer_id + check_in_date + check_out_date + created_at (within 5 minutes)
      const createdTime = new Date(booking.created_at).getTime();
      const timeWindow = 5 * 60 * 1000; // 5 minutes in milliseconds

      // Find existing group for same customer and dates within time window
      let groupKey = booking.id; // default to individual booking

      for (const [existingKey, existingBookings] of bookingGroups.entries()) {
        const firstBooking = existingBookings[0];
        const existingTime = new Date(firstBooking.created_at).getTime();

        if (
          firstBooking.customer_id === booking.customer_id &&
          firstBooking.check_in_date === booking.check_in_date &&
          firstBooking.check_out_date === booking.check_out_date &&
          Math.abs(createdTime - existingTime) <= timeWindow
        ) {
          groupKey = existingKey;
          break;
        }
      }

      if (!bookingGroups.has(groupKey)) {
        bookingGroups.set(groupKey, []);
      }
      bookingGroups.get(groupKey)!.push(booking);
    });

    const grouped: GroupedBooking[] = Array.from(bookingGroups.entries()).map(
      ([groupId, bookingList]) => {
        const firstBooking = bookingList[0];
        const totalAmount = bookingList.reduce(
          (sum, booking) => sum + (booking.total_amount || 0),
          0
        );
        // Adults and children represent total guests for the group, not per-room
        // So use the first booking's count instead of summing (which would double/triple it)
        const totalAdults = firstBooking.adults || 0;
        const totalChildren = firstBooking.children || 0;
        const roomNumbers = bookingList
          .map((booking) => booking.room_number)
          .sort();

        return {
          id: groupId,
          bookings: bookingList,
          guest_name: firstBooking.guest_name,
          guest_email: firstBooking.guest_email,
          guest_phone: firstBooking.guest_phone,
          guest_whatsapp: firstBooking.guest_whatsapp,
          company_name: firstBooking.company_name,
          gst_no: firstBooking.gst_no,
          check_in_date: firstBooking.check_in_date,
          check_out_date: firstBooking.check_out_date,
          adults: totalAdults,
          children: totalChildren,
          total_amount: totalAmount,
          status: firstBooking.status,
          property_name: firstBooking.property_name,
          created_at: firstBooking.created_at,
          room_numbers: roomNumbers,
          customers: firstBooking.customers,
        };
      }
    );

    setGroupedBookings(grouped);
  };

  const singleBookings = useMemo<GroupedBooking[]>(() => {
    return bookings.map((booking) => ({
      id: booking.id,
      bookings: [booking],
      guest_name: booking.guest_name,
      guest_email: booking.guest_email,
      guest_phone: booking.guest_phone,
      guest_whatsapp: booking.guest_whatsapp,
      company_name: booking.company_name,
      gst_no: booking.gst_no,
      check_in_date: booking.check_in_date,
      check_out_date: booking.check_out_date,
      adults: booking.adults,
      children: booking.children,
      total_amount: booking.total_amount ?? booking.rate ?? 0,
      status: booking.status,
      property_name: booking.property_name,
      created_at: booking.created_at,
      room_numbers: booking.room_number ? [booking.room_number] : [],
      customers: booking.customers,
    }));
  }, [bookings]);

  const dataSource: GroupedBooking[] =
    viewMode === "group" ? groupedBookings : singleBookings;

  const fetchExistingBillings = async () => {
    try {
      const { data, error } = await supabase.from("room_billing").select(`
          *,
          room_bookings (
            guest_name,
            guest_email,
            guest_phone,
            room_number,
            property_name,
            check_in_date,
            check_out_date
          )
        `);

      if (error) {
        console.log("Room billing table may not exist yet:", error);
        return;
      }

      const billingMap: { [key: string]: any } = {};
      data?.forEach((billing) => {
        billingMap[billing.booking_id] = billing;
      });
      setExistingBillings(billingMap);
    } catch (error) {
      console.error("Error fetching existing billings:", error);
    }
  };

  const calculateOutstanding = (billingRecord: any) => {
    if (!billingRecord) return 0;
    const finalAmount = Number(billingRecord.final_amount) || 0;
    const advanceAmount = Number(billingRecord.advance_amount) || 0;
    const paidAmount = Number(billingRecord.paid_amount) || 0;
    return Math.max(0, finalAmount - advanceAmount - paidAmount);
  };

  const getBillingInfo = (booking: GroupedBooking) => {
    const billingRecords =
      booking.bookings
        .map((b) => existingBillings[b.id])
        .filter((record) => !!record) || [];

    const unpaidBillings = billingRecords.filter(
      (record) => calculateOutstanding(record) > 0
    );

    const primaryBilling =
      unpaidBillings[0] ||
      billingRecords.find((record) => calculateOutstanding(record) > 0) ||
      billingRecords[0] ||
      null;

    const totalOutstanding = unpaidBillings.reduce(
      (sum, record) => sum + calculateOutstanding(record),
      0
    );

    return { billingRecords, unpaidBillings, primaryBilling, totalOutstanding };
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

  const generateExcel = async (
    bookingOrBookings: RoomBooking | RoomBooking[],
    billingOrBillings: any | any[],
    isGroupMode: boolean = false
  ) => {
    const bookings = Array.isArray(bookingOrBookings)
      ? bookingOrBookings
      : [bookingOrBookings];
    const billings = Array.isArray(billingOrBillings)
      ? billingOrBillings
      : [billingOrBillings];

    const firstBooking = bookings[0];
    let customerData = firstBooking.customers;

    // Create workbook and worksheet
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([]);

    // Set column widths
    ws["!cols"] = [
      { wch: 25 }, // A - Description
      { wch: 8 }, // B - Qty
      { wch: 12 }, // C - Rate
      { wch: 15 }, // D - Amount
      { wch: 3 }, // E - Spacer
      { wch: 20 }, // F - Tax Calculator Labels
      { wch: 12 }, // G - Tax Calculator Values
    ];

    let currentRow = 1;

    // Table Headers
    XLSX.utils.sheet_add_aoa(
      ws,
      [["DESCRIPTION", "QTY", "RATE", "AMOUNT", "", "TAX CALCULATOR", ""]],
      { origin: `A${currentRow}` }
    );

    // Style header row
    const headerRow = currentRow;
    ["A", "B", "C", "D", "F"].forEach((col) => {
      const cell = `${col}${headerRow}`;
      ws[cell].s = {
        font: { bold: true },
        fill: { fgColor: { rgb: "E0E0E0" } },
      };
    });
    currentRow++;

    // Tax Calculator Section
    const taxCalcStartRow = currentRow;

    // Calculate initial values from billing data
    const firstBilling = billings[0];
    const initialTotalPrice =
      Number(firstBilling?.total_amount) || Number(firstBooking.rate) || 7499;
    const initialTaxPercentage =
      Number(firstBilling?.tax_percentage) ||
      Number(firstBooking.tax_percentage) ||
      5;

    XLSX.utils.sheet_add_aoa(
      ws,
      [
        ["", "", "", "", "", "Total Room Price:", initialTotalPrice],
        ["", "", "", "", "", "Tax % (enter as number):", initialTaxPercentage],
        [
          "",
          "",
          "",
          "",
          "",
          "Base Price:",
          { f: `G${taxCalcStartRow}*(1-G${taxCalcStartRow + 1}/100)` },
        ],
        [
          "",
          "",
          "",
          "",
          "",
          "Tax Amount:",
          { f: `G${taxCalcStartRow}-G${taxCalcStartRow + 2}` },
        ],
        ["", "", "", "", "", "CGST (50%):", { f: `G${taxCalcStartRow + 3}/2` }],
        ["", "", "", "", "", "SGST (50%):", { f: `G${taxCalcStartRow + 3}/2` }],
      ],
      { origin: `A${currentRow}` }
    );

    // Format tax calculator cells
    for (let i = 0; i < 6; i++) {
      ws[`F${currentRow + i}`].s = { font: { bold: true } };
      if (i === 1) {
        // Tax % cell - format as number (not percentage)
        ws[`G${currentRow + i}`].z = "0.00";
      } else {
        // Other cells - format as currency
        ws[`G${currentRow + i}`].z = '"Rs. "#,##0.00';
      }
    }

    currentRow += 7; // Move past tax calculator

    // Calculate nights
    const checkIn = new Date(firstBooking.check_in_date);
    const checkOut = new Date(firstBooking.check_out_date);
    const nights = Math.ceil(
      (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)
    );

    // Aggregate billing data
    const aggregatedBilling = isGroupMode
      ? billings.reduce(
        (acc, billing) => {
          acc.total_amount += Number(billing.total_amount) || 0;
          acc.advance_amount += Number(billing.advance_amount) || 0;
          acc.paid_amount += Number(billing.paid_amount) || 0;
          acc.discount_amount += Number(billing.discount_amount) || 0;
          acc.extra_charge += Number(billing.extra_charge) || 0;
          return acc;
        },
        {
          total_amount: 0,
          advance_amount: 0,
          paid_amount: 0,
          discount_amount: 0,
          extra_charge: 0,
          id: billings[0]?.id || "",
        }
      )
      : billings[0];

    // Room calculation rows
    const roomGroups = new Map();
    const billingMap = new Map(
      billings.map((billing) => [billing.booking_id, billing])
    );

    bookings.forEach((booking) => {
      const billing = billingMap.get(booking.id);
      if (billing) {
        const basePrice =
          Number(billing.total_amount) || Number(booking.rate) || 0;
        const taxPercentage =
          Number(billing.tax_percentage) || Number(booking.tax_percentage) || 0;
        const roomPrice = basePrice - (basePrice * taxPercentage) / 100;

        // Calculate per-night rate for consistent RATE display
        const bookingNights = Math.max(1, Math.ceil(
          (new Date(booking.check_out_date).getTime() - new Date(booking.check_in_date).getTime()) / (1000 * 60 * 60 * 24)
        ));
        const perNightRate = Math.round((roomPrice / bookingNights) * 100) / 100;

        const key = perNightRate.toString();
        if (!roomGroups.has(key)) {
          roomGroups.set(key, { rate: perNightRate, count: 0, rooms: [], nights: bookingNights });
        }
        const group = roomGroups.get(key);
        group.count += 1;
        group.rooms.push(booking.room_number);
      }
    });

    let itemStartRow = currentRow;

    // Add room items with direct formulas
    roomGroups.forEach((group) => {
      const description =
        group.count > 1
          ? `Room - Accommodation (${group.nights} nights)`
          : `Room ${group.rooms[0]} - Accommodation (${group.nights} nights)`;

      XLSX.utils.sheet_add_aoa(
        ws,
        [
          [
            description,
            group.count,
            { f: `G${taxCalcStartRow + 2}` },
            { f: `B${currentRow}*C${currentRow}` },
          ],
        ],
        { origin: `A${currentRow}` }
      );

      // Format currency cells
      ws[`C${currentRow}`].z = '"Rs. "#,##0.00';
      ws[`D${currentRow}`].z = '"Rs. "#,##0.00';

      currentRow++;
    });

    const itemEndRow = currentRow - 1;

    // Subtotal
    XLSX.utils.sheet_add_aoa(
      ws,
      [["Subtotal", "", "", { f: `SUM(D${itemStartRow}:D${itemEndRow})` }]],
      { origin: `A${currentRow}` }
    );
    ws[`D${currentRow}`].z = '"Rs. "#,##0.00';
    ws[`A${currentRow}`].s = { font: { bold: true } };
    const subtotalRow = currentRow;
    currentRow++;

    // Extra charges (editable)
    XLSX.utils.sheet_add_aoa(
      ws,
      [
        [
          "Extra Charges",
          1,
          aggregatedBilling.extra_charge || 0,
          { f: `B${currentRow}*C${currentRow}` },
        ],
      ],
      { origin: `A${currentRow}` }
    );
    ws[`C${currentRow}`].z = '"Rs. "#,##0.00';
    ws[`D${currentRow}`].z = '"Rs. "#,##0.00';
    currentRow++;

    // Discount (editable) - subtract from total
    const discountPercentage = Number(firstBooking.discount_percentage) || 0;
    const discountText =
      discountPercentage > 0 ? `Discount (${discountPercentage}%)` : "Discount";

    XLSX.utils.sheet_add_aoa(
      ws,
      [
        [
          discountText,
          1,
          aggregatedBilling.discount_amount || 0,
          { f: `-B${currentRow}*C${currentRow}` },
        ],
      ],
      { origin: `A${currentRow}` }
    );
    ws[`C${currentRow}`].z = '"Rs. "#,##0.00';
    ws[`D${currentRow}`].z = '"Rs. "#,##0.00';
    currentRow++;

    // Calculate taxes
    let totalCgst = 0;
    let totalSgst = 0;

    if (isGroupMode && bookings.length > 1) {
      bookings.forEach((booking) => {
        const billing = billingMap.get(booking.id);
        if (billing) {
          const basePrice =
            Number(billing.total_amount) || Number(booking.rate) || 0;
          const taxPercentage =
            Number(billing.tax_percentage) ||
            Number(booking.tax_percentage) ||
            0;
          if (taxPercentage > 0 && basePrice > 0) {
            const taxTotal =
              basePrice - (basePrice - (basePrice * taxPercentage) / 100);
            totalCgst += taxTotal / 2;
            totalSgst += taxTotal / 2;
          }
        }
      });
    } else {
      const basePriceForTax =
        Number(aggregatedBilling.total_amount) ||
        Number(firstBooking.rate) ||
        0;
      const taxPercentageForTax =
        Number(aggregatedBilling.tax_percentage) ||
        Number(firstBooking.tax_percentage) ||
        0;

      if (taxPercentageForTax > 0 && basePriceForTax > 0) {
        const taxTotal =
          basePriceForTax -
          (basePriceForTax - (basePriceForTax * taxPercentageForTax) / 100);
        totalCgst = taxTotal / 2;
        totalSgst = taxTotal / 2;
      }
    }

    // Add tax rows linked to calculator
    if (totalCgst > 0 || totalSgst > 0) {
      // CGST
      XLSX.utils.sheet_add_aoa(
        ws,
        [
          [
            "CGST",
            { f: `B${itemStartRow}` },
            { f: `G${taxCalcStartRow + 4}` },
            { f: `B${currentRow}*C${currentRow}` },
          ],
        ],
        { origin: `A${currentRow}` }
      );
      ws[`C${currentRow}`].z = '"Rs. "#,##0.00';
      ws[`D${currentRow}`].z = '"Rs. "#,##0.00';
      currentRow++;

      // SGST
      XLSX.utils.sheet_add_aoa(
        ws,
        [
          [
            "SGST",
            { f: `B${itemStartRow}` },
            { f: `G${taxCalcStartRow + 5}` },
            { f: `B${currentRow}*C${currentRow}` },
          ],
        ],
        { origin: `A${currentRow}` }
      );
      ws[`C${currentRow}`].z = '"Rs. "#,##0.00';
      ws[`D${currentRow}`].z = '"Rs. "#,##0.00';
      currentRow++;
    }

    // Total Amount
    XLSX.utils.sheet_add_aoa(
      ws,
      [
        [
          "TOTAL AMOUNT",
          "",
          "",
          { f: `SUM(D${subtotalRow}:D${currentRow - 1})` },
        ],
      ],
      { origin: `A${currentRow}` }
    );
    ws[`A${currentRow}`].s = { font: { bold: true } };
    ws[`D${currentRow}`].s = { font: { bold: true } };
    ws[`D${currentRow}`].z = '"Rs. "#,##0.00';
    const totalRow = currentRow;
    currentRow += 2;

    // Payment Summary
    XLSX.utils.sheet_add_aoa(ws, [["PAYMENT SUMMARY", "", "", ""]], {
      origin: `A${currentRow}`,
    });
    ws[`A${currentRow}`].s = { font: { bold: true } };
    currentRow++;

    // Advance Payment (editable)
    XLSX.utils.sheet_add_aoa(
      ws,
      [
        [
          "(-) Advance Payment",
          "",
          aggregatedBilling.advance_amount || 0,
          { f: `-C${currentRow}` },
        ],
      ],
      { origin: `A${currentRow}` }
    );
    ws[`C${currentRow}`].z = '"Rs. "#,##0.00';
    ws[`D${currentRow}`].z = '"Rs. "#,##0.00';
    const advanceRow = currentRow;
    currentRow++;

    // Paid Amount (editable)
    XLSX.utils.sheet_add_aoa(
      ws,
      [
        [
          "(-) Paid Amount",
          "",
          aggregatedBilling.paid_amount || 0,
          { f: `-C${currentRow}` },
        ],
      ],
      { origin: `A${currentRow}` }
    );
    ws[`C${currentRow}`].z = '"Rs. "#,##0.00';
    ws[`D${currentRow}`].z = '"Rs. "#,##0.00';
    const paidRow = currentRow;
    currentRow++;

    // Balance Due with formula
    XLSX.utils.sheet_add_aoa(
      ws,
      [
        [
          "BALANCE DUE",
          "",
          "",
          { f: `D${totalRow}+D${advanceRow}+D${paidRow}` },
        ],
      ],
      { origin: `A${currentRow}` }
    );
    ws[`A${currentRow}`].s = { font: { bold: true, color: { rgb: "DC2626" } } };
    ws[`D${currentRow}`].s = { font: { bold: true, color: { rgb: "DC2626" } } };
    ws[`D${currentRow}`].z = '"Rs. "#,##0.00';

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(wb, ws, "Invoice");

    // Add instructions
    XLSX.utils.sheet_add_aoa(
      ws,
      [
        ["", "", "", "", "", "INSTRUCTIONS:", ""],
        ["", "", "", "", "", "1. Change Total Room Price (G1)", ""],
        ["", "", "", "", "", "2. Enter Tax % as number (e.g., 12 for 12%)", ""],
        ["", "", "", "", "", "3. Base Price auto-calculates", ""],
        ["", "", "", "", "", "4. CGST/SGST auto-update", ""],
      ],
      { origin: `A${currentRow + 2}` }
    );

    // Style instructions
    for (let i = 0; i < 5; i++) {
      ws[`F${currentRow + 2 + i}`].s = { font: { italic: true, sz: 9 } };
    }

    // Generate filename
    const guestName = (customerData?.name || firstBooking.guest_name).replace(
      /[^a-zA-Z0-9]/g,
      "_"
    );
    const invoiceId =
      aggregatedBilling.invoice_number ||
      aggregatedBilling.id.slice(0, 8).toUpperCase();
    const filename = `Kacha_Bill_${invoiceId}_${guestName}.xlsx`;

    // Download file
    XLSX.writeFile(wb, filename);

    toast({
      title: "Excel Downloaded",
      description: `exported as ${filename}`,
    });
  };

  const generatePDF = async (
    bookingOrBookings: RoomBooking | RoomBooking[],
    billingOrBillings: any | any[],
    mode: "print" | "download" = "download",
    isGroupMode: boolean = false,
    includeGST: boolean = false
  ) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const marginBottom = 20; // Bottom margin to avoid footer area
    const maxY = pageHeight - marginBottom;

    // Handle single or multiple bookings
    const bookings = Array.isArray(bookingOrBookings)
      ? bookingOrBookings
      : [bookingOrBookings];
    const billings = Array.isArray(billingOrBillings)
      ? billingOrBillings
      : [billingOrBillings];

    // Use first booking for guest info
    const firstBooking = bookings[0];
    const checkOutFormatted = formatDateToIndian(firstBooking.check_out_date);

    // Always try to fetch customer data if customer_id exists, to ensure we have the latest data including GST
    let customerData = firstBooking.customers;

    // If we have a customer_id, always fetch fresh customer data to ensure GST is included
    if (firstBooking.customer_id) {
      try {
        const { data: customer, error } = await supabase
          .from("customers")
          .select("id, name, email, contact, whatsapp, address, company_name, gst_no")
          .eq("id", firstBooking.customer_id)
          .single();

        if (!error && customer) {
          customerData = customer;
          // Update firstBooking to include customer data for consistency
          firstBooking.customers = customer;
          console.log("✅ Customer data fetched successfully:", customer);
          console.log("✅ GST number from database:", customer.gst_no);
        } else {
          console.warn("⚠️ Could not fetch customer data:", error);
        }
      } catch (error) {
        console.error("❌ Error fetching customer data:", error);
      }
    } else {
      // If no customer_id, try to find customer by name/email/phone to get GST
      console.warn("⚠️ Booking has no customer_id:", firstBooking.id);
      console.log("🔍 Attempting to find customer by guest details...");

      try {
        // Try to find customer by name first
        const { data: customersByName, error: nameError } = await supabase
          .from("customers")
          .select("id, name, email, contact, whatsapp, address, company_name, gst_no")
          .eq("name", firstBooking.guest_name);

        if (!nameError && customersByName && customersByName.length > 0) {
          // If email exists, try to match by email too for better accuracy
          if (firstBooking.guest_email) {
            const matchedCustomer = customersByName.find(
              (c) => c.email === firstBooking.guest_email
            );
            if (matchedCustomer) {
              customerData = matchedCustomer;
              console.log("✅ Customer found by name and email:", customerData);
              console.log("✅ GST number from database:", customerData.gst_no);
            } else {
              customerData = customersByName[0];
              console.log("✅ Customer found by name:", customerData);
              console.log("✅ GST number from database:", customerData.gst_no);
            }
          } else {
            customerData = customersByName[0];
            console.log("✅ Customer found by name:", customerData);
            console.log("✅ GST number from database:", customerData.gst_no);
          }
        } else {
          // Try by phone number
          if (firstBooking.guest_phone) {
            const { data: customerByPhone, error: phoneError } = await supabase
              .from("customers")
              .select("id, name, email, contact, whatsapp, address, company_name, gst_no")
              .eq("contact", firstBooking.guest_phone)
              .maybeSingle();

            if (!phoneError && customerByPhone) {
              customerData = customerByPhone;
              console.log("✅ Customer found by phone:", customerData);
              console.log("✅ GST number from database:", customerData.gst_no);
            }
          }
        }
      } catch (error) {
        console.error("❌ Error finding customer:", error);
      }
    }

    // Fetch individual payments from booking_payments table
    let allPayments: any[] = [];
    try {
      const bookingIds = bookings.map((b) => b.id);
      const { data: paymentsData, error: paymentsError } = await supabase
        .from("booking_payments")
        .select("*")
        .in("room_booking_id", bookingIds)
        .order("payment_date", { ascending: true });

      if (!paymentsError && paymentsData) {
        allPayments = paymentsData;
      }
    } catch (err) {
      console.error("Error fetching payments:", err);
    }

    // Debug: Log booking data to check customer relationship
    console.log("📋 First booking ID:", firstBooking.id);
    console.log("👤 Customer ID:", firstBooking.customer_id);
    console.log("📦 Customer data from relationship:", firstBooking.customers);
    console.log("💾 Final customer data being used:", customerData);
    console.log("🏷️ GST number:", customerData?.gst_no || "NOT FOUND");

    // Aggregate billing amounts for group mode
    const aggregatedBilling = isGroupMode
      ? billings.reduce(
        (acc, billing) => {
          acc.total_amount += Number(billing.total_amount) || 0;
          acc.advance_amount += Number(billing.advance_amount) || 0;
          acc.paid_amount += Number(billing.paid_amount) || 0;
          acc.discount_amount += Number(billing.discount_amount) || 0;
          acc.tax_amount += Number(billing.tax_amount) || 0;
          acc.extra_charge += Number(billing.extra_charge) || 0;
          acc.final_amount += Number(billing.final_amount) || 0;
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
          id: billings[0]?.id || "",
          invoice_number: billings[0]?.invoice_number || null,
          company_gst_number: billings[0]?.company_gst_number || null,
          bank_name: billings[0]?.bank_name || null,
          bank_account_holder_name: billings[0]?.bank_account_holder_name || null,
          bank_account_number: billings[0]?.bank_account_number || null,
          bank_ifsc_code: billings[0]?.bank_ifsc_code || null,
          bank_branch: billings[0]?.bank_branch || null,
          created_at: billings[0]?.created_at || new Date().toISOString(),
          payment_status: billings.some((b) => {
            const balance =
              Number(b.final_amount) -
              Number(b.paid_amount) -
              Number(b.advance_amount);
            return balance > 0;
          })
            ? "partial"
            : billings.every((b) => {
              const balance =
                Number(b.final_amount) -
                Number(b.paid_amount) -
                Number(b.advance_amount);
              return balance <= 0;
            })
              ? "paid"
              : "unpaid",
        }
      )
      : billings[0];

    // Balance will be calculated later using the calculated total

    // Load background image once if needed
    let backgroundImg: HTMLImageElement | null = null;
    if (mode === "download") {
      try {
        backgroundImg = new Image();
        backgroundImg.crossOrigin = "anonymous";
        backgroundImg.src = "/JalsaInn.jpeg";
        await new Promise((resolve, reject) => {
          if (backgroundImg) {
            backgroundImg.onload = resolve;
            backgroundImg.onerror = reject;
          }
        });
      } catch (error) {
        console.warn("Could not load background image:", error);
        backgroundImg = null;
      }
    }

    // Helper function to add page header (only for first page)
    const addPageHeader = (isFirstPage: boolean = true, masterGst: string | null = null, masterPropertyName: string | null = null) => {
      // Add background image only for download mode
      if (mode === "download" && backgroundImg) {
        try {
          doc.addImage(
            backgroundImg,
            "JPEG",
            0,
            0,
            pageWidth,
            pageHeight,
            undefined,
            "FAST"
          );
        } catch (error) {
          console.warn("Could not add background image:", error);
        }
      }

      // Invoice info box - only on first page
      if (isFirstPage) {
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
          `Date: ${checkOutFormatted}`,
          leftBoxX + 5,
          leftY
        );
        leftY += 5; // Extra gap before name

        // Add customer details
        const guestName = customerData?.name || firstBooking.guest_name;
        const guestEmail = customerData?.email || firstBooking.guest_email;
        const guestPhone = customerData?.contact || firstBooking.guest_phone;
        const guestCompany = customerData?.company_name || firstBooking.company_name;
        const guestGST = includeGST ? customerData?.gst_no || firstBooking.gst_no || null : null;

        doc.text(guestName, leftBoxX + 5, leftY);
        leftY += 5;
        if (guestEmail) {
          doc.text(guestEmail, leftBoxX + 5, leftY);
          leftY += 5;
        }
        if (guestPhone) {
          doc.text(`Phone: ${guestPhone}`, leftBoxX + 5, leftY);
          leftY += 5;
        }
        if (guestCompany) {
          doc.text(`${guestCompany}`, leftBoxX + 5, leftY);
          leftY += 5;
        }
        if (guestGST) {
          doc.text(`${guestGST}`, leftBoxX + 5, leftY);
        }

        // Invoice # and company details (right) - no box, clean text only
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(9);
        let rightY = 50;

        // Add invoice number and status
        doc.text(
          `Invoice #: ${aggregatedBilling.invoice_number ||
          aggregatedBilling.id.slice(0, 8).toUpperCase()
          }`,
          rightBoxX,
          rightY
        );
        rightY += 6;
        doc.text(
          `Status: ${aggregatedBilling.payment_status.toUpperCase()}`,
          rightBoxX,
          rightY
        );
        rightY += 6;

        // Add company details if available
        if (masterPropertyName || masterGst) {
          if (masterPropertyName) {
            doc.text(
              `${masterPropertyName}`,
              rightBoxX,
              rightY
            );
            rightY += 7;
          }

          if (masterGst) {
            doc.text(`GST: ${masterGst}`, rightBoxX, rightY);
          }
        }
      }
    };

    // Helper function to check if we need a new page
    const checkPageBreak = (requiredSpace: number): number => {
      if (currentY + requiredSpace > maxY) {
        doc.addPage();
        addPageHeader(false); // false = not first page, so no invoice box
        return 55; // Return to same Y position where invoice box would start
      }
      return currentY;
    };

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
      const { data: roomData } = await supabase
        .from("rooms")
        .select("property_id")
        .eq("id", firstBooking.room_id)
        .single();
        
      if (roomData?.property_id) {
        const { data: masterData } = await supabase
          .from("properties_admin")
          .select("master_properties(name)")
          .eq("id", roomData.property_id)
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
      bank_name: aggregatedBilling.bank_name || undefined,
      bank_account_holder_name: aggregatedBilling.bank_account_holder_name || undefined,
      bank_account_number: aggregatedBilling.bank_account_number || undefined,
      bank_ifsc_code: aggregatedBilling.bank_ifsc_code || undefined,
      bank_branch: aggregatedBilling.bank_branch || undefined,
    };

    // Add first page header
    addPageHeader(true, aggregatedBilling.company_gst_number || null, masterPropertyName);

    // Initialize currentY with spacing after BILL TO section
    // BILL TO section with multi-line customer info can end around Y=90+
    let currentY = 88;

    // Calculate dynamic height for BILL TO and ROOM section
    // Use customerData (which may have been fetched) or fall back to booking guest details
    const guestName = customerData?.name || firstBooking.guest_name;
    const guestEmail = customerData?.email || firstBooking.guest_email;
    const guestPhone = customerData?.contact || firstBooking.guest_phone;
    const guestCompany = customerData?.company_name || firstBooking.company_name;
    // Only show GST number if includeGST parameter is true
    const guestGST = includeGST ? customerData?.gst_no || firstBooking.gst_no || null : null;

    let roomText = "";
    const checkInFormatted = formatDateToIndian(firstBooking.check_in_date);

    // Check if all rooms in the property are booked
    let isFullHotelBooked = false;
    try {
      // Get property_id from the room
      const { data: roomData } = await supabase
        .from("rooms")
        .select("property_id")
        .eq("id", firstBooking.room_id)
        .single();

      if (roomData?.property_id) {
        // Get total active rooms for this property
        const { count: totalRooms } = await supabase
          .from("rooms")
          .select("*", { count: "exact", head: true })
          .eq("property_id", roomData.property_id)
          .eq("is_active", true)
          .eq("is_deleted", false);

        // Get booked rooms for this property in the same date range
        const { data: bookedRoomsData } = await supabase
          .from("room_bookings")
          .select("room_id")
          .or(
            `and(check_in_date.lte.${firstBooking.check_out_date},check_out_date.gte.${firstBooking.check_in_date})`
          )
          .in("status", ["confirmed", "checked_in"]);

        // Get unique booked room IDs
        const bookedRoomIds = bookedRoomsData
          ? new Set(bookedRoomsData.map((b) => b.room_id))
          : new Set<string>();

        // Count how many of those booked rooms belong to this property
        const { data: bookedRoomsInProperty } = await supabase
          .from("rooms")
          .select("id")
          .eq("property_id", roomData.property_id)
          .in("id", Array.from(bookedRoomIds))
          .eq("is_active", true)
          .eq("is_deleted", false);

        const bookedRoomsCount = bookedRoomsInProperty?.length || 0;

        // Check if all rooms are booked
        if (totalRooms && totalRooms > 0 && bookedRoomsCount >= totalRooms) {
          isFullHotelBooked = true;
        }
      }
    } catch (error) {
      console.error("Error checking full hotel booking:", error);
      // Continue with normal room display if check fails
    }

    if (isFullHotelBooked) {
      const propertyName = firstBooking.property_name;
      // For full hotel booking, just show property + stay period in header section
      roomText = `${propertyName}\nStay Period: ${checkInFormatted} - ${checkOutFormatted}`;
    } else if (isGroupMode && bookings.length > 1) {
      const propertyName = firstBooking.property_name;

      // Helper function to create ranges from sorted numbers
      const createRanges = (numbers: number[]): string[] => {
        if (numbers.length === 0) return [];

        const ranges: string[] = [];
        let start = numbers[0];
        let end = numbers[0];

        for (let i = 1; i < numbers.length; i++) {
          if (numbers[i] === end + 1) {
            end = numbers[i];
          } else {
            if (start === end) {
              ranges.push(start.toString());
            } else {
              ranges.push(`${start}–${end}`);
            }
            start = numbers[i];
            end = numbers[i];
          }
        }

        // Add the last range
        if (start === end) {
          ranges.push(start.toString());
        } else {
          ranges.push(`${start}–${end}`);
        }

        return ranges;
      };

      // Helper function to get floor ordinal (1st, 2nd, 3rd, etc.)
      const getFloorOrdinal = (floor: number): string => {
        const lastDigit = floor % 10;
        const lastTwoDigits = floor % 100;

        if (lastTwoDigits >= 11 && lastTwoDigits <= 13) {
          return `${floor}th`;
        }

        switch (lastDigit) {
          case 1:
            return `${floor}st`;
          case 2:
            return `${floor}nd`;
          case 3:
            return `${floor}rd`;
          default:
            return `${floor}th`;
        }
      };

      // Fetch floor information for all rooms
      try {
        const roomIds = bookings.map((b) => b.room_id).filter(Boolean);
        const { data: roomsData } = await supabase
          .from("rooms")
          .select("id, room_number, floor")
          .in("id", roomIds);

        if (roomsData && roomsData.length > 0) {
          // Create maps
          const roomIdToFloor = new Map(
            roomsData.map((r) => [r.id, r.floor])
          );
          const roomIdToNumber = new Map(
            roomsData.map((r) => [r.id, r.room_number])
          );

          // Group bookings by floor
          const floorGroups = new Map<number | null, number[]>();

          bookings.forEach((booking) => {
            const floor = roomIdToFloor.get(booking.room_id);
            const roomNumber = roomIdToNumber.get(booking.room_id) || booking.room_number;
            const roomNum = parseInt(roomNumber) || 0;

            if (roomNum > 0) {
              if (!floorGroups.has(floor)) {
                floorGroups.set(floor, []);
              }
              floorGroups.get(floor)!.push(roomNum);
            }
          });

          // Sort floors in descending order (highest floor first)
          const sortedFloors = Array.from(floorGroups.keys()).sort((a, b) => {
            if (a === null) return 1;
            if (b === null) return -1;
            return b - a;
          });

          // Build room text with floor grouping and ranges
          const floorTexts: string[] = [];
          sortedFloors.forEach((floor) => {
            const roomNumbers = floorGroups.get(floor) || [];
            roomNumbers.sort((a, b) => a - b);

            const ranges = createRanges(roomNumbers);
            const floorLabel = floor !== null ? `${getFloorOrdinal(floor)} Floor:` : "Other:";
            floorTexts.push(`${floorLabel} ${ranges.join(", ")}`);
          });

          roomText = `${propertyName}\n${floorTexts.join(", ")}\nStay Period: ${checkInFormatted} - ${checkOutFormatted}`;
        } else {
          // Fallback to original format if floor data not available
          roomText = `${propertyName}\nStay Period: ${checkInFormatted} - ${checkOutFormatted}`;
        }
      } catch (error) {
        console.error("Error fetching floor data:", error);
        // Fallback to original format on error
        roomText = `${propertyName}\nStay Period: ${checkInFormatted} - ${checkOutFormatted}`;
      }
    } else {
      // Single booking: show room + property and stay period
      roomText = `Room ${firstBooking.room_number} - ${firstBooking.property_name}\nStay Period: ${checkInFormatted} - ${checkOutFormatted}`;
    }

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
    const headerY = boxStartY + 4;

    // Split text to fit within column width
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const roomTextLines = doc.splitTextToSize(roomText, columnWidth);
    const guestNameLines = doc.splitTextToSize(guestName, columnWidth);
    const guestEmailLines = guestEmail
      ? doc.splitTextToSize(guestEmail, columnWidth)
      : [];
    const guestCompanyLines = guestCompany
      ? doc.splitTextToSize(`${guestCompany}`, columnWidth)
      : [];
    const guestGSTLines = guestGST
      ? doc.splitTextToSize(`${guestGST}`, columnWidth)
      : [];

    // Calculate required height
    // Count content lines for each side
    const leftContentLines = Math.max(
      guestNameLines.length +
      guestEmailLines.length +
      guestCompanyLines.length +
      (includeGST && guestGST ? guestGSTLines.length : 0),
      1
    );
    const rightContentLines = Math.max(
      roomTextLines.length,
      1
    );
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

    // Room details section (left side)
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("ROOM DETAILS:", leftColumnX, headerY);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    let contentY = headerY + 5;
    
    // Show Property Name
    doc.text(firstBooking.property_name, leftColumnX, contentY);
    contentY += 6;

    // Only show stay period in ROOM DETAILS section
    doc.text(`Stay Period: ${checkInFormatted} - ${checkOutFormatted}`, leftColumnX, contentY);

    // Right column is now empty or can be used for additional info if needed

    // Start table just a bit below ROOM DETAILS (reduce extra vertical space)
    const tableY = contentY + 8;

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
      doc.text("QTY", pageWidth - 120, yPos + 8);
      doc.text("RATE", pageWidth - 80, yPos + 8);
      doc.text("AMOUNT", pageWidth - 40, yPos + 8);
    };

    drawTableHeader(tableY);

    currentY = tableY + 20;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");

    // Helper function to calculate room price and tax for TAX-INCLUSIVE amounts
    // The final_amount is tax-inclusive, so we extract the base price and tax from it
    const calculateRoomPriceAndTax = (
      finalAmountInclusive: number,
      taxPercentage: number
    ) => {
      // For tax-inclusive calculation:
      // roomPrice = finalAmountInclusive / (1 + taxRate)
      // taxAmount = finalAmountInclusive - roomPrice
      const taxDivisor = 1 + (taxPercentage / 100);
      const roomPrice = taxPercentage > 0 ? finalAmountInclusive / taxDivisor : finalAmountInclusive;
      const taxTotal = finalAmountInclusive - roomPrice;
      // CGST and SGST are equal halves
      const cgst = taxTotal / 2;
      const sgst = taxTotal / 2;

      return {
        roomPrice: Math.round(roomPrice * 100) / 100, // Round to 2 decimals
        taxTotal: Math.round(taxTotal * 100) / 100,
        cgst: Math.round(cgst * 100) / 100,
        sgst: Math.round(sgst * 100) / 100,
      };
    };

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

    // Group rooms by same price for consolidated display
    const roomGroups = new Map();
    const billingMap = new Map(
      billings.map((billing) => [billing.booking_id, billing])
    );

    bookings.forEach((booking) => {
      const billing = billingMap.get(booking.id);
      if (billing) {
        // Use final_amount (tax-inclusive) for the calculation
        const finalAmountInclusive =
          Number(billing.final_amount) || Number(billing.total_amount) || Number(booking.rate) || 0;
        const taxPercentage =
          Number(billing.tax_percentage) || Number(booking.tax_percentage) || 0;
        const { roomPrice } = calculateRoomPriceAndTax(
          finalAmountInclusive,
          taxPercentage
        );

        // Calculate per-night rate (consistent RATE display)
        const nights = Math.max(1, Math.ceil(
          (new Date(booking.check_out_date).getTime() - new Date(booking.check_in_date).getTime()) / (1000 * 60 * 60 * 24)
        ));
        const perNightRate = Math.round((roomPrice / nights) * 100) / 100;

        const key = perNightRate.toString();
        if (!roomGroups.has(key)) {
          roomGroups.set(key, {
            rate: perNightRate,       // Per-night rate (for RATE column)
            totalPrice: roomPrice,    // Total for this room's stay
            count: 0,
            rooms: [],
            nights: nights,
            finalAmount: finalAmountInclusive
          });
        }
        const group = roomGroups.get(key);
        group.count += 1;
        group.rooms.push(booking.room_number);
      }
    });

    const descriptionMaxWidth = pageWidth - 150;

    // Helper function to create ranges from sorted numbers
    const createRanges = (numbers: number[]): string[] => {
      if (numbers.length === 0) return [];

      const ranges: string[] = [];
      let start = numbers[0];
      let end = numbers[0];

      for (let i = 1; i < numbers.length; i++) {
        if (numbers[i] === end + 1) {
          end = numbers[i];
        } else {
          if (start === end) {
            ranges.push(start.toString());
          } else {
            ranges.push(`${start}–${end}`);
          }
          start = numbers[i];
          end = numbers[i];
        }
      }

      // Add the last range
      if (start === end) {
        ranges.push(start.toString());
      } else {
        ranges.push(`${start}–${end}`);
      }

      return ranges;
    };

    // Helper function to get floor ordinal (1st, 2nd, 3rd, etc.)
    const getFloorOrdinal = (floor: number): string => {
      const lastDigit = floor % 10;
      const lastTwoDigits = floor % 100;

      if (lastTwoDigits >= 11 && lastTwoDigits <= 13) {
        return `${floor}th`;
      }

      switch (lastDigit) {
        case 1:
          return `${floor}st`;
        case 2:
          return `${floor}nd`;
        case 3:
          return `${floor}rd`;
        default:
          return `${floor}th`;
      }
    };

    // Fetch all floor data upfront for all bookings
    const allRoomIds = bookings.map((b) => b.room_id).filter(Boolean);
    let roomIdToFloor = new Map<string, number | null>();
    let roomIdToNumber = new Map<string, string>();

    if (allRoomIds.length > 0) {
      try {
        const { data: allRoomsData } = await supabase
          .from("rooms")
          .select("id, room_number, floor")
          .in("id", allRoomIds);

        if (allRoomsData && allRoomsData.length > 0) {
          roomIdToFloor = new Map(
            allRoomsData.map((r) => [r.id, r.floor])
          );
          roomIdToNumber = new Map(
            allRoomsData.map((r) => [r.id, r.room_number])
          );
        }
      } catch (error) {
        console.error("Error fetching floor data for description:", error);
      }
    }

    roomGroups.forEach((group) => {
      const previousY = currentY;
      currentY = checkPageBreak(15);

      if (currentY === 55 && previousY !== 55) {
        drawTableHeader(currentY);
        currentY += 20;
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
      }

      // Build description with floor-based format
      let description = "";

      // Get bookings for this group
      const groupBookings = bookings.filter((b) => group.rooms.includes(b.room_number));

      if (groupBookings.length > 0 && roomIdToFloor.size > 0) {
        // Group rooms by floor
        const floorGroups = new Map<number | null, number[]>();

        groupBookings.forEach((booking) => {
          const floor = roomIdToFloor.get(booking.room_id);
          const roomNumber = roomIdToNumber.get(booking.room_id) || booking.room_number;
          const roomNum = parseInt(roomNumber) || 0;

          if (roomNum > 0) {
            if (!floorGroups.has(floor)) {
              floorGroups.set(floor, []);
            }
            floorGroups.get(floor)!.push(roomNum);
          }
        });

        if (floorGroups.size > 0) {
          // Sort floors in descending order (highest floor first)
          const sortedFloors = Array.from(floorGroups.keys()).sort((a, b) => {
            if (a === null) return 1;
            if (b === null) return -1;
            return b - a;
          });

          // Build description with floor grouping and ranges
          const floorTexts: string[] = [];
          sortedFloors.forEach((floor) => {
            const roomNumbers = floorGroups.get(floor) || [];
            roomNumbers.sort((a, b) => a - b);

            const ranges = createRanges(roomNumbers);
            const floorLabel = floor !== null ? `${getFloorOrdinal(floor)} Floor:` : "Other:";
            floorTexts.push(`${floorLabel} ${ranges.join(", ")}`);
          });

          description = floorTexts.join(", ");
        } else {
          // Fallback if no floor grouping possible
          description = group.count > 1
            ? `Rooms ${group.rooms.join(", ")}`
            : `Room ${group.rooms[0]}`;
        }
      } else {
        // Fallback if no floor data available
        description = group.count > 1
          ? `Rooms ${group.rooms.join(", ")}`
          : `Room ${group.rooms[0]}`;
      }

      // Show stay period below description
      const stayText = `Stay Period: ${checkInFormatted} - ${checkOutFormatted}`;

      const descriptionLines = doc.splitTextToSize(
        description,
        descriptionMaxWidth
      );
      // Calculate total amount: rate × nights × QTY
      const totalAmount = group.rate * group.nights * group.count;

      descriptionLines.forEach((line: string, lineIndex: number) => {
        doc.text(line, 25, currentY);
        currentY += lineIndex === descriptionLines.length - 1 ? 7 : 5;
      });

      // Add stay period detail below description
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.text(stayText, 25, currentY);
      currentY += 7;

      // Reset font for amounts
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);

      // Move back to align with description for qty, rate, amount
      const alignY = currentY - 14;
      doc.text(group.count.toString(), pageWidth - 120, alignY, {
        align: "center",
      });
      // RATE: Per-night rate
      doc.text(
        `Rs. ${group.rate.toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
        pageWidth - 80,
        alignY,
        { align: "center" }
      );
      // AMOUNT: RATE × nights × QTY
      doc.text(
        `Rs. ${totalAmount.toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
        pageWidth - 40,
        alignY,
        { align: "center" }
      );
    });

    // Calculate gross amount (sum of all room prices) - show as subtotal in table
    let grossAmount = 0;
    roomGroups.forEach((group) => {
      grossAmount += group.rate * group.nights * group.count;
    });

    // Show subtotal/gross amount at end of table
    // Add extra space before the grey line
    currentY += 40;
    currentY = checkPageBreak(10);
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

    // Calculate tax according to user's requirements
    // In group mode, calculate tax for each room and sum them up
    // In single mode, calculate tax for the single room
    let totalCgst = 0;
    let totalSgst = 0;
    let taxPercentageForDisplay = 0;

    if (isGroupMode && bookings.length > 1) {
      // Calculate tax for each room and aggregate
      const billingMap = new Map(
        billings.map((billing) => [billing.booking_id, billing])
      );

      bookings.forEach((booking) => {
        const billing = billingMap.get(booking.id);
        if (billing) {
          // Use final_amount (tax-inclusive) for the calculation
          const finalAmountInclusive =
            Number(billing.final_amount) || Number(billing.total_amount) || Number(booking.rate) || 0;
          const taxPercentage =
            Number(billing.tax_percentage) ||
            Number(booking.tax_percentage) ||
            0;
          if (taxPercentage > 0 && finalAmountInclusive > 0) {
            const { cgst, sgst } = calculateRoomPriceAndTax(
              finalAmountInclusive,
              taxPercentage
            );
            totalCgst += cgst;
            totalSgst += sgst;
            // Use the first non-zero tax percentage for display
            if (taxPercentageForDisplay === 0) {
              taxPercentageForDisplay = taxPercentage;
            }
          }
        }
      });
    } else {
      // Single room mode - use final_amount (tax-inclusive)
      const finalAmountForTax =
        Number(aggregatedBilling.final_amount) ||
        Number(aggregatedBilling.total_amount) ||
        Number(firstBooking.rate) ||
        0;
      taxPercentageForDisplay =
        Number(aggregatedBilling.tax_percentage) ||
        Number(firstBooking.tax_percentage) ||
        0;

      if (taxPercentageForDisplay > 0 && finalAmountForTax > 0) {
        const { cgst, sgst } = calculateRoomPriceAndTax(
          finalAmountForTax,
          taxPercentageForDisplay
        );
        totalCgst = cgst;
        totalSgst = sgst;
      }
    }

    // Total is the final_amount (tax-inclusive), tax is already included
    // We just need to show the breakdown for display purposes
    // Use the stored final amount as the source of truth if available to avoid 0.02 rounding errors
    let calculatedTotal =
      aggregatedBilling.final_amount > 0
        ? aggregatedBilling.final_amount
        : grossAmount + totalCgst + totalSgst;

    // Recalculate components to ensure Total = Gross + Tax exactly (ignoring individual item rounding accumulation)
    if (aggregatedBilling.final_amount > 0 && taxPercentageForDisplay > 0) {
      const extraCharges = Number(aggregatedBilling.extra_charge) || 0;

      // Back-calculate taxable amount
      // Total = Gross + Tax + Extra
      // Taxable = Gross + Tax = Total - Extra
      const taxableTotal = calculatedTotal - extraCharges;

      // Gross = Taxable / (1 + Rate)
      const newGross = taxableTotal / (1 + taxPercentageForDisplay / 100);
      const newTaxTotal = taxableTotal - newGross;

      grossAmount = newGross;
      totalCgst = newTaxTotal / 2;
      totalSgst = newTaxTotal / 2;
    }

    // Combined box: left (Bank Details + Payment Summary), right (Summary of Charges)
    currentY = checkPageBreak(40);
    const boxX = 25;
    const summaryBoxWidth = pageWidth - 50;
    const boxY = currentY;
    const colWidth = summaryBoxWidth / 2;
    const rightColX = boxX + colWidth;
    const rowHeight = 6;

    let leftY = boxY;
    let rightY = boxY;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);

    // Right column: Summary of Charges
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("Summary of Charges", rightColX + 2, rightY + 5);
    rightY += rowHeight + 1;
    doc.line(rightColX, rightY, rightColX + colWidth, rightY);

    // Per room price (showing single room rate as per user request)
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);

    // Use the rate from the first booking as the "Per Room Price"
    const perRoomPrice = Number(bookings[0]?.rate) || 0;

    rightY += rowHeight;
    doc.text("Per Room Price:", rightColX + 2, rightY);
    doc.text(
      perRoomPrice.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightY,
      { align: "right" }
    );

    // Gross Amount
    rightY += rowHeight;
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.text("Gross Amt:", rightColX + 2, rightY);
    doc.text(
      grossAmount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightY,
      { align: "right" }
    );

    // Tot.Discount
    rightY += rowHeight;
    doc.text("Tot.Discount:", rightColX + 2, rightY);
    doc.text(
      (Number(aggregatedBilling.discount_amount) || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightY,
      { align: "right" }
    );

    // CGST (always show)
    rightY += rowHeight;
    const halfTaxPercentage = taxPercentageForDisplay > 0 ? taxPercentageForDisplay / 2 : 0;
    const cgstLabel = halfTaxPercentage > 0 ? `CGST (${halfTaxPercentage}%):` : "CGST:";
    doc.text(cgstLabel, rightColX + 2, rightY);
    doc.text(
      totalCgst.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightY,
      { align: "right" }
    );

    // SGST (always show)
    rightY += rowHeight;
    const sgstLabel = halfTaxPercentage > 0 ? `SGST (${halfTaxPercentage}%):` : "SGST:";
    doc.text(sgstLabel, rightColX + 2, rightY);
    doc.text(
      totalSgst.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightY,
      { align: "right" }
    );

    // Add charges (always show)
    rightY += rowHeight;
    doc.text("Add charges:", rightColX + 2, rightY);
    doc.text(
      (Number(aggregatedBilling.extra_charge) || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightY,
      { align: "right" }
    );

    // Separator line before total
    rightY += rowHeight;
    doc.line(rightColX, rightY, rightColX + colWidth, rightY);

    // Total Amt
    rightY += rowHeight;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("Total Amt:", rightColX + 2, rightY);
    doc.text(
      calculatedTotal.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      rightColX + colWidth - 2,
      rightY,
      { align: "right" }
    );

    // Amount in words (just below Total Amt, smaller font)
    const amountInWords = amountToIndianCurrencyWords(calculatedTotal);
    const amountInWordsText = `Amt in words: ${amountInWords} Only`;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    const wordsLines = doc.splitTextToSize(amountInWordsText, colWidth - 4);
    const wordsStartY = rightY + rowHeight - 1;
    wordsLines.forEach((line, index) => {
      doc.text(line, rightColX + 2, wordsStartY + index * (rowHeight - 1));
    });

    // Keep a small margin below words, avoid big empty space
    const rightBottomY = wordsStartY + wordsLines.length * (rowHeight - 1) + 2;

    // Left column: Bank Details (top) + Payment Summary (below)
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("Bank Details", boxX + 2, leftY + 5);
    leftY += rowHeight + 1;
    doc.line(boxX, leftY, boxX + colWidth, leftY);

    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");

    if (
      masterBankDetails.bank_name ||
      masterBankDetails.bank_branch ||
      masterBankDetails.bank_account_number ||
      masterBankDetails.bank_ifsc_code
    ) {
      // Bank Name
      leftY += rowHeight;
      const bankNameText = masterBankDetails.bank_name
        ? `Bank Name : ${masterBankDetails.bank_name}`
        : "Bank Name : -";
      doc.text(bankNameText, boxX + 2, leftY);

      // Branch Name
      leftY += rowHeight;
      const branchText = masterBankDetails.bank_branch
        ? `Branch Name : ${masterBankDetails.bank_branch}`
        : "Branch Name : -";
      doc.text(branchText, boxX + 2, leftY);

      // Account No
      leftY += rowHeight;
      const accountText = masterBankDetails.bank_account_number
        ? `A/c No : ${masterBankDetails.bank_account_number}`
        : "A/c No : -";
      doc.text(accountText, boxX + 2, leftY);

      // IFSC Code
      leftY += rowHeight;
      const ifscText = masterBankDetails.bank_ifsc_code
        ? `IFSC Code : ${masterBankDetails.bank_ifsc_code}`
        : "IFSC Code : -";
      doc.text(ifscText, boxX + 2, leftY);
    } else {
      // No bank info
      leftY += rowHeight;
      doc.text("Bank details not available", boxX + 2, leftY);
    }

    // Small gap before Payment Summary section
    leftY += rowHeight;
    doc.line(boxX, leftY, boxX + colWidth, leftY);

    // Payment Summary header
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    leftY += rowHeight;
    doc.text("Payment Summary", boxX + 2, leftY);
    // Bottom border for Payment Summary heading (like other headings)
    const paymentHeaderBottomY = leftY + 2;
    doc.line(boxX, paymentHeaderBottomY, boxX + colWidth, paymentHeaderBottomY);

    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");

    // Calculate balance due (total amount - advance payment - paid amount)
    const calculatedBalance =
      calculatedTotal -
      (Number(aggregatedBilling.advance_amount) || 0) -
      (Number(aggregatedBilling.paid_amount) || 0);

    let paymentY = leftY + rowHeight;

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
      if (Number(aggregatedBilling.advance_amount) > 0) {
        doc.text(`(-) Advance Payment:`, boxX + 2, paymentY);
        doc.text(
          (Number(aggregatedBilling.advance_amount) || 0).toLocaleString(
            "en-IN",
            {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }
          ),
          boxX + colWidth - 2,
          paymentY,
          { align: "right" }
        );
        paymentY += rowHeight;
      }

      // Paid Amount
      if (Number(aggregatedBilling.paid_amount) > 0) {
        doc.text(`(-) Paid Amount:`, boxX + 2, paymentY);
        doc.text(
          (Number(aggregatedBilling.paid_amount) || 0).toLocaleString(
            "en-IN",
            {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }
          ),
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
      // Get booking details to find room_id
      const { data: booking, error: bookingError } = await supabase
        .from("room_bookings")
        .select("room_id")
        .eq("id", bookingId)
        .single();

      if (bookingError) throw bookingError;

      // Update booking status
      const { error } = await supabase
        .from("room_bookings")
        .update({ status })
        .eq("id", bookingId);

      if (error) throw error;

      // Update room status based on booking status
      let roomStatus = "available";
      if (status === "checked_in") {
        roomStatus = "occupied";
      } else if (status === "checked_out" || status === "cancelled") {
        roomStatus = "available";
      }

      // Update room status
      const { error: roomError } = await supabase
        .from("rooms")
        .update({ status: roomStatus })
        .eq("id", booking.room_id);

      if (roomError) {
        console.error("Error updating room status:", roomError);
      }

      fetchBookings();
      toast({
        title: "Status Updated",
        description: `Booking status updated to ${status.replace(
          "_",
          " "
        )} and room status synced.`,
      });
    } catch (error) {
      console.error("Error updating booking status:", error);
      toast({
        title: "Error",
        description: "Failed to update booking status.",
        variant: "destructive",
      });
    }
  };

  const handleStatusChange = (bookingId: string, newStatus: string) => {
    updateBookingStatus(bookingId, newStatus);
  };

  const deleteBooking = async (booking: GroupedBooking) => {
    if (
      !confirm(
        `Are you sure you want to delete the booking for ${booking.guest_name}? This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      const bookingIds = booking.bookings.map((b) => b.id);

      // Delete from room_billing first (due to foreign key constraint)
      const { error: billingError } = await supabase
        .from("room_billing")
        .delete()
        .in("booking_id", bookingIds);

      if (billingError) {
        console.error("Error deleting billing records:", billingError);
      }

      // Delete from room_bookings
      const { error: bookingError } = await supabase
        .from("room_bookings")
        .delete()
        .in("id", bookingIds);

      if (bookingError) throw bookingError;

      // Update room status to available
      const roomIds = booking.bookings.map((b) => b.room_id);
      const { error: roomError } = await supabase
        .from("rooms")
        .update({ status: "available" })
        .in("id", roomIds);

      if (roomError) {
        console.error("Error updating room status:", roomError);
      }

      toast({
        title: "Booking Deleted",
        description: `Booking for ${booking.guest_name} has been deleted successfully.`,
      });

      fetchBookings();
      fetchExistingBillings();
    } catch (error) {
      console.error("Error deleting booking:", error);
      toast({
        title: "Error",
        description: "Failed to delete booking. Please try again.",
        variant: "destructive",
      });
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
        return "bg-gradient-to-br from-gray-50 to-gray-100 text-gray-800 ring-1 ring-gray-300 font-semibold";
    }
  };

  const today = new Date();
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const weekStart = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

  const stats = {
    total: dataSource.length,
    confirmed: dataSource.filter((booking) => booking.status === "confirmed")
      .length,
    cancelled: dataSource.filter((booking) => booking.status === "cancelled")
      .length,
    today: dataSource.filter(
      (booking) => new Date(booking.created_at) >= todayStart
    ).length,
    thisWeek: dataSource.filter(
      (booking) => new Date(booking.created_at) >= weekStart
    ).length,
  };

  const filteredBookings = dataSource.filter((booking) => {
    const guestName = booking.guest_name || booking.customers?.name || "";
    const guestEmail = booking.guest_email || booking.customers?.email || "";
    const guestPhone = booking.guest_phone || booking.customers?.contact || "";
    const roomNumbers = booking.room_numbers.join(" ");

    const matchesSearch =
      guestName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      roomNumbers.toLowerCase().includes(searchTerm.toLowerCase()) ||
      booking.property_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      guestEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
      guestPhone.includes(searchTerm);

    let matchesFilter = true;
    if (filterStatus === "today") {
      matchesFilter = new Date(booking.created_at) >= todayStart;
    } else if (filterStatus === "week") {
      matchesFilter = new Date(booking.created_at) >= weekStart;
    } else if (filterStatus !== "all") {
      matchesFilter = booking.status === filterStatus;
    }

    return matchesSearch && matchesFilter;
  });

  const handleStatClick = (status: string) => {
    setFilterStatus(status);
    setCurrentPage(1);
  };

  const totalPages = Math.ceil(filteredBookings.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentBookings = filteredBookings.slice(startIndex, endIndex);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterStatus, viewMode]);

  // Show loading state while checking permissions and flags
  if (permissionsLoading || flagLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-pulse">
          <div className="h-4 bg-gradient-to-r from-[#81928d]/20 to-[#81928d]/10 rounded-xl w-48 mx-auto mb-4"></div>
          {/* <div className="text-center text-slate-600">Loading...</div> */}
        </div>
      </div>
    );
  }

  // Don't render anything if room master is disabled (will redirect)
  if (!isRoomMasterEnabled) {
    return null;
  }

  return (
    <PermissionGuard module="room_booking_list" action="view">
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
                  Room <span className="text-[#81928d]">Bookings</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  View and manage all room reservations
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Bed className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">
                      {filteredBookings.length}
                    </span>
                    <span className="text-sm text-slate-300">bookings</span>
                  </div>
                </div>
                {hasPermission("room_booking", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => navigate("/room-booking")}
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
                  <Bed className="h-4 w-4 xl:h-6 xl:w-6 text-[#1e2a23]" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${filterStatus === "confirmed"
              ? "ring-2 ring-blue-500 bg-gradient-to-br from-blue-50 to-blue-100/50 shadow-lg shadow-blue-500/20"
              : "hover:ring-2 hover:ring-blue-300 hover:-translate-y-1"
              }`}
            onClick={() => handleStatClick("confirmed")}
          >
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    Confirmed
                  </p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-blue-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.confirmed}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-blue-500/20 to-blue-500/10 rounded-xl">
                  <CheckCircle className="h-4 w-4 xl:h-6 xl:w-6 text-blue-700" />
                </div>
              </div>
            </CardContent>
          </Card>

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
                  <UserX className="h-4 w-4 xl:h-6 xl:w-6 text-red-700" />
                </div>
              </div>
            </CardContent>
          </Card>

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
                  <Calendar className="h-4 w-4 xl:h-6 xl:w-6 text-purple-700" />
                </div>
              </div>
            </CardContent>
          </Card>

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
                  <TrendingUp className="h-4 w-4 xl:h-6 xl:w-6 text-indigo-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search by guest name, room number, or phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="inline-flex rounded-xl border border-[#81928d]/30 bg-white/80 p-1 shadow-sm shadow-[#81928d]/5">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setViewMode("group")}
                  className={`h-9 px-4 rounded-lg text-sm font-medium transition-all duration-300 ${viewMode === "group"
                    ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-md shadow-[#81928d]/20"
                    : "text-[#1e2a23] hover:text-[#1e2a23]"
                    }`}
                >
                  Group-wise
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setViewMode("single")}
                  className={`h-9 px-4 rounded-lg text-sm font-medium transition-all duration-300 ${viewMode === "single"
                    ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-md shadow-[#81928d]/20"
                    : "text-[#1e2a23] hover:text-[#1e2a23]"
                    }`}
                >
                  Single
                </Button>
              </div>
              <div className="relative group">
                <div className="absolute inset-0 bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="relative appearance-none px-4 py-2.5 pr-10 rounded-xl border border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] text-sm min-w-[160px] bg-white/95 backdrop-blur-sm transition-all duration-300 cursor-pointer hover:border-[#81928d]/60 hover:shadow-lg hover:shadow-[#81928d]/10 hover:-translate-y-0.5 focus:bg-white focus:shadow-xl focus:shadow-[#81928d]/20"
                >
                  <option value="all" className="bg-white text-[#1e2a23] py-2">
                    All Status
                  </option>
                  <option
                    value="confirmed"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Confirmed
                  </option>
                  <option
                    value="checked_in"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Checked In
                  </option>
                  <option
                    value="checked_out"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Checked Out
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
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                  <motion.div
                    className="p-1 rounded-lg bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 ring-1 ring-[#81928d]/20"
                    whileHover={{ scale: 1.1 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ChevronDown className="w-4 h-4 text-[#81928d]" />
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
                <Bed className="h-12 w-12 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                No room bookings found
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                {searchTerm || filterStatus !== "all"
                  ? "Try adjusting your search or filter criteria."
                  : "Room bookings will appear here when created."}
              </p>
            </div>
          ) : (
            <>
              {/* Table Header - Hidden on mobile */}
              <div className="hidden lg:block bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20">
                <div className="grid grid-cols-12 gap-4 p-4 text-sm font-semibold text-[#1e2a23]">
                  <div className="col-span-3">Guest & Room</div>
                  <div className="col-span-2">Contact</div>
                  <div className="col-span-2">Booking Details</div>
                  <div className="col-span-2">Status</div>
                  <div className="col-span-2">Actions</div>
                </div>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-[#81928d]/10">
                {currentBookings.map((booking, index) => (
                  <div
                    key={booking.id}
                    className={`p-4 transition-all duration-300 relative ${booking.bookings.length > 1
                      ? "bg-gradient-to-r from-blue-50 to-indigo-50 border-l-4 border-blue-500 rounded-lg shadow-md hover:shadow-lg mb-2"
                      : index % 2 === 0
                        ? "bg-white hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent"
                        : "bg-slate-50/30 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent"
                      }`}
                  >
                    {/* Group Booking Indicator */}
                    {booking.bookings.length > 1 && (
                      <div className="absolute top-2 right-2 bg-blue-500 text-white text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1.5 shadow-sm">
                        <Users className="w-3.5 h-3.5" />
                        GROUP ({booking.bookings.length})
                      </div>
                    )}
                    {/* Desktop View */}
                    <div className="hidden lg:grid lg:grid-cols-12 lg:gap-4 lg:items-center">
                      {/* Guest & Room */}
                      <div className="col-span-3">
                        <div className="flex items-center gap-2">
                          <div
                            className={`font-semibold ${booking.bookings.length > 1
                              ? "text-blue-900"
                              : "text-gray-900"
                              }`}
                          >
                            {booking.customers?.name || booking.guest_name}
                          </div>
                        </div>
                        {booking.customers?.gst_no && (
                          <div className="text-xs text-blue-700 flex items-center gap-1 mt-1">
                            <Receipt className="w-3 h-3 text-blue-600" />
                            <span className="truncate">
                              {booking.customers.gst_no}
                            </span>
                          </div>
                        )}
                        <div
                          className={`text-sm flex items-center gap-1 mt-1 ${booking.bookings.length > 1
                            ? "text-blue-700 font-medium"
                            : "text-emerald-700"
                            }`}
                        >
                          <Bed className="w-3 h-3" />
                          {booking.room_numbers.length > 1
                            ? `${booking.room_numbers.length
                            } Rooms: ${booking.room_numbers.join(", ")}`
                            : `Room ${booking.room_numbers[0]}`}
                          {booking.bookings.length === 1 &&
                            ` - ${booking.property_name}`}
                        </div>
                        {booking.bookings.length > 1 && (
                          <div className="text-xs text-blue-600 mt-1 flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {booking.adults} adults, {booking.children} children
                            • {booking.property_name}
                          </div>
                        )}
                        <div className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                          <Calendar className="w-3 h-3" />
                          {formatDateToIndian(booking.created_at)}
                        </div>
                      </div>

                      {/* Contact */}
                      <div className="col-span-2">
                        <div className="space-y-1">
                          {(booking.guest_email ||
                            booking.customers?.email) && (
                              <div className="text-sm flex items-center gap-1">
                                <Mail className="w-3 h-3 text-gray-400" />
                                <span className="truncate">
                                  {booking.guest_email ||
                                    booking.customers?.email}
                                </span>
                              </div>
                            )}
                          {(booking.guest_phone ||
                            booking.customers?.contact) && (
                              <div className="text-sm flex items-center gap-1">
                                <Phone className="w-3 h-3 text-gray-400" />
                                <span>
                                  {booking.guest_phone ||
                                    booking.customers?.contact}
                                </span>
                              </div>
                            )}
                          {(booking.guest_whatsapp ||
                            booking.customers?.whatsapp) && (
                              <div className="text-sm flex items-center gap-1">
                                <MessageCircle className="w-3 h-3 text-gray-400" />
                                <span>
                                  {booking.guest_whatsapp ||
                                    booking.customers?.whatsapp}
                                </span>
                              </div>
                            )}
                        </div>
                      </div>

                      {/* Booking Details */}
                      <div className="col-span-2">
                        <div className="text-sm">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-gray-400" />
                            {formatDateToIndian(booking.check_in_date)}
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            to {formatDateToIndian(booking.check_out_date)}
                          </div>
                          {/* <div className="text-xs text-gray-500 mt-1">
                          {booking.adults} adults, {booking.children} children
                        </div> */}
                        </div>
                      </div>

                      {/* Status & Amount */}
                      <div className="col-span-2">
                        <Badge
                          className={`${getStatusColor(
                            booking.status
                          )} capitalize text-xs mb-2`}
                        >
                          {booking.status.replace("_", " ")}
                        </Badge>
                        {/* {booking.bookings.length > 1 && (
                          <div className="text-sm font-semibold text-blue-900 bg-blue-100 px-2 py-1 rounded inline-block">
                            ₹{(booking.total_amount || 0).toLocaleString()}
                          </div>
                        )} */}
                      </div>

                      {/* Actions */}
                      <div className="col-span-3">
                        <div className="flex gap-1 xl:gap-1.5">
                          {/* Primary Action Button */}
                          {hasPermission("room_booking", "edit") &&
                            (() => {
                              const firstBooking = booking.bookings[0];
                              const {
                                billingRecords,
                                unpaidBillings,
                                primaryBilling,
                              } = getBillingInfo(booking);

                              if (!billingRecords.length) {
                                if (!firstBooking) return null;
                                return (
                                  <Button
                                    size="sm"
                                    className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                    disabled={booking.status === "cancelled"}
                                    onClick={() =>
                                      navigate("/create-room-invoice", {
                                        state: { bookingId: firstBooking.id },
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

                              if (!unpaidBillings.length) {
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
                              }

                              if (!primaryBilling) return null;

                              return (
                                <Button
                                  size="sm"
                                  className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                  onClick={() =>
                                    setPaymentModal({
                                      isOpen: true,
                                      billing: primaryBilling,
                                      allBillings: unpaidBillings,
                                    })
                                  }
                                >
                                  <Receipt className="w-3 h-3 xl:w-3.5 xl:h-3.5 mr-1 xl:mr-1.5" />
                                  <span className="hidden xl:inline">
                                    Payment
                                  </span>
                                </Button>
                              );
                            })()}

                          {/* Edit Button */}
                          {hasPermission("room_booking", "edit") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 border-[#81928d]/30 text-[#81928d] hover:bg-[#81928d]/10 transition-all duration-300 rounded-lg font-medium"
                              onClick={() =>
                                setEditModal({
                                  isOpen: true,
                                  booking: booking.bookings[0],
                                  bookings:
                                    viewMode === "group" &&
                                      booking.bookings.length > 1
                                      ? booking.bookings
                                      : undefined,
                                })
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
                              navigate(
                                `/room-booking-view/${booking.bookings[0].id}`
                              )
                            }
                          >
                            <Eye className="w-3 h-3 xl:w-3.5 xl:h-3.5" />
                          </Button>

                          {/* Download Dropdown */}
                          {booking.bookings.some(
                            (b) => existingBillings[b.id]
                          ) && (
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
                                      const isGroupMode =
                                        viewMode === "group" &&
                                        booking.bookings.length > 1;
                                      // Automatically include GST if customer has GST number
                                      const includeGST =
                                        !!booking.customers?.gst_no;

                                      if (isGroupMode) {
                                        // Group mode: get all bookings with billing
                                        const bookingsWithBilling =
                                          booking.bookings.filter(
                                            (b) => existingBillings[b.id]
                                          );
                                        const billings = bookingsWithBilling.map(
                                          (b) => existingBillings[b.id]
                                        );

                                        if (bookingsWithBilling.length > 0) {
                                          generatePDF(
                                            bookingsWithBilling,
                                            billings,
                                            "print",
                                            true,
                                            includeGST
                                          );
                                        }
                                      } else {
                                        // Single mode: use first booking with billing
                                        const firstBookingWithBilling =
                                          booking.bookings.find(
                                            (b) => existingBillings[b.id]
                                          );
                                        if (firstBookingWithBilling)
                                          generatePDF(
                                            firstBookingWithBilling,
                                            existingBillings[
                                            firstBookingWithBilling.id
                                            ],
                                            "print",
                                            false,
                                            includeGST
                                          );
                                      }
                                    }}
                                    className="cursor-pointer"
                                  >
                                    PDF (No Background)
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      const isGroupMode =
                                        viewMode === "group" &&
                                        booking.bookings.length > 1;
                                      // Automatically include GST if customer has GST number
                                      const includeGST =
                                        !!booking.customers?.gst_no;

                                      if (isGroupMode) {
                                        // Group mode: get all bookings with billing
                                        const bookingsWithBilling =
                                          booking.bookings.filter(
                                            (b) => existingBillings[b.id]
                                          );
                                        const billings = bookingsWithBilling.map(
                                          (b) => existingBillings[b.id]
                                        );

                                        if (bookingsWithBilling.length > 0) {
                                          generatePDF(
                                            bookingsWithBilling,
                                            billings,
                                            "download",
                                            true,
                                            includeGST
                                          );
                                        }
                                      } else {
                                        // Single mode: use first booking with billing
                                        const firstBookingWithBilling =
                                          booking.bookings.find(
                                            (b) => existingBillings[b.id]
                                          );
                                        if (firstBookingWithBilling)
                                          generatePDF(
                                            firstBookingWithBilling,
                                            existingBillings[
                                            firstBookingWithBilling.id
                                            ],
                                            "download",
                                            false,
                                            includeGST
                                          );
                                      }
                                    }}
                                    className="cursor-pointer"
                                  >
                                    PDF (With Background)
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => {
                                      const isGroupMode =
                                        viewMode === "group" &&
                                        booking.bookings.length > 1;

                                      if (isGroupMode) {
                                        // Group mode: get all bookings with billing
                                        const bookingsWithBilling =
                                          booking.bookings.filter(
                                            (b) => existingBillings[b.id]
                                          );
                                        const billings = bookingsWithBilling.map(
                                          (b) => existingBillings[b.id]
                                        );

                                        if (bookingsWithBilling.length > 0) {
                                          generateExcel(
                                            bookingsWithBilling,
                                            billings,
                                            true
                                          );
                                        }
                                      } else {
                                        // Single mode: use first booking with billing
                                        const firstBookingWithBilling =
                                          booking.bookings.find(
                                            (b) => existingBillings[b.id]
                                          );
                                        if (firstBookingWithBilling)
                                          generateExcel(
                                            firstBookingWithBilling,
                                            existingBillings[
                                            firstBookingWithBilling.id
                                            ],
                                            false
                                          );
                                      }
                                    }}
                                    className="cursor-pointer"
                                  >
                                    Excel
                                  </DropdownMenuItem>
                                  {/* Commented out: With GST options - GST is now automatically shown if customer has GST number */}
                                  {/* {booking.customers?.gst_no && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onClick={() => {
                                        const isGroupMode =
                                          viewMode === "group" &&
                                          booking.bookings.length > 1;

                                        if (isGroupMode) {
                                          // Group mode: get all bookings with billing
                                          const bookingsWithBilling =
                                            booking.bookings.filter(
                                              (b) => existingBillings[b.id]
                                            );
                                          const billings =
                                            bookingsWithBilling.map(
                                              (b) => existingBillings[b.id]
                                            );

                                          if (bookingsWithBilling.length > 0) {
                                            generatePDF(
                                              bookingsWithBilling,
                                              billings,
                                              "print",
                                              true,
                                              true
                                            );
                                          }
                                        } else {
                                          // Single mode: use first booking with billing
                                          const firstBookingWithBilling =
                                            booking.bookings.find(
                                              (b) => existingBillings[b.id]
                                            );
                                          if (firstBookingWithBilling)
                                            generatePDF(
                                              firstBookingWithBilling,
                                              existingBillings[
                                                firstBookingWithBilling.id
                                              ],
                                              "print",
                                              false,
                                              true
                                            );
                                        }
                                      }}
                                      className="cursor-pointer"
                                    >
                                      With GST (No Background)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => {
                                        const isGroupMode =
                                          viewMode === "group" &&
                                          booking.bookings.length > 1;

                                        if (isGroupMode) {
                                          // Group mode: get all bookings with billing
                                          const bookingsWithBilling =
                                            booking.bookings.filter(
                                              (b) => existingBillings[b.id]
                                            );
                                          const billings =
                                            bookingsWithBilling.map(
                                              (b) => existingBillings[b.id]
                                            );

                                          if (bookingsWithBilling.length > 0) {
                                            generatePDF(
                                              bookingsWithBilling,
                                              billings,
                                              "download",
                                              true,
                                              true
                                            );
                                          }
                                        } else {
                                          // Single mode: use first booking with billing
                                          const firstBookingWithBilling =
                                            booking.bookings.find(
                                              (b) => existingBillings[b.id]
                                            );
                                          if (firstBookingWithBilling)
                                            generatePDF(
                                              firstBookingWithBilling,
                                              existingBillings[
                                                firstBookingWithBilling.id
                                              ],
                                              "download",
                                              false,
                                              true
                                            );
                                        }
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
                              {hasPermission("room_booking", "edit") && (
                                <DropdownMenuItem
                                  onClick={() =>
                                    setStatusModal({ isOpen: true, booking })
                                  }
                                  className="cursor-pointer"
                                >
                                  <UserCheck className="w-4 h-4 mr-2 text-blue-600" />
                                  Update Status
                                </DropdownMenuItem>
                              )}

                              <DropdownMenuItem
                                onClick={() =>
                                  window.open(
                                    `tel:${booking.guest_phone ||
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
                                    `mailto:${booking.guest_email ||
                                    booking.customers?.email
                                    }`
                                  )
                                }
                                className="cursor-pointer"
                              >
                                <Mail className="w-4 h-4 mr-2 text-blue-600" />
                                Email Guest
                              </DropdownMenuItem>

                              <DropdownMenuSeparator />

                              {hasPermission("room_booking", "delete") && (
                                <DropdownMenuItem
                                  onClick={() => deleteBooking(booking)}
                                  className="cursor-pointer text-red-600 hover:text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="w-4 h-4 mr-2" />
                                  Delete Booking
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    </div>

                    {/* Mobile View */}
                    <div className="lg:hidden">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1 min-w-0 pr-2">
                          <h3
                            className={`font-semibold mb-1 ${booking.bookings.length > 1
                              ? "text-blue-900"
                              : "text-gray-900"
                              }`}
                          >
                            {booking.guest_name}
                          </h3>
                          {booking.customers?.gst_no && (
                            <div className="text-xs text-blue-700 flex items-center gap-1 mb-2">
                              <Receipt className="w-3 h-3 text-blue-600" />
                              <span>{booking.customers.gst_no}</span>
                            </div>
                          )}
                          <div
                            className={`text-sm flex items-center gap-1 mt-1 ${booking.bookings.length > 1
                              ? "text-blue-700 font-medium"
                              : "text-emerald-700"
                              }`}
                          >
                            <Bed className="w-3 h-3" />
                            {booking.room_numbers.length > 1
                              ? `${booking.room_numbers.length
                              } Rooms: ${booking.room_numbers.join(", ")}`
                              : `Room ${booking.room_numbers[0]}`}
                          </div>
                          <div className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                            <Calendar className="w-3 h-3" />
                            {formatDateToIndian(booking.check_in_date)} -{" "}
                            {formatDateToIndian(booking.check_out_date)}
                          </div>
                          {booking.bookings.length > 1 && (
                            <div className="bg-blue-50 rounded-md p-2 mt-2 border border-blue-200">
                              <div className="text-xs text-blue-700 font-medium flex items-center gap-1">
                                <Users className="w-3 h-3" />
                                {booking.adults} adults, {booking.children}{" "}
                                children
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col gap-1.5 flex-shrink-0 items-end">
                          <Badge
                            className={`${getStatusColor(
                              booking.status
                            )} capitalize text-xs`}
                          >
                            {booking.status.replace("_", " ")}
                          </Badge>
                          {booking.bookings.length > 1 && (
                            <div className="text-sm font-semibold text-blue-900 bg-blue-100 px-2 py-1 rounded">
                              ₹{(booking.total_amount || 0).toLocaleString()}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 text-sm mb-3">
                        {(booking.guest_email || booking.customers?.email) && (
                          <div className="flex items-center gap-2">
                            <Mail className="w-4 h-4 text-gray-400" />
                            <span className="truncate">
                              {booking.guest_email || booking.customers?.email}
                            </span>
                          </div>
                        )}
                        {(booking.guest_phone ||
                          booking.customers?.contact) && (
                            <div className="flex items-center gap-2">
                              <Phone className="w-4 h-4 text-gray-400" />
                              <span>
                                {booking.guest_phone ||
                                  booking.customers?.contact}
                              </span>
                            </div>
                          )}
                        <div className="text-xs text-gray-500">
                          {booking.adults} adults, {booking.children} children
                        </div>
                      </div>

                      <div className="flex gap-2">
                        {/* Primary Action Button */}
                        {hasPermission("room_booking", "edit") &&
                          (() => {
                            const firstBooking = booking.bookings[0];
                            const {
                              billingRecords,
                              unpaidBillings,
                              primaryBilling,
                            } = getBillingInfo(booking);

                            if (!billingRecords.length) {
                              if (!firstBooking) return null;
                              return (
                                <Button
                                  size="sm"
                                  className="flex-1 text-xs bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                  disabled={booking.status === "cancelled"}
                                  onClick={() =>
                                    navigate("/create-room-invoice", {
                                      state: { bookingId: firstBooking.id },
                                    })
                                  }
                                >
                                  <Receipt className="w-3.5 h-3.5 mr-1.5" />
                                  Invoice
                                </Button>
                              );
                            }

                            if (!unpaidBillings.length) {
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
                            }

                            if (!primaryBilling) return null;

                            return (
                              <Button
                                size="sm"
                                className="flex-1 text-xs bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                onClick={() =>
                                  setPaymentModal({
                                    isOpen: true,
                                    billing: primaryBilling,
                                    allBillings: unpaidBillings,
                                  })
                                }
                              >
                                <Receipt className="w-3.5 h-3.5 mr-1.5" />
                                Payment
                              </Button>
                            );
                          })()}

                        {/* Edit Button */}
                        {hasPermission("room_booking", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs px-2 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                            onClick={() =>
                              setEditModal({
                                isOpen: true,
                                booking: booking.bookings[0],
                                bookings:
                                  viewMode === "group" &&
                                    booking.bookings.length > 1
                                    ? booking.bookings
                                    : undefined,
                              })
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
                            navigate(
                              `/room-booking-view/${booking.bookings[0].id}`
                            )
                          }
                        >
                          <Eye className="w-3.5 h-3.5 text-[#81928d]" />
                        </Button>

                        {/* Download Dropdown */}
                        {booking.bookings.some(
                          (b) => existingBillings[b.id]
                        ) && (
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
                                    const isGroupMode =
                                      viewMode === "group" &&
                                      booking.bookings.length > 1;
                                    // Automatically include GST if customer has GST number
                                    const includeGST =
                                      !!booking.customers?.gst_no;

                                    if (isGroupMode) {
                                      // Group mode: get all bookings with billing
                                      const bookingsWithBilling =
                                        booking.bookings.filter(
                                          (b) => existingBillings[b.id]
                                        );
                                      const billings = bookingsWithBilling.map(
                                        (b) => existingBillings[b.id]
                                      );

                                      if (bookingsWithBilling.length > 0) {
                                        generatePDF(
                                          bookingsWithBilling,
                                          billings,
                                          "print",
                                          true,
                                          includeGST
                                        );
                                      }
                                    } else {
                                      // Single mode: use first booking with billing
                                      const firstBookingWithBilling =
                                        booking.bookings.find(
                                          (b) => existingBillings[b.id]
                                        );
                                      if (firstBookingWithBilling)
                                        generatePDF(
                                          firstBookingWithBilling,
                                          existingBillings[
                                          firstBookingWithBilling.id
                                          ],
                                          "print",
                                          false,
                                          includeGST
                                        );
                                    }
                                  }}
                                  className="cursor-pointer"
                                >
                                  PDF (No Background)
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => {
                                    const isGroupMode =
                                      viewMode === "group" &&
                                      booking.bookings.length > 1;
                                    // Automatically include GST if customer has GST number
                                    const includeGST =
                                      !!booking.customers?.gst_no;

                                    if (isGroupMode) {
                                      // Group mode: get all bookings with billing
                                      const bookingsWithBilling =
                                        booking.bookings.filter(
                                          (b) => existingBillings[b.id]
                                        );
                                      const billings = bookingsWithBilling.map(
                                        (b) => existingBillings[b.id]
                                      );

                                      if (bookingsWithBilling.length > 0) {
                                        generatePDF(
                                          bookingsWithBilling,
                                          billings,
                                          "download",
                                          true,
                                          includeGST
                                        );
                                      }
                                    } else {
                                      // Single mode: use first booking with billing
                                      const firstBookingWithBilling =
                                        booking.bookings.find(
                                          (b) => existingBillings[b.id]
                                        );
                                      if (firstBookingWithBilling)
                                        generatePDF(
                                          firstBookingWithBilling,
                                          existingBillings[
                                          firstBookingWithBilling.id
                                          ],
                                          "download",
                                          false,
                                          includeGST
                                        );
                                    }
                                  }}
                                  className="cursor-pointer"
                                >
                                  PDF (With Background)
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => {
                                    const isGroupMode =
                                      viewMode === "group" &&
                                      booking.bookings.length > 1;

                                    if (isGroupMode) {
                                      // Group mode: get all bookings with billing
                                      const bookingsWithBilling =
                                        booking.bookings.filter(
                                          (b) => existingBillings[b.id]
                                        );
                                      const billings = bookingsWithBilling.map(
                                        (b) => existingBillings[b.id]
                                      );

                                      if (bookingsWithBilling.length > 0) {
                                        generateExcel(
                                          bookingsWithBilling,
                                          billings,
                                          true
                                        );
                                      }
                                    } else {
                                      // Single mode: use first booking with billing
                                      const firstBookingWithBilling =
                                        booking.bookings.find(
                                          (b) => existingBillings[b.id]
                                        );
                                      if (firstBookingWithBilling)
                                        generateExcel(
                                          firstBookingWithBilling,
                                          existingBillings[
                                          firstBookingWithBilling.id
                                          ],
                                          false
                                        );
                                    }
                                  }}
                                  className="cursor-pointer"
                                >
                                  Excel (Kacha Bill)
                                </DropdownMenuItem>
                                {/* Commented out: With GST options - GST is now automatically shown if customer has GST number */}
                                {/* {booking.customers?.gst_no && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => {
                                      const isGroupMode =
                                        viewMode === "group" &&
                                        booking.bookings.length > 1;

                                      if (isGroupMode) {
                                        // Group mode: get all bookings with billing
                                        const bookingsWithBilling =
                                          booking.bookings.filter(
                                            (b) => existingBillings[b.id]
                                          );
                                        const billings =
                                          bookingsWithBilling.map(
                                            (b) => existingBillings[b.id]
                                          );

                                        if (bookingsWithBilling.length > 0) {
                                          generatePDF(
                                            bookingsWithBilling,
                                            billings,
                                            "print",
                                            true,
                                            true
                                          );
                                        }
                                      } else {
                                        // Single mode: use first booking with billing
                                        const firstBookingWithBilling =
                                          booking.bookings.find(
                                            (b) => existingBillings[b.id]
                                          );
                                        if (firstBookingWithBilling)
                                          generatePDF(
                                            firstBookingWithBilling,
                                            existingBillings[
                                              firstBookingWithBilling.id
                                            ],
                                            "print",
                                            false,
                                            true
                                          );
                                      }
                                    }}
                                    className="cursor-pointer"
                                  >
                                    With GST (No Background)
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      const isGroupMode =
                                        viewMode === "group" &&
                                        booking.bookings.length > 1;

                                      if (isGroupMode) {
                                        // Group mode: get all bookings with billing
                                        const bookingsWithBilling =
                                          booking.bookings.filter(
                                            (b) => existingBillings[b.id]
                                          );
                                        const billings =
                                          bookingsWithBilling.map(
                                            (b) => existingBillings[b.id]
                                          );

                                        if (bookingsWithBilling.length > 0) {
                                          generatePDF(
                                            bookingsWithBilling,
                                            billings,
                                            "download",
                                            true,
                                            true
                                          );
                                        }
                                      } else {
                                        // Single mode: use first booking with billing
                                        const firstBookingWithBilling =
                                          booking.bookings.find(
                                            (b) => existingBillings[b.id]
                                          );
                                        if (firstBookingWithBilling)
                                          generatePDF(
                                            firstBookingWithBilling,
                                            existingBillings[
                                              firstBookingWithBilling.id
                                            ],
                                            "download",
                                            false,
                                            true
                                          );
                                      }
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
                            {hasPermission("room_booking", "edit") && (
                              <DropdownMenuItem
                                onClick={() =>
                                  setStatusModal({ isOpen: true, booking })
                                }
                                className="cursor-pointer"
                              >
                                <UserCheck className="w-4 h-4 mr-2 text-blue-600" />
                                Update Status
                              </DropdownMenuItem>
                            )}

                            <DropdownMenuItem
                              onClick={() =>
                                window.open(
                                  `tel:${booking.guest_phone ||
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
                                  `mailto:${booking.guest_email ||
                                  booking.customers?.email
                                  }`
                                )
                              }
                              className="cursor-pointer"
                            >
                              <Mail className="w-4 h-4 mr-2 text-blue-600" />
                              Email Guest
                            </DropdownMenuItem>

                            <DropdownMenuSeparator />

                            {hasPermission("room_booking", "delete") && (
                              <DropdownMenuItem
                                onClick={() => deleteBooking(booking)}
                                className="cursor-pointer text-red-600 hover:text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="w-4 h-4 mr-2" />
                                Delete Booking
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </div>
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
          onClose={() =>
            setPaymentModal({ isOpen: false, billing: null, allBillings: [] })
          }
          billing={paymentModal.billing}
          allBillings={paymentModal.allBillings}
          onPaymentUpdated={() => {
            fetchExistingBillings();
            setPaymentModal({ isOpen: false, billing: null, allBillings: [] });
          }}
        />

        <EditRoomBookingModal
          isOpen={editModal.isOpen}
          onClose={() =>
            setEditModal({ isOpen: false, booking: null, bookings: undefined })
          }
          booking={editModal.booking}
          bookings={editModal.bookings}
          onBookingUpdated={() => {
            fetchBookings();
            fetchExistingBillings();
            setEditModal({ isOpen: false, booking: null, bookings: undefined });
          }}
        />

        {/* Status Update Modal */}
        {statusModal.isOpen && statusModal.booking && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-96 max-w-[90vw]">
              <h3 className="text-lg font-semibold mb-4">
                Update Booking Status
              </h3>
              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-2">
                  Guest: {statusModal.booking.guest_name}
                </p>
                <p className="text-sm text-gray-600 mb-4">
                  Room(s): {statusModal.booking.room_numbers.join(", ")}
                </p>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Status:
                </label>
                <select
                  value={statusModal.booking.status}
                  onChange={(e) => {
                    statusModal.booking.bookings.forEach((b) =>
                      handleStatusChange(b.id, e.target.value)
                    );
                    setStatusModal({ isOpen: false, booking: null });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="checked_in">Check-In</option>
                  <option value="checked_out">Check-Out</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div className="flex gap-3 justify-end">
                <Button
                  variant="outline"
                  onClick={() =>
                    setStatusModal({ isOpen: false, booking: null })
                  }
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PermissionGuard>
  );
};

export default RoomBookingsList;
