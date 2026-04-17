import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Building2,
  Mail,
  Save,
  Upload,
  Eye,
  EyeOff,
  Image,
  Settings,
  Shield,
  CheckCircle,
  AlertCircle,
  Cog,
  CreditCard,
} from "lucide-react";
import { toast } from "sonner";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateToIndian } from "@/utils/dateFormat";

interface CompanyConfig {
  id: string;
  setting_category: string;
  setting_key: string;
  setting_value: string;
  setting_type: string;
  is_encrypted: boolean;
  display_order: number;
  description: string;
}

interface TaxSlab {
  min: number;
  max: number | null; // null means infinity
  tax_percentage: number;
}

const CompanySettings = () => {
  const [companyDetails, setCompanyDetails] = useState<CompanyConfig[]>([]);
  const [smtpSettings, setSmtpSettings] = useState<CompanyConfig[]>([]);
  const [moduleSettings, setModuleSettings] = useState<CompanyConfig[]>([]);
  const [bankDetails, setBankDetails] = useState<CompanyConfig[]>([]);
  const [roomTaxSlabs, setRoomTaxSlabs] = useState<TaxSlab[]>([]);
  const [propertyTaxSlabs, setPropertyTaxSlabs] = useState<TaxSlab[]>([]);
  const [taxSettingRowIds, setTaxSettingRowIds] = useState<{
    room?: string;
    property?: string;
  }>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showPasswords, setShowPasswords] = useState<{
    [key: string]: boolean;
  }>({});
  const [stats, setStats] = useState({
    companyFields: 0,
    smtpFields: 0,
    moduleFields: 0,
    configuredFields: 0,
    lastUpdated: null as string | null,
  });
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  useEffect(() => {
    fetchSettings();
    fetchStats();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from("company_configuration")
        .select("*")
        .eq("is_active", true)
        .order("setting_category, display_order");

      if (error) throw error;

      const company =
        data?.filter((item) => item.setting_category === "company_details") ||
        [];
      const smtp =
        data?.filter((item) => item.setting_category === "smtp_settings") || [];
      const modules =
        data?.filter((item) => item.setting_category === "system_settings") ||
        [];
      const bank =
        data?.filter((item) => item.setting_category === "bank_details") || [];
      const tax =
        data?.filter((item) => item.setting_category === "tax_settings") || [];

      setCompanyDetails(company);
      setSmtpSettings(smtp);
      setModuleSettings(modules);
      setBankDetails(bank);

      // Extract tax settings (JSON stored in setting_value)
      const roomRow = tax.find((t) => t.setting_key === "room_tax_slabs");
      const propertyRow = tax.find(
        (t) => t.setting_key === "property_tax_slabs"
      );
      setTaxSettingRowIds({
        room: roomRow?.id,
        property: propertyRow?.id,
      });
      try {
        setRoomTaxSlabs(
          roomRow?.setting_value
            ? (JSON.parse(roomRow.setting_value) as TaxSlab[])
            : []
        );
      } catch {
        setRoomTaxSlabs([]);
      }
      try {
        setPropertyTaxSlabs(
          propertyRow?.setting_value
            ? (JSON.parse(propertyRow.setting_value) as TaxSlab[])
            : []
        );
      } catch {
        setPropertyTaxSlabs([]);
      }
      updateStats(company, smtp, modules);
    } catch (error) {
      console.error("Error fetching settings:", error);
      toast.error("Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const { data, error } = await supabase
        .from("company_configuration")
        .select("updated_at")
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1);

      if (error) throw error;

      setStats((prev) => ({
        ...prev,
        lastUpdated: data?.[0]?.updated_at || null,
      }));
    } catch (error) {
      console.error("Error fetching stats:", error);
    }
  };

  const updateStats = (
    company: CompanyConfig[],
    smtp: CompanyConfig[],
    modules: CompanyConfig[]
  ) => {
    const companyConfigured = company.filter((item) =>
      item.setting_value?.trim()
    ).length;
    const smtpConfigured = smtp.filter((item) =>
      item.setting_value?.trim()
    ).length;
    const moduleConfigured = modules.filter((item) =>
      item.setting_value?.trim()
    ).length;

    setStats((prev) => ({
      ...prev,
      companyFields: company.length,
      smtpFields: smtp.length,
      moduleFields: modules.length,
      configuredFields: companyConfigured + smtpConfigured + moduleConfigured,
    }));
  };

  const updateSetting = (category: string, key: string, value: string) => {
    if (category === "company_details") {
      setCompanyDetails((prev) =>
        prev.map((item) =>
          item.setting_key === key ? { ...item, setting_value: value } : item
        )
      );
    } else if (category === "smtp_settings") {
      setSmtpSettings((prev) =>
        prev.map((item) =>
          item.setting_key === key ? { ...item, setting_value: value } : item
        )
      );
    } else if (category === "system_settings") {
      setModuleSettings((prev) =>
        prev.map((item) =>
          item.setting_key === key ? { ...item, setting_value: value } : item
        )
      );
    } else if (category === "bank_details") {
      setBankDetails((prev) =>
        prev.map((item) =>
          item.setting_key === key ? { ...item, setting_value: value } : item
        )
      );
    }
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      const allSettings = [
        ...companyDetails,
        ...smtpSettings,
        ...moduleSettings,
        ...bankDetails,
      ];

      for (const setting of allSettings) {
        const { error } = await supabase
          .from("company_configuration")
          .update({
            setting_value: setting.setting_value,
            updated_at: new Date().toISOString(),
          })
          .eq("id", setting.id);

        if (error) throw error;
      }

      toast.success("Settings saved successfully");
      fetchStats();
    } catch (error) {
      console.error("Error saving settings:", error);
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const saveTaxSettings = async () => {
    setSaving(true);
    try {
      const updates: Array<{
        id?: string;
        key: string;
        value: TaxSlab[];
      }> = [
        {
          id: taxSettingRowIds.room,
          key: "room_tax_slabs",
          value: roomTaxSlabs,
        },
        {
          id: taxSettingRowIds.property,
          key: "property_tax_slabs",
          value: propertyTaxSlabs,
        },
      ];

      for (const u of updates) {
        const payload = {
          setting_category: "tax_settings",
          setting_key: u.key,
          setting_value: JSON.stringify(u.value),
          setting_type: "json",
          is_encrypted: false,
          is_active: true,
          display_order: 0,
          description:
            u.key === "room_tax_slabs"
              ? "Room booking tax slabs (min, max, tax%)"
              : "Property booking tax slabs (min, max, tax%)",
          updated_at: new Date().toISOString(),
        };

        if (u.id) {
          // Guard by both id and key to avoid accidental cross-updates
          const { error } = await supabase
            .from("company_configuration")
            .update(payload)
            .eq("id", u.id)
            .eq("setting_key", u.key)
            .eq("setting_category", "tax_settings");
          if (error) throw error;
        } else {
          // Upsert to ensure correct row by composite key
          const { error } = await supabase
            .from("company_configuration")
            .upsert(payload, {
              onConflict: "setting_category,setting_key",
              ignoreDuplicates: false,
            });
          if (error) throw error;
        }
      }

      toast.success("Tax settings saved successfully");
      // re-fetch to get ids if newly inserted
      fetchSettings();
    } catch (error) {
      console.error("Error saving tax settings:", error);
      toast.error("Failed to save tax settings");
    } finally {
      setSaving(false);
    }
  };

  const togglePasswordVisibility = (key: string) => {
    setShowPasswords((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const uploadImage = async (file: File): Promise<string> => {
    const fileExt = file.name.split(".").pop();
    const fileName = `company-logo-${Date.now()}.${fileExt}`;
    const filePath = `company/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("images")
      .upload(filePath, file);

    if (uploadError) {
      throw uploadError;
    }

    const { data } = supabase.storage.from("images").getPublicUrl(filePath);

    return data.publicUrl;
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be less than 5MB");
      return;
    }

    setUploading(true);
    try {
      const imageUrl = await uploadImage(file);
      updateSetting("company_details", "company_logo", imageUrl);
      toast.success("Logo uploaded successfully");
    } catch (error) {
      console.error("Error uploading image:", error);
      toast.error("Failed to upload logo");
    } finally {
      setUploading(false);
    }
  };

  const validateGST = (gst: string): boolean => {
    const gstRegex =
      /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    return gstRegex.test(gst);
  };

  const formatGST = (value: string): string => {
    return value
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, "")
      .slice(0, 15);
  };

  const validateIFSC = (ifsc: string): boolean => {
    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    return ifscRegex.test(ifsc);
  };

  const formatIFSC = (value: string): string => {
    return value
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, "")
      .slice(0, 11);
  };

  const renderField = (setting: CompanyConfig) => {
    const {
      setting_key,
      setting_value,
      setting_type,
      description,
      is_encrypted,
    } = setting;

    switch (setting_type) {
      case "textarea":
        return (
          <Textarea
            value={setting_value || ""}
            onChange={(e) =>
              updateSetting(
                setting.setting_category,
                setting_key,
                e.target.value
              )
            }
            placeholder={description}
            rows={3}
          />
        );

      case "password":
        return (
          <div className="relative">
            <Input
              type={showPasswords[setting_key] ? "text" : "password"}
              value={setting_value || ""}
              onChange={(e) =>
                updateSetting(
                  setting.setting_category,
                  setting_key,
                  e.target.value
                )
              }
              placeholder={description}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="absolute right-0 top-0 h-full px-3"
              onClick={() => togglePasswordVisibility(setting_key)}
            >
              {showPasswords[setting_key] ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
          </div>
        );

      case "file":
        return (
          <div className="space-y-3">
            <ImageUploadField
              value={setting_value || ""}
              onChange={(value) =>
                updateSetting(setting.setting_category, setting_key, value)
              }
              onFileUpload={handleFileUpload}
              uploading={uploading}
              placeholder="Enter logo URL or upload image"
            />
            {setting_value && (
              <div className="mt-3 p-4 border rounded-lg bg-gray-50">
                <div className="flex items-center gap-3">
                  <Image className="h-5 w-5 text-gray-500" />
                  <span className="text-sm font-medium text-gray-700">
                    Current Logo:
                  </span>
                </div>
                <div className="mt-2">
                  <img
                    src={setting_value}
                    alt="Company Logo"
                    className="h-20 w-auto object-contain border rounded shadow-sm"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Recommended size: 200x80px or similar aspect ratio
                </p>
              </div>
            )}
          </div>
        );

      default:
        if (setting_key === "company_gst") {
          const isValid = !setting_value || validateGST(setting_value);
          return (
            <div className="space-y-2">
              <Input
                type="text"
                value={setting_value || ""}
                onChange={(e) => {
                  const formatted = formatGST(e.target.value);
                  updateSetting(
                    setting.setting_category,
                    setting_key,
                    formatted
                  );
                }}
                placeholder="22AAAAA0000A1Z5"
                maxLength={15}
                className={!isValid ? "border-red-500" : ""}
              />
              {!isValid && (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  Invalid GST format. Format: 22AAAAA0000A1Z5
                </p>
              )}
              {setting_value && isValid && (
                <p className="text-xs text-green-600 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" />
                  Valid GST number
                </p>
              )}
            </div>
          );
        }
        if (setting_key === "ifsc_code") {
          const isValid = !setting_value || validateIFSC(setting_value);
          return (
            <div className="space-y-2">
              <Input
                type="text"
                value={setting_value || ""}
                onChange={(e) => {
                  const formatted = formatIFSC(e.target.value);
                  updateSetting(
                    setting.setting_category,
                    setting_key,
                    formatted
                  );
                }}
                placeholder="ABCD0123456"
                maxLength={11}
                className={!isValid ? "border-red-500" : ""}
              />
              {!isValid && (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  Invalid IFSC format. Format: ABCD0123456 (11 characters)
                </p>
              )}
              {setting_value && isValid && (
                <p className="text-xs text-green-600 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" />
                  Valid IFSC code
                </p>
              )}
            </div>
          );
        }
        return (
          <Input
            type={setting_type}
            value={setting_value || ""}
            onChange={(e) =>
              updateSetting(
                setting.setting_category,
                setting_key,
                e.target.value
              )
            }
            placeholder={description}
          />
        );
    }
  };

  return (
    <PermissionGuard module="comapany_setting" action="view">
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
                  Company <span className="text-[#81928d]">Settings</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Manage your company details and email configuration
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Settings className="w-5 h-5 text-[#81928d]" />
                    <span className="font-semibold">
                      {stats.configuredFields}/
                      {stats.companyFields +
                        stats.smtpFields +
                        stats.moduleFields}
                    </span>
                    <span className="text-sm text-slate-300">configured</span>
                  </div>
                </div>
                {hasPermission("comapany_setting", "edit") && (
                  <Button
                    onClick={saveSettings}
                    disabled={saving}
                    className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                  >
                    <Save className="w-4 h-4 mr-2" />
                    {saving ? "Saving..." : "Save Changes"}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        {/* <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-[#81928d]/30 hover:-translate-y-1">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    Company Fields
                  </p>
                  <p
                    className="text-2xl font-bold text-[#1e2a23]"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.companyFields}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl">
                  <Building2 className="h-6 w-6 text-[#1e2a23]" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-purple-300 hover:-translate-y-1">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">SMTP Fields</p>
                  <p
                    className="text-2xl font-bold text-purple-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.smtpFields}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-purple-500/20 to-purple-500/10 rounded-xl">
                  <Mail className="h-6 w-6 text-purple-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-emerald-300 hover:-translate-y-1">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Configured</p>
                  <p
                    className="text-2xl font-bold text-emerald-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.configuredFields}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-emerald-500/20 to-emerald-500/10 rounded-xl">
                  <CheckCircle className="h-6 w-6 text-emerald-700" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-indigo-300 hover:-translate-y-1">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    Last Updated
                  </p>
                  <p
                    className="text-sm font-bold text-indigo-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.lastUpdated ? formatDateToIndian(stats.lastUpdated) : 'Never'}
                  </p>
                </div>
                <div className="p-2 bg-gradient-to-br from-indigo-500/20 to-indigo-500/10 rounded-xl">
                  <Shield className="h-6 w-6 text-indigo-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div> */}

        <Tabs defaultValue="company" className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10">
            <TabsList className="grid w-full grid-cols-5 bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 rounded-xl p-1">
              <TabsTrigger
                value="company"
                className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-md transition-all duration-300"
              >
                <Building2 className="w-4 h-4" />
                Company Details
              </TabsTrigger>
              <TabsTrigger
                value="smtp"
                className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-md transition-all duration-300"
              >
                <Mail className="w-4 h-4" />
                SMTP Settings
              </TabsTrigger>
              <TabsTrigger
                value="modules"
                className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-md transition-all duration-300"
              >
                <Cog className="w-4 h-4" />
                Module Settings
              </TabsTrigger>
              <TabsTrigger
                value="tax"
                className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-md transition-all duration-300"
              >
                <Settings className="w-4 h-4" />
                Tax Settings
              </TabsTrigger>
              <TabsTrigger
                value="bank"
                className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-md transition-all duration-300"
              >
                <CreditCard className="w-4 h-4" />
                Bank Details
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="company">
            <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
              <CardHeader className="bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20">
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#1e2a23]" />
                  Basic Company Information
                </CardTitle>
                <CardDescription className="text-slate-600">
                  Update your company's basic information that will be displayed
                  across the system
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                {companyDetails.map((setting, index) => (
                  <div
                    key={setting.id}
                    className={`space-y-2 p-4 rounded-xl transition-all duration-300 hover:shadow-md ${
                      index % 2 === 0
                        ? "bg-white border border-[#81928d]/10"
                        : "bg-gradient-to-r from-slate-50/50 to-slate-50/30 border border-[#81928d]/10"
                    }`}
                  >
                    <Label
                      htmlFor={setting.setting_key}
                      className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]"
                    >
                      {setting.setting_key === "company_logo" && (
                        <Image className="w-4 h-4 text-[#81928d]" />
                      )}
                      {setting.description}
                      {setting.setting_value?.trim() && (
                        <CheckCircle className="w-4 h-4 text-emerald-500" />
                      )}
                    </Label>
                    {renderField(setting)}
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="smtp">
            <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
              <CardHeader className="bg-gradient-to-r from-purple-500/5 to-purple-500/10 border-b border-[#81928d]/20">
                <CardTitle className="flex items-center gap-2">
                  <Mail className="w-5 h-5 text-purple-700" />
                  Email Configuration
                </CardTitle>
                <CardDescription className="text-slate-600">
                  Configure SMTP settings for sending booking notifications and
                  other emails
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                {smtpSettings.map((setting, index) => (
                  <div
                    key={setting.id}
                    className={`space-y-2 p-4 rounded-xl transition-all duration-300 hover:shadow-md ${
                      index % 2 === 0
                        ? "bg-white border border-[#81928d]/10"
                        : "bg-gradient-to-r from-slate-50/50 to-slate-50/30 border border-[#81928d]/10"
                    }`}
                  >
                    <Label
                      htmlFor={setting.setting_key}
                      className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]"
                    >
                      {setting.is_encrypted && (
                        <Shield className="w-4 h-4 text-red-500" />
                      )}
                      {setting.description}
                      {setting.is_encrypted && (
                        <span className="text-red-500 ml-1">*</span>
                      )}
                      {setting.setting_value?.trim() && (
                        <CheckCircle className="w-4 h-4 text-emerald-500" />
                      )}
                    </Label>
                    {renderField(setting)}
                    {setting.setting_key === "smtp_security" && (
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        Common values: TLS (port 587), SSL (port 465), None
                        (port 25)
                      </p>
                    )}
                  </div>
                ))}
                <div className="bg-gradient-to-r from-blue-50 to-blue-100/50 border border-blue-200 rounded-xl p-4 mt-6 ring-1 ring-blue-200/50">
                  <h4 className="font-medium text-blue-900 mb-2 flex items-center gap-2">
                    <Mail className="w-4 h-4" />
                    SMTP Configuration Help
                  </h4>
                  <div className="text-sm text-blue-800 space-y-1">
                    <p>
                      <strong>Gmail:</strong> smtp.gmail.com, Port 587 (TLS)
                    </p>
                    <p>
                      <strong>Outlook:</strong> smtp-mail.outlook.com, Port 587
                      (TLS)
                    </p>
                    <p>
                      <strong>Custom Domain:</strong> mail.yourdomain.com, Port
                      587/465
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="tax">
            <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
              <CardHeader className="bg-gradient-to-r from-[#81928d]/5 to-[#81928d]/10 border-b border-[#81928d]/20">
                <CardTitle className="flex items-center gap-2">
                  <Settings className="w-5 h-5 text-[#1e2a23]" />
                  Tax Slab Configuration
                </CardTitle>
                <CardDescription className="text-slate-600">
                  Define rate ranges and their tax percentages for room and
                  property bookings. Leave Max empty to indicate infinity.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-8">
                {/* Room Tax Slabs */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-[#1e2a23]">
                      Room Booking Tax Slabs
                    </h3>
                    <Button
                      type="button"
                      onClick={() =>
                        setRoomTaxSlabs((prev) => [
                          ...prev,
                          { min: 0, max: null, tax_percentage: 0 },
                        ])
                      }
                      className="bg-[#81928d] text-white"
                    >
                      Add Slab
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {roomTaxSlabs.length === 0 && (
                      <p className="text-sm text-slate-500">
                        No slabs yet. Click "Add Slab" to create one.
                      </p>
                    )}
                    {roomTaxSlabs.map((slab, index) => (
                      <div
                        key={`room-slab-${index}`}
                        className="grid grid-cols-12 gap-3 p-3 rounded-xl border border-[#81928d]/20 bg-slate-50/50"
                      >
                        <div className="col-span-4">
                          <Label className="text-xs text-slate-600">
                            Min (₹)
                          </Label>
                          <Input
                            type="number"
                            value={Number.isFinite(slab.min) ? slab.min : 0}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              setRoomTaxSlabs((prev) => {
                                const next = [...prev];
                                next[index] = {
                                  ...next[index],
                                  min: isNaN(val) ? 0 : val,
                                };
                                return next;
                              });
                            }}
                          />
                        </div>
                        <div className="col-span-4">
                          <Label className="text-xs text-slate-600">
                            Max (₹)
                          </Label>
                          <Input
                            type="number"
                            value={slab.max ?? ""}
                            placeholder="∞"
                            onChange={(e) => {
                              const raw = e.target.value;
                              const val = parseFloat(raw);
                              setRoomTaxSlabs((prev) => {
                                const next = [...prev];
                                next[index] = {
                                  ...next[index],
                                  max: raw === "" || isNaN(val) ? null : val,
                                };
                                return next;
                              });
                            }}
                          />
                        </div>
                        <div className="col-span-3">
                          <Label className="text-xs text-slate-600">
                            Tax (%)
                          </Label>
                          <Input
                            type="number"
                            step="any"
                            value={slab.tax_percentage}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              setRoomTaxSlabs((prev) => {
                                const next = [...prev];
                                next[index] = {
                                  ...next[index],
                                  tax_percentage: isNaN(val) ? 0 : val,
                                };
                                return next;
                              });
                            }}
                          />
                        </div>
                        <div className="col-span-1 flex items-end">
                          <Button
                            type="button"
                            variant="destructive"
                            onClick={() =>
                              setRoomTaxSlabs((prev) =>
                                prev.filter((_, i) => i !== index)
                              )
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Property Tax Slabs */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-[#1e2a23]">
                      Property Booking Tax Slabs
                    </h3>
                    <Button
                      type="button"
                      onClick={() =>
                        setPropertyTaxSlabs((prev) => [
                          ...prev,
                          { min: 0, max: null, tax_percentage: 0 },
                        ])
                      }
                      className="bg-[#81928d] text-white"
                    >
                      Add Slab
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {propertyTaxSlabs.length === 0 && (
                      <p className="text-sm text-slate-500">
                        No slabs yet. Click "Add Slab" to create one.
                      </p>
                    )}
                    {propertyTaxSlabs.map((slab, index) => (
                      <div
                        key={`property-slab-${index}`}
                        className="grid grid-cols-12 gap-3 p-3 rounded-xl border border-[#81928d]/20 bg-slate-50/50"
                      >
                        <div className="col-span-4">
                          <Label className="text-xs text-slate-600">
                            Min (₹)
                          </Label>
                          <Input
                            type="number"
                            value={Number.isFinite(slab.min) ? slab.min : 0}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              setPropertyTaxSlabs((prev) => {
                                const next = [...prev];
                                next[index] = {
                                  ...next[index],
                                  min: isNaN(val) ? 0 : val,
                                };
                                return next;
                              });
                            }}
                          />
                        </div>
                        <div className="col-span-4">
                          <Label className="text-xs text-slate-600">
                            Max (₹)
                          </Label>
                          <Input
                            type="number"
                            value={slab.max ?? ""}
                            placeholder="∞"
                            onChange={(e) => {
                              const raw = e.target.value;
                              const val = parseFloat(raw);
                              setPropertyTaxSlabs((prev) => {
                                const next = [...prev];
                                next[index] = {
                                  ...next[index],
                                  max: raw === "" || isNaN(val) ? null : val,
                                };
                                return next;
                              });
                            }}
                          />
                        </div>
                        <div className="col-span-3">
                          <Label className="text-xs text-slate-600">
                            Tax (%)
                          </Label>
                          <Input
                            type="number"
                            step="any"
                            value={slab.tax_percentage}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              setPropertyTaxSlabs((prev) => {
                                const next = [...prev];
                                next[index] = {
                                  ...next[index],
                                  tax_percentage: isNaN(val) ? 0 : val,
                                };
                                return next;
                              });
                            }}
                          />
                        </div>
                        <div className="col-span-1 flex items-end">
                          <Button
                            type="button"
                            variant="destructive"
                            onClick={() =>
                              setPropertyTaxSlabs((prev) =>
                                prev.filter((_, i) => i !== index)
                              )
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <Button
                    onClick={saveTaxSettings}
                    disabled={saving}
                    className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                  >
                    <Save className="w-4 h-4 mr-2" />
                    {saving ? "Saving..." : "Save Tax Settings"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="modules">
            <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
              <CardHeader className="bg-gradient-to-r from-emerald-500/5 to-emerald-500/10 border-b border-[#81928d]/20">
                <CardTitle className="flex items-center gap-2">
                  <Cog className="w-5 h-5 text-emerald-700" />
                  Module Configuration
                </CardTitle>
                <CardDescription className="text-slate-600">
                  Enable or disable system modules and features
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                {moduleSettings.map((setting, index) => (
                  <div
                    key={setting.id}
                    className={`space-y-2 p-4 rounded-xl transition-all duration-300 hover:shadow-md ${
                      index % 2 === 0
                        ? "bg-white border border-[#81928d]/10"
                        : "bg-gradient-to-r from-slate-50/50 to-slate-50/30 border border-[#81928d]/10"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <Label
                          htmlFor={setting.setting_key}
                          className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]"
                        >
                          {setting.description}
                          {setting.setting_value === "true" && (
                            <CheckCircle className="w-4 h-4 text-emerald-500" />
                          )}
                        </Label>
                        <p className="text-xs text-slate-500">
                          {setting.setting_key === "room_master_enabled" &&
                            "Enable room management functionality"}
                        </p>
                      </div>
                      <Switch
                        id={setting.setting_key}
                        checked={setting.setting_value === "true"}
                        onCheckedChange={(checked) =>
                          updateSetting(
                            setting.setting_category,
                            setting.setting_key,
                            checked.toString()
                          )
                        }
                        className="data-[state=checked]:bg-[#81928d]"
                      />
                    </div>
                  </div>
                ))}
                {moduleSettings.length === 0 && (
                  <div className="text-center py-8 text-slate-500">
                    <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                      <Cog className="w-12 h-12 text-[#81928d]" />
                    </div>
                    <h3
                      className="text-xl font-semibold text-[#1e2a23] mb-2"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      No module settings configured
                    </h3>
                    <p className="text-slate-600">
                      Module configuration options will appear here when
                      available.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="bank">
            <Card className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
              <CardHeader className="bg-gradient-to-r from-blue-500/5 to-blue-500/10 border-b border-[#81928d]/20">
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-blue-700" />
                  Bank Details
                </CardTitle>
                <CardDescription className="text-slate-600">
                  Manage your company's bank account information for payments
                  and transactions
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                {bankDetails.map((setting, index) => (
                  <div
                    key={setting.id}
                    className={`space-y-2 p-4 rounded-xl transition-all duration-300 hover:shadow-md ${
                      index % 2 === 0
                        ? "bg-white border border-[#81928d]/10"
                        : "bg-gradient-to-r from-slate-50/50 to-slate-50/30 border border-[#81928d]/10"
                    }`}
                  >
                    <Label
                      htmlFor={setting.setting_key}
                      className="text-sm font-medium flex items-center gap-2 text-[#1e2a23]"
                    >
                      {setting.description}
                      {setting.setting_value?.trim() && (
                        <CheckCircle className="w-4 h-4 text-emerald-500" />
                      )}
                    </Label>
                    {renderField(setting)}
                  </div>
                ))}
                {bankDetails.length === 0 && (
                  <div className="text-center py-8 text-slate-500">
                    <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                      <CreditCard className="w-12 h-12 text-[#81928d]" />
                    </div>
                    <h3
                      className="text-xl font-semibold text-[#1e2a23] mb-2"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      No bank details configured
                    </h3>
                    <p className="text-slate-600">
                      Bank details will appear here once the migration is run.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </PermissionGuard>
  );
};

export default CompanySettings;
