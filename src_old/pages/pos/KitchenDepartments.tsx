import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ChefHat, Plus, Edit, Trash2, Printer, Loader2, Save, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
    getKitchenDepartments,
    createKitchenDepartment,
    updateKitchenDepartment,
    deleteKitchenDepartment,
    getKitchenForRestaurant,
    getPrinters,
    linkDepartmentPrinter,
    unlinkDepartmentPrinter,
    KitchenDepartment,
    Printer as PrinterType,
} from "@/services/posApi";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";

const KitchenDepartments = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [kitchenId, setKitchenId] = useState<string | null>(null);
    const [departments, setDepartments] = useState<KitchenDepartment[]>([]);
    const [printers, setPrinters] = useState<PrinterType[]>([]);
    const [showForm, setShowForm] = useState(false);
    const [editingDepartment, setEditingDepartment] = useState<KitchenDepartment | null>(null);
    const [deletingDepartment, setDeletingDepartment] = useState<KitchenDepartment | null>(null);
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState({
        name: "",
        code: "",
        description: "",
        display_order: 0,
        color: "#EF4444",
        auto_print_kot: true,
        default_prep_time_minutes: 15,
        is_active: true,
    });

    useEffect(() => {
        loadData();
    }, []);

    useEffect(() => {
        console.log('showForm changed:', showForm);
    }, [showForm]);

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

            // Get kitchen for restaurant
            const kitchen = await getKitchenForRestaurant(restaurantData.id);
            if (!kitchen) {
                // Kitchen doesn't exist - we'll show a message but still render the page
                console.warn('Kitchen not found for restaurant:', restaurantData.id);
                setKitchenId(null);
                
                // Still load printers even if kitchen doesn't exist
                const printerResponse = await getPrinters(restaurantData.id);
                if (printerResponse.success && printerResponse.data) {
                    setPrinters(printerResponse.data.filter(p => p.is_active && !p.is_deleted));
                }
            } else {
                setKitchenId(kitchen.id);
                console.log('Kitchen loaded:', kitchen.id);

                // Load departments and printers
                const [deptResponse, printerResponse] = await Promise.all([
                    getKitchenDepartments(restaurantData.id, { kitchen_id: kitchen.id }),
                    getPrinters(restaurantData.id),
                ]);

                if (deptResponse.success && deptResponse.data) {
                    setDepartments(deptResponse.data);
                }

                if (printerResponse.success && printerResponse.data) {
                    setPrinters(printerResponse.data.filter(p => p.is_active && !p.is_deleted));
                }
            }
        } catch (error: any) {
            console.error("Error loading data:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to load data",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        // Validation
        if (!restaurantId) {
            toast({
                title: "Error",
                description: "Restaurant ID not found",
                variant: "destructive",
            });
            return;
        }

        if (!kitchenId) {
            toast({
                title: "Error",
                description: "Kitchen not found. Please ensure the restaurant has a kitchen set up.",
                variant: "destructive",
            });
            return;
        }

        if (!formData.name || !formData.code) {
            toast({
                title: "Validation Error",
                description: "Name and Code are required",
                variant: "destructive",
            });
            return;
        }

        setSaving(true);
        try {
            const data = {
                kitchen_id: kitchenId,
                name: formData.name.trim(),
                code: formData.code.trim().toUpperCase(),
                description: formData.description?.trim() || undefined,
                display_order: formData.display_order || 0,
                color: formData.color || '#3B82F6',
                auto_print_kot: formData.auto_print_kot !== undefined ? formData.auto_print_kot : true,
                default_prep_time_minutes: formData.default_prep_time_minutes || 15,
                is_active: formData.is_active !== undefined ? formData.is_active : true,
            };

            console.log('Submitting department:', { 
                restaurantId, 
                kitchenId,
                data,
                editingDepartment: editingDepartment?.id 
            });

            let response;
            if (editingDepartment) {
                response = await updateKitchenDepartment(editingDepartment.id, data);
                console.log('Update response:', response);
                if (!response.success) {
                    const errorMsg = response.error || 'Failed to update department';
                    console.error('Update failed:', errorMsg);
                    throw new Error(errorMsg);
                }
                toast({ title: "Success", description: "Department updated successfully" });
            } else {
                response = await createKitchenDepartment(restaurantId, data);
                console.log('Create response:', response);
                if (!response.success) {
                    const errorMsg = response.error || 'Failed to create department';
                    console.error('Create failed:', errorMsg);
                    throw new Error(errorMsg);
                }
                toast({ title: "Success", description: "Department created successfully" });
            }

            setShowForm(false);
            setEditingDepartment(null);
            resetForm();
            loadData();
        } catch (error: any) {
            console.error('Error saving department:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to save department",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deletingDepartment) return;

        try {
            const response = await deleteKitchenDepartment(deletingDepartment.id);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Department deleted successfully" });
            setDeletingDepartment(null);
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to delete department",
                variant: "destructive",
            });
        }
    };

    const handleLinkPrinter = async (departmentId: string, printerId: string) => {
        try {
            const response = await linkDepartmentPrinter(departmentId, {
                printer_id: printerId,
                is_primary: true,
            });
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Printer linked successfully" });
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to link printer",
                variant: "destructive",
            });
        }
    };

    const handleUnlinkPrinter = async (departmentId: string, printerId: string) => {
        try {
            const response = await unlinkDepartmentPrinter(departmentId, printerId);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Printer unlinked successfully" });
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to unlink printer",
                variant: "destructive",
            });
        }
    };

    const resetForm = () => {
        setFormData({
            name: "",
            code: "",
            description: "",
            display_order: 0,
            color: "#EF4444",
            auto_print_kot: true,
            default_prep_time_minutes: 15,
            is_active: true,
        });
    };

    const handleEdit = (dept: KitchenDepartment) => {
        setEditingDepartment(dept);
        setFormData({
            name: dept.name,
            code: dept.code,
            description: dept.description || "",
            display_order: dept.display_order,
            color: dept.color,
            auto_print_kot: dept.auto_print_kot,
            default_prep_time_minutes: dept.default_prep_time_minutes,
            is_active: dept.is_active,
        });
        setShowForm(true);
    };

    if (loading) {
        return (
            <>
                <div className="flex items-center justify-center h-full">
                    <Loader2 className="w-12 h-12 text-red-500 animate-spin" />
                </div>
            </>
        );
    }

    return (
        <>
            <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                            <ChefHat className="w-6 h-6 text-red-500" />
                            Kitchen Departments
                        </h2>
                        <p className="text-slate-600 mt-1">Manage kitchen departments and printer assignments</p>
                    </div>
                    <Button
                        onClick={(e) => {
                            e.preventDefault();
                            console.log('Add Department clicked, kitchenId:', kitchenId, 'current showForm:', showForm);
                            resetForm();
                            setEditingDepartment(null);
                            setShowForm(true);
                            console.log('showForm set to true, new value:', true);
                        }}
                        className="bg-red-500 hover:bg-red-600 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={!kitchenId}
                        title={!kitchenId ? "Please create a kitchen first" : "Add new department"}
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        Add Department
                    </Button>
                </div>

                {!kitchenId && (
                    <Card className="border-red-200 shadow-md mb-6">
                        <CardContent className="p-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="text-lg font-semibold text-slate-800 mb-2">Kitchen Not Found</h3>
                                    <p className="text-slate-600">
                                        This restaurant doesn't have a kitchen set up yet. Please create a kitchen first to add departments.
                                    </p>
                                </div>
                                <Button
                                    onClick={async () => {
                                        if (!restaurantId) return;
                                        try {
                                            const { supabase } = await import('@/integrations/supabase/client');
                                            const { data, error } = await supabase
                                                .from('kitchens')
                                                .insert({
                                                    restaurant_id: restaurantId,
                                                    name: 'Main Kitchen',
                                                    code: 'MAIN',
                                                    is_active: true
                                                })
                                                .select()
                                                .single();

                                            if (error) throw error;
                                            
                                            if (data) {
                                                setKitchenId(data.id);
                                                toast({
                                                    title: "Success",
                                                    description: "Kitchen created successfully",
                                                });
                                                loadData();
                                            }
                                        } catch (error: any) {
                                            toast({
                                                title: "Error",
                                                description: error.message || "Failed to create kitchen",
                                                variant: "destructive",
                                            });
                                        }
                                    }}
                                    className="bg-red-500 hover:bg-red-600 text-white"
                                >
                                    <Plus className="w-4 h-4 mr-2" />
                                    Create Kitchen
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {showForm && (
                    <Card className="border-red-200 shadow-md mb-6">
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <CardTitle>{editingDepartment ? "Edit Department" : "Add Department"}</CardTitle>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                        setShowForm(false);
                                        setEditingDepartment(null);
                                        resetForm();
                                    }}
                                    className="text-slate-500 hover:text-slate-700"
                                >
                                    <X className="w-4 h-4" />
                                </Button>
                            </div>
                            {!kitchenId && (
                                <p className="text-sm text-red-600 mt-2">
                                    ⚠️ Kitchen not found. Please create a kitchen first before adding departments.
                                </p>
                            )}
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="name">Name *</Label>
                                        <Input
                                            id="name"
                                            value={formData.name}
                                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                            required
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="code">Code *</Label>
                                        <Input
                                            id="code"
                                            value={formData.code}
                                            onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                                            required
                                            className="uppercase border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2 md:col-span-2">
                                        <Label htmlFor="description">Description</Label>
                                        <Textarea
                                            id="description"
                                            value={formData.description}
                                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                            className="border-slate-200 focus:border-red-400"
                                            rows={2}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="display_order">Display Order</Label>
                                        <Input
                                            id="display_order"
                                            type="number"
                                            value={formData.display_order}
                                            onChange={(e) => setFormData({ ...formData, display_order: parseInt(e.target.value) || 0 })}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="color">Color</Label>
                                        <div className="flex gap-2">
                                            <Input
                                                id="color"
                                                type="color"
                                                value={formData.color}
                                                onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                                                className="w-20 h-10 border-slate-200"
                                            />
                                            <Input
                                                value={formData.color}
                                                onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                                                className="flex-1 border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="default_prep_time_minutes">Default Prep Time (min)</Label>
                                        <Input
                                            id="default_prep_time_minutes"
                                            type="number"
                                            value={formData.default_prep_time_minutes}
                                            onChange={(e) => setFormData({ ...formData, default_prep_time_minutes: parseInt(e.target.value) || 15 })}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="auto_print_kot">Auto Print KOT</Label>
                                            <p className="text-xs text-slate-600">Automatically print KOT when order is saved</p>
                                        </div>
                                        <Switch
                                            id="auto_print_kot"
                                            checked={formData.auto_print_kot}
                                            onCheckedChange={(checked) => setFormData({ ...formData, auto_print_kot: checked })}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                        <div>
                                            <Label htmlFor="is_active">Active</Label>
                                            <p className="text-xs text-slate-600">Enable this department</p>
                                        </div>
                                        <Switch
                                            id="is_active"
                                            checked={formData.is_active}
                                            onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                                        />
                                    </div>
                                </div>
                                <div className="flex justify-end gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => {
                                            setShowForm(false);
                                            setEditingDepartment(null);
                                            resetForm();
                                        }}
                                    >
                                        <X className="w-4 h-4 mr-2" />
                                        Cancel
                                    </Button>
                                    <Button 
                                        type="submit" 
                                        disabled={saving || !kitchenId || !formData.name || !formData.code} 
                                        className="bg-red-500 hover:bg-red-600 text-white disabled:opacity-50"
                                    >
                                        {saving ? (
                                            <>
                                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                                Saving...
                                            </>
                                        ) : (
                                            <>
                                                <Save className="w-4 h-4 mr-2" />
                                                Save
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {departments.map((dept) => {
                        const linkedPrinters = dept.printers || [];
                        return (
                            <Card key={dept.id} className="border-red-200 shadow-md">
                                <CardHeader>
                                    <div className="flex items-start justify-between">
                                        <div className="flex items-center gap-2">
                                            <div
                                                className="w-4 h-4 rounded"
                                                style={{ backgroundColor: dept.color }}
                                            />
                                            <CardTitle className="text-lg">{dept.name}</CardTitle>
                                        </div>
                                        <div className="flex gap-1">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleEdit(dept)}
                                                className="text-red-600 hover:text-red-700"
                                            >
                                                <Edit className="w-4 h-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setDeletingDepartment(dept)}
                                                className="text-red-600 hover:text-red-700"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 mt-2">
                                        <Badge variant="outline" className="text-xs">
                                            {dept.code}
                                        </Badge>
                                        {!dept.is_active && (
                                            <Badge variant="destructive" className="text-xs">
                                                Inactive
                                            </Badge>
                                        )}
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {dept.description && (
                                        <p className="text-sm text-slate-600">{dept.description}</p>
                                    )}
                                    <div className="text-sm text-slate-600">
                                        <p>Prep Time: {dept.default_prep_time_minutes} min</p>
                                        <p>Display Order: {dept.display_order}</p>
                                    </div>
                                    <div className="border-t pt-3">
                                        <Label className="text-sm font-medium mb-2 block">Linked Printers</Label>
                                        {linkedPrinters.length > 0 ? (
                                            <div className="space-y-2">
                                                {linkedPrinters.map((link) => (
                                                    <div
                                                        key={link.printer_id}
                                                        className="flex items-center justify-between p-2 bg-red-50 rounded"
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <Printer className="w-4 h-4 text-red-500" />
                                                            <span className="text-sm">
                                                                {link.printers?.name || "Unknown"}
                                                            </span>
                                                            {link.is_primary && (
                                                                <Badge className="text-xs bg-red-500">Primary</Badge>
                                                            )}
                                                        </div>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => handleUnlinkPrinter(dept.id, link.printer_id)}
                                                            className="text-red-600 hover:text-red-700"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </Button>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-slate-500">No printers linked</p>
                                        )}
                                        <Select
                                            onValueChange={(value) => {
                                                if (value) handleLinkPrinter(dept.id, value);
                                            }}
                                        >
                                            <SelectTrigger className="mt-2 border-slate-200 focus:border-red-400">
                                                <SelectValue placeholder="Link Printer" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {printers
                                                    .filter(
                                                        (p) => !linkedPrinters.some((lp) => lp.printer_id === p.id)
                                                    )
                                                    .map((printer) => (
                                                        <SelectItem key={printer.id} value={printer.id}>
                                                            {printer.name}
                                                        </SelectItem>
                                                    ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>

                {departments.length === 0 && !showForm && (
                    <Card className="border-red-200 shadow-md">
                        <CardContent className="p-12 text-center">
                            <ChefHat className="w-16 h-16 text-red-400 mx-auto mb-4" />
                            <h3 className="text-lg font-semibold text-slate-800 mb-2">No Departments</h3>
                            <p className="text-slate-600 mb-4">Create your first kitchen department to get started</p>
                            <Button
                                onClick={() => {
                                    resetForm();
                                    setShowForm(true);
                                }}
                                className="bg-red-500 hover:bg-red-600 text-white"
                            >
                                <Plus className="w-4 h-4 mr-2" />
                                Add Department
                            </Button>
                        </CardContent>
                    </Card>
                )}

                <AlertDialog open={!!deletingDepartment} onOpenChange={() => setDeletingDepartment(null)}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Delete Department?</AlertDialogTitle>
                            <AlertDialogDescription>
                                Are you sure you want to delete "{deletingDepartment?.name}"? This action cannot be undone.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDelete} className="bg-red-500 hover:bg-red-600">
                                Delete
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </>
    );
};

export default KitchenDepartments;

