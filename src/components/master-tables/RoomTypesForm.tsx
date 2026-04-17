import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import JsonImageManager from "./JsonImageManager";
import { ImageUploadField } from "../admin/ImageUploadField";

interface RoomType {
  id?: string;
  property_id: string;
  room_type_master_id?: string;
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
  is_active: boolean;
  master_property_id?: string | null;
}

interface MasterGroup {
  id: string;
  name: string;
}

interface RoomTypeTemplate {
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
  amenities?: string[];
  master_property_id?: string | null;
}

interface Property {
  id: string;
  name: string;
  master_property_id: string | null;
}

interface Amenity {
  id: string;
  name: string;
  category: string;
  is_active: boolean;
}

interface RoomTypesFormProps {
  roomType?: RoomType | null;
  onClose: () => void;
  onSuccess: () => void;
  defaultMasterGroupId?: string;
  defaultPropertyId?: string;
}

const RoomTypesForm: React.FC<RoomTypesFormProps> = ({
  roomType,
  onClose,
  onSuccess,
  defaultMasterGroupId,
  defaultPropertyId,
}) => {
  const [formData, setFormData] = useState<RoomType>({
    property_id: defaultPropertyId || "",
    room_type_master_id: "",
    name: "",
    code: "",
    description: "",
    base_occupancy: 1,
    max_occupancy: 2,
    extra_bed_capacity: 0,
    extra_bed_charge: 0,
    bed_type: "",
    bed_count: 1,
    price: 0,
    is_active: true,
  });
  const [properties, setProperties] = useState<Property[]>([]);
  const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
  const [selectedMasterGroup, setSelectedMasterGroup] = useState<string>(defaultMasterGroupId || "all");
  const [templates, setTemplates] = useState<RoomTypeTemplate[]>([]);
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [imageUrl, setImageUrl] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { toast } = useToast();

  const handleImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `room-types/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("images")
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("images").getPublicUrl(filePath);

      setImageUrl(data.publicUrl);

      toast({
        title: "Success",
        description: "Image uploaded successfully",
      });
    } catch (error) {
      console.error("Error uploading image:", error);
      toast({
        title: "Error",
        description: "Failed to upload image",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  useEffect(() => {
    const initializeForm = async () => {
      await fetchMasterGroups();
      await fetchProperties();
      await fetchTemplates();
      await fetchAmenities();
      if (roomType) {
        setFormData({
          ...roomType,
          room_type_master_id: roomType.room_type_master_id || "",
          property_id: roomType.property_id || "",
        });
        fetchRoomTypeImage(roomType.id!);
        fetchRoomTypeAmenities(roomType.id!);
      } else {
        setSelectedAmenities([]);
      }
    };
    initializeForm();
  }, [roomType]);

  useEffect(() => {
    if (roomType && properties.length > 0 && selectedMasterGroup === "all") {
      const property = properties.find(p => p.id === roomType.property_id);
      if (property?.master_property_id) {
        setSelectedMasterGroup(property.master_property_id);
      }
    }
  }, [roomType, properties, selectedMasterGroup]);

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

  const fetchRoomTypeImage = async (roomTypeId: string) => {
    try {
      const { data, error } = await supabase
        .from("room_types")
        .select("image_url")
        .eq("id", roomTypeId)
        .single();

      if (error) throw error;
      setImageUrl(data?.image_url || "");
    } catch (error) {
      console.error("Error fetching room type image:", error);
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
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch properties",
        variant: "destructive",
      });
    }
  };

  const fetchTemplates = async () => {
    try {
      const { data, error } = await supabase
        .from("room_type_master")
        .select("*, master_property_id")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name");

      if (error) throw error;
      setTemplates(data || []);
    } catch (error) {
      console.error("Error fetching templates:", error);
    }
  };

  const fetchAmenities = async () => {
    try {
      const { data, error } = await supabase
        .from("amenities_admin")
        .select("id, name, category")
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

  const fetchRoomTypeAmenities = async (roomTypeId: string) => {
    try {
      const { data, error } = await supabase
        .from("room_type_amenities")
        .select("amenity_id")
        .eq("room_type_id", roomTypeId);

      if (error) throw error;
      setSelectedAmenities(data?.map((item) => item.amenity_id) || []);
    } catch (error) {
      console.error("Error fetching room type amenities:", error);
      setSelectedAmenities([]);
    }
  };

  const handleTemplateChange = (templateId: string) => {
    const template = templates.find((t) => t.id === templateId);
    if (template) {
      setFormData((prev) => ({
        ...prev,
        room_type_master_id: templateId,
        name: template.name,
        code: template.code,
        description: template.description || "",
        base_occupancy: template.base_occupancy,
        max_occupancy: template.max_occupancy,
        extra_bed_capacity: template.extra_bed_capacity,
        extra_bed_charge: template.extra_bed_charge,
        bed_type: template.bed_type || "",
        bed_count: template.bed_count,
        price: template.price,
      }));

      if (template.amenities) {
        setSelectedAmenities(template.amenities);
      }
    } else {
      setFormData((prev) => ({ ...prev, room_type_master_id: "" }));
    }
  };

  const handleSelectAllAmenities = (checked: boolean) => {
    if (checked) {
      setSelectedAmenities(amenities.map((a) => a.id));
    } else {
      setSelectedAmenities([]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const submitData = {
        property_id: formData.property_id,
        room_type_master_id: formData.room_type_master_id === "none" ? null : formData.room_type_master_id,
        name: formData.name,
        code: formData.code,
        description: formData.description,
        base_occupancy: formData.base_occupancy,
        max_occupancy: formData.max_occupancy,
        extra_bed_capacity: formData.extra_bed_capacity,
        extra_bed_charge: formData.extra_bed_charge,
        bed_type: formData.bed_type,
        bed_count: formData.bed_count,
        price: formData.price,
        is_active: formData.is_active,
        image_url: imageUrl || null,
        created_by: user?.id,
        updated_by: user?.id,
      };

      let roomTypeId = roomType?.id;

      if (roomType?.id) {
        const { error } = await supabase
          .from("room_types")
          .update(submitData)
          .eq("id", roomType.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("room_types")
          .insert([submitData])
          .select("id")
          .single();
        if (error) throw error;
        roomTypeId = data.id;
      }

      // Handle amenities (skip if table doesn't exist)
      if (roomTypeId && selectedAmenities.length > 0) {
        try {
          // Delete existing amenities
          await supabase
            .from("room_type_amenities")
            .delete()
            .eq("room_type_id", roomTypeId);

          // Insert new amenities
          const amenityInserts = selectedAmenities.map((amenityId) => ({
            room_type_id: roomTypeId,
            amenity_id: amenityId,
          }));

          await supabase.from("room_type_amenities").insert(amenityInserts);
        } catch (amenityError) {
          console.error("Amenities table not available:", amenityError);
          // Continue without failing the room type creation
        }
      }

      toast({
        title: "Success",
        description: `Room type ${roomType?.id ? "updated" : "created"
          } successfully`,
      });
      onSuccess();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to save room type",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Property & Template Selection */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Property & Template Selection
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label
              htmlFor="master_group"
              className="text-sm font-medium text-slate-700"
            >
              Master Group
            </Label>
            <Select
              value={selectedMasterGroup}
              onValueChange={(value) => {
                setSelectedMasterGroup(value);
                setFormData(prev => ({ 
                  ...prev, 
                  property_id: "",
                  room_type_master_id: "" 
                }));
              }}
            >
              <SelectTrigger className="mt-1">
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
            <Label
              htmlFor="property_id"
              className="text-sm font-medium text-slate-700"
            >
              Select Property *
            </Label>
            <Select
              value={formData.property_id}
              onValueChange={(value) =>
                setFormData({ ...formData, property_id: value })
              }
              required
            >
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select property" />
              </SelectTrigger>
              <SelectContent>
                {properties
                  .filter(p => selectedMasterGroup === "all" || p.master_property_id === selectedMasterGroup)
                  .map((property) => (
                    <SelectItem key={property.id} value={property.id}>
                      {property.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label
              htmlFor="template_id"
              className="text-sm font-medium text-slate-700"
            >
              Room Type Template
            </Label>
            <Select
              value={formData.room_type_master_id}
              onValueChange={handleTemplateChange}
            >
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select template" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {templates
                  .filter(t => selectedMasterGroup === "all" || t.master_property_id === selectedMasterGroup)
                  .map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Basic Information */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Basic Information
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label
              htmlFor="name"
              className="text-sm font-medium text-slate-700"
            >
              Room Type Name *
            </Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label
              htmlFor="code"
              className="text-sm font-medium text-slate-700"
            >
              Room Type Code *
            </Label>
            <Input
              id="code"
              value={formData.code}
              onChange={(e) =>
                setFormData({ ...formData, code: e.target.value })
              }
              required
              className="mt-1"
            />
          </div>
        </div>

        <div>
          <Label
            htmlFor="description"
            className="text-sm font-medium text-slate-700"
          >
            Description
          </Label>
          <Textarea
            id="description"
            value={formData.description}
            onChange={(e) =>
              setFormData({ ...formData, description: e.target.value })
            }
            className="mt-1"
            rows={3}
          />
        </div>
      </div>

      {/* Occupancy Details */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Occupancy Details
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label
              htmlFor="base_occupancy"
              className="text-sm font-medium text-slate-700"
            >
              Base Occupancy *
            </Label>
            <Input
              id="base_occupancy"
              type="number"
              min="1"
              value={formData.base_occupancy}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  base_occupancy: parseInt(e.target.value),
                })
              }
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label
              htmlFor="max_occupancy"
              className="text-sm font-medium text-slate-700"
            >
              Max Occupancy *
            </Label>
            <Input
              id="max_occupancy"
              type="number"
              min="1"
              value={formData.max_occupancy}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  max_occupancy: parseInt(e.target.value),
                })
              }
              required
              className="mt-1"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label
              htmlFor="extra_bed_capacity"
              className="text-sm font-medium text-slate-700"
            >
              Extra Bed Capacity
            </Label>
            <Input
              id="extra_bed_capacity"
              type="number"
              min="0"
              value={formData.extra_bed_capacity}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  extra_bed_capacity: parseInt(e.target.value),
                })
              }
              className="mt-1"
            />
          </div>
          <div>
            <Label
              htmlFor="extra_bed_charge"
              className="text-sm font-medium text-slate-700"
            >
              Extra Bed Charge
            </Label>
            <Input
              id="extra_bed_charge"
              type="number"
              min="0"
              step="0.01"
              value={formData.extra_bed_charge}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  extra_bed_charge: parseFloat(e.target.value),
                })
              }
              className="mt-1"
            />
          </div>
        </div>
        <div>
          <Label
            htmlFor="price"
            className="text-sm font-medium text-slate-700"
          >
            Base Price (per night) *
          </Label>
          <Input
            id="price"
            type="number"
            min="0"
            step="0.01"
            value={formData.price}
            onChange={(e) =>
              setFormData({
                ...formData,
                price: parseFloat(e.target.value),
              })
            }
            required
            className="mt-1"
          />
        </div>
      </div>

      {/* Physical Attributes */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Physical Attributes
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label
              htmlFor="bed_type"
              className="text-sm font-medium text-slate-700"
            >
              Bed Type
            </Label>
            <Select
              value={formData.bed_type}
              onValueChange={(value) =>
                setFormData({ ...formData, bed_type: value })
              }
            >
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select bed type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Single">Single</SelectItem>
                <SelectItem value="Twin">Twin</SelectItem>
                <SelectItem value="Double">Double</SelectItem>
                <SelectItem value="Queen">Queen</SelectItem>
                <SelectItem value="King">King</SelectItem>
                <SelectItem value="Super King">Super King</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label
              htmlFor="bed_count"
              className="text-sm font-medium text-slate-700"
            >
              Bed Count
            </Label>
            <Input
              id="bed_count"
              type="number"
              min="1"
              value={formData.bed_count}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  bed_count: parseInt(e.target.value),
                })
              }
              className="mt-1"
            />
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
          <Label
            htmlFor="is_active"
            className="text-sm font-medium text-slate-700"
          >
            Active
          </Label>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex justify-between items-center border-b border-slate-200 pb-2">
          <h3 className="text-lg font-semibold text-slate-900">
            Room Amenities
          </h3>
          <div className="flex items-center space-x-2">
            <Checkbox
              id="select-all-amenities"
              checked={selectedAmenities.length === amenities.length && amenities.length > 0}
              onCheckedChange={handleSelectAllAmenities}
            />
            <Label
              htmlFor="select-all-amenities"
              className="text-sm font-medium text-slate-700"
            >
              Select All
            </Label>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-60 overflow-y-auto border border-slate-200 rounded-lg p-4 bg-slate-50">
          {amenities.map((amenity) => (
            <div key={amenity.id} className="flex items-center space-x-2">
              <Checkbox
                id={`amenity-${amenity.id}`}
                checked={selectedAmenities.includes(amenity.id)}
                onCheckedChange={(checked) => {
                  if (checked) {
                    setSelectedAmenities([...selectedAmenities, amenity.id]);
                  } else {
                    setSelectedAmenities(
                      selectedAmenities.filter((id) => id !== amenity.id)
                    );
                  }
                }}
              />
              <Label
                htmlFor={`amenity-${amenity.id}`}
                className="text-sm font-medium text-slate-700"
              >
                {amenity.name}{" "}
                <span className="text-xs text-slate-500">
                  ({amenity.category})
                </span>
              </Label>
            </div>
          ))}
        </div>
        {selectedAmenities.length > 0 && (
          <p className="text-sm text-slate-600 bg-slate-100 px-3 py-2 rounded-lg">
            {selectedAmenities.length} amenities selected
          </p>
        )}
      </div>

      {/* Image Section */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Room Type Image
        </h3>
        <div className="flex gap-4">
          <div className="flex-1">
            <ImageUploadField
              value={imageUrl}
              onChange={setImageUrl}
              onFileUpload={handleImageUpload}
              uploading={uploading}
              placeholder="Enter image URL or upload image"
            />
          </div>
          {imageUrl && (
            <div className="flex-shrink-0">
              <img
                src={imageUrl}
                alt="Room Type Preview"
                className="w-20 h-20 object-cover rounded-lg border border-slate-200"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = "/placeholder.svg";
                }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end space-x-2 pt-6 border-t border-slate-200">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={loading}
          className="bg-[#81928d] hover:bg-[#6d7d78] text-white"
        >
          {loading ? "Saving..." : roomType?.id ? "Update" : "Create"}
        </Button>
      </div>
    </form>
  );
};

export default RoomTypesForm;
