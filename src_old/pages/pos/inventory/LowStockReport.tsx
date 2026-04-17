import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Loader2, Download, ArrowLeft, ChevronDown, RefreshCw, FileSpreadsheet, FileText, File } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { getLowStockReport, StockItem } from "@/services/inventoryApi";
import { exportTableToCSV, exportTableToPDF } from "@/utils/inventoryReportExport";
import * as XLSX from "xlsx";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const LOW_STOCK_HEADERS = ["Raw Material", "Unit", "Current Stock", "Min Stock", "Reorder Level"];

const LowStockReportContent = () => {
    const navigate = useNavigate();
    const [data, setData] = useState<StockItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [isExporting, setIsExporting] = useState(false);
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    const fetchData = useCallback(
        async (restId: string) => {
            try {
                setLoading(true);
                const response = await getLowStockReport(restId);
                if (response.success && response.data) setData(response.data);
                else throw new Error(response.error);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch",
                    variant: "destructive",
                });
                setData([]);
            } finally {
                setLoading(false);
            }
        },
        [toast]
    );

    useEffect(() => {
        const stored = localStorage.getItem("pos_current_restaurant");
        if (stored) {
            const data = JSON.parse(stored);
            setRestaurantId(data.id);
            fetchData(data.id);
        }
    }, [fetchData]);

    const exportRows = data.map((d) => ({
        "Raw Material": d.name,
        Unit: d.inventory_units?.name || "",
        "Current Stock": d.current_stock,
        "Min Stock": d.min_stock,
        "Reorder Level": d.reorder_level,
    }));

    const handleExportExcel = () => {
        if (data.length === 0) return;
        setIsExporting(true);
        try {
            const ws = XLSX.utils.json_to_sheet(exportRows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Low Stock");
            XLSX.writeFile(wb, `low-stock-report-${new Date().toISOString().split("T")[0]}.xlsx`);
            toast({ title: "Exported", description: "Excel report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportCSV = () => {
        if (data.length === 0) return;
        setIsExporting(true);
        try {
            exportTableToCSV(LOW_STOCK_HEADERS, exportRows, `low-stock-report-${new Date().toISOString().split("T")[0]}.csv`);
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
                "Low Stock Report",
                LOW_STOCK_HEADERS,
                exportRows,
                `low-stock-report-${new Date().toISOString().split("T")[0]}.pdf`,
                { summary: [{ label: "Total items below minimum", value: String(data.length) }] }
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
                                <div className="p-2 bg-amber-100 rounded-lg">
                                    <AlertTriangle className="w-6 h-6 text-amber-600" />
                                </div>
                                Low Stock <span className="text-amber-600">Report</span>
                            </h1>
                            <p className="text-slate-500 font-medium">Items below minimum stock level</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => restaurantId && fetchData(restaurantId)}
                                disabled={loading}
                            >
                                <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                                Refresh
                            </Button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" disabled={isExporting || data.length === 0}>
                                        {isExporting ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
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
                </div>
            </div>

            <Card>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Raw Material</TableHead>
                            <TableHead>Unit</TableHead>
                            <TableHead className="text-right">Current</TableHead>
                            <TableHead className="text-right">Min Stock</TableHead>
                            <TableHead className="text-right">Reorder Level</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={5} className="text-center py-8 text-slate-500">
                                    No low stock items
                                </TableCell>
                            </TableRow>
                        ) : (
                            data.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell className="font-medium">{item.name}</TableCell>
                                    <TableCell>{item.inventory_units?.name || "—"}</TableCell>
                                    <TableCell className="text-right">{item.current_stock}</TableCell>
                                    <TableCell className="text-right">{item.min_stock}</TableCell>
                                    <TableCell className="text-right">{item.reorder_level}</TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </Card>
        </div>
    );
};

const LowStockReport = () => (
    <POSPermissionGuard module="pos_inventory_reports">
        <LowStockReportContent />
    </POSPermissionGuard>
);

export default LowStockReport;
