import React, { useState, useEffect } from "react";
import {
  Plus,
  Edit,
  Trash2,
  Search,
  AlertTriangle,
  Shield,
  Users,
  Clock,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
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
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import RolesForm from "@/components/master-tables/RolesForm";
import AssignPermissionsModal from "@/components/master-tables/AssignPermissionsModal";
import { motion } from "framer-motion";

interface Role {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
}

const Roles = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [assignPermissionsRole, setAssignPermissionsRole] =
    useState<Role | null>(null);
  const [deletingRole, setDeletingRole] = useState<Role | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(10);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    today: 0,
    thisWeek: 0,
  });
  const { toast } = useToast();

  // Debounce search term
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchRoles();
    fetchStats();
  }, [currentPage, debouncedSearchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm]);

  const fetchRoles = async () => {
    try {
      setLoading(true);

      let query = supabase
        .from("roles")
        .select("*", { count: "exact" })
        .eq("is_deleted", false)
        .order("name");

      // Apply search filter
      if (debouncedSearchTerm.trim()) {
        const searchPattern = `%${debouncedSearchTerm.trim()}%`;
        query = query.or(
          `name.ilike.${searchPattern},description.ilike.${searchPattern}`
        );
      }

      // Apply pagination
      const startRange = (currentPage - 1) * itemsPerPage;
      const endRange = startRange + itemsPerPage - 1;
      query = query.range(startRange, endRange);

      const { data, error, count } = await query;

      if (error) throw error;
      setRoles(data || []);
      setTotalCount(count || 0);
    } catch (error: any) {
      toast({
        title: "Error",
        description: "Failed to fetch roles",
        variant: "destructive",
      });
      setRoles([]);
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
        supabase
          .from("roles")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false),
        supabase
          .from("roles")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false)
          .gte("created_at", todayStart),
        supabase
          .from("roles")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false)
          .gte("created_at", weekStart),
      ]);

      // Get active and inactive roles
      const { data: activeRoles } = await supabase
        .from("roles")
        .select("id")
        .eq("is_deleted", false)
        .eq("is_active", true);

      const active = activeRoles?.length || 0;
      const total = totalRes.count || 0;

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
    if (!deletingRole) return;

    try {
      const { error } = await supabase
        .from("roles")
        .update({ is_deleted: true })
        .eq("id", deletingRole.id);

      if (error) throw error;
      toast({ title: "Success", description: "Role deleted successfully" });
      fetchRoles();
      fetchStats();
      setDeletingRole(null);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete role",
        variant: "destructive",
      });
    }
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading roles...</div>
      </div>
    );
  }

  return (
    <div className="mx-auto">
      {/* Elegant Page Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30 mb-6">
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
                Roles <span className="text-[#81928d]">Management</span>
              </h1>
              <p className="text-slate-300 text-sm sm:text-base">
                Manage user roles and their permissions
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                <div className="flex items-center gap-2 text-white">
                  <Shield className="w-5 h-5 text-[#81928d]" />
                  <span className="font-semibold">
                    {totalCount}
                  </span>
                  <span className="text-sm text-slate-300">roles</span>
                </div>
              </div>
              <Button 
                onClick={() => setShowForm(true)}
                className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
              >
                <Plus className="w-4 h-4" />
                Role
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Statistics Cards */}
      {/* <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
        <Card className="cursor-pointer transition-all duration-200 hover:shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-600">Total</p>
                <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
              </div>
              <Shield className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="cursor-pointer transition-all duration-200 hover:shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-600">Active</p>
                <p className="text-2xl font-bold text-green-600">{stats.active}</p>
              </div>
              <Users className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="cursor-pointer transition-all duration-200 hover:shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-600">Inactive</p>
                <p className="text-2xl font-bold text-gray-600">{stats.inactive}</p>
              </div>
              <Shield className="h-8 w-8 text-gray-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="cursor-pointer transition-all duration-200 hover:shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-600">Today</p>
                <p className="text-2xl font-bold text-purple-600">{stats.today}</p>
              </div>
              <Clock className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="cursor-pointer transition-all duration-200 hover:shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-600">This Week</p>
                <p className="text-2xl font-bold text-indigo-600">{stats.thisWeek}</p>
              </div>
              <TrendingUp className="h-8 w-8 text-indigo-600" />
            </div>
          </CardContent>
        </Card>
      </div> */}

      {/* Search */}
      <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10 mb-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
          <Input
            type="text"
            placeholder="Search by name or description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
          />
        </div>
      </div>

      {/* Roles List */}
      <div className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10 mb-6">
        {loading ? (
          <div className="p-8 text-center">
            <div className="animate-pulse">
              <div className="h-4 bg-gradient-to-r from-[#81928d]/20 to-[#81928d]/10 rounded-xl w-1/4 mx-auto mb-4"></div>
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-16 bg-gradient-to-r from-slate-100 to-slate-50 rounded-xl"></div>
                ))}
              </div>
            </div>
          </div>
        ) : roles.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
              <Shield className="h-12 w-12 text-[#81928d]" />
            </div>
            <h3
              className="text-xl font-semibold text-[#1e2a23] mb-2"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              No roles found
            </h3>
            <p className="text-slate-600 max-w-md mx-auto">
              {debouncedSearchTerm
                ? "Try adjusting your search criteria."
                : "Roles will appear here when created."}
            </p>
          </div>
        ) : (
          <>
            {/* Table Header - Hidden on mobile */}
            <div className="hidden lg:block bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20">
              <div className="grid grid-cols-12 gap-4 p-4 text-sm font-semibold text-[#1e2a23]">
                <div className="col-span-4">Role</div>
                <div className="col-span-3">Description</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-3">Actions</div>
              </div>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-[#81928d]/10">
              {roles.map((role, index) => (
                <motion.div
                  key={role.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className={`p-4 hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-transparent transition-all duration-300 ${
                    index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                  }`}
                >
                  {/* Desktop View */}
                  <div className="hidden lg:grid lg:grid-cols-12 lg:gap-4 lg:items-center">
                    {/* Role */}
                    <div className="col-span-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 flex items-center justify-center flex-shrink-0 ring-1 ring-[#81928d]/30">
                          <span className="text-[#1e2a23] font-bold text-sm">
                            {role.name.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="font-semibold text-[#1e2a23]">
                          {role.name}
                        </div>
                      </div>
                    </div>

                    {/* Description */}
                    <div className="col-span-3">
                      <div className="text-sm text-slate-600 truncate">
                        {role.description || "No description"}
                      </div>
                    </div>

                    {/* Status */}
                    <div className="col-span-2">
                      <Badge
                        variant={role.is_active ? "default" : "secondary"}
                        className={`text-sm font-medium ${
                          role.is_active
                            ? "bg-green-100 text-green-800 border-green-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {role.is_active ? "✓ Active" : "✕ Inactive"}
                      </Badge>
                    </div>

                    {/* Actions */}
                    <div className="col-span-3">
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs px-3 py-1 h-8 rounded-lg border-[#81928d]/30 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-all duration-300"
                          onClick={() => setAssignPermissionsRole(role)}
                        >
                          <Shield className="w-3 h-3 mr-1" />
                          Permissions
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs px-2 py-1 h-8 rounded-lg border-amber-300 hover:bg-amber-500 hover:text-white hover:border-amber-500 transition-all duration-300"
                          onClick={() => {
                            setEditingRole(role);
                            setShowForm(true);
                          }}
                        >
                          <Edit className="w-3 h-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs px-2 py-1 h-8 rounded-lg border-red-300 hover:bg-red-500 hover:text-white hover:border-red-500 transition-all duration-300"
                          onClick={() => setDeletingRole(role)}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Mobile View */}
                  <div className="lg:hidden">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 flex items-center justify-center flex-shrink-0 ring-1 ring-[#81928d]/30">
                          <span className="text-[#1e2a23] font-bold text-sm">
                            {role.name.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-semibold text-[#1e2a23]">
                            {role.name}
                          </h3>
                          {role.description && (
                            <div className="text-sm text-slate-500 mt-1 truncate">
                              {role.description}
                            </div>
                          )}
                        </div>
                      </div>
                      <Badge
                        variant={role.is_active ? "default" : "secondary"}
                        className={`text-xs flex-shrink-0 font-medium ${
                          role.is_active
                            ? "bg-green-100 text-green-800 border-green-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {role.is_active ? "✓ Active" : "✕ Inactive"}
                      </Badge>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 text-xs rounded-lg border-[#81928d]/30 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-all duration-300"
                        onClick={() => setAssignPermissionsRole(role)}
                      >
                        <Shield className="w-3 h-3 mr-1" />
                        Permissions
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 text-xs rounded-lg border-amber-300 hover:bg-amber-500 hover:text-white hover:border-amber-500 transition-all duration-300"
                        onClick={() => {
                          setEditingRole(role);
                          setShowForm(true);
                        }}
                      >
                        <Edit className="w-3 h-3 mr-1" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs px-2 rounded-lg border-red-300 hover:bg-red-500 hover:text-white hover:border-red-500 transition-all duration-300"
                        onClick={() => setDeletingRole(role)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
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
        <div className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
          <div className="flex items-center justify-between p-4">
            <div className="text-sm text-slate-700">
              Showing {totalCount === 0 ? 0 : ((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} roles
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="h-8 px-3 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline ml-1">Previous</span>
              </Button>
              
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const pageNum = i + 1;
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(pageNum)}
                      className={`h-8 w-8 p-0 rounded-lg transition-all duration-300 ${
                        currentPage === pageNum 
                          ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-md" 
                          : "border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d]"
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
                      className={`h-8 w-8 p-0 rounded-lg transition-all duration-300 ${
                        currentPage === totalPages 
                          ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-md" 
                          : "border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d]"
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
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="h-8 px-3 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
              >
                <span className="hidden sm:inline mr-1">Next</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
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
              setEditingRole(null);
            }
          }}
        >
          <DialogContent 
            className="max-w-2xl max-h-[95vh] bg-white p-0 flex flex-col [&>button]:hidden"
            onPointerDownOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => e.preventDefault()}
          >
            <div className="flex h-full min-h-0">
              <div className="flex-1 flex flex-col min-h-0">
                {/* Fixed Header */}
                <div className="flex-shrink-0 p-6 border-b border-slate-200">
                  <DialogHeader>
                    <div className="flex justify-between items-center">
                      <DialogTitle className="text-2xl font-semibold text-slate-900">
                        {editingRole ? 'Edit Role' : 'Add New Role'}
                      </DialogTitle>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => {
                          setShowForm(false);
                          setEditingRole(null);
                        }}
                        className="h-8 w-8 p-0 hover:bg-slate-100"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </DialogHeader>
                </div>
                
                {/* Scrollable Form Content */}
                <div className="flex-1 overflow-y-auto p-6">
                  <RolesForm
                    role={editingRole}
                    onClose={() => {
                      setShowForm(false);
                      setEditingRole(null);
                    }}
                    onSuccess={() => {
                      fetchRoles();
                      fetchStats();
                      setShowForm(false);
                      setEditingRole(null);
                    }}
                  />
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {assignPermissionsRole && (
        <AssignPermissionsModal
          role={assignPermissionsRole}
          onClose={() => setAssignPermissionsRole(null)}
          onSuccess={() => {
            setAssignPermissionsRole(null);
            toast({
              title: "Success",
              description: "Permissions assigned successfully",
            });
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      <AlertDialog
        open={!!deletingRole}
        onOpenChange={() => setDeletingRole(null)}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              Delete Role
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              Are you sure you want to delete{" "}
              <strong>"{deletingRole?.name}"</strong>? This action cannot be
              undone and will permanently remove the role from the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeletingRole(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Delete Role
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Roles;
