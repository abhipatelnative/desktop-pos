import React from "react";
import { supabase } from "@/integrations/supabase/client";

export interface DashboardMetrics {
  todayRevenue: number;
  todayOrders: number;
  avgOrderValue: number;
  tableTurnover: number;
  revenueChange: number;
  ordersChange: number;
  aovChange: number;
  turnoverChange: number;
}

export interface DailyRevenueData {
  day: string;
  revenue: number;
  orders: number;
  date: string;
}

export interface TopMenuItem {
  name: string;
  orders: number;
  revenue: number;
  percentage: number;
}

export interface PaymentMethodData {
  name: string;
  value: number;
  amount: number;
  color: string;
}

export interface QuickInsight {
  title: string;
  value: string;
  subtitle: string;
  type: 'peak_hour' | 'top_staff' | 'kitchen_time' | 'payment_split';
}

// Mock/Demo data - Replace with actual API calls
export const analyticsService = {
  // Get key metrics for today vs yesterday
  async getDashboardMetrics(restaurantId: string): Promise<DashboardMetrics> {
    try {
      // Mock data for demo
      return {
        todayRevenue: 28500,
        todayOrders: 178,
        avgOrderValue: 160,
        tableTurnover: 3.2,
        revenueChange: 12.5,
        ordersChange: 8.2,
        aovChange: -2.1,
        turnoverChange: 5.8,
      };

      // TODO: Replace with actual Supabase queries
      /*
      const today = new Date().toISOString().split('T')[0];
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      
      // Get today's bills
      const { data: todayBills } = await supabase
        .from('pos_bills')
        .select('total_amount, created_at')
        .eq('restaurant_id', restaurantId)
        .gte('created_at', `${today}T00:00:00`)
        .lte('created_at', `${today}T23:59:59`)
        .eq('bill_status', 'SETTLED');

      // Get yesterday's bills for comparison
      const { data: yesterdayBills } = await supabase
        .from('pos_bills')
        .select('total_amount, created_at')
        .eq('restaurant_id', restaurantId)
        .gte('created_at', `${yesterday}T00:00:00`)
        .lte('created_at', `${yesterday}T23:59:59`)
        .eq('bill_status', 'SETTLED');

      // Calculate metrics...
      */
    } catch (error) {
      console.error('Error fetching dashboard metrics:', error);
      throw error;
    }
  },

  // Get 7-day revenue trend
  async getWeeklyRevenue(restaurantId: string): Promise<DailyRevenueData[]> {
    try {
      // Mock data for demo
      return [
        { day: 'Mon', revenue: 12500, orders: 85, date: '2026-02-17' },
        { day: 'Tue', revenue: 15800, orders: 98, date: '2026-02-18' },
        { day: 'Wed', revenue: 18200, orders: 112, date: '2026-02-19' },
        { day: 'Thu', revenue: 14600, orders: 89, date: '2026-02-20' },
        { day: 'Fri', revenue: 22100, orders: 134, date: '2026-02-21' },
        { day: 'Sat', revenue: 28500, orders: 178, date: '2026-02-22' },
        { day: 'Sun', revenue: 24800, orders: 156, date: '2026-02-23' },
      ];

      // TODO: Replace with actual Supabase query
      /*
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 6);
      
      const { data } = await supabase
        .from('pos_bills')
        .select('total_amount, created_at')
        .eq('restaurant_id', restaurantId)
        .gte('created_at', startDate.toISOString())
        .eq('bill_status', 'SETTLED')
        .order('created_at');

      // Group by day and calculate totals...
      */
    } catch (error) {
      console.error('Error fetching weekly revenue:', error);
      throw error;
    }
  },

  // Get top selling menu items
  async getTopMenuItems(restaurantId: string): Promise<TopMenuItem[]> {
    try {
      // Mock data for demo
      return [
        { name: 'Chicken Biryani', orders: 156, revenue: 23400, percentage: 18.5 },
        { name: 'Paneer Butter Masala', orders: 134, revenue: 20100, percentage: 15.8 },
        { name: 'Dal Tadka', orders: 128, revenue: 12800, percentage: 12.8 },
        { name: 'Butter Naan', orders: 245, revenue: 9800, percentage: 24.5 },
        { name: 'Gulab Jamun', orders: 89, revenue: 8900, percentage: 8.9 },
      ];

      // TODO: Replace with actual Supabase query
      /*
      const { data } = await supabase
        .from('pos_order_items')
        .select(`
          menu_items(name),
          quantity,
          price
        `)
        .eq('restaurant_id', restaurantId);

      // Aggregate by item name...
      */
    } catch (error) {
      console.error('Error fetching top menu items:', error);
      throw error;
    }
  },

  // Get payment method breakdown
  async getPaymentMethodBreakdown(restaurantId: string): Promise<PaymentMethodData[]> {
    try {
      // Mock data for demo
      return [
        { name: 'Cash', value: 45, amount: 67500, color: '#8884d8' },
        { name: 'Card', value: 35, amount: 52500, color: '#82ca9d' },
        { name: 'UPI', value: 20, amount: 30000, color: '#ffc658' },
      ];

      // TODO: Replace with actual Supabase query
      /*
      const { data } = await supabase
        .from('pos_payments')
        .select('payment_method, amount')
        .eq('restaurant_id', restaurantId);

      // Group by payment method...
      */
    } catch (error) {
      console.error('Error fetching payment methods:', error);
      throw error;
    }
  },

  // Get quick insights
  async getQuickInsights(restaurantId: string): Promise<QuickInsight[]> {
    try {
      // Mock data for demo
      return [
        { title: "Peak Hour", value: "7-8 PM", subtitle: "Tonight's rush", type: 'peak_hour' },
        { title: "Top Waiter", value: "Raj Kumar", subtitle: "45 orders today", type: 'top_staff' },
        { title: "Kitchen Time", value: "12 min", subtitle: "avg prep time", type: 'kitchen_time' },
        { title: "Payment Split", value: "45% Cash", subtitle: "35% Card, 20% UPI", type: 'payment_split' },
      ];

      // TODO: Replace with actual analytics queries
    } catch (error) {
      console.error('Error fetching quick insights:', error);
      throw error;
    }
  }
};

// Hook for analytics data
export const useAnalyticsData = (restaurantId: string) => {
  const [loading, setLoading] = React.useState(true);
  const [metrics, setMetrics] = React.useState<DashboardMetrics | null>(null);
  const [weeklyData, setWeeklyData] = React.useState<DailyRevenueData[]>([]);
  const [topItems, setTopItems] = React.useState<TopMenuItem[]>([]);
  const [paymentMethods, setPaymentMethods] = React.useState<PaymentMethodData[]>([]);
  const [insights, setInsights] = React.useState<QuickInsight[]>([]);

  React.useEffect(() => {
    const fetchData = async () => {
      if (!restaurantId) return;
      
      setLoading(true);
      try {
        const [metricsData, weeklyDataResult, topItemsData, paymentData, insightsData] = await Promise.all([
          analyticsService.getDashboardMetrics(restaurantId),
          analyticsService.getWeeklyRevenue(restaurantId),
          analyticsService.getTopMenuItems(restaurantId),
          analyticsService.getPaymentMethodBreakdown(restaurantId),
          analyticsService.getQuickInsights(restaurantId)
        ]);

        setMetrics(metricsData);
        setWeeklyData(weeklyDataResult);
        setTopItems(topItemsData);
        setPaymentMethods(paymentData);
        setInsights(insightsData);
      } catch (error) {
        console.error('Error fetching analytics data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    
    // Set up real-time updates every 30 seconds
    const interval = setInterval(fetchData, 30000);
    
    return () => clearInterval(interval);
  }, [restaurantId]);

  return {
    loading,
    metrics,
    weeklyData,
    topItems,
    paymentMethods,
    insights,
    refetch: () => {
      // Manual refetch trigger
      // Can be called to refresh data
    }
  };
};

export default analyticsService;