import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    Calendar,
    ChevronDown,
    Download,
    Eye,
    File,
    FileSpreadsheet,
    FileText,
    Loader2,
    RefreshCw,
    ScrollText,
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
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { useToast } from "@/hooks/use-toast";
import {
    getRawMaterialWiseReport,
    getRawMaterialStatement,
    getRawMaterials,
    InventoryRawMaterial,
    RawMaterialStatementResponse,
    RawMaterialWiseReportRow,
} from "@/services/inventoryApi";
import { exportTableToCSV, exportTableToPDF } from "@/utils/inventoryReportExport";

const REPORT_HEADERS = [
    "Raw Material",
    "Unit",
    "Purchase Count",
    "Supplier Count",
    "Purchased Qty",
    "Purchase Value",
    "Purchase Tax",
    "Consumed Qty",
    "Current Stock",
    "Average Rate",
    "Last Purchase",
    "Recommended Buy Qty",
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

function formatCurrency(value: number) {
    return currencyFormatter.format(Number(value || 0));
}

function formatQuantity(value: number) {
    return quantityFormatter.format(Number(value || 0));
}

const RawMaterialWiseReportContent = () => {
    const navigate = useNavigate();
    const { toast } = useToast();

    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [materials, setMaterials] = useState<InventoryRawMaterial[]>([]);
    const [rows, setRows] = useState<RawMaterialWiseReportRow[]>([]);
    const [initialLoading, setInitialLoading] = useState(true);
    const [isFetching, setIsFetching] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [search, setSearch] = useState("");
    const [materialId, setMaterialId] = useState("all");
    const [selectedRow, setSelectedRow] = useState<RawMaterialWiseReportRow | null>(null);
    const [detailStatement, setDetailStatement] = useState<RawMaterialStatementResponse | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const buildFilters = () => ({
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        raw_material_id: materialId !== "all" ? materialId : undefined,
        search: search.trim() || undefined,
    });

    const fetchData = useCallback(
        async (restId: string, keepPageVisible: boolean) => {
            try {
                if (keepPageVisible) setIsFetching(true);
                else setInitialLoading(true);

                const [reportResponse, materialsResponse] = await Promise.all([
                    getRawMaterialWiseReport(restId, buildFilters()),
                    getRawMaterials(restId),
                ]);

                if (!reportResponse.success) {
                    throw new Error(reportResponse.error || "Failed to fetch raw material report");
                }

                setRows(reportResponse.data || []);
                setMaterials(materialsResponse.success && materialsResponse.data ? materialsResponse.data : []);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch raw material report",
                    variant: "destructive",
                });
                setRows([]);
            } finally {
                setInitialLoading(false);
                setIsFetching(false);
            }
        },
        [toast, fromDate, toDate, materialId, search]
    );

    useEffect(() => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (!storedRestaurant) return;
        const parsed = JSON.parse(storedRestaurant);
        setRestaurantId(parsed.id);
        fetchData(parsed.id, false);
    }, [fetchData]);

    const summary = useMemo(() => {
        return rows.reduce(
            (acc, row) => {
                acc.materials += 1;
                acc.purchaseCount += row.purchase_count;
                acc.purchasedQty += Number(row.total_purchased_qty || 0);
                acc.purchaseValue += Number(row.total_purchase_value || 0);
                acc.consumedQty += Number(row.total_consumed_qty || 0);
                if (row.is_low_stock) acc.lowStock += 1;
                return acc;
            },
            { materials: 0, purchaseCount: 0, purchasedQty: 0, purchaseValue: 0, consumedQty: 0, lowStock: 0 }
        );
    }, [rows]);

    const exportRows = useMemo(() => rows.map((row) => ({
        "Raw Material": row.raw_material_name,
        Unit: row.unit_name || "-",
        "Purchase Count": row.purchase_count,
        "Supplier Count": row.supplier_count,
        "Purchased Qty": row.total_purchased_qty,
        "Purchase Value": row.total_purchase_value,
        "Purchase Tax": row.total_purchase_tax,
        "Consumed Qty": row.total_consumed_qty,
        "Current Stock": row.current_stock,
        "Average Rate": row.average_rate,
        "Last Purchase": row.last_purchase_date || "-",
        "Recommended Buy Qty": row.recommended_buy_qty,
    })), [rows]);

    const dateRangeStr = [fromDate, toDate].filter(Boolean).length > 0
        ? `From ${fromDate || "-"} to ${toDate || "-"}`
        : undefined;

    const handleApply = () => {
        if (!restaurantId) return;
        fetchData(restaurantId, true);
    };

    const handleOpenDetail = async (row: RawMaterialWiseReportRow) => {
        if (!restaurantId) return;
        setSelectedRow(row);
        setDetailLoading(true);
        try {
            const response = await getRawMaterialStatement(row.raw_material_id, restaurantId, {
                from_date: fromDate || undefined,
                to_date: toDate || undefined,
            });
            if (!response.success || !response.data) {
                throw new Error(response.error || "Failed to fetch material statement");
            }
            setDetailStatement(response.data);
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to fetch material statement",
                variant: "destructive",
            });
            setDetailStatement(null);
        } finally {
            setDetailLoading(false);
        }
    };

    const handleExportExcel = () => {
        if (exportRows.length === 0) return;
        setIsExporting(true);
        try {
            const ws = XLSX.utils.json_to_sheet(exportRows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Raw Materials");
            XLSX.writeFile(wb, `raw-material-wise-report-${new Date().toISOString().slice(0, 10)}.xlsx`);
            toast({ title: "Exported", description: "Excel report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportCSV = () => {
        if (exportRows.length === 0) return;
        setIsExporting(true);
        try {
            exportTableToCSV(REPORT_HEADERS, exportRows, `raw-material-wise-report-${new Date().toISOString().slice(0, 10)}.csv`);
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
                "Raw Material Wise Report",
                REPORT_HEADERS,
                exportRows,
                `raw-material-wise-report-${new Date().toISOString().slice(0, 10)}.pdf`,
                {
                    dateRange: dateRangeStr,
                    summary: [
                        { label: "Materials", value: String(summary.materials) },
                        { label: "Purchase count", value: String(summary.purchaseCount) },
                        { label: "Purchase value", value: formatCurrency(summary.purchaseValue) },
                        { label: "Consumed qty", value: formatQuantity(summary.consumedQty) },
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
                        <div>
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-emerald-100">
                                    <ScrollText className="w-5 h-5 text-emerald-700" />
                                </div>
                                <div>
                                    <h1
                                        className="text-3xl font-bold text-slate-900 tracking-tight"
                                        style={{ fontFamily: "'Cormorant Garamond', serif" }}
                                    >
                                        Raw Material <span className="text-red-600">Wise Report</span>
                                    </h1>
                                    <p className="text-sm text-slate-500 font-medium mt-1">
                                        Purchase frequency, vendor detail, consumption and reorder view for each material.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Button size="sm" variant="ghost" onClick={() => restaurantId && fetchData(restaurantId, true)} disabled={isFetching} className="h-8 px-3 text-xs">
                            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`} />
                            {isFetching ? "Refreshing..." : "Refresh"}
                        </Button>
                        <span><span className="font-semibold text-slate-900">{summary.materials}</span> materials</span>
                    </div>
                </div>
            </div>

            <Card className="border shadow-sm bg-white">
                <CardContent className="p-4 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">From</Label>
                            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9" />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">To</Label>
                            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9" />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Material</Label>
                            <SearchableSelect
                                value={materialId}
                                onValueChange={setMaterialId}
                                options={[
                                    { value: "all", label: "All Materials", keywords: "all materials" },
                                    ...materials.map((material) => ({
                                        value: material.id,
                                        label: material.name,
                                        keywords: `${material.name} ${material.code || ""} ${material.inventory_units?.name || ""}`,
                                    })),
                                ]}
                                placeholder="All Materials"
                                searchPlaceholder="Search raw materials..."
                                emptyMessage="No material found."
                                triggerClassName="h-9"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Search</Label>
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Name, supplier or assignee"
                                className="h-9"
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
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Materials</p><p className="text-2xl font-semibold text-slate-900 mt-1">{summary.materials}</p></CardContent></Card>
                <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Purchased Qty</p><p className="text-2xl font-semibold text-slate-900 mt-1">{formatQuantity(summary.purchasedQty)}</p></CardContent></Card>
                <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Consumed Qty</p><p className="text-2xl font-semibold text-slate-900 mt-1">{formatQuantity(summary.consumedQty)}</p></CardContent></Card>
                <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Purchase Value</p><p className="text-2xl font-semibold text-slate-900 mt-1">{formatCurrency(summary.purchaseValue)}</p><p className="text-xs text-rose-500 mt-1">{summary.lowStock} low stock</p></CardContent></Card>
            </div>

            <Card className="border shadow-sm bg-white overflow-hidden">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader className="bg-slate-50 sticky top-0 z-10">
                            <TableRow className="hover:bg-slate-50">
                                <TableHead className="min-w-[200px]">Material</TableHead>
                                <TableHead>Unit</TableHead>
                                <TableHead className="text-right">Purchases</TableHead>
                                <TableHead className="text-right">Purchased Qty</TableHead>
                                <TableHead className="text-right">Consumed Qty</TableHead>
                                <TableHead className="text-right">Current Stock</TableHead>
                                <TableHead className="text-right">Average Rate</TableHead>
                                <TableHead>Last Purchase</TableHead>
                                <TableHead className="text-right">Buy Qty</TableHead>
                                <TableHead className="text-right">Details</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isFetching && (
                                <TableRow>
                                    <TableCell colSpan={10} className="py-4 text-center text-slate-500">
                                        <span className="inline-flex items-center gap-2">
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            Refreshing report...
                                        </span>
                                    </TableCell>
                                </TableRow>
                            )}
                            {rows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={10} className="py-10 text-center text-slate-500">
                                        No raw material activity found for the selected filters.
                                    </TableCell>
                                </TableRow>
                            ) : rows.map((row) => (
                                <TableRow key={row.raw_material_id} className="align-top">
                                    <TableCell>
                                        <div className="space-y-1">
                                            <p className="font-semibold text-slate-900">{row.raw_material_name}</p>
                                            {row.raw_material_code && <p className="text-xs text-slate-500 uppercase tracking-wide">{row.raw_material_code}</p>}
                                            <div className="flex flex-wrap gap-1.5">
                                                {row.is_low_stock && <Badge variant="outline" className="border-rose-200 text-rose-600 bg-rose-50">Low Stock</Badge>}
                                                <Badge variant="secondary" className="bg-slate-100 text-slate-600 hover:bg-slate-100">
                                                    {row.supplier_count} supplier{row.supplier_count === 1 ? "" : "s"}
                                                </Badge>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>{row.unit_name || "-"}</TableCell>
                                    <TableCell className="text-right font-medium">{row.purchase_count}</TableCell>
                                    <TableCell className="text-right">{formatQuantity(row.total_purchased_qty)}</TableCell>
                                    <TableCell className="text-right">{formatQuantity(row.total_consumed_qty)}</TableCell>
                                    <TableCell className="text-right font-medium">{formatQuantity(row.current_stock)}</TableCell>
                                    <TableCell className="text-right">{formatCurrency(row.average_rate)}</TableCell>
                                    <TableCell>{row.last_purchase_date || "-"}</TableCell>
                                    <TableCell className="text-right font-medium text-rose-600">{formatQuantity(row.recommended_buy_qty)}</TableCell>
                                    <TableCell className="text-right">
                                        <Button variant="ghost" size="sm" onClick={() => handleOpenDetail(row)}>
                                            <Eye className="w-4 h-4 mr-1" />
                                            View
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </Card>

            <Dialog
                open={Boolean(selectedRow)}
                onOpenChange={(open) => {
                    if (!open) {
                        setSelectedRow(null);
                        setDetailStatement(null);
                    }
                }}
            >
                <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden">
                    <DialogHeader>
                        <DialogTitle>
                            {selectedRow?.raw_material_name || "Raw Material"} Running Statement
                        </DialogTitle>
                    </DialogHeader>
                    {selectedRow && (
                        <div className="space-y-4 overflow-y-auto pr-2 max-h-[78vh]">
                            {detailLoading && !detailStatement ? (
                                <div className="py-16 text-center text-slate-500">
                                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                                    Loading running statement...
                                </div>
                            ) : detailStatement ? (
                                <>
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                                        <Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Opening</p><p className="text-xl font-semibold text-slate-900 mt-1">{formatQuantity(detailStatement.summary.opening_balance)}</p></CardContent></Card>
                                        <Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Purchased</p><p className="text-xl font-semibold text-slate-900 mt-1">{formatQuantity(detailStatement.summary.purchased_qty)}</p></CardContent></Card>
                                        <Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Used</p><p className="text-xl font-semibold text-slate-900 mt-1">{formatQuantity(detailStatement.summary.consumed_qty)}</p></CardContent></Card>
                                        <Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Closing</p><p className="text-xl font-semibold text-slate-900 mt-1">{formatQuantity(detailStatement.summary.closing_balance)}</p></CardContent></Card>
                                        <Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Need To Buy</p><p className="text-xl font-semibold text-rose-600 mt-1">{formatQuantity(detailStatement.summary.recommended_buy_qty)}</p></CardContent></Card>
                                    </div>

                                    <div className="border rounded-lg overflow-hidden">
                                        <div className="px-4 py-3 border-b bg-slate-50/70">
                                            <p className="text-sm font-semibold text-slate-900">Running Stock Statement</p>
                                            <p className="text-xs text-slate-500">Example: buy 10 kg, assign 2 kg, balance becomes 8 kg, buy again, balance updates immediately.</p>
                                        </div>
                                        <div className="max-h-[460px] overflow-auto">
                                            <Table>
                                                <TableHeader className="bg-slate-50 sticky top-0 z-10">
                                                    <TableRow>
                                                        <TableHead>Date</TableHead>
                                                        <TableHead>Movement</TableHead>
                                                        <TableHead>Description</TableHead>
                                                        <TableHead className="text-right">In</TableHead>
                                                        <TableHead className="text-right">Out</TableHead>
                                                        <TableHead className="text-right">Balance</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {detailStatement.transactions.length === 0 ? (
                                                        <TableRow>
                                                            <TableCell colSpan={6} className="py-8 text-center text-slate-500">
                                                                No stock movement found for this period.
                                                            </TableCell>
                                                        </TableRow>
                                                    ) : detailStatement.transactions.map((transaction) => (
                                                        <TableRow key={transaction.id}>
                                                            <TableCell>{new Date(transaction.created_at).toLocaleString()}</TableCell>
                                                            <TableCell>
                                                                <Badge variant="outline" className="border-slate-200 text-slate-600">
                                                                    {transaction.source}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell>
                                                                <div className="space-y-1">
                                                                    <p className="font-medium text-slate-900">{transaction.description}</p>
                                                                    <p className="text-xs text-slate-500">
                                                                        {transaction.reference_number || "-"}
                                                                        {transaction.supplier_name ? ` | ${transaction.supplier_name}` : ""}
                                                                        {transaction.assigned_to_name ? ` | ${transaction.assigned_to_name}` : ""}
                                                                        {transaction.department_name ? ` | ${transaction.department_name}` : ""}
                                                                    </p>
                                                                </div>
                                                            </TableCell>
                                                            <TableCell className="text-right text-emerald-700 font-medium">{formatQuantity(transaction.credit_qty)}</TableCell>
                                                            <TableCell className="text-right text-rose-700 font-medium">{formatQuantity(transaction.debit_qty)}</TableCell>
                                                            <TableCell className="text-right font-semibold text-slate-900">{formatQuantity(transaction.balance_after)}</TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="py-10 text-center text-slate-500">
                                    Statement details are not available for this material.
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

const RawMaterialWiseReport = () => (
    <POSPermissionGuard module="pos_inventory_reports">
        <RawMaterialWiseReportContent />
    </POSPermissionGuard>
);

export default RawMaterialWiseReport;
