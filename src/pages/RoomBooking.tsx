import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import {
  Building,
  MapPin,
  Users,
  Calendar,
  Plus,
  Clock,
  CheckCircle,
  AlertTriangle,
  Wrench,
  XCircle,
} from "lucide-react";
import { motion } from "framer-motion";
import { useRoomMasterFlag } from "@/hooks/useRoomMasterFlag";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";

interface MasterGroup {
  id: string;
  name: string;
}

interface Property {
  id: string;
  name: string;
  city: string;
  state: string;
  address_line1: string;
  master_property_id: string | null;
}

interface Room {
  id: string;
  room_number: string;
  floor: number;
  wing: string;
  status: string;
  final_price?: number;
  room_types?: {
    name: string;
    code: string;
  };
  properties_admin?: {
    name: string;
  };
}

interface FloorData {
  floor: number;
  rooms: Room[];
}

const RoomBooking: React.FC = () => {
  const navigate = useNavigate();

  const [properties, setProperties] = useState<Property[]>([]);
  const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
  const [selectedMasterGroup, setSelectedMasterGroup] = useState<string>("all");
  const [selectedProperty, setSelectedProperty] = useState<string>("");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [floorData, setFloorData] = useState<FloorData[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRooms, setSelectedRooms] = useState<Room[]>([]);
  const [checkInDate, setCheckInDate] = useState<string>("");
  const [checkOutDate, setCheckOutDate] = useState<string>("");
  const { isRoomMasterEnabled, loading: flagLoading } = useRoomMasterFlag();
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  // Set default dates to today and tomorrow
  useEffect(() => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    setCheckInDate(today.toISOString().split("T")[0]);
    setCheckOutDate(tomorrow.toISOString().split("T")[0]);
  }, []);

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
  }, [isRoomMasterEnabled, flagLoading, navigate]);

  useEffect(() => {
    fetchMasterGroups();
    fetchProperties();
  }, []);

  const fetchMasterGroups = async () => {
    try {
      const { data, error } = await supabase
        .from("master_properties")
        .select("id, name")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name", { ascending: true });

      if (error) throw error;
      setMasterGroups(data || []);
    } catch (error) {
      console.error("Error fetching master groups:", error);
    }
  };

  const handleMasterGroupChange = (value: string) => {
    setSelectedMasterGroup(value);
    // Reset property selection when master group changes
    setSelectedProperty("");
    setRooms([]);
    setFloorData([]);
    setSelectedRooms([]);
  };

  const filteredProperties = selectedMasterGroup === "all"
    ? properties
    : properties.filter((p) => p.master_property_id === selectedMasterGroup);

  useEffect(() => {
    if (selectedProperty && checkInDate && checkOutDate) {
      fetchRooms();
    }
  }, [selectedProperty, checkInDate, checkOutDate]);

  useEffect(() => {
    if (rooms.length > 0) {
      organizeRoomsByFloor();
    }
  }, [rooms]);

  const fetchProperties = async () => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select(
          `
          id, 
          name, 
          city, 
          state, 
          address_line1,
          master_property_id,
          rooms!inner(
            id
          )
        `
        )
        .eq("is_active", true)
        .eq("is_deleted", false)
        .eq("rooms.is_active", true)
        .eq("rooms.is_deleted", false);

      if (error) throw error;

      // Remove duplicates since a property might have multiple rooms
      const uniqueProperties =
        data?.reduce((acc: Property[], current) => {
          const exists = acc.find((prop) => prop.id === current.id);
          if (!exists) {
            acc.push({
              id: current.id,
              name: current.name,
              city: current.city,
              state: current.state,
              address_line1: current.address_line1,
              master_property_id: (current as any).master_property_id || null,
            });
          }
          return acc;
        }, []) || [];

      setProperties(uniqueProperties);

      // Set first property as default
      if (uniqueProperties.length > 0) {
        setSelectedProperty(uniqueProperties[0].id);
      }
    } catch (error) {
      console.error("Error fetching properties:", error);
      toast({
        title: "Error",
        description: "Failed to fetch properties",
        variant: "destructive",
      });
    }
  };

  const fetchRooms = async () => {
    if (!selectedProperty || !checkInDate || !checkOutDate) return;

    setLoading(true);
    try {
      const { data: roomsData, error } = await supabase
        .from("rooms")
        .select(
          `
          id,
          room_number,
          floor,
          wing,
          status,
          room_type_id,
          property_id,
          room_types (
            name,
            code
          ),
          properties_admin (
            name
          )
        `
        )
        .eq("property_id", selectedProperty)
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("floor", { ascending: true })
        .order("room_number", { ascending: true });

      if (error) throw error;

      // Check for bookings in the selected date range
      const { data: bookingsInRange } = await supabase
        .from("room_bookings")
        .select("room_id")
        .or(
          `and(check_in_date.lte.${checkOutDate},check_out_date.gte.${checkInDate})`
        )
        .in("status", ["confirmed", "checked_in"]);

      const occupiedRoomIds = new Set(
        bookingsInRange?.map((b) => b.room_id) || []
      );

      const updatedRooms =
        roomsData?.map((room) => ({
          ...room,
          status: occupiedRoomIds.has(room.id) ? "OCCUPIED" : "AVAILABLE",
        })) || [];

      setRooms(updatedRooms);
    } catch (error) {
      console.error("Error fetching rooms:", error);
      toast({
        title: "Error",
        description: "Failed to fetch rooms",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const organizeRoomsByFloor = () => {
    const floorMap = new Map<number, Room[]>();

    rooms.forEach((room) => {
      const floor = room.floor || 0;
      if (!floorMap.has(floor)) {
        floorMap.set(floor, []);
      }
      floorMap.get(floor)!.push(room);
    });

    const floorDataArray = Array.from(floorMap.entries())
      .map(([floor, rooms]) => ({ floor, rooms }))
      .sort((a, b) => a.floor - b.floor);

    setFloorData(floorDataArray);
  };

  const getStatusColor = (status: string, isSelected: boolean = false) => {
    if (isSelected) {
      return "bg-gradient-to-br from-blue-100 to-blue-200 border-blue-400 text-blue-900 shadow-lg shadow-blue-200/50";
    }

    switch (status) {
      case "AVAILABLE":
        return "bg-gradient-to-br from-emerald-100 to-emerald-200 border-emerald-400 text-emerald-900 hover:from-emerald-200 hover:to-emerald-300 hover:shadow-lg hover:shadow-emerald-200/50";
      case "OCCUPIED":
        return "bg-gradient-to-br from-red-100 to-red-200 border-red-400 text-red-900 hover:from-red-200 hover:to-red-300 hover:shadow-lg hover:shadow-red-200/50";
      case "MAINTENANCE":
        return "bg-gradient-to-br from-amber-100 to-amber-200 border-amber-400 text-amber-900 hover:from-amber-200 hover:to-amber-300 hover:shadow-lg hover:shadow-amber-200/50";
      case "OUT_OF_ORDER":
        return "bg-gradient-to-br from-gray-100 to-gray-200 border-gray-400 text-gray-900 hover:from-gray-200 hover:to-gray-300 hover:shadow-lg hover:shadow-gray-200/50";
      case "CLEANING":
        return "bg-gradient-to-br from-blue-100 to-blue-200 border-blue-400 text-blue-900 hover:from-blue-200 hover:to-blue-300 hover:shadow-lg hover:shadow-blue-200/50";
      default:
        return "bg-gradient-to-br from-gray-100 to-gray-200 border-gray-400 text-gray-900 hover:from-gray-200 hover:to-gray-300 hover:shadow-lg hover:shadow-gray-200/50";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "AVAILABLE":
        return <CheckCircle className="w-5 h-5" />;
      case "OCCUPIED":
        return <XCircle className="w-5 h-5" />;
      case "MAINTENANCE":
        return <Wrench className="w-5 h-5" />;
      case "OUT_OF_ORDER":
        return <AlertTriangle className="w-5 h-5" />;
      case "CLEANING":
        return <Clock className="w-5 h-5" />;
      default:
        return <AlertTriangle className="w-5 h-5" />;
    }
  };

  const handleRoomClick = (room: Room) => {
    setSelectedRooms((prev) => {
      const isSelected = prev.find((r) => r.id === room.id);
      if (isSelected) {
        return prev.filter((r) => r.id !== room.id);
      } else {
        return [...prev, room];
      }
    });
  };

  const openBookingForm = () => {
    if (selectedRooms.length === 0) {
      toast({
        title: "No Rooms Selected",
        description: "Please select at least one room to create a booking",
        variant: "destructive",
      });
      return;
    }
    navigate("/create-room-booking", {
      state: {
        selectedRooms,
        checkInDate,
        checkOutDate,
      },
    });
  };

  const selectedPropertyData = properties.find(
    (p) => p.id === selectedProperty
  );

  // Show loading state while checking fla

  // Don't render anything if room master is disabled (will redirect)
  if (!isRoomMasterEnabled) {
    return null;
  }

  return (
    <PermissionGuard module="room_booking" action="view">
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
                  Room <span className="text-[#81928d]">Availability</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Select rooms by property and floor for your stay
                </p>
              </div>
              <div className="flex items-center gap-3">
                {selectedRooms.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Button
                      onClick={openBookingForm}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-md hover:shadow-lg transition-all duration-300 rounded-xl font-medium"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Book {selectedRooms.length} Room
                      {selectedRooms.length > 1 ? "s" : ""}
                    </Button>
                  </motion.div>
                )}
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Calendar className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">
                      {selectedRooms.length}
                    </span>
                    <span className="text-sm text-slate-300">selected</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Date Filter and Property Selection */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Date Selection */}
          <Card className="border-[#81928d]/20 bg-white shadow-sm ring-1 ring-[#81928d]/10 rounded-2xl">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-3 text-base font-semibold">
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                  <Calendar className="h-5 w-5 text-[#1e2a23]" />
                </div>
                <span
                  className="text-[#1e2a23]"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Select Dates
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-[#1e2a23] mb-2 block">
                    Check-in Date
                  </label>
                  <Input
                    type="date"
                    value={checkInDate}
                    onChange={(e) => setCheckInDate(e.target.value)}
                    className="rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white transition-all duration-200"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-[#1e2a23] mb-2 block">
                    Check-out Date
                  </label>
                  <Input
                    type="date"
                    value={checkOutDate}
                    onChange={(e) => setCheckOutDate(e.target.value)}
                    className="rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white transition-all duration-200"
                    min={checkInDate || new Date().toISOString().split("T")[0]}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Property Selection */}
          <Card className="border-[#81928d]/20 bg-white shadow-sm ring-1 ring-[#81928d]/10 rounded-2xl">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-3 text-base font-semibold">
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                  <Building className="h-5 w-5 text-[#1e2a23]" />
                </div>
                <span
                  className="text-[#1e2a23]"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Select Property
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-[#1e2a23] mb-2 block">
                  Master Group
                </label>
                <Select
                  value={selectedMasterGroup}
                  onValueChange={handleMasterGroupChange}
                >
                  <SelectTrigger className="w-full rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white">
                    <SelectValue placeholder="Select a master group" />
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
                <label className="text-sm font-medium text-[#1e2a23] mb-2 block">
                  Property
                </label>
                <Select
                  value={selectedProperty}
                  onValueChange={setSelectedProperty}
                >
                  <SelectTrigger className="w-full rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white">
                    <SelectValue placeholder="Choose a property" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredProperties.map((property) => (
                      <SelectItem key={property.id} value={property.id}>
                        <div className="flex items-center gap-2">
                          <Building className="w-4 h-4" />
                          <span>{property.name}</span>
                          <span className="text-gray-500">
                            - {property.city}, {property.state}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        </div>

        {selectedProperty && selectedPropertyData && (
          <Card className="border-[#81928d]/20 bg-white shadow-sm ring-1 ring-[#81928d]/10 rounded-2xl">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-3 text-lg font-semibold">
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                  <MapPin className="h-5 w-5 text-[#1e2a23]" />
                </div>
                <span
                  className="text-[#1e2a23]"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  {selectedPropertyData.name}
                </span>
                <Badge
                  variant="outline"
                  className="ml-2 bg-[#81928d]/10 border-[#81928d]/30 text-[#1e2a23] font-medium"
                >
                  {selectedPropertyData.city}, {selectedPropertyData.state}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#81928d]"></div>
                </div>
              ) : floorData.length === 0 ? (
                <div className="text-center py-12">
                  <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                    <Users className="h-12 w-12 text-[#81928d]" />
                  </div>
                  <h3
                    className="text-xl font-semibold text-[#1e2a23] mb-2"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    No rooms found
                  </h3>
                  <p className="text-slate-600 max-w-md mx-auto">
                    No rooms available for this property in the selected date
                    range.
                  </p>
                </div>
              ) : (
                <div className="space-y-8">
                  {floorData.map((floor) => (
                    <motion.div
                      key={floor.floor}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5 }}
                      className="border border-[#81928d]/20 rounded-2xl p-6 bg-gradient-to-br from-slate-50 to-white shadow-sm"
                    >
                      <h3 className="text-xl font-semibold mb-4 flex items-center gap-3">
                        <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                          <Building className="w-5 h-5 text-[#1e2a23]" />
                        </div>
                        <span
                          className="text-[#1e2a23]"
                          style={{ fontFamily: "'Cormorant Garamond', serif" }}
                        >
                          {floor.floor === 0 ? "Ground Floor" : `Floor ${floor.floor}`}
                        </span>
                        <Badge
                          variant="outline"
                          className="ml-2 bg-[#81928d]/10 border-[#81928d]/30 text-[#1e2a23] font-medium"
                        >
                          {floor.rooms.length} rooms
                        </Badge>
                      </h3>

                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-3">
                        {floor.rooms.map((room) => {
                          const isSelected = selectedRooms.find(
                            (r) => r.id === room.id
                          );
                          return (
                            <motion.div
                              key={room.id}
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: 0.3 }}
                              className={`
                                relative p-4 rounded-xl border-2 cursor-pointer transition-all duration-300 
                                min-h-[120px] flex flex-col items-center justify-center text-center
                                transform hover:scale-105 hover:shadow-lg
                                ${getStatusColor(room.status, !!isSelected)}
                                ${
                                  isSelected
                                    ? "ring-4 ring-blue-500 border-blue-500 shadow-xl shadow-blue-200/50"
                                    : ""
                                }
                              `}
                              onClick={() => handleRoomClick(room)}
                            >
                              <div className="mb-2">
                                {getStatusIcon(room.status)}
                              </div>
                              <div className="text-sm font-semibold mb-1">
                                {room.room_number}
                              </div>
                              {room.room_types && (
                                <div className="text-xs opacity-75 mb-1">
                                  {room.room_types.code}
                                </div>
                              )}
                              {room.wing && (
                                <div className="text-xs opacity-60">
                                  {room.wing}
                                </div>
                              )}
                              <div className="absolute top-2 right-2">
                                {isSelected ? (
                                  <div className="w-6 h-6 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center shadow-lg">
                                    <CheckCircle className="w-4 h-4 text-white" />
                                  </div>
                                ) : (
                                  <Plus className="w-4 h-4 opacity-60" />
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {!selectedProperty && (
          <Card className="border-[#81928d]/20 bg-white shadow-sm ring-1 ring-[#81928d]/10 rounded-2xl">
            <CardContent className="text-center py-12">
              <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                <Building className="h-16 w-16 text-[#81928d]" />
              </div>
              <h3
                className="text-xl font-semibold text-[#1e2a23] mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                Select a Property
              </h3>
              <p className="text-slate-600 max-w-md mx-auto">
                Choose a property from the dropdown above to view available
                rooms for your selected dates.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Room Status Legend */}
        {selectedProperty && (
          <Card className="border-[#81928d]/20 bg-white shadow-sm ring-1 ring-[#81928d]/10 rounded-2xl">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-3 text-base font-semibold">
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                  <AlertTriangle className="h-5 w-5 text-[#1e2a23]" />
                </div>
                <span
                  className="text-[#1e2a23]"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Room Status Legend
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded bg-gradient-to-br from-emerald-100 to-emerald-200 border border-emerald-400"></div>
                  <span className="text-sm font-medium text-[#1e2a23]">
                    Available
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded bg-gradient-to-br from-red-100 to-red-200 border border-red-400"></div>
                  <span className="text-sm font-medium text-[#1e2a23]">
                    Occupied
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded bg-gradient-to-br from-amber-100 to-amber-200 border border-amber-400"></div>
                  <span className="text-sm font-medium text-[#1e2a23]">
                    Maintenance
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded bg-gradient-to-br from-blue-100 to-blue-200 border border-blue-400"></div>
                  <span className="text-sm font-medium text-[#1e2a23]">
                    Cleaning
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded bg-gradient-to-br from-gray-100 to-gray-200 border border-gray-400"></div>
                  <span className="text-sm font-medium text-[#1e2a23]">
                    Out of Order
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </PermissionGuard>
  );
};

export default RoomBooking;
