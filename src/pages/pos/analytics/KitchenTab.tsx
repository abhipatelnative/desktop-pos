import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { motion } from "framer-motion";
import { AnalyticsSummary } from "@/services/posApi";
import {
    ChefHat,
    Clock,
    CheckCircle2,
    Flame,
    Timer,
    AlertTriangle,
    Activity,
    Layers,
} from "lucide-react";
import {
    Bar,
    BarChart,
    ResponsiveContainer,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Cell,
} from "recharts";

interface KitchenTabProps {
    data: AnalyticsSummary;
}

const itemVariant = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" as const } },
};

const KitchenTab: React.FC<KitchenTabProps> = ({ data }) => {
    const { kitchen, cancellations, kpis } = data;

    // Compute completion rate
    const totalKitchenOrders = kitchen.completedOrders + kitchen.pendingOrders + kitchen.activelyPreparing;
    const completionRate = totalKitchenOrders > 0
        ? +((kitchen.completedOrders / totalKitchenOrders) * 100).toFixed(1)
        : 0;

    // Status cards
    const statusCards = [
        {
            label: "Completed",
            value: kitchen.completedOrders,
            icon: CheckCircle2,
            gradient: "from-emerald-500 to-green-600",
            bg: "bg-emerald-50 border-emerald-200",
            iconColor: "text-emerald-600",
            textColor: "text-emerald-700",
        },
        {
            label: "Pending",
            value: kitchen.pendingOrders,
            icon: Clock,
            gradient: "from-amber-500 to-orange-500",
            bg: "bg-amber-50 border-amber-200",
            iconColor: "text-amber-600",
            textColor: "text-amber-700",
        },
        {
            label: "Preparing Now",
            value: kitchen.activelyPreparing,
            icon: Flame,
            gradient: "from-red-500 to-rose-600",
            bg: "bg-red-50 border-red-200",
            iconColor: "text-red-600",
            textColor: "text-red-700",
        },
        {
            label: "Cancel Rate",
            value: `${cancellations.cancelRate}%`,
            icon: AlertTriangle,
            gradient: "from-blue-500 to-indigo-600",
            bg: "bg-blue-50 border-blue-200",
            iconColor: "text-blue-600",
            textColor: "text-blue-700",
        },
    ];

    // Dept colors
    const deptColors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

    return (
        <div className="space-y-6">
            {/* Real-time Status Cards */}
            <motion.div
                className="grid grid-cols-2 lg:grid-cols-4 gap-4"
                variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
                initial="hidden"
                animate="visible"
            >
                {statusCards.map((card, i) => (
                    <motion.div key={i} variants={itemVariant}>
                        <Card className={`border-0 shadow-md overflow-hidden relative`}>
                            <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${card.gradient}`} />
                            <CardContent className="p-5">
                                <div className="flex items-center gap-3">
                                    <div className={`p-2.5 rounded-lg ${card.bg}`}>
                                        <card.icon className={`w-5 h-5 ${card.iconColor}`} />
                                    </div>
                                    <div>
                                        <p className={`text-2xl font-bold ${card.textColor}`}>{card.value}</p>
                                        <p className="text-xs text-slate-500 font-medium">{card.label}</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                ))}
            </motion.div>

            {/* Middle: Completion Rate + Department Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                {/* Completion Rate */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <Activity className="w-4 h-4 mr-2 text-emerald-600" />
                                Completion Rate
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            {/* Big circle indicator */}
                            <div className="flex justify-center">
                                <div className="relative w-36 h-36">
                                    <svg className="w-full h-full transform -rotate-90" viewBox="0 0 120 120">
                                        <circle cx="60" cy="60" r="50" stroke="#f1f5f9" strokeWidth="10" fill="none" />
                                        <circle
                                            cx="60" cy="60" r="50"
                                            stroke={completionRate >= 80 ? '#10b981' : completionRate >= 50 ? '#f59e0b' : '#ef4444'}
                                            strokeWidth="10"
                                            fill="none"
                                            strokeLinecap="round"
                                            strokeDasharray={`${(completionRate / 100) * 314} 314`}
                                            className="transition-all duration-1000 ease-out"
                                        />
                                    </svg>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                                        <p className="text-2xl font-bold text-slate-800">{completionRate}%</p>
                                        <p className="text-[10px] text-slate-400 uppercase tracking-wider">Complete</p>
                                    </div>
                                </div>
                            </div>

                            {/* Breakdown */}
                            <div className="space-y-2">
                                {[
                                    { label: 'Completed', value: kitchen.completedOrders, total: totalKitchenOrders, color: 'bg-emerald-500' },
                                    { label: 'Pending', value: kitchen.pendingOrders, total: totalKitchenOrders, color: 'bg-amber-500' },
                                    { label: 'Preparing', value: kitchen.activelyPreparing, total: totalKitchenOrders, color: 'bg-red-500' },
                                ].map((item, i) => (
                                    <div key={i} className="space-y-1">
                                        <div className="flex justify-between text-xs">
                                            <span className="text-slate-500">{item.label}</span>
                                            <span className="font-semibold text-slate-700">{item.value}</span>
                                        </div>
                                        <div className="w-full bg-slate-100 rounded-full h-1.5">
                                            <div
                                                className={`h-1.5 rounded-full ${item.color} transition-all duration-500`}
                                                style={{ width: `${item.total > 0 ? (item.value / item.total) * 100 : 0}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Department Performance */}
                <motion.div className="md:col-span-2" variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <Layers className="w-4 h-4 mr-2 text-indigo-600" />
                                Department Performance
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {kitchen.departmentMetrics.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-[280px] text-slate-400">
                                    <ChefHat className="w-10 h-10 mb-2 opacity-30" />
                                    <p className="text-sm">No KOT department data available</p>
                                </div>
                            ) : (
                                <>
                                    <ResponsiveContainer width="100%" height={Math.max(240, kitchen.departmentMetrics.length * 55)}>
                                        <BarChart
                                            data={kitchen.departmentMetrics}
                                            layout="vertical"
                                            margin={{ top: 5, right: 30, left: 5, bottom: 5 }}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                            <XAxis type="number" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                                            <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" width={80} />
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: '#fff',
                                                    border: '1px solid #e2e8f0',
                                                    borderRadius: '10px',
                                                    boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                                                    fontSize: '12px',
                                                }}
                                                formatter={(value: number, name: string) => {
                                                    if (name === 'Avg Turn. (min)') return [`${value} min`, name];
                                                    return [value, name];
                                                }}
                                            />
                                            <Bar dataKey="totalTickets" name="Total KOTs" radius={[0, 4, 4, 0]}>
                                                {kitchen.departmentMetrics.map((_, i) => (
                                                    <Cell key={i} fill={deptColors[i % deptColors.length]} />
                                                ))}
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>

                                    {/* Department details table */}
                                    <div className="mt-4 border-t border-slate-100 pt-4 overflow-x-auto">
                                        <div className="grid grid-cols-4 text-[10px] uppercase tracking-wider text-slate-400 font-semibold pb-2 px-2 min-w-[320px]">
                                            <span>Department</span>
                                            <span className="text-center">KOTs</span>
                                            <span className="text-center">Served</span>
                                            <span className="text-center">Avg Turn.</span>
                                        </div>
                                        {kitchen.departmentMetrics.map((dept, i) => (
                                            <div key={i} className="grid grid-cols-4 text-xs py-2 px-2 rounded-md hover:bg-slate-50 transition-colors min-w-[320px]">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: deptColors[i % deptColors.length] }} />
                                                    <span className="font-medium text-slate-700 truncate">{dept.name}</span>
                                                </div>
                                                <span className="text-center text-slate-600 font-medium">{dept.totalTickets}</span>
                                                <span className="text-center">
                                                    <Badge variant={dept.servedTickets === dept.totalTickets ? "default" : "secondary"} className="text-[10px] px-1.5">
                                                        {dept.servedTickets}
                                                    </Badge>
                                                </span>
                                                <span className="text-center font-semibold text-slate-700">
                                                    {dept.avgTurnMin > 0 ? `${dept.avgTurnMin}m` : '—'}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>
            </div>

            {/* Bottom: Cancellation Impact on Kitchen */}
            <motion.div variants={itemVariant} initial="hidden" animate="visible">
                <Card className="border-0 shadow-md">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                            <AlertTriangle className="w-4 h-4 mr-2 text-amber-500" />
                            Kitchen Efficiency Summary
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                            <div className="text-center p-4 rounded-lg bg-slate-50 border">
                                <p className="text-2xl font-bold text-slate-800">{totalKitchenOrders}</p>
                                <p className="text-xs text-slate-500 mt-1">Total Kitchen Orders</p>
                            </div>
                            <div className="text-center p-4 rounded-lg bg-emerald-50 border border-emerald-100">
                                <p className="text-2xl font-bold text-emerald-700">{completionRate}%</p>
                                <p className="text-xs text-slate-500 mt-1">Completion Rate</p>
                            </div>
                            <div className="text-center p-4 rounded-lg bg-red-50 border border-red-100">
                                <p className="text-2xl font-bold text-red-700">{cancellations.totalCancelledQty}</p>
                                <p className="text-xs text-slate-500 mt-1">Items Cancelled</p>
                            </div>
                            <div className="text-center p-4 rounded-lg bg-blue-50 border border-blue-100">
                                <p className="text-2xl font-bold text-blue-700">₹{cancellations.totalCancelledValue.toLocaleString()}</p>
                                <p className="text-xs text-slate-500 mt-1">Cancelled Value</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </motion.div>
        </div>
    );
};

export default KitchenTab;
