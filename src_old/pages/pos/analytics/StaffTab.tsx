import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { AnalyticsSummary } from "@/services/posApi";
import {
    Users,
    Trophy,
    Crown,
    Medal,
    Award,
    DollarSign,
    ShoppingCart,
    Receipt,
} from "lucide-react";
import {
    Bar,
    BarChart,
    ResponsiveContainer,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    Cell,
} from "recharts";

interface StaffTabProps {
    data: AnalyticsSummary;
}

const itemVariant = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" as const } },
};

const rankIcons = [Crown, Medal, Award];
const rankColors = ['text-amber-500', 'text-slate-400', 'text-amber-700'];
const barGradient = ['#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#c084fc', '#d4a5ff', '#e0c3fc', '#f0daf5', '#f5e6f8', '#faf0fc'];

const StaffTab: React.FC<StaffTabProps> = ({ data }) => {
    const { staffLeaderboard } = data;

    // Compute totals for context
    const totalStaffOrders = staffLeaderboard.reduce((s, st) => s + st.orders, 0);
    const totalStaffRevenue = staffLeaderboard.reduce((s, st) => s + st.revenue, 0);
    const totalBills = staffLeaderboard.reduce((s, st) => s + st.billsSettled, 0);

    return (
        <div className="space-y-6">
            {/* Staff Summary Strip */}
            <motion.div
                className="grid grid-cols-1 sm:grid-cols-3 gap-4"
                variants={itemVariant}
                initial="hidden"
                animate="visible"
            >
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-100 flex items-center gap-3">
                    <div className="p-2.5 bg-blue-100 rounded-lg">
                        <Users className="w-5 h-5 text-blue-700" />
                    </div>
                    <div>
                        <p className="text-2xl font-bold text-blue-800">{staffLeaderboard.length}</p>
                        <p className="text-xs text-slate-500">Active Staff</p>
                    </div>
                </div>
                <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-100 flex items-center gap-3">
                    <div className="p-2.5 bg-emerald-100 rounded-lg">
                        <DollarSign className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div>
                        <p className="text-2xl font-bold text-emerald-800">₹{totalStaffRevenue.toLocaleString()}</p>
                        <p className="text-xs text-slate-500">Total Staff Revenue</p>
                    </div>
                </div>
                <div className="bg-purple-50 rounded-xl p-4 border border-purple-100 flex items-center gap-3">
                    <div className="p-2.5 bg-purple-100 rounded-lg">
                        <Receipt className="w-5 h-5 text-purple-700" />
                    </div>
                    <div>
                        <p className="text-2xl font-bold text-purple-800">{totalBills}</p>
                        <p className="text-xs text-slate-500">Bills Settled</p>
                    </div>
                </div>
            </motion.div>

            {/* Main content */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                {/* Staff Revenue Bar Chart */}
                <motion.div className="md:col-span-2" variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <Trophy className="w-4 h-4 mr-2 text-amber-500" />
                                Staff Revenue Comparison
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {staffLeaderboard.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-[280px] text-slate-400">
                                    <Users className="w-10 h-10 mb-2 opacity-30" />
                                    <p className="text-sm">No staff data for this period</p>
                                </div>
                            ) : (
                                <ResponsiveContainer width="100%" height={Math.max(280, staffLeaderboard.length * 45)}>
                                    <BarChart
                                        data={staffLeaderboard}
                                        layout="vertical"
                                        margin={{ top: 5, right: 30, left: 5, bottom: 5 }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                        <XAxis type="number" tick={{ fontSize: 11 }} stroke="#94a3b8"
                                            tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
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
                                                if (name === 'Revenue') return [`₹${value.toLocaleString()}`, name];
                                                return [value, name];
                                            }}
                                        />
                                        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '12px' }} />
                                        <Bar dataKey="revenue" name="Revenue" radius={[0, 6, 6, 0]}>
                                            {staffLeaderboard.map((_, i) => (
                                                <Cell key={i} fill={barGradient[i % barGradient.length]} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Staff Leaderboard Table */}
                <motion.div variants={itemVariant} initial="hidden" animate="visible">
                    <Card className="border-0 shadow-md h-full">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center text-slate-700">
                                <Crown className="w-4 h-4 mr-2 text-amber-500" />
                                Leaderboard
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-0">
                            {staffLeaderboard.length === 0 ? (
                                <p className="text-sm text-slate-400 text-center py-8">No staff activity</p>
                            ) : (
                                <div className="space-y-2">
                                    {staffLeaderboard.map((staff, i) => {
                                        const RankIcon = i < 3 ? rankIcons[i] : null;
                                        const rankColor = i < 3 ? rankColors[i] : 'text-slate-400';
                                        return (
                                            <div
                                                key={i}
                                                className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${i === 0 ? 'bg-amber-50 border border-amber-100' :
                                                    i === 1 ? 'bg-slate-50 border border-slate-100' :
                                                        i === 2 ? 'bg-orange-50/50 border border-orange-100' :
                                                            'hover:bg-slate-50'
                                                    }`}
                                            >
                                                <div className="flex-shrink-0 w-8 text-center">
                                                    {RankIcon ? (
                                                        <RankIcon className={`w-5 h-5 mx-auto ${rankColor}`} />
                                                    ) : (
                                                        <span className="text-xs font-bold text-slate-400">#{i + 1}</span>
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-semibold text-slate-800 truncate">{staff.name}</p>
                                                    <div className="flex gap-3 text-[11px] text-slate-500 mt-0.5">
                                                        <span className="flex items-center gap-0.5">
                                                            <ShoppingCart className="w-3 h-3" /> {staff.orders}
                                                        </span>
                                                        <span className="flex items-center gap-0.5">
                                                            <Receipt className="w-3 h-3" /> {staff.billsSettled} bills
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-sm font-bold text-slate-800">₹{staff.revenue.toLocaleString()}</p>
                                                    <p className="text-[10px] text-slate-400">
                                                        {totalStaffRevenue > 0 ? ((staff.revenue / totalStaffRevenue) * 100).toFixed(1) : 0}%
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </motion.div>
            </div>
        </div>
    );
};

export default StaffTab;
