import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Filter,
  Mail,
  Phone,
  Calendar,
  MessageSquare,
  User,
  X,
  Trash2,
  AlertTriangle,
  Clock,
  TrendingUp,
  Eye,
  Edit,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  UserCheck,
  UserX,
  ChevronDown,
} from "lucide-react";
import { motion } from "framer-motion";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateTimeToIndian, formatDateToIndian } from "@/utils/dateFormat";

interface ContactMessage {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  inquiry_type: string;
  preferred_date: string;
  message: string;
  status: string;
  created_at: string;
}

const ContactMessages: React.FC = () => {
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [filteredMessages, setFilteredMessages] = useState<ContactMessage[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState<ContactMessage | null>(
    null
  );
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [messageToView, setMessageToView] = useState<ContactMessage | null>(
    null
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);
  const [stats, setStats] = useState({
    total: 0,
    new: 0,
    read: 0,
    replied: 0,
    closed: 0,
    today: 0,
    thisWeek: 0,
  });
  const { toast } = useToast();
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  // Fetch contact messages
  const fetchContactMessages = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("contact_messages")
        .select("*")
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setContactMessages(data || []);
      setFilteredMessages(data || []);
    } catch (error) {
      console.error("Error fetching contact messages:", error);
      toast({
        title: "Error",
        description: "Failed to fetch contact messages",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Fetch statistics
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
        supabase
          .from("contact_messages")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false),
        supabase
          .from("contact_messages")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false)
          .gte("created_at", todayStart),
        supabase
          .from("contact_messages")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false)
          .gte("created_at", weekStart),
      ]);

      // Get status counts
      const { data: statusData } = await supabase
        .from("contact_messages")
        .select("status")
        .eq("is_deleted", false);

      const statusCounts =
        statusData?.reduce((acc, msg) => {
          acc[msg.status] = (acc[msg.status] || 0) + 1;
          return acc;
        }, {} as Record<string, number>) || {};

      setStats({
        total: totalRes.count || 0,
        new: statusCounts.new || 0,
        read: statusCounts.read || 0,
        replied: statusCounts.replied || 0,
        closed: statusCounts.closed || 0,
        today: todayRes.count || 0,
        thisWeek: weekRes.count || 0,
      });
    } catch (error) {
      console.error("Error fetching stats:", error);
    }
  };

  // Update message status
  const updateMessageStatus = async (id: string, newStatus: string) => {
    try {
      const { error } = await supabase
        .from("contact_messages")
        .update({ status: newStatus })
        .eq("id", id);

      if (error) throw error;

      setContactMessages((prev) =>
        prev.map((msg) => (msg.id === id ? { ...msg, status: newStatus } : msg))
      );

      toast({
        title: "Success",
        description: "Message status updated successfully",
      });
    } catch (error) {
      console.error("Error updating message status:", error);
      toast({
        title: "Error",
        description: "Failed to update message status",
        variant: "destructive",
      });
    }
  };

  // Handle view message
  const handleViewClick = async (message: ContactMessage) => {
    setMessageToView(message);
    setViewDialogOpen(true);

    // Auto-update status to "read" if it's "new"
    if (message.status === "new") {
      await updateMessageStatus(message.id, "read");
      // Update local state
      setMessageToView({ ...message, status: "read" });
    }
  };

  // Handle delete confirmation
  const handleDeleteClick = (message: ContactMessage) => {
    setMessageToDelete(message);
    setDeleteDialogOpen(true);
  };

  // Delete message (soft delete)
  const deleteMessage = async () => {
    if (!messageToDelete) return;

    try {
      const { error } = await supabase
        .from("contact_messages")
        .update({ is_deleted: true })
        .eq("id", messageToDelete.id);

      if (error) throw error;

      // Update local state
      setContactMessages((prev) =>
        prev.filter((msg) => msg.id !== messageToDelete.id)
      );
      setFilteredMessages((prev) =>
        prev.filter((msg) => msg.id !== messageToDelete.id)
      );
      setDeleteDialogOpen(false);
      setMessageToDelete(null);

      toast({
        title: "Success",
        description: "Message deleted successfully",
      });
    } catch (error: any) {
      console.error("Error deleting message:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to delete message",
        variant: "destructive",
      });
    }
  };

  // Apply filters
  useEffect(() => {
    let filtered = contactMessages;

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(
        (msg) =>
          msg.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          msg.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
          msg.phone.includes(searchTerm) ||
          msg.message.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Status filter
    if (statusFilter !== "all") {
      filtered = filtered.filter((msg) => msg.status === statusFilter);
    }

    // Type filter
    if (typeFilter !== "all") {
      filtered = filtered.filter((msg) => msg.inquiry_type === typeFilter);
    }

    // Date filter
    if (dateFilter !== "all") {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      filtered = filtered.filter((msg) => {
        const messageDate = new Date(msg.created_at);
        const messageDay = new Date(
          messageDate.getFullYear(),
          messageDate.getMonth(),
          messageDate.getDate()
        );

        switch (dateFilter) {
          case "today":
            return messageDay.getTime() === today.getTime();
          case "week":
            const weekAgo = new Date(today);
            weekAgo.setDate(weekAgo.getDate() - 7);
            return messageDay >= weekAgo;
          case "month":
            const monthAgo = new Date(today);
            monthAgo.setMonth(monthAgo.getMonth() - 1);
            return messageDay >= monthAgo;
          default:
            return true;
        }
      });
    }

    setFilteredMessages(filtered);
  }, [contactMessages, searchTerm, statusFilter, typeFilter, dateFilter]);

  useEffect(() => {
    fetchContactMessages();
    fetchStats();
  }, []);

  useEffect(() => {
    fetchStats();
  }, [contactMessages]);

  // Get unique inquiry types for filter
  const inquiryTypes = [
    ...new Set(contactMessages.map((msg) => msg.inquiry_type)),
  ];
  const statuses = [...new Set(contactMessages.map((msg) => msg.status))];

  // Pagination
  const totalPages = Math.ceil(filteredMessages.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedMessages = filteredMessages.slice(startIndex, endIndex);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, typeFilter, dateFilter]);

  return (
    <PermissionGuard module="contact_message" action="view">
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
                  Contact <span className="text-[#81928d]">Messages</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Customer inquiries and contact form submissions
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <MessageSquare className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">
                      {filteredMessages.length}
                    </span>
                    <span className="text-sm text-slate-300">messages</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 xl:gap-3">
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
                  <MessageSquare className="h-4 w-4 xl:h-6 xl:w-6 text-[#1e2a23]" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-red-300 hover:-translate-y-1">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">New</p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-red-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.new}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-red-500/20 to-red-500/10 rounded-xl">
                  <AlertTriangle className="h-4 w-4 xl:h-6 xl:w-6 text-red-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-amber-300 hover:-translate-y-1">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Read</p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-amber-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.read}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-amber-500/20 to-amber-500/10 rounded-xl">
                  <Eye className="h-4 w-4 xl:h-6 xl:w-6 text-amber-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-emerald-300 hover:-translate-y-1">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Replied</p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-emerald-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.replied}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-emerald-500/20 to-emerald-500/10 rounded-xl">
                  <CheckCircle className="h-4 w-4 xl:h-6 xl:w-6 text-emerald-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-slate-300 hover:-translate-y-1">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Closed</p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-slate-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.closed}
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

        {/* Search and Filters */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Search */}
            <div className="relative lg:col-span-2">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search messages..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
              />
            </div>

            {/* Status Filter */}
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                {statuses.map((status) => (
                  <SelectItem key={status} value={status}>
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Type Filter */}
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                {inquiryTypes.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type.charAt(0).toUpperCase() + type.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Date Filter */}
            <Select value={dateFilter} onValueChange={setDateFilter}>
              <SelectTrigger className="h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]">
                <SelectValue placeholder="All Dates" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Dates</SelectItem>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="week">This Week</SelectItem>
                <SelectItem value="month">This Month</SelectItem>
              </SelectContent>
            </Select>

            {/* Clear Filters */}
            {/* <Button
              variant="outline"
              onClick={() => {
                setSearchTerm("");
                setStatusFilter("all");
                setTypeFilter("all");
                setDateFilter("all");
              }}
              className="flex items-center justify-center gap-2 h-11 rounded-xl border-[#81928d]/30 hover:bg-red-50 hover:border-red-400 text-red-600 transition-all duration-300 lg:col-span-5"
            >
              <X className="h-4 w-4" />
              Clear All Filters
            </Button> */}
          </div>
        </div>

        {/* Messages List */}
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
          ) : paginatedMessages.length === 0 ? (
            <div className="p-12 text-center">
              <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                <MessageSquare className="h-12 w-12 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                No messages found
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                {searchTerm ||
                statusFilter !== "all" ||
                typeFilter !== "all" ||
                dateFilter !== "all"
                  ? "Try adjusting your search or filter criteria."
                  : "Messages will appear here when customers contact you."}
              </p>
            </div>
          ) : (
            <>
              {/* Table Header - Hidden on mobile */}
              <div className="hidden lg:block bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20">
                <div className="grid grid-cols-12 gap-2 xl:gap-4 p-3 xl:p-4 text-xs xl:text-sm font-semibold text-[#1e2a23]">
                  <div className="col-span-1">#</div>
                  <div className="col-span-2">Customer</div>
                  <div className="col-span-2">Contact</div>
                  <div className="col-span-2">Type</div>
                  <div className="col-span-2">Message</div>
                  <div className="col-span-2">Date </div>
                  <div className="col-span-1">Actions</div>
                </div>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-[#81928d]/10">
                {paginatedMessages.map((message, index) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className={`p-4 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent transition-all duration-300 ${
                      index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                    }`}
                  >
                    {/* Desktop View */}
                    <div className="hidden lg:grid lg:grid-cols-12 lg:gap-2 xl:gap-4 lg:items-center">
                      {/* Index Number */}
                      <div className="col-span-1">
                        <div className="flex items-center justify-center w-6 h-6 xl:w-8 xl:h-8 rounded-lg bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 ring-1 ring-[#81928d]/30">
                          <span className="text-xs xl:text-sm font-bold text-[#1e2a23]">
                            {startIndex + index + 1}
                          </span>
                        </div>
                      </div>

                      {/* Customer */}
                      <div className="col-span-2">
                        <div className="font-semibold text-[#1e2a23] text-sm xl:text-base truncate">
                          {message.full_name}
                        </div>
                        {message.preferred_date && (
                          <div className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                            <Calendar className="w-3 h-3 text-[#81928d]" />
                            Preferred:{" "}
                            {formatDateToIndian(message.preferred_date)}
                          </div>
                        )}
                      </div>

                      {/* Contact */}
                      <div className="col-span-2">
                        <div className="space-y-1">
                          {message.phone && (
                            <div className="text-xs xl:text-sm flex items-center gap-1 xl:gap-2">
                              <Phone className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d] flex-shrink-0" />
                              <span className="text-slate-700">
                                {message.phone}
                              </span>
                            </div>
                          )}
                          {message.email && (
                            <div className="text-xs xl:text-sm flex items-center gap-1 xl:gap-2">
                              <Mail className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d] flex-shrink-0" />
                              <span className="truncate text-slate-700">
                                {message.email}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Type */}
                      <div className="col-span-2">
                        <Badge
                          variant="outline"
                          className="text-xs bg-[#81928d]/10 border-[#81928d]/30 text-[#1e2a23] font-medium"
                        >
                          {message.inquiry_type}
                        </Badge>
                      </div>

                      {/* Message */}
                      <div className="col-span-2">
                        <div className="text-xs xl:text-sm text-slate-700 truncate">
                          {message.message}
                        </div>
                      </div>

                      {/* Date & Status */}
                      <div className="col-span-2">
                        <div className="text-xs xl:text-sm text-slate-700 flex items-center gap-1 mb-1">
                          <Calendar className="w-3 h-3 text-[#81928d]" />
                          {formatDateToIndian(message.created_at, {
                            month: "short",
                            day: "2-digit",
                            year: "2-digit",
                          })}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="col-span-1 flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-[#81928d] hover:bg-[#81928d]/10 hover:border-[#81928d] text-xs px-1.5 xl:px-2.5 py-1 h-7 xl:h-8 rounded-lg border-[#81928d]/30 transition-all duration-300"
                          onClick={() => handleViewClick(message)}
                        >
                          <Eye className="w-3 h-3 xl:w-3.5 xl:h-3.5" />
                        </Button>
                        {hasPermission("contact_message", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-red-600 hover:bg-red-50 hover:border-red-400 text-xs px-1.5 xl:px-2.5 py-1 h-7 xl:h-8 rounded-lg border-red-300 transition-all duration-300"
                            onClick={() => handleDeleteClick(message)}
                          >
                            <Trash2 className="w-3 h-3 xl:w-3.5 xl:h-3.5" />
                          </Button>
                        )}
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
                          <div className="flex-1 min-w-0">
                            <h3 className="font-semibold text-[#1e2a23]">
                              {message.full_name}
                            </h3>
                            <div className="text-xs text-slate-600 mt-1 flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-[#81928d]" />
                              {formatDateToIndian(message.created_at)}
                            </div>
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className="text-xs flex-shrink-0 bg-[#81928d]/10 border-[#81928d]/30 text-[#1e2a23] font-medium ml-2"
                        >
                          {message.inquiry_type}
                        </Badge>
                      </div>

                      <div className="space-y-2 text-sm mb-3">
                        {message.phone && (
                          <div className="flex items-center gap-2">
                            <Phone className="w-4 h-4 text-[#81928d]" />
                            <span className="text-slate-700">
                              {message.phone}
                            </span>
                          </div>
                        )}
                        {message.email && (
                          <div className="flex items-center gap-2">
                            <Mail className="w-4 h-4 text-[#81928d]" />
                            <span className="truncate text-slate-700">
                              {message.email}
                            </span>
                          </div>
                        )}
                        <div className="text-slate-700 text-sm">
                          {message.message}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <Select
                          value={message.status}
                          onValueChange={(newStatus) =>
                            updateMessageStatus(message.id, newStatus)
                          }
                        >
                          <SelectTrigger className="h-8 rounded-lg border-[#81928d]/30 flex-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="new">New</SelectItem>
                            <SelectItem value="read">Read</SelectItem>
                            <SelectItem value="replied">Replied</SelectItem>
                            <SelectItem value="closed">Closed</SelectItem>
                          </SelectContent>
                        </Select>

                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-[#81928d] hover:bg-[#81928d]/10 hover:border-[#81928d] text-xs px-2 rounded-lg border-[#81928d]/30 transition-all duration-300"
                            onClick={() => handleViewClick(message)}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          {hasPermission("contact_message", "delete") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-600 hover:bg-red-50 hover:border-red-400 text-xs px-2 rounded-lg border-red-300 transition-all duration-300"
                              onClick={() => handleDeleteClick(message)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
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
                {filteredMessages.length === 0 ? 0 : startIndex + 1}
              </span>{" "}
              to{" "}
              <span className="text-[#1e2a23] font-semibold">
                {Math.min(endIndex, filteredMessages.length)}
              </span>{" "}
              of{" "}
              <span className="text-[#1e2a23] font-semibold">
                {filteredMessages.length}
              </span>{" "}
              messages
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
                      className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${
                        currentPage === pageNum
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
                      className={`h-9 w-9 p-0 rounded-xl transition-all duration-300 ${
                        currentPage === totalPages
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

        {/* View Message Dialog */}
        <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
          <DialogContent className="w-[95vw] max-w-3xl bg-white max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center justify-between">
                <DialogTitle
                  className="text-2xl font-bold text-[#1e2a23]"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Message Details
                </DialogTitle>
                <Badge
                  variant="outline"
                  className={`text-xs font-medium ${
                    messageToView?.status === "new"
                      ? "bg-red-100 border-red-300 text-red-700"
                      : messageToView?.status === "read"
                      ? "bg-amber-100 border-amber-300 text-amber-700"
                      : messageToView?.status === "replied"
                      ? "bg-emerald-100 border-emerald-300 text-emerald-700"
                      : "bg-slate-100 border-slate-300 text-slate-700"
                  }`}
                >
                  {messageToView?.status?.charAt(0).toUpperCase() +
                    messageToView?.status?.slice(1)}
                </Badge>
              </div>
            </DialogHeader>

            {messageToView && (
              <div className="space-y-6 mt-4">
                {/* Customer Information */}
                <Card className="border-[#81928d]/20">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg text-[#1e2a23] flex items-center gap-2">
                      <User className="h-5 w-5 text-[#81928d]" />
                      Customer Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                        Full Name
                      </label>
                      <p className="text-base font-semibold text-[#1e2a23] mt-1">
                        {messageToView.full_name}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {messageToView.email && (
                        <div>
                          <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide flex items-center gap-1">
                            <Mail className="h-3 w-3" />
                            Email
                          </label>
                          <p className="text-base text-slate-700 mt-1 break-all">
                            {messageToView.email}
                          </p>
                        </div>
                      )}

                      {messageToView.phone && (
                        <div>
                          <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            Phone
                          </label>
                          <p className="text-base text-slate-700 mt-1">
                            {messageToView.phone}
                          </p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Message Details */}
                <Card className="border-[#81928d]/20">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg text-[#1e2a23] flex items-center gap-2">
                      <MessageSquare className="h-5 w-5 text-[#81928d]" />
                      Message Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                          Inquiry Type
                        </label>
                        <div className="mt-1">
                          <Badge
                            variant="outline"
                            className="text-sm bg-[#81928d]/10 border-[#81928d]/30 text-[#1e2a23] font-medium"
                          >
                            {messageToView.inquiry_type}
                          </Badge>
                        </div>
                      </div>

                      {messageToView.preferred_date && (
                        <div>
                          <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            Preferred Date
                          </label>
                          <p className="text-base text-slate-700 mt-1">
                            {formatDateToIndian(messageToView.preferred_date, {
                              weekday: "long",
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                            })}
                          </p>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        Message
                      </label>
                      <div className="mt-2 p-4 bg-slate-50 rounded-lg border border-slate-200">
                        <p className="text-base text-slate-700 whitespace-pre-wrap">
                          {messageToView.message}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Timestamp Information */}
                {/* <Card className="border-[#81928d]/20">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg text-[#1e2a23] flex items-center gap-2">
                      <Clock className="h-5 w-5 text-[#81928d]" />
                      Timestamp
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#81928d]" />
                      <p className="text-base text-slate-700">
                        {new Date(messageToView.created_at).toLocaleString(
                          "en-US",
                          {
                            weekday: "long",
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        )}
                      </p>
                    </div>
                  </CardContent>
                </Card> */}

                {/* Status Update Section */}
                {/* <Card className="border-[#81928d]/20">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg text-[#1e2a23] flex items-center gap-2">
                      <Edit className="h-5 w-5 text-[#81928d]" />
                      Update Status
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Select
                      value={messageToView.status}
                      onValueChange={async (newStatus) => {
                        await updateMessageStatus(messageToView.id, newStatus);
                        // Update local state in dialog
                        setMessageToView({
                          ...messageToView,
                          status: newStatus,
                        });
                      }}
                    >
                      <SelectTrigger className="h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="new">New</SelectItem>
                        <SelectItem value="read">Read</SelectItem>
                        <SelectItem value="replied">Replied</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </CardContent>
                </Card> */}
              </div>
            )}

            <div className="flex justify-end gap-3 mt-6">
              <Button
                variant="outline"
                onClick={() => {
                  setViewDialogOpen(false);
                  setMessageToView(null);
                }}
                className="rounded-xl border-[#81928d]/30 hover:bg-[#81928d]/10"
              >
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="w-[95vw] max-w-md bg-white">
            <DialogHeader className="text-center">
              <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>
              <DialogTitle className="text-lg font-semibold text-gray-900">
                Delete Message
              </DialogTitle>
              <DialogDescription className="text-gray-600 mt-2">
                Are you sure you want to delete this message from{" "}
                <span className="font-medium text-gray-900">
                  {messageToDelete?.full_name}
                </span>
                ? This action cannot be undone.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col sm:flex-row gap-3 mt-6">
              <Button
                variant="outline"
                onClick={() => {
                  setDeleteDialogOpen(false);
                  setMessageToDelete(null);
                }}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={deleteMessage}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Message
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </PermissionGuard>
  );
};

export default ContactMessages;
