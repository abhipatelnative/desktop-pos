import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Package, Loader2, Download, ArrowLeft, ChevronDown, RefreshCw, FileSpreadsheet, FileText, File } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { getCurrentStockReport, StockItem } from "@/services/inventoryApi";
import { exportTableToCSV, exportTableToPDF } from "@/utils/inventoryReportExport";
import * as XLSX from "xlsx";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const CURRENT_STOCK_HEADERS = ["Raw Material", "Unit", "Current Stock", "Min Stock", "Reorder Level", "Low Stock"];

const CurrentStockReportContent = () => {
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
                const response = await getCurrentStockReport(restId);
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
        "Low Stock": d.is_low_stock ? "Yes" : "No",
    }));

    const handleExportExcel = () => {
        if (data.length === 0) return;
        setIsExporting(true);
        try {
            const ws = XLSX.utils.json_to_sheet(exportRows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Current Stock");
            XLSX.writeFile(wb, `current-stock-report-${new Date().toISOString().split("T")[0]}.xlsx`);
            toast({ title: "Exported", description: "Excel report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportCSV = () => {
        if (data.length === 0) return;
        setIsExporting(true);
        try {
            exportTableToCSV(CURRENT_STOCK_HEADERS, exportRows, `current-stock-report-${new Date().toISOString().split("T")[0]}.csv`);
            toast({ title: "Exported", description: "CSV report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportPDF = () => {
        if (data.length === 0) return;
        setIsExporting(true);
        try {
            const lowCount = data.filter((d) => d.is_low_stock).length;
            exportTableToPDF(
                "Current Stock Report",
                CURRENT_STOCK_HEADERS,
                exportRows,
                `current-stock-report-${new Date().toISOString().split("T")[0]}.pdf`,
                { summary: [{ label: "Total items", value: String(data.length) }, { label: "Low stock items", value: String(lowCount) }] }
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
                                    <Package className="w-6 h-6 text-red-600" />
                                </div>
                                Current Stock <span className="text-red-600">Report</span>
                            </h1>
                            <p className="text-slate-500 font-medium">Current stock levels for all raw materials</p>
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
                            <TableHead className="text-right">Current Stock</TableHead>
                            <TableHead className="text-right">Min Stock</TableHead>
                            <TableHead>Status</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={5} className="text-center py-8 text-slate-500">
                                    No raw materials
                                </TableCell>
                            </TableRow>
                        ) : (
                            data.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell className="font-medium">{item.name}</TableCell>
                                    <TableCell>{item.inventory_units?.name || "—"}</TableCell>
                                    <TableCell className="text-right">{item.current_stock}</TableCell>
                                    <TableCell className="text-right">{item.min_stock}</TableCell>
                                    <TableCell>
                                        {item.is_low_stock ? (
                                            <Badge variant="destructive">Low</Badge>
                                        ) : (
                                            <Badge variant="outline" className="bg-green-50 text-green-700">
                                                OK
                                            </Badge>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </Card>
        </div>
    );
};

const CurrentStockReport = () => (
    <POSPermissionGuard module="pos_inventory_reports">
        <CurrentStockReportContent />
    </POSPermissionGuard>
);

export default CurrentStockReport;
