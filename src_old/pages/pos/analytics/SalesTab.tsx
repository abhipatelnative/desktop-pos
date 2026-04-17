import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { motion } from "framer-motion";
import { AnalyticsSummary } from "@/services/posApi";
import {
    TrendingUp,
    CreditCard,
    DollarSign,
    Tag,
    PercentIcon,
    AlertTriangle,
    CalendarDays,
} from "lucide-react";
import {
    Line,
    LineChart,
    Bar,
    BarChart,
    Pie,
    PieChart,
    Cell,
    ResponsiveContainer,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    Area,
    AreaChart,
} from "recharts";

interface SalesTabProps {
    data: AnalyticsSummary;
}

const itemVariant = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" as const } },
};

const SalesTab: React.FC<SalesTabProps> = ({ data }) => {
    const { hourlyTrend, dailySales, paymentMethods, discounts, kpis, orderTypeBreakdown } = data;
    const safeDailySales = dailySales || [];

    // Auto-aggregate to monthly if range > 30 days (roughly > 1 month)
    const isMonthlyView = safeDailySales.length > 30;
    const chartSalesData = React.useMemo(() => {
        if (!isMonthlyView) return safeDailySales;
        const monthMap: Record<string, { orders: number; revenue: number }> = {};
        safeDailySales.forEach(d => {
            const monthKey = d.date.slice(0, 7); // "YYYY-MM"
            if (!monthMap[monthKey]) monthMap[monthKey] = { orders: 0, revenue: 0 };
            monthMap[monthKey].orders += d.orders;
            monthMap[monthKey].revenue += d.revenue;
        });
        return Object.entries(monthMap)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, v]) => {
                const [y, m] = key.split('-');
                const dt = new Date(parseInt(y), parseInt(m) - 1);
                const label = dt.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
                return { date: key, label, orders: v.orders, revenue: v.revenue };
            });
    }, [safeDailySales, isMonthlyView]);

    const payDataForPie = paymentMethods.filter(p => p.amount > 0);

    return (
        <div className="space-y-6">
            {/* Revenue KPI strip */}
            <motion.div
                className="grid grid-cols-2 sm:grid-cols-4 gap-4"
                variants={itemVariant}
                initial="hidden"
                animate="visible"
            >
                {[
                    { label: "Billed Revenue", value: `₹${kpis.billedRevenue.toLocaleString()}`, color: "text-emerald-700", bg: "bg-emerald-50" },
                    { label: "Unbilled (Active)", value: `₹${kpis.unbilledRevenue.toLocaleString()}`, color: "text-amber-700", bg: "bg-amber-50" },
                    { label: "Total Discount", value: `₹${kpis.totalDiscount.toLocaleString()}`, color: "text-red-700", bg: "bg-red-50" },
                    { label: "GST Collected", value: `₹${(kpis.totalTax ?? 0).toLocaleString()}`, color: "text-indigo-700", bg: "bg-indigo-50" },
                ].map((item, i) => (
                    <div key={i} className={`${item.bg} rounded-xl p-4 border`}>
                        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{item.label}</p>
                        <p className={`text-xl font-bold mt-1 ${item.color}`}>{item.value}</p>
                    </div>
                ))}
            </motion.div>

            {/* Hourly Sales Trend (Dual-axis: Orders + Revenue) */}
            <motion.div variants={itemVariant} initial="hidden" animate="visible">
                <Card className="border-0 shadow-md">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                            <TrendingUp className="w-4 h-4 mr-2 text-blue-600" />
                            Hourly Sales Trend
                            <span className="ml-auto text-xs text-slate-400 font-normal">Orders & Revenue</span>
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {hourlyTrend.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-[280px] text-slate-400">
                                <TrendingUp className="w-10 h-10 mb-2 opacity-30" />
                                <p className="text-sm">No sales data for this period</p>
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height={250}>
                                <AreaChart data={hourlyTrend}>
                                    <defs>
                                        <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15} />
                                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="colorOrders" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.15} />
                                            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                    <XAxis dataKey="hour" tick={{ fontSize: 10 }} stroke="#94a3b8" interval="preserveStartEnd" />
                                    <YAxis yAxisId="left" tick={{ fontSize: 10 }} stroke="#94a3b8" width={40} />
                                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} stroke="#94a3b8" width={45} />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: '#fff',
                                            border: '1px solid #e2e8f0',
                                            borderRadius: '10px',
                                            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                                            fontSize: '12px',
                                        }}
                                        formatter={(value: number, name: string) =>
                                            name === 'Revenue' ? [`₹${value.toLocaleString()}`, name] : [value, name]
                                        }
                                    />
                                    <Legend
                                        iconType="circle"
                                        iconSize={8}
                                        wrapperStyle={{ fontSize: '12px' }}
                                    />
                                    <Area
                                        yAxisId="right"
                                        type="monotone"
                                        dataKey="revenue"
                                        stroke="#3b82f6"
                                        strokeWidth={2.5}
                                        fill="url(#colorRevenue)"
                                        name="Revenue"
                                    />
                                    <Area
                                        yAxisId="left"
                                        type="monotone"
                                        dataKey="orders"
                                        stroke="#10b981"
                                        strokeWidth={2.5}
                                        fill="url(#colorOrders)"
                                        name="Orders"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </CardContent>
                </Card>
            </motion.div>

            {/* Day/Month-wise Sales Chart */}
            {chartSalesData.length > 0 && (
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <CalendarDays className="w-4 h-4 mr-2 text-indigo-600" />
                                {isMonthlyView ? 'Month-wise Sales' : 'Day-wise Sales'}
                                <span className="ml-auto text-xs text-slate-400 font-normal">Revenue &amp; Orders by {isMonthlyView ? 'Month' : 'Date'}</span>
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <ResponsiveContainer width="100%" height={200}>
                                <BarChart data={chartSalesData} margin={{ top: 5, right: 10, left: 5, bottom: 5 }}>
                                    <defs>
                                        <linearGradient id="dailyRevGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#6366f1" stopOpacity={0.9} />
                                            <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.6} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                    <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                                    <YAxis yAxisId="left" tick={{ fontSize: 10 }} stroke="#94a3b8" width={50}
                                        tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
                                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} stroke="#94a3b8" width={35} />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: '#fff',
                                            border: '1px solid #e2e8f0',
                                            borderRadius: '10px',
                                            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                                            fontSize: '12px',
                                        }}
                                        formatter={(value: number, name: string) =>
                                            name === 'Revenue' ? [`₹${value.toLocaleString()}`, name] : [value, name]
                                        }
                                    />
                                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '12px' }} />
                                    <Bar yAxisId="left" dataKey="revenue" name="Revenue" fill="url(#dailyRevGrad)" radius={[4, 4, 0, 0]} maxBarSize={50} />
                                    <Line yAxisId="right" type="monotone" dataKey="orders" name="Orders" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 4, fill: '#f59e0b' }} />
                                </BarChart>
                            </ResponsiveContainer>
                        </CardContent>
                    </Card>
                </motion.div>
            )}

            {/* Bottom Row: Payments + Discounts + Order Types by Revenue */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                {/* Payment Methods */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <CreditCard className="w-4 h-4 mr-2 text-green-600" />
                                Payment Methods
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {payDataForPie.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No payment data</p>
                            ) : (
                                <>
                                    <ResponsiveContainer width="100%" height={200}>
                                        <PieChart>
                                            <Pie
                                                data={payDataForPie}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={50}
                                                outerRadius={85}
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
                                            <div key={i} className="flex items-center justify-between text-xs py-1 px-2 rounded-md hover:bg-slate-50 transition-colors">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                                                    <span className="text-slate-600 font-medium">{item.name}</span>
                                                </div>
                                                <div className="flex gap-2 items-center">
                                                    <span className="text-slate-400 text-[11px]">{item.value}%</span>
                                                    <span className="font-semibold text-slate-800 w-20 text-right">₹{item.amount.toLocaleString()}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Order Type Revenue Bar */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <DollarSign className="w-4 h-4 mr-2 text-blue-600" />
                                Revenue by Order Type
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {orderTypeBreakdown.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No data</p>
                            ) : (
                                <ResponsiveContainer width="100%" height={250}>
                                    <BarChart data={orderTypeBreakdown} layout="vertical" margin={{ left: 10, right: 10 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                        <XAxis type="number" tick={{ fontSize: 11 }} stroke="#94a3b8"
                                            tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
                                        <YAxis type="category" dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" width={75} />
                                        <Tooltip
                                            formatter={(v: number) => [`₹${v.toLocaleString()}`, 'Revenue']}
                                            contentStyle={{
                                                backgroundColor: '#fff',
                                                border: '1px solid #e2e8f0',
                                                borderRadius: '8px',
                                                fontSize: '12px',
                                            }}
                                        />
                                        <Bar dataKey="revenue" radius={[0, 6, 6, 0]}>
                                            {orderTypeBreakdown.map((entry, i) => (
                                                <Cell key={i} fill={entry.color} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Discount Insights */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <Tag className="w-4 h-4 mr-2 text-red-600" />
                                Discount Insights
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-0 space-y-4">
                            {/* Discount KPIs */}
                            <div className="grid grid-cols-2 gap-2">
                                <div className="bg-red-50 rounded-lg p-3 border border-red-100 text-center">
                                    <p className="text-lg font-bold text-red-700">₹{discounts.totalDiscount.toLocaleString()}</p>
                                    <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Total Given</p>
                                </div>
                                <div className="bg-purple-50 rounded-lg p-3 border border-purple-100 text-center">
                                    <p className="text-lg font-bold text-purple-700">{discounts.ordersWithDiscount}</p>
                                    <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Orders w/ Discount</p>
                                </div>
                            </div>

                            {/* Discount rate visual */}
                            <div className="space-y-1.5">
                                <div className="flex justify-between text-xs">
                                    <span className="text-slate-500">Discount Rate</span>
                                    <span className="font-semibold text-slate-700">{discounts.discountRate}%</span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2">
                                    <div
                                        className="h-2 rounded-full bg-gradient-to-r from-red-400 to-red-600 transition-all duration-500"
                                        style={{ width: `${Math.min(discounts.discountRate, 100)}%` }}
                                    />
                                </div>
                            </div>

                            {/* Top reasons */}
                            {discounts.topReasons.length > 0 && (
                                <div className="pt-2 border-t border-slate-100">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-2">Top Reasons</p>
                                    {discounts.topReasons.map((r, i) => (
                                        <div key={i} className="flex justify-between text-xs py-1.5">
                                            <span className="text-slate-600 truncate mr-2">{r.reason}</span>
                                            <span className="text-slate-800 font-semibold whitespace-nowrap">₹{r.total.toLocaleString()}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {discounts.topReasons.length === 0 && discounts.totalDiscount === 0 && (
                                <p className="text-sm text-slate-400 text-center py-4">No discounts applied</p>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>
            </div>
        </div>
    );
};

export default SalesTab;
