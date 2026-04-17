import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase, supabaseAdmin } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import {
  User,
  Mail,
  Shield,
  Save,
  Edit,
  Eye,
  EyeOff,
  Loader2,
  Calendar,
  CheckCircle,
  Settings,
} from "lucide-react";

interface UserProfile {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  role_id: string;
  role_name?: string;
  is_active: boolean;
  created_at: string;
  auth_user_id: string | null;
}

interface Role {
  id: string;
  name: string;
}

export const Profile: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [activeTab, setActiveTab] = useState<"profile" | "security">("profile");
  const [showPassword, setShowPassword] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [stats, setStats] = useState({
    profileCompletion: 0,
    lastLogin: null as string | null,
    accountAge: 0,
    isVerified: false,
  });

  useEffect(() => {
    if (user) {
      fetchProfile();
      fetchRoles();
    }
  }, [user]);

  const fetchProfile = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from("users")
        .select(
          `
          id,
          email,
          first_name,
          last_name,
          role_id,
          is_active,
          created_at,
          auth_user_id,
          roles!inner(name)
        `
        )
        .eq("auth_user_id", user.id)
        .single();

      if (error) throw error;

      setProfile({
        ...data,
        role_name: data.roles?.name,
      });

      // Calculate stats
      const completion = calculateProfileCompletion(data);
      const accountAge = calculateAccountAge(data.created_at);

      setStats({
        profileCompletion: completion,
        lastLogin: user?.last_sign_in_at || null,
        accountAge,
        isVerified: data.is_active,
      });
    } catch (error) {
      console.error("Error fetching profile:", error);
      toast({
        title: "Error",
        description: "Failed to load profile",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchRoles = async () => {
    try {
      const { data, error } = await supabase
        .from("roles")
        .select("id, name")
        .eq("is_active", true)
        .order("name");

      if (error) throw error;
      setRoles(data || []);
    } catch (error) {
      console.error("Error fetching roles:", error);
    }
  };

  const handleSave = async () => {
    if (!profile) return;

    setSaving(true);
    try {
      const { error } = await supabase
        .from("users")
        .update({
          first_name: profile.first_name,
          last_name: profile.last_name,
          email: profile.email,
          role_id: profile.role_id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", profile.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Profile updated successfully",
      });

      setIsEditing(false);
      fetchProfile(); // Refresh profile data
    } catch (error: any) {
      console.error("Error updating profile:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to update profile",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      toast({
        title: "Error",
        description: "Please fill in all password fields",
        variant: "destructive",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      toast({
        title: "Error",
        description: "New passwords do not match",
        variant: "destructive",
      });
      return;
    }

    if (newPassword.length < 6) {
      toast({
        title: "Error",
        description: "Password must be at least 6 characters",
        variant: "destructive",
      });
      return;
    }

    if (oldPassword === newPassword) {
      toast({
        title: "Error",
        description: "New password must be different from old password",
        variant: "destructive",
      });
      return;
    }

    if (!profile || !profile.email) {
      toast({
        title: "Error",
        description: "User information not found",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      // First, verify the old password by attempting to sign in
      const { data: signInData, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: profile.email,
          password: oldPassword,
        });

      if (signInError) {
        toast({
          title: "Error",
          description: "Old password is incorrect",
          variant: "destructive",
        });
        setSaving(false);
        return;
      }

      // If old password is correct, update to new password
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      toast({
        title: "Success",
        description: "Password updated successfully",
      });

      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error: any) {
      console.error("Error updating password:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to update password",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    setProfile((prev) => (prev ? { ...prev, ...updates } : null));
  };

  const calculateProfileCompletion = (profile: any) => {
    const fields = ["first_name", "last_name", "email", "role_id"];
    const completed = fields.filter((field) =>
      profile[field]?.toString().trim()
    ).length;
    return Math.round((completed / fields.length) * 100);
  };

  const calculateAccountAge = (createdAt: string) => {
    const created = new Date(createdAt);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - created.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">Profile not found</p>
      </div>
    );
  }

  return (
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
                My <span className="text-[#81928d]">Profile</span>
              </h1>
              <p className="text-slate-300 text-sm sm:text-base">
                Manage your account information and settings
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                <div className="flex items-center gap-2 text-white">
                  <Settings className="w-5 h-5 text-[#81928d]" />
                  <span className="font-semibold">
                    {stats.profileCompletion}%
                  </span>
                  <span className="text-sm text-slate-300">complete</span>
                </div>
              </div>
              <div className="flex gap-2">
                {isEditing ? (
                  <>
                    <Button
                      onClick={() => setIsEditing(false)}
                      disabled={saving}
                      className="bg-gradient-to-r from-slate-600 to-slate-700 hover:from-slate-700 hover:to-slate-800 text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleSave}
                      disabled={saving}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                    >
                      {saving ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4 mr-2" />
                      )}
                      Save Changes
                    </Button>
                  </>
                ) : (
                  <Button
                    onClick={() => setIsEditing(true)}
                    className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                  >
                    <Edit className="h-4 w-4 mr-2" />
                    Edit Profile
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Statistics Cards */}

      {/* Profile Summary */}
      {/* <Card className="bg-white rounded-2xl border border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10">
        <CardContent className="p-6">
          <div className="flex items-center gap-6">
            <div className="p-4 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-2xl w-20 h-20 flex items-center justify-center ring-1 ring-[#81928d]/30">
              <User className="h-10 w-10 text-[#1e2a23]" />
            </div>
            <div className="flex-1">
              <h3 
                className="text-xl font-semibold text-[#1e2a23]"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                {profile.first_name} {profile.last_name}
              </h3>
              <p className="text-slate-600 flex items-center gap-2 mt-1">
                <Mail className="h-4 w-4 text-[#81928d]" />
                {profile.email}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <Badge 
                  className={`${profile.is_active 
                    ? 'bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300 font-semibold' 
                    : 'bg-gradient-to-br from-slate-50 to-slate-100 text-slate-800 ring-1 ring-slate-300 font-semibold'
                  } rounded-lg`}
                >
                  {profile.is_active ? 'Active' : 'Inactive'}
                </Badge>
                <Badge className="bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 text-[#1e2a23] ring-1 ring-[#81928d]/30 rounded-lg font-medium">
                  {profile.role_name}
                </Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card> */}

      {isEditing ? (
        <Tabs defaultValue="profile" className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
            <TabsList className="grid w-full grid-cols-2 bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 rounded-xl p-1">
              <TabsTrigger
                value="profile"
                className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-md transition-all duration-300"
              >
                <User className="w-4 h-4" />
                Personal Info
              </TabsTrigger>
              <TabsTrigger
                value="security"
                className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-md transition-all duration-300"
              >
                <Shield className="w-4 h-4" />
                Security
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="profile">
            <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
              <CardHeader className="bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20">
                <CardTitle className="flex items-center gap-2">
                  <User className="w-5 h-5 text-[#1e2a23]" />
                  Personal Information
                </CardTitle>
                <CardDescription className="text-slate-600">
                  Update your personal details and account preferences
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="space-y-2 p-4 rounded-xl bg-white border border-[#81928d]/10 transition-all duration-300 hover:shadow-md">
                  <Label className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]">
                    Name Information
                    {profile.first_name?.trim() &&
                      profile.last_name?.trim() && (
                        <CheckCircle className="w-4 h-4 text-emerald-500" />
                      )}
                  </Label>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <Label htmlFor="first_name">First Name</Label>
                      <Input
                        id="first_name"
                        value={profile.first_name || ""}
                        onChange={(e) =>
                          updateProfile({ first_name: e.target.value })
                        }
                        placeholder="Enter first name"
                      />
                    </div>
                    <div>
                      <Label htmlFor="last_name">Last Name</Label>
                      <Input
                        id="last_name"
                        value={profile.last_name || ""}
                        onChange={(e) =>
                          updateProfile({ last_name: e.target.value })
                        }
                        placeholder="Enter last name"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2 p-4 rounded-xl bg-gradient-to-r from-slate-50/50 to-slate-50/30 border border-[#81928d]/10 transition-all duration-300 hover:shadow-md">
                  <Label
                    htmlFor="email"
                    className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]"
                  >
                    <Mail className="w-4 h-4 text-[#81928d]" />
                    Email Address
                    {profile.email?.trim() && (
                      <CheckCircle className="w-4 h-4 text-emerald-500" />
                    )}
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    value={profile.email}
                    onChange={(e) => updateProfile({ email: e.target.value })}
                    placeholder="Enter email address"
                  />
                </div>

                <div className="space-y-2 p-4 rounded-xl bg-white border border-[#81928d]/10 transition-all duration-300 hover:shadow-md">
                  <Label
                    htmlFor="role"
                    className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]"
                  >
                    <Shield className="w-4 h-4 text-[#81928d]" />
                    Role
                    {profile.role_id && (
                      <CheckCircle className="w-4 h-4 text-emerald-500" />
                    )}
                  </Label>
                  <Select
                    value={profile.role_id}
                    onValueChange={(value) => updateProfile({ role_id: value })}
                  >
                    <SelectTrigger>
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
                </div>

                <div className="space-y-2 p-4 rounded-xl bg-gradient-to-r from-slate-50/50 to-slate-50/30 border border-[#81928d]/10 transition-all duration-300 hover:shadow-md">
                  <Label className="text-sm font-medium text-[#1e2a23]">
                    Account Status
                  </Label>
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="is_active"
                      checked={profile.is_active}
                      onCheckedChange={(checked) =>
                        updateProfile({ is_active: checked })
                      }
                      className="data-[state=checked]:bg-[#81928d]"
                    />
                    <Label htmlFor="is_active" className="text-slate-600">
                      Active Account
                    </Label>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="security">
            <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
              <CardHeader className="bg-gradient-to-r from-red-500/5 to-red-500/10 border-b border-[#81928d]/20">
                <CardTitle className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-red-700" />
                  Security Settings
                </CardTitle>
                <CardDescription className="text-slate-600">
                  Manage your password and security preferences
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="space-y-4 p-4 rounded-xl bg-white border border-[#81928d]/10 transition-all duration-300 hover:shadow-md">
                  <h4 className="font-medium flex items-center gap-2 text-[#1e2a23]">
                    <Shield className="w-4 h-4 text-[#81928d]" />
                    Change Password
                  </h4>
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="oldPassword">Current Password</Label>
                      <Input
                        id="oldPassword"
                        type={showPassword ? "text" : "password"}
                        value={oldPassword}
                        onChange={(e) => setOldPassword(e.target.value)}
                        placeholder="Enter current password"
                      />
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <Label htmlFor="newPassword">New Password</Label>
                        <div className="relative">
                          <Input
                            id="newPassword"
                            type={showPassword ? "text" : "password"}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Enter new password"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="absolute right-2 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                            onClick={() => setShowPassword(!showPassword)}
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </div>

                      <div>
                        <Label htmlFor="confirmPassword">
                          Confirm New Password
                        </Label>
                        <Input
                          id="confirmPassword"
                          type={showPassword ? "text" : "password"}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Confirm new password"
                        />
                      </div>
                    </div>
                  </div>

                  <Button
                    onClick={handlePasswordChange}
                    disabled={
                      !oldPassword || !newPassword || !confirmPassword || saving
                    }
                    className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : null}
                    Update Password
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      ) : (
        <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
          <CardHeader className="bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20">
            <CardTitle className="flex items-center gap-2">
              <User className="w-5 h-5 text-[#1e2a23]" />
              Personal Information
            </CardTitle>
            <CardDescription className="text-slate-600">
              Your current account information (read-only)
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            <div className="space-y-2 p-4 rounded-xl bg-white border border-[#81928d]/10 transition-all duration-300 hover:shadow-md">
              <Label className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]">
                Name Information
                {profile.first_name?.trim() && profile.last_name?.trim() && (
                  <CheckCircle className="w-4 h-4 text-emerald-500" />
                )}
              </Label>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label htmlFor="first_name">First Name</Label>
                  <Input
                    id="first_name"
                    value={profile.first_name || ""}
                    disabled
                    placeholder="Enter first name"
                  />
                </div>
                <div>
                  <Label htmlFor="last_name">Last Name</Label>
                  <Input
                    id="last_name"
                    value={profile.last_name || ""}
                    disabled
                    placeholder="Enter last name"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 p-4 rounded-xl bg-gradient-to-r from-slate-50/50 to-slate-50/30 border border-[#81928d]/10 transition-all duration-300 hover:shadow-md">
              <Label
                htmlFor="email"
                className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]"
              >
                <Mail className="w-4 h-4 text-[#81928d]" />
                Email Address
                {profile.email?.trim() && (
                  <CheckCircle className="w-4 h-4 text-emerald-500" />
                )}
              </Label>
              <Input
                id="email"
                type="email"
                value={profile.email}
                disabled
                placeholder="Enter email address"
              />
            </div>

            <div className="space-y-2 p-4 rounded-xl bg-white border border-[#81928d]/10 transition-all duration-300 hover:shadow-md">
              <Label
                htmlFor="role"
                className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]"
              >
                <Shield className="w-4 h-4 text-[#81928d]" />
                Role
                {profile.role_id && (
                  <CheckCircle className="w-4 h-4 text-emerald-500" />
                )}
              </Label>
              <Select value={profile.role_id} disabled>
                <SelectTrigger>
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
            </div>

            <div className="space-y-2 p-4 rounded-xl bg-gradient-to-r from-slate-50/50 to-slate-50/30 border border-[#81928d]/10 transition-all duration-300 hover:shadow-md">
              <Label className="text-sm font-medium text-[#1e2a23]">
                Account Status
              </Label>
              <div className="flex items-center space-x-2">
                <Switch
                  id="is_active"
                  checked={profile.is_active}
                  disabled
                  className="data-[state=checked]:bg-[#81928d]"
                />
                <Label htmlFor="is_active" className="text-slate-600">
                  Active Account
                </Label>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Profile;
