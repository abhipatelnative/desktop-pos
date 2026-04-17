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
    Share2,
    Users,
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
import { useToast } from "@/hooks/use-toast";
import {
    getRawMaterials,
    getStockAssignmentReport,
    InventoryRawMaterial,
    StockAssignmentEntry,
} from "@/services/inventoryApi";
import { getKitchenDepartments, KitchenDepartment } from "@/services/posApi";
import { exportTableToCSV, exportTableToPDF } from "@/utils/inventoryReportExport";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const HEADERS = ["Date", "Raw Material", "Qty", "Assigned To", "Department", "Assigned By", "Notes"];

const quantityFormatter = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

function formatQuantity(value: number): string {
    return quantityFormatter.format(Number(value || 0));
}

function formatAssignedBy(entry: StockAssignmentEntry): string {
    const u = entry.created_by_user;
    if (!u) return "-";
    if (u.first_name || u.last_name) return [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
    return u.email ?? "-";
}

const StockAssignmentReportContent = () => {
    const navigate = useNavigate();
    const { toast } = useToast();

    const [data, setData] = useState<StockAssignmentEntry[]>([]);
    const [materials, setMaterials] = useState<InventoryRawMaterial[]>([]);
    const [departments, setDepartments] = useState<KitchenDepartment[]>([]);
    const [initialLoading, setInitialLoading] = useState(true);
    const [isFetching, setIsFetching] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [materialId, setMaterialId] = useState("all");
    const [departmentId, setDepartmentId] = useState("all");
    const [assignedTo, setAssignedTo] = useState("");

    const buildFilters = () => ({
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        raw_material_id: materialId !== "all" ? materialId : undefined,
        department_id: departmentId !== "all" ? departmentId : undefined,
        assigned_to: assignedTo.trim() || undefined,
        limit: 2000,
    });

    const fetchData = useCallback(
        async (restId: string, keepPageVisible: boolean) => {
            try {
                if (keepPageVisible) setIsFetching(true);
                else setInitialLoading(true);

                const [reportRes, matRes, deptRes] = await Promise.all([
                    getStockAssignmentReport(restId, buildFilters()),
                    getRawMaterials(restId),
                    getKitchenDepartments(restId, { is_active: true }),
                ]);

                if (!reportRes.success) throw new Error(reportRes.error || "Failed to fetch stock assignment report");

                setData(reportRes.data || []);
                setMaterials(matRes.success && matRes.data ? matRes.data : []);
                setDepartments(deptRes.success && deptRes.data ? deptRes.data : []);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch stock assignment report",
                    variant: "destructive",
                });
                setData([]);
            } finally {
                setInitialLoading(false);
                setIsFetching(false);
            }
        },
        [toast, fromDate, toDate, materialId, departmentId, assignedTo]
    );

    useEffect(() => {
        const stored = localStorage.getItem("pos_current_restaurant");
        if (!stored) return;
        const parsed = JSON.parse(stored);
        setRestaurantId(parsed.id);
        fetchData(parsed.id, false);
    }, [fetchData]);

    const summary = useMemo(() => {
        const totalQuantity = data.reduce((sum, entry) => sum + Number(entry.quantity || 0), 0);
        const peopleCount = new Set(data.map((entry) => entry.assigned_to_name).filter(Boolean)).size;
        const departmentCount = new Set(data.map((entry) => entry.department_id).filter(Boolean)).size;
        const materialCount = new Set(data.map((entry) => entry.raw_material_id).filter(Boolean)).size;
        return {
            totalQuantity,
            records: data.length,
            peopleCount,
            departmentCount,
            materialCount,
        };
    }, [data]);

    const exportRows = useMemo(() => data.map((entry) => ({
        Date: new Date(entry.created_at).toLocaleString(),
        "Raw Material": entry.raw_material_name || "-",
        Qty: Number(entry.quantity || 0).toFixed(2),
        "Assigned To": entry.assigned_to_name || "-",
        Department: entry.department_name || "-",
        "Assigned By": formatAssignedBy(entry),
        Notes: entry.notes || "-",
    })), [data]);

    const dateRangeStr = [fromDate, toDate].filter(Boolean).length
        ? `From ${fromDate || "-"} to ${toDate || "-"}`
        : undefined;

    const handleApplyFilters = () => {
        if (!restaurantId) return;
        fetchData(restaurantId, true);
    };

    const handleExportExcel = () => {
        if (data.length === 0) return;
        setIsExporting(true);
        try {
            const ws = XLSX.utils.json_to_sheet(exportRows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Stock Assignments");
            XLSX.writeFile(wb, `stock-assignment-report-${new Date().toISOString().split("T")[0]}.xlsx`);
            toast({ title: "Exported", description: "Excel report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportCSV = () => {
        if (data.length === 0) return;
        setIsExporting(true);
        try {
            exportTableToCSV(HEADERS, exportRows, `stock-assignment-report-${new Date().toISOString().split("T")[0]}.csv`);
            toast({ title: "Exported", description: "CSV report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportPDF = () => {
        if (data.length === 0) return;
        setIsExporting(true);
        try {
            exportTableToPDF(
                "Stock Assignment Report",
                HEADERS,
                exportRows,
                `stock-assignment-report-${new Date().toISOString().split("T")[0]}.pdf`,
                {
                    dateRange: dateRangeStr,
                    summary: [
                        { label: "Total records", value: String(summary.records) },
                        { label: "Total quantity", value: formatQuantity(summary.totalQuantity) },
                        { label: "People", value: String(summary.peopleCount) },
                        { label: "Departments", value: String(summary.departmentCount) },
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
                                <div className="p-2 rounded-lg bg-rose-100">
                                    <Share2 className="w-5 h-5 text-rose-600" />
                                </div>
                                <div>
                                    <h1
                                        className="text-3xl font-bold text-slate-900 tracking-tight"
                                        style={{ fontFamily: "'Cormorant Garamond', serif" }}
                                    >
                                        Stock Assignment <span className="text-red-600">Report</span>
                                    </h1>
                                    <p className="text-sm text-slate-500 font-medium mt-1">
                                        Cleaner filter layout with fixed header while assignments refresh.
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
                        <span><span className="font-semibold text-slate-900">{summary.records}</span> records</span>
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
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Raw Material</Label>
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
                                searchPlaceholder="Search materials..."
                                emptyMessage="No material found."
                                triggerClassName="h-9"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Department</Label>
                            <SearchableSelect
                                value={departmentId}
                                onValueChange={setDepartmentId}
                                options={[
                                    { value: "all", label: "All Departments", keywords: "all departments" },
                                    ...departments.map((department) => ({
                                        value: department.id,
                                        label: department.name,
                                        keywords: `${department.name} ${department.code || ""}`,
                                    })),
                                ]}
                                placeholder="All Departments"
                                searchPlaceholder="Search departments..."
                                emptyMessage="No department found."
                                triggerClassName="h-9"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Assigned To</Label>
                            <Input value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="Type name" className="h-9" />
                        </div>
                        <div className="flex items-end gap-2">
                            <Button variant="outline" className="h-9 w-full" onClick={handleApplyFilters} disabled={isFetching}>
                                {isFetching ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Calendar className="w-4 h-4 mr-2" />}
                                Apply
                            </Button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="h-9" disabled={isExporting || data.length === 0}>
                                        {isExporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
                                        Export
                                        <ChevronDown className="w-4 h-4 ml-2" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={handleExportExcel} disabled={isExporting || data.length === 0}>
                                        <FileSpreadsheet className="w-4 h-4 mr-2" />
                                        Excel (.xlsx)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleExportCSV} disabled={isExporting || data.length === 0}>
                                        <File className="w-4 h-4 mr-2" />
                                        CSV (.csv)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleExportPDF} disabled={isExporting || data.length === 0}>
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
                <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Assigned Quantity</p><p className="text-2xl font-semibold text-slate-900 mt-1">{formatQuantity(summary.totalQuantity)}</p></CardContent></Card>
                <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Materials</p><p className="text-2xl font-semibold text-slate-900 mt-1">{summary.materialCount}</p></CardContent></Card>
                <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">People</p><p className="text-2xl font-semibold text-slate-900 mt-1">{summary.peopleCount}</p></CardContent></Card>
                <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Departments</p><p className="text-2xl font-semibold text-slate-900 mt-1">{summary.departmentCount}</p><div className="mt-2 flex items-center gap-1 text-xs text-slate-500"><Users className="w-3.5 h-3.5" />Manual name entry supported</div></CardContent></Card>
            </div>

            <Card className="border shadow-sm bg-white overflow-hidden">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader className="bg-slate-50 sticky top-0 z-10">
                            <TableRow className="hover:bg-slate-50">
                                <TableHead>Date</TableHead>
                                <TableHead>Raw Material</TableHead>
                                <TableHead className="text-right">Qty</TableHead>
                                <TableHead>Assigned To</TableHead>
                                <TableHead>Department</TableHead>
                                <TableHead>Assigned By</TableHead>
                                <TableHead>Notes</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isFetching && (
                                <TableRow>
                                    <TableCell colSpan={7} className="py-4 text-center text-slate-500">
                                        <span className="inline-flex items-center gap-2">
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            Refreshing report...
                                        </span>
                                    </TableCell>
                                </TableRow>
                            )}
                            {data.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                                        No assignments found for the selected filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                data.map((entry) => (
                                    <TableRow key={entry.id}>
                                        <TableCell>{new Date(entry.created_at).toLocaleString()}</TableCell>
                                        <TableCell>
                                            <div className="space-y-1">
                                                <p className="font-medium text-slate-900">{entry.raw_material_name || "-"}</p>
                                                {entry.raw_material_code && <p className="text-xs text-slate-500 uppercase tracking-wide">{entry.raw_material_code}</p>}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right font-medium">{formatQuantity(Number(entry.quantity || 0))}</TableCell>
                                        <TableCell>{entry.assigned_to_name || "-"}</TableCell>
                                        <TableCell>{entry.department_name || "-"}</TableCell>
                                        <TableCell>{formatAssignedBy(entry)}</TableCell>
                                        <TableCell>{entry.notes || "-"}</TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
                {data.length > 0 && (
                    <div className="flex flex-col gap-2 border-t bg-slate-50/50 px-4 py-3 text-sm text-slate-600 md:flex-row md:items-center md:justify-between">
                        <span>
                            Showing <span className="font-semibold text-slate-900">{summary.records}</span> assignment records
                        </span>
                        <span>
                            Total quantity <span className="font-semibold text-slate-900">{formatQuantity(summary.totalQuantity)}</span>
                        </span>
                    </div>
                )}
            </Card>
        </div>
    );
};

const StockAssignmentReport = () => (
    <POSPermissionGuard module="pos_inventory_reports">
        <StockAssignmentReportContent />
    </POSPermissionGuard>
);

export default StockAssignmentReport;
