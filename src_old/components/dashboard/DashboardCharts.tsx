import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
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
  ComposedChart,
} from "recharts";
import { motion } from "framer-motion";
import {
  TrendingUp,
  Calendar,
  Users,
  Building2,
  RefreshCw,
  DollarSign,
  MessageSquare,
} from "lucide-react";

interface ChartData {
  month: string;
  revenue: number;
  bookings: number;
  leads: number;
  messages: number;
}

interface PropertyBookingData {
  property_name: string;
  bookings: number;
  percentage: number;
}

const COLORS = [
  "#8884d8",
  "#82ca9d",
  "#ffc658",
  "#ff7300",
  "#8dd1e1",
  "#d084d0",
];

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

export const DashboardCharts: React.FC = () => {
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const [propertyData, setPropertyData] = useState<PropertyBookingData[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchChartData();
  }, []);

  const fetchChartData = async () => {
    try {
      const months = [];

      // Generate last 6 months data
      for (let i = 5; i >= 0; i--) {
        const date = new Date();
        date.setMonth(date.getMonth() - i);
        const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
        const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0);

        const monthName = date.toLocaleDateString("en-IN", { month: "short" });

        // Fetch data for each month
        const [billingRes, bookingsRes, leadsRes, messagesRes] =
          await Promise.all([
            supabase
              .from("property_billing")
              .select("final_amount")
              .gte("created_at", monthStart.toISOString())
              .lte("created_at", monthEnd.toISOString()),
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
            supabase
              .from("contact_messages")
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
          messages: messagesRes.count || 0,
        });
      }

      setChartData(months);

      // Fetch property booking distribution for current month
      await fetchPropertyBookingData();
    } catch (error) {
      console.error("Error fetching chart data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchPropertyBookingData = async () => {
    try {
      const currentMonth = new Date();
      const monthStart = new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth(),
        1
      );
      const monthEnd = new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth() + 1,
        0
      );

      const { data, error } = await supabase
        .from("property_bookings")
        .select("property_name")
        .gte("created_at", monthStart.toISOString())
        .lte("created_at", monthEnd.toISOString());

      if (error) throw error;

      // Count bookings by property
      const propertyCount: { [key: string]: number } = {};
      data?.forEach((booking) => {
        const property = booking.property_name || "Unknown";
        propertyCount[property] = (propertyCount[property] || 0) + 1;
      });

      const totalBookings = Object.values(propertyCount).reduce(
        (sum, count) => sum + count,
        0
      );

      const propertyBookings: PropertyBookingData[] = Object.entries(
        propertyCount
      )
        .map(([property, count]) => ({
          property_name: property,
          bookings: count,
          percentage:
            totalBookings > 0 ? Math.round((count / totalBookings) * 100) : 0,
        }))
        .sort((a, b) => b.bookings - a.bookings);

      setPropertyData(propertyBookings);
    } catch (error) {
      console.error("Error fetching property booking data:", error);
    }
  };

  const ChartSkeleton = () => (
    <Card className="h-80">
      <CardHeader>
        <Skeleton className="h-6 w-32" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-64 w-full" />
      </CardContent>
    </Card>
  );

  if (isLoading) {
    return (
      <div className="grid gap-6 grid-cols-1 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <ChartSkeleton key={i} />
        ))}
      </div>
    );
  }

  const totalRevenue = chartData.reduce((sum, data) => sum + data.revenue, 0);
  const totalBookings = chartData.reduce((sum, data) => sum + data.bookings, 0);
  const totalLeads = chartData.reduce((sum, data) => sum + data.leads, 0);
  const avgMonthlyRevenue = totalRevenue / (chartData.length || 1);

  return (
    <div className="space-y-6">
      <motion.div
        className="grid gap-6 grid-cols-1 lg:grid-cols-2"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        {/* Revenue Trend Chart */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              <CardTitle>Monthly Revenue Trend</CardTitle>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchChartData}
              className="flex items-center gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12 }}
                  axisLine={{ stroke: "#e0e0e0" }}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  axisLine={{ stroke: "#e0e0e0" }}
                  tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  formatter={(value) => [
                    formatCurrency(Number(value)),
                    "Revenue",
                  ]}
                  labelStyle={{ color: "#000", fontWeight: "bold" }}
                  contentStyle={{
                    backgroundColor: "#fff",
                    border: "1px solid #e0e0e0",
                    borderRadius: "8px",
                    boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#8884d8"
                  fill="url(#revenueGradient)"
                  strokeWidth={3}
                />
                <defs>
                  <linearGradient
                    id="revenueGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#8884d8" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#8884d8" stopOpacity={0.1} />
                  </linearGradient>
                </defs>
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Bookings Chart */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-success" />
              <CardTitle>Monthly Bookings</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12 }}
                  axisLine={{ stroke: "#e0e0e0" }}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  axisLine={{ stroke: "#e0e0e0" }}
                />
                <Tooltip
                  formatter={(value) => [value, "Bookings"]}
                  labelStyle={{ color: "#000", fontWeight: "bold" }}
                  contentStyle={{
                    backgroundColor: "#fff",
                    border: "1px solid #e0e0e0",
                    borderRadius: "8px",
                    boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                  }}
                />
                <Bar
                  dataKey="bookings"
                  fill="#82ca9d"
                  radius={[4, 4, 0, 0]}
                  stroke="#82ca9d"
                  strokeWidth={1}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Leads Chart */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-warning" />
              <CardTitle>Monthly Leads</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12 }}
                  axisLine={{ stroke: "#e0e0e0" }}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  axisLine={{ stroke: "#e0e0e0" }}
                />
                <Tooltip
                  formatter={(value) => [value, "Leads"]}
                  labelStyle={{ color: "#000", fontWeight: "bold" }}
                  contentStyle={{
                    backgroundColor: "#fff",
                    border: "1px solid #e0e0e0",
                    borderRadius: "8px",
                    boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="leads"
                  stroke="#ffc658"
                  strokeWidth={3}
                  dot={{ fill: "#ffc658", strokeWidth: 2, r: 6 }}
                  activeDot={{
                    r: 8,
                    stroke: "#ffc658",
                    strokeWidth: 2,
                    fill: "#fff",
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Property Booking Distribution Pie Chart */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-gold" />
              <CardTitle>Property Booking Distribution</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {propertyData.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={propertyData}
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="bookings"
                    label={({ property_name, percentage }) =>
                      `${property_name}: ${percentage}%`
                    }
                  >
                    {propertyData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => [value, "Bookings"]}
                    labelFormatter={(label) => `Property: ${label}`}
                    contentStyle={{
                      backgroundColor: "#fff",
                      border: "1px solid #e0e0e0",
                      borderRadius: "8px",
                      boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-64 text-muted-foreground">
                No booking data available for this month
              </div>
            )}
          </CardContent>
        </Card>

        {/* Combined Activity Chart */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-gold" />
              <CardTitle>Monthly Activity Overview</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12 }}
                  axisLine={{ stroke: "#e0e0e0" }}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  axisLine={{ stroke: "#e0e0e0" }}
                />
                <Tooltip
                  formatter={(value, name) => {
                    const labels = {
                      messages: "Messages",
                      leads: "Leads",
                      bookings: "Bookings",
                    };
                    return [value, labels[name as keyof typeof labels] || name];
                  }}
                  labelStyle={{ color: "#000", fontWeight: "bold" }}
                  contentStyle={{
                    backgroundColor: "#fff",
                    border: "1px solid #e0e0e0",
                    borderRadius: "8px",
                    boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                  }}
                />
                <Bar
                  dataKey="messages"
                  fill="#ff7300"
                  name="messages"
                  radius={[2, 2, 0, 0]}
                />
                <Bar
                  dataKey="leads"
                  fill="#8dd1e1"
                  name="leads"
                  radius={[2, 2, 0, 0]}
                />
                <Line
                  type="monotone"
                  dataKey="bookings"
                  stroke="#82ca9d"
                  strokeWidth={3}
                  dot={{ fill: "#82ca9d", strokeWidth: 2, r: 4 }}
                  name="bookings"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
};

export default DashboardCharts;
