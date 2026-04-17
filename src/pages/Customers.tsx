import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  User,
  Mail,
  Phone,
  MessageCircle,
  MapPin,
  Search,
  Calendar,
  Plus,
  Eye,
  Edit,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Clock,
  TrendingUp,
  Users,
  FileText,
  Image,
  CheckCircle,
  UserCheck,
  UserX,
  ChevronDown,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import CustomerForm from "@/components/CustomerForm";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateTimeToIndian, formatDateToIndian } from "@/utils/dateFormat";

interface Customer {
  id: string;
  name: string;
  email?: string;
  contact?: string;
  whatsapp?: string;
  address?: string;
  created_at: string;
  id_proof_type?: string;
  id_proof_image_url?: string;
  gst_no?: string;
  company_name?: string;
  property_bookings?: Array<{
    id: string;
    property_name: string;
    check_in_date: string;
    status: string;
  }>;
}

const Customers = () => {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(20);
  const [stats, setStats] = useState({
    total: 0,
    withBookings: 0,
    withoutBookings: 0,
    today: 0,
    thisWeek: 0,
  });
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  // Debounce search term
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchCustomers();
    fetchStats();
  }, [currentPage, debouncedSearchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm]);

  const fetchCustomers = async () => {
    try {
      setLoading(true);

      let query = supabase
        .from("customers")
        .select(
          `
          *,
          property_bookings:property_bookings!fk_property_bookings_customer (
            id,
            property_name,
            check_in_date,
            status
          )
        `,
          { count: "exact" }
        )
        .order("created_at", { ascending: false });

      // Apply search filter
      if (debouncedSearchTerm.trim()) {
        const searchPattern = `%${debouncedSearchTerm.trim()}%`;
        query = query.or(
          `name.ilike.${searchPattern},email.ilike.${searchPattern},contact.ilike.${searchPattern},company_name.ilike.${searchPattern}`
        );
      }

      // Apply pagination
      const startRange = (currentPage - 1) * itemsPerPage;
      const endRange = startRange + itemsPerPage - 1;
      query = query.range(startRange, endRange);

      const { data, error, count } = await query;

      if (error) throw error;
      setCustomers(data || []);
      setTotalCount(count || 0);
    } catch (error) {
      console.error("Error fetching customers:", error);
      setCustomers([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const today = new Date();
      const todayStart = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
      ).toISOString();
      const weekStart = new Date(
        Date.now() - 7 * 24 * 60 * 60 * 1000
      ).toISOString();

      const [totalRes, todayRes, weekRes] = await Promise.all([
        supabase.from("customers").select("*", { count: "exact", head: true }),
        supabase
          .from("customers")
          .select("*", { count: "exact", head: true })
          .gte("created_at", todayStart),
        supabase
          .from("customers")
          .select("*", { count: "exact", head: true })
          .gte("created_at", weekStart),
      ]);

      // Get customers with and without bookings
      const { data: customersWithBookings } = await supabase
        .from("customers")
        .select("id, property_bookings:property_bookings!fk_property_bookings_customer(id)")
        .not("property_bookings", "is", null);

      const withBookings = customersWithBookings?.length || 0;
      const total = totalRes.count || 0;

      setStats({
        total,
        withBookings,
        withoutBookings: total - withBookings,
        today: todayRes.count || 0,
        thisWeek: weekRes.count || 0,
      });
    } catch (error) {
      console.error("Error fetching stats:", error);
    }
  };

  const handleDelete = async (customerId: string) => {
    if (!confirm("Are you sure you want to delete this customer?")) return;

    try {
      const { error } = await supabase
        .from("customers")
        .delete()
        .eq("id", customerId);

      if (error) throw error;
      fetchCustomers();
    } catch (error) {
      console.error("Error deleting customer:", error);
    }
  };

  const handleEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setShowForm(true);
  };

  const handleFormClose = () => {
    setShowForm(false);
    setEditingCustomer(null);
    fetchCustomers();
    fetchStats();
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);

  if (loading || permissionsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading customers...</div>
      </div>
    );
  }

  return (
    <PermissionGuard module="customer_management" action="view">
      <div className="mx-auto space-y-6">
        {/* Elegant Page Header */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30">
          {/* Decorative gradients */}
          <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
          <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl" />

          <div className="relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex-1">
                <h1
                  className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Customer <span className="text-[#81928d]">Management</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Manage customer information and booking history
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Users className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">{totalCount}</span>
                    <span className="text-sm text-slate-300">customers</span>
                  </div>
                </div>
                {hasPermission("customer_management", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => setShowForm(true)}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-xl font-medium"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Customer
                    </Button>
                  </motion.div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 xl:gap-3">
          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-[#81928d]/30 hover:-translate-y-1">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Total</p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-[#1e2a23]"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.total}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl">
                  <Users className="h-4 w-4 xl:h-6 xl:w-6 text-[#1e2a23]" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-emerald-300 hover:-translate-y-1">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    With Bookings
                  </p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-emerald-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.withBookings}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-emerald-500/20 to-emerald-500/10 rounded-xl">
                  <UserCheck className="h-4 w-4 xl:h-6 xl:w-6 text-emerald-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-slate-300 hover:-translate-y-1">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    No Bookings
                  </p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-slate-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.withoutBookings}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-slate-500/20 to-slate-500/10 rounded-xl">
                  <UserX className="h-4 w-4 xl:h-6 xl:w-6 text-slate-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-purple-300 hover:-translate-y-1">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Today</p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-purple-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.today}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-purple-500/20 to-purple-500/10 rounded-xl">
                  <Clock className="h-4 w-4 xl:h-6 xl:w-6 text-purple-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-indigo-300 hover:-translate-y-1">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    This Week
                  </p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-indigo-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.thisWeek}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-indigo-500/20 to-indigo-500/10 rounded-xl">
                  <TrendingUp className="h-4 w-4 xl:h-6 xl:w-6 text-indigo-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
            <Input
              type="text"
              placeholder="Search by name, email, or phone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
            />
          </div>
        </div>

        {/* Customers List */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
          {loading ? (
            <div className="p-8 text-center">
              <div className="animate-pulse">
                <div className="h-4 bg-gradient-to-r from-[#81928d]/20 to-[#81928d]/10 rounded-xl w-1/4 mx-auto mb-4"></div>
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 bg-gradient-to-r from-slate-100 to-slate-50 rounded-xl"
                    ></div>
                  ))}
                </div>
              </div>
            </div>
          ) : customers.length === 0 ? (
            <div className="p-12 text-center">
              <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                <Users className="h-12 w-12 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                No customers found
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                {debouncedSearchTerm
                  ? "Try adjusting your search criteria."
                  : "Customers will appear here when bookings are created."}
              </p>
            </div>
          ) : (
            <>
              {/* Table Header - Hidden on mobile */}
              <div className="hidden lg:block bg-[#1e2a23]/5 border-b border-[#81928d]/20">
                <div className="grid grid-cols-12 gap-4 p-4 text-xs font-bold uppercase tracking-wider text-[#1e2a23]/60">
                  <div className="col-span-1">#</div>
                  <div className="col-span-2">Customer</div>
                  <div className="col-span-2">Company</div>
                  <div className="col-span-2">Contact</div>
                  <div className="col-span-1">GST</div>
                  <div className="col-span-1">Bookings</div>
                  <div className="col-span-1">Joined</div>
                  <div className="col-span-1 text-right pr-4">Actions</div>
                </div>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-[#81928d]/10">
                {customers.map((customer, index) => {
                  const startIndex = (currentPage - 1) * itemsPerPage;
                  return (
                    <motion.div
                      key={customer.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className={`p-4 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent transition-all duration-300 ${index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                        }`}
                    >
                      {/* Desktop View */}
                      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-4 lg:items-center">
                        {/* Index Number */}
                        <div className="col-span-1">
                          <span className="text-xs font-medium text-slate-400">
                            {String(startIndex + index + 1).padStart(2, '0')}
                          </span>
                        </div>

                        {/* Customer */}
                        <div className="col-span-2">
                          <div className="flex items-center gap-3">
                            <div>
                              <div className="font-semibold text-[#1e2a23] text-sm xl:text-base truncate">
                                {customer.name}
                              </div>
                              {customer.id_proof_type && (
                                <div className="text-xs text-blue-600 flex items-center gap-1 mt-1">
                                  <FileText className="w-3 h-3" />
                                  {customer.id_proof_type
                                    .replace("_", " ")
                                    .toUpperCase()}
                                </div>
                              )}
                              {customer.address && (
                                <div className="text-xs text-slate-600 truncate mt-1">
                                  {customer.address}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Company */}
                        <div className="col-span-2">
                          {customer.company_name ? (
                            <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-xs font-semibold text-slate-600">
                              {customer.company_name}
                            </div>
                          ) : (
                            <div className="text-xs text-slate-300">-</div>
                          )}
                        </div>

                        {/* Contact */}
                        <div className="col-span-2">
                          <div className="space-y-1">
                            {customer.email && (
                              <div className="text-xs flex items-center gap-2 group-hover:text-[#1e2a23]">
                                <Mail className="w-3 h-3 text-[#81928d]/60" />
                                <span className="truncate text-slate-600 font-medium tracking-tight">
                                  {customer.email}
                                </span>
                              </div>
                            )}
                            {customer.contact && (
                              <div className="text-xs flex items-center gap-2 group-hover:text-[#1e2a23]">
                                <Phone className="w-3 h-3 text-[#81928d]/60" />
                                <span className="text-slate-600 font-medium tabular-nums">
                                  {customer.contact}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* GST Number */}
                        <div className="col-span-1">
                          {customer.gst_no ? (
                            <div className="text-xs text-slate-600 font-bold tabular-nums">
                              {customer.gst_no}
                            </div>
                          ) : (
                            <div className="text-xs text-slate-300">-</div>
                          )}
                        </div>

                        {/* Bookings */}
                        <div className="col-span-1">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-[#1e2a23]">
                              {customer.property_bookings?.length || 0}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium">Bookings</span>
                          </div>
                        </div>

                        {/* Joined */}
                        <div className="col-span-1">
                          <div className="flex flex-col">
                            <span className="text-xs font-semibold text-slate-600 tabular-nums">
                              {formatDateToIndian(customer.created_at, {
                                month: "short",
                                day: "2-digit",
                              })}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(customer.created_at).getFullYear()}
                            </span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="col-span-1">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="w-7 h-7 rounded-full hover:bg-[#81928d]/10 text-[#81928d] transition-all"
                              onClick={() => navigate(`/customers/${customer.id}`)}
                            >
                              <Eye className="w-4 h-4" />
                            </Button>
                            {hasPermission("customer_management", "edit") && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="w-7 h-7 rounded-full hover:bg-amber-50 text-amber-600 transition-all"
                                onClick={() => handleEdit(customer)}
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                            )}
                            {hasPermission("customer_management", "delete") && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="w-7 h-7 rounded-full hover:bg-red-50 text-red-600 transition-all"
                                onClick={() => handleDelete(customer.id)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Mobile View */}
                      <div className="lg:hidden">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            {/* Mobile Index Badge */}
                            <div className="flex-shrink-0 mt-1">
                              <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 ring-1 ring-[#81928d]/30">
                                <span className="text-xs font-bold text-[#1e2a23]">
                                  {startIndex + index + 1}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                              <div className="w-12 h-12 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg flex items-center justify-center flex-shrink-0 ring-1 ring-[#81928d]/30">
                                <User className="w-6 h-6 text-[#1e2a23]" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <h3 className="font-semibold text-[#1e2a23]">
                                  {customer.name}
                                </h3>
                                {customer.company_name && (
                                  <div className="text-xs font-medium text-slate-700 mt-1">
                                    {customer.company_name}
                                  </div>
                                )}
                                {customer.id_proof_type && (
                                  <div className="text-xs text-blue-600 flex items-center gap-1 mt-1">
                                    <FileText className="w-3 h-3" />
                                    {customer.id_proof_type
                                      .replace("_", " ")
                                      .toUpperCase()}
                                  </div>
                                )}
                                <div className="text-xs text-slate-600 mt-1 flex items-center gap-1">
                                  <Calendar className="w-3 h-3 text-[#81928d]" />
                                  {formatDateToIndian(customer.created_at)}
                                </div>
                              </div>
                            </div>
                          </div>
                          <Badge
                            variant="outline"
                            className="text-xs flex-shrink-0 bg-[#81928d]/10 border-[#81928d]/30 text-[#1e2a23] font-medium ml-2"
                          >
                            {customer.property_bookings?.length || 0} bookings
                          </Badge>
                        </div>

                        <div className="space-y-2 text-sm mb-3">
                          {customer.email && (
                            <div className="flex items-center gap-2">
                              <Mail className="w-4 h-4 text-[#81928d]" />
                              <span className="truncate text-slate-700">
                                {customer.email}
                              </span>
                            </div>
                          )}
                          {customer.contact && (
                            <div className="flex items-center gap-2">
                              <Phone className="w-4 h-4 text-[#81928d]" />
                              <span className="text-slate-700">
                                {customer.contact}
                              </span>
                            </div>
                          )}
                          {customer.gst_no && (
                            <div className="flex items-center gap-2">
                              <FileText className="w-4 h-4 text-[#81928d]" />
                              <span className="text-slate-700 font-medium">
                                GST: {customer.gst_no}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 text-xs rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                            onClick={() =>
                              navigate(`/customers/${customer.id}`)
                            }
                          >
                            <Eye className="w-3.5 h-3.5 mr-1.5 text-[#81928d]" />
                            View
                          </Button>
                          {hasPermission("customer_management", "edit") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="flex-1 text-xs rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                              onClick={() => handleEdit(customer)}
                            >
                              <Edit className="w-3.5 h-3.5 mr-1.5 text-[#81928d]" />
                              Edit
                            </Button>
                          )}
                          {hasPermission("customer_management", "delete") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-600 hover:bg-red-50 hover:border-red-400 text-xs px-2 rounded-lg border-red-300 transition-all duration-300"
                              onClick={() => handleDelete(customer.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white border border-[#81928d]/20 rounded-2xl p-5 shadow-sm ring-1 ring-[#81928d]/10">
            <div className="text-sm text-slate-700 font-medium">
              Showing{" "}
              <span className="text-[#1e2a23] font-semibold">
                {totalCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}
              </span>{" "}
              to{" "}
              <span className="text-[#1e2a23] font-semibold">
                {Math.min(currentPage * itemsPerPage, totalCount)}
              </span>{" "}
              of{" "}
              <span className="text-[#1e2a23] font-semibold">{totalCount}</span>{" "}
              customers
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="h-9 px-4 rounded-xl border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
              >
                <ChevronLeft className="w-4 h-4 text-[#81928d]" />
                <span className="hidden sm:inline ml-1 text-[#1e2a23]">
                  Previous
                </span>
              </Button>

              <div className="flex items-center gap-1.5">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const pageNum = i + 1;
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(pageNum)}
                      className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${currentPage === pageNum
                        ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-md hover:shadow-lg"
                        : "border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] text-[#1e2a23]"
                        }`}
                    >
                      {pageNum}
                    </Button>
                  );
                })}
                {totalPages > 5 && (
                  <>
                    <span className="px-2 text-slate-500">...</span>
                    <Button
                      variant={
                        currentPage === totalPages ? "default" : "outline"
                      }
                      size="sm"
                      onClick={() => setCurrentPage(totalPages)}
                      className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${currentPage === totalPages
                        ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-md hover:shadow-lg"
                        : "border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] text-[#1e2a23]"
                        }`}
                    >
                      {totalPages}
                    </Button>
                  </>
                )}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setCurrentPage((prev) => Math.min(prev + 1, totalPages))
                }
                disabled={currentPage === totalPages}
                className="h-9 px-4 rounded-xl border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
              >
                <span className="hidden sm:inline mr-1 text-[#1e2a23]">
                  Next
                </span>
                <ChevronRight className="w-4 h-4 text-[#81928d]" />
              </Button>
            </div>
          </div>
        )}
        <CustomerForm
          isOpen={showForm}
          onClose={handleFormClose}
          customer={editingCustomer}
        />
      </div>
    </PermissionGuard>
  );
};

export default Customers;
