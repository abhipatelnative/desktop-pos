import React, { useState, useEffect } from "react";
import { DashboardStats } from "@/components/dashboard/DashboardStats";
import { DashboardCharts } from "@/components/dashboard/DashboardCharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { TestNotification } from "@/components/TestNotification";
import { supabase } from "@/integrations/supabase/client";
import { formatDateToIndian } from "@/utils/dateFormat";
import { usePermissions } from "@/hooks/usePermissions";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Calendar,
  Bell,
  MessageSquare,
  Mail,
  PieChart,
  Building2,
  Star,
  TrendingUp,
  Plus,
  Eye,
  ArrowRight,
  Home,
  CreditCard,
  UserPlus,
  FileText,
  Clock,
  CheckCircle,
  AlertCircle,
} from "lucide-react";

interface DashboardProps {
  userRole: string;
}

const Dashboard: React.FC<DashboardProps> = ({ userRole }) => {
  const { hasPermission } = usePermissions();
  const navigate = useNavigate();
  const [recentData, setRecentData] = useState({
    leads: [],
    bookings: [],
    messages: [],
  });
  const [dashboardStats, setDashboardStats] = useState({
    totalProperties: 0,
    monthlyMessages: 0,
    averageRating: 0,
    totalRevenue: 0,
    totalBookings: 0,
    activeLeads: 0,
  });
  const [loading, setLoading] = useState(true);
  const [companyName, setCompanyName] = useState("Meadow De Jalsa");

  useEffect(() => {
    fetchDashboardData();
    fetchCompanyName();
  }, []);

  const fetchCompanyName = async () => {
    try {
      const { data, error } = await supabase
        .from("company_configuration")
        .select("setting_value")
        .eq("setting_key", "company_name")
        .single();

      if (data?.setting_value) {
        setCompanyName(data.setting_value);
      }
    } catch (error) {
      console.error("Error fetching company name:", error);
    }
  };

  const fetchDashboardData = async () => {
    try {
      const [propertiesRes, messagesRes, bookingsRes, leadsRes, revenueRes] =
        await Promise.all([
          supabase.from("properties_admin").select("id").eq("is_active", true),
          supabase
            .from("contact_messages")
            .select("*")
            .gte(
              "created_at",
              new Date(
                new Date().setMonth(new Date().getMonth() - 1)
              ).toISOString()
            ),
          supabase.from("property_bookings").select("*").eq("status", "booked"),
          supabase.from("leads").select("*").eq("status", "active"),
          supabase
            .from("property_billing")
            .select("final_amount")
            .gte(
              "created_at",
              new Date(
                new Date().setMonth(new Date().getMonth() - 1)
              ).toISOString()
            ),
        ]);

      // Calculate stats
      const totalProperties = propertiesRes.data?.length || 0;
      const monthlyMessages = messagesRes.data?.length || 0;
      const totalBookings = bookingsRes.data?.length || 0;
      const activeLeads = leadsRes.data?.length || 0;
      const totalRevenue =
        revenueRes.data?.reduce(
          (sum, item) => sum + (item.final_amount || 0),
          0
        ) || 0;
      const averageRating = 4.8; // Mock data - you can implement real rating calculation

      setDashboardStats({
        totalProperties,
        monthlyMessages,
        averageRating,
        totalRevenue,
        totalBookings,
        activeLeads,
      });

      // Fetch recent data
      const [recentLeadsRes, recentBookingsRes, recentMessagesRes] =
        await Promise.all([
          supabase
            .from("leads")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(5),
          supabase
            .from("property_bookings")
            .select("*, property_name")
            .order("created_at", { ascending: false })
            .limit(5),
          supabase
            .from("contact_messages")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(5),
        ]);

      setRecentData({
        leads: recentLeadsRes.data || [],
        bookings: recentBookingsRes.data || [],
        messages: recentMessagesRes.data || [],
      });
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-[#81928d]/30 border-t-[#81928d] rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-lg text-slate-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Enhanced Header with Website Theme */}
      <motion.div
        className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 lg:p-10 text-white ring-1 ring-[#81928d]/30"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
      >
        {/* Decorative gradients */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
        <div className="absolute -top-10 -right-10 w-32 h-32 sm:w-48 sm:h-48 bg-[#81928d]/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-10 -left-10 w-24 h-24 sm:w-40 sm:h-40 bg-amber-500/10 rounded-full blur-3xl" />

        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 sm:gap-6">
            <div className="flex-1">
              <motion.h1
                className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 leading-tight text-white"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, delay: 0.2 }}
              >
                {companyName} <span className="text-[#81928d]">Admin</span>
              </motion.h1>
              <motion.p
                className="text-slate-300 text-sm sm:text-base lg:text-lg"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, delay: 0.3 }}
              >
                Luxury hospitality management and website control
              </motion.p>
            </div>
            <motion.div
              className="flex items-center space-x-2 sm:space-x-4"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.4 }}
            >
              <div className="p-3 rounded-xl bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 backdrop-blur-sm ring-1 ring-[#81928d]/30">
                <PieChart className="h-6 w-6 text-[#81928d]" />
              </div>
            </motion.div>
          </div>
        </div>
      </motion.div>

      {/* Enhanced Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {/* Active Properties */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          whileHover={{ y: -2 }}
        >
          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200 shadow-lg hover:shadow-xl transition-all duration-300 rounded-2xl">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-blue-700 mb-1">
                    Active Properties
                  </p>
                  <p className="text-3xl font-bold text-blue-900">
                    {dashboardStats.totalProperties}
                  </p>
                  <p className="text-xs text-blue-600 mt-1">
                    Properties available
                  </p>
                </div>
                <div className="p-3 bg-blue-200 rounded-xl">
                  <Building2 className="h-6 w-6 text-blue-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Monthly Messages */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          whileHover={{ y: -2 }}
        >
          <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200 shadow-lg hover:shadow-xl transition-all duration-300 rounded-2xl">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-purple-700 mb-1">
                    Monthly Messages
                  </p>
                  <p className="text-3xl font-bold text-purple-900">
                    {dashboardStats.monthlyMessages}
                  </p>
                  <p className="text-xs text-purple-600 mt-1">This month</p>
                </div>
                <div className="p-3 bg-purple-200 rounded-xl">
                  <MessageSquare className="h-6 w-6 text-purple-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Average Rating */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          whileHover={{ y: -2 }}
        >
          <Card className="bg-gradient-to-br from-amber-50 to-amber-100 border-amber-200 shadow-lg hover:shadow-xl transition-all duration-300 rounded-2xl">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-amber-700 mb-1">
                    Average Rating
                  </p>
                  <p className="text-3xl font-bold text-amber-900">
                    {dashboardStats.averageRating}
                  </p>
                  <p className="text-xs text-amber-600 mt-1">Out of 5.0</p>
                </div>
                <div className="p-3 bg-amber-200 rounded-xl">
                  <Star className="h-6 w-6 text-amber-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Total Revenue */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          whileHover={{ y: -2 }}
        >
          <Card className="bg-gradient-to-br from-emerald-50 to-emerald-100 border-emerald-200 shadow-lg hover:shadow-xl transition-all duration-300 rounded-2xl">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-emerald-700 mb-1">
                    Monthly Revenue
                  </p>
                  <p className="text-3xl font-bold text-emerald-900">
                    ₹{dashboardStats.totalRevenue.toLocaleString()}
                  </p>
                  <p className="text-xs text-emerald-600 mt-1">This month</p>
                </div>
                <div className="p-3 bg-emerald-200 rounded-xl">
                  <TrendingUp className="h-6 w-6 text-emerald-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Quick Actions */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.5 }}
      >
        <Card className="bg-white shadow-xl border border-[#81928d]/20 rounded-2xl ring-1 ring-[#81928d]/10">
          <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white rounded-t-2xl">
            <CardTitle className="flex items-center gap-3 text-xl">
              <div className="p-2 bg-[#81928d]/20 rounded-lg">
                <Plus className="h-6 w-6" />
              </div>
              Quick Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Button
                onClick={() => navigate("/create-booking")}
                className="h-20 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-blue-50 to-blue-100 hover:from-blue-100 hover:to-blue-200 text-blue-700 border border-blue-200 hover:border-blue-300 rounded-xl transition-all duration-300"
              >
                <Calendar className="h-6 w-6" />
                <span className="text-sm font-medium">New Booking</span>
              </Button>
              <Button
                onClick={() => navigate("/leads")}
                className="h-20 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-purple-50 to-purple-100 hover:from-purple-100 hover:to-purple-200 text-purple-700 border border-purple-200 hover:border-purple-300 rounded-xl transition-all duration-300"
              >
                <UserPlus className="h-6 w-6" />
                <span className="text-sm font-medium">View Lead</span>
              </Button>
              <Button
                onClick={() => navigate("/customers")}
                className="h-20 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-emerald-50 to-emerald-100 hover:from-emerald-100 hover:to-emerald-200 text-emerald-700 border border-emerald-200 hover:border-emerald-300 rounded-xl transition-all duration-300"
              >
                <Users className="h-6 w-6" />
                <span className="text-sm font-medium">Customers</span>
              </Button>
              <Button
                onClick={() => navigate("/property-bookings")}
                className="h-20 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-amber-50 to-amber-100 hover:from-amber-100 hover:to-amber-200 text-amber-700 border border-amber-200 hover:border-amber-300 rounded-xl transition-all duration-300"
              >
                <Eye className="h-6 w-6" />
                <span className="text-sm font-medium">View Bookings</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Recent Data Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
        {/* Recent Leads */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.6 }}
          whileHover={{ y: -4 }}
        >
          <Card className="border-[#81928d]/30 bg-white shadow-xl hover:shadow-2xl transition-all duration-300 rounded-2xl ring-1 ring-[#81928d]/10 hover:ring-[#81928d]/30 h-[400px] flex flex-col">
            <CardHeader className="pb-3 bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white rounded-t-2xl">
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-base font-semibold">
                  <div className="p-2 bg-[#81928d]/20 rounded-lg">
                    <Users className="h-5 w-5" />
                  </div>
                  <span style={{ fontFamily: "'Cormorant Garamond', serif" }}>
                    Recent Leads
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/leads")}
                  className="text-white hover:bg-white/10 h-8 px-3"
                >
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex-1 overflow-hidden">
              <div className="space-y-3 h-full overflow-y-auto">
                {recentData.leads.slice(0, 5).map((lead: any, index) => (
                  <motion.div
                    key={lead.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="flex items-center justify-between p-3 bg-gradient-to-r from-slate-50 to-white rounded-xl border border-[#81928d]/10 hover:border-[#81928d]/30 transition-all duration-300"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate text-[#1e2a23]">
                        {lead.name || "Unknown"}
                      </p>
                      <p className="text-xs text-slate-600">
                        {lead.email || lead.phone}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={`text-xs font-medium ${lead.status === "active"
                        ? "bg-green-50 text-green-700 border-green-300"
                        : lead.status === "converted"
                          ? "bg-blue-50 text-blue-700 border-blue-300"
                          : "bg-[#81928d]/10 text-[#1e2a23] border-[#81928d]/30"
                        }`}
                    >
                      {lead.status || "New"}
                    </Badge>
                  </motion.div>
                ))}
                {recentData.leads.length === 0 && (
                  <div className="text-center py-8">
                    <Users className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm text-slate-500">No recent leads</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Recent Bookings */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.7 }}
          whileHover={{ y: -4 }}
        >
          <Card className="border-[#81928d]/30 bg-white shadow-xl hover:shadow-2xl transition-all duration-300 rounded-2xl ring-1 ring-[#81928d]/10 hover:ring-[#81928d]/30 h-[400px] flex flex-col">
            <CardHeader className="pb-3 bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white rounded-t-2xl">
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-base font-semibold">
                  <div className="p-2 bg-emerald-500/20 rounded-lg">
                    <Calendar className="h-5 w-5" />
                  </div>
                  <span style={{ fontFamily: "'Cormorant Garamond', serif" }}>
                    Recent Bookings
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/property-bookings")}
                  className="text-white hover:bg-white/10 h-8 px-3"
                >
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex-1 overflow-hidden">
              <div className="space-y-3 h-full overflow-y-auto">
                {recentData.bookings.slice(0, 5).map((booking: any, index) => (
                  <motion.div
                    key={booking.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="flex items-center justify-between p-3 bg-gradient-to-r from-slate-50 to-white rounded-xl border border-[#81928d]/10 hover:border-[#81928d]/30 transition-all duration-300"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate text-[#1e2a23]">
                        {booking.property_name || "Property"}
                      </p>
                      <p className="text-xs text-slate-600">
                        {formatDateToIndian(
                          booking.check_in_date || booking.created_at
                        )}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={`text-xs font-medium ${booking.status === "booked"
                        ? "bg-blue-50 text-blue-700 border-blue-300"
                        : booking.status === "checked_in"
                          ? "bg-green-50 text-green-700 border-green-300"
                          : booking.status === "checked_out"
                            ? "bg-gray-50 text-gray-700 border-gray-300"
                            : "bg-amber-50 text-amber-700 border-amber-300"
                        }`}
                    >
                      {booking.status || "Pending"}
                    </Badge>
                  </motion.div>
                ))}
                {recentData.bookings.length === 0 && (
                  <div className="text-center py-8">
                    <Calendar className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm text-slate-500">No recent bookings</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Recent Messages */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.8 }}
          whileHover={{ y: -4 }}
        >
          <Card className="border-[#81928d]/30 bg-white shadow-xl hover:shadow-2xl transition-all duration-300 rounded-2xl ring-1 ring-[#81928d]/10 hover:ring-[#81928d]/30 h-[400px] flex flex-col">
            <CardHeader className="pb-3 bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white rounded-t-2xl">
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-base font-semibold">
                  <div className="p-2 bg-amber-500/20 rounded-lg">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <span style={{ fontFamily: "'Cormorant Garamond', serif" }}>
                    Recent Messages
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/contact-messages")}
                  className="text-white hover:bg-white/10 h-8 px-3"
                >
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex-1 overflow-hidden">
              <div className="space-y-3 h-full overflow-y-auto">
                {recentData.messages.slice(0, 5).map((message: any, index) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="flex items-start gap-3 p-3 bg-gradient-to-r from-slate-50 to-white rounded-xl border border-[#81928d]/10 hover:border-[#81928d]/30 transition-all duration-300"
                  >
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-gradient-to-br from-amber-500/20 to-amber-500/10 rounded-lg flex items-center justify-center">
                        <Mail className="h-4 w-4 text-amber-700" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate text-[#1e2a23]">
                        {message.full_name || "Anonymous"}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {message.message || "No message content"}
                      </p>
                    </div>
                  </motion.div>
                ))}
                {recentData.messages.length === 0 && (
                  <div className="text-center py-8">
                    <MessageSquare className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm text-slate-500">No recent messages</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Analytics Charts */}
      {hasPermission("dashboard_graphs", "view") && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.9 }}
          className="w-full"
        >
          <Card className="bg-white shadow-xl border border-[#81928d]/20 rounded-2xl ring-1 ring-[#81928d]/10">
            <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white rounded-t-2xl">
              <CardTitle className="flex items-center gap-3 text-xl">
                <div className="p-2 bg-[#81928d]/20 rounded-lg">
                  <PieChart className="h-6 w-6" />
                </div>
                Analytics & Reports
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <DashboardCharts />
            </CardContent>
          </Card>
        </motion.div>
      )}
    </div>
  );
};

export default Dashboard;
