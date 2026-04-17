import React, { useState, useEffect, useCallback } from "react";
import { PackagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useToast } from "@/hooks/use-toast";
import {
    getRawMaterials,
    addStock,
    getStock,
    InventoryRawMaterial,
    StockItem,
} from "@/services/inventoryApi";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const AddStockContent = () => {
    const [materials, setMaterials] = useState<InventoryRawMaterial[]>([]);
    const [stock, setStock] = useState<StockItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState({
        raw_material_id: "",
        quantity: 0,
        notes: "",
    });
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    const fetchData = useCallback(
        async (restId: string) => {
            try {
                setLoading(true);
                const [matRes, stockRes] = await Promise.all([
                    getRawMaterials(restId),
                    getStock(restId),
                ]);
                if (matRes.success && matRes.data) setMaterials(matRes.data);
                if (stockRes.success && stockRes.data) setStock(stockRes.data);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch",
                    variant: "destructive",
                });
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
        if (!formData.raw_material_id) {
            toast({ title: "Error", description: "Select raw material", variant: "destructive" });
            return;
        }
        if (formData.quantity <= 0) {
            toast({
                title: "Error",
                description: "Quantity must be positive",
                variant: "destructive",
            });
            return;
        }
        if (!restaurantId) return;
        setSaving(true);
        try {
            const response = await addStock(
                {
                    raw_material_id: formData.raw_material_id,
                    quantity: formData.quantity,
                    notes: formData.notes.trim() || undefined,
                },
                restaurantId
            );
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Stock added" });
            fetchData(restaurantId);
            setFormData({ raw_material_id: "", quantity: 0, notes: "" });
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to add stock",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const currentStock = stock.find((s) => s.id === formData.raw_material_id)?.current_stock ?? 0;

    if (loading) {
        return (
            <div className="flex items-center justify-center h-[80vh]">
                <Loader2 className="w-12 h-12 animate-spin text-red-500" />
            </div>
        );
    }

    return (
        <div className="relative p-6 mx-auto space-y-8 min-h-[90vh]">
            <div className="space-y-1">
                <h1
                    className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                    <div className="p-2 bg-red-100 rounded-lg">
                        <PackagePlus className="w-6 h-6 text-red-600" />
                    </div>
                    Add <span className="text-red-600">Stock</span>
                </h1>
                <p className="text-slate-500 font-medium">Manual stock adjustment</p>
            </div>

            <Card className="max-w-md">
                <CardContent className="pt-6 space-y-4">
                    <div>
                        <Label>Raw Material *</Label>
                        <SearchableSelect
                            value={formData.raw_material_id}
                            onValueChange={(v) =>
                                setFormData((p) => ({ ...p, raw_material_id: v }))
                            }
                            options={materials.map((m) => ({
                                value: m.id,
                                label: `${m.name} (${m.inventory_units?.name || "-"})`,
                                keywords: `${m.name} ${m.code || ""} ${m.inventory_units?.name || ""}`,
                            }))}
                            placeholder="Select raw material"
                            searchPlaceholder="Search raw materials..."
                            emptyMessage="No raw material found."
                        />
                        {formData.raw_material_id && (
                            <p className="text-sm text-slate-500 mt-1">
                                Current stock: {currentStock}
                            </p>
                        )}
                    </div>
                    <div>
                        <Label>Quantity to Add *</Label>
                        <Input
                            type="number"
                            min={0.0001}
                            step={0.01}
                            value={formData.quantity || ""}
                            onChange={(e) =>
                                setFormData((p) => ({
                                    ...p,
                                    quantity: Number(e.target.value) || 0,
                                }))
                            }
                        />
                    </div>
                    <div>
                        <Label>Notes</Label>
                        <Input
                            value={formData.notes}
                            onChange={(e) =>
                                setFormData((p) => ({ ...p, notes: e.target.value }))
                            }
                            placeholder="Optional"
                        />
                    </div>
                    <Button
                        onClick={handleSave}
                        disabled={saving || !formData.raw_material_id || formData.quantity <= 0}
                        className="w-full bg-red-600 hover:bg-red-700"
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add Stock"}
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
};

const AddStock = () => (
    <POSPermissionGuard module="pos_inventory_stock">
        <AddStockContent />
    </POSPermissionGuard>
);

export default AddStock;
