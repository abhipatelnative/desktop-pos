import React, { useState, useEffect, useCallback } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { motion, AnimatePresence } from "framer-motion";
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import { getAnalyticsSummary, AnalyticsSummary } from "@/services/posApi";
import { useToast } from "@/hooks/use-toast";
import {
    Loader2,
    Activity,
    CalendarDays,
    Filter,
    BarChart3,
    DollarSign,
    Utensils,
    Users,
    ChefHat,
    Boxes,
    RefreshCcw,
    LayoutDashboard,
} from "lucide-react";

// Tab components
import OverviewTab from "./analytics/OverviewTab";
import SalesTab from "./analytics/SalesTab";
import MenuTab from "./analytics/MenuTab";
import StaffTab from "./analytics/StaffTab";
import KitchenTab from "./analytics/KitchenTab";
import InventoryTab from "./analytics/InventoryTab";

// ── Date helpers ────────────────────────────────────────────────────────────
const toYMD = (d: Date) => format(d, 'yyyy-MM-dd');
const today = () => new Date();

type DateRange = { from: Date | undefined; to: Date | undefined };
type TimeFilter = 'today' | 'yesterday' | 'thisWeek' | 'thisMonth' | 'custom';

const getRangeDates = (filter: TimeFilter, customRange: DateRange): { start: string; end: string } => {
    const now = today();
    switch (filter) {
        case 'today': return { start: toYMD(now), end: toYMD(now) };
        case 'yesterday': { const y = subDays(now, 1); return { start: toYMD(y), end: toYMD(y) }; }
        case 'thisWeek': return { start: toYMD(startOfWeek(now, { weekStartsOn: 1 })), end: toYMD(endOfWeek(now, { weekStartsOn: 1 })) };
        case 'thisMonth': return { start: toYMD(startOfMonth(now)), end: toYMD(endOfMonth(now)) };
        case 'custom': return {
            start: customRange.from ? toYMD(customRange.from) : toYMD(now),
            end: customRange.to ? toYMD(customRange.to) : toYMD(customRange.from ?? now),
        };
        default: return { start: toYMD(now), end: toYMD(now) };
    }
};

interface RestaurantAnalyticsProps {
    restaurantId?: string;
}

const tabConfig = [
    { value: 'overview', label: 'Overview', icon: LayoutDashboard },
    { value: 'sales', label: 'Sales', icon: DollarSign },
    { value: 'menu', label: 'Menu', icon: Utensils },
    { value: 'staff', label: 'Staff', icon: Users },
    { value: 'kitchen', label: 'Kitchen', icon: ChefHat },
    { value: 'inventory', label: 'Inventory', icon: Boxes },
];

const timeFilterButtons: { value: TimeFilter; label: string }[] = [
    { value: 'today', label: 'Today' },
    { value: 'yesterday', label: 'Yesterday' },
    { value: 'thisWeek', label: 'This Week' },
    { value: 'thisMonth', label: 'This Month' },
];

// Skeleton loader for dashboard
const DashboardSkeleton: React.FC = () => (
    <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-[120px] rounded-xl" />
            ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-[320px] rounded-xl" />
            ))}
        </div>
    </div>
);

const RestaurantAnalytics: React.FC<RestaurantAnalyticsProps> = ({ restaurantId: propRestaurantId }) => {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState<AnalyticsSummary | null>(null);
    const [timeFilter, setTimeFilter] = useState<TimeFilter>('today');
    const [dateRange, setDateRange] = useState<DateRange>({ from: undefined, to: undefined });
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    const [currentRestaurant, setCurrentRestaurant] = useState<Record<string, string> | null>(null);
    const [activeTab, setActiveTab] = useState('overview');

    const restaurantId = propRestaurantId || currentRestaurant?.id;

    useEffect(() => {
        const stored = localStorage.getItem('pos_current_restaurant');
        if (stored) setCurrentRestaurant(JSON.parse(stored));
    }, []);

    const fetchAnalytics = useCallback(async () => {
        if (!restaurantId) return;
        const { start, end } = getRangeDates(timeFilter, dateRange);
        if (timeFilter === 'custom' && (!dateRange.from || !dateRange.to)) return;
        setLoading(true);
        try {
            const res = await getAnalyticsSummary(restaurantId, start, end);
            if (res.success && res.data) {
                setData(res.data);
            } else {
                toast({ title: 'Analytics error', description: res.error || 'Failed to load data', variant: 'destructive' });
            }
        } catch (e: unknown) {
            toast({ title: 'Analytics error', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
        } finally {
            setLoading(false);
        }
    }, [restaurantId, timeFilter, dateRange, toast]);

    useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

    const getDateRangeText = () => {
        switch (timeFilter) {
            case 'today': return 'Today';
            case 'yesterday': return 'Yesterday';
            case 'thisWeek': return 'This Week';
            case 'thisMonth': return 'This Month';
            case 'custom':
                if (dateRange.from && dateRange.to)
                    return `${format(dateRange.from, 'MMM dd')} - ${format(dateRange.to, 'MMM dd')}`;
                if (dateRange.from) return `From ${format(dateRange.from, 'MMM dd')}`;
                return 'Custom Range';
            default: return 'Today';
        }
    };

    const handleTimeFilterChange = (filter: TimeFilter) => {
        setTimeFilter(filter);
        if (filter !== 'custom') setDateRange({ from: undefined, to: undefined });
    };

    const selectedRange = getRangeDates(timeFilter, dateRange);

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
            {/* ── Sticky Header ──────────────────────────────────────────────── */}
            <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-xl border-b border-slate-200/60">
                <div className="px-3 sm:px-6 py-3 sm:py-4">
                    {/* Top bar: Title + badges */}
                    <div className="flex items-center justify-between mb-3 sm:mb-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-gradient-to-br from-red-500 to-orange-500 rounded-xl shadow-lg shadow-red-500/20">
                                <BarChart3 className="w-5 h-5 text-white" />
                            </div>
                            <div>
                                <h1 className="text-xl font-bold text-slate-900">Analytics</h1>
                                {currentRestaurant && (
                                    <p className="text-xs text-slate-500">{currentRestaurant.name}</p>
                                )}
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={fetchAnalytics}
                                disabled={loading}
                                className="text-slate-500 hover:text-slate-700"
                            >
                                <RefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                            </Button>
                            <Badge variant="outline" className="px-2.5 py-1 text-[11px] font-medium border-emerald-200 text-emerald-700 bg-emerald-50">
                                <Activity className="w-3 h-3 mr-1" />
                                Live
                            </Badge>
                            <Badge variant="secondary" className="px-2.5 py-1 text-[11px] font-medium">
                                <CalendarDays className="w-3 h-3 mr-1" />
                                {getDateRangeText()}
                            </Badge>
                        </div>
                    </div>

                    {/* Filter row: Time periods + Tabs */}
                    <div className="flex flex-col gap-3 overflow-hidden">
                        {/* Time filter pills */}
                        <div className="flex items-center gap-2 w-full max-w-full overflow-x-auto pb-1 scrollbar-hide">
                            <Filter className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            <div className="flex gap-1 sm:gap-1.5 flex-shrink-0">
                                {timeFilterButtons.map(btn => (
                                    <Button
                                        key={btn.value}
                                        size="sm"
                                        variant={timeFilter === btn.value ? 'default' : 'ghost'}
                                        className={`h-7 px-2.5 sm:px-3 text-[11px] sm:text-xs rounded-full whitespace-nowrap ${timeFilter === btn.value
                                            ? 'bg-slate-900 text-white shadow-sm'
                                            : 'text-slate-600 hover:bg-slate-100'
                                            }`}
                                        onClick={() => handleTimeFilterChange(btn.value)}
                                    >
                                        {btn.label}
                                    </Button>
                                ))}
                                <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            size="sm"
                                            variant={timeFilter === 'custom' ? 'default' : 'ghost'}
                                            className={`h-7 px-3 text-xs rounded-full whitespace-nowrap ${timeFilter === 'custom'
                                                ? 'bg-slate-900 text-white shadow-sm'
                                                : 'text-slate-600 hover:bg-slate-100'
                                                }`}
                                            onClick={() => {
                                                handleTimeFilterChange('custom');
                                                setIsCalendarOpen(true);
                                            }}
                                        >
                                            <CalendarDays className="w-3 h-3 mr-1" />
                                            Custom
                                            {timeFilter === 'custom' && dateRange.from && dateRange.to && (
                                                <span className="ml-1 text-[10px] opacity-80">
                                                    ({format(dateRange.from, 'dd MMM')} – {format(dateRange.to, 'dd MMM')})
                                                </span>
                                            )}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                        <Calendar
                                            initialFocus
                                            mode="range"
                                            defaultMonth={dateRange?.from}
                                            selected={dateRange as DateRange}
                                            onSelect={(range: DateRange | undefined) => {
                                                setDateRange(range || { from: undefined, to: undefined });
                                                if (range?.from && range?.to) {
                                                    setIsCalendarOpen(false);
                                                }
                                            }}
                                            numberOfMonths={1}
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>
                        </div>

                        {/* Tab navigation */}
                        <div className="w-full max-w-full overflow-x-auto pb-0.5 scrollbar-hide">
                            <div className="flex gap-1 flex-shrink-0">
                                {tabConfig.map(tab => (
                                    <button
                                        key={tab.value}
                                        onClick={() => setActiveTab(tab.value)}
                                        className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${activeTab === tab.value
                                            ? 'bg-slate-900 text-white shadow-sm'
                                            : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
                                            }`}
                                    >
                                        <tab.icon className="w-3.5 h-3.5" />
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── Content Area ──────────────────────────────────────────────── */}
            <div className="px-3 sm:px-6 py-4 sm:py-6">
                {loading && !data ? (
                    <DashboardSkeleton />
                ) : !data ? (
                    <div className="flex flex-col items-center justify-center h-[60vh] text-slate-400">
                        <BarChart3 className="w-16 h-16 mb-4 opacity-20" />
                        <p className="text-lg font-medium">No analytics data</p>
                        <p className="text-sm mt-1">Select a restaurant and time period to get started</p>
                    </div>
                ) : (
                    <div className="relative">
                        {/* Loading overlay for refreshes */}
                        {loading && (
                            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/40 backdrop-blur-[2px] rounded-xl">
                                <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-lg border">
                                    <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                                    <span className="text-sm text-slate-600 font-medium">Refreshing…</span>
                                </div>
                            </div>
                        )}

                        <AnimatePresence mode="wait">
                            <motion.div
                                key={activeTab}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                transition={{ duration: 0.2 }}
                            >
                                {activeTab === 'overview' && <OverviewTab data={data} />}
                                {activeTab === 'sales' && <SalesTab data={data} />}
                                {activeTab === 'menu' && <MenuTab data={data} />}
                                {activeTab === 'staff' && <StaffTab data={data} />}
                                {activeTab === 'kitchen' && <KitchenTab data={data} />}
                                {activeTab === 'inventory' && (
                                    <InventoryTab
                                        restaurantId={restaurantId}
                                        startDate={selectedRange.start}
                                        endDate={selectedRange.end}
                                    />
                                )}
                            </motion.div>
                        </AnimatePresence>
                    </div>
                )}
            </div>
        </div>
    );
};

export default RestaurantAnalytics;
