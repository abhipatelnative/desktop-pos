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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { useToast } from "@/hooks/use-toast";
import {
    getRawMaterialStatement,
    getRawMaterials,
    InventoryRawMaterial,
    RawMaterialStatementResponse,
} from "@/services/inventoryApi";
import { exportTableToCSV, exportTableToPDF } from "@/utils/inventoryReportExport";

const REPORT_HEADERS = ["Date", "Source", "Description", "In", "Out", "Balance", "Amount"];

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

const RunningStockStatementReportContent = () => {
    const navigate = useNavigate();
    const { toast } = useToast();

    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [materials, setMaterials] = useState<InventoryRawMaterial[]>([]);
    const [statement, setStatement] = useState<RawMaterialStatementResponse | null>(null);
    const [initialLoading, setInitialLoading] = useState(true);
    const [isFetching, setIsFetching] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [materialId, setMaterialId] = useState("all");
    const [fromDate, setFromDate] = useState(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    });
    const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));

    const loadMaterials = useCallback(
        async (restId: string) => {
            const response = await getRawMaterials(restId);
            if (response.success && response.data) {
                setMaterials(response.data);
                return;
            }
            throw new Error(response.error || "Failed to fetch raw materials");
        },
        []
    );

    const fetchStatement = useCallback(
        async (restId: string, selectedMaterialId: string, keepPageVisible: boolean) => {
            if (selectedMaterialId === "all") {
                setStatement(null);
                setInitialLoading(false);
                setIsFetching(false);
                return;
            }

            try {
                if (keepPageVisible) setIsFetching(true);
                else setInitialLoading(true);

                const response = await getRawMaterialStatement(selectedMaterialId, restId, {
                    from_date: fromDate || undefined,
                    to_date: toDate || undefined,
                });

                if (!response.success || !response.data) {
                    throw new Error(response.error || "Failed to fetch running stock statement");
                }

                setStatement(response.data);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch running stock statement",
                    variant: "destructive",
                });
                setStatement(null);
            } finally {
                setInitialLoading(false);
                setIsFetching(false);
            }
        },
        [toast, fromDate, toDate]
    );

    useEffect(() => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (!storedRestaurant) return;

        const parsed = JSON.parse(storedRestaurant);
        setRestaurantId(parsed.id);

        (async () => {
            try {
                setInitialLoading(true);
                await loadMaterials(parsed.id);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to load report setup",
                    variant: "destructive",
                });
            } finally {
                setInitialLoading(false);
            }
        })();
    }, [loadMaterials, toast]);

    const exportRows = useMemo(
        () => (statement?.transactions || []).map((transaction) => ({
            Date: new Date(transaction.created_at).toLocaleString(),
            Source: transaction.source,
            Description: transaction.description,
            In: transaction.credit_qty,
            Out: transaction.debit_qty,
            Balance: transaction.balance_after,
            Amount: transaction.amount ?? "-",
        })),
        [statement]
    );

    const handleApply = () => {
        if (!restaurantId) return;
        fetchStatement(restaurantId, materialId, true);
    };

    const handleExportExcel = () => {
        if (exportRows.length === 0 || !statement) return;
        setIsExporting(true);
        try {
            const ws = XLSX.utils.json_to_sheet(exportRows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Running Statement");
            XLSX.writeFile(wb, `running-stock-statement-${statement.material.name}-${new Date().toISOString().slice(0, 10)}.xlsx`);
            toast({ title: "Exported", description: "Excel report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportCSV = () => {
        if (exportRows.length === 0 || !statement) return;
        setIsExporting(true);
        try {
            exportTableToCSV(REPORT_HEADERS, exportRows, `running-stock-statement-${statement.material.name}-${new Date().toISOString().slice(0, 10)}.csv`);
            toast({ title: "Exported", description: "CSV report downloaded" });
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportPDF = () => {
        if (exportRows.length === 0 || !statement) return;
        setIsExporting(true);
        try {
            exportTableToPDF(
                `Running Stock Statement - ${statement.material.name}`,
                REPORT_HEADERS,
                exportRows,
                `running-stock-statement-${statement.material.name}-${new Date().toISOString().slice(0, 10)}.pdf`,
                {
                    dateRange: `From ${fromDate || "-"} to ${toDate || "-"}`,
                    summary: [
                        { label: "Opening", value: formatQuantity(statement.summary.opening_balance) },
                        { label: "Purchased", value: formatQuantity(statement.summary.purchased_qty) },
                        { label: "Used", value: formatQuantity(statement.summary.consumed_qty) },
                        { label: "Closing", value: formatQuantity(statement.summary.closing_balance) },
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
                                <div className="p-2 rounded-lg bg-indigo-100">
                                    <ScrollText className="w-5 h-5 text-indigo-700" />
                                </div>
                                <div>
                                    <h1
                                        className="text-3xl font-bold text-slate-900 tracking-tight"
                                        style={{ fontFamily: "'Cormorant Garamond', serif" }}
                                    >
                                        Running Stock <span className="text-red-600">Statement</span>
                                    </h1>
                                    <p className="text-sm text-slate-500 font-medium mt-1">
                                        Full stock movement ledger for one material with running balance after every buy and assignment.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Button size="sm" variant="ghost" onClick={() => restaurantId && fetchStatement(restaurantId, materialId, true)} disabled={isFetching || materialId === "all"} className="h-8 px-3 text-xs">
                            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`} />
                            {isFetching ? "Refreshing..." : "Refresh"}
                        </Button>
                        {statement && <span><span className="font-semibold text-slate-900">{statement.transactions.length}</span> ledger rows</span>}
                    </div>
                </div>
            </div>

            <Card className="border shadow-sm bg-white">
                <CardContent className="p-4 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                        <div className="space-y-1 xl:col-span-2">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Raw Material</Label>
                            <SearchableSelect
                                value={materialId}
                                onValueChange={setMaterialId}
                                options={[
                                    { value: "all", label: "Select Material", keywords: "select material" },
                                    ...materials.map((material) => ({
                                        value: material.id,
                                        label: material.name,
                                        keywords: `${material.name} ${material.code || ""} ${material.inventory_units?.name || ""}`,
                                    })),
                                ]}
                                placeholder="Select Material"
                                searchPlaceholder="Search raw materials..."
                                emptyMessage="No material found."
                                triggerClassName="h-9"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">From</Label>
                            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9" />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">To</Label>
                            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9" />
                        </div>
                        <div className="flex items-end gap-2">
                            <Button variant="outline" className="h-9 w-full" onClick={handleApply} disabled={isFetching || materialId === "all"}>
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

            {!statement ? (
                <Card className="border-dashed border-2 border-slate-200 bg-white">
                    <CardContent className="py-16 text-center space-y-3">
                        <p className="text-lg font-semibold text-slate-700">Select a raw material to view the running statement.</p>
                        <p className="text-sm text-slate-500">You will see each buy, each assignment/consumption, and the balance after every movement.</p>
                    </CardContent>
                </Card>
            ) : (
                <>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                        <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Opening</p><p className="text-2xl font-semibold text-slate-900 mt-1">{formatQuantity(statement.summary.opening_balance)}</p></CardContent></Card>
                        <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Purchased</p><p className="text-2xl font-semibold text-slate-900 mt-1">{formatQuantity(statement.summary.purchased_qty)}</p></CardContent></Card>
                        <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Used</p><p className="text-2xl font-semibold text-slate-900 mt-1">{formatQuantity(statement.summary.consumed_qty)}</p></CardContent></Card>
                        <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Closing</p><p className="text-2xl font-semibold text-slate-900 mt-1">{formatQuantity(statement.summary.closing_balance)}</p></CardContent></Card>
                        <Card className="border shadow-sm bg-white"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500 font-medium">Need To Buy</p><p className="text-2xl font-semibold text-rose-600 mt-1">{formatQuantity(statement.summary.recommended_buy_qty)}</p><div className="mt-2"><Badge variant="outline" className="border-slate-200 text-slate-500">{statement.material.name}</Badge></div></CardContent></Card>
                    </div>

                    <Card className="border shadow-sm bg-white overflow-hidden">
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-slate-50 sticky top-0 z-10">
                                    <TableRow className="hover:bg-slate-50">
                                        <TableHead>Date</TableHead>
                                        <TableHead>Source</TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead className="text-right">In</TableHead>
                                        <TableHead className="text-right">Out</TableHead>
                                        <TableHead className="text-right">Balance</TableHead>
                                        <TableHead className="text-right">Amount</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {isFetching && (
                                        <TableRow>
                                            <TableCell colSpan={7} className="py-4 text-center text-slate-500">
                                                <span className="inline-flex items-center gap-2">
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                    Refreshing statement...
                                                </span>
                                            </TableCell>
                                        </TableRow>
                                    )}
                                    {statement.transactions.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                                                No stock movement found for this period.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        statement.transactions.map((transaction) => (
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
                                                <TableCell className="text-right">{transaction.amount != null ? formatCurrency(transaction.amount) : "-"}</TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </Card>
                </>
            )}
        </div>
    );
};

const RunningStockStatementReport = () => (
    <POSPermissionGuard module="pos_inventory_reports">
        <RunningStockStatementReportContent />
    </POSPermissionGuard>
);

export default RunningStockStatementReport;
