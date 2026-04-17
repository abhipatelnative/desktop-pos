import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfDay,
  endOfDay,
  eachDayOfInterval,
} from 'date-fns';
import { DateRange } from 'react-day-picker';
import {
  BarChart3,
  CalendarDays,
  Filter,
  Building2,
  UtensilsCrossed,
  RefreshCcw,
  TrendingUp,
  ClipboardList,
  BedDouble,
  Users,
  CheckCircle2,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { getAnalyticsSummary, getRestaurants, AnalyticsSummary, Restaurant } from '@/services/posApi';
import { getReportSummary } from '@/services/orderApi';
import { useToast } from '@/hooks/use-toast';
import { useNavigate } from 'react-router-dom';

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);

const statusColors: Record<string, string> = {
  booked: '#10b981',
  confirmed: '#10b981',
  checked_in: '#3b82f6',
  checked_out: '#6366f1',
  cancelled: '#ef4444',
  pending: '#f59e0b',
  unknown: '#94a3b8',
};

const palette = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];
const ALL_RESTAURANTS_VALUE = 'all';

type TrendPoint = { date: string; label: string; count: number };
type StatusDatum = { name: string; value: number; color: string };

const formatCompactNumber = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    notation: 'compact',
    maximumFractionDigits: value >= 100000 ? 1 : 0,
  }).format(value || 0);

const ChartEmptyState = ({ message }: { message: string }) => (
  <div className="flex h-64 items-center justify-center text-sm text-slate-500">{message}</div>
);

const PieLegendList = ({
  data,
  valueFormatter = (value: number) => value.toString(),
}: {
  data: StatusDatum[];
  valueFormatter?: (value: number) => string;
}) => {
  const total = data.reduce((sum, entry) => sum + entry.value, 0);

  return (
    <div className="mt-4 space-y-2">
      {data.map((entry) => {
        const share = total > 0 ? Math.round((entry.value / total) * 100) : 0;

        return (
          <div
            key={entry.name}
            className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2"
          >
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="text-sm capitalize text-slate-600">{entry.name}</span>
            </div>
            <div className="text-right">
              <div className="text-sm font-semibold text-[#1e2a23]">{valueFormatter(entry.value)}</div>
              <div className="text-xs text-slate-400">{share}%</div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

const getRowDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const buildDailySeries = (
  rows: Array<{ created_at?: string | null; check_in_date?: string | null }>,
  start: Date,
  end: Date,
  dateSelector: (row: { created_at?: string | null; check_in_date?: string | null }) => string | null | undefined =
    (row) => row.created_at
): TrendPoint[] => {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const rowDate = getRowDate(dateSelector(row));
    if (!rowDate) return;
    const key = format(rowDate, 'yyyy-MM-dd');
    counts.set(key, (counts.get(key) || 0) + 1);
  });

  return eachDayOfInterval({ start, end }).map((day) => {
    const key = format(day, 'yyyy-MM-dd');
    return {
      date: key,
      label: format(day, 'MMM dd'),
      count: counts.get(key) || 0,
    };
  });
};

const getDefaultRange = (): DateRange => {
  const today = new Date();
  return {
    from: startOfMonth(today),
    to: endOfMonth(today),
  };
};

const createEmptyAnalyticsSummary = (): AnalyticsSummary => ({
  kpis: {
    totalRevenue: 0,
    billedRevenue: 0,
    unbilledRevenue: 0,
    netRevenue: 0,
    totalTax: 0,
    totalSubtotal: 0,
    totalBills: 0,
    totalOrders: 0,
    billedOrders: 0,
    printedOrders: 0,
    unbilledOrders: 0,
    avgOrderValue: 0,
    tableTurnover: 0,
    totalDiscount: 0,
    totalCovers: 0,
    revenuePerCover: 0,
    peakHour: '',
  },
  comparison: {
    revenueChange: 0,
    billsChange: 0,
    ordersChange: 0,
    avgOrderChange: 0,
  },
  orderTypeBreakdown: [],
  hourlyTrend: [],
  dailySales: [],
  topItems: [],
  bottomItems: [],
  categoryBreakdown: [],
  paymentMethods: [],
  staffLeaderboard: [],
  cancellations: {
    totalCancelledQty: 0,
    totalCancelledValue: 0,
    cancelRate: 0,
    topReasons: [],
    topItems: [],
  },
  discounts: {
    totalDiscount: 0,
    discountRate: 0,
    ordersWithDiscount: 0,
    topReasons: [],
  },
  kitchen: {
    avgPrepTimeMin: 0,
    completedOrders: 0,
    pendingOrders: 0,
    activelyPreparing: 0,
    departmentMetrics: [],
  },
});

const isDemoRestaurant = (restaurant: Pick<Restaurant, 'name'>) =>
  restaurant.name?.trim().toLowerCase() === 'demo';

const average = (values: number[]) =>
  values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

const mergeAnalyticsSummaries = (summaries: AnalyticsSummary[]): AnalyticsSummary => {
  if (summaries.length === 0) {
    return createEmptyAnalyticsSummary();
  }

  const merged = createEmptyAnalyticsSummary();
  const hourlyTrendMap = new Map<string, { hour: string; orders: number; revenue: number }>();
  const dailySalesMap = new Map<string, { date: string; label: string; orders: number; revenue: number }>();
  const orderTypeMap = new Map<string, { type: string; label: string; orders: number; revenue: number; color: string }>();
  const topItemsMap = new Map<string, { name: string; orders: number; revenue: number; itemId?: string }>();
  const categoryMap = new Map<string, { name: string; orders: number; revenue: number; color: string }>();
  const paymentMap = new Map<string, { name: string; amount: number; value: number; color: string }>();
  const staffMap = new Map<string, { name: string; orders: number; revenue: number; billsSettled: number }>();
  const cancelReasonMap = new Map<string, { reason: string; count: number }>();
  const cancelItemsMap = new Map<string, { name: string; count: number; value: number }>();
  const discountReasonsMap = new Map<string, { reason: string; count: number; total: number }>();
  const departmentMetricsMap = new Map<
    string,
    { name: string; totalTickets: number; servedTickets: number; avgTurnMinWeighted: number }
  >();

  summaries.forEach((summary) => {
    merged.kpis.totalRevenue += summary.kpis.totalRevenue || 0;
    merged.kpis.billedRevenue += summary.kpis.billedRevenue || 0;
    merged.kpis.unbilledRevenue += summary.kpis.unbilledRevenue || 0;
    merged.kpis.netRevenue += summary.kpis.netRevenue || 0;
    merged.kpis.totalTax += summary.kpis.totalTax || 0;
    merged.kpis.totalSubtotal += summary.kpis.totalSubtotal || 0;
    merged.kpis.totalOrders += summary.kpis.totalOrders || 0;
    merged.kpis.billedOrders += summary.kpis.billedOrders || 0;
    merged.kpis.printedOrders += summary.kpis.printedOrders || 0;
    merged.kpis.unbilledOrders += summary.kpis.unbilledOrders || 0;
    merged.kpis.totalDiscount += summary.kpis.totalDiscount || 0;
    merged.kpis.totalCovers += summary.kpis.totalCovers || 0;

    merged.cancellations.totalCancelledQty += summary.cancellations.totalCancelledQty || 0;
    merged.cancellations.totalCancelledValue += summary.cancellations.totalCancelledValue || 0;

    merged.discounts.totalDiscount += summary.discounts.totalDiscount || 0;
    merged.discounts.ordersWithDiscount += summary.discounts.ordersWithDiscount || 0;

    merged.kitchen.completedOrders += summary.kitchen.completedOrders || 0;
    merged.kitchen.pendingOrders += summary.kitchen.pendingOrders || 0;
    merged.kitchen.activelyPreparing += summary.kitchen.activelyPreparing || 0;

    summary.hourlyTrend.forEach((point) => {
      const existing = hourlyTrendMap.get(point.hour) || { hour: point.hour, orders: 0, revenue: 0 };
      existing.orders += point.orders || 0;
      existing.revenue += point.revenue || 0;
      hourlyTrendMap.set(point.hour, existing);
    });

    summary.dailySales.forEach((point) => {
      const existing = dailySalesMap.get(point.date) || {
        date: point.date,
        label: point.label,
        orders: 0,
        revenue: 0,
      };
      existing.orders += point.orders || 0;
      existing.revenue += point.revenue || 0;
      dailySalesMap.set(point.date, existing);
    });

    summary.orderTypeBreakdown.forEach((entry) => {
      const key = entry.type || entry.label;
      const existing = orderTypeMap.get(key) || {
        type: entry.type,
        label: entry.label,
        orders: 0,
        revenue: 0,
        color: entry.color,
      };
      existing.orders += entry.orders || 0;
      existing.revenue += entry.revenue || 0;
      orderTypeMap.set(key, existing);
    });

    summary.topItems.forEach((item) => {
      const key = item.itemId || item.name;
      const existing = topItemsMap.get(key) || {
        name: item.name,
        orders: 0,
        revenue: 0,
        itemId: item.itemId,
      };
      existing.orders += item.orders || 0;
      existing.revenue += item.revenue || 0;
      topItemsMap.set(key, existing);
    });

    summary.categoryBreakdown.forEach((entry) => {
      const key = entry.name;
      const existing = categoryMap.get(key) || {
        name: entry.name,
        orders: 0,
        revenue: 0,
        color: entry.color,
      };
      existing.orders += entry.orders || 0;
      existing.revenue += entry.revenue || 0;
      categoryMap.set(key, existing);
    });

    summary.paymentMethods.forEach((entry) => {
      const key = entry.name;
      const existing = paymentMap.get(key) || {
        name: entry.name,
        amount: 0,
        value: 0,
        color: entry.color,
      };
      existing.amount += entry.amount || 0;
      existing.value += entry.value || 0;
      paymentMap.set(key, existing);
    });

    summary.staffLeaderboard.forEach((entry) => {
      const key = entry.name;
      const existing = staffMap.get(key) || {
        name: entry.name,
        orders: 0,
        revenue: 0,
        billsSettled: 0,
      };
      existing.orders += entry.orders || 0;
      existing.revenue += entry.revenue || 0;
      existing.billsSettled += entry.billsSettled || 0;
      staffMap.set(key, existing);
    });

    summary.cancellations.topReasons.forEach((entry) => {
      const existing = cancelReasonMap.get(entry.reason) || { reason: entry.reason, count: 0 };
      existing.count += entry.count || 0;
      cancelReasonMap.set(entry.reason, existing);
    });

    summary.cancellations.topItems.forEach((entry) => {
      const existing = cancelItemsMap.get(entry.name) || { name: entry.name, count: 0, value: 0 };
      existing.count += entry.count || 0;
      existing.value += entry.value || 0;
      cancelItemsMap.set(entry.name, existing);
    });

    summary.discounts.topReasons.forEach((entry) => {
      const existing = discountReasonsMap.get(entry.reason) || { reason: entry.reason, count: 0, total: 0 };
      existing.count += entry.count || 0;
      existing.total += entry.total || 0;
      discountReasonsMap.set(entry.reason, existing);
    });

    summary.kitchen.departmentMetrics.forEach((entry) => {
      const existing = departmentMetricsMap.get(entry.name) || {
        name: entry.name,
        totalTickets: 0,
        servedTickets: 0,
        avgTurnMinWeighted: 0,
      };
      existing.totalTickets += entry.totalTickets || 0;
      existing.servedTickets += entry.servedTickets || 0;
      existing.avgTurnMinWeighted += (entry.avgTurnMin || 0) * (entry.servedTickets || entry.totalTickets || 1);
      departmentMetricsMap.set(entry.name, existing);
    });
  });

  merged.hourlyTrend = Array.from(hourlyTrendMap.values()).sort((a, b) => a.hour.localeCompare(b.hour));
  merged.dailySales = Array.from(dailySalesMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  merged.orderTypeBreakdown = Array.from(orderTypeMap.values())
    .map((entry) => ({
      ...entry,
      percentage: merged.kpis.totalOrders > 0 ? (entry.orders / merged.kpis.totalOrders) * 100 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const mergedItems = Array.from(topItemsMap.values()).map((entry) => ({
    ...entry,
    percentage: merged.kpis.totalRevenue > 0 ? (entry.revenue / merged.kpis.totalRevenue) * 100 : 0,
  }));

  merged.topItems = [...mergedItems].sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  merged.bottomItems = [...mergedItems]
    .sort((a, b) => a.revenue - b.revenue)
    .slice(0, 10)
    .map(({ itemId, ...entry }) => entry);
  merged.categoryBreakdown = Array.from(categoryMap.values()).sort((a, b) => b.revenue - a.revenue);
  merged.paymentMethods = Array.from(paymentMap.values()).sort((a, b) => b.amount - a.amount);
  merged.staffLeaderboard = Array.from(staffMap.values()).sort((a, b) => b.revenue - a.revenue);
  merged.cancellations.topReasons = Array.from(cancelReasonMap.values()).sort((a, b) => b.count - a.count).slice(0, 10);
  merged.cancellations.topItems = Array.from(cancelItemsMap.values()).sort((a, b) => b.value - a.value).slice(0, 10);
  merged.discounts.topReasons = Array.from(discountReasonsMap.values()).sort((a, b) => b.total - a.total).slice(0, 10);
  merged.kitchen.departmentMetrics = Array.from(departmentMetricsMap.values())
    .map((entry) => ({
      name: entry.name,
      totalTickets: entry.totalTickets,
      servedTickets: entry.servedTickets,
      avgTurnMin:
        entry.servedTickets > 0 ? entry.avgTurnMinWeighted / entry.servedTickets : entry.totalTickets > 0 ? entry.avgTurnMinWeighted / entry.totalTickets : 0,
    }))
    .sort((a, b) => b.totalTickets - a.totalTickets);

  merged.kpis.avgOrderValue =
    merged.kpis.totalOrders > 0 ? merged.kpis.totalRevenue / merged.kpis.totalOrders : 0;
  merged.kpis.revenuePerCover =
    merged.kpis.totalCovers > 0 ? merged.kpis.totalRevenue / merged.kpis.totalCovers : 0;
  merged.kpis.tableTurnover = average(summaries.map((summary) => summary.kpis.tableTurnover || 0));
  merged.kpis.peakHour =
    merged.hourlyTrend.reduce(
      (best, entry) => (entry.orders > best.orders ? entry : best),
      merged.hourlyTrend[0] || { hour: '', orders: 0, revenue: 0 }
    ).hour || '';

  merged.comparison.revenueChange = average(summaries.map((summary) => summary.comparison.revenueChange || 0));
  merged.comparison.ordersChange = average(summaries.map((summary) => summary.comparison.ordersChange || 0));
  merged.comparison.avgOrderChange = average(summaries.map((summary) => summary.comparison.avgOrderChange || 0));

  merged.cancellations.cancelRate =
    merged.kpis.totalOrders > 0 ? (merged.cancellations.totalCancelledQty / merged.kpis.totalOrders) * 100 : 0;
  merged.discounts.discountRate =
    merged.kpis.totalRevenue > 0 ? (merged.discounts.totalDiscount / merged.kpis.totalRevenue) * 100 : 0;
  merged.kitchen.avgPrepTimeMin =
    merged.kitchen.completedOrders > 0
      ? summaries.reduce(
          (sum, summary) => sum + (summary.kitchen.avgPrepTimeMin || 0) * (summary.kitchen.completedOrders || 0),
          0
        ) / merged.kitchen.completedOrders
      : 0;

  return merged;
};

const AdminDashboard: React.FC = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [properties, setProperties] = useState<Array<{ id: string; name: string; is_active?: boolean }>>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRestaurant, setLoadingRestaurant] = useState(false);

  const [draftRange, setDraftRange] = useState<DateRange>(getDefaultRange());
  const [draftProperty, setDraftProperty] = useState<string>('all');
  const [draftRestaurant, setDraftRestaurant] = useState<string>(ALL_RESTAURANTS_VALUE);

  const [filters, setFilters] = useState(() => ({
    range: getDefaultRange(),
    property: '',
    restaurant: ALL_RESTAURANTS_VALUE,
  }));

  const [propertyTrend, setPropertyTrend] = useState<TrendPoint[]>([]);
  const [roomTrend, setRoomTrend] = useState<TrendPoint[]>([]);
  const [propertyStatus, setPropertyStatus] = useState<Array<{ name: string; value: number; color: string }>>([]);
  const [roomStatus, setRoomStatus] = useState<Array<{ name: string; value: number; color: string }>>([]);
  const [recentPropertyBookings, setRecentPropertyBookings] = useState<any[]>([]);
  const [recentRoomBookings, setRecentRoomBookings] = useState<any[]>([]);

  const [propertyStats, setPropertyStats] = useState({
    totalBookings: 0,
    activeBookings: 0,
    revenue: 0,
  });

  const [roomStats, setRoomStats] = useState({
    totalBookings: 0,
    checkedIn: 0,
    cancelled: 0,
    revenue: 0,
  });

  const [restaurantSummary, setRestaurantSummary] = useState<AnalyticsSummary | null>(null);
  const [restaurantBillCount, setRestaurantBillCount] = useState<number | null>(null);

  const activePropertiesCount = useMemo(
    () => properties.filter((p) => p.is_active !== false).length,
    [properties]
  );

  const applyFilters = () => {
    setFilters({
      range: draftRange,
      property: draftProperty === 'all' ? '' : draftProperty,
      restaurant: draftRestaurant,
    });
  };

  const resetFilters = () => {
    const defaultRange = getDefaultRange();
    setDraftRange(defaultRange);
    setDraftProperty('all');
    setDraftRestaurant(ALL_RESTAURANTS_VALUE);
    setFilters({
      range: defaultRange,
      property: '',
      restaurant: ALL_RESTAURANTS_VALUE,
    });
  };

  const selectedProperty = useMemo(
    () => (filters.property ? properties.find((p) => p.id === filters.property) : undefined),
    [filters.property, properties]
  );

  const selectedPropertyName = selectedProperty?.name || '';

  const rangeLabel = useMemo(() => {
    if (!filters.range.from || !filters.range.to) return 'Select range';
    const startLabel = format(filters.range.from, 'MMM dd');
    const endLabel = format(filters.range.to, 'MMM dd');
    return startLabel === endLabel ? startLabel : `${startLabel} - ${endLabel}`;
  }, [filters.range]);

  const fetchProperties = useCallback(async () => {
    const { data, error } = await supabase
      .from('properties_admin')
      .select('id, name, is_active')
      .eq('is_deleted', false)
      .order('name');

    if (error) {
      console.error('Error fetching properties:', error);
      return;
    }

    setProperties(data || []);
  }, []);

  const fetchRestaurants = useCallback(async () => {
    const response = await getRestaurants({ is_active: true, limit: 500 });
    if (!response.success) {
      const errorText = (response.error || '').toLowerCase();
      const isConnectionIssue =
        errorText.includes('failed to fetch') ||
        errorText.includes('connection') ||
        errorText.includes('network');

      toast({
        title: isConnectionIssue ? 'POS backend unavailable' : 'Restaurants error',
        description: isConnectionIssue
          ? 'Restaurant analytics is temporarily unavailable because the POS backend is offline.'
          : response.error || 'Failed to load restaurants',
        variant: isConnectionIssue ? 'default' : 'destructive',
      });
      setRestaurants([]);
      return;
    }
    setRestaurants((response.data || []).filter((restaurant) => !isDemoRestaurant(restaurant)));
  }, [toast]);

  const fetchDashboardData = useCallback(async () => {
    if (!filters.range.from || !filters.range.to) return;

    setLoading(true);
    const start = startOfDay(filters.range.from);
    const end = endOfDay(filters.range.to);
    const startIso = start.toISOString();
    const endIso = end.toISOString();
    const startDate = format(start, 'yyyy-MM-dd');
    const endDate = format(end, 'yyyy-MM-dd');

    try {
      let propertyQuery = supabase
        .from('property_bookings')
        .select('id, status, created_at, property_name, customer_name, check_in_date')
        .gte('created_at', startIso)
        .lte('created_at', endIso);

      if (selectedPropertyName) {
        propertyQuery = propertyQuery.eq('property_name', selectedPropertyName);
      }

      const propertyRes = await propertyQuery;
      if (propertyRes.error) throw propertyRes.error;

      const propertyBookings = propertyRes.data || [];

      const roomBookings = await (async () => {
        let roomQuery = supabase
          .from('room_bookings')
          .select('id, status, created_at, property_name, guest_name, room_number, check_in_date, room_id')
          .gte('check_in_date', startDate)
          .lte('check_in_date', endDate);

        if (selectedPropertyName) {
          roomQuery = roomQuery.eq('property_name', selectedPropertyName);
        }

        const roomRes = await roomQuery;
        if (!roomRes.error) return roomRes.data || [];

        const errorMessage = roomRes.error?.message || '';
        const missingColumn =
          errorMessage.includes('property_name') ||
          errorMessage.includes('column') ||
          roomRes.error.code === '42703';

        if (missingColumn) {
          let fallbackQuery = supabase
            .from('room_bookings')
            .select('id, status, created_at, guest_name, check_in_date, room_id, rooms(id, room_number, property_id, properties_admin(name))')
            .gte('check_in_date', startDate)
            .lte('check_in_date', endDate);

          if (filters.property) {
            fallbackQuery = fallbackQuery.eq('rooms.property_id', filters.property);
          }

          const fallbackRes = await fallbackQuery;
          if (!fallbackRes.error) {
            return (fallbackRes.data || []).map((row: any) => ({
              ...row,
              room_number: row.rooms?.room_number || row.room_number || '',
              property_name: row.rooms?.properties_admin?.name || '',
            }));
          }

          // Last-resort fallback: fetch room_bookings then map rooms manually
          const rawRes = await supabase
            .from('room_bookings')
            .select('id, status, created_at, guest_name, check_in_date, room_id')
            .gte('check_in_date', startDate)
            .lte('check_in_date', endDate);

          if (rawRes.error) throw rawRes.error;

          let rows = rawRes.data || [];
          const roomIds = rows.map((r: any) => r.room_id).filter(Boolean);
          if (roomIds.length > 0) {
            const roomsRes = await supabase
              .from('rooms')
              .select('id, property_id, properties_admin(name)')
              .in('id', roomIds);

            if (!roomsRes.error) {
              const roomMap = new Map<string, any>();
              (roomsRes.data || []).forEach((room: any) => {
                roomMap.set(room.id, room);
              });

              rows = rows.map((row: any) => ({
                ...row,
                room_number: roomMap.get(row.room_id)?.room_number || '',
                property_name: roomMap.get(row.room_id)?.properties_admin?.name || '',
              }));

              if (filters.property) {
                rows = rows.filter((row: any) => roomMap.get(row.room_id)?.property_id === filters.property);
              }
            }
          }

          return rows;
        }

        throw roomRes.error;
      })();

      const propertyStatusMap: Record<string, number> = {};
      propertyBookings.forEach((b: any) => {
        const key = (b.status || 'unknown').toLowerCase();
        propertyStatusMap[key] = (propertyStatusMap[key] || 0) + 1;
      });

      const roomStatusMap: Record<string, number> = {};
      roomBookings.forEach((b: any) => {
        const key = (b.status || 'unknown').toLowerCase();
        roomStatusMap[key] = (roomStatusMap[key] || 0) + 1;
      });

      setPropertyStatus(
        Object.entries(propertyStatusMap).map(([name, value], index) => ({
          name: name.replace(/_/g, ' '),
          value,
          color: statusColors[name] || palette[index % palette.length],
        }))
      );

      setRoomStatus(
        Object.entries(roomStatusMap).map(([name, value], index) => ({
          name: name.replace(/_/g, ' '),
          value,
          color: statusColors[name] || palette[index % palette.length],
        }))
      );

      const activePropertyBookings = propertyBookings.filter((b: any) =>
        ['booked', 'checked_in'].includes((b.status || '').toLowerCase())
      ).length;

      const checkedInRooms = roomBookings.filter((b: any) => (b.status || '').toLowerCase() === 'checked_in').length;
      const cancelledRooms = roomBookings.filter((b: any) => (b.status || '').toLowerCase() === 'cancelled').length;

      let roomRevenue = 0;
      const bookingIds = roomBookings.map((b: any) => b.id).filter(Boolean);
      if (bookingIds.length > 0) {
        const billingRes = await supabase
          .from('room_billing')
          .select('final_amount, booking_id')
          .in('booking_id', bookingIds);

        if (!billingRes.error) {
          roomRevenue = (billingRes.data || []).reduce(
            (sum: number, row: any) => sum + (Number(row.final_amount) || 0),
            0
          );
        }
      }

      setPropertyTrend(buildDailySeries(propertyBookings, start, end));
      setRoomTrend(buildDailySeries(roomBookings, start, end, (row) => row.check_in_date));

      const recentProperty = [...propertyBookings]
        .sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
        .slice(0, 5);

      const recentRoom = [...roomBookings]
        .sort(
          (a: any, b: any) =>
            new Date(b.check_in_date || b.created_at || 0).getTime() -
            new Date(a.check_in_date || a.created_at || 0).getTime()
        )
        .slice(0, 5);

      setRecentPropertyBookings(recentProperty);
      setRecentRoomBookings(recentRoom);

      setPropertyStats((prev) => ({
        ...prev,
        totalBookings: propertyBookings.length,
        activeBookings: activePropertyBookings,
      }));

      setRoomStats({
        totalBookings: roomBookings.length,
        checkedIn: checkedInRooms,
        cancelled: cancelledRooms,
        revenue: roomRevenue,
      });

      // Property revenue from billing if available
      const billingQuery = supabase
        .from('property_billing')
        .select('final_amount, created_at, property_bookings(property_name)')
        .gte('created_at', startIso)
        .lte('created_at', endIso);

      if (selectedPropertyName) {
        billingQuery.eq('property_bookings.property_name', selectedPropertyName);
      }

      const billingRes = await billingQuery;
      if (!billingRes.error) {
        const revenue = (billingRes.data || []).reduce(
          (sum: number, row: any) => sum + (Number(row.final_amount) || 0),
          0
        );
        setPropertyStats((prev) => ({ ...prev, revenue }));
      } else {
        setPropertyStats((prev) => ({ ...prev, revenue: 0 }));
      }
    } catch (error: any) {
      console.error('Error fetching admin dashboard data:', error);
      toast({
        title: 'Dashboard error',
        description: error?.message || 'Failed to load dashboard data',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [filters, toast, selectedPropertyName]);

  const fetchRestaurantAnalytics = useCallback(async () => {
    if (!filters.range.from || !filters.range.to) return;
    const restaurantIds =
      filters.restaurant === ALL_RESTAURANTS_VALUE
        ? restaurants.map((restaurant) => restaurant.id)
        : restaurants.some((restaurant) => restaurant.id === filters.restaurant)
          ? [filters.restaurant]
          : [];

    if (restaurantIds.length === 0) {
      setRestaurantSummary(null);
      setRestaurantBillCount(null);
      return;
    }

    const start = format(filters.range.from, 'yyyy-MM-dd');
    const end = format(filters.range.to, 'yyyy-MM-dd');

    setLoadingRestaurant(true);
    try {
      const responses = await Promise.all(
        restaurantIds.map((restaurantId) =>
          Promise.all([getAnalyticsSummary(restaurantId, start, end), getReportSummary(restaurantId, start, end)])
        )
      );

      const summaries: AnalyticsSummary[] = [];
      let totalBillCount = 0;

      responses.forEach(([analyticsResponse, summaryResponse]) => {
        if (!analyticsResponse.success || !analyticsResponse.data) {
          throw new Error(analyticsResponse.error || 'Failed to load restaurant analytics');
        }

        summaries.push(analyticsResponse.data);

        if (summaryResponse.success && summaryResponse.data?.totals?.totalOrders !== undefined) {
          totalBillCount += Number(summaryResponse.data.totals.totalOrders) || 0;
        }
      });

      setRestaurantSummary(mergeAnalyticsSummaries(summaries));
      setRestaurantBillCount(totalBillCount);
    } catch (error: any) {
      setRestaurantSummary(null);
      setRestaurantBillCount(null);
      toast({
        title: 'Restaurant analytics error',
        description: error.message || 'Failed to load restaurant analytics',
        variant: 'destructive',
      });
    } finally {
      setLoadingRestaurant(false);
    }
  }, [filters, restaurants, toast]);

  useEffect(() => {
    fetchProperties();
    fetchRestaurants();
  }, [fetchProperties, fetchRestaurants]);

  useEffect(() => {
    fetchDashboardData();
    fetchRestaurantAnalytics();
  }, [fetchDashboardData, fetchRestaurantAnalytics]);

  const restaurantRevenue = restaurantSummary?.kpis.totalRevenue || 0;
  // restaurantBillCount comes directly from pos_bills (same query as POS Sales Report)
  const restaurantOrders = restaurantBillCount ?? 0;
  const restaurantUnbilled = restaurantSummary?.kpis.unbilledOrders || 0;
  const bookingComparisonData = useMemo(() => {
    const roomTrendMap = new Map(roomTrend.map((point) => [point.date, point.count]));

    return propertyTrend.map((point) => ({
      ...point,
      propertyBookings: point.count,
      roomBookings: roomTrendMap.get(point.date) || 0,
    }));
  }, [propertyTrend, roomTrend]);

  const restaurantDailyPerformance = useMemo(
    () =>
      (restaurantSummary?.dailySales || []).map((point) => ({
        ...point,
        revenueLabel: formatCurrency(point.revenue),
      })),
    [restaurantSummary]
  );

  const restaurantHourlyData = useMemo(() => restaurantSummary?.hourlyTrend || [], [restaurantSummary]);

  const restaurantPaymentData = useMemo(
    () =>
      (restaurantSummary?.paymentMethods || [])
        .filter((entry) => entry.amount > 0 || entry.value > 0)
        .map((entry, index) => ({
          name: entry.name,
          value: entry.amount,
          color: entry.color || palette[index % palette.length],
        })),
    [restaurantSummary]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#1e2a23]">Admin Analytics Dashboard</h1>
          <p className="text-sm text-slate-600">Monitor property, room, and restaurant performance in one view.</p>
        </div>
        <Badge variant="outline" className="w-fit border-[#81928d]/30 bg-white text-[#1e2a23]">
          <CalendarDays className="mr-2 h-4 w-4" />
          {rangeLabel}
        </Badge>
      </div>

      <Card className="border-[#81928d]/20">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(220px,280px)_minmax(220px,280px)_1fr_auto]">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Date Range</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="justify-between">
                    <span>{rangeLabel}</span>
                    <CalendarDays className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="range"
                    selected={draftRange}
                    onSelect={(range) => setDraftRange(range || { from: undefined, to: undefined })}
                    numberOfMonths={1}
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Property</span>
              <Select value={draftProperty} onValueChange={setDraftProperty}>
                <SelectTrigger className="h-10">
                  <SelectValue placeholder="All properties" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All properties</SelectItem>
                  {properties.map((property) => (
                    <SelectItem key={property.id} value={property.id}>
                      {property.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Restaurant</span>
              <Select value={draftRestaurant} onValueChange={setDraftRestaurant}>
                <SelectTrigger className="h-10">
                  <SelectValue placeholder="All restaurants" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_RESTAURANTS_VALUE}>All restaurants</SelectItem>
                  {restaurants.map((restaurant) => (
                    <SelectItem key={restaurant.id} value={restaurant.id}>
                      {restaurant.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end gap-2">
              <Button onClick={applyFilters} className="bg-[#81928d] text-white hover:bg-[#6d7d78]">
                <Filter className="mr-2 h-4 w-4" />
                Apply
              </Button>
              <Button variant="outline" onClick={resetFilters}>
                Reset
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[140px] rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="border-[#81928d]/20">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Property Bookings</p>
                  <p className="text-2xl font-semibold text-[#1e2a23]">{propertyStats.totalBookings}</p>
                </div>
                <Building2 className="h-6 w-6 text-[#81928d]" />
              </div>
              {/* <p className="text-xs text-slate-500 mt-2">Active: {propertyStats.activeBookings}</p> */}
            </CardContent>
          </Card>

          <Card className="border-[#81928d]/20">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Room Bookings</p>
                  <p className="text-2xl font-semibold text-[#1e2a23]">{roomStats.totalBookings}</p>
                </div>
                <BedDouble className="h-6 w-6 text-[#81928d]" />
              </div>
              {/* <p className="text-xs text-slate-500 mt-2">Checked-in: {roomStats.checkedIn}</p> */}
              <p className="text-xs text-slate-400">Counted by check-in date</p>
            </CardContent>
          </Card>

          <Card className="border-[#81928d]/20">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Restaurant Revenue</p>
                  <p className="text-2xl font-semibold text-[#1e2a23]">{formatCurrency(restaurantRevenue)}</p>
                </div>
                <TrendingUp className="h-6 w-6 text-[#81928d]" />
              </div>
              <p className="text-xs text-slate-500 mt-2">Bills: {restaurantOrders}</p>
            </CardContent>
          </Card>

          <Card className="border-[#81928d]/20">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Active Properties</p>
                  <p className="text-2xl font-semibold text-[#1e2a23]">{activePropertiesCount}</p>
                </div>
                <ClipboardList className="h-6 w-6 text-[#81928d]" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#81928d]/20">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Room Revenue</p>
                  <p className="text-2xl font-semibold text-[#1e2a23]">{formatCurrency(roomStats.revenue)}</p>
                </div>
                <BarChart3 className="h-6 w-6 text-[#81928d]" />
              </div>
              <p className="text-xs text-slate-500 mt-2">Cancelled: {roomStats.cancelled}</p>
            </CardContent>
          </Card>

          <Card className="border-[#81928d]/20">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Property Revenue</p>
                  <p className="text-2xl font-semibold text-[#1e2a23]">{formatCurrency(propertyStats.revenue)}</p>
                </div>
                <TrendingUp className="h-6 w-6 text-[#81928d]" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}
<Card className="border-[#81928d]/20">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#81928d]" />
            Quick Actions
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Button variant="outline" onClick={() => navigate('/create-booking')}>
            Create Booking
          </Button>
          <Button variant="outline" onClick={() => navigate('/room-bookings-list')}>
            Room Bookings
          </Button>
          <Button variant="outline" onClick={() => navigate('/admin/restaurant-analytics')}>
            Restaurant Analytics
          </Button>
          <Button variant="outline" onClick={() => navigate('/admin/reports')}>
            Reports
          </Button>
        </CardContent>
      </Card>
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#81928d]" />
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Operations Overview</h2>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="border-[#81928d]/20">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#81928d]" />
              Property vs Room Bookings
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={fetchDashboardData}>
              <RefreshCcw className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            {bookingComparisonData.length === 0 ? (
              <ChartEmptyState message="No booking activity in this range." />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={bookingComparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="propertyBookings" name="Property" stroke="#3b82f6" strokeWidth={3} dot={false} />
                  <Line type="monotone" dataKey="roomBookings" name="Room" stroke="#10b981" strokeWidth={3} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#81928d]/20">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#81928d]" />
              Property Booking Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            {propertyStatus.length === 0 ? (
              <ChartEmptyState message="No property booking status data." />
            ) : (
              <>
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={propertyStatus}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={60}
                      outerRadius={90}
                      label
                    >
                      {propertyStatus.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color || palette[index % palette.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <PieLegendList data={propertyStatus} />
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#81928d]/20">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BedDouble className="h-4 w-4 text-[#81928d]" />
              Room Check-in Trend
            </CardTitle>
          </CardHeader>
          <CardContent>
            {roomTrend.length === 0 ? (
              <ChartEmptyState message="No room bookings in this range." />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={roomTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                  <Tooltip formatter={(value) => [value, 'Check-ins']} />
                  <Bar dataKey="count" fill="#10b981" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#81928d]/20">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BedDouble className="h-4 w-4 text-[#81928d]" />
              Room Booking Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            {roomStatus.length === 0 ? (
              <ChartEmptyState message="No room booking status data." />
            ) : (
              <>
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={roomStatus}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={60}
                      outerRadius={90}
                      label
                    >
                      {roomStatus.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color || palette[index % palette.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <PieLegendList data={roomStatus} />
              </>
            )}
          </CardContent>
        </Card>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="h-4 w-4 text-[#81928d]" />
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Restaurant Analytics</h2>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="border-[#81928d]/20">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#81928d]" />
                Restaurant Daily Sales
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={fetchRestaurantAnalytics}>
                <RefreshCcw className={`h-4 w-4 ${loadingRestaurant ? 'animate-spin' : ''}`} />
              </Button>
            </CardHeader>
            <CardContent>
              {loadingRestaurant ? (
                <ChartEmptyState message="Loading restaurant data..." />
              ) : restaurantDailyPerformance.length ? (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={restaurantDailyPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis
                      yAxisId="revenue"
                      tick={{ fontSize: 12 }}
                      tickFormatter={(value) => formatCompactNumber(Number(value))}
                    />
                    <YAxis yAxisId="orders" orientation="right" tick={{ fontSize: 12 }} allowDecimals={false} />
                    <Tooltip
                      formatter={(value, name) =>
                        name === 'revenue'
                          ? [formatCurrency(Number(value)), 'Revenue']
                          : [value, 'Orders']
                      }
                    />
                    <Bar yAxisId="revenue" dataKey="revenue" fill="#10b981" radius={[8, 8, 0, 0]} />
                    <Line yAxisId="orders" type="monotone" dataKey="orders" stroke="#3b82f6" strokeWidth={3} dot={false} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <ChartEmptyState message="No restaurant sales data." />
              )}
            </CardContent>
          </Card>

          <Card className="border-[#81928d]/20">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#81928d]" />
                Restaurant Hourly Orders
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingRestaurant ? (
                <ChartEmptyState message="Loading restaurant data..." />
              ) : restaurantHourlyData.length ? (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={restaurantHourlyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                    <XAxis dataKey="hour" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                    <Tooltip
                      formatter={(value, name) =>
                        name === 'revenue'
                          ? [formatCurrency(Number(value)), 'Revenue']
                          : [value, 'Orders']
                      }
                    />
                    <Bar dataKey="orders" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <ChartEmptyState message="No hourly restaurant data." />
              )}
            </CardContent>
          </Card>

          <Card className="border-[#81928d]/20">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4 text-[#81928d]" />
                Restaurant Order Types
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingRestaurant ? (
                <ChartEmptyState message="Loading restaurant data..." />
              ) : restaurantSummary?.orderTypeBreakdown?.length ? (
                <>
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={restaurantSummary.orderTypeBreakdown.map((entry, index) => ({
                          name: entry.label,
                          value: entry.orders,
                          color: entry.color || palette[index % palette.length],
                        }))}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={60}
                        outerRadius={90}
                        label
                      >
                        {restaurantSummary.orderTypeBreakdown.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color || palette[index % palette.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                  <PieLegendList
                    data={restaurantSummary.orderTypeBreakdown.map((entry, index) => ({
                      name: entry.label,
                      value: entry.orders,
                      color: entry.color || palette[index % palette.length],
                    }))}
                  />
                </>
              ) : (
                <ChartEmptyState message="No order type data." />
              )}
            </CardContent>
          </Card>

         
        </div>
      </div>

      

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border-[#81928d]/20">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ArrowRight className="h-4 w-4 text-[#81928d]" />
              Recent Property Bookings
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentPropertyBookings.length === 0 ? (
              <div className="py-6 text-sm text-slate-500">No recent property bookings.</div>
            ) : (
              <div className="space-y-3">
                {recentPropertyBookings.map((booking: any) => (
                  <div key={booking.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                    <div>
                      <p className="text-sm font-semibold text-[#1e2a23]">{booking.property_name || 'Property'}</p>
                      <p className="text-xs text-slate-500">{booking.customer_name || 'Guest'}</p>
                    </div>
                    <div className="text-right">
                      <Badge variant="outline" className="border-slate-200 text-slate-600">
                        {(booking.status || 'unknown').replace(/_/g, ' ')}
                      </Badge>
                      <p className="text-xs text-slate-400 mt-1">
                        {booking.check_in_date ? format(new Date(booking.check_in_date), 'MMM dd') : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#81928d]/20">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ArrowRight className="h-4 w-4 text-[#81928d]" />
              Recent Room Bookings
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentRoomBookings.length === 0 ? (
              <div className="py-6 text-sm text-slate-500">No recent room bookings.</div>
            ) : (
              <div className="space-y-3">
                {recentRoomBookings.map((booking: any) => (
                  <div key={booking.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                    <div>
                      <p className="text-sm font-semibold text-[#1e2a23]">
                        Room {booking.room_number || '--'} {booking.property_name ? `- ${booking.property_name}` : ''}
                      </p>
                      <p className="text-xs text-slate-500">{booking.guest_name || 'Guest'}</p>
                    </div>
                    <div className="text-right">
                      <Badge variant="outline" className="border-slate-200 text-slate-600">
                        {(booking.status || 'unknown').replace(/_/g, ' ')}
                      </Badge>
                      <p className="text-xs text-slate-400 mt-1">
                        {booking.check_in_date ? format(new Date(booking.check_in_date), 'MMM dd') : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

     
    </div>
  );
};

export default AdminDashboard;
