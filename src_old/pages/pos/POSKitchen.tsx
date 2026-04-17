import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { ChefHat, Settings, Edit, Plus, Loader2, Save, X, Clock, Building2, Layers } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import {
    getKitchenForRestaurant,
    upsertKitchen,
    getKitchenDepartments,
    Kitchen,
    KitchenDepartment,
} from "@/services/posApi";
import { Badge } from "@/components/ui/badge";

const POSKitchen = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [kitchen, setKitchen] = useState<Kitchen | null>(null);
    const [departments, setDepartments] = useState<KitchenDepartment[]>([]);
    const [editingKitchen, setEditingKitchen] = useState(false);
    const [formData, setFormData] = useState({
        name: "",
        code: "",
        description: "",
        auto_accept_orders: false,
        default_prep_time_minutes: 15,
        opens_at: "09:00",
        closes_at: "23:00",
        is_active: true,
    });

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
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

            // Load kitchen
            const kitchenData = await getKitchenForRestaurant(restaurantData.id);
            if (kitchenData) {
                setKitchen(kitchenData);
                setFormData({
                    name: kitchenData.name,
                    code: kitchenData.code || "",
                    description: kitchenData.description || "",
                    auto_accept_orders: kitchenData.auto_accept_orders,
                    default_prep_time_minutes: kitchenData.default_prep_time_minutes,
                    opens_at: kitchenData.opens_at ? kitchenData.opens_at.substring(0, 5) : "09:00",
                    closes_at: kitchenData.closes_at ? kitchenData.closes_at.substring(0, 5) : "23:00",
                    is_active: kitchenData.is_active,
                });

                // Load departments for this kitchen
                const deptResponse = await getKitchenDepartments(restaurantData.id, {
                    kitchen_id: kitchenData.id,
                });
                if (deptResponse.success && deptResponse.data) {
                    setDepartments(deptResponse.data);
                }
            }
        } catch (error: any) {
            console.error("Error loading kitchen data:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to load kitchen data",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleSaveKitchen = async () => {
        if (!restaurantId) return;

        if (!formData.name.trim()) {
            toast({
                title: "Validation Error",
                description: "Kitchen name is required",
                variant: "destructive",
            });
            return;
        }

        try {
            setSaving(true);
            const response = await upsertKitchen(restaurantId, {
                name: formData.name.trim(),
                code: formData.code.trim() || undefined,
                description: formData.description.trim() || undefined,
                auto_accept_orders: formData.auto_accept_orders,
                default_prep_time_minutes: formData.default_prep_time_minutes,
                opens_at: formData.opens_at,
                closes_at: formData.closes_at,
                is_active: formData.is_active,
            });

            if (response.success && response.data) {
                setKitchen(response.data);
                setEditingKitchen(false);
                toast({
                    title: "Success",
                    description: kitchen ? "Kitchen updated successfully" : "Kitchen created successfully",
                });
                // Reload departments if kitchen was just created
                if (!kitchen && response.data.id) {
                    const deptResponse = await getKitchenDepartments(restaurantId, {
                        kitchen_id: response.data.id,
                    });
                    if (deptResponse.success && deptResponse.data) {
                        setDepartments(deptResponse.data);
                    }
                }
            } else {
                throw new Error(response.error || "Failed to save kitchen");
            }
        } catch (error: any) {
            console.error("Error saving kitchen:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to save kitchen",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <POSPermissionGuard module="pos_kitchen">
                <>
                    <div className="p-6">
                        <div className="flex items-center justify-center h-64">
                            <div className="text-center">
                                <Loader2 className="w-8 h-8 animate-spin text-red-500 mx-auto mb-4" />
                                <p className="text-slate-600">Loading kitchen data...</p>
                            </div>
                        </div>
                    </div>
                </>
            </POSPermissionGuard>
        );
    }

    return (
        <POSPermissionGuard module="pos_kitchen">
            <>
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                                <ChefHat className="w-6 h-6 text-red-500" />
                                Kitchen Management
                            </h2>
                            <p className="text-slate-600 mt-1">Manage kitchen settings and departments</p>
                        </div>
                        <div className="flex items-center gap-3">
                            {kitchen && (
                                <Button
                                    onClick={() => navigate("/pos/kitchen/departments")}
                                    className="bg-red-500 hover:bg-red-600 text-white"
                                >
                                    <Settings className="w-4 h-4 mr-2" />
                                    Manage Departments
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Kitchen Information Card */}
                    <Card className="border-red-200 bg-white shadow-md mb-6">
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                    <Building2 className="w-5 h-5 text-red-500" />
                                    {kitchen ? "Kitchen Information" : "Create Kitchen"}
                                </CardTitle>
                                {kitchen && !editingKitchen && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setEditingKitchen(true)}
                                        className="border-red-300 text-red-600 hover:bg-red-50"
                                    >
                                        <Edit className="w-4 h-4 mr-2" />
                                        Edit Kitchen
                                    </Button>
                                )}
                            </div>
                        </CardHeader>
                        <CardContent>
                            {editingKitchen || !kitchen ? (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <Label htmlFor="name">Kitchen Name *</Label>
                                            <Input
                                                id="name"
                                                value={formData.name}
                                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                                placeholder="Main Kitchen"
                                            />
                                        </div>
                                        <div>
                                            <Label htmlFor="code">Kitchen Code</Label>
                                            <Input
                                                id="code"
                                                value={formData.code}
                                                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                                                placeholder="MAIN"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <Label htmlFor="description">Description</Label>
                                        <Textarea
                                            id="description"
                                            value={formData.description}
                                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                            placeholder="Kitchen description..."
                                            rows={3}
                                        />
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <Label htmlFor="opens_at">Opens At</Label>
                                            <Input
                                                id="opens_at"
                                                type="time"
                                                value={formData.opens_at}
                                                onChange={(e) => setFormData({ ...formData, opens_at: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label htmlFor="closes_at">Closes At</Label>
                                            <Input
                                                id="closes_at"
                                                type="time"
                                                value={formData.closes_at}
                                                onChange={(e) => setFormData({ ...formData, closes_at: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <Label htmlFor="default_prep_time">Default Prep Time (minutes)</Label>
                                            <Input
                                                id="default_prep_time"
                                                type="number"
                                                value={formData.default_prep_time_minutes}
                                                onChange={(e) => setFormData({ ...formData, default_prep_time_minutes: parseInt(e.target.value) || 15 })}
                                                min={1}
                                            />
                                        </div>
                                        <div className="flex items-center gap-4 pt-6">
                                            <div className="flex items-center gap-2">
                                                <Switch
                                                    id="auto_accept"
                                                    checked={formData.auto_accept_orders}
                                                    onCheckedChange={(checked) => setFormData({ ...formData, auto_accept_orders: checked })}
                                                />
                                                <Label htmlFor="auto_accept">Auto Accept Orders</Label>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Switch
                                            id="is_active"
                                            checked={formData.is_active}
                                            onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                                        />
                                        <Label htmlFor="is_active">Active</Label>
                                    </div>
                                    <div className="flex items-center gap-3 pt-4">
                                        <Button
                                            onClick={handleSaveKitchen}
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
                                                    {kitchen ? "Update Kitchen" : "Create Kitchen"}
                                                </>
                                            )}
                                        </Button>
                                        {editingKitchen && (
                                            <Button
                                                variant="outline"
                                                onClick={() => {
                                                    setEditingKitchen(false);
                                                    if (kitchen) {
                                                        setFormData({
                                                            name: kitchen.name,
                                                            code: kitchen.code || "",
                                                            description: kitchen.description || "",
                                                            auto_accept_orders: kitchen.auto_accept_orders,
                                                            default_prep_time_minutes: kitchen.default_prep_time_minutes,
                                                            opens_at: kitchen.opens_at ? kitchen.opens_at.substring(0, 5) : "09:00",
                                                            closes_at: kitchen.closes_at ? kitchen.closes_at.substring(0, 5) : "23:00",
                                                            is_active: kitchen.is_active,
                                                        });
                                                    }
                                                }}
                                            >
                                                <X className="w-4 h-4 mr-2" />
                                                Cancel
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <Label className="text-slate-600">Kitchen Name</Label>
                                            <p className="text-lg font-semibold text-slate-800">{kitchen.name}</p>
                                        </div>
                                        {kitchen.code && (
                                            <div>
                                                <Label className="text-slate-600">Code</Label>
                                                <p className="text-lg font-semibold text-slate-800">{kitchen.code}</p>
                                            </div>
                                        )}
                                    </div>
                                    {kitchen.description && (
                                        <div>
                                            <Label className="text-slate-600">Description</Label>
                                            <p className="text-slate-800">{kitchen.description}</p>
                                        </div>
                                    )}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <Label className="text-slate-600">Operating Hours</Label>
                                            <p className="text-slate-800">
                                                {kitchen.opens_at?.substring(0, 5) || "09:00"} - {kitchen.closes_at?.substring(0, 5) || "23:00"}
                                            </p>
                                        </div>
                                        <div>
                                            <Label className="text-slate-600">Default Prep Time</Label>
                                            <p className="text-slate-800 flex items-center gap-2">
                                                <Clock className="w-4 h-4" />
                                                {kitchen.default_prep_time_minutes} minutes
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <Badge variant={kitchen.is_active ? "default" : "secondary"}>
                                            {kitchen.is_active ? "Active" : "Inactive"}
                                        </Badge>
                                        {kitchen.auto_accept_orders && (
                                            <Badge variant="outline" className="border-green-500 text-green-700">
                                                Auto Accept Orders
                                            </Badge>
                                        )}
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Departments Card */}
                    {kitchen && (
                        <Card className="border-red-200 bg-white shadow-md">
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <CardTitle className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                        <Layers className="w-5 h-5 text-red-500" />
                                        Departments ({departments.length})
                                    </CardTitle>
                                    <Button
                                        onClick={() => navigate("/pos/kitchen/departments")}
                                        variant="outline"
                                        size="sm"
                                        className="border-red-300 text-red-600 hover:bg-red-50"
                                    >
                                        <Plus className="w-4 h-4 mr-2" />
                                        Add Department
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent>
                                {departments.length === 0 ? (
                                    <div className="text-center py-12">
                                        <Layers className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                                        <p className="text-slate-600 mb-4">No departments found</p>
                                        <Button
                                            onClick={() => navigate("/pos/kitchen/departments")}
                                            className="bg-red-500 hover:bg-red-600 text-white"
                                        >
                                            <Plus className="w-4 h-4 mr-2" />
                                            Create First Department
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {departments.map((dept) => (
                                            <Card key={dept.id} className="border-slate-200 hover:border-red-300 transition-colors">
                                                <CardContent className="p-4">
                                                    <div className="flex items-start justify-between mb-2">
                                                        <div className="flex-1">
                                                            <h3 className="font-semibold text-slate-800">{dept.name}</h3>
                                                            {dept.code && (
                                                                <p className="text-sm text-slate-600">{dept.code}</p>
                                                            )}
                                                        </div>
                                                        <div
                                                            className="w-4 h-4 rounded-full"
                                                            style={{ backgroundColor: dept.color || "#EF4444" }}
                                                        />
                                                    </div>
                                                    {dept.description && (
                                                        <p className="text-sm text-slate-600 mb-3 line-clamp-2">
                                                            {dept.description}
                                                        </p>
                                                    )}
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <Badge variant={dept.is_active ? "default" : "secondary"} className="text-xs">
                                                            {dept.is_active ? "Active" : "Inactive"}
                                                        </Badge>
                                                        {dept.auto_print_kot && (
                                                            <Badge variant="outline" className="text-xs border-blue-500 text-blue-700">
                                                                Auto Print
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )}
                </div>
            </>
        </POSPermissionGuard>
    );
};

export default POSKitchen;
