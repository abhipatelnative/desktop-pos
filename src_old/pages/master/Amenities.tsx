import React, { useState, useEffect } from "react";
import { Plus, Edit, Trash2, Search, Eye, X, Star, ChevronLeft, ChevronRight } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import AmenitiesForm from "@/components/master-tables/AmenitiesForm";
import { motion } from "framer-motion";
import { PermissionGuard } from "@/components/PermissionGuard";

interface Amenity {
  id: string;
  name: string;
  category: string;
  sub_category?: string;
  description?: string;
  is_chargeable: boolean;
  charge_amount: number;
  charge_type?: string;
  is_active: boolean;
  created_at: string;
}

const Amenities = () => {
  return (
    <PermissionGuard module="amenties" action="view">
      <AmenitiesContent />
    </PermissionGuard>
  );
};

const AmenitiesContent = () => {
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingAmenity, setEditingAmenity] = useState<Amenity | null>(null);
  const [viewingAmenity, setViewingAmenity] = useState<Amenity | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(12);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    chargeable: 0,
    today: 0,
    thisWeek: 0
  });
  const { toast } = useToast();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchAmenities();
    fetchStats();
  }, [currentPage, debouncedSearchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm]);

  const fetchAmenities = async () => {
    try {
      setLoading(true);
      
      let query = supabase
        .from("amenities_admin")
        .select("*", { count: 'exact' })
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      if (debouncedSearchTerm.trim()) {
        const searchPattern = `%${debouncedSearchTerm.trim()}%`;
        query = query.or(`name.ilike.${searchPattern},category.ilike.${searchPattern}`);
      }

      const startRange = (currentPage - 1) * itemsPerPage;
      const endRange = startRange + itemsPerPage - 1;
      query = query.range(startRange, endRange);

      const { data, error, count } = await query;

      if (error) throw error;
      setAmenities(data || []);
      setTotalCount(count || 0);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch amenities",
        variant: "destructive",
      });
      setAmenities([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const today = new Date();
      const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
      const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

      const [totalRes, activeRes, chargeableRes, todayRes, weekRes] = await Promise.all([
        supabase.from('amenities_admin').select('*', { count: 'exact', head: true }).eq('is_deleted', false),
        supabase.from('amenities_admin').select('*', { count: 'exact', head: true }).eq('is_deleted', false).eq('is_active', true),
        supabase.from('amenities_admin').select('*', { count: 'exact', head: true }).eq('is_deleted', false).eq('is_chargeable', true),
        supabase.from('amenities_admin').select('*', { count: 'exact', head: true }).eq('is_deleted', false).gte('created_at', todayStart),
        supabase.from('amenities_admin').select('*', { count: 'exact', head: true }).eq('is_deleted', false).gte('created_at', weekStart)
      ]);

      setStats({
        total: totalRes.count || 0,
        active: activeRes.count || 0,
        chargeable: chargeableRes.count || 0,
        today: todayRes.count || 0,
        thisWeek: weekRes.count || 0
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this amenity?")) return;

    try {
      const { error } = await supabase
        .from("amenities_admin")
        .update({ is_deleted: true })
        .eq("id", id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Amenity deleted successfully",
      });
      fetchAmenities();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete amenity",
        variant: "destructive",
      });
    }
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);

 

  return (
    <PermissionGuard module="amenties" action="view">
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
                  Property <span className="text-[#81928d]">Amenities</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Manage property amenities and services
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Star className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">
                      {totalCount}
                    </span>
                    <span className="text-sm text-slate-300">amenities</span>
                  </div>
                </div>
                <PermissionGuard module="amenties" action="add" fallback={null}>
                  <Button 
                    onClick={() => setShowForm(true)}
                    className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add Amenity
                  </Button>
                </PermissionGuard>
              </div>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        {/* <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-[#81928d]/30 hover:-translate-y-1">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    Total Amenities
                  </p>
                  <p
                    className="text-2xl font-bold text-[#1e2a23]"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.total}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl">
                  <Star className="h-6 w-6 text-[#1e2a23]" />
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
                  <Badge className="h-6 w-6 text-emerald-700 bg-transparent border-0 p-0" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-amber-300 hover:-translate-y-1">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Paid</p>
                  <p
                    className="text-2xl font-bold text-amber-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.chargeable}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-amber-500/20 to-amber-500/10 rounded-xl">
                  <Plus className="h-6 w-6 text-amber-700" />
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
                  <Plus className="h-6 w-6 text-purple-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-indigo-300 hover:-translate-y-1">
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
                  <Star className="h-6 w-6 text-indigo-700" />
                </div>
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
              placeholder="Search by name, category, or property..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
            />
          </div>
        </div>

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
          ) : amenities.length === 0 ? (
            <div className="col-span-full p-12 text-center">
              <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                <Star className="h-12 w-12 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                No amenities found
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                {debouncedSearchTerm 
                  ? 'Try adjusting your search criteria.' 
                  : 'Amenities will appear here when added.'}
              </p>
            </div>
          ) : (
            amenities.map((amenity, index) => (
              <div key={amenity.id} className="group">
            <Card className="group hover:shadow-xl transition-all duration-300 border-slate-200 overflow-hidden bg-white h-full">
              {/* Icon Section */}
              <div className="relative aspect-[4/3] bg-gradient-to-br from-[#81928d]/10 to-[#6d7d78]/20 overflow-hidden flex items-center justify-center">
                <div className="text-6xl text-[#81928d]/60">
                  {amenity.category === 'Spa & Wellness' ? '🧘' :
                   amenity.category === 'Recreation' ? '🎯' :
                   amenity.category === 'Business' ? '💼' :
                   amenity.category === 'Dining' ? '🍽️' :
                   amenity.category === 'Fitness' ? '💪' :
                   amenity.category === 'Pool' ? '🏊' :
                   amenity.category === 'Transportation' ? '🚗' :
                   amenity.category === 'Technology' ? '📱' :
                   amenity.is_chargeable ? '💰' : '⭐'}
                </div>
                
                {/* Status Badge */}
                <div className="absolute top-2 right-2">
                  <Badge
                    variant={amenity.is_active ? "default" : "secondary"}
                    className={`text-xs font-medium bg-white/90 backdrop-blur-sm ${
                      amenity.is_active 
                        ? "text-green-800 border-green-200" 
                        : "text-slate-600 border-slate-200"
                    }`}
                  >
                    {amenity.is_active ? "✓ Active" : "✕ Inactive"}
                  </Badge>
                </div>
                
                {/* Chargeable Badge */}
                {amenity.is_chargeable && (
                  <div className="absolute top-2 left-2">
                    <Badge
                      variant="outline"
                      className="text-xs font-medium bg-amber-100/90 text-amber-800 border-amber-200 backdrop-blur-sm"
                    >
                      💰 Paid
                    </Badge>
                  </div>
                )}
              </div>
              
              {/* Content Section */}
              <CardContent className="p-4 flex-1 flex flex-col">
                <div className="flex-1">
                  <CardTitle className="text-lg text-slate-900 mb-2 line-clamp-1">
                    {amenity.name}
                  </CardTitle>
                  <div className="text-sm text-slate-600 mb-2">
                    <span className="font-medium">Category: </span>{amenity.category}
                  </div>
                  {amenity.description && (
                    <p className="text-slate-500 text-sm line-clamp-2 mb-3">{amenity.description}</p>
                  )}
                  
                  {/* Amenity Details */}
                  <div className="grid grid-cols-1 gap-2 mb-4">
                    {amenity.sub_category && (
                      <div className="bg-slate-50 rounded-lg p-2">
                        <span className="text-xs text-slate-500 block">Sub Category</span>
                        <span className="text-sm font-medium text-slate-900">{amenity.sub_category}</span>
                      </div>
                    )}
                    {amenity.is_chargeable && (
                      <div className="bg-amber-50 rounded-lg p-2">
                        <span className="text-xs text-amber-600 block">Charge</span>
                        <span className="text-sm font-medium text-amber-800">₹{amenity.charge_amount} {amenity.charge_type && `/ ${amenity.charge_type}`}</span>
                      </div>
                    )}

                  </div>
                </div>
                
                {/* Action Buttons */}
                <div className="flex gap-2 mt-auto">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setViewingAmenity(amenity);
                    }}
                    className="flex-1 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors"
                  >
                    <Eye className="h-4 w-4 mr-1" />
                    View
                  </Button>
                  <PermissionGuard module="amenties" action="edit" fallback={null}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setEditingAmenity(amenity);
                        setShowForm(true);
                      }}
                      className="hover:bg-amber-500 hover:text-white hover:border-amber-500 transition-colors"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                  </PermissionGuard>
                  <PermissionGuard module="amenties" action="delete" fallback={null}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleDelete(amenity.id);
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
                Showing {totalCount === 0 ? 0 : ((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} amenities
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
              setEditingAmenity(null);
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
                        {editingAmenity ? 'Edit Amenity' : 'Add New Amenity'}
                      </DialogTitle>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => {
                          setShowForm(false);
                          setEditingAmenity(null);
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
                  <AmenitiesForm
                    amenity={editingAmenity}
                    onClose={() => {
                      setShowForm(false);
                      setEditingAmenity(null);
                    }}
                    onSuccess={() => {
                      fetchAmenities();
                      fetchStats();
                      setShowForm(false);
                      setEditingAmenity(null);
                    }}
                  />
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* View Amenity Modal */}
      {viewingAmenity && (
        <Dialog open={!!viewingAmenity} onOpenChange={() => setViewingAmenity(null)}>
          <DialogContent className="max-w-4xl max-h-[95vh] overflow-hidden bg-white p-0">
            <div className="flex h-full">
              {/* Left Panel - Icon */}
              <div className="w-2/5 bg-slate-50 p-6">
                <div className="space-y-4">
                  <div className="aspect-video bg-gradient-to-br from-[#81928d]/10 to-[#6d7d78]/20 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center">
                    <div className="text-8xl text-[#81928d]/60">
                      {viewingAmenity.category === 'Spa & Wellness' ? '🧘' :
                       viewingAmenity.category === 'Recreation' ? '🎯' :
                       viewingAmenity.category === 'Business' ? '💼' :
                       viewingAmenity.category === 'Dining' ? '🍽️' :
                       viewingAmenity.category === 'Fitness' ? '💪' :
                       viewingAmenity.category === 'Pool' ? '🏊' :
                       viewingAmenity.category === 'Transportation' ? '🚗' :
                       viewingAmenity.category === 'Technology' ? '📱' :
                       viewingAmenity.is_chargeable ? '💰' : '⭐'}
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Right Panel - Details */}
              <div className="flex-1 overflow-y-auto p-6">
                <DialogHeader className="mb-6">
                  <DialogTitle className="text-2xl font-semibold text-slate-900 flex items-center gap-3">
                    {viewingAmenity.name}
                    <Badge
                      variant={viewingAmenity.is_active ? "default" : "secondary"}
                      className={`text-sm ${
                        viewingAmenity.is_active 
                          ? "bg-green-100 text-green-800 border-green-200" 
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      {viewingAmenity.is_active ? "✓ Active" : "✕ Inactive"}
                    </Badge>
                    {viewingAmenity.is_chargeable && (
                      <Badge className="bg-amber-100 text-amber-800 border-amber-200">
                        💰 Paid
                      </Badge>
                    )}
                  </DialogTitle>
                </DialogHeader>
                
                <div className="space-y-6">
                  {/* Basic Info */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-50 rounded-lg p-4">
                      <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Category</label>
                      <p className="text-lg font-semibold text-slate-900 mt-1">{viewingAmenity.category}</p>
                    </div>
                    {viewingAmenity.sub_category && (
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Sub Category</label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">{viewingAmenity.sub_category}</p>
                      </div>
                    )}
                    {viewingAmenity.is_chargeable && (
                      <>
                        <div className="bg-amber-50 rounded-lg p-4">
                          <label className="text-sm font-medium text-amber-600 uppercase tracking-wide">Charge Amount</label>
                          <p className="text-lg font-semibold text-amber-800 mt-1">₹{viewingAmenity.charge_amount}</p>
                        </div>
                        <div className="bg-amber-50 rounded-lg p-4">
                          <label className="text-sm font-medium text-amber-600 uppercase tracking-wide">Charge Type</label>
                          <p className="text-lg font-semibold text-amber-800 mt-1">{viewingAmenity.charge_type || "N/A"}</p>
                        </div>
                      </>
                    )}

                  </div>

                  {/* Description */}
                  {viewingAmenity.description && (
                    <div className="bg-slate-50 rounded-lg p-4">
                      <label className="text-sm font-medium text-slate-500 uppercase tracking-wide block mb-2">Description</label>
                      <p className="text-slate-900 leading-relaxed">{viewingAmenity.description}</p>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex gap-3 pt-4 border-t border-slate-200">
                    <PermissionGuard module="amenties" action="edit" fallback={null}>
                      <Button
                        onClick={() => {
                          setEditingAmenity(viewingAmenity);
                          setViewingAmenity(null);
                          setShowForm(true);
                        }}
                        className="bg-[#81928d] hover:bg-[#6d7d78] text-white"
                      >
                        <Edit className="h-4 w-4 mr-2" />
                        Edit Amenity
                      </Button>
                    </PermissionGuard>
                    <Button
                      variant="outline"
                      onClick={() => setViewingAmenity(null)}
                    >
                      Close
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      </div>
    </PermissionGuard>
  );
};

export default Amenities;
