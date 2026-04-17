import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { supabase, supabaseAdmin } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Eye, EyeOff } from "lucide-react";

interface User {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  role_id: string;
  is_active: boolean;
}

interface Role {
  id: string;
  name: string;
}

interface UsersFormProps {
  user?: User | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function UsersForm({ user, onClose, onSuccess }: UsersFormProps) {
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [roles, setRoles] = useState<Role[]>([]);
  const { toast } = useToast();

  const [formData, setFormData] = useState({
    email: "",
    first_name: "",
    last_name: "",
    role_id: "",
    password: "",
    is_active: true,
  });

  const [errors, setErrors] = useState({
    email: "",
    first_name: "",
    password: "",
    role_id: "",
  });

  useEffect(() => {
    fetchRoles();
  }, []);

  useEffect(() => {
    if (user) {
      setFormData({
        email: user.email,
        first_name: user.first_name || "",
        last_name: user.last_name || "",
        role_id: user.role_id,
        password: "",
        is_active: user.is_active,
      });
    }
  }, [user, roles]);

  const fetchRoles = async () => {
    try {
      const { data, error } = await supabase
        .from("roles")
        .select("id, name, description")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name");

      if (error) throw error;
      setRoles(data || []);

      // Set default role to Guest if no user is being edited
      if (!user && data && data.length > 0) {
        const guestRole = data.find(role => role.name.toLowerCase() === 'guest');
        if (guestRole) {
          setFormData(prev => ({ ...prev, role_id: guestRole.id }));
        }
      }
    } catch (error) {
      console.error("Error fetching roles:", error);
    }
  };

  const validateEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validatePassword = (password: string) => {
    if (!password && !user) return "Password is required";
    if (password && password.length < 6) return "Password must be at least 6 characters";
    return "";
  };

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));

    // Clear errors when user starts typing
    if (field in errors) {
      setErrors(prev => ({ ...prev, [field]: "" }));
    }
  };

  const generatePassword = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData(prev => ({ ...prev, password }));
    setErrors(prev => ({ ...prev, password: "" }));
  };

  const validateForm = () => {
    const newErrors = {
      email: "",
      first_name: "",
      password: "",
      role_id: "",
    };

    if (!formData.email) {
      newErrors.email = "Email is required";
    } else if (!validateEmail(formData.email)) {
      newErrors.email = "Please enter a valid email";
    }

    if (!formData.first_name) {
      newErrors.first_name = "First name is required";
    }

    if (!formData.role_id) {
      newErrors.role_id = "Role is required";
    }

    newErrors.password = validatePassword(formData.password);

    setErrors(newErrors);
    return !Object.values(newErrors).some(error => error !== "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      toast({
        title: "Validation Error",
        description: "Please fix the errors in the form",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    try {
      if (user) {
        // Update existing user
        const { error } = await supabase
          .from("users")
          .update({
            email: formData.email,
            first_name: formData.first_name,
            last_name: formData.last_name,
            role_id: formData.role_id,
            is_active: formData.is_active,
            updated_at: new Date().toISOString(),
          })
          .eq("id", user.id);

        if (error) throw error;

        // Update password if provided
        if (formData.password) {
          // For existing users, we need to get their auth_user_id first
          const { data: userData } = await supabase
            .from("users")
            .select("auth_user_id")
            .eq("id", user.id)
            .single();

          if (userData?.auth_user_id) {
            const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(
              userData.auth_user_id,
              { password: formData.password }
            );
            if (passwordError) throw passwordError;
          }
        }

        toast({
          title: "Success",
          description: "User updated successfully",
        });
      } else {
        // Create new user in auth
        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
          email: formData.email,
          password: formData.password,
          email_confirm: true,
          user_metadata: {
            first_name: formData.first_name,
            last_name: formData.last_name,
          }
        });

        if (authError) throw authError;
        if (!authData.user) throw new Error("Failed to create user");

        // Directly insert user record (don't rely on trigger)
        const { error: userError } = await supabase
          .from("users")
          .insert({
            auth_user_id: authData.user.id,
            email: formData.email,
            first_name: formData.first_name,
            last_name: formData.last_name,
            role_id: formData.role_id,
            is_active: formData.is_active,
          });

        if (userError) {
          // If insert fails, try update (in case trigger created the record)
          const { error: updateError } = await supabase
            .from("users")
            .update({
              first_name: formData.first_name,
              last_name: formData.last_name,
              role_id: formData.role_id,
              is_active: formData.is_active,
            })
            .eq("auth_user_id", authData.user.id);

          if (updateError) throw updateError;
        }

        toast({
          title: "Success",
          description: "User created successfully",
        });
      }

      onSuccess();
    } catch (error: any) {
      console.error("Error saving user:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to save user",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* User Information */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-lg sm:text-xl">User Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="first_name">
                First Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="first_name"
                value={formData.first_name}
                onChange={(e) => handleInputChange("first_name", e.target.value)}
                className={errors.first_name ? "border-red-500" : ""}
                placeholder="Enter first name"
              />
              {errors.first_name && (
                <p className="text-red-500 text-sm mt-1">{errors.first_name}</p>
              )}
            </div>

            <div>
              <Label htmlFor="last_name">Last Name</Label>
              <Input
                id="last_name"
                value={formData.last_name}
                onChange={(e) => handleInputChange("last_name", e.target.value)}
                placeholder="Enter last name"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="email">
              Email <span className="text-red-500">*</span>
            </Label>
            <Input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              className={errors.email ? "border-red-500" : ""}
              placeholder="Enter email address"
            />
            {errors.email && (
              <p className="text-red-500 text-sm mt-1">{errors.email}</p>
            )}
          </div>

          <div>
            <Label htmlFor="role_id">
              Role <span className="text-red-500">*</span>
            </Label>
            <Select value={formData.role_id} onValueChange={(value) => handleInputChange("role_id", value)}>
              <SelectTrigger className={errors.role_id ? "border-red-500" : ""}>
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                {roles.map((role) => (
                  <SelectItem key={role.id} value={role.id}>
                    {role.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.role_id && (
              <p className="text-red-500 text-sm mt-1">{errors.role_id}</p>
            )}
          </div>

          <div>
            <Label htmlFor="password">
              Password {!user && <span className="text-red-500">*</span>}
            </Label>
            {user && (
              <p className="text-sm text-gray-500 mb-2">Leave empty to keep current password</p>
            )}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={(e) => handleInputChange("password", e.target.value)}
                  className={errors.password ? "border-red-500" : ""}
                  placeholder={user ? "Enter new password (optional)" : "Enter password"}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-2 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
              <Button type="button" variant="outline" onClick={generatePassword}>
                Generate
              </Button>
            </div>
            {errors.password && (
              <p className="text-red-500 text-sm mt-1">{errors.password}</p>
            )}
          </div>

          <div className="flex items-center space-x-2">
            <Switch
              id="is_active"
              checked={formData.is_active}
              onCheckedChange={(checked) => handleInputChange("is_active", checked)}
            />
            <Label htmlFor="is_active">Active</Label>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end space-x-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? "Saving..." : user ? "Update" : "Create"}
        </Button>
      </div>
    </form>
  );
}