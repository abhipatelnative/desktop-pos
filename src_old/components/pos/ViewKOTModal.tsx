import React, { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
    Receipt,
    Clock,
    ChefHat,
    Edit3,
    Printer,
    Loader2,
    CheckCircle,
    AlertCircle,
    Package,
    Trash2,
    User
} from "lucide-react";
import { getOrderKOTs, MenuItem, updateKOT } from "@/services/posApi";
import { deleteKOT } from "@/services/orderApi";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { checkAndRedirectIfNoActiveItems } from "@/utils/checkTableAvailability";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDistanceToNow } from "date-fns";
import PasswordVerifyModal from "@/components/pos/PasswordVerifyModal";

interface KOTItem {
    item_id: string;
    item_name: string;
    variant_name?: string;
    quantity: number;
    instructions?: string;
    addons?: any[];
    order_item_id?: string;
    unit_price?: number;
    line_total?: number;
    tax_amount?: number;
    total_amount?: number;
    is_open_item?: boolean;
    custom_name?: string;
    custom_price?: number;
}

interface KOT {
    id: string;
    kot_number: string;
    status: string;
    ticket_type: string;
    items: KOTItem[];
    created_at: string;
    printed_at?: string;
    total_items: number;
    notes?: string; // KOT-level comments/notes
    captain_name?: string;
}

interface ViewKOTModalProps {
    isOpen: boolean;
    onClose: () => void;
    orderId: string;
    onEditKOT: (kot: KOT) => void;
    onReprintKOT?: (kotId: string) => void;
    title?: string;
    onSaveEdit?: () => void;
    menuItems?: MenuItem[];
    tableId?: string | null;
    tableNumber?: string | null;
    allOrderItems?: any[];
}

const statusColors: Record<string, string> = {
    PENDING: "bg-yellow-100 text-yellow-700 border-yellow-200",
    PRINTED: "bg-blue-100 text-blue-700 border-blue-200",
    ACKNOWLEDGED: "bg-purple-100 text-purple-700 border-purple-200",
    PREPARING: "bg-orange-100 text-orange-700 border-orange-200",
    READY: "bg-green-100 text-green-700 border-green-200",
    SERVED: "bg-slate-100 text-slate-700 border-slate-200",
    CANCELLED: "bg-red-100 text-red-700 border-red-200",
};

const typeColors: Record<string, string> = {
    NEW: "bg-green-50 text-green-600",
    CANCEL: "bg-red-50 text-red-600",
    MODIFY: "bg-blue-50 text-blue-600",
    MOVE: "bg-orange-50 text-orange-600",
};

export function ViewKOTModal({
    isOpen,
    onClose,
    orderId,
    onEditKOT,
    onReprintKOT,
    title,
    onSaveEdit,
    menuItems,
    tableId,
    tableNumber,
    allOrderItems = []
}: ViewKOTModalProps) {
    const { toast } = useToast();
    const navigate = useNavigate();
    const [kots, setKots] = useState<KOT[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [editingKotId, setEditingKotId] = useState<string | null>(null);
    const [editingItems, setEditingItems] = useState<Record<string, number>>({});
    const [savingEdit, setSavingEdit] = useState<boolean>(false);
    const [newItems, setNewItems] = useState<Array<{ item_id: string; item_name: string; variant_name?: string; quantity: number }>>([]);
    const [newItemSelection, setNewItemSelection] = useState<{ item?: MenuItem; variantName?: string; quantity: number }>({ quantity: 1 });
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [managerUserId, setManagerUserId] = useState<string | null>(null);
    const [pendingSave, setPendingSave] = useState<boolean>(false);
    const [pendingPrintIntent, setPendingPrintIntent] = useState<boolean>(false);
    const [deletingKotId, setDeletingKotId] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen && orderId) {
            loadKOTs();
        }
    }, [isOpen, orderId]);

    const loadKOTs = async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await getOrderKOTs(orderId);
            if (response.success && response.data) {
                // Filter to show only NEW and MODIFY KOTs (not CANCEL) and only those with active items
                const activeKots = response.data.filter((kot: KOT) => {
                    if (kot.ticket_type === 'CANCEL') return false;
                    return kot.items?.some(item => {
                        const itemInOrder = allOrderItems?.find(oi => oi.id === item.order_item_id);
                        return !itemInOrder?.is_cancelled && (item.quantity > 0);
                    });
                });
                setKots(activeKots);
            } else {
                setError(response.error || "Failed to load KOTs");
            }
        } catch (err) {
            setError("Failed to load KOTs");
        } finally {
            setLoading(false);
        }
    };

    const startEditKot = (kot: KOT) => {
        setEditingKotId(kot.id);
        const initial: Record<string, number> = {};
        kot.items.forEach((item) => {
            const key = item.order_item_id || `${item.item_id}-${item.variant_name || 'default'}`;
            initial[key] = item.quantity;
        });
        setEditingItems(initial);
        onEditKOT?.(kot);
    };

    const updateItemQty = (key: string, qty: number) => {
        // Handle NaN (empty input) by setting to 0
        const validQty = isNaN(qty) ? 0 : Math.max(0, Math.round(qty * 100) / 100);
        setEditingItems(prev => ({ ...prev, [key]: validQty }));
        
    };

    // Check if any quantities were reduced or items deleted
    const hasQuantityReduction = () => {
        if (!editingKotId) return false;
        const kot = kots.find(k => k.id === editingKotId);
        if (!kot) return false;

        // Check if any original item has reduced quantity or is deleted (quantity = 0)
        for (const item of kot.items) {
            const key = item.order_item_id || `${item.item_id}-${item.variant_name || 'default'}`;
            const originalQty = item.quantity || 1;

            // Check if key exists in editingItems (user has modified it)
            // If key exists, use that value (even if 0), otherwise use original
            const newQty = key in editingItems ? editingItems[key] : item.quantity;

            // If quantity is explicitly set to 0, or reduced from original
            if (newQty === 0 || (newQty < originalQty && newQty >= 0)) {
                console.log('🔒 Password required - Quantity reduction detected:', {
                    item: item.item_name,
                    originalQty,
                    newQty,
                    key
                });
                return true;
            }
        }
        return false;
    };

    const saveKotEdit = async (skipPasswordCheck: boolean = false, shouldPrint: boolean = false) => {
        if (!editingKotId) return;

        

        // ? Pre-save check: ensure at least 1 item survives after edits across ALL KOTs
        const editingKot = kots.find(k => k.id === editingKotId);
        let survivingItems = 0;
        for (const kot of kots) {
            for (const item of (kot.items || [])) {
                const itemInOrder = allOrderItems.find(oi => oi.id === item.order_item_id);
                if (itemInOrder?.is_cancelled) continue;
                const key = item.order_item_id || `${item.item_id}-${item.variant_name || 'default'}`;
                if (kot.id === editingKotId) {
                    // For the KOT being edited, use the edited quantity
                    const effectiveQty = key in editingItems ? editingItems[key] : (item.quantity || 0);
                    if (effectiveQty > 0) survivingItems++;
                } else {
                    // For other KOTs, use original quantity
                    if ((item.quantity || 0) > 0) survivingItems++;
                }
            }
        }
        // Also count new items being added
        survivingItems += newItems.filter(ni => (ni.quantity || 0) > 0).length;

        if (survivingItems === 0) {
            toast({
                title: "⚠️ Cannot Save",
                description: "Saving would cancel all items. An order must have at least one item. Please keep at least one item or add a new one.",
                variant: "destructive",
                duration: 5000
            });
            return;
        }

        // Check if password verification is needed (quantity reduction or deletion)
        if (!skipPasswordCheck) {
            const needsPassword = hasQuantityReduction();
            

            if (needsPassword) {
                
                setPendingSave(true);
                setPendingPrintIntent(shouldPrint);
                setShowPasswordModal(true);
                return;
            }
        }

        setSavingEdit(true);
        try {
            const kot = kots.find(k => k.id === editingKotId);
            if (!kot) return;
            const itemsPayload = kot.items.map(item => {
                const key = item.order_item_id || `${item.item_id}-${item.variant_name || 'default'}`;
                // Use same logic as hasQuantityReduction - check if key exists in editingItems
                const newQty = key in editingItems ? editingItems[key] : item.quantity;
                const originalQty = item.quantity || 1;
                const unitPrice = item.unit_price || 0;

                // Calculate tax per unit from original values
                const originalTax = (item as any).tax_amount || 0;
                const taxPerUnit = originalQty > 0 ? originalTax / originalQty : 0;

                // Calculate new values based on new quantity
                const lineTotal = unitPrice * newQty;
                const taxAmount = taxPerUnit * newQty;
                const totalAmount = lineTotal + taxAmount;

                return {
                    ...item,
                    quantity: newQty,
                    line_total: lineTotal,
                    tax_amount: taxAmount,
                    total_amount: totalAmount
                };
            });
            const fullPayload = [...itemsPayload, ...newItems];

            // Use the updateKOT function from posApi instead of direct fetch
            const { updateKOT } = await import('@/services/posApi');
            
            const response = await updateKOT(editingKotId, fullPayload, shouldPrint, 'VIEW_KOT');

            if (!response.success) {
                throw new Error(response.error || 'Failed to update KOT');
            }

            await loadKOTs();
            setEditingKotId(null);
            setNewItems([]);
            setNewItemSelection({ quantity: 1 });
            setManagerUserId(null);
            setPendingSave(false);
            setPendingPrintIntent(false);
            if (typeof onSaveEdit === 'function') onSaveEdit();
        } catch (err: any) {
            setError(err.message || 'Failed to save KOT edits');
        } finally {
            setSavingEdit(false);
        }
    };

    const handlePasswordVerified = (userId: string) => {
        setManagerUserId(userId);
        setShowPasswordModal(false);
        // Proceed with save after password verification, preserving print intent
        saveKotEdit(true, pendingPrintIntent);
    };

    const handleDeleteKOT = async (kot: KOT) => {
        // Prevent deletion of served KOTs
        if (kot.status === 'SERVED') {
            toast({
                title: "Cannot Delete",
                description: "Cannot delete served KOT. Please cancel items instead.",
                variant: "destructive"
            });
            return;
        }

        // ? Block if this is the last KOT with active items
        let activeInOtherKOTs = 0;
        for (const otherKot of kots) {
            if (otherKot.id === kot.id) continue;
            for (const item of (otherKot.items || [])) {
                const itemInOrder = allOrderItems.find(oi => oi.id === item.order_item_id);
                if (!itemInOrder?.is_cancelled && (item.quantity || 0) > 0) activeInOtherKOTs++;
            }
        }
        if (activeInOtherKOTs === 0) {
            toast({
                title: "⚠️ Cannot Delete KOT",
                description: "This KOT contains the last items in the order. You need at least one item. Please add items to another KOT first.",
                variant: "destructive",
                duration: 5000
            });
            return;
        }

        // Confirm deletion
        if (!window.confirm(`Are you sure you want to delete KOT ${kot.kot_number}? This will permanently remove the KOT and all its items from the order.`)) {
            return;
        }

        setDeletingKotId(kot.id);
        try {
            const response = await deleteKOT(kot.id);
            if (response.success) {
                toast({
                    title: "KOT Deleted",
                    description: `KOT ${kot.kot_number} has been deleted successfully.`,
                });
                // Reload KOTs to reflect changes
                await loadKOTs();
                // Call onSaveEdit to refresh parent component
                if (typeof onSaveEdit === 'function') onSaveEdit();

                // ? Check if order has active items and redirect if not

                // ? Check if order has active items and redirect if not
                await checkAndRedirectIfNoActiveItems(orderId, tableId || null, tableNumber || null, navigate, toast);
            } else {
                throw new Error(response.error || 'Failed to delete KOT');
            }
        } catch (err: any) {
            toast({
                title: "Delete Failed",
                description: err.message || "Failed to delete KOT. Please try again.",
                variant: "destructive"
            });
        } finally {
            setDeletingKotId(null);
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'READY':
            case 'SERVED':
                return <CheckCircle className="w-4 h-4" />;
            case 'PREPARING':
                return <ChefHat className="w-4 h-4" />;
            case 'CANCELLED':
                return <AlertCircle className="w-4 h-4" />;
            default:
                return <Clock className="w-4 h-4" />;
        }
    };

    // Calculate combined items
    const getCombinedItems = () => {
        const combined: Record<string, { name: string; variant?: string; quantity: number }> = {};

        

        kots.forEach(kot => {
            
            if (kot.ticket_type === 'CANCEL') return;

            kot.items.forEach(item => {
                // Keep changed-price lines separate for regular items.
                const priceChangeReason = String((item as any).price_change_reason || '').trim().toLowerCase();
                const currentUnitPrice = Number((item as any).unit_price ?? 0);
                const originalUnitPrice = Number((item as any).original_unit_price ?? (item as any).unit_price ?? 0);
                const hasExplicitPriceChangeReason = priceChangeReason.length > 0;
                const hasPriceDifference = (item as any).original_unit_price != null && Math.abs(originalUnitPrice - currentUnitPrice) > 0.0001;
                const hasPriceChange = hasExplicitPriceChangeReason || hasPriceDifference;
                const priceSignature = hasPriceChange
                    ? `pc_${currentUnitPrice.toFixed(2)}_${originalUnitPrice.toFixed(2)}_${priceChangeReason}`
                    : 'base';
                const key = item.is_open_item
                    ? `open_${item.custom_name}_${item.custom_price}`
                    : `${item.item_id}-${item.variant_name || 'default'}-${priceSignature}`;

                if (combined[key]) {
                    combined[key].quantity += item.quantity;
                } else {
                    combined[key] = {
                        name: item.is_open_item ? item.custom_name : item.item_name,
                        variant: item.variant_name,
                        quantity: item.quantity
                    };
                }
            });
        });

        const result = Object.values(combined);
        
        return result;
    };

    const combinedItems = getCombinedItems();

    return (
        <>
            <Dialog open={isOpen} onOpenChange={onClose}>
                <DialogContent className="max-w-2xl max-h-[85vh]">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Receipt className="w-5 h-5 text-red-500" />
                            {title || "View KOTs"}
                        </DialogTitle>
                    </DialogHeader>

                    {loading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-red-500" />
                        </div>
                    ) : error ? (
                        <div className="text-center py-12 text-red-500">{error}</div>
                    ) : (
                        <ScrollArea className="max-h-[65vh] pr-4">
                            {/* Combined Items Summary */}
                            {/* <Card className="mb-4 bg-slate-50 border-slate-200">
                                <CardContent className="p-4">
                                    <h3 className="font-semibold text-slate-700 mb-3 flex items-center gap-2">
                                        <Package className="w-4 h-4" />
                                        Order Summary ({combinedItems.reduce((sum, item) => sum + item.quantity, 0)} items)
                                    </h3>
                                    <div className="grid grid-cols-2 gap-2">
                                        {combinedItems.map((item, idx) => (
                                            <div key={idx} className="flex justify-between bg-white px-3 py-2 rounded-lg">
                                                <span className="text-sm">
                                                    {item.name}
                                                    {item.variant && <span className="text-slate-400"> ({item.variant})</span>}
                                                </span>
                                                <Badge variant="outline" className="ml-2">x{item.quantity}</Badge>
                                            </div>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card> */}

                            <Separator className="my-4" />

                            {/* Individual KOTs */}
                            <h3 className="font-semibold text-slate-700 mb-3">KOT History ({kots.length})</h3>

                            <div className="space-y-3">
                                {kots.length === 0 ? (
                                    <div className="text-center py-8 text-slate-500">
                                        No KOTs found for this order
                                    </div>
                                ) : (
                                    kots.map((kot) => (
                                        <Card key={kot.id} className="overflow-hidden">
                                            <CardContent className="p-0">
                                                {/* KOT Header */}
                                                <div className="flex items-center justify-between p-3 bg-slate-50 border-b">
                                                    <div className="flex items-center gap-2">
                                                        <div className="flex flex-col">
                                                            <span className="font-mono font-semibold text-slate-800">
                                                                {kot.kot_number}
                                                            </span>
                                                            {kot.captain_name && (
                                                                <span className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
                                                                    <User className="w-2.5 h-2.5" />
                                                                    {kot.captain_name}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <Badge className={typeColors[kot.ticket_type] || typeColors.NEW}>
                                                            {kot.ticket_type}
                                                        </Badge>
                                                        <Badge variant="outline" className={statusColors[kot.status]}>
                                                            {getStatusIcon(kot.status)}
                                                            <span className="ml-1">{kot.status}</span>
                                                        </Badge>
                                                    </div>
                                                    <span className="text-xs text-slate-500">
                                                        {formatDistanceToNow(new Date(kot.created_at), { addSuffix: true })}
                                                    </span>
                                                </div>

                                                {/* MOVE KOT Information */}
                                                {kot.ticket_type === 'MOVE' && kot.notes && (
                                                    <div className="px-3 pt-2 pb-1 bg-orange-50 border-b border-orange-200">
                                                        <div className="flex items-start gap-2">
                                                            <AlertCircle className="w-3.5 h-3.5 text-orange-600 mt-0.5 flex-shrink-0" />
                                                            <div className="flex-1">
                                                                <span className="text-xs font-semibold text-orange-700">Table Move:</span>
                                                                <p className="text-xs text-orange-800 mt-0.5 whitespace-pre-wrap">{kot.notes}</p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* KOT Notes/Comment */}
                                                {kot.notes && kot.notes.trim() && (
                                                    <div className="px-3 pt-2 pb-1 bg-orange-50 border-b border-orange-200">
                                                        <div className="flex items-start gap-2">
                                                            <Receipt className="w-3.5 h-3.5 text-orange-600 mt-0.5 flex-shrink-0" />
                                                            <div className="flex-1">
                                                                <span className="text-xs font-semibold text-orange-700">KOT Comment:</span>
                                                                <p className="text-xs text-orange-800 mt-0.5 whitespace-pre-wrap">{kot.notes}</p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* KOT Items */}
                                                <div className="p-3">
                                                    <div className="space-y-1">
                                                        {kot.items.filter(item => {
                                                            const itemInOrder = allOrderItems.find(oi => oi.id === item.order_item_id);
                                                            return !itemInOrder?.is_cancelled && (item.quantity > 0);
                                                        }).map((item, idx) => {
                                                            const key = item.order_item_id || `${item.item_id}-${item.variant_name || 'default'}`;
                                                            const isEditing = editingKotId === kot.id;
                                                            return (
                                                                <div key={idx} className="flex justify-between items-center text-sm py-1">
                                                                    <span>
                                                                        {item.item_name}
                                                                        {item.variant_name && (
                                                                            <span className="text-slate-400"> ({item.variant_name})</span>
                                                                        )}
                                                                        {allOrderItems.find(oi => oi.id === item.order_item_id)?.is_cancelled && (
                                                                            <Badge variant="destructive" className="ml-2 text-[8px] h-3.5 px-1 py-0 uppercase">
                                                                                Cancelled
                                                                            </Badge>
                                                                        )}
                                                                        {item.instructions && (
                                                                            <span className="text-orange-500 text-xs ml-2">
                                                                                [{item.instructions}]
                                                                            </span>
                                                                        )}
                                                                    </span>
                                                                    {isEditing ? (
                                                                        <div className="flex items-center gap-2">
                                                                            <Input
                                                                                type="number"
                                                                                step="0.01"
                                                                                className="h-7 w-16"
                                                                                value={key in editingItems ? editingItems[key] : item.quantity}
                                                                                onChange={(e) => {
                                                                                    const val = e.target.value;
                                                                                    // Allow empty string temporarily, but convert to 0 when processing
                                                                                    const numVal = val === '' ? 0 : Number(val);
                                                                                    updateItemQty(key, numVal);
                                                                                }}
                                                                            />
                                                                        </div>
                                                                    ) : (
                                                                        <Badge variant="secondary">x{item.quantity}</Badge>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                        {editingKotId === kot.id && newItems.map((ni, idx) => (
                                                            <div key={`new-${idx}`} className="flex justify-between items-center text-sm py-1">
                                                                <span>
                                                                    {ni.item_name}
                                                                    {ni.variant_name && <span className="text-slate-400"> ({ni.variant_name})</span>}
                                                                    <Badge className="ml-2" variant="outline">NEW</Badge>
                                                                </span>
                                                                <Badge variant="secondary">x{ni.quantity}</Badge>
                                                            </div>
                                                        ))}
                                                    </div>

                                                    {/* KOT Actions */}
                                                    <div className="flex gap-2 mt-3 pt-3 border-t">
                                                        {editingKotId === kot.id ? (
                                                            <>
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => { setEditingKotId(null); setEditingItems({}); }}
                                                                    className="flex-1"
                                                                    disabled={savingEdit}
                                                                >
                                                                    Cancel
                                                                </Button>
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => {
                                                                        
                                                                        
                                                                        saveKotEdit(false, false);
                                                                    }}
                                                                    className="flex-1"
                                                                    disabled={savingEdit}
                                                                >
                                                                    {savingEdit ? (
                                                                        <>
                                                                            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                                                            Saving...
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Edit3 className="w-3 h-3 mr-1" />
                                                                            Save
                                                                        </>
                                                                    )}
                                                                </Button>
                                                                <Button
                                                                    size="sm"
                                                                    onClick={() => {
                                                                        
                                                                        
                                                                        saveKotEdit(false, true);
                                                                    }}
                                                                    className="flex-1"
                                                                    disabled={savingEdit}
                                                                >
                                                                    {savingEdit ? (
                                                                        <>
                                                                            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                                                            Saving...
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Printer className="w-3 h-3 mr-1" />
                                                                            KOT & Print
                                                                        </>
                                                                    )}
                                                                </Button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => startEditKot(kot)}
                                                                    disabled={kot.status === 'SERVED' || kot.status === 'CANCELLED'}
                                                                    className="flex-1"
                                                                >
                                                                    <Edit3 className="w-3 h-3 mr-1" />
                                                                    Edit
                                                                </Button>
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => handleDeleteKOT(kot)}
                                                                    disabled={kot.status === 'SERVED' || deletingKotId === kot.id}
                                                                    className="flex-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                                                                >
                                                                    {deletingKotId === kot.id ? (
                                                                        <>
                                                                            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                                                            Deleting...
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Trash2 className="w-3 h-3 mr-1" />
                                                                            Delete
                                                                        </>
                                                                    )}
                                                                </Button>
                                                            </>
                                                        )}
                                                        {onReprintKOT && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => onReprintKOT(kot.id)}
                                                                className="flex-1"
                                                            >
                                                                <Printer className="w-3 h-3 mr-1" />
                                                                Reprint
                                                            </Button>
                                                        )}
                                                    </div>
                                                    {editingKotId === kot.id && menuItems && menuItems.length > 0 && (
                                                        <div className="mt-4 pt-3 border-t space-y-2">
                                                            <div className="text-xs font-semibold text-slate-600">Add New Item to this KOT</div>
                                                            <div className="flex items-center gap-2">
                                                                <Select
                                                                    onValueChange={(val) => {
                                                                        const mi = menuItems.find(m => m.id === val);
                                                                        setNewItemSelection(prev => ({ ...prev, item: mi, variantName: undefined }));
                                                                    }}
                                                                >
                                                                    <SelectTrigger className="h-8 w-56">
                                                                        <SelectValue placeholder="Select item" />
                                                                    </SelectTrigger>
                                                                    <SelectContent>
                                                                        {menuItems.map(mi => (
                                                                            <SelectItem key={mi.id} value={mi.id}>{mi.name}</SelectItem>
                                                                        ))}
                                                                    </SelectContent>
                                                                </Select>
                                                                {newItemSelection.item?.variants?.length ? (
                                                                    <Select
                                                                        onValueChange={(val) => setNewItemSelection(prev => ({ ...prev, variantName: val }))}
                                                                    >
                                                                        <SelectTrigger className="h-8 w-44">
                                                                            <SelectValue placeholder="Variant" />
                                                                        </SelectTrigger>
                                                                        <SelectContent>
                                                                            {newItemSelection.item.variants.map((v: any) => (
                                                                                <SelectItem key={v.id} value={v.name}>{v.name}</SelectItem>
                                                                            ))}
                                                                        </SelectContent>
                                                                    </Select>
                                                                ) : null}
                                                                <Input
                                                                    type="number"
                                                                    step="0.01"
                                                                    className="h-8 w-20"
                                                                    value={newItemSelection.quantity}
                                                                    onChange={(e) => {
                                                                        const val = parseFloat(e.target.value);
                                                                        setNewItemSelection(prev => ({ ...prev, quantity: isNaN(val) ? 0 : Math.max(0, val) }));
                                                                    }}
                                                                />
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    onClick={() => {
                                                                        if (!newItemSelection.item) return;
                                                                        setNewItems(prev => ([
                                                                            ...prev,
                                                                            {
                                                                                item_id: newItemSelection.item!.id,
                                                                                item_name: newItemSelection.item!.name,
                                                                                variant_name: newItemSelection.variantName,
                                                                                quantity: newItemSelection.quantity
                                                                            }
                                                                        ]));
                                                                        setNewItemSelection({ quantity: 1 });
                                                                    }}
                                                                >
                                                                    Add
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </CardContent>
                                        </Card>
                                    ))
                                )}
                            </div>
                        </ScrollArea>
                    )}

                    <div className="flex justify-end pt-4 border-t">
                        <Button variant="outline" onClick={onClose}>
                            Close
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Password Verification Modal - Outside main dialog for proper z-index */}
            <PasswordVerifyModal
                isOpen={showPasswordModal}
                onClose={() => {
                    setShowPasswordModal(false);
                    setPendingSave(false);
                    setPendingPrintIntent(false);
                }}
                onSuccess={handlePasswordVerified}
                title="Authorization Required"
                description="Enter manager PIN to reduce quantity or delete items from KOT."
            />
        </>
    );
}

export default ViewKOTModal;


