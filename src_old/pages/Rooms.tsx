import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Bed,
  Users,
  DollarSign,
  Search,
  Filter,
  Plus,
  Edit,
  Eye,
  Wifi,
  Tv,
  Coffee,
  Car,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import RoomsForm from "@/components/master-tables/RoomsForm";
import { PermissionGuard } from "@/components/PermissionGuard";
import { RoomMasterGuard } from "@/components/RoomMasterGuard";

interface Room {
  id: string;
  number: string;
  type: string;
  status: "available" | "occupied" | "cleaning" | "maintenance" | "reserved";
  capacity: number;
  price: number;
  amenities: string[];
  guest?: string;
  checkOut?: string;
}

const mockRooms: Room[] = [
  {
    id: "1",
    number: "101",
    type: "Standard",
    status: "available",
    capacity: 2,
    price: 120,
    amenities: ["wifi", "tv"],
  },
  {
    id: "2",
    number: "102",
    type: "Standard",
    status: "occupied",
    capacity: 2,
    price: 120,
    amenities: ["wifi", "tv"],
    guest: "John Smith",
    checkOut: "2024-01-15",
  },
  {
    id: "3",
    number: "103",
    type: "Deluxe",
    status: "cleaning",
    capacity: 3,
    price: 180,
    amenities: ["wifi", "tv", "coffee"],
  },
  {
    id: "4",
    number: "201",
    type: "Suite",
    status: "available",
    capacity: 4,
    price: 350,
    amenities: ["wifi", "tv", "coffee", "parking"],
  },
  {
    id: "5",
    number: "202",
    type: "Suite",
    status: "reserved",
    capacity: 4,
    price: 350,
    amenities: ["wifi", "tv", "coffee", "parking"],
    guest: "Emma Wilson",
    checkOut: "2024-01-16",
  },
  {
    id: "6",
    number: "203",
    type: "Deluxe",
    status: "maintenance",
    capacity: 3,
    price: 180,
    amenities: ["wifi", "tv", "coffee"],
  },
];

const statusColors = {
  available: "bg-success text-success-foreground",
  occupied: "bg-destructive text-destructive-foreground",
  cleaning: "bg-warning text-warning-foreground",
  maintenance: "bg-muted text-muted-foreground",
  reserved: "bg-primary text-primary-foreground",
};

const statusLabels = {
  available: "Available",
  occupied: "Occupied",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
  reserved: "Reserved",
};

const amenityIcons = {
  wifi: Wifi,
  tv: Tv,
  coffee: Coffee,
  parking: Car,
};

const RoomCard: React.FC<{ room: Room }> = ({ room }) => {
  return (
    <Card className="card-hover">
      <CardHeader className="pb-3">
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="text-xl font-bold">
              Room {room.number}
            </CardTitle>
            <p className="text-muted-foreground">{room.type}</p>
          </div>
          <Badge className={statusColors[room.status]}>
            {statusLabels[room.status]}
          </Badge>
        </div>
      </CardHeader>

      <CardContent>
        <div className="space-y-4">
          {/* Room Details */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center space-x-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">{room.capacity} guests</span>
            </div>
            <div className="flex items-center space-x-2">
              <DollarSign className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">₹{room.price}/night</span>
            </div>
          </div>

          {/* Amenities */}
          <div className="flex flex-wrap gap-2">
            {room.amenities.map((amenity) => {
              const Icon = amenityIcons[amenity as keyof typeof amenityIcons];
              return (
                <div
                  key={amenity}
                  className="flex items-center space-x-1 bg-muted px-2 py-1 rounded"
                >
                  <Icon className="h-3 w-3" />
                  <span className="text-xs capitalize">{amenity}</span>
                </div>
              );
            })}
          </div>

          {/* Guest Info */}
          {room.guest && (
            <div className="bg-accent p-3 rounded-lg">
              <p className="text-sm font-medium">Current Guest: {room.guest}</p>
              {room.checkOut && (
                <p className="text-xs text-muted-foreground">
                  Check-out: {room.checkOut}
                </p>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex space-x-2">
            <Button size="sm" variant="outline" className="flex-1">
              <Eye className="h-4 w-4 mr-1" />
              View
            </Button>
            <PermissionGuard module="Rooms" action="edit" fallback={null}>
              <Button size="sm" variant="outline" className="flex-1">
                <Edit className="h-4 w-4 mr-1" />
                Edit
              </Button>
            </PermissionGuard>
            <PermissionGuard module="Rooms" action="delete" fallback={null}>
              <Button
                size="sm"
                variant="outline"
                className="hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </PermissionGuard>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const Rooms = () => {
  return (
    <PermissionGuard module="Rooms" action="view">
      <RoomsContent />
    </PermissionGuard>
  );
};

const RoomsContent: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showAddToFloorDialog, setShowAddToFloorDialog] = useState(false);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [floors, setFloors] = useState<number[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [roomTypes, setRoomTypes] = useState<any[]>([]);

  useEffect(() => {
    fetchRooms();
    fetchProperties();
    fetchRoomTypes();
  }, []);

  const fetchRooms = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("rooms")
        .select(
          `
          id,
          room_number,
          floor,
          status,
          original_price,
          final_price,
          is_active,
          property_id,
          room_types!inner(
            name,
            code,
            base_occupancy,
            max_occupancy
          )
        `
        )
        .eq("is_active", true)
        .eq("is_deleted", false);

      if (error) throw error;

      const transformedRooms: Room[] = (data || []).map((room) => ({
        id: room.id,
        number: room.room_number,
        type: room.room_types?.name || "Unknown",
        status: (room.status?.toLowerCase() as Room["status"]) || "available",
        capacity: room.room_types?.max_occupancy || 2,
        price: room.final_price || room.original_price || 0,
        amenities: ["wifi", "tv"], // TODO: Fetch actual amenities
      }));

      setRooms(transformedRooms);

      // Extract unique floors
      const uniqueFloors = [
        ...new Set(data?.map((room) => room.floor).filter((f) => f !== null)),
      ] as number[];
      setFloors(uniqueFloors.sort((a, b) => a - b));
    } catch (error) {
      console.error("Error fetching rooms:", error);
      // Fallback to mock data if database fetch fails
      setRooms(mockRooms);
    } finally {
      setLoading(false);
    }
  };

  const fetchProperties = async () => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select("id, name")
        .eq("is_active", true)
        .eq("is_deleted", false);
      if (!error) setProperties(data || []);
    } catch (error) {
      console.error("Error fetching properties:", error);
    }
  };

  const fetchRoomTypes = async () => {
    try {
      const { data, error } = await supabase
        .from("room_types")
        .select("id, name")
        .eq("is_active", true)
        .eq("is_deleted", false);
      if (!error) setRoomTypes(data || []);
    } catch (error) {
      console.error("Error fetching room types:", error);
    }
  };

  const filteredRooms = rooms.filter((room) => {
    const matchesSearch =
      room.number.toLowerCase().includes(searchTerm.toLowerCase()) ||
      room.type.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || room.status === statusFilter;
    const matchesType =
      typeFilter === "all" ||
      room.type.toLowerCase() === typeFilter.toLowerCase();

    return matchesSearch && matchesStatus && matchesType;
  });

  const statusCounts = {
    total: rooms.length,
    available: rooms.filter((r) => r.status === "available").length,
    occupied: rooms.filter((r) => r.status === "occupied").length,
    cleaning: rooms.filter((r) => r.status === "cleaning").length,
    maintenance: rooms.filter((r) => r.status === "maintenance").length,
    reserved: rooms.filter((r) => r.status === "reserved").length,
  };

  const handleAddSuccess = () => {
    setShowAddDialog(false);
    fetchRooms();
  };

  const handleAddToFloorSuccess = () => {
    setShowAddToFloorDialog(false);
    fetchRooms();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Room Management</h1>
          <p className="text-muted-foreground">
            Manage your hotel rooms and availability
          </p>
        </div>
        <PermissionGuard module="Rooms" action="add" fallback={null}>
          <div className="flex gap-2">
            <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
              <DialogTrigger asChild>
                <Button className="btn-primary">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Room
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Add New Room</DialogTitle>
                </DialogHeader>
                <RoomsForm
                  onClose={() => setShowAddDialog(false)}
                  onSuccess={handleAddSuccess}
                />
              </DialogContent>
            </Dialog>

            <Dialog
              open={showAddToFloorDialog}
              onOpenChange={setShowAddToFloorDialog}
            >
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Plus className="h-4 w-4 mr-2" />
                  Add to Floor
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Add Rooms to Floor</DialogTitle>
                </DialogHeader>
                <AddToFloorForm
                  floors={floors}
                  properties={properties}
                  roomTypes={roomTypes}
                  onClose={() => setShowAddToFloorDialog(false)}
                  onSuccess={handleAddToFloorSuccess}
                />
              </DialogContent>
            </Dialog>
          </div>
        </PermissionGuard>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-6">
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold">{statusCounts.total}</div>
            <div className="text-sm text-muted-foreground">Total Rooms</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-success">
              {statusCounts.available}
            </div>
            <div className="text-sm text-muted-foreground">Available</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-destructive">
              {statusCounts.occupied}
            </div>
            <div className="text-sm text-muted-foreground">Occupied</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-warning">
              {statusCounts.cleaning}
            </div>
            <div className="text-sm text-muted-foreground">Cleaning</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-muted-foreground">
              {statusCounts.maintenance}
            </div>
            <div className="text-sm text-muted-foreground">Maintenance</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-primary">
              {statusCounts.reserved}
            </div>
            <div className="text-sm text-muted-foreground">Reserved</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search rooms..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-48">
                <Filter className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="available">Available</SelectItem>
                <SelectItem value="occupied">Occupied</SelectItem>
                <SelectItem value="cleaning">Cleaning</SelectItem>
                <SelectItem value="maintenance">Maintenance</SelectItem>
                <SelectItem value="reserved">Reserved</SelectItem>
              </SelectContent>
            </Select>

            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-full md:w-48">
                <Bed className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Filter by type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="standard">Standard</SelectItem>
                <SelectItem value="deluxe">Deluxe</SelectItem>
                <SelectItem value="suite">Suite</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Room Grid */}
      {loading ? (
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading rooms...</p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredRooms.map((room) => (
            <RoomCard key={room.id} room={room} />
          ))}
        </div>
      )}

      {filteredRooms.length === 0 && (
        <div className="text-center py-12">
          <Bed className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No rooms found</h3>
          <p className="text-muted-foreground">
            Try adjusting your search or filter criteria
          </p>
        </div>
      )}
    </div>
  );
};

interface AddToFloorFormProps {
  floors: number[];
  properties: any[];
  roomTypes: any[];
  onClose: () => void;
  onSuccess: () => void;
}

const AddToFloorForm: React.FC<AddToFloorFormProps> = ({
  floors,
  properties,
  roomTypes,
  onClose,
  onSuccess,
}) => {
  const [selectedProperty, setSelectedProperty] = useState("");
  const [selectedFloor, setSelectedFloor] = useState("");
  const [selectedRoomType, setSelectedRoomType] = useState("");
  const [roomCount, setRoomCount] = useState(1);
  const [originalPrice, setOriginalPrice] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !selectedProperty ||
      !selectedFloor ||
      !selectedRoomType ||
      !originalPrice
    ) {
      toast({
        title: "Error",
        description: "Please fill all required fields",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      // Get existing rooms on this floor
      const { data: existingRooms } = await supabase
        .from("rooms")
        .select("room_number")
        .eq("property_id", selectedProperty)
        .eq("floor", parseInt(selectedFloor))
        .eq("is_active", true)
        .eq("is_deleted", false);

      // Calculate next room number
      let nextRoomNumber = 1;
      if (existingRooms && existingRooms.length > 0) {
        const roomNumbers = existingRooms.map((r) => {
          const roomNum = r.room_number.replace(selectedFloor, "");
          return parseInt(roomNum) || 0;
        });
        nextRoomNumber = Math.max(...roomNumbers) + 1;
      }

      // Create rooms
      const roomsToCreate = [];
      for (let i = 0; i < roomCount; i++) {
        const roomNumber = `${selectedFloor}${String(
          nextRoomNumber + i
        ).padStart(2, "0")}`;
        roomsToCreate.push({
          property_id: selectedProperty,
          room_type_id: selectedRoomType,
          room_number: roomNumber,
          floor: parseInt(selectedFloor),
          status: "AVAILABLE",
          original_price: parseFloat(originalPrice),
          final_price: parseFloat(originalPrice),
          is_active: true,
          ...(user?.id && { created_by: user.id }),
        });
      }

      const { error } = await supabase.from("rooms").insert(roomsToCreate);

      if (error) throw error;

      toast({
        title: "Success",
        description: `${roomCount} room(s) added to floor ${selectedFloor}`,
      });
      onSuccess();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to add rooms",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="property">Property *</Label>
        <Select
          value={selectedProperty}
          onValueChange={setSelectedProperty}
          required
        >
          <SelectTrigger>
            <SelectValue placeholder="Select property" />
          </SelectTrigger>
          <SelectContent>
            {properties.map((property) => (
              <SelectItem key={property.id} value={property.id}>
                {property.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="floor">Floor *</Label>
        <Select value={selectedFloor} onValueChange={setSelectedFloor} required>
          <SelectTrigger>
            <SelectValue placeholder="Select floor" />
          </SelectTrigger>
          <SelectContent>
            {floors.map((floor) => (
              <SelectItem key={floor} value={floor.toString()}>
                Floor {floor}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="roomType">Room Type *</Label>
        <Select
          value={selectedRoomType}
          onValueChange={setSelectedRoomType}
          required
        >
          <SelectTrigger>
            <SelectValue placeholder="Select room type" />
          </SelectTrigger>
          <SelectContent>
            {roomTypes.map((type) => (
              <SelectItem key={type.id} value={type.id}>
                {type.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="roomCount">Number of Rooms *</Label>
        <Input
          type="number"
          min="1"
          max="20"
          value={roomCount}
          onChange={(e) => setRoomCount(parseInt(e.target.value) || 1)}
          required
        />
      </div>

      <div>
        <Label htmlFor="price">Room Price *</Label>
        <Input
          type="number"
          min="0"
          step="1"
          value={originalPrice}
          onChange={(e) => setOriginalPrice(e.target.value)}
          placeholder="Enter price"
          required
        />
      </div>

      <div className="flex justify-end gap-2 pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? "Adding..." : `Add ${roomCount} Room(s)`}
        </Button>
      </div>
    </form>
  );
};

export default Rooms;
