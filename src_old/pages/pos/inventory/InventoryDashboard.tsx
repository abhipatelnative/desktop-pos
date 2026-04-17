import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format, startOfMonth, subDays } from "date-fns";
import {
    AlertTriangle,
    ArrowRight,
    CalendarDays,
    CircleDollarSign,
    LayoutDashboard,
    Loader2,
    Package,
    PackagePlus,
    RefreshCw,
    Share2,
    ShoppingCart,
    Store,
    TrendingDown,
    TrendingUp,
    Warehouse,
} from "lucide-react";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
    getInventoryDashboard,
    InventoryDashboardAlertRow,
    InventoryDashboardCostDriver,
    InventoryDashboardPriceTrendRow,
    InventoryDashboardResponse,
    InventoryDashboardTask,
} from "@/services/inventoryApi";

const PIE_COLORS = ["#60a5fa", "#38bdf8", "#2dd4bf", "#4ade80", "#facc15", "#fb7185", "#f97316", "#a78bfa", "#94a3b8", "#c084fc"];

type RangePreset = "today" | "last7" | "last30" | "month" | "custom";

const formatCurrency = (value: number) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format(value || 0);

const formatQty = (value: number) =>
    new Intl.NumberFormat("en-IN", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(value || 0);

const formatPercent = (value: number) => `${Number(value || 0).toFixed(1)}%`;
const toYmd = (date: Date) => format(date, "yyyy-MM-dd");

function getPresetRange(preset: RangePreset) {
    const now = new Date();
    switch (preset) {
        case "today":
            return { from: toYmd(now), to: toYmd(now) };
        case "last7":
            return { from: toYmd(subDays(now, 6)), to: toYmd(now) };
        case "last30":
            return { from: toYmd(subDays(now, 29)), to: toYmd(now) };
        case "month":
            return { from: toYmd(startOfMonth(now)), to: toYmd(now) };
        default:
            return { from: toYmd(subDays(now, 6)), to: toYmd(now) };
    }
}

const DashboardSkeleton = () => (
    <div className="space-y-5 p-4 sm:p-6">
        <Skeleton className="h-24 rounded-3xl" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Skeleton className="h-60 rounded-3xl xl:col-span-7" />
            <Skeleton className="h-60 rounded-3xl xl:col-span-5" />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Skeleton className="h-[360px] rounded-3xl xl:col-span-8" />
            <Skeleton className="h-[360px] rounded-3xl xl:col-span-4" />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Skeleton className="h-[390px] rounded-3xl xl:col-span-7" />
            <Skeleton className="h-[390px] rounded-3xl xl:col-span-5" />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Skeleton className="h-[300px] rounded-3xl xl:col-span-8" />
            <Skeleton className="h-[300px] rounded-3xl xl:col-span-4" />
        </div>
    </div>
);

const SectionHeading: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
    <div className="space-y-1">
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-500">{subtitle}</p>
    </div>
);

const SectionShell: React.FC<{
    title: string;
    subtitle: string;
    children: React.ReactNode;
    action?: React.ReactNode;
}> = ({ title, subtitle, children, action }) => (
    <section className="rounded-[28px] border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <SectionHeading title={title} subtitle={subtitle} />
            {action}
        </div>
        <div className="p-5">{children}</div>
    </section>
);

const StatCard: React.FC<{
    title: string;
    value: string;
    caption: string;
    icon: React.ElementType;
    tone?: "default" | "warning" | "success" | "danger";
    className?: string;
}> = ({ title, value, caption, icon: Icon, tone = "default", className = "" }) => {
    const toneMap = {
        default: "bg-slate-100 text-slate-700",
        warning: "bg-amber-100 text-amber-700",
        success: "bg-emerald-100 text-emerald-700",
        danger: "bg-rose-100 text-rose-700",
    };

    return (
        <Card className={`border-slate-200/80 bg-white shadow-sm ${className}`}>
            <CardContent className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <p className="text-xs uppercase tracking-wide text-slate-500 font-medium">{title}</p>
                        <p className="text-2xl font-semibold text-slate-900 mt-2">{value}</p>
                        <p className="text-xs text-slate-500 mt-2">{caption}</p>
                    </div>
                    <div className={`p-2 rounded-xl ${toneMap[tone]}`}>
                        <Icon className="w-5 h-5" />
                    </div>
                </div>
            </CardContent>
        </Card>
    );
};

const EmptyState: React.FC<{
    icon: React.ElementType;
    title: string;
    description?: string;
    className?: string;
}> = ({ icon: Icon, title, description, className = "" }) => (
    <div className={`flex items-center justify-center text-center text-slate-400 ${className}`}>
        <div>
            <Icon className="mx-auto mb-3 h-10 w-10 opacity-30" />
            <p className="text-sm font-medium text-slate-500">{title}</p>
            {description ? <p className="mt-1 text-xs text-slate-400">{description}</p> : null}
        </div>
    </div>
);

const QuickLinkTile: React.FC<{
    label: string;
    hint: string;
    path: string;
    icon: React.ElementType;
    onClick: (path: string) => void;
}> = ({ label, hint, path, icon: Icon, onClick }) => (
    <button
        type="button"
        onClick={() => onClick(path)}
        className="flex w-full items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-left transition hover:border-slate-300 hover:bg-slate-100"
    >
        <span className="flex min-w-0 items-center gap-3">
            <span className="rounded-xl bg-white p-2 text-slate-600 shadow-sm">
                <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900">{label}</span>
                <span className="block truncate text-xs text-slate-500">{hint}</span>
            </span>
        </span>
        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
    </button>
);

const MarginOverviewCard: React.FC<{
    benchmark: number;
    estimated: number;
    gap: number;
    netSales: number;
    estimatedCogs: number;
}> = ({ benchmark, estimated, gap, netSales, estimatedCogs }) => {
    const benchmarkPos = Math.max(0, Math.min(100, benchmark));
    const estimatedPos = Math.max(0, Math.min(100, estimated));
    const start = Math.min(benchmarkPos, estimatedPos);
    const width = Math.abs(benchmarkPos - estimatedPos);

    return (
        <Card className="border-slate-200/80 bg-white shadow-sm">
            <CardContent className="space-y-5 p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Margin Position</p>
                        <p className="text-3xl font-semibold text-slate-900">{formatPercent(estimated)}</p>
                        <p className="text-sm text-slate-500">
                            Against benchmark {formatPercent(benchmark)} on {formatCurrency(netSales)} of net sales.
                        </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3 lg:w-[260px]">
                        <div className="rounded-2xl bg-emerald-50 px-4 py-3">
                            <p className="text-[11px] uppercase tracking-wide text-emerald-700">Benchmark</p>
                            <p className="mt-1 text-xl font-semibold text-emerald-800">{formatPercent(benchmark)}</p>
                        </div>
                        <div className={`rounded-2xl px-4 py-3 ${gap >= 0 ? "bg-emerald-50" : "bg-rose-50"}`}>
                            <p className={`text-[11px] uppercase tracking-wide ${gap >= 0 ? "text-emerald-700" : "text-rose-700"}`}>Gap</p>
                            <p className={`mt-1 text-xl font-semibold ${gap >= 0 ? "text-emerald-800" : "text-rose-800"}`}>{formatPercent(gap)}</p>
                        </div>
                    </div>
                </div>

                <div className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-4">
                    <div className="mb-3 flex items-center justify-between text-[11px] font-medium uppercase tracking-wide text-slate-500">
                        <span>Margin Scale</span>
                        <span>Estimated vs benchmark</span>
                    </div>
                    <div className="relative h-3 rounded-full bg-slate-200">
                        <div className="absolute inset-y-0 left-0 w-full rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500" />
                        <div className="absolute inset-y-0 rounded-full bg-slate-900/10" style={{ left: `${start}%`, width: `${width}%` }} />
                        <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-emerald-500 shadow" style={{ left: `${benchmarkPos}%` }} />
                        <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-slate-900 shadow" style={{ left: `${estimatedPos}%` }} />
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                        <span>0%</span>
                        <div className="flex items-center gap-4">
                            <span className="flex items-center gap-2">
                                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                                Benchmark
                            </span>
                            <span className="flex items-center gap-2">
                                <span className="h-2.5 w-2.5 rounded-full bg-slate-900" />
                                Current
                            </span>
                        </div>
                        <span>100%</span>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                        <p className="text-[11px] uppercase tracking-wide text-slate-500">Estimated COGS</p>
                        <p className="mt-1 text-lg font-semibold text-slate-900">{formatCurrency(estimatedCogs)}</p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                        <p className="text-[11px] uppercase tracking-wide text-slate-500">Margin Direction</p>
                        <p className={`mt-1 text-lg font-semibold ${gap >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                            {gap >= 0 ? "Above benchmark" : "Below benchmark"}
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
};

const SeverityBadge: React.FC<{ severity: "critical" | "warning" | "info" }> = ({ severity }) => {
    if (severity === "critical") return <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100">Critical</Badge>;
    if (severity === "warning") return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Warning</Badge>;
    return <Badge className="bg-sky-100 text-sky-700 hover:bg-sky-100">Info</Badge>;
};

const InventoryDashboardContent = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [restaurantName, setRestaurantName] = useState("");
    const [dashboardData, setDashboardData] = useState<InventoryDashboardResponse | null>(null);
    const [initialLoading, setInitialLoading] = useState(true);
    const [isFetching, setIsFetching] = useState(false);
    const [preset, setPreset] = useState<RangePreset>("last7");
    const defaultRange = getPresetRange("last7");
    const [fromDate, setFromDate] = useState(defaultRange.from);
    const [toDate, setToDate] = useState(defaultRange.to);
    const [supplierId, setSupplierId] = useState("all");
    const [rawMaterialId, setRawMaterialId] = useState("all");

    const fetchDashboard = useCallback(async (restId: string, preserve = false) => {
        if (preserve) setIsFetching(true);
        else setInitialLoading(true);

        try {
            const response = await getInventoryDashboard(restId, {
                from_date: fromDate,
                to_date: toDate,
                supplier_id: supplierId,
                raw_material_id: rawMaterialId,
            });

            if (!response.success || !response.data) {
                throw new Error(response.error || "Failed to load inventory dashboard");
            }

            setDashboardData(response.data);
        } catch (error: unknown) {
            toast({
                title: "Inventory dashboard error",
                description: error instanceof Error ? error.message : "Failed to load dashboard",
                variant: "destructive",
            });
        } finally {
            setInitialLoading(false);
            setIsFetching(false);
        }
    }, [fromDate, rawMaterialId, supplierId, toast, toDate]);

    useEffect(() => {
        try {
            const stored = localStorage.getItem("pos_current_restaurant");
            if (!stored) {
                setRestaurantId(null);
                setRestaurantName("");
                setInitialLoading(false);
                return;
            }

            const parsed = JSON.parse(stored);
            const id = parsed?.id || null;
            setRestaurantId(id);
            setRestaurantName(parsed?.name || "Restaurant");

            if (!id) {
                setInitialLoading(false);
                return;
            }

            fetchDashboard(id);
        } catch {
            setRestaurantId(null);
            setRestaurantName("");
            setInitialLoading(false);
        }
    }, [fetchDashboard]);

    const handlePresetChange = (nextPreset: RangePreset) => {
        setPreset(nextPreset);
        if (nextPreset === "custom") return;
        const range = getPresetRange(nextPreset);
        setFromDate(range.from);
        setToDate(range.to);
    };

    const handleApply = () => {
        if (!restaurantId) return;
        fetchDashboard(restaurantId, true);
    };

    const lowStockChartData = useMemo(() => dashboardData?.current_inventory.top_raw_materials.map((item, index) => ({ ...item, color: PIE_COLORS[index % PIE_COLORS.length] })) || [], [dashboardData]);
    const supplierChartData = useMemo(() => dashboardData?.purchase_insights.supplier_spend.map((item) => ({ name: item.supplier_name, amount: item.total_amount })) || [], [dashboardData]);
    const costDriverChartData = useMemo(() => dashboardData?.cogs_breakdown.top_cost_drivers.map((item) => ({ name: item.raw_material_name, value: item.consumed_value })) || [], [dashboardData]);

    if (initialLoading && !dashboardData) return <DashboardSkeleton />;
    if (!restaurantId) {
        return (
            <div className="relative p-6 mx-auto min-h-[90vh] flex flex-col items-center justify-center">
                <div className="space-y-1 text-center mb-6">
                    <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center justify-center gap-3" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
                        <div className="p-2 bg-red-100 rounded-lg">
                            <LayoutDashboard className="w-6 h-6 text-red-600" />
                        </div>
                        Inventory <span className="text-red-600">Dashboard</span>
                    </h1>
                    <p className="text-slate-500 font-medium">Select a restaurant to load inventory analytics.</p>
                </div>
                <Card className="max-w-md w-full">
                    <CardContent className="pt-6 flex flex-col items-center gap-4">
                        <Store className="h-12 w-12 text-slate-400" />
                        <p className="text-slate-600 font-medium">No restaurant selected</p>
                        <p className="text-sm text-slate-500 text-center">Select a restaurant from the POS sidebar or header to view inventory data.</p>
                        <Button variant="outline" onClick={() => navigate("/pos")}>Go to POS</Button>
                    </CardContent>
                </Card>
            </div>
        );
    }

    if (!dashboardData) {
        return (
            <div className="p-6">
                <Card className="border shadow-sm bg-white">
                    <CardContent className="p-8 text-center text-slate-500">Inventory dashboard data is not available right now.</CardContent>
                </Card>
            </div>
        );
    }

    const { margin_insights, current_inventory, cogs_breakdown, purchase_insights, pending_tasks, lookups } = dashboardData;

    return (
        <div className="min-h-full bg-slate-50/50">
            <div className="sticky top-0 z-20 border-b border-slate-200/70 bg-slate-50/95 backdrop-blur-xl">
                <div className="p-2 sm:p-4">
                    <div className="rounded-xl border bg-white px-3 py-2.5 shadow-sm">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="rounded-xl bg-red-50 p-2">
                                    <LayoutDashboard className="h-4.5 w-4.5 text-red-600" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h1 className="text-[18px] font-semibold tracking-tight text-slate-900">Inventory Dashboard</h1>
                                        <Badge variant="outline" className="h-6 rounded-full bg-white px-2 text-[11px] font-medium">
                                            {restaurantName || "Restaurant"}
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-slate-500">Stock position, buying behaviour, COGS, and action items in one view.</p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                                <Badge variant="outline" className="h-6 rounded-full bg-white px-2 text-[11px]">{fromDate} to {toDate}</Badge>
                                <Badge variant="outline" className="h-6 rounded-full bg-white px-2 text-[11px]">{current_inventory.total_materials} materials</Badge>
                                <Badge variant="outline" className="h-6 rounded-full bg-white px-2 text-[11px]">{purchase_insights.purchase_order_count} purchases</Badge>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => restaurantId && fetchDashboard(restaurantId, true)}
                                    disabled={isFetching}
                                    className="h-7 px-2 text-xs text-slate-500"
                                >
                                    <RefreshCw className={`mr-1 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
                                    {isFetching ? "Refreshing..." : "Refresh"}
                                </Button>
                            </div>
                        </div>

                        <div className="mt-3 flex flex-col gap-2 border-t pt-3 xl:flex-row xl:items-start xl:gap-3">
                            <div className="flex flex-col gap-1 xl:min-w-fit">
                                <Label className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Range</Label>
                                <div className="flex flex-wrap gap-1.5 xl:flex-nowrap">
                                    {[
                                        { value: "today", label: "Today" },
                                        { value: "last7", label: "Last 7 Days" },
                                        { value: "last30", label: "Last 30 Days" },
                                        { value: "month", label: "This Month" },
                                    ].map((option) => (
                                        <Button
                                            key={option.value}
                                            size="sm"
                                            variant={preset === option.value ? "default" : "outline"}
                                            onClick={() => handlePresetChange(option.value as RangePreset)}
                                            className="h-8 px-3 text-xs"
                                        >
                                            {option.label}
                                        </Button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex flex-col gap-2 xl:flex-1 xl:flex-row xl:flex-nowrap xl:items-start">
                                <div className="flex flex-col gap-1 xl:w-[150px] xl:min-w-[150px]">
                                    <Label className="text-[10px] font-medium uppercase tracking-wide text-slate-500">From</Label>
                                    <Input type="date" value={fromDate} onChange={(e) => { setPreset("custom"); setFromDate(e.target.value); }} className="h-8 text-xs" />
                                </div>
                                <div className="flex flex-col gap-1 xl:w-[150px] xl:min-w-[150px]">
                                    <Label className="text-[10px] font-medium uppercase tracking-wide text-slate-500">To</Label>
                                    <Input type="date" value={toDate} onChange={(e) => { setPreset("custom"); setToDate(e.target.value); }} className="h-8 text-xs" />
                                </div>
                                <div className="flex flex-col gap-1 xl:min-w-[200px] xl:flex-1">
                                    <Label className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Supplier</Label>
                                    <SearchableSelect
                                        value={supplierId}
                                        onValueChange={setSupplierId}
                                        options={[
                                            { value: "all", label: "All Suppliers", keywords: "all" },
                                            ...lookups.suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name, keywords: `${supplier.name} ${supplier.code || ""}` })),
                                        ]}
                                        placeholder="All Suppliers"
                                        searchPlaceholder="Search suppliers..."
                                        emptyMessage="No supplier found."
                                        triggerClassName="h-8 text-xs"
                                    />
                                </div>
                                <div className="flex flex-col gap-1 xl:min-w-[200px] xl:flex-1">
                                    <Label className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Raw Material</Label>
                                    <SearchableSelect
                                        value={rawMaterialId}
                                        onValueChange={setRawMaterialId}
                                        options={[
                                            { value: "all", label: "All Materials", keywords: "all" },
                                            ...lookups.raw_materials.map((material) => ({ value: material.id, label: material.unit_name ? `${material.name} (${material.unit_name})` : material.name, keywords: `${material.name} ${material.code || ""} ${material.unit_name || ""}` })),
                                        ]}
                                        placeholder="All Materials"
                                        searchPlaceholder="Search materials..."
                                        emptyMessage="No material found."
                                        triggerClassName="h-8 text-xs"
                                    />
                                </div>
                                <div className="flex flex-col gap-1 xl:w-[120px] xl:min-w-[120px]">
                                    <Label className="text-[10px] font-medium uppercase tracking-wide text-transparent select-none">Apply</Label>
                                    <Button className="h-8 w-full bg-slate-900 text-xs hover:bg-slate-800" onClick={handleApply} disabled={isFetching}>
                                        {isFetching ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <CalendarDays className="mr-2 h-3.5 w-3.5" />}
                                        Apply
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="relative space-y-5 p-2 sm:p-4">
                {isFetching && (
                    <div className="absolute inset-0 z-10 flex items-start justify-center bg-slate-50/40 backdrop-blur-[1px] pointer-events-none">
                        <div className="mt-4 rounded-full border bg-white px-4 py-2 text-sm text-slate-600 shadow">
                            <Loader2 className="inline w-4 h-4 mr-2 animate-spin" />
                            Refreshing dashboard...
                        </div>
                    </div>
                )}

                <SectionShell
                    title="Quick Actions"
                    subtitle="Fast navigation is kept separate so the dashboard reads as grouped analytics first, actions second."
                >
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
                        {[
                            { label: "Stock Purchase", hint: "Create or edit purchase bills", path: "/pos/inventory/purchase", icon: ShoppingCart },
                            { label: "Raw Materials", hint: "Open master and stock positions", path: "/pos/inventory/raw-materials", icon: Package },
                            { label: "Add Stock", hint: "Post manual stock additions", path: "/pos/inventory/stock/add", icon: PackagePlus },
                            { label: "Assign Stock", hint: "Transfer stock to departments", path: "/pos/inventory/stock/assign", icon: Share2 },
                            { label: "Inventory Reports", hint: "Open statements and report pages", path: "/pos/inventory/reports", icon: LayoutDashboard },
                        ].map((link) => (
                            <QuickLinkTile key={link.path} label={link.label} hint={link.hint} path={link.path} icon={link.icon} onClick={(path) => navigate(path)} />
                        ))}
                    </div>
                </SectionShell>

                {/* <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                    <div className="xl:col-span-7">
                        <SectionShell
                            title="Margin Insights"
                            subtitle="This block compares current estimated gross margin against the benchmark. The black marker is your current margin and the green marker is the benchmark."
                        >
                            <MarginOverviewCard
                                benchmark={margin_insights.industry_benchmark_pct}
                                estimated={margin_insights.estimated_margin_pct}
                                gap={margin_insights.margin_gap_pct}
                                netSales={margin_insights.net_sales}
                                estimatedCogs={margin_insights.estimated_cogs}
                            />
                        </SectionShell>
                    </div>
                    <div className="xl:col-span-5">
                        <SectionShell title="Margin Snapshot" subtitle="Compact KPI view for the selected range.">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <StatCard
                                    title="Margin Gap"
                                    value={formatPercent(margin_insights.margin_gap_pct)}
                                    caption={`${formatCurrency(margin_insights.net_sales)} net sales in the selected range`}
                                    icon={TrendingUp}
                                    tone={margin_insights.margin_gap_pct >= 0 ? "success" : "danger"}
                                />
                                <StatCard
                                    title="Estimated Margin"
                                    value={formatPercent(margin_insights.estimated_margin_pct)}
                                    caption={`${formatCurrency(margin_insights.estimated_cogs)} estimated COGS`}
                                    icon={CircleDollarSign}
                                    tone="default"
                                />
                                <StatCard
                                    title="Costed Sales"
                                    value={String(margin_insights.costed_sales_count)}
                                    caption="Sales lines backed by recipe or cost data"
                                    icon={Package}
                                    tone="success"
                                />
                                <StatCard
                                    title="Uncosted Sales"
                                    value={String(margin_insights.uncosted_sales_count)}
                                    caption="Needs recipe coverage or better material costing"
                                    icon={AlertTriangle}
                                    tone={margin_insights.uncosted_sales_count > 0 ? "warning" : "default"}
                                />
                            </div>
                        </SectionShell>
                    </div>
                </div> */}

                <SectionShell
                    title="Current Inventory"
                    subtitle="Grouped view of stock value, low-stock risk, and most consumed materials instead of disconnected widgets."
                >
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                        <div className="space-y-4 xl:col-span-4">
                            <StatCard title="Worth of Stocks" value={formatCurrency(current_inventory.stock_worth)} caption="Current on-hand valuation using weighted purchase rate" icon={Warehouse} tone="success" />
                            <StatCard title="Below Par Level" value={String(current_inventory.below_par_level_count)} caption="Materials at or below reorder level" icon={AlertTriangle} tone="warning" />
                            <StatCard title="Below Min Level" value={String(current_inventory.below_min_level_count)} caption="Materials already at or below minimum stock" icon={TrendingDown} tone="danger" />
                        </div>

                        <Card className="border-slate-200/80 bg-white shadow-sm xl:col-span-4">
                            <CardHeader className="pb-2">
                                <div className="flex items-center justify-between gap-3">
                                    <CardTitle className="text-base text-slate-900">Low Stock Alert</CardTitle>
                                    <Button variant="ghost" size="sm" onClick={() => navigate("/pos/inventory/raw-materials")}>Open materials</Button>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {current_inventory.low_stock_alerts.length === 0 ? (
                                    <EmptyState icon={AlertTriangle} title="No low stock alert right now" description="Everything is above minimum stock." className="min-h-[260px]" />
                                ) : (
                                    current_inventory.low_stock_alerts.map((item: InventoryDashboardAlertRow) => (
                                        <div key={item.raw_material_id} className="rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <p className="truncate text-sm font-semibold text-slate-900">{item.raw_material_name}</p>
                                                        <SeverityBadge severity={item.severity} />
                                                    </div>
                                                    <p className="mt-1 text-xs text-slate-500">Current {formatQty(item.current_stock)} {item.unit_name || "units"} | Reorder {formatQty(item.reorder_level)}</p>
                                                    <p className="mt-1 text-xs text-slate-400">Suggested buy {formatQty(item.recommended_buy_qty)} {item.unit_name || "units"}</p>
                                                </div>
                                                <Button variant="outline" size="sm" className="shrink-0" onClick={() => navigate("/pos/inventory/raw-materials")}>View</Button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200/80 bg-white shadow-sm xl:col-span-4">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base text-slate-900">Top Raw Materials</CardTitle>
                            </CardHeader>
                            <CardContent>
                                {lowStockChartData.length === 0 ? (
                                    <EmptyState icon={Package} title="No consumption data found" description="This chart fills once materials start moving." className="min-h-[300px]" />
                                ) : (
                                    <>
                                        <ResponsiveContainer width="100%" height={250}>
                                            <PieChart>
                                                <Pie data={lowStockChartData} dataKey="consumed_value" nameKey="raw_material_name" innerRadius={44} outerRadius={86} paddingAngle={2}>
                                                    {lowStockChartData.map((entry, index) => (
                                                        <Cell key={entry.raw_material_id} fill={entry.color || PIE_COLORS[index % PIE_COLORS.length]} />
                                                    ))}
                                                </Pie>
                                                <Tooltip formatter={(value: number) => formatCurrency(value)} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                        <div className="mt-3 space-y-2">
                                            {lowStockChartData.slice(0, 5).map((item) => (
                                                <div key={item.raw_material_id} className="flex items-center justify-between text-xs">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                                                        <span className="truncate text-slate-600">{item.raw_material_name}</span>
                                                    </div>
                                                    <span className="font-semibold text-slate-900">{formatCurrency(item.consumed_value)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </SectionShell>

                {/* <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                    <div className="xl:col-span-7">
                        <SectionShell
                            title="COGS Breakdown"
                            subtitle="Top cost drivers are grouped with profitability context so the section reads as one analysis block."
                            action={cogs_breakdown.uncosted_items.length > 0 ? <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">{cogs_breakdown.uncosted_items.length} uncosted items</Badge> : undefined}
                        >
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                    <StatCard title="Estimated COGS" value={formatCurrency(cogs_breakdown.total_cogs)} caption={`${margin_insights.costed_sales_count} costed sales lines in this range`} icon={CircleDollarSign} tone="default" />
                                    <Card className="border-emerald-100 bg-emerald-50/50 shadow-sm">
                                        <CardContent className="p-4">
                                            <p className="text-xs uppercase tracking-wide text-slate-500">Highest Profit Item</p>
                                            <p className="mt-3 text-2xl font-semibold text-emerald-700">{cogs_breakdown.highest_margin_item?.item_name || "-"}</p>
                                            <p className="mt-2 text-sm text-slate-600">
                                                {cogs_breakdown.highest_margin_item
                                                    ? `${formatCurrency(cogs_breakdown.highest_margin_item.estimated_profit || 0)} profit | ${formatPercent(cogs_breakdown.highest_margin_item.margin_pct || 0)} margin`
                                                    : "No costed sales available."}
                                            </p>
                                        </CardContent>
                                    </Card>
                                    <Card className="border-rose-100 bg-rose-50/50 shadow-sm">
                                        <CardContent className="p-4">
                                            <p className="text-xs uppercase tracking-wide text-slate-500">Lowest Profit Item</p>
                                            <p className="mt-3 text-2xl font-semibold text-rose-700">{cogs_breakdown.lowest_margin_item?.item_name || "-"}</p>
                                            <p className="mt-2 text-sm text-slate-600">
                                                {cogs_breakdown.lowest_margin_item
                                                    ? `${formatCurrency(cogs_breakdown.lowest_margin_item.estimated_profit || 0)} profit | ${formatPercent(cogs_breakdown.lowest_margin_item.margin_pct || 0)} margin`
                                                    : "No costed sales available."}
                                            </p>
                                        </CardContent>
                                    </Card>
                                </div>

                                <Card className="border-slate-200/80 bg-slate-50 shadow-none">
                                    <CardContent className="p-4">
                                        {costDriverChartData.length === 0 ? (
                                            <EmptyState icon={CircleDollarSign} title="COGS is not available yet" description="Recipes or material cost coverage are missing for this period." className="min-h-[260px]" />
                                        ) : (
                                            <>
                                                <ResponsiveContainer width="100%" height={300}>
                                                    <BarChart data={costDriverChartData} layout="vertical" margin={{ top: 8, right: 18, left: 18, bottom: 8 }}>
                                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                                        <XAxis type="number" tickFormatter={(value) => `${Math.round(Number(value) / 1000)}k`} />
                                                        <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
                                                        <Tooltip formatter={(value: number) => formatCurrency(value)} />
                                                        <Bar dataKey="value" fill="#93c5fd" radius={[0, 10, 10, 0]} />
                                                    </BarChart>
                                                </ResponsiveContainer>
                                                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                                                    {cogs_breakdown.top_cost_drivers.slice(0, 4).map((driver: InventoryDashboardCostDriver) => (
                                                        <div key={driver.raw_material_id} className="rounded-2xl border border-slate-200 bg-white px-3 py-3">
                                                            <div className="flex items-center justify-between gap-3">
                                                                <div className="min-w-0">
                                                                    <p className="truncate text-sm font-semibold text-slate-900">{driver.raw_material_name}</p>
                                                                    <p className="mt-1 text-xs text-slate-500">{formatQty(driver.consumed_qty)} {driver.unit_name || "units"} | {formatPercent(driver.share_pct)} share</p>
                                                                </div>
                                                                <span className="text-sm font-semibold text-slate-900">{formatCurrency(driver.consumed_value)}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </CardContent>
                                </Card>
                            </div>
                        </SectionShell>
                    </div>
                    <div className="space-y-5 xl:col-span-5">
                        <SectionShell
                            title="Purchase Insights"
                            subtitle="Supplier concentration and recent purchase activity are grouped together like the reference dashboard."
                        >
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <StatCard title="Purchases" value={formatCurrency(purchase_insights.purchase_value)} caption={`${purchase_insights.purchase_order_count} purchase orders in selected range`} icon={ShoppingCart} tone="success" />
                                    <StatCard title="Supplier Coverage" value={String(purchase_insights.supplier_spend.length)} caption="Suppliers contributing to current spend" icon={PackagePlus} tone="default" />
                                </div>

                                <Card className="border-slate-200/80 bg-slate-50 shadow-none">
                                    <CardHeader className="pb-1">
                                        <CardTitle className="text-base text-slate-900">Top Suppliers</CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        {supplierChartData.length === 0 ? (
                                            <EmptyState icon={ShoppingCart} title="No supplier spend in this range" className="min-h-[220px]" />
                                        ) : (
                                            <>
                                                <ResponsiveContainer width="100%" height={220}>
                                                    <BarChart data={supplierChartData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                                        <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={56} />
                                                        <YAxis tickFormatter={(value) => `${Math.round(Number(value) / 1000)}k`} tick={{ fontSize: 11 }} />
                                                        <Tooltip formatter={(value: number) => formatCurrency(value)} />
                                                        <Bar dataKey="amount" fill="#60a5fa" radius={[8, 8, 0, 0]} />
                                                    </BarChart>
                                                </ResponsiveContainer>
                                                <div className="mt-2 space-y-2">
                                                    {purchase_insights.supplier_spend.map((supplier) => (
                                                        <div key={supplier.supplier_id || supplier.supplier_name} className="flex items-center justify-between text-xs">
                                                            <span className="text-slate-600">{supplier.supplier_name}</span>
                                                            <span className="font-semibold text-slate-900">{formatCurrency(supplier.total_amount)}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </CardContent>
                                </Card>

                                <Card className="border-slate-200/80 bg-slate-50 shadow-none">
                                    <CardHeader className="pb-2 flex flex-row items-center justify-between">
                                        <CardTitle className="text-base text-slate-900">Recent Purchases</CardTitle>
                                        <Button variant="ghost" size="sm" onClick={() => navigate("/pos/inventory/purchase")}>View all</Button>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        {purchase_insights.recent_purchases.length === 0 ? (
                                            <p className="text-sm text-slate-500">No purchases available for the selected filters.</p>
                                        ) : (
                                            purchase_insights.recent_purchases.map((purchase) => (
                                                <div key={purchase.id} className="rounded-2xl border border-slate-200 bg-white px-3 py-3">
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-semibold text-slate-900">{purchase.purchase_number}</p>
                                                            <p className="mt-1 text-xs text-slate-500">{purchase.supplier_name} | {purchase.purchase_date}</p>
                                                        </div>
                                                        <div className="text-right shrink-0">
                                                            <p className="text-sm font-semibold text-slate-900">{formatCurrency(purchase.total_amount)}</p>
                                                            <p className="text-[11px] text-slate-400">{purchase.status}</p>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </CardContent>
                                </Card>
                            </div>
                        </SectionShell>
                    </div>
                </div> */}

                <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                    <div className="xl:col-span-8">
                        <SectionShell title="Purchase Price Trend" subtitle="Matrix view of the last five purchase rates per raw material.">
                            {purchase_insights.price_trend.length === 0 ? (
                                <EmptyState icon={ShoppingCart} title="No price trend data found" description="The rate matrix appears after purchase history is available." className="min-h-[250px]" />
                            ) : (
                                <div className="space-y-3 overflow-x-auto">
                                    {purchase_insights.price_trend.map((row: InventoryDashboardPriceTrendRow) => (
                                        <div key={row.raw_material_id} className="grid min-w-[760px] grid-cols-[180px_repeat(5,minmax(90px,1fr))] items-center gap-2">
                                            <div>
                                                <p className="truncate text-sm font-semibold text-slate-900">{row.raw_material_name}</p>
                                                <p className="text-xs text-slate-500">Latest {formatCurrency(row.latest_rate)} | {formatPercent(row.change_pct)}</p>
                                            </div>
                                            {Array.from({ length: 5 }).map((_, idx) => {
                                                const rate = row.rates[idx];
                                                return (
                                                    <div key={`${row.raw_material_id}-${idx}`} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-center">
                                                        {rate ? (
                                                            <>
                                                                <p className="text-sm font-semibold text-blue-700">{formatCurrency(rate.rate)}</p>
                                                                <p className="text-[10px] text-slate-500 mt-1">{rate.purchase_date}</p>
                                                            </>
                                                        ) : (
                                                            <p className="text-xs text-slate-300">No data</p>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </SectionShell>
                    </div>

                    {/* <div className="xl:col-span-4">
                        <SectionShell
                            title="Action Queue"
                            subtitle="Operational follow-ups generated from low stock, stale buying patterns, and missing recipe coverage."
                            action={
                                <div className="flex items-center gap-2 text-xs text-slate-500">
                                    <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100">{pending_tasks.critical_count} critical</Badge>
                                    <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">{pending_tasks.warning_count} warning</Badge>
                                </div>
                            }
                        >
                            <div className="space-y-3">
                                {pending_tasks.tasks.length === 0 ? (
                                    <EmptyState icon={Package} title="No pending inventory tasks" className="min-h-[220px]" />
                                ) : (
                                    pending_tasks.tasks.map((task: InventoryDashboardTask) => (
                                        <div key={task.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                            <div className="space-y-2">
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-semibold text-slate-900">{task.title}</p>
                                                    <SeverityBadge severity={task.severity} />
                                                </div>
                                                <p className="text-sm text-slate-500">{task.description}</p>
                                                <Button variant="outline" size="sm" onClick={() => navigate(task.cta_path)} className="mt-1">
                                                    {task.cta_label}
                                                    <ArrowRight className="w-4 h-4 ml-2" />
                                                </Button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </SectionShell>
                    </div> */}
                </div>
            </div>
        </div>
    );
};

const InventoryDashboard = () => (
    <POSPermissionGuard module="pos_inventory">
        <InventoryDashboardContent />
    </POSPermissionGuard>
);

export default InventoryDashboard;
