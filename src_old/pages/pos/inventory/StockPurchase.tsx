import React, { useState, useEffect, useCallback } from "react";
import {
    Plus,
    Trash2,
    ShoppingCart,
    Loader2,
    Calendar,
    ChevronLeft,
    Eye,
    Edit,
    Search,
    Filter,
    FileText,
    TrendingUp,
    Clock,
    User,
    Sparkles,
    ArrowRight,
    Upload,
    ImageIcon,
    ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Badge } from "@/components/ui/badge";
import {
    Pagination,
    PaginationContent,
    PaginationItem,
    PaginationLink,
    PaginationNext,
    PaginationPrevious,
} from "@/components/ui/pagination";
import { useToast } from "@/hooks/use-toast";
import {
    getSuppliers,
    getRawMaterials,
    createPurchase,
    getPurchases,
    getPurchaseById,
    updatePurchase,
    deletePurchase,
    InventorySupplier,
    InventoryRawMaterial,
    InventoryPurchase,
} from "@/services/inventoryApi";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

interface PurchaseItemRow {
    id: string;
    raw_material_id: string;
    quantity: number;
    rate: number;
    batch_number: string;
    cgst_pct: number;
    sgst_pct: number;
    igst_pct: number;
}

const roundCurrency = (value: number) =>
    Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const formatMoney = (value: number) =>
    Number(value || 0).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

const computePurchaseDisplaySummary = (purchase: any) => {
    const items = purchase?.items || [];
    const subtotal = roundCurrency(
        items.reduce((sum: number, item: any) => sum + Number(item.amount || 0), 0)
    );
    const discountValue = Number(purchase?.discount_value || 0);
    const discountType = purchase?.discount_type;
    const discountBeforeTax = purchase?.discount_before_tax !== false;

    let discountAmount = 0;
    if (discountValue > 0) {
        if (discountType === "PERCENTAGE") {
            if (discountBeforeTax) {
                discountAmount = roundCurrency((subtotal * discountValue) / 100);
            } else {
                const taxOnFull = items.reduce((sum: number, item: any) => {
                    const amount = Number(item.amount || 0);
                    const igst = Number(item.igst_pct || 0);
                    const totalTaxPct =
                        igst > 0
                            ? igst
                            : Number(item.cgst_pct || 0) + Number(item.sgst_pct || 0);
                    return sum + (amount * totalTaxPct) / 100;
                }, 0);
                discountAmount = roundCurrency(((subtotal + taxOnFull) * discountValue) / 100);
            }
        } else {
            discountAmount = roundCurrency(discountValue);
        }
    }

    const lineCalcs = items.map((item: any) => {
        const amount = roundCurrency(Number(item.amount || 0));
        const lineDiscount =
            discountBeforeTax && subtotal > 0 && discountAmount > 0
                ? roundCurrency((discountAmount * amount) / subtotal)
                : 0;
        const taxable = roundCurrency(amount - lineDiscount);
        const igst = Number(item.igst_pct || 0);
        const totalTaxPct =
            igst > 0 ? igst : Number(item.cgst_pct || 0) + Number(item.sgst_pct || 0);
        const lineTax = roundCurrency(((discountBeforeTax ? taxable : amount) * totalTaxPct) / 100);

        return {
            itemId: item.id,
            amount,
            lineDiscount,
            taxable,
            lineTax,
            lineTotal: roundCurrency((discountBeforeTax ? taxable : amount) + lineTax),
        };
    });

    const totalLineTax = roundCurrency(
        lineCalcs.reduce((sum: number, calc: any) => sum + calc.lineTax, 0)
    );
    const otherChargesAmount = Number(purchase?.other_charges_amount || 0);
    const otherChargesTaxPct =
        Number(purchase?.other_charges_igst_pct || 0) > 0
            ? Number(purchase?.other_charges_igst_pct || 0)
            : Number(purchase?.other_charges_cgst_pct || 0) + Number(purchase?.other_charges_sgst_pct || 0);
    const otherChargesGst = roundCurrency((otherChargesAmount * otherChargesTaxPct) / 100);
    const otherChargesTotal = roundCurrency(otherChargesAmount + otherChargesGst);
    const baseBeforeTcsTds = roundCurrency((subtotal - discountAmount) + totalLineTax + otherChargesTotal);
    const tcsAmount = roundCurrency((baseBeforeTcsTds * Number(purchase?.tcs_pct || 0)) / 100);
    const tdsAmount = roundCurrency((baseBeforeTcsTds * Number(purchase?.tds_pct || 0)) / 100);

    return {
        subtotal,
        discountAmount,
        discountBeforeTax,
        lineCalcs,
        totalLineTax,
        otherChargesTotal,
        subtotalAfterDiscount: roundCurrency(subtotal - discountAmount),
        subtotalPlusTax: roundCurrency(subtotal + totalLineTax),
        tcsAmount,
        tdsAmount,
        grandTotal: roundCurrency(Number(purchase?.total_amount || 0)),
    };
};

const StockPurchaseContent = () => {
    const [suppliers, setSuppliers] = useState<InventorySupplier[]>([]);
    const [rawMaterials, setRawMaterials] = useState<InventoryRawMaterial[]>([]);
    const [purchases, setPurchases] = useState<InventoryPurchase[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [mode, setMode] = useState<"list" | "form">("list");
    const [formData, setFormData] = useState({
        supplier_id: "",
        purchase_date: new Date().toISOString().split("T")[0],
        items: [] as PurchaseItemRow[],
        notes: "",
        bill_url: "" as string,
        discountType: "AMOUNT" as "AMOUNT" | "PERCENTAGE",
        discountValue: 0,
        discountBeforeTax: true,
        otherChargesAmount: 0,
        otherChargesCgstPct: 0,
        otherChargesSgstPct: 0,
        otherChargesIgstPct: 0,
        tcsPct: 0,
        tdsPct: 0,
    });
    const [discountModalOpen, setDiscountModalOpen] = useState(false);
    const [otherChargesModalOpen, setOtherChargesModalOpen] = useState(false);
    const [taxDetailsModalOpen, setTaxDetailsModalOpen] = useState(false);
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [viewDialogOpen, setViewDialogOpen] = useState(false);
    const [viewPurchase, setViewPurchase] = useState<InventoryPurchase | null>(null);
    const [viewLoading, setViewLoading] = useState(false);
    const [editingPurchase, setEditingPurchase] = useState<InventoryPurchase | null>(null);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [filterSupplierId, setFilterSupplierId] = useState<string>("all");
    const [invoiceSearch, setInvoiceSearch] = useState("");

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const fetchData = useCallback(
        async (restId: string) => {
            try {
                setLoading(true);
                const [supRes, matRes, purRes] = await Promise.all([
                    getSuppliers(restId),
                    getRawMaterials(restId),
                    getPurchases(restId, { limit: 200 }),
                ]);
                if (supRes.success && supRes.data) setSuppliers(supRes.data);
                if (matRes.success && matRes.data) setRawMaterials(matRes.data);
                if (purRes.success && purRes.data) setPurchases(purRes.data);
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

    const addRow = () => {
        setFormData((p) => ({
            ...p,
            items: [
                ...p.items,
                {
                    id: crypto.randomUUID(),
                    raw_material_id: "",
                    quantity: 0,
                    rate: 0,
                    batch_number: "",
                    cgst_pct: 0,
                    sgst_pct: 0,
                    igst_pct: 0,
                },
            ],
        }));
    };

    const removeRow = (id: string) => {
        setFormData((p) => ({ ...p, items: p.items.filter((i) => i.id !== id) }));
    };

    const updateRow = (id: string, field: keyof PurchaseItemRow, value: string | number) => {
        setFormData((p) => ({
            ...p,
            items: p.items.map((i) =>
                i.id === id ? { ...i, [field]: value } : i
            ),
        }));
    };

    const getAmount = (qty: number, rate: number) => qty * rate;

    // Grand total: when discount is "before tax", tax is applied on (subtotal - discount); when "after tax", discount is subtracted after adding tax.
    const subtotal = formData.items.reduce((s, i) => s + getAmount(i.quantity, i.rate), 0);
    const lineAmounts = formData.items.map((i) => getAmount(i.quantity, i.rate));
    const discountAmount =
        formData.discountType === "AMOUNT"
            ? formData.discountValue
            : formData.discountBeforeTax
                ? (subtotal * formData.discountValue) / 100
                : (() => {
                      const taxOnFull = formData.items.reduce((s, i, idx) => {
                          const amt = lineAmounts[idx];
                          const igst = Number(i.igst_pct) || 0;
                          if (igst > 0) return s + (amt * igst) / 100;
                          return s + (amt * ((Number(i.cgst_pct) || 0) + (Number(i.sgst_pct) || 0))) / 100;
                      }, 0);
                      return ((subtotal + taxOnFull) * formData.discountValue) / 100;
                  })();
    const totalLineTax = formData.items.reduce((s, i, idx) => {
        const amt = lineAmounts[idx];
        let taxable = amt;
        if (formData.discountBeforeTax && discountAmount > 0 && subtotal > 0) {
            taxable = amt - (discountAmount * amt) / subtotal;
        }
        const igst = Number(i.igst_pct) || 0;
        if (igst > 0) return s + (taxable * igst) / 100;
        const cgst = Number(i.cgst_pct) || 0;
        const sgst = Number(i.sgst_pct) || 0;
        return s + (taxable * (cgst + sgst)) / 100;
    }, 0);
    const ocAmount = formData.otherChargesAmount || 0;
    const ocCgst = formData.otherChargesCgstPct || 0;
    const ocSgst = formData.otherChargesSgstPct || 0;
    const ocIgst = formData.otherChargesIgstPct || 0;
    const otherChargesGst = ocIgst > 0 ? (ocAmount * ocIgst) / 100 : (ocAmount * (ocCgst + ocSgst)) / 100;
    const otherChargesTotal = ocAmount + otherChargesGst;
    const afterDiscountAndCharges = subtotal - discountAmount + totalLineTax + otherChargesTotal;
    const tcsAmount = (afterDiscountAndCharges * (formData.tcsPct || 0)) / 100;
    const tdsAmount = (afterDiscountAndCharges * (formData.tdsPct || 0)) / 100;
    const grandTotal = Math.round((afterDiscountAndCharges + tcsAmount - tdsAmount) * 100) / 100;

    // Per-row calculation details for display
    const getLineCalc = (row: PurchaseItemRow, idx: number) => {
        const amt = lineAmounts[idx] ?? 0;
        const lineDiscountShare = subtotal > 0 && discountAmount > 0 ? (discountAmount * amt) / subtotal : 0;
        const taxable = formData.discountBeforeTax ? amt - lineDiscountShare : amt;
        const igst = Number(row.igst_pct) || 0;
        const lineTax = igst > 0 ? (taxable * igst) / 100 : (taxable * ((Number(row.cgst_pct) || 0) + (Number(row.sgst_pct) || 0))) / 100;
        const lineTotal = taxable + lineTax;
        return { amt, lineDiscountShare, taxable, lineTax, lineTotal };
    };

    const discountMessage =
        discountAmount > 0
            ? formData.discountType === "AMOUNT"
                ? `Fixed discount of ₹ ${discountAmount.toFixed(2)} (${formData.discountBeforeTax ? "before tax" : "after tax"})`
                : `${formData.discountValue}% discount = ₹ ${discountAmount.toFixed(2)} (${formData.discountBeforeTax ? "before tax — applied to subtotal, then GST on reduced amount" : "after tax — applied to subtotal + GST"})`
            : null;

    const handleSave = async () => {
        if (!formData.supplier_id) {
            toast({ title: "Error", description: "Select supplier", variant: "destructive" });
            return;
        }
        if (!formData.purchase_date) {
            toast({ title: "Error", description: "Select date", variant: "destructive" });
            return;
        }
        const validItems = formData.items.filter(
            (i) => i.raw_material_id && i.quantity > 0 && i.rate >= 0
        );
        if (!editingPurchase && validItems.length === 0) {
            toast({
                title: "Error",
                description: "Add at least one item with quantity and rate",
                variant: "destructive",
            });
            return;
        }
        if (!restaurantId) return;
        setSaving(true);
        try {
            const payload = {
                supplier_id: formData.supplier_id,
                purchase_date: formData.purchase_date,
                items: validItems.map((i) => ({
                    raw_material_id: i.raw_material_id,
                    quantity: i.quantity,
                    rate: i.rate,
                    batch_number: i.batch_number || undefined,
                    cgst_pct: i.cgst_pct,
                    sgst_pct: i.sgst_pct,
                    igst_pct: i.igst_pct,
                })),
                notes: formData.notes.trim() || undefined,
                bill_url: formData.bill_url || null,
                discount_type: formData.discountValue > 0 ? formData.discountType : undefined,
                discount_value: formData.discountValue > 0 ? formData.discountValue : undefined,
                discount_before_tax: formData.discountBeforeTax,
                other_charges_amount: formData.otherChargesAmount || undefined,
                other_charges_cgst_pct: formData.otherChargesCgstPct || undefined,
                other_charges_sgst_pct: formData.otherChargesSgstPct || undefined,
                other_charges_igst_pct: formData.otherChargesIgstPct || undefined,
                tcs_pct: formData.tcsPct || undefined,
                tds_pct: formData.tdsPct || undefined,
            };
            if (editingPurchase) {
                const response = await updatePurchase(editingPurchase.id, payload, restaurantId);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Purchase updated" });
            } else {
                const response = await createPurchase(payload, restaurantId);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Purchase created" });
            }
            fetchData(restaurantId);
            setMode("list");
            setEditingPurchase(null);
            setFormData({
                supplier_id: "",
                purchase_date: new Date().toISOString().split("T")[0],
                items: [],
                notes: "",
                bill_url: "",
                discountType: "AMOUNT",
                discountValue: 0,
                discountBeforeTax: true,
                otherChargesAmount: 0,
                otherChargesCgstPct: 0,
                otherChargesSgstPct: 0,
                otherChargesIgstPct: 0,
                tcsPct: 0,
                tdsPct: 0,
            });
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

    const getMaterialName = (id: string) =>
        rawMaterials.find((m) => m.id === id)?.name || "—";
    const getUnitName = (rawMaterialId: string) =>
        rawMaterials.find((m) => m.id === rawMaterialId)?.inventory_units?.name || "—";
    const getSupplierName = (id: string) =>
        suppliers.find((s) => s.id === id)?.name || "—";

    const openViewPurchase = async (purchaseId: string) => {
        if (!restaurantId) return;
        setViewLoading(true);
        try {
            const res = await getPurchaseById(purchaseId, restaurantId);
            if (!res.success || !res.data) {
                throw new Error(res.error || "Failed to load purchase details");
            }
            setViewPurchase(res.data);
            setViewDialogOpen(true);
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.message || "Failed to load purchase details",
                variant: "destructive",
            });
        } finally {
            setViewLoading(false);
        }
    };

    const openEditPurchase = async (purchaseId: string) => {
        if (!restaurantId) return;
        setViewLoading(true);
        try {
            const res = await getPurchaseById(purchaseId, restaurantId);
            if (!res.success || !res.data) {
                throw new Error(res.error || "Failed to load purchase details");
            }
            const p = res.data;
            setEditingPurchase(p);
            setFormData({
                supplier_id: p.supplier_id,
                purchase_date: p.purchase_date,
                notes: p.notes || "",
                bill_url: p.bill_url || "",
                discountType: (p.discount_type === "PERCENTAGE" ? "PERCENTAGE" : "AMOUNT") as "AMOUNT" | "PERCENTAGE",
                discountValue: Number(p.discount_value) || 0,
                discountBeforeTax: p.discount_before_tax !== false,
                otherChargesAmount: Number(p.other_charges_amount) || 0,
                otherChargesCgstPct: Number(p.other_charges_cgst_pct) || 0,
                otherChargesSgstPct: Number(p.other_charges_sgst_pct) || 0,
                otherChargesIgstPct: Number(p.other_charges_igst_pct) || 0,
                tcsPct: Number(p.tcs_pct) || 0,
                tdsPct: Number(p.tds_pct) || 0,
                items: (p.items || []).map((it: any) => ({
                    id: it.id,
                    raw_material_id: it.raw_material_id,
                    quantity: it.quantity,
                    rate: it.rate,
                    batch_number: it.batch_number || "",
                    cgst_pct: Number(it.cgst_pct) || 0,
                    sgst_pct: Number(it.sgst_pct) || 0,
                    igst_pct: Number(it.igst_pct) || 0,
                })),
            });
            setMode("form");
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.message || "Failed to open purchase for edit",
                variant: "destructive",
            });
        } finally {
            setViewLoading(false);
        }
    };

    const handleDeletePurchase = async (purchaseId: string) => {
        if (!restaurantId) return;
        if (!confirm("Are you sure you want to delete this purchase? Stock quantities from this purchase will be reversed.")) return;
        try {
            const res = await deletePurchase(purchaseId, restaurantId);
            if (!res.success) throw new Error(res.error || "Failed to delete purchase");
            toast({ title: "Success", description: "Purchase deleted and stock reversed" });
            fetchData(restaurantId);
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.message || "Failed to delete purchase",
                variant: "destructive",
            });
        }
    };

    if (loading && mode === "list") {
        return (
            <div className="flex items-center justify-center h-[80vh]">
                <Loader2 className="w-12 h-12 animate-spin text-red-500" />
            </div>
        );
    }

    if (mode === "form") {
        return (
            <div className="relative p-6 mx-auto space-y-8 min-h-[90vh]">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" onClick={() => setMode("list")}>
                        <ChevronLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1
                            className="text-3xl font-bold text-slate-900"
                            style={{ fontFamily: "'Cormorant Garamond', serif" }}
                        >
                            {editingPurchase ? "Edit Stock" : "New Stock"}{" "}
                            <span className="text-red-600">Purchase</span>
                        </h1>
                        <p className="text-slate-500">
                            {editingPurchase
                                ? "Update supplier, date or notes for this purchase"
                                : "Create purchase order and add to stock"}
                        </p>
                    </div>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Purchase Details</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <Label>Supplier *</Label>
                                <SearchableSelect
                                    value={formData.supplier_id}
                                    onValueChange={(v) =>
                                        setFormData((p) => ({ ...p, supplier_id: v }))
                                    }
                                    options={suppliers.map((s) => ({
                                        value: s.id,
                                        label: s.name,
                                        keywords: `${s.name} ${s.code || ""} ${s.gstin || ""}`,
                                    }))}
                                    placeholder="Select supplier"
                                    searchPlaceholder="Search suppliers..."
                                    emptyMessage="No supplier found."
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select supplier" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {suppliers.map((s) => (
                                            <SelectItem key={s.id} value={s.id}>
                                                {s.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </SearchableSelect>
                            </div>
                            <div>
                                <Label>Date *</Label>
                                <Input
                                    type="date"
                                    value={formData.purchase_date}
                                    onChange={(e) =>
                                        setFormData((p) => ({
                                            ...p,
                                            purchase_date: e.target.value,
                                        }))
                                    }
                                />
                            </div>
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

                        <div>
                            <Label className="flex items-center gap-2">
                                <ImageIcon className="w-4 h-4" />
                                Bill / Invoice
                            </Label>
                            <div className="flex flex-wrap items-center gap-3 mt-2">
                                <label className="cursor-pointer">
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            const reader = new FileReader();
                                            reader.onload = () => {
                                                const dataUrl = reader.result as string;
                                                setFormData((p) => ({ ...p, bill_url: dataUrl }));
                                                toast({ title: "Bill uploaded", description: "Image attached to this purchase." });
                                            };
                                            reader.readAsDataURL(file);
                                        }}
                                    />
                                    <Button type="button" variant="outline" size="sm" asChild>
                                        <span>
                                            <Upload className="w-4 h-4 mr-2" />
                                            {formData.bill_url ? "Replace bill" : "Upload bill"}
                                        </span>
                                    </Button>
                                </label>
                                {formData.bill_url && (
                                    <>
                                        <span className="text-sm text-green-600 font-medium">Bill attached</span>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setFormData((p) => ({ ...p, bill_url: "" }))}
                                            className="text-red-600 hover:text-red-700"
                                        >
                                            Remove
                                        </Button>
                                    </>
                                )}
                            </div>
                        </div>

                        <div className="flex justify-between items-center pt-4">
                            <Label>Items</Label>
                            <Button onClick={addRow} size="sm">
                                <Plus className="w-4 h-4 mr-2" />
                                Add Row
                            </Button>
                        </div>

                        {formData.items.length > 0 && (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Raw Material</TableHead>
                                        <TableHead>Qty</TableHead>
                                        <TableHead>Unit</TableHead>
                                        <TableHead>Rate</TableHead>
                                        <TableHead>Amount</TableHead>
                                        <TableHead>CGST %</TableHead>
                                        <TableHead>SGST %</TableHead>
                                        <TableHead>IGST %</TableHead>
                                        <TableHead className="text-right font-semibold">Line Total</TableHead>
                                        <TableHead>Batch</TableHead>
                                        <TableHead className="w-[50px]"></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {formData.items.map((row, idx) => {
                                        const calc = getLineCalc(row, idx);
                                        return (
                                        <React.Fragment key={row.id}>
                                        <TableRow>
                                            <TableCell>
                                                <SearchableSelect
                                                    value={row.raw_material_id}
                                                    onValueChange={(v) =>
                                                        updateRow(row.id, "raw_material_id", v)
                                                    }
                                                    options={rawMaterials.map((m) => ({
                                                        value: m.id,
                                                        label: `${m.name} (${m.inventory_units?.name || "-"})`,
                                                        keywords: `${m.name} ${m.code || ""} ${m.inventory_units?.name || ""}`,
                                                    }))}
                                                    placeholder="Select raw material"
                                                    searchPlaceholder="Search raw materials..."
                                                    emptyMessage="No raw material found."
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {rawMaterials.map((m) => (
                                                            <SelectItem key={m.id} value={m.id}>
                                                                {m.name} (
                                                                {m.inventory_units?.name || "—"})
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </SearchableSelect>
                                            </TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={0.01}
                                                    value={row.quantity || ""}
                                                    onChange={(e) =>
                                                        updateRow(
                                                            row.id,
                                                            "quantity",
                                                            Number(e.target.value) || 0
                                                        )
                                                    }
                                                />
                                            </TableCell>
                                            <TableCell className="text-muted-foreground text-sm">
                                                {row.raw_material_id ? getUnitName(row.raw_material_id) : "—"}
                                            </TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={0.01}
                                                    value={row.rate || ""}
                                                    onChange={(e) =>
                                                        updateRow(
                                                            row.id,
                                                            "rate",
                                                            Number(e.target.value) || 0
                                                        )
                                                    }
                                                />
                                            </TableCell>
                                            <TableCell>
                                                {getAmount(row.quantity, row.rate).toFixed(2)}
                                            </TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={0.01}
                                                    className="w-16"
                                                    value={row.cgst_pct ?? ""}
                                                    onChange={(e) =>
                                                        updateRow(row.id, "cgst_pct", Number(e.target.value) || 0)
                                                    }
                                                    placeholder="0"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={0.01}
                                                    className="w-16"
                                                    value={row.sgst_pct ?? ""}
                                                    onChange={(e) =>
                                                        updateRow(row.id, "sgst_pct", Number(e.target.value) || 0)
                                                    }
                                                    placeholder="0"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={0.01}
                                                    className="w-16"
                                                    value={row.igst_pct ?? ""}
                                                    onChange={(e) =>
                                                        updateRow(row.id, "igst_pct", Number(e.target.value) || 0)
                                                    }
                                                    placeholder="0"
                                                />
                                            </TableCell>
                                            <TableCell className="text-right font-semibold">
                                                ₹ {calc.lineTotal.toFixed(2)}
                                                {discountAmount > 0 && (
                                                    <div className="text-[10px] font-normal text-muted-foreground mt-0.5">
                                                        {formData.discountBeforeTax ? (
                                                            <>
                                                                Amt ₹ {calc.amt.toFixed(2)}
                                                                {calc.lineDiscountShare > 0 && ` − Disc ₹ ${calc.lineDiscountShare.toFixed(2)} = Taxable ₹ ${calc.taxable.toFixed(2)}`}
                                                                {calc.lineTax > 0 && ` + GST ₹ ${calc.lineTax.toFixed(2)}`}
                                                            </>
                                                        ) : (
                                                            <>
                                                                Amt ₹ {calc.amt.toFixed(2)}
                                                                {calc.lineTax > 0 && ` + GST ₹ ${calc.lineTax.toFixed(2)}`}
                                                                <span className="block text-slate-400">Discount applied at invoice level</span>
                                                            </>
                                                        )}
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <Input
                                                    value={row.batch_number}
                                                    onChange={(e) =>
                                                        updateRow(row.id, "batch_number", e.target.value)
                                                    }
                                                    placeholder="Optional"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeRow(row.id)}
                                                >
                                                    <Trash2 className="h-4 w-4 text-red-500" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                        </React.Fragment>
                                    );})}
                                </TableBody>
                            </Table>
                        )}

                        <div className="space-y-4 pt-4 border-t">
                            <div className="flex items-center justify-between gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setDiscountModalOpen(true)}
                                >
                                    + Total Discount
                                </Button>
                                {discountAmount > 0 && (
                                    <span className="text-red-600 font-medium">- ₹ {discountAmount.toFixed(2)}</span>
                                )}
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setOtherChargesModalOpen(true)}
                                >
                                    + Add Other Charges
                                </Button>
                                {otherChargesTotal > 0 && (
                                    <span className="text-muted-foreground">₹ {otherChargesTotal.toFixed(2)}</span>
                                )}
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setTaxDetailsModalOpen(true)}
                                >
                                    + Other Taxes
                                </Button>
                                {(formData.tcsPct > 0 || formData.tdsPct > 0) && (
                                    <span className="text-muted-foreground text-xs">
                                        TCS: ₹ {tcsAmount.toFixed(2)} | TDS: -₹ {tdsAmount.toFixed(2)}
                                    </span>
                                )}
                            </div>

                            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2">
                                <div className="text-sm font-semibold text-slate-700 mb-2">Calculation Summary</div>
                                <div className="flex justify-between text-sm">
                                    <span>Subtotal (sum of all line amounts)</span>
                                    <span>₹ {subtotal.toFixed(2)}</span>
                                </div>
                                {discountAmount > 0 && formData.discountBeforeTax && (
                                    <>
                                        <div className="flex justify-between text-sm">
                                            <span className="text-red-600">Discount {discountMessage && `— ${discountMessage}`}</span>
                                            <span className="text-red-600 font-medium">− ₹ {discountAmount.toFixed(2)}</span>
                                        </div>
                                        <div className="flex justify-between text-sm">
                                            <span>Amount after discount (taxable base)</span>
                                            <span>₹ {(subtotal - discountAmount).toFixed(2)}</span>
                                        </div>
                                    </>
                                )}
                                <div className="flex justify-between text-sm">
                                    <span>Total GST (on {formData.discountBeforeTax && discountAmount > 0 ? "discounted amount" : "subtotal"})</span>
                                    <span>₹ {totalLineTax.toFixed(2)}</span>
                                </div>
                                {discountAmount > 0 && !formData.discountBeforeTax && (
                                    <>
                                        <div className="flex justify-between text-sm">
                                            <span>Subtotal + GST</span>
                                            <span>₹ {(subtotal + totalLineTax).toFixed(2)}</span>
                                        </div>
                                        <div className="flex justify-between text-sm">
                                            <span className="text-red-600">Less: Discount {discountMessage && `— ${discountMessage}`}</span>
                                            <span className="text-red-600 font-medium">− ₹ {discountAmount.toFixed(2)}</span>
                                        </div>
                                    </>
                                )}
                                {otherChargesTotal > 0 && (
                                    <div className="flex justify-between text-sm">
                                        <span>Other charges (incl. GST)</span>
                                        <span>₹ {otherChargesTotal.toFixed(2)}</span>
                                    </div>
                                )}
                                {formData.tcsPct > 0 && (
                                    <div className="flex justify-between text-sm">
                                        <span>TCS ({formData.tcsPct}%)</span>
                                        <span>₹ {tcsAmount.toFixed(2)}</span>
                                    </div>
                                )}
                                {formData.tdsPct > 0 && (
                                    <div className="flex justify-between text-sm">
                                        <span>TDS ({formData.tdsPct}%)</span>
                                        <span className="text-red-600">− ₹ {tdsAmount.toFixed(2)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between font-semibold text-base pt-2 border-t border-slate-200">
                                    <span>Grand Total</span>
                                    <span>₹ {grandTotal.toFixed(2)}</span>
                                </div>
                            </div>
                        </div>

                        {/* Discount Details Modal */}
                        <Dialog open={discountModalOpen} onOpenChange={setDiscountModalOpen}>
                            <DialogContent className="max-w-md">
                                <DialogHeader>
                                    <DialogTitle>Discount Details</DialogTitle>
                                </DialogHeader>
                                <div className="space-y-4">
                                    <div>
                                        <Label className="text-sm font-medium">Discount Type</Label>
                                        <div className="flex gap-4 mt-2">
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="radio"
                                                    name="discountType"
                                                    checked={formData.discountType === "AMOUNT"}
                                                    onChange={() => setFormData((p) => ({ ...p, discountType: "AMOUNT" }))}
                                                />
                                                Amount (₹)
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="radio"
                                                    name="discountType"
                                                    checked={formData.discountType === "PERCENTAGE"}
                                                    onChange={() => setFormData((p) => ({ ...p, discountType: "PERCENTAGE" }))}
                                                />
                                                Percentage (%)
                                            </label>
                                        </div>
                                    </div>
                                    <div>
                                        <Label>
                                            Total Discount {formData.discountType === "AMOUNT" ? "Included in Invoice (₹)" : "Included in Invoice (%)"}
                                        </Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={formData.discountType === "AMOUNT" ? 0.01 : 0.1}
                                            value={formData.discountValue || ""}
                                            onChange={(e) =>
                                                setFormData((p) => ({ ...p, discountValue: Number(e.target.value) || 0 }))
                                            }
                                            placeholder="0"
                                            className="mt-1"
                                        />
                                        <p className="text-xs text-muted-foreground mt-1">
                                            Total amount of discount applicable: ₹ {discountAmount.toFixed(2)}
                                        </p>
                                    </div>
                                    <div>
                                        <Label className="text-sm font-medium">Determine when tax is applicable</Label>
                                        <div className="flex gap-4 mt-2">
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="radio"
                                                    name="discountBeforeTax"
                                                    checked={formData.discountBeforeTax}
                                                    onChange={() => setFormData((p) => ({ ...p, discountBeforeTax: true }))}
                                                />
                                                Before tax
                                                </label>
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="radio"
                                                    name="discountBeforeTax"
                                                    checked={!formData.discountBeforeTax}
                                                    onChange={() => setFormData((p) => ({ ...p, discountBeforeTax: false }))}
                                                />
                                                After tax
                                            </label>
                                        </div>
                                        <p className="text-xs text-muted-foreground mt-1">
                                            Discounts apply before tax by default; select after tax if applying after tax.
                                        </p>
                                    </div>
                                </div>
                                <div className="flex justify-end gap-2 pt-2">
                                    <Button variant="outline" onClick={() => setDiscountModalOpen(false)}>Cancel</Button>
                                    <Button className="bg-red-600 hover:bg-red-700" onClick={() => setDiscountModalOpen(false)}>Save</Button>
                                </div>
                            </DialogContent>
                        </Dialog>

                        {/* Other Charge Details Modal */}
                        <Dialog open={otherChargesModalOpen} onOpenChange={setOtherChargesModalOpen}>
                            <DialogContent className="max-w-md">
                                <DialogHeader>
                                    <DialogTitle>Other Charge Details</DialogTitle>
                                </DialogHeader>
                                <div className="space-y-4">
                                    <div>
                                        <Label>Delivery Charge Included in Invoice (₹)</Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={0.01}
                                            value={formData.otherChargesAmount || ""}
                                            onChange={(e) =>
                                                setFormData((p) => ({ ...p, otherChargesAmount: Number(e.target.value) || 0 }))
                                            }
                                            placeholder="0"
                                            className="mt-1"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <Label>CGST %</Label>
                                            <Input
                                                type="number"
                                                min={0}
                                                step={0.01}
                                                value={formData.otherChargesCgstPct ?? ""}
                                                onChange={(e) =>
                                                    setFormData((p) => ({ ...p, otherChargesCgstPct: Number(e.target.value) || 0 }))
                                                }
                                                placeholder="0"
                                                className="mt-1"
                                            />
                                        </div>
                                        <div>
                                            <Label>SGST %</Label>
                                            <Input
                                                type="number"
                                                min={0}
                                                step={0.01}
                                                value={formData.otherChargesSgstPct ?? ""}
                                                onChange={(e) =>
                                                    setFormData((p) => ({ ...p, otherChargesSgstPct: Number(e.target.value) || 0 }))
                                                }
                                                placeholder="0"
                                                className="mt-1"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <Label>IGST % (inter-state)</Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={0.01}
                                            value={formData.otherChargesIgstPct ?? ""}
                                            onChange={(e) =>
                                                setFormData((p) => ({ ...p, otherChargesIgstPct: Number(e.target.value) || 0 }))
                                            }
                                            placeholder="0"
                                            className="mt-1"
                                        />
                                    </div>
                                </div>
                                <div className="flex justify-end gap-2 pt-2">
                                    <Button variant="outline" onClick={() => setOtherChargesModalOpen(false)}>Cancel</Button>
                                    <Button className="bg-red-600 hover:bg-red-700" onClick={() => setOtherChargesModalOpen(false)}>Save</Button>
                                </div>
                            </DialogContent>
                        </Dialog>

                        {/* Tax Details Modal (TCS / TDS) */}
                        <Dialog open={taxDetailsModalOpen} onOpenChange={setTaxDetailsModalOpen}>
                            <DialogContent className="max-w-md">
                                <DialogHeader>
                                    <DialogTitle>Tax Details</DialogTitle>
                                </DialogHeader>
                                <div className="space-y-4">
                                    <div>
                                        <Label>Tax collected at source (TCS) — Percentage Wise</Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={0.01}
                                            value={formData.tcsPct ?? ""}
                                            onChange={(e) =>
                                                setFormData((p) => ({ ...p, tcsPct: Number(e.target.value) || 0 }))
                                            }
                                            placeholder="0"
                                            className="mt-1"
                                        />
                                        <p className="text-xs text-muted-foreground mt-1">
                                            Total TCS applicable: ₹ {tcsAmount.toFixed(2)}
                                        </p>
                                    </div>
                                    <div>
                                        <Label>Tax deducted at source (TDS) — Percentage Wise</Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={0.01}
                                            value={formData.tdsPct ?? ""}
                                            onChange={(e) =>
                                                setFormData((p) => ({ ...p, tdsPct: Number(e.target.value) || 0 }))
                                            }
                                            placeholder="0"
                                            className="mt-1"
                                        />
                                        <p className="text-xs text-muted-foreground mt-1">
                                            Total TDS deducted: ₹ {tdsAmount.toFixed(2)}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex justify-end gap-2 pt-2">
                                    <Button variant="outline" onClick={() => setTaxDetailsModalOpen(false)}>Cancel</Button>
                                    <Button className="bg-red-600 hover:bg-red-700" onClick={() => setTaxDetailsModalOpen(false)}>Save</Button>
                                </div>
                            </DialogContent>
                        </Dialog>

                        <div className="flex gap-2 pt-4">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setMode("list");
                                    setEditingPurchase(null);
                                }}
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handleSave}
                                disabled={saving || formData.items.length === 0}
                                className="bg-red-600 hover:bg-red-700"
                            >
                                {saving ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <>
                                        <ShoppingCart className="w-4 h-4 mr-2" />
                                        {editingPurchase ? "Update Purchase" : "Save Purchase"}
                                    </>
                                )}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        );
    }

    const totalPurchaseAmount = purchases.reduce(
        (sum, p) => sum + Number(p.total_amount || 0),
        0
    );
    const totalOrders = purchases.length;
    const lastPurchaseDate = purchases[0]?.purchase_date || "—";

    const handleSearch = async () => {
        if (!restaurantId) return;
        try {
            setLoading(true);
            const params: {
                from_date?: string;
                to_date?: string;
                supplier_id?: string;
                limit?: number;
            } = { limit: 200 };
            if (startDate) params.from_date = startDate;
            if (endDate) params.to_date = endDate;
            if (filterSupplierId !== "all") params.supplier_id = filterSupplierId;

            const res = await getPurchases(restaurantId, params);
            if (!res.success || !res.data) {
                throw new Error(res.error || "Failed to fetch purchases");
            }
            let data = res.data;
            if (invoiceSearch.trim()) {
                const term = invoiceSearch.trim().toLowerCase();
                data = data.filter((p) =>
                    (p.purchase_number || p.id || "")
                        .toString()
                        .toLowerCase()
                        .includes(term)
                );
            }
            setPurchases(data);
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.message || "Failed to apply filters",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleClear = () => {
        setStartDate("");
        setEndDate("");
        setFilterSupplierId("all");
        setInvoiceSearch("");
        setCurrentPage(1);
        if (restaurantId) {
            fetchData(restaurantId);
        }
    };

    const totalPages = Math.ceil(purchases.length / itemsPerPage);
    const paginatedPurchases = purchases.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    return (
        <div className="relative mx-auto min-h-[90vh] space-y-8 p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1
                        className="flex items-center gap-3 text-3xl font-bold tracking-tight text-slate-900"
                        style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                        <div className="rounded-lg bg-red-100 p-2">
                            <ShoppingCart className="h-6 w-6 text-red-600" />
                        </div>
                        Stock <span className="text-red-600">Purchase</span>
                    </h1>
                    <p className="text-slate-500 font-medium">
                        Create and manage purchase records from your suppliers.
                    </p>
                </div>
                <Button
                    onClick={() => {
                        setEditingPurchase(null);
                        setFormData({
                            supplier_id: "",
                            purchase_date: new Date().toISOString().split("T")[0],
                            items: [],
                            notes: "",
                            bill_url: "",
                            discountType: "AMOUNT",
                            discountValue: 0,
                            discountBeforeTax: true,
                            otherChargesAmount: 0,
                            otherChargesCgstPct: 0,
                            otherChargesSgstPct: 0,
                            otherChargesIgstPct: 0,
                            tcsPct: 0,
                            tdsPct: 0,
                        });
                        setMode("form");
                    }}
                    className="bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-500/20 rounded-xl"
                >
                    <Plus className="w-4 h-4 mr-2" />
                    New Purchase
                </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="border-slate-100 bg-white shadow-sm overflow-hidden group">
                    <CardContent className="p-5 flex items-center gap-4">
                        <div className="p-3 bg-red-50 rounded-xl text-red-600 group-hover:scale-110 transition-transform">
                            <TrendingUp className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Spent</p>
                            <p className="text-2xl font-bold text-slate-900">₹ {totalPurchaseAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                        </div>
                    </CardContent>
                </Card>
                <Card className="border-slate-100 bg-white shadow-sm overflow-hidden group">
                    <CardContent className="p-5 flex items-center gap-4">
                        <div className="p-3 bg-red-50 rounded-xl text-red-600 group-hover:scale-110 transition-transform">
                            <FileText className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Invoices</p>
                            <p className="text-2xl font-bold text-slate-900">{totalOrders}</p>
                        </div>
                    </CardContent>
                </Card>
                <Card className="border-slate-100 bg-white shadow-sm overflow-hidden group">
                    <CardContent className="p-5 flex items-center gap-4">
                        <div className="p-3 bg-red-50 rounded-xl text-red-600 group-hover:scale-110 transition-transform">
                            <Clock className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Last Purchase</p>
                            <p className="text-lg font-bold text-slate-900">{lastPurchaseDate !== "—" ? new Date(lastPurchaseDate).toLocaleDateString([], { month: 'short', day: 'numeric' }) : "—"}</p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border border-slate-200 p-4 rounded-2xl shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-5 gap-3 items-end">
                    <div className="space-y-1.5 px-1">
                        <Label className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5 ml-1">
                            <Calendar className="w-3 h-3" /> Start Date
                        </Label>
                        <Input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="bg-slate-50 border-slate-200 focus:bg-white h-10 rounded-xl transition-all"
                        />
                    </div>
                    <div className="space-y-1.5 px-1">
                        <Label className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5 ml-1">
                            <Calendar className="w-3 h-3" /> End Date
                        </Label>
                        <Input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="bg-slate-50 border-slate-200 focus:bg-white h-10 rounded-xl transition-all"
                        />
                    </div>
                    <div className="space-y-1.5 px-1">
                        <Label className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5 ml-1">
                            <User className="w-3 h-3" /> Supplier
                        </Label>
                        <SearchableSelect
                            value={filterSupplierId}
                            onValueChange={setFilterSupplierId}
                            options={[
                                { value: "all", label: "All Suppliers", keywords: "all suppliers" },
                                ...suppliers.map((s) => ({
                                    value: s.id,
                                    label: s.name,
                                    keywords: `${s.name} ${s.code || ""} ${s.gstin || ""}`,
                                })),
                            ]}
                            placeholder="All Suppliers"
                            searchPlaceholder="Search suppliers..."
                            emptyMessage="No supplier found."
                            triggerClassName="bg-slate-50 border-slate-200 focus:bg-white h-10 rounded-xl transition-all"
                            contentClassName="rounded-xl"
                        />
                    </div>
                    <div className="space-y-1.5 px-1">
                        <Label className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5 ml-1">
                            <Search className="w-3 h-3" /> Purchase #
                        </Label>
                        <Input
                            placeholder="INV-XXXXX"
                            value={invoiceSearch}
                            onChange={(e) => setInvoiceSearch(e.target.value)}
                            className="bg-slate-50 border-slate-200 focus:bg-white h-10 rounded-xl transition-all"
                        />
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="ghost"
                            onClick={handleClear}
                            className="h-10 px-4 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                        >
                            Reset
                        </Button>
                        <Button
                            onClick={handleSearch}
                            className="h-10 flex-1 bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-md shadow-red-500/10"
                        >
                            <Filter className="w-3.5 h-3.5 mr-2" />
                            Apply
                        </Button>
                    </div>
                </div>
            </div>

            {purchases.length === 0 ? (
                <Card className="border-dashed border-2 border-slate-200 bg-slate-50/50">
                    <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                            <ShoppingCart className="w-8 h-8 text-slate-300" />
                        </div>
                        <h3 className="text-lg font-semibold text-slate-700 mb-2">No Purchases Found</h3>
                        <p className="text-slate-500 max-w-sm mb-6">
                            Start adding stock by creating your first purchase record.
                        </p>
                        <Button onClick={() => setMode("form")} className="bg-red-600 hover:bg-red-700">
                            Create First Purchase
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-sm">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow className="hover:bg-transparent border-slate-200">
                                <TableHead className="font-semibold text-slate-700 h-14">Purchase Info</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-14">Date</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-14">Supplier</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-14 text-right">Total Amount</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-14 text-center w-[120px]">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {paginatedPurchases.map((p) => (
                                <TableRow key={p.id} className="hover:bg-slate-50/50 transition-colors border-slate-100 group">
                                    <TableCell>
                                        <div className="flex flex-col">
                                            <span className="font-bold text-slate-900 group-hover:text-red-600 transition-colors">
                                                #{p.purchase_number || p.id.slice(0, 8)}
                                            </span>
                                            {/* <span className="text-[10px] font-bold text-slate-300 uppercase tracking-tighter">ID: {p.id.slice(0, 12)}...</span> */}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-slate-600 font-medium">
                                        <div className="flex items-center gap-2">
                                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                            {new Date(p.purchase_date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <div className="h-8 w-8 rounded-full bg-red-50 flex items-center justify-center text-[10px] font-bold text-red-600 uppercase">
                                                {getSupplierName(p.supplier_id).charAt(0)}
                                            </div>
                                            <span className="font-semibold text-slate-700">{getSupplierName(p.supplier_id)}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Badge className="bg-slate-900 text-white hover:bg-slate-900 font-mono text-sm px-2.5 py-0.5">
                                            ₹ {Number(p.total_amount || 0).toFixed(2)}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center justify-center gap-1">
                                            {p.bill_url && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => window.open(p.bill_url!, "_blank")}
                                                    className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                                    title="View bill"
                                                >
                                                    <ImageIcon className="h-4 w-4" />
                                                </Button>
                                            )}
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openViewPurchase(p.id)}
                                                className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                                title="View details"
                                            >
                                                <Eye className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openEditPurchase(p.id)}
                                                className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                                title="Edit"
                                            >
                                                <Edit className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => handleDeletePurchase(p.id)}
                                                className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                                title="Delete"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>

                    {totalPages > 1 && (
                        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100">
                            <p className="text-sm text-slate-500 font-medium">
                                Showing <span className="text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
                                <span className="text-slate-900">
                                    {Math.min(currentPage * itemsPerPage, purchases.length)}
                                </span>{" "}
                                of <span className="text-slate-900">{purchases.length}</span> records
                            </p>
                            <Pagination className="w-auto mx-0">
                                <PaginationContent>
                                    <PaginationItem>
                                        <PaginationPrevious
                                            href="#"
                                            onClick={(e) => {
                                                e.preventDefault();
                                                if (currentPage > 1) setCurrentPage(currentPage - 1);
                                            }}
                                            className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                                        />
                                    </PaginationItem>

                                    {(() => {
                                        const pages = [];
                                        const maxVisible = 5;
                                        if (totalPages <= maxVisible) {
                                            for (let i = 1; i <= totalPages; i++) pages.push(i);
                                        } else {
                                            pages.push(1);
                                            if (currentPage > 3) pages.push("...");
                                            const start = Math.max(2, currentPage - 1);
                                            const end = Math.min(totalPages - 1, currentPage + 1);
                                            for (let i = start; i <= end; i++) pages.push(i);
                                            if (currentPage < totalPages - 2) pages.push("...");
                                            pages.push(totalPages);
                                        }
                                        return pages.map((page, i) => (
                                            <PaginationItem key={i}>
                                                {page === "..." ? (
                                                    <span className="px-3 py-2 text-slate-400">...</span>
                                                ) : (
                                                    <PaginationLink
                                                        href="#"
                                                        onClick={(e) => {
                                                            e.preventDefault();
                                                            setCurrentPage(Number(page));
                                                        }}
                                                        isActive={currentPage === page}
                                                        className="cursor-pointer"
                                                    >
                                                        {page}
                                                    </PaginationLink>
                                                )}
                                            </PaginationItem>
                                        ));
                                    })()}

                                    <PaginationItem>
                                        <PaginationNext
                                            href="#"
                                            onClick={(e) => {
                                                e.preventDefault();
                                                if (currentPage < totalPages) setCurrentPage(currentPage + 1);
                                            }}
                                            className={currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                                        />
                                    </PaginationItem>
                                </PaginationContent>
                            </Pagination>
                        </div>
                    )}
                </div>
            )}

            <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
                <DialogContent className="max-w-4xl p-0 overflow-hidden rounded-2xl border-none shadow-2xl max-h-[90vh] flex flex-col">
                    <DialogHeader className="shrink-0 p-6 bg-slate-900 text-white">
                        <div className="flex items-center justify-between w-full pr-8">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-white/10 rounded-lg backdrop-blur-sm">
                                    <FileText className="w-6 h-6 text-red-500" />
                                </div>
                                <div>
                                    <DialogTitle className="text-2xl font-bold tracking-tight">
                                        Invoice Details
                                    </DialogTitle>
                                    <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-0.5">
                                        P-N: {viewPurchase?.purchase_number || "—"}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">Total Amount</p>
                                <p className="text-2xl font-bold text-red-500">
                                    ₹ {formatMoney(Number(viewPurchase?.total_amount || 0))}
                                </p>
                            </div>
                        </div>
                    </DialogHeader>

                    {viewLoading || !viewPurchase ? (
                        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                            <Loader2 className="h-10 w-10 animate-spin mb-4 text-red-500" />
                            <p className="font-medium tracking-wide">Retrieving purchase history...</p>
                        </div>
                    ) : (
                        <>
                        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6">
                            <div className="grid grid-cols-3 gap-6">
                                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center gap-3">
                                    <div className="p-2 bg-red-100 rounded-lg text-red-600">
                                        <Calendar className="w-4 h-4" />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Purchase Date</span>
                                        <span className="font-bold text-slate-900">{new Date(viewPurchase.purchase_date).toLocaleDateString([], { dateStyle: 'long' })}</span>
                                    </div>
                                </div>
                                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center gap-3">
                                    <div className="p-2 bg-red-100 rounded-lg text-red-600">
                                        <User className="w-4 h-4" />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Supplier</span>
                                        <span className="font-bold text-slate-900">{viewPurchase.inventory_suppliers?.name || getSupplierName(viewPurchase.supplier_id)}</span>
                                    </div>
                                </div>
                                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center gap-3">
                                    <div className="p-2 bg-red-100 rounded-lg text-red-600">
                                        <Clock className="w-4 h-4" />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Logged On</span>
                                        <span className="font-bold text-slate-900">{new Date(viewPurchase.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                    </div>
                                </div>
                            </div>

                            {(() => {
                                const vp = viewPurchase as any;
                                const viewSummary = computePurchaseDisplaySummary(vp);
                                return (
                            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-sm">
                                <Table>
                                    <TableHeader className="bg-slate-50">
                                        <TableRow>
                                            <TableHead className="font-bold text-slate-600 py-4 h-auto">Material Description</TableHead>
                                            <TableHead className="font-bold text-slate-600 py-4 h-auto text-right">Qty</TableHead>
                                            <TableHead className="font-bold text-slate-600 py-4 h-auto text-right">Unit Rate</TableHead>
                                            <TableHead className="font-bold text-slate-600 py-4 h-auto text-right">Amount</TableHead>
                                            <TableHead className="font-bold text-slate-600 py-4 h-auto text-center">CGST %</TableHead>
                                            <TableHead className="font-bold text-slate-600 py-4 h-auto text-center">SGST %</TableHead>
                                            <TableHead className="font-bold text-slate-600 py-4 h-auto text-center">IGST %</TableHead>
                                            <TableHead className="font-bold text-slate-600 py-4 h-auto text-right">Line Total</TableHead>
                                            <TableHead className="font-bold text-slate-600 py-4 h-auto">Batch #</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {(vp.items || []).map((it: any, index: number) => {
                                            const calc = viewSummary.lineCalcs[index];
                                            if (!calc) return null;
                                            return (
                                            <TableRow key={it.id} className="border-slate-100">
                                                <TableCell className="font-semibold text-slate-800">
                                                    {it.inventory_raw_materials?.name || "—"}
                                                </TableCell>
                                                <TableCell className="text-right font-bold text-slate-900">
                                                    {Number(it.quantity || 0).toFixed(2)}
                                                </TableCell>
                                                <TableCell className="text-right text-slate-600">
                                                    ₹ {Number(it.rate || 0).toFixed(2)}
                                                </TableCell>
                                                <TableCell className="text-right font-bold text-red-600">
                                                    ₹ {calc.amount.toFixed(2)}
                                                </TableCell>
                                                <TableCell className="text-center text-slate-600">{it.cgst_pct != null ? Number(it.cgst_pct).toFixed(1) : "—"}</TableCell>
                                                <TableCell className="text-center text-slate-600">{it.sgst_pct != null ? Number(it.sgst_pct).toFixed(1) : "—"}</TableCell>
                                                <TableCell className="text-center text-slate-600">{it.igst_pct != null ? Number(it.igst_pct).toFixed(1) : "—"}</TableCell>
                                                <TableCell className="text-right font-semibold">
                                                    ₹ {calc.lineTotal.toFixed(2)}
                                                    {viewSummary.discountAmount > 0 && (
                                                        <div className="text-[10px] font-normal text-muted-foreground">
                                                            {viewSummary.discountBeforeTax && calc.lineDiscount > 0 ? (
                                                                <>Amt ₹{calc.amount.toFixed(2)} - Disc ₹{calc.lineDiscount.toFixed(2)} = ₹{calc.taxable.toFixed(2)} + GST ₹{calc.lineTax.toFixed(2)}</>
                                                            ) : (
                                                                <>Amt ₹{calc.amount.toFixed(2)} + GST ₹{calc.lineTax.toFixed(2)} - Discount at invoice level</>
                                                            )}
                                                        </div>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-slate-400 text-xs font-mono">
                                                    {it.batch_number || "—"}
                                                </TableCell>
                                            </TableRow>
                                        );})}
                                    </TableBody>
                                </Table>
                            </div>
                                );
                            })()}
                            {(() => {
                                const vp = viewPurchase as any;
                                const viewSummary = computePurchaseDisplaySummary(vp);
                                const hasBreakdown =
                                    viewSummary.subtotal > 0 ||
                                    viewSummary.discountAmount > 0 ||
                                    viewSummary.totalLineTax > 0 ||
                                    viewSummary.otherChargesTotal > 0 ||
                                    viewSummary.tcsAmount > 0 ||
                                    viewSummary.tdsAmount > 0;
                                if (!hasBreakdown) return null;
                                return (
                                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2">
                                        <div className="text-sm font-semibold text-slate-700 mb-2">Calculation Summary</div>
                                        <div className="flex justify-between text-sm">
                                            <span>Subtotal (sum of line amounts)</span>
                                            <span>₹ {viewSummary.subtotal.toFixed(2)}</span>
                                        </div>
                                        {viewSummary.discountAmount > 0 && viewSummary.discountBeforeTax && (
                                            <>
                                                <div className="flex justify-between text-sm">
                                                    <span className="text-red-600">Discount {vp.discount_type === "PERCENTAGE" ? `(${vp.discount_value}% before tax)` : "(before tax)"}</span>
                                                    <span className="text-red-600 font-medium">- ₹ {viewSummary.discountAmount.toFixed(2)}</span>
                                                </div>
                                                <div className="flex justify-between text-sm">
                                                    <span>Amount after discount</span>
                                                    <span>₹ {viewSummary.subtotalAfterDiscount.toFixed(2)}</span>
                                                </div>
                                            </>
                                        )}
                                        <div className="flex justify-between text-sm">
                                            <span>Total GST</span>
                                            <span>₹ {viewSummary.totalLineTax.toFixed(2)}</span>
                                        </div>
                                        {viewSummary.discountAmount > 0 && !viewSummary.discountBeforeTax && (
                                            <>
                                                <div className="flex justify-between text-sm">
                                                    <span>Subtotal + GST</span>
                                                    <span>₹ {viewSummary.subtotalPlusTax.toFixed(2)}</span>
                                                </div>
                                                <div className="flex justify-between text-sm">
                                                    <span className="text-red-600">Less: Discount {vp.discount_type === "PERCENTAGE" ? `(${vp.discount_value}% after tax)` : "(after tax)"}</span>
                                                    <span className="text-red-600 font-medium">- ₹ {viewSummary.discountAmount.toFixed(2)}</span>
                                                </div>
                                            </>
                                        )}
                                        {viewSummary.otherChargesTotal > 0 && (
                                            <div className="flex justify-between text-sm">
                                                <span>Other charges (incl. GST)</span>
                                                <span>₹ {viewSummary.otherChargesTotal.toFixed(2)}</span>
                                            </div>
                                        )}
                                        {viewSummary.tcsAmount > 0 && (
                                            <div className="flex justify-between text-sm">
                                                <span>TCS ({vp.tcs_pct}%)</span>
                                                <span>₹ {viewSummary.tcsAmount.toFixed(2)}</span>
                                            </div>
                                        )}
                                        {viewSummary.tdsAmount > 0 && (
                                            <div className="flex justify-between text-sm">
                                                <span>TDS ({vp.tds_pct}%)</span>
                                                <span className="text-red-600">- ₹ {viewSummary.tdsAmount.toFixed(2)}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between font-semibold text-base pt-2 border-t border-slate-200">
                                            <span>Grand Total</span>
                                            <span>₹ {viewSummary.grandTotal.toFixed(2)}</span>
                                        </div>
                                    </div>
                                );
                            })()}

                            {viewPurchase.notes && (
                                <div className="p-4 bg-red-50 rounded-2xl border border-red-100/50">
                                    <div className="flex items-center gap-2 mb-1">
                                        <Sparkles className="w-3.5 h-3.5 text-red-500" />
                                        <span className="text-[10px] font-bold uppercase tracking-widest text-red-400">Notes & Remarks</span>
                                    </div>
                                    <p className="text-sm italic text-red-700 font-medium">{viewPurchase.notes}</p>
                                </div>
                            )}

                            {viewPurchase.bill_url && (
                                <div className="flex justify-start">
                                    <Button
                                        variant="outline"
                                        onClick={() => window.open(viewPurchase.bill_url!, "_blank")}
                                        className="rounded-xl px-6"
                                    >
                                        <ImageIcon className="w-4 h-4 mr-2" />
                                        View Bill
                                        <ExternalLink className="w-4 h-4 ml-2" />
                                    </Button>
                                </div>
                            )}
                        </div>

                            <div className="shrink-0 flex justify-between items-center bg-slate-50 border-t border-slate-100 p-6">
                                <Button variant="outline" onClick={() => setViewDialogOpen(false)} className="rounded-xl px-6">
                                    Close Invoice
                                </Button>
                                <Button
                                    className="bg-slate-900 hover:bg-black text-white rounded-xl px-8 shadow-xl"
                                    onClick={() => {
                                        setViewDialogOpen(false);
                                        openEditPurchase(viewPurchase.id);
                                    }}
                                >
                                    Modify Record <ArrowRight className="w-4 h-4 ml-2" />
                                </Button>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

const StockPurchase = () => (
    <POSPermissionGuard module="pos_inventory_purchase">
        <StockPurchaseContent />
    </POSPermissionGuard>
);

export default StockPurchase;
