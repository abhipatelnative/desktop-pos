import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface Permission {
  id?: string;
  name: string;
  module: string;
  can_view: boolean;
  can_add: boolean;
  can_edit: boolean;
  can_delete: boolean;
  description?: string;
  is_active: boolean;
}

interface PermissionsFormProps {
  permission?: Permission | null;
  onClose: () => void;
  onSuccess: () => void;
}

const PermissionsForm: React.FC<PermissionsFormProps> = ({ permission, onClose, onSuccess }) => {
  const [formData, setFormData] = useState<Permission>({
    name: "",
    module: "",
    can_view: false,
    can_add: false,
    can_edit: false,
    can_delete: false,
    description: "",
    is_active: true,
  });
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (permission) {
      setFormData(permission);
    }
  }, [permission]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();

      const submitData = {
        name: formData.name.trim(),
        module: formData.module.trim(),
        can_view: formData.can_view,
        can_add: formData.can_add,
        can_edit: formData.can_edit,
        can_delete: formData.can_delete,
        description: formData.description?.trim() || null,
        is_active: formData.is_active,
        ...(user?.id && { updated_by: user.id }),
        ...(!permission?.id && user?.id && { created_by: user.id }),
      };

      if (permission?.id) {
        const { error } = await supabase
          .from("permissions")
          .update(submitData)
          .eq("id", permission.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("permissions").insert([submitData]);
        if (error) throw error;
      }

      toast({
        title: "Success",
        description: `Permission ${permission?.id ? "updated" : "created"} successfully`,
      });
      onSuccess();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to save permission",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <Card className="w-full max-w-lg max-h-[95vh] sm:max-h-[90vh] overflow-hidden flex flex-col">
        <CardHeader className="p-4 sm:p-6 border-b flex-shrink-0">
          <div className="flex justify-between items-center">
            <CardTitle className="text-lg sm:text-xl truncate pr-4">
              {permission?.id ? "Edit Permission" : "Add New Permission"}
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={onClose} className="flex-shrink-0">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto p-4 sm:p-6">
          <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-sm font-medium">
                  Permission Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter permission name"
                  className="w-full"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="module" className="text-sm font-medium">
                  Module <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="module"
                  value={formData.module}
                  onChange={(e) => setFormData({ ...formData, module: e.target.value })}
                  placeholder="Enter module name"
                  className="w-full"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description" className="text-sm font-medium">Description</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Enter permission description (optional)"
                rows={3}
                className="w-full resize-none"
              />
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-medium">Permission Actions</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center space-x-3 p-3 border rounded-lg">
                  <Switch
                    id="can_view"
                    checked={formData.can_view}
                    onCheckedChange={(checked) => setFormData({ ...formData, can_view: checked })}
                  />
                  <Label htmlFor="can_view" className="text-sm font-medium cursor-pointer flex-1">
                    Can View
                  </Label>
                </div>
                <div className="flex items-center space-x-3 p-3 border rounded-lg">
                  <Switch
                    id="can_add"
                    checked={formData.can_add}
                    onCheckedChange={(checked) => setFormData({ ...formData, can_add: checked })}
                  />
                  <Label htmlFor="can_add" className="text-sm font-medium cursor-pointer flex-1">
                    Can Add
                  </Label>
                </div>
                <div className="flex items-center space-x-3 p-3 border rounded-lg">
                  <Switch
                    id="can_edit"
                    checked={formData.can_edit}
                    onCheckedChange={(checked) => setFormData({ ...formData, can_edit: checked })}
                  />
                  <Label htmlFor="can_edit" className="text-sm font-medium cursor-pointer flex-1">
                    Can Edit
                  </Label>
                </div>
                <div className="flex items-center space-x-3 p-3 border rounded-lg">
                  <Switch
                    id="can_delete"
                    checked={formData.can_delete}
                    onCheckedChange={(checked) => setFormData({ ...formData, can_delete: checked })}
                  />
                  <Label htmlFor="can_delete" className="text-sm font-medium cursor-pointer flex-1">
                    Can Delete
                  </Label>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-3 p-3 border rounded-lg">
              <Switch
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
              />
              <Label htmlFor="is_active" className="text-sm font-medium cursor-pointer flex-1">
                Active Status
              </Label>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-2 sm:gap-3 pt-4">
              <Button 
                type="button" 
                variant="outline" 
                onClick={onClose}
                className="w-full sm:w-auto order-2 sm:order-1"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={loading}
                className="w-full sm:w-auto order-1 sm:order-2"
              >
                {loading ? "Saving..." : permission?.id ? "Update" : "Create"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default PermissionsForm;