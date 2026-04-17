import React, { useState, useEffect } from "react";
import {
  Plus,
  Edit,
  Trash2,
  Search,
  Eye,
  X,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import RoomTypesForm from "@/components/master-tables/RoomTypesForm";
import { motion } from "framer-motion";
import { PermissionGuard } from "@/components/PermissionGuard";
import { useRoomMasterFlag } from "@/hooks/useRoomMasterFlag";
import { useNavigate } from "react-router-dom";

interface RoomType {
  id: string;
  name: string;
  code: string;
  description?: string;
  base_occupancy: number;
  max_occupancy: number;
  extra_bed_capacity: number;
  extra_bed_charge: number;
  bed_type?: string;
  bed_count: number;
  price: number;
  image_url?: string;
  is_active: boolean;
  created_at: string;
  property_id?: string;
  properties_admin?: {
    name: string;
  };
}

interface MasterGroup {
  id: string;
  name: string;
}

interface Property {
  id: string;
  name: string;
  master_property_id: string | null;
}

const RoomTypes = () => {
  return (
    <PermissionGuard module="Room_type" action="view">
      <RoomTypesContent />
    </PermissionGuard>
  );
};

const RoomTypesContent = () => {
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
  const [selectedMasterGroup, setSelectedMasterGroup] = useState<string>("all");
  const [selectedProperty, setSelectedProperty] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingRoomType, setEditingRoomType] = useState<RoomType | null>(null);
  const [viewingRoomType, setViewingRoomType] = useState<RoomType | null>(null);
  const [deletingRoomType, setDeletingRoomType] = useState<RoomType | null>(
    null
  );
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
  const { isRoomMasterEnabled, loading: flagLoading } = useRoomMasterFlag();
  const navigate = useNavigate();

  // Helper functions
  const fetchMasterGroups = async () => {
    try {
      const { data, error } = await supabase
        .from("master_properties")
        .select("id, name")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name");

      if (error) throw error;
      setMasterGroups(data || []);
    } catch (error) {
      console.error("Error fetching master groups:", error);
    }
  };

  const handleMasterGroupChange = (value: string) => {
    setSelectedMasterGroup(value);
    setSelectedProperty("");
  };

  const filteredProperties = selectedMasterGroup === "all"
    ? properties
    : properties.filter(p => p.master_property_id === selectedMasterGroup);

  const fetchProperties = async () => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select("id, name, master_property_id")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name");

      if (error) throw error;
      setProperties(data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch properties",
        variant: "destructive",
      });
    }
  };

  const fetchRoomTypes = async () => {
    try {
      setLoading(true);

      let query = supabase
        .from("room_types")
        .select("*, properties_admin(name)", { count: "exact" })
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      if (selectedProperty) {
        query = query.eq("property_id", selectedProperty);
      }

      if (debouncedSearchTerm.trim()) {
        const searchPattern = `%${debouncedSearchTerm.trim()}%`;
        query = query.or(
          `name.ilike.${searchPattern},code.ilike.${searchPattern},bed_type.ilike.${searchPattern}`
        );
      }

      const startRange = (currentPage - 1) * itemsPerPage;
      const endRange = startRange + itemsPerPage - 1;
      query = query.range(startRange, endRange);

      const { data, error, count } = await query;

      if (error) throw error;
      setRoomTypes(data || []);
      setTotalCount(count || 0);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch room types",
        variant: "destructive",
      });
      setRoomTypes([]);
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
          .from("room_types")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false),
        supabase
          .from("room_types")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false)
          .eq("is_active", true),
        supabase
          .from("room_types")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false)
          .gte("created_at", todayStart),
        supabase
          .from("room_types")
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

  // Effects
  useEffect(() => {
    if (!flagLoading && !isRoomMasterEnabled) {
      toast({
        title: "Access Denied",
        description: "Room Master module is currently disabled.",
        variant: "destructive",
      });
      navigate("/dashboard");
    }
  }, [isRoomMasterEnabled, flagLoading, navigate, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchMasterGroups();
    fetchProperties();
  }, []);

  useEffect(() => {
    fetchRoomTypes();
    fetchStats();
  }, [currentPage, debouncedSearchTerm, selectedProperty]);

  useEffect(() => {
    if (filteredProperties.length > 0 && !selectedProperty) {
      setSelectedProperty(filteredProperties[0].id);
    } else if (filteredProperties.length === 0) {
      setSelectedProperty("");
    }
  }, [filteredProperties, selectedProperty]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm, selectedMasterGroup, selectedProperty]);

  const handleDelete = async () => {
    if (!deletingRoomType) return;

    try {
      const { error } = await supabase
        .from("room_types")
        .update({ is_deleted: true })
        .eq("id", deletingRoomType.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Room type deleted successfully",
      });
      fetchRoomTypes();
      fetchStats();
      setDeletingRoomType(null);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete room type",
        variant: "destructive",
      });
    }
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);

  if (!isRoomMasterEnabled) {
    return null;
  }

  return (
    <PermissionGuard module="Room_type" action="view">
      <div className="mx-auto">
        {/* Elegant Page Header */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30 mb-6">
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
                  Room <span className="text-[#81928d]">Types</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Manage room type configurations and details
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Eye className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">{totalCount}</span>
                    <span className="text-sm text-slate-300">room types</span>
                  </div>
                </div>
                <PermissionGuard module="Room_type" action="add" fallback={null}>
                  <Button
                    onClick={() => setShowForm(true)}
                    className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add Room Type
                  </Button>
                </PermissionGuard>
              </div>
            </div>
          </div>
        </div>

        {/* Property Filter & Search */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label className="text-sm font-medium text-slate-700 mb-2 block">
                Filter by Master Group
              </Label>
              <Select value={selectedMasterGroup} onValueChange={handleMasterGroupChange}>
                <SelectTrigger className="h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]">
                  <SelectValue placeholder="All Master Groups" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Master Groups</SelectItem>
                  {masterGroups.map((group) => (
                    <SelectItem key={group.id} value={group.id}>
                      {group.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm font-medium text-slate-700 mb-2 block">
                Filter by Property
              </Label>
              <Select value={selectedProperty} onValueChange={setSelectedProperty}>
                <SelectTrigger className="h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]">
                  <SelectValue placeholder="Select property" />
                </SelectTrigger>
                <SelectContent>
                  {filteredProperties.map((property) => (
                    <SelectItem key={property.id} value={property.id}>
                      {property.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm font-medium text-slate-700 mb-2 block">
                Search Room Types
              </Label>
              <div className="relative">
                <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
                <Input
                  type="text"
                  placeholder="Search by name, code..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Room Type Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-6">
          {loading ? (
            <div className="col-span-full p-12 text-center">
              <div className="animate-pulse">
                <div className="h-4 bg-gradient-to-r from-[#81928d]/20 to-[#81928d]/10 rounded-xl w-1/4 mx-auto mb-4"></div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="bg-gradient-to-r from-slate-100 to-slate-50 rounded-2xl h-80"></div>
                  ))}
                </div>
              </div>
            </div>
          ) : roomTypes.length === 0 ? (
            <div className="col-span-full p-12 text-center">
              <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                <Eye className="h-12 w-12 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                No room types found
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                {debouncedSearchTerm
                  ? "Try adjusting your search criteria."
                  : "Room types will appear here when added."}
              </p>
            </div>
          ) : (
            roomTypes.map((roomType) => (
              <div key={roomType.id} className="group">
                <Card className="group hover:shadow-xl transition-all duration-300 border-slate-200 overflow-hidden bg-white h-full">
                  {/* Image Section */}
                  <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                    <img
                      src={
                        roomType.image_url ||
                        "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?q=80&w=400&auto=format&fit=crop"
                      }
                      alt={roomType.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {/* Status Badge */}
                    <div className="absolute top-2 right-2">
                      <Badge
                        variant={roomType.is_active ? "default" : "secondary"}
                        className={`text-xs font-medium bg-white/90 backdrop-blur-sm ${roomType.is_active
                            ? "text-green-800 border-green-200"
                            : "text-slate-600 border-slate-200"
                          }`}
                      >
                        {roomType.is_active ? "✓ Active" : "✕ Inactive"}
                      </Badge>
                    </div>
                  </div>

                  {/* Content Section */}
                  <CardContent className="p-4 flex-1 flex flex-col">
                    <div className="flex-1">
                      <CardTitle className="text-lg text-slate-900 mb-1 line-clamp-1">
                        {roomType.name}
                      </CardTitle>
                      <div className="text-sm text-[#81928d] font-medium mb-1">
                        Code: {roomType.code}
                      </div>
                      <div className="text-sm text-slate-500 mb-3">
                        {roomType.properties_admin?.name || ""}
                      </div>

                      {/* Room Type Details Grid */}
                      <div className="grid grid-cols-2 gap-2 mb-4">
                        <div className="bg-slate-50 rounded-lg p-2">
                          <span className="text-[10px] text-slate-400 block uppercase tracking-wide">
                            Base Occupancy
                          </span>
                          <span className="text-sm font-medium text-[#81928d]">
                            {roomType.base_occupancy} persons
                          </span>
                        </div>
                        <div className="bg-slate-50 rounded-lg p-2">
                          <span className="text-[10px] text-slate-400 block uppercase tracking-wide">
                            Max Occupancy
                          </span>
                          <span className="text-sm font-medium text-[#81928d]">
                            {roomType.max_occupancy} persons
                          </span>
                        </div>
                        <div className="bg-slate-50 rounded-lg p-2">
                          <span className="text-[10px] text-slate-400 block uppercase tracking-wide">
                            Bed Type
                          </span>
                          <span className="text-sm font-medium text-slate-700">
                            {roomType.bed_type || "N/A"}
                          </span>
                        </div>
                        <div className="bg-slate-50 rounded-lg p-2">
                          <span className="text-[10px] text-slate-400 block uppercase tracking-wide">
                            Extra Charge
                          </span>
                          <span className="text-sm font-medium text-slate-700">
                            ₹{roomType.extra_bed_charge || 0}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-2 mt-auto border-t border-slate-100 pt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setViewingRoomType(roomType);
                        }}
                        className="flex-1 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors"
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Button>
                      <PermissionGuard
                        module="Room_type"
                        action="edit"
                        fallback={null}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setEditingRoomType(roomType);
                            setShowForm(true);
                          }}
                          className="hover:bg-amber-500 hover:text-white hover:border-amber-500 transition-colors"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </PermissionGuard>
                      <PermissionGuard
                        module="Room_type"
                        action="delete"
                        fallback={null}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDeletingRoomType(roomType);
                          }}
                          className="hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </PermissionGuard>
                    </div>
                  </CardContent>
                </Card>
              </div>
            ))
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
            <div className="flex items-center justify-between p-4">
              <div className="text-sm text-slate-700">
                Showing{" "}
                {totalCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{" "}
                {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount}{" "}
                room types
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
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
                        className={`h-8 w-8 p-0 rounded-lg transition-all duration-300 ${currentPage === pageNum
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
                        className={`h-8 w-8 p-0 rounded-lg transition-all duration-300 ${currentPage === totalPages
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
                  onClick={() =>
                    setCurrentPage((prev) => Math.min(prev + 1, totalPages))
                  }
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
                setEditingRoomType(null);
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
                  {/* Fixed Header */}
                  <div className="flex-shrink-0 p-6 border-b border-slate-200">
                    <DialogHeader>
                      <div className="flex justify-between items-center">
                        <DialogTitle className="text-2xl font-semibold text-slate-900">
                          {editingRoomType ? "Edit Room Type" : "Add New Room Type"}
                        </DialogTitle>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowForm(false);
                            setEditingRoomType(null);
                          }}
                          className="h-8 w-8 p-0 hover:bg-slate-100"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </DialogHeader>
                  </div>

                  {/* Scrollable Form Content */}
                  <div className="flex-1 overflow-y-auto p-6 scrollbar-hide">
                    <RoomTypesForm
                      roomType={editingRoomType}
                      defaultMasterGroupId={selectedMasterGroup}
                      defaultPropertyId={selectedProperty}
                      onClose={() => {
                        setShowForm(false);
                        setEditingRoomType(null);
                      }}
                      onSuccess={() => {
                        fetchRoomTypes();
                        fetchStats();
                        setShowForm(false);
                        setEditingRoomType(null);
                      }}
                    />
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* View Modal */}
        {viewingRoomType && (
          <Dialog
            open={!!viewingRoomType}
            onOpenChange={() => setViewingRoomType(null)}
          >
            <DialogContent className="max-w-4xl max-h-[95vh] overflow-hidden bg-white p-0 [&>button]:hidden">
              <div className="flex h-full">
                <div className="w-2/5 bg-slate-50 p-6">
                  <div className="space-y-4">
                    <div className="aspect-video bg-white rounded-lg overflow-hidden border border-slate-200">
                      <img
                        src={
                          viewingRoomType.image_url ||
                          "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?q=80&w=400&auto=format&fit=crop"
                        }
                        alt={viewingRoomType.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                  <DialogHeader className="mb-6">
                    <DialogTitle className="text-2xl font-semibold text-slate-900 flex items-center gap-3">
                      {viewingRoomType.name}
                      <Badge
                        variant={viewingRoomType.is_active ? "default" : "secondary"}
                        className={`text-sm ${viewingRoomType.is_active
                            ? "bg-green-100 text-green-800 border-green-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                      >
                        {viewingRoomType.is_active ? "✓ Active" : "✕ Inactive"}
                      </Badge>
                    </DialogTitle>
                  </DialogHeader>

                  <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Code</label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomType.code}</p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Bed Type</label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomType.bed_type || "N/A"}</p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Base Occupancy</label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomType.base_occupancy} persons</p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Max Occupancy</label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomType.max_occupancy} persons</p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Bed Count</label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomType.bed_count}</p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Extra Bed Capacity</label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomType.extra_bed_capacity}</p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Extra Bed Charge</label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">₹{viewingRoomType.extra_bed_charge}</p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Base Price</label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">₹{viewingRoomType.price}/night</p>
                      </div>
                    </div>

                    {viewingRoomType.description && (
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide block mb-2">Description</label>
                        <p className="text-slate-900 leading-relaxed">{viewingRoomType.description}</p>
                      </div>
                    )}

                    <div className="flex gap-3 pt-4 border-t border-slate-200">
                      <PermissionGuard module="Room_type" action="edit" fallback={null}>
                        <Button
                          onClick={() => {
                            setEditingRoomType(viewingRoomType);
                            setViewingRoomType(null);
                            setShowForm(true);
                          }}
                          className="bg-[#81928d] hover:bg-[#6d7d78] text-white"
                        >
                          <Edit className="h-4 w-4 mr-2" />
                          Edit Room Type
                        </Button>
                      </PermissionGuard>
                      <Button variant="outline" onClick={() => setViewingRoomType(null)}>
                        Close
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Delete Confirmation */}
        <AlertDialog
          open={!!deletingRoomType}
          onOpenChange={() => setDeletingRoomType(null)}
        >
          <AlertDialogContent className="max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="h-5 w-5" />
                Delete Room Type
              </AlertDialogTitle>
              <AlertDialogDescription className="text-slate-600">
                Are you sure you want to delete{" "}
                <strong>"{deletingRoomType?.name}"</strong>? This action cannot
                be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setDeletingRoomType(null)}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PermissionGuard>
  );
};

export default RoomTypes;
