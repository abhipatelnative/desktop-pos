import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    Calendar,
    ChevronDown,
    Download,
    File,
    FileSpreadsheet,
    FileText,
    Loader2,
    RefreshCw,
    ShoppingCart,
    Tag,
    Truck,
} from "lucide-react";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { useToast } from "@/hooks/use-toast";
import {
    getPurchaseReport,
    getRawMaterials,
    getSuppliers,
    InventoryPurchase,
    InventoryPurchaseItem,
    InventoryRawMaterial,
    InventorySupplier,
} from "@/services/inventoryApi";
import { exportTableToCSV, exportTableToPDF } from "@/utils/inventoryReportExport";

const PURCHASE_HEADERS = [
    "Purchase #",
    "Date",
    "Supplier",
    "Items",
    "Quantity",
    "Subtotal",
    "Discount",
    "Tax",
    "Other Charges",
    "TCS",
    "TDS",
    "Grand Total",
    "Status",
    "Materials",
];

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const quantityFormatter = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

function roundCurrency(value: number): number {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function formatCurrency(value: number): string {
    return currencyFormatter.format(Number(value || 0));
}

function formatQuantity(value: number): string {
    return quantityFormatter.format(Number(value || 0));
}

function getItems(purchase: InventoryPurchase): InventoryPurchaseItem[] {
    return purchase.items || ((purchase as unknown as { inventory_purchase_items?: InventoryPurchaseItem[] }).inventory_purchase_items ?? []);
}

function computePurchaseMetrics(purchase: InventoryPurchase) {
    const items = getItems(purchase);
    const subtotal = roundCurrency(items.reduce((sum, item) => sum + Number(item.amount || 0), 0));
    const totalQuantity = roundCurrency(items.reduce((sum, item) => sum + Number(item.quantity || 0), 0));

    let discountAmount = 0;
    const discountType = purchase.discount_type || undefined;
    const discountValue = Number(purchase.discount_value || 0);
    const discountBeforeTax = purchase.discount_before_tax !== false;

    if (discountType && discountValue > 0) {
        if (discountType === "AMOUNT") {
            discountAmount = discountValue;
        } else {
            discountAmount = roundCurrency((subtotal * discountValue) / 100);
        }
    }

    let totalTax = 0;
    for (const item of items) {
        const amount = Number(item.amount || 0);
        const cgst = Number(item.cgst_pct || 0);
        const sgst = Number(item.sgst_pct || 0);
        const igst = Number(item.igst_pct || 0);
        let taxableAmount = amount;
        if (discountBeforeTax && subtotal > 0 && discountAmount > 0) {
            taxableAmount = amount - (discountAmount * amount) / subtotal;
        }
        totalTax += igst > 0
            ? (taxableAmount * igst) / 100
            : (taxableAmount * (cgst + sgst)) / 100;
    }
    totalTax = roundCurrency(totalTax);

    if (!discountBeforeTax && discountType === "PERCENTAGE" && discountValue > 0) {
        discountAmount = roundCurrency(((subtotal + totalTax) * discountValue) / 100);
    }

    const otherChargesAmount = Number(purchase.other_charges_amount || 0);
    const otherChargesTaxPct = Number(purchase.other_charges_igst_pct || 0) > 0
        ? Number(purchase.other_charges_igst_pct || 0)
        : Number(purchase.other_charges_cgst_pct || 0) + Number(purchase.other_charges_sgst_pct || 0);
    const otherChargesTax = roundCurrency((otherChargesAmount * otherChargesTaxPct) / 100);
    const otherChargesTotal = roundCurrency(otherChargesAmount + otherChargesTax);

    const baseAfterDiscountAndCharges = roundCurrency((subtotal - discountAmount) + totalTax + otherChargesTotal);
    const tcsAmount = roundCurrency((baseAfterDiscountAndCharges * Number(purchase.tcs_pct || 0)) / 100);
    const tdsAmount = roundCurrency((baseAfterDiscountAndCharges * Number(purchase.tds_pct || 0)) / 100);
    const grandTotal = roundCurrency(Number(purchase.total_amount || 0));
    const lineCount = items.length;
    const materialNames = items.map((item) => item.inventory_raw_materials?.name).filter(Boolean) as string[];

    return {
        items,
        subtotal,
        totalQuantity,
        totalTax,
        discountAmount: roundCurrency(discountAmount),
        otherChargesTotal,
        tcsAmount,
        tdsAmount,
        grandTotal,
        lineCount,
        materialNames,
    };
}

function getStatusClasses(status: string | undefined) {
    switch ((status || "").toUpperCase()) {
        case "COMPLETED":
            return "bg-emerald-50 text-emerald-700 border-emerald-200";
        case "PENDING":
            return "bg-amber-50 text-amber-700 border-amber-200";
        case "DRAFT":
            return "bg-slate-50 text-slate-600 border-slate-200";
        case "CANCELLED":
            return "bg-rose-50 text-rose-700 border-rose-200";
        default:
            return "bg-slate-50 text-slate-600 border-slate-200";
    }
}

const PurchaseReportContent = () => {
    const navigate = useNavigate();
    const { toast } = useToast();

    const [data, setData] = useState<InventoryPurchase[]>([]);
    const [suppliers, setSuppliers] = useState<InventorySupplier[]>([]);
    const [rawMaterials, setRawMaterials] = useState<InventoryRawMaterial[]>([]);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [initialLoading, setInitialLoading] = useState(true);
    const [isFetching, setIsFetching] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [supplierId, setSupplierId] = useState("all");
    const [rawMaterialId, setRawMaterialId] = useState("all");

    const buildFilters = () => ({
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        supplier_id: supplierId !== "all" ? supplierId : undefined,
        raw_material_id: rawMaterialId !== "all" ? rawMaterialId : undefined,
    });

    const fetchData = useCallback(
        async (restId: string, keepPageVisible: boolean) => {
            try {
                if (keepPageVisible) setIsFetching(true);
                else setInitialLoading(true);

                const [purchaseResponse, supplierResponse, rawMaterialsResponse] = await Promise.all([
                    getPurchaseReport(restId, buildFilters()),
                    getSuppliers(restId),
                    getRawMaterials(restId),
                ]);

                if (!purchaseResponse.success) {
                    throw new Error(purchaseResponse.error || "Failed to fetch purchase report");
                }

                const normalizedPurchases = (purchaseResponse.data || []).map((purchase) => ({
                    ...purchase,
                    items: getItems(purchase),
                }));

                setData(normalizedPurchases);
                setSuppliers(supplierResponse.success && supplierResponse.data ? supplierResponse.data : []);
                setRawMaterials(rawMaterialsResponse.success && rawMaterialsResponse.data ? rawMaterialsResponse.data : []);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch purchase report",
                    variant: "destructive",
                });
                setData([]);
            } finally {
                setInitialLoading(false);
                setIsFetching(false);
            }
        },
        [toast, fromDate, toDate, supplierId, rawMaterialId]
    );

    useEffect(() => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (!storedRestaurant) return;
        const parsed = JSON.parse(storedRestaurant);
        setRestaurantId(parsed.id);
        fetchData(parsed.id, false);
    }, [fetchData]);

    const rowsWithMetrics = useMemo(
        () => data.map((purchase) => ({ purchase, metrics: computePurchaseMetrics(purchase) })),
        [data]
    );

    const summary = useMemo(() => {
        const byMaterial = rawMaterialId !== "all";
        const totalAmount = roundCurrency(
            rowsWithMetrics.reduce((sum, row) => {
                const m = row.metrics;
                if (byMaterial) {
                    return sum + (m.subtotal - m.discountAmount + m.totalTax);
                }
                return sum + m.grandTotal;
            }, 0)
        );
        const totalQuantity = roundCurrency(rowsWithMetrics.reduce((sum, row) => sum + row.metrics.totalQuantity, 0));
        const totalTax = roundCurrency(rowsWithMetrics.reduce((sum, row) => sum + row.metrics.totalTax, 0));
        const totalDiscount = roundCurrency(rowsWithMetrics.reduce((sum, row) => sum + row.metrics.discountAmount, 0));
        const supplierCount = new Set(rowsWithMetrics.map((row) => row.purchase.inventory_suppliers?.id).filter(Boolean)).size;

        return {
            totalAmount,
            totalQuantity,
            totalTax,
            totalDiscount,
            supplierCount,
            purchaseCount: rowsWithMetrics.length,
        };
    }, [rowsWithMetrics, rawMaterialId]);

    const exportRows = useMemo(
        () => rowsWithMetrics.map(({ purchase, metrics }) => ({
            "Purchase #": purchase.purchase_number || purchase.id.slice(0, 8),
            Date: purchase.purchase_date,
            Supplier: purchase.inventory_suppliers?.name || "-",
            Items: metrics.lineCount,
            Quantity: metrics.totalQuantity,
            Subtotal: metrics.subtotal,
            Discount: metrics.discountAmount,
            Tax: metrics.totalTax,
            "Other Charges": metrics.otherChargesTotal,
            TCS: metrics.tcsAmount,
            TDS: metrics.tdsAmount,
            "Grand Total": metrics.grandTotal,
            Status: purchase.status,
            Materials: metrics.materialNames.join(", "),
        })),
        [rowsWithMetrics]
    );

    const dateRangeStr = [fromDate, toDate].filter(Boolean).length > 0
        ? `From ${fromDate || "-"} to ${toDate || "-"}`
        : undefined;

    const handleApply = () => {
        if (!restaurantId) return;
        fetchData(restaurantId, true);
    };

    const handleExportExcel = () => {
        if (exportRows.length === 0) return;
        setIsExporting(true);
        try {
            const ws = XLSX.utils.json_to_sheet(exportRows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Purchases");
            XLSX.writeFile(wb, `purchase-report-${new Date().toISOString().slice(0, 10)}.xlsx`);
            toast({ title: "Exported", description: "Excel report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportCSV = () => {
        if (exportRows.length === 0) return;
        setIsExporting(true);
        try {
            exportTableToCSV(PURCHASE_HEADERS, exportRows, `purchase-report-${new Date().toISOString().slice(0, 10)}.csv`);
            toast({ title: "Exported", description: "CSV report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportPDF = () => {
        if (exportRows.length === 0) return;
        setIsExporting(true);
        try {
            exportTableToPDF(
                "Purchase Report",
                PURCHASE_HEADERS,
                exportRows,
                `purchase-report-${new Date().toISOString().slice(0, 10)}.pdf`,
                {
                    dateRange: dateRangeStr,
                    summary: [
                        { label: "Purchases", value: String(summary.purchaseCount) },
                        { label: "Suppliers", value: String(summary.supplierCount) },
                        { label: "Total amount", value: formatCurrency(summary.totalAmount) },
                        { label: "Total quantity", value: formatQuantity(summary.totalQuantity) },
                    ],
                }
            );
            toast({ title: "Exported", description: "PDF report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    if (initialLoading) {
        return (
            <div className="flex items-center justify-center h-[80vh]">
                <Loader2 className="w-12 h-12 animate-spin text-red-500" />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-4 p-4 sm:p-6 bg-slate-50/50 min-h-full">
            <div className="bg-white rounded-xl border shadow-sm px-4 py-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-start gap-3">
                        <Button variant="ghost" size="icon" onClick={() => navigate("/pos/inventory/reports")} className="shrink-0">
                            <ArrowLeft className="w-5 h-5" />
                        </Button>
                        <div className="space-y-2">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-red-100">
                                    <ShoppingCart className="w-5 h-5 text-red-600" />
                                </div>
                                <div>
                                    <h1
                                        className="text-3xl font-bold text-slate-900 tracking-tight"
                                        style={{ fontFamily: "'Cormorant Garamond', serif" }}
                                    >
                                        Purchase <span className="text-red-600">Report</span>
                                    </h1>
                                    <p className="text-sm text-slate-500 font-medium">
                                        Header stays fixed while filters refresh. Data includes items, discounts, tax, TCS and TDS.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => restaurantId && fetchData(restaurantId, true)}
                            disabled={initialLoading || isFetching}
                            className="h-8 px-3 text-xs text-slate-500"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`} />
                            {isFetching ? "Refreshing..." : "Refresh"}
                        </Button>
                        <div className="hidden sm:flex items-center gap-3 ml-1 pl-3 border-l text-xs text-slate-500">
                            <span><span className="font-semibold text-slate-900">{summary.purchaseCount}</span> purchases</span>
                            <span><span className="font-semibold text-slate-900">{summary.supplierCount}</span> suppliers</span>
                            <span className="text-emerald-700 font-semibold">{formatCurrency(summary.totalAmount)}</span>
                        </div>
                    </div>
                </div>
            </div>

            <Card className="border shadow-sm bg-white">
                <CardContent className="p-4 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">From</Label>
                            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9" />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">To</Label>
                            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9" />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Supplier</Label>
                            <SearchableSelect
                                value={supplierId}
                                onValueChange={setSupplierId}
                                options={[
                                    { value: "all", label: "All Suppliers", keywords: "all suppliers" },
                                    ...suppliers.map((supplier) => ({
                                        value: supplier.id,
                                        label: supplier.name,
                                        keywords: `${supplier.name} ${supplier.code || ""} ${supplier.gstin || ""} ${supplier.phone || ""}`,
                                    })),
                                ]}
                                placeholder="All Suppliers"
                                searchPlaceholder="Search suppliers..."
                                emptyMessage="No supplier found."
                                triggerClassName="h-9"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Raw Material</Label>
                            <SearchableSelect
                                value={rawMaterialId}
                                onValueChange={setRawMaterialId}
                                options={[
                                    { value: "all", label: "All Materials", keywords: "all materials" },
                                    ...rawMaterials.map((rm) => ({
                                        value: rm.id,
                                        label: rm.name,
                                        keywords: `${rm.name} ${rm.code || ""}`,
                                    })),
                                ]}
                                placeholder="All Materials"
                                searchPlaceholder="Search raw material..."
                                emptyMessage="No raw material found."
                                triggerClassName="h-9"
                            />
                        </div>
                        <div className="flex items-end gap-2">
                            <Button variant="outline" className="h-9 w-full" onClick={handleApply} disabled={isFetching}>
                                {isFetching ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Calendar className="w-4 h-4 mr-2" />}
                                Apply
                            </Button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="h-9" disabled={isExporting || exportRows.length === 0}>
                                        {isExporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
                                        Export
                                        <ChevronDown className="w-4 h-4 ml-2" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={handleExportExcel} disabled={isExporting || exportRows.length === 0}>
                                        <FileSpreadsheet className="w-4 h-4 mr-2" />
                                        Excel (.xlsx)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleExportCSV} disabled={isExporting || exportRows.length === 0}>
                                        <File className="w-4 h-4 mr-2" />
                                        CSV (.csv)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleExportPDF} disabled={isExporting || exportRows.length === 0}>
                                        <FileText className="w-4 h-4 mr-2" />
                                        PDF (.pdf)
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                    {rawMaterialId !== "all" && (
                        <p className="text-xs text-slate-600 mt-2">
                            Showing purchase lines for: <span className="font-medium text-slate-900">{rawMaterials.find((r) => r.id === rawMaterialId)?.name ?? "Selected material"}</span> (qty, price, tax and totals are for this material only).
                        </p>
                    )}
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                <Card className="border shadow-sm bg-white">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Gross Spend</p>
                                <p className="text-2xl font-semibold text-slate-900 mt-1">{formatCurrency(summary.totalAmount)}</p>
                            </div>
                            <div className="p-2 rounded-lg bg-emerald-50">
                                <Truck className="w-5 h-5 text-emerald-600" />
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card className="border shadow-sm bg-white">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Total Quantity</p>
                                <p className="text-2xl font-semibold text-slate-900 mt-1">{formatQuantity(summary.totalQuantity)}</p>
                            </div>
                            <div className="p-2 rounded-lg bg-blue-50">
                                <ShoppingCart className="w-5 h-5 text-blue-600" />
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card className="border shadow-sm bg-white">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Total Tax</p>
                                <p className="text-2xl font-semibold text-slate-900 mt-1">{formatCurrency(summary.totalTax)}</p>
                            </div>
                            <div className="p-2 rounded-lg bg-amber-50">
                                <Tag className="w-5 h-5 text-amber-600" />
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card className="border shadow-sm bg-white">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Discount Given</p>
                                <p className="text-2xl font-semibold text-slate-900 mt-1">{formatCurrency(summary.totalDiscount)}</p>
                            </div>
                            <div className="p-2 rounded-lg bg-rose-50">
                                <Tag className="w-5 h-5 text-rose-600" />
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card className="border shadow-sm bg-white overflow-hidden">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader className="bg-slate-50 sticky top-0 z-10">
                            <TableRow className="hover:bg-slate-50">
                                <TableHead className="min-w-[130px]">Purchase</TableHead>
                                <TableHead className="min-w-[180px]">Supplier</TableHead>
                                <TableHead className="min-w-[220px]">Materials</TableHead>
                                <TableHead className="text-right min-w-[90px]">Qty</TableHead>
                                <TableHead className="text-right min-w-[120px]">Subtotal</TableHead>
                                <TableHead className="text-right min-w-[170px]">Discount / Tax</TableHead>
                                {rawMaterialId !== "all" && (
                                    <TableHead className="text-right min-w-[110px]">Material Total</TableHead>
                                )}
                                <TableHead className="text-right min-w-[180px]">Charges / TCS / TDS</TableHead>
                                <TableHead className="text-right min-w-[120px]">Final Total</TableHead>
                                <TableHead className="min-w-[100px]">Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isFetching && (
                                <TableRow>
                                    <TableCell colSpan={rawMaterialId !== "all" ? 10 : 9} className="py-4 text-center text-slate-500">
                                        <span className="inline-flex items-center gap-2">
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            Refreshing report...
                                        </span>
                                    </TableCell>
                                </TableRow>
                            )}
                            {rowsWithMetrics.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={rawMaterialId !== "all" ? 10 : 9} className="py-10 text-center text-slate-500">
                                        No purchases found for the selected filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                rowsWithMetrics.map(({ purchase, metrics }) => {
                                    const visibleMaterials = metrics.materialNames.slice(0, 2);
                                    const moreMaterials = Math.max(metrics.materialNames.length - visibleMaterials.length, 0);
                                    const materialTotal = roundCurrency(metrics.subtotal - metrics.discountAmount + metrics.totalTax);
                                    return (
                                        <TableRow key={purchase.id} className="align-top">
                                            <TableCell>
                                                <div className="space-y-1">
                                                    <p className="font-semibold text-slate-900">{purchase.purchase_number || purchase.id.slice(0, 8)}</p>
                                                    <p className="text-xs text-slate-500">{purchase.purchase_date}</p>
                                                    <p className="text-xs text-slate-400">{metrics.lineCount} line item{metrics.lineCount === 1 ? "" : "s"}</p>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="space-y-1">
                                                    <p className="font-medium text-slate-900">{purchase.inventory_suppliers?.name || "-"}</p>
                                                    {purchase.inventory_suppliers?.code && (
                                                        <p className="text-xs text-slate-500 uppercase tracking-wide">{purchase.inventory_suppliers.code}</p>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {visibleMaterials.map((material) => (
                                                        <Badge key={`${purchase.id}-${material}`} variant="secondary" className="bg-slate-100 text-slate-700 hover:bg-slate-100">
                                                            {material}
                                                        </Badge>
                                                    ))}
                                                    {moreMaterials > 0 && (
                                                        <Badge variant="outline" className="border-slate-200 text-slate-500">
                                                            +{moreMaterials} more
                                                        </Badge>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right font-medium text-slate-900">{formatQuantity(metrics.totalQuantity)}</TableCell>
                                            <TableCell className="text-right font-medium text-slate-900">{formatCurrency(metrics.subtotal)}</TableCell>
                                            <TableCell className="text-right">
                                                <div className="space-y-1 text-sm">
                                                    <p className="text-rose-600">Disc. {formatCurrency(metrics.discountAmount)}</p>
                                                    <p className="text-amber-700">Tax {formatCurrency(metrics.totalTax)}</p>
                                                </div>
                                            </TableCell>
                                            {rawMaterialId !== "all" && (
                                                <TableCell className="text-right font-semibold text-slate-900">{formatCurrency(materialTotal)}</TableCell>
                                            )}
                                            <TableCell className="text-right">
                                                <div className="space-y-1 text-sm">
                                                    <p className="text-slate-700">Other {formatCurrency(metrics.otherChargesTotal)}</p>
                                                    <p className="text-emerald-700">TCS {formatCurrency(metrics.tcsAmount)}</p>
                                                    <p className="text-blue-700">TDS {formatCurrency(metrics.tdsAmount)}</p>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right font-semibold text-slate-900">{formatCurrency(metrics.grandTotal)}</TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={getStatusClasses(purchase.status)}>
                                                    {purchase.status}
                                                </Badge>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </div>
                {rowsWithMetrics.length > 0 && (
                    <div className="flex flex-col gap-2 border-t bg-slate-50/50 px-4 py-3 text-sm text-slate-600 md:flex-row md:items-center md:justify-between">
                        <span>
                            Showing <span className="font-semibold text-slate-900">{summary.purchaseCount}</span> purchases across <span className="font-semibold text-slate-900">{summary.supplierCount}</span> suppliers
                        </span>
                        <span>
                            Final total <span className="font-semibold text-slate-900">{formatCurrency(summary.totalAmount)}</span>
                        </span>
                    </div>
                )}
            </Card>
        </div>
    );
};

const PurchaseReport = () => (
    <POSPermissionGuard module="pos_inventory_reports">
        <PurchaseReportContent />
    </POSPermissionGuard>
);

export default PurchaseReport;
