import React, { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/usePermissions";
import {
  DollarSign,
  Calendar,
  Users,
  TrendingUp,
  Building2,
  MessageSquare,
  Star,
  Clock,
} from "lucide-react";
import { motion } from "framer-motion";

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

interface DashboardStatsProps {
  userRole: string;
}

const StatCardSkeleton: React.FC = () => (
  <Card className="bg-gradient-to-br from-gray-50 to-gray-100">
    <CardContent className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <Skeleton className="h-4 w-24 mb-2" />
          <Skeleton className="h-8 w-20" />
        </div>
        <Skeleton className="h-8 w-8 rounded" />
      </div>
    </CardContent>
  </Card>
);

export const DashboardStats: React.FC<DashboardStatsProps> = () => {
  const { hasPermission } = usePermissions();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [dashboardData, setDashboardData] = useState({
    activeProperties: 0,
    monthlyMessages: 0,
    averageRating: 4.8,
  });

  useEffect(() => {
    fetchChartData();
  }, []);

  const fetchChartData = async () => {
    try {
      const months = [];
      const currentDate = new Date();
      const currentMonth = new Date();
      const startOfMonth = new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth(),
        1
      );
      const endOfMonth = new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth() + 1,
        0
      );

      // Fetch additional dashboard data
      const [propertiesRes, messagesRes] = await Promise.all([
        supabase
          .from("properties_admin")
          .select("*", { count: "exact" })
          .eq("is_active", true)
          .eq("is_deleted", false),
        supabase
          .from("contact_messages")
          .select("*", { count: "exact" })
          .gte("created_at", startOfMonth.toISOString())
          .lte("created_at", endOfMonth.toISOString()),
      ]);

      setDashboardData({
        activeProperties: propertiesRes.count || 0,
        monthlyMessages: messagesRes.count || 0,
        averageRating: 4.8,
      });

      for (let i = 5; i >= 0; i--) {
        const date = new Date(
          currentDate.getFullYear(),
          currentDate.getMonth() - i,
          1
        );
        const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
        const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0);
        const monthName = date.toLocaleDateString("en-IN", { month: "short" });

        const [billingRes, bookingsRes, leadsRes] = await Promise.all([
          supabase.from("property_billing").select("final_amount"),
          supabase
            .from("property_bookings")
            .select("*", { count: "exact" })
            .gte("created_at", monthStart.toISOString())
            .lte("created_at", monthEnd.toISOString()),
          supabase
            .from("leads")
            .select("*", { count: "exact" })
            .gte("created_at", monthStart.toISOString())
            .lte("created_at", monthEnd.toISOString()),
        ]);

        const revenue =
          billingRes.data?.reduce(
            (sum, billing) => sum + (billing.final_amount || 0),
            0
          ) || 0;

        months.push({
          month: monthName,
          revenue: revenue,
          bookings: bookingsRes.count || 0,
          leads: leadsRes.count || 0,
        });
      }

      setChartData(months);
    } catch (error) {
      console.error("Error fetching chart data:", error);
      setError("Failed to load dashboard data");
    } finally {
      setIsLoading(false);
    }
  };

  const totalRevenue = chartData.reduce((sum, data) => sum + data.revenue, 0);
  const totalBookings = chartData.reduce((sum, data) => sum + data.bookings, 0);
  const totalLeads = chartData.reduce((sum, data) => sum + data.leads, 0);
  const avgMonthlyRevenue = totalRevenue / (chartData.length || 1);
  if (error) {
    return (
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4">
        <Card className="col-span-full border bg-white shadow-sm">
          <CardContent className="flex items-center justify-center p-8">
            <div className="text-center">
              <p className="text-destructive mb-4">{error}</p>
              <button
                onClick={() => {
                  setError(null);
                  setIsLoading(true);
                  fetchChartData();
                }}
                className="px-4 py-2 bg-primary text-white rounded hover:bg-primary/90"
              >
                Retry
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <motion.div
      className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
    >
      {isLoading ? (
        Array.from({ length: 6 }).map((_, index) => (
          <StatCardSkeleton key={index} />
        ))
      ) : (
        <>
          {hasPermission("dashboard_graphs", "view") && (
            <Card className="bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      Total Revenue (6M)
                    </p>
                    <p className="text-2xl font-bold text-primary">
                      {totalRevenue > 0 ? formatCurrency(totalRevenue) : "₹0"}
                    </p>
                  </div>
                  <DollarSign className="h-8 w-8 text-primary" />
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="bg-gradient-to-br from-success/10 to-success/5 border-success/20">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Total Bookings
                  </p>
                  <p className="text-2xl font-bold text-success">
                    {totalBookings}
                  </p>
                </div>
                <Calendar className="h-8 w-8 text-success" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-warning/10 to-warning/5 border-warning/20">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Total Leads
                  </p>
                  <p className="text-2xl font-bold text-warning">
                    {totalLeads}
                  </p>
                </div>
                <Users className="h-8 w-8 text-warning" />
              </div>
            </CardContent>
          </Card>

          {hasPermission("dashboard_graphs", "view") && (
            <Card className="bg-gradient-to-br from-gold/10 to-gold/5 border-gold/20">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      Avg Monthly Revenue
                    </p>
                    <p className="text-2xl font-bold text-gold">
                      {avgMonthlyRevenue > 0
                        ? formatCurrency(avgMonthlyRevenue)
                        : "₹0"}
                    </p>
                  </div>
                  <TrendingUp className="h-8 w-8 text-gold" />
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Active Properties
                  </p>
                  <p className="text-2xl font-bold text-blue-600">
                    {dashboardData.activeProperties}
                  </p>
                </div>
                <Building2 className="h-8 w-8 text-blue-600" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Monthly Messages
                  </p>
                  <p className="text-2xl font-bold text-purple-600">
                    {dashboardData.monthlyMessages}
                  </p>
                </div>
                <MessageSquare className="h-8 w-8 text-purple-600" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Average Rating
                  </p>
                  <p className="text-2xl font-bold text-yellow-600">
                    {dashboardData.averageRating}
                  </p>
                </div>
                <Star className="h-8 w-8 text-yellow-600" />
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </motion.div>
  );
};

export default DashboardStats;
