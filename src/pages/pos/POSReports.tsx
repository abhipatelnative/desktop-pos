import React, { useState, useEffect, useMemo } from "react";
import {
    BarChart3,
    Download,
    Calendar,
    DollarSign,
    ShoppingCart,
    TrendingUp,
    FileText,
    ClipboardList,
    Receipt,
    CreditCard,
    Package,
    Users,
    Filter,
    RefreshCw,
    Shield,
    ChevronDown,
    FileSpreadsheet,
    File,
    Loader2
} from "lucide-react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { getReportData, getItemReportData, getReportSummary, getGSTReportData, getGSTBillsReportData, getDayWiseReportData } from "@/services/orderApi";
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// Types
interface TaxBreakdownItem {
    id: string;
    title: string;
    tax_type: string;
    type: string;
    rate: number;
    amount: number;
}

interface Order {
    id: string;
    order_number: string;
    order_type: string;
    table_id?: string;
    table_number?: string;
    area_name?: string;
    subtotal: number;
    tax_amount: number;
    cgst_amount?: number;
    sgst_amount?: number;
    discount_amount: number;
    service_charge: number;
    total_amount: number;
    status: string;
    created_at: string;
    round_off?: number;
    tax_breakdown?: TaxBreakdownItem[];
    pos_order_items?: OrderItem[];
    pos_bills?: Bill[];
    created_by_name?: string;
    assigned_to_name?: string;
    billed_by_name?: string;
}

interface OrderItem {
    id: string;
    item_name: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
    tax_amount?: number;
    cgst_amount?: number;
    sgst_amount?: number;
    gst_percentage?: number;
}

interface Bill {
    id: string;
    bill_number: string;
    table_number?: string;
    payment_status: string;
    bill_status: string;
    created_at?: string;
    invoice_number?: string;
    pos_payments?: Payment[];
}

interface Payment {
    id: string;
    payment_method: string;
    amount: number;
    created_at: string;
}

const getOrderBillNumber = (order: Order): string => {
    const direct = (order as any).bill_number || (order as any).invoice_number;
    if (direct) return String(direct);
    if (order.pos_bills && order.pos_bills.length > 0) {
        return order.pos_bills[0].bill_number || order.pos_bills[0].invoice_number || order.order_number || '';
    }
    return order.order_number || '';
};

const extractBillSequence = (billNumber: string): number | null => {
    if (!billNumber) return null;
    const matches = String(billNumber).match(/(\d+)(?!.*\d)/);
    if (!matches) return null;
    const value = Number(matches[1]);
    return Number.isFinite(value) ? value : null;
};

const getDisplayBillNumber = (billNumber: string): string => {
    // Show full bill/invoice number without trimming prefixes
    return billNumber ? String(billNumber) : '';
};

// Report dates in UTC so order-wise list matches DB and day-wise (both use UTC for "which day")
const formatOrderDateUTC = (isoString: string): string => {
    const d = new Date(isoString);
    return d.toLocaleDateString(undefined, { timeZone: 'UTC' });
};
const formatOrderDateTimeUTC = (isoString: string): string => {
    const d = new Date(isoString);
    return d.toLocaleString(undefined, { timeZone: 'UTC', dateStyle: 'short', timeStyle: 'short' });
};

const compareOrdersByBillSequenceAsc = (a: Order, b: Order): number => {
    const aSequence = extractBillSequence(getOrderBillNumber(a));
    const bSequence = extractBillSequence(getOrderBillNumber(b));

    if (aSequence !== null && bSequence !== null && aSequence !== bSequence) {
        return aSequence - bSequence;
    }
    if (aSequence !== null && bSequence === null) return -1;
    if (aSequence === null && bSequence !== null) return 1;

    const aTime = new Date(a.created_at).getTime();
    const bTime = new Date(b.created_at).getTime();
    return aTime - bTime;
};

const compareBillNumbersBySequenceAsc = (a: string, b: string): number => {
    const aSequence = extractBillSequence(a);
    const bSequence = extractBillSequence(b);

    if (aSequence !== null && bSequence !== null && aSequence !== bSequence) {
        return aSequence - bSequence;
    }
    if (aSequence !== null && bSequence === null) return -1;
    if (aSequence === null && bSequence !== null) return 1;
    return String(a).localeCompare(String(b));
};

const sortInvoiceNumbersAsc = (invoiceNumbers: string[]): string[] =>
    [...invoiceNumbers]
        .filter(Boolean)
        .sort(compareBillNumbersBySequenceAsc);

const getInvoiceRangeLabel = (invoiceNumbers: string[]): string => {
    const sortedInvoices = sortInvoiceNumbersAsc(invoiceNumbers);
    if (sortedInvoices.length === 0) return 'N/A';
    if (sortedInvoices.length === 1) return sortedInvoices[0];
    return `${sortedInvoices[0]} to ${sortedInvoices[sortedInvoices.length - 1]}`;
};

// ============================================
// EXPORT UTILITY FUNCTIONS
// ============================================

/** Rows to prepend to Excel/CSV exports so the report shows which restaurant it is for */
const getRestaurantExportHeaders = (restaurantName?: string, restaurantId?: string): any[] => [
    ['Restaurant:', restaurantName || 'N/A'],
    ['Restaurant ID:', restaurantId || 'N/A'],
    ['']
];

/**
 * Convert data to CSV format and trigger download
 */
const exportToCSV = (data: any[][], filename: string) => {
    const csvContent = data.map(row =>
        row.map(cell => {
            // Convert cell to string and escape quotes
            const cellStr = String(cell ?? '');
            // If cell contains comma, quote, or newline, wrap in quotes and escape existing quotes
            if (cellStr.includes(',') || cellStr.includes('"') || cellStr.includes('\n')) {
                return `"${cellStr.replace(/"/g, '""')}"`;
            }
            return cellStr;
        }).join(',')
    ).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

/**
 * Generate PDF with table data
 */
const exportToPDF = (
    title: string,
    headers: string[],
    data: any[][],
    summaryData: { label: string; value: string }[],
    filename: string,
    dateRange?: string
) => {
    const doc = new jsPDF();

    // Add title
    doc.setFontSize(18);
    doc.text(title, 14, 20);

    // Add date range if provided
    if (dateRange) {
        doc.setFontSize(10);
        doc.text(dateRange, 14, 28);
    }

    // Add generated timestamp
    doc.setFontSize(8);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 34);

    let yPosition = 42;

    // Add summary statistics if provided
    if (summaryData && summaryData.length > 0) {
        doc.setFontSize(12);
        doc.text('Summary', 14, yPosition);
        yPosition += 6;

        doc.setFontSize(10);
        summaryData.forEach(item => {
            doc.text(`${item.label}: ${item.value}`, 14, yPosition);
            yPosition += 6;
        });
        yPosition += 4;
    }

    // Add table
    (autoTable as any)(doc, {
        head: [headers],
        body: data,
        startY: yPosition,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [220, 38, 38], textColor: 255 },
        alternateRowStyles: { fillColor: [245, 245, 245] },
        margin: { top: 10 },
    });

    doc.save(filename);
};


// Reusable Pagination Controls Component
interface PaginationControlsProps {
    pagination: {
        page: number;
        limit: number;
        totalPages: number;
        totalRecords: number;
    };
    onPageChange: (page: number) => void;
    itemName?: string;
}

const PaginationControls: React.FC<PaginationControlsProps> = ({ pagination, onPageChange, itemName = "orders" }) => {
    if (!pagination || pagination.totalPages <= 1) return null;

    return (
        <div className="flex items-center justify-between mt-4 pt-4 border-t">
            <div className="text-sm text-slate-600">
                Showing {((pagination.page - 1) * pagination.limit) + 1} to {Math.min(pagination.page * pagination.limit, pagination.totalRecords)} of {pagination.totalRecords} {itemName}
            </div>
            <div className="flex gap-2">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onPageChange(pagination.page - 1)}
                    disabled={pagination.page === 1}
                >
                    Previous
                </Button>
                <div className="flex items-center gap-1">
                    {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                        let pageNum;
                        if (pagination.totalPages <= 5) {
                            pageNum = i + 1;
                        } else if (pagination.page <= 3) {
                            pageNum = i + 1;
                        } else if (pagination.page >= pagination.totalPages - 2) {
                            pageNum = pagination.totalPages - 4 + i;
                        } else {
                            pageNum = pagination.page - 2 + i;
                        }
                        return (
                            <Button
                                key={pageNum}
                                variant={pagination.page === pageNum ? "default" : "outline"}
                                size="sm"
                                onClick={() => onPageChange(pageNum)}
                                className="w-10"
                            >
                                {pageNum}
                            </Button>
                        );
                    })}
                </div>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onPageChange(pagination.page + 1)}
                    disabled={pagination.page === pagination.totalPages}
                >
                    Next
                </Button>
            </div>
        </div>
    );
};

const POSReports = () => {
    return (
        <POSPermissionGuard module="pos_reports">
            <POSReportsContent />
        </POSPermissionGuard>
    );
};

const POSReportsContent = () => {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [restaurantId, setRestaurantId] = useState<string>("");
    const [restaurantName, setRestaurantName] = useState<string>("");
    const [selectedReport, setSelectedReport] = useState<string | null>(null);

    // Helper for local date string (YYYY-MM-DD)
    const getLocalDateString = (d: Date = new Date()) => {
        const offset = d.getTimezoneOffset() * 60000;
        const localDate = new Date(d.getTime() - offset);
        return localDate.toISOString().split('T')[0];
    };

    // Date filters - Default to Today
    const [startDate, setStartDate] = useState<string>(getLocalDateString());
    const [endDate, setEndDate] = useState<string>(getLocalDateString());
    const [pendingStartDate, setPendingStartDate] = useState<string>(getLocalDateString());
    const [pendingEndDate, setPendingEndDate] = useState<string>(getLocalDateString());
    const [selectedFilter, setSelectedFilter] = useState<string>('today');

    // Data
    const [orders, setOrders] = useState<Order[]>([]);
    const [paymentFilter, setPaymentFilter] = useState<string>('all');

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);

    // Totals from backend
    const [reportTotals, setReportTotals] = useState({
        totalOrders: 0,
        totalAmount: 0,
        totalDiscount: 0,
        totalCGST: 0,
        totalSGST: 0,
        totalGrandTotal: 0
    });
    const [reportSummary, setReportSummary] = useState<any>(null);

    // Dedicated report data (from optimized endpoints)
    const [gstReportData, setGstReportData] = useState<any>(null);
    const [gstBillsReportData, setGstBillsReportData] = useState<any>(null);
    const [dayWiseReportData, setDayWiseReportData] = useState<any>(null);
    const [itemRefreshTrigger, setItemRefreshTrigger] = useState(0);

    // Report cards configuration
    const reportCards = [
        {
            id: 'sales',
            title: 'Sales Report',
            description: 'Complete bill-wise sales with itemized breakdown',
            icon: Receipt,
            color: 'from-blue-500 to-blue-600',
            bgLight: 'bg-blue-50',
            textColor: 'text-blue-600'
        },
        {
            id: 'gst',
            title: 'GST Report',
            description: 'Tax breakdown with CGST/SGST details',
            icon: FileText,
            color: 'from-purple-500 to-purple-600',
            bgLight: 'bg-purple-50',
            textColor: 'text-purple-600'
        },
        {
            id: 'gstbills',
            title: 'GST Bills Report',
            description: 'Bills with customer name, phone & GST number',
            icon: Shield,
            color: 'from-amber-500 to-amber-600',
            bgLight: 'bg-amber-50',
            textColor: 'text-amber-600'
        },
        {
            id: 'payment',
            title: 'Payment Report',
            description: 'Payment method wise collection summary',
            icon: CreditCard,
            color: 'from-green-500 to-green-600',
            bgLight: 'bg-green-50',
            textColor: 'text-green-600'
        },
        {
            id: 'items',
            title: 'Item Report',
            description: 'Category & item-wise sales analysis',
            icon: Package,
            color: 'from-orange-500 to-orange-600',
            bgLight: 'bg-orange-50',
            textColor: 'text-orange-600'
        },
        {
            id: 'summary',
            title: 'Summary Report',
            description: 'Quick overview of all key metrics',
            icon: BarChart3,
            color: 'from-cyan-500 to-cyan-600',
            bgLight: 'bg-cyan-50',
            textColor: 'text-cyan-600'
        },
        {
            id: 'daywise',
            title: 'Day-Wise Report',
            description: 'Daily breakdown of sales performance',
            icon: Calendar,
            color: 'from-pink-500 to-pink-600',
            bgLight: 'bg-pink-50',
            textColor: 'text-pink-600'
        },
        {
            id: 'ordersummary',
            title: 'Order Summary Report',
            description: 'Payment method wise order count & totals',
            icon: ClipboardList,
            color: 'from-indigo-500 to-indigo-600',
            bgLight: 'bg-indigo-50',
            textColor: 'text-indigo-600'
        }
    ];

    // Load restaurant from localStorage
    useEffect(() => {
        const posRestaurant = localStorage.getItem("pos_current_restaurant");
        if (posRestaurant) {
            try {
                const parsed = JSON.parse(posRestaurant);
                setRestaurantId(parsed.id || "");
                setRestaurantName(parsed.name || parsed.restaurant_name || "");
            } catch (e) {
                console.error("Failed to parse restaurant:", e);
            }
        }
    }, []);

    // Fetch data when filters change
    useEffect(() => {
        // Item Report and Order Summary manage their own data fetching internally.
        if (!restaurantId || !selectedReport) return;
        if (selectedReport === 'items' || selectedReport === 'ordersummary') return;
        fetchReportData(1);
    }, [restaurantId, startDate, endDate, paymentFilter, selectedReport]);

    const fetchReportData = async (page: number = 1) => {
        if (!restaurantId) {
            toast({
                title: "Error",
                description: "Please select a restaurant",
                variant: "destructive"
            });
            return;
        }

        setLoading(true);
        try {
            // Route each report type to its dedicated optimized endpoint
            if (selectedReport === 'gst') {
                // GST Report: use dedicated paginated endpoint
                const response = await getGSTReportData(restaurantId, startDate, endDate, page, 50, paymentFilter);
                if (!response.success) throw new Error(response.error || "Failed to fetch GST report");
                setGstReportData(response.data);
                setReportTotals({
                    totalOrders: response.data?.totals?.totalOrders || 0,
                    totalAmount: response.data?.totals?.taxableAmount || 0,
                    totalDiscount: response.data?.totals?.totalDiscount || 0,
                    totalCGST: response.data?.totals?.totalCGST || 0,
                    totalSGST: response.data?.totals?.totalSGST || 0,
                    totalGrandTotal: response.data?.totals?.totalGrandTotal || 0
                });
                setCurrentPage(response.data?.pagination?.page || 1);
                setTotalPages(response.data?.pagination?.totalPages || 1);
                setTotalRecords(response.data?.pagination?.totalRecords || 0);
                setOrders([]); // GST uses its own data, not orders
            } else if (selectedReport === 'gstbills') {
                // GST Bills Report: bills with customer name, phone, GST number
                const response = await getGSTBillsReportData(restaurantId, startDate, endDate, page, 50, paymentFilter);
                if (!response.success) throw new Error(response.error || "Failed to fetch GST bills report");
                setGstBillsReportData(response.data);
                setReportTotals({
                    totalOrders: response.data?.totals?.totalBills || 0,
                    totalAmount: 0,
                    totalDiscount: 0,
                    totalCGST: 0,
                    totalSGST: 0,
                    totalGrandTotal: response.data?.totals?.totalAmount || 0
                });
                setCurrentPage(response.data?.pagination?.page || 1);
                setTotalPages(response.data?.pagination?.totalPages || 1);
                setTotalRecords(response.data?.pagination?.totalRecords || 0);
                setOrders([]);
            } else if (selectedReport === 'daywise') {
                // DayWise Report: use dedicated endpoint
                const response = await getDayWiseReportData(restaurantId, startDate, endDate, paymentFilter);
                if (!response.success) throw new Error(response.error || "Failed to fetch day-wise report");
                setDayWiseReportData(response.data);
                setOrders([]);
            } else if (selectedReport === 'summary' || selectedReport === 'payment') {
                // Summary & Payment: use report-summary endpoint
                const response = await getReportSummary(restaurantId, startDate, endDate, paymentFilter);
                if (!response.success) throw new Error(response.error || "Failed to fetch report summary");
                setReportTotals(response.data?.totals || {
                    totalOrders: 0, totalAmount: 0, totalDiscount: 0,
                    totalCGST: 0, totalSGST: 0, totalGrandTotal: 0
                });
                setReportSummary(response.data?.summary || null);
                setOrders([]);
            } else if (selectedReport === 'sales') {
                // Sales report: use original paginated endpoint (20 per page)
                const response = await getReportData(restaurantId, startDate, endDate, page, 20, paymentFilter);
                if (!response.success) throw new Error(response.error || "Failed to fetch report data");

                if (Array.isArray(response.data)) {
                    setOrders(response.data);
                    setReportTotals({
                        totalOrders: response.data.length,
                        totalAmount: response.data.reduce((sum, o) => sum + (o.total_amount || 0), 0),
                        totalDiscount: response.data.reduce((sum, o) => sum + (o.discount_amount || 0), 0),
                        totalCGST: 0, totalSGST: 0,
                        totalGrandTotal: response.data.reduce((sum, o) => sum + (o.total_amount || 0), 0)
                    });
                    setCurrentPage(1);
                    setTotalPages(1);
                    setTotalRecords(response.data.length);
                } else {
                    setOrders(response.data?.orders || []);
                    setReportTotals(response.data?.totals || {
                        totalOrders: 0, totalAmount: 0, totalDiscount: 0,
                        totalCGST: 0, totalSGST: 0, totalGrandTotal: 0
                    });
                    setReportSummary(response.data?.summary || null);
                    setCurrentPage(response.data?.pagination?.page || 1);
                    setTotalPages(response.data?.pagination?.totalPages || 1);
                    setTotalRecords(response.data?.pagination?.totalRecords || 0);
                }
            } else {
                // No-op for reports that fetch their own data (items, ordersummary)
                setOrders([]);
            }
        } catch (error: any) {
            console.error("Error fetching report data:", error);
            const errorMsg = error.message || "Failed to fetch report data";
            if (errorMsg.includes("timeout") || errorMsg.includes("canceling statement")) {
                toast({
                    title: "Query Timeout",
                    description: "Too much data to load. Please narrow the date range.",
                    variant: "destructive",
                    duration: 7000
                });
            } else {
                toast({
                    title: "Error",
                    description: errorMsg,
                    variant: "destructive"
                });
            }
            setOrders([]);
            setGstReportData(null);
            setDayWiseReportData(null);
            setReportTotals({
                totalOrders: 0, totalAmount: 0, totalDiscount: 0,
                totalCGST: 0, totalSGST: 0, totalGrandTotal: 0
            });
        } finally {
            setLoading(false);
        }
    };

    const handlePageChange = (newPage: number) => {
        setCurrentPage(newPage);
        fetchReportData(newPage);
    };

    const handleRefresh = () => {
        if (selectedReport === 'items') {
            setLoading(true);
            setItemRefreshTrigger(prev => prev + 1);
            return;
        }
        fetchReportData(1);
    };

    const fetchFullPeriodData = async () => {
        if (!restaurantId) return null;
        try {
            const response = await getReportData(restaurantId, startDate, endDate, 1, 10000, paymentFilter);
            if (response.success && response.data) {
                return response.data;
            }
            return null;
        } catch (error) {
            console.error("Error fetching full period data:", error);
            return null;
        }
    };

    const handleQuickFilter = (filterName: string, start: Date, end: Date) => {
        const quickStart = getLocalDateString(start);
        const quickEnd = getLocalDateString(end);
        setStartDate(quickStart);
        setEndDate(quickEnd);
        setPendingStartDate(quickStart);
        setPendingEndDate(quickEnd);
        setSelectedFilter(filterName);
        setCurrentPage(1);
    };

    const hasCustomDateChanges =
        selectedFilter === 'custom' &&
        (pendingStartDate !== startDate || pendingEndDate !== endDate);

    const handleApplyCustomDateFilter = () => {
        if (!pendingStartDate || !pendingEndDate) {
            toast({
                title: "Invalid Date Range",
                description: "Please select both start and end dates.",
                variant: "destructive"
            });
            return;
        }

        if (pendingEndDate < pendingStartDate) {
            toast({
                title: "Invalid Date Range",
                description: "End date cannot be before start date.",
                variant: "destructive"
            });
            return;
        }

        setStartDate(pendingStartDate);
        setEndDate(pendingEndDate);
        setCurrentPage(1);
    };

    const quickFilters = [
        { id: 'today', label: 'Today', getRange: () => { const t = new Date(); return [t, t]; } },
        { id: 'yesterday', label: 'Yesterday', getRange: () => { const d = new Date(); d.setDate(d.getDate() - 1); return [d, d]; } },
        { id: 'last7', label: 'Last 7 Days', getRange: () => { const t = new Date(); const s = new Date(t); s.setDate(s.getDate() - 7); return [s, t]; } },
        { id: 'last30', label: 'Last 30 Days', getRange: () => { const t = new Date(); const s = new Date(t); s.setDate(s.getDate() - 30); return [s, t]; } },
        { id: 'thisMonth', label: 'This Month', getRange: () => { const t = new Date(); const s = new Date(t.getFullYear(), t.getMonth(), 1); return [s, t]; } },
        { id: 'lastMonth', label: 'Last Month', getRange: () => { const t = new Date(); return [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)]; } },
    ];

    // Render report cards grid
    const renderReportCards = () => (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {reportCards.map((report) => {
                const IconComponent = report.icon;
                return (
                    <Card
                        key={report.id}
                        className={`cursor-pointer transition-all duration-300 hover:shadow-xl hover:scale-[1.02] border-0 overflow-hidden group`}
                        onClick={() => setSelectedReport(report.id)}
                    >
                        <div className={`h-2 bg-gradient-to-r ${report.color}`} />
                        <CardContent className="p-6">
                            <div className="flex items-start gap-4">
                                <div className={`p-3 rounded-xl ${report.bgLight} group-hover:scale-110 transition-transform duration-300`}>
                                    <IconComponent className={`w-6 h-6 ${report.textColor}`} />
                                </div>
                                <div className="flex-1">
                                    <h3 className="font-semibold text-lg text-slate-800 mb-1">{report.title}</h3>
                                    <p className="text-sm text-slate-500">{report.description}</p>
                                </div>
                            </div>
                            <div className="mt-4 flex items-center justify-end">
                                <span className={`text-sm font-medium ${report.textColor} flex items-center gap-1`}>
                                    View Report
                                    <ChevronDown className="w-4 h-4 rotate-[-90deg]" />
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                );
            })}
        </div>
    );

    // Render date filter bar
    const renderFilterBar = () => (
        <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-4">
                <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                    {/* Date Inputs */}
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                            <Label className="text-sm font-medium text-slate-600 whitespace-nowrap">From</Label>
                            <Input
                                type="date"
                                value={pendingStartDate}
                                onChange={(e) => {
                                    const nextStartDate = e.target.value;
                                    setPendingStartDate(nextStartDate);
                                    if (pendingEndDate < nextStartDate) {
                                        setPendingEndDate(nextStartDate);
                                    }
                                    setSelectedFilter('custom');
                                }}
                                className="w-40"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <Label className="text-sm font-medium text-slate-600 whitespace-nowrap">To</Label>
                            <Input
                                type="date"
                                value={pendingEndDate}
                                onChange={(e) => {
                                    setPendingEndDate(e.target.value);
                                    setSelectedFilter('custom');
                                }}
                                min={pendingStartDate}
                                className="w-40"
                            />
                        </div>
                    </div>

                    {/* Quick Filters */}
                    <div className="flex flex-wrap gap-2">
                        {quickFilters.map((filter) => (
                            <Button
                                key={filter.id}
                                variant={selectedFilter === filter.id ? 'default' : 'outline'}
                                size="sm"
                                onClick={() => {
                                    const [start, end] = filter.getRange();
                                    handleQuickFilter(filter.id, start, end);
                                }}
                                className={`h-8 text-xs ${selectedFilter === filter.id ? 'bg-red-500 hover:bg-red-600 border-red-500' : ''}`}
                            >
                                {filter.label}
                            </Button>
                        ))}
                    </div>

                    {/* Apply Button */}
                    <div className="flex gap-2 ml-auto">
                        {selectedFilter === 'custom' && (
                            <Button
                                onClick={handleApplyCustomDateFilter}
                                disabled={loading || !hasCustomDateChanges}
                                size="sm"
                            >
                                <Filter className="w-4 h-4 mr-2" />
                                Apply
                            </Button>
                        )}
                        <Button onClick={handleRefresh} disabled={loading} size="sm">
                            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                            Refresh
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    );

    // Render selected report
    const renderSelectedReport = () => {
        const currentReport = reportCards.find(r => r.id === selectedReport);
        if (!currentReport) return null;

        const IconComponent = currentReport.icon;

        return (
            <div className="space-y-4">
                {/* Report Header with Back Button */}
                <div className="flex items-center gap-4">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedReport(null)}
                        className="p-2"
                    >
                        <ChevronDown className="w-5 h-5 rotate-90" />
                    </Button>
                    <div className={`p-2 rounded-lg ${currentReport.bgLight}`}>
                        <IconComponent className={`w-5 h-5 ${currentReport.textColor}`} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-slate-800">{currentReport.title}</h2>
                        <p className="text-sm text-slate-500">{currentReport.description}</p>
                    </div>
                </div>

                {/* Filter Bar */}
                {renderFilterBar()}

                {/* Report Content */}
                <div className="mt-4">
                    {selectedReport === 'sales' && (
                        <SalesReport
                            restaurantId={restaurantId}
                            restaurantName={restaurantName}
                            orders={orders}
                            startDate={startDate}
                            endDate={endDate}
                            loading={loading}
                            totals={reportTotals}
                            pagination={{ page: currentPage, limit: 20, totalPages, totalRecords }}
                            onPageChange={handlePageChange}
                            onDownloadExcel={fetchFullPeriodData}
                        />
                    )}
                    {selectedReport === 'gst' && (
                        <GSTReport
                            restaurantId={restaurantId}
                            restaurantName={restaurantName}
                            orders={orders}
                            startDate={startDate}
                            endDate={endDate}
                            loading={loading}
                            totals={reportTotals}
                            summary={reportSummary}
                            pagination={{ page: currentPage, limit: 50, totalPages, totalRecords }}
                            onPageChange={handlePageChange}
                            paymentFilter={paymentFilter}
                            setPaymentFilter={setPaymentFilter}
                            onDownloadExcel={fetchFullPeriodData}
                            gstReportData={gstReportData}
                        />
                    )}
                    {selectedReport === 'gstbills' && (
                        <GSTBillsReport
                            restaurantId={restaurantId}
                            restaurantName={restaurantName}
                            orders={orders}
                            startDate={startDate}
                            endDate={endDate}
                            loading={loading}
                            totals={reportTotals}
                            summary={reportSummary}
                            pagination={{ page: currentPage, limit: 50, totalPages, totalRecords }}
                            onPageChange={handlePageChange}
                            paymentFilter={paymentFilter}
                            setPaymentFilter={setPaymentFilter}
                            gstBillsReportData={gstBillsReportData}
                        />
                    )}
                    {selectedReport === 'payment' && (
                        <PaymentReport
                            restaurantId={restaurantId}
                            restaurantName={restaurantName}
                            orders={orders}
                            startDate={startDate}
                            endDate={endDate}
                            loading={loading}
                            totals={reportTotals}
                            summary={reportSummary}
                            pagination={{ page: currentPage, limit: 20, totalPages, totalRecords }}
                            onPageChange={handlePageChange}
                            onDownloadExcel={fetchFullPeriodData}
                        />
                    )}
                    {selectedReport === 'items' && (
                        <ItemReport
                            restaurantId={restaurantId}
                            restaurantName={restaurantName}
                            startDate={startDate}
                            endDate={endDate}
                            refreshTrigger={itemRefreshTrigger}
                            onLoadingChange={setLoading}
                        />
                    )}
                    {selectedReport === 'summary' && (
                        <SummaryReport
                            restaurantId={restaurantId}
                            restaurantName={restaurantName}
                            orders={orders}
                            startDate={startDate}
                            endDate={endDate}
                            loading={loading}
                            totals={reportTotals}
                            summary={reportSummary}
                            onDownloadExcel={fetchFullPeriodData}
                        />
                    )}
                    {selectedReport === 'daywise' && (
                        <DayWiseReport
                            restaurantId={restaurantId}
                            restaurantName={restaurantName}
                            orders={orders}
                            startDate={startDate}
                            endDate={endDate}
                            loading={loading}
                            totals={reportTotals}
                            summary={reportSummary}
                            pagination={{ page: currentPage, limit: 20, totalPages, totalRecords }}
                            onPageChange={handlePageChange}
                            onDownloadExcel={fetchFullPeriodData}
                            dayWiseReportData={dayWiseReportData}
                        />
                    )}
                    {selectedReport === 'ordersummary' && (
                        <OrderSummaryReport
                            restaurantId={restaurantId}
                            restaurantName={restaurantName}
                            startDate={startDate}
                            endDate={endDate}
                        />
                    )}
                </div>
            </div>
        );
    };

    return (
        <>
            <div className="p-6 space-y-6 min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800">
                            {selectedReport ? '' : 'POS Reports'}
                        </h1>
                        {!selectedReport && (
                            <p className="text-slate-600">Select a report to view detailed analytics</p>
                        )}
                    </div>
                    {!selectedReport && (
                        <div className="flex items-center gap-3 text-sm text-slate-500">
                            <Calendar className="w-4 h-4" />
                            <span>{new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
                        </div>
                    )}
                </div>

                {/* Main Content */}
                {selectedReport ? renderSelectedReport() : renderReportCards()}
            </div>
        </>
    );
};

// ============================================
// SALES REPORT COMPONENT
// ============================================
interface ReportProps {
    orders?: Order[];
    startDate: string;
    endDate: string;
    restaurantId: string;
    restaurantName?: string;
    loading?: boolean;
    totals?: {
        totalOrders: number;
        totalAmount: number;
        totalDiscount: number;
        totalCGST: number;
        totalSGST: number;
        totalGrandTotal: number;
    };
    pagination?: {
        page: number;
        limit: number;
        totalPages: number;
        totalRecords: number;
    };
    summary?: {
        dayWise: any[];
        paymentMethods: any[];
        topItems: any[];
    };
    onPageChange?: (page: number) => void;
    onDownloadExcel?: () => Promise<any>;
    paymentFilter?: string;
    setPaymentFilter?: (filter: string) => void;
    gstReportData?: any;
    dayWiseReportData?: any;
    refreshTrigger?: number;
    onLoadingChange?: (loading: boolean) => void;
}

const SalesReport: React.FC<ReportProps> = ({ orders, startDate, endDate, restaurantId, restaurantName, loading, totals, pagination, onPageChange, onDownloadExcel }) => {
    const { toast } = useToast();
    const [isExporting, setIsExporting] = useState(false);
    const sortedOrders = useMemo(() => [...orders].sort(compareOrdersByBillSequenceAsc), [orders]);

    const stats = useMemo(() => {
        const totalOrders = totals?.totalOrders ?? orders.length;
        const completedOrders = orders.filter(o => o.status === 'COMPLETED').length;
        const cancelledOrders = orders.filter(o => o.status === 'CANCELLED').length;
        const totalSales = totals?.totalGrandTotal ?? orders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
        const totalTax = totals
            ? (totals.totalCGST || 0) + (totals.totalSGST || 0)
            : orders.reduce((sum, o) => sum + (o.tax_amount || 0), 0);
        const totalDiscount = totals?.totalDiscount ?? orders.reduce((sum, o) => sum + (o.discount_amount || 0), 0);
        const avgOrderValue = totalOrders > 0 ? totalSales / totalOrders : 0;

        // Group by order type
        const byOrderType = orders.reduce((acc: any, order) => {
            const type = order.order_type || 'UNKNOWN';
            if (!acc[type]) {
                acc[type] = { count: 0, total: 0 };
            }
            acc[type].count += 1;
            acc[type].total += order.total_amount || 0;
            return acc;
        }, {});

        // Group by date
        const byDate = orders.reduce((acc: any, order) => {
            const date = new Date(order.created_at).toISOString().split('T')[0];
            if (!acc[date]) {
                acc[date] = { count: 0, total: 0 };
            }
            acc[date].count += 1;
            acc[date].total += order.total_amount || 0;
            return acc;
        }, {});

        return {
            totalOrders,
            completedOrders,
            cancelledOrders,
            totalSales,
            totalTax,
            totalDiscount,
            avgOrderValue,
            byOrderType,
            byDate
        };
    }, [orders, totals]);

    const downloadExcel = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals };

            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exportOrders = (exportData.orders || []).slice().sort(compareOrdersByBillSequenceAsc);
            const exportTotals = exportData.totals || { totalOrders: 0, totalAmount: 0, totalDiscount: 0, totalCGST: 0, totalSGST: 0, totalGrandTotal: 0 };

            const wb = XLSX.utils.book_new();

            // Summary Sheet
            const summaryData = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Sales Report'],
                ['Period:', `${startDate} to ${endDate}`],
                ['Generated:', new Date().toLocaleString()],
                [],
                ['Summary Statistics'],
                ['Total Orders', exportTotals.totalOrders],
                ['Total Sales', `₹${exportTotals.totalGrandTotal.toFixed(2)}`],
                ['Total Tax', `₹${(exportTotals.totalCGST + exportTotals.totalSGST).toFixed(2)}`],
                ['Total Discount', `₹${exportTotals.totalDiscount.toFixed(2)}`],
                [],
                ['Order Details']
            ];

            const orderHeaders = [
                'Bill No.', 'Date', 'Payment Type', 'Order Type', 'Area Type', 'Assigned To', 'Billed By', 'Amount', 'Discount', 'CGST', 'SGST', 'Total'
            ];

            const orderData = exportOrders.map(order => {
                const methods = new Set<string>();
                order.pos_bills?.forEach(bill => {
                    bill.pos_payments?.forEach(p => {
                        if (p.payment_method) methods.add(p.payment_method);
                    });
                });

                let cgst = 0, sgst = 0;
                if (order.tax_breakdown && Array.isArray(order.tax_breakdown)) {
                    order.tax_breakdown.forEach((t: any) => {
                        if (t.title === 'CGST') cgst = t.amount || 0;
                        else if (t.title === 'SGST') sgst = t.amount || 0;
                    });
                }

                const displayBillNum = getDisplayBillNumber(getOrderBillNumber(order));

                return [
                    displayBillNum,
                    formatOrderDateTimeUTC(order.pos_bills?.[0]?.created_at || order.created_at),
                    Array.from(methods).join(", ") || "N/A",
                    order.order_type,
                    (order as any).area_name || 'N/A',
                    order.assigned_to_name || 'N/A',
                    order.billed_by_name || 'N/A',
                    parseFloat((order.subtotal || 0).toFixed(2)),
                    parseFloat((order.discount_amount || 0).toFixed(2)),
                    parseFloat(cgst.toFixed(2)),
                    parseFloat(sgst.toFixed(2)),
                    parseFloat((order.total_amount || 0).toFixed(2))
                ];
            });

            const totalsRow = [
                'TOTAL', '', '', '', '', '', '',
                parseFloat(exportTotals.totalAmount.toFixed(2)),
                parseFloat(exportTotals.totalDiscount.toFixed(2)),
                parseFloat(exportTotals.totalCGST.toFixed(2)),
                parseFloat(exportTotals.totalSGST.toFixed(2)),
                parseFloat(exportTotals.totalGrandTotal.toFixed(2))
            ];

            const allData = [...summaryData, orderHeaders, ...orderData, totalsRow];
            const ws = XLSX.utils.aoa_to_sheet(allData);

            ws['!cols'] = [
                { wch: 15 },  // Order No.
                { wch: 20 },  // Date
                { wch: 20 },  // Payment Type
                { wch: 12 },  // Order Type
                { wch: 12 },  // Area Type
                { wch: 15 },  // Assigned To
                { wch: 15 },  // Billed By
                { wch: 12 },  // Amount
                { wch: 12 },  // Discount
                { wch: 12 },  // CGST (A)
                { wch: 12 },  // SGST (A)
                { wch: 12 }   // Total
            ];

            XLSX.utils.book_append_sheet(wb, ws, 'Sales Report');

            const filename = `Sales_Report_${startDate}_to_${endDate}.xlsx`;
            XLSX.writeFile(wb, filename);

            toast({
                title: "Success",
                description: "Sales report downloaded successfully"
            });
        } catch (error) {
            console.error("Error generating Excel:", error);
            toast({
                title: "Error",
                description: "Failed to generate Excel file",
                variant: "destructive"
            });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadPDF = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals };

            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exportOrders = (exportData.orders || []).slice().sort(compareOrdersByBillSequenceAsc);
            const exportTotals = exportData.totals || { totalOrders: 0, totalAmount: 0, totalDiscount: 0, totalCGST: 0, totalSGST: 0, totalGrandTotal: 0 };

            const headers = ['Bill No.', 'Date', 'Payment Type', 'Order Type', 'Area Type', 'Assigned To', 'Billed By', 'Amount', 'Discount', 'CGST', 'SGST', 'Total'];

            const data = exportOrders.map(order => {
                const methods = new Set<string>();
                order.pos_bills?.forEach(bill => {
                    bill.pos_payments?.forEach(p => {
                        if (p.payment_method) methods.add(p.payment_method);
                    });
                });

                let cgst = 0, sgst = 0;
                if (order.tax_breakdown && Array.isArray(order.tax_breakdown)) {
                    order.tax_breakdown.forEach((t: any) => {
                        if (t.title === 'CGST') cgst = t.amount || 0;
                        else if (t.title === 'SGST') sgst = t.amount || 0;
                    });
                }

                const displayBillNum = getDisplayBillNumber(getOrderBillNumber(order));

                return [
                    displayBillNum,
                    formatOrderDateTimeUTC(order.pos_bills?.[0]?.created_at || order.created_at),
                    methods.size > 0 ? Array.from(methods).join(", ") : "PENDING",
                    order.order_type,
                    (order as any).area_name || 'N/A',
                    order.assigned_to_name || 'N/A',
                    order.billed_by_name || 'N/A',
                    `Rs.${(order.subtotal || 0).toFixed(2)}`,
                    `Rs.${(order.discount_amount || 0).toFixed(2)}`,
                    `Rs.${cgst.toFixed(2)}`,
                    `Rs.${sgst.toFixed(2)}`,
                    `Rs.${(order.total_amount || 0).toFixed(2)}`
                ];
            });

            // Add totals row
            data.push([
                'TOTAL', '', '', '', '', '', '',
                `Rs.${exportTotals.totalAmount.toFixed(2)}`,
                `Rs.${exportTotals.totalDiscount.toFixed(2)}`,
                `Rs.${exportTotals.totalCGST.toFixed(2)}`,
                `Rs.${exportTotals.totalSGST.toFixed(2)}`,
                `Rs.${exportTotals.totalGrandTotal.toFixed(2)}`
            ]);

            const summaryData = [
                { label: 'Total Orders', value: exportTotals.totalOrders.toString() },
                { label: 'Total Sales', value: `Rs.${exportTotals.totalGrandTotal.toFixed(2)}` },
                { label: 'Total Tax', value: `Rs.${(exportTotals.totalCGST + exportTotals.totalSGST).toFixed(2)}` },
                { label: 'Total Discount', value: `Rs.${exportTotals.totalDiscount.toFixed(2)}` }
            ];

            exportToPDF(
                'Sales Report',
                headers,
                data,
                summaryData,
                `Sales_Report_${startDate}_to_${endDate}.pdf`,
                `Period: ${startDate} to ${endDate}`
            );

            toast({
                title: "Success",
                description: "Sales report PDF downloaded successfully"
            });
        } catch (error) {
            console.error("Error generating PDF:", error);
            toast({
                title: "Error",
                description: "Failed to generate PDF file",
                variant: "destructive"
            });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadCSV = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals };

            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exportOrders = (exportData.orders || []).slice().sort(compareOrdersByBillSequenceAsc);
            const exportTotals = exportData.totals || { totalOrders: 0, totalAmount: 0, totalDiscount: 0, totalCGST: 0, totalSGST: 0, totalGrandTotal: 0 };

            const csvData: any[][] = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Sales Report'],
                [`Period: ${startDate} to ${endDate}`],
                [`Generated: ${new Date().toLocaleString()}`],
                [],
                ['Summary Statistics'],
                ['Total Orders', exportTotals.totalOrders],
                ['Total Sales', exportTotals.totalGrandTotal.toFixed(2)],
                ['Total Tax', (exportTotals.totalCGST + exportTotals.totalSGST).toFixed(2)],
                ['Total Discount', exportTotals.totalDiscount.toFixed(2)],
                [],
                ['Bill No.', 'Date', 'Payment Type', 'Order Type', 'Area Type', 'Assigned To', 'Billed By', 'Amount', 'Discount', 'CGST', 'SGST', 'Total']
            ];

            exportOrders.forEach(order => {
                const methods = new Set<string>();
                order.pos_bills?.forEach(bill => {
                    bill.pos_payments?.forEach(p => {
                        if (p.payment_method) methods.add(p.payment_method);
                    });
                });

                let cgst = 0, sgst = 0;
                if (order.tax_breakdown && Array.isArray(order.tax_breakdown)) {
                    order.tax_breakdown.forEach((t: any) => {
                        if (t.title === 'CGST') cgst = t.amount || 0;
                        else if (t.title === 'SGST') sgst = t.amount || 0;
                    });
                }

                const displayBillNum = getDisplayBillNumber(getOrderBillNumber(order));

                csvData.push([
                    displayBillNum,
                    formatOrderDateTimeUTC(order.pos_bills?.[0]?.created_at || order.created_at),
                    methods.size > 0 ? Array.from(methods).join(", ") : "PENDING",
                    order.order_type,
                    (order as any).area_name || 'N/A',
                    order.assigned_to_name || 'N/A',
                    order.billed_by_name || 'N/A',
                    (order.subtotal || 0).toFixed(2),
                    (order.discount_amount || 0).toFixed(2),
                    cgst.toFixed(2),
                    sgst.toFixed(2),
                    (order.total_amount || 0).toFixed(2)
                ]);
            });

            // Add totals row
            csvData.push([
                'TOTAL', '', '', '', '', '', '',
                exportTotals.totalAmount.toFixed(2),
                exportTotals.totalDiscount.toFixed(2),
                exportTotals.totalCGST.toFixed(2),
                exportTotals.totalSGST.toFixed(2),
                exportTotals.totalGrandTotal.toFixed(2)
            ]);

            exportToCSV(csvData, `Sales_Report_${startDate}_to_${endDate}.csv`);

            toast({
                title: "Success",
                description: "Sales report CSV downloaded successfully"
            });
        } catch (error) {
            console.error("Error generating CSV:", error);
            toast({
                title: "Error",
                description: "Failed to generate CSV file",
                variant: "destructive"
            });
        } finally {
            setIsExporting(false);
        }
    };

    if (loading) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-slate-400" />
                    <p className="text-slate-600">Loading report data...</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Orders</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats.totalOrders}</div>

                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Sales</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">
                            ₹{stats.totalSales.toFixed(2)}
                        </div>
                        <p className="text-xs text-slate-500">
                            Avg: ₹{stats.avgOrderValue.toFixed(2)}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Tax</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-blue-600">
                            ₹{stats.totalTax.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Discount</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-orange-600">
                            ₹{stats.totalDiscount.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Export Buttons */}
            <div className="flex justify-end">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button disabled={isExporting}>
                            {isExporting ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 mr-2" />
                            )}
                            Export
                            <ChevronDown className="w-4 h-4 ml-2" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onClick={downloadExcel} disabled={isExporting}>
                            <FileSpreadsheet className="w-4 h-4 mr-2" />
                            Excel (.xlsx)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadPDF} disabled={isExporting}>
                            <FileText className="w-4 h-4 mr-2" />
                            PDF (.pdf)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadCSV} disabled={isExporting}>
                            <File className="w-4 h-4 mr-2" />
                            CSV (.csv)
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Orders Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Order Details</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b">
                                    <th className="text-left p-2">Bill No.</th>
                                    <th className="text-left p-2">Date</th>
                                    <th className="text-left p-2">Status</th>
                                    <th className="text-left p-2">Table No.</th>
                                    <th className="text-left p-2">Payment Type</th>
                                    <th className="text-left p-2">Order Type</th>
                                    <th className="text-left p-2">Area Type</th>
                                    <th className="text-left p-2">Assigned To</th>
                                    <th className="text-left p-2">Billed By</th>
                                    <th className="text-right p-2">Amount</th>
                                    <th className="text-right p-2">Discount</th>
                                    <th className="text-right p-2">CGST (A)</th>
                                    <th className="text-right p-2">SGST (A)</th>
                                    <th className="text-right p-2">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {/* Totals Row at Top */}
                                {totals && (
                                    <tr className="border-b bg-blue-50 font-bold">
                                        <td className="p-2" colSpan={9}>TOTAL ({totals.totalOrders} orders)</td>
                                        <td className="p-2 text-right">₹{totals.totalAmount.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{totals.totalDiscount.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{totals.totalCGST.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{totals.totalSGST.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{totals.totalGrandTotal.toFixed(2)}</td>
                                    </tr>
                                )}

                                {sortedOrders.map(order => {
                                    const methods = new Set<string>();
                                    order.pos_bills?.forEach(bill => {
                                        bill.pos_payments?.forEach(p => {
                                            if (p.payment_method) methods.add(p.payment_method);
                                        });
                                    });
                                    const paymentMethodsString = methods.size > 0 ? Array.from(methods).join(", ") : "PENDING";

                                    // Extract CGST and SGST from tax_breakdown
                                    let cgstAmount = 0;
                                    let sgstAmount = 0;
                                    if (order.tax_breakdown && Array.isArray(order.tax_breakdown)) {
                                        order.tax_breakdown.forEach((tax: any) => {
                                            if (tax.title === 'CGST') {
                                                cgstAmount = tax.amount || 0;
                                            } else if (tax.title === 'SGST') {
                                                sgstAmount = tax.amount || 0;
                                            }
                                        });
                                    }

                                    const billNumber = getOrderBillNumber(order);
                                    const displayBillNumber = getDisplayBillNumber(billNumber);

                                    // Get area name (new format has it directly, old format needs lookup)
                                    let areaName = (order as any).area_name || 'N/A';

                                    return (
                                        <tr key={order.id} className="border-b hover:bg-slate-50">
                                            <td className="p-2" title={billNumber}>{displayBillNumber}</td>
                                            <td className="p-2">
                                                {formatOrderDateUTC(order.pos_bills?.[0]?.created_at || order.created_at)}
                                            </td>
                                            <td className="p-2">
                                                <span className={`px-2 py-1 rounded text-xs font-semibold ${order.pos_bills?.[0]?.bill_status === 'SETTLED' ? 'bg-green-200 text-green-800' :
                                                    order.pos_bills?.[0]?.bill_status === 'PAID' ? 'bg-blue-200 text-blue-800' :
                                                        order.pos_bills?.[0]?.bill_status === 'PRINTED' ? 'bg-yellow-200 text-yellow-800' :
                                                            'bg-gray-200 text-gray-800'
                                                    }`}>
                                                    {order.pos_bills?.[0]?.bill_status || 'N/A'}
                                                </span>
                                            </td>
                                            <td className="p-2">{order.table_number || 'N/A'}</td>
                                            <td className="p-2">{paymentMethodsString}</td>
                                            <td className="p-2">{order.order_type}</td>
                                            <td className="p-2">{areaName}</td>
                                            <td className="p-2">{order.assigned_to_name || 'N/A'}</td>
                                            <td className="p-2">{order.billed_by_name || 'N/A'}</td>
                                            <td className="p-2 text-right">₹{(order.subtotal || 0).toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{(order.discount_amount || 0).toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{cgstAmount.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{sgstAmount.toFixed(2)}</td>
                                            <td className="p-2 text-right font-semibold">
                                                ₹{(order.total_amount || 0).toFixed(2)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Controls */}
                    {pagination && pagination.totalPages > 1 && (
                        <div className="flex items-center justify-between mt-4 pt-4 border-t">
                            <div className="text-sm text-slate-600">
                                Showing {((pagination.page - 1) * pagination.limit) + 1} to {Math.min(pagination.page * pagination.limit, pagination.totalRecords)} of {pagination.totalRecords} orders
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onPageChange && onPageChange(pagination.page - 1)}
                                    disabled={pagination.page === 1}
                                >
                                    Previous
                                </Button>
                                <div className="flex items-center gap-1">
                                    {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                                        let pageNum;
                                        if (pagination.totalPages <= 5) {
                                            pageNum = i + 1;
                                        } else if (pagination.page <= 3) {
                                            pageNum = i + 1;
                                        } else if (pagination.page >= pagination.totalPages - 2) {
                                            pageNum = pagination.totalPages - 4 + i;
                                        } else {
                                            pageNum = pagination.page - 2 + i;
                                        }
                                        return (
                                            <Button
                                                key={pageNum}
                                                variant={pagination.page === pageNum ? "default" : "outline"}
                                                size="sm"
                                                onClick={() => onPageChange && onPageChange(pageNum)}
                                                className="w-10"
                                            >
                                                {pageNum}
                                            </Button>
                                        );
                                    })}
                                </div>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onPageChange && onPageChange(pagination.page + 1)}
                                    disabled={pagination.page === pagination.totalPages}
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
};

// ============================================
// GST REPORT HELPER
// ============================================
const calculateGSTStats = (orders: Order[]) => {
    let totalCGST = 0;
    let totalSGST = 0;
    let totalServiceCharge = 0;
    let totalDiscount = 0;
    let taxableAmount = 0;

    const byTaxTitle: any = {};
    const byDay: any = {};
    const orderDetails: any[] = [];

    const sortedOrders = [...orders].sort(compareOrdersByBillSequenceAsc);

    sortedOrders.forEach(order => {
        const billDate = order.pos_bills?.[0]?.created_at || order.created_at;
        const billDateObj = new Date(billDate);
        // Use UTC date so GST report matches backend and DB (timestamps stored in UTC)
        const y = billDateObj.getUTCFullYear();
        const m = String(billDateObj.getUTCMonth() + 1).padStart(2, '0');
        const d = String(billDateObj.getUTCDate()).padStart(2, '0');
        const orderDate = `${y}-${m}-${d}`;

        if (!byDay[orderDate]) {
            byDay[orderDate] = {
                date: orderDate,
                orders: 0,
                taxableAmount: 0,
                cgst: 0,
                sgst: 0,
                serviceCharge: 0,
                discount: 0,
                totalTax: 0,
                totalAmount: 0
            };
        }

        const billSubtotal = order.subtotal || 0;
        const billServiceCharge = order.service_charge || 0;
        const billDiscount = order.discount_amount || 0;
        const billTotalAmount = order.total_amount || 0;

        let billCGST = 0;
        let billSGST = 0;
        if (order.tax_breakdown && Array.isArray(order.tax_breakdown)) {
            order.tax_breakdown.forEach((tax: any) => {
                if (tax.title === 'CGST') billCGST = tax.amount || 0;
                else if (tax.title === 'SGST') billSGST = tax.amount || 0;
            });
        }

        const billTotalTax = billCGST + billSGST;

        taxableAmount += billSubtotal;
        totalCGST += billCGST;
        totalSGST += billSGST;
        totalServiceCharge += billServiceCharge;
        totalDiscount += billDiscount;

        byDay[orderDate].taxableAmount += billSubtotal;
        byDay[orderDate].orders += 1;
        byDay[orderDate].cgst += billCGST;
        byDay[orderDate].sgst += billSGST;
        byDay[orderDate].serviceCharge += billServiceCharge;
        byDay[orderDate].discount += billDiscount;
        byDay[orderDate].totalTax += billTotalTax;
        byDay[orderDate].totalAmount += billTotalAmount;

        if (order.tax_breakdown && Array.isArray(order.tax_breakdown)) {
            order.tax_breakdown.forEach((tax: TaxBreakdownItem) => {
                if (!tax.title) return;
                const title = tax.title.toUpperCase();
                const amount = tax.amount || 0;
                if (!byTaxTitle[title]) {
                    byTaxTitle[title] = {
                        title,
                        type: tax.type,
                        rate: tax.rate,
                        amount: 0,
                        count: 0
                    };
                }
                byTaxTitle[title].amount += amount;
                byTaxTitle[title].count += 1;
            });
        }

        const methods = new Set<string>();
        order.pos_bills?.forEach(bill => {
            bill.pos_payments?.forEach(p => {
                if (p.payment_method) methods.add(p.payment_method);
            });
        });
        const paymentMethod = methods.size > 0 ? Array.from(methods).join(", ") : "PENDING";

        const billNumber = getOrderBillNumber(order);
        const displayBillNumber = getDisplayBillNumber(billNumber);
        orderDetails.push({
            billNumber: displayBillNumber,
            orderNumber: order.order_number,
            date: formatOrderDateTimeUTC(billDate),
            createdAtMs: new Date(billDate).getTime(),
            billSequence: extractBillSequence(billNumber),
            orderType: order.order_type,
            status: order.status,
            paymentMethod: paymentMethod,
            subtotal: billSubtotal,
            discount: billDiscount,
            cgst: billCGST,
            sgst: billSGST,
            serviceCharge: billServiceCharge,
            totalTax: billTotalTax,
            totalAmount: billTotalAmount,
            taxBreakdown: order.tax_breakdown || []
        });
    });

    return {
        totalCGST,
        totalSGST,
        totalGST: totalCGST + totalSGST,
        totalServiceCharge,
        totalDiscount,
        taxableAmount,
        totalOrders: orders.length,
        totalGrandTotal: orders.reduce((sum, o) => sum + (o.total_amount || 0), 0),
        byTaxTitle: Object.values(byTaxTitle),
        byDay: Object.values(byDay).sort((a: any, b: any) => a.date.localeCompare(b.date)),
        orderDetails
    };
};

// ============================================
// GST REPORT COMPONENT (IMPROVED WITH TAX_BREAKDOWN)
// ============================================
const GSTReport: React.FC<ReportProps> = ({ orders, startDate, endDate, restaurantId, restaurantName, loading, totals, pagination, onPageChange, paymentFilter = 'all', setPaymentFilter, onDownloadExcel, gstReportData }) => {
    const { toast } = useToast();
    const [viewMode, setViewMode] = useState<'summary' | 'daily' | 'orders'>('summary');
    const [isExporting, setIsExporting] = useState(false);

    // Get available payment methods
    const paymentMethods = useMemo(() => {
        // If gstReportData has orderDetails with payment methods, extract from there
        if (gstReportData?.orderDetails) {
            const methods = new Set<string>();
            gstReportData.orderDetails.forEach((detail: any) => {
                if (detail.paymentMethod && detail.paymentMethod !== 'PENDING') {
                    detail.paymentMethod.split(', ').forEach((m: string) => methods.add(m.trim()));
                }
            });
            return Array.from(methods).sort();
        }
        const methods = new Set<string>();
        orders.forEach(order => {
            order.pos_bills?.forEach(bill => {
                bill.pos_payments?.forEach(payment => {
                    if (payment.payment_method) {
                        methods.add(payment.payment_method);
                    }
                });
            });
        });
        return Array.from(methods).sort();
    }, [orders, gstReportData]);

    // Use pre-computed GST data from new endpoint when available, fallback to client-side calc
    const gstStats = useMemo(() => {
        if (gstReportData) {
            return {
                totalCGST: gstReportData.totals?.totalCGST || 0,
                totalSGST: gstReportData.totals?.totalSGST || 0,
                totalGST: gstReportData.totals?.totalGST || 0,
                totalServiceCharge: gstReportData.totals?.totalServiceCharge || 0,
                totalDiscount: gstReportData.totals?.totalDiscount || 0,
                taxableAmount: gstReportData.totals?.taxableAmount || 0,
                totalOrders: gstReportData.totals?.totalOrders || 0,
                totalGrandTotal: gstReportData.totals?.totalGrandTotal || 0,
                byTaxTitle: gstReportData.byTaxTitle || [],
                byDay: gstReportData.byDay || [],
                orderDetails: gstReportData.orderDetails || []
            };
        }
        return calculateGSTStats(orders);
    }, [orders, gstReportData]);

    const downloadGSTExcel = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals };

            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exportOrders = exportData.orders || [];
            const exportTotals = exportData.totals || { totalOrders: 0, totalAmount: 0, totalDiscount: 0, totalCGST: 0, totalSGST: 0, totalGrandTotal: 0 };

            // Recalculate stats for export orders
            const { taxableAmount: exTaxable, totalCGST: exCGST, totalSGST: exSGST, totalGST: exGST, totalServiceCharge: exService, totalDiscount: exDisc, byTaxTitle: exTaxTitle, byDay: exByDay, orderDetails: exOrderDetails } = calculateGSTStats(exportOrders);


            // Validate data exists
            if (!gstStats) {
                toast({
                    title: "No Data",
                    description: "No data available to export. Please select a date range with orders.",
                    variant: "destructive"
                });
                return;
            }

            // Check if we have any data at all
            const hasDayData = gstStats.byDay && gstStats.byDay.length > 0;
            const hasOrderData = gstStats.orderDetails && gstStats.orderDetails.length > 0;

            if (!hasDayData && !hasOrderData) {
                toast({
                    title: "No Data",
                    description: "No data available to export. Please select a date range with orders.",
                    variant: "destructive"
                });
                return;
            }

            console.log('GST Excel Export:', {
                dayCount: gstStats.byDay?.length || 0,
                orderCount: gstStats.orderDetails?.length || 0,
                taxTitleCount: gstStats.byTaxTitle?.length || 0,
                byDay: gstStats.byDay,
                orderDetails: gstStats.orderDetails,
                byTaxTitle: gstStats.byTaxTitle
            });

            const wb = XLSX.utils.book_new();
            console.log('Workbook created');

            // Summary Sheet
            const summaryData: any[] = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Comprehensive Tax Report (GST Report)'],
                ['Period:', `${startDate} to ${endDate}`],
                ['Generated:', new Date().toLocaleString()],
                ...(paymentFilter !== 'all' ? [['Payment Filter:', paymentFilter]] : []),
                [''], // Empty row
                ['Tax Summary'],
                ['Total Taxable Amount', `₹${exTaxable.toFixed(2)}`],
                ['Total CGST', `₹${exCGST.toFixed(2)}`],
                ['Total SGST', `₹${exSGST.toFixed(2)}`],
                ['Total Service Charge', `₹${exService.toFixed(2)}`],
                ['Total Discount', `₹${exDisc.toFixed(2)}`],
                ['Total Tax', `₹${exGST.toFixed(2)}`],
                ['Total Sales Amount', `₹${exportTotals.totalGrandTotal.toFixed(2)}`],
                [''], // Empty row
                ['Tax Type Breakdown']
            ];

            const taxHeaders = [
                'Tax Title', 'Type', 'Tax Type', 'Rate', 'Total Amount', 'Count'
            ];

            const taxData = exTaxTitle.map((item: any) => [
                item.title, item.type || 'PERCENTAGE', item.tax_type || 'FORWARD', item.rate ? `${item.rate}%` : 'N/A', parseFloat(item.amount.toFixed(2)), item.count
            ]);

            const totalRow = [
                'TOTAL', '', '', '', parseFloat(exGST.toFixed(2)), exTaxTitle.reduce((sum: number, item: any) => sum + item.count, 0)
            ];

            const ws = XLSX.utils.aoa_to_sheet([...summaryData, taxHeaders, ...taxData, totalRow]);
            ws['!cols'] = [{ wch: 25 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 15 }, { wch: 10 }];
            XLSX.utils.book_append_sheet(wb, ws, 'Summary');

            // Day-wise Sheet
            const dayHeaders = ['Date', 'Orders', 'Taxable', 'Discount', 'CGST', 'SGST', 'Service', 'Total Tax', 'Total Amount'];
            const dayDataRows = exByDay.map((day: any) => [
                day.date || '', day.orders || 0, parseFloat((day.taxableAmount || 0).toFixed(2)), parseFloat((day.discount || 0).toFixed(2)), parseFloat((day.cgst || 0).toFixed(2)), parseFloat((day.sgst || 0).toFixed(2)), parseFloat((day.serviceCharge || 0).toFixed(2)), parseFloat((day.totalTax || 0).toFixed(2)), parseFloat((day.totalAmount || 0).toFixed(2))
            ]);

            const dayTotals = [
                'TOTAL', exByDay.reduce((sum: number, day: any) => sum + (day.orders || 0), 0), parseFloat(exTaxable.toFixed(2)), parseFloat(exDisc.toFixed(2)), parseFloat(exCGST.toFixed(2)), parseFloat(exSGST.toFixed(2)), parseFloat(exService.toFixed(2)), parseFloat(exGST.toFixed(2)), parseFloat(exportTotals.totalGrandTotal.toFixed(2))
            ];

            const daySheetData = [...getRestaurantExportHeaders(restaurantName, restaurantId), ['Day-wise Tax Report'], ['Period:', `${startDate} to ${endDate}`], ...(paymentFilter !== 'all' ? [['Payment Filter:', paymentFilter]] : []), [''], dayHeaders, ...dayDataRows, dayTotals];
            const ws2 = XLSX.utils.aoa_to_sheet(daySheetData);
            ws2['!cols'] = [{ wch: 12 }, { wch: 8 }, { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 15 }];
            XLSX.utils.book_append_sheet(wb, ws2, 'Day-wise');

            // Order-wise Sheet
            const orderHeaders = ['Bill Number', 'Date', 'Type', 'Status', 'Payment Method', 'Subtotal', 'Discount', 'CGST', 'SGST', 'Service Charge', 'Total Tax', 'Total Amount'];
            const orderDataRows = exOrderDetails.map((order: any) => [
                order.billNumber || order.orderNumber || '', order.date || '', order.orderType || '', order.status || '', order.paymentMethod || 'N/A', parseFloat((order.subtotal || 0).toFixed(2)), parseFloat((order.discount || 0).toFixed(2)), parseFloat((order.cgst || 0).toFixed(2)), parseFloat((order.sgst || 0).toFixed(2)), parseFloat((order.serviceCharge || 0).toFixed(2)), parseFloat((order.totalTax || 0).toFixed(2)), parseFloat((order.totalAmount || 0).toFixed(2))
            ]);

            const orderTotals = [
                'TOTAL', '', '', '', '', parseFloat(exTaxable.toFixed(2)), parseFloat(exDisc.toFixed(2)), parseFloat(exCGST.toFixed(2)), parseFloat(exSGST.toFixed(2)), parseFloat(exService.toFixed(2)), parseFloat(exGST.toFixed(2)), parseFloat(exportTotals.totalGrandTotal.toFixed(2))
            ];

            const orderSheetData = [...getRestaurantExportHeaders(restaurantName, restaurantId), ['Order-wise Tax Details'], ['Period:', `${startDate} to ${endDate}`], ...(paymentFilter !== 'all' ? [['Payment Filter:', paymentFilter]] : []), [''], orderHeaders, ...orderDataRows, orderTotals];
            const ws3 = XLSX.utils.aoa_to_sheet(orderSheetData);
            ws3['!cols'] = [{ wch: 15 }, { wch: 20 }, { wch: 12 }, { wch: 12 }, { wch: 20 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 12 }, { wch: 15 }];
            XLSX.utils.book_append_sheet(wb, ws3, 'Order-wise');
            XLSX.writeFile(wb, `GST_Tax_Report_${startDate}_to_${endDate}${paymentFilter !== 'all' ? `_${paymentFilter}` : ''}.xlsx`);
            toast({ title: "Success", description: "GST/Tax report downloaded successfully (3 sheets: Summary, Day-wise, Order-wise)" });
        } catch (error: any) {
            console.error("Error generating Excel:", error);
            toast({ title: "Error", description: error.message || "Failed to generate Excel file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadGSTPDF = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals };

            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exportOrders = exportData.orders || [];
            const exportTotals = exportData.totals || { totalOrders: 0, totalAmount: 0, totalDiscount: 0, totalCGST: 0, totalSGST: 0, totalGrandTotal: 0 };

            const { taxableAmount: exTaxable, totalCGST: exCGST, totalSGST: exSGST, totalGST: exGST, totalServiceCharge: exService, totalDiscount: exDisc, orderDetails: exOrderDetails } = calculateGSTStats(exportOrders);

            const headers = ['Bill No.', 'Date', 'Type', 'Payment', 'Subtotal', 'Discount', 'CGST', 'SGST', 'Service', 'Total'];

            const data = exOrderDetails.map(order => [
                order.billNumber || '',
                order.date || '',
                order.orderType || '',
                order.paymentMethod || 'N/A',
                `Rs.${(order.subtotal || 0).toFixed(2)}`,
                `Rs.${(order.discount || 0).toFixed(2)}`,
                `Rs.${(order.cgst || 0).toFixed(2)}`,
                `Rs.${(order.sgst || 0).toFixed(2)}`,
                `Rs.${(order.serviceCharge || 0).toFixed(2)}`,
                `Rs.${(order.totalAmount || 0).toFixed(2)}`
            ]);

            // Add totals row
            data.push([
                'TOTAL', '', '', '',
                `Rs.${exTaxable.toFixed(2)}`,
                `Rs.${exDisc.toFixed(2)}`,
                `Rs.${exCGST.toFixed(2)}`,
                `Rs.${exSGST.toFixed(2)}`,
                `Rs.${exService.toFixed(2)}`,
                `Rs.${exportTotals.totalGrandTotal.toFixed(2)}`
            ]);

            const summaryData = [
                { label: 'Total Taxable Amount', value: `Rs.${exTaxable.toFixed(2)}` },
                { label: 'Total CGST', value: `Rs.${exCGST.toFixed(2)}` },
                { label: 'Total SGST', value: `Rs.${exSGST.toFixed(2)}` },
                { label: 'Total Service Charge', value: `Rs.${exService.toFixed(2)}` },
                { label: 'Total Tax', value: `Rs.${exGST.toFixed(2)}` },
                { label: 'Total Sales', value: `Rs.${exportTotals.totalGrandTotal.toFixed(2)}` }
            ];

            exportToPDF(
                'GST/Tax Report',
                headers,
                data,
                summaryData,
                `GST_Tax_Report_${startDate}_to_${endDate}${paymentFilter !== 'all' ? `_${paymentFilter}` : ''}.pdf`,
                `Period: ${startDate} to ${endDate}`
            );

            toast({
                title: "Success",
                description: "GST report PDF downloaded successfully"
            });
        } catch (error: any) {
            console.error("Error generating PDF:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to generate PDF file",
                variant: "destructive"
            });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadGSTCSV = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals };

            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exportOrders = exportData.orders || [];
            const exportTotals = exportData.totals || { totalOrders: 0, totalAmount: 0, totalDiscount: 0, totalCGST: 0, totalSGST: 0, totalGrandTotal: 0 };

            const { taxableAmount: exTaxable, totalCGST: exCGST, totalSGST: exSGST, totalGST: exGST, totalServiceCharge: exService, totalDiscount: exDisc, orderDetails: exOrderDetails } = calculateGSTStats(exportOrders);

            const csvData: any[][] = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['GST/Tax Report'],
                [`Period: ${startDate} to ${endDate}`],
                [`Generated: ${new Date().toLocaleString()}`],
                ...(paymentFilter !== 'all' ? [[`Payment Filter: ${paymentFilter}`]] : []),
                [],
                ['Summary Statistics'],
                ['Total Taxable Amount', exTaxable.toFixed(2)],
                ['Total CGST', exCGST.toFixed(2)],
                ['Total SGST', exSGST.toFixed(2)],
                ['Total Service Charge', exService.toFixed(2)],
                ['Total Discount', exDisc.toFixed(2)],
                ['Total Tax', exGST.toFixed(2)],
                ['Total Sales Amount', exportTotals.totalGrandTotal.toFixed(2)],
                [],
                ['Bill Number', 'Date', 'Type', 'Status', 'Payment Method', 'Subtotal', 'Discount', 'CGST', 'SGST', 'Service Charge', 'Total Tax', 'Total Amount']
            ];

            exOrderDetails.forEach(order => {
                csvData.push([
                    order.billNumber || '',
                    order.date || '',
                    order.orderType || '',
                    order.status || '',
                    order.paymentMethod || 'N/A',
                    (order.subtotal || 0).toFixed(2),
                    (order.discount || 0).toFixed(2),
                    (order.cgst || 0).toFixed(2),
                    (order.sgst || 0).toFixed(2),
                    (order.serviceCharge || 0).toFixed(2),
                    (order.totalTax || 0).toFixed(2),
                    (order.totalAmount || 0).toFixed(2)
                ]);
            });

            // Add totals row
            csvData.push([
                'TOTAL', '', '', '', '',
                exTaxable.toFixed(2),
                exDisc.toFixed(2),
                exCGST.toFixed(2),
                exSGST.toFixed(2),
                exService.toFixed(2),
                exGST.toFixed(2),
                exportTotals.totalGrandTotal.toFixed(2)
            ]);

            exportToCSV(csvData, `GST_Tax_Report_${startDate}_to_${endDate}${paymentFilter !== 'all' ? `_${paymentFilter}` : ''}.csv`);

            toast({
                title: "Success",
                description: "GST report CSV downloaded successfully"
            });
        } catch (error: any) {
            console.error("Error generating CSV:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to generate CSV file",
                variant: "destructive"
            });
        } finally {
            setIsExporting(false);
        }
    };

    if (loading) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-slate-400" />
                    <p className="text-slate-600">Loading GST data...</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Tax Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Taxable Amount</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            ₹{gstStats.taxableAmount.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">CGST</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-blue-600">
                            ₹{gstStats.totalCGST.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">SGST</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-indigo-600">
                            ₹{gstStats.totalSGST.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Service Charge</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-purple-600">
                            ₹{gstStats.totalServiceCharge.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Discount</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-orange-600">
                            ₹{gstStats.totalDiscount.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Tax</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">
                            ₹{gstStats.totalGST.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* View Mode Selector, Payment Filter and Download */}
            <div className="flex justify-between items-center">
                <div className="flex gap-2 items-center">
                    <div className="flex gap-2">
                        <Button
                            variant={viewMode === 'summary' ? 'default' : 'outline'}
                            onClick={() => setViewMode('summary')}
                            size="sm"
                        >
                            Summary
                        </Button>
                        <Button
                            variant={viewMode === 'daily' ? 'default' : 'outline'}
                            onClick={() => setViewMode('daily')}
                            size="sm"
                        >
                            Day-wise
                        </Button>
                        <Button
                            variant={viewMode === 'orders' ? 'default' : 'outline'}
                            onClick={() => setViewMode('orders')}
                            size="sm"
                        >
                            Order-wise
                        </Button>
                    </div>

                    {/* Payment Method Filter */}
                    <div className="flex items-center gap-2 ml-4">
                        <Filter className="w-4 h-4 text-slate-500" />
                        <Select value={paymentFilter} onValueChange={setPaymentFilter}>
                            <SelectTrigger className="w-32 h-8 text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Payments</SelectItem>
                                {paymentMethods.map(method => (
                                    <SelectItem key={method} value={method}>
                                        {method}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button disabled={isExporting}>
                            {isExporting ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 mr-2" />
                            )}
                            Export
                            <ChevronDown className="w-4 h-4 ml-2" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onClick={downloadGSTExcel} disabled={isExporting}>
                            <FileSpreadsheet className="w-4 h-4 mr-2" />
                            Excel (.xlsx)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadGSTPDF} disabled={isExporting}>
                            <FileText className="w-4 h-4 mr-2" />
                            PDF (.pdf)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadGSTCSV} disabled={isExporting}>
                            <File className="w-4 h-4 mr-2" />
                            CSV (.csv)
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Summary View */}
            {viewMode === 'summary' && (
                <Card>
                    <CardHeader>
                        <CardTitle>Tax Type Breakdown</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b">
                                        <th className="text-left p-2">Tax Title</th>
                                        <th className="text-left p-2">Type</th>
                                        <th className="text-right p-2">Rate</th>
                                        <th className="text-right p-2">Total Amount</th>
                                        <th className="text-right p-2">Count</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {gstStats.byTaxTitle.map((item: any, index: number) => (
                                        <tr key={index} className="border-b hover:bg-slate-50">
                                            <td className="p-2 font-medium">{item.title}</td>
                                            <td className="p-2">{item.type}</td>
                                            <td className="p-2 text-right">{item.rate ? `${item.rate}%` : 'N/A'}</td>
                                            <td className="p-2 text-right font-semibold">
                                                ₹{item.amount.toFixed(2)}
                                            </td>
                                            <td className="p-2 text-right">{item.count}</td>
                                        </tr>
                                    ))}
                                    <tr className="border-t-2 font-bold bg-slate-100">
                                        <td className="p-2" colSpan={3}>Total</td>
                                        <td className="p-2 text-right">₹{gstStats.totalGST.toFixed(2)}</td>
                                        <td className="p-2 text-right">
                                            {String(gstStats.byTaxTitle.reduce((sum: number, item: any) => sum + item.count, 0))}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Day-wise View */}
            {viewMode === 'daily' && (
                <Card>
                    <CardHeader>
                        <CardTitle>Day-wise Tax Report</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b">
                                        <th className="text-left p-2">Date</th>
                                        <th className="text-right p-2">Orders</th>
                                        <th className="text-right p-2">Taxable</th>
                                        <th className="text-right p-2">Discount</th>
                                        <th className="text-right p-2">CGST</th>
                                        <th className="text-right p-2">SGST</th>
                                        <th className="text-right p-2">Service</th>
                                        <th className="text-right p-2">Total Tax</th>
                                        <th className="text-right p-2">Total Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {gstStats.byDay.map((day: any, index: number) => (
                                        <tr key={index} className="border-b hover:bg-slate-50">
                                            <td className="p-2 font-medium">{day.date}</td>
                                            <td className="p-2 text-right">{day.orders}</td>
                                            <td className="p-2 text-right">₹{day.taxableAmount.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{day.discount.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{day.cgst.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{day.sgst.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{day.serviceCharge.toFixed(2)}</td>
                                            <td className="p-2 text-right font-semibold">₹{day.totalTax.toFixed(2)}</td>
                                            <td className="p-2 text-right font-bold">₹{day.totalAmount.toFixed(2)}</td>
                                        </tr>
                                    ))}
                                    <tr className="border-t-2 font-bold bg-slate-100">
                                        <td className="p-2">Total</td>
                                        <td className="p-2 text-right">{gstStats.totalOrders}</td>
                                        <td className="p-2 text-right">₹{gstStats.taxableAmount.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{gstStats.totalDiscount.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{gstStats.totalCGST.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{gstStats.totalSGST.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{gstStats.totalServiceCharge.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{gstStats.totalGST.toFixed(2)}</td>
                                        <td className="p-2 text-right">
                                            ₹{gstStats.totalGrandTotal.toFixed(2)}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Order-wise View */}
            {viewMode === 'orders' && (
                <>
                    {/* All Orders Section */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Order-wise Tax Details</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b">
                                            <th className="text-left p-2">Bill #</th>
                                            <th className="text-left p-2">Date</th>
                                            <th className="text-left p-2">Type</th>
                                            <th className="text-left p-2">Status</th>
                                            <th className="text-left p-2">Payment Method</th>
                                            <th className="text-right p-2">Subtotal</th>
                                            <th className="text-right p-2">Discount</th>
                                            <th className="text-right p-2">CGST</th>
                                            <th className="text-right p-2">SGST</th>
                                            <th className="text-right p-2">Service</th>
                                            <th className="text-right p-2">Total Tax</th>
                                            <th className="text-right p-2">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {/* Totals Row at Top */}
                                        {totals && (
                                            <tr className="border-b bg-blue-50 font-bold">
                                                <td className="p-2" colSpan={5}>TOTAL ({totals.totalOrders} orders)</td>
                                                <td className="p-2 text-right">₹{totals.totalAmount.toFixed(2)}</td>
                                                <td className="p-2 text-right">₹{totals.totalDiscount.toFixed(2)}</td>
                                                <td className="p-2 text-right">₹{totals.totalCGST.toFixed(2)}</td>
                                                <td className="p-2 text-right">₹{totals.totalSGST.toFixed(2)}</td>
                                                <td className="p-2 text-right">₹0.00</td>
                                                <td className="p-2 text-right">₹{(totals.totalCGST + totals.totalSGST).toFixed(2)}</td>
                                                <td className="p-2 text-right">₹{totals.totalGrandTotal.toFixed(2)}</td>
                                            </tr>
                                        )}
                                        {gstStats.orderDetails.map((order: any, index: number) => {
                                            // Parse tax_breakdown JSON to extract CGST and SGST
                                            let breakdownCGST = 0;
                                            let breakdownSGST = 0;
                                            let breakdownTotalTax = 0;

                                            if (order.taxBreakdown && Array.isArray(order.taxBreakdown)) {
                                                order.taxBreakdown.forEach((tax: any) => {
                                                    if (tax.title === 'CGST') {
                                                        breakdownCGST = tax.amount || 0;
                                                    } else if (tax.title === 'SGST') {
                                                        breakdownSGST = tax.amount || 0;
                                                    }
                                                });
                                                // Calculate total from breakdown
                                                breakdownTotalTax = breakdownCGST + breakdownSGST;
                                            }

                                            return (
                                                <tr key={index} className="border-b hover:bg-slate-50">
                                                    <td className="p-2 font-medium">{order.billNumber || order.orderNumber}</td>
                                                    <td className="p-2 text-xs">{order.date}</td>
                                                    <td className="p-2">{order.orderType}</td>
                                                    <td className="p-2">
                                                        <span className={`px-2 py-1 rounded text-xs ${order.status === 'COMPLETED' ? 'bg-green-100 text-green-800' :
                                                            order.status === 'CANCELLED' ? 'bg-red-100 text-red-800' :
                                                                'bg-yellow-100 text-yellow-800'
                                                            }`}>
                                                            {order.status}
                                                        </span>
                                                    </td>
                                                    <td className="p-2">{order.paymentMethod || 'N/A'}</td>
                                                    <td className="p-2 text-right">₹{order.subtotal.toFixed(2)}</td>
                                                    <td className="p-2 text-right">₹{order.discount.toFixed(2)}</td>
                                                    <td className="p-2 text-right">₹{breakdownCGST.toFixed(2)}</td>
                                                    <td className="p-2 text-right">₹{breakdownSGST.toFixed(2)}</td>
                                                    <td className="p-2 text-right">₹{order.serviceCharge.toFixed(2)}</td>
                                                    <td className="p-2 text-right font-semibold">₹{breakdownTotalTax.toFixed(2)}</td>
                                                    <td className="p-2 text-right font-bold">₹{order.totalAmount.toFixed(2)}</td>
                                                </tr>
                                            );
                                        })}
                                        <tr className="border-t-2 font-bold bg-slate-100">
                                            <td className="p-2" colSpan={5}>Total</td>
                                            <td className="p-2 text-right">₹{gstStats.taxableAmount.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{gstStats.totalDiscount.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{gstStats.totalCGST.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{gstStats.totalSGST.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{gstStats.totalServiceCharge.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{gstStats.totalGST.toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{gstStats.totalGrandTotal.toFixed(2)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>

                            {/* Pagination Controls */}
                            {pagination && onPageChange && (
                                <PaginationControls
                                    pagination={pagination}
                                    onPageChange={onPageChange}
                                    itemName="GST records"
                                />
                            )}
                        </CardContent>
                    </Card>
                </>
            )
            }
        </div >
    );
};

// ============================================
// SUMMARY REPORT COMPONENT
// ============================================
const SummaryReport: React.FC<ReportProps> = ({ orders, startDate, endDate, restaurantId, restaurantName, loading, totals, summary, onDownloadExcel }) => {
    const { toast } = useToast();
    const [isExporting, setIsExporting] = useState(false);

    const summaryStats = useMemo(() => {
        // Use backend totals when available (covers ALL data, not just paginated orders)
        const totalOrders = totals?.totalOrders || orders.length;
        const totalSales = totals?.totalGrandTotal || orders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
        const totalTax = (totals?.totalCGST || 0) + (totals?.totalSGST || 0) || orders.reduce((sum, o) => sum + (o.tax_amount || 0), 0);
        const totalDiscount = totals?.totalDiscount || orders.reduce((sum, o) => sum + (o.discount_amount || 0), 0);

        const byOrderType = orders.reduce((acc: any, order) => {
            const type = order.order_type || 'UNKNOWN';
            if (!acc[type]) acc[type] = { count: 0, total: 0 };
            acc[type].count += 1;
            acc[type].total += order.total_amount || 0;
            return acc;
        }, {});

        const byStatus = orders.reduce((acc: any, order) => {
            const status = order.status || 'UNKNOWN';
            if (!acc[status]) acc[status] = { count: 0, total: 0 };
            acc[status].count += 1;
            acc[status].total += order.total_amount || 0;
            return acc;
        }, {});

        // Use backend summary.paymentMethods when available
        let paymentMethodEntries: [string, number][];
        if (summary?.paymentMethods && summary.paymentMethods.length > 0) {
            paymentMethodEntries = summary.paymentMethods.map((p: any) => [p.method, p.amount]);
        } else {
            const paymentMethods: any = {};
            orders.forEach(order => {
                order.pos_bills?.forEach(bill => {
                    bill.pos_payments?.forEach(payment => {
                        const method = payment.payment_method || 'UNKNOWN';
                        if (!paymentMethods[method]) paymentMethods[method] = 0;
                        paymentMethods[method] += payment.amount || 0;
                    });
                });
            });
            paymentMethodEntries = Object.entries(paymentMethods);
        }

        return {
            totalOrders,
            totalSales,
            totalTax,
            totalDiscount,
            byOrderType: Object.entries(byOrderType),
            byStatus: Object.entries(byStatus),
            paymentMethods: paymentMethodEntries
        };
    }, [orders, totals, summary]);

    const downloadComprehensiveExcel = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals };
            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exportOrders = exportData.orders || [];
            const exportTotals = exportData.totals || { totalOrders: 0, totalAmount: 0, totalDiscount: 0, totalCGST: 0, totalSGST: 0, totalGrandTotal: 0 };

            const wb = XLSX.utils.book_new();

            // Summary Sheet
            const summaryData = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Comprehensive POS Report'],
                ['Period:', `${startDate} to ${endDate}`],
                ['Generated:', new Date().toLocaleString()],
                [],
                ['Overall Summary'],
                ['Total Orders', exportTotals.totalOrders],
                ['Total Sales', `₹${exportTotals.totalGrandTotal.toFixed(2)}`],
                ['Total CGST', `₹${exportTotals.totalCGST.toFixed(2)}`],
                ['Total SGST', `₹${exportTotals.totalSGST.toFixed(2)}`],
                ['Total Discount', `₹${exportTotals.totalDiscount.toFixed(2)}`],
                [],
                ['By Order Type']
            ];

            const byOrderType: any = {};
            exportOrders.forEach(o => {
                const type = o.order_type || 'UNKNOWN';
                if (!byOrderType[type]) byOrderType[type] = { count: 0, total: 0 };
                byOrderType[type].count++;
                byOrderType[type].total += o.total_amount || 0;
            });
            Object.entries(byOrderType).forEach(([type, data]: any) => {
                summaryData.push([type, `${data.count} orders`, `₹${data.total.toFixed(2)}`]);
            });

            const ws = XLSX.utils.aoa_to_sheet(summaryData);
            ws['!cols'] = [{ wch: 25 }, { wch: 20 }, { wch: 20 }];
            XLSX.utils.book_append_sheet(wb, ws, 'Summary');

            XLSX.writeFile(wb, `Comprehensive_Report_${startDate}_to_${endDate}.xlsx`);
            toast({ title: "Success", description: "Comprehensive report downloaded successfully" });
        } catch (error) {
            console.error("Error generating Excel:", error);
            toast({ title: "Error", description: "Failed to generate Excel file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadComprehensivePDF = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals };
            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exportOrders = exportData.orders || [];
            const exportTotals = exportData.totals || { totalOrders: 0, totalAmount: 0, totalDiscount: 0, totalCGST: 0, totalSGST: 0, totalGrandTotal: 0 };

            const byOrderType: any = {};
            exportOrders.forEach(o => {
                const type = o.order_type || 'UNKNOWN';
                if (!byOrderType[type]) byOrderType[type] = { count: 0, total: 0 };
                byOrderType[type].count++;
                byOrderType[type].total += o.total_amount || 0;
            });

            const headers = ['Metric/Type', 'Count/Orders', 'Amount'];
            const data: any[][] = [];

            // Add by order type
            Object.entries(byOrderType).forEach(([type, info]: any) => {
                data.push([type, `${info.count} orders`, `Rs.${info.total.toFixed(2)}`]);
            });

            const summaryData = [
                { label: 'Total Sales', value: `Rs.${exportTotals.totalGrandTotal.toFixed(2)}` },
                { label: 'Total Tax', value: `Rs.${(exportTotals.totalCGST + exportTotals.totalSGST).toFixed(2)}` },
                { label: 'Total Discount', value: `Rs.${exportTotals.totalDiscount.toFixed(2)}` },
                { label: 'Total Orders', value: exportTotals.totalOrders.toString() }
            ];

            exportToPDF(
                'Comprehensive POS Report',
                headers,
                data,
                summaryData,
                `Comprehensive_Report_${startDate}_to_${endDate}.pdf`,
                `Period: ${startDate} to ${endDate}`
            );

            toast({ title: "Success", description: "Comprehensive report PDF downloaded successfully" });
        } catch (error) {
            console.error("Error generating PDF:", error);
            toast({ title: "Error", description: "Failed to generate PDF file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadComprehensiveCSV = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals };
            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exportOrders = exportData.orders || [];
            const exportTotals = exportData.totals || { totalOrders: 0, totalAmount: 0, totalDiscount: 0, totalCGST: 0, totalSGST: 0, totalGrandTotal: 0 };

            const byOrderType: any = {};
            exportOrders.forEach(o => {
                const type = o.order_type || 'UNKNOWN';
                if (!byOrderType[type]) byOrderType[type] = { count: 0, total: 0 };
                byOrderType[type].count++;
                byOrderType[type].total += o.total_amount || 0;
            });

            const csvData: any[][] = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Comprehensive POS Report'],
                [`Period: ${startDate} to ${endDate}`],
                [`Generated: ${new Date().toLocaleString()}`],
                [],
                ['Overall Summary'],
                ['Total Orders', exportTotals.totalOrders],
                ['Total Sales', exportTotals.totalGrandTotal.toFixed(2)],
                ['Total CGST', exportTotals.totalCGST.toFixed(2)],
                ['Total SGST', exportTotals.totalSGST.toFixed(2)],
                ['Total Discount', exportTotals.totalDiscount.toFixed(2)],
                [],
                ['By Order Type', 'Orders', 'Amount']
            ];

            Object.entries(byOrderType).forEach(([type, info]: any) => {
                csvData.push([type, info.count, info.total.toFixed(2)]);
            });

            exportToCSV(csvData, `Comprehensive_Report_${startDate}_to_${endDate}.csv`);

            toast({ title: "Success", description: "Comprehensive report CSV downloaded successfully" });
        } catch (error) {
            console.error("Error generating CSV:", error);
            toast({ title: "Error", description: "Failed to generate CSV file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    if (loading) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-slate-400" />
                    <p className="text-slate-600">Loading summary data...</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Overall Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Orders</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{summaryStats.totalOrders}</div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Sales</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">
                            ₹{summaryStats.totalSales.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Tax</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-blue-600">
                            ₹{summaryStats.totalTax.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Discount</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-orange-600">
                            ₹{summaryStats.totalDiscount.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Export Buttons */}
            <div className="flex justify-end">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button disabled={isExporting}>
                            {isExporting ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 mr-2" />
                            )}
                            Export
                            <ChevronDown className="w-4 h-4 ml-2" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onClick={downloadComprehensiveExcel} disabled={isExporting}>
                            <FileSpreadsheet className="w-4 h-4 mr-2" />
                            Excel (.xlsx)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadComprehensivePDF} disabled={isExporting}>
                            <FileText className="w-4 h-4 mr-2" />
                            PDF (.pdf)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadComprehensiveCSV} disabled={isExporting}>
                            <File className="w-4 h-4 mr-2" />
                            CSV (.csv)
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Breakdown Tables */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* By Order Type */}
                <Card>
                    <CardHeader>
                        <CardTitle>By Order Type</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <table className="w-full">
                            <thead>
                                <tr className="border-b">
                                    <th className="text-left p-2">Type</th>
                                    <th className="text-right p-2">Orders</th>
                                    <th className="text-right p-2">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {summaryStats.byOrderType.map(([type, data]: any, index: number) => (
                                    <tr key={index} className="border-b hover:bg-slate-50">
                                        <td className="p-2">{type}</td>
                                        <td className="p-2 text-right">{data.count}</td>
                                        <td className="p-2 text-right">₹{data.total.toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </CardContent>
                </Card>

                {/* By Status */}
                <Card>
                    <CardHeader>
                        <CardTitle>By Status</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <table className="w-full">
                            <thead>
                                <tr className="border-b">
                                    <th className="text-left p-2">Status</th>
                                    <th className="text-right p-2">Orders</th>
                                    <th className="text-right p-2">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {summaryStats.byStatus.map(([status, data]: any, index: number) => (
                                    <tr key={index} className="border-b hover:bg-slate-50">
                                        <td className="p-2">{status}</td>
                                        <td className="p-2 text-right">{data.count}</td>
                                        <td className="p-2 text-right">₹{data.total.toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
};

// ============================================
// GST BILLS REPORT COMPONENT (Customer name, phone, GST number)
// ============================================
interface GSTBillsReportProps extends ReportProps {
    gstBillsReportData?: {
        bills: Array<{
            id: string;
            billNumber: string;
            date: string;
            customerName: string | null;
            customerPhone: string | null;
            customerEmail: string | null;
            customerAddress: string | null;
            gstNumber: string | null;
            isGstBill: boolean;
            subtotal: number;
            discount: number;
            serviceCharge: number;
            cgst: number;
            sgst: number;
            totalTax: number;
            totalAmount: number;
            paymentMethod: string;
            billStatus: string;
            orderType: string;
            tableNumber: string | null;
        }>;
        pagination: { page: number; limit: number; totalPages: number; totalRecords: number };
        totals: { totalBills: number; totalAmount: number };
    } | null;
    paymentFilter?: string;
    setPaymentFilter?: (v: string) => void;
}

const GSTBillsReport: React.FC<GSTBillsReportProps> = ({
    startDate, endDate, restaurantId, restaurantName, loading, totals, pagination, onPageChange,
    gstBillsReportData, paymentFilter = 'all', setPaymentFilter
}) => {
    const { toast } = useToast();
    const [isExporting, setIsExporting] = useState(false);
    const bills = gstBillsReportData?.bills ?? [];
    const pag = gstBillsReportData?.pagination ?? pagination;
    const tot = gstBillsReportData?.totals ?? totals;

    const exportGSTBillsExcel = () => {
        if (!bills.length) {
            toast({ title: "No Data", description: "No GST bills to export.", variant: "destructive" });
            return;
        }
        const headers = ['Bill #', 'Date', 'Customer Name', 'Phone', 'GST No.', 'Email', 'Address', 'Subtotal', 'Discount', 'CGST', 'SGST', 'Total Tax', 'Total', 'Payment', 'Status'];
        const rows = bills.map((b: any) => [
            b.billNumber ?? '',
            b.date ? formatOrderDateTimeUTC(b.date) : '',
            b.customerName ?? '',
            b.customerPhone ?? '',
            b.gstNumber ?? '',
            b.customerEmail ?? '',
            b.customerAddress ?? '',
            (b.subtotal ?? 0).toFixed(2),
            (b.discount ?? 0).toFixed(2),
            (b.cgst ?? 0).toFixed(2),
            (b.sgst ?? 0).toFixed(2),
            ((b.totalTax ?? 0) || (b.cgst ?? 0) + (b.sgst ?? 0)).toFixed(2),
            (b.totalAmount ?? 0).toFixed(2),
            b.paymentMethod ?? '',
            b.billStatus ?? ''
        ]);
        const sumSubtotal = bills.reduce((s, b) => s + (b.subtotal ?? 0), 0);
        const sumDiscount = bills.reduce((s, b) => s + (b.discount ?? 0), 0);
        const sumCgst = bills.reduce((s, b) => s + (b.cgst ?? 0), 0);
        const sumSgst = bills.reduce((s, b) => s + (b.sgst ?? 0), 0);
        const sumTotalTax = bills.reduce((s, b) => s + ((b.totalTax ?? 0) || (b.cgst ?? 0) + (b.sgst ?? 0)), 0);
        const sumTotal = bills.reduce((s, b) => s + (b.totalAmount ?? 0), 0);
        const totalsRow = ['TOTAL', '', '', '', '', '', '', sumSubtotal.toFixed(2), sumDiscount.toFixed(2), sumCgst.toFixed(2), sumSgst.toFixed(2), sumTotalTax.toFixed(2), sumTotal.toFixed(2), '', ''];
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet([...getRestaurantExportHeaders(restaurantName, restaurantId), ['GST Bills Report'], [`Period: ${startDate} to ${endDate}`], [''], headers, ...rows, totalsRow]);
        ws['!cols'] = [{ wch: 14 }, { wch: 18 }, { wch: 22 }, { wch: 14 }, { wch: 18 }, { wch: 24 }, { wch: 28 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 10 }];
        XLSX.utils.book_append_sheet(wb, ws, 'GST Bills');
        XLSX.writeFile(wb, `GST_Bills_Report_${startDate}_to_${endDate}.xlsx`);
        toast({ title: "Success", description: "GST Bills report downloaded." });
    };

    if (loading) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-slate-400" />
                    <p className="text-slate-600">Loading GST bills...</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total GST Bills</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{(gstBillsReportData?.totals?.totalBills ?? totals?.totalOrders) ?? 0}</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Amount</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">
                            ₹{(tot?.totalAmount ?? totals?.totalGrandTotal ?? 0).toFixed(2)}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {setPaymentFilter && (
                <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-slate-500" />
                    <Select value={paymentFilter} onValueChange={setPaymentFilter}>
                        <SelectTrigger className="w-32 h-8 text-xs">
                            <SelectValue placeholder="Payment" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All</SelectItem>
                            <SelectItem value="CASH">Cash</SelectItem>
                            <SelectItem value="CARD">Card</SelectItem>
                            <SelectItem value="UPI">UPI</SelectItem>
                            <SelectItem value="GPAY">GPay</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            )}

            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>GST Bills (Customer name, phone & GST number)</CardTitle>
                    <Button size="sm" variant="outline" onClick={exportGSTBillsExcel} disabled={isExporting || !bills.length}>
                        {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 mr-1" />}
                        Export Excel
                    </Button>
                </CardHeader>
                <CardContent>
                    {!bills.length ? (
                        <p className="text-slate-500 py-8 text-center">No GST bills in this period.</p>
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b bg-slate-50">
                                            <th className="text-left p-2">Bill #</th>
                                            <th className="text-left p-2">Date</th>
                                            <th className="text-left p-2">Customer</th>
                                            <th className="text-left p-2">Phone</th>
                                            <th className="text-left p-2">GST No.</th>
                                            <th className="text-left p-2">Email</th>
                                            <th className="text-left p-2 max-w-[180px]">Address</th>
                                            <th className="text-right p-2">Subtotal</th>
                                            <th className="text-right p-2">Discount</th>
                                            <th className="text-right p-2">CGST</th>
                                            <th className="text-right p-2">SGST</th>
                                            <th className="text-right p-2">Total Tax</th>
                                            <th className="text-right p-2">Total</th>
                                            <th className="text-left p-2">Payment</th>
                                            <th className="text-left p-2">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {bills.map((b: any) => (
                                            <tr key={b.id} className="border-b hover:bg-slate-50">
                                                <td className="p-2 font-medium">{b.billNumber ?? '-'}</td>
                                                <td className="p-2 whitespace-nowrap">{b.date ? formatOrderDateTimeUTC(b.date) : '-'}</td>
                                                <td className="p-2">{b.customerName ?? '-'}</td>
                                                <td className="p-2">{b.customerPhone ?? '-'}</td>
                                                <td className="p-2">{b.gstNumber ?? '-'}</td>
                                                <td className="p-2 max-w-[140px] truncate" title={b.customerEmail ?? ''}>{b.customerEmail ?? '-'}</td>
                                                <td className="p-2 max-w-[180px] truncate" title={b.customerAddress ?? ''}>{b.customerAddress ?? '-'}</td>
                                                <td className="p-2 text-right">₹{(b.subtotal ?? 0).toFixed(2)}</td>
                                                <td className="p-2 text-right">₹{(b.discount ?? 0).toFixed(2)}</td>
                                                <td className="p-2 text-right">₹{(b.cgst ?? 0).toFixed(2)}</td>
                                                <td className="p-2 text-right">₹{(b.sgst ?? 0).toFixed(2)}</td>
                                                <td className="p-2 text-right">₹{((b.totalTax ?? 0) || (b.cgst ?? 0) + (b.sgst ?? 0)).toFixed(2)}</td>
                                                <td className="p-2 text-right font-semibold">₹{(b.totalAmount ?? 0).toFixed(2)}</td>
                                                <td className="p-2">{b.paymentMethod ?? '-'}</td>
                                                <td className="p-2">{b.billStatus ?? '-'}</td>
                                            </tr>
                                        ))}
                                        <tr className="border-t-2 font-semibold bg-slate-50">
                                            <td className="p-2" colSpan={7}>TOTAL</td>
                                            <td className="p-2 text-right">₹{bills.reduce((s, b) => s + (b.subtotal ?? 0), 0).toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{bills.reduce((s, b) => s + (b.discount ?? 0), 0).toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{bills.reduce((s, b) => s + (b.cgst ?? 0), 0).toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{bills.reduce((s, b) => s + (b.sgst ?? 0), 0).toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{bills.reduce((s, b) => s + ((b.totalTax ?? 0) || (b.cgst ?? 0) + (b.sgst ?? 0)), 0).toFixed(2)}</td>
                                            <td className="p-2 text-right">₹{bills.reduce((s, b) => s + (b.totalAmount ?? 0), 0).toFixed(2)}</td>
                                            <td className="p-2" colSpan={2} />
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                            {pag && onPageChange && (
                                <PaginationControls
                                    pagination={pag}
                                    onPageChange={onPageChange}
                                    itemName="bills"
                                />
                            )}
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
    );
};

// ============================================
// ITEM REPORT COMPONENT
// ============================================
const ItemReport: React.FC<ReportProps> = ({ restaurantId, restaurantName, startDate, endDate, refreshTrigger, onLoadingChange }) => {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [data, setData] = useState<{
        categories: any[];
        grandTotalQuantity: number;
        grandTotalAmount: number;
    } | null>(null);

    const fetchItemData = async () => {
        if (!restaurantId) {
            onLoadingChange?.(false);
            return;
        }
        setLoading(true);
        onLoadingChange?.(true);
        try {
            const response = await getItemReportData(restaurantId, startDate, endDate);
            if (response.success && response.data) {
                setData(response.data);
            } else {
                toast({
                    title: "Error",
                    description: response.error || "Failed to fetch item report",
                    variant: "destructive"
                });
            }
        } catch (error) {
            console.error("Error fetching item report:", error);
            toast({
                title: "Error",
                description: "Failed to fetch item report",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
            onLoadingChange?.(false);
        }
    };

    useEffect(() => {
        fetchItemData();
    }, [startDate, endDate, restaurantId, refreshTrigger]);

    const downloadItemExcel = async () => {
        setIsExporting(true);
        if (!data) {
            toast({ title: "No Data", description: "No data available to export.", variant: "destructive" });
            setIsExporting(false);
            return;
        }
        try {
            const wb = XLSX.utils.book_new();

            const summaryData = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Item Sales Report (Grouped by Category)'],
                ['Period:', `${startDate} to ${endDate}`],
                ['Generated:', new Date().toLocaleString()],
                [],
                ['Overall Summary'],
                ['Total Items Sold', data.grandTotalQuantity],
                ['Total Revenue', `₹${data.grandTotalAmount.toFixed(2)}`],
                [],
                ['Category Breakdown']
            ];

            const rows: any[] = [...summaryData];
            const headers = ['Category / Item', 'Quantity', 'Avg Price', 'Amount', 'Revenue %'];
            rows.push(headers);

            data.categories.forEach(cat => {
                // Category header row
                rows.push([
                    cat.categoryName.toUpperCase(),
                    cat.totalQuantity,
                    parseFloat((cat.totalQuantity > 0 ? (cat.totalAmount / cat.totalQuantity) : 0).toFixed(2)),
                    parseFloat(cat.totalAmount.toFixed(2)),
                    `${((cat.totalAmount / data.grandTotalAmount) * 100).toFixed(1)}%`
                ]);

                // Item rows
                cat.items.forEach((item: any) => {
                    rows.push([
                        `  ${item.displayName || item.name}`,
                        item.quantity,
                        parseFloat((item.avgPrice || (item.amount / item.quantity)).toFixed(2)),
                        parseFloat(item.amount.toFixed(2)),
                        `${((item.amount / data.grandTotalAmount) * 100).toFixed(1)}%`
                    ]);
                });

                // Category totals row
                rows.push([
                    `TOTAL - ${cat.categoryName}`,
                    cat.totalQuantity,
                    parseFloat((cat.totalQuantity > 0 ? (cat.totalAmount / cat.totalQuantity) : 0).toFixed(2)),
                    parseFloat(cat.totalAmount.toFixed(2)),
                    `${((cat.totalAmount / (data.grandTotalAmount || 1)) * 100).toFixed(1)}%`
                ]);

                rows.push([]); // Empty row after each category
            });

            // Grand Total row
            rows.push([
                'GRAND TOTAL',
                data.grandTotalQuantity,
                parseFloat((data.grandTotalQuantity > 0 ? (data.grandTotalAmount / data.grandTotalQuantity) : 0).toFixed(2)),
                parseFloat(data.grandTotalAmount.toFixed(2)),
                '100%'
            ]);
            rows.push([]); // Empty row after grand total

            const ws = XLSX.utils.aoa_to_sheet(rows);
            ws['!cols'] = [{ wch: 40 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }];
            XLSX.utils.book_append_sheet(wb, ws, 'Item Report');

            XLSX.writeFile(wb, `Item_Sales_Report_${startDate}_to_${endDate}.xlsx`);
            toast({ title: "Success", description: "Report downloaded successfully" });
        } catch (error) {
            console.error("Error generating Excel:", error);
            toast({ title: "Error", description: "Failed to generate Excel file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadItemPDF = async () => {
        setIsExporting(true);
        if (!data) {
            toast({ title: "No Data", description: "No data available to export.", variant: "destructive" });
            setIsExporting(false);
            return;
        }
        try {
            const doc = new jsPDF();
            doc.setFontSize(18);
            doc.text('Item Sales Report', 14, 20);
            doc.setFontSize(10);
            doc.text(`Period: ${startDate} to ${endDate}`, 14, 28);

            const tableData: any[] = [];
            data.categories.forEach(cat => {
                tableData.push([
                    { content: cat.categoryName.toUpperCase(), styles: { fontStyle: 'bold', fillColor: [240, 240, 240] } },
                    { content: cat.totalQuantity, styles: { fontStyle: 'bold', fillColor: [240, 240, 240] } },
                    { content: `Rs.${(cat.totalQuantity > 0 ? (cat.totalAmount / cat.totalQuantity) : 0).toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [240, 240, 240] } },
                    { content: `Rs.${cat.totalAmount.toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [240, 240, 240] } },
                    { content: `${((cat.totalAmount / data.grandTotalAmount) * 100).toFixed(1)}%`, styles: { fontStyle: 'bold', fillColor: [240, 240, 240] } }
                ]);

                cat.items.forEach((item: any) => {
                    tableData.push([
                        `   ${item.displayName || item.name}`,
                        item.quantity,
                        `Rs.${(item.avgPrice || (item.amount / item.quantity)).toFixed(2)}`,
                        `Rs.${item.amount.toFixed(2)}`,
                        `${((item.amount / data.grandTotalAmount) * 100).toFixed(1)}%`
                    ]);
                });

                tableData.push([
                    { content: `TOTAL - ${cat.categoryName}`, styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
                    { content: cat.totalQuantity, styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
                    { content: `Rs.${(cat.totalQuantity > 0 ? (cat.totalAmount / cat.totalQuantity) : 0).toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
                    { content: `Rs.${cat.totalAmount.toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
                    { content: `${((cat.totalAmount / (data.grandTotalAmount || 1)) * 100).toFixed(1)}%`, styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } }
                ]);
                tableData.push(['', '', '', '', '']); // Empty row after category total
            });

            tableData.push([
                { content: 'GRAND TOTAL', styles: { fontStyle: 'bold', fillColor: [220, 220, 220] } },
                { content: data.grandTotalQuantity, styles: { fontStyle: 'bold', fillColor: [220, 220, 220] } },
                { content: `Rs.${(data.grandTotalQuantity > 0 ? (data.grandTotalAmount / data.grandTotalQuantity) : 0).toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [220, 220, 220] } },
                { content: `Rs.${data.grandTotalAmount.toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [220, 220, 220] } },
                { content: '100%', styles: { fontStyle: 'bold', fillColor: [220, 220, 220] } }
            ]);

            (autoTable as any)(doc, {
                startY: 35,
                head: [['Category / Item', 'Qty', 'Avg Price', 'Amount', 'Rev %']],
                body: tableData,
                theme: 'grid',
                styles: { fontSize: 8 },
                headStyles: { fillColor: [100, 100, 100] }
            });

            doc.save(`Item_Sales_Report_${startDate}_to_${endDate}.pdf`);
            toast({ title: "Success", description: "PDF report downloaded successfully" });
        } catch (error) {
            console.error("Error generating PDF:", error);
            toast({ title: "Error", description: "Failed to generate PDF file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadItemCSV = () => {
        setIsExporting(true);
        if (!data) {
            toast({ title: "No Data", description: "No data available to export.", variant: "destructive" });
            setIsExporting(false);
            return;
        }
        try {
            const csvData: any[][] = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Item Sales Report (Grouped by Category)'],
                [`Period: ${startDate} to ${endDate}`],
                [`Generated: ${new Date().toLocaleString()}`],
                [],
                ['Category / Item', 'Quantity Sold', 'Revenue', 'Percentage of Revenue']
            ];

            data.categories.forEach(cat => {
                csvData.push([
                    cat.categoryName.toUpperCase(),
                    cat.totalQuantity,
                    cat.totalAmount.toFixed(2),
                    `${((cat.totalAmount / data.grandTotalAmount) * 100).toFixed(1)}%`
                ]);

                cat.items.forEach((item: any) => {
                    csvData.push([
                        `  ${item.name}`,
                        item.quantity,
                        item.amount.toFixed(2),
                        `${((item.amount / data.grandTotalAmount) * 100).toFixed(1)}%`
                    ]);
                });
            });

            csvData.push([
                'GRAND TOTAL',
                data.grandTotalQuantity,
                data.grandTotalAmount.toFixed(2),
                '100%'
            ]);

            exportToCSV(csvData, `Item_Sales_Report_${startDate}_to_${endDate}.csv`);
            toast({ title: "Success", description: "CSV report downloaded successfully" });
        } catch (error) {
            console.error("Error generating CSV:", error);
            toast({ title: "Error", description: "Failed to generate CSV file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    if (loading) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-slate-400" />
                    <p className="text-slate-600">Loading item sales data...</p>
                </CardContent>
            </Card>
        );
    }

    if (!data || data.categories.length === 0) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <Package className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                    <p className="text-slate-600">No item sales found for this period</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Items Sold</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{data.grandTotalQuantity}</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Net Revenue</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">₹{data.grandTotalAmount.toFixed(2)}</div>
                    </CardContent>
                </Card>
            </div>

            {/* Export Buttons */}
            <div className="flex justify-end">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button disabled={isExporting}>
                            {isExporting ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 mr-2" />
                            )}
                            Export
                            <ChevronDown className="w-4 h-4 ml-2" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onClick={downloadItemExcel} disabled={isExporting}>
                            <FileSpreadsheet className="w-4 h-4 mr-2" />
                            Excel (.xlsx)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadItemPDF} disabled={isExporting}>
                            <FileText className="w-4 h-4 mr-2" />
                            PDF (.pdf)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadItemCSV} disabled={isExporting}>
                            <File className="w-4 h-4 mr-2" />
                            CSV (.csv)
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Category-wise Table */}
            {data.categories.map((cat, idx) => (
                <Card key={idx}>
                    <CardHeader className="bg-slate-50 border-b py-3">
                        <div className="flex justify-between items-center">
                            <CardTitle className="text-lg font-bold text-slate-800">
                                {cat.categoryName}
                            </CardTitle>
                            <div className="text-sm text-slate-600 font-medium">
                                {cat.totalQuantity} items | ₹{cat.totalAmount.toFixed(2)}
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b bg-slate-100/50 text-xs text-slate-500 uppercase">
                                    <th className="text-left p-3 font-semibold">Item Name</th>
                                    <th className="text-right p-3 font-semibold">Qty</th>
                                    <th className="text-right p-3 font-semibold">Avg Price</th>
                                    <th className="text-right p-3 font-semibold">Revenue</th>
                                    <th className="text-right p-3 font-semibold">% contribution</th>
                                </tr>
                            </thead>
                            <tbody>
                                {cat.items.map((item: any, iVal: number) => (
                                    <tr key={iVal} className="border-b hover:bg-slate-50 transition-colors">
                                        <td className="p-3 text-sm font-medium">
                                            {item.displayName || item.name}
                                        </td>
                                        <td className="p-3 text-right text-sm">{item.quantity}</td>
                                        <td className="p-3 text-right text-sm text-slate-500">
                                            ₹{(item.avgPrice || (item.amount / item.quantity)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </td>
                                        <td className="p-3 text-right text-sm font-semibold">₹{item.amount.toLocaleString('en-IN')}</td>
                                        <td className="p-3 text-right text-sm text-slate-500">
                                            {((item.amount / data.grandTotalAmount) * 100).toFixed(1)}%
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="bg-slate-100 font-semibold border-t-2 border-slate-300">
                                    <td className="p-3 text-sm">Total</td>
                                    <td className="p-3 text-right text-sm">{cat.totalQuantity}</td>
                                    <td className="p-3 text-right text-sm">
                                        ₹{(cat.totalQuantity > 0 ? (cat.totalAmount / cat.totalQuantity) : 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className="p-3 text-right text-sm">₹{cat.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                    <td className="p-3 text-right text-sm">
                                        {((cat.totalAmount / (data.grandTotalAmount || 1)) * 100).toFixed(1)}%
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </CardContent>
                </Card>
            ))}

            {/* Grand Totals */}
            <Card className="bg-slate-800 text-white">
                <CardContent className="p-6">
                    <div className="flex justify-between items-center">
                        <span className="text-xl font-bold">GRAND TOTAL</span>
                        <div className="space-x-8">
                            <span className="text-lg">Total Qty: <span className="font-bold">{data.grandTotalQuantity}</span></span>
                            <span className="text-xl">Total Revenue: <span className="font-bold text-green-400">₹{data.grandTotalAmount.toFixed(2)}</span></span>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

// ============================================
// PAYMENT REPORT COMPONENT
// ============================================
const PaymentReport: React.FC<ReportProps> = ({ orders, startDate, endDate, restaurantId, restaurantName, loading, totals, pagination, summary, onPageChange, onDownloadExcel }) => {
    const { toast } = useToast();
    const [isExporting, setIsExporting] = useState(false);

    const calculatePaymentStats = (allOrders: Order[], fullSummary?: any) => {
        if (fullSummary && fullSummary.paymentMethods) {
            const totalPaid = fullSummary.paymentMethods.reduce((sum: number, p: any) => sum + p.amount, 0);
            const totalCount = fullSummary.paymentMethods.reduce((sum: number, p: any) => sum + (p.count || 0), 0);

            // Still need to scan orders for pending bills even with summary
            const pendingBills: any[] = [];
            let totalPending = 0;
            allOrders.forEach(order => {
                order.pos_bills?.forEach(bill => {
                    if (bill.payment_status === 'PENDING' || bill.payment_status === 'PARTIAL') {
                        const paidAmount = bill.pos_payments?.reduce((sum, p) => sum + (p.amount || 0), 0) || 0;
                        const pendingAmount = (order.total_amount || 0) - paidAmount;
                        if (pendingAmount > 0) {
                            totalPending += pendingAmount;
                            pendingBills.push({
                                billNumber: bill.invoice_number || bill.bill_number || '-',
                                date: bill.created_at ? new Date(bill.created_at).toLocaleDateString() : '-',
                                totalAmount: order.total_amount || 0,
                                paidAmount,
                                pendingAmount,
                                status: bill.payment_status
                            });
                        }
                    }
                });
            });

            return {
                byMethod: fullSummary.paymentMethods.map((p: any) => ({
                    method: p.method,
                    count: p.count || 0,
                    amount: p.amount
                })),
                totalPaid,
                totalPending: totalPending > 0 ? totalPending : (fullSummary.totalPending || 0),
                totalCount,
                pendingBills: fullSummary.pendingBills || pendingBills
            };
        }

        const byMethod: any = {};
        let totalPaid = 0;
        let totalPending = 0;
        let totalCount = 0;
        const pendingBills: any[] = [];

        allOrders.forEach(order => {
            order.pos_bills?.forEach(bill => {
                bill.pos_payments?.forEach(payment => {
                    const method = payment.payment_method || 'UNKNOWN';
                    if (!byMethod[method]) {
                        byMethod[method] = {
                            method,
                            count: 0,
                            amount: 0
                        };
                    }
                    byMethod[method].count += 1;
                    byMethod[method].amount += payment.amount || 0;
                    totalPaid += payment.amount || 0;
                    totalCount += 1;
                });

                if (bill.payment_status === 'PENDING' || bill.payment_status === 'PARTIAL') {
                    const paidAmount = bill.pos_payments?.reduce((sum, p) => sum + (p.amount || 0), 0) || 0;
                    const pendingAmount = (order.total_amount || 0) - paidAmount;
                    if (pendingAmount > 0) {
                        totalPending += pendingAmount;
                        pendingBills.push({
                            billNumber: bill.invoice_number || bill.bill_number || '-',
                            date: bill.created_at ? new Date(bill.created_at).toLocaleDateString() : '-',
                            totalAmount: order.total_amount || 0,
                            paidAmount,
                            pendingAmount,
                            status: bill.payment_status
                        });
                    }
                }
            });
        });

        return {
            byMethod: Object.values(byMethod),
            totalPaid,
            totalPending,
            totalCount,
            pendingBills
        };
    };

    const paymentStats = useMemo(() => calculatePaymentStats(orders, summary), [orders, summary, totals]);

    const downloadPaymentExcel = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals, summary };
            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exStats = calculatePaymentStats(exportData.orders || [], exportData.summary);

            const wb = XLSX.utils.book_new();

            const summaryData = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Payment Report'],
                ['Period:', `${startDate} to ${endDate}`],
                ['Generated:', new Date().toLocaleString()],
                [],
                ['Payment Summary'],
                ['Total Paid', `₹${exStats.totalPaid.toFixed(2)}`],
                ['Total Pending', `₹${exStats.totalPending.toFixed(2)}`],
                [],
                ['Payment Method Breakdown']
            ];

            const methodHeaders = ['Payment Method', 'Transaction Count', 'Total Amount', 'Percentage'];
            const methodData = exStats.byMethod.map((item: any) => [
                item.method,
                item.count,
                parseFloat(item.amount.toFixed(2)),
                parseFloat(((item.amount / exStats.totalPaid) * 100).toFixed(2))
            ]);

            const paymentTotals = [
                'TOTAL',
                (exStats.byMethod as any[]).reduce((sum: number, item: any) => sum + (item.count || 0), 0),
                parseFloat((exStats.totalPaid || 0).toFixed(2)),
                100
            ];

            const allData = [...summaryData, methodHeaders, ...methodData, paymentTotals];
            const ws = XLSX.utils.aoa_to_sheet(allData);
            ws['!cols'] = [{ wch: 20 }, { wch: 18 }, { wch: 15 }, { wch: 12 }];

            XLSX.utils.book_append_sheet(wb, ws, 'Payment Report');
            XLSX.writeFile(wb, `Payment_Report_${startDate}_to_${endDate}.xlsx`);

            toast({ title: "Success", description: "Payment report downloaded successfully" });
        } catch (error) {
            console.error("Error generating Excel:", error);
            toast({ title: "Error", description: "Failed to generate Excel file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadPaymentPDF = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals, summary };
            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exStats = calculatePaymentStats(exportData.orders || [], exportData.summary);

            const headers = ['Payment Method', 'Transaction Count', 'Total Amount', 'Percentage'];
            const data = exStats.byMethod.map((item: any) => [
                item.method,
                item.count,
                `Rs.${item.amount.toFixed(2)}`,
                `${((item.amount / exStats.totalPaid) * 100).toFixed(1)}%`
            ]);

            // Add totals row
            data.push([
                'TOTAL',
                exStats.byMethod.reduce((sum: number, item: any) => sum + (item.count || 0), 0),
                `Rs.${exStats.totalPaid.toFixed(2)}`,
                '100%'
            ]);

            const summaryData = [
                { label: 'Total Paid Amount', value: `Rs.${exStats.totalPaid.toFixed(2)}` },
                { label: 'Total Pending', value: `Rs.${exStats.totalPending.toFixed(2)}` },
                { label: 'Total Transactions', value: exStats.totalCount.toString() },
                { label: 'Cash Total', value: `Rs.${(exStats.byMethod.find((m: any) => m.method.toUpperCase() === 'CASH')?.amount || 0).toFixed(2)}` },
                { label: 'Non-Cash Total', value: `Rs.${(exStats.totalPaid - (exStats.byMethod.find((m: any) => m.method.toUpperCase() === 'CASH')?.amount || 0)).toFixed(2)}` }
            ];

            exportToPDF(
                'Payment Report',
                headers,
                data,
                summaryData,
                `Payment_Report_${startDate}_to_${endDate}.pdf`,
                `Period: ${startDate} to ${endDate}`
            );

            toast({ title: "Success", description: "Payment report PDF downloaded successfully" });
        } catch (error) {
            console.error("Error generating PDF:", error);
            toast({ title: "Error", description: "Failed to generate PDF file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadPaymentCSV = async () => {
        setIsExporting(true);
        try {
            let exportData = { orders, totals, summary };
            if (onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData) exportData = fullData;
            }

            const exStats = calculatePaymentStats(exportData.orders || [], exportData.summary);

            const csvData: any[][] = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Payment Report'],
                [`Period: ${startDate} to ${endDate}`],
                [`Generated: ${new Date().toLocaleString()}`],
                [],
                ['Summary Statistics'],
                ['Total Paid', exStats.totalPaid.toFixed(2)],
                ['Total Pending', exStats.totalPending.toFixed(2)],
                [],
                ['Payment Method', 'Transaction Count', 'Total Amount', 'Percentage']
            ];

            exStats.byMethod.forEach((item: any) => {
                csvData.push([
                    item.method,
                    item.count,
                    item.amount.toFixed(2),
                    `${((item.amount / exStats.totalPaid) * 100).toFixed(1)}%`
                ]);
            });

            // Add totals row
            csvData.push([
                'TOTAL',
                exStats.byMethod.reduce((sum: number, item: any) => sum + (item.count || 0), 0),
                exStats.totalPaid.toFixed(2),
                '100%'
            ]);

            exportToCSV(csvData, `Payment_Report_${startDate}_to_${endDate}.csv`);

            toast({ title: "Success", description: "Payment report CSV downloaded successfully" });
        } catch (error) {
            console.error("Error generating CSV:", error);
            toast({ title: "Error", description: "Failed to generate CSV file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    if (loading) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-slate-400" />
                    <p className="text-slate-600">Loading payment data...</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Payment Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Paid</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">
                            ₹{paymentStats.totalPaid.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Pending</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-orange-600">
                            ₹{paymentStats.totalPending.toFixed(2)}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Pending Bills Details */}
            {paymentStats.pendingBills && paymentStats.pendingBills.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-orange-600 text-base">
                            Pending Bills ({paymentStats.pendingBills.length})
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b">
                                        <th className="text-left p-2 font-semibold">#</th>
                                        <th className="text-left p-2 font-semibold">Bill No.</th>
                                        <th className="text-left p-2 font-semibold">Date</th>
                                        <th className="text-right p-2 font-semibold">Bill Amount</th>
                                        <th className="text-right p-2 font-semibold">Paid</th>
                                        <th className="text-right p-2 font-semibold">Pending</th>
                                        <th className="text-center p-2 font-semibold">Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paymentStats.pendingBills.map((bill: any, index: number) => (
                                        <tr key={index} className="border-b hover:bg-slate-50">
                                            <td className="p-2 text-slate-500">{index + 1}</td>
                                            <td className="p-2 font-medium">{bill.billNumber}</td>
                                            <td className="p-2">{bill.date}</td>
                                            <td className="p-2 text-right">₹{bill.totalAmount.toFixed(2)}</td>
                                            <td className="p-2 text-right text-green-600">₹{bill.paidAmount.toFixed(2)}</td>
                                            <td className="p-2 text-right text-orange-600 font-semibold">₹{bill.pendingAmount.toFixed(2)}</td>
                                            <td className="p-2 text-center">
                                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${bill.status === 'PARTIAL'
                                                    ? 'bg-yellow-100 text-yellow-800'
                                                    : 'bg-orange-100 text-orange-800'
                                                    }`}>
                                                    {bill.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                    <tr className="border-t-2 font-bold bg-slate-100">
                                        <td className="p-2" colSpan={3}>TOTAL</td>
                                        <td className="p-2 text-right">
                                            ₹{paymentStats.pendingBills.reduce((sum: number, b: any) => sum + b.totalAmount, 0).toFixed(2)}
                                        </td>
                                        <td className="p-2 text-right text-green-600">
                                            ₹{paymentStats.pendingBills.reduce((sum: number, b: any) => sum + b.paidAmount, 0).toFixed(2)}
                                        </td>
                                        <td className="p-2 text-right text-orange-600">
                                            ₹{paymentStats.totalPending.toFixed(2)}
                                        </td>
                                        <td className="p-2"></td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Export Buttons */}
            <div className="flex justify-end">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button disabled={isExporting}>
                            {isExporting ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 mr-2" />
                            )}
                            Export
                            <ChevronDown className="w-4 h-4 ml-2" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onClick={downloadPaymentExcel} disabled={isExporting}>
                            <FileSpreadsheet className="w-4 h-4 mr-2" />
                            Excel (.xlsx)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadPaymentPDF} disabled={isExporting}>
                            <FileText className="w-4 h-4 mr-2" />
                            PDF (.pdf)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadPaymentCSV} disabled={isExporting}>
                            <File className="w-4 h-4 mr-2" />
                            CSV (.csv)
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Payment Method Breakdown */}
            <Card>
                <CardHeader>
                    <CardTitle>Payment Method Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b">
                                    <th className="text-left p-2">Payment Method</th>
                                    <th className="text-right p-2">Transaction Count</th>
                                    <th className="text-right p-2">Total Amount</th>
                                    <th className="text-right p-2">Percentage</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paymentStats.byMethod.map((item: any, index: number) => (
                                    <tr key={index} className="border-b hover:bg-slate-50">
                                        <td className="p-2 font-medium">{item.method}</td>
                                        <td className="p-2 text-right">{item.count}</td>
                                        <td className="p-2 text-right">₹{item.amount.toFixed(2)}</td>
                                        <td className="p-2 text-right">
                                            {paymentStats.totalPaid > 0 ? ((item.amount / paymentStats.totalPaid) * 100).toFixed(1) : 0}%
                                        </td>
                                    </tr>
                                ))}
                                <tr className="border-t-2 font-bold bg-slate-100">
                                    <td className="p-2">Total</td>
                                    <td className="p-2 text-right">
                                        {String((paymentStats.byMethod as any[]).reduce((sum: number, item: any) => sum + (item.count || 0), 0))}
                                    </td>
                                    <td className="p-2 text-right">₹{paymentStats.totalPaid.toFixed(2)}</td>
                                    <td className="p-2 text-right">100%</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

// ============================================
// DAY-WISE REPORT COMPONENT
// ============================================
interface DayWiseData {
    date: string;
    invoiceNumbers: string[];
    billCount: number;
    myAmount: number;
    totalDiscount: number;
    netSales: number;
    totalTax: number;
    waivedOff: number;
    roundOff: number;
    totalSales: number;
    paymentBreakdown: Record<string, number>;
}

interface DayWiseTotals {
    billCount: number;
    myAmount: number;
    totalDiscount: number;
    netSales: number;
    totalTax: number;
    waivedOff: number;
    roundOff: number;
    totalSales: number;
    paymentBreakdown: Record<string, number>;
}

const DayWiseReport: React.FC<ReportProps> = ({ orders, startDate, endDate, restaurantId, restaurantName, loading, totals, pagination, summary, onPageChange, onDownloadExcel, dayWiseReportData }) => {
    const { toast } = useToast();
    const [isExporting, setIsExporting] = useState(false);

    const calculateDayWiseStats = (allOrders: Order[]) => {
        const byDate: Record<string, DayWiseData> = {};
        const allMethodNames = new Set<string>();

        allOrders.forEach(order => {
            const billDate = order.pos_bills?.[0]?.created_at || order.created_at;
            const dateKey = new Date(billDate).toISOString().split('T')[0];

            if (!byDate[dateKey]) {
                byDate[dateKey] = {
                    date: dateKey,
                    invoiceNumbers: [],
                    billCount: 0,
                    myAmount: 0,
                    totalDiscount: 0,
                    netSales: 0,
                    totalTax: 0,
                    waivedOff: 0,
                    roundOff: 0,
                    totalSales: 0,
                    paymentBreakdown: {}
                };
            }

            const dayData = byDate[dateKey];
            const invoiceNumber = order.pos_bills?.[0]?.invoice_number || order.pos_bills?.[0]?.bill_number || '';
            if (invoiceNumber) dayData.invoiceNumbers.push(invoiceNumber);
            dayData.billCount += 1;
            const myAmount = order.subtotal || 0;
            dayData.myAmount += myAmount;
            const discount = order.discount_amount || 0;
            dayData.totalDiscount += discount;
            dayData.netSales += (myAmount - discount);

            let billCGST = 0;
            let billSGST = 0;
            if (order.tax_breakdown && Array.isArray(order.tax_breakdown)) {
                order.tax_breakdown.forEach((tax: any) => {
                    if (tax.title === 'CGST') billCGST = tax.amount || 0;
                    else if (tax.title === 'SGST') billSGST = tax.amount || 0;
                });
            }
            dayData.totalTax += (billCGST + billSGST);
            dayData.roundOff += (order.round_off || 0);
            dayData.totalSales += (order.total_amount || 0);

            order.pos_bills?.forEach(bill => {
                bill.pos_payments?.forEach(payment => {
                    const method = (payment.payment_method || 'OTHER').toUpperCase();
                    const amount = payment.amount || 0;
                    allMethodNames.add(method);
                    dayData.paymentBreakdown[method] = (dayData.paymentBreakdown[method] || 0) + amount;
                });
            });
        });

        const paymentMethods = Array.from(allMethodNames).sort();
        const dayWiseArray: DayWiseData[] = Object.values(byDate)
            .map((day) => ({
                ...day,
                invoiceNumbers: sortInvoiceNumbersAsc(day.invoiceNumbers)
            }))
            .sort((a, b) => a.date.localeCompare(b.date));

        const paymentTotals: Record<string, number> = {};
        paymentMethods.forEach(m => { paymentTotals[m] = 0; });

        const totals: DayWiseTotals = dayWiseArray.reduce((acc, day) => {
            paymentMethods.forEach(m => {
                paymentTotals[m] += (day.paymentBreakdown[m] || 0);
            });
            return {
                billCount: acc.billCount + day.billCount,
                myAmount: acc.myAmount + day.myAmount,
                totalDiscount: acc.totalDiscount + day.totalDiscount,
                netSales: acc.netSales + day.netSales,
                totalTax: acc.totalTax + day.totalTax,
                waivedOff: acc.waivedOff + day.waivedOff,
                roundOff: acc.roundOff + day.roundOff,
                totalSales: acc.totalSales + day.totalSales,
                paymentBreakdown: paymentTotals
            };
        }, { billCount: 0, myAmount: 0, totalDiscount: 0, netSales: 0, totalTax: 0, waivedOff: 0, roundOff: 0, totalSales: 0, paymentBreakdown: paymentTotals } as DayWiseTotals);

        return { dayWiseArray, totals, totalDays: dayWiseArray.length, paymentMethods };
    };

    // Use backend pre-aggregated dayWise data when available (covers ALL bills),
    // otherwise fall back to local calculation from paginated orders
    const dayWiseStats = useMemo(() => {
        // Priority 1: dedicated daywise endpoint data
        if (dayWiseReportData?.dayWise && dayWiseReportData.dayWise.length > 0) {
            const dayWiseArray: DayWiseData[] = dayWiseReportData.dayWise.map((d: any) => ({
                date: d.date,
                invoiceNumbers: sortInvoiceNumbersAsc(d.invoiceNumbers || []),
                billCount: d.billCount || 0,
                myAmount: d.myAmount || 0,
                totalDiscount: d.totalDiscount || 0,
                netSales: d.netSales || 0,
                totalTax: d.totalTax || 0,
                waivedOff: d.waivedOff || 0,
                roundOff: d.roundOff || 0,
                totalSales: d.totalSales || 0,
                paymentBreakdown: d.paymentBreakdown || {}
            })).sort((a: DayWiseData, b: DayWiseData) => a.date.localeCompare(b.date));

            const paymentMethods: string[] = dayWiseReportData.paymentMethods || [];
            const paymentTotals: Record<string, number> = dayWiseReportData.totals?.paymentBreakdown || {};

            const totals: DayWiseTotals = {
                billCount: dayWiseReportData.totals?.billCount || 0,
                myAmount: dayWiseReportData.totals?.myAmount || 0,
                totalDiscount: dayWiseReportData.totals?.totalDiscount || 0,
                netSales: dayWiseReportData.totals?.netSales || 0,
                totalTax: dayWiseReportData.totals?.totalTax || 0,
                waivedOff: dayWiseReportData.totals?.waivedOff || 0,
                roundOff: dayWiseReportData.totals?.roundOff || 0,
                totalSales: dayWiseReportData.totals?.totalSales || 0,
                paymentBreakdown: paymentTotals
            };

            return { dayWiseArray, totals, totalDays: dayWiseReportData.totalDays || dayWiseArray.length, paymentMethods };
        }

        // Priority 2: summary.dayWise from old endpoint
        if (summary?.dayWise && summary.dayWise.length > 0) {
            const dayWiseArray: DayWiseData[] = summary.dayWise.map((d: any) => ({
                date: d.date,
                invoiceNumbers: sortInvoiceNumbersAsc(d.invoiceNumbers || []),
                billCount: d.billCount || 0,
                myAmount: d.subtotal || 0,
                totalDiscount: d.discount || 0,
                netSales: (d.subtotal || 0) - (d.discount || 0),
                totalTax: d.totalTax || 0,
                waivedOff: 0,
                roundOff: 0,
                totalSales: d.totalAmount || 0,
                paymentBreakdown: { CASH: d.cash || 0, CARD: d.card || 0 }
            })).sort((a: DayWiseData, b: DayWiseData) => a.date.localeCompare(b.date));

            const paymentTotals: Record<string, number> = { CASH: 0, CARD: 0 };
            const totals: DayWiseTotals = dayWiseArray.reduce((acc, day) => {
                paymentTotals['CASH'] += (day.paymentBreakdown['CASH'] || 0);
                paymentTotals['CARD'] += (day.paymentBreakdown['CARD'] || 0);
                return {
                    billCount: acc.billCount + day.billCount,
                    myAmount: acc.myAmount + day.myAmount,
                    totalDiscount: acc.totalDiscount + day.totalDiscount,
                    netSales: acc.netSales + day.netSales,
                    totalTax: acc.totalTax + day.totalTax,
                    waivedOff: acc.waivedOff + day.waivedOff,
                    roundOff: acc.roundOff + day.roundOff,
                    totalSales: acc.totalSales + day.totalSales,
                    paymentBreakdown: paymentTotals
                };
            }, { billCount: 0, myAmount: 0, totalDiscount: 0, netSales: 0, totalTax: 0, waivedOff: 0, roundOff: 0, totalSales: 0, paymentBreakdown: paymentTotals } as DayWiseTotals);

            return { dayWiseArray, totals, totalDays: dayWiseArray.length, paymentMethods: ['CASH', 'CARD'] };
        }
        return calculateDayWiseStats(orders);
    }, [orders, summary, dayWiseReportData]);

    // Collect all payment method names for dynamic columns
    const paymentMethodColumns = useMemo(() => {
        return dayWiseStats.paymentMethods || ['CASH', 'CARD'];
    }, [dayWiseStats]);

    const downloadDayWiseExcel = async () => {
        setIsExporting(true);
        try {
            let exStats = dayWiseStats;
            if (!dayWiseReportData && onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData?.orders) exStats = calculateDayWiseStats(fullData.orders || []);
            }
            const methods = exStats.paymentMethods || paymentMethodColumns;

            const wb = XLSX.utils.book_new();

            const summaryData = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Day-Wise Report'],
                ['Period:', `${startDate} to ${endDate}`],
                ['Generated:', new Date().toLocaleString()],
                [],
                ['Summary Statistics'],
                ['Total Days', exStats.totalDays],
                ['Total Bills', exStats.totals.billCount],
                ['Total Net Sales', `\u20b9${exStats.totals.netSales.toFixed(2)}`],
                ...methods.map(m => [`Total ${m}`, `\u20b9${(exStats.totals.paymentBreakdown[m] || 0).toFixed(2)}`]),
                [],
                ['Day-Wise Details']
            ];

            const headers = ['Date', 'Invoice Nos.', 'Total no. of bills', 'My Amount', 'Total Discount', 'Net Sales (M.A - T.D)', 'Total Tax', 'Waived off', 'Round Off', 'Total Sales', ...methods];
            const dataRows = exStats.dayWiseArray.map((day) => {
                const invoiceRange = getInvoiceRangeLabel(day.invoiceNumbers);
                return [day.date, invoiceRange, day.billCount, parseFloat(day.myAmount.toFixed(2)), parseFloat(day.totalDiscount.toFixed(2)), parseFloat(day.netSales.toFixed(2)), parseFloat(day.totalTax.toFixed(2)), parseFloat(day.waivedOff.toFixed(2)), parseFloat(day.roundOff.toFixed(2)), parseFloat(day.totalSales.toFixed(2)), ...methods.map(m => parseFloat((day.paymentBreakdown[m] || 0).toFixed(2)))];
            });

            const totalsRow = ['TOTAL', '', exStats.totals.billCount, parseFloat(exStats.totals.myAmount.toFixed(2)), parseFloat(exStats.totals.totalDiscount.toFixed(2)), parseFloat(exStats.totals.netSales.toFixed(2)), parseFloat(exStats.totals.totalTax.toFixed(2)), parseFloat(exStats.totals.waivedOff.toFixed(2)), parseFloat(exStats.totals.roundOff.toFixed(2)), parseFloat(exStats.totals.totalSales.toFixed(2)), ...methods.map(m => parseFloat((exStats.totals.paymentBreakdown[m] || 0).toFixed(2)))];

            const allData = [...summaryData, headers, ...dataRows, totalsRow];
            const ws = XLSX.utils.aoa_to_sheet(allData);
            ws['!cols'] = [{ wch: 12 }, { wch: 30 }, { wch: 18 }, { wch: 12 }, { wch: 15 }, { wch: 20 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, ...methods.map(() => ({ wch: 12 }))];

            XLSX.utils.book_append_sheet(wb, ws, 'Day-Wise Report');
            XLSX.writeFile(wb, `Day_Wise_Report_${startDate}_to_${endDate}.xlsx`);

            toast({ title: "Success", description: "Day-wise report downloaded successfully" });
        } catch (error) {
            console.error("Error generating Excel:", error);
            toast({ title: "Error", description: "Failed to generate Excel file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadDayWisePDF = async () => {
        setIsExporting(true);
        try {
            let exStats = dayWiseStats;
            if (!dayWiseReportData && onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData?.orders) exStats = calculateDayWiseStats(fullData.orders || []);
            }
            const methods = exStats.paymentMethods || paymentMethodColumns;

            const headers = ['Date', 'Bills', 'Net Sales', 'Tax', 'Total', ...methods];
            const data = exStats.dayWiseArray.map((day) => [
                new Date(day.date).toLocaleDateString(),
                day.billCount,
                `Rs.${day.netSales.toFixed(2)}`,
                `Rs.${day.totalTax.toFixed(2)}`,
                `Rs.${day.totalSales.toFixed(2)}`,
                ...methods.map(m => `Rs.${(day.paymentBreakdown[m] || 0).toFixed(2)}`)
            ]);

            data.push([
                'TOTAL',
                exStats.totals.billCount,
                `Rs.${exStats.totals.netSales.toFixed(2)}`,
                `Rs.${exStats.totals.totalTax.toFixed(2)}`,
                `Rs.${exStats.totals.totalSales.toFixed(2)}`,
                ...methods.map(m => `Rs.${(exStats.totals.paymentBreakdown[m] || 0).toFixed(2)}`)
            ]);

            const summaryData = [
                { label: 'Total Days', value: exStats.totalDays.toString() },
                { label: 'Total Bills', value: exStats.totals.billCount.toString() },
                { label: 'Total Net Sales', value: `Rs.${exStats.totals.netSales.toFixed(2)}` },
                ...methods.map(m => ({ label: `Total ${m}`, value: `Rs.${(exStats.totals.paymentBreakdown[m] || 0).toFixed(2)}` }))
            ];

            exportToPDF(
                'Day-Wise Report',
                headers,
                data,
                summaryData,
                `Day_Wise_Report_${startDate}_to_${endDate}.pdf`,
                `Period: ${startDate} to ${endDate}`
            );

            toast({ title: "Success", description: "Day-wise report PDF downloaded successfully" });
        } catch (error) {
            console.error("Error generating PDF:", error);
            toast({ title: "Error", description: "Failed to generate PDF file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadDayWiseCSV = async () => {
        setIsExporting(true);
        try {
            let exStats = dayWiseStats;
            if (!dayWiseReportData && onDownloadExcel) {
                const fullData = await onDownloadExcel();
                if (fullData?.orders) exStats = calculateDayWiseStats(fullData.orders || []);
            }
            const methods = exStats.paymentMethods || paymentMethodColumns;

            const csvData: any[][] = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Day-Wise Report'],
                [`Period: ${startDate} to ${endDate}`],
                [`Generated: ${new Date().toLocaleString()}`],
                [],
                ['Summary Statistics'],
                ['Total Days', exStats.totalDays],
                ['Total Bills', exStats.totals.billCount],
                ['Total Net Sales', exStats.totals.netSales.toFixed(2)],
                ...methods.map(m => [`Total ${m}`, (exStats.totals.paymentBreakdown[m] || 0).toFixed(2)]),
                [],
                ['Date', 'Bills', 'Net Sales', 'Tax', 'Total Sales', ...methods]
            ];

            exStats.dayWiseArray.forEach((day) => {
                csvData.push([
                    day.date,
                    day.billCount,
                    day.netSales.toFixed(2),
                    day.totalTax.toFixed(2),
                    day.totalSales.toFixed(2),
                    ...methods.map(m => (day.paymentBreakdown[m] || 0).toFixed(2))
                ]);
            });

            csvData.push([
                'TOTAL',
                exStats.totals.billCount,
                exStats.totals.netSales.toFixed(2),
                exStats.totals.totalTax.toFixed(2),
                exStats.totals.totalSales.toFixed(2),
                ...methods.map(m => (exStats.totals.paymentBreakdown[m] || 0).toFixed(2))
            ]);

            exportToCSV(csvData, `Day_Wise_Report_${startDate}_to_${endDate}.csv`);

            toast({ title: "Success", description: "Day-wise report CSV downloaded successfully" });
        } catch (error) {
            console.error("Error generating CSV:", error);
            toast({ title: "Error", description: "Failed to generate CSV file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };



    if (loading) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-slate-400" />
                    <p className="text-slate-600">Loading day-wise data...</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Days</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{dayWiseStats.totalDays}</div>
                        <p className="text-xs text-slate-500">
                            {startDate} to {endDate}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Total Bills</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{dayWiseStats.totals.billCount}</div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Net Sales</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">
                            ₹{dayWiseStats.totals.netSales.toFixed(2)}
                        </div>
                        <p className="text-xs text-slate-500">
                            After discounts
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-600">Payment Split</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-sm">
                            {paymentMethodColumns.map(method => (
                                <div key={method} className="flex justify-between">
                                    <span className="text-slate-600">{method}:</span>
                                    <span className="font-semibold">₹{(dayWiseStats.totals.paymentBreakdown[method] || 0).toFixed(2)}</span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Export Buttons */}
            <div className="flex justify-end">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button disabled={isExporting}>
                            {isExporting ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 mr-2" />
                            )}
                            Export
                            <ChevronDown className="w-4 h-4 ml-2" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onClick={downloadDayWiseExcel} disabled={isExporting}>
                            <FileSpreadsheet className="w-4 h-4 mr-2" />
                            Excel (.xlsx)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadDayWisePDF} disabled={isExporting}>
                            <FileText className="w-4 h-4 mr-2" />
                            PDF (.pdf)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadDayWiseCSV} disabled={isExporting}>
                            <File className="w-4 h-4 mr-2" />
                            CSV (.csv)
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Day-Wise Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Day-Wise Sales Details</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b bg-slate-50">
                                    <th className="text-left p-2 font-semibold">Date</th>
                                    <th className="text-left p-2 font-semibold">Invoice Nos.</th>
                                    <th className="text-right p-2 font-semibold">Bills</th>
                                    <th className="text-right p-2 font-semibold">My Amount</th>
                                    <th className="text-right p-2 font-semibold">Discount</th>
                                    <th className="text-right p-2 font-semibold">Net Sales</th>
                                    <th className="text-right p-2 font-semibold">Tax</th>
                                    <th className="text-right p-2 font-semibold">Waived</th>
                                    <th className="text-right p-2 font-semibold">Round Off</th>
                                    <th className="text-right p-2 font-semibold">Total</th>
                                    {paymentMethodColumns.map(method => (
                                        <th key={method} className="text-right p-2 font-semibold">{method}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {dayWiseStats.dayWiseArray.map((day, index: number) => (
                                    <tr key={index} className="border-b hover:bg-slate-50">
                                        <td className="p-2 font-medium">
                                            {new Date(day.date).toLocaleDateString()}
                                        </td>
                                        <td className="p-2 text-xs" title={getInvoiceRangeLabel(day.invoiceNumbers)}>
                                            {getInvoiceRangeLabel(day.invoiceNumbers)}
                                        </td>
                                        <td className="p-2 text-right">{day.billCount}</td>
                                        <td className="p-2 text-right">₹{day.myAmount.toFixed(2)}</td>
                                        <td className="p-2 text-right text-orange-600">₹{day.totalDiscount.toFixed(2)}</td>
                                        <td className="p-2 text-right font-semibold">₹{day.netSales.toFixed(2)}</td>
                                        <td className="p-2 text-right text-blue-600">₹{day.totalTax.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{day.waivedOff.toFixed(2)}</td>
                                        <td className="p-2 text-right">₹{day.roundOff.toFixed(2)}</td>
                                        <td className="p-2 text-right font-bold text-green-600">₹{day.totalSales.toFixed(2)}</td>
                                        {paymentMethodColumns.map(method => (
                                            <td key={method} className="p-2 text-right">₹{(day.paymentBreakdown[method] || 0).toFixed(2)}</td>
                                        ))}
                                    </tr>
                                ))}
                                {/* Totals Row */}
                                <tr className="border-t-2 bg-slate-100 font-bold">
                                    <td className="p-2">TOTAL</td>
                                    <td className="p-2"></td>
                                    <td className="p-2 text-right">{dayWiseStats.totals.billCount}</td>
                                    <td className="p-2 text-right">₹{dayWiseStats.totals.myAmount.toFixed(2)}</td>
                                    <td className="p-2 text-right text-orange-600">₹{dayWiseStats.totals.totalDiscount.toFixed(2)}</td>
                                    <td className="p-2 text-right">₹{dayWiseStats.totals.netSales.toFixed(2)}</td>
                                    <td className="p-2 text-right text-blue-600">₹{dayWiseStats.totals.totalTax.toFixed(2)}</td>
                                    <td className="p-2 text-right">₹{dayWiseStats.totals.waivedOff.toFixed(2)}</td>
                                    <td className="p-2 text-right">₹{dayWiseStats.totals.roundOff.toFixed(2)}</td>
                                    <td className="p-2 text-right text-green-600">₹{dayWiseStats.totals.totalSales.toFixed(2)}</td>
                                    {paymentMethodColumns.map(method => (
                                        <td key={method} className="p-2 text-right">₹{(dayWiseStats.totals.paymentBreakdown[method] || 0).toFixed(2)}</td>
                                    ))}
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

// ============================================
// ORDER SUMMARY REPORT COMPONENT
// ============================================
interface OrderSummaryReportProps {
    restaurantId: string;
    restaurantName?: string;
    startDate: string;
    endDate: string;
}

const OrderSummaryReport: React.FC<OrderSummaryReportProps> = ({ restaurantId, restaurantName, startDate, endDate }) => {
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [isExporting, setIsExporting] = useState(false);
    const [reportData, setReportData] = useState<{
        summary: {
            totalOrders: number;
            totalBills: number;
            totalPayments: number;
            totalAmount: number;
            partPaymentOrders: number;
        };
        paymentMethods: Array<{
            method: string;
            paymentCount: number;
            orderCount: number;
            billCount: number;
            amount: number;
            percentage: number;
        }>;
    } | null>(null);

    // Fetch report data when dates change
    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const { getOrderSummaryReport } = await import('@/services/orderApi');
                const response = await getOrderSummaryReport(restaurantId, startDate, endDate);
                if (response.success && response.data) {
                    setReportData(response.data);
                } else {
                    toast({ title: "Error", description: response.error || "Failed to fetch order summary", variant: "destructive" });
                }
            } catch (error: any) {
                console.error("Error fetching order summary:", error);
                toast({ title: "Error", description: "Failed to fetch order summary report", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [restaurantId, startDate, endDate, toast]);

    const downloadOrderSummaryExcel = async () => {
        setIsExporting(true);
        if (!reportData) {
            setIsExporting(false);
            return;
        }
        try {
            const wb = XLSX.utils.book_new();

            const summaryData = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Order Summary Report'],
                ['Period:', `${startDate} to ${endDate}`],
                ['Generated:', new Date().toLocaleString()],
                [],
                ['Overall Summary'],
                ['Total Orders', reportData.summary.totalOrders],
                ['Total Bills', reportData.summary.totalBills],
                ['Total Payments', reportData.summary.totalPayments],
                ['Part Payment Orders', reportData.summary.partPaymentOrders],
                ['Total Amount', `₹${reportData.summary.totalAmount.toFixed(2)}`],
                [],
                ['Payment Method Breakdown'],
                ['Payment Method', 'Payment Count', 'Order Count', 'Bill Count', 'Total Amount', 'Percentage']
            ];

            reportData.paymentMethods.forEach(pm => {
                summaryData.push([
                    pm.method,
                    pm.paymentCount,
                    pm.orderCount,
                    pm.billCount,
                    pm.amount,
                    `${pm.percentage}%`
                ]);
            });

            // Total row
            summaryData.push([
                'TOTAL',
                reportData.summary.totalPayments,
                reportData.summary.totalOrders,
                reportData.summary.totalBills,
                reportData.summary.totalAmount,
                '100%'
            ]);

            const ws = XLSX.utils.aoa_to_sheet(summaryData);
            ws['!cols'] = [{ wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 12 }];
            XLSX.utils.book_append_sheet(wb, ws, 'Order Summary');

            XLSX.writeFile(wb, `Order_Summary_Report_${startDate}_to_${endDate}.xlsx`);
            toast({ title: "Success", description: "Order summary report downloaded successfully" });
        } catch (error) {
            console.error("Error generating Excel:", error);
            toast({ title: "Error", description: "Failed to generate Excel file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadOrderSummaryPDF = async () => {
        setIsExporting(true);
        if (!reportData) {
            setIsExporting(false);
            return;
        }
        try {
            const headers = ['Payment Method', 'Payments', 'Orders', 'Bills', 'Amount', 'Percentage'];
            const data: any[][] = [];

            reportData.paymentMethods.forEach(pm => {
                data.push([
                    pm.method,
                    pm.paymentCount,
                    pm.orderCount,
                    pm.billCount,
                    `Rs.${pm.amount.toFixed(2)}`,
                    `${pm.percentage}%`
                ]);
            });

            // Total row
            data.push([
                'TOTAL',
                reportData.summary.totalPayments,
                reportData.summary.totalOrders,
                reportData.summary.totalBills,
                `Rs.${reportData.summary.totalAmount.toFixed(2)}`,
                '100%'
            ]);

            const summaryData = [
                { label: 'Total Orders', value: reportData.summary.totalOrders.toString() },
                { label: 'Total Bills', value: reportData.summary.totalBills.toString() },
                { label: 'Part Payment Orders', value: reportData.summary.partPaymentOrders.toString() },
                { label: 'Total Amount', value: `Rs.${reportData.summary.totalAmount.toFixed(2)}` }
            ];

            exportToPDF(
                'Order Summary Report',
                headers,
                data,
                summaryData,
                `Order_Summary_Report_${startDate}_to_${endDate}.pdf`,
                `Period: ${startDate} to ${endDate}`
            );

            toast({ title: "Success", description: "Order summary report PDF downloaded successfully" });
        } catch (error) {
            console.error("Error generating PDF:", error);
            toast({ title: "Error", description: "Failed to generate PDF file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    const downloadOrderSummaryCSV = async () => {
        setIsExporting(true);
        if (!reportData) {
            setIsExporting(false);
            return;
        }
        try {
            const csvData: any[][] = [
                ...getRestaurantExportHeaders(restaurantName, restaurantId),
                ['Order Summary Report'],
                [`Period: ${startDate} to ${endDate}`],
                [`Generated: ${new Date().toLocaleString()}`],
                [],
                ['Overall Summary'],
                ['Total Orders', reportData.summary.totalOrders],
                ['Total Bills', reportData.summary.totalBills],
                ['Part Payment Orders', reportData.summary.partPaymentOrders],
                ['Total Amount', reportData.summary.totalAmount.toFixed(2)],
                [],
                ['Payment Method', 'Payment Count', 'Order Count', 'Bill Count', 'Total Amount', 'Percentage']
            ];

            reportData.paymentMethods.forEach(pm => {
                csvData.push([
                    pm.method,
                    pm.paymentCount,
                    pm.orderCount,
                    pm.billCount,
                    pm.amount.toFixed(2),
                    `${pm.percentage}%`
                ]);
            });

            // Total row
            csvData.push([
                'TOTAL',
                reportData.summary.totalPayments,
                reportData.summary.totalOrders,
                reportData.summary.totalBills,
                reportData.summary.totalAmount.toFixed(2),
                '100%'
            ]);

            exportToCSV(csvData, `Order_Summary_Report_${startDate}_to_${endDate}.csv`);

            toast({ title: "Success", description: "Order summary report CSV downloaded successfully" });
        } catch (error) {
            console.error("Error generating CSV:", error);
            toast({ title: "Error", description: "Failed to generate CSV file", variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };

    // Payment method icons and colors
    const getPaymentMethodStyle = (method: string) => {
        switch (method.toUpperCase()) {
            case 'CASH':
                return { bg: 'bg-green-100', text: 'text-green-700', icon: '💵' };
            case 'UPI':
                return { bg: 'bg-purple-100', text: 'text-purple-700', icon: '📱' };
            case 'GPAY':
                return { bg: 'bg-blue-100', text: 'text-blue-700', icon: '🔵' };
            case 'CARD':
                return { bg: 'bg-orange-100', text: 'text-orange-700', icon: '💳' };
            default:
                return { bg: 'bg-gray-100', text: 'text-gray-700', icon: '💰' };
        }
    };

    if (loading) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-slate-400" />
                    <p className="text-slate-600">Loading order summary data...</p>
                </CardContent>
            </Card>
        );
    }

    if (!reportData) {
        return (
            <Card>
                <CardContent className="p-12 text-center">
                    <p className="text-slate-600">No data available for selected period</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="bg-gradient-to-br from-indigo-50 to-indigo-100 border-indigo-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-indigo-600 flex items-center gap-2">
                            <ShoppingCart className="w-4 h-4" />
                            Total Orders
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-indigo-700">{reportData.summary.totalOrders}</div>
                        <p className="text-xs text-indigo-500 mt-1">
                            {startDate} to {endDate}
                        </p>
                    </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-green-600 flex items-center gap-2">
                            <DollarSign className="w-4 h-4" />
                            Total Amount
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-green-700">
                            ₹{reportData.summary.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <p className="text-xs text-green-500 mt-1">
                            All payment methods combined
                        </p>
                    </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-blue-600 flex items-center gap-2">
                            <Receipt className="w-4 h-4" />
                            Total Bills
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-blue-700">{reportData.summary.totalBills}</div>
                        <p className="text-xs text-blue-500 mt-1">
                            {reportData.summary.totalPayments} payments
                        </p>
                    </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-amber-50 to-amber-100 border-amber-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-amber-600 flex items-center gap-2">
                            <CreditCard className="w-4 h-4" />
                            Part Payments
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-amber-700">{reportData.summary.partPaymentOrders}</div>
                        <p className="text-xs text-amber-500 mt-1">
                            Orders with split payments
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Export Buttons */}
            <div className="flex justify-end">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button disabled={isExporting}>
                            {isExporting ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 mr-2" />
                            )}
                            Export
                            <ChevronDown className="w-4 h-4 ml-2" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onClick={downloadOrderSummaryExcel} disabled={isExporting}>
                            <FileSpreadsheet className="w-4 h-4 mr-2" />
                            Excel (.xlsx)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadOrderSummaryPDF} disabled={isExporting}>
                            <FileText className="w-4 h-4 mr-2" />
                            PDF (.pdf)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={downloadOrderSummaryCSV} disabled={isExporting}>
                            <File className="w-4 h-4 mr-2" />
                            CSV (.csv)
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Payment Method Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {reportData.paymentMethods.map((pm, index) => {
                    const style = getPaymentMethodStyle(pm.method);
                    return (
                        <Card key={index} className={`${style.bg} border-0 shadow-md hover:shadow-lg transition-shadow`}>
                            <CardContent className="p-4">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <p className={`text-sm font-semibold ${style.text} flex items-center gap-2`}>
                                            <span className="text-xl">{style.icon}</span>
                                            {pm.method}
                                        </p>
                                        <p className="text-2xl font-bold text-slate-800 mt-2">
                                            {pm.orderCount} <span className="text-sm font-normal text-slate-500">orders</span>
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            {pm.paymentCount} payments / {pm.billCount} bills
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className={`text-xs font-medium ${style.text}`}>{pm.percentage}%</p>
                                    </div>
                                </div>
                                <div className="mt-3 pt-3 border-t border-slate-200">
                                    <p className="text-lg font-bold text-slate-700">
                                        ₹{pm.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* Detailed Table */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <CreditCard className="w-5 h-5" />
                        Payment Method Breakdown
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b bg-slate-50">
                                    <th className="text-left p-3 font-semibold">Payment Method</th>
                                    <th className="text-right p-3 font-semibold">Payments</th>
                                    <th className="text-right p-3 font-semibold">Orders</th>
                                    <th className="text-right p-3 font-semibold">Bills</th>
                                    <th className="text-right p-3 font-semibold">Total Amount</th>
                                    <th className="text-right p-3 font-semibold">Percentage</th>
                                </tr>
                            </thead>
                            <tbody>
                                {reportData.paymentMethods.map((pm, index) => {
                                    const style = getPaymentMethodStyle(pm.method);
                                    return (
                                        <tr key={index} className="border-b hover:bg-slate-50 transition-colors">
                                            <td className="p-3">
                                                <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full ${style.bg} ${style.text} font-medium`}>
                                                    <span>{style.icon}</span>
                                                    {pm.method}
                                                </span>
                                            </td>
                                            <td className="p-3 text-right font-semibold">{pm.paymentCount}</td>
                                            <td className="p-3 text-right font-semibold">{pm.orderCount}</td>
                                            <td className="p-3 text-right font-semibold">{pm.billCount}</td>
                                            <td className="p-3 text-right font-semibold text-green-600">
                                                ₹{pm.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                            <td className="p-3 text-right">
                                                <span className="text-slate-600">{pm.percentage}%</span>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {/* Totals Row */}
                                <tr className="border-t-2 bg-indigo-50 font-bold">
                                    <td className="p-3 text-indigo-700">TOTAL</td>
                                    <td className="p-3 text-right text-indigo-700">{reportData.summary.totalPayments}</td>
                                    <td className="p-3 text-right text-indigo-700">{reportData.summary.totalOrders}</td>
                                    <td className="p-3 text-right text-indigo-700">{reportData.summary.totalBills}</td>
                                    <td className="p-3 text-right text-indigo-700">
                                        ₹{reportData.summary.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className="p-3 text-right text-indigo-700">100%</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default POSReports;


