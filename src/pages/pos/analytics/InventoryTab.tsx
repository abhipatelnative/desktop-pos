import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
    getCurrentStockReport,
    getLowStockReport,
    getPurchaseReport,
    getRawMaterialWiseReport,
    getStockAssignmentReport,
    InventoryPurchase,
    RawMaterialWiseReportRow,
    StockAssignmentEntry,
    StockItem,
} from "@/services/inventoryApi";
import { motion } from "framer-motion";
import {
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    Boxes,
    CircleDollarSign,
    Factory,
    PackagePlus,
    ShoppingBasket,
    TrendingDown,
    Warehouse,
} from "lucide-react";

interface InventoryTabProps {
    restaurantId?: string;
    startDate: string;
    endDate: string;
}

interface InventoryAnalyticsData {
    stockItems: StockItem[];
    lowStockItems: StockItem[];
    purchases: InventoryPurchase[];
    materials: RawMaterialWiseReportRow[];
    assignments: StockAssignmentEntry[];
}

const itemVariant = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: "easeOut" as const } },
};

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

const groupDepartmentUsage = (assignments: StockAssignmentEntry[]) =>
    Object.values(
        assignments.reduce<Record<string, { department: string; quantity: number; count: number }>>((acc, entry) => {
            const department = entry.department_name || entry.assigned_to_name || "Manual usage";
            if (!acc[department]) {
                acc[department] = { department, quantity: 0, count: 0 };
            }
            acc[department].quantity += Number(entry.quantity || 0);
            acc[department].count += 1;
            return acc;
        }, {})
    ).sort((a, b) => b.quantity - a.quantity);

const InventorySkeleton: React.FC = () => (
    <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-[116px] rounded-xl" />
            ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-[340px] rounded-xl" />
            ))}
        </div>
    </div>
);

const InventoryTab: React.FC<InventoryTabProps> = ({ restaurantId, startDate, endDate }) => {
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<InventoryAnalyticsData | null>(null);

    const fetchInventoryAnalytics = useCallback(async () => {
        if (!restaurantId) {
            setData(null);
            setLoading(false);
            return;
        }

        setLoading(true);
        try {
            const [stockRes, lowStockRes, purchaseRes, materialRes, assignmentRes] = await Promise.all([
                getCurrentStockReport(restaurantId),
                getLowStockReport(restaurantId),
                getPurchaseReport(restaurantId, { from_date: startDate, to_date: endDate }),
                getRawMaterialWiseReport(restaurantId, { from_date: startDate, to_date: endDate }),
                getStockAssignmentReport(restaurantId, { from_date: startDate, to_date: endDate, limit: 1000 }),
            ]);

            const errors = [
                stockRes.error,
                lowStockRes.error,
                purchaseRes.error,
                materialRes.error,
                assignmentRes.error,
            ].filter(Boolean);

            if (errors.length > 0) {
                throw new Error(errors[0]);
            }

            setData({
                stockItems: stockRes.data || [],
                lowStockItems: lowStockRes.data || [],
                purchases: purchaseRes.data || [],
                materials: materialRes.data || [],
                assignments: assignmentRes.data || [],
            });
        } catch (error: unknown) {
            setData(null);
            toast({
                title: "Inventory analytics error",
                description: error instanceof Error ? error.message : "Failed to load inventory analytics",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    }, [endDate, restaurantId, startDate, toast]);

    useEffect(() => {
        fetchInventoryAnalytics();
    }, [fetchInventoryAnalytics]);

    const summary = useMemo(() => {
        if (!data) {
            return null;
        }

        const totalOnHandQty = data.stockItems.reduce((sum, item) => sum + Number(item.current_stock || 0), 0);
        const totalPurchaseValue = data.purchases.reduce((sum, purchase) => sum + Number(purchase.total_amount || 0), 0);
        const totalPurchasedQty = data.materials.reduce((sum, item) => sum + Number(item.total_purchased_qty || 0), 0);
        const totalConsumedQty = data.materials.reduce((sum, item) => sum + Number(item.total_consumed_qty || 0), 0);
        const totalRecommendedBuyQty = data.materials.reduce((sum, item) => sum + Number(item.recommended_buy_qty || 0), 0);
        const activeSuppliers = new Set(
            data.purchases
                .map((purchase) => purchase.inventory_suppliers?.name || purchase.supplier_id)
                .filter(Boolean)
        ).size;

        return {
            totalSkus: data.stockItems.length,
            totalOnHandQty,
            lowStockCount: data.lowStockItems.length,
            purchaseOrders: data.purchases.length,
            totalPurchaseValue,
            totalPurchasedQty,
            totalConsumedQty,
            totalRecommendedBuyQty,
            activeSuppliers,
        };
    }, [data]);

    const topPurchasedMaterials = useMemo(() => {
        return [...(data?.materials || [])]
            .sort((a, b) => Number(b.total_purchase_value || 0) - Number(a.total_purchase_value || 0))
            .slice(0, 6);
    }, [data]);

    const mostConsumedMaterials = useMemo(() => {
        return [...(data?.materials || [])]
            .sort((a, b) => Number(b.total_consumed_qty || 0) - Number(a.total_consumed_qty || 0))
            .slice(0, 6);
    }, [data]);

    const departmentUsage = useMemo(() => {
        return groupDepartmentUsage(data?.assignments || []).slice(0, 6);
    }, [data]);

    const recentPurchases = useMemo(() => {
        return [...(data?.purchases || [])]
            .sort((a, b) => new Date(b.purchase_date).getTime() - new Date(a.purchase_date).getTime())
            .slice(0, 6);
    }, [data]);

    const lowStockWatchlist = useMemo(() => {
        return [...(data?.lowStockItems || [])]
            .sort((a, b) => {
                const aGap = Number(a.reorder_level || 0) - Number(a.current_stock || 0);
                const bGap = Number(b.reorder_level || 0) - Number(b.current_stock || 0);
                return bGap - aGap;
            })
            .slice(0, 6);
    }, [data]);

    if (loading) {
        return <InventorySkeleton />;
    }

    if (!data || !summary) {
        return (
            <div className="flex flex-col items-center justify-center py-24 text-slate-400">
                <Warehouse className="w-12 h-12 mb-3 opacity-30" />
                <p className="text-sm font-medium">No inventory analytics available</p>
                <p className="text-xs mt-1">Inventory data will appear here once stock activity starts.</p>
            </div>
        );
    }

    const kpiCards = [
        {
            title: "Active Materials",
            value: summary.totalSkus.toString(),
            sub: `${formatQty(summary.totalOnHandQty)} total units on hand`,
            icon: Boxes,
            iconBg: "bg-blue-100 text-blue-700",
            gradient: "from-blue-500 to-cyan-600",
        },
        {
            title: "Low Stock",
            value: summary.lowStockCount.toString(),
            sub: `${formatQty(summary.totalRecommendedBuyQty)} units suggested to buy`,
            icon: AlertTriangle,
            iconBg: "bg-amber-100 text-amber-700",
            gradient: "from-amber-500 to-orange-600",
        },
        {
            title: "Purchase Orders",
            value: summary.purchaseOrders.toString(),
            sub: `${summary.activeSuppliers} suppliers used in selected range`,
            icon: PackagePlus,
            iconBg: "bg-emerald-100 text-emerald-700",
            gradient: "from-emerald-500 to-green-600",
        },
        {
            title: "Purchase Value",
            value: formatCurrency(summary.totalPurchaseValue),
            sub: `${formatQty(summary.totalPurchasedQty)} units bought`,
            icon: CircleDollarSign,
            iconBg: "bg-violet-100 text-violet-700",
            gradient: "from-violet-500 to-purple-600",
        },
        {
            title: "Consumed / Assigned",
            value: formatQty(summary.totalConsumedQty),
            sub: "units issued to production or departments",
            icon: TrendingDown,
            iconBg: "bg-rose-100 text-rose-700",
            gradient: "from-rose-500 to-pink-600",
        },
        {
            title: "Net Stock Change",
            value: formatQty(summary.totalPurchasedQty - summary.totalConsumedQty),
            sub: "purchased minus consumed in this range",
            icon: Factory,
            iconBg: "bg-slate-100 text-slate-700",
            gradient: "from-slate-500 to-slate-700",
        },
    ];

    return (
        <div className="space-y-6">
            <motion.div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4"
                variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
                initial="hidden"
                animate="visible"
            >
                {kpiCards.map((card) => (
                    <motion.div key={card.title} variants={itemVariant}>
                        <Card className="relative overflow-hidden border-0 shadow-md hover:shadow-lg transition-all duration-300 group h-full">
                            <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient} opacity-[0.04] group-hover:opacity-[0.08] transition-opacity`} />
                            <CardContent className="p-4 relative">
                                <div className="flex items-start justify-between mb-3">
                                    <div className={`p-2 rounded-lg ${card.iconBg}`}>
                                        <card.icon className="w-4 h-4" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-slate-900 tracking-tight">{card.value}</p>
                                <p className="text-xs font-medium text-slate-500 mt-0.5">{card.title}</p>
                                <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{card.sub}</p>
                            </CardContent>
                        </Card>
                    </motion.div>
                ))}
            </motion.div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between gap-2">
                                <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                    <ArrowUpRight className="w-4 h-4 mr-2 text-emerald-600" />
                                    Top Purchased Materials
                                </CardTitle>
                                <Badge variant="secondary" className="text-xs">{topPurchasedMaterials.length} items</Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {topPurchasedMaterials.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No purchases in this range</p>
                            ) : (
                                <div className="space-y-3">
                                    {topPurchasedMaterials.map((item, index) => (
                                        <div key={item.raw_material_id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 px-3 py-3">
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-slate-800 truncate">{index + 1}. {item.raw_material_name}</p>
                                                <p className="text-xs text-slate-500 mt-1">
                                                    Bought {formatQty(item.total_purchased_qty)} {item.unit_name || "units"} in {item.purchase_count} orders
                                                </p>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <p className="text-sm font-semibold text-slate-900">{formatCurrency(item.total_purchase_value)}</p>
                                                <p className="text-[11px] text-slate-400">Avg {formatCurrency(item.average_rate || 0)}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between gap-2">
                                <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                    <ArrowDownRight className="w-4 h-4 mr-2 text-rose-600" />
                                    Most Consumed Materials
                                </CardTitle>
                                <Badge variant="outline" className="text-xs text-slate-500">{mostConsumedMaterials.length} items</Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {mostConsumedMaterials.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No stock consumption in this range</p>
                            ) : (
                                <div className="space-y-3">
                                    {mostConsumedMaterials.map((item, index) => (
                                        <div key={item.raw_material_id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 px-3 py-3">
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-slate-800 truncate">{index + 1}. {item.raw_material_name}</p>
                                                <p className="text-xs text-slate-500 mt-1">
                                                    Current stock {formatQty(item.current_stock)} {item.unit_name || "units"}
                                                </p>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <p className="text-sm font-semibold text-slate-900">{formatQty(item.total_consumed_qty)}</p>
                                                <p className="text-[11px] text-slate-400">used / assigned</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between gap-2">
                                <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                    <ShoppingBasket className="w-4 h-4 mr-2 text-blue-600" />
                                    Department Usage
                                </CardTitle>
                                <Badge variant="outline" className="text-xs text-slate-500">{departmentUsage.length} groups</Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {departmentUsage.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No department assignments found</p>
                            ) : (
                                <div className="space-y-3">
                                    {departmentUsage.map((item) => (
                                        <div key={item.department} className="rounded-xl border border-slate-100 px-3 py-3">
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-slate-800 truncate">{item.department}</p>
                                                    <p className="text-xs text-slate-500 mt-1">{item.count} stock issue entries</p>
                                                </div>
                                                <p className="text-sm font-semibold text-slate-900 shrink-0">{formatQty(item.quantity)}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between gap-2">
                                <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                    <AlertTriangle className="w-4 h-4 mr-2 text-amber-600" />
                                    Low Stock Watchlist
                                </CardTitle>
                                <Badge variant={lowStockWatchlist.length > 0 ? "destructive" : "secondary"} className="text-xs">
                                    {lowStockWatchlist.length} critical
                                </Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {lowStockWatchlist.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No low stock materials right now</p>
                            ) : (
                                <div className="space-y-3">
                                    {lowStockWatchlist.map((item) => (
                                        <div key={item.id} className="rounded-xl border border-amber-100 bg-amber-50/40 px-3 py-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-slate-800 truncate">{item.name}</p>
                                                    <p className="text-xs text-slate-500 mt-1">
                                                        Min {formatQty(item.min_stock)} | Reorder {formatQty(item.reorder_level)}
                                                    </p>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <p className="text-sm font-semibold text-amber-700">{formatQty(item.current_stock)}</p>
                                                    <p className="text-[11px] text-slate-400">current</p>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between gap-2">
                                <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                    <PackagePlus className="w-4 h-4 mr-2 text-indigo-600" />
                                    Recent Purchase Orders
                                </CardTitle>
                                <Badge variant="secondary" className="text-xs">{recentPurchases.length} recent</Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {recentPurchases.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No purchase orders in this range</p>
                            ) : (
                                <div className="space-y-3">
                                    {recentPurchases.map((purchase) => (
                                        <div key={purchase.id} className="rounded-xl border border-slate-100 px-3 py-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-slate-800 truncate">
                                                        {purchase.purchase_number || "Purchase order"}
                                                    </p>
                                                    <p className="text-xs text-slate-500 mt-1">
                                                        {purchase.inventory_suppliers?.name || "Unknown supplier"} | {purchase.purchase_date}
                                                    </p>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <p className="text-sm font-semibold text-slate-900">{formatCurrency(purchase.total_amount || 0)}</p>
                                                    <p className="text-[11px] text-slate-400">{purchase.status || "POSTED"}</p>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>
            </div>
        </div>
    );
};

export default InventoryTab;
