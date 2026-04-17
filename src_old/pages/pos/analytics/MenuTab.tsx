import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { AnalyticsSummary } from "@/services/posApi";
import {
    Utensils,
    TrendingDown,
    Crown,
    AlertCircle,
    BarChart3,
    PieChart as PieChartIcon,
} from "lucide-react";
import {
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
    Treemap,
} from "recharts";

interface MenuTabProps {
    data: AnalyticsSummary;
}

const itemVariant = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" as const } },
};

const barColors = ['#f97316', '#fb923c', '#fdba74', '#fed7aa', '#ffedd5', '#f97316', '#ea580c', '#c2410c', '#9a3412', '#7c2d12'];

const MenuTab: React.FC<MenuTabProps> = ({ data }) => {
    const { topItems, bottomItems, categoryBreakdown, cancellations } = data;

    return (
        <div className="space-y-6">
            {/* Top Row: Top Selling + Category Revenue */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                {/* Top Selling Items */}
                <motion.div className="md:col-span-2" variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                    <Crown className="w-4 h-4 mr-2 text-amber-500" />
                                    Top Selling Items
                                </CardTitle>
                                <Badge variant="secondary" className="text-xs">Top 10</Badge>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {topItems.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-[280px] text-slate-400">
                                    <Utensils className="w-10 h-10 mb-2 opacity-30" />
                                    <p className="text-sm">No item data for this period</p>
                                </div>
                            ) : (
                                <ResponsiveContainer width="100%" height={Math.max(280, topItems.length * 38)}>
                                    <BarChart
                                        data={topItems}
                                        layout="vertical"
                                        margin={{ top: 5, right: 30, left: 5, bottom: 5 }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                        <XAxis type="number" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                                        <YAxis
                                            type="category"
                                            dataKey="name"
                                            tick={{ fontSize: 11 }}
                                            stroke="#94a3b8"
                                            width={80}
                                        />
                                        <Tooltip
                                            contentStyle={{
                                                backgroundColor: '#fff',
                                                border: '1px solid #e2e8f0',
                                                borderRadius: '10px',
                                                boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                                                fontSize: '12px',
                                            }}
                                            formatter={(value: number, name: string) =>
                                                name === 'orders'
                                                    ? [`${value} orders`, 'Qty Sold']
                                                    : [`₹${value.toLocaleString()}`, 'Revenue']
                                            }
                                        />
                                        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '12px' }} />
                                        <Bar dataKey="orders" name="orders" radius={[0, 4, 4, 0]}>
                                            {topItems.map((_, i) => (
                                                <Cell key={i} fill={barColors[i % barColors.length]} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Category Breakdown */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <PieChartIcon className="w-4 h-4 mr-2 text-indigo-600" />
                                Category Breakdown
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {categoryBreakdown.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No category data</p>
                            ) : (
                                <>
                                    <ResponsiveContainer width="100%" height={200}>
                                        <PieChart>
                                            <Pie
                                                data={categoryBreakdown}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={45}
                                                outerRadius={80}
                                                paddingAngle={2}
                                                dataKey="revenue"
                                            >
                                                {categoryBreakdown.map((entry, i) => (
                                                    <Cell key={i} fill={entry.color} />
                                                ))}
                                            </Pie>
                                            <Tooltip
                                                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                                formatter={(val: number, _: string, props: Record<string, any>) => [
                                                    `₹${val.toLocaleString()} (${props.payload?.orders} items)`,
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
                                    <div className="space-y-1.5 mt-2 max-h-[200px] overflow-y-auto">
                                        {categoryBreakdown.map((cat, i) => (
                                            <div key={i} className="flex items-center justify-between text-xs py-1.5 px-2 rounded-md hover:bg-slate-50 transition-colors">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                                                    <span className="text-slate-700 font-medium">{cat.name}</span>
                                                </div>
                                                <div className="flex gap-3 items-center">
                                                    <span className="text-slate-400 text-[11px]">{cat.orders} items</span>
                                                    <span className="font-semibold text-slate-800">₹{cat.revenue.toLocaleString()}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>
            </div>

            {/* Bottom Row: Underperformers + Cancellation Analytics */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {/* Bottom Selling Items */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                    <TrendingDown className="w-4 h-4 mr-2 text-slate-400" />
                                    Underperforming Items
                                </CardTitle>
                                <Badge variant="outline" className="text-xs text-slate-500">Bottom 5</Badge>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {bottomItems.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-6">Not enough items to determine underperformers</p>
                            ) : (
                                <div className="space-y-2">
                                    {bottomItems.map((item, i) => (
                                        <div key={i} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors">
                                            <div className="flex items-center gap-3">
                                                <span className="text-xs font-medium text-slate-400 w-5">#{topItems.length - bottomItems.length + i + 1}</span>
                                                <div>
                                                    <p className="text-sm font-medium text-slate-700">{item.name}</p>
                                                    <p className="text-xs text-slate-400">{item.percentage}% of total</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-sm font-semibold text-slate-700">{item.orders} orders</p>
                                                <p className="text-xs text-slate-400">₹{item.revenue.toLocaleString()}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Cancellation Analytics */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                    <AlertCircle className="w-4 h-4 mr-2 text-red-500" />
                                    Cancellation Analytics
                                </CardTitle>
                                <Badge variant={cancellations.cancelRate > 5 ? "destructive" : "secondary"} className="text-xs">
                                    {cancellations.cancelRate}% rate
                                </Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {/* Cancellation KPIs */}
                            <div className="grid grid-cols-3 gap-2">
                                <div className="bg-red-50 rounded-lg p-3 border border-red-100 text-center">
                                    <p className="text-lg font-bold text-red-700">{cancellations.totalCancelledQty}</p>
                                    <p className="text-[10px] text-slate-500 uppercase tracking-wider">Items</p>
                                </div>
                                <div className="bg-orange-50 rounded-lg p-3 border border-orange-100 text-center">
                                    <p className="text-lg font-bold text-orange-700">₹{cancellations.totalCancelledValue.toLocaleString()}</p>
                                    <p className="text-[10px] text-slate-500 uppercase tracking-wider">Value Lost</p>
                                </div>
                                <div className="bg-amber-50 rounded-lg p-3 border border-amber-100 text-center">
                                    <p className="text-lg font-bold text-amber-700">{cancellations.cancelRate}%</p>
                                    <p className="text-[10px] text-slate-500 uppercase tracking-wider">Cancel Rate</p>
                                </div>
                            </div>

                            {/* Top Reasons */}
                            {cancellations.topReasons.length > 0 && (
                                <div>
                                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-2">Top Cancel Reasons</p>
                                    {cancellations.topReasons.map((r, i) => (
                                        <div key={i} className="flex justify-between text-xs py-1.5 px-2 rounded-md hover:bg-slate-50">
                                            <span className="text-slate-600 truncate mr-2">{r.reason}</span>
                                            <Badge variant="outline" className="text-[10px] font-semibold">{r.count}x</Badge>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Top Cancelled Items */}
                            {cancellations.topItems.length > 0 && (
                                <div className="border-t border-slate-100 pt-3">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-2">Most Cancelled Items</p>
                                    {cancellations.topItems.map((item, i) => (
                                        <div key={i} className="flex justify-between text-xs py-1.5">
                                            <span className="text-slate-600">{item.name}</span>
                                            <div className="flex gap-2">
                                                <span className="text-red-500 font-medium">{item.count}x</span>
                                                <span className="text-slate-800 font-semibold w-16 text-right">₹{item.value.toLocaleString()}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {cancellations.totalCancelledQty === 0 && (
                                <p className="text-sm text-slate-400 text-center py-4">No cancellations — great job!</p>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>
            </div>
        </div>
    );
};

export default MenuTab;
