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
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface Amenity {
  id?: string;
  name: string;
  category: string;
  sub_category?: string;
  description?: string;
  is_chargeable: boolean;
  charge_amount: number;
  charge_type?: string;
  is_active: boolean;
}

interface Property {
  id: string;
  name: string;
}

interface AmenitiesFormProps {
  amenity?: Amenity | null;
  onClose: () => void;
  onSuccess: () => void;
}

const AmenitiesForm: React.FC<AmenitiesFormProps> = ({
  amenity,
  onClose,
  onSuccess,
}) => {
  const [formData, setFormData] = useState<Amenity>({
    name: "",
    category: "ROOM",
    sub_category: "",
    description: "",
    is_chargeable: false,
    charge_amount: 0,
    charge_type: "PER_NIGHT",
    is_active: true,
  });
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchProperties();
    if (amenity) {
      setFormData(amenity);
    }
  }, [amenity]);

  const fetchProperties = async () => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select("id, name")
        .eq("is_active", true)
        .eq("is_deleted", false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const submitData = {
        ...formData,
      };

      if (amenity?.id) {
        const { error } = await supabase
          .from("amenities_admin")
          .update(submitData)
          .eq("id", amenity.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("amenities_admin")
          .insert([submitData]);
        if (error) throw error;
      }

      toast({
        title: "Success",
        description: `Amenity ${
          amenity?.id ? "updated" : "created"
        } successfully`,
      });
      onSuccess();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to save amenity",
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

        <div>
          <Label htmlFor="name" className="text-sm font-medium text-slate-700">
            Amenity Name *
          </Label>
          <Input
            id="name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            className="mt-1"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label
              htmlFor="category"
              className="text-sm font-medium text-slate-700"
            >
              Category *
            </Label>
            <Select
              value={formData.category}
              onValueChange={(value) =>
                setFormData({ ...formData, category: value })
              }
            >
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ROOM">Room</SelectItem>
                <SelectItem value="BATHROOM">Bathroom</SelectItem>
                <SelectItem value="TECHNOLOGY">Technology</SelectItem>
                <SelectItem value="FACILITY">Facility</SelectItem>
                <SelectItem value="SERVICE">Service</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label
              htmlFor="sub_category"
              className="text-sm font-medium text-slate-700"
            >
              Sub Category
            </Label>
            <Input
              id="sub_category"
              value={formData.sub_category}
              onChange={(e) =>
                setFormData({ ...formData, sub_category: e.target.value })
              }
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

      {/* Pricing Information */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Pricing & Status
        </h3>

        <div className="flex items-center space-x-2">
          <Switch
            id="is_chargeable"
            checked={formData.is_chargeable}
            onCheckedChange={(checked) =>
              setFormData({ ...formData, is_chargeable: checked })
            }
          />
          <Label
            htmlFor="is_chargeable"
            className="text-sm font-medium text-slate-700"
          >
            Chargeable Amenity
          </Label>
        </div>

        {formData.is_chargeable && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-amber-50 rounded-lg border border-amber-200">
            <div>
              <Label
                htmlFor="charge_amount"
                className="text-sm font-medium text-slate-700"
              >
                Charge Amount
              </Label>
              <Input
                id="charge_amount"
                type="number"
                min="0"
                step="0.01"
                value={formData.charge_amount}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    charge_amount: parseFloat(e.target.value),
                  })
                }
                className="mt-1"
              />
            </div>
            <div>
              <Label
                htmlFor="charge_type"
                className="text-sm font-medium text-slate-700"
              >
                Charge Type
              </Label>
              <Select
                value={formData.charge_type}
                onValueChange={(value) =>
                  setFormData({ ...formData, charge_type: value })
                }
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PER_NIGHT">Per Night</SelectItem>
                  <SelectItem value="ONE_TIME">One Time</SelectItem>
                  <SelectItem value="PER_PERSON">Per Person</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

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

      <div className="flex justify-end space-x-2 pt-6 border-t border-slate-200">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={loading}
          className="bg-[#81928d] hover:bg-[#6d7d78] text-white"
        >
          {loading ? "Saving..." : amenity?.id ? "Update" : "Create"}
        </Button>
      </div>
    </form>
  );
};

export default AmenitiesForm;
