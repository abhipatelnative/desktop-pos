import React, { useState, useEffect } from "react";
import { Plus, Edit, Trash2, Search, AlertTriangle, Shield, Eye, Users, Settings, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import PermissionsForm from "@/components/master-tables/PermissionsForm";

interface Permission {
  id: string;
  name: string;
  module: string;
  can_view: boolean;
  can_add: boolean;
  can_edit: boolean;
  can_delete: boolean;
  description?: string;
  is_active: boolean;
}

const Permissions = () => {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingPermission, setEditingPermission] = useState<Permission | null>(null);
  const [deletingPermission, setDeletingPermission] = useState<Permission | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(12);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    modules: 0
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
    fetchPermissions();
    fetchStats();
  }, [currentPage, debouncedSearchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm]);

  const fetchPermissions = async () => {
    try {
      setLoading(true);
      
      let query = supabase
        .from("permissions")
        .select("*", { count: 'exact' })
        .eq("is_deleted", false)
        .order("module", { ascending: true })
        .order("name", { ascending: true });

      // Apply search filter
      if (debouncedSearchTerm.trim()) {
        const searchPattern = `%${debouncedSearchTerm.trim()}%`;
        query = query.or(`name.ilike.${searchPattern},module.ilike.${searchPattern},description.ilike.${searchPattern}`);
      }

      // Apply pagination
      const startRange = (currentPage - 1) * itemsPerPage;
      const endRange = startRange + itemsPerPage - 1;
      query = query.range(startRange, endRange);

      const { data, error, count } = await query;

      if (error) throw error;
      setPermissions(data || []);
      setTotalCount(count || 0);
    } catch (error: any) {
      toast({
        title: "Error",
        description: "Failed to fetch permissions",
        variant: "destructive",
      });
      setPermissions([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const [totalRes, activeRes, inactiveRes] = await Promise.all([
        supabase.from('permissions').select('*', { count: 'exact', head: true }).eq('is_deleted', false),
        supabase.from('permissions').select('*', { count: 'exact', head: true }).eq('is_deleted', false).eq('is_active', true),
        supabase.from('permissions').select('*', { count: 'exact', head: true }).eq('is_deleted', false).eq('is_active', false)
      ]);

      // Get unique modules count
      const { data: modulesData } = await supabase
        .from('permissions')
        .select('module')
        .eq('is_deleted', false);
      
      const uniqueModules = new Set(modulesData?.map(p => p.module) || []).size;

      setStats({
        total: totalRes.count || 0,
        active: activeRes.count || 0,
        inactive: inactiveRes.count || 0,
        modules: uniqueModules
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const handleDelete = async () => {
    if (!deletingPermission) return;

    try {
      const { error } = await supabase
        .from("permissions")
        .update({ is_deleted: true })
        .eq("id", deletingPermission.id);

      if (error) throw error;
      toast({ title: "Success", description: "Permission deleted successfully" });
      fetchPermissions();
      setDeletingPermission(null);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete permission",
        variant: "destructive",
      });
    }
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#81928d]"></div>
      </div>
    );
  }

  return (
    <div className="mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Permissions</h1>
          <p className="text-gray-600 mt-1 text-sm sm:text-base">Define and manage system permissions</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="secondary" className="text-sm px-3 py-1">
            <Shield className="w-4 h-4 mr-1" />
            {totalCount} permissions
          </Badge>
          <Button onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Add Permission
          </Button>
        </div>
      </div>

      {/* Statistics Cards */}
      {/* <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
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
              <Eye className="h-8 w-8 text-green-600" />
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
              <Users className="h-8 w-8 text-gray-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="cursor-pointer transition-all duration-200 hover:shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-600">Modules</p>
                <p className="text-2xl font-bold text-purple-600">{stats.modules}</p>
              </div>
              <Settings className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>
      </div> */}

      {/* Search */}
      <div className="bg-white rounded-lg border p-4 mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
          <Input
            type="text"
            placeholder="Search by name, module, or description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 h-10"
          />
        </div>
      </div>

      {/* Permissions List */}
      <div className="bg-white rounded-lg border overflow-hidden mb-6">
        {loading ? (
          <div className="p-8 text-center">
            <div className="animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/4 mx-auto mb-4"></div>
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-16 bg-gray-100 rounded"></div>
                ))}
              </div>
            </div>
          </div>
        ) : permissions.length === 0 ? (
          <div className="p-8 text-center">
            <Shield className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No permissions found</h3>
            <p className="text-gray-600">
              {debouncedSearchTerm 
                ? 'Try adjusting your search criteria.' 
                : 'Permissions will appear here when created.'}
            </p>
          </div>
        ) : (
          <>
            {/* Table Header - Hidden on mobile */}
            <div className="hidden lg:block bg-gray-50 border-b">
              <div className="grid grid-cols-12 gap-4 p-4 text-sm font-medium text-gray-700">
                <div className="col-span-3">Permission</div>
                <div className="col-span-2">Module</div>
                <div className="col-span-3">Description</div>
                <div className="col-span-2">Capabilities</div>
                <div className="col-span-1">Status</div>
                <div className="col-span-1">Actions</div>
              </div>
            </div>
            
            {/* Table Body */}
            <div className="divide-y divide-gray-200">
              {permissions.map((permission, index) => (
                <div key={permission.id} className={`p-4 hover:bg-gray-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}`}>
                  {/* Desktop View */}
                  <div className="hidden lg:grid lg:grid-cols-12 lg:gap-4 lg:items-center">
                    {/* Permission */}
                    <div className="col-span-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-blue-600 font-semibold text-xs">
                            {permission.module.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="font-medium text-gray-900">{permission.name}</div>
                      </div>
                    </div>
                    
                    {/* Module */}
                    <div className="col-span-2">
                      <Badge variant="outline" className="text-xs">
                        {permission.module}
                      </Badge>
                    </div>
                    
                    {/* Description */}
                    <div className="col-span-3">
                      <div className="text-sm text-gray-600 truncate">
                        {permission.description || 'No description'}
                      </div>
                    </div>
                    
                    {/* Capabilities */}
                    <div className="col-span-2">
                      <div className="flex gap-1 flex-wrap">
                        {permission.can_view && <Badge variant="secondary" className="bg-green-100 text-green-800 text-xs">V</Badge>}
                        {permission.can_add && <Badge variant="secondary" className="bg-blue-100 text-blue-800 text-xs">A</Badge>}
                        {permission.can_edit && <Badge variant="secondary" className="bg-yellow-100 text-yellow-800 text-xs">E</Badge>}
                        {permission.can_delete && <Badge variant="secondary" className="bg-red-100 text-red-800 text-xs">D</Badge>}
                      </div>
                    </div>
                    
                    {/* Status */}
                    <div className="col-span-1">
                      <Badge 
                        variant={permission.is_active ? "default" : "secondary"} 
                        className={`text-xs ${permission.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}
                      >
                        {permission.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    
                    {/* Actions */}
                    <div className="col-span-1">
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs px-2 py-1 h-7"
                          onClick={() => {
                            setEditingPermission(permission);
                            setShowForm(true);
                          }}
                        >
                          <Edit className="w-3 h-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600 hover:text-red-700 text-xs px-2 py-1 h-7"
                          onClick={() => setDeletingPermission(permission)}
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
                        <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-blue-600 font-semibold text-xs">
                            {permission.module.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-medium text-gray-900">{permission.name}</h3>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="outline" className="text-xs">
                              {permission.module}
                            </Badge>
                            <Badge 
                              variant={permission.is_active ? "default" : "secondary"} 
                              className={`text-xs ${permission.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}
                            >
                              {permission.is_active ? "Active" : "Inactive"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    {permission.description && (
                      <div className="text-sm text-gray-600 mb-3">
                        {permission.description}
                      </div>
                    )}
                    
                    <div className="flex items-center justify-between">
                      <div className="flex gap-1 flex-wrap">
                        {permission.can_view && <Badge variant="secondary" className="bg-green-100 text-green-800 text-xs">View</Badge>}
                        {permission.can_add && <Badge variant="secondary" className="bg-blue-100 text-blue-800 text-xs">Add</Badge>}
                        {permission.can_edit && <Badge variant="secondary" className="bg-yellow-100 text-yellow-800 text-xs">Edit</Badge>}
                        {permission.can_delete && <Badge variant="secondary" className="bg-red-100 text-red-800 text-xs">Delete</Badge>}
                      </div>
                      
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs"
                          onClick={() => {
                            setEditingPermission(permission);
                            setShowForm(true);
                          }}
                        >
                          <Edit className="w-3 h-3 mr-1" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600 hover:text-red-700 text-xs px-2"
                          onClick={() => setDeletingPermission(permission)}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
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
        <div className="flex items-center justify-between bg-white border rounded-lg p-4">
          <div className="text-sm text-gray-700">
            Showing {totalCount === 0 ? 0 : ((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} permissions
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="h-8 px-3"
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
                    className="h-8 w-8 p-0"
                  >
                    {pageNum}
                  </Button>
                );
              })}
              {totalPages > 5 && (
                <>
                  <span className="px-2 text-gray-500">...</span>
                  <Button
                    variant={currentPage === totalPages ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentPage(totalPages)}
                    className="h-8 w-8 p-0"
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
              className="h-8 px-3"
            >
              <span className="hidden sm:inline mr-1">Next</span>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {showForm && (
        <PermissionsForm
          permission={editingPermission}
          onClose={() => {
            setShowForm(false);
            setEditingPermission(null);
          }}
          onSuccess={() => {
            fetchPermissions();
            fetchStats();
            setShowForm(false);
            setEditingPermission(null);
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      <AlertDialog open={!!deletingPermission} onOpenChange={() => setDeletingPermission(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              Delete Permission
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              Are you sure you want to delete <strong>"{deletingPermission?.name}"</strong> from the <strong>{deletingPermission?.module}</strong> module? This action cannot be undone and will permanently remove the permission from the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeletingPermission(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                handleDelete();
                fetchStats();
              }}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Delete Permission
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Permissions;