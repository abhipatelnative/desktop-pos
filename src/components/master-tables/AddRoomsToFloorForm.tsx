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
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import SimpleImageManager from "./SimpleImageManager";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface MasterGroup {
  id: string;
  name: string;
}

interface Property {
  id: string;
  name: string;
  master_property_id?: string;
}

interface RoomType {
  id: string;
  name: string;
  code: string;
}

interface Amenity {
  id: string;
  name: string;
  category: string;
  sub_category?: string;
  is_chargeable: boolean;
  charge_amount?: number;
}

interface FloorInfo {
  floor: number;
  existingRoomCount: number;
  maxRoomNumber: number;
}

interface FormData {
  property_id: string;
  room_type_id: string;
  selected_floor?: number;
  room_count: number;
  original_price?: number;
  discount: number;
  final_price?: number;
  wing?: string;
  view_type?: string;
  key_code?: string;
}

interface AddRoomsToFloorFormProps {
  onClose: () => void;
  onSuccess: () => void;
}

const AddRoomsToFloorForm: React.FC<AddRoomsToFloorFormProps> = ({
  onClose,
  onSuccess,
}) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState<FormData>({
    property_id: "",
    room_type_id: "",
    selected_floor: undefined,
    room_count: 1,
    original_price: undefined,
    discount: 0,
    final_price: undefined,
    wing: "",
    view_type: "",
    key_code: "",
  });
  const [properties, setProperties] = useState<Property[]>([]);
  const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
  const [selectedMasterGroup, setSelectedMasterGroup] = useState<string>("all");
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [availableFloors, setAvailableFloors] = useState<FloorInfo[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const steps = [
    { id: 1, title: "Property", description: "Select property" },
    { id: 2, title: "Floor Selection", description: "Choose existing floor" },
    { id: 3, title: "Room Type & Count", description: "Select room details" },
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
        await fetchRoomTypes();
        await fetchAmenities();
      } catch (error) {
        console.error("Error initializing form data:", error);
      }
    };

    initializeData();
  }, []);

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
    } catch (error: any) {
      console.error("Error fetching properties:", error);
      toast({
        title: "Error",
        description: "Failed to fetch properties. Please refresh the page.",
        variant: "destructive",
      });
    }
  };

  const fetchRoomTypes = async (propertyId?: string) => {
    try {
      // Get the master_property_id for the selected property
      let masterPropertyId: string | null = null;
      if (propertyId) {
        const property = properties.find((p) => p.id === propertyId);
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
        // Property has no master group — return empty
        setRoomTypes([]);
        return;
      }

      const { data, error } = await query.order("name");

      if (error) throw error;
      setRoomTypes(data || []);

      if (data && data.length > 0) {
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

  const handlePropertyChange = async (propertyId: string) => {
    setFormData({
      ...formData,
      property_id: propertyId,
      selected_floor: undefined,
    });

    await fetchRoomTypes(propertyId);

    try {
      const { data, error } = await supabase
        .from("rooms")
        .select("floor, room_number")
        .eq("property_id", propertyId)
        .eq("is_active", true)
        .eq("is_deleted", false)
        .not("floor", "is", null);

      if (error) throw error;

      if (data && data.length > 0) {
        const floorMap = new Map<number, { count: number; maxRoom: number }>();

        data.forEach((room) => {
          const floor = room.floor as number;
          if (!floorMap.has(floor)) {
            floorMap.set(floor, { count: 0, maxRoom: 0 });
          }
          const floorData = floorMap.get(floor)!;
          floorData.count++;

          const roomNum = room.room_number.replace(floor.toString(), "");
          const roomSeq = parseInt(roomNum) || 0;
          if (roomSeq > floorData.maxRoom) {
            floorData.maxRoom = roomSeq;
          }
        });

        const floors: FloorInfo[] = Array.from(floorMap.entries())
          .map(([floor, data]) => ({
            floor,
            existingRoomCount: data.count,
            maxRoomNumber: data.maxRoom,
          }))
          .sort((a, b) => a.floor - b.floor);

        setAvailableFloors(floors);
      } else {
        setAvailableFloors([]);
        toast({
          title: "No Floors Found",
          description:
            "This property has no existing floors. Please use the 'Add Room' button to create new floors.",
          variant: "default",
        });
      }
    } catch (error) {
      console.error("Error fetching floors:", error);
      toast({
        title: "Error",
        description: "Failed to fetch existing floors",
        variant: "destructive",
      });
    }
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
        return formData.property_id !== "" && availableFloors.length > 0;
      case 2:
        return formData.selected_floor !== undefined;
      case 3:
        return formData.room_type_id !== "" && formData.room_count > 0;
      case 4:
        return true;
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

      if (
        !formData.property_id ||
        !formData.room_type_id ||
        formData.selected_floor === undefined
      ) {
        throw new Error("Please complete all required steps");
      }

      // Resolve the actual room_types.id from room_type_master_id + property_id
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

      const floorInfo = availableFloors.find(
        (f) => f.floor === formData.selected_floor
      );
      if (!floorInfo) {
        throw new Error("Selected floor not found");
      }

      const roomsToCreate = [];
      const startingRoomNumber = floorInfo.maxRoomNumber + 1;

      for (let i = 0; i < formData.room_count; i++) {
        const generatedRoomNumber = `${formData.selected_floor}${String(
          startingRoomNumber + i
        ).padStart(2, "0")}`;

        roomsToCreate.push({
          property_id: formData.property_id,
          room_type_id: resolvedRoomTypeId,
          room_number: generatedRoomNumber,
          floor: formData.selected_floor,
          wing: formData.wing?.trim() || null,
          view_type: formData.view_type?.trim() || null,
          status: "AVAILABLE",
          key_code: formData.key_code?.trim() || null,
          tax_percentages: null,
          original_price: formData.original_price || null,
          discount: formData.discount || 0,
          final_price: formData.final_price || null,
          is_active: true,
          images: images.length > 0 ? images : null,
          ...(user?.id && { created_by: user.id }),
        });
      }

      const { data: createdRooms, error } = await supabase
        .from("rooms")
        .insert(roomsToCreate)
        .select("id");

      if (error) throw error;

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

      toast({
        title: "Success",
        description: `${formData.room_count} room(s) added to floor ${formData.selected_floor} successfully`,
      });
      onSuccess();
    } catch (error: any) {
      console.error("Submit error:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to add rooms",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const groupedAmenities = amenities.reduce((acc, amenity) => {
    if (!acc[amenity.category]) {
      acc[amenity.category] = [];
    }
    acc[amenity.category].push(amenity);
    return acc;
  }, {} as Record<string, Amenity[]>);

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Choose Your Property
              </h3>
              <p className="text-sm text-gray-600">
                Select the property to add rooms to existing floors
              </p>
            </div>

            <div className="max-w-md mx-auto space-y-4">
              <div>
                <Label
                  htmlFor="master_group"
                  className="text-sm font-medium text-gray-700 mb-2 block"
                >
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
                <Label
                  htmlFor="property_id"
                  className="text-sm font-medium text-gray-700 mb-2 block"
                >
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
                        return p.master_property_id === selectedMasterGroup;
                      })
                      .map((property) => (
                        <SelectItem
                          key={property.id}
                          value={property.id}
                          className="text-base py-3"
                        >
                          {property.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {formData.property_id && availableFloors.length === 0 && (
              <Alert variant="default" className="max-w-md mx-auto">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>No Floors Found</AlertTitle>
                <AlertDescription>
                  This property has no existing floors. Please use the "Add
                  Room" button to create new floors first.
                </AlertDescription>
              </Alert>
            )}

            {properties.length === 0 && (
              <div className="text-center py-8">
                <p className="text-gray-500">
                  No properties available. Please create a property first.
                </p>
              </div>
            )}
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Select Existing Floor
              </h3>
              <p className="text-sm text-gray-600">
                Choose the floor where you want to add more rooms
              </p>
            </div>

            <div className="max-w-2xl mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {availableFloors.map((floorInfo) => (
                  <Card
                    key={floorInfo.floor}
                    className={`cursor-pointer transition-all duration-200 hover:shadow-lg border-2 ${
                      formData.selected_floor === floorInfo.floor
                        ? "border-blue-600 bg-blue-50"
                        : "border-gray-200 hover:border-blue-300"
                    }`}
                    onClick={() =>
                      setFormData({
                        ...formData,
                        selected_floor: floorInfo.floor,
                      })
                    }
                  >
                    <CardContent className="p-6">
                      <div className="text-center">
                        <h4 className="text-2xl font-bold text-gray-900 mb-2">
                          Floor {floorInfo.floor}
                        </h4>
                        <div className="space-y-2">
                          <p className="text-sm text-gray-600">
                            <span className="font-medium">Existing Rooms:</span>{" "}
                            {floorInfo.existingRoomCount}
                          </p>
                          <p className="text-sm text-gray-600">
                            <span className="font-medium">
                              Next Room Number:
                            </span>{" "}
                            {floorInfo.floor}
                            {String(floorInfo.maxRoomNumber + 1).padStart(
                              2,
                              "0"
                            )}
                          </p>
                        </div>
                        {formData.selected_floor === floorInfo.floor && (
                          <Badge className="mt-3 bg-blue-600 text-white">
                            Selected
                          </Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Room Type & Count
              </h3>
              <p className="text-sm text-gray-600">
                Select room type and specify how many rooms to add
              </p>
            </div>

            <div className="max-w-md mx-auto space-y-6">
              <div>
                <Label
                  htmlFor="room_type_id"
                  className="text-sm font-medium text-gray-700 mb-2 block"
                >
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
                      <SelectItem
                        key={roomType.id}
                        value={roomType.id}
                        className="text-base py-3"
                      >
                        {roomType.name} ({roomType.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label
                  htmlFor="room_count"
                  className="text-sm font-medium text-gray-700 mb-2 block"
                >
                  Number of Rooms to Add *
                </Label>
                <Input
                  id="room_count"
                  type="number"
                  min="1"
                  value={formData.room_count}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      room_count: parseInt(e.target.value) || 1,
                    })
                  }
                  required
                  className="h-12 text-base"
                />
              </div>

              <div>
                <Label
                  htmlFor="wing"
                  className="text-sm font-medium text-gray-700 mb-2 block"
                >
                  Wing (Optional)
                </Label>
                <Input
                  id="wing"
                  value={formData.wing}
                  onChange={(e) =>
                    setFormData({ ...formData, wing: e.target.value })
                  }
                  className="h-12 text-base"
                  placeholder="e.g., North, South, East, West"
                />
              </div>

              {/* {formData.selected_floor && (
                <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
                  <p className="text-sm font-medium text-blue-900">
                    Rooms will be created on Floor {formData.selected_floor}
                  </p>
                  <p className="text-xs text-blue-700 mt-1">
                    Starting from room number:{" "}
                    {
                      availableFloors.find(
                        (f) => f.floor === formData.selected_floor
                      )?.floor
                    }
                    {String(
                      (availableFloors.find(
                        (f) => f.floor === formData.selected_floor
                      )?.maxRoomNumber || 0) + 1
                    ).padStart(2, "0")}
                  </p>
                </div>
              )} */}
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Select Amenities
              </h3>
              <p className="text-sm text-gray-600">
                Choose amenities to include with the rooms
              </p>
            </div>

            {Object.keys(groupedAmenities).length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-500">
                  No amenities available for this property
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {Object.entries(groupedAmenities).map(
                  ([category, categoryAmenities]) => (
                    <Card
                      key={category}
                      className="border border-gray-200 shadow-sm"
                    >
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
                              <Label
                                htmlFor={amenity.id}
                                className="text-sm font-medium text-gray-700 flex-1 cursor-pointer"
                              >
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
                    {selectedAmenities.length} amenit
                    {selectedAmenities.length === 1 ? "y" : "ies"} selected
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
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Set Room Rates
              </h3>
              <p className="text-sm text-gray-600">
                Configure pricing for the rooms
              </p>
            </div>

            <div className="max-w-2xl mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <Label
                    htmlFor="original_price"
                    className="text-sm font-medium text-gray-700 mb-2 block"
                  >
                    Original Price *
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">
                      ₹
                    </span>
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
                  <Label
                    htmlFor="discount"
                    className="text-sm font-medium text-gray-700 mb-2 block"
                  >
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
                          discount: e.target.value
                            ? parseFloat(e.target.value)
                            : 0,
                        })
                      }
                      className="h-12 text-base pr-8"
                      placeholder="0"
                    />
                    <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500">
                      %
                    </span>
                  </div>
                </div>
                <div>
                  <Label
                    htmlFor="final_price"
                    className="text-sm font-medium text-gray-700 mb-2 block"
                  >
                    Final Price
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">
                      ₹
                    </span>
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
                      <p className="text-sm text-green-700 font-medium">
                        Discount Amount
                      </p>
                      <p className="text-lg font-semibold text-green-900">
                        ₹
                        {(
                          (formData.original_price * formData.discount) /
                          100
                        ).toFixed(0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-green-700 font-medium">
                        Final Price
                      </p>
                      <p className="text-lg font-semibold text-green-900">
                        ₹{formData.final_price?.toFixed(0) || "0"}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-6">
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  Room Images (Optional)
                </Label>
                <SimpleImageManager
                  images={images}
                  onImagesChange={setImages}
                  multiple={true}
                />
              </div>
            </div>
          </div>
        );

      case 6:
        const selectedFloorInfo = availableFloors.find(
          (f) => f.floor === formData.selected_floor
        );
        return (
          <div className="space-y-6">
            <div className="text-center py-4">
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Review & Save
              </h3>
              <p className="text-sm text-gray-600">
                Review your selections before creating the rooms
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Property & Floor</CardTitle>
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
                    <strong>Floor:</strong> {formData.selected_floor}
                  </p>
                  <p>
                    <strong>Existing Rooms:</strong>{" "}
                    {selectedFloorInfo?.existingRoomCount || 0}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Room Details</CardTitle>
                </CardHeader>
                <CardContent>
                  <p>
                    <strong>Room Type:</strong>{" "}
                    {
                      roomTypes.find((rt) => rt.id === formData.room_type_id)
                        ?.name
                    }
                  </p>
                  <p>
                    <strong>Rooms to Add:</strong> {formData.room_count}
                  </p>
                  {formData.wing && (
                    <p>
                      <strong>Wing:</strong> {formData.wing}
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Room Numbers</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-gray-600 mb-2">
                    The following room numbers will be created:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {Array.from({ length: formData.room_count }, (_, i) => {
                      const roomNum =
                        (selectedFloorInfo?.maxRoomNumber || 0) + 1 + i;
                      return (
                        <Badge key={i} variant="secondary">
                          {formData.selected_floor}
                          {String(roomNum).padStart(2, "0")}
                        </Badge>
                      );
                    })}
                  </div>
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

              <Card className="md:col-span-2">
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
            </div>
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
                      currentStep >= step.id ? "text-gray-900" : "text-gray-500"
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
      <div className="flex-1 overflow-y-auto">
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
              {loading
                ? "Creating Rooms..."
                : `Add ${formData.room_count} Room(s)`}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default AddRoomsToFloorForm;

