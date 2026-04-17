import React, { useState, useEffect, useCallback } from "react";
import { Plus, Edit, Trash2, Search, ChefHat, Loader2, Sparkles, PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import {
    getRecipes,
    createRecipe,
    updateRecipe,
    deleteRecipe,
    getRawMaterials,
    InventoryRecipe,
    InventoryRawMaterial,
} from "@/services/inventoryApi";
import { getMenuItems } from "@/services/posApi";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

interface MenuItemOption {
    id: string;
    name: string;
    short_name?: string;
    code?: string;
}

const ItemRecipesMasterContent = () => {
    const [recipes, setRecipes] = useState<InventoryRecipe[]>([]);
    const [menuItems, setMenuItems] = useState<MenuItemOption[]>([]);
    const [rawMaterials, setRawMaterials] = useState<InventoryRawMaterial[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingRecipe, setEditingRecipe] = useState<InventoryRecipe | null>(null);
    type RecipeLine = { recipeId?: string; raw_material_id: string; quantity_per_serving: number };
    const [formData, setFormData] = useState<{ menu_item_id: string; lines: RecipeLine[] }>({
        menu_item_id: "",
        lines: [{ raw_material_id: "", quantity_per_serving: 1 }],
    });
    const [saving, setSaving] = useState(false);
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    const fetchData = useCallback(
        async (restId: string) => {
            try {
                setLoading(true);
                const [recRes, matRes, menuRes] = await Promise.all([
                    getRecipes(restId),
                    getRawMaterials(restId),
                    getMenuItems(restId, { is_active: true }),
                ]);
                if (recRes.success && recRes.data) setRecipes(recRes.data);
                else throw new Error(recRes.error);
                if (matRes.success && matRes.data) setRawMaterials(matRes.data);
                if (menuRes.success && menuRes.data) setMenuItems(menuRes.data as MenuItemOption[]);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch",
                    variant: "destructive",
                });
                setRecipes([]);
            } finally {
                setLoading(false);
            }
        },
        [toast]
    );

    useEffect(() => {
        const stored = localStorage.getItem("pos_current_restaurant");
        if (stored) {
            const data = JSON.parse(stored);
            setRestaurantId(data.id);
            fetchData(data.id);
        }
    }, [fetchData]);

    const handleSave = async () => {
        if (!formData.menu_item_id) {
            toast({ title: "Error", description: "Select a menu item", variant: "destructive" });
            return;
        }
        const validLines = formData.lines.filter((l) => l.raw_material_id && Number(l.quantity_per_serving) > 0);
        if (validLines.length === 0) {
            toast({ title: "Error", description: "Add at least one raw material with quantity", variant: "destructive" });
            return;
        }
        const rawIds = validLines.map((l) => l.raw_material_id);
        if (new Set(rawIds).size !== rawIds.length) {
            toast({ title: "Error", description: "Duplicate raw material in list; use one row per ingredient", variant: "destructive" });
            return;
        }
        if (!restaurantId) return;
        setSaving(true);
        try {
            const existingIds = new Set(validLines.map((l) => l.recipeId).filter(Boolean) as string[]);
            for (const line of validLines) {
                const qty = Number(line.quantity_per_serving) || 1;
                if (line.recipeId) {
                    const res = await updateRecipe(line.recipeId, { quantity_per_serving: qty }, restaurantId);
                    if (!res.success) throw new Error(res.error);
                } else {
                    const res = await createRecipe(
                        { menu_item_id: formData.menu_item_id, raw_material_id: line.raw_material_id, quantity_per_serving: qty },
                        restaurantId
                    );
                    if (!res.success) throw new Error(res.error);
                }
            }
            const toDelete = recipes.filter(
                (r) => r.menu_item_id === formData.menu_item_id && r.id && !existingIds.has(r.id)
            );
            for (const r of toDelete) {
                await deleteRecipe(r.id, restaurantId);
            }
            toast({ title: "Success", description: "Recipe saved" });
            fetchData(restaurantId);
            setShowForm(false);
            setEditingRecipe(null);
            setFormData({ menu_item_id: "", lines: [{ raw_material_id: "", quantity_per_serving: 1 }] });
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to save",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Remove this ingredient from the recipe?")) return;
        if (!restaurantId) return;
        try {
            const response = await deleteRecipe(id, restaurantId);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Ingredient removed" });
            fetchData(restaurantId);
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete",
                variant: "destructive",
            });
        }
    };

    const handleDeleteEntireRecipe = async (rows: InventoryRecipe[]) => {
        if (!confirm(`Delete entire recipe? This will remove ${rows.length} ingredient(s).`)) return;
        if (!restaurantId) return;
        try {
            for (const r of rows) {
                const response = await deleteRecipe(r.id, restaurantId);
                if (!response.success) throw new Error(response.error);
            }
            toast({ title: "Success", description: "Recipe deleted" });
            fetchData(restaurantId);
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete",
                variant: "destructive",
            });
        }
    };

    const openEdit = (r: InventoryRecipe) => {
        setEditingRecipe(r);
        const sameItemRecipes = recipes.filter((x) => x.menu_item_id === r.menu_item_id);
        setFormData({
            menu_item_id: r.menu_item_id,
            lines:
                sameItemRecipes.length > 0
                    ? sameItemRecipes.map((x) => ({
                          recipeId: x.id,
                          raw_material_id: x.raw_material_id,
                          quantity_per_serving: x.quantity_per_serving ?? 1,
                      }))
                    : [{ recipeId: r.id, raw_material_id: r.raw_material_id, quantity_per_serving: r.quantity_per_serving ?? 1 }],
        });
        setShowForm(true);
    };

    const addIngredientLine = () => {
        setFormData((p) => ({ ...p, lines: [...p.lines, { raw_material_id: "", quantity_per_serving: 1 }] }));
    };
    const removeIngredientLine = (index: number) => {
        setFormData((p) => ({
            ...p,
            lines: p.lines.length > 1 ? p.lines.filter((_, i) => i !== index) : p.lines,
        }));
    };
    const updateLine = (index: number, field: "raw_material_id" | "quantity_per_serving", value: string | number) => {
        setFormData((p) => ({
            ...p,
            lines: p.lines.map((line, i) => (i === index ? { ...line, [field]: value } : line)),
        }));
    };

    const filteredRecipes = recipes.filter((r) => {
        const mi = r.menu_items;
        const rm = r.inventory_raw_materials;
        const miName = (mi?.name || "").toLowerCase();
        const rmName = (rm?.name || "").toLowerCase();
        const term = searchTerm.toLowerCase();
        return miName.includes(term) || rmName.includes(term);
    });

    // Group by menu item so one dish with multiple ingredients shows as one block
    const groupedByMenuItem = React.useMemo(() => {
        const map = new Map<string, InventoryRecipe[]>();
        for (const r of filteredRecipes) {
            const id = r.menu_item_id;
            if (!map.has(id)) map.set(id, []);
            map.get(id)!.push(r);
        }
        return Array.from(map.entries()).map(([menuItemId, rows]) => ({
            menuItemId,
            menuItemName: rows[0]?.menu_items?.name || rows[0]?.menu_items?.short_name || "—",
            rows,
        }));
    }, [filteredRecipes]);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-[80vh]">
                <Loader2 className="w-12 h-12 animate-spin text-red-500" />
            </div>
        );
    }

    return (
        <div className="relative p-6 mx-auto space-y-8 min-h-[90vh]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1
                        className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3"
                        style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                        <div className="p-2 bg-red-100 rounded-lg">
                            <ChefHat className="w-6 h-6 text-red-600" />
                        </div>
                        Item Recipes <span className="text-red-600">Master</span>
                    </h1>
                    <p className="text-slate-500 font-medium">One menu item → multiple raw materials (ingredients) with quantity per serving</p>
                </div>
                <Button
                    onClick={() => {
                        setEditingRecipe(null);
                        setFormData({ menu_item_id: "", lines: [{ raw_material_id: "", quantity_per_serving: 1 }] });
                        setShowForm(true);
                    }}
                    className="bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-500/20 rounded-xl"
                >
                    <Plus className="w-4 h-4 mr-2" />
                    Add Recipe
                </Button>
            </div>

            <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border border-slate-200 p-4 rounded-2xl shadow-sm">
                <div className="relative">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                        type="text"
                        placeholder="Search by menu item or raw material..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-11 h-11 bg-slate-50 border-slate-200 focus:bg-white focus:border-red-500 rounded-xl"
                    />
                </div>
            </div>

            {filteredRecipes.length === 0 ? (
                <Card className="border-dashed border-2 border-slate-200 bg-slate-50/50">
                    <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                            <Sparkles className="w-8 h-8 text-slate-300" />
                        </div>
                        <h3 className="text-lg font-semibold text-slate-700 mb-2">No Recipes Found</h3>
                        <p className="text-slate-500 max-w-sm mb-6">
                            Link menu items to raw materials (one item, multiple ingredients) to track consumption and stock.
                        </p>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setEditingRecipe(null);
                                setFormData({ menu_item_id: "", lines: [{ raw_material_id: "", quantity_per_serving: 1 }] });
                                setShowForm(true);
                            }}
                        >
                            Add First Recipe
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <Card>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-[220px]">Menu Item</TableHead>
                                <TableHead>Ingredients (raw material · qty · unit)</TableHead>
                                <TableHead className="w-[100px]">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {groupedByMenuItem.map((group) => (
                                <TableRow key={group.menuItemId}>
                                    <TableCell className="font-medium align-top py-2.5">
                                        {group.menuItemName}
                                        <span className="ml-1.5 text-xs font-normal text-slate-500">
                                            ({group.rows.length})
                                        </span>
                                    </TableCell>
                                    <TableCell className="py-2.5 text-sm text-slate-600">
                                        <ul className="space-y-0.5">
                                            {group.rows.map((r) => (
                                                <li key={r.id} className="flex items-center gap-2 flex-wrap group">
                                                    <span>{r.inventory_raw_materials?.name || "—"}</span>
                                                    <span className="text-slate-400">·</span>
                                                    <span className="font-mono text-slate-700">{r.quantity_per_serving}</span>
                                                    <span className="text-slate-500">{r.inventory_raw_materials?.inventory_units?.name || "—"}</span>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-6 w-6 opacity-70 hover:opacity-100 text-red-600 hover:text-red-700 hover:bg-red-50"
                                                        onClick={() => handleDelete(r.id)}
                                                        title="Remove this ingredient"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </li>
                                            ))}
                                        </ul>
                                    </TableCell>
                                    <TableCell className="py-2.5">
                                        <div className="flex items-center gap-1.5">
                                            <Button variant="ghost" size="sm" onClick={() => openEdit(group.rows[0])} title="Edit recipe (add/remove ingredients)">
                                                <Edit className="h-4 w-4 mr-1" />
                                                <span className="text-xs">Edit</span>
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                                onClick={() => handleDeleteEntireRecipe(group.rows)}
                                                title="Delete entire recipe"
                                            >
                                                <Trash2 className="h-4 w-4 mr-1" />
                                                <span className="text-xs">Delete</span>
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Card>
            )}

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editingRecipe ? "Edit Recipe" : "Add Recipe"}</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-slate-500">One menu item can have multiple raw materials (ingredients). Add each ingredient with quantity per serving.</p>
                    <div className="space-y-4 py-4">
                        <div>
                            <Label>Menu Item *</Label>
                            <SearchableSelect
                                value={formData.menu_item_id}
                                onValueChange={(v) => setFormData((p) => ({ ...p, menu_item_id: v }))}
                                disabled={!!editingRecipe}
                                options={menuItems.map((m) => ({
                                    value: m.id,
                                    label: `${m.name}${m.short_name ? ` (${m.short_name})` : ""}`,
                                    keywords: `${m.name} ${m.short_name || ""} ${m.code || ""}`,
                                }))}
                                placeholder="Select menu item"
                                searchPlaceholder="Search menu items..."
                                emptyMessage="No menu item found."
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Select menu item" />
                                </SelectTrigger>
                                <SelectContent>
                                    {menuItems.map((m) => (
                                        <SelectItem key={m.id} value={m.id}>
                                            {m.name} {m.short_name ? `(${m.short_name})` : ""}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </SearchableSelect>
                        </div>
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <Label>Ingredients (raw materials + qty per serving)</Label>
                                <Button type="button" variant="outline" size="sm" onClick={addIngredientLine} className="gap-1">
                                    <PlusCircle className="w-4 h-4" />
                                    Add ingredient
                                </Button>
                            </div>
                            <div className="space-y-3 border rounded-lg p-3 bg-slate-50/50">
                                {formData.lines.map((line, index) => (
                                    <div key={index} className="flex flex-wrap items-center gap-2">
                                        <SearchableSelect
                                            value={line.raw_material_id}
                                            onValueChange={(v) => updateLine(index, "raw_material_id", v)}
                                            options={rawMaterials.map((m) => ({
                                                value: m.id,
                                                label: `${m.name} (${m.inventory_units?.name || "-"})`,
                                                keywords: `${m.name} ${m.code || ""} ${m.inventory_units?.name || ""}`,
                                            }))}
                                            placeholder="Raw material"
                                            searchPlaceholder="Search..."
                                            emptyMessage="No raw material found."
                                        >
                                            <SelectTrigger className="w-[180px]">
                                                <SelectValue placeholder="Raw material" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {rawMaterials.map((m) => (
                                                    <SelectItem key={m.id} value={m.id}>
                                                        {m.name} ({m.inventory_units?.name || "—"})
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </SearchableSelect>
                                        <Input
                                            type="number"
                                            min={0.0001}
                                            step={0.01}
                                            placeholder="Qty"
                                            className="w-24"
                                            value={line.quantity_per_serving}
                                            onChange={(e) => updateLine(index, "quantity_per_serving", Number(e.target.value) || 1)}
                                        />
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="text-red-600 hover:text-red-700 shrink-0"
                                            onClick={() => removeIngredientLine(index)}
                                            disabled={formData.lines.length === 1}
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="flex gap-2 pt-4">
                            <Button variant="outline" onClick={() => setShowForm(false)} className="flex-1">
                                Cancel
                            </Button>
                            <Button
                                onClick={handleSave}
                                disabled={saving}
                                className="flex-1 bg-red-600 hover:bg-red-700"
                            >
                                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};

const ItemRecipesMaster = () => (
    <POSPermissionGuard module="pos_inventory_masters">
        <ItemRecipesMasterContent />
    </POSPermissionGuard>
);

export default ItemRecipesMaster;
