import React, { useState, useEffect } from "react";
import { Plus, Edit, Trash2, Search, Eye, X, Loader2, ChevronLeft, ChevronRight, AlertTriangle, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import PropertiesForm from "@/components/master-tables/PropertiesForm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { motion } from "framer-motion";
import { PermissionGuard } from "@/components/PermissionGuard";

interface Property {
  id: string;
  master_property_id?: string;
  name: string;
  code: string;
  description?: string;
  type: string;
  category: string;
  star_rating: number;
  email?: string;
  phone?: string;
  address_line1?: string;
  address_line2?: string;
  city: string;
  state: string;
  country?: string;
  pincode?: string;
  image_url?: string;
  images?: string[];
  original_price?: number;
  discount?: number;
  final_price?: number;
  is_active: boolean;
  created_at: string;
}

const Properties = () => {
  return (
    <PermissionGuard module="Properties" action="view">
      <PropertiesContent />
    </PermissionGuard>
  );
};

const PropertiesContent = () => {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [viewingProperty, setViewingProperty] = useState<Property | null>(null);
  const [deletingProperty, setDeletingProperty] = useState<Property | null>(null);
  const [currentImageIndex, setCurrentImageIndex] = useState<{ [key: string]: number }>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(12);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    today: 0,
    thisWeek: 0
  });
  const [masterProperties, setMasterProperties] = useState<{ id: string, name: string }[]>([]);
  const [selectedMasterId, setSelectedMasterId] = useState<string>("all");
  const { toast } = useToast();

  // Debounce search term
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchMasterProperties();
  }, []);

  useEffect(() => {
    fetchProperties();
    fetchStats();
  }, [currentPage, debouncedSearchTerm, selectedMasterId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm, selectedMasterId]);

  const fetchMasterProperties = async () => {
    try {
      const { data, error } = await supabase
        .from('master_properties')
        .select('id, name')
        .eq('is_active', true)
        .eq('is_deleted', false)
        .order('name');
      if (error) throw error;
      setMasterProperties(data || []);
    } catch (err) {
      console.error("Failed to fetch master properties", err);
    }
  };

  // Prevent modal from closing when tab becomes inactive
  useEffect(() => {
    const handleVisibilityChange = () => {
      // Don't close modals when tab becomes hidden/visible
      if (document.hidden) {
        // Tab is now hidden - do nothing
        return;
      }
      // Tab is now visible - do nothing
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const fetchProperties = async () => {
    try {
      setLoading(true);

      let query = supabase
        .from("properties_admin")
        .select("*", { count: 'exact' })
        .eq("is_deleted", false);

      // Apply master property filter
      if (selectedMasterId === "none") {
        query = query.is("master_property_id", null);
      } else if (selectedMasterId !== "all") {
        query = query.eq("master_property_id", selectedMasterId);
      }

      // Apply search filter
      if (debouncedSearchTerm.trim()) {
        const searchPattern = `%${debouncedSearchTerm.trim()}%`;
        query = query.or(`name.ilike.${searchPattern},code.ilike.${searchPattern},city.ilike.${searchPattern}`);
      }

      // Apply pagination
      const startRange = (currentPage - 1) * itemsPerPage;
      const endRange = startRange + itemsPerPage - 1;
      query = query.range(startRange, endRange).order("created_at", { ascending: false });

      const { data, error, count } = await query;

      if (error) throw error;
      setProperties(data || []);
      setTotalCount(count || 0);

      // Initialize image indices
      const indices: { [key: string]: number } = {};
      data?.forEach(property => {
        indices[property.id] = 0;
      });
      setCurrentImageIndex(indices);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch properties",
        variant: "destructive",
      });
      setProperties([]);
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

      const getBaseQuery = () => {
        let q = supabase.from('properties_admin').select('*', { count: 'exact', head: true }).eq('is_deleted', false);
        if (selectedMasterId === "none") {
          q = q.is("master_property_id", null);
        } else if (selectedMasterId !== "all") {
          q = q.eq("master_property_id", selectedMasterId);
        }
        return q;
      };

      const [totalRes, activeRes, todayRes, weekRes] = await Promise.all([
        getBaseQuery(),
        getBaseQuery().eq('is_active', true),
        getBaseQuery().gte('created_at', todayStart),
        getBaseQuery().gte('created_at', weekStart)
      ]);

      const total = totalRes.count || 0;
      const active = activeRes.count || 0;

      setStats({
        total,
        active,
        inactive: total - active,
        today: todayRes.count || 0,
        thisWeek: weekRes.count || 0
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const handleDelete = async () => {
    if (!deletingProperty) return;

    try {
      const { error } = await supabase
        .from("properties_admin")
        .update({ is_deleted: true })
        .eq("id", deletingProperty.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Property deleted successfully",
      });
      fetchProperties();
      fetchStats();
      setDeletingProperty(null);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete property",
        variant: "destructive",
      });
    }
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);

  const nextImage = (propertyId: string, images: string[]) => {
    setCurrentImageIndex(prev => ({
      ...prev,
      [propertyId]: (prev[propertyId] + 1) % images.length
    }));
  };

  const prevImage = (propertyId: string, images: string[]) => {
    setCurrentImageIndex(prev => ({
      ...prev,
      [propertyId]: prev[propertyId] === 0 ? images.length - 1 : prev[propertyId] - 1
    }));
  };

  const getPropertyImages = (property: Property): string[] => {
    if (property.images && property.images.length > 0) {
      return property.images;
    }
    return property.image_url ? [property.image_url] : ['https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=400&auto=format&fit=crop'];
  };



  return (
    <PermissionGuard module="Properties" action="view">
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
                  Properties <span className="text-[#81928d]">Management</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Manage property information and details
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Eye className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">
                      {totalCount}
                    </span>
                    <span className="text-sm text-slate-300">properties</span>
                  </div>
                </div>
                <PermissionGuard module="Properties" action="add" fallback={null}>
                  <Button
                    onClick={() => setShowForm(true)}
                    className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                  >
                    <Plus className="w-4 h-4" />
                    Property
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
                    Total Properties
                  </p>
                  <p
                    className="text-2xl font-bold text-[#1e2a23]"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.total}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl">
                  <Eye className="h-6 w-6 text-[#1e2a23]" />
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

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-slate-300 hover:-translate-y-1">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Inactive</p>
                  <p
                    className="text-2xl font-bold text-slate-600"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.inactive}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-slate-500/20 to-slate-500/10 rounded-xl">
                  <X className="h-6 w-6 text-slate-600" />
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
                  <Loader2 className="h-6 w-6 text-indigo-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div> */}

        <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10 mb-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
              <Input
                type="text"
                placeholder="Search by name, code, or city..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
              />
            </div>

            <div className="w-full md:w-64">
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d] z-10" />
                <Select
                  value={selectedMasterId}
                  onValueChange={(value) => setSelectedMasterId(value)}
                >
                  <SelectTrigger className="pl-10 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white text-slate-700">
                    <SelectValue placeholder="All Master Groups" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-[#81928d]/20">
                    <SelectItem value="all">All Master Groups</SelectItem>
                    <SelectItem value="none">Independent (No Group)</SelectItem>
                    {masterProperties.map((mp) => (
                      <SelectItem key={mp.id} value={mp.id}>
                        {mp.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>

        {/* Properties Grid */}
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
          ) : properties.length === 0 ? (
            <div className="col-span-full p-12 text-center">
              <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                <Eye className="h-12 w-12 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                No properties found
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                {debouncedSearchTerm
                  ? 'Try adjusting your search criteria.'
                  : 'Properties will appear here when added.'}
              </p>
            </div>
          ) : (
            properties.map((property, index) => {
              const images = getPropertyImages(property);
              const currentIndex = currentImageIndex[property.id] || 0;

              return (
                <div key={property.id} className="group">
                  <Card className="group hover:shadow-xl transition-all duration-300 border-slate-200 overflow-hidden bg-white h-full">
                    {/* Image Section */}
                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                      <img
                        src={images[currentIndex]}
                        alt={property.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />

                      {/* Image Navigation */}
                      {images.length > 1 && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-1 h-8 w-8"
                            onClick={(e) => {
                              e.stopPropagation();
                              prevImage(property.id, images);
                            }}
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-1 h-8 w-8"
                            onClick={(e) => {
                              e.stopPropagation();
                              nextImage(property.id, images);
                            }}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Button>

                          {/* Image Indicators */}
                          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                            {images.map((_, idx) => (
                              <div
                                key={idx}
                                className={`w-2 h-2 rounded-full transition-colors ${idx === currentIndex ? 'bg-white' : 'bg-white/50'
                                  }`}
                              />
                            ))}
                          </div>
                        </>
                      )}

                      {/* Status Badge */}
                      <div className="absolute top-2 right-2">
                        <Badge
                          variant={property.is_active ? "default" : "secondary"}
                          className={`text-xs font-medium bg-white/90 backdrop-blur-sm ${property.is_active
                            ? "text-green-800 border-green-200"
                            : "text-slate-600 border-slate-200"
                            }`}
                        >
                          {property.is_active ? "✓ Active" : "✕ Inactive"}
                        </Badge>
                      </div>
                    </div>

                    {/* Content Section */}
                    <CardContent className="p-4 flex-1 flex flex-col">
                      <div className="flex-1">
                        <CardTitle className="text-lg text-slate-900 mb-2 line-clamp-1">
                          {property.name}
                        </CardTitle>
                        <div className="text-sm text-slate-600 mb-2">
                          <span className="font-medium">Code: </span>{property.code}
                        </div>
                        {property.description && (
                          <p className="text-slate-500 text-sm line-clamp-2 mb-3">{property.description}</p>
                        )}

                        {/* Property Details */}
                        <div className="grid grid-cols-2 gap-2 mb-4">
                          <div className="bg-slate-50 rounded-lg p-2">
                            <span className="text-xs text-slate-500 block">Type</span>
                            <span className="text-sm font-medium text-slate-900">{property.type}</span>
                          </div>
                          <div className="bg-slate-50 rounded-lg p-2">
                            <span className="text-xs text-slate-500 block">Rating</span>
                            <span className="text-sm font-medium text-slate-900 flex items-center gap-1">
                              {property.star_rating} <span className="text-amber-400">⭐</span>
                            </span>
                          </div>
                          {property.final_price && (
                            <div className="bg-slate-50 rounded-lg p-2">
                              <span className="text-xs text-slate-500 block">Price</span>
                              <div className="flex flex-col">
                                {property.discount && property.discount > 0 ? (
                                  <>
                                    <span className="text-xs text-slate-400 line-through">₹{property.original_price}</span>
                                    <span className="text-sm font-medium text-slate-900">₹{property.final_price}</span>
                                  </>
                                ) : (
                                  <span className="text-sm font-medium text-slate-900">₹{property.final_price}</span>
                                )}
                              </div>
                            </div>
                          )}
                          {property.discount && property.discount > 0 && (
                            <div className="bg-green-50 rounded-lg p-2">
                              <span className="text-xs text-green-600 block">Discount</span>
                              <span className="text-sm font-medium text-green-700">{property.discount}% OFF</span>
                            </div>
                          )}
                          <div className="bg-slate-50 rounded-lg p-2 col-span-2">
                            <span className="text-xs text-slate-500 block">Location</span>
                            <span className="text-sm font-medium text-slate-900">
                              {property.city}, {property.state}
                            </span>
                          </div>
                          {property.master_property_id && (
                            <div className="bg-amber-50/30 rounded-lg p-2 col-span-2 border border-amber-100/50">
                              <span className="text-xs text-amber-600/70 block">Master Property</span>
                              <span className="text-sm font-semibold text-slate-900">
                                {masterProperties.find(mp => mp.id === property.master_property_id)?.name || "Unknown Master"}
                              </span>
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
                            setViewingProperty(property);
                          }}
                          className="flex-1 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors"
                        >
                          <Eye className="h-4 w-4 mr-1" />
                          View
                        </Button>
                        <PermissionGuard module="Properties" action="edit" fallback={null}>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingProperty(property);
                              setShowForm(true);
                            }}
                            className="hover:bg-amber-500 hover:text-white hover:border-amber-500 transition-colors"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard module="Properties" action="delete" fallback={null}>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setDeletingProperty(property);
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
              );
            })
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
            <div className="flex items-center justify-between p-4">
              <div className="text-sm text-slate-700">
                Showing {totalCount === 0 ? 0 : ((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} properties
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
              // Only allow closing via explicit user action
              if (!open) {
                setShowForm(false);
                setEditingProperty(null);
              }
            }}
          >
            <DialogContent
              className="max-w-7xl h-[95vh] bg-white p-0 flex flex-col [&>button]:hidden"
              onPointerDownOutside={(e) => e.preventDefault()}
              onEscapeKeyDown={(e) => e.preventDefault()}
            >
              <div className="flex h-full min-h-0">
                {/* Left Panel - Form */}
                <div className="flex-1 flex flex-col min-h-0">
                  {/* Fixed Header */}
                  <div className="flex-shrink-0 p-6 border-b border-slate-200">
                    <DialogHeader>
                      <div className="flex justify-between items-center">
                        <DialogTitle className="text-2xl font-semibold text-slate-900">
                          {editingProperty ? 'Edit Property' : 'Add New Property'}
                        </DialogTitle>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowForm(false);
                            setEditingProperty(null);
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
                    <PropertiesForm
                      property={editingProperty}
                      onClose={() => {
                        setShowForm(false);
                        setEditingProperty(null);
                      }}
                      onSuccess={() => {
                        fetchProperties();
                        fetchStats();
                        setShowForm(false);
                        setEditingProperty(null);
                      }}
                      onFormChange={() => { }} // Prevent auto-close
                    />
                  </div>
                </div>

                {/* Right Panel - Preview */}
                {editingProperty && (
                  <div className="w-80 bg-slate-50 border-l border-slate-200 p-6 overflow-y-auto">
                    <h3 className="text-lg font-semibold text-slate-900 mb-4">Property Preview</h3>
                    <div className="space-y-4">
                      <div className="aspect-video bg-white rounded-lg overflow-hidden border border-slate-200">
                        <img
                          src={getPropertyImages(editingProperty)[0]}
                          alt={editingProperty.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="bg-white rounded-lg p-4 border border-slate-200">
                        <h4 className="font-semibold text-slate-900 mb-2">{editingProperty.name}</h4>
                        <p className="text-sm text-slate-600 mb-2">Code: {editingProperty.code}</p>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-sm text-slate-600">Rating:</span>
                          <span className="text-sm font-medium">{editingProperty.star_rating} ⭐</span>
                        </div>
                        {editingProperty.final_price && (
                          <div className="mb-2">
                            <span className="text-sm text-slate-600">Price: </span>
                            {editingProperty.discount && editingProperty.discount > 0 ? (
                              <span className="text-sm font-medium">
                                <span className="line-through text-slate-400">₹{editingProperty.original_price}</span>
                                <span className="ml-2 text-green-600">₹{editingProperty.final_price}</span>
                                <span className="ml-1 text-xs text-green-600">({editingProperty.discount}% OFF)</span>
                              </span>
                            ) : (
                              <span className="text-sm font-medium">₹{editingProperty.final_price}</span>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-slate-500">
                          {editingProperty.city}, {editingProperty.state}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* View Property Modal */}
        {viewingProperty && (
          <Dialog open={!!viewingProperty} onOpenChange={() => setViewingProperty(null)}>
            <DialogContent className="max-w-6xl max-h-[95vh] bg-white p-0 flex flex-col">
              <div className="flex h-full min-h-0">
                {/* Left Panel - Images */}
                <div className="w-2/5 bg-slate-50 p-6 overflow-y-auto">
                  <div className="space-y-4">
                    <div className="aspect-video bg-white rounded-lg overflow-hidden border border-slate-200">
                      <img
                        src={getPropertyImages(viewingProperty)[currentImageIndex[viewingProperty.id] || 0]}
                        alt={viewingProperty.name}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Image Thumbnails */}
                    {getPropertyImages(viewingProperty).length > 1 && (
                      <div className="grid grid-cols-4 gap-2">
                        {getPropertyImages(viewingProperty).map((image, idx) => (
                          <div
                            key={idx}
                            className={`aspect-square bg-white rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${idx === (currentImageIndex[viewingProperty.id] || 0)
                              ? 'border-[#81928d]'
                              : 'border-slate-200 hover:border-slate-300'
                              }`}
                            onClick={() => setCurrentImageIndex(prev => ({ ...prev, [viewingProperty.id]: idx }))}
                          >
                            <img
                              src={image}
                              alt={`${viewingProperty.name} ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Panel - Details */}
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="flex-1 overflow-y-auto p-6">
                    <DialogHeader className="mb-6">
                      <DialogTitle className="text-2xl font-semibold text-slate-900 flex items-center gap-3">
                        {viewingProperty.name}
                        <Badge
                          variant={viewingProperty.is_active ? "default" : "secondary"}
                          className={`text-sm ${viewingProperty.is_active
                            ? "bg-green-100 text-green-800 border-green-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                        >
                          {viewingProperty.is_active ? "✓ Active" : "✕ Inactive"}
                        </Badge>
                      </DialogTitle>
                    </DialogHeader>

                    <div className="space-y-6">
                      {/* Basic Info */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="bg-slate-50 rounded-lg p-4">
                          <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Property Code</label>
                          <p className="text-lg font-semibold text-slate-900 mt-1">{viewingProperty.code}</p>
                        </div>
                        <div className="bg-slate-50 rounded-lg p-4">
                          <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Star Rating</label>
                          <p className="text-lg font-semibold text-slate-900 mt-1 flex items-center gap-2">
                            {viewingProperty.star_rating} <span className="text-amber-400">⭐</span>
                          </p>
                        </div>
                        <div className="bg-slate-50 rounded-lg p-4">
                          <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Type</label>
                          <p className="text-lg font-semibold text-slate-900 mt-1">{viewingProperty.type}</p>
                        </div>
                        <div className="bg-slate-50 rounded-lg p-4">
                          <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Category</label>
                          <p className="text-lg font-semibold text-slate-900 mt-1">{viewingProperty.category}</p>
                        </div>
                        {viewingProperty.master_property_id && (
                          <div className="bg-amber-50 rounded-lg p-4 col-span-2 border border-amber-200">
                            <label className="text-sm font-medium text-amber-600 uppercase tracking-wide">Master Property</label>
                            <p className="text-lg font-bold text-slate-900 mt-1">
                              {masterProperties.find(mp => mp.id === viewingProperty.master_property_id)?.name || "Unknown Master"}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Pricing Information */}
                      {(viewingProperty.original_price || viewingProperty.final_price) && (
                        <div>
                          <h4 className="text-lg font-semibold text-slate-900 mb-4">Pricing Information</h4>
                          <div className="grid grid-cols-3 gap-4">
                            {viewingProperty.original_price && (
                              <div className="bg-slate-50 rounded-lg p-4">
                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Original Price</label>
                                <p className="text-lg font-semibold text-slate-900 mt-1">₹{viewingProperty.original_price}</p>
                              </div>
                            )}
                            {viewingProperty.discount && viewingProperty.discount > 0 && (
                              <div className="bg-green-50 rounded-lg p-4">
                                <label className="text-sm font-medium text-green-600 uppercase tracking-wide">Discount</label>
                                <p className="text-lg font-semibold text-green-700 mt-1">{viewingProperty.discount}%</p>
                              </div>
                            )}
                            {viewingProperty.final_price && (
                              <div className="bg-blue-50 rounded-lg p-4">
                                <label className="text-sm font-medium text-blue-600 uppercase tracking-wide">Final Price</label>
                                <p className="text-lg font-semibold text-blue-700 mt-1">₹{viewingProperty.final_price}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Description */}
                      {viewingProperty.description && (
                        <div className="bg-slate-50 rounded-lg p-4">
                          <label className="text-sm font-medium text-slate-500 uppercase tracking-wide block mb-2">Description</label>
                          <p className="text-slate-900 leading-relaxed">{viewingProperty.description}</p>
                        </div>
                      )}

                      {/* Contact Information */}
                      <div>
                        <h4 className="text-lg font-semibold text-slate-900 mb-4">Contact Information</h4>
                        <div className="grid grid-cols-2 gap-4">
                          {viewingProperty.email && (
                            <div className="bg-slate-50 rounded-lg p-4">
                              <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Email</label>
                              <p className="text-lg font-semibold text-slate-900 mt-1">{viewingProperty.email}</p>
                            </div>
                          )}
                          {viewingProperty.phone && (
                            <div className="bg-slate-50 rounded-lg p-4">
                              <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Phone</label>
                              <p className="text-lg font-semibold text-slate-900 mt-1">{viewingProperty.phone}</p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Address Information */}
                      <div>
                        <h4 className="text-lg font-semibold text-slate-900 mb-4">Address Information</h4>
                        <div className="space-y-4">
                          {viewingProperty.address_line1 && (
                            <div className="bg-slate-50 rounded-lg p-4">
                              <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Address</label>
                              <div className="mt-1">
                                <p className="text-lg font-semibold text-slate-900">{viewingProperty.address_line1}</p>
                                {viewingProperty.address_line2 && (
                                  <p className="text-lg font-semibold text-slate-900">{viewingProperty.address_line2}</p>
                                )}
                              </div>
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-4">
                            <div className="bg-slate-50 rounded-lg p-4">
                              <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">City</label>
                              <p className="text-lg font-semibold text-slate-900 mt-1">{viewingProperty.city}</p>
                            </div>
                            <div className="bg-slate-50 rounded-lg p-4">
                              <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">State</label>
                              <p className="text-lg font-semibold text-slate-900 mt-1">{viewingProperty.state}</p>
                            </div>
                            {viewingProperty.country && (
                              <div className="bg-slate-50 rounded-lg p-4">
                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Country</label>
                                <p className="text-lg font-semibold text-slate-900 mt-1">{viewingProperty.country}</p>
                              </div>
                            )}
                            {viewingProperty.pincode && (
                              <div className="bg-slate-50 rounded-lg p-4">
                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Pincode</label>
                                <p className="text-lg font-semibold text-slate-900 mt-1">{viewingProperty.pincode}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex gap-3 pt-4 border-t border-slate-200">
                        <PermissionGuard module="Properties" action="edit" fallback={null}>
                          <Button
                            onClick={() => {
                              setEditingProperty(viewingProperty);
                              setViewingProperty(null);
                              setShowForm(true);
                            }}
                            className="bg-[#81928d] hover:bg-[#6d7d78] text-white"
                          >
                            <Edit className="h-4 w-4 mr-2" />
                            Edit Property
                          </Button>
                        </PermissionGuard>
                        <Button
                          variant="outline"
                          onClick={() => setViewingProperty(null)}
                        >
                          Close
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Delete Confirmation Modal */}
        <AlertDialog open={!!deletingProperty} onOpenChange={() => setDeletingProperty(null)}>
          <AlertDialogContent className="max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="h-5 w-5" />
                Delete Property
              </AlertDialogTitle>
              <AlertDialogDescription className="text-slate-600">
                Are you sure you want to delete <strong>"{deletingProperty?.name}"</strong>? This action cannot be undone and will permanently remove the property from the system.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setDeletingProperty(null)}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                Delete Property
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PermissionGuard>
  );
};

export default Properties;
