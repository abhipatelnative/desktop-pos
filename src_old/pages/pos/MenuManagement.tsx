import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
    UtensilsCrossed, Plus, Edit, Trash2, Loader2, Save, X,
    Menu, Image as ImageIcon, ChevronDown, ChevronRight, Upload, GripVertical, Search, Filter
} from "lucide-react";
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    getMenuCategories,
    createMenuCategory,
    updateMenuCategory,
    deleteMenuCategory,
    getMenuItems,
    createMenuItem,
    updateMenuItem,
    deleteMenuItem,
    getItemAddons,
    createItemAddon,
    updateItemAddon,
    deleteItemAddon,
    linkItemAddon,
    unlinkItemAddon,
    getKitchenDepartments,
    uploadMenuItemImage,
    uploadMenuCategoryImage,
    createItemVariant,
    updateItemVariant,
    deleteItemVariant,
    MenuCategory,
    MenuItem,
    ItemAddon,
    ItemAddonMapping,
    KitchenDepartment,
    ItemVariant,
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

const MenuManagement = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    // Categories state
    const [categories, setCategories] = useState<MenuCategory[]>([]);
    const [showCategoryForm, setShowCategoryForm] = useState(false);
    const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null);
    const [deletingCategory, setDeletingCategory] = useState<MenuCategory | null>(null);
    const [categoryFormData, setCategoryFormData] = useState({
        name: "",
        code: "",
        description: "",
        display_order: 0,
        department_id: "",
        is_food: true,
        is_veg: true,
        available_from: "",
        available_until: "",
        available_days: [] as string[],
        is_active: true,
    });

    // Items state
    const [items, setItems] = useState<MenuItem[]>([]);
    const [showItemForm, setShowItemForm] = useState(false);
    const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
    const [deletingItem, setDeletingItem] = useState<MenuItem | null>(null);
    const [addingItemToCategoryId, setAddingItemToCategoryId] = useState<string | null>(null);
    const [itemFormData, setItemFormData] = useState({
        category_id: "",
        name: "",
        short_name: "",
        code: "",
        description: "",
        image_url: "",
        base_price: 0,
        department_id: "", // Legacy: kept for backward compatibility
        department_ids: [] as string[], // New: multiple departments
        food_type: "VEG" as "VEG" | "NON_VEG" | "VEGAN" | "EGG",
        is_bestseller: false,
        is_new: false,
        is_recommended: false,
        is_open_item: false, // Open Item - allows custom name/price at order time
        is_active: true, // Combined active/available into one
        preparation_time_minutes: 15,
        calories: 0,
        tags: [] as string[],
        display_order: 0,
    });

    // Variants state for item
    const [itemVariants, setItemVariants] = useState<Array<{
        id?: string;
        name: string;
        variant_type: 'SIZE' | 'PORTION' | 'STYLE' | 'QUANTITY' | 'OTHER';
        price: number;
        is_default: boolean;
    }>>([]);
    const [uploadingImage, setUploadingImage] = useState(false);

    // Quick Add Form state
    const [quickAddCategoryId, setQuickAddCategoryId] = useState<string | null>(null);
    const [quickAddData, setQuickAddData] = useState({
        name: "",
        short_name: "",
        code: "",
        description: "",
        base_price: 0,
        food_type: "VEG" as "VEG" | "NON_VEG" | "VEGAN" | "EGG",
    });
    const [quickAddVariants, setQuickAddVariants] = useState<Array<{
        name: string;
        variant_type: 'SIZE' | 'PORTION' | 'STYLE' | 'QUANTITY' | 'OTHER';
        price: number;
        is_default: boolean;
    }>>([]);
    const [savingQuickAdd, setSavingQuickAdd] = useState(false);
    const [quickAddedItems, setQuickAddedItems] = useState<Array<{
        name: string;
        price: number;
        food_type: string;
        variantCount: number;
    }>>([]);
    const [quickAddSelectedAddons, setQuickAddSelectedAddons] = useState<string[]>([]);

    // Addons state
    const [addons, setAddons] = useState<ItemAddon[]>([]);
    const [showAddonForm, setShowAddonForm] = useState(false);
    const [editingAddon, setEditingAddon] = useState<ItemAddon | null>(null);
    const [deletingAddon, setDeletingAddon] = useState<ItemAddon | null>(null);
    const [addonFormData, setAddonFormData] = useState({
        name: "",
        description: "",
        price: 0,
        addon_type: "EXTRA" as "TOPPING" | "SIDE" | "EXTRA" | "UPGRADE" | "OTHER",
        max_quantity: 5,
        is_active: true,
    });
    const [addonManagerMode, setAddonManagerMode] = useState<'list' | 'form'>('list');

    // Link addon to item state
    const [showLinkAddonDialog, setShowLinkAddonDialog] = useState(false);
    const [linkingAddonToItem, setLinkingAddonToItem] = useState<MenuItem | null>(null);
    const [selectedAddonToLink, setSelectedAddonToLink] = useState<string>("");

    // Departments for dropdowns
    const [departments, setDepartments] = useState<KitchenDepartment[]>([]);
    const [saving, setSaving] = useState(false);
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());

    // Search and Filter state
    const [searchQuery, setSearchQuery] = useState("");
    const [filterFoodType, setFilterFoodType] = useState<string>("ALL");
    const [filterActive, setFilterActive] = useState<string>("ALL");
    const [filterHasVariants, setFilterHasVariants] = useState<string>("ALL");
    const [filterHasAddons, setFilterHasAddons] = useState<string>("ALL");

    const loadData = useCallback(async () => {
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

            const [categoriesResponse, itemsResponse, addonsResponse, departmentsResponse] = await Promise.all([
                getMenuCategories(restaurantData.id),
                getMenuItems(restaurantData.id), // Load all items for management
                getItemAddons(restaurantData.id),
                getKitchenDepartments(restaurantData.id),
            ]);

            if (categoriesResponse.success && categoriesResponse.data) {
                setCategories(categoriesResponse.data);
            }
            if (itemsResponse.success && itemsResponse.data) {
                setItems(itemsResponse.data);
            }
            if (addonsResponse.success && addonsResponse.data) {
                setAddons(addonsResponse.data);
            }
            if (departmentsResponse.success && departmentsResponse.data) {
                setDepartments(departmentsResponse.data);
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to load data";
            console.error("Error loading data:", error);
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [navigate, toast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // ============================================
    // CATEGORIES HANDLERS
    // ============================================
    const handleCategorySubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!restaurantId) return;

        setSaving(true);
        try {
            const payload = {
                ...categoryFormData,
                display_order: Number(categoryFormData.display_order),
                available_from: categoryFormData.available_from && categoryFormData.available_from.trim() !== '' ? categoryFormData.available_from : undefined,
                available_until: categoryFormData.available_until && categoryFormData.available_until.trim() !== '' ? categoryFormData.available_until : undefined,
                available_days: categoryFormData.available_days.length > 0 ? categoryFormData.available_days : undefined,
            };

            let response;
            if (editingCategory) {
                response = await updateMenuCategory(editingCategory.id, payload);
            } else {
                response = await createMenuCategory(restaurantId, payload);
            }

            if (response.success) {
                toast({
                    title: "Success",
                    description: editingCategory ? "Category updated successfully" : "Category created successfully",
                });
                setShowCategoryForm(false);
                setEditingCategory(null);
                resetCategoryForm();
                loadData();
            } else {
                throw new Error(response.error || "Failed to save category");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to save category";
            console.error("Error updating menu category:", error);
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteCategory = async () => {
        if (!deletingCategory) return;
        setSaving(true);
        try {
            const response = await deleteMenuCategory(deletingCategory.id);
            if (response.success) {
                toast({ title: "Success", description: "Category deleted successfully" });
                setDeletingCategory(null);
                loadData();
            } else {
                throw new Error(response.error || "Failed to delete category");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to delete category";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const resetCategoryForm = () => {
        setCategoryFormData({
            name: "", code: "", description: "", display_order: 0, department_id: "",
            is_food: true, is_veg: true, available_from: "",
            available_until: "", available_days: [], is_active: true,
        });
    };

    const openCategoryForm = (category?: MenuCategory) => {
        if (category) {
            setEditingCategory(category);
            setCategoryFormData({
                name: category.name, code: category.code || "", description: category.description || "",
                display_order: category.display_order, department_id: category.department_id || "",
                is_food: category.is_food, is_veg: category.is_veg,
                available_from: category.available_from || "", available_until: category.available_until || "",
                available_days: category.available_days || [], is_active: category.is_active,
            });
        } else {
            setEditingCategory(null);
            resetCategoryForm();
        }
        setShowCategoryForm(true);
    };

    // ============================================
    // ITEMS HANDLERS
    // ============================================
    const handleItemSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!restaurantId || !itemFormData.category_id) return;

        setSaving(true);
        try {
            // Ensure base_price is always a valid number (never null/undefined/NaN)
            const basePrice = itemFormData.base_price !== null && itemFormData.base_price !== undefined
                ? Number(itemFormData.base_price)
                : 0;

            if (isNaN(basePrice) || basePrice < 0) {
                toast({
                    title: "Error",
                    description: "Base price must be a valid number",
                    variant: "destructive",
                });
                setSaving(false);
                return;
            }

            const payload = {
                ...itemFormData,
                base_price: basePrice,
                preparation_time_minutes: Number(itemFormData.preparation_time_minutes) || 0,
                calories: itemFormData.calories ? Number(itemFormData.calories) : undefined,
                display_order: Number(itemFormData.display_order) || 0,
                tags: itemFormData.tags.length > 0 ? itemFormData.tags : undefined,
                image_url: itemFormData.image_url || null,
                department_id: itemFormData.department_ids.length > 0 ? itemFormData.department_ids[0] : (itemFormData.department_id && itemFormData.department_id.trim() !== '' ? itemFormData.department_id : undefined), // Legacy: first department
                department_ids: itemFormData.department_ids.length > 0 ? itemFormData.department_ids : undefined, // New: multiple departments
            };

            let response;
            let itemId: string;

            if (editingItem) {
                response = await updateMenuItem(editingItem.id, payload);
                itemId = editingItem.id;
            } else {
                response = await createMenuItem(restaurantId, payload);
                itemId = response.data?.id || '';
            }

            if (response.success && itemId) {
                // Save variants if any (or if we need to delete existing ones)
                if (itemVariants.length > 0 || (editingItem && editingItem.variants && editingItem.variants.length > 0)) {
                    try {
                        // If editing, we need to handle existing variants
                        if (editingItem && editingItem.variants) {
                            // Delete variants that were removed
                            const existingVariantIds = editingItem.variants.map(v => v.id);
                            const currentVariantIds = itemVariants.filter(v => v.id).map(v => v.id);
                            const variantsToDelete = existingVariantIds.filter(id => !currentVariantIds.includes(id));

                            for (const variantId of variantsToDelete) {
                                await deleteItemVariant(variantId);
                            }
                        }

                        // Create or update variants
                        for (let i = 0; i < itemVariants.length; i++) {
                            const variant = itemVariants[i];
                            const variantPayload = {
                                name: variant.name,
                                variant_type: variant.variant_type,
                                price: variant.price,
                                is_default: variant.is_default,
                                display_order: i,
                                is_active: true,
                            };

                            if (variant.id) {
                                // Update existing variant
                                await updateItemVariant(variant.id, variantPayload);
                            } else {
                                // Create new variant
                                await createItemVariant(itemId, variantPayload);
                            }
                        }
                    } catch (variantError) {
                        console.error('Error saving variants:', variantError);
                        toast({
                            title: "Warning",
                            description: "Item saved but some variants failed to save",
                            variant: "destructive",
                        });
                    }
                }

                toast({
                    title: "Success",
                    description: editingItem ? "Item updated successfully" : "Item created successfully",
                });
                setShowItemForm(false);
                setEditingItem(null);
                setAddingItemToCategoryId(null);
                resetItemForm();
                loadData();
            } else {
                throw new Error(response.error || "Failed to save item");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to save item";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteItem = async () => {
        if (!deletingItem) return;
        setSaving(true);
        try {
            const response = await deleteMenuItem(deletingItem.id);
            if (response.success) {
                toast({ title: "Success", description: "Item deleted successfully" });
                setDeletingItem(null);
                loadData();
            } else {
                throw new Error(response.error || "Failed to delete item");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to delete item";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const handleToggleItemActive = async (itemId: string, currentStatus: boolean) => {
        setSaving(true);
        try {
            const response = await updateMenuItem(itemId, { is_active: !currentStatus });
            if (response.success) {
                // Update items state directly instead of reloading all data
                setItems(prevItems =>
                    prevItems.map(item =>
                        item.id === itemId
                            ? { ...item, is_active: !currentStatus }
                            : item
                    )
                );

                toast({
                    title: "Success",
                    description: `Item ${!currentStatus ? "activated" : "deactivated"} successfully`,
                });
            } else {
                throw new Error(response.error || "Failed to update item status");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to update item status";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const resetItemForm = () => {
        setItemFormData({
            category_id: addingItemToCategoryId || "", name: "", short_name: "", code: "",
            description: "", image_url: "", base_price: 0,
            department_id: "", department_ids: [], food_type: "VEG",
            is_bestseller: false, is_new: false, is_recommended: false, is_open_item: false, is_active: true,
            preparation_time_minutes: 15, calories: 0, tags: [], display_order: 0,
        });
        setItemVariants([]);
    };

    // Quick Add Functions
    const openQuickAdd = (categoryId: string) => {
        setQuickAddCategoryId(categoryId);
        setQuickAddData({ name: "", short_name: "", code: "", description: "", base_price: 0, food_type: "VEG" });
        setQuickAddVariants([]);
        setQuickAddSelectedAddons([]);
        setQuickAddedItems([]);
    };

    const resetQuickAddForm = () => {
        setQuickAddData({ name: "", short_name: "", code: "", description: "", base_price: 0, food_type: "VEG" });
        setQuickAddVariants([]);
        setQuickAddSelectedAddons([]);
    };

    const closeQuickAdd = () => {
        setQuickAddCategoryId(null);
        setQuickAddData({ name: "", short_name: "", code: "", description: "", base_price: 0, food_type: "VEG" });
        setQuickAddVariants([]);
        setQuickAddSelectedAddons([]);
        setQuickAddedItems([]);
        loadData(); // Refresh items when closing
    };

    const toggleQuickAddAddon = (addonId: string) => {
        setQuickAddSelectedAddons(prev =>
            prev.includes(addonId)
                ? prev.filter(id => id !== addonId)
                : [...prev, addonId]
        );
    };

    const handleQuickAddSubmit = async (e: React.FormEvent, continueAdding: boolean = false) => {
        e.preventDefault();
        if (!restaurantId || !quickAddCategoryId || !quickAddData.name.trim()) return;

        // Validate: if no variants, base_price is required; if variants exist, base_price can be 0
        if (quickAddVariants.length === 0 && quickAddData.base_price <= 0) {
            toast({ title: "Error", description: "Please enter a base price or add variants", variant: "destructive" });
            return;
        }

        setSavingQuickAdd(true);
        try {
            const finalPrice = quickAddVariants.length > 0
                ? (quickAddVariants.find(v => v.is_default)?.price || quickAddVariants[0]?.price || 0)
                : quickAddData.base_price;

            const payload = {
                category_id: quickAddCategoryId,
                name: quickAddData.name.trim(),
                short_name: quickAddData.short_name.trim() || undefined,
                code: quickAddData.code.trim().toUpperCase() || undefined,
                description: quickAddData.description.trim() || undefined,
                base_price: finalPrice,
                food_type: quickAddData.food_type,
                is_active: true,
            };

            const response = await createMenuItem(restaurantId, payload);
            if (response.success && response.data) {
                const itemId = response.data.id;

                // Create variants if any
                if (quickAddVariants.length > 0) {
                    await Promise.all(quickAddVariants.map(async (variant, index) => {
                        await createItemVariant(itemId, {
                            name: variant.name,
                            variant_type: variant.variant_type,
                            price: variant.price,
                            display_order: index,
                            is_default: variant.is_default,
                            is_active: true,
                        });
                    }));
                }

                // Link addons if any selected
                if (quickAddSelectedAddons.length > 0) {
                    await Promise.all(quickAddSelectedAddons.map(async (addonId) => {
                        await linkItemAddon(itemId, { addon_id: addonId });
                    }));
                }

                // Add to recently added list
                setQuickAddedItems(prev => [...prev, {
                    name: quickAddData.name.trim(),
                    price: finalPrice,
                    food_type: quickAddData.food_type,
                    variantCount: quickAddVariants.length,
                }]);

                toast({ title: "✓ Added", description: quickAddData.name.trim() });

                if (continueAdding) {
                    // Reset form for next item
                    resetQuickAddForm();
                } else {
                    // Close and refresh
                    closeQuickAdd();
                }
            } else {
                throw new Error(response.error || "Failed to add item");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to add item";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSavingQuickAdd(false);
        }
    };

    const addQuickAddVariant = () => {
        setQuickAddVariants([...quickAddVariants, {
            name: '',
            variant_type: 'SIZE',
            price: 0,
            is_default: quickAddVariants.length === 0
        }]);
    };

    const updateQuickAddVariant = (index: number, field: string, value: string | number | boolean) => {
        const newVariants = [...quickAddVariants];
        if (field === 'is_default' && value === true) {
            // Only one can be default
            newVariants.forEach((v, i) => { v.is_default = i === index; });
        } else {
            (newVariants[index] as Record<string, string | number | boolean>)[field] = value;
        }
        setQuickAddVariants(newVariants);
    };

    const removeQuickAddVariant = (index: number) => {
        const newVariants = quickAddVariants.filter((_, i) => i !== index);
        // If we removed the default, make the first one default
        if (quickAddVariants[index].is_default && newVariants.length > 0) {
            newVariants[0].is_default = true;
        }
        setQuickAddVariants(newVariants);
        setItemVariants([]);
    };

    const openItemForm = (item?: MenuItem, categoryId?: string) => {
        if (item) {
            setEditingItem(item);
            // Get department_ids from item (either from new field or legacy department_id)
            const deptIds = item.department_ids || (item.department_id ? [item.department_id] : []);
            setItemFormData({
                category_id: item.category_id, name: item.name, short_name: item.short_name || "",
                code: item.code || "", description: item.description || "", image_url: item.image_url || "",
                base_price: item.base_price,
                department_id: item.department_id || "", // Legacy
                department_ids: deptIds, // New: multiple departments
                food_type: item.food_type || "VEG",
                is_bestseller: item.is_bestseller, is_new: item.is_new,
                is_recommended: item.is_recommended, is_open_item: (item as any).is_open_item || false, is_active: item.is_active,
                preparation_time_minutes: item.preparation_time_minutes, calories: item.calories || 0,
                tags: item.tags || [], display_order: item.display_order,
            });
            // Load existing variants
            if (item.variants && item.variants.length > 0) {
                setItemVariants(item.variants.map(v => ({
                    id: v.id,
                    name: v.name,
                    variant_type: v.variant_type,
                    price: v.price,
                    is_default: v.is_default,
                })));
            } else {
                setItemVariants([]);
            }
        } else {
            setEditingItem(null);
            setAddingItemToCategoryId(categoryId || null);
            setItemFormData({
                category_id: categoryId || "", name: "", short_name: "", code: "",
                description: "", image_url: "", base_price: 0,
                department_id: "", department_ids: [], food_type: "VEG",
                is_bestseller: false, is_new: false, is_recommended: false, is_open_item: false, is_active: true,
                preparation_time_minutes: 15, calories: 0, tags: [], display_order: 0,
            });
            setItemVariants([]);
        }
        setShowItemForm(true);
    };

    const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || !restaurantId) return;

        setUploadingImage(true);
        try {
            const response = await uploadMenuItemImage(restaurantId, file);

            if (response.success && response.data) {
                setItemFormData({ ...itemFormData, image_url: response.data.image_url });
                toast({
                    title: "Success",
                    description: "Image uploaded successfully",
                });
            } else {
                throw new Error(response.error || "Failed to upload image");
            }
        } catch (error) {
            console.error('Error uploading image:', error);
            const errorMessage = error instanceof Error ? error.message : "Failed to upload image";
            toast({
                title: "Error",
                description: errorMessage,
                variant: "destructive",
            });
        } finally {
            setUploadingImage(false);
            event.target.value = '';
        }
    };

    // ============================================
    // ADDONS HANDLERS
    // ============================================
    const handleAddonSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!restaurantId) return;

        setSaving(true);
        try {
            const payload = {
                ...addonFormData,
                price: Number(addonFormData.price),
                max_quantity: Number(addonFormData.max_quantity),
            };

            let response;
            if (editingAddon) {
                response = await updateItemAddon(editingAddon.id, payload);
            } else {
                response = await createItemAddon(restaurantId, payload);
            }

            if (response.success) {
                toast({
                    title: "Success",
                    description: editingAddon ? "Addon updated successfully" : "Addon created successfully",
                });
                setEditingAddon(null);
                resetAddonForm();
                setAddonManagerMode('list');
                loadData();
            } else {
                throw new Error(response.error || "Failed to save addon");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to save addon";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteAddon = async () => {
        if (!deletingAddon) return;
        setSaving(true);
        try {
            const response = await deleteItemAddon(deletingAddon.id);
            if (response.success) {
                toast({ title: "Success", description: "Addon deleted successfully" });
                setDeletingAddon(null);
                loadData();
            } else {
                throw new Error(response.error || "Failed to delete addon");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to delete addon";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const resetAddonForm = () => {
        setAddonFormData({
            name: "", description: "", price: 0, addon_type: "EXTRA",
            max_quantity: 5, is_active: true,
        });
    };

    const openAddonForm = (addon?: ItemAddon) => {
        if (addon) {
            setEditingAddon(addon);
            setAddonFormData({
                name: addon.name, description: addon.description || "", price: addon.price,
                addon_type: addon.addon_type, max_quantity: addon.max_quantity,
                is_active: addon.is_active,
            });
        } else {
            setEditingAddon(null);
            resetAddonForm();
        }
        setAddonManagerMode('form');
        setShowAddonForm(true);
    };

    // ============================================
    // LINK ADDON TO ITEM HANDLERS
    // ============================================
    const openLinkAddonDialog = (item: MenuItem) => {
        setLinkingAddonToItem(item);
        setSelectedAddonToLink("");
        setShowLinkAddonDialog(true);
    };

    const handleLinkAddon = async () => {
        if (!linkingAddonToItem || !selectedAddonToLink) return;
        setSaving(true);
        try {
            const response = await linkItemAddon(linkingAddonToItem.id, { addon_id: selectedAddonToLink });
            if (response.success) {
                toast({ title: "Success", description: "Addon linked to item successfully" });
                setShowLinkAddonDialog(false);
                setLinkingAddonToItem(null);
                setSelectedAddonToLink("");
                loadData();
            } else {
                throw new Error(response.error || "Failed to link addon");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to link addon";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const handleUnlinkAddon = async (itemId: string, addonId: string) => {
        setSaving(true);
        try {
            const response = await unlinkItemAddon(itemId, addonId);
            if (response.success) {
                toast({ title: "Success", description: "Addon removed from item" });
                loadData();
            } else {
                throw new Error(response.error || "Failed to unlink addon");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to unlink addon";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const toggleCategoryExpanded = (categoryId: string) => {
        const newExpanded = new Set(expandedCategories);
        if (newExpanded.has(categoryId)) {
            newExpanded.delete(categoryId);
        } else {
            newExpanded.add(categoryId);
        }
        setExpandedCategories(newExpanded);
    };

    const getItemsForCategory = (categoryId: string) => {
        return items
            .filter(item => item.category_id === categoryId)
            .sort((a, b) => a.display_order - b.display_order);
    };

    // Filter items based on search and filters
    const getFilteredItemsForCategory = (categoryId: string) => {
        let filtered = getItemsForCategory(categoryId);

        // Search filter
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(item =>
                item.name.toLowerCase().includes(query) ||
                item.short_name?.toLowerCase().includes(query) ||
                item.code?.toLowerCase().includes(query) ||
                item.description?.toLowerCase().includes(query)
            );
        }

        // Food type filter
        if (filterFoodType !== "ALL") {
            filtered = filtered.filter(item => item.food_type === filterFoodType);
        }

        // Active status filter
        if (filterActive === "ACTIVE") {
            filtered = filtered.filter(item => item.is_active);
        } else if (filterActive === "INACTIVE") {
            filtered = filtered.filter(item => !item.is_active);
        }

        // Has variants filter
        if (filterHasVariants === "YES") {
            filtered = filtered.filter(item => item.variants && item.variants.length > 0);
        } else if (filterHasVariants === "NO") {
            filtered = filtered.filter(item => !item.variants || item.variants.length === 0);
        }

        // Has addons filter
        if (filterHasAddons === "YES") {
            filtered = filtered.filter(item => item.addons && item.addons.length > 0);
        } else if (filterHasAddons === "NO") {
            filtered = filtered.filter(item => !item.addons || item.addons.length === 0);
        }

        return filtered;
    };

    // Filter categories based on search (if category name matches or has matching items)
    const getFilteredCategories = () => {
        if (!searchQuery.trim() && filterFoodType === "ALL" && filterActive === "ALL" && filterHasVariants === "ALL" && filterHasAddons === "ALL") {
            return categories;
        }

        return categories.filter(category => {
            // Check if category name matches search
            if (searchQuery.trim() && category.name.toLowerCase().includes(searchQuery.toLowerCase())) {
                return true;
            }
            // Check if category has any matching items
            const matchingItems = getFilteredItemsForCategory(category.id);
            return matchingItems.length > 0;
        });
    };

    const clearFilters = () => {
        setSearchQuery("");
        setFilterFoodType("ALL");
        setFilterActive("ALL");
        setFilterHasVariants("ALL");
        setFilterHasAddons("ALL");
    };

    const hasActiveFilters = searchQuery.trim() || filterFoodType !== "ALL" || filterActive !== "ALL" || filterHasVariants !== "ALL" || filterHasAddons !== "ALL";

    const getAddonDetails = (addonId: string) => {
        return addons.find(a => a.id === addonId);
    };

    // Drag and drop sensors
    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    // Handle drag end for categories
    const handleCategoryDragEnd = async (event: DragEndEvent) => {
        const { active, over } = event;

        if (!over || active.id === over.id) {
            return;
        }

        const sortedCategories = [...categories].sort((a, b) => a.display_order - b.display_order);
        const oldIndex = sortedCategories.findIndex((cat) => cat.id === active.id);
        const newIndex = sortedCategories.findIndex((cat) => cat.id === over.id);

        if (oldIndex === -1 || newIndex === -1) {
            return;
        }

        // Reorder categories locally
        const reorderedCategories = arrayMove(sortedCategories, oldIndex, newIndex);

        // Update display_order for all categories
        setSaving(true);
        try {
            const updatePromises = reorderedCategories.map((category, index) => {
                if (category.display_order !== index) {
                    return updateMenuCategory(category.id, { display_order: index });
                }
                return Promise.resolve({ success: true });
            });

            await Promise.all(updatePromises);

            // Reload data to get updated order
            await loadData();

            toast({
                title: "Success",
                description: "Category order updated successfully",
            });
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to update category order";
            toast({
                title: "Error",
                description: errorMessage,
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    // Handle drag end for menu items
    const handleDragEnd = async (event: DragEndEvent, categoryId: string) => {
        const { active, over } = event;

        if (!over || active.id === over.id) {
            return;
        }

        const categoryItems = getItemsForCategory(categoryId);
        const oldIndex = categoryItems.findIndex((item) => item.id === active.id);
        const newIndex = categoryItems.findIndex((item) => item.id === over.id);

        if (oldIndex === -1 || newIndex === -1) {
            return;
        }

        // Reorder items locally
        const reorderedItems = arrayMove(categoryItems, oldIndex, newIndex);

        // Update display_order for all items in the category
        setSaving(true);
        try {
            const updatePromises = reorderedItems.map((item, index) => {
                if (item.display_order !== index) {
                    return updateMenuItem(item.id, { display_order: index });
                }
                return Promise.resolve({ success: true });
            });

            await Promise.all(updatePromises);

            // Reload data to get updated order
            await loadData();

            toast({
                title: "Success",
                description: "Item order updated successfully",
            });
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to update item order";
            toast({
                title: "Error",
                description: errorMessage,
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <POSPermissionGuard module="pos_menu">
                <>
                    <div className="flex items-center justify-center h-full">
                        <Loader2 className="h-8 w-8 animate-spin text-red-500" />
                        <p className="ml-2 text-slate-600">Loading menu...</p>
                    </div>
                </>
            </POSPermissionGuard>
        );
    }

    return (
        <POSPermissionGuard module="pos_menu">
            <>
                <div className="p-6">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-2xl font-bold text-slate-800">Manage Menu</h2>
                        <div className="flex items-center gap-2">
                            <Button
                                onClick={() => {
                                    setAddonManagerMode('list');
                                    setShowAddonForm(true);
                                }}
                                className="bg-purple-500 hover:bg-purple-600 text-white"
                            >
                                <Plus className="w-4 h-4 mr-2" />
                                Addons
                            </Button>
                            <Button
                                onClick={() => openCategoryForm()}
                                className="bg-green-500 hover:bg-green-600 text-white"
                            >
                                <Plus className="w-4 h-4 mr-2" />
                                Add Category
                            </Button>
                        </div>
                    </div>



                    {/* Search and Filters */}
                    <Card className="mb-4 border-slate-200">
                        <CardContent className="p-4">
                            <div className="space-y-3">
                                {/* Search Bar */}
                                <div className="flex items-center gap-3">
                                    <div className="relative flex-1">
                                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                                        <Input
                                            placeholder="Search items by name, code, or description..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="pl-10"
                                        />
                                    </div>
                                    {hasActiveFilters && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={clearFilters}
                                            className="text-slate-600 hover:text-slate-800"
                                        >
                                            <X className="w-4 h-4 mr-1" />
                                            Clear
                                        </Button>
                                    )}
                                </div>

                                {/* Filter Options */}
                                <div className="flex items-center gap-3 flex-wrap">
                                    <div className="flex items-center gap-2">
                                        <Filter className="w-4 h-4 text-slate-500" />
                                        <span className="text-sm font-medium text-slate-600">Filters:</span>
                                    </div>

                                    {/* Food Type Filter */}
                                    <Select value={filterFoodType} onValueChange={setFilterFoodType}>
                                        <SelectTrigger className="w-40 h-9">
                                            <SelectValue placeholder="Food Type" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="ALL">All Types</SelectItem>
                                            <SelectItem value="VEG">🟢 Veg</SelectItem>
                                            <SelectItem value="NON_VEG">🔴 Non-Veg</SelectItem>
                                            <SelectItem value="VEGAN">🌱 Vegan</SelectItem>
                                            <SelectItem value="EGG">🟡 Egg</SelectItem>
                                        </SelectContent>
                                    </Select>

                                    {/* Active Status Filter */}
                                    <Select value={filterActive} onValueChange={setFilterActive}>
                                        <SelectTrigger className="w-36 h-9">
                                            <SelectValue placeholder="Status" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="ALL">All Status</SelectItem>
                                            <SelectItem value="ACTIVE">Active</SelectItem>
                                            <SelectItem value="INACTIVE">Inactive</SelectItem>
                                        </SelectContent>
                                    </Select>

                                    {/* Has Variants Filter */}
                                    <Select value={filterHasVariants} onValueChange={setFilterHasVariants}>
                                        <SelectTrigger className="w-36 h-9">
                                            <SelectValue placeholder="Variants" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="ALL">All Items</SelectItem>
                                            <SelectItem value="YES">Has Variants</SelectItem>
                                            <SelectItem value="NO">No Variants</SelectItem>
                                        </SelectContent>
                                    </Select>

                                    {/* Has Addons Filter */}
                                    <Select value={filterHasAddons} onValueChange={setFilterHasAddons}>
                                        <SelectTrigger className="w-36 h-9">
                                            <SelectValue placeholder="Addons" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="ALL">All Items</SelectItem>
                                            <SelectItem value="YES">Has Addons</SelectItem>
                                            <SelectItem value="NO">No Addons</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Active Filters Summary */}
                                {hasActiveFilters && (
                                    <div className="flex items-center gap-2 text-sm text-slate-600">
                                        <span className="font-medium">Active filters:</span>
                                        {searchQuery.trim() && (
                                            <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                                                Search: "{searchQuery}"
                                            </Badge>
                                        )}
                                        {filterFoodType !== "ALL" && (
                                            <Badge variant="secondary" className="bg-green-100 text-green-700">
                                                {filterFoodType === "VEG" ? "🟢 Veg" : filterFoodType === "NON_VEG" ? "🔴 Non-Veg" : filterFoodType === "VEGAN" ? "🌱 Vegan" : "🟡 Egg"}
                                            </Badge>
                                        )}
                                        {filterActive !== "ALL" && (
                                            <Badge variant="secondary" className="bg-purple-100 text-purple-700">
                                                {filterActive === "ACTIVE" ? "Active" : "Inactive"}
                                            </Badge>
                                        )}
                                        {filterHasVariants !== "ALL" && (
                                            <Badge variant="secondary" className="bg-orange-100 text-orange-700">
                                                {filterHasVariants === "YES" ? "Has Variants" : "No Variants"}
                                            </Badge>
                                        )}
                                        {filterHasAddons !== "ALL" && (
                                            <Badge variant="secondary" className="bg-pink-100 text-pink-700">
                                                {filterHasAddons === "YES" ? "Has Addons" : "No Addons"}
                                            </Badge>
                                        )}
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Categories List */}
                    <div className="space-y-3">
                        {categories.length === 0 ? (
                            <Card className="border-slate-200">
                                <CardContent className="p-8 text-center text-slate-500">
                                    <p>No categories found. Create your first category to get started.</p>
                                </CardContent>
                            </Card>
                        ) : (
                            <DndContext
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragEnd={handleCategoryDragEnd}
                            >
                                <SortableContext
                                    items={categories.map(cat => cat.id)}
                                    strategy={verticalListSortingStrategy}
                                >
                                    {getFilteredCategories()
                                        .sort((a, b) => a.display_order - b.display_order)
                                        .map((category) => {
                                            const categoryItems = getFilteredItemsForCategory(category.id);
                                            const isExpanded = expandedCategories.has(category.id);

                                            return (
                                                <SortableCategory
                                                    key={category.id}
                                                    category={category}
                                                    categoryItems={categoryItems}
                                                    isExpanded={isExpanded}
                                                    departments={departments}
                                                    toggleCategoryExpanded={toggleCategoryExpanded}
                                                    openItemForm={openItemForm}
                                                    openCategoryForm={openCategoryForm}
                                                    setDeletingCategory={setDeletingCategory}
                                                    getAddonDetails={getAddonDetails}
                                                    handleUnlinkAddon={handleUnlinkAddon}
                                                    openLinkAddonDialog={openLinkAddonDialog}
                                                    setDeletingItem={setDeletingItem}
                                                    sensors={sensors}
                                                    handleDragEnd={handleDragEnd}
                                                    handleToggleItemActive={handleToggleItemActive}
                                                    // Quick Add props
                                                    quickAddCategoryId={quickAddCategoryId}
                                                    quickAddData={quickAddData}
                                                    quickAddVariants={quickAddVariants}
                                                    quickAddedItems={quickAddedItems}
                                                    savingQuickAdd={savingQuickAdd}
                                                    openQuickAdd={openQuickAdd}
                                                    closeQuickAdd={closeQuickAdd}
                                                    setQuickAddData={setQuickAddData}
                                                    handleQuickAddSubmit={handleQuickAddSubmit}
                                                    addQuickAddVariant={addQuickAddVariant}
                                                    updateQuickAddVariant={updateQuickAddVariant}
                                                    removeQuickAddVariant={removeQuickAddVariant}
                                                    quickAddSelectedAddons={quickAddSelectedAddons}
                                                    availableAddons={addons}
                                                    toggleQuickAddAddon={toggleQuickAddAddon}
                                                />
                                            );
                                        })}
                                </SortableContext>
                            </DndContext>
                        )}
                    </div>


                    {/* CATEGORY FORM DIALOG */}
                    {showCategoryForm && (
                        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                            <Card className="w-full max-w-3xl max-h-[90vh] overflow-hidden border-slate-200 bg-white shadow-2xl">
                                <CardHeader className="bg-gradient-to-r from-green-500 to-green-600 text-white">
                                    <div className="flex items-center justify-between">
                                        <CardTitle className="text-xl font-bold">
                                            {editingCategory ? "Edit Category" : "Add New Category"}
                                        </CardTitle>
                                        <Button variant="ghost" size="sm" className="text-white hover:bg-green-700" onClick={() => {
                                            setShowCategoryForm(false);
                                            setEditingCategory(null);
                                            resetCategoryForm();
                                        }}>
                                            <X className="w-5 h-5" />
                                        </Button>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
                                    <form onSubmit={handleCategorySubmit} className="space-y-6">
                                        {/* Basic Information */}
                                        <div className="space-y-4">
                                            <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide border-b pb-2">Basic Information</h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <Label htmlFor="name" className="text-slate-700 font-medium">Category Name *</Label>
                                                    <Input
                                                        id="name"
                                                        value={categoryFormData.name}
                                                        onChange={(e) => setCategoryFormData({ ...categoryFormData, name: e.target.value })}
                                                        placeholder="e.g., Appetizers, Main Course"
                                                        className="mt-1"
                                                        required
                                                    />
                                                </div>
                                                <div>
                                                    <Label htmlFor="code" className="text-slate-700 font-medium">Category Code</Label>
                                                    <Input
                                                        id="code"
                                                        value={categoryFormData.code}
                                                        onChange={(e) => setCategoryFormData({ ...categoryFormData, code: e.target.value.toUpperCase() })}
                                                        placeholder="e.g., APP, MAIN"
                                                        className="mt-1"
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <Label htmlFor="description" className="text-slate-700 font-medium">Description</Label>
                                                <Textarea
                                                    id="description"
                                                    value={categoryFormData.description}
                                                    onChange={(e) => setCategoryFormData({ ...categoryFormData, description: e.target.value })}
                                                    placeholder="Brief description of this category"
                                                    rows={3}
                                                    className="mt-1"
                                                />
                                            </div>
                                        </div>

                                        {/* Settings */}
                                        <div className="space-y-4">
                                            <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide border-b pb-2">Settings</h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <Label htmlFor="display_order" className="text-slate-700 font-medium">Display Order</Label>
                                                    <Input
                                                        id="display_order"
                                                        type="number"
                                                        value={categoryFormData.display_order}
                                                        onChange={(e) => setCategoryFormData({ ...categoryFormData, display_order: parseInt(e.target.value) || 0 })}
                                                        placeholder="0"
                                                        className="mt-1"
                                                    />
                                                </div>
                                                <div>
                                                    <Label htmlFor="department_id" className="text-slate-700 font-medium">Kitchen Department</Label>
                                                    <Select
                                                        value={categoryFormData.department_id || "none"}
                                                        onValueChange={(value) => setCategoryFormData({ ...categoryFormData, department_id: value === "none" ? "" : value })}
                                                    >
                                                        <SelectTrigger className="mt-1">
                                                            <SelectValue placeholder="Select Department" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="none">None</SelectItem>
                                                            {departments.map((dept) => (
                                                                <SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-slate-50 rounded-lg">
                                                <div className="flex items-center space-x-2">
                                                    <Switch id="is_food" checked={categoryFormData.is_food}
                                                        onCheckedChange={(checked) => setCategoryFormData({ ...categoryFormData, is_food: checked })} />
                                                    <Label htmlFor="is_food" className="text-sm font-medium cursor-pointer">Food Item</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <Switch id="is_veg" checked={categoryFormData.is_veg}
                                                        onCheckedChange={(checked) => setCategoryFormData({ ...categoryFormData, is_veg: checked })} />
                                                    <Label htmlFor="is_veg" className="text-sm font-medium cursor-pointer">Vegetarian</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <Switch id="is_active" checked={categoryFormData.is_active}
                                                        onCheckedChange={(checked) => setCategoryFormData({ ...categoryFormData, is_active: checked })} />
                                                    <Label htmlFor="is_active" className="text-sm font-medium cursor-pointer">Active</Label>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Action Buttons */}
                                        <div className="flex gap-3 justify-end pt-4 border-t">
                                            <Button type="button" variant="outline" onClick={() => {
                                                setShowCategoryForm(false); setEditingCategory(null); resetCategoryForm();
                                            }} className="px-6">Cancel</Button>
                                            <Button type="submit" className="bg-green-500 hover:bg-green-600 px-6" disabled={saving}>
                                                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                                {editingCategory ? "Update Category" : "Create Category"}
                                            </Button>
                                        </div>
                                    </form>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* ITEM FORM DIALOG */}
                    {showItemForm && (
                        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                            <Card className="w-full max-w-4xl max-h-[90vh] overflow-hidden border-slate-200 bg-white shadow-2xl">
                                <CardHeader className="bg-gradient-to-r from-blue-500 to-blue-600 text-white">
                                    <div className="flex items-center justify-between">
                                        <CardTitle className="text-xl font-bold">
                                            {editingItem ? "Edit Menu Item" : "Add New Menu Item"}
                                        </CardTitle>
                                        <Button variant="ghost" size="sm" className="text-white hover:bg-blue-700" onClick={() => {
                                            setShowItemForm(false); setEditingItem(null); setAddingItemToCategoryId(null); resetItemForm();
                                        }}>
                                            <X className="w-5 h-5" />
                                        </Button>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
                                    <form onSubmit={handleItemSubmit} className="space-y-6">
                                        {/* Basic Information */}
                                        <div className="space-y-4">
                                            <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide border-b pb-2">Basic Information</h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <Label htmlFor="item_category_id" className="text-slate-700 font-medium">Category *</Label>
                                                    <Select value={itemFormData.category_id}
                                                        onValueChange={(value) => setItemFormData({ ...itemFormData, category_id: value })} required>
                                                        <SelectTrigger className="mt-1"><SelectValue placeholder="Select Category" /></SelectTrigger>
                                                        <SelectContent>
                                                            {categories.map((cat) => (
                                                                <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div>
                                                    <Label htmlFor="item_name" className="text-slate-700 font-medium">Item Name *</Label>
                                                    <Input id="item_name" value={itemFormData.name}
                                                        onChange={(e) => setItemFormData({ ...itemFormData, name: e.target.value })}
                                                        placeholder="e.g., Margherita Pizza"
                                                        className="mt-1" required />
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                <div>
                                                    <Label htmlFor="short_name" className="text-slate-700 font-medium">Short Name</Label>
                                                    <Input id="short_name" value={itemFormData.short_name}
                                                        onChange={(e) => setItemFormData({ ...itemFormData, short_name: e.target.value })}
                                                        placeholder="For KOT"
                                                        className="mt-1" />
                                                </div>
                                                <div>
                                                    <Label htmlFor="item_code" className="text-slate-700 font-medium">Item Code</Label>
                                                    <Input id="item_code" value={itemFormData.code}
                                                        onChange={(e) => setItemFormData({ ...itemFormData, code: e.target.value.toUpperCase() })}
                                                        placeholder="e.g., PIZZA01"
                                                        className="mt-1" />
                                                </div>
                                                <div>
                                                    <Label htmlFor="base_price" className="text-slate-700 font-medium">Base Price *</Label>
                                                    <Input id="base_price" type="number" step="0.01" value={itemFormData.base_price}
                                                        onChange={(e) => setItemFormData({ ...itemFormData, base_price: parseFloat(e.target.value) || 0 })}
                                                        placeholder="0.00"
                                                        className="mt-1" required />
                                                </div>
                                            </div>
                                            <div>
                                                <Label htmlFor="item_description" className="text-slate-700 font-medium">Description</Label>
                                                <Textarea id="item_description" value={itemFormData.description}
                                                    onChange={(e) => setItemFormData({ ...itemFormData, description: e.target.value })}
                                                    placeholder="Brief description of the item"
                                                    rows={3}
                                                    className="mt-1" />
                                            </div>
                                        </div>

                                        {/* Image Upload */}
                                        <div className="space-y-4">
                                            <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide border-b pb-2">Item Image</h3>
                                            <div className="flex items-start gap-4">
                                                {/* Image Preview */}
                                                <div className="w-40 h-40 bg-slate-100 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden border-2 border-dashed border-slate-300">
                                                    {itemFormData.image_url ? (
                                                        <img
                                                            src={itemFormData.image_url}
                                                            alt="Item preview"
                                                            className="w-full h-full object-cover"
                                                            onError={(e) => {
                                                                (e.target as HTMLImageElement).style.display = 'none';
                                                            }}
                                                        />
                                                    ) : (
                                                        <div className="text-center p-4">
                                                            <ImageIcon className="w-12 h-12 text-slate-400 mx-auto mb-2" />
                                                            <p className="text-xs text-slate-500">No image</p>
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Upload Controls */}
                                                <div className="flex-1 space-y-3">
                                                    <div>
                                                        <Label className="text-slate-700 font-medium">Upload Image</Label>
                                                        <p className="text-xs text-slate-500 mt-1 mb-2">Supported formats: JPG, PNG, WEBP (Max 5MB)</p>
                                                    </div>
                                                    <input
                                                        type="file"
                                                        accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                                                        onChange={handleImageUpload}
                                                        disabled={uploadingImage}
                                                        className="hidden"
                                                        id="item-image-upload-input"
                                                    />
                                                    <div className="flex gap-2">
                                                        <Button
                                                            type="button"
                                                            disabled={uploadingImage}
                                                            className="bg-blue-500 hover:bg-blue-600"
                                                            onClick={() => {
                                                                const input = document.getElementById('item-image-upload-input') as HTMLInputElement;
                                                                input?.click();
                                                            }}
                                                        >
                                                            {uploadingImage ? (
                                                                <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Uploading...</>
                                                            ) : (
                                                                <><Upload className="h-4 w-4 mr-2" /> Choose Image</>
                                                            )}
                                                        </Button>
                                                        {itemFormData.image_url && (
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                onClick={() => setItemFormData({ ...itemFormData, image_url: "" })}
                                                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                                            >
                                                                <X className="h-4 w-4 mr-1" /> Remove
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Kitchen & Preparation */}
                                        <div className="space-y-4">
                                            <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide border-b pb-2">Kitchen & Preparation</h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <Label htmlFor="item_department_ids" className="text-slate-700 font-medium">Kitchen Departments</Label>
                                                    <p className="text-xs text-slate-500 mt-1 mb-2">Select multiple departments. Item will print KOTs to all selected departments.</p>
                                                    <div className="mt-1 space-y-2 max-h-48 overflow-y-auto border rounded-lg p-3 bg-slate-50">
                                                        {departments.length === 0 ? (
                                                            <p className="text-sm text-slate-500 italic">No departments available</p>
                                                        ) : (
                                                            departments.map((dept) => (
                                                                <div key={dept.id} className="flex items-center space-x-2">
                                                                    <input
                                                                        type="checkbox"
                                                                        id={`dept-${dept.id}`}
                                                                        checked={itemFormData.department_ids.includes(dept.id)}
                                                                        onChange={(e) => {
                                                                            if (e.target.checked) {
                                                                                setItemFormData({
                                                                                    ...itemFormData,
                                                                                    department_ids: [...itemFormData.department_ids, dept.id],
                                                                                    department_id: itemFormData.department_ids.length === 0 ? dept.id : itemFormData.department_id, // Set first as legacy
                                                                                });
                                                                            } else {
                                                                                setItemFormData({
                                                                                    ...itemFormData,
                                                                                    department_ids: itemFormData.department_ids.filter(id => id !== dept.id),
                                                                                    department_id: itemFormData.department_ids.filter(id => id !== dept.id)[0] || "", // Update legacy
                                                                                });
                                                                            }
                                                                        }}
                                                                        className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
                                                                    />
                                                                    <Label htmlFor={`dept-${dept.id}`} className="text-sm font-medium text-slate-700 cursor-pointer flex-1">
                                                                        {dept.name}
                                                                    </Label>
                                                                </div>
                                                            ))
                                                        )}
                                                    </div>
                                                    {itemFormData.department_ids.length > 0 && (
                                                        <p className="text-xs text-green-600 mt-2">
                                                            ✓ {itemFormData.department_ids.length} department{itemFormData.department_ids.length > 1 ? 's' : ''} selected
                                                        </p>
                                                    )}
                                                </div>
                                                <div>
                                                    <Label htmlFor="preparation_time_minutes" className="text-slate-700 font-medium">Preparation Time (minutes)</Label>
                                                    <Input
                                                        id="preparation_time_minutes"
                                                        type="number"
                                                        value={itemFormData.preparation_time_minutes}
                                                        onChange={(e) => setItemFormData({ ...itemFormData, preparation_time_minutes: parseInt(e.target.value) || 15 })}
                                                        placeholder="15"
                                                        className="mt-1"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Item Properties */}
                                        <div className="space-y-4">
                                            <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide border-b pb-2">Item Properties</h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <Label htmlFor="food_type" className="text-slate-700 font-medium">Food Type *</Label>
                                                    <Select
                                                        value={itemFormData.food_type}
                                                        onValueChange={(value: "VEG" | "NON_VEG" | "VEGAN" | "EGG") => setItemFormData({ ...itemFormData, food_type: value })}
                                                    >
                                                        <SelectTrigger className="mt-1">
                                                            <SelectValue placeholder="Select Food Type" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="VEG">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="w-3 h-3 rounded-full bg-green-500" />
                                                                    Vegetarian
                                                                </div>
                                                            </SelectItem>
                                                            <SelectItem value="NON_VEG">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="w-3 h-3 rounded-full bg-red-500" />
                                                                    Non-Vegetarian
                                                                </div>
                                                            </SelectItem>
                                                            <SelectItem value="VEGAN">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="w-3 h-3 rounded-full bg-emerald-600" />
                                                                    Vegan
                                                                </div>
                                                            </SelectItem>
                                                            <SelectItem value="EGG">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="w-3 h-3 rounded-full bg-yellow-500" />
                                                                    Contains Egg
                                                                </div>
                                                            </SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div className="flex items-center space-x-2 mt-7">
                                                    <Switch id="item_is_active" checked={itemFormData.is_active}
                                                        onCheckedChange={(checked) => setItemFormData({ ...itemFormData, is_active: checked })} />
                                                    <Label htmlFor="item_is_active" className="text-sm font-medium cursor-pointer">Active & Available</Label>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-slate-50 rounded-lg">
                                                <div className="flex items-center space-x-2">
                                                    <Switch id="item_is_bestseller" checked={itemFormData.is_bestseller}
                                                        onCheckedChange={(checked) => setItemFormData({ ...itemFormData, is_bestseller: checked })} />
                                                    <Label htmlFor="item_is_bestseller" className="text-sm font-medium cursor-pointer">Bestseller</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <Switch id="item_is_new" checked={itemFormData.is_new}
                                                        onCheckedChange={(checked) => setItemFormData({ ...itemFormData, is_new: checked })} />
                                                    <Label htmlFor="item_is_new" className="text-sm font-medium cursor-pointer">New Item</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <Switch id="item_is_recommended" checked={itemFormData.is_recommended}
                                                        onCheckedChange={(checked) => setItemFormData({ ...itemFormData, is_recommended: checked })} />
                                                    <Label htmlFor="item_is_recommended" className="text-sm font-medium cursor-pointer">Recommended</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <Switch id="item_is_open_item" checked={itemFormData.is_open_item}
                                                        onCheckedChange={(checked) => setItemFormData({ ...itemFormData, is_open_item: checked })} />
                                                    <Label htmlFor="item_is_open_item" className="text-sm font-medium cursor-pointer text-green-600">Open Item</Label>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Variants Section */}
                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between border-b pb-2">
                                                <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Variants (Sizes/Portions)</h3>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    className="text-green-600 border-green-300 hover:bg-green-50"
                                                    onClick={() => setItemVariants([...itemVariants, { name: '', variant_type: 'SIZE', price: 0, is_default: itemVariants.length === 0 }])}
                                                >
                                                    <Plus className="w-4 h-4 mr-1" /> Add Variant
                                                </Button>
                                            </div>
                                            {itemVariants.length === 0 ? (
                                                <p className="text-sm text-slate-500 italic">No variants added. Click "Add Variant" to create size/portion options.</p>
                                            ) : (
                                                <div className="space-y-2">
                                                    {/* Column Headers */}
                                                    <div className="flex items-center gap-3 px-3 py-2 bg-slate-100 rounded-t-lg border border-b-0 text-xs font-semibold text-slate-600 uppercase">
                                                        <div className="flex-1">Variant Name</div>
                                                        <div className="w-28">Type</div>
                                                        <div className="w-24">Price (₹)</div>
                                                        <div className="w-20 text-center">Default</div>
                                                        <div className="w-8"></div>
                                                    </div>
                                                    {/* Variant Rows */}
                                                    {itemVariants.map((variant, index) => (
                                                        <div key={index} className={`flex items-center gap-3 p-3 bg-white border ${index === itemVariants.length - 1 ? 'rounded-b-lg' : ''}`}>
                                                            <div className="flex-1">
                                                                <Input
                                                                    placeholder="e.g., Small, Medium, Large"
                                                                    value={variant.name}
                                                                    onChange={(e) => {
                                                                        const newVariants = [...itemVariants];
                                                                        newVariants[index].name = e.target.value;
                                                                        setItemVariants(newVariants);
                                                                    }}
                                                                    className="h-9"
                                                                />
                                                            </div>
                                                            <div className="w-28">
                                                                <Select
                                                                    value={variant.variant_type}
                                                                    onValueChange={(value: 'SIZE' | 'PORTION' | 'STYLE' | 'QUANTITY' | 'OTHER') => {
                                                                        const newVariants = [...itemVariants];
                                                                        newVariants[index].variant_type = value;
                                                                        setItemVariants(newVariants);
                                                                    }}
                                                                >
                                                                    <SelectTrigger className="h-9">
                                                                        <SelectValue />
                                                                    </SelectTrigger>
                                                                    <SelectContent>
                                                                        <SelectItem value="SIZE">Size</SelectItem>
                                                                        <SelectItem value="PORTION">Portion</SelectItem>
                                                                        <SelectItem value="STYLE">Style</SelectItem>
                                                                        <SelectItem value="QUANTITY">Quantity</SelectItem>
                                                                        <SelectItem value="OTHER">Other</SelectItem>
                                                                    </SelectContent>
                                                                </Select>
                                                            </div>
                                                            <div className="w-24">
                                                                <Input
                                                                    type="number"
                                                                    step="0.01"
                                                                    placeholder="0.00"
                                                                    value={variant.price}
                                                                    onChange={(e) => {
                                                                        const newVariants = [...itemVariants];
                                                                        newVariants[index].price = parseFloat(e.target.value) || 0;
                                                                        setItemVariants(newVariants);
                                                                    }}
                                                                    className="h-9"
                                                                />
                                                            </div>
                                                            <div className="w-20 flex justify-center">
                                                                <input
                                                                    type="radio"
                                                                    name="default_variant"
                                                                    checked={variant.is_default}
                                                                    onChange={() => {
                                                                        const newVariants = itemVariants.map((v, i) => ({ ...v, is_default: i === index }));
                                                                        setItemVariants(newVariants);
                                                                    }}
                                                                    className="w-4 h-4 text-blue-600 cursor-pointer"
                                                                    title="Set as default variant"
                                                                />
                                                            </div>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="ghost"
                                                                className="text-red-500 hover:text-red-700 hover:bg-red-50 h-8 w-8 p-0"
                                                                onClick={() => {
                                                                    const newVariants = itemVariants.filter((_, i) => i !== index);
                                                                    // If we removed the default, make the first one default
                                                                    if (variant.is_default && newVariants.length > 0) {
                                                                        newVariants[0].is_default = true;
                                                                    }
                                                                    setItemVariants(newVariants);
                                                                }}
                                                                title="Remove variant"
                                                            >
                                                                <X className="w-4 h-4" />
                                                            </Button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* Action Buttons */}
                                        <div className="flex gap-3 justify-end pt-4 border-t">
                                            <Button type="button" variant="outline" onClick={() => {
                                                setShowItemForm(false); setEditingItem(null); setAddingItemToCategoryId(null); resetItemForm();
                                            }} className="px-6">Cancel</Button>
                                            <Button type="submit" className="bg-blue-500 hover:bg-blue-600 px-6" disabled={saving}>
                                                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                                {editingItem ? "Update Item" : "Create Item"}
                                            </Button>
                                        </div>
                                    </form>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* LINK ADDON TO ITEM DIALOG */}
                    {showLinkAddonDialog && linkingAddonToItem && (
                        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                            <Card className="w-full max-w-md border-slate-200 bg-white shadow-xl">
                                <CardHeader className="flex flex-row items-center justify-between">
                                    <CardTitle className="text-slate-800">Add Addon to {linkingAddonToItem.name}</CardTitle>
                                    <Button variant="ghost" size="sm" onClick={() => {
                                        setShowLinkAddonDialog(false); setLinkingAddonToItem(null); setSelectedAddonToLink("");
                                    }}>
                                        <X className="w-4 h-4" />
                                    </Button>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-4">
                                        <div>
                                            <Label>Select Addon</Label>
                                            <Select value={selectedAddonToLink} onValueChange={setSelectedAddonToLink}>
                                                <SelectTrigger><SelectValue placeholder="Choose an addon" /></SelectTrigger>
                                                <SelectContent>
                                                    {addons
                                                        .filter(addon => !linkingAddonToItem.addons?.some(m => m.addon_id === addon.id))
                                                        .map((addon) => (
                                                            <SelectItem key={addon.id} value={addon.id}>
                                                                {addon.name} - ₹{addon.price}
                                                            </SelectItem>
                                                        ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        {addons.filter(addon => !linkingAddonToItem.addons?.some(m => m.addon_id === addon.id)).length === 0 && (
                                            <p className="text-sm text-slate-500">
                                                No more addons available.
                                            </p>
                                        )}
                                        <div className="flex gap-2 justify-end">
                                            <Button variant="outline" onClick={() => {
                                                setShowLinkAddonDialog(false); setLinkingAddonToItem(null); setSelectedAddonToLink("");
                                            }}>Cancel</Button>
                                            <Button className="bg-green-500 hover:bg-green-600" onClick={handleLinkAddon}
                                                disabled={!selectedAddonToLink || saving}>
                                                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                                                Add Addon
                                            </Button>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}


                    {/* UNIFIED ADDON MANAGEMENT DIALOG */}
                    {showAddonForm && (
                        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                            <Card className={`w-full ${addonManagerMode === 'form' ? 'max-w-lg' : 'max-w-4xl'} border-slate-200 bg-white shadow-xl max-h-[90vh] overflow-hidden flex flex-col`}>
                                <CardHeader className="flex flex-row items-center justify-between flex-shrink-0">
                                    <div className="flex items-center gap-2">
                                        {addonManagerMode === 'form' && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="p-1 h-8 w-8"
                                                onClick={() => setAddonManagerMode('list')}
                                            >
                                                <ChevronRight className="w-5 h-5 rotate-180 text-slate-600" />
                                            </Button>
                                        )}
                                        <CardTitle className="text-slate-800">
                                            {addonManagerMode === 'list'
                                                ? "Manage Addons"
                                                : editingAddon ? "Edit Addon" : "Create New Addon"
                                            }
                                        </CardTitle>
                                    </div>
                                    <Button variant="ghost" size="sm" onClick={() => {
                                        setShowAddonForm(false); setEditingAddon(null); resetAddonForm();
                                    }}>
                                        <X className="w-4 h-4" />
                                    </Button>
                                </CardHeader>
                                <CardContent className="overflow-y-auto p-6">
                                    {addonManagerMode === 'list' ? (
                                        <div className="space-y-4">
                                            <div className="flex justify-between items-center bg-slate-50 p-3 rounded-lg border border-slate-200 mb-4">
                                                <div className="text-sm text-slate-600">
                                                    Total {addons.length} addons available in system
                                                </div>
                                                <Button
                                                    size="sm"
                                                    onClick={() => {
                                                        setEditingAddon(null);
                                                        resetAddonForm();
                                                        setAddonManagerMode('form');
                                                    }}
                                                    className="bg-purple-500 hover:bg-purple-600 font-medium"
                                                >
                                                    <Plus className="w-4 h-4 mr-1" /> Add New Addon
                                                </Button>
                                            </div>

                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead>Name</TableHead>
                                                        <TableHead>Type</TableHead>
                                                        <TableHead>Price</TableHead>
                                                        <TableHead>Status</TableHead>
                                                        <TableHead className="text-right">Actions</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {addons.length === 0 ? (
                                                        <TableRow>
                                                            <TableCell colSpan={5} className="text-center py-10 text-slate-500 italic">
                                                                No addons found. Click "Add New Addon" to create one.
                                                            </TableCell>
                                                        </TableRow>
                                                    ) : (
                                                        addons.map((addon) => (
                                                            <TableRow key={addon.id}>
                                                                <TableCell className="font-medium">
                                                                    <div>
                                                                        {addon.name}
                                                                        {addon.description && (
                                                                            <p className="text-xs text-slate-500 font-normal mt-1 truncate max-w-xs">{addon.description}</p>
                                                                        )}
                                                                    </div>
                                                                </TableCell>
                                                                <TableCell>
                                                                    <Badge variant="outline" className="capitalize text-xs">
                                                                        {addon.addon_type.toLowerCase()}
                                                                    </Badge>
                                                                </TableCell>
                                                                <TableCell className="text-sm">₹{addon.price}</TableCell>
                                                                <TableCell>
                                                                    <Badge className={addon.is_active ? "bg-green-100 text-green-700 text-[10px]" : "bg-slate-100 text-slate-600 text-[10px]"}>
                                                                        {addon.is_active ? "Active" : "Inactive"}
                                                                    </Badge>
                                                                </TableCell>
                                                                <TableCell className="text-right">
                                                                    <div className="flex justify-end gap-1">
                                                                        <Button
                                                                            size="sm"
                                                                            variant="ghost"
                                                                            className="h-8 w-8 p-0 text-yellow-600 hover:text-yellow-700 hover:bg-yellow-50"
                                                                            onClick={() => openAddonForm(addon)}
                                                                        >
                                                                            <Edit className="w-3.5 h-3.5" />
                                                                        </Button>
                                                                        <Button
                                                                            size="sm"
                                                                            variant="ghost"
                                                                            className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                                                                            onClick={() => setDeletingAddon(addon)}
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </Button>
                                                                    </div>
                                                                </TableCell>
                                                            </TableRow>
                                                        ))
                                                    )}
                                                </TableBody>
                                            </Table>
                                        </div>
                                    ) : (
                                        <form onSubmit={handleAddonSubmit} className="space-y-4">
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <Label htmlFor="addon_name">Addon Name *</Label>
                                                    <Input id="addon_name" value={addonFormData.name}
                                                        onChange={(e) => setAddonFormData({ ...addonFormData, name: e.target.value })} required />
                                                </div>
                                                <div>
                                                    <Label htmlFor="addon_price">Price *</Label>
                                                    <Input id="addon_price" type="number" step="0.01" value={addonFormData.price}
                                                        onChange={(e) => setAddonFormData({ ...addonFormData, price: parseFloat(e.target.value) || 0 })} required />
                                                </div>
                                            </div>
                                            <div>
                                                <Label htmlFor="addon_type">Type</Label>
                                                <Select value={addonFormData.addon_type}
                                                    onValueChange={(value: "TOPPING" | "SIDE" | "EXTRA" | "UPGRADE" | "OTHER") => setAddonFormData({ ...addonFormData, addon_type: value })}>
                                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="TOPPING">Topping</SelectItem>
                                                        <SelectItem value="SIDE">Side</SelectItem>
                                                        <SelectItem value="EXTRA">Extra</SelectItem>
                                                        <SelectItem value="UPGRADE">Upgrade</SelectItem>
                                                        <SelectItem value="OTHER">Other</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div>
                                                <Label htmlFor="addon_description">Description</Label>
                                                <Textarea id="addon_description" value={addonFormData.description}
                                                    onChange={(e) => setAddonFormData({ ...addonFormData, description: e.target.value })} rows={3} />
                                            </div>
                                            <div className="flex items-center space-x-2 bg-slate-50 p-3 rounded-lg border border-slate-100">
                                                <Switch id="addon_is_active" checked={addonFormData.is_active}
                                                    onCheckedChange={(checked) => setAddonFormData({ ...addonFormData, is_active: checked })} />
                                                <Label htmlFor="addon_is_active" className="cursor-pointer">Active</Label>
                                            </div>
                                            <div className="flex gap-2 justify-end pt-4 border-t">
                                                <Button type="button" variant="outline" onClick={() => setAddonManagerMode('list')}>
                                                    Back to List
                                                </Button>
                                                <Button type="submit" className="bg-purple-500 hover:bg-purple-600 text-white min-w-[100px]" disabled={saving}>
                                                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                                    {editingAddon ? "Update" : "Create"}
                                                </Button>
                                            </div>
                                        </form>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* DELETE CATEGORY CONFIRMATION */}
                    <AlertDialog open={!!deletingCategory} onOpenChange={() => setDeletingCategory(null)}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Delete Category</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Are you sure you want to delete "{deletingCategory?.name}"? This will also delete all items in this category.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleDeleteCategory} className="bg-red-500 hover:bg-red-600">
                                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                    Delete
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>

                    {/* DELETE ITEM CONFIRMATION */}
                    <AlertDialog open={!!deletingItem} onOpenChange={() => setDeletingItem(null)}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Delete Item</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Are you sure you want to delete "{deletingItem?.name}"? This action cannot be undone.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleDeleteItem} className="bg-red-500 hover:bg-red-600">
                                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                    Delete
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>

                    {/* DELETE ADDON CONFIRMATION */}
                    <AlertDialog open={!!deletingAddon} onOpenChange={() => setDeletingAddon(null)}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Delete Addon</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Are you sure you want to delete "{deletingAddon?.name}"? This will remove it from all items.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleDeleteAddon} className="bg-red-500 hover:bg-red-600">
                                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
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

// Sortable Category Component
interface SortableCategoryProps {
    category: MenuCategory;
    categoryItems: MenuItem[];
    isExpanded: boolean;
    departments: KitchenDepartment[];
    toggleCategoryExpanded: (categoryId: string) => void;
    openItemForm: (item?: MenuItem, categoryId?: string) => void;
    openCategoryForm: (category?: MenuCategory) => void;
    setDeletingCategory: (category: MenuCategory) => void;
    getAddonDetails: (addonId: string) => ItemAddon | undefined;
    handleUnlinkAddon: (itemId: string, addonId: string) => Promise<void>;
    openLinkAddonDialog: (item: MenuItem) => void;
    setDeletingItem: (item: MenuItem) => void;
    sensors: ReturnType<typeof useSensors>;
    handleDragEnd: (event: DragEndEvent, categoryId: string) => Promise<void>;
    handleToggleItemActive: (itemId: string, currentStatus: boolean) => Promise<void>;
    // Quick Add props
    quickAddCategoryId: string | null;
    quickAddData: { name: string; short_name: string; code: string; description: string; base_price: number; food_type: "VEG" | "NON_VEG" | "VEGAN" | "EGG" };
    quickAddVariants: Array<{ name: string; variant_type: 'SIZE' | 'PORTION' | 'STYLE' | 'QUANTITY' | 'OTHER'; price: number; is_default: boolean }>;
    quickAddedItems: Array<{ name: string; price: number; food_type: string; variantCount: number }>;
    quickAddSelectedAddons: string[];
    availableAddons: ItemAddon[];
    savingQuickAdd: boolean;
    openQuickAdd: (categoryId: string) => void;
    closeQuickAdd: () => void;
    setQuickAddData: React.Dispatch<React.SetStateAction<{ name: string; short_name: string; code: string; description: string; base_price: number; food_type: "VEG" | "NON_VEG" | "VEGAN" | "EGG" }>>;
    handleQuickAddSubmit: (e: React.FormEvent, continueAdding?: boolean) => Promise<void>;
    addQuickAddVariant: () => void;
    updateQuickAddVariant: (index: number, field: string, value: string | number | boolean) => void;
    removeQuickAddVariant: (index: number) => void;
    toggleQuickAddAddon: (addonId: string) => void;
}

const SortableCategory: React.FC<SortableCategoryProps> = ({
    category,
    categoryItems,
    isExpanded,
    departments,
    toggleCategoryExpanded,
    openItemForm,
    openCategoryForm,
    setDeletingCategory,
    getAddonDetails,
    // Quick Add props
    quickAddCategoryId,
    quickAddData,
    quickAddVariants,
    quickAddedItems,
    quickAddSelectedAddons,
    availableAddons,
    savingQuickAdd,
    openQuickAdd,
    closeQuickAdd,
    setQuickAddData,
    handleQuickAddSubmit,
    addQuickAddVariant,
    updateQuickAddVariant,
    removeQuickAddVariant,
    toggleQuickAddAddon,
    handleUnlinkAddon,
    openLinkAddonDialog,
    setDeletingItem,
    sensors,
    handleDragEnd,
    handleToggleItemActive,
}) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: category.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    return (
        <Card
            ref={setNodeRef}
            style={style}
            className={`border-slate-200 overflow-hidden ${isDragging ? 'shadow-lg border-2 border-green-400' : ''}`}
        >
            {/* Category Header Row */}
            <div className="flex items-center justify-between p-4 bg-white hover:bg-slate-50">
                <div className="flex items-center gap-3 flex-1">
                    {/* Drag Handle */}
                    <div
                        {...attributes}
                        {...listeners}
                        className="flex items-center justify-center w-8 h-8 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 flex-shrink-0"
                    >
                        <GripVertical className="w-5 h-5" />
                    </div>
                    <div
                        className="flex items-center gap-3 flex-1 cursor-pointer"
                        onClick={() => toggleCategoryExpanded(category.id)}
                    >
                        <Menu className="w-5 h-5 text-slate-400" />
                        <span className="font-semibold text-slate-800">{category.name}</span>
                        {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                        ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                        )}
                        <Badge variant="outline" className="ml-2">{categoryItems.length} items</Badge>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        size="sm"
                        className="bg-green-500 hover:bg-green-600 text-white"
                        onClick={(e) => { e.stopPropagation(); openQuickAdd(category.id); }}
                    >
                        <Plus className="w-4 h-4 mr-1" />
                        Quick Add
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        className="border-blue-300 text-blue-600 hover:bg-blue-50"
                        onClick={(e) => { e.stopPropagation(); openItemForm(undefined, category.id); }}
                    >
                        <Plus className="w-4 h-4 mr-1" />
                        Full Form
                    </Button>
                    <Button
                        size="sm"
                        className="bg-yellow-500 hover:bg-yellow-600 text-white"
                        onClick={(e) => { e.stopPropagation(); openCategoryForm(category); }}
                    >
                        <Edit className="w-4 h-4 mr-1" />
                        Edit
                    </Button>
                    <Button
                        size="sm"
                        className="bg-red-500 hover:bg-red-600 text-white"
                        onClick={(e) => { e.stopPropagation(); setDeletingCategory(category); }}
                    >
                        <Trash2 className="w-4 h-4 mr-1" />
                        Delete
                    </Button>
                </div>
            </div>

            {/* Quick Add Form */}
            {quickAddCategoryId === category.id && (
                <div className="border-t border-green-200 bg-green-50 p-4">
                    <div className="space-y-4">
                        {/* Header */}
                        <div className="flex items-center justify-between">
                            <h4 className="font-semibold text-green-700 flex items-center gap-2">
                                <Plus className="w-4 h-4" />
                                Quick Add Items to {category.name}
                                {quickAddedItems.length > 0 && (
                                    <Badge variant="secondary" className="bg-green-100 text-green-700 ml-2">
                                        {quickAddedItems.length} added
                                    </Badge>
                                )}
                            </h4>
                            <Button type="button" variant="ghost" size="sm" onClick={closeQuickAdd} className="text-slate-500 hover:text-slate-700">
                                <X className="w-4 h-4" />
                            </Button>
                        </div>

                        {/* Recently Added Items */}
                        {quickAddedItems.length > 0 && (
                            <div className="bg-white rounded-lg border border-green-200 p-3">
                                <p className="text-xs font-medium text-slate-500 uppercase mb-2">Recently Added</p>
                                <div className="flex flex-wrap gap-2">
                                    {quickAddedItems.map((item, idx) => (
                                        <div key={idx} className="flex items-center gap-2 bg-green-100 text-green-800 px-3 py-1.5 rounded-full text-sm">
                                            <span className={item.food_type === 'VEG' ? 'text-green-600' : item.food_type === 'NON_VEG' ? 'text-red-600' : item.food_type === 'VEGAN' ? 'text-green-500' : 'text-yellow-600'}>
                                                {item.food_type === 'VEG' ? '🟢' : item.food_type === 'NON_VEG' ? '🔴' : item.food_type === 'VEGAN' ? '🌱' : '🟡'}
                                            </span>
                                            <span className="font-medium">{item.name}</span>
                                            <span className="text-green-600">₹{item.price}</span>
                                            {item.variantCount > 0 && (
                                                <span className="text-xs text-green-500">({item.variantCount} variants)</span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Form */}
                        <form onSubmit={(e) => handleQuickAddSubmit(e, true)} className="space-y-4">
                            {/* Row 1: Name, Short Name, Item Code */}
                            <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                                <div className="md:col-span-2">
                                    <Label className="text-sm font-medium text-slate-700">Item Name *</Label>
                                    <Input
                                        value={quickAddData.name}
                                        onChange={(e) => setQuickAddData({ ...quickAddData, name: e.target.value })}
                                        placeholder="e.g., Margherita Pizza"
                                        className="mt-1"
                                        autoFocus
                                        required
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <Label className="text-sm font-medium text-slate-700">Short Name</Label>
                                    <Input
                                        value={quickAddData.short_name}
                                        onChange={(e) => setQuickAddData({ ...quickAddData, short_name: e.target.value })}
                                        placeholder="For KOT"
                                        className="mt-1"
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <Label className="text-sm font-medium text-slate-700">Item Code</Label>
                                    <Input
                                        value={quickAddData.code}
                                        onChange={(e) => setQuickAddData({ ...quickAddData, code: e.target.value.toUpperCase() })}
                                        placeholder="e.g., PIZZA01"
                                        className="mt-1"
                                    />
                                </div>
                            </div>

                            {/* Row 2: Price, Food Type, Description */}
                            <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                                <div>
                                    <Label className="text-sm font-medium text-slate-700">Base Price (₹)</Label>
                                    <Input
                                        type="number"
                                        step="0.01"
                                        value={quickAddData.base_price}
                                        onChange={(e) => setQuickAddData({ ...quickAddData, base_price: parseFloat(e.target.value) || 0 })}
                                        placeholder="0.00"
                                        className="mt-1"
                                        disabled={quickAddVariants.length > 0}
                                    />
                                    {quickAddVariants.length > 0 && (
                                        <p className="text-xs text-slate-500 mt-1">From variants</p>
                                    )}
                                </div>
                                <div>
                                    <Label className="text-sm font-medium text-slate-700">Food Type</Label>
                                    <Select
                                        value={quickAddData.food_type}
                                        onValueChange={(value: "VEG" | "NON_VEG" | "VEGAN" | "EGG") => setQuickAddData({ ...quickAddData, food_type: value })}
                                    >
                                        <SelectTrigger className="mt-1">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="VEG">🟢 Veg</SelectItem>
                                            <SelectItem value="NON_VEG">🔴 Non-Veg</SelectItem>
                                            <SelectItem value="VEGAN">🌱 Vegan</SelectItem>
                                            <SelectItem value="EGG">🟡 Contains Egg</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="md:col-span-4">
                                    <Label className="text-sm font-medium text-slate-700">Description</Label>
                                    <Input
                                        value={quickAddData.description}
                                        onChange={(e) => setQuickAddData({ ...quickAddData, description: e.target.value })}
                                        placeholder="Brief description of the item"
                                        className="mt-1"
                                    />
                                </div>
                            </div>

                            {/* Variants Section */}
                            <div className="border-t border-green-200 pt-3">
                                <div className="flex items-center justify-between mb-2">
                                    <Label className="text-sm font-medium text-slate-700">Variants (Sizes/Portions)</Label>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="text-green-600 border-green-300 hover:bg-green-100 h-7"
                                        onClick={addQuickAddVariant}
                                    >
                                        <Plus className="w-3 h-3 mr-1" /> Add Variant
                                    </Button>
                                </div>

                                {quickAddVariants.length === 0 ? (
                                    <p className="text-xs text-slate-500 italic">No variants. Item will use base price.</p>
                                ) : (
                                    <div className="space-y-2">
                                        {/* Header */}
                                        <div className="grid grid-cols-12 gap-2 text-xs font-semibold text-slate-600 uppercase px-2">
                                            <div className="col-span-4">Name</div>
                                            <div className="col-span-3">Type</div>
                                            <div className="col-span-2">Price (₹)</div>
                                            <div className="col-span-2 text-center">Default</div>
                                            <div className="col-span-1"></div>
                                        </div>
                                        {/* Rows */}
                                        {quickAddVariants.map((variant, index) => (
                                            <div key={index} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded border">
                                                <div className="col-span-4">
                                                    <Input
                                                        placeholder="e.g., Small"
                                                        value={variant.name}
                                                        onChange={(e) => updateQuickAddVariant(index, 'name', e.target.value)}
                                                        className="h-8"
                                                    />
                                                </div>
                                                <div className="col-span-3">
                                                    <Select
                                                        value={variant.variant_type}
                                                        onValueChange={(value) => updateQuickAddVariant(index, 'variant_type', value)}
                                                    >
                                                        <SelectTrigger className="h-8">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="SIZE">Size</SelectItem>
                                                            <SelectItem value="PORTION">Portion</SelectItem>
                                                            <SelectItem value="STYLE">Style</SelectItem>
                                                            <SelectItem value="QUANTITY">Quantity</SelectItem>
                                                            <SelectItem value="OTHER">Other</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div className="col-span-2">
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        placeholder="0.00"
                                                        value={variant.price}
                                                        onChange={(e) => updateQuickAddVariant(index, 'price', parseFloat(e.target.value) || 0)}
                                                        className="h-8"
                                                    />
                                                </div>
                                                <div className="col-span-2 flex justify-center">
                                                    <input
                                                        type="radio"
                                                        name={`quick_default_${category.id}`}
                                                        checked={variant.is_default}
                                                        onChange={() => updateQuickAddVariant(index, 'is_default', true)}
                                                        className="w-4 h-4 text-green-600 cursor-pointer"
                                                    />
                                                </div>
                                                <div className="col-span-1 flex justify-center">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="text-red-500 hover:text-red-700 h-8 w-8 p-0"
                                                        onClick={() => removeQuickAddVariant(index)}
                                                    >
                                                        <X className="w-4 h-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Addons Section */}
                            {availableAddons.length > 0 && (
                                <div className="border-t border-green-200 pt-3">
                                    <Label className="text-sm font-medium text-slate-700 block mb-2">Link Addons</Label>
                                    <div className="flex flex-wrap gap-2">
                                        {availableAddons.filter(addon => addon.is_active).map((addon) => (
                                            <button
                                                key={addon.id}
                                                type="button"
                                                onClick={() => toggleQuickAddAddon(addon.id)}
                                                className={`px-3 py-1.5 text-sm rounded-full border transition-all ${quickAddSelectedAddons.includes(addon.id)
                                                    ? 'bg-purple-100 border-purple-400 text-purple-700'
                                                    : 'bg-white border-slate-300 text-slate-600 hover:border-purple-300 hover:bg-purple-50'
                                                    }`}
                                            >
                                                {quickAddSelectedAddons.includes(addon.id) && <span className="mr-1">✓</span>}
                                                {addon.name} <span className="text-slate-400 ml-1">₹{addon.price}</span>
                                            </button>
                                        ))}
                                    </div>
                                    {quickAddSelectedAddons.length > 0 && (
                                        <p className="text-xs text-purple-600 mt-2">
                                            {quickAddSelectedAddons.length} addon{quickAddSelectedAddons.length > 1 ? 's' : ''} selected
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Action Buttons */}
                            <div className="flex items-center justify-between pt-3 border-t border-green-200">
                                <div className="text-sm text-slate-500">
                                    {quickAddedItems.length > 0 && (
                                        <span>Added {quickAddedItems.length} item{quickAddedItems.length > 1 ? 's' : ''} in this session</span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={closeQuickAdd}
                                        disabled={savingQuickAdd}
                                        className={quickAddedItems.length > 0 ? "border-green-300 text-green-700 hover:bg-green-50" : ""}
                                    >
                                        {quickAddedItems.length > 0 ? "Done" : "Cancel"}
                                    </Button>
                                    <Button
                                        type="submit"
                                        className="bg-green-500 hover:bg-green-600 text-white"
                                        disabled={savingQuickAdd || !quickAddData.name.trim()}
                                    >
                                        {savingQuickAdd ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                                        Add & Continue
                                    </Button>
                                    <Button
                                        type="button"
                                        className="bg-blue-500 hover:bg-blue-600 text-white"
                                        disabled={savingQuickAdd || !quickAddData.name.trim()}
                                        onClick={(e) => handleQuickAddSubmit(e, false)}
                                    >
                                        {savingQuickAdd ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                                        Add & Close
                                    </Button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Expanded Items List */}
            {isExpanded && (
                <div className="border-t border-slate-200 bg-slate-50">
                    {categoryItems.length === 0 ? (
                        <div className="p-4 text-center text-slate-500">
                            No items in this category. Click "Quick Add" to add items.
                        </div>
                    ) : (
                        <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            onDragEnd={(e) => handleDragEnd(e, category.id)}
                        >
                            <SortableContext
                                items={categoryItems.map(item => item.id)}
                                strategy={verticalListSortingStrategy}
                            >
                                <div className="divide-y divide-slate-200">
                                    {categoryItems.map((item) => (
                                        <SortableMenuItem
                                            key={item.id}
                                            item={item}
                                            departments={departments}
                                            getAddonDetails={getAddonDetails}
                                            handleUnlinkAddon={handleUnlinkAddon}
                                            openLinkAddonDialog={openLinkAddonDialog}
                                            openItemForm={openItemForm}
                                            setDeletingItem={setDeletingItem}
                                            handleToggleItemActive={handleToggleItemActive}
                                        />
                                    ))}
                                </div>
                            </SortableContext>
                        </DndContext>
                    )}
                </div>
            )}
        </Card>
    );
};

// Sortable Menu Item Component
interface SortableMenuItemProps {
    item: MenuItem;
    departments: KitchenDepartment[];
    getAddonDetails: (addonId: string) => ItemAddon | undefined;
    handleUnlinkAddon: (itemId: string, addonId: string) => Promise<void>;
    openLinkAddonDialog: (item: MenuItem) => void;
    openItemForm: (item: MenuItem) => void;
    setDeletingItem: (item: MenuItem) => void;
    handleToggleItemActive: (itemId: string, currentStatus: boolean) => Promise<void>;
}

const SortableMenuItem: React.FC<SortableMenuItemProps> = ({
    item,
    departments,
    getAddonDetails,
    handleUnlinkAddon,
    openLinkAddonDialog,
    openItemForm,
    setDeletingItem,
    handleToggleItemActive,
}) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: item.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`flex items-start gap-4 p-4 bg-white ${isDragging ? 'shadow-lg border-2 border-blue-400' : ''} ${!item.is_active ? 'opacity-60 bg-slate-50' : ''}`}
        >
            {/* Drag Handle */}
            <div
                {...attributes}
                {...listeners}
                className="flex items-center justify-center w-8 h-8 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 flex-shrink-0 mt-1"
            >
                <GripVertical className="w-5 h-5" />
            </div>

            {/* Item Image */}
            <div className="w-16 h-16 bg-slate-200 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden">
                {item.image_url ? (
                    <img
                        src={item.image_url}
                        alt={item.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                            (e.target as HTMLImageElement).src = '';
                            (e.target as HTMLImageElement).style.display = 'none';
                        }}
                    />
                ) : (
                    <ImageIcon className="w-8 h-8 text-slate-400" />
                )}
            </div>

            {/* Item Details */}
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                    <h4 className={`font-semibold ${!item.is_active ? 'text-slate-500 line-through' : 'text-slate-800'}`}>{item.name}</h4>
                    {!item.is_active && (
                        <Badge variant="outline" className="bg-red-50 text-red-600 border-red-200 text-xs">
                            Inactive
                        </Badge>
                    )}
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${item.food_type === 'VEG' ? 'bg-green-100 text-green-700' :
                        item.food_type === 'VEGAN' ? 'bg-emerald-100 text-emerald-700' :
                            item.food_type === 'EGG' ? 'bg-yellow-100 text-yellow-700' :
                                'bg-red-100 text-red-700'
                        }`}>
                        <span className={`w-2 h-2 rounded-full ${item.food_type === 'VEG' ? 'bg-green-500' :
                            item.food_type === 'VEGAN' ? 'bg-emerald-600' :
                                item.food_type === 'EGG' ? 'bg-yellow-500' :
                                    'bg-red-500'
                            }`} />
                        {item.food_type === 'VEG' ? 'Veg' :
                            item.food_type === 'VEGAN' ? 'Vegan' :
                                item.food_type === 'EGG' ? 'Egg' : 'Non-Veg'}
                    </span>
                    {/* Variant & Addon Indicators */}
                    {item.variants && item.variants.length > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700">
                            {item.variants.length} variant{item.variants.length > 1 ? 's' : ''}
                        </span>
                    )}
                    {item.addons && item.addons.length > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-700">
                            {item.addons.length} addon{item.addons.length > 1 ? 's' : ''}
                        </span>
                    )}
                </div>
                <p className="text-sm text-slate-600 mt-1">
                    {item.variants && item.variants.length > 0 ? (
                        <>Price: ₹{Math.min(...item.variants.map(v => v.price))} - ₹{Math.max(...item.variants.map(v => v.price))}</>
                    ) : (
                        <>Price: ₹{item.base_price}</>
                    )}
                    {(() => {
                        const deptIds = item.department_ids || (item.department_id ? [item.department_id] : []);
                        if (deptIds.length > 0) {
                            const deptNames = deptIds.map(id => departments.find(d => d.id === id)?.name).filter(Boolean);
                            return <> | Department{deptIds.length > 1 ? 's' : ''}: {deptNames.join(', ') || 'N/A'}</>;
                        }
                        return null;
                    })()}
                </p>

                {/* Item Variants */}
                {item.variants && item.variants.length > 0 && (
                    <div className="mt-2">
                        <span className="text-xs text-slate-500">Variants:</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                            {item.variants.map((variant) => (
                                <Badge
                                    key={variant.id}
                                    variant="outline"
                                    className={`text-xs ${variant.is_default ? 'bg-blue-50 border-blue-300' : 'bg-slate-50 border-slate-200'}`}
                                >
                                    {variant.name}: ₹{variant.price}
                                    {variant.is_default && <span className="ml-1 text-blue-600">★</span>}
                                </Badge>
                            ))}
                        </div>
                    </div>
                )}

                {/* Item Addons (Extras) */}
                {item.addons && item.addons.length > 0 && (
                    <div className="mt-2">
                        <span className="text-xs text-slate-500">Addons:</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                            {item.addons.map((mapping) => {
                                const addonDetail = getAddonDetails(mapping.addon_id);
                                return addonDetail ? (
                                    <Badge
                                        key={mapping.id}
                                        variant="secondary"
                                        className="text-xs bg-purple-50 hover:bg-purple-100 cursor-pointer border border-purple-200"
                                    >
                                        {addonDetail.name} (+₹{addonDetail.price})
                                        <X
                                            className="w-3 h-3 ml-1 cursor-pointer hover:text-red-500"
                                            onClick={() => handleUnlinkAddon(item.id, mapping.addon_id)}
                                        />
                                    </Badge>
                                ) : null;
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* Item Action Buttons */}
            <div className="flex items-center gap-2 flex-shrink-0">
                {/* Active/Inactive Switch */}
                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-lg border border-slate-200">
                    <Label htmlFor={`item-active-${item.id}`} className={`text-xs font-medium cursor-pointer ${item.is_active ? 'text-green-600' : 'text-slate-500'}`}>
                        {item.is_active ? 'Active' : 'Inactive'}
                    </Label>
                    <Switch
                        id={`item-active-${item.id}`}
                        checked={item.is_active}
                        onCheckedChange={() => handleToggleItemActive(item.id, item.is_active)}
                        className="data-[state=checked]:bg-green-500"
                    />
                </div>
                <Button
                    size="sm"
                    className="bg-green-500 hover:bg-green-600 text-white"
                    onClick={() => openLinkAddonDialog(item)}
                >
                    <Plus className="w-4 h-4 mr-1" />
                    Addon
                </Button>
                <Button
                    size="sm"
                    className="bg-yellow-500 hover:bg-yellow-600 text-white"
                    onClick={() => openItemForm(item)}
                >
                    <Edit className="w-4 h-4 mr-1" />
                    Edit
                </Button>
                <Button
                    size="sm"
                    className="bg-red-500 hover:bg-red-600 text-white"
                    onClick={() => setDeletingItem(item)}
                >
                    <Trash2 className="w-4 h-4 mr-1" />
                    Delete
                </Button>
            </div>
        </div>
    );
};

export default MenuManagement;


