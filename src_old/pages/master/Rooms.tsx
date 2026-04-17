import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Plus,
  Edit,
  Trash2,
  Search,
  Eye,
  Loader2,
  X,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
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
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import RoomsForm from "@/components/master-tables/RoomsForm";
import AddRoomsToFloorForm from "@/components/master-tables/AddRoomsToFloorForm";
import { motion } from "framer-motion";
import { PermissionGuard } from "@/components/PermissionGuard";
import { useRoomMasterFlag } from "@/hooks/useRoomMasterFlag";
import { useNavigate } from "react-router-dom";

interface Room {
  id: string;
  property_id: string;
  room_type_id: string;
  room_number: string;
  floor?: number;
  wing?: string;
  view_type?: string;
  status: string;
  key_code?: string;
  tax_percentages?: string;
  is_active: boolean;
  images?: string[];
  properties_admin?: {
    name: string;
  };
  room_types?: {
    name: string;
    code: string;
  };
}

const Rooms = () => {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showAddToFloorForm, setShowAddToFloorForm] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [viewingRoom, setViewingRoom] = useState<Room | null>(null);
  const [deletingRoom, setDeletingRoom] = useState<Room | null>(null);
  const [currentImageIndex, setCurrentImageIndex] = useState<{
    [key: string]: number;
  }>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(12);
  const [stats, setStats] = useState({
    total: 0,
    available: 0,
    occupied: 0,
    today: 0,
    thisWeek: 0,
  });
  const { toast } = useToast();
  const { isRoomMasterEnabled, loading: flagLoading } = useRoomMasterFlag();
  const navigate = useNavigate();

  // Redirect to dashboard if room master is disabled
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
    fetchRooms();
    fetchStats();
  }, [currentPage, debouncedSearchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm]);

  const fetchRooms = useCallback(
    async (retryCount = 0) => {
      try {
        setLoading(true);

        let query = supabase
          .from("rooms")
          .select("*", { count: "exact" })
          .eq("is_deleted", false)
          .order("created_at", { ascending: false });

        if (debouncedSearchTerm.trim()) {
          const searchPattern = `%${debouncedSearchTerm.trim()}%`;
          query = query.or(
            `room_number.ilike.${searchPattern},wing.ilike.${searchPattern},view_type.ilike.${searchPattern},status.ilike.${searchPattern}`
          );
        }

        const startRange = (currentPage - 1) * itemsPerPage;
        const endRange = startRange + itemsPerPage - 1;
        query = query.range(startRange, endRange);

        const { data: roomsData, error: roomsError, count } = await query;
        if (roomsError) throw roomsError;

        // Manually fetch related data
        const roomsWithDetails = await Promise.all(
          (roomsData || []).map(async (room) => {
            const [propertyRes, roomTypeRes] = await Promise.all([
              supabase
                .from("properties_admin")
                .select("name")
                .eq("id", room.property_id)
                .single(),
              supabase
                .from("room_types")
                .select("name, code")
                .eq("id", room.room_type_id)
                .single(),
            ]);

            return {
              ...room,
              properties_admin: propertyRes.data,
              room_types: roomTypeRes.data,
            };
          })
        );

        setRooms(roomsWithDetails || []);
        setTotalCount(count || 0);

        // Initialize image indices
        const indices: { [key: string]: number } = {};
        roomsWithDetails?.forEach((room) => {
          indices[room.id] = 0;
        });
        setCurrentImageIndex(indices);
      } catch (error: any) {
        console.error("Error fetching rooms:", error);

        // Handle schema cache errors
        if (
          error.message?.includes("schema cache") ||
          error.message?.includes("properties_admin") ||
          error.message?.includes("column")
        ) {
          if (retryCount < 2) {
            console.log("Schema cache error detected, retrying...");
            setTimeout(() => {
              fetchRooms(retryCount + 1);
            }, 1000);
            return;
          }

          toast({
            title: "Database Schema Error",
            description:
              "Please refresh the page to clear the schema cache. If the issue persists, contact support.",
            variant: "destructive",
          });
        } else {
          toast({
            title: "Error",
            description: `Failed to fetch rooms: ${
              error.message || "Unknown error"
            }`,
            variant: "destructive",
          });
        }
        setRooms([]);
        setTotalCount(0);
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearchTerm, currentPage, itemsPerPage, toast]
  );

  const fetchStats = useCallback(async () => {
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

      const [totalRes, availableRes, occupiedRes, todayRes, weekRes] =
        await Promise.all([
          supabase
            .from("rooms")
            .select("*", { count: "exact", head: true })
            .eq("is_deleted", false),
          supabase
            .from("rooms")
            .select("*", { count: "exact", head: true })
            .eq("is_deleted", false)
            .eq("status", "AVAILABLE"),
          supabase
            .from("rooms")
            .select("*", { count: "exact", head: true })
            .eq("is_deleted", false)
            .eq("status", "OCCUPIED"),
          supabase
            .from("rooms")
            .select("*", { count: "exact", head: true })
            .eq("is_deleted", false)
            .gte("created_at", todayStart),
          supabase
            .from("rooms")
            .select("*", { count: "exact", head: true })
            .eq("is_deleted", false)
            .gte("created_at", weekStart),
        ]);

      setStats({
        total: totalRes.count || 0,
        available: availableRes.count || 0,
        occupied: occupiedRes.count || 0,
        today: todayRes.count || 0,
        thisWeek: weekRes.count || 0,
      });
    } catch (error) {
      console.error("Error fetching stats:", error);
    }
  }, []);

  const handleDelete = async () => {
    if (!deletingRoom) return;

    try {
      const { error } = await supabase
        .from("rooms")
        .update({ is_deleted: true })
        .eq("id", deletingRoom.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Room deleted successfully",
      });
      fetchRooms();
      fetchStats();
      setDeletingRoom(null);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete room",
        variant: "destructive",
      });
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "AVAILABLE":
        return "bg-success text-success-foreground";
      case "OCCUPIED":
        return "bg-destructive text-destructive-foreground";
      case "MAINTENANCE":
        return "bg-warning text-warning-foreground";
      case "OUT_OF_ORDER":
        return "bg-destructive text-destructive-foreground";
      case "CLEANING":
        return "bg-primary text-primary-foreground";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "AVAILABLE":
        return "✓";
      case "OCCUPIED":
        return "🚪";
      case "MAINTENANCE":
        return "🔧";
      case "OUT_OF_ORDER":
        return "⚠";
      case "CLEANING":
        return "🧹";
      default:
        return "?";
    }
  };

  const nextImage = (roomId: string, images: string[]) => {
    setCurrentImageIndex((prev) => ({
      ...prev,
      [roomId]: (prev[roomId] + 1) % images.length,
    }));
  };

  const prevImage = (roomId: string, images: string[]) => {
    setCurrentImageIndex((prev) => ({
      ...prev,
      [roomId]: prev[roomId] === 0 ? images.length - 1 : prev[roomId] - 1,
    }));
  };

  const getRoomImages = (room: Room): string[] => {
    if (room.images && Array.isArray(room.images) && room.images.length > 0) {
      return room.images;
    }
    return [
      "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?q=80&w=400&auto=format&fit=crop",
    ];
  };

  const totalPages = useMemo(
    () => Math.ceil(totalCount / itemsPerPage),
    [totalCount, itemsPerPage]
  );

  // Show loading state while checking flag


  // Don't render anything if room master is disabled (will redirect)
  if (!isRoomMasterEnabled) {
    return null;
  }

  

  return (
    <PermissionGuard module="rooms_master" action="view">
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
                  Room <span className="text-[#81928d]">Inventory</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Manage room inventory and configurations
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Eye className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">
                      {totalCount}
                    </span>
                    <span className="text-sm text-slate-300">rooms</span>
                  </div>
                </div>
                <PermissionGuard module="rooms_master" action="add" fallback={null}>
                  <Button 
                    onClick={() => setShowForm(true)}
                    className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Create Room
                  </Button>
                  <Button
                    onClick={() => setShowAddToFloorForm(true)}
                    className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add to Floor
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
                    Total Rooms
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
                  <p className="text-xs font-medium text-slate-600">Available</p>
                  <p
                    className="text-2xl font-bold text-emerald-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.available}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-emerald-500/20 to-emerald-500/10 rounded-xl">
                  <Badge className="h-6 w-6 text-emerald-700 bg-transparent border-0 p-0" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-red-300 hover:-translate-y-1">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Occupied</p>
                  <p
                    className="text-2xl font-bold text-red-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.occupied}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-red-500/20 to-red-500/10 rounded-xl">
                  <X className="h-6 w-6 text-red-700" />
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

        {/* Search */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10 mb-6">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
            <Input
              type="text"
              placeholder="Search by room number, property, type, or status..."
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
          ) : rooms.length === 0 ? (
            <div className="col-span-full p-12 text-center">
              <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                <Eye className="h-12 w-12 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                No rooms found
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                {debouncedSearchTerm
                  ? "Try adjusting your search criteria."
                  : "Rooms will appear here when added."}
              </p>
            </div>
          ) : (
            rooms.map((room, index) => (
              <div key={room.id} className="group">
                <Card className="group hover:shadow-xl transition-all duration-300 border-slate-200 overflow-hidden bg-white h-full">
                  {/* Room Image Section */}
                  <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                    <img
                      src={getRoomImages(room)[currentImageIndex[room.id] || 0]}
                      alt={`Room ${room.room_number}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />

                    {/* Image Navigation */}
                    {getRoomImages(room).length > 1 && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-1 h-8 w-8"
                          onClick={(e) => {
                            e.stopPropagation();
                            prevImage(room.id, getRoomImages(room));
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
                            nextImage(room.id, getRoomImages(room));
                          }}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>

                        {/* Image Indicators */}
                        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                          {getRoomImages(room).map((_, idx) => (
                            <div
                              key={idx}
                              className={`w-2 h-2 rounded-full transition-colors ${
                                idx === (currentImageIndex[room.id] || 0)
                                  ? "bg-white"
                                  : "bg-white/50"
                              }`}
                            />
                          ))}
                        </div>
                      </>
                    )}

                    {/* Status Badge */}
                    <div className="absolute top-2 right-2">
                      <Badge
                        variant={room.is_active ? "default" : "secondary"}
                        className={`text-xs font-medium bg-white/90 backdrop-blur-sm ${
                          room.is_active
                            ? "text-green-800 border-green-200"
                            : "text-slate-600 border-slate-200"
                        }`}
                      >
                        {room.is_active ? "✓ Active" : "✕ Inactive"}
                      </Badge>
                    </div>

                    {/* Room Status Badge */}
                    <div className="absolute top-2 left-2">
                      <Badge
                        className={`text-xs font-medium bg-white/90 backdrop-blur-sm ${
                          room.status === "AVAILABLE"
                            ? "text-green-800 border-green-200"
                            : room.status === "OCCUPIED"
                            ? "text-red-800 border-red-200"
                            : room.status === "MAINTENANCE"
                            ? "text-yellow-800 border-yellow-200"
                            : room.status === "OUT_OF_ORDER"
                            ? "text-red-800 border-red-200"
                            : room.status === "CLEANING"
                            ? "text-blue-800 border-blue-200"
                            : "text-slate-600 border-slate-200"
                        }`}
                      >
                        {getStatusIcon(room.status)} {room.status}
                      </Badge>
                    </div>
                  </div>

                  {/* Content Section */}
                  <CardContent className="p-4 flex-1 flex flex-col">
                    <div className="flex-1">
                      <CardTitle className="text-lg text-slate-900 mb-2 line-clamp-1">
                        Room {room.room_number}
                      </CardTitle>
                      <div className="text-sm text-slate-600 mb-2">
                        <span className="font-medium">Property: </span>
                        {room.properties_admin?.name || "N/A"}
                      </div>
                      <div className="text-sm text-slate-600 mb-3">
                        <span className="font-medium">Type: </span>
                        {room.room_types?.name} ({room.room_types?.code})
                      </div>

                      {/* Room Details */}
                      <div className="grid grid-cols-2 gap-2 mb-4">
                        {room.floor !== null && room.floor !== undefined && (
                          <div className="bg-slate-50 rounded-lg p-2">
                            <span className="text-xs text-slate-500 block">
                              Floor
                            </span>
                            <span className="text-sm font-medium text-slate-900">
                              {room.floor}
                            </span>
                          </div>
                        )}
                        {room.wing && (
                          <div className="bg-slate-50 rounded-lg p-2">
                            <span className="text-xs text-slate-500 block">
                              Wing
                            </span>
                            <span className="text-sm font-medium text-slate-900">
                              {room.wing}
                            </span>
                          </div>
                        )}
                        {room.view_type && (
                          <div className="bg-slate-50 rounded-lg p-2 col-span-2">
                            <span className="text-xs text-slate-500 block">
                              View Type
                            </span>
                            <span className="text-sm font-medium text-slate-900">
                              {room.view_type}
                            </span>
                          </div>
                        )}
                        {room.key_code && (
                          <div className="bg-slate-50 rounded-lg p-2 col-span-2">
                            <span className="text-xs text-slate-500 block">
                              Key Code
                            </span>
                            <span className="text-sm font-medium text-slate-900 font-mono">
                              {room.key_code}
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
                          setViewingRoom(room);
                        }}
                        className="flex-1 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors"
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Button>
                      <PermissionGuard
                        module="rooms_master"
                        action="edit"
                        fallback={null}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setEditingRoom(room);
                            setShowForm(true);
                          }}
                          className="hover:bg-amber-500 hover:text-white hover:border-amber-500 transition-colors"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </PermissionGuard>
                      <PermissionGuard
                        module="rooms_master"
                        action="delete"
                        fallback={null}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDeletingRoom(room);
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
                rooms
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
                        variant={
                          currentPage === totalPages ? "default" : "outline"
                        }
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
                setEditingRoom(null);
              }
            }}
          >
            <DialogContent
              className="max-w-5xl max-h-[95vh] bg-white p-0 flex flex-col [&>button]:hidden"
              onPointerDownOutside={(e) => e.preventDefault()}
              onEscapeKeyDown={(e) => e.preventDefault()}
            >
              <div className="flex flex-col h-full min-h-0">
                {/* Fixed Header */}
                <div className="flex-shrink-0 p-6 border-b border-gray-200 bg-white">
                  <DialogHeader>
                    <div className="flex justify-between items-center">
                      <DialogTitle className="text-2xl font-bold text-gray-900">
                        {editingRoom ? "Edit Room" : "Add New Room"}
                      </DialogTitle>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setShowForm(false);
                          setEditingRoom(null);
                        }}
                        className="h-8 w-8 p-0 hover:bg-gray-100 rounded-full"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </DialogHeader>
                </div>

                {/* Form Content */}
                <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
                  <RoomsForm
                    room={editingRoom}
                    onClose={() => {
                      setShowForm(false);
                      setEditingRoom(null);
                    }}
                    onSuccess={() => {
                      fetchRooms();
                      fetchStats();
                      setShowForm(false);
                      setEditingRoom(null);
                    }}
                  />
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Add to Floor Form Modal */}
        {showAddToFloorForm && (
          <Dialog
            open={showAddToFloorForm}
            onOpenChange={(open) => {
              if (!open) {
                setShowAddToFloorForm(false);
              }
            }}
          >
            <DialogContent
              className="max-w-5xl max-h-[95vh] bg-white p-0 flex flex-col [&>button]:hidden"
              onPointerDownOutside={(e) => e.preventDefault()}
              onEscapeKeyDown={(e) => e.preventDefault()}
            >
              <div className="flex flex-col h-full min-h-0">
                {/* Fixed Header */}
                <div className="flex-shrink-0 p-6 border-b border-gray-200 bg-white">
                  <DialogHeader>
                    <div className="flex justify-between items-center">
                      <DialogTitle className="text-2xl font-bold text-gray-900">
                        Add Rooms to Existing Floor
                      </DialogTitle>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setShowAddToFloorForm(false);
                        }}
                        className="h-8 w-8 p-0 hover:bg-gray-100 rounded-full"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </DialogHeader>
                </div>

                {/* Form Content */}
                <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
                  <AddRoomsToFloorForm
                    onClose={() => {
                      setShowAddToFloorForm(false);
                    }}
                    onSuccess={() => {
                      fetchRooms();
                      fetchStats();
                      setShowAddToFloorForm(false);
                    }}
                  />
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* View Room Modal */}
        {viewingRoom && (
          <Dialog
            open={!!viewingRoom}
            onOpenChange={() => setViewingRoom(null)}
          >
            <DialogContent className="max-w-4xl max-h-[95vh] overflow-hidden bg-white p-0">
              <div className="flex h-full">
                {/* Left Panel - Images */}
                <div className="w-2/5 bg-slate-50 p-6">
                  <div className="space-y-4">
                    <div className="aspect-video bg-white rounded-lg overflow-hidden border border-slate-200">
                      <img
                        src={
                          getRoomImages(viewingRoom)[
                            currentImageIndex[viewingRoom.id] || 0
                          ]
                        }
                        alt={`Room ${viewingRoom.room_number}`}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Image Thumbnails */}
                    {getRoomImages(viewingRoom).length > 1 && (
                      <div className="grid grid-cols-4 gap-2">
                        {getRoomImages(viewingRoom).map((image, idx) => (
                          <div
                            key={idx}
                            className={`aspect-square bg-white rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                              idx === (currentImageIndex[viewingRoom.id] || 0)
                                ? "border-[#81928d]"
                                : "border-slate-200 hover:border-slate-300"
                            }`}
                            onClick={() =>
                              setCurrentImageIndex((prev) => ({
                                ...prev,
                                [viewingRoom.id]: idx,
                              }))
                            }
                          >
                            <img
                              src={image}
                              alt={`Room ${viewingRoom.room_number} ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Panel - Details */}
                <div className="flex-1 overflow-y-auto p-6">
                  <DialogHeader className="mb-6">
                    <DialogTitle className="text-2xl font-semibold text-slate-900 flex items-center gap-3">
                      Room {viewingRoom.room_number}
                      <Badge
                        variant={
                          viewingRoom.is_active ? "default" : "secondary"
                        }
                        className={`text-sm ${
                          viewingRoom.is_active
                            ? "bg-green-100 text-green-800 border-green-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {viewingRoom.is_active ? "✓ Active" : "✕ Inactive"}
                      </Badge>
                      <Badge
                        className={`text-sm ${
                          viewingRoom.status === "AVAILABLE"
                            ? "bg-green-100 text-green-800 border-green-200"
                            : viewingRoom.status === "OCCUPIED"
                            ? "bg-red-100 text-red-800 border-red-200"
                            : viewingRoom.status === "MAINTENANCE"
                            ? "bg-yellow-100 text-yellow-800 border-yellow-200"
                            : viewingRoom.status === "OUT_OF_ORDER"
                            ? "bg-red-100 text-red-800 border-red-200"
                            : viewingRoom.status === "CLEANING"
                            ? "bg-blue-100 text-blue-800 border-blue-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {getStatusIcon(viewingRoom.status)} {viewingRoom.status}
                      </Badge>
                    </DialogTitle>
                  </DialogHeader>

                  <div className="space-y-6">
                    {/* Basic Info */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                          Property
                        </label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">
                          {viewingRoom.properties_admin?.name || "N/A"}
                        </p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-4">
                        <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                          Room Type
                        </label>
                        <p className="text-lg font-semibold text-slate-900 mt-1">
                          {viewingRoom.room_types?.name} (
                          {viewingRoom.room_types?.code})
                        </p>
                      </div>
                      {viewingRoom.floor !== null &&
                        viewingRoom.floor !== undefined && (
                          <div className="bg-slate-50 rounded-lg p-4">
                            <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                              Floor
                            </label>
                            <p className="text-lg font-semibold text-slate-900 mt-1">
                              {viewingRoom.floor}
                            </p>
                          </div>
                        )}
                      {viewingRoom.wing && (
                        <div className="bg-slate-50 rounded-lg p-4">
                          <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                            Wing
                          </label>
                          <p className="text-lg font-semibold text-slate-900 mt-1">
                            {viewingRoom.wing}
                          </p>
                        </div>
                      )}
                      {viewingRoom.view_type && (
                        <div className="bg-slate-50 rounded-lg p-4 col-span-2">
                          <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                            View Type
                          </label>
                          <p className="text-lg font-semibold text-slate-900 mt-1">
                            {viewingRoom.view_type}
                          </p>
                        </div>
                      )}
                      {viewingRoom.key_code && (
                        <div className="bg-slate-50 rounded-lg p-4 col-span-2">
                          <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                            Key Code
                          </label>
                          <p className="text-lg font-semibold text-slate-900 mt-1 font-mono">
                            {viewingRoom.key_code}
                          </p>
                        </div>
                      )}
                      {viewingRoom.tax_percentages && (
                        <div className="bg-slate-50 rounded-lg p-4 col-span-2">
                          <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                            Tax Percentages
                          </label>
                          <p className="text-lg font-semibold text-slate-900 mt-1">
                            {viewingRoom.tax_percentages}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-3 pt-4 border-t border-slate-200">
                      <PermissionGuard
                        module="rooms_master"
                        action="edit"
                        fallback={null}
                      >
                        <Button
                          onClick={() => {
                            setEditingRoom(viewingRoom);
                            setViewingRoom(null);
                            setShowForm(true);
                          }}
                          className="bg-[#81928d] hover:bg-[#6d7d78] text-white"
                        >
                          <Edit className="h-4 w-4 mr-2" />
                          Edit Room
                        </Button>
                      </PermissionGuard>
                      <Button
                        variant="outline"
                        onClick={() => setViewingRoom(null)}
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

        {/* Delete Confirmation Modal */}
        <AlertDialog
          open={!!deletingRoom}
          onOpenChange={() => setDeletingRoom(null)}
        >
          <AlertDialogContent className="max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="h-5 w-5" />
                Delete Room
              </AlertDialogTitle>
              <AlertDialogDescription className="text-slate-600">
                Are you sure you want to delete{" "}
                <strong>"Room {deletingRoom?.room_number}"</strong>? This action
                cannot be undone and will permanently remove the room from the
                system.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setDeletingRoom(null)}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                Delete Room
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PermissionGuard>
  );
};

export default Rooms;
