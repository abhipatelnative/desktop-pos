import React, { useState, useEffect, useCallback } from "react";
import { AlertTriangle, Loader2, Package } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { getLowStock, StockItem } from "@/services/inventoryApi";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const LowStockListContent = () => {
    const [items, setItems] = useState<StockItem[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    const fetchData = useCallback(
        async (restId: string) => {
            try {
                setLoading(true);
                const response = await getLowStock(restId);
                if (response.success && response.data) {
                    setItems(response.data);
                } else {
                    throw new Error(response.error);
                }
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch",
                    variant: "destructive",
                });
                setItems([]);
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
                    <div className="p-2 bg-amber-100 rounded-lg">
                        <AlertTriangle className="w-6 h-6 text-amber-600" />
                    </div>
                    Low <span className="text-amber-600">Stock</span> List
                </h1>
                <p className="text-slate-500 font-medium">Items below minimum stock level</p>
            </div>

            {items.length === 0 ? (
                <Card className="border-dashed border-2 border-slate-200 bg-slate-50/50">
                    <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mb-4">
                            <Package className="w-8 h-8 text-green-500" />
                        </div>
                        <h3 className="text-lg font-semibold text-slate-700 mb-2">All Stock Levels OK</h3>
                        <p className="text-slate-500 max-w-sm">
                            No items are currently below their minimum stock level.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <Card>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Raw Material</TableHead>
                                <TableHead>Unit</TableHead>
                                <TableHead className="text-right">Current</TableHead>
                                <TableHead className="text-right">Min Stock</TableHead>
                                <TableHead className="text-right">Reorder Level</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {items.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell className="font-medium">{item.name}</TableCell>
                                    <TableCell>{item.inventory_units?.name || "—"}</TableCell>
                                    <TableCell className="text-right">
                                        <Badge variant="destructive">{item.current_stock}</Badge>
                                    </TableCell>
                                    <TableCell className="text-right">{item.min_stock}</TableCell>
                                    <TableCell className="text-right">{item.reorder_level}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Card>
            )}
        </div>
    );
};

const LowStockList = () => (
    <POSPermissionGuard module="pos_inventory_stock">
        <LowStockListContent />
    </POSPermissionGuard>
);

export default LowStockList;
