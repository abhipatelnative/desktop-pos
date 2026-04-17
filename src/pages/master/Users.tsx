import React, { useState, useEffect } from "react";
import {
  Plus,
  Search,
  Eye,
  Edit,
  Trash2,
  X,
  AlertTriangle,
  Users as UsersIcon,
  Shield,
  Clock,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Calendar,
  UserCheck,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase, supabaseAdmin } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { formatDateTimeToIndian, formatDateToIndian } from "@/utils/dateFormat";
import { useToast } from "@/hooks/use-toast";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import UsersForm from "@/components/master-tables/UsersForm";

interface User {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  role_id: string;
  is_active: boolean;
  created_at: string;
  roles?: { name: string };
}

const Users = () => {
  return (
    <PermissionGuard module="user_management" action="view">
      <UsersContent />
    </PermissionGuard>
  );
};

const UsersContent = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [viewingUser, setViewingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(12);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    today: 0,
    thisWeek: 0,
  });
  const { toast } = useToast();
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  // Debounce search termF
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchUsers();
    fetchStats();
  }, [currentPage, debouncedSearchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm]);

  const fetchUsers = async () => {
    try {
      setLoading(true);

      let query = supabase
        .from("users")
        .select(
          `
          *,
          roles (name)
        `,
          { count: "exact" }
        )
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      // Apply search filter
      if (debouncedSearchTerm.trim()) {
        const searchPattern = `%${debouncedSearchTerm.trim()}%`;
        query = query.or(
          `email.ilike.${searchPattern},first_name.ilike.${searchPattern},last_name.ilike.${searchPattern}`
        );
      }

      // Apply pagination
      const startRange = (currentPage - 1) * itemsPerPage;
      const endRange = startRange + itemsPerPage - 1;
      query = query.range(startRange, endRange);

      const { data, error, count } = await query;

      if (error) throw error;
      setUsers(data || []);
      setTotalCount(count || 0);
    } catch (error) {
      console.error("Error fetching users:", error);
      toast({
        title: "Error",
        description: "Failed to fetch users",
        variant: "destructive",
      });
      setUsers([]);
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

      const [totalRes, activeRes, todayRes, weekRes] = await Promise.all([
        supabase
          .from("users")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false),
        supabase
          .from("users")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false)
          .eq("is_active", true),
        supabase
          .from("users")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false)
          .gte("created_at", todayStart),
        supabase
          .from("users")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false)
          .gte("created_at", weekStart),
      ]);

      const total = totalRes.count || 0;
      const active = activeRes.count || 0;

      setStats({
        total,
        active,
        inactive: total - active,
        today: todayRes.count || 0,
        thisWeek: weekRes.count || 0,
      });
    } catch (error) {
      console.error("Error fetching stats:", error);
    }
  };

  const handleDelete = async () => {
    if (!deletingUser) return;

    try {
      // First get the auth_user_id
      const { data: userData } = await supabase
        .from("users")
        .select("auth_user_id")
        .eq("id", deletingUser.id)
        .single();

      // Delete from users table
      const { error } = await supabase
        .from("users")
        .update({ is_deleted: true })
        .eq("id", deletingUser.id);

      if (error) throw error;

      // Delete from auth.users if auth_user_id exists
      if (userData?.auth_user_id) {
        const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(
          userData.auth_user_id
        );
        if (authError) {
          console.warn("Failed to delete auth user:", authError);
        }
      }

      toast({
        title: "Success",
        description: "User deleted successfully",
      });
      fetchUsers();
      fetchStats();
      setDeletingUser(null);
    } catch (error) {
      console.error("Error deleting user:", error);
      toast({
        title: "Error",
        description: "Failed to delete user",
        variant: "destructive",
      });
    }
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);

  return (
    <div className="mx-auto space-y-6">
      {/* Elegant Page Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30">
        {/* Decorative gradients */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl" />

        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex-1">
              <h1
                className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                Users <span className="text-[#81928d]">Management</span>
              </h1>
              <p className="text-slate-300 text-sm sm:text-base">
                Manage system users and their roles
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                <div className="flex items-center gap-2 text-white">
                  <UsersIcon className="w-5 h-5 text-[#81928d]" />
                  <span className="font-semibold">{totalCount}</span>
                  <span className="text-sm text-slate-300">users</span>
                </div>
              </div>
              <PermissionGuard
                module="user_management"
                action="add"
                fallback={null}
              >
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <Button
                    onClick={() => setShowForm(true)}
                    className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-xl font-medium"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add User
                  </Button>
                </motion.div>
              </PermissionGuard>
            </div>
          </div>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-[#81928d]/30 hover:-translate-y-1">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600">
                  Total Users
                </p>
                <p
                  className="text-2xl font-bold text-[#1e2a23]"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  {stats.total}
                </p>
              </div>
              <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl">
                <UsersIcon className="h-6 w-6 text-[#1e2a23]" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-emerald-300 hover:-translate-y-1">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600">Active</p>
                <p
                  className="text-2xl font-bold text-emerald-700"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  {stats.active}
                </p>
              </div>
              <div className="p-2 bg-gradient-to-br from-emerald-500/20 to-emerald-500/10 rounded-xl">
                <UserCheck className="h-6 w-6 text-emerald-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-red-300 hover:-translate-y-1">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600">Inactive</p>
                <p
                  className="text-2xl font-bold text-red-700"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  {stats.inactive}
                </p>
              </div>
              <div className="p-2 bg-gradient-to-br from-red-500/20 to-red-500/10 rounded-xl">
                <UserX className="h-6 w-6 text-red-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-purple-300 hover:-translate-y-1">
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

        <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-indigo-300 hover:-translate-y-1">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600">This Week</p>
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

      {/* Search */}
      <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
          <Input
            type="text"
            placeholder="Search by name, email, or role..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
          />
        </div>
      </div>

      {/* Users Grid */}
      <div className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
        {loading ? (
          <div className="p-8 text-center">
            <div className="animate-pulse">
              <div className="h-4 bg-gradient-to-r from-[#81928d]/20 to-[#81928d]/10 rounded-xl w-1/4 mx-auto mb-4"></div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-48 bg-gradient-to-r from-slate-100 to-slate-50 rounded-xl"
                  ></div>
                ))}
              </div>
            </div>
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
              <UsersIcon className="h-12 w-12 text-[#81928d]" />
            </div>
            <h3
              className="text-xl font-semibold text-[#1e2a23] mb-2"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              No users found
            </h3>
            <p className="text-slate-600 max-w-md mx-auto">
              {debouncedSearchTerm
                ? "Try adjusting your search criteria."
                : "Users will appear here when added."}
            </p>
          </div>
        ) : (
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {users.map((user) => (
                <motion.div
                  key={user.id}
                  className="group"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  <Card className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] overflow-hidden bg-white h-full hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1">
                    {/* Header Section */}
                    <CardHeader className="pb-3 p-4 sm:p-6 bg-gradient-to-br from-slate-50 to-white">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 flex items-center justify-center flex-shrink-0 ring-2 ring-[#81928d]/30">
                            <span className="text-[#1e2a23] font-semibold text-lg">
                              {user.first_name?.charAt(0)?.toUpperCase() ||
                                user.email.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <CardTitle className="text-lg font-semibold text-[#1e2a23] mb-1 truncate">
                              {user.first_name} {user.last_name}
                            </CardTitle>
                            <p className="text-sm text-slate-600 truncate">
                              {user.email}
                            </p>
                          </div>
                        </div>
                        <Badge
                          variant={user.is_active ? "default" : "secondary"}
                          className={`text-xs shrink-0 ${user.is_active
                              ? "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300 font-semibold"
                              : "bg-gradient-to-br from-slate-50 to-slate-100 text-slate-600 ring-1 ring-slate-300"
                            }`}
                        >
                          {user.is_active ? "✓ Active" : "✕ Inactive"}
                        </Badge>
                      </div>
                    </CardHeader>

                    {/* Content Section */}
                    <CardContent className="p-4 sm:p-6 flex-1 flex flex-col">
                      <div className="flex-1">
                        <div className="bg-gradient-to-br from-[#81928d]/5 to-[#81928d]/10 rounded-xl p-3 mb-4 ring-1 ring-[#81928d]/20">
                          <span className="text-xs text-[#81928d] font-medium block uppercase tracking-wide">
                            Role
                          </span>
                          <span className="text-sm font-semibold text-[#1e2a23] truncate block mt-1">
                            {user.roles?.name || "No Role"}
                          </span>
                        </div>

                        <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl p-3 ring-1 ring-slate-200">
                          <span className="text-xs text-slate-500 font-medium block uppercase tracking-wide">
                            Created
                          </span>
                          <span className="text-sm font-semibold text-slate-900 mt-1 block">
                            {formatDateToIndian(user.created_at, {
                              month: "short",
                              day: "2-digit",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex gap-2 mt-4">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setViewingUser(user)}
                          className="flex-1 hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                        >
                          <Eye className="h-4 w-4 mr-1" />
                          View
                        </Button>
                        <PermissionGuard
                          module="user_management"
                          action="edit"
                          fallback={null}
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingUser(user);
                              setShowForm(true);
                            }}
                            className="hover:bg-gradient-to-r hover:from-amber-400 hover:to-amber-500 hover:text-white hover:border-amber-500 transition-all duration-300 border-amber-300 rounded-lg"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard
                          module="user_management"
                          action="delete"
                          fallback={null}
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDeletingUser(user)}
                            className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          </div>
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
            users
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
                    variant={currentPage === totalPages ? "default" : "outline"}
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
              <span className="hidden sm:inline mr-1 text-[#1e2a23]">Next</span>
              <ChevronRight className="w-4 h-4 text-[#81928d]" />
            </Button>
          </div>
        </div>
      )}

      {/* Add/Edit Form Modal */}
      {showForm && (
        <Dialog
          open={showForm}
          onOpenChange={(open) => {
            if (!open) {
              setShowForm(false);
              setEditingUser(null);
            }
          }}
        >
          <DialogContent
            className="max-w-4xl max-h-[95vh] bg-white p-0 flex flex-col [&>button]:hidden"
            onPointerDownOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => e.preventDefault()}
          >
            <div className="flex h-full min-h-0">
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-shrink-0 p-6 border-b border-slate-200">
                  <DialogHeader>
                    <div className="flex justify-between items-center">
                      <DialogTitle className="text-2xl font-semibold text-slate-900">
                        {editingUser ? "Edit User" : "Add New User"}
                      </DialogTitle>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setShowForm(false);
                          setEditingUser(null);
                        }}
                        className="h-8 w-8 p-0 hover:bg-slate-100"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </DialogHeader>
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                  <UsersForm
                    user={editingUser}
                    onClose={() => {
                      setShowForm(false);
                      setEditingUser(null);
                    }}
                    onSuccess={() => {
                      fetchUsers();
                      fetchStats();
                      setShowForm(false);
                      setEditingUser(null);
                    }}
                  />
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* View User Modal */}
      {viewingUser && (
        <Dialog open={!!viewingUser} onOpenChange={() => setViewingUser(null)}>
          <DialogContent className="max-w-2xl bg-white">
            <div className="p-6">
              <DialogHeader className="mb-6">
                <DialogTitle className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 flex items-center justify-center ring-2 ring-[#81928d]/30">
                    <span className="text-[#1e2a23] font-bold text-xl">
                      {viewingUser.first_name?.charAt(0)?.toUpperCase() ||
                        viewingUser.email.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex-1">
                    <span
                      className="block text-2xl font-bold text-[#1e2a23]"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      {viewingUser.first_name} {viewingUser.last_name}
                    </span>
                    <Badge
                      variant={viewingUser.is_active ? "default" : "secondary"}
                      className={`text-sm mt-2 ${viewingUser.is_active
                          ? "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300 font-semibold"
                          : "bg-gradient-to-br from-slate-50 to-slate-100 text-slate-600 ring-1 ring-slate-300"
                        }`}
                    >
                      {viewingUser.is_active ? "✓ Active" : "✕ Inactive"}
                    </Badge>
                  </div>
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-6">
                {/* Basic Information */}
                <div>
                  <h4
                    className="text-xl font-bold text-[#1e2a23] mb-4"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Basic Information
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-gradient-to-br from-[#81928d]/5 to-[#81928d]/10 rounded-xl p-4 ring-1 ring-[#81928d]/20">
                      <label className="text-xs font-semibold text-[#81928d] uppercase tracking-wide">
                        Email
                      </label>
                      <p className="text-base font-semibold text-[#1e2a23] mt-1 break-all">
                        {viewingUser.email}
                      </p>
                    </div>
                    <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl p-4 ring-1 ring-slate-200">
                      <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                        Role
                      </label>
                      <p className="text-base font-semibold text-slate-900 mt-1">
                        {viewingUser.roles?.name || "No Role"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Account Details */}
                <div>
                  <h4
                    className="text-xl font-bold text-[#1e2a23] mb-4"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Account Details
                  </h4>
                  <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl p-4 ring-1 ring-slate-200">
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      Created At
                    </label>
                    <p className="text-base font-semibold text-slate-900 mt-1">
                      {formatDateTimeToIndian(viewingUser.created_at, {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: true,
                      })}
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3 pt-4 border-t border-[#81928d]/20">
                  <PermissionGuard
                    module="user_management"
                    action="edit"
                    fallback={null}
                  >
                    <Button
                      onClick={() => {
                        setEditingUser(viewingUser);
                        setViewingUser(null);
                        setShowForm(true);
                      }}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300"
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      Edit User
                    </Button>
                  </PermissionGuard>
                  <Button
                    variant="outline"
                    onClick={() => setViewingUser(null)}
                    className="border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                  >
                    Close
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Modal */}
      <AlertDialog
        open={!!deletingUser}
        onOpenChange={() => setDeletingUser(null)}
      >
        <AlertDialogContent className="max-w-md bg-white rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-3 text-red-600">
              <div className="p-2 bg-gradient-to-br from-red-500/20 to-red-500/10 rounded-xl ring-1 ring-red-300">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>
              <span
                className="text-2xl font-bold"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                Delete User
              </span>
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600 text-base pt-4">
              Are you sure you want to delete{" "}
              <strong className="text-[#1e2a23]">
                "{deletingUser?.first_name} {deletingUser?.last_name}"
              </strong>
              ? This action cannot be undone and will permanently remove the
              user from the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 mt-4">
            <AlertDialogCancel
              onClick={() => setDeletingUser(null)}
              className="border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300 rounded-xl"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-xl"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete User
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Users;
