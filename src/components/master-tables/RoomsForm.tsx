import React, { useState, useEffect } from "react";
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
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Minus, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import SimpleImageManager from "./SimpleImageManager";

interface Room {
  id?: string;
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
  original_price?: number;
  discount?: number;
  final_price?: number;
}

interface Property {
  id: string;
  name: string;
  master_property_id?: string | null;
}

interface RoomType {
  id: string;
  name: string;
  code: string;
}

interface MasterGroup {
  id: string;
  name: string;
}

interface Amenity {
  id: string;
  name: string;
  category: string;
  sub_category?: string;
  is_chargeable: boolean;
  charge_amount?: number;
}

interface FloorRoom {
  floor: number;
  roomCount: number;
}

interface RoomsFormProps {
  room?: Room | null;
  onClose: () => void;
  onSuccess: () => void;
}

const RoomsForm: React.FC<RoomsFormProps> = ({ room, onClose, onSuccess }) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState<Room>({
    property_id: "",
    room_type_id: "",
    room_number: "",
    floor: undefined,
    wing: "",
    view_type: "",
    status: "AVAILABLE",
    key_code: "",
    tax_percentages: "",
    is_active: true,
    original_price: undefined,
    discount: 0,
    final_price: undefined,
  });
  const [properties, setProperties] = useState<Property[]>([]);
  const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
  const [selectedMasterGroup, setSelectedMasterGroup] = useState<string>("all");
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [floorRooms, setFloorRooms] = useState<FloorRoom[]>([
    { floor: 1, roomCount: 1 },
  ]);
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [maxExistingFloor, setMaxExistingFloor] = useState(0);
  const [existingFloors, setExistingFloors] = useState<number[]>([]);
  const { toast } = useToast();

  const steps = [
    { id: 1, title: "Property", description: "Select property" },
    { id: 2, title: "Room Type", description: "Choose room type" },
    { id: 3, title: "Floor & Rooms", description: "Add floor details" },
    { id: 4, title: "Amenities", description: "Select amenities" },
    { id: 5, title: "Pricing", description: "Set room rates" },
    { id: 6, title: "Review", description: "Review and save" },
  ];

  // Calculate final price when original price or discount changes
  useEffect(() => {
    if (formData.original_price && formData.discount !== undefined) {
      const discountAmount =
        (formData.original_price * formData.discount) / 100;
      const finalPrice = formData.original_price - discountAmount;
      setFormData((prev) => ({ ...prev, final_price: finalPrice }));
    }
  }, [formData.original_price, formData.discount]);

  useEffect(() => {
    const initializeData = async () => {
      try {
        await fetchMasterGroups();
        await fetchProperties();
        if (room) {
          setFormData(room);
          // For edit mode, fetch properties first so master_property_id lookup works
          const { data: propData } = await supabase
            .from("properties_admin")
            .select("id, name, master_property_id")
            .eq("id", room.property_id)
            .single();
          if (propData) {
            setProperties(prev => prev.some(p => p.id === propData.id) ? prev : [...prev, propData]);
          }
          await fetchRoomTypes(room.property_id);
          await fetchAmenities();
          await fetchRoomImages(room.id!);
          await fetchRoomAmenities(room.id!);
          setCurrentStep(6); // Go to review step for editing
        } else {
          await fetchAmenities();
        }
      } catch (error) {
        console.error("Error initializing room form data:", error);
      }
    };

    initializeData();
  }, [room]);

  // Effect to auto-select master group when editing
  useEffect(() => {
    if (room && properties.length > 0 && selectedMasterGroup === "all") {
      const property = properties.find(p => p.id === room.property_id);
      if (property?.master_property_id) {
        setSelectedMasterGroup(property.master_property_id);
      }
    }
  }, [room, properties, selectedMasterGroup]);

  const fetchRoomImages = async (roomId: string) => {
    try {
      const { data, error } = await supabase
        .from("rooms")
        .select("images")
        .eq("id", roomId)
        .single();

      if (error) throw error;

      // Handle JSONB array from database
      const roomImages = data?.images || [];
      setImages(Array.isArray(roomImages) ? roomImages : []);
    } catch (error) {
      console.error("Error fetching room images:", error);
      setImages([]);
    }
  };

  const fetchProperties = async (retryCount = 0) => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select("id, name, master_property_id")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name");

      if (error) throw error;
      setProperties(data || []);
    } catch (error: any) {
      console.error("Error fetching properties:", error);
      toast({
        title: "Error",
        description: "Failed to fetch properties. Please refresh the page.",
        variant: "destructive",
      });
    }
  };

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

  const fetchRoomTypes = async (propertyId?: string) => {
    try {
      // Get the master_property_id for the selected property
      let masterPropertyId: string | null = null;
      if (propertyId) {
        const property = properties.find(p => p.id === propertyId);
        masterPropertyId = property?.master_property_id || null;
      }

      // Fetch room types from room_type_master scoped to the master property
      let query = supabase
        .from("room_type_master")
        .select("id, name, code")
        .eq("is_active", true)
        .eq("is_deleted", false);

      if (masterPropertyId) {
        query = query.eq("master_property_id", masterPropertyId);
      } else if (propertyId) {
        // Property has no master group — return empty, no room types available
        setRoomTypes([]);
        return;
      }

      const { data, error } = await query;
      if (error) throw error;
      setRoomTypes(data || []);

      // Auto-select first if only one available
      if (data && data.length === 1 && !room) {
        setFormData((prev) => ({ ...prev, room_type_id: data[0].id }));
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch room types",
        variant: "destructive",
      });
    }
  };

  const fetchAmenities = async () => {
    try {
      const { data, error } = await supabase
        .from("amenities_admin")
        .select(
          "id, name, category, sub_category, is_chargeable, charge_amount"
        )
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("category", { ascending: true })
        .order("name", { ascending: true });

      if (error) throw error;
      setAmenities(data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch amenities",
        variant: "destructive",
      });
    }
  };

  const fetchRoomAmenities = async (roomId: string) => {
    try {
      const { data, error } = await supabase
        .from("room_amenities")
        .select("amenity_id")
        .eq("room_id", roomId)
        .eq("is_active", true);

      if (error) throw error;
      setSelectedAmenities(data?.map((ra) => ra.amenity_id) || []);
    } catch (error) {
      console.error("Error fetching room amenities:", error);
    }
  };

  const handlePropertyChange = async (propertyId: string) => {
    setFormData({
      ...formData,
      property_id: propertyId,
    });
    
    // Fetch room types for the selected property
    await fetchRoomTypes(propertyId);
    
    // Fetch existing floors for this property
    try {
      const { data, error } = await supabase
        .from('rooms')
        .select('floor')
        .eq('property_id', propertyId)
        .eq('is_active', true)
        .eq('is_deleted', false)
        .not('floor', 'is', null);
      
      if (!error && data) {
        const floors = data.map(r => r.floor).filter(f => f !== null) as number[];
        const uniqueFloors = [...new Set(floors)].sort((a, b) => a - b);
        setExistingFloors(uniqueFloors);
        
        if (uniqueFloors.length > 0) {
          const maxFloor = Math.max(...uniqueFloors);
          const nextFloor = maxFloor + 1;
          setMaxExistingFloor(maxFloor);
          setFloorRooms([{ floor: nextFloor, roomCount: 1 }]);
        } else {
          setMaxExistingFloor(0);
          setFloorRooms([{ floor: 0, roomCount: 1 }]);
        }
      }
    } catch (error) {
      console.error('Error fetching floors:', error);
    }
  };

  const addFloorRoom = () => {
    const maxFloor = Math.max(...floorRooms.map((fr) => fr.floor), 0);
    setFloorRooms([...floorRooms, { floor: maxFloor + 1, roomCount: 1 }]);
  };

  const removeFloorRoom = (index: number) => {
    if (floorRooms.length > 1) {
      setFloorRooms(floorRooms.filter((_, i) => i !== index));
    }
  };

  const updateFloorRoom = (
    index: number,
    field: keyof FloorRoom,
    value: number
  ) => {
    const updated = [...floorRooms];
    updated[index] = { ...updated[index], [field]: value };
    
    // Check if floor already exists when updating floor number
    if (field === 'floor' && existingFloors.includes(value)) {
      toast({
        title: "Floor Already Exists",
        description: `Floor ${value} already exists. Rooms will be added to the existing floor.`,
        variant: "default",
      });
    }
    
    setFloorRooms(updated);
  };

  const toggleAmenity = (amenityId: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenityId)
        ? prev.filter((id) => id !== amenityId)
        : [...prev, amenityId]
    );
  };

  const nextStep = () => {
    if (currentStep < 6) {
      setCurrentStep(currentStep + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const canProceedToNextStep = () => {
    switch (currentStep) {
      case 1:
        return formData.property_id !== "";
      case 2:
        return formData.room_type_id !== "";
      case 3:
        return floorRooms.every((fr) => fr.floor >= 0 && fr.roomCount > 0);
      case 4:
        return true; // Amenities are optional
      case 5:
        return formData.original_price && formData.original_price > 0;
      default:
        return true;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!formData.property_id || !formData.room_type_id) {
        throw new Error("Please complete all required steps");
      }

      // Resolve the actual room_types.id from room_type_master_id + property_id
      // formData.room_type_id holds a room_type_master.id — we need the room_types.id
      const { data: resolvedRoomType, error: resolveError } = await supabase
        .from("room_types")
        .select("id")
        .eq("room_type_master_id", formData.room_type_id)
        .eq("property_id", formData.property_id)
        .eq("is_active", true)
        .eq("is_deleted", false)
        .single();

      if (resolveError || !resolvedRoomType) {
        throw new Error(
          "No matching room type found for this property. Please ensure a room type linked to the selected master type exists for this property."
        );
      }

      const resolvedRoomTypeId = resolvedRoomType.id;

      // Check for existing floors when creating new rooms
      if (!room?.id) {
        const { data: existingRooms, error: checkError } = await supabase
          .from('rooms')
          .select('floor, room_number')
          .eq('property_id', formData.property_id)
          .eq('is_active', true)
          .eq('is_deleted', false);
        
        if (checkError) throw checkError;
        
        const existingFloors = existingRooms?.map(r => r.floor) || [];
        const duplicateFloors = floorRooms.filter(fr => existingFloors.includes(fr.floor));
        
        if (duplicateFloors.length > 0) {
          const confirmMessage = `Floor(s) ${duplicateFloors.map(f => f.floor).join(', ')} already exist(s). Do you want to add more rooms to these floors?`;
          if (!window.confirm(confirmMessage)) {
            setLoading(false);
            return;
          }
        }
      }

      if (room?.id) {
        // Update existing room
        const submitData = {
          property_id: formData.property_id,
          room_type_id: resolvedRoomTypeId,
          room_number: formData.room_number.trim(),
          floor: formData.floor || null,
          wing: formData.wing?.trim() || null,
          view_type: formData.view_type?.trim() || null,
          status: formData.status,
          key_code: formData.key_code?.trim() || null,
          tax_percentages: formData.tax_percentages?.trim() || null,
          original_price: formData.original_price || null,
          discount: formData.discount || 0,
          final_price: formData.final_price || null,
          is_active: formData.is_active,
          images: images,
          ...(user?.id && { updated_by: user.id }),
        };

        const { error } = await supabase
          .from("rooms")
          .update(submitData)
          .eq("id", room.id);
        if (error) throw error;

        // Update room amenities
        await updateRoomAmenities(room.id);
      } else {
        // Create multiple rooms based on floor configuration
        const roomsToCreate = [];
        
        // Get existing rooms for each floor to determine next room number
        const { data: existingRooms } = await supabase
          .from('rooms')
          .select('floor, room_number')
          .eq('property_id', formData.property_id)
          .eq('is_active', true)
          .eq('is_deleted', false);

        for (const floorRoom of floorRooms) {
          // Find existing rooms on this floor
          const floorRooms_existing = existingRooms?.filter(r => r.floor === floorRoom.floor) || [];
          
          // Get the highest room number on this floor
          let nextRoomNumber = 1;
          if (floorRooms_existing.length > 0) {
            const roomNumbers = floorRooms_existing.map(r => {
              const roomNum = r.room_number.replace(floorRoom.floor.toString(), '');
              return parseInt(roomNum) || 0;
            });
            nextRoomNumber = Math.max(...roomNumbers) + 1;
          }
          
          for (let i = 0; i < floorRoom.roomCount; i++) {
            const generatedRoomNumber = `${floorRoom.floor}${String(
              nextRoomNumber + i
            ).padStart(2, "0")}`;
            roomsToCreate.push({
              property_id: formData.property_id,
              room_type_id: resolvedRoomTypeId,
              room_number: generatedRoomNumber,
              floor: floorRoom.floor,
              wing: formData.wing?.trim() || null,
              view_type: formData.view_type?.trim() || null,
              status: "AVAILABLE",
              key_code: formData.key_code?.trim() || null,
              tax_percentages: formData.tax_percentages?.trim() || null,
              original_price: formData.original_price || null,
              discount: formData.discount || 0,
              final_price: formData.final_price || null,
              is_active: true,
              images: images,
              ...(user?.id && { created_by: user.id }),
            });
          }
        }

        const { data: createdRooms, error } = await supabase
          .from("rooms")
          .insert(roomsToCreate)
          .select("id");
        if (error) throw error;

        // Add amenities to all created rooms
        if (selectedAmenities.length > 0 && createdRooms) {
          const roomAmenities = [];
          for (const room of createdRooms) {
            for (const amenityId of selectedAmenities) {
              roomAmenities.push({
                room_id: room.id,
                amenity_id: amenityId,
                is_active: true,
              });
            }
          }

          const { error: amenitiesError } = await supabase
            .from("room_amenities")
            .insert(roomAmenities);
          if (amenitiesError) throw amenitiesError;
        }
      }

      toast({
        title: "Success",
        description: room?.id
          ? "Room updated successfully"
          : `${floorRooms.reduce(
              (sum, fr) => sum + fr.roomCount,
              0
            )} rooms created successfully`,
      });
      onSuccess();
    } catch (error: any) {
      console.error("Submit error:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to save rooms",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const updateRoomAmenities = async (roomId: string) => {
    try {
      // Delete existing amenities
      await supabase.from("room_amenities").delete().eq("room_id", roomId);

      // Insert new amenities
      if (selectedAmenities.length > 0) {
        const roomAmenities = selectedAmenities.map((amenityId) => ({
          room_id: roomId,
          amenity_id: amenityId,
          is_active: true,
        }));

        const { error } = await supabase
          .from("room_amenities")
          .insert(roomAmenities);
        if (error) throw error;
      }
    } catch (error) {
      console.error("Error updating room amenities:", error);
    }
  };

  const groupedAmenities = amenities.reduce((acc, amenity) => {
    if (!acc[amenity.category]) {
      acc[amenity.category] = [];
    }
    acc[amenity.category].push(amenity);
    return acc;
  }, {} as Record<string, Amenity[]>);

  const getTotalRooms = () => {
    return floorRooms.reduce((sum, fr) => sum + fr.roomCount, 0);
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">Choose Your Property</h3>
              <p className="text-sm text-gray-600">Select the property where you want to add rooms</p>
            </div>
            
            <div className="max-w-md mx-auto space-y-4">
              <div>
                <Label htmlFor="master_group" className="text-sm font-medium text-gray-700 mb-2 block">
                  Master Group
                </Label>
                <Select
                  value={selectedMasterGroup}
                  onValueChange={(value) => {
                    setSelectedMasterGroup(value);
                    setFormData(prev => ({ ...prev, property_id: "" }));
                  }}
                >
                  <SelectTrigger className="h-12 text-base">
                    <SelectValue placeholder="All Master Groups" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Master Groups</SelectItem>
                    {masterGroups.map((group) => (
                      <SelectItem key={group.id} value={group.id} className="text-base py-3">
                        {group.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="property_id" className="text-sm font-medium text-gray-700 mb-2 block">
                  Select Property *
                </Label>
                <Select
                  value={formData.property_id || ""}
                  onValueChange={handlePropertyChange}
                  required
                >
                  <SelectTrigger className="h-12 text-base">
                    <SelectValue placeholder="Choose a property" />
                  </SelectTrigger>
                  <SelectContent>
                    {properties
                      .filter(p => {
                        if (selectedMasterGroup === "all") return true;
                        const prop = properties.find(item => item.id === p.id);
                        return (prop as any)?.master_property_id === selectedMasterGroup;
                      })
                      .map((property) => (
                        <SelectItem key={property.id} value={property.id} className="text-base py-3">
                          {property.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            {properties.length === 0 && (
              <div className="text-center py-8">
                <p className="text-gray-500">No properties available. Please create a property first.</p>
              </div>
            )}
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">Choose Room Type</h3>
              <p className="text-sm text-gray-600">Select the type of room you want to create</p>
            </div>
            
            <div className="max-w-md mx-auto">
              <Label htmlFor="room_type_id" className="text-sm font-medium text-gray-700 mb-2 block">
                Room Type *
              </Label>
              <Select
                value={formData.room_type_id || ""}
                onValueChange={(value) =>
                  setFormData({ ...formData, room_type_id: value })
                }
                required
              >
                <SelectTrigger className="h-12 text-base">
                  <SelectValue placeholder="Select room type" />
                </SelectTrigger>
                <SelectContent>
                  {roomTypes.map((roomType) => (
                    <SelectItem key={roomType.id} value={roomType.id} className="text-base py-3">
                      {roomType.name} ({roomType.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {roomTypes.length === 0 && (
                <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p className="text-sm text-yellow-800">
                    No room types found for this property's master group. Please create room types under the master group first.
                  </p>
                </div>
              )}
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">Floor & Room Configuration</h3>
              <p className="text-sm text-gray-600">Configure floors and number of rooms for each floor</p>
            </div>

            <div className="flex justify-between items-center">
              <Label className="text-base font-medium text-gray-700">
                Floor Configuration
              </Label>
              <Button type="button" onClick={addFloorRoom} size="sm" className="bg-blue-600 hover:bg-blue-700 text-white">
                <Plus className="h-4 w-4 mr-1" />
                Add Floor
              </Button>
            </div>

            <div className="space-y-4">
              {floorRooms.map((floorRoom, index) => (
                <Card key={index} className="border border-gray-200 shadow-sm">
                  <CardContent className="p-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                      <div>
                        <Label className="text-sm font-medium text-gray-700 mb-2 block">Floor Number *</Label>
                        <Input
                          type="number"
                          min="0"
                          value={floorRoom.floor}
                          onChange={(e) =>
                            updateFloorRoom(
                              index,
                              "floor",
                              parseInt(e.target.value) || 0
                            )
                          }
                          required
                          className={`h-12 text-base ${
                            existingFloors.includes(floorRoom.floor) 
                              ? 'border-yellow-400 bg-yellow-50' 
                              : ''
                          }`}
                        />
                        {existingFloors.includes(floorRoom.floor) && (
                          <p className="text-xs text-yellow-600 mt-1">
                            Floor {floorRoom.floor} already exists
                          </p>
                        )}
                      </div>
                      <div>
                        <Label className="text-sm font-medium text-gray-700 mb-2 block">Number of Rooms *</Label>
                        <Input
                          type="number"
                          min="1"
                          value={floorRoom.roomCount}
                          onChange={(e) =>
                            updateFloorRoom(
                              index,
                              "roomCount",
                              parseInt(e.target.value) || 1
                            )
                          }
                          required
                          className="h-12 text-base"
                        />
                      </div>
                      <div className="flex justify-end">
                        {floorRooms.length > 1 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => removeFloorRoom(index)}
                            className="h-12 px-4 text-red-600 border-red-300 hover:bg-red-50"
                          >
                            <Minus className="h-4 w-4 mr-1" />
                            Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
              <div className="flex items-center justify-center">
                <div className="text-center">
                  <p className="text-lg font-semibold text-blue-900">
                    Total Rooms: {getTotalRooms()}
                  </p>
                  <p className="text-sm text-blue-700 mt-1">
                    Rooms will be automatically numbered (e.g., 101, 102, 201, 202...)
                  </p>
                </div>
              </div>
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">Select Amenities</h3>
              <p className="text-sm text-gray-600">Choose amenities to include with the rooms</p>
            </div>

            {Object.keys(groupedAmenities).length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-500">No amenities available for this property</p>
              </div>
            ) : (
              <div className="space-y-6">
                {Object.entries(groupedAmenities).map(
                  ([category, categoryAmenities]) => (
                    <Card key={category} className="border border-gray-200 shadow-sm">
                      <CardHeader className="pb-4">
                        <CardTitle className="text-base font-semibold text-gray-900 capitalize">
                          {category}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="pt-0">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {categoryAmenities.map((amenity) => (
                            <div
                              key={amenity.id}
                              className="flex items-center space-x-3 p-3 border border-gray-100 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                              <Checkbox
                                id={amenity.id}
                                checked={selectedAmenities.includes(amenity.id)}
                                onCheckedChange={() =>
                                  toggleAmenity(amenity.id)
                                }
                                className="h-5 w-5"
                              />
                              <Label htmlFor={amenity.id} className="text-sm font-medium text-gray-700 flex-1 cursor-pointer">
                                {amenity.name}
                                {amenity.is_chargeable && (
                                  <Badge
                                    variant="secondary"
                                    className="ml-2 text-xs bg-green-100 text-green-800 border-green-200"
                                  >
                                    ₹{amenity.charge_amount}
                                  </Badge>
                                )}
                              </Label>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )
                )}
              </div>
            )}
            
            {selectedAmenities.length > 0 && (
              <div className="bg-green-50 border border-green-200 p-4 rounded-lg">
                <div className="flex items-center justify-center">
                  <p className="text-sm font-medium text-green-800">
                    {selectedAmenities.length} amenit{selectedAmenities.length === 1 ? 'y' : 'ies'} selected
                  </p>
                </div>
              </div>
            )}
          </div>
        );

      case 5:
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">Set Room Rates</h3>
              <p className="text-sm text-gray-600">Configure pricing for the rooms</p>
            </div>

            <div className="max-w-2xl mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <Label htmlFor="original_price" className="text-sm font-medium text-gray-700 mb-2 block">
                    Original Price *
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">₹</span>
                    <Input
                      id="original_price"
                      type="number"
                      min="0"
                      step="1"
                      value={formData.original_price || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          original_price: e.target.value
                            ? parseFloat(e.target.value)
                            : undefined,
                        })
                      }
                      required
                      className="h-12 text-base pl-8"
                      placeholder="0"
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="discount" className="text-sm font-medium text-gray-700 mb-2 block">
                    Discount (%)
                  </Label>
                  <div className="relative">
                    <Input
                      id="discount"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={formData.discount || 0}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          discount: e.target.value ? parseFloat(e.target.value) : 0,
                        })
                      }
                      className="h-12 text-base pr-8"
                      placeholder="0"
                    />
                    <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500">%</span>
                  </div>
                </div>
                <div>
                  <Label htmlFor="final_price" className="text-sm font-medium text-gray-700 mb-2 block">
                    Final Price
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">₹</span>
                    <Input
                      id="final_price"
                      type="number"
                      min="0"
                      step="1"
                      value={formData.final_price || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          final_price: e.target.value
                            ? parseFloat(e.target.value)
                            : undefined,
                        })
                      }
                      placeholder="Auto-calculated"
                      className="h-12 text-base pl-8"
                    />
                  </div>
                </div>
              </div>

              {formData.original_price && formData.discount !== undefined && (
                <div className="bg-green-50 border border-green-200 p-4 rounded-lg mt-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-center">
                    <div>
                      <p className="text-sm text-green-700 font-medium">Discount Amount</p>
                      <p className="text-lg font-semibold text-green-900">
                        ₹{(
                          (formData.original_price * formData.discount) /
                          100
                        ).toFixed(0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-green-700 font-medium">Final Price</p>
                      <p className="text-lg font-semibold text-green-900">
                        ₹{formData.final_price?.toFixed(0) || "0"}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case 6:
        return (
          <div className="space-y-6">
            <Label className="text-base font-medium">Review & Save</Label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Property & Type</CardTitle>
                </CardHeader>
                <CardContent>
                  <p>
                    <strong>Property:</strong>{" "}
                    {
                      properties.find((p) => p.id === formData.property_id)
                        ?.name
                    }
                  </p>
                  <p>
                    <strong>Room Type:</strong>{" "}
                    {
                      roomTypes.find((rt) => rt.id === formData.room_type_id)
                        ?.name
                    }
                  </p>
                </CardContent>
              </Card>

              {!room && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Rooms to Create</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {floorRooms.map((fr, index) => (
                      <p key={index}>
                        Floor {fr.floor}: {fr.roomCount} rooms
                      </p>
                    ))}
                    <p className="font-medium mt-2">
                      Total: {getTotalRooms()} rooms
                    </p>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Amenities</CardTitle>
                </CardHeader>
                <CardContent>
                  {selectedAmenities.length === 0 ? (
                    <p className="text-muted-foreground">
                      No amenities selected
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {selectedAmenities.map((amenityId) => {
                        const amenity = amenities.find(
                          (a) => a.id === amenityId
                        );
                        return amenity ? (
                          <Badge
                            key={amenityId}
                            variant="secondary"
                            className="text-xs"
                          >
                            {amenity.name}
                          </Badge>
                        ) : null;
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Pricing</CardTitle>
                </CardHeader>
                <CardContent>
                  <p>
                    <strong>Original Price:</strong> ₹
                    {formData.original_price?.toFixed(0) || "0"}
                  </p>
                  <p>
                    <strong>Discount:</strong> {formData.discount || 0}%
                  </p>
                  <p>
                    <strong>Final Price:</strong> ₹
                    {formData.final_price?.toFixed(0) || "0"}
                  </p>
                </CardContent>
              </Card>
            </div>

            {room && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="room_number">Room Number *</Label>
                    <Input
                      id="room_number"
                      value={formData.room_number}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          room_number: e.target.value,
                        })
                      }
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="floor">Floor</Label>
                    <Input
                      id="floor"
                      type="number"
                      min="0"
                      value={
                        formData.floor !== undefined
                          ? formData.floor.toString()
                          : ""
                      }
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          floor: e.target.value !== ""
                            ? parseInt(e.target.value)
                            : undefined,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="wing">Wing</Label>
                    <Input
                      id="wing"
                      value={formData.wing}
                      onChange={(e) =>
                        setFormData({ ...formData, wing: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="status">Status</Label>
                    <Select
                      value={formData.status}
                      onValueChange={(value) =>
                        setFormData({ ...formData, status: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AVAILABLE">Available</SelectItem>
                        <SelectItem value="OCCUPIED">Occupied</SelectItem>
                        <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
                        <SelectItem value="OUT_OF_ORDER">
                          Out of Order
                        </SelectItem>
                        <SelectItem value="CLEANING">Cleaning</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <Switch
                    id="is_active"
                    checked={formData.is_active}
                    onCheckedChange={(checked) =>
                      setFormData({ ...formData, is_active: checked })
                    }
                  />
                  <Label htmlFor="is_active">Active</Label>
                </div>

                <div className="space-y-2">
                  <Label className="text-base font-medium">Room Images</Label>
                  <SimpleImageManager
                    images={images}
                    onImagesChange={setImages}
                    multiple={true}
                  />
                </div>
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Step Progress Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          {steps.map((step, index) => (
            <div key={step.id} className="flex items-center flex-1">
              <div className="flex flex-col items-center">
                <div
                  className={`flex items-center justify-center w-10 h-10 rounded-full text-sm font-semibold border-2 transition-all duration-200 ${
                    currentStep === step.id
                      ? "bg-blue-600 text-white border-blue-600 shadow-lg"
                      : currentStep > step.id
                      ? "bg-green-600 text-white border-green-600"
                      : "bg-white text-gray-400 border-gray-300"
                  }`}
                >
                  {step.id}
                </div>
                <div className="mt-2 text-center">
                  <p
                    className={`text-xs font-medium ${
                      currentStep >= step.id
                        ? "text-gray-900"
                        : "text-gray-500"
                    }`}
                  >
                    {step.title}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {step.description}
                  </p>
                </div>
              </div>
              {index < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 transition-all duration-200 ${
                    currentStep > step.id ? "bg-green-600" : "bg-gray-300"
                  }`}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Step Content */}
      <div className="flex-1">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            {steps[currentStep - 1]?.title}
          </h2>
          <p className="text-gray-600 text-sm">
            {steps[currentStep - 1]?.description}
          </p>
        </div>
        
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          {renderStepContent()}
        </div>
      </div>

      {/* Navigation Footer */}
      <div className="flex justify-between items-center pt-6 border-t border-gray-200 mt-8">
        <Button
          type="button"
          variant="outline"
          onClick={currentStep === 1 ? onClose : prevStep}
          className="flex items-center gap-2 px-6 py-2"
        >
          <ChevronLeft className="h-4 w-4" />
          {currentStep === 1 ? "Cancel" : "Previous"}
        </Button>

        <div className="flex items-center gap-2">
          {currentStep < 6 ? (
            <Button
              type="button"
              onClick={nextStep}
              disabled={!canProceedToNextStep()}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 flex items-center gap-2"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button 
              type="button" 
              onClick={handleSubmit} 
              disabled={loading}
              className="bg-green-600 hover:bg-green-700 text-white px-6 py-2"
            >
              {loading ? "Saving..." : room?.id ? "Update Room" : "Create Rooms"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default RoomsForm;
