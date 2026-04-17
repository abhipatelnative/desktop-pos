import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart3, Loader2, Download, ArrowLeft, Calendar, ChevronDown, RefreshCw, FileSpreadsheet, FileText, File } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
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
import { useToast } from "@/hooks/use-toast";
import { getStockSummaryReport, StockItem } from "@/services/inventoryApi";
import { exportTableToCSV, exportTableToPDF } from "@/utils/inventoryReportExport";
import * as XLSX from "xlsx";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const SUMMARY_HEADERS = ["Raw Material", "Unit", "Current Stock", "Min Stock", "Low Stock"];

interface Movement {
    id: string;
    raw_material_id: string;
    quantity: number;
    source: string;
    created_at: string;
    inventory_raw_materials?: { name: string; inventory_units?: { name: string } };
}

const StockSummaryReportContent = () => {
    const navigate = useNavigate();
    const [summary, setSummary] = useState<StockItem[]>([]);
    const [movements, setMovements] = useState<Movement[]>([]);
    const [loading, setLoading] = useState(true);
    const [isExporting, setIsExporting] = useState(false);
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    const fetchData = useCallback(
        async (restId: string) => {
            try {
                setLoading(true);
                const response = await getStockSummaryReport(restId, {
                    from_date: fromDate || undefined,
                    to_date: toDate || undefined,
                });
                if (response.success && response.data) {
                    setSummary(response.data.summary || []);
                    setMovements(response.data.movements || []);
                } else {
                    throw new Error(response.error);
                }
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch",
                    variant: "destructive",
                });
                setSummary([]);
                setMovements([]);
            } finally {
                setLoading(false);
            }
        },
        [toast, fromDate, toDate]
    );

    useEffect(() => {
        const stored = localStorage.getItem("pos_current_restaurant");
        if (stored) {
            const data = JSON.parse(stored);
            setRestaurantId(data.id);
            fetchData(data.id);
        }
    }, [fetchData]);

    const summaryExportRows = summary.map((s) => ({
        "Raw Material": s.name,
        Unit: s.inventory_units?.name || "",
        "Current Stock": s.current_stock,
        "Min Stock": s.min_stock,
        "Low Stock": s.is_low_stock ? "Yes" : "No",
    }));

    const handleExportExcel = () => {
        setIsExporting(true);
        try {
            const ws1 = XLSX.utils.json_to_sheet(summaryExportRows);
            const ws2 = XLSX.utils.json_to_sheet(
                movements.map((m) => ({
                    "Raw Material": m.inventory_raw_materials?.name || "",
                    Quantity: m.quantity,
                    Source: m.source,
                    Date: m.created_at,
                }))
            );
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws1, "Summary");
            XLSX.utils.book_append_sheet(wb, ws2, "Movements");
            XLSX.writeFile(wb, `stock-summary-${new Date().toISOString().split("T")[0]}.xlsx`);
            toast({ title: "Exported", description: "Excel report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportCSV = () => {
        setIsExporting(true);
        try {
            exportTableToCSV(SUMMARY_HEADERS, summaryExportRows, `stock-summary-${new Date().toISOString().split("T")[0]}.csv`);
            toast({ title: "Exported", description: "CSV report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const dateRangeStr = [fromDate, toDate].filter(Boolean).length ? `From ${fromDate || "—"} to ${toDate || "—"}` : undefined;
    const handleExportPDF = () => {
        setIsExporting(true);
        try {
            exportTableToPDF(
                "Stock Summary Report",
                SUMMARY_HEADERS,
                summaryExportRows,
                `stock-summary-${new Date().toISOString().split("T")[0]}.pdf`,
                {
                    dateRange: dateRangeStr,
                    summary: [
                        { label: "Total materials", value: String(summary.length) },
                        { label: "Movements in period", value: String(movements.length) },
                    ],
                }
            );
            toast({ title: "Exported", description: "PDF report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-[80vh]">
                <Loader2 className="w-12 h-12 animate-spin text-red-500" />
            </div>
        );
    }

    return (
        <div className="relative p-6 mx-auto space-y-8 min-h-[90vh]">
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" onClick={() => navigate("/pos/inventory/reports")} className="shrink-0">
                        <ArrowLeft className="w-5 h-5" />
                    </Button>
                    <div className="flex-1 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                        <div className="space-y-1">
                            <h1
                                className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3"
                                style={{ fontFamily: "'Cormorant Garamond', serif" }}
                            >
                                <div className="p-2 bg-red-100 rounded-lg">
                                    <BarChart3 className="w-6 h-6 text-red-600" />
                                </div>
                                Stock <span className="text-red-600">Summary</span>
                            </h1>
                            <p className="text-slate-500 font-medium">Stock levels and movement history</p>
                        </div>
                        <div className="flex flex-wrap items-end gap-2">
                            <div>
                                <Label className="text-xs">From</Label>
                                <Input
                                    type="date"
                                    value={fromDate}
                                    onChange={(e) => setFromDate(e.target.value)}
                                    className="h-9"
                                />
                            </div>
                            <div>
                                <Label className="text-xs">To</Label>
                                <Input
                                    type="date"
                                    value={toDate}
                                    onChange={(e) => setToDate(e.target.value)}
                                    className="h-9"
                                />
                            </div>
                            <Button variant="outline" onClick={() => restaurantId && fetchData(restaurantId)} disabled={loading}>
                                <Calendar className="w-4 h-4 mr-2" />
                                Apply
                            </Button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" disabled={isExporting}>
                                        {isExporting ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
                                        Export
                                        <ChevronDown className="w-4 h-4 ml-2" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={handleExportExcel} disabled={isExporting}>
                                        <FileSpreadsheet className="w-4 h-4 mr-2" />
                                        Excel (.xlsx)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleExportCSV} disabled={isExporting}>
                                        <File className="w-4 h-4 mr-2" />
                                        CSV (.csv)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleExportPDF} disabled={isExporting}>
                                        <FileText className="w-4 h-4 mr-2" />
                                        PDF (.pdf)
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </div>
            </div>

            <Card>
                <CardContent className="pt-6">
                    <h3 className="font-semibold mb-4">Current Stock Summary</h3>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Raw Material</TableHead>
                                <TableHead>Unit</TableHead>
                                <TableHead className="text-right">Current</TableHead>
                                <TableHead className="text-right">Min</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {summary.map((s) => (
                                <TableRow key={s.id}>
                                    <TableCell className="font-medium">{s.name}</TableCell>
                                    <TableCell>{s.inventory_units?.name || "—"}</TableCell>
                                    <TableCell className="text-right">{s.current_stock}</TableCell>
                                    <TableCell className="text-right">{s.min_stock}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Card>
                <CardContent className="pt-6">
                    <h3 className="font-semibold mb-4">Recent Movements</h3>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Raw Material</TableHead>
                                <TableHead>Quantity</TableHead>
                                <TableHead>Source</TableHead>
                                <TableHead>Date</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {movements.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center py-8 text-slate-500">
                                        No movements
                                    </TableCell>
                                </TableRow>
                            ) : (
                                movements.map((m) => (
                                    <TableRow key={m.id}>
                                        <TableCell>
                                            {m.inventory_raw_materials?.name || "—"}
                                        </TableCell>
                                        <TableCell
                                            className={
                                                m.quantity >= 0 ? "text-green-600" : "text-red-600"
                                            }
                                        >
                                            {m.quantity >= 0 ? "+" : ""}
                                            {m.quantity}
                                        </TableCell>
                                        <TableCell>{m.source}</TableCell>
                                        <TableCell>
                                            {new Date(m.created_at).toLocaleString()}
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
};

const StockSummaryReport = () => (
    <POSPermissionGuard module="pos_inventory_reports">
        <StockSummaryReportContent />
    </POSPermissionGuard>
);

export default StockSummaryReport;
