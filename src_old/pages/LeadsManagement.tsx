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
  Users,
  Mail,
  Phone,
  MessageCircle,
  Calendar,
  MapPin,
  Search,
  Filter,
  CalendarCheck,
  X,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  TrendingUp,
  UserCheck,
  UserX,
  AlertTriangle,
} from "lucide-react";
import { motion } from "framer-motion";
import WhatsAppIcon from "@/components/icons/WhatsAppIcon";
import { useNavigate } from "react-router-dom";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateTimeToIndian, formatDateToIndian } from "@/utils/dateFormat";

interface Lead {
  id: string;
  name: string;
  email: string;
  contact: string;
  whatsapp_number?: string;
  address?: string;
  preferred_method: string;
  properties: Array<{
    name: string;
    checkInDate: string;
    checkOutDate?: string;
    warning?: string;
  }>;
  purpose_of_booking?: string;
  status?: string;
  created_at: string;
}

const LeadsManagement = () => {
  const navigate = useNavigate();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterMethod, setFilterMethod] = useState("all");
  const [filterStatus, setFilterStatus] = useState("new");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(12);
  const [validatingLeads, setValidatingLeads] = useState<Set<string>>(
    new Set()
  );
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  useEffect(() => {
    fetchLeads();
  }, []);

  const validateLeadProperty = async (
    propertyName: string,
    checkInDate: string
  ): Promise<string> => {
    if (!propertyName || !checkInDate) return "";

    try {
      let warnings: string[] = [];

      const { data: existingBookings } = await supabase
        .from("property_bookings")
        .select("check_in_date, check_out_date, check_in_time, check_out_time")
        .eq("property_name", propertyName)
        .in("status", ["booked", "checked_in", "checked_out"]);

      if (existingBookings && existingBookings.length > 0) {
        const formatDate = (date: string) =>
          formatDateToIndian(date, { day: "2-digit", month: "short" });
        const formatTime = (time: string) => {
          const [hours, minutes] = time.split(":");
          const hour = parseInt(hours);
          const ampm = hour >= 12 ? "PM" : "AM";
          const displayHour = hour % 12 || 12;
          return `${displayHour}:${minutes} ${ampm}`;
        };

        const bookingsOnDate = [];

        for (const booking of existingBookings) {
          const bookingStartDate = booking.check_in_date;
          const bookingEndDate =
            booking.check_out_date || booking.check_in_date;

          if (
            bookingStartDate === checkInDate ||
            (bookingStartDate <= checkInDate && bookingEndDate >= checkInDate)
          ) {
            const conflictDate = formatDate(booking.check_in_date);
            const conflictStartTime = formatTime(
              booking.check_in_time || "00:00"
            );
            const conflictEndTime =
              booking.check_out_date &&
              booking.check_out_date !== booking.check_in_date
                ? `${formatDate(booking.check_out_date)} ${formatTime(
                    booking.check_out_time || "23:59"
                  )}`
                : formatTime(booking.check_out_time || "23:59");

            bookingsOnDate.push(
              `${conflictDate} from ${conflictStartTime} to ${conflictEndTime}`
            );
          }
        }

        if (bookingsOnDate.length > 0) {
          warnings.push(
            `This property is already booked on:\n${bookingsOnDate
              .map((booking) => `• ${booking}`)
              .join("\n")}`
          );
        }
      }

      return warnings.join(" ");
    } catch (error) {
      console.error("Error validating lead property:", error);
      return "";
    }
  };

  const fetchLeads = async () => {
    try {
      const { data, error } = await supabase
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      const leadsWithWarnings = await Promise.all(
        (data || []).map(async (lead) => {
          const propertiesWithWarnings = await Promise.all(
            (lead.properties || []).map(async (property) => {
              const warning = await validateLeadProperty(
                property.name,
                property.checkInDate
              );
              return { ...property, warning };
            })
          );
          return { ...lead, properties: propertiesWithWarnings };
        })
      );
      setLeads(leadsWithWarnings);
    } catch (error) {
      console.error("Error fetching leads:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleBookingClick = async (lead: Lead) => {
    setValidatingLeads((prev) => new Set(prev).add(lead.id));

    try {
      const propertiesWithWarnings = await Promise.all(
        (lead.properties || []).map(async (property) => {
          const warning = await validateLeadProperty(
            property.name,
            property.checkInDate
          );
          return { ...property, warning };
        })
      );

      const updatedLead = { ...lead, properties: propertiesWithWarnings };
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? updatedLead : l)));

      navigate("/create-booking", { state: { lead: updatedLead } });
    } catch (error) {
      console.error("Error validating lead properties:", error);
      navigate("/create-booking", { state: { lead } });
    } finally {
      setValidatingLeads((prev) => {
        const newSet = new Set(prev);
        newSet.delete(lead.id);
        return newSet;
      });
    }
  };

  const checkAndUpdateLeadStatus = async (leadId: string) => {
    try {
      // Get lead properties
      const { data: lead } = await supabase
        .from("leads")
        .select("properties")
        .eq("id", leadId)
        .single();

      if (!lead) return;

      // Get booked properties for this lead
      const { data: bookings } = await supabase
        .from("property_bookings")
        .select("property_name")
        .eq("lead_id", leadId);

      const bookedPropertyNames = bookings?.map((b) => b.property_name) || [];
      const leadPropertyNames = lead.properties?.map((p: any) => p.name) || [];

      // Check if all lead properties are booked
      const allPropertiesBooked = leadPropertyNames.every((name: string) =>
        bookedPropertyNames.includes(name)
      );

      if (allPropertiesBooked && leadPropertyNames.length > 0) {
        await supabase
          .from("leads")
          .update({ status: "converted" })
          .eq("id", leadId);
      }
    } catch (error) {
      console.error("Error updating lead status:", error);
    }
  };

  const updateLeadStatus = async (leadId: string, status: string) => {
    try {
      const { error } = await supabase
        .from("leads")
        .update({ status })
        .eq("id", leadId);

      if (error) throw error;
      fetchLeads();
    } catch (error) {
      console.error("Error updating lead status:", error);
    }
  };

  const getMethodIcon = (method: string) => {
    switch (method) {
      case "call":
        return <Phone className="w-4 h-4" />;
      case "email":
        return <Mail className="w-4 h-4" />;
      case "whatsapp":
        return <WhatsAppIcon className="w-4 h-4" />;
      default:
        return <Phone className="w-4 h-4" />;
    }
  };

  const getMethodColor = (method: string) => {
    switch (method) {
      case "call":
        return "bg-gradient-to-br from-blue-50 to-blue-100 text-blue-800 ring-1 ring-blue-200";
      case "email":
        return "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-200";
      case "whatsapp":
        return "bg-gradient-to-br from-green-50 to-green-100 text-green-800 ring-1 ring-green-200";
      default:
        return "bg-gradient-to-br from-slate-50 to-slate-100 text-slate-800 ring-1 ring-slate-200";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "converted":
        return "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300 font-semibold";
      case "closed":
        return "bg-gradient-to-br from-red-50 to-red-100 text-red-800 ring-1 ring-red-300 font-semibold";
      case "new":
      default:
        return "bg-gradient-to-br from-amber-50 to-amber-100 text-amber-800 ring-1 ring-amber-300 font-semibold";
    }
  };

  // Calculate statistics
  const today = new Date();
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const weekStart = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

  const stats = {
    total: leads.length,
    new: leads.filter((lead) => (lead.status || "new") === "new").length,
    converted: leads.filter((lead) => lead.status === "converted").length,
    closed: leads.filter((lead) => lead.status === "closed").length,
    today: leads.filter((lead) => new Date(lead.created_at) >= todayStart)
      .length,
    thisWeek: leads.filter((lead) => new Date(lead.created_at) >= weekStart)
      .length,
  };

  const filteredLeads = leads.filter((lead) => {
    const matchesSearch =
      lead.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      lead.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      lead.contact.includes(searchTerm);
    const matchesFilter =
      filterMethod === "all" || lead.preferred_method === filterMethod;

    let matchesStatus = true;
    if (filterStatus === "today") {
      matchesStatus = new Date(lead.created_at) >= todayStart;
    } else if (filterStatus === "week") {
      matchesStatus = new Date(lead.created_at) >= weekStart;
    } else if (filterStatus !== "all") {
      matchesStatus = (lead.status || "new") === filterStatus;
    }

    return matchesSearch && matchesFilter && matchesStatus;
  });

  const handleStatClick = (status: string) => {
    setFilterStatus(status);
    setCurrentPage(1);
  };

  // Pagination logic
  const totalPages = Math.ceil(filteredLeads.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentLeads = filteredLeads.slice(startIndex, endIndex);

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterMethod, filterStatus]);

  return (
    <PermissionGuard module="Lead_management" action="view">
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
                  Leads <span className="text-[#81928d]">Management</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Manage booking requests and customer inquiries
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Users className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">
                      {filteredLeads.length}
                    </span>
                    <span className="text-sm text-slate-300">leads</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 xl:gap-3">
          <Card
            className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${
              filterStatus === "all"
                ? "ring-2 ring-[#81928d] bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 shadow-lg shadow-[#81928d]/20"
                : "hover:ring-2 hover:ring-[#81928d]/30 hover:-translate-y-1"
            }`}
            onClick={() => handleStatClick("all")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    Total Leads
                  </p>
                  <p
                    className="text-2xl font-bold text-[#1e2a23]"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.total}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl">
                  <Users className="h-6 w-6 text-[#1e2a23]" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${
              filterStatus === "new"
                ? "ring-2 ring-amber-500 bg-gradient-to-br from-amber-50 to-amber-100/50 shadow-lg shadow-amber-500/20"
                : "hover:ring-2 hover:ring-amber-300 hover:-translate-y-1"
            }`}
            onClick={() => handleStatClick("new")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">New</p>
                  <p
                    className="text-2xl font-bold text-amber-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.new}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-amber-500/20 to-amber-500/10 rounded-xl">
                  <Clock className="h-6 w-6 text-amber-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${
              filterStatus === "converted"
                ? "ring-2 ring-emerald-500 bg-gradient-to-br from-emerald-50 to-emerald-100/50 shadow-lg shadow-emerald-500/20"
                : "hover:ring-2 hover:ring-emerald-300 hover:-translate-y-1"
            }`}
            onClick={() => handleStatClick("converted")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    Converted
                  </p>
                  <p
                    className="text-2xl font-bold text-emerald-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.converted}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-emerald-500/20 to-emerald-500/10 rounded-xl">
                  <UserCheck className="h-6 w-6 text-emerald-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${
              filterStatus === "closed"
                ? "ring-2 ring-red-500 bg-gradient-to-br from-red-50 to-red-100/50 shadow-lg shadow-red-500/20"
                : "hover:ring-2 hover:ring-red-300 hover:-translate-y-1"
            }`}
            onClick={() => handleStatClick("closed")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Closed</p>
                  <p
                    className="text-2xl font-bold text-red-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.closed}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-red-500/20 to-red-500/10 rounded-xl">
                  <UserX className="h-6 w-6 text-red-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${
              filterStatus === "today"
                ? "ring-2 ring-purple-500 bg-gradient-to-br from-purple-50 to-purple-100/50 shadow-lg shadow-purple-500/20"
                : "hover:ring-2 hover:ring-purple-300 hover:-translate-y-1"
            }`}
            onClick={() => handleStatClick("today")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Today</p>
                  <p
                    className="text-2xl font-bold text-purple-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.today}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-purple-500/20 to-purple-500/10 rounded-xl">
                  <Calendar className="h-6 w-6 text-purple-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl ${
              filterStatus === "week"
                ? "ring-2 ring-indigo-500 bg-gradient-to-br from-indigo-50 to-indigo-100/50 shadow-lg shadow-indigo-500/20"
                : "hover:ring-2 hover:ring-indigo-300 hover:-translate-y-1"
            }`}
            onClick={() => handleStatClick("week")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    This Week
                  </p>
                  <p
                    className="text-2xl font-bold text-indigo-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.thisWeek}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-indigo-500/20 to-indigo-500/10 rounded-xl">
                  <TrendingUp className="h-6 w-6 text-indigo-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search by name, email, or phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative group">
                <div className="absolute inset-0 bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                <select
                  value={filterMethod}
                  onChange={(e) => setFilterMethod(e.target.value)}
                  className="relative appearance-none px-4 py-2.5 pr-10 rounded-xl border border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] text-sm min-w-[160px] bg-white/95 backdrop-blur-sm transition-all duration-300 cursor-pointer hover:border-[#81928d]/60 hover:shadow-lg hover:shadow-[#81928d]/10 hover:-translate-y-0.5 focus:bg-white focus:shadow-xl focus:shadow-[#81928d]/20"
                >
                  <option value="all" className="bg-white text-[#1e2a23] py-2">
                    All Contact Methods
                  </option>
                  <option value="call" className="bg-white text-[#1e2a23] py-2">
                    Phone Call
                  </option>
                  <option
                    value="email"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Email
                  </option>
                  <option
                    value="whatsapp"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    WhatsApp
                  </option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                  <motion.div
                    className="p-1 rounded-lg bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 ring-1 ring-[#81928d]/20"
                    whileHover={{ scale: 1.1 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ChevronDown className="w-4 h-4 text-[#81928d]" />
                  </motion.div>
                </div>
                {/* Decorative elements */}
                <div className="absolute -top-1 -right-1 w-2 h-2 bg-gradient-to-br from-emerald-400 to-emerald-500 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-500 delay-100"></div>
                <div className="absolute -bottom-1 -left-1 w-1.5 h-1.5 bg-gradient-to-br from-amber-400 to-amber-500 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-500 delay-200"></div>
              </div>
              <div className="relative group">
                <div className="absolute inset-0 bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="relative appearance-none px-4 py-2.5 pr-10 rounded-xl border border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] text-sm min-w-[120px] bg-white/95 backdrop-blur-sm transition-all duration-300 cursor-pointer hover:border-[#81928d]/60 hover:shadow-lg hover:shadow-[#81928d]/10 hover:-translate-y-0.5 focus:bg-white focus:shadow-xl focus:shadow-[#81928d]/20"
                >
                  <option value="all" className="bg-white text-[#1e2a23] py-2">
                    All Status
                  </option>
                  <option value="new" className="bg-white text-[#1e2a23] py-2">
                    New
                  </option>
                  <option
                    value="converted"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Converted
                  </option>
                  <option
                    value="closed"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Cancelled
                  </option>
                  <option
                    value="today"
                    className="bg-white text-[#1e2a23] py-2"
                  >
                    Today
                  </option>
                  <option value="week" className="bg-white text-[#1e2a23] py-2">
                    This Week
                  </option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                  <motion.div
                    className="p-1 rounded-lg bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 ring-1 ring-[#81928d]/20"
                    whileHover={{ scale: 1.1 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ChevronDown className="w-4 h-4 text-[#81928d]" />
                  </motion.div>
                </div>
                {/* Decorative elements */}
                <div className="absolute -top-1 -right-1 w-2 h-2 bg-gradient-to-br from-emerald-400 to-emerald-500 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-500 delay-100"></div>
                <div className="absolute -bottom-1 -left-1 w-1.5 h-1.5 bg-gradient-to-br from-amber-400 to-amber-500 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-500 delay-200"></div>
              </div>
            </div>
          </div>
        </div>

        {/* Leads List */}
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
          ) : currentLeads.length === 0 ? (
            <div className="p-12 text-center">
              <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                <Users className="h-12 w-12 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                No leads found
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                {searchTerm || filterMethod !== "all" || filterStatus !== "all"
                  ? "Try adjusting your search or filter criteria."
                  : "Booking requests will appear here when customers submit the form."}
              </p>
            </div>
          ) : (
            <>
              {/* Table Header - Hidden on mobile */}
              <div className="hidden lg:block bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20">
                <div className="grid grid-cols-12 gap-2 xl:gap-4 p-3 xl:p-4 text-xs xl:text-sm font-semibold text-[#1e2a23]">
                  <div className="col-span-1">#</div>
                  <div className="col-span-2">Lead Details</div>
                  <div className="col-span-2">Contact</div>
                  <div className="col-span-2">Properties</div>
                  <div className="col-span-2">Status</div>
                  <div className="col-span-3">Actions</div>
                </div>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-[#81928d]/10">
                {currentLeads.map((lead, index) => (
                  <div
                    key={lead.id}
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

                      {/* Lead Details */}
                      <div className="col-span-2">
                        <div className="font-semibold text-[#1e2a23] text-sm xl:text-base truncate">
                          {lead.name}
                        </div>
                        <div className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                          <Calendar className="w-3 h-3 text-[#81928d]" />
                          {formatDateToIndian(lead.created_at, {
                            month: "short",
                            day: "2-digit",
                            year: "numeric",
                          })}
                        </div>
                        {lead.purpose_of_booking && (
                          <div className="text-xs text-slate-600 truncate mt-1 italic">
                            "{lead.purpose_of_booking}"
                          </div>
                        )}
                      </div>

                      {/* Contact */}
                      <div className="col-span-2">
                        <div className="space-y-1">
                          <div className="text-xs xl:text-sm flex items-center gap-1 xl:gap-2">
                            <Mail className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d] flex-shrink-0" />
                            <span className="truncate text-slate-700">
                              {lead.email}
                            </span>
                          </div>
                          <div className="text-xs xl:text-sm flex items-center gap-1 xl:gap-2">
                            <Phone className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d] flex-shrink-0" />
                            <span className="text-slate-700 truncate">
                              {lead.contact}
                            </span>
                          </div>
                          {lead.whatsapp_number && (
                            <div className="text-xs xl:text-sm flex items-center gap-1 xl:gap-2">
                              <MessageCircle className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d] flex-shrink-0" />
                              <span className="text-slate-700 truncate">
                                {lead.whatsapp_number}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Properties */}
                      <div className="col-span-2">
                        <Badge
                          variant="outline"
                          className="text-xs mb-1 bg-[#81928d]/10 border-[#81928d]/30 text-[#1e2a23] font-medium"
                        >
                          {lead.properties.length} properties
                        </Badge>
                        {lead.properties.length > 0 && (
                          <div className="text-xs text-slate-600 font-medium truncate">
                            {lead.properties[0].name}
                            {lead.properties.length > 1 &&
                              ` +${lead.properties.length - 1} more`}
                          </div>
                        )}
                      </div>

                      {/* Status */}
                      <div className="col-span-2">
                        <div className="flex flex-col gap-1">
                          <Badge
                            className={`${getStatusColor(
                              lead.status || "new"
                            )} capitalize text-xs w-fit`}
                          >
                            {lead.status || "new"}
                          </Badge>
                          <Badge
                            className={`${getMethodColor(
                              lead.preferred_method
                            )} flex items-center gap-1 text-xs w-fit`}
                          >
                            {getMethodIcon(lead.preferred_method)}
                            <span className="capitalize">
                              {lead.preferred_method}
                            </span>
                          </Badge>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="col-span-3">
                        <div className="flex gap-1 xl:gap-1.5 flex-wrap">
                          {lead.status !== "converted" &&
                            lead.status !== "closed" &&
                            hasPermission("Lead_management", "edit") && (
                              <Button
                                size="sm"
                                className="text-xs px-2 xl:px-3 py-1 xl:py-1.5 h-7 xl:h-8 bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                                onClick={() => handleBookingClick(lead)}
                                disabled={validatingLeads.has(lead.id)}
                              >
                                <CalendarCheck className="w-3 h-3 xl:w-3.5 xl:h-3.5 mr-1 xl:mr-1.5" />
                                <span className="hidden xl:inline">
                                  {validatingLeads.has(lead.id)
                                    ? "Validating..."
                                    : "Create Booking"}
                                </span>
                                <span className="xl:hidden">Book</span>
                              </Button>
                            )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs px-1.5 xl:px-2.5 py-1 h-7 xl:h-8 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                            onClick={() => window.open(`tel:${lead.contact}`)}
                          >
                            <Phone className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d]" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs px-1.5 xl:px-2.5 py-1 h-7 xl:h-8 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                            onClick={() => window.open(`mailto:${lead.email}`)}
                          >
                            <Mail className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-[#81928d]" />
                          </Button>
                          {lead.whatsapp_number && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs px-1.5 xl:px-2.5 py-1 h-7 xl:h-8 rounded-lg border-emerald-300 text-emerald-600 hover:bg-emerald-50 hover:border-emerald-500 transition-all duration-300"
                              onClick={() =>
                                window.open(
                                  `https://wa.me/${lead.whatsapp_number.replace(
                                    /[^0-9]/g,
                                    ""
                                  )}`
                                )
                              }
                            >
                              <WhatsAppIcon className="w-3 h-3 xl:w-3.5 xl:h-3.5" />
                            </Button>
                          )}
                          {lead.status !== "closed" &&
                            lead.status !== "converted" &&
                            hasPermission("Lead_management", "edit") && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-red-600 hover:bg-red-50 hover:border-red-400 text-xs px-1.5 xl:px-2.5 py-1 h-7 xl:h-8 rounded-lg border-red-300 transition-all duration-300"
                                onClick={() =>
                                  updateLeadStatus(lead.id, "closed")
                                }
                              >
                                <X className="w-3 h-3 xl:w-3.5 xl:h-3.5" />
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
                          <div className="flex-1 min-w-0">
                            <h3 className="font-semibold text-[#1e2a23]">
                              {lead.name}
                            </h3>
                            <div className="text-sm text-slate-600 mt-1 flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-[#81928d]" />
                              {formatDateToIndian(lead.created_at, {
                                month: "short",
                                day: "2-digit",
                                year: "numeric",
                              })}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col gap-1.5 flex-shrink-0 ml-2">
                          <Badge
                            className={`${getStatusColor(
                              lead.status || "new"
                            )} capitalize text-xs rounded-lg`}
                          >
                            {lead.status || "new"}
                          </Badge>
                          <Badge
                            className={`${getMethodColor(
                              lead.preferred_method
                            )} text-xs rounded-lg`}
                          >
                            {getMethodIcon(lead.preferred_method)}
                            <span className="ml-1 capitalize">
                              {lead.preferred_method}
                            </span>
                          </Badge>
                        </div>
                      </div>

                      <div className="space-y-2 text-sm mb-3">
                        <div className="flex items-center gap-2">
                          <Mail className="w-4 h-4 text-[#81928d]" />
                          <span className="truncate text-slate-700">
                            {lead.email}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-[#81928d]" />
                          <span className="text-slate-700">{lead.contact}</span>
                        </div>
                        {lead.properties.length > 0 && (
                          <div className="text-xs text-slate-600">
                            <strong className="text-[#1e2a23]">
                              Properties:
                            </strong>{" "}
                            {lead.properties[0].name}
                            {lead.properties.length > 1 &&
                              ` +${lead.properties.length - 1} more`}
                          </div>
                        )}
                      </div>

                      <div className="flex gap-2">
                        {lead.status !== "converted" &&
                          lead.status !== "closed" &&
                          hasPermission("Lead_management", "edit") && (
                            <Button
                              size="sm"
                              className="flex-1 text-xs bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-lg font-medium"
                              onClick={() => handleBookingClick(lead)}
                              disabled={validatingLeads.has(lead.id)}
                            >
                              <CalendarCheck className="w-3.5 h-3.5 mr-1.5" />
                              {validatingLeads.has(lead.id)
                                ? "Validating..."
                                : "Create Booking"}
                            </Button>
                          )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs px-2 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                          onClick={() => window.open(`tel:${lead.contact}`)}
                        >
                          <Phone className="w-3.5 h-3.5 text-[#81928d]" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs px-2 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                          onClick={() => window.open(`mailto:${lead.email}`)}
                        >
                          <Mail className="w-3.5 h-3.5 text-[#81928d]" />
                        </Button>
                        {lead.whatsapp_number && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs px-2 rounded-lg border-emerald-300 text-emerald-600 hover:bg-emerald-50 hover:border-emerald-500 transition-all duration-300"
                            onClick={() =>
                              window.open(
                                `https://wa.me/${lead.whatsapp_number.replace(
                                  /[^0-9]/g,
                                  ""
                                )}`
                              )
                            }
                          >
                            <WhatsAppIcon className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        {lead.status !== "closed" &&
                          lead.status !== "converted" &&
                          hasPermission("Lead_management", "edit") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-600 hover:bg-red-50 hover:border-red-400 text-xs px-2 rounded-lg border-red-300 transition-all duration-300"
                              onClick={() =>
                                updateLeadStatus(lead.id, "closed")
                              }
                            >
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          )}
                      </div>
                    </div>
                  </div>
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
                {startIndex + 1}
              </span>{" "}
              to{" "}
              <span className="text-[#1e2a23] font-semibold">
                {Math.min(endIndex, filteredLeads.length)}
              </span>{" "}
              of{" "}
              <span className="text-[#1e2a23] font-semibold">
                {filteredLeads.length}
              </span>{" "}
              leads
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
      </div>
    </PermissionGuard>
  );
};

export default LeadsManagement;
