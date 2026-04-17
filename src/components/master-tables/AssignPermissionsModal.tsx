import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface Role {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
}

interface Permission {
  id: string;
  name: string;
  module: string;
  can_view: boolean;
  can_add: boolean;
  can_edit: boolean;
  can_delete: boolean;
  description?: string;
  is_active: boolean;
}

interface AssignPermissionsModalProps {
  role: Role;
  onClose: () => void;
  onSuccess: () => void;
}

const AssignPermissionsModal: React.FC<AssignPermissionsModalProps> = ({
  role,
  onClose,
  onSuccess,
}) => {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [assignedPermissions, setAssignedPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchPermissions();
    fetchAssignedPermissions();
  }, [role.id]);

  const fetchPermissions = async () => {
    try {
      const { data, error } = await supabase
        .from("permissions")
        .select("*")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("module")
        .order("name");

      if (error) throw error;
      setPermissions(data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch permissions",
        variant: "destructive",
      });
    }
  };

  const fetchAssignedPermissions = async () => {
    try {
      const { data, error } = await supabase
        .from("role_permissions")
        .select("permission_id")
        .eq("role_id", role.id)
        .eq("is_active", true)
        .eq("is_deleted", false);

      if (error) throw error;
      setAssignedPermissions(data?.map(rp => rp.permission_id) || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch assigned permissions",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePermissionToggle = (permissionId: string) => {
    setAssignedPermissions(prev => 
      prev.includes(permissionId)
        ? prev.filter(id => id !== permissionId)
        : [...prev, permissionId]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Delete all existing role permissions
      await supabase
        .from("role_permissions")
        .delete()
        .eq("role_id", role.id);

      // Insert new selected permissions
      if (assignedPermissions.length > 0) {
        const rolePermissions = assignedPermissions.map(permissionId => ({
          role_id: role.id,
          permission_id: permissionId,
          is_active: true,
          is_deleted: false
        }));

        const { error } = await supabase
          .from("role_permissions")
          .insert(rolePermissions);

        if (error) throw error;
      }

      onSuccess();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to assign permissions",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const groupedPermissions = permissions.reduce((acc, permission) => {
    if (!acc[permission.module]) {
      acc[permission.module] = [];
    }
    acc[permission.module].push(permission);
    return acc;
  }, {} as Record<string, Permission[]>);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <Card className="w-full max-w-4xl max-h-[95vh] sm:max-h-[90vh] overflow-hidden flex flex-col">
        <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-6 border-b flex-shrink-0">
          <CardTitle className="text-lg sm:text-xl truncate pr-4">
            Assign Permissions to <span className="font-bold">{role.name}</span>
          </CardTitle>
          <Button variant="ghost" size="sm" onClick={onClose} className="flex-shrink-0">
            <X className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#81928d] mx-auto mb-4"></div>
              <p className="text-slate-600">Loading permissions...</p>
            </div>
          ) : (
            <div className="space-y-4 sm:space-y-6">
              {Object.entries(groupedPermissions).map(([module, modulePermissions]) => (
                <div key={module} className="space-y-3">
                  <h3 className="text-base sm:text-lg font-semibold capitalize bg-slate-50 p-2 sm:p-3 rounded-lg">
                    {module} Module
                  </h3>
                  <div className="grid gap-2 sm:gap-3">
                    {modulePermissions.map((permission) => (
                      <div
                        key={permission.id}
                        className="flex items-start space-x-3 p-3 sm:p-4 border rounded-lg hover:bg-slate-50 transition-colors"
                      >
                        <Checkbox
                          checked={assignedPermissions.includes(permission.id)}
                          onCheckedChange={() => handlePermissionToggle(permission.id)}
                          className="mt-1 flex-shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <span className="font-medium text-sm sm:text-base truncate">{permission.name}</span>
                            <Badge variant="outline" className="w-fit text-xs">{permission.module}</Badge>
                          </div>
                          {permission.description && (
                            <p className="text-xs sm:text-sm text-muted-foreground mt-1 line-clamp-2">
                              {permission.description}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1 mt-2">
                            {permission.can_view && <Badge variant="secondary" className="text-xs">View</Badge>}
                            {permission.can_add && <Badge variant="secondary" className="text-xs">Add</Badge>}
                            {permission.can_edit && <Badge variant="secondary" className="text-xs">Edit</Badge>}
                            {permission.can_delete && <Badge variant="secondary" className="text-xs">Delete</Badge>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
        <div className="p-4 sm:p-6 border-t flex flex-col sm:flex-row justify-end gap-2 sm:gap-3 flex-shrink-0">
          <Button 
            variant="outline" 
            onClick={onClose}
            className="w-full sm:w-auto order-2 sm:order-1"
          >
            Cancel
          </Button>
          <Button 
            onClick={handleSave} 
            disabled={saving}
            className="w-full sm:w-auto order-1 sm:order-2"
          >
            {saving ? "Saving..." : "Save Permissions"}
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default AssignPermissionsModal;