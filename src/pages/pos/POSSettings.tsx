import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Settings, Loader2, Save, Building2, Phone, Mail, MapPin, Receipt, Printer, Clock, Image as ImageIcon, CreditCard, Percent, ShoppingCart, Users, Bell, Shield, Globe, Package, Gift, ChefHat, Trash2, Plus, ToggleLeft, RotateCcw, Lock } from "lucide-react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { getRestaurantById, updateRestaurant, Restaurant } from "@/services/posApi";
import { supabase } from "@/integrations/supabase/client";

const POSSettings = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        // Basic Information
        name: "",
        code: "",
        type: "CASUAL_DINING",
        description: "",

        // Contact
        phone: "",
        email: "",

        // Address
        address: "",
        city: "",
        state: "",
        pincode: "",

        // GST & Tax
        gstin: "",
        fssai_number: "",
        hsn_number: "996331",
        // Note: Old columns (gst_percentage, is_gst_inclusive, service_charge_percentage, is_service_charge_enabled) are dropped
        // All tax/service charge configuration is now handled by the 'taxes' array
        is_gst_enabled: true,

        // Operational Settings
        currency: "INR",
        print_kot_on_save: true,
        print_bill_on_settle: true,
        kot_print_copies: 1,
        bill_print_copies: 1,

        // Invoice Settings
        invoice_prefix: "INV",
        kot_prefix: "KOT",
        order_prefix: "ORD",

        // Operating Hours
        opens_at: "09:00",
        closes_at: "23:00",

        // Images
        logo_url: "",
        banner_url: "",

        // Payment Methods
        payment_methods_enabled: {},
        // Rounding
        rounding_enabled: false,
        rounding_method: "NONE" as "NONE" | "ROUND_UP" | "ROUND_DOWN" | "ROUND_NEAREST",
        rounding_to: 0.5,
        // Discounts
        discount_enabled: true,
        max_discount_percentage: 50,
        max_discount_amount: 1000,
        require_discount_approval: false,
        discount_approval_threshold: 20,
        // Discount Security (OTP)
        coupon_discount_enabled: true,
        coupon_discount_otp_required: false,
        custom_discount_enabled: true,
        custom_discount_otp_required: false,
        // Orders
        auto_confirm_orders: false,
        require_table_selection: true,
        allow_order_modification: true,
        allow_order_cancellation: true,
        cancellation_time_limit_minutes: 5,
        minimum_order_amount: 0,
        order_timeout_minutes: 30,
        // Table Management
        table_management_enabled: true,
        allow_table_sharing: false,
        max_guests_per_table: 10,
        // Receipt
        receipt_footer_text: "",
        receipt_terms_conditions: "",
        receipt_show_qr_code: false,
        receipt_show_customer_details: true,
        receipt_show_payment_method: true,
        receipt_show_tax_breakdown: true,
        receipt_show_item_wise_tax: false,
        // Delivery & Packaging
        delivery_enabled: false,
        dine_in_enabled: true,
        takeaway_enabled: true,
        delivery_charge: 0,
        free_delivery_above_amount: 0,
        packaging_charge: 0,
        packaging_charge_per_item: false,
        // Tips
        tip_enabled: true,
        tip_suggestions: [5, 10, 15, 20] as number[],
        tip_percentage_default: 10,
        tip_custom_amount_allowed: true,
        // Loyalty
        loyalty_program_enabled: false,
        loyalty_points_per_rupee: 1,
        loyalty_redeem_enabled: false,
        loyalty_points_per_rupee_redeem: 1,
        // Kitchen Display
        kitchen_display_enabled: true,
        kitchen_auto_refresh_seconds: 30,
        kitchen_show_preparation_time: true,
        kitchen_show_customer_name: true,
        // Notifications
        notify_on_new_order: true,
        notify_on_payment_received: true,
        notify_on_order_cancelled: true,
        // Localization
        default_language: "en",
        date_format: "DD/MM/YYYY",
        time_format: "24H" as "12H" | "24H",
        // Security
        require_pin_for_void: true,
        require_pin_for_discount: false,
        require_pin_for_refund: true,
        session_timeout_minutes: 30,
        // Integrations
        pos_integration_enabled: false,
        online_ordering_enabled: false,
        // Tax Configuration (multiple taxes)
        taxes: [] as Array<{
            id: string;
            tax_type: 'FORWARD' | 'BACKWARD';
            title: string;
            order_types: { delivery: boolean; pickup: boolean; dine_in: boolean };
            type: 'PERCENTAGE' | 'FIXED';
            amount: number;
            description?: string;
            is_active: boolean;
        }>,
        // Status
        is_active: true,
    });

    // Document Sequences State
    const [sequences, setSequences] = useState<any[]>([]);

    const fetchSequences = async (restId: string) => {
        if (!restId) return;
        const { data, error } = await supabase
            .from('document_sequences')
            .select('*')
            .eq('restaurant_id', restId);
        if (data) setSequences(data);
    };

    const updateSequence = async (type: string, updates: any) => {
        if (!restaurantId) return;

        try {
            // Check if exists
            const { data: existing } = await supabase
                .from('document_sequences')
                .select('*')
                .eq('restaurant_id', restaurantId)
                .eq('type', type)
                .maybeSingle();

            if (!existing) {
                await supabase.from('document_sequences').insert({
                    restaurant_id: restaurantId,
                    type,
                    ...updates
                });
            } else {
                await supabase.from('document_sequences').update(updates).eq('id', existing.id);
            }

            await fetchSequences(restaurantId);
            toast({ title: "Sequence Updated", description: `${type} sequence updated successfully` });
        } catch (error) {
            console.error("Error updating sequence:", error);
            toast({ title: "Error", description: "Failed to update sequence", variant: "destructive" });
        }
    };

    useEffect(() => {
        loadRestaurantSettings();
    }, []);

    const loadRestaurantSettings = async () => {
        try {
            setLoading(true);
            const storedRestaurant = localStorage.getItem("pos_current_restaurant");

            if (!storedRestaurant) {
                toast({
                    title: "Error",
                    description: "No restaurant selected",
                    variant: "destructive",
                });
                navigate("/pos/select-restaurant");
                return;
            }

            const restaurantData = JSON.parse(storedRestaurant);
            setRestaurantId(restaurantData.id);
            fetchSequences(restaurantData.id);

            // Fetch restaurant details from API
            const response = await getRestaurantById(restaurantData.id);

            if (!response.success || !response.data) {
                throw new Error(response.error || "Failed to load restaurant settings");
            }

            const restaurant = response.data;

            // Format time for input fields (HH:mm format)
            const formatTime = (time: string | undefined) => {
                if (!time) return "09:00";
                return time.slice(0, 5); // Extract HH:mm from HH:mm:ss
            };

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
                gstin: restaurant.gstin || "",
                fssai_number: restaurant.fssai_number || "",
                hsn_number: restaurant.hsn_number || "996331",
                // Old columns (gst_percentage, is_gst_inclusive, service_charge_percentage, is_service_charge_enabled) are dropped
                // All tax/service charge configuration is now in the 'taxes' array
                is_gst_enabled: restaurant.is_gst_enabled !== undefined ? restaurant.is_gst_enabled : true,
                currency: restaurant.currency || "INR",
                print_kot_on_save: restaurant.print_kot_on_save !== undefined ? restaurant.print_kot_on_save : true,
                print_bill_on_settle: restaurant.print_bill_on_settle !== undefined ? restaurant.print_bill_on_settle : true,
                kot_print_copies: restaurant.kot_print_copies || 1,
                bill_print_copies: restaurant.bill_print_copies || 1,
                invoice_prefix: restaurant.invoice_prefix || "INV",
                kot_prefix: restaurant.kot_prefix || "KOT",
                order_prefix: restaurant.order_prefix || "ORD",
                // Payment Methods
                payment_methods_enabled: restaurant.payment_methods_enabled || {},
                // Rounding
                rounding_enabled: restaurant.rounding_enabled || false,
                rounding_method: (restaurant.rounding_method as "NONE" | "ROUND_UP" | "ROUND_DOWN" | "ROUND_NEAREST") || "NONE",
                rounding_to: restaurant.rounding_to || 0.5,
                // Discounts
                discount_enabled: restaurant.discount_enabled !== undefined ? restaurant.discount_enabled : true,
                max_discount_percentage: restaurant.max_discount_percentage || 50,
                max_discount_amount: restaurant.max_discount_amount || 1000,
                require_discount_approval: restaurant.require_discount_approval || false,
                discount_approval_threshold: restaurant.discount_approval_threshold || 20,
                // Discount Security (OTP)
                coupon_discount_enabled: restaurant.coupon_discount_enabled !== undefined ? restaurant.coupon_discount_enabled : true,
                coupon_discount_otp_required: restaurant.coupon_discount_otp_required || false,
                custom_discount_enabled: restaurant.custom_discount_enabled !== undefined ? restaurant.custom_discount_enabled : true,
                custom_discount_otp_required: restaurant.custom_discount_otp_required || false,
                // Orders
                auto_confirm_orders: restaurant.auto_confirm_orders || false,
                require_table_selection: restaurant.require_table_selection !== undefined ? restaurant.require_table_selection : true,
                allow_order_modification: restaurant.allow_order_modification !== undefined ? restaurant.allow_order_modification : true,
                allow_order_cancellation: restaurant.allow_order_cancellation !== undefined ? restaurant.allow_order_cancellation : true,
                cancellation_time_limit_minutes: restaurant.cancellation_time_limit_minutes || 5,
                minimum_order_amount: restaurant.minimum_order_amount || 0,
                order_timeout_minutes: restaurant.order_timeout_minutes || 30,
                // Table Management
                table_management_enabled: restaurant.table_management_enabled !== undefined ? restaurant.table_management_enabled : true,
                allow_table_sharing: restaurant.allow_table_sharing || false,
                max_guests_per_table: restaurant.max_guests_per_table || 10,
                // Receipt
                receipt_footer_text: restaurant.receipt_footer_text || "",
                receipt_terms_conditions: restaurant.receipt_terms_conditions || "",
                receipt_show_qr_code: restaurant.receipt_show_qr_code || false,
                receipt_show_customer_details: restaurant.receipt_show_customer_details !== undefined ? restaurant.receipt_show_customer_details : true,
                receipt_show_payment_method: restaurant.receipt_show_payment_method !== undefined ? restaurant.receipt_show_payment_method : true,
                receipt_show_tax_breakdown: restaurant.receipt_show_tax_breakdown !== undefined ? restaurant.receipt_show_tax_breakdown : true,
                receipt_show_item_wise_tax: restaurant.receipt_show_item_wise_tax || false,
                // Delivery & Packaging
                delivery_enabled: restaurant.delivery_enabled || false,
                dine_in_enabled: restaurant.dine_in_enabled !== false,
                takeaway_enabled: restaurant.takeaway_enabled !== false,
                delivery_charge: restaurant.delivery_charge || 0,
                free_delivery_above_amount: restaurant.free_delivery_above_amount || 0,
                packaging_charge: restaurant.packaging_charge || 0,
                packaging_charge_per_item: restaurant.packaging_charge_per_item || false,
                // Tips
                tip_enabled: restaurant.tip_enabled !== undefined ? restaurant.tip_enabled : true,
                tip_suggestions: Array.isArray(restaurant.tip_suggestions)
                    ? restaurant.tip_suggestions.filter((t): t is number => typeof t === 'number')
                    : [5, 10, 15, 20],
                tip_percentage_default: restaurant.tip_percentage_default || 10,
                tip_custom_amount_allowed: restaurant.tip_custom_amount_allowed !== undefined ? restaurant.tip_custom_amount_allowed : true,
                // Loyalty
                loyalty_program_enabled: restaurant.loyalty_program_enabled || false,
                loyalty_points_per_rupee: restaurant.loyalty_points_per_rupee || 1,
                loyalty_redeem_enabled: restaurant.loyalty_redeem_enabled || false,
                loyalty_points_per_rupee_redeem: restaurant.loyalty_points_per_rupee_redeem || 1,
                // Kitchen Display
                kitchen_display_enabled: restaurant.kitchen_display_enabled !== undefined ? restaurant.kitchen_display_enabled : true,
                kitchen_auto_refresh_seconds: restaurant.kitchen_auto_refresh_seconds || 30,
                kitchen_show_preparation_time: restaurant.kitchen_show_preparation_time !== undefined ? restaurant.kitchen_show_preparation_time : true,
                kitchen_show_customer_name: restaurant.kitchen_show_customer_name !== undefined ? restaurant.kitchen_show_customer_name : true,
                // Notifications
                notify_on_new_order: restaurant.notify_on_new_order !== undefined ? restaurant.notify_on_new_order : true,
                notify_on_payment_received: restaurant.notify_on_payment_received !== undefined ? restaurant.notify_on_payment_received : true,
                notify_on_order_cancelled: restaurant.notify_on_order_cancelled !== undefined ? restaurant.notify_on_order_cancelled : true,
                // Localization
                default_language: restaurant.default_language || "en",
                date_format: restaurant.date_format || "DD/MM/YYYY",
                time_format: restaurant.time_format || "24H",
                // Security
                require_pin_for_void: restaurant.require_pin_for_void !== undefined ? restaurant.require_pin_for_void : true,
                require_pin_for_discount: restaurant.require_pin_for_discount || false,
                require_pin_for_refund: restaurant.require_pin_for_refund !== undefined ? restaurant.require_pin_for_refund : true,
                session_timeout_minutes: restaurant.session_timeout_minutes || 30,
                // Integrations
                pos_integration_enabled: restaurant.pos_integration_enabled || false,
                online_ordering_enabled: restaurant.online_ordering_enabled || false,
                opens_at: formatTime(restaurant.opens_at),
                closes_at: formatTime(restaurant.closes_at),
                logo_url: restaurant.logo_url || "",
                banner_url: restaurant.banner_url || "",
                // Tax Configuration
                taxes: restaurant.taxes || [],
                is_active: restaurant.is_active ?? true,
            });
        } catch (error: any) {
            console.error("Error loading settings:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to load restaurant settings",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value, type } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === "number" ? parseFloat(value) || 0 : value,
        }));
    };

    const handleSwitchChange = (name: string, checked: boolean) => {
        setFormData((prev) => ({
            ...prev,
            [name]: checked,
        }));
    };

    const handleSelectChange = (name: string, value: string) => {
        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    const handlePaymentMethodChange = (method: string, enabled: boolean) => {
        setFormData((prev) => ({
            ...prev,
            payment_methods_enabled: {
                ...prev.payment_methods_enabled,
                [method]: enabled,
            },
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!restaurantId) {
            toast({
                title: "Error",
                description: "Restaurant ID not found",
                variant: "destructive",
            });
            return;
        }

        setSaving(true);

        try {
            // Format time back to HH:mm:ss format
            const formatTimeForDB = (time: string) => {
                return time.length === 5 ? `${time}:00` : time;
            };

            const dataToSave = {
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
                gstin: formData.gstin.trim() || null,
                fssai_number: formData.fssai_number.trim() || null,
                hsn_number: formData.hsn_number.trim() || "996331",
                // Note: Old columns (gst_percentage, is_gst_inclusive, service_charge_percentage, is_service_charge_enabled) are dropped
                // All tax/service charge configuration is now in the 'taxes' JSONB array
                is_gst_enabled: formData.is_gst_enabled,
                currency: formData.currency,
                print_kot_on_save: formData.print_kot_on_save,
                print_bill_on_settle: formData.print_bill_on_settle,
                kot_print_copies: formData.kot_print_copies,
                bill_print_copies: formData.bill_print_copies,
                invoice_prefix: formData.invoice_prefix.trim().toUpperCase(),
                kot_prefix: formData.kot_prefix.trim().toUpperCase(),
                order_prefix: formData.order_prefix.trim().toUpperCase(),
                opens_at: formatTimeForDB(formData.opens_at),
                closes_at: formatTimeForDB(formData.closes_at),
                logo_url: formData.logo_url.trim() || null,
                banner_url: formData.banner_url.trim() || null,
                // Payment Methods
                payment_methods_enabled: formData.payment_methods_enabled,
                // Rounding
                rounding_enabled: formData.rounding_enabled,
                rounding_method: formData.rounding_method,
                rounding_to: formData.rounding_to,
                // Discounts
                discount_enabled: formData.discount_enabled,
                max_discount_percentage: formData.max_discount_percentage,
                max_discount_amount: formData.max_discount_amount,
                require_discount_approval: formData.require_discount_approval,
                discount_approval_threshold: formData.discount_approval_threshold,
                // Discount Security (OTP)
                coupon_discount_enabled: formData.coupon_discount_enabled,
                coupon_discount_otp_required: formData.coupon_discount_otp_required,
                custom_discount_enabled: formData.custom_discount_enabled,
                custom_discount_otp_required: formData.custom_discount_otp_required,
                // Orders
                auto_confirm_orders: formData.auto_confirm_orders,
                require_table_selection: formData.require_table_selection,
                allow_order_modification: formData.allow_order_modification,
                allow_order_cancellation: formData.allow_order_cancellation,
                cancellation_time_limit_minutes: formData.cancellation_time_limit_minutes,
                minimum_order_amount: formData.minimum_order_amount,
                order_timeout_minutes: formData.order_timeout_minutes,
                // Table Management
                table_management_enabled: formData.table_management_enabled,
                allow_table_sharing: formData.allow_table_sharing,
                max_guests_per_table: formData.max_guests_per_table,
                // Receipt
                receipt_footer_text: formData.receipt_footer_text.trim() || null,
                receipt_terms_conditions: formData.receipt_terms_conditions.trim() || null,
                receipt_show_qr_code: formData.receipt_show_qr_code,
                receipt_show_customer_details: formData.receipt_show_customer_details,
                receipt_show_payment_method: formData.receipt_show_payment_method,
                receipt_show_tax_breakdown: formData.receipt_show_tax_breakdown,
                receipt_show_item_wise_tax: formData.receipt_show_item_wise_tax,
                // Delivery & Packaging
                delivery_enabled: formData.delivery_enabled,
                dine_in_enabled: formData.dine_in_enabled,
                takeaway_enabled: formData.takeaway_enabled,
                delivery_charge: formData.delivery_charge,
                free_delivery_above_amount: formData.free_delivery_above_amount,
                packaging_charge: formData.packaging_charge,
                packaging_charge_per_item: formData.packaging_charge_per_item,
                // Tips
                tip_enabled: formData.tip_enabled,
                tip_suggestions: formData.tip_suggestions,
                tip_percentage_default: formData.tip_percentage_default,
                tip_custom_amount_allowed: formData.tip_custom_amount_allowed,
                // Loyalty
                loyalty_program_enabled: formData.loyalty_program_enabled,
                loyalty_points_per_rupee: formData.loyalty_points_per_rupee,
                loyalty_redeem_enabled: formData.loyalty_redeem_enabled,
                loyalty_points_per_rupee_redeem: formData.loyalty_points_per_rupee_redeem,
                // Kitchen Display
                kitchen_display_enabled: formData.kitchen_display_enabled,
                kitchen_auto_refresh_seconds: formData.kitchen_auto_refresh_seconds,
                kitchen_show_preparation_time: formData.kitchen_show_preparation_time,
                kitchen_show_customer_name: formData.kitchen_show_customer_name,
                // Notifications
                notify_on_new_order: formData.notify_on_new_order,
                notify_on_payment_received: formData.notify_on_payment_received,
                notify_on_order_cancelled: formData.notify_on_order_cancelled,
                // Localization
                default_language: formData.default_language,
                date_format: formData.date_format,
                time_format: formData.time_format,
                // Security
                require_pin_for_void: formData.require_pin_for_void,
                require_pin_for_discount: formData.require_pin_for_discount,
                require_pin_for_refund: formData.require_pin_for_refund,
                session_timeout_minutes: formData.session_timeout_minutes,
                // Integrations
                pos_integration_enabled: formData.pos_integration_enabled,
                online_ordering_enabled: formData.online_ordering_enabled,
                // Advanced Tax Configuration
                taxes: formData.taxes || [],
                is_active: formData.is_active,
            };

            const response = await updateRestaurant(restaurantId, dataToSave);

            if (!response.success) {
                throw new Error(response.error || "Failed to update settings");
            }

            // ✅ Sync changes to localStorage "pos_restaurants" immediately
            try {
                const storedPosRestaurants = localStorage.getItem("pos_restaurants");
                if (storedPosRestaurants) {
                    const parsed = JSON.parse(storedPosRestaurants);
                    const index = parsed.findIndex((r: any) =>
                        (r.restaurant && r.restaurant.id === restaurantId) ||
                        (r.restaurant_id === restaurantId)
                    );

                    if (index !== -1 && parsed[index].restaurant) {
                        parsed[index].restaurant = { ...parsed[index].restaurant, ...dataToSave };
                        localStorage.setItem("pos_restaurants", JSON.stringify(parsed));
                        console.log('💾 Settings synced to localStorage [pos_restaurants]');
                    }
                }
            } catch (e) {
                console.error("Error syncing settings to localStorage:", e);
            }

            toast({
                title: "Success",
                description: "Restaurant settings updated successfully",
            });

            // Reload settings
            loadRestaurantSettings();
        } catch (error: any) {
            console.error("Error saving settings:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to save settings",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <POSPermissionGuard module="pos_settings">
                <>
                    <div className="flex items-center justify-center h-full">
                        <div className="text-center">
                            <Loader2 className="w-12 h-12 text-red-500 animate-spin mx-auto mb-4" />
                            <p className="text-slate-600">Loading settings...</p>
                        </div>
                    </div>
                </>
            </POSPermissionGuard>
        );
    }

    return (
        <POSPermissionGuard module="pos_settings">
            <>
                <div className="p-6">
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {/* Header */}
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                                    <Settings className="w-6 h-6 text-red-500" />
                                    Restaurant Settings
                                </h2>
                                <p className="text-slate-600 mt-1">Manage your restaurant configuration</p>
                            </div>
                            <Button
                                type="submit"
                                disabled={saving}
                                className="bg-red-500 hover:bg-red-600 text-white"
                            >
                                {saving ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Saving...
                                    </>
                                ) : (
                                    <>
                                        <Save className="w-4 h-4 mr-2" />
                                        Save Changes
                                    </>
                                )}
                            </Button>
                        </div>

                        {/* Basic Information */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Building2 className="w-5 h-5 text-red-500" />
                                    Basic Information
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="name">Restaurant Name *</Label>
                                        <Input
                                            id="name"
                                            name="name"
                                            value={formData.name}
                                            onChange={handleChange}
                                            required
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="code">Restaurant Code *</Label>
                                        <Input
                                            id="code"
                                            name="code"
                                            value={formData.code}
                                            onChange={handleChange}
                                            className="uppercase border-slate-200 focus:border-red-400"
                                            required
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="type">Restaurant Type</Label>
                                        <Select
                                            value={formData.type}
                                            onValueChange={(value) => handleSelectChange("type", value)}
                                        >
                                            <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                <SelectValue />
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
                                    <div className="space-y-2">
                                        <Label htmlFor="currency">Currency</Label>
                                        <Select
                                            value={formData.currency}
                                            onValueChange={(value) => handleSelectChange("currency", value)}
                                        >
                                            <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="INR">INR (₹)</SelectItem>
                                                <SelectItem value="USD">USD ($)</SelectItem>
                                                <SelectItem value="EUR">EUR (€)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="description">Description</Label>
                                    <Textarea
                                        id="description"
                                        name="description"
                                        value={formData.description}
                                        onChange={handleChange}
                                        rows={3}
                                        className="border-slate-200 focus:border-red-400"
                                    />
                                </div>
                            </CardContent>
                        </Card>

                        {/* Logo Upload */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <ImageIcon className="w-5 h-5 text-red-500" />
                                    Restaurant Logo
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-center gap-4">
                                    {formData.logo_url && (
                                        <div className="flex-shrink-0">
                                            <img
                                                src={formData.logo_url}
                                                alt="Restaurant Logo"
                                                className="w-20 h-20 object-contain border border-slate-200 rounded-lg"
                                            />
                                        </div>
                                    )}
                                    <div className="flex-1 space-y-2">
                                        <Label htmlFor="logo_url">Logo URL</Label>
                                        <Input
                                            id="logo_url"
                                            name="logo_url"
                                            value={formData.logo_url}
                                            onChange={handleChange}
                                            placeholder="Enter logo URL or upload file"
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={async (e) => {
                                                const file = e.target.files?.[0];
                                                if (file && restaurantId) {
                                                    try {
                                                        const fileExt = file.name.split('.').pop();
                                                        const fileName = `${restaurantId}/logo.${fileExt}`;

                                                        const { data, error } = await supabase.storage
                                                            .from('restaurant-assets')
                                                            .upload(fileName, file, { upsert: true });

                                                        if (error) throw error;

                                                        const { data: { publicUrl } } = supabase.storage
                                                            .from('restaurant-assets')
                                                            .getPublicUrl(fileName);

                                                        setFormData(prev => ({ ...prev, logo_url: publicUrl }));

                                                        // Save logo URL to database immediately
                                                        const response = await updateRestaurant(restaurantId, { logo_url: publicUrl });
                                                        if (response.success) {
                                                            toast({ title: "Success", description: "Logo uploaded and saved successfully" });
                                                        } else {
                                                            toast({ title: "Warning", description: "Logo uploaded but not saved to database. Please save settings." });
                                                        }
                                                    } catch (error: any) {
                                                        toast({ title: "Error", description: error.message, variant: "destructive" });
                                                    }
                                                }
                                            }}
                                            className="text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-red-50 file:text-red-700 hover:file:bg-red-100"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Contact Information */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Phone className="w-5 h-5 text-red-500" />
                                    Contact Information
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="phone">Phone Number</Label>
                                        <Input
                                            id="phone"
                                            name="phone"
                                            value={formData.phone}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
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
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Address */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <MapPin className="w-5 h-5 text-red-500" />
                                    Address
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor="address">Street Address</Label>
                                    <Textarea
                                        id="address"
                                        name="address"
                                        value={formData.address}
                                        onChange={handleChange}
                                        rows={2}
                                        className="border-slate-200 focus:border-red-400"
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
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="state">State</Label>
                                        <Input
                                            id="state"
                                            name="state"
                                            value={formData.state}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="pincode">Pincode</Label>
                                        <Input
                                            id="pincode"
                                            name="pincode"
                                            value={formData.pincode}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Tax Configuration */}
                        <Card className="border-red-200 shadow-md overflow-hidden">
                            <CardHeader className="bg-gradient-to-r from-red-50 to-orange-50 border-b border-red-100">
                                <CardTitle className="flex items-center justify-between text-slate-800">
                                    <span className="flex items-center gap-2">
                                        <div className="p-2 bg-red-100 rounded-lg">
                                            <Receipt className="w-5 h-5 text-red-600" />
                                        </div>
                                        <div>
                                            <span className="block text-lg font-bold">Tax Configuration</span>
                                            <span className="text-xs font-normal text-slate-500">Configure multiple taxes for different order types</span>
                                        </div>
                                    </span>
                                    {formData.is_gst_enabled && (
                                        <Button
                                            type="button"
                                            variant="default"
                                            size="sm"
                                            className="bg-red-500 hover:bg-red-600 text-white shadow-md"
                                            onClick={() => {
                                                const newTax = {
                                                    id: `tax_${Date.now()}`,
                                                    tax_type: 'FORWARD' as 'FORWARD' | 'BACKWARD',
                                                    title: '',
                                                    order_types: { delivery: true, pickup: true, dine_in: true } as { delivery: boolean; pickup: boolean; dine_in: boolean },
                                                    type: 'PERCENTAGE' as 'PERCENTAGE' | 'FIXED',
                                                    amount: 0,
                                                    description: '',
                                                    is_active: true
                                                };
                                                setFormData(prev => ({
                                                    ...prev,
                                                    taxes: [...(prev.taxes || []), newTax]
                                                }));
                                            }}
                                        >
                                            <Plus className="w-4 h-4 mr-1" />
                                            Add Tax
                                        </Button>
                                    )}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-6 space-y-6">
                                {/* Master GST Toggle */}
                                <div className="flex items-center justify-between p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl border border-green-200">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-green-100 rounded-lg">
                                            <ToggleLeft className="w-5 h-5 text-green-600" />
                                        </div>
                                        <div>
                                            <Label htmlFor="is_gst_enabled" className="font-semibold text-slate-800">Enable GST/Tax Calculation</Label>
                                            <p className="text-xs text-slate-500 mt-0.5">Master switch to enable tax calculations on orders</p>
                                        </div>
                                    </div>
                                    <Switch
                                        id="is_gst_enabled"
                                        checked={formData.is_gst_enabled}
                                        onCheckedChange={(checked) => handleSwitchChange("is_gst_enabled", checked)}
                                        className="data-[state=checked]:bg-green-500"
                                    />
                                </div>

                                {formData.is_gst_enabled && (
                                    <>
                                        {/* GSTIN, FSSAI and HSN */}
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                                            <div className="space-y-2">
                                                <Label htmlFor="gstin" className="text-sm font-medium text-slate-700">GSTIN Number</Label>
                                                <Input
                                                    id="gstin"
                                                    name="gstin"
                                                    value={formData.gstin}
                                                    onChange={handleChange}
                                                    placeholder="22AAAAA0000A1Z5"
                                                    className="uppercase border-slate-200 focus:border-red-400 bg-white"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="fssai_number" className="text-sm font-medium text-slate-700">FSSAI License Number</Label>
                                                <Input
                                                    id="fssai_number"
                                                    name="fssai_number"
                                                    value={formData.fssai_number}
                                                    onChange={handleChange}
                                                    placeholder="12345678901234"
                                                    className="border-slate-200 focus:border-red-400 bg-white"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="hsn_number" className="text-sm font-medium text-slate-700">HSN Number</Label>
                                                <Input
                                                    id="hsn_number"
                                                    name="hsn_number"
                                                    value={formData.hsn_number}
                                                    onChange={handleChange}
                                                    placeholder="996331"
                                                    className="border-slate-200 focus:border-red-400 bg-white"
                                                />
                                                <p className="text-xs text-slate-500">Default: 996331 (Restaurant Services)</p>
                                            </div>
                                        </div>

                                        {/* Tax List */}
                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between">
                                                <h4 className="font-semibold text-slate-700">Configured Taxes</h4>
                                                <span className="text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-full">
                                                    {(formData.taxes || []).length} tax{(formData.taxes || []).length !== 1 ? 'es' : ''}
                                                </span>
                                            </div>

                                            {(formData.taxes || []).length === 0 ? (
                                                <div className="text-center py-12 bg-gradient-to-b from-slate-50 to-white rounded-xl border-2 border-dashed border-slate-200">
                                                    <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                                        <Receipt className="w-8 h-8 text-slate-300" />
                                                    </div>
                                                    <p className="text-slate-600 font-medium mb-1">No taxes configured</p>
                                                    <p className="text-slate-400 text-sm mb-4">Add taxes like CGST, SGST, VAT, etc.</p>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        className="border-red-300 text-red-600 hover:bg-red-50"
                                                        onClick={() => {
                                                            const newTax = {
                                                                id: `tax_${Date.now()}`,
                                                                tax_type: 'FORWARD' as 'FORWARD' | 'BACKWARD',
                                                                title: '',
                                                                order_types: { delivery: true, pickup: true, dine_in: true } as { delivery: boolean; pickup: boolean; dine_in: boolean },
                                                                type: 'PERCENTAGE' as 'PERCENTAGE' | 'FIXED',
                                                                amount: 0,
                                                                description: '',
                                                                is_active: true
                                                            };
                                                            setFormData(prev => ({
                                                                ...prev,
                                                                taxes: [...(prev.taxes || []), newTax]
                                                            }));
                                                        }}
                                                    >
                                                        <Plus className="w-4 h-4 mr-1" />
                                                        Add Your First Tax
                                                    </Button>
                                                </div>
                                            ) : (
                                                <div className="space-y-4">
                                                    {(formData.taxes || []).map((tax: any, index: number) => (
                                                        <div key={tax.id} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden hover:shadow-md transition-shadow">
                                                            {/* Tax Header */}
                                                            <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100">
                                                                <div className="flex items-center gap-3">
                                                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold ${tax.tax_type === 'FORWARD' ? 'bg-blue-500' : 'bg-purple-500'
                                                                        }`}>
                                                                        {index + 1}
                                                                    </div>
                                                                    <div>
                                                                        <span className="font-semibold text-slate-800">
                                                                            {tax.title || 'Untitled Tax'}
                                                                        </span>
                                                                        <div className="flex items-center gap-2 mt-0.5">
                                                                            <span className={`text-xs px-2 py-0.5 rounded-full ${tax.tax_type === 'FORWARD'
                                                                                ? 'bg-blue-100 text-blue-700'
                                                                                : 'bg-purple-100 text-purple-700'
                                                                                }`}>
                                                                                {tax.tax_type === 'FORWARD' ? 'Forward' : 'Backward'}
                                                                            </span>
                                                                            <span className="text-xs text-slate-500">
                                                                                {tax.amount}{tax.type === 'PERCENTAGE' ? '%' : ' ₹'}
                                                                            </span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    className="text-red-400 hover:text-red-600 hover:bg-red-50"
                                                                    onClick={() => {
                                                                        setFormData(prev => ({
                                                                            ...prev,
                                                                            taxes: (prev.taxes || []).filter((t: any) => t.id !== tax.id)
                                                                        }));
                                                                    }}
                                                                >
                                                                    <Trash2 className="w-4 h-4" />
                                                                </Button>
                                                            </div>

                                                            {/* Tax Form */}
                                                            <div className="p-4">
                                                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                                                    {/* Tax Type (Forward/Backward) */}
                                                                    <div className="space-y-2">
                                                                        <Label className="text-sm font-medium text-slate-700">Tax Type *</Label>
                                                                        <div className="flex gap-2">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setFormData(prev => ({
                                                                                        ...prev,
                                                                                        taxes: (prev.taxes || []).map((t: any) =>
                                                                                            t.id === tax.id ? { ...t, tax_type: 'FORWARD' } : t
                                                                                        )
                                                                                    }));
                                                                                }}
                                                                                className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg border transition-all ${tax.tax_type === 'FORWARD'
                                                                                    ? 'bg-blue-500 text-white border-blue-500 shadow-sm'
                                                                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                                                    }`}
                                                                            >
                                                                                Forward
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setFormData(prev => ({
                                                                                        ...prev,
                                                                                        taxes: (prev.taxes || []).map((t: any) =>
                                                                                            t.id === tax.id ? { ...t, tax_type: 'BACKWARD' } : t
                                                                                        )
                                                                                    }));
                                                                                }}
                                                                                className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg border transition-all ${tax.tax_type === 'BACKWARD'
                                                                                    ? 'bg-purple-500 text-white border-purple-500 shadow-sm'
                                                                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                                                    }`}
                                                                            >
                                                                                Backward
                                                                            </button>
                                                                        </div>
                                                                        <p className="text-xs text-slate-400">Forward: Added on top | Backward: Extracted from price</p>
                                                                    </div>

                                                                    {/* Title */}
                                                                    <div className="space-y-2">
                                                                        <Label className="text-sm font-medium text-slate-700">Tax Title *</Label>
                                                                        <Input
                                                                            value={tax.title}
                                                                            onChange={(e) => {
                                                                                setFormData(prev => ({
                                                                                    ...prev,
                                                                                    taxes: (prev.taxes || []).map((t: any) =>
                                                                                        t.id === tax.id ? { ...t, title: e.target.value } : t
                                                                                    )
                                                                                }));
                                                                            }}
                                                                            placeholder="e.g., CGST, SGST, VAT"
                                                                            className="border-slate-200 focus:border-red-400"
                                                                        />
                                                                    </div>

                                                                    {/* Order Types */}
                                                                    <div className="space-y-2">
                                                                        <Label className="text-sm font-medium text-slate-700">Applicable Order Types *</Label>
                                                                        <div className="flex flex-wrap gap-2">
                                                                            {[
                                                                                { key: 'delivery', label: 'Delivery' },
                                                                                { key: 'pickup', label: 'Pick Up' },
                                                                                { key: 'dine_in', label: 'Dine In' }
                                                                            ].map(orderType => (
                                                                                <button
                                                                                    key={orderType.key}
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setFormData(prev => ({
                                                                                            ...prev,
                                                                                            taxes: (prev.taxes || []).map((t: any) =>
                                                                                                t.id === tax.id
                                                                                                    ? { ...t, order_types: { ...t.order_types, [orderType.key]: !t.order_types?.[orderType.key] } }
                                                                                                    : t
                                                                                            )
                                                                                        }));
                                                                                    }}
                                                                                    className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-all ${tax.order_types?.[orderType.key]
                                                                                        ? 'bg-green-500 text-white border-green-500'
                                                                                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                                                                        }`}
                                                                                >
                                                                                    {tax.order_types?.[orderType.key] ? '✓ ' : ''}{orderType.label}
                                                                                </button>
                                                                            ))}
                                                                        </div>
                                                                    </div>

                                                                    {/* Type (Percentage/Fixed) */}
                                                                    <div className="space-y-2">
                                                                        <Label className="text-sm font-medium text-slate-700">Calculation Type</Label>
                                                                        <div className="flex gap-2">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setFormData(prev => ({
                                                                                        ...prev,
                                                                                        taxes: (prev.taxes || []).map((t: any) =>
                                                                                            t.id === tax.id ? { ...t, type: 'PERCENTAGE' } : t
                                                                                        )
                                                                                    }));
                                                                                }}
                                                                                className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg border transition-all ${tax.type === 'PERCENTAGE'
                                                                                    ? 'bg-green-500 text-white border-green-500 shadow-sm'
                                                                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                                                    }`}
                                                                            >
                                                                                <Percent className="w-3 h-3 inline mr-1" />
                                                                                Percentage
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setFormData(prev => ({
                                                                                        ...prev,
                                                                                        taxes: (prev.taxes || []).map((t: any) =>
                                                                                            t.id === tax.id ? { ...t, type: 'FIXED' } : t
                                                                                        )
                                                                                    }));
                                                                                }}
                                                                                className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg border transition-all ${tax.type === 'FIXED'
                                                                                    ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                                                                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                                                    }`}
                                                                            >
                                                                                ₹ Fixed
                                                                            </button>
                                                                        </div>
                                                                    </div>

                                                                    {/* Amount */}
                                                                    <div className="space-y-2">
                                                                        <Label className="text-sm font-medium text-slate-700">
                                                                            Amount * <span className="text-slate-400">({tax.type === 'PERCENTAGE' ? '%' : '₹'})</span>
                                                                        </Label>
                                                                        <div className="relative">
                                                                            <Input
                                                                                type="number"
                                                                                step="0.01"
                                                                                min="0"
                                                                                value={tax.amount}
                                                                                onChange={(e) => {
                                                                                    setFormData(prev => ({
                                                                                        ...prev,
                                                                                        taxes: (prev.taxes || []).map((t: any) =>
                                                                                            t.id === tax.id ? { ...t, amount: parseFloat(e.target.value) || 0 } : t
                                                                                        )
                                                                                    }));
                                                                                }}
                                                                                placeholder={tax.type === 'PERCENTAGE' ? '2.5' : '50'}
                                                                                className="border-slate-200 focus:border-red-400 pr-8"
                                                                            />
                                                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                                                                                {tax.type === 'PERCENTAGE' ? '%' : '₹'}
                                                                            </span>
                                                                        </div>
                                                                    </div>

                                                                    {/* Description */}
                                                                    <div className="space-y-2">
                                                                        <Label className="text-sm font-medium text-slate-700">Description <span className="text-slate-400">(optional)</span></Label>
                                                                        <Input
                                                                            value={tax.description || ''}
                                                                            onChange={(e) => {
                                                                                setFormData(prev => ({
                                                                                    ...prev,
                                                                                    taxes: (prev.taxes || []).map((t: any) =>
                                                                                        t.id === tax.id ? { ...t, description: e.target.value } : t
                                                                                    )
                                                                                }));
                                                                            }}
                                                                            placeholder="e.g., Central GST at 2.5%"
                                                                            className="border-slate-200 focus:border-red-400"
                                                                        />
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}
                            </CardContent>
                        </Card>

                        {/* Payment Methods */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <CreditCard className="w-5 h-5 text-red-500" />
                                    Payment Methods
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <p className="text-sm text-slate-600 mb-4">Enable payment methods available at your restaurant</p>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {[
                                        { key: "cash", label: "Cash" },
                                        { key: "card", label: "Card" },
                                        { key: "upi", label: "UPI" },
                                        { key: "gpay", label: "G Pay" },
                                        { key: "wallet", label: "Wallet" },
                                        { key: "bank_transfer", label: "Bank Transfer" },
                                        { key: "credit", label: "Credit" },
                                        { key: "food_coupon", label: "Food Coupon" },
                                        { key: "Other [G pay ]", label: "Other (G Pay)" },
                                    ].map((method) => (
                                        <div key={method.key} className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <Label htmlFor={`payment_${method.key}`}>{method.label}</Label>
                                            <Switch
                                                id={`payment_${method.key}`}
                                                checked={formData.payment_methods_enabled[method.key as keyof typeof formData.payment_methods_enabled] || false}
                                                onCheckedChange={(checked) => handlePaymentMethodChange(method.key, checked)}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>

                        {/* Rounding Settings */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Percent className="w-5 h-5 text-red-500" />
                                    Rounding Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg mb-4">
                                    <div>
                                        <Label htmlFor="rounding_enabled">Enable Rounding</Label>
                                        <p className="text-xs text-slate-600">Round final bill amount</p>
                                    </div>
                                    <Switch
                                        id="rounding_enabled"
                                        checked={formData.rounding_enabled}
                                        onCheckedChange={(checked) => handleSwitchChange("rounding_enabled", checked)}
                                    />
                                </div>
                                {formData.rounding_enabled && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="rounding_method">Rounding Method</Label>
                                            <Select
                                                value={formData.rounding_method}
                                                onValueChange={(value) => handleSelectChange("rounding_method", value)}
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="NONE">None</SelectItem>
                                                    <SelectItem value="ROUND_UP">Round Up</SelectItem>
                                                    <SelectItem value="ROUND_DOWN">Round Down</SelectItem>
                                                    <SelectItem value="ROUND_NEAREST">Round Nearest</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="rounding_to">Round To</Label>
                                            <Input
                                                id="rounding_to"
                                                name="rounding_to"
                                                type="number"
                                                step="0.01"
                                                value={formData.rounding_to}
                                                onChange={handleChange}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Discount Settings */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Percent className="w-5 h-5 text-red-500" />
                                    Discount Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg mb-4">
                                    <div>
                                        <Label htmlFor="discount_enabled">Enable Discounts</Label>
                                        <p className="text-xs text-slate-600">Allow discounts on orders</p>
                                    </div>
                                    <Switch
                                        id="discount_enabled"
                                        checked={formData.discount_enabled}
                                        onCheckedChange={(checked) => handleSwitchChange("discount_enabled", checked)}
                                    />
                                </div>
                                {formData.discount_enabled && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="max_discount_percentage">Max Discount %</Label>
                                            <Input
                                                id="max_discount_percentage"
                                                name="max_discount_percentage"
                                                type="number"
                                                step="0.01"
                                                value={formData.max_discount_percentage}
                                                onChange={handleChange}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="max_discount_amount">Max Discount Amount (₹)</Label>
                                            <Input
                                                id="max_discount_amount"
                                                name="max_discount_amount"
                                                type="number"
                                                step="0.01"
                                                value={formData.max_discount_amount}
                                                onChange={handleChange}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg col-span-2">
                                            <div>
                                                <Label htmlFor="require_discount_approval">Require Approval</Label>
                                                <p className="text-xs text-slate-600">Require manager approval for discounts</p>
                                            </div>
                                            <Switch
                                                id="require_discount_approval"
                                                checked={formData.require_discount_approval}
                                                onCheckedChange={(checked) => handleSwitchChange("require_discount_approval", checked)}
                                            />
                                        </div>
                                        {formData.require_discount_approval && (
                                            <div className="space-y-2">
                                                <Label htmlFor="discount_approval_threshold">Approval Threshold %</Label>
                                                <Input
                                                    id="discount_approval_threshold"
                                                    name="discount_approval_threshold"
                                                    type="number"
                                                    step="0.01"
                                                    value={formData.discount_approval_threshold}
                                                    onChange={handleChange}
                                                    className="border-slate-200 focus:border-red-400"
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Discount Security (OTP) Settings */}
                        {formData.discount_enabled && (
                            <Card className="border-purple-200 shadow-md">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-slate-800">
                                        <Lock className="w-5 h-5 text-purple-500" />
                                        Discount Security (OTP)
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <p className="text-sm text-slate-600 mb-4">
                                        Configure PIN + OTP verification for coupon and custom discounts. When OTP is required,
                                        POS Admin users with OTP permission will receive verification codes via email.
                                    </p>

                                    {/* Coupon Discount */}
                                    <div className="border rounded-lg p-4 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label htmlFor="coupon_discount_enabled" className="font-medium">Coupon Code Discounts</Label>
                                                <p className="text-xs text-slate-600">Allow applying discount coupons</p>
                                            </div>
                                            <Switch
                                                id="coupon_discount_enabled"
                                                checked={formData.coupon_discount_enabled}
                                                onCheckedChange={(checked) => handleSwitchChange("coupon_discount_enabled", checked)}
                                            />
                                        </div>
                                        {formData.coupon_discount_enabled && (
                                            <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                                                <div>
                                                    <Label htmlFor="coupon_discount_otp_required" className="text-sm">Require OTP Verification</Label>
                                                    <p className="text-xs text-slate-600">Sends OTP to admin email for approval</p>
                                                </div>
                                                <Switch
                                                    id="coupon_discount_otp_required"
                                                    checked={formData.coupon_discount_otp_required}
                                                    onCheckedChange={(checked) => handleSwitchChange("coupon_discount_otp_required", checked)}
                                                />
                                            </div>
                                        )}
                                    </div>

                                    {/* Custom Discount */}
                                    <div className="border rounded-lg p-4 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label htmlFor="custom_discount_enabled" className="font-medium">Custom Discounts</Label>
                                                <p className="text-xs text-slate-600">Allow manual percentage/amount discounts</p>
                                            </div>
                                            <Switch
                                                id="custom_discount_enabled"
                                                checked={formData.custom_discount_enabled}
                                                onCheckedChange={(checked) => handleSwitchChange("custom_discount_enabled", checked)}
                                            />
                                        </div>
                                        {formData.custom_discount_enabled && (
                                            <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                                                <div>
                                                    <Label htmlFor="custom_discount_otp_required" className="text-sm">Require OTP Verification</Label>
                                                    <p className="text-xs text-slate-600">Sends OTP to admin email for approval</p>
                                                </div>
                                                <Switch
                                                    id="custom_discount_otp_required"
                                                    checked={formData.custom_discount_otp_required}
                                                    onCheckedChange={(checked) => handleSwitchChange("custom_discount_otp_required", checked)}
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                                        <p className="text-xs text-amber-800">
                                            <strong>Note:</strong> To receive OTP emails, POS Admin users must have the "Receive Discount OTP"
                                            permission enabled in POS User settings.
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>
                        )}

                        {/* Order Settings */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <ShoppingCart className="w-5 h-5 text-red-500" />
                                    Order Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="auto_confirm_orders">Auto Confirm Orders</Label>
                                            <p className="text-xs text-slate-600">Automatically confirm new orders</p>
                                        </div>
                                        <Switch
                                            id="auto_confirm_orders"
                                            checked={formData.auto_confirm_orders}
                                            onCheckedChange={(checked) => handleSwitchChange("auto_confirm_orders", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="require_table_selection">Require Table Selection</Label>
                                            <p className="text-xs text-slate-600">Must select table before ordering</p>
                                        </div>
                                        <Switch
                                            id="require_table_selection"
                                            checked={formData.require_table_selection}
                                            onCheckedChange={(checked) => handleSwitchChange("require_table_selection", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="allow_order_modification">Allow Order Modification</Label>
                                            <p className="text-xs text-slate-600">Allow editing orders after creation</p>
                                        </div>
                                        <Switch
                                            id="allow_order_modification"
                                            checked={formData.allow_order_modification}
                                            onCheckedChange={(checked) => handleSwitchChange("allow_order_modification", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="allow_order_cancellation">Allow Order Cancellation</Label>
                                            <p className="text-xs text-slate-600">Allow canceling orders</p>
                                        </div>
                                        <Switch
                                            id="allow_order_cancellation"
                                            checked={formData.allow_order_cancellation}
                                            onCheckedChange={(checked) => handleSwitchChange("allow_order_cancellation", checked)}
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="minimum_order_amount">Minimum Order Amount (₹)</Label>
                                        <Input
                                            id="minimum_order_amount"
                                            name="minimum_order_amount"
                                            type="number"
                                            step="0.01"
                                            value={formData.minimum_order_amount}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="cancellation_time_limit_minutes">Cancellation Time Limit (min)</Label>
                                        <Input
                                            id="cancellation_time_limit_minutes"
                                            name="cancellation_time_limit_minutes"
                                            type="number"
                                            value={formData.cancellation_time_limit_minutes}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="order_timeout_minutes">Order Timeout (min)</Label>
                                        <Input
                                            id="order_timeout_minutes"
                                            name="order_timeout_minutes"
                                            type="number"
                                            value={formData.order_timeout_minutes}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Table Management */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Users className="w-5 h-5 text-red-500" />
                                    Table Management
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="table_management_enabled">Enable Table Management</Label>
                                            <p className="text-xs text-slate-600">Enable table selection and management</p>
                                        </div>
                                        <Switch
                                            id="table_management_enabled"
                                            checked={formData.table_management_enabled}
                                            onCheckedChange={(checked) => handleSwitchChange("table_management_enabled", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="allow_table_sharing">Allow Table Sharing</Label>
                                            <p className="text-xs text-slate-600">Allow multiple orders on same table</p>
                                        </div>
                                        <Switch
                                            id="allow_table_sharing"
                                            checked={formData.allow_table_sharing}
                                            onCheckedChange={(checked) => handleSwitchChange("allow_table_sharing", checked)}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="max_guests_per_table">Max Guests Per Table</Label>
                                        <Input
                                            id="max_guests_per_table"
                                            name="max_guests_per_table"
                                            type="number"
                                            value={formData.max_guests_per_table}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Receipt Settings */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Receipt className="w-5 h-5 text-red-500" />
                                    Receipt Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor="receipt_footer_text">Footer Text</Label>
                                    <Textarea
                                        id="receipt_footer_text"
                                        name="receipt_footer_text"
                                        value={formData.receipt_footer_text}
                                        onChange={handleChange}
                                        rows={2}
                                        placeholder="Thank you for visiting!"
                                        className="border-slate-200 focus:border-red-400"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="receipt_terms_conditions">Terms & Conditions</Label>
                                    <Textarea
                                        id="receipt_terms_conditions"
                                        name="receipt_terms_conditions"
                                        value={formData.receipt_terms_conditions}
                                        onChange={handleChange}
                                        rows={3}
                                        placeholder="Terms and conditions text..."
                                        className="border-slate-200 focus:border-red-400"
                                    />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="receipt_show_qr_code">Show QR Code</Label>
                                            <p className="text-xs text-slate-600">Display QR code on receipt</p>
                                        </div>
                                        <Switch
                                            id="receipt_show_qr_code"
                                            checked={formData.receipt_show_qr_code}
                                            onCheckedChange={(checked) => handleSwitchChange("receipt_show_qr_code", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="receipt_show_customer_details">Show Customer Details</Label>
                                            <p className="text-xs text-slate-600">Display customer info on receipt</p>
                                        </div>
                                        <Switch
                                            id="receipt_show_customer_details"
                                            checked={formData.receipt_show_customer_details}
                                            onCheckedChange={(checked) => handleSwitchChange("receipt_show_customer_details", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="receipt_show_payment_method">Show Payment Method</Label>
                                            <p className="text-xs text-slate-600">Display payment method on receipt</p>
                                        </div>
                                        <Switch
                                            id="receipt_show_payment_method"
                                            checked={formData.receipt_show_payment_method}
                                            onCheckedChange={(checked) => handleSwitchChange("receipt_show_payment_method", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="receipt_show_tax_breakdown">Show Tax Breakdown</Label>
                                            <p className="text-xs text-slate-600">Display detailed tax information</p>
                                        </div>
                                        <Switch
                                            id="receipt_show_tax_breakdown"
                                            checked={formData.receipt_show_tax_breakdown}
                                            onCheckedChange={(checked) => handleSwitchChange("receipt_show_tax_breakdown", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="receipt_show_item_wise_tax">Show Item-wise Tax</Label>
                                            <p className="text-xs text-slate-600">Display tax for each item</p>
                                        </div>
                                        <Switch
                                            id="receipt_show_item_wise_tax"
                                            checked={formData.receipt_show_item_wise_tax}
                                            onCheckedChange={(checked) => handleSwitchChange("receipt_show_item_wise_tax", checked)}
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Delivery & Packaging */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Package className="w-5 h-5 text-red-500" />
                                    Order Types & Delivery
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <p className="text-sm text-slate-600 mb-4">Enable order types available at your restaurant</p>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="dine_in_enabled">Dine In</Label>
                                            <p className="text-xs text-slate-600">Enable dine-in orders</p>
                                        </div>
                                        <Switch
                                            id="dine_in_enabled"
                                            checked={formData.dine_in_enabled}
                                            onCheckedChange={(checked) => handleSwitchChange("dine_in_enabled", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="takeaway_enabled">Takeaway</Label>
                                            <p className="text-xs text-slate-600">Enable takeaway orders</p>
                                        </div>
                                        <Switch
                                            id="takeaway_enabled"
                                            checked={formData.takeaway_enabled}
                                            onCheckedChange={(checked) => handleSwitchChange("takeaway_enabled", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="delivery_enabled">Delivery</Label>
                                            <p className="text-xs text-slate-600">Enable delivery orders</p>
                                        </div>
                                        <Switch
                                            id="delivery_enabled"
                                            checked={formData.delivery_enabled}
                                            onCheckedChange={(checked) => handleSwitchChange("delivery_enabled", checked)}
                                        />
                                    </div>
                                </div>
                                {formData.delivery_enabled && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="delivery_charge">Delivery Charge (₹)</Label>
                                            <Input
                                                id="delivery_charge"
                                                name="delivery_charge"
                                                type="number"
                                                step="0.01"
                                                value={formData.delivery_charge}
                                                onChange={handleChange}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="free_delivery_above_amount">Free Delivery Above (₹)</Label>
                                            <Input
                                                id="free_delivery_above_amount"
                                                name="free_delivery_above_amount"
                                                type="number"
                                                step="0.01"
                                                value={formData.free_delivery_above_amount}
                                                onChange={handleChange}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="packaging_charge">Packaging Charge (₹)</Label>
                                            <Input
                                                id="packaging_charge"
                                                name="packaging_charge"
                                                type="number"
                                                step="0.01"
                                                value={formData.packaging_charge}
                                                onChange={handleChange}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="packaging_charge_per_item">Packaging Charge Per Item</Label>
                                                <p className="text-xs text-slate-600">Charge per item instead of order</p>
                                            </div>
                                            <Switch
                                                id="packaging_charge_per_item"
                                                checked={formData.packaging_charge_per_item}
                                                onCheckedChange={(checked) => handleSwitchChange("packaging_charge_per_item", checked)}
                                            />
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Tip Settings */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Gift className="w-5 h-5 text-red-500" />
                                    Tip Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg mb-4">
                                    <div>
                                        <Label htmlFor="tip_enabled">Enable Tips</Label>
                                        <p className="text-xs text-slate-600">Allow tips on bills</p>
                                    </div>
                                    <Switch
                                        id="tip_enabled"
                                        checked={formData.tip_enabled}
                                        onCheckedChange={(checked) => handleSwitchChange("tip_enabled", checked)}
                                    />
                                </div>
                                {formData.tip_enabled && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="tip_percentage_default">Default Tip %</Label>
                                            <Input
                                                id="tip_percentage_default"
                                                name="tip_percentage_default"
                                                type="number"
                                                step="0.01"
                                                value={formData.tip_percentage_default}
                                                onChange={handleChange}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="tip_custom_amount_allowed">Allow Custom Amount</Label>
                                                <p className="text-xs text-slate-600">Allow custom tip amounts</p>
                                            </div>
                                            <Switch
                                                id="tip_custom_amount_allowed"
                                                checked={formData.tip_custom_amount_allowed}
                                                onCheckedChange={(checked) => handleSwitchChange("tip_custom_amount_allowed", checked)}
                                            />
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Loyalty Program */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Gift className="w-5 h-5 text-red-500" />
                                    Loyalty Program
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg mb-4">
                                    <div>
                                        <Label htmlFor="loyalty_program_enabled">Enable Loyalty Program</Label>
                                        <p className="text-xs text-slate-600">Enable points-based loyalty program</p>
                                    </div>
                                    <Switch
                                        id="loyalty_program_enabled"
                                        checked={formData.loyalty_program_enabled}
                                        onCheckedChange={(checked) => handleSwitchChange("loyalty_program_enabled", checked)}
                                    />
                                </div>
                                {formData.loyalty_program_enabled && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="loyalty_points_per_rupee">Points Per Rupee</Label>
                                            <Input
                                                id="loyalty_points_per_rupee"
                                                name="loyalty_points_per_rupee"
                                                type="number"
                                                step="0.01"
                                                value={formData.loyalty_points_per_rupee}
                                                onChange={handleChange}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="loyalty_redeem_enabled">Enable Redemption</Label>
                                                <p className="text-xs text-slate-600">Allow redeeming points</p>
                                            </div>
                                            <Switch
                                                id="loyalty_redeem_enabled"
                                                checked={formData.loyalty_redeem_enabled}
                                                onCheckedChange={(checked) => handleSwitchChange("loyalty_redeem_enabled", checked)}
                                            />
                                        </div>
                                        {formData.loyalty_redeem_enabled && (
                                            <div className="space-y-2">
                                                <Label htmlFor="loyalty_points_per_rupee_redeem">Points Per Rupee (Redeem)</Label>
                                                <Input
                                                    id="loyalty_points_per_rupee_redeem"
                                                    name="loyalty_points_per_rupee_redeem"
                                                    type="number"
                                                    step="0.01"
                                                    value={formData.loyalty_points_per_rupee_redeem}
                                                    onChange={handleChange}
                                                    className="border-slate-200 focus:border-red-400"
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Kitchen Display */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <ChefHat className="w-5 h-5 text-red-500" />
                                    Kitchen Display Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg mb-4">
                                    <div>
                                        <Label htmlFor="kitchen_display_enabled">Enable Kitchen Display</Label>
                                        <p className="text-xs text-slate-600">Enable kitchen display system</p>
                                    </div>
                                    <Switch
                                        id="kitchen_display_enabled"
                                        checked={formData.kitchen_display_enabled}
                                        onCheckedChange={(checked) => handleSwitchChange("kitchen_display_enabled", checked)}
                                    />
                                </div>
                                {formData.kitchen_display_enabled && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="kitchen_auto_refresh_seconds">Auto Refresh (seconds)</Label>
                                            <Input
                                                id="kitchen_auto_refresh_seconds"
                                                name="kitchen_auto_refresh_seconds"
                                                type="number"
                                                value={formData.kitchen_auto_refresh_seconds}
                                                onChange={handleChange}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="kitchen_show_preparation_time">Show Preparation Time</Label>
                                                <p className="text-xs text-slate-600">Display estimated prep time</p>
                                            </div>
                                            <Switch
                                                id="kitchen_show_preparation_time"
                                                checked={formData.kitchen_show_preparation_time}
                                                onCheckedChange={(checked) => handleSwitchChange("kitchen_show_preparation_time", checked)}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="kitchen_show_customer_name">Show Customer Name</Label>
                                                <p className="text-xs text-slate-600">Display customer name on KDS</p>
                                            </div>
                                            <Switch
                                                id="kitchen_show_customer_name"
                                                checked={formData.kitchen_show_customer_name}
                                                onCheckedChange={(checked) => handleSwitchChange("kitchen_show_customer_name", checked)}
                                            />
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Notifications */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Bell className="w-5 h-5 text-red-500" />
                                    Notification Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="notify_on_new_order">Notify on New Order</Label>
                                            <p className="text-xs text-slate-600">Send notification for new orders</p>
                                        </div>
                                        <Switch
                                            id="notify_on_new_order"
                                            checked={formData.notify_on_new_order}
                                            onCheckedChange={(checked) => handleSwitchChange("notify_on_new_order", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="notify_on_payment_received">Notify on Payment</Label>
                                            <p className="text-xs text-slate-600">Send notification when payment received</p>
                                        </div>
                                        <Switch
                                            id="notify_on_payment_received"
                                            checked={formData.notify_on_payment_received}
                                            onCheckedChange={(checked) => handleSwitchChange("notify_on_payment_received", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="notify_on_order_cancelled">Notify on Cancellation</Label>
                                            <p className="text-xs text-slate-600">Send notification for cancelled orders</p>
                                        </div>
                                        <Switch
                                            id="notify_on_order_cancelled"
                                            checked={formData.notify_on_order_cancelled}
                                            onCheckedChange={(checked) => handleSwitchChange("notify_on_order_cancelled", checked)}
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Localization */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Globe className="w-5 h-5 text-red-500" />
                                    Localization
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="default_language">Default Language</Label>
                                        <Select
                                            value={formData.default_language}
                                            onValueChange={(value) => handleSelectChange("default_language", value)}
                                        >
                                            <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="en">English</SelectItem>
                                                <SelectItem value="hi">Hindi</SelectItem>
                                                <SelectItem value="mr">Marathi</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="date_format">Date Format</Label>
                                        <Select
                                            value={formData.date_format}
                                            onValueChange={(value) => handleSelectChange("date_format", value)}
                                        >
                                            <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                                                <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                                                <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="time_format">Time Format</Label>
                                        <Select
                                            value={formData.time_format}
                                            onValueChange={(value) => handleSelectChange("time_format", value)}
                                        >
                                            <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="12H">12 Hour</SelectItem>
                                                <SelectItem value="24H">24 Hour</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Security */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Shield className="w-5 h-5 text-red-500" />
                                    Security Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="require_pin_for_void">Require PIN for Void</Label>
                                            <p className="text-xs text-slate-600">Require PIN to void items</p>
                                        </div>
                                        <Switch
                                            id="require_pin_for_void"
                                            checked={formData.require_pin_for_void}
                                            onCheckedChange={(checked) => handleSwitchChange("require_pin_for_void", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="require_pin_for_discount">Require PIN for Discount</Label>
                                            <p className="text-xs text-slate-600">Require PIN to apply discounts</p>
                                        </div>
                                        <Switch
                                            id="require_pin_for_discount"
                                            checked={formData.require_pin_for_discount}
                                            onCheckedChange={(checked) => handleSwitchChange("require_pin_for_discount", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="require_pin_for_refund">Require PIN for Refund</Label>
                                            <p className="text-xs text-slate-600">Require PIN to process refunds</p>
                                        </div>
                                        <Switch
                                            id="require_pin_for_refund"
                                            checked={formData.require_pin_for_refund}
                                            onCheckedChange={(checked) => handleSwitchChange("require_pin_for_refund", checked)}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="session_timeout_minutes">Session Timeout (minutes)</Label>
                                        <Input
                                            id="session_timeout_minutes"
                                            name="session_timeout_minutes"
                                            type="number"
                                            value={formData.session_timeout_minutes}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Integrations */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Settings className="w-5 h-5 text-red-500" />
                                    Integrations
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="pos_integration_enabled">POS Integration</Label>
                                            <p className="text-xs text-slate-600">Enable external POS integration</p>
                                        </div>
                                        <Switch
                                            id="pos_integration_enabled"
                                            checked={formData.pos_integration_enabled}
                                            onCheckedChange={(checked) => handleSwitchChange("pos_integration_enabled", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="online_ordering_enabled">Online Ordering</Label>
                                            <p className="text-xs text-slate-600">Enable online ordering integration</p>
                                        </div>
                                        <Switch
                                            id="online_ordering_enabled"
                                            checked={formData.online_ordering_enabled}
                                            onCheckedChange={(checked) => handleSwitchChange("online_ordering_enabled", checked)}
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Operating Hours */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Clock className="w-5 h-5 text-red-500" />
                                    Operating Hours
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="opens_at">Opens At</Label>
                                        <Input
                                            id="opens_at"
                                            name="opens_at"
                                            type="time"
                                            value={formData.opens_at}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="closes_at">Closes At</Label>
                                        <Input
                                            id="closes_at"
                                            name="closes_at"
                                            type="time"
                                            value={formData.closes_at}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Print Settings */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Printer className="w-5 h-5 text-red-500" />
                                    Print Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="print_kot_on_save">Print KOT on Save</Label>
                                            <p className="text-xs text-slate-600">Auto-print KOT when order is saved</p>
                                        </div>
                                        <Switch
                                            id="print_kot_on_save"
                                            checked={formData.print_kot_on_save}
                                            onCheckedChange={(checked) => handleSwitchChange("print_kot_on_save", checked)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="print_bill_on_settle">Print Bill on Settle</Label>
                                            <p className="text-xs text-slate-600">Auto-print bill when payment is settled</p>
                                        </div>
                                        <Switch
                                            id="print_bill_on_settle"
                                            checked={formData.print_bill_on_settle}
                                            onCheckedChange={(checked) => handleSwitchChange("print_bill_on_settle", checked)}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="kot_print_copies">KOT Print Copies</Label>
                                        <Input
                                            id="kot_print_copies"
                                            name="kot_print_copies"
                                            type="number"
                                            min="1"
                                            value={formData.kot_print_copies}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="bill_print_copies">Bill Print Copies</Label>
                                        <Input
                                            id="bill_print_copies"
                                            name="bill_print_copies"
                                            type="number"
                                            min="1"
                                            value={formData.bill_print_copies}
                                            onChange={handleChange}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Document Sequences & Prefixes */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <Receipt className="w-5 h-5 text-red-500" />
                                    Document Sequences (Invoice Numbers)
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* Invoice Sequence (Backend Managed) */}
                                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                                    <div className="flex justify-between items-center border-b pb-2">
                                        <h3 className="font-semibold text-slate-900">Invoice Sequence (Bills)</h3>
                                        <span className="text-xs px-2 py-1 bg-green-100 text-green-700 rounded-full font-medium">Auto-Generated</span>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-1">
                                            <Label>Prefix</Label>
                                            <Input
                                                className="bg-white uppercase"
                                                defaultValue={sequences.find(s => s.type === 'INVOICE')?.prefix || 'INV-'}
                                                onBlur={(e) => updateSequence('INVOICE', { prefix: e.target.value.toUpperCase() })}
                                                placeholder="INV-"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label>Next Number (Starting Point)</Label>
                                            <p className="text-xs text-slate-500 mb-1">Set the number for the next bill to start from (e.g., 32)</p>
                                            <div className="flex gap-2 items-center">
                                                <Input
                                                    type="number"
                                                    className="bg-white"
                                                    defaultValue={(sequences.find(s => s.type === 'INVOICE')?.current_value || 0) + 1}
                                                    onBlur={(e) => {
                                                        const val = parseInt(e.target.value);
                                                        if (!isNaN(val) && val > 0) {
                                                            // Set current_value to (desired_number - 1) so next bill will be the desired number
                                                            updateSequence('INVOICE', { current_value: val - 1 });
                                                        }
                                                    }}
                                                    placeholder="32"
                                                    min="1"
                                                />
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="outline"
                                                    className="h-10 w-10 shrink-0 bg-white"
                                                    title="Reset to 1"
                                                    onClick={() => {
                                                        if (confirm("Are you sure you want to reset the invoice counter to 1? Ensure you have changed the prefix to avoid duplicates.")) {
                                                            updateSequence('INVOICE', { current_value: 0 });
                                                        }
                                                    }}
                                                >
                                                    <RotateCcw className="h-4 w-4" />
                                                </Button>
                                            </div>
                                            <p className="text-xs text-slate-500 mt-1">
                                                Next bill will be: <span className="font-mono font-medium text-slate-700">{sequences.find(s => s.type === 'INVOICE')?.prefix || 'BILL-'}YYYYMMDD-{(() => {
                                                    const invoiceSeq = sequences.find(s => s.type === 'INVOICE');
                                                    const currentValue = invoiceSeq?.current_value ?? 0;
                                                    const nextValue = Number(currentValue) + 1;
                                                    const padding = invoiceSeq?.padding ?? 4;
                                                    return String(nextValue).padStart(padding, '0');
                                                })()}</span>
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Other Prefixes (Legacy) */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="kot_prefix">KOT Prefix (Kitchen Tickets)</Label>
                                        <Input
                                            id="kot_prefix"
                                            name="kot_prefix"
                                            value={formData.kot_prefix}
                                            onChange={handleChange}
                                            className="uppercase border-slate-200 focus:border-red-400"
                                            maxLength={10}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="order_prefix">Order Prefix (Internal)</Label>
                                        <Input
                                            id="order_prefix"
                                            name="order_prefix"
                                            value={formData.order_prefix}
                                            onChange={handleChange}
                                            className="uppercase border-slate-200 focus:border-red-400"
                                            maxLength={10}
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Images */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-slate-800">
                                    <ImageIcon className="w-5 h-5 text-red-500" />
                                    Images
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="logo_url">Logo URL</Label>
                                        <Input
                                            id="logo_url"
                                            name="logo_url"
                                            value={formData.logo_url}
                                            onChange={handleChange}
                                            placeholder="https://example.com/logo.png"
                                            className="border-slate-200 focus:border-red-400"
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
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Status */}
                        <Card className="border-red-200 shadow-md">
                            <CardHeader>
                                <CardTitle className="text-slate-800">Status</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                    <div>
                                        <Label htmlFor="is_active">Active Status</Label>
                                        <p className="text-xs text-slate-600">Enable to make restaurant live</p>
                                    </div>
                                    <Switch
                                        id="is_active"
                                        checked={formData.is_active}
                                        onCheckedChange={(checked) => handleSwitchChange("is_active", checked)}
                                    />
                                </div>
                            </CardContent>
                        </Card>

                        {/* Save Button */}
                        <div className="flex justify-end gap-3 pt-4 border-t border-red-200">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => navigate("/pos/terminal")}
                                className="border-slate-300"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={saving}
                                className="bg-red-500 hover:bg-red-600 text-white"
                            >
                                {saving ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Saving...
                                    </>
                                ) : (
                                    <>
                                        <Save className="w-4 h-4 mr-2" />
                                        Save Changes
                                    </>
                                )}
                            </Button>
                        </div>
                    </form>
                </div >
            </>
        </POSPermissionGuard>
    );
};

export default POSSettings;
