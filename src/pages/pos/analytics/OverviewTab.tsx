import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { motion } from "framer-motion";
import { AnalyticsSummary } from "@/services/posApi";
import {
    TrendingUp,
    TrendingDown,
    DollarSign,
    ShoppingCart,
    Target,
    Clock,
    Users,
    ArrowUpRight,
    ArrowDownRight,
    Minus,
    Utensils,
    CreditCard,
    ChefHat,
    LayoutGrid,
    Receipt,
} from "lucide-react";
import {
    PieChart,
    Pie,
    Cell,
    ResponsiveContainer,
    Tooltip,
} from "recharts";

interface OverviewTabProps {
    data: AnalyticsSummary;
}

const itemVariant = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" as const } },
};

const TrendBadge: React.FC<{ value: number }> = ({ value }) => {
    if (value === 0) return (
        <span className="flex items-center text-xs text-slate-400 font-medium">
            <Minus className="w-3 h-3 mr-0.5" /> 0%
        </span>
    );
    const positive = value > 0;
    return (
        <span className={`flex items-center text-xs font-semibold ${positive ? 'text-emerald-600' : 'text-red-500'}`}>
            {positive ? <ArrowUpRight className="w-3 h-3 mr-0.5" /> : <ArrowDownRight className="w-3 h-3 mr-0.5" />}
            {Math.abs(value)}%
        </span>
    );
};

const OverviewTab: React.FC<OverviewTabProps> = ({ data }) => {
    const { kpis, comparison, orderTypeBreakdown, kitchen, paymentMethods, cancellations } = data;

    // Fallback for new fields (backward compat until backend is restarted)
    const netRevenue = kpis.netRevenue ?? kpis.totalRevenue;
    const totalTax = kpis.totalTax ?? 0;
    const printedOrders = kpis.printedOrders ?? 0;

    // KPI cards configuration
    const kpiCards = [
        {
            title: "Net Revenue",
            value: `₹${netRevenue.toLocaleString()}`,
            sub: `Gross: ₹${kpis.totalRevenue.toLocaleString()} · Tax: ₹${totalTax.toLocaleString()}`,
            change: comparison.revenueChange,
            icon: DollarSign,
            gradient: "from-emerald-500 to-green-600",
            iconBg: "bg-emerald-100 text-emerald-700",
        },
        {
            title: "Total Bills",
            value: (kpis.totalBills ?? (kpis.totalOrders - (kpis.unbilledOrders ?? 0))).toString(),
            sub: `${kpis.billedOrders} settled${printedOrders ? ` · ${printedOrders} printed` : ''}${kpis.unbilledOrders ? ` · ${kpis.unbilledOrders} active` : ''}`,
            change: comparison.ordersChange,
            icon: ShoppingCart,
            gradient: "from-blue-500 to-indigo-600",
            iconBg: "bg-blue-100 text-blue-700",
        },
        {
            title: "Avg Order Value",
            value: `₹${kpis.avgOrderValue.toLocaleString()}`,
            sub: "per billed order",
            change: comparison.avgOrderChange,
            icon: Target,
            gradient: "from-purple-500 to-violet-600",
            iconBg: "bg-purple-100 text-purple-700",
        },
        {
            title: "Table Turnover",
            value: `${kpis.tableTurnover}x`,
            sub: "dine-in tables per day",
            icon: LayoutGrid,
            gradient: "from-amber-500 to-orange-600",
            iconBg: "bg-amber-100 text-amber-700",
        },
        // {
        //     title: "Total Covers",
        //     value: kpis.totalCovers.toString(),
        //     sub: `₹${kpis.revenuePerCover.toLocaleString()} per cover`,
        //     icon: Users,
        //     gradient: "from-cyan-500 to-teal-600",
        //     iconBg: "bg-cyan-100 text-cyan-700",
        // },
        {
            title: "Peak Hour",
            value: kpis.peakHour,
            sub: "busiest time slot",
            icon: Clock,
            gradient: "from-rose-500 to-pink-600",
            iconBg: "bg-rose-100 text-rose-700",
        },
        {
            title: "GST Collected",
            value: `₹${totalTax.toLocaleString()}`,
            sub: `CGST + SGST`,
            icon: Receipt,
            gradient: "from-indigo-500 to-blue-600",
            iconBg: "bg-indigo-100 text-indigo-700",
        },
    ];

    // Quick stats for bottom row
    const quickStats = [
        { label: "Discounts Given", value: `₹${kpis.totalDiscount.toLocaleString()}`, color: "text-red-600" },
        { label: "Cancel Rate", value: `${cancellations.cancelRate}%`, color: cancellations.cancelRate > 5 ? "text-red-600" : "text-green-600" },
        // { label: "Kitchen Pending", value: kitchen.pendingOrders.toString(), color: kitchen.pendingOrders > 5 ? "text-orange-600" : "text-green-600" },
        // { label: "Prep Time", value: kitchen.avgPrepTimeMin ? `${kitchen.avgPrepTimeMin} min` : '—', color: "text-blue-600" },
    ];

    const payDataForPie = paymentMethods.filter(p => p.amount > 0);

    return (
        <div className="space-y-6">
            {/* KPI Cards Grid */}
            <motion.div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4"
                variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
                initial="hidden"
                animate="visible"
            >
                {kpiCards.map((card, i) => (
                    <motion.div key={i} variants={itemVariant}>
                        <Card className="relative overflow-hidden border-0 shadow-md hover:shadow-lg transition-all duration-300 group h-full">
                            <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient} opacity-[0.03] group-hover:opacity-[0.06] transition-opacity`} />
                            <CardContent className="p-4 relative">
                                <div className="flex items-start justify-between mb-3">
                                    <div className={`p-2 rounded-lg ${card.iconBg}`}>
                                        <card.icon className="w-4 h-4" />
                                    </div>
                                    {card.change !== undefined && <TrendBadge value={card.change} />}
                                </div>
                                <p className="text-2xl font-bold text-slate-900 tracking-tight">{card.value}</p>
                                <p className="text-xs font-medium text-slate-500 mt-0.5">{card.title}</p>
                                <p className="text-[11px] text-slate-400 mt-1 truncate">{card.sub}</p>
                            </CardContent>
                        </Card>
                    </motion.div>
                ))}
            </motion.div>

            {/* Middle Row: Order Types + Payment Split + Kitchen Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Order Type Breakdown */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <Utensils className="w-4 h-4 mr-2 text-blue-600" />
                                Order Types
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {orderTypeBreakdown.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No orders yet</p>
                            ) : (
                                <div className="space-y-3">
                                    {orderTypeBreakdown.map((ot, i) => (
                                        <div key={i} className="space-y-1.5">
                                            <div className="flex items-center justify-between text-sm">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: ot.color }} />
                                                    <span className="font-medium text-slate-700">{ot.label}</span>
                                                </div>
                                                <div className="flex items-center gap-3 text-xs">
                                                    <span className="text-slate-500">{ot.orders} orders</span>
                                                    <span className="font-semibold text-slate-800">₹{ot.revenue.toLocaleString()}</span>
                                                </div>
                                            </div>
                                            <Progress
                                                value={ot.percentage}
                                                className="h-1.5"
                                            />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Payment Split */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <CreditCard className="w-4 h-4 mr-2 text-green-600" />
                                Payment Split
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {payDataForPie.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No payments yet</p>
                            ) : (
                                <>
                                    <ResponsiveContainer width="100%" height={160}>
                                        <PieChart>
                                            <Pie
                                                data={payDataForPie}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={40}
                                                outerRadius={70}
                                                paddingAngle={3}
                                                dataKey="value"
                                            >
                                                {payDataForPie.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                                ))}
                                            </Pie>
                                            <Tooltip
                                                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                                formatter={(val: number, _: string, props: Record<string, any>) => [
                                                    `₹${(props.payload?.amount ?? 0).toLocaleString()} (${val.toFixed(1)}%)`,
                                                    props.payload?.name,
                                                ]}
                                                contentStyle={{
                                                    backgroundColor: '#fff',
                                                    border: '1px solid #e2e8f0',
                                                    borderRadius: '8px',
                                                    fontSize: '12px',
                                                }}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                    <div className="space-y-1.5 mt-2">
                                        {payDataForPie.map((item, i) => (
                                            <div key={i} className="flex items-center justify-between text-xs py-1">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                                                    <span className="text-slate-600 font-medium">{item.name}</span>
                                                </div>
                                                <span className="font-semibold text-slate-800">₹{item.amount.toLocaleString()}</span>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Kitchen & Operations Quick View */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <ChefHat className="w-4 h-4 mr-2 text-red-600" />
                                Live Operations
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-0 space-y-3">
                            {/* Kitchen status */}
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { label: "Completed", value: kitchen.completedOrders, bg: "bg-emerald-50 border-emerald-200", text: "text-emerald-700" },
                                    { label: "Pending", value: kitchen.pendingOrders, bg: "bg-amber-50 border-amber-200", text: "text-amber-700" },
                                    // { label: "Preparing", value: kitchen.activelyPreparing, bg: "bg-red-50 border-red-200", text: "text-red-700" },
                                    // { label: "Avg Prep", value: kitchen.avgPrepTimeMin ? `${kitchen.avgPrepTimeMin}m` : '—', bg: "bg-blue-50 border-blue-200", text: "text-blue-700" },
                                ].map((item, i) => (
                                    <div key={i} className={`p-3 rounded-lg border ${item.bg} text-center`}>
                                        <p className={`text-lg font-bold ${item.text}`}>{item.value}</p>
                                        <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">{item.label}</p>
                                    </div>
                                ))}
                            </div>

                            {/* Quick stats bar */}
                            <div className="pt-2 border-t border-slate-100">
                                <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-2">Quick Stats</p>
                                {quickStats.map((s, i) => (
                                    <div key={i} className="flex justify-between items-center py-1.5 text-xs">
                                        <span className="text-slate-500">{s.label}</span>
                                        <span className={`font-semibold ${s.color}`}>{s.value}</span>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            </div>
        </div>
    );
};

export default OverviewTab;
