import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    Table, Plus, Edit, Trash2, Loader2, Save, X, Building2,
    Layers, ChevronDown, ChevronRight, MapPin, Zap
} from "lucide-react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
    getAreas,
    createArea,
    updateArea,
    deleteArea,
    createSection,
    updateSection,
    deleteSection,
    createTable,
    updateTable,
    deleteTable,
    getPrinters,
    RestaurantArea,
    RestaurantSection,
    RestaurantTable,
    Printer,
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

const TablesManagement = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [areas, setAreas] = useState<RestaurantArea[]>([]);
    const [printers, setPrinters] = useState<Printer[]>([]);
    const [expandedAreas, setExpandedAreas] = useState<Set<string>>(new Set());
    const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());

    // Form states
    const [showAreaForm, setShowAreaForm] = useState(false);
    const [showSectionForm, setShowSectionForm] = useState(false);
    const [showTableForm, setShowTableForm] = useState(false);
    const [editingArea, setEditingArea] = useState<RestaurantArea | null>(null);
    const [editingSection, setEditingSection] = useState<RestaurantSection | null>(null);
    const [editingTable, setEditingTable] = useState<RestaurantTable | null>(null);
    const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
    const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
    const [deletingItem, setDeletingItem] = useState<{ type: 'area' | 'section' | 'table'; id: string; name: string } | null>(null);
    const [saving, setSaving] = useState(false);

    // Area form data
    const [areaFormData, setAreaFormData] = useState({
        name: "",
        code: "",
        description: "",
        display_order: 0,
        floor_number: 0,
        is_active: true,
    });

    // Section form data
    const [sectionFormData, setSectionFormData] = useState({
        name: "",
        code: "",
        description: "",
        display_order: 0,
        is_smoking_allowed: false,
        is_ac: true,
        is_outdoor: false,
        price_markup_percentage: 0,
        is_active: true,
    });

    // Table form data
    const [tableFormData, setTableFormData] = useState({
        table_number: "",
        name: "",
        capacity: 4,
        min_capacity: 1,
        shape: "ROUND" as "SQUARE" | "ROUND" | "RECTANGULAR" | "OVAL",
        position_x: 0,
        position_y: 0,
        width: 100,
        height: 100,
        rotation: 0,
        status: "AVAILABLE" as "AVAILABLE" | "OCCUPIED" | "RESERVED" | "BILLING" | "CLEANING" | "BLOCKED" | "PRINTED",
        is_active: true,
        display_order: 0,
    });

    useEffect(() => {
        loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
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

            // Load areas
            const response = await getAreas(restaurantData.id);
            if (response.success && response.data) {
                setAreas(response.data);
                // Auto-expand first area
                if (response.data.length > 0) {
                    setExpandedAreas(new Set([response.data[0].id]));
                }
            }

            // Load printers (both KOT and Bill printers)
            const printersResponse = await getPrinters(restaurantData.id);
            if (printersResponse.success && printersResponse.data) {
                setPrinters(printersResponse.data);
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

    const toggleArea = (areaId: string) => {
        const newExpanded = new Set(expandedAreas);
        if (newExpanded.has(areaId)) {
            newExpanded.delete(areaId);
        } else {
            newExpanded.add(areaId);
        }
        setExpandedAreas(newExpanded);
    };

    const toggleSection = (sectionId: string) => {
        const newExpanded = new Set(expandedSections);
        if (newExpanded.has(sectionId)) {
            newExpanded.delete(sectionId);
        } else {
            newExpanded.add(sectionId);
        }
        setExpandedSections(newExpanded);
    };

    const handleAreaSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!restaurantId) return;

        setSaving(true);
        try {
            if (editingArea) {
                const response = await updateArea(editingArea.id, areaFormData);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Area updated successfully" });
            } else {
                const response = await createArea(restaurantId, areaFormData);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Area created successfully" });
            }

            setShowAreaForm(false);
            setEditingArea(null);
            resetAreaForm();
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to save area",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleSectionSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!restaurantId || !selectedAreaId) return;

        setSaving(true);
        try {
            if (editingSection) {
                const response = await updateSection(editingSection.id, sectionFormData);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Section updated successfully" });
            } else {
                const response = await createSection(restaurantId, selectedAreaId, sectionFormData);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Section created successfully" });
            }

            setShowSectionForm(false);
            setEditingSection(null);
            setSelectedAreaId(null);
            resetSectionForm();
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to save section",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleTableSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!restaurantId || !selectedAreaId || !selectedSectionId) return;

        setSaving(true);
        try {
            if (editingTable) {
                const response = await updateTable(editingTable.id, tableFormData);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Table updated successfully" });
            } else {
                const response = await createTable(restaurantId, selectedAreaId, selectedSectionId, tableFormData);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Table created successfully" });
            }

            setShowTableForm(false);
            setEditingTable(null);
            setSelectedAreaId(null);
            setSelectedSectionId(null);
            resetTableForm();
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to save table",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deletingItem) return;

        try {
            let response;
            if (deletingItem.type === 'area') {
                response = await deleteArea(deletingItem.id);
            } else if (deletingItem.type === 'section') {
                response = await deleteSection(deletingItem.id);
            } else {
                response = await deleteTable(deletingItem.id);
            }

            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: `${deletingItem.type} deleted successfully` });
            setDeletingItem(null);
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || `Failed to delete ${deletingItem.type}`,
                variant: "destructive",
            });
        }
    };

    const resetAreaForm = () => {
        setAreaFormData({
            name: "",
            code: "",
            description: "",
            display_order: 0,
            floor_number: 0,
            is_active: true,
        });
    };

    const resetSectionForm = () => {
        setSectionFormData({
            name: "",
            code: "",
            description: "",
            display_order: 0,
            is_smoking_allowed: false,
            is_ac: true,
            is_outdoor: false,
            price_markup_percentage: 0,
            is_active: true,
        });
    };

    const resetTableForm = () => {
        setTableFormData({
            table_number: "",
            name: "",
            capacity: 4,
            min_capacity: 1,
            shape: "ROUND",
            position_x: 0,
            position_y: 0,
            width: 100,
            height: 100,
            rotation: 0,
            status: "AVAILABLE",
            is_active: true,
            display_order: 0,
        });
    };

    const handleEditArea = (area: RestaurantArea) => {
        setEditingArea(area);
        setAreaFormData({
            name: area.name,
            code: area.code || "",
            description: area.description || "",
            display_order: area.display_order,
            floor_number: area.floor_number,
            is_active: area.is_active,
        });
        setShowAreaForm(true);
    };

    const handleEditSection = (section: RestaurantSection) => {
        setEditingSection(section);
        setSelectedAreaId(section.area_id);
        setSectionFormData({
            name: section.name,
            code: section.code || "",
            description: section.description || "",
            display_order: section.display_order,
            is_smoking_allowed: section.is_smoking_allowed,
            is_ac: section.is_ac,
            is_outdoor: section.is_outdoor,
            price_markup_percentage: section.price_markup_percentage,
            is_active: section.is_active,
        });
        setShowSectionForm(true);
    };

    const handleEditTable = (table: RestaurantTable) => {
        console.log('[DEBUG] handleEditTable called with:', {
            table_id: table.id,
            area_id: table.area_id,
            section_id: table.section_id,
            table_number: table.table_number
        });

        // Find the area to check if sections exist
        const area = areas.find(a => a.id === table.area_id);
        console.log('[DEBUG] Found area:', {
            area_name: area?.name,
            area_id: area?.id,
            sections: area?.sections,
            sections_count: area?.sections?.length
        });

        setEditingTable(table);
        setSelectedAreaId(table.area_id);
        setSelectedSectionId(table.section_id);
        setTableFormData({
            table_number: table.table_number,
            name: table.name || "",
            capacity: table.capacity,
            min_capacity: table.min_capacity,
            shape: table.shape,
            position_x: table.position_x,
            position_y: table.position_y,
            width: table.width,
            height: table.height,
            rotation: table.rotation,
            status: table.status,
            is_active: table.is_active,
            display_order: (table as any).display_order || 0,
        });
        setShowTableForm(true);
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'AVAILABLE': return 'bg-green-500';
            case 'OCCUPIED': return 'bg-red-500';
            case 'RESERVED': return 'bg-blue-500';
            case 'BILLING': return 'bg-yellow-500';
            case 'CLEANING': return 'bg-gray-500';
            case 'BLOCKED': return 'bg-slate-700';
            default: return 'bg-slate-500';
        }
    };

    // Helper function to get floor name from floor number
    const getFloorName = (floorNumber: number): string => {
        if (floorNumber < 0) {
            return `Basement ${Math.abs(floorNumber)}`;
        } else if (floorNumber === 0) {
            return 'Ground Floor';
        } else if (floorNumber === 1) {
            return 'First Floor';
        } else if (floorNumber === 2) {
            return 'Second Floor';
        } else if (floorNumber === 3) {
            return 'Third Floor';
        } else {
            return `${floorNumber}${getOrdinalSuffix(floorNumber)} Floor`;
        }
    };

    const getOrdinalSuffix = (num: number): string => {
        const j = num % 10;
        const k = num % 100;
        if (j === 1 && k !== 11) return 'st';
        if (j === 2 && k !== 12) return 'nd';
        if (j === 3 && k !== 13) return 'rd';
        return 'th';
    };

    // Group areas by floor_number
    const groupAreasByFloor = (): Record<number, RestaurantArea[]> => {
        const grouped: Record<number, RestaurantArea[]> = {};

        areas.forEach((area) => {
            const floor = area.floor_number ?? 0;
            if (!grouped[floor]) {
                grouped[floor] = [];
            }
            grouped[floor].push(area);
        });

        // Sort areas within each floor by display_order
        Object.keys(grouped).forEach((floor) => {
            grouped[Number(floor)].sort((a, b) => a.display_order - b.display_order);
        });

        return grouped;
    };

    // Get sorted floor numbers (negative first, then 0, then positive)
    const getSortedFloorNumbers = (grouped: Record<number, RestaurantArea[]>): number[] => {
        const floors = Object.keys(grouped).map(Number);
        return floors.sort((a, b) => {
            // Negative floors first (basement)
            if (a < 0 && b < 0) return a - b; // More negative first
            if (a < 0) return -1;
            if (b < 0) return 1;
            // Then 0, then positive floors
            return a - b;
        });
    };

    if (loading) {
        return (
            <POSPermissionGuard module="pos_tables">
                <>
                    <div className="flex items-center justify-center h-full">
                        <Loader2 className="w-12 h-12 text-red-500 animate-spin" />
                    </div>
                </>
            </POSPermissionGuard>
        );
    }

    return (
        <POSPermissionGuard module="pos_tables">
            <>
                <div className="p-3 sm:p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                        <div>
                            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                                <Table className="w-6 h-6 text-red-500" />
                                Tables Management
                            </h2>
                            <p className="text-slate-600 mt-1">Manage areas, sections, and tables</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                onClick={() => navigate("/pos/tables/quick-setup")}
                                variant="outline"
                                className="border-red-200 text-red-600 hover:bg-red-50"
                            >
                                <Zap className="w-4 h-4 mr-2" />
                                Quick Setup
                            </Button>
                            <Button
                                onClick={() => {
                                    resetAreaForm();
                                    setEditingArea(null);
                                    setShowAreaForm(true);
                                }}
                                className="bg-red-500 hover:bg-red-600 text-white"
                            >
                                <Plus className="w-4 h-4 mr-2" />
                                Add Area
                            </Button>
                        </div>
                    </div>

                    {/* Area Form */}
                    {showAreaForm && (
                        <Card className="border-red-200 shadow-md mb-6">
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <CardTitle>{editingArea ? "Edit Area" : "Add Area"}</CardTitle>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setShowAreaForm(false);
                                            setEditingArea(null);
                                            resetAreaForm();
                                        }}
                                    >
                                        <X className="w-4 h-4" />
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleAreaSubmit} className="space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="area_name">Name *</Label>
                                            <Input
                                                id="area_name"
                                                value={areaFormData.name}
                                                onChange={(e) => setAreaFormData({ ...areaFormData, name: e.target.value })}
                                                required
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="area_code">Code</Label>
                                            <Input
                                                id="area_code"
                                                value={areaFormData.code}
                                                onChange={(e) => setAreaFormData({ ...areaFormData, code: e.target.value.toUpperCase() })}
                                                className="uppercase border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="area_description">Description</Label>
                                            <Textarea
                                                id="area_description"
                                                value={areaFormData.description}
                                                onChange={(e) => setAreaFormData({ ...areaFormData, description: e.target.value })}
                                                className="border-slate-200 focus:border-red-400"
                                                rows={2}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="area_display_order">Display Order</Label>
                                            <Input
                                                id="area_display_order"
                                                type="number"
                                                value={areaFormData.display_order}
                                                onChange={(e) => setAreaFormData({ ...areaFormData, display_order: parseInt(e.target.value) || 0 })}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="area_floor_number">Floor Number</Label>
                                            <Input
                                                id="area_floor_number"
                                                type="number"
                                                value={areaFormData.floor_number}
                                                onChange={(e) => setAreaFormData({ ...areaFormData, floor_number: parseInt(e.target.value) || 0 })}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="area_is_active">Active</Label>
                                                <p className="text-xs text-slate-600">Enable this area</p>
                                            </div>
                                            <Switch
                                                id="area_is_active"
                                                checked={areaFormData.is_active}
                                                onCheckedChange={(checked) => setAreaFormData({ ...areaFormData, is_active: checked })}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex justify-end gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => {
                                                setShowAreaForm(false);
                                                setEditingArea(null);
                                                resetAreaForm();
                                            }}
                                        >
                                            Cancel
                                        </Button>
                                        <Button type="submit" disabled={saving} className="bg-red-500 hover:bg-red-600 text-white">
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

                    {/* Section Form */}
                    {showSectionForm && (
                        <Card className="border-red-200 shadow-md mb-6">
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <CardTitle>{editingSection ? "Edit Section" : "Add Section"}</CardTitle>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setShowSectionForm(false);
                                            setEditingSection(null);
                                            setSelectedAreaId(null);
                                            resetSectionForm();
                                        }}
                                    >
                                        <X className="w-4 h-4" />
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleSectionSubmit} className="space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="section_area">Area *</Label>
                                            <Select
                                                value={selectedAreaId || ""}
                                                onValueChange={setSelectedAreaId}
                                                disabled={!!editingSection}
                                                required
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue placeholder="Select area" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {areas.filter(a => a.is_active && !a.is_deleted).map((area) => (
                                                        <SelectItem key={area.id} value={area.id}>
                                                            {area.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="section_name">Name *</Label>
                                            <Input
                                                id="section_name"
                                                value={sectionFormData.name}
                                                onChange={(e) => setSectionFormData({ ...sectionFormData, name: e.target.value })}
                                                required
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="section_code">Code</Label>
                                            <Input
                                                id="section_code"
                                                value={sectionFormData.code}
                                                onChange={(e) => setSectionFormData({ ...sectionFormData, code: e.target.value.toUpperCase() })}
                                                className="uppercase border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="section_display_order">Display Order</Label>
                                            <Input
                                                id="section_display_order"
                                                type="number"
                                                value={sectionFormData.display_order}
                                                onChange={(e) => setSectionFormData({ ...sectionFormData, display_order: parseInt(e.target.value) || 0 })}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="section_description">Description</Label>
                                            <Textarea
                                                id="section_description"
                                                value={sectionFormData.description}
                                                onChange={(e) => setSectionFormData({ ...sectionFormData, description: e.target.value })}
                                                className="border-slate-200 focus:border-red-400"
                                                rows={2}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="section_price_markup">Price Markup %</Label>
                                            <Input
                                                id="section_price_markup"
                                                type="number"
                                                step="0.01"
                                                value={sectionFormData.price_markup_percentage}
                                                onChange={(e) => setSectionFormData({ ...sectionFormData, price_markup_percentage: parseFloat(e.target.value) || 0 })}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="section_is_smoking">Smoking Allowed</Label>
                                                <p className="text-xs text-slate-600">Allow smoking in this section</p>
                                            </div>
                                            <Switch
                                                id="section_is_smoking"
                                                checked={sectionFormData.is_smoking_allowed}
                                                onCheckedChange={(checked) => setSectionFormData({ ...sectionFormData, is_smoking_allowed: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="section_is_ac">Air Conditioned</Label>
                                                <p className="text-xs text-slate-600">AC available</p>
                                            </div>
                                            <Switch
                                                id="section_is_ac"
                                                checked={sectionFormData.is_ac}
                                                onCheckedChange={(checked) => setSectionFormData({ ...sectionFormData, is_ac: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="section_is_outdoor">Outdoor</Label>
                                                <p className="text-xs text-slate-600">Outdoor seating</p>
                                            </div>
                                            <Switch
                                                id="section_is_outdoor"
                                                checked={sectionFormData.is_outdoor}
                                                onCheckedChange={(checked) => setSectionFormData({ ...sectionFormData, is_outdoor: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="section_is_active">Active</Label>
                                                <p className="text-xs text-slate-600">Enable this section</p>
                                            </div>
                                            <Switch
                                                id="section_is_active"
                                                checked={sectionFormData.is_active}
                                                onCheckedChange={(checked) => setSectionFormData({ ...sectionFormData, is_active: checked })}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex justify-end gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => {
                                                setShowSectionForm(false);
                                                setEditingSection(null);
                                                setSelectedAreaId(null);
                                                resetSectionForm();
                                            }}
                                        >
                                            Cancel
                                        </Button>
                                        <Button type="submit" disabled={saving || !selectedAreaId} className="bg-red-500 hover:bg-red-600 text-white">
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

                    {/* Table Form */}
                    {showTableForm && (
                        <Card className="border-red-200 shadow-md mb-6">
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <CardTitle>{editingTable ? "Edit Table" : "Add Table"}</CardTitle>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setShowTableForm(false);
                                            setEditingTable(null);
                                            setSelectedAreaId(null);
                                            setSelectedSectionId(null);
                                            resetTableForm();
                                        }}
                                    >
                                        <X className="w-4 h-4" />
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleTableSubmit} className="space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="table_area">Area *</Label>
                                            <Select
                                                value={selectedAreaId || ""}
                                                onValueChange={(value) => {
                                                    setSelectedAreaId(value);
                                                    setSelectedSectionId(null); // Reset section when area changes
                                                }}
                                                disabled={!!editingTable}
                                                required
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue placeholder="Select area" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {areas.filter(a => a.is_active && !a.is_deleted).map((area) => (
                                                        <SelectItem key={area.id} value={area.id}>
                                                            {area.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="table_section">Section *</Label>
                                            <Select
                                                value={selectedSectionId || ""}
                                                onValueChange={setSelectedSectionId}
                                                disabled={!!editingTable || !selectedAreaId}
                                                required
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue placeholder="Select section" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {selectedAreaId && areas
                                                        .find(a => a.id === selectedAreaId)
                                                        ?.sections?.filter(s => {
                                                            // When editing, always show the section of the current table
                                                            if (editingTable && s.id === selectedSectionId) return true;
                                                            // Otherwise, only show active, non-deleted sections
                                                            return s.is_active && !s.is_deleted;
                                                        })
                                                        .map((section) => (
                                                            <SelectItem key={section.id} value={section.id}>
                                                                {section.name}
                                                            </SelectItem>
                                                        ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="table_number">Table Number *</Label>
                                            <Input
                                                id="table_number"
                                                value={tableFormData.table_number}
                                                onChange={(e) => setTableFormData({ ...tableFormData, table_number: e.target.value })}
                                                required
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="table_name">Table Name</Label>
                                            <Input
                                                id="table_name"
                                                value={tableFormData.name}
                                                onChange={(e) => setTableFormData({ ...tableFormData, name: e.target.value })}
                                                placeholder="e.g., Window Table 1"
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="table_capacity">Capacity</Label>
                                            <Input
                                                id="table_capacity"
                                                type="number"
                                                value={tableFormData.capacity}
                                                onChange={(e) => setTableFormData({ ...tableFormData, capacity: parseInt(e.target.value) || 4 })}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="table_min_capacity">Min Capacity</Label>
                                            <Input
                                                id="table_min_capacity"
                                                type="number"
                                                value={tableFormData.min_capacity}
                                                onChange={(e) => setTableFormData({ ...tableFormData, min_capacity: parseInt(e.target.value) || 1 })}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="table_shape">Shape</Label>
                                            <Select
                                                value={tableFormData.shape}
                                                onValueChange={(value: any) => setTableFormData({ ...tableFormData, shape: value })}
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="ROUND">Round</SelectItem>
                                                    <SelectItem value="SQUARE">Square</SelectItem>
                                                    <SelectItem value="RECTANGULAR">Rectangular</SelectItem>
                                                    <SelectItem value="OVAL">Oval</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="table_status">Status</Label>
                                            <Select
                                                value={tableFormData.status}
                                                onValueChange={(value: any) => setTableFormData({ ...tableFormData, status: value })}
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="AVAILABLE">Available</SelectItem>
                                                    <SelectItem value="OCCUPIED">Occupied</SelectItem>
                                                    <SelectItem value="RESERVED">Reserved</SelectItem>
                                                    <SelectItem value="BILLING">Billing</SelectItem>
                                                    <SelectItem value="CLEANING">Cleaning</SelectItem>
                                                    <SelectItem value="BLOCKED">Blocked</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="table_display_order">Display Order</Label>
                                            <Input
                                                id="table_display_order"
                                                type="number"
                                                value={tableFormData.display_order}
                                                onChange={(e) => setTableFormData({ ...tableFormData, display_order: parseInt(e.target.value) || 0 })}
                                                className="border-slate-200 focus:border-red-400"
                                                placeholder="0"
                                            />
                                            <p className="text-xs text-slate-500">Lower numbers appear first</p>
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="table_is_active">Active</Label>
                                                <p className="text-xs text-slate-600">Enable this table</p>
                                            </div>
                                            <Switch
                                                id="table_is_active"
                                                checked={tableFormData.is_active}
                                                onCheckedChange={(checked) => setTableFormData({ ...tableFormData, is_active: checked })}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex justify-end gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => {
                                                setShowTableForm(false);
                                                setEditingTable(null);
                                                setSelectedAreaId(null);
                                                setSelectedSectionId(null);
                                                resetTableForm();
                                            }}
                                        >
                                            Cancel
                                        </Button>
                                        <Button
                                            type="submit"
                                            disabled={saving || !selectedAreaId || !selectedSectionId}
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
                                                    Save
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>
                    )}

                    {/* Areas List - Grouped by Floor */}
                    <div className="space-y-6">
                        {areas.length === 0 && !showAreaForm && (
                            <Card className="border-red-200 shadow-md">
                                <CardContent className="p-12 text-center">
                                    <Building2 className="w-16 h-16 text-red-400 mx-auto mb-4" />
                                    <h3 className="text-lg font-semibold text-slate-800 mb-2">No Areas</h3>
                                    <p className="text-slate-600 mb-4">Create your first area to get started</p>
                                    <Button
                                        onClick={() => {
                                            resetAreaForm();
                                            setShowAreaForm(true);
                                        }}
                                        className="bg-red-500 hover:bg-red-600 text-white"
                                    >
                                        <Plus className="w-4 h-4 mr-2" />
                                        Add Area
                                    </Button>
                                </CardContent>
                            </Card>
                        )}

                        {areas.length > 0 && (() => {
                            const groupedAreas = groupAreasByFloor();
                            const sortedFloors = getSortedFloorNumbers(groupedAreas);

                            return sortedFloors.map((floorNumber) => {
                                const floorAreas = groupedAreas[floorNumber];
                                const floorName = getFloorName(floorNumber);

                                return (
                                    <div key={floorNumber} className="space-y-4">
                                        {/* Floor Header */}
                                        <div className="flex items-center gap-3 pb-2 border-b-2 border-red-200">
                                            <Building2 className="w-6 h-6 text-red-500" />
                                            <h3 className="text-xl font-bold text-slate-800">{floorName}</h3>
                                            <Badge variant="outline" className="text-sm">
                                                {floorAreas.length} {floorAreas.length === 1 ? 'Area' : 'Areas'}
                                            </Badge>
                                        </div>

                                        {/* Areas in this Floor */}
                                        <div className="space-y-4 pl-4">
                                            {floorAreas.map((area) => {
                                                const isExpanded = expandedAreas.has(area.id);
                                                const sections = area.sections || [];

                                                return (
                                                    <Card key={area.id} className="border-red-200 shadow-md">
                                                        <CardHeader>
                                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                                <div className="flex items-start sm:items-center gap-2 sm:gap-3">
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => toggleArea(area.id)}
                                                                        className="p-1"
                                                                    >
                                                                        {isExpanded ? (
                                                                            <ChevronDown className="w-5 h-5 text-red-500" />
                                                                        ) : (
                                                                            <ChevronRight className="w-5 h-5 text-red-500" />
                                                                        )}
                                                                    </Button>
                                                                    <div>
                                                                        <CardTitle className="flex items-center gap-2">
                                                                            <MapPin className="w-5 h-5 text-red-500" />
                                                                            {area.name}
                                                                        </CardTitle>
                                                                        <div className="flex items-center gap-2 mt-1">
                                                                            {area.code && (
                                                                                <Badge variant="outline" className="text-xs">
                                                                                    {area.code}
                                                                                </Badge>
                                                                            )}
                                                                            {!area.is_active && (
                                                                                <Badge variant="destructive" className="text-xs">
                                                                                    Inactive
                                                                                </Badge>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <div className="flex gap-1">
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => {
                                                                            setSelectedAreaId(area.id);
                                                                            resetSectionForm();
                                                                            setEditingSection(null);
                                                                            setShowSectionForm(true);
                                                                        }}
                                                                        className="text-red-600 hover:text-red-700"
                                                                        title="Add Section"
                                                                    >
                                                                        <Plus className="w-4 h-4 sm:mr-1" />
                                                                        <span className="hidden sm:inline">Section</span>
                                                                    </Button>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => {
                                                                            if (area.id) {
                                                                                navigate(`/pos/tables/quick-setup/${area.id}`);
                                                                            } else {
                                                                                toast({
                                                                                    title: "Error",
                                                                                    description: "Area ID not found",
                                                                                    variant: "destructive",
                                                                                });
                                                                            }
                                                                        }}
                                                                        className="text-red-600 hover:text-red-700"
                                                                        title="Quick Setup / Edit"
                                                                    >
                                                                        <Zap className="w-4 h-4" />
                                                                    </Button>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => handleEditArea(area)}
                                                                        className="text-red-600 hover:text-red-700"
                                                                    >
                                                                        <Edit className="w-4 h-4" />
                                                                    </Button>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => setDeletingItem({ type: 'area', id: area.id, name: area.name })}
                                                                        className="text-red-600 hover:text-red-700"
                                                                    >
                                                                        <Trash2 className="w-4 h-4" />
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                        </CardHeader>

                                                        {isExpanded && (
                                                            <CardContent>
                                                                {sections.length === 0 ? (
                                                                    <div className="text-center py-6 text-slate-500">
                                                                        <p className="text-sm">No sections in this area</p>
                                                                        <Button
                                                                            variant="outline"
                                                                            size="sm"
                                                                            onClick={() => {
                                                                                setSelectedAreaId(area.id);
                                                                                resetSectionForm();
                                                                                setShowSectionForm(true);
                                                                            }}
                                                                            className="mt-2 border-red-200 text-red-600 hover:bg-red-50"
                                                                        >
                                                                            <Plus className="w-3 h-3 sm:mr-1" />
                                                                            <span className="hidden sm:inline">Section</span>
                                                                        </Button>
                                                                    </div>
                                                                ) : (
                                                                    <div className="space-y-3">
                                                                        {sections.map((section) => {
                                                                            const isSectionExpanded = expandedSections.has(section.id);
                                                                            const tables = section.tables || [];

                                                                            return (
                                                                                <Card key={section.id} className="border-slate-200 bg-slate-50">
                                                                                    <CardHeader className="pb-3">
                                                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                                                            <div className="flex items-start sm:items-center gap-2 sm:gap-3">
                                                                                                <Button
                                                                                                    variant="ghost"
                                                                                                    size="sm"
                                                                                                    onClick={() => toggleSection(section.id)}
                                                                                                    className="p-1"
                                                                                                >
                                                                                                    {isSectionExpanded ? (
                                                                                                        <ChevronDown className="w-4 h-4 text-slate-600" />
                                                                                                    ) : (
                                                                                                        <ChevronRight className="w-4 h-4 text-slate-600" />
                                                                                                    )}
                                                                                                </Button>
                                                                                                <div>
                                                                                                    <div className="flex items-center gap-2">
                                                                                                        <Layers className="w-4 h-4 text-slate-600" />
                                                                                                        <span className="font-semibold text-slate-800">{section.name}</span>
                                                                                                    </div>
                                                                                                    <div className="flex items-center gap-2 mt-1">
                                                                                                        {section.code && (
                                                                                                            <Badge variant="outline" className="text-xs">
                                                                                                                {section.code}
                                                                                                            </Badge>
                                                                                                        )}
                                                                                                        {section.is_ac && (
                                                                                                            <Badge className="text-xs bg-blue-500">AC</Badge>
                                                                                                        )}
                                                                                                        {section.is_smoking_allowed && (
                                                                                                            <Badge className="text-xs bg-orange-500">Smoking</Badge>
                                                                                                        )}
                                                                                                        {section.is_outdoor && (
                                                                                                            <Badge className="text-xs bg-green-500">Outdoor</Badge>
                                                                                                        )}
                                                                                                        <Badge variant="outline" className="text-xs">
                                                                                                            {section.total_tables} tables, {section.total_capacity} seats
                                                                                                        </Badge>
                                                                                                        {!section.is_active && (
                                                                                                            <Badge variant="destructive" className="text-xs">
                                                                                                                Inactive
                                                                                                            </Badge>
                                                                                                        )}
                                                                                                    </div>
                                                                                                </div>
                                                                                            </div>
                                                                                            <div className="flex gap-1">
                                                                                                <Button
                                                                                                    variant="ghost"
                                                                                                    size="sm"
                                                                                                    onClick={() => {
                                                                                                        setSelectedAreaId(area.id);
                                                                                                        setSelectedSectionId(section.id);
                                                                                                        resetTableForm();
                                                                                                        setEditingTable(null);
                                                                                                        setShowTableForm(true);
                                                                                                    }}
                                                                                                    className="text-red-600 hover:text-red-700"
                                                                                                    title="Add Table"
                                                                                                >
                                                                                                    <Plus className="w-3 h-3 sm:mr-1" />
                                                                                                    <span className="hidden sm:inline">Table</span>
                                                                                                </Button>
                                                                                                <Button
                                                                                                    variant="ghost"
                                                                                                    size="sm"
                                                                                                    onClick={() => handleEditSection(section)}
                                                                                                    className="text-red-600 hover:text-red-700"
                                                                                                    title="Edit Section"
                                                                                                >
                                                                                                    <Edit className="w-4 h-4" />
                                                                                                </Button>
                                                                                                <Button
                                                                                                    variant="ghost"
                                                                                                    size="sm"
                                                                                                    onClick={() => setDeletingItem({ type: 'section', id: section.id, name: section.name })}
                                                                                                    className="text-red-600 hover:text-red-700"
                                                                                                    title="Delete Section"
                                                                                                >
                                                                                                    <Trash2 className="w-4 h-4" />
                                                                                                </Button>
                                                                                            </div>
                                                                                        </div>
                                                                                    </CardHeader>

                                                                                    {isSectionExpanded && (
                                                                                        <CardContent>
                                                                                            {tables.length === 0 ? (
                                                                                                <div className="text-center py-4 text-slate-500">
                                                                                                    <p className="text-sm">No tables in this section</p>
                                                                                                    <Button
                                                                                                        variant="outline"
                                                                                                        size="sm"
                                                                                                        onClick={() => {
                                                                                                            setSelectedAreaId(area.id);
                                                                                                            setSelectedSectionId(section.id);
                                                                                                            resetTableForm();
                                                                                                            setShowTableForm(true);
                                                                                                        }}
                                                                                                        className="mt-2 border-red-200 text-red-600 hover:bg-red-50"
                                                                                                    >
                                                                                                        <Plus className="w-3 h-3 sm:mr-1" />
                                                                                                        <span className="hidden sm:inline">Table</span>
                                                                                                    </Button>
                                                                                                </div>
                                                                                            ) : (
                                                                                                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                                                                                                    {tables.map((table) => (
                                                                                                        <Card
                                                                                                            key={table.id}
                                                                                                            className="border-slate-300 bg-white p-3 hover:shadow-md transition-shadow"
                                                                                                        >
                                                                                                            <div className="flex items-start justify-between mb-2">
                                                                                                                <div className="flex-1">
                                                                                                                    <div className="flex items-center gap-2 mb-1">
                                                                                                                        <Table className="w-4 h-4 text-red-500" />
                                                                                                                        <span className="font-semibold text-slate-800">
                                                                                                                            {table.table_number}
                                                                                                                        </span>
                                                                                                                    </div>
                                                                                                                    {table.name && (
                                                                                                                        <p className="text-xs text-slate-600 mb-1">{table.name}</p>
                                                                                                                    )}
                                                                                                                    <div className="flex items-center gap-2">
                                                                                                                        <Badge className={`text-xs ${getStatusColor(table.status)} text-white`}>
                                                                                                                            {table.status}
                                                                                                                        </Badge>
                                                                                                                        <span className="text-xs text-slate-600">
                                                                                                                            {table.capacity} seats
                                                                                                                        </span>
                                                                                                                    </div>
                                                                                                                </div>
                                                                                                                <div className="flex gap-1">
                                                                                                                    <Button
                                                                                                                        variant="ghost"
                                                                                                                        size="sm"
                                                                                                                        onClick={() => handleEditTable(table)}
                                                                                                                        className="h-6 w-6 p-0 text-red-600 hover:text-red-700"
                                                                                                                    >
                                                                                                                        <Edit className="w-3 h-3" />
                                                                                                                    </Button>
                                                                                                                    <Button
                                                                                                                        variant="ghost"
                                                                                                                        size="sm"
                                                                                                                        onClick={() => setDeletingItem({ type: 'table', id: table.id, name: table.table_number })}
                                                                                                                        className="h-6 w-6 p-0 text-red-600 hover:text-red-700"
                                                                                                                    >
                                                                                                                        <Trash2 className="w-3 h-3" />
                                                                                                                    </Button>
                                                                                                                </div>
                                                                                                            </div>
                                                                                                        </Card>
                                                                                                    ))}
                                                                                                </div>
                                                                                            )}
                                                                                        </CardContent>
                                                                                    )}
                                                                                </Card>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                )}
                                                            </CardContent>
                                                        )}
                                                    </Card>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            });
                        })()}
                    </div>

                    {/* Delete Confirmation Dialog */}
                    <AlertDialog open={!!deletingItem} onOpenChange={() => setDeletingItem(null)}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Delete {deletingItem?.type}?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Are you sure you want to delete "{deletingItem?.name}"? This action cannot be undone.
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
        </POSPermissionGuard>
    );
};

export default TablesManagement;


