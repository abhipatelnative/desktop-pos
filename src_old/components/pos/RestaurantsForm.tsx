import React, { useState, useEffect } from "react";
import { Loader2, Wifi, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { createRestaurant, updateRestaurant, Restaurant } from "@/services/posApi";
import { supabase } from "@/integrations/supabase/client";

interface RestaurantsFormProps {
    restaurant?: Restaurant | null;
    onClose: () => void;
    onSuccess: () => void;
}

const RestaurantsForm: React.FC<RestaurantsFormProps> = ({
    restaurant,
    onClose,
    onSuccess,
}) => {
    const [loading, setLoading] = useState(false);
    const [propertyId, setPropertyId] = useState<string | null>(null);
    const [properties, setProperties] = useState<Array<{ id: string; name: string; code: string }>>([]);
    const [loadingProperties, setLoadingProperties] = useState(true);
    const [formData, setFormData] = useState({
        name: "",
        code: "",
        type: "CASUAL_DINING",
        description: "",
        phone: "",
        email: "",
        address: "",
        city: "",
        state: "",
        pincode: "",
        is_active: true,
        server_ip: "",
        is_ip_check_enabled: false,
        sync_code: "",
    });
    const { toast } = useToast();

    // Fetch properties from properties_admin table
    useEffect(() => {
        const fetchProperties = async () => {
            try {
                setLoadingProperties(true);
                const { data: propertiesData, error } = await supabase
                    .from('properties_admin')
                    .select('id, name, code')
                    .eq('is_active', true)
                    .eq('is_deleted', false)
                    .order('name', { ascending: true });

                if (error) throw error;

                setProperties(propertiesData || []);

                // If creating new restaurant, try to get default property_id from user session
                if (!restaurant) {
                    const { data: { user } } = await supabase.auth.getUser();

                    if (user) {
                        // Try to get property_id from users table
                        const { data: userData } = await supabase
                            .from('users')
                            .select('property_id')
                            .eq('auth_user_id', user.id)
                            .maybeSingle();

                        if (userData?.property_id) {
                            setPropertyId(userData.property_id);
                        }
                    }
                }
            } catch (error) {
                console.error('Error fetching properties:', error);
                toast({
                    title: "Error",
                    description: "Failed to load properties",
                    variant: "destructive",
                });
            } finally {
                setLoadingProperties(false);
            }
        };

        fetchProperties();
    }, [restaurant, toast]);

    useEffect(() => {
        if (restaurant) {
            setFormData({
                name: restaurant.name || "",
                code: restaurant.code || "",
                type: restaurant.type || "CASUAL_DINING",
                description: restaurant.description || "",
                phone: restaurant.phone || "",
                email: restaurant.email || "",
                address: restaurant.address || "",
                city: restaurant.city || "",
                state: restaurant.state || "",
                pincode: restaurant.pincode || "",
                is_active: restaurant.is_active ?? true,
                server_ip: restaurant.server_ip || "",
                is_ip_check_enabled: restaurant.is_ip_check_enabled ?? false,
                sync_code: restaurant.sync_code || "",
            });
            if (restaurant.property_id) {
                setPropertyId(restaurant.property_id);
            }
        }
    }, [restaurant]);

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        const { name, value, type } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === "number" ? parseFloat(value) || 0 : value,
        }));
    };

    const generateCode = () => {
        const code = formData.name
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "")
            .substring(0, 6);
        setFormData((prev) => ({ ...prev, code }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.name.trim()) {
            toast({
                title: "Validation Error",
                description: "Restaurant name is required",
                variant: "destructive",
            });
            return;
        }

        if (!formData.code.trim()) {
            toast({
                title: "Validation Error",
                description: "Restaurant code is required",
                variant: "destructive",
            });
            return;
        }

        if (!propertyId) {
            toast({
                title: "Validation Error",
                description: "Please select a property",
                variant: "destructive",
            });
            return;
        }

        setLoading(true);

        try {
            const dataToSave = {
                property_id: propertyId!,
                name: formData.name.trim(),
                code: formData.code.trim().toUpperCase(),
                type: formData.type,
                description: formData.description.trim() || null,
                phone: formData.phone.trim() || null,
                email: formData.email.trim() || null,
                address: formData.address.trim() || null,
                city: formData.city.trim() || null,
                state: formData.state.trim() || null,
                pincode: formData.pincode.trim() || null,
                is_active: formData.is_active,
                server_ip: formData.server_ip.trim() || null,
                is_ip_check_enabled: formData.is_ip_check_enabled,
                sync_code: formData.sync_code.trim() || null,
                ...(restaurant && { updated_at: new Date().toISOString() }),
            };

            if (restaurant) {
                // Update
                const response = await updateRestaurant(restaurant.id, dataToSave);

                if (!response.success) {
                    throw new Error(response.error || 'Failed to update restaurant');
                }

                toast({
                    title: "Success",
                    description: "Restaurant updated successfully",
                });
            } else {
                // Create
                const response = await createRestaurant(dataToSave);

                if (!response.success) {
                    throw new Error(response.error || 'Failed to create restaurant');
                }

                toast({
                    title: "Success",
                    description: "Restaurant created successfully. Please complete the setup.",
                });
            }

            onSuccess();
        } catch (error: any) {
            console.error("Error saving restaurant:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to save restaurant",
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
                <h3 className="text-lg font-semibold text-slate-800 border-b pb-2">
                    Basic Information
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="property_id">Property *</Label>
                        <Select
                            value={propertyId || ""}
                            onValueChange={(value) => setPropertyId(value)}
                            disabled={loadingProperties}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder={loadingProperties ? "Loading properties..." : "Select property"} />
                            </SelectTrigger>
                            <SelectContent>
                                {properties.map((property) => (
                                    <SelectItem key={property.id} value={property.id}>
                                        {property.name} ({property.code})
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {properties.length === 0 && !loadingProperties && (
                            <p className="text-xs text-slate-500">No properties available. Please create a property first.</p>
                        )}
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="name">Restaurant Name *</Label>
                        <Input
                            id="name"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            onBlur={() => !formData.code && generateCode()}
                            placeholder="Enter restaurant name"
                            required
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="code">Restaurant Code *</Label>
                        <div className="flex gap-2">
                            <Input
                                id="code"
                                name="code"
                                value={formData.code}
                                onChange={handleChange}
                                placeholder="e.g., REST01"
                                className="uppercase"
                                required
                            />
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={generateCode}
                                className="shrink-0"
                            >
                                Generate
                            </Button>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="type">Restaurant Type</Label>
                        <Select
                            value={formData.type}
                            onValueChange={(value) => setFormData((prev) => ({ ...prev, type: value }))}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Select type" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="FINE_DINING">Fine Dining</SelectItem>
                                <SelectItem value="CASUAL_DINING">Casual Dining</SelectItem>
                                <SelectItem value="QUICK_SERVICE">Quick Service</SelectItem>
                                <SelectItem value="CAFE">Cafe</SelectItem>
                                <SelectItem value="BAR">Bar</SelectItem>
                                <SelectItem value="CLOUD_KITCHEN">Cloud Kitchen</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                        <div>
                            <Label htmlFor="is_active">Active Status</Label>
                            <p className="text-xs text-slate-500">Enable to make restaurant live</p>
                        </div>
                        <Switch
                            id="is_active"
                            checked={formData.is_active}
                            onCheckedChange={(checked) =>
                                setFormData((prev) => ({ ...prev, is_active: checked }))
                            }
                        />
                    </div>
                </div>

                <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                        id="description"
                        name="description"
                        value={formData.description}
                        onChange={handleChange}
                        placeholder="Brief description of the restaurant"
                        rows={2}
                    />
                </div>
            </div>

            {/* Contact Information */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold text-slate-800 border-b pb-2">
                    Contact Information
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="phone">Phone Number</Label>
                        <Input
                            id="phone"
                            name="phone"
                            value={formData.phone}
                            onChange={handleChange}
                            placeholder="+91 XXXXX XXXXX"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="email">Email Address</Label>
                        <Input
                            id="email"
                            name="email"
                            type="email"
                            value={formData.email}
                            onChange={handleChange}
                            placeholder="restaurant@example.com"
                        />
                    </div>
                </div>
            </div>

            {/* Address */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold text-slate-800 border-b pb-2">
                    Address
                </h3>

                <div className="space-y-2">
                    <Label htmlFor="address">Street Address</Label>
                    <Textarea
                        id="address"
                        name="address"
                        value={formData.address}
                        onChange={handleChange}
                        placeholder="Full address"
                        rows={2}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="city">City</Label>
                        <Input
                            id="city"
                            name="city"
                            value={formData.city}
                            onChange={handleChange}
                            placeholder="City"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="state">State</Label>
                        <Input
                            id="state"
                            name="state"
                            value={formData.state}
                            onChange={handleChange}
                            placeholder="State"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="pincode">Pincode</Label>
                        <Input
                            id="pincode"
                            name="pincode"
                            value={formData.pincode}
                            onChange={handleChange}
                            placeholder="Pincode"
                        />
                    </div>
                </div>
            </div>

            {/* Tax & Charges */}
            {/* <div className="space-y-4">
                <h3 className="text-lg font-semibold text-slate-800 border-b pb-2">
                    Tax & Charges
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="gstin">GSTIN</Label>
                        <Input
                            id="gstin"
                            name="gstin"
                            value={formData.gstin}
                            onChange={handleChange}
                            placeholder="22AAAAA0000A1Z5"
                            className="uppercase"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="fssai_number">FSSAI Number</Label>
                        <Input
                            id="fssai_number"
                            name="fssai_number"
                            value={formData.fssai_number}
                            onChange={handleChange}
                            placeholder="FSSAI License Number"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="gst_percentage">GST %</Label>
                        <Input
                            id="gst_percentage"
                            name="gst_percentage"
                            type="number"
                            step="0.01"
                            value={formData.gst_percentage}
                            onChange={handleChange}
                            placeholder="5"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="service_charge_percentage">Service Charge %</Label>
                        <Input
                            id="service_charge_percentage"
                            name="service_charge_percentage"
                            type="number"
                            step="0.01"
                            value={formData.service_charge_percentage}
                            onChange={handleChange}
                            placeholder="0"
                        />
                    </div>

                    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg col-span-2">
                        <div>
                            <Label htmlFor="is_gst_inclusive">GST Inclusive Pricing</Label>
                            <p className="text-xs text-slate-500">Menu prices include GST</p>
                        </div>
                        <Switch
                            id="is_gst_inclusive"
                            checked={formData.is_gst_inclusive}
                            onCheckedChange={(checked) =>
                                setFormData((prev) => ({ ...prev, is_gst_inclusive: checked }))
                            }
                        />
                    </div>
                </div>
            </div> */}

            {/* Images */}
            {/* <div className="space-y-4">
                <h3 className="text-lg font-semibold text-slate-800 border-b pb-2">
                    Images (Optional)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="logo_url">Logo URL</Label>
                        <Input
                            id="logo_url"
                            name="logo_url"
                            value={formData.logo_url}
                            onChange={handleChange}
                            placeholder="https://example.com/logo.png"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="banner_url">Banner Image URL</Label>
                        <Input
                            id="banner_url"
                            name="banner_url"
                            value={formData.banner_url}
                            onChange={handleChange}
                            placeholder="https://example.com/banner.jpg"
                        />
                    </div>
                </div>
            </div> */}

            {/* Server Configuration */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold text-slate-800 border-b pb-2">
                    Server Configuration
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="server_ip">Server IP Address</Label>
                        <div className="flex gap-2">
                            <Input
                                id="server_ip"
                                name="server_ip"
                                value={formData.server_ip}
                                onChange={handleChange}
                                placeholder="e.g., 203.0.113.50"
                            />
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={async () => {
                                    try {
                                        // Use a public API to detect current public IP
                                        const response = await fetch('https://api.ipify.org?format=json');
                                        const data = await response.json();
                                        if (data.ip) {
                                            setFormData(prev => ({ ...prev, server_ip: data.ip }));
                                            toast({
                                                title: "IP Detected",
                                                description: `Current IP: ${data.ip}`,
                                            });
                                        }
                                    } catch (error) {
                                        toast({
                                            title: "Error",
                                            description: "Failed to detect IP address",
                                            variant: "destructive",
                                        });
                                    }
                                }}
                                className="shrink-0"
                            >
                                <Wifi className="w-4 h-4 mr-1" />
                                Auto Detect
                            </Button>
                        </div>
                        <p className="text-xs text-slate-500">The public IP address of the restaurant's network</p>
                    </div>

                    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                        <div>
                            <Label htmlFor="is_ip_check_enabled" className="cursor-pointer">Enable IP Restriction</Label>
                            <p className="text-xs text-slate-500">Block POS access from other networks</p>
                        </div>
                        <Switch
                            id="is_ip_check_enabled"
                            checked={formData.is_ip_check_enabled}
                            onCheckedChange={(checked) =>
                                setFormData((prev) => ({ ...prev, is_ip_check_enabled: checked }))
                            }
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="sync_code">POS Sync Code</Label>
                        <div className="flex gap-2">
                            <Input
                                id="sync_code"
                                name="sync_code"
                                value={formData.sync_code}
                                onChange={(e) => setFormData(prev => ({ ...prev, sync_code: e.target.value.toUpperCase() }))}
                                placeholder="e.g., DIN001"
                                maxLength={10}
                            />
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
                                    let result = '';
                                    for (let i = 0; i < 6; i++) {
                                        result += chars.charAt(Math.floor(Math.random() * chars.length));
                                    }
                                    setFormData(prev => ({ ...prev, sync_code: result }));
                                }}
                                className="shrink-0"
                            >
                                <RefreshCw className="w-4 h-4 mr-1" />
                                Generate
                            </Button>
                        </div>
                        <p className="text-xs text-slate-500">A 6-character code used by POS staff to synchronize devices.</p>
                    </div>
                </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-4 border-t">
                <Button
                    type="button"
                    variant="outline"
                    onClick={onClose}
                    className="flex-1"
                    disabled={loading}
                >
                    Cancel
                </Button>
                <Button
                    type="submit"
                    className="flex-1 bg-red-600 hover:bg-red-700"
                    disabled={loading}
                >
                    {loading ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Saving...
                        </>
                    ) : (
                        restaurant ? "Update Restaurant" : "Create Restaurant"
                    )}
                </Button>
            </div>
        </form>
    );
};

export default RestaurantsForm;
