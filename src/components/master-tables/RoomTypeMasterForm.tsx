import React, { useState, useEffect } from "react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface RoomTypeMaster {
    id?: string;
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

interface Amenity {
    id: string;
    name: string;
    category: string;
    is_active: boolean;
}

interface RoomTypeMasterFormProps {
    roomTypeMaster?: RoomTypeMaster | null;
    onClose: () => void;
    onSuccess: () => void;
}

const RoomTypeMasterForm: React.FC<RoomTypeMasterFormProps> = ({
    roomTypeMaster,
    onClose,
    onSuccess,
}) => {
    const [formData, setFormData] = useState<RoomTypeMaster>({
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
        master_property_id: null,
    });
    const [amenities, setAmenities] = useState<Amenity[]>([]);
    const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
    const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    useEffect(() => {
        fetchAmenities();
        fetchMasterGroups();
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

    useEffect(() => {
        if (roomTypeMaster) {
            setFormData({
                name: roomTypeMaster.name || "",
                code: roomTypeMaster.code || "",
                description: roomTypeMaster.description || "",
                base_occupancy: roomTypeMaster.base_occupancy || 1,
                max_occupancy: roomTypeMaster.max_occupancy || 2,
                extra_bed_capacity: roomTypeMaster.extra_bed_capacity || 0,
                extra_bed_charge: roomTypeMaster.extra_bed_charge || 0,
                bed_type: roomTypeMaster.bed_type || "",
                bed_count: roomTypeMaster.bed_count || 1,
                price: roomTypeMaster.price || 0,
                is_active: roomTypeMaster.is_active ?? true,
                id: roomTypeMaster.id,
                master_property_id: roomTypeMaster.master_property_id || null,
            });
            if (roomTypeMaster.id) {
                fetchRoomTypeMasterAmenities(roomTypeMaster.id);
            }
        } else {
            setFormData({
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
                master_property_id: null,
            });
            setSelectedAmenities([]);
        }
    }, [roomTypeMaster?.id]);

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

    const fetchRoomTypeMasterAmenities = async (roomTypeMasterId: string) => {
        try {
            const { data, error } = await supabase
                .from("room_type_master_amenities")
                .select("amenity_id")
                .eq("room_type_master_id", roomTypeMasterId);

            if (error) throw error;
            setSelectedAmenities(data?.map((item) => item.amenity_id) || []);
        } catch (error) {
            console.error("Error fetching room type master amenities:", error);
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
                ...formData,
                created_by: user?.id,
                updated_by: user?.id,
            };

            let roomTypeMasterId = roomTypeMaster?.id;

            if (roomTypeMaster?.id) {
                const { error } = await supabase
                    .from("room_type_master")
                    .update(submitData)
                    .eq("id", roomTypeMaster.id);
                if (error) throw error;
            } else {
                const { data, error } = await supabase
                    .from("room_type_master")
                    .insert([submitData])
                    .select("id")
                    .single();
                if (error) throw error;
                roomTypeMasterId = data.id;
            }

            // Handle amenities
            if (roomTypeMasterId && selectedAmenities.length > 0) {
                // Delete existing amenities
                await supabase
                    .from("room_type_master_amenities")
                    .delete()
                    .eq("room_type_master_id", roomTypeMasterId);

                // Insert new amenities
                const amenityInserts = selectedAmenities.map((amenityId) => ({
                    room_type_master_id: roomTypeMasterId,
                    amenity_id: amenityId,
                }));

                await supabase.from("room_type_master_amenities").insert(amenityInserts);
            }

            toast({
                title: "Success",
                description: `Room type master ${roomTypeMaster?.id ? "updated" : "created"
                    } successfully`,
            });
            onSuccess();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to save room type master",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic Information */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
                    Basic Information
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <Label htmlFor="master_property_id" className="text-sm font-medium text-slate-700">
                            Master Group
                        </Label>
                        <Select
                            value={formData.master_property_id || "none"}
                            onValueChange={(value) => setFormData({ ...formData, master_property_id: value === "none" ? null : value })}
                        >
                            <SelectTrigger className="mt-1">
                                <SelectValue placeholder="Select master group" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">No Master Group</SelectItem>
                                {masterGroups.map((group) => (
                                    <SelectItem key={group.id} value={group.id}>
                                        {group.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <Label htmlFor="name" className="text-sm font-medium text-slate-700">
                            Room Type Name *
                        </Label>
                        <Input
                            id="name"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            required
                            className="mt-1"
                        />
                    </div>
                    <div>
                        <Label htmlFor="code" className="text-sm font-medium text-slate-700">
                            Room Type Code *
                        </Label>
                        <Input
                            id="code"
                            value={formData.code}
                            onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                            required
                            className="mt-1"
                        />
                    </div>
                </div>

                <div>
                    <Label htmlFor="description" className="text-sm font-medium text-slate-700">
                        Description
                    </Label>
                    <Textarea
                        id="description"
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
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
                        <Label htmlFor="base_occupancy" className="text-sm font-medium text-slate-700">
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
                                    base_occupancy: parseInt(e.target.value) || 1,
                                })
                            }
                            required
                            className="mt-1"
                        />
                    </div>
                    <div>
                        <Label htmlFor="max_occupancy" className="text-sm font-medium text-slate-700">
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
                                    max_occupancy: parseInt(e.target.value) || 1,
                                })
                            }
                            required
                            className="mt-1"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <Label htmlFor="extra_bed_capacity" className="text-sm font-medium text-slate-700">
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
                                    extra_bed_capacity: parseInt(e.target.value) || 0,
                                })
                            }
                            className="mt-1"
                        />
                    </div>
                    <div>
                        <Label htmlFor="extra_bed_charge" className="text-sm font-medium text-slate-700">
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
                                    extra_bed_charge: parseFloat(e.target.value) || 0,
                                })
                            }
                            className="mt-1"
                        />
                    </div>
                </div>

                <div>
                    <Label htmlFor="price" className="text-sm font-medium text-slate-700">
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
                                price: parseFloat(e.target.value) || 0,
                            })
                        }
                        required
                        className="mt-1"
                        placeholder="Enter base price per night"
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
                        <Label htmlFor="bed_type" className="text-sm font-medium text-slate-700">
                            Bed Type
                        </Label>
                        <Select
                            value={formData.bed_type}
                            onValueChange={(value) => setFormData({ ...formData, bed_type: value })}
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
                        <Label htmlFor="bed_count" className="text-sm font-medium text-slate-700">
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
                                    bed_count: parseInt(e.target.value) || 1,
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
                        onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                    />
                    <Label htmlFor="is_active" className="text-sm font-medium text-slate-700">
                        Active
                    </Label>
                </div>
            </div>

            {/* Amenities Section */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2 flex-1">
                        Base Amenities
                    </h3>
                    <div className="flex items-center space-x-2 ml-4">
                        <Checkbox
                            id="select-all-amenities"
                            checked={selectedAmenities.length === amenities.length && amenities.length > 0}
                            onCheckedChange={(checked) => {
                                if (checked) {
                                    setSelectedAmenities(amenities.map(amenity => amenity.id));
                                } else {
                                    setSelectedAmenities([]);
                                }
                            }}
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

            <div className="flex justify-end space-x-2 pt-6 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={onClose}>
                    Cancel
                </Button>
                <Button
                    type="submit"
                    disabled={loading}
                    className="bg-[#81928d] hover:bg-[#6d7d78] text-white"
                >
                    {loading ? "Saving..." : roomTypeMaster?.id ? "Update" : "Create"}
                </Button>
            </div>
        </form>
    );
};

export default RoomTypeMasterForm;
