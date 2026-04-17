import React, { useState, useEffect, useMemo, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DateFilter,
  DateRange,
  filterByDateRange,
} from "@/components/ui/date-filter";
import { supabase } from "@/integrations/supabase/client";
import jsPDF from "jspdf";
import * as XLSX from "xlsx";
import {
  BarChart3,
  TrendingUp,
  Download,
  Calendar,
  DollarSign,
  Users,
  Bed,
  Building,
  MapPin,
  Star,
  Filter,
  FileSpreadsheet,
  Search,
  FileText,
  Activity,
  Receipt,
  ChevronLeft,
  ChevronRight,
  User2Icon,
  UserCheck,
  Printer,
} from "lucide-react";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateTimeToIndian, formatDateToIndian } from "@/utils/dateFormat";

interface Property {
  id: string;
  name: string;
  code: string;
  type: string;
  category: string;
  star_rating: number;
  city: string;
  state: string;
  country: string;
  original_price: number;
  final_price: number;
  is_active: boolean;
  created_at: string;
}

interface PropertyBooking {
  id: string;
  property_name: string;
  customer_name: string;
  check_in_date: string;
  check_out_date: string;
  rate: number;
  status: string;
  created_at: string;
}

interface PropertySummaryStats {
  totalProperties: number;
  activeProperties: number;
  totalBookings: number;
  totalRevenue: number;
  averageRate: number;
  occupancyRate: number;
  byType: Record<string, number>;
  byCategory: Record<string, number>;
  byCity: Record<string, number>;
}

interface BillingRecord {
  id: string;
  booking_id: string;
  bill_number?: string;
  invoice_number?: string;
  bill_no?: string;
  billing_number?: string;
  receipt_number?: string;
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

interface BillingStats {
  totalBills: number;
  totalRevenue: number;
  paidAmount: number;
  pendingAmount: number;
  averageBillAmount: number;
}

interface Lead {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  source: string;
  status: string;
  priority: string;
  budget?: number;
  notes?: string;
  created_at: string;
  updated_at: string;
}

interface LeadsStats {
  totalLeads: number;
  newLeads: number;
  qualifiedLeads: number;
  convertedLeads: number;
  conversionRate: number;
  averageBudget: number;
}

const extractBillSequenceNumber = (value: unknown): number | null => {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;
  const numberGroups = text.match(/\d+/g);
  if (!numberGroups || numberGroups.length === 0) return null;
  const sequence = Number(numberGroups[numberGroups.length - 1]);
  return Number.isFinite(sequence) ? sequence : null;
};

const resolveBillSequenceNumber = (record: any): number | null => {
  if (!record) return null;
  const candidates = [
    record.bill_number,
    record.invoice_number,
    record.bill_no,
    record.billing_number,
    record.receipt_number,
  ];

  for (const candidate of candidates) {
    const seq = extractBillSequenceNumber(candidate);
    if (seq != null) return seq;
  }
  return null;
};

const StatCard: React.FC<{
  title: string;
  value: string | number;
  icon: React.ElementType;
  color?: string;
  format?: "currency" | "percentage" | "number";
  trend?: { value: number; isPositive: boolean };
}> = ({
  title,
  value,
  icon: Icon,
  color = "text-[#1e2a23]",
  format = "number",
  trend,
}) => {
  const formatValue = () => {
    switch (format) {
      case "currency":
        return `₹${Number(value).toLocaleString()}`;
      case "percentage":
        return `${value}%`;
      default:
        return value.toString();
    }
  };

  return (
    <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-[#81928d]/30 hover:-translate-y-1">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-600">{title}</p>
            <div className="flex items-center gap-2 mt-2">
              <p
                className={`text-2xl font-bold ${color}`}
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                {formatValue()}
              </p>
              {trend && (
                <div
                  className={`flex items-center text-xs px-2 py-1 rounded-full ${
                    trend.isPositive
                      ? "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-red-100 text-red-700 ring-1 ring-red-200"
                  }`}
                >
                  <TrendingUp
                    className={`h-3 w-3 mr-1 ${
                      trend.isPositive ? "" : "rotate-180"
                    }`}
                  />
                  {Math.abs(trend.value)}%
                </div>
              )}
            </div>
          </div>
          <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl">
            <Icon className={`h-6 w-6 ${color}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const PropertySummaryReport: React.FC = () => {
  const [properties, setProperties] = useState<Property[]>([]);
  const [bookings, setBookings] = useState<PropertyBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const [filterStatus, setFilterStatus] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [customDateRange, setCustomDateRange] = useState<DateRange>({
    from: "",
    to: "",
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(20);
  const [stats, setStats] = useState<PropertySummaryStats>({
    totalProperties: 0,
    activeProperties: 0,
    totalBookings: 0,
    totalRevenue: 0,
    averageRate: 0,
    occupancyRate: 0,
    byType: {},
    byCategory: {},
    byCity: {},
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);

      // Fetch properties
      const { data: propertiesData, error: propertiesError } = await supabase
        .from("properties_admin")
        .select("*")
        .eq("is_deleted", false);

      if (propertiesError) throw propertiesError;

      // Fetch bookings
      const { data: bookingsData, error: bookingsError } = await supabase
        .from("property_bookings")
        .select("*");

      if (bookingsError) throw bookingsError;

      // Fetch billing data
      const { data: billingData, error: billingError } = await supabase
        .from("property_billing")
        .select("*");

      if (billingError) throw billingError;

      // Fetch company configuration
      const { data: companyData, error: companyError } = await supabase
        .from("company_configuration")
        .select("setting_key, setting_value");

      if (companyError) console.warn("Company config not found:", companyError);

      const config: any = {};
      companyData?.forEach((item) => {
        config[item.setting_key] = item.setting_value;
      });
      setCompanyConfig(config);

      setProperties(propertiesData || []);
      setBookings(bookingsData || []);

      // Calculate comprehensive stats
      const totalProperties = propertiesData?.length || 0;
      const activeProperties =
        propertiesData?.filter((p) => p.is_active).length || 0;
      const totalBookings = bookingsData?.length || 0;
      const totalRevenue =
        billingData?.reduce((sum, b) => sum + (b.paid_amount || 0), 0) || 0;
      const averageRate = totalBookings > 0 ? totalRevenue / totalBookings : 0;
      const occupancyRate =
        totalProperties > 0 ? (totalBookings / totalProperties) * 100 : 0;

      // Group by type, category, and city
      const byType =
        propertiesData?.reduce((acc, p) => {
          acc[p.type] = (acc[p.type] || 0) + 1;
          return acc;
        }, {} as Record<string, number>) || {};

      const byCategory =
        propertiesData?.reduce((acc, p) => {
          acc[p.category] = (acc[p.category] || 0) + 1;
          return acc;
        }, {} as Record<string, number>) || {};

      const byCity =
        propertiesData?.reduce((acc, p) => {
          acc[p.city] = (acc[p.city] || 0) + 1;
          return acc;
        }, {} as Record<string, number>) || {};

      setStats({
        totalProperties,
        activeProperties,
        totalBookings,
        totalRevenue,
        averageRate,
        occupancyRate,
        byType,
        byCategory,
        byCity,
      });
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  // Apply filters
  let filteredProperties = properties.filter((property) => {
    const matchesSearch =
      property.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      property.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      property.city.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      filterStatus === "all" ||
      (filterStatus === "active" && property.is_active) ||
      (filterStatus === "inactive" && !property.is_active);

    return matchesSearch && matchesStatus;
  });

  // Apply date filter
  filteredProperties = filterByDateRange(
    filteredProperties,
    "created_at",
    dateFilter,
    customDateRange
  );

  // Update total count
  const totalFilteredCount = filteredProperties.length;

  // Apply pagination
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedProperties = filteredProperties.slice(startIndex, endIndex);
  const totalPages = Math.ceil(totalFilteredCount / itemsPerPage);

  // Reset to first page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterStatus, dateFilter, customDateRange]);

  const downloadPDF = async (mode: "print" | "download" = "download") => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.width;
      const pageHeight = doc.internal.pageSize.height;

      // Load background image only for download mode
      let backgroundImg = null;
      if (mode === "download") {
        try {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.src = "/JalsaInn.jpeg";
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });
          backgroundImg = img;
        } catch (error) {
          console.warn("Could not load background image:", error);
        }
      }

      // Function to add background to current page
      const addBackgroundToCurrentPage = () => {
        if (backgroundImg) {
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
        }
      };

      // Add background to first page
      addBackgroundToCurrentPage();

      // Report Info Box
      doc.setFillColor(245, 245, 245);
      doc.rect(20, 55, pageWidth - 40, 35, "F");
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.5);
      doc.rect(20, 55, pageWidth - 40, 35);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(9);
      doc.text(`Report: Property Summary`, 25, 65);
      doc.text(`Generated on: ${formatDateToIndian(new Date())}`, 25, 72);

      // Build filter text with both date and status filters
      const filterParts = [];
      if (dateFilter !== "all") {
        filterParts.push(dateFilter);
      } else {
        filterParts.push("All Time");
      }
      if (filterStatus !== "all") {
        filterParts.push(
          filterStatus === "active"
            ? "Active Properties"
            : "Inactive Properties"
        );
      }

      doc.text(`Filter: ${filterParts.join(", ")}`, 25, 79);

      // Summary Stats
      doc.setFillColor(248, 250, 252);
      doc.rect(20, 95, pageWidth - 40, 30, "F");
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, 95, pageWidth - 40, 30);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Summary Statistics", 25, 107);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Total Properties: ${stats.totalProperties}`, 25, 115);
      doc.text(`Active Properties: ${stats.activeProperties}`, 25, 121);
      doc.text(
        `Total Bookings: ${stats.totalBookings}`,
        pageWidth / 2 + 10,
        115
      );
      doc.text(
        `Total Revenue: Rs.${stats.totalRevenue.toLocaleString()}`,
        pageWidth / 2 + 10,
        121
      );

      // Properties Table
      const tableData = filteredProperties.map((property) => [
        property.name || "",
        property.code || "",
        `${property.city || ""}, ${property.state || ""}`,
        `Rs.${property.final_price?.toLocaleString() || 0}`,
        property.star_rating?.toString() || "N/A",
        property.is_active ? "Active" : "Inactive",
      ]);

      // Simple table without autoTable
      let yPosition = 135;

      // Table headers
      doc.setFillColor(100, 100, 100);
      doc.rect(20, yPosition, pageWidth - 40, 10, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");

      const headers = [
        "Property Name",
        "Code",
        "Location",
        "Price",
        "Rating",
        "Status",
      ];
      const colWidth = (pageWidth - 40) / headers.length;

      headers.forEach((header, index) => {
        doc.text(header, 22 + index * colWidth, yPosition + 7);
      });

      yPosition += 15;

      // Table rows
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "normal");

      tableData.forEach((row, rowIndex) => {
        if (yPosition > 250) {
          // New page if needed
          doc.addPage();
          addBackgroundToCurrentPage(); // Add background to new page
          yPosition = 60; // Start below header area

          // Re-add table headers on new page
          doc.setFillColor(100, 100, 100);
          doc.rect(20, yPosition, pageWidth - 40, 10, "F");
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(8);
          doc.setFont("helvetica", "bold");

          headers.forEach((header, index) => {
            doc.text(header, 22 + index * colWidth, yPosition + 7);
          });

          yPosition += 15;
          doc.setTextColor(0, 0, 0);
          doc.setFont("helvetica", "normal");
        }

        row.forEach((cell, cellIndex) => {
          const text = doc.splitTextToSize(cell, colWidth - 4);
          doc.text(text, 22 + cellIndex * colWidth, yPosition + 5);
        });

        yPosition += 12;
      });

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
    } catch (error) {
      console.error("Error generating PDF:", error);
      alert("Error generating PDF. Please try again.");
    }
  };

  const downloadExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const summaryData = [
        ["Property Summary Report"],
        ["Generated on:", formatDateToIndian(new Date())],
        ["Company:", companyConfig.company_name || "MEADOW DE JALSA"],
        ["Filter:", dateFilter === "all" ? "All Time" : dateFilter],
        [],
        ["Summary Statistics"],
        ["Total Properties", stats.totalProperties],
        ["Active Properties", stats.activeProperties],
        ["Total Bookings", stats.totalBookings],
        ["Total Revenue", `Rs.${stats.totalRevenue.toLocaleString()}`],
        [],
        ["Property Details"],
      ];

      const propertyHeaders = [
        "Property Name",
        "Code",
        "Location",
        "Price",
        "Rating",
        "Status",
      ];
      const propertyData = filteredProperties.map((property) => [
        property.name || "",
        property.code || "",
        `${property.city || ""}, ${property.state || ""}`,
        property.final_price || 0,
        property.star_rating || "N/A",
        property.is_active ? "Active" : "Inactive",
      ]);

      const allData = [...summaryData, propertyHeaders, ...propertyData];
      const ws = XLSX.utils.aoa_to_sheet(allData);

      ws["!cols"] = [
        { wch: 25 },
        { wch: 15 },
        { wch: 20 },
        { wch: 15 },
        { wch: 10 },
        { wch: 12 },
      ];

      XLSX.utils.book_append_sheet(wb, ws, "Property Summary");
      const filename = `Property_Summary_Report_${
        new Date().toISOString().split("T")[0]
      }.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (error) {
      console.error("Error generating Excel:", error);
      alert("Error generating Excel file. Please try again.");
    }
  };

  const printReport = () => {
    const printContent = `
      <html>
        <head>
          <title>Property Summary Report</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            .header { background: #81928d; color: white; padding: 20px; text-align: center; }
            .stats { margin: 20px 0; }
            .stat-item { display: inline-block; margin: 10px 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #81928d; color: white; }
            @media print { body { margin: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${companyConfig.company_name || "Property Summary Report"}</h1>
            <p>Generated on: ${formatDateToIndian(new Date())}</p>
            ${
              companyConfig.company_address
                ? `<p>${companyConfig.company_address}</p>`
                : ""
            }
          </div>
          
          <div class="stats">
            <h2>Summary Statistics</h2>
            <div class="stat-item"><strong>Total Properties:</strong> ${
              stats.totalProperties
            }</div>
            <div class="stat-item"><strong>Active Properties:</strong> ${
              stats.activeProperties
            }</div>
            <div class="stat-item"><strong>Total Bookings:</strong> ${
              stats.totalBookings
            }</div>
            <div class="stat-item"><strong>Paid Amount:</strong> Rs.${stats.totalRevenue.toLocaleString()}</div>
          </div>
          
          <table>
            <thead>
              <tr>
                <th>Property Name</th>
                <th>Code</th>
                <th>Location</th>
                <th>Price</th>
                <th>Rating</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${filteredProperties
                .map(
                  (property) => `
                <tr>
                  <td>${property.name}</td>
                  <td>${property.code}</td>
                  <td>${property.city}, ${property.state}</td>
                  <td>Rs.${property.final_price?.toLocaleString() || 0}</td>
                  <td>${property.star_rating || "N/A"}</td>
                  <td>${property.is_active ? "Active" : "Inactive"}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </body>
      </html>
    `;

    const printWindow = window.open("", "_blank");
    printWindow?.document.write(printContent);
    printWindow?.document.close();
    printWindow?.print();
  };

  return (
    <div className="space-y-6">
      {/* Statistics Cards */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Properties"
          value={stats.totalProperties}
          icon={Building}
          color="text-[#1e2a23]"
        />
        <StatCard
          title="Active Properties"
          value={stats.activeProperties}
          icon={Bed}
          color="text-emerald-700"
        />
        <StatCard
          title="Total Bookings"
          value={stats.totalBookings}
          icon={Users}
          color="text-indigo-700"
        />
        <StatCard
          title="Paid Amount"
          value={stats.totalRevenue}
          icon={DollarSign}
          color="text-amber-700"
          format="currency"
        />
      </div>

      {/* Enhanced Filters */}
      <Card className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col xl:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search properties by name, code, or city..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 w-full h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="h-11 border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] rounded-xl min-w-[160px]">
                  <SelectValue placeholder="Filter by Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active Properties</SelectItem>
                  <SelectItem value="inactive">Inactive Properties</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button className="flex items-center gap-2 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white px-4 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all duration-300 font-medium">
                      <Download className="h-4 w-4" />
                      <span className="hidden sm:inline">PDF</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                      onClick={() => downloadPDF("print")}
                      className="cursor-pointer"
                    >
                      {/* <Printer className="w-4 h-4 mr-2 text-[#81928d]" /> */}
                      (No Background)
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => downloadPDF("download")}
                      className="cursor-pointer"
                    >
                      {/* <Download className="w-4 h-4 mr-2 text-[#81928d]" /> */}
                      (With Background)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  onClick={downloadExcel}
                  variant="outline"
                  className="flex items-center gap-2 border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] px-4 py-2.5 rounded-xl transition-all duration-300"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#81928d]" />
                  <span className="hidden sm:inline">Excel</span>
                </Button>
              </div>
            </div>
          </div>
          <div className="flex items-center">
            <DateFilter
              value={dateFilter}
              onChange={setDateFilter}
              customRange={customDateRange}
              onCustomRangeChange={setCustomDateRange}
            />
          </div>
        </div>
      </Card>

      {/* Enhanced Properties Table */}
      <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
        {paginatedProperties.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
              <Building className="h-12 w-12 text-[#81928d]" />
            </div>
            <h3
              className="text-xl font-semibold text-[#1e2a23] mb-2"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              No properties found
            </h3>
            <p className="text-slate-600 max-w-md mx-auto">
              Try adjusting your search or filter criteria
            </p>
          </div>
        ) : (
          <>
            {/* Table Header */}
            <div className="bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20 p-3 xl:p-4">
              <div className="grid grid-cols-12 gap-2 xl:gap-4 text-xs xl:text-sm font-semibold text-[#1e2a23]">
                <div className="col-span-1 text-center">#</div>
                <div className="col-span-3">Property</div>
                <div className="col-span-2">Location</div>
                <div className="col-span-2">Price</div>
                <div className="col-span-2">Rating</div>
                <div className="col-span-2">Status</div>
              </div>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-[#81928d]/10">
              {paginatedProperties.map((property, index) => (
                <div
                  key={property.id}
                  className={`p-4 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent transition-all duration-300 ${
                    index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                  }`}
                >
                  <div className="grid grid-cols-12 gap-2 xl:gap-4 items-center">
                    {/* Index Number */}
                    <div className="col-span-1 flex justify-center">
                      <div className="flex items-center justify-center w-6 h-6 xl:w-8 xl:h-8 rounded-lg bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 ring-1 ring-[#81928d]/30">
                        <span className="text-xs xl:text-sm font-bold text-[#1e2a23]">
                          {startIndex + index + 1}
                        </span>
                      </div>
                    </div>

                    {/* Property Details */}
                    <div className="col-span-3">
                      <div className="font-semibold text-[#1e2a23] text-sm xl:text-base">
                        {property.name}
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        {property.type} • {property.category}
                      </div>
                      <div className="mt-1">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 text-[#1e2a23] ring-1 ring-[#81928d]/20">
                          {property.code}
                        </span>
                      </div>
                    </div>

                    {/* Location */}
                    <div className="col-span-2">
                      <div className="flex items-center text-slate-700 text-xs xl:text-sm">
                        <MapPin className="h-3 w-3 xl:h-4 xl:w-4 mr-1 xl:mr-2 text-[#81928d] flex-shrink-0" />
                        <span className="truncate">
                          {property.city}, {property.state}
                        </span>
                      </div>
                    </div>

                    {/* Price */}
                    <div className="col-span-2">
                      <div className="font-semibold text-[#1e2a23] text-sm xl:text-base">
                        ₹{property.final_price?.toLocaleString() || 0}
                      </div>
                      {property.original_price !== property.final_price && (
                        <div className="text-xs text-slate-500 line-through">
                          ₹{property.original_price?.toLocaleString() || 0}
                        </div>
                      )}
                    </div>

                    {/* Rating */}
                    <div className="col-span-2">
                      <div className="flex items-center">
                        <Star className="h-3 w-3 xl:h-4 xl:w-4 text-amber-400 mr-1 fill-current" />
                        <span className="font-medium text-slate-700 text-xs xl:text-sm">
                          {property.star_rating || "N/A"}
                        </span>
                      </div>
                    </div>

                    {/* Status */}
                    <div className="col-span-2">
                      <Badge
                        variant={property.is_active ? "default" : "destructive"}
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          property.is_active
                            ? "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300"
                            : "bg-gradient-to-br from-red-50 to-red-100 text-red-800 ring-1 ring-red-300"
                        }`}
                      >
                        {property.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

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
              {Math.min(endIndex, totalFilteredCount)}
            </span>{" "}
            of{" "}
            <span className="text-[#1e2a23] font-semibold">
              {totalFilteredCount}
            </span>{" "}
            properties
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
                    className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${
                      currentPage === pageNum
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
                    variant={currentPage === totalPages ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentPage(totalPages)}
                    className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${
                      currentPage === totalPages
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
              <span className="hidden sm:inline mr-1 text-[#1e2a23]">Next</span>
              <ChevronRight className="w-4 h-4 text-[#81928d]" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

const BillingReport: React.FC = () => {
  const [billings, setBillings] = useState<BillingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [customDateRange, setCustomDateRange] = useState<DateRange>({
    from: "",
    to: "",
  });
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(20);
  const [stats, setStats] = useState<BillingStats>({
    totalBills: 0,
    totalRevenue: 0,
    paidAmount: 0,
    pendingAmount: 0,
    averageBillAmount: 0,
  });

  useEffect(() => {
    fetchBillingData();
  }, []);

  const fetchBillingData = async () => {
    try {
      setLoading(true);

      const { data: billingData, error: billingError } = await supabase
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

      if (billingError) throw billingError;

      const { data: companyData, error: companyError } = await supabase
        .from("company_configuration")
        .select("setting_key, setting_value");

      if (companyError) console.warn("Company config not found:", companyError);

      const config: any = {};
      companyData?.forEach((item) => {
        config[item.setting_key] = item.setting_value;
      });
      setCompanyConfig(config);

      setBillings(billingData || []);

      const totalBills = billingData?.length || 0;
      const totalRevenue =
        billingData?.reduce((sum, b) => sum + (b.final_amount || 0), 0) || 0;
      const paidAmount =
        billingData?.reduce((sum, b) => sum + (b.paid_amount || 0), 0) || 0;
      const pendingAmount = totalRevenue - paidAmount;
      const averageBillAmount = totalBills > 0 ? totalRevenue / totalBills : 0;

      setStats({
        totalBills,
        totalRevenue,
        paidAmount,
        pendingAmount,
        averageBillAmount,
      });
    } catch (error) {
      console.error("Error fetching billing data:", error);
    } finally {
      setLoading(false);
    }
  };

  let filteredBillings = billings.filter((billing) => {
    const matchesSearch =
      billing.property_bookings.customer_name
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      billing.property_bookings.property_name
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
    const matchesStatus =
      filterStatus === "all" || billing.payment_status === filterStatus;

    return matchesSearch && matchesStatus;
  });

  filteredBillings = filterByDateRange(
    filteredBillings,
    "created_at",
    dateFilter,
    customDateRange
  );

  // Sort by bill number sequence ascending (1,2,3...) wherever bill number exists.
  filteredBillings = [...filteredBillings].sort((a, b) => {
    const aSeq = resolveBillSequenceNumber(a);
    const bSeq = resolveBillSequenceNumber(b);

    if (aSeq != null && bSeq != null) return aSeq - bSeq;
    if (aSeq != null) return -1;
    if (bSeq != null) return 1;

    // Preserve existing behavior when no bill number is present.
    return (
      new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  });

  // Update total count
  const totalFilteredCount = filteredBillings.length;

  // Apply pagination
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedBillings = filteredBillings.slice(startIndex, endIndex);
  const totalPages = Math.ceil(totalFilteredCount / itemsPerPage);

  // Reset to first page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterStatus, dateFilter, customDateRange]);

  const downloadBillingPDF = async (
    mode: "print" | "download" = "download"
  ) => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.width;
      const pageHeight = doc.internal.pageSize.height;

      // Load background image only for download mode
      let backgroundImg = null;
      if (mode === "download") {
        try {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.src = "/JalsaInn.jpeg";
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });
          backgroundImg = img;
        } catch (error) {
          console.warn("Could not load background image:", error);
        }
      }

      // Function to add background to current page
      const addBackgroundToCurrentPage = () => {
        if (backgroundImg) {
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
        }
      };

      // Add background to first page
      addBackgroundToCurrentPage();

      // Report Info Box
      doc.setFillColor(245, 245, 245);
      doc.rect(20, 55, pageWidth - 40, 35, "F");
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.5);
      doc.rect(20, 55, pageWidth - 40, 35);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(9);
      doc.text(`Report: Billing Summary`, 25, 65);
      doc.text(`Generated on: ${formatDateToIndian(new Date())}`, 25, 72);

      // Build filter text with both date and status filters
      const filterParts = [];
      if (dateFilter !== "all") {
        filterParts.push(dateFilter);
      } else {
        filterParts.push("All Time");
      }
      if (filterStatus !== "all") {
        filterParts.push(
          filterStatus.charAt(0).toUpperCase() + filterStatus.slice(1)
        );
      }

      doc.text(`Filter: ${filterParts.join(", ")}`, 25, 79);

      // Summary Stats
      doc.setFillColor(248, 250, 252);
      doc.rect(20, 95, pageWidth - 40, 30, "F");
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, 95, pageWidth - 40, 30);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Billing Summary", 25, 107);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Total Bills: ${stats.totalBills}`, 25, 115);
      doc.text(
        `Total Revenue: Rs.${stats.totalRevenue.toLocaleString()}`,
        25,
        121
      );
      doc.text(
        `Paid Amount: Rs.${stats.paidAmount.toLocaleString()}`,
        pageWidth / 2 + 10,
        115
      );
      doc.text(
        `Pending Amount: Rs.${stats.pendingAmount.toLocaleString()}`,
        pageWidth / 2 + 10,
        121
      );

      const tableData = filteredBillings.map((billing) => [
        billing.property_bookings.customer_name || "",
        billing.property_bookings.property_name || "",
        `Rs.${billing.final_amount?.toLocaleString() || 0}`,
        `Rs.${billing.paid_amount?.toLocaleString() || 0}`,
        billing.payment_status,
        formatDateToIndian(billing.created_at),
      ]);

      let yPosition = 135;

      doc.setFillColor(100, 100, 100);
      doc.rect(20, yPosition, pageWidth - 40, 10, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");

      const headers = [
        "Customer",
        "Property",
        "Amount",
        "Paid",
        "Status",
        "Date",
      ];
      const colWidth = (pageWidth - 40) / headers.length;

      headers.forEach((header, index) => {
        doc.text(header, 22 + index * colWidth, yPosition + 7);
      });

      yPosition += 15;

      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "normal");

      tableData.forEach((row) => {
        if (yPosition > 250) {
          doc.addPage();
          addBackgroundToCurrentPage(); // Add background to new page
          yPosition = 60; // Start below header area

          // Re-add table headers on new page
          doc.setFillColor(100, 100, 100);
          doc.rect(20, yPosition, pageWidth - 40, 10, "F");
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(8);
          doc.setFont("helvetica", "bold");

          headers.forEach((header, index) => {
            doc.text(header, 22 + index * colWidth, yPosition + 7);
          });

          yPosition += 15;
          doc.setTextColor(0, 0, 0);
          doc.setFont("helvetica", "normal");
        }

        row.forEach((cell, cellIndex) => {
          const text = doc.splitTextToSize(cell, colWidth - 4);
          doc.text(text, 22 + cellIndex * colWidth, yPosition + 5);
        });

        yPosition += 12;
      });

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
    } catch (error) {
      console.error("Error generating PDF:", error);
      alert("Error generating PDF. Please try again.");
    }
  };

  const downloadBillingExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const summaryData = [
        ["Billing Report"],
        ["Generated on:", formatDateToIndian(new Date())],
        ["Company:", companyConfig.company_name || "MEADOW DE JALSA"],
        ["Filter:", dateFilter === "all" ? "All Time" : dateFilter],
        [],
        ["Billing Summary"],
        ["Total Bills", stats.totalBills],
        ["Total Revenue", `Rs.${stats.totalRevenue.toLocaleString()}`],
        ["Paid Amount", `Rs.${stats.paidAmount.toLocaleString()}`],
        ["Pending Amount", `Rs.${stats.pendingAmount.toLocaleString()}`],
        [
          "Average Bill Amount",
          `Rs.${Math.round(stats.averageBillAmount).toLocaleString()}`,
        ],
        [],
        ["Billing Details"],
      ];

      const billingHeaders = [
        "Customer",
        "Property",
        "Total Amount",
        "Paid Amount",
        "Balance Due",
        "Status",
        "Date",
      ];
      const billingData = filteredBillings.map((billing) => [
        billing.property_bookings.customer_name || "",
        billing.property_bookings.property_name || "",
        billing.final_amount || 0,
        billing.paid_amount || 0,
        billing.final_amount - billing.paid_amount || 0,
        billing.payment_status,
        formatDateToIndian(billing.created_at),
      ]);

      const allData = [...summaryData, billingHeaders, ...billingData];
      const ws = XLSX.utils.aoa_to_sheet(allData);

      ws["!cols"] = [
        { wch: 20 },
        { wch: 25 },
        { wch: 15 },
        { wch: 15 },
        { wch: 15 },
        { wch: 12 },
        { wch: 12 },
      ];

      XLSX.utils.book_append_sheet(wb, ws, "Billing Report");
      const filename = `Billing_Report_${
        new Date().toISOString().split("T")[0]
      }.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (error) {
      console.error("Error generating Excel:", error);
      alert("Error generating Excel file. Please try again.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
        <StatCard
          title="Total Bills"
          value={stats.totalBills}
          icon={Receipt}
          color="text-[#1e2a23]"
        />
        <StatCard
          title="Total Revenue"
          value={stats.totalRevenue}
          icon={DollarSign}
          color="text-emerald-700"
          format="currency"
        />
        <StatCard
          title="Paid Amount"
          value={stats.paidAmount}
          icon={Receipt}
          color="text-indigo-700"
          format="currency"
        />
        <StatCard
          title="Pending Amount"
          value={stats.pendingAmount}
          icon={Calendar}
          color="text-red-700"
          format="currency"
        />
        <StatCard
          title="Average Bill"
          value={Math.round(stats.averageBillAmount)}
          icon={BarChart3}
          color="text-purple-700"
          format="currency"
        />
      </div>

      <Card className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col xl:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search by customer or property..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 w-full h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="h-11 border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] rounded-xl min-w-[180px]">
                  <SelectValue placeholder="Filter by Payment Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="unpaid">Unpaid</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button className="flex items-center gap-2 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white px-4 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all duration-300 font-medium">
                      <Download className="h-4 w-4" />
                      <span className="hidden sm:inline">PDF</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                      onClick={() => downloadBillingPDF("print")}
                      className="cursor-pointer"
                    >
                      {/* <Printer className="w-4 h-4 mr-2 text-[#81928d]" /> */}
                      (No Background)
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => downloadBillingPDF("download")}
                      className="cursor-pointer"
                    >
                      {/* <Download className="w-4 h-4 mr-2 text-[#81928d]" /> */}
                      (With Background)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  onClick={downloadBillingExcel}
                  variant="outline"
                  className="flex items-center gap-2 border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] px-4 py-2.5 rounded-xl transition-all duration-300"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#81928d]" />
                  <span className="hidden sm:inline">Excel</span>
                </Button>
              </div>
            </div>
          </div>
          <div className="flex items-center">
            <DateFilter
              value={dateFilter}
              onChange={setDateFilter}
              customRange={customDateRange}
              onCustomRangeChange={setCustomDateRange}
            />
          </div>
        </div>
      </Card>

      <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
        {paginatedBillings.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
              <Receipt className="h-12 w-12 text-[#81928d]" />
            </div>
            <h3
              className="text-xl font-semibold text-[#1e2a23] mb-2"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              No billing records found
            </h3>
            <p className="text-slate-600 max-w-md mx-auto">
              Try adjusting your search or filter criteria
            </p>
          </div>
        ) : (
          <>
            {/* Table Header */}
            <div className="bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20 p-3 xl:p-4">
              <div className="grid grid-cols-12 gap-2 xl:gap-4 text-xs xl:text-sm font-semibold text-[#1e2a23]">
                <div className="col-span-1 text-center">#</div>
                <div className="col-span-2">Customer</div>
                <div className="col-span-2">Property</div>
                <div className="col-span-2">Amounts</div>
                <div className="col-span-2">Balance Due</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-1">Date</div>
              </div>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-[#81928d]/10">
              {paginatedBillings.map((billing, index) => (
                <div
                  key={billing.id}
                  className={`p-4 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent transition-all duration-300 ${
                    index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                  }`}
                >
                  <div className="grid grid-cols-12 gap-2 xl:gap-4 items-center">
                    {/* Index Number */}
                    <div className="col-span-1 flex justify-center">
                      <div className="flex items-center justify-center w-6 h-6 xl:w-8 xl:h-8 rounded-lg bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 ring-1 ring-[#81928d]/30">
                        <span className="text-xs xl:text-sm font-bold text-[#1e2a23]">
                          {startIndex + index + 1}
                        </span>
                      </div>
                    </div>

                    {/* Customer */}
                    <div className="col-span-2">
                      <div className="font-semibold text-[#1e2a23] text-sm xl:text-base truncate">
                        {billing.property_bookings.customer_name}
                      </div>
                      {billing.property_bookings.customer_email && (
                        <div className="text-xs text-slate-600 truncate">
                          {billing.property_bookings.customer_email}
                        </div>
                      )}
                    </div>

                    {/* Property */}
                    <div className="col-span-2">
                      <div className="text-slate-700 text-xs xl:text-sm truncate">
                        {billing.property_bookings.property_name}
                      </div>
                    </div>

                    {/* Amounts */}
                    <div className="col-span-2">
                      <div className="text-xs text-slate-600">Total</div>
                      <div className="font-semibold text-[#1e2a23] text-sm">
                        ₹{billing.final_amount.toLocaleString()}
                      </div>
                      <div className="text-xs text-emerald-600 font-medium">
                        Paid: ₹{billing.paid_amount.toLocaleString()}
                      </div>
                    </div>

                    {/* Balance */}
                    <div className="col-span-2">
                      <div
                        className={`font-semibold text-sm xl:text-base ${
                          billing.final_amount - billing.paid_amount > 0
                            ? "text-red-600"
                            : "text-slate-400"
                        }`}
                      >
                        ₹
                        {(
                          billing.final_amount - billing.paid_amount
                        ).toLocaleString()}
                      </div>
                    </div>

                    {/* Status */}
                    <div className="col-span-2">
                      <Badge
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          billing.payment_status === "paid"
                            ? "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300"
                            : billing.payment_status === "partial"
                            ? "bg-gradient-to-br from-amber-50 to-amber-100 text-amber-800 ring-1 ring-amber-300"
                            : "bg-gradient-to-br from-red-50 to-red-100 text-red-800 ring-1 ring-red-300"
                        }`}
                      >
                        {billing.payment_status}
                      </Badge>
                    </div>

                    {/* Date */}
                    <div className="col-span-1">
                      <div className="text-slate-600 text-xs">
                        {formatDateToIndian(billing.created_at, {
                          day: "2-digit",
                          month: "short",
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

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
              {Math.min(endIndex, totalFilteredCount)}
            </span>{" "}
            of{" "}
            <span className="text-[#1e2a23] font-semibold">
              {totalFilteredCount}
            </span>{" "}
            bills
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
                    className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${
                      currentPage === pageNum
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
                    variant={currentPage === totalPages ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentPage(totalPages)}
                    className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${
                      currentPage === totalPages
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
              <span className="hidden sm:inline mr-1 text-[#1e2a23]">Next</span>
              <ChevronRight className="w-4 h-4 text-[#81928d]" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

const DatewiseBookingReport: React.FC = () => {
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [customDateRange, setCustomDateRange] = useState<DateRange>({
    from: "",
    to: "",
  });

  useEffect(() => {
    fetchBookings();
  }, []);

  const fetchBookings = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("property_bookings")
        .select(
          `
          *,
          property_billing(*)
        `
        )
        .order("check_in_date", { ascending: false });

      if (error) throw error;
      setBookings(data || []);
    } catch (error) {
      console.error("Error fetching bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const filteredBookings = useMemo(() => {
    let filtered = bookings.filter((booking) => {
      const matchesSearch =
        !searchTerm ||
        booking.customer_name
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        booking.property_name
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        booking.customer_email
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase());

      const matchesStatus =
        filterStatus === "all" || booking.status === filterStatus;

      return matchesSearch && matchesStatus;
    });

    // Apply date filter using the filterByDateRange function
    filtered = filterByDateRange(
      filtered,
      "check_in_date",
      dateFilter,
      customDateRange
    );

    // Sort by nested bill number sequence ascending (1,2,3...) when present.
    return [...filtered].sort((a, b) => {
      const aBilling = Array.isArray(a.property_billing) ? a.property_billing[0] : null;
      const bBilling = Array.isArray(b.property_billing) ? b.property_billing[0] : null;
      const aSeq = resolveBillSequenceNumber(aBilling);
      const bSeq = resolveBillSequenceNumber(bBilling);

      if (aSeq != null && bSeq != null) return aSeq - bSeq;
      if (aSeq != null) return -1;
      if (bSeq != null) return 1;

      return (
        new Date(b.check_in_date || 0).getTime() -
        new Date(a.check_in_date || 0).getTime()
      );
    });
  }, [bookings, searchTerm, filterStatus, dateFilter, customDateRange]);

  const stats = useMemo(() => {
    const totalBookings = filteredBookings.length;
    const checkedInBookings = filteredBookings.filter(
      (b) => b.status === "checked_in"
    ).length;
    const checkedOutBookings = filteredBookings.filter(
      (b) => b.status === "checked_out"
    ).length;
    const cancelledBookings = filteredBookings.filter(
      (b) => b.status === "cancelled"
    ).length;
    const totalRevenue = filteredBookings.reduce((sum, booking) => {
      const billing = booking.property_billing?.[0];
      return sum + (billing?.paid_amount || 0);
    }, 0);

    return {
      totalBookings,
      checkedInBookings,
      checkedOutBookings,
      cancelledBookings,
      totalRevenue,
    };
  }, [filteredBookings]);

  const downloadBookingsPDF = async (
    mode: "print" | "download" = "download"
  ) => {
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      // Load background image only for download mode
      let backgroundImg = null;
      if (mode === "download") {
        try {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.src = "/JalsaInn.jpeg";
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });
          backgroundImg = img;
        } catch (error) {
          console.warn("Could not load background image:", error);
        }
      }

      // Function to add background to current page
      const addBackgroundToCurrentPage = () => {
        if (backgroundImg) {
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
        }
      };

      // Add background to first page
      addBackgroundToCurrentPage();

      // Report Info Box
      doc.setFillColor(245, 245, 245);
      doc.rect(20, 55, pageWidth - 40, 35, "F");
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.5);
      doc.rect(20, 55, pageWidth - 40, 35);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(9);
      doc.text(`Report: Datewise Booking Report`, 25, 65);
      doc.text(`Generated on: ${formatDateToIndian(new Date())}`, 25, 72);

      // Build filter text with both date and status filters
      const filterParts = [];
      if (dateFilter !== "all") {
        filterParts.push(dateFilter);
      } else {
        filterParts.push("All Time");
      }
      if (filterStatus !== "all") {
        filterParts.push(`Status: ${filterStatus}`);
      }

      doc.text(`Filter: ${filterParts.join(", ")}`, 25, 79);

      // Summary Stats
      doc.setFillColor(248, 250, 252);
      doc.rect(20, 100, pageWidth - 40, 35, "F");
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, 100, pageWidth - 40, 35);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Booking Summary", 25, 112);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Total Bookings: ${stats.totalBookings}`, 25, 120);
      doc.text(`Checked In: ${stats.checkedInBookings}`, 25, 127);
      doc.text(
        `Checked Out: ${stats.checkedOutBookings}`,
        pageWidth / 2 + 10,
        120
      );
      doc.text(
        `Total Revenue: ₹${stats.totalRevenue.toLocaleString()}`,
        pageWidth / 2 + 10,
        127
      );

      const tableData = filteredBookings.map((booking) => [
        formatDateToIndian(booking.check_in_date),
        booking.customer_name || "",
        booking.property_name || "",
        booking.status || "",
        `₹${booking.property_billing?.[0]?.paid_amount || 0}`,
      ]);

      let yPosition = 145;

      doc.setFillColor(129, 146, 141);
      doc.rect(20, yPosition, pageWidth - 40, 10, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");

      const headers = ["Date", "Customer", "Property", "Status", "Revenue"];
      const colWidth = (pageWidth - 40) / headers.length;

      headers.forEach((header, index) => {
        doc.text(header, 22 + index * colWidth, yPosition + 7);
      });

      yPosition += 15;

      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "normal");

      tableData.forEach((row) => {
        if (yPosition > 250) {
          doc.addPage();
          addBackgroundToCurrentPage(); // Add background to new page
          yPosition = 60; // Start below header area

          // Add table header on new page
          doc.setFillColor(129, 146, 141);
          doc.rect(20, yPosition, pageWidth - 40, 10, "F");
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(8);
          doc.setFont("helvetica", "bold");

          headers.forEach((header, index) => {
            doc.text(header, 22 + index * colWidth, yPosition + 7);
          });

          yPosition += 15;
          doc.setTextColor(0, 0, 0);
          doc.setFont("helvetica", "normal");
        }

        row.forEach((cell, cellIndex) => {
          const text = doc.splitTextToSize(cell, colWidth - 4);
          doc.text(text, 22 + cellIndex * colWidth, yPosition + 5);
        });

        yPosition += 12;
      });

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
    } catch (error) {
      console.error("Error generating PDF:", error);
      alert("Error generating PDF. Please try again.");
    }
  };

  const downloadBookingsExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const summaryData = [
        ["Datewise Booking Report"],
        ["Generated on:", formatDateToIndian(new Date())],
        ["Filter:", dateFilter === "all" ? "All Time" : dateFilter],
        [],
        ["Booking Summary"],
        ["Total Bookings", stats.totalBookings],
        ["Checked In", stats.checkedInBookings],
        ["Checked Out", stats.checkedOutBookings],
        ["Cancelled", stats.cancelledBookings],
        ["Total Revenue", `₹${stats.totalRevenue.toLocaleString()}`],
        [],
        ["Booking Details"],
      ];

      const bookingHeaders = [
        "Check-in Date",
        "Customer",
        "Property",
        "Status",
        "Revenue",
      ];
      const bookingData = filteredBookings.map((booking) => [
        formatDateToIndian(booking.check_in_date),
        booking.customer_name || "",
        booking.property_name || "",
        booking.status || "",
        booking.property_billing?.[0]?.paid_amount || 0,
      ]);

      const allData = [...summaryData, bookingHeaders, ...bookingData];
      const ws = XLSX.utils.aoa_to_sheet(allData);

      ws["!cols"] = [
        { wch: 15 },
        { wch: 20 },
        { wch: 25 },
        { wch: 12 },
        { wch: 15 },
      ];

      XLSX.utils.book_append_sheet(wb, ws, "Booking Report");
      const filename = `Booking_Report_${
        new Date().toISOString().split("T")[0]
      }.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (error) {
      console.error("Error generating Excel:", error);
      alert("Error generating Excel file. Please try again.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Bookings"
          value={stats.totalBookings}
          icon={Calendar}
          color="text-[#1e2a23]"
        />
        <StatCard
          title="Checked In"
          value={stats.checkedInBookings}
          icon={Activity}
          color="text-indigo-700"
        />
        <StatCard
          title="Checked Out"
          value={stats.checkedOutBookings}
          icon={Star}
          color="text-emerald-700"
        />
        <StatCard
          title="Total Revenue"
          value={stats.totalRevenue}
          icon={DollarSign}
          color="text-amber-700"
          format="currency"
        />
      </div>

      <Card className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search bookings by customer or property..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="h-11 border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] rounded-xl min-w-[160px]">
                  <SelectValue placeholder="Filter by Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="booked">Booked</SelectItem>
                  <SelectItem value="checked_in">Checked In</SelectItem>
                  <SelectItem value="checked_out">Checked Out</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button className="flex items-center gap-2 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white px-4 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all duration-300 font-medium">
                      <Download className="h-4 w-4" />
                      <span className="hidden sm:inline">PDF</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                      onClick={() => downloadBookingsPDF("print")}
                      className="cursor-pointer"
                    >
                      {/* <Printer className="w-4 h-4 mr-2 text-[#81928d]" /> */}
                      (No Background)
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => downloadBookingsPDF("download")}
                      className="cursor-pointer"
                    >
                      {/* <Download className="w-4 h-4 mr-2 text-[#81928d]" /> */}
                      (With Background)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  onClick={downloadBookingsExcel}
                  variant="outline"
                  className="flex items-center gap-2 border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] px-4 py-2.5 rounded-xl transition-all duration-300"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#81928d]" />
                  <span className="hidden sm:inline">Excel</span>
                </Button>
              </div>
            </div>
          </div>
          <div className="flex items-center">
            <DateFilter
              value={dateFilter}
              onChange={setDateFilter}
              customRange={customDateRange}
              onCustomRangeChange={setCustomDateRange}
            />
          </div>
        </div>
      </Card>

      <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
        {filteredBookings.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
              <Calendar className="h-12 w-12 text-[#81928d]" />
            </div>
            <h3
              className="text-xl font-semibold text-[#1e2a23] mb-2"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              No bookings found
            </h3>
            <p className="text-slate-600 max-w-md mx-auto">
              Try adjusting your search or filter criteria
            </p>
          </div>
        ) : (
          <>
            {/* Table Header */}
            <div className="bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20 p-3 xl:p-4">
              <div className="grid grid-cols-12 gap-2 xl:gap-4 text-xs xl:text-sm font-semibold text-[#1e2a23]">
                <div className="col-span-1 text-center">#</div>
                <div className="col-span-3">Check-in Date</div>
                <div className="col-span-3">Customer</div>
                <div className="col-span-2">Property</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-1">Revenue</div>
              </div>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-[#81928d]/10">
              {filteredBookings.map((booking, index) => (
                <div
                  key={booking.id}
                  className={`p-4 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent transition-all duration-300 ${
                    index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                  }`}
                >
                  <div className="grid grid-cols-12 gap-2 xl:gap-4 items-center">
                    {/* Index Number */}
                    <div className="col-span-1 flex justify-center">
                      <div className="flex items-center justify-center w-6 h-6 xl:w-8 xl:h-8 rounded-lg bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 ring-1 ring-[#81928d]/30">
                        <span className="text-xs xl:text-sm font-bold text-[#1e2a23]">
                          {index + 1}
                        </span>
                      </div>
                    </div>

                    {/* Check-in Date */}
                    <div className="col-span-3">
                      <div className="font-semibold text-[#1e2a23] text-sm xl:text-base">
                        {formatDateToIndian(booking.check_in_date)}
                      </div>
                      {booking.check_out_date && (
                        <div className="text-xs text-slate-600">
                          to {formatDateToIndian(booking.check_out_date)}
                        </div>
                      )}
                    </div>

                    {/* Customer */}
                    <div className="col-span-3">
                      <div className="font-medium text-[#1e2a23] text-sm xl:text-base truncate">
                        {booking.customer_name}
                      </div>
                      {booking.customer_email && (
                        <div className="text-xs text-slate-600 truncate">
                          {booking.customer_email}
                        </div>
                      )}
                    </div>

                    {/* Property */}
                    <div className="col-span-2">
                      <div className="text-slate-700 text-xs xl:text-sm truncate">
                        {booking.property_name}
                      </div>
                    </div>

                    {/* Status */}
                    <div className="col-span-2">
                      <Badge
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          booking.status === "checked_out"
                            ? "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300"
                            : booking.status === "checked_in"
                            ? "bg-gradient-to-br from-indigo-50 to-indigo-100 text-indigo-800 ring-1 ring-indigo-300"
                            : booking.status === "booked"
                            ? "bg-gradient-to-br from-amber-50 to-amber-100 text-amber-800 ring-1 ring-amber-300"
                            : "bg-gradient-to-br from-red-50 to-red-100 text-red-800 ring-1 ring-red-300"
                        }`}
                      >
                        {booking.status}
                      </Badge>
                    </div>

                    {/* Revenue */}
                    <div className="col-span-1">
                      <div className="font-semibold text-[#1e2a23] text-xs xl:text-sm">
                        ₹
                        {booking.property_billing?.[0]?.paid_amount?.toLocaleString() ||
                          "0"}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
};

const RoomBookingReport: React.FC = () => {
  const [bookings, setBookings] = useState<any[]>([]);
  const [billingMap, setBillingMap] = useState<
    Record<string, { paid_amount: number; final_amount: number }>
  >({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [customDateRange, setCustomDateRange] = useState<DateRange>({
    from: "",
    to: "",
  });

  useEffect(() => {
    fetchRoomBookings();
  }, []);

  const fetchRoomBookings = async () => {
    try {
      setLoading(true);
      const baseQuery = supabase
        .from("room_bookings")
        .select(
          "id, status, created_at, check_in_date, check_out_date, guest_name, guest_email, guest_phone, property_name, room_number, room_id"
        )
        .order("check_in_date", { ascending: false });

      const baseRes = await baseQuery;

      let roomBookings = baseRes.data || [];

      if (baseRes.error) {
        const errorMessage = baseRes.error?.message || "";
        const missingColumn =
          baseRes.error.code === "42703" ||
          errorMessage.includes("property_name") ||
          errorMessage.includes("column");

        if (missingColumn) {
          const fallbackRes = await supabase
            .from("room_bookings")
            .select(
              "id, status, created_at, check_in_date, check_out_date, guest_name, guest_email, guest_phone, room_id, rooms(id, room_number, property_id, properties_admin(name))"
            )
            .order("check_in_date", { ascending: false });

          if (!fallbackRes.error) {
            roomBookings = (fallbackRes.data || []).map((row: any) => ({
              ...row,
              room_number: row.rooms?.room_number || row.room_number || "",
              property_name: row.rooms?.properties_admin?.name || "",
            }));
          } else {
            const rawRes = await supabase
              .from("room_bookings")
              .select(
                "id, status, created_at, check_in_date, check_out_date, guest_name, guest_email, guest_phone, room_id"
              )
              .order("check_in_date", { ascending: false });

            if (rawRes.error) throw rawRes.error;

            roomBookings = rawRes.data || [];
            const roomIds = roomBookings
              .map((row: any) => row.room_id)
              .filter(Boolean);

            if (roomIds.length > 0) {
              const roomsRes = await supabase
                .from("rooms")
                .select("id, room_number, properties_admin(name)")
                .in("id", roomIds);

              if (!roomsRes.error) {
                const roomMap = new Map<string, any>();
                (roomsRes.data || []).forEach((room: any) => {
                  roomMap.set(room.id, room);
                });

                roomBookings = roomBookings.map((row: any) => ({
                  ...row,
                  room_number:
                    roomMap.get(row.room_id)?.room_number ||
                    row.room_number ||
                    "",
                  property_name:
                    roomMap.get(row.room_id)?.properties_admin?.name || "",
                }));
              }
            }
          }
        } else {
          throw baseRes.error;
        }
      }

      setBookings(roomBookings);

      const bookingIds = roomBookings.map((b: any) => b.id).filter(Boolean);
      if (bookingIds.length > 0) {
        const billingRes = await supabase
          .from("room_billing")
          .select("booking_id, paid_amount, final_amount")
          .in("booking_id", bookingIds);

        if (!billingRes.error) {
          const map: Record<
            string,
            { paid_amount: number; final_amount: number }
          > = {};
          (billingRes.data || []).forEach((row: any) => {
            if (!row.booking_id) return;
            const existing = map[row.booking_id] || {
              paid_amount: 0,
              final_amount: 0,
            };
            map[row.booking_id] = {
              paid_amount:
                existing.paid_amount + (Number(row.paid_amount) || 0),
              final_amount:
                existing.final_amount + (Number(row.final_amount) || 0),
            };
          });
          setBillingMap(map);
        }
      }
    } catch (error) {
      console.error("Error fetching room bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const getBookingRevenue = (booking: any) => {
    const billing = billingMap[booking.id];
    const paid = billing?.paid_amount;
    const finalAmount = billing?.final_amount;
    return Number(paid ?? finalAmount ?? 0);
  };

  const groupedBookings = useMemo(() => {
    const bookingGroups = new Map<string, any[]>();
    const timeWindowMs = 5 * 60 * 1000;

    bookings.forEach((booking) => {
      const createdTime = new Date(booking.created_at || 0).getTime();
      let groupKey = booking.id;

      for (const [existingKey, existingBookings] of bookingGroups.entries()) {
        const firstBooking = existingBookings[0];
        const existingTime = new Date(firstBooking.created_at || 0).getTime();

        const sameGuest =
          (!!firstBooking.guest_email &&
            !!booking.guest_email &&
            firstBooking.guest_email === booking.guest_email) ||
          (!!firstBooking.guest_phone &&
            !!booking.guest_phone &&
            firstBooking.guest_phone === booking.guest_phone) ||
          (!firstBooking.guest_email &&
            !firstBooking.guest_phone &&
            !!firstBooking.guest_name &&
            !!booking.guest_name &&
            firstBooking.guest_name === booking.guest_name);

        const sameProperty =
          (firstBooking.property_name || "") === (booking.property_name || "");

        if (
          sameGuest &&
          sameProperty &&
          firstBooking.check_in_date === booking.check_in_date &&
          firstBooking.check_out_date === booking.check_out_date &&
          Math.abs(createdTime - existingTime) <= timeWindowMs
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

    return Array.from(bookingGroups.entries()).map(([groupId, bookingList]) => {
      const firstBooking = bookingList[0];
      const roomNumbers = bookingList
        .map((b) => b.room_number)
        .filter(Boolean)
        .map((room) => String(room))
        .sort();

      return {
        id: groupId,
        bookings: bookingList,
        guest_name: firstBooking.guest_name,
        guest_email: firstBooking.guest_email,
        guest_phone: firstBooking.guest_phone,
        check_in_date: firstBooking.check_in_date,
        check_out_date: firstBooking.check_out_date,
        status: firstBooking.status,
        property_name: firstBooking.property_name,
        created_at: firstBooking.created_at,
        room_numbers: roomNumbers,
      };
    });
  }, [bookings]);

  const getGroupRevenue = (group: any) =>
    group.bookings.reduce(
      (sum: number, booking: any) => sum + getBookingRevenue(booking),
      0
    );

  const filteredBookings = useMemo(() => {
    let filtered = groupedBookings.filter((booking) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        !searchTerm ||
        booking.guest_name?.toLowerCase().includes(term) ||
        booking.guest_email?.toLowerCase().includes(term) ||
        booking.guest_phone?.toLowerCase().includes(term) ||
        booking.property_name?.toLowerCase().includes(term) ||
        booking.room_numbers?.some((room: string) =>
          room.toLowerCase().includes(term)
        );

      const matchesStatus =
        filterStatus === "all" ||
        booking.bookings?.some((b: any) => b.status === filterStatus);

      return matchesSearch && matchesStatus;
    });

    filtered = filterByDateRange(
      filtered,
      "check_in_date",
      dateFilter,
      customDateRange
    );

    return filtered;
  }, [groupedBookings, searchTerm, filterStatus, dateFilter, customDateRange]);

  const stats = useMemo(() => {
    const totalBookings = filteredBookings.length;
    const checkedInBookings = filteredBookings.filter(
      (b) => b.bookings?.some((booking: any) => booking.status === "checked_in")
    ).length;
    const checkedOutBookings = filteredBookings.filter(
      (b) => b.bookings?.some((booking: any) => booking.status === "checked_out")
    ).length;
    const cancelledBookings = filteredBookings.filter(
      (b) => b.bookings?.some((booking: any) => booking.status === "cancelled")
    ).length;
    const totalRevenue = filteredBookings.reduce((sum, booking) => {
      return sum + getGroupRevenue(booking);
    }, 0);

    return {
      totalBookings,
      checkedInBookings,
      checkedOutBookings,
      cancelledBookings,
      totalRevenue,
    };
  }, [filteredBookings, billingMap]);

  const downloadRoomBookingsPDF = async (
    mode: "print" | "download" = "download"
  ) => {
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      let backgroundImg = null;
      if (mode === "download") {
        try {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.src = "/JalsaInn.jpeg";
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });
          backgroundImg = img;
        } catch (error) {
          console.warn("Could not load background image:", error);
        }
      }

      const addBackgroundToCurrentPage = () => {
        if (backgroundImg) {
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
        }
      };

      addBackgroundToCurrentPage();

      doc.setFillColor(245, 245, 245);
      doc.rect(20, 55, pageWidth - 40, 35, "F");
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.5);
      doc.rect(20, 55, pageWidth - 40, 35);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(9);
      doc.text(`Report: Room Booking Report`, 25, 65);
      doc.text(`Generated on: ${formatDateToIndian(new Date())}`, 25, 72);

      const filterParts = [];
      if (dateFilter !== "all") {
        filterParts.push(dateFilter);
      } else {
        filterParts.push("All Time");
      }
      if (filterStatus !== "all") {
        filterParts.push(`Status: ${filterStatus}`);
      }

      doc.text(`Filter: ${filterParts.join(", ")}`, 25, 79);

      doc.setFillColor(248, 250, 252);
      doc.rect(20, 100, pageWidth - 40, 35, "F");
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, 100, pageWidth - 40, 35);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Room Booking Summary", 25, 112);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Total Bookings: ${stats.totalBookings}`, 25, 120);
      doc.text(`Checked In: ${stats.checkedInBookings}`, 25, 127);
      doc.text(
        `Checked Out: ${stats.checkedOutBookings}`,
        pageWidth / 2 + 10,
        120
      );
      doc.text(
        `Total Revenue: ₹${stats.totalRevenue.toLocaleString()}`,
        pageWidth / 2 + 10,
        127
      );

      const tableData = filteredBookings.map((booking) => [
        formatDateToIndian(booking.check_in_date),
        booking.guest_name || "",
        booking.property_name || "",
        booking.room_numbers?.length > 1
          ? `Rooms ${booking.room_numbers.join(", ")}`
          : `Room ${booking.room_numbers?.[0] || ""}`,
        booking.status || "",
        `₹${getGroupRevenue(booking).toLocaleString()}`,
      ]);

      let yPosition = 145;

      doc.setFillColor(129, 146, 141);
      doc.rect(20, yPosition, pageWidth - 40, 10, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");

      const headers = [
        "Date",
        "Guest",
        "Property",
        "Room",
        "Status",
        "Revenue",
      ];
      const colWidth = (pageWidth - 40) / headers.length;

      headers.forEach((header, index) => {
        doc.text(header, 22 + index * colWidth, yPosition + 7);
      });

      yPosition += 15;

      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "normal");

      tableData.forEach((row) => {
        if (yPosition > 250) {
          doc.addPage();
          addBackgroundToCurrentPage();
          yPosition = 60;

          doc.setFillColor(129, 146, 141);
          doc.rect(20, yPosition, pageWidth - 40, 10, "F");
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(8);
          doc.setFont("helvetica", "bold");

          headers.forEach((header, index) => {
            doc.text(header, 22 + index * colWidth, yPosition + 7);
          });

          yPosition += 15;
          doc.setTextColor(0, 0, 0);
          doc.setFont("helvetica", "normal");
        }

        row.forEach((cell, cellIndex) => {
          const text = doc.splitTextToSize(cell, colWidth - 4);
          doc.text(text, 22 + cellIndex * colWidth, yPosition + 5);
        });

        yPosition += 12;
      });

      const pdfBlob = doc.output("blob");
      const pdfUrl = URL.createObjectURL(pdfBlob);

      window.open(pdfUrl, "_blank");
    } catch (error) {
      console.error("Error generating PDF:", error);
      alert("Error generating PDF. Please try again.");
    }
  };

  const downloadRoomBookingsExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const summaryData = [
        ["Room Booking Report"],
        ["Generated on:", formatDateToIndian(new Date())],
        ["Filter:", dateFilter === "all" ? "All Time" : dateFilter],
        [],
        ["Room Booking Summary"],
        ["Total Bookings", stats.totalBookings],
        ["Checked In", stats.checkedInBookings],
        ["Checked Out", stats.checkedOutBookings],
        ["Cancelled", stats.cancelledBookings],
        ["Total Revenue", `?${stats.totalRevenue.toLocaleString()}`],
        [],
        ["Booking Details"],
      ];

      const bookingHeaders = [
        "Check-in Date",
        "Guest",
        "Property",
        "Room",
        "Status",
        "Revenue",
      ];
      const bookingData = filteredBookings.map((booking) => [
        formatDateToIndian(booking.check_in_date),
        booking.guest_name || "",
        booking.property_name || "",
        booking.room_numbers?.length > 1
          ? `Rooms ${booking.room_numbers.join(", ")}`
          : `Room ${booking.room_numbers?.[0] || ""}`,
        booking.status || "",
        getGroupRevenue(booking),
      ]);

      const allData = [...summaryData, bookingHeaders, ...bookingData];
      const ws = XLSX.utils.aoa_to_sheet(allData);

      ws["!cols"] = [
        { wch: 15 },
        { wch: 20 },
        { wch: 25 },
        { wch: 10 },
        { wch: 12 },
        { wch: 15 },
      ];

      XLSX.utils.book_append_sheet(wb, ws, "Room Bookings");
      const filename = `Room_Booking_Report_${
        new Date().toISOString().split("T")[0]
      }.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (error) {
      console.error("Error generating Excel:", error);
      alert("Error generating Excel file. Please try again.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Room Bookings"
          value={stats.totalBookings}
          icon={Bed}
          color="text-[#1e2a23]"
        />
        <StatCard
          title="Checked In"
          value={stats.checkedInBookings}
          icon={Activity}
          color="text-indigo-700"
        />
        <StatCard
          title="Checked Out"
          value={stats.checkedOutBookings}
          icon={Star}
          color="text-emerald-700"
        />
        <StatCard
          title="Total Revenue"
          value={stats.totalRevenue}
          icon={DollarSign}
          color="text-amber-700"
          format="currency"
        />
      </div>

      <Card className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search room bookings by guest, property, or room..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="h-11 border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] rounded-xl min-w-[160px]">
                  <SelectValue placeholder="Filter by Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="checked_in">Checked In</SelectItem>
                  <SelectItem value="checked_out">Checked Out</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button className="flex items-center gap-2 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white px-4 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all duration-300 font-medium">
                      <Download className="h-4 w-4" />
                      <span className="hidden sm:inline">PDF</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                      onClick={() => downloadRoomBookingsPDF("print")}
                      className="cursor-pointer"
                    >
                      (No Background)
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => downloadRoomBookingsPDF("download")}
                      className="cursor-pointer"
                    >
                      (With Background)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  onClick={downloadRoomBookingsExcel}
                  variant="outline"
                  className="flex items-center gap-2 border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] px-4 py-2.5 rounded-xl transition-all duration-300"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#81928d]" />
                  <span className="hidden sm:inline">Excel</span>
                </Button>
              </div>
            </div>
          </div>
          <div className="flex items-center">
            <DateFilter
              value={dateFilter}
              onChange={setDateFilter}
              customRange={customDateRange}
              onCustomRangeChange={setCustomDateRange}
            />
          </div>
        </div>
      </Card>

      <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
        {loading ? (
          <div className="p-12 text-center text-slate-600">
            Loading room bookings...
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
              Try adjusting your search or filter criteria
            </p>
          </div>
        ) : (
          <>
            {/* Table Header */}
            <div className="bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20 p-3 xl:p-4">
              <div className="grid grid-cols-12 gap-2 xl:gap-4 text-xs xl:text-sm font-semibold text-[#1e2a23]">
                <div className="col-span-1 text-center">#</div>
                <div className="col-span-3">Check-in Date</div>
                <div className="col-span-3">Guest</div>
                <div className="col-span-2">Property</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-1">Revenue</div>
              </div>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-[#81928d]/10">
              {filteredBookings.map((booking, index) => (
                <div
                  key={booking.id}
                  className={`p-4 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent transition-all duration-300 ${
                    index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                  }`}
                >
                  <div className="grid grid-cols-12 gap-2 xl:gap-4 items-center">
                    {/* Index Number */}
                    <div className="col-span-1 flex justify-center">
                      <div className="flex items-center justify-center w-6 h-6 xl:w-8 xl:h-8 rounded-lg bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 ring-1 ring-[#81928d]/30">
                        <span className="text-xs xl:text-sm font-bold text-[#1e2a23]">
                          {index + 1}
                        </span>
                      </div>
                    </div>

                    {/* Check-in Date */}
                    <div className="col-span-3">
                      <div className="font-semibold text-[#1e2a23] text-sm xl:text-base">
                        {formatDateToIndian(booking.check_in_date)}
                      </div>
                      {booking.check_out_date && (
                        <div className="text-xs text-slate-600">
                          to {formatDateToIndian(booking.check_out_date)}
                        </div>
                      )}
                    </div>

                    {/* Guest */}
                    <div className="col-span-3">
                      <div className="flex items-center gap-2">
                        <div className="font-medium text-[#1e2a23] text-sm xl:text-base truncate">
                          {booking.guest_name || "Guest"}
                        </div>
                        {booking.bookings?.length > 1 && (
                          <Badge className="bg-blue-100 text-blue-800 text-[10px] px-2 py-0.5">
                            Group
                          </Badge>
                        )}
                      </div>
                      {booking.guest_email && (
                        <div className="text-xs text-slate-600 truncate">
                          {booking.guest_email}
                        </div>
                      )}
                    </div>

                    {/* Property */}
                    <div className="col-span-2">
                      <div className="text-slate-700 text-xs xl:text-sm truncate">
                        {booking.property_name || "â€”"}
                      </div>
                      {booking.room_numbers?.length > 0 && (
                        <div className="text-xs text-slate-600">
                          {booking.room_numbers.length > 1
                            ? `Rooms ${booking.room_numbers.join(", ")}`
                            : `Room ${booking.room_numbers[0]}`}
                        </div>
                      )}
                    </div>

                    {/* Status */}
                    <div className="col-span-2">
                      <Badge
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          booking.status === "checked_out"
                            ? "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300"
                            : booking.status === "checked_in"
                            ? "bg-gradient-to-br from-indigo-50 to-indigo-100 text-indigo-800 ring-1 ring-indigo-300"
                            : booking.status === "confirmed"
                            ? "bg-gradient-to-br from-amber-50 to-amber-100 text-amber-800 ring-1 ring-amber-300"
                            : "bg-gradient-to-br from-red-50 to-red-100 text-red-800 ring-1 ring-red-300"
                        }`}
                      >
                        {booking.status}
                      </Badge>
                    </div>

                    {/* Revenue */}
                    <div className="col-span-1">
                      <div className="font-semibold text-[#1e2a23] text-xs xl:text-sm">
                        ₹{getGroupRevenue(booking).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
};

const LeadsReport: React.FC = () => {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  const [dateFilter, setDateFilter] = useState("all");
  const [customDateRange, setCustomDateRange] = useState<DateRange>({
    from: "",
    to: "",
  });
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(20);
  const [stats, setStats] = useState<LeadsStats>({
    totalLeads: 0,
    newLeads: 0,
    qualifiedLeads: 0,
    convertedLeads: 0,
    conversionRate: 0,
    averageBudget: 0,
  });

  useEffect(() => {
    fetchLeadsData();
  }, []);

  const fetchLeadsData = async () => {
    try {
      setLoading(true);

      const { data: leadsData, error: leadsError } = await supabase
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false });

      if (leadsError) throw leadsError;

      const { data: companyData, error: companyError } = await supabase
        .from("company_configuration")
        .select("setting_key, setting_value");

      if (companyError) console.warn("Company config not found:", companyError);

      const config: any = {};
      companyData?.forEach((item) => {
        config[item.setting_key] = item.setting_value;
      });
      setCompanyConfig(config);

      setLeads(leadsData || []);

      const totalLeads = leadsData?.length || 0;
      const newLeads = leadsData?.filter((l) => l.status === "new").length || 0;
      const qualifiedLeads =
        leadsData?.filter((l) => l.status === "qualified").length || 0;
      const convertedLeads =
        leadsData?.filter((l) => l.status === "converted").length || 0;
      const conversionRate =
        totalLeads > 0 ? (convertedLeads / totalLeads) * 100 : 0;
      const averageBudget =
        leadsData?.reduce((sum, l) => sum + (l.budget || 0), 0) / totalLeads ||
        0;

      setStats({
        totalLeads,
        newLeads,
        qualifiedLeads,
        convertedLeads,
        conversionRate,
        averageBudget,
      });
    } catch (error) {
      console.error("Error fetching leads data:", error);
    } finally {
      setLoading(false);
    }
  };

  let filteredLeads = leads.filter((lead) => {
    const matchesSearch =
      lead.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (lead.email &&
        lead.email.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (lead.phone && lead.phone.includes(searchTerm));
    const matchesStatus =
      filterStatus === "all" || lead.status === filterStatus;

    return matchesSearch && matchesStatus;
  });

  filteredLeads = filterByDateRange(
    filteredLeads,
    "created_at",
    dateFilter,
    customDateRange
  );

  // Update total count
  const totalFilteredCount = filteredLeads.length;

  // Apply pagination
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedLeads = filteredLeads.slice(startIndex, endIndex);
  const totalPages = Math.ceil(totalFilteredCount / itemsPerPage);

  // Reset to first page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterStatus, dateFilter, customDateRange]);

  const downloadLeadsPDF = async (mode: "print" | "download" = "download") => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.width;
      const pageHeight = doc.internal.pageSize.height;

      // Load background image only for download mode
      let backgroundImg = null;
      if (mode === "download") {
        try {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.src = "/JalsaInn.jpeg";
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });
          backgroundImg = img;
        } catch (error) {
          console.warn("Could not load background image:", error);
        }
      }

      // Function to add background to current page
      const addBackgroundToCurrentPage = () => {
        if (backgroundImg) {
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
        }
      };

      // Add background to first page
      addBackgroundToCurrentPage();

      // Report Info Box
      doc.setFillColor(245, 245, 245);
      doc.rect(20, 55, pageWidth - 40, 35, "F");
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.5);
      doc.rect(20, 55, pageWidth - 40, 35);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(9);
      doc.text(`Report: Leads Summary`, 25, 65);
      doc.text(`Generated on: ${formatDateToIndian(new Date())}`, 25, 72);

      // Build filter text with both date and status filters
      const filterParts = [];
      if (dateFilter !== "all") {
        filterParts.push(dateFilter);
      } else {
        filterParts.push("All Time");
      }
      if (filterStatus !== "all") {
        filterParts.push(
          filterStatus.charAt(0).toUpperCase() + filterStatus.slice(1)
        );
      }

      doc.text(`Filter: ${filterParts.join(", ")}`, 25, 79);

      // Summary Stats
      doc.setFillColor(248, 250, 252);
      doc.rect(20, 100, pageWidth - 40, 35, "F");
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, 100, pageWidth - 40, 35);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Leads Summary", 25, 112);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Total Leads: ${stats.totalLeads}`, 25, 120);
      doc.text(`New Leads: ${stats.newLeads}`, 25, 127);
      doc.text(
        `Converted Leads: ${stats.convertedLeads}`,
        pageWidth / 2 + 10,
        120
      );
      doc.text(
        `Conversion Rate: ${stats.conversionRate.toFixed(2)}%`,
        pageWidth / 2 + 10,
        127
      );

      const tableData = filteredLeads.map((lead) => [
        lead.name || "",
        lead.email || "",
        lead.status || "",
        formatDateToIndian(lead.created_at),
      ]);

      let yPosition = 145;

      doc.setFillColor(129, 146, 141);
      doc.rect(20, yPosition, pageWidth - 40, 10, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");

      const headers = ["Name", "Email", "Status", "Date"];
      const colWidth = (pageWidth - 40) / headers.length;

      headers.forEach((header, index) => {
        doc.text(header, 22 + index * colWidth, yPosition + 7);
      });

      yPosition += 15;

      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "normal");

      tableData.forEach((row) => {
        if (yPosition > 250) {
          doc.addPage();
          addBackgroundToCurrentPage(); // Add background to new page
          yPosition = 60; // Start below header area

          // Add table header on new page
          doc.setFillColor(129, 146, 141);
          doc.rect(20, yPosition, pageWidth - 40, 10, "F");
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(8);
          doc.setFont("helvetica", "bold");

          headers.forEach((header, index) => {
            doc.text(header, 22 + index * colWidth, yPosition + 7);
          });

          yPosition += 15;
          doc.setTextColor(0, 0, 0);
          doc.setFont("helvetica", "normal");
        }

        row.forEach((cell, cellIndex) => {
          const text = doc.splitTextToSize(cell, colWidth - 4);
          doc.text(text, 22 + cellIndex * colWidth, yPosition + 5);
        });

        yPosition += 12;
      });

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
    } catch (error) {
      console.error("Error generating PDF:", error);
      alert("Error generating PDF. Please try again.");
    }
  };

  const downloadLeadsExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const summaryData = [
        ["Leads Report"],
        ["Generated on:", formatDateToIndian(new Date())],
        ["Company:", companyConfig.company_name || "MEADOW DE JALSA"],
        ["Filter:", dateFilter === "all" ? "All Time" : dateFilter],
        [],
        ["Leads Summary"],
        ["Total Leads", stats.totalLeads],
        ["New Leads", stats.newLeads],
        ["Qualified Leads", stats.qualifiedLeads],
        ["Converted Leads", stats.convertedLeads],
        ["Conversion Rate", `${stats.conversionRate.toFixed(2)}%`],
        [
          "Average Budget",
          `Rs.${Math.round(stats.averageBudget).toLocaleString()}`,
        ],
        [],
        ["Leads Details"],
      ];

      const leadsHeaders = [
        "Name",
        "Email",
        "Phone",
        "Status",
        "Budget",
        "Source",
        "Created Date",
      ];
      const leadsData = filteredLeads.map((lead) => [
        lead.name || "",
        lead.email || "",
        lead.phone || "",
        lead.status || "",
        lead.budget || 0,
        lead.source || "",
        formatDateToIndian(lead.created_at),
      ]);

      const allData = [...summaryData, leadsHeaders, ...leadsData];
      const ws = XLSX.utils.aoa_to_sheet(allData);

      ws["!cols"] = [
        { wch: 20 },
        { wch: 25 },
        { wch: 15 },
        { wch: 12 },
        { wch: 15 },
        { wch: 15 },
        { wch: 12 },
      ];

      XLSX.utils.book_append_sheet(wb, ws, "Leads Report");
      const filename = `Leads_Report_${
        new Date().toISOString().split("T")[0]
      }.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (error) {
      console.error("Error generating Excel:", error);
      alert("Error generating Excel file. Please try again.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Total Leads"
          value={stats.totalLeads}
          icon={Users}
          color="text-[#1e2a23]"
        />
        <StatCard
          title="New Leads"
          value={stats.newLeads}
          icon={Activity}
          color="text-indigo-700"
        />
        <StatCard
          title="Converted"
          value={stats.convertedLeads}
          icon={UserCheck}
          color="text-emerald-700"
        />
      </div>

      <Card className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search leads by name, email, or phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="h-11 border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] rounded-xl min-w-[160px]">
                  <SelectValue placeholder="Filter by Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="contacted">Contacted</SelectItem>
                  <SelectItem value="qualified">Qualified</SelectItem>
                  <SelectItem value="converted">Converted</SelectItem>
                  <SelectItem value="lost">Lost</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button className="flex items-center gap-2 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white px-4 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all duration-300 font-medium">
                      <Download className="h-4 w-4" />
                      <span className="hidden sm:inline">PDF</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                      onClick={() => downloadLeadsPDF("print")}
                      className="cursor-pointer"
                    >
                      {/* <Printer className="w-4 h-4 mr-2 text-[#81928d]" /> */}
                      (No Background)
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => downloadLeadsPDF("download")}
                      className="cursor-pointer"
                    >
                      {/* <Download className="w-4 h-4 mr-2 text-[#81928d]" /> */}
                      (With Background)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  onClick={downloadLeadsExcel}
                  variant="outline"
                  className="flex items-center gap-2 border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] px-4 py-2.5 rounded-xl transition-all duration-300"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#81928d]" />
                  <span className="hidden sm:inline">Excel</span>
                </Button>
              </div>
            </div>
          </div>
          <div className="flex items-center">
            <DateFilter
              value={dateFilter}
              onChange={setDateFilter}
              customRange={customDateRange}
              onCustomRangeChange={setCustomDateRange}
            />
          </div>
        </div>
      </Card>

      <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
        {paginatedLeads.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
              <Users className="h-12 w-12 text-[#81928d]" />
            </div>
            <h3
              className="text-xl font-semibold text-[#1e2a23] mb-2"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              No leads found
            </h3>
            <p className="text-slate-600 max-w-md mx-auto">
              Try adjusting your search or filter criteria
            </p>
          </div>
        ) : (
          <>
            {/* Table Header */}
            <div className="bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20 p-3 xl:p-4">
              <div className="grid grid-cols-12 gap-2 xl:gap-4 text-xs xl:text-sm font-semibold text-[#1e2a23]">
                <div className="col-span-1 text-center">#</div>
                <div className="col-span-3">Name</div>
                <div className="col-span-3">Contact</div>
                <div className="col-span-2">Source</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-1">Created</div>
              </div>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-[#81928d]/10">
              {paginatedLeads.map((lead, index) => (
                <div
                  key={lead.id}
                  className={`p-4 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent transition-all duration-300 ${
                    index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                  }`}
                >
                  <div className="grid grid-cols-12 gap-2 xl:gap-4 items-center">
                    {/* Index Number */}
                    <div className="col-span-1 flex justify-center">
                      <div className="flex items-center justify-center w-6 h-6 xl:w-8 xl:h-8 rounded-lg bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 ring-1 ring-[#81928d]/30">
                        <span className="text-xs xl:text-sm font-bold text-[#1e2a23]">
                          {startIndex + index + 1}
                        </span>
                      </div>
                    </div>

                    {/* Name */}
                    <div className="col-span-3">
                      <div className="font-semibold text-[#1e2a23] text-sm xl:text-base truncate">
                        {lead.name}
                      </div>
                      {lead.budget && (
                        <div className="text-xs text-slate-600">
                          Budget: ₹{lead.budget.toLocaleString()}
                        </div>
                      )}
                    </div>

                    {/* Contact */}
                    <div className="col-span-3">
                      <div className="space-y-1">
                        {lead.email && (
                          <div className="text-xs xl:text-sm text-slate-700 truncate">
                            {lead.email}
                          </div>
                        )}
                        {lead.phone && (
                          <div className="text-xs text-slate-600">
                            {lead.phone}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Source */}
                    <div className="col-span-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 text-[#1e2a23] ring-1 ring-[#81928d]/20">
                        {lead.source || "Unknown"}
                      </span>
                    </div>

                    {/* Status */}
                    <div className="col-span-2">
                      <Badge
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          lead.status === "converted"
                            ? "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300"
                            : lead.status === "qualified"
                            ? "bg-gradient-to-br from-indigo-50 to-indigo-100 text-indigo-800 ring-1 ring-indigo-300"
                            : lead.status === "new"
                            ? "bg-gradient-to-br from-amber-50 to-amber-100 text-amber-800 ring-1 ring-amber-300"
                            : lead.status === "contacted"
                            ? "bg-gradient-to-br from-purple-50 to-purple-100 text-purple-800 ring-1 ring-purple-300"
                            : "bg-gradient-to-br from-red-50 to-red-100 text-red-800 ring-1 ring-red-300"
                        }`}
                      >
                        {lead.status}
                      </Badge>
                    </div>

                    {/* Created */}
                    <div className="col-span-1">
                      <div className="text-slate-600 text-xs">
                        {formatDateToIndian(lead.created_at, {
                          day: "2-digit",
                          month: "short",
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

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
              {Math.min(endIndex, totalFilteredCount)}
            </span>{" "}
            of{" "}
            <span className="text-[#1e2a23] font-semibold">
              {totalFilteredCount}
            </span>{" "}
            leads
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
                    className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${
                      currentPage === pageNum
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
                    variant={currentPage === totalPages ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentPage(totalPages)}
                    className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${
                      currentPage === totalPages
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
              <span className="hidden sm:inline mr-1 text-[#1e2a23]">Next</span>
              <ChevronRight className="w-4 h-4 text-[#81928d]" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export const Reports: React.FC = () => {
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  // Mobile slider state
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Check if mobile
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024);
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Check scroll position
  useEffect(() => {
    const checkScroll = () => {
      if (scrollRef.current) {
        const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
        setCanScrollLeft(scrollLeft > 0);
        setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
      }
    };

    checkScroll();
    const scrollElement = scrollRef.current;
    if (scrollElement) {
      scrollElement.addEventListener("scroll", checkScroll);
      return () => scrollElement.removeEventListener("scroll", checkScroll);
    }
  }, []);

  // Scroll function
  const scroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const scrollAmount = 200;
      scrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  return (
    <PermissionGuard module="view_reports" action="view">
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
                  Reports & <span className="text-[#81928d]">Analytics</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Comprehensive insights and detailed reports
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <FileText className="w-5 h-5 text-[#81928d]" />
                    <span className="text-sm text-slate-300">
                      Multi-Report Dashboard
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Enhanced Tabs with Mobile Slider */}
        <Tabs defaultValue="property-summary" className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#81928d]/20 p-4 shadow-sm ring-1 ring-[#81928d]/10 relative">
            {/* Left scroll button - only show on mobile */}
            {isMobile && canScrollLeft && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute left-0 top-1/2 -translate-y-1/2 z-10 h-8 w-8 p-0 bg-white/80 backdrop-blur-sm shadow-md hover:bg-[#81928d]/10 rounded-lg"
                onClick={() => scroll("left")}
              >
                <ChevronLeft className="h-4 w-4 text-[#81928d]" />
              </Button>
            )}

            {/* Right scroll button - only show on mobile */}
            {isMobile && canScrollRight && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute right-0 top-1/2 -translate-y-1/2 z-10 h-8 w-8 p-0 bg-white/80 backdrop-blur-sm shadow-md hover:bg-[#81928d]/10 rounded-lg"
                onClick={() => scroll("right")}
              >
                <ChevronRight className="h-4 w-4 text-[#81928d]" />
              </Button>
            )}

            {/* Scrollable tabs container */}
            <div
              ref={scrollRef}
              className="overflow-x-auto scrollbar-hide -mx-2 sm:mx-0"
            >
              <TabsList
                className={`
                ${
                  isMobile
                    ? "flex w-max bg-[#81928d]/5 rounded-lg p-1 gap-0.5 sm:gap-1"
                    : "grid w-max min-w-full grid-cols-2 sm:grid-cols-5 bg-[#81928d]/5 rounded-lg p-1 gap-0.5 sm:gap-1"
                }
              `}
              >
                <TabsTrigger
                  value="property-summary"
                  className="flex items-center justify-center gap-1.5 text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d] transition-all duration-200"
                >
                  <Building className="h-3 w-3 sm:h-4 sm:w-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Property Summary</span>
                  <span className="sm:hidden">Properties</span>
                </TabsTrigger>
                <TabsTrigger
                  value="booking-report"
                  className="flex items-center justify-center gap-1.5 text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d] transition-all duration-200"
                >
                  <Receipt className="h-3 w-3 sm:h-4 sm:w-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Billing Report</span>
                  <span className="sm:hidden">Billing</span>
                </TabsTrigger>
                <TabsTrigger
                  value="room-booking-report"
                  className="flex items-center justify-center gap-1.5 text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d] transition-all duration-200"
                >
                  <Bed className="h-3 w-3 sm:h-4 sm:w-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Room Bookings</span>
                  <span className="sm:hidden">Rooms</span>
                </TabsTrigger>
                <TabsTrigger
                  value="revenue-report"
                  className="flex items-center justify-center gap-1.5 text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d] transition-all duration-200"
                >
                  <Users className="h-3 w-3 sm:h-4 sm:w-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Leads Summary</span>
                  <span className="sm:hidden">Leads</span>
                </TabsTrigger>
                <TabsTrigger
                  value="occupancy-report"
                  className="flex items-center justify-center gap-1.5 text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d] transition-all duration-200"
                >
                  <Calendar className="h-3 w-3 sm:h-4 sm:w-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Booking Report</span>
                  <span className="sm:hidden">Bookings</span>
                </TabsTrigger>
              </TabsList>
            </div>
          </div>

          <TabsContent value="property-summary" className="space-y-6">
            <PropertySummaryReport />
          </TabsContent>

          <TabsContent value="booking-report" className="space-y-6">
            <BillingReport />
          </TabsContent>

          <TabsContent value="room-booking-report" className="space-y-6">
            <RoomBookingReport />
          </TabsContent>

          <TabsContent value="revenue-report" className="space-y-6">
            <LeadsReport />
          </TabsContent>

          <TabsContent value="occupancy-report" className="space-y-6">
            <DatewiseBookingReport />
          </TabsContent>
        </Tabs>
      </div>
    </PermissionGuard>
  );
};

export default Reports;
