import React, { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import {
    Activity,
    BarChart3,
    CalendarDays,
    ChefHat,
    DollarSign,
    Filter,
    Loader2,
    RefreshCcw,
    Store,
    Trees,
    Utensils,
    Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { getAnalyticsSummary, getRestaurants, AnalyticsSummary, Restaurant } from "@/services/posApi";
import { useToast } from "@/hooks/use-toast";
import { PermissionGuard } from "@/components/PermissionGuard";

import OverviewTab from "./pos/analytics/OverviewTab";
import SalesTab from "./pos/analytics/SalesTab";
import MenuTab from "./pos/analytics/MenuTab";
import StaffTab from "./pos/analytics/StaffTab";
import KitchenTab from "./pos/analytics/KitchenTab";

const toYMD = (d: Date) => format(d, "yyyy-MM-dd");
const today = () => new Date();

type DateRange = { from: Date | undefined; to: Date | undefined };
type TimeFilter = "today" | "yesterday" | "thisWeek" | "thisMonth" | "custom";

const getRangeDates = (filter: TimeFilter, customRange: DateRange): { start: string; end: string } => {
    const now = today();
    switch (filter) {
        case "today":
            return { start: toYMD(now), end: toYMD(now) };
        case "yesterday": {
            const y = subDays(now, 1);
            return { start: toYMD(y), end: toYMD(y) };
        }
        case "thisWeek":
            return {
                start: toYMD(startOfWeek(now, { weekStartsOn: 1 })),
                end: toYMD(endOfWeek(now, { weekStartsOn: 1 })),
            };
        case "thisMonth":
            return { start: toYMD(startOfMonth(now)), end: toYMD(endOfMonth(now)) };
        case "custom":
            return {
                start: customRange.from ? toYMD(customRange.from) : toYMD(now),
                end: customRange.to ? toYMD(customRange.to) : toYMD(customRange.from ?? now),
            };
        default:
            return { start: toYMD(now), end: toYMD(now) };
    }
};

const tabConfig = [
    { value: "overview", label: "Overview", icon: BarChart3 },
    { value: "sales", label: "Sales", icon: DollarSign },
    { value: "menu", label: "Menu", icon: Utensils },
    { value: "staff", label: "Staff", icon: Users },
    { value: "kitchen", label: "Kitchen", icon: ChefHat },
];

const timeFilterButtons: { value: TimeFilter; label: string }[] = [
    { value: "today", label: "Today" },
    { value: "yesterday", label: "Yesterday" },
    { value: "thisWeek", label: "This Week" },
    { value: "thisMonth", label: "This Month" },
];

const DashboardSkeleton: React.FC = () => (
    <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-[120px] rounded-2xl bg-white/70" />
            ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-[320px] rounded-2xl bg-white/70" />
            ))}
        </div>
    </div>
);

const RestaurantAnalyticsDashboard: React.FC = () => {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [loadingRestaurants, setLoadingRestaurants] = useState(false);
    const [data, setData] = useState<AnalyticsSummary | null>(null);
    const [timeFilter, setTimeFilter] = useState<TimeFilter>("today");
    const [dateRange, setDateRange] = useState<DateRange>({ from: undefined, to: undefined });
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
    const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>("");
    const [activeTab, setActiveTab] = useState("overview");

    const selectedRestaurant = restaurants.find((restaurant) => restaurant.id === selectedRestaurantId) || null;

    const fetchRestaurants = useCallback(async () => {
        setLoadingRestaurants(true);
        try {
            const response = await getRestaurants({ is_active: true, limit: 500 });
            if (!response.success || !response.data) {
                throw new Error(response.error || "Failed to load restaurants");
            }

            const list = response.data;
            setRestaurants(list);

            const stored = localStorage.getItem("pos_current_restaurant");
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    if (parsed?.id && list.some((restaurant) => restaurant.id === parsed.id)) {
                        setSelectedRestaurantId(parsed.id);
                        return;
                    }
                } catch {
                    // Ignore malformed localStorage value.
                }
            }

            if (list.length > 0) {
                setSelectedRestaurantId((current) => current || list[0].id);
            }
        } catch (error: any) {
            toast({
                title: "Restaurants error",
                description: error.message || "Failed to load restaurants",
                variant: "destructive",
            });
        } finally {
            setLoadingRestaurants(false);
        }
    }, [toast]);

    const fetchAnalytics = useCallback(async () => {
        if (!selectedRestaurantId) return;
        const { start, end } = getRangeDates(timeFilter, dateRange);
        if (timeFilter === "custom" && (!dateRange.from || !dateRange.to)) return;

        setLoading(true);
        try {
            const response = await getAnalyticsSummary(selectedRestaurantId, start, end);
            if (!response.success || !response.data) {
                throw new Error(response.error || "Failed to load analytics");
            }
            setData(response.data);
        } catch (error: any) {
            setData(null);
            toast({
                title: "Analytics error",
                description: error.message || "Failed to load analytics",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    }, [selectedRestaurantId, timeFilter, dateRange, toast]);

    useEffect(() => {
        fetchRestaurants();
    }, [fetchRestaurants]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    const getDateRangeText = () => {
        switch (timeFilter) {
            case "today":
                return "Today";
            case "yesterday":
                return "Yesterday";
            case "thisWeek":
                return "This Week";
            case "thisMonth":
                return "This Month";
            case "custom":
                if (dateRange.from && dateRange.to) {
                    return `${format(dateRange.from, "MMM dd")} - ${format(dateRange.to, "MMM dd")}`;
                }
                if (dateRange.from) {
                    return `From ${format(dateRange.from, "MMM dd")}`;
                }
                return "Custom Range";
            default:
                return "Today";
        }
    };

    const handleTimeFilterChange = (filter: TimeFilter) => {
        setTimeFilter(filter);
        if (filter !== "custom") {
            setDateRange({ from: undefined, to: undefined });
        }
    };

    return (
        <PermissionGuard module="restaurant_analytics" action="view">
        <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(34,197,94,0.16),_transparent_32%),linear-gradient(180deg,_#f3fff6_0%,_#ecfdf3_45%,_#f8fffb_100%)]">
            <div className="sticky top-0 z-20 border-b border-emerald-200/80 bg-white/85 backdrop-blur-xl">
                <div className="px-4 sm:px-6 py-4 sm:py-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="flex items-start gap-3">
                            <div className="rounded-2xl bg-gradient-to-br from-emerald-500 via-green-600 to-lime-500 p-3 shadow-lg shadow-emerald-500/20">
                                <Trees className="h-6 w-6 text-white" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-emerald-950">Restaurant Analytics</h1>
                                <p className="text-sm text-emerald-700/80">
                                    Green-theme analytics view with restaurant switcher for multi-restaurant reporting.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
                                <Activity className="mr-1 h-3 w-3" />
                                Live
                            </Badge>
                            <Badge variant="outline" className="border-lime-300 bg-lime-50 text-lime-800">
                                <CalendarDays className="mr-1 h-3 w-3" />
                                {getDateRangeText()}
                            </Badge>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={fetchAnalytics}
                                disabled={loading || !selectedRestaurantId}
                                className="border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"
                            >
                                <RefreshCcw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                                Refresh
                            </Button>
                        </div>
                    </div>

                    <div className="mt-4 grid gap-3 xl:grid-cols-[minmax(260px,360px)_1fr]">
                        <div className="rounded-2xl border border-emerald-200 bg-white/90 p-3 shadow-sm">
                            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
                                <Store className="h-3.5 w-3.5" />
                                Restaurant
                            </div>
                            <Select value={selectedRestaurantId} onValueChange={setSelectedRestaurantId}>
                                <SelectTrigger className="h-11 border-emerald-200 bg-emerald-50/50 text-emerald-950">
                                    <SelectValue placeholder={loadingRestaurants ? "Loading restaurants..." : "Select restaurant"} />
                                </SelectTrigger>
                                <SelectContent>
                                    {restaurants.map((restaurant) => (
                                        <SelectItem key={restaurant.id} value={restaurant.id}>
                                            {restaurant.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {selectedRestaurant && (
                                <div className="mt-2 text-xs text-emerald-700/75">
                                    {selectedRestaurant.code ? `${selectedRestaurant.code} • ` : ""}
                                    {selectedRestaurant.city || selectedRestaurant.type || "Restaurant"}
                                </div>
                            )}
                        </div>

                        <div className="flex flex-col gap-3">
                            <div className="flex items-center gap-2 w-full overflow-x-auto pb-1 scrollbar-hide">
                                <Filter className="h-4 w-4 flex-shrink-0 text-emerald-500" />
                                <div className="flex gap-1.5 flex-shrink-0">
                                    {timeFilterButtons.map((button) => (
                                        <Button
                                            key={button.value}
                                            size="sm"
                                            variant={timeFilter === button.value ? "default" : "ghost"}
                                            className={timeFilter === button.value
                                                ? "rounded-full bg-emerald-700 text-white hover:bg-emerald-700"
                                                : "rounded-full text-emerald-700 hover:bg-emerald-100"}
                                            onClick={() => handleTimeFilterChange(button.value)}
                                        >
                                            {button.label}
                                        </Button>
                                    ))}
                                    <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                size="sm"
                                                variant={timeFilter === "custom" ? "default" : "ghost"}
                                                className={timeFilter === "custom"
                                                    ? "rounded-full bg-emerald-700 text-white hover:bg-emerald-700"
                                                    : "rounded-full text-emerald-700 hover:bg-emerald-100"}
                                                onClick={() => {
                                                    handleTimeFilterChange("custom");
                                                    setIsCalendarOpen(true);
                                                }}
                                            >
                                                <CalendarDays className="mr-1 h-3.5 w-3.5" />
                                                Custom
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                            <Calendar
                                                initialFocus
                                                mode="range"
                                                defaultMonth={dateRange.from}
                                                selected={dateRange}
                                                onSelect={(range) => {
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

                            <div className="w-full overflow-x-auto pb-1 scrollbar-hide">
                                <div className="inline-flex rounded-2xl border border-emerald-200 bg-white/80 p-1 shadow-sm">
                                    {tabConfig.map((tab) => (
                                        <button
                                            key={tab.value}
                                            type="button"
                                            onClick={() => setActiveTab(tab.value)}
                                            className={activeTab === tab.value
                                                ? "flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm"
                                                : "flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"}
                                        >
                                            <tab.icon className="h-3.5 w-3.5" />
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="px-4 sm:px-6 py-6">
                {loading && !data ? (
                    <DashboardSkeleton />
                ) : !selectedRestaurantId ? (
                    <div className="flex h-[55vh] flex-col items-center justify-center rounded-3xl border border-dashed border-emerald-300 bg-white/70 text-emerald-700">
                        <Store className="mb-4 h-14 w-14 opacity-40" />
                        <p className="text-lg font-semibold">Select a restaurant</p>
                        <p className="mt-1 text-sm text-emerald-700/70">Choose a restaurant above to load analytics.</p>
                    </div>
                ) : !data ? (
                    <div className="flex h-[55vh] flex-col items-center justify-center rounded-3xl border border-dashed border-emerald-300 bg-white/70 text-emerald-700">
                        <BarChart3 className="mb-4 h-14 w-14 opacity-40" />
                        <p className="text-lg font-semibold">No analytics data</p>
                        <p className="mt-1 text-sm text-emerald-700/70">Try another restaurant or date range.</p>
                    </div>
                ) : (
                    <div className="relative">
                        {loading && (
                            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-white/45 backdrop-blur-[2px]">
                                <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-4 py-2 shadow-lg">
                                    <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                                    <span className="text-sm font-medium text-emerald-700">Refreshing analytics...</span>
                                </div>
                            </div>
                        )}

                        <AnimatePresence mode="wait">
                            <motion.div
                                key={`${activeTab}-${selectedRestaurantId}`}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -8 }}
                                transition={{ duration: 0.18 }}
                            >
                                {activeTab === "overview" && <OverviewTab data={data} />}
                                {activeTab === "sales" && <SalesTab data={data} />}
                                {activeTab === "menu" && <MenuTab data={data} />}
                                {activeTab === "staff" && <StaffTab data={data} />}
                                {activeTab === "kitchen" && <KitchenTab data={data} />}
                            </motion.div>
                        </AnimatePresence>
                    </div>
                )}
            </div>
        </div>
        </PermissionGuard>
    );
};

export default RestaurantAnalyticsDashboard;
