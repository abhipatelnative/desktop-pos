import React, { useState, useEffect, useCallback } from "react";
import { Share2, Loader2, Plus, Search, Calendar, User, FileText, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
    Pagination,
    PaginationContent,
    PaginationItem,
    PaginationLink,
    PaginationNext,
    PaginationPrevious,
} from "@/components/ui/pagination";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
    getRawMaterials,
    assignStock,
    getStock,
    getStockAssignments,
    InventoryRawMaterial,
    StockItem,
    StockAssignmentEntry,
} from "@/services/inventoryApi";
import { getKitchenDepartments, KitchenDepartment } from "@/services/posApi";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

function getCurrentUserDisplay(): string {
    try {
        const stored = localStorage.getItem("pos_user");
        if (!stored) return "—";
        const u = JSON.parse(stored);
        if (u?.first_name || u?.last_name) return [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
        if (u?.email) return u.email;
        return "—";
    } catch {
        return "—";
    }
}

function formatAssignmentCreatedBy(entry: StockAssignmentEntry): string {
    const u = entry.created_by_user;
    if (!u) return "—";
    if (u.first_name || u.last_name) return [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
    return u.email ?? "—";
}

const AssignStockContent = () => {
    const [materials, setMaterials] = useState<InventoryRawMaterial[]>([]);
    const [stock, setStock] = useState<StockItem[]>([]);
    const [departments, setDepartments] = useState<KitchenDepartment[]>([]);
    const [assignments, setAssignments] = useState<StockAssignmentEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingAssignments, setLoadingAssignments] = useState(false);
    const [saving, setSaving] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [formData, setFormData] = useState({
        raw_material_id: "",
        quantity: 0,
        assigned_to_name: "",
        department_id: "",
        notes: "",
    });
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const fetchAssignments = useCallback(async (restId: string) => {
        try {
            setLoadingAssignments(true);
            const res = await getStockAssignments(restId, { limit: 50 });
            if (res.success && res.data) setAssignments(res.data);
        } catch {
            setAssignments([]);
        } finally {
            setLoadingAssignments(false);
        }
    }, []);

    const fetchData = useCallback(
        async (restId: string) => {
            try {
                setLoading(true);
                const [matRes, stockRes, deptRes] = await Promise.all([
                    getRawMaterials(restId),
                    getStock(restId),
                    getKitchenDepartments(restId, { is_active: true }),
                ]);
                if (matRes.success && matRes.data) setMaterials(matRes.data);
                if (stockRes.success && stockRes.data) setStock(stockRes.data);
                if (deptRes.success && deptRes.data) setDepartments(deptRes.data);
                else setDepartments([]);
                await fetchAssignments(restId);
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
        [toast, fetchAssignments]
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
        const current = stock.find((s) => s.id === formData.raw_material_id)?.current_stock ?? 0;
        if (formData.quantity > current) {
            toast({
                title: "Error",
                description: `Insufficient stock. Available: ${current}`,
                variant: "destructive",
            });
            return;
        }
        if (!restaurantId) return;
        setSaving(true);
        try {
            const response = await assignStock(
                {
                    raw_material_id: formData.raw_material_id,
                    quantity: formData.quantity,
                    assigned_to_name: formData.assigned_to_name.trim() || undefined,
                    department_id: formData.department_id || undefined,
                    notes: formData.notes.trim() || "Manual consumption",
                    assignment_type: "MANUAL",
                },
                restaurantId
            );
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Stock assigned/consumed" });
            fetchData(restaurantId);
            setShowForm(false);
            setFormData({
                raw_material_id: "",
                quantity: 0,
                assigned_to_name: "",
                department_id: "",
                notes: "",
            });
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to assign stock",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const currentStock = stock.find((s) => s.id === formData.raw_material_id)?.current_stock ?? 0;
    const totalAssignments = assignments.length;
    const totalQuantityConsumed = assignments.reduce((sum, entry) => sum + (entry.quantity || 0), 0);

    const filteredAssignments = assignments.filter((entry) =>
        entry.raw_material_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (entry.notes || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        (entry.assigned_to_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        (entry.department_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        formatAssignmentCreatedBy(entry).toLowerCase().includes(searchTerm.toLowerCase())
    );

    const totalPages = Math.ceil(filteredAssignments.length / itemsPerPage);
    const paginatedAssignments = filteredAssignments.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm]);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-[80vh]">
                <Loader2 className="w-12 h-12 animate-spin text-red-500" />
            </div>
        );
    }

    return (
        <div className="relative mx-auto min-h-[90vh] space-y-8 p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1
                        className="flex items-center gap-3 text-3xl font-bold tracking-tight text-slate-900"
                        style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                        <div className="rounded-lg bg-red-100 p-2">
                            <Share2 className="h-6 w-6 text-red-600" />
                        </div>
                        Assign <span className="text-red-600">Stock</span>
                    </h1>
                    <p className="text-slate-500 font-medium">
                        Manual stock consumption and assignment tracking.
                    </p>
                </div>
                <Button
                    onClick={() => {
                        setFormData({
                            raw_material_id: "",
                            quantity: 0,
                            assigned_to_name: "",
                            department_id: "",
                            notes: "",
                        });
                        setShowForm(true);
                    }}
                    className="bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-500/20 rounded-xl"
                >
                    <Plus className="w-4 h-4 mr-2" />
                    New Assignment
                </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="border-slate-100 bg-white shadow-sm overflow-hidden group">
                    <CardContent className="p-5 flex items-center gap-4">
                        <div className="p-3 bg-red-50 rounded-xl text-red-600 group-hover:scale-110 transition-transform">
                            <Calendar className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Records</p>
                            <p className="text-2xl font-bold text-slate-900">{totalAssignments}</p>
                        </div>
                    </CardContent>
                </Card>
                <Card className="border-slate-100 bg-white shadow-sm overflow-hidden group">
                    <CardContent className="p-5 flex items-center gap-4">
                        <div className="p-3 bg-red-50 rounded-xl text-red-600 group-hover:scale-110 transition-transform">
                            <Sparkles className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Qty Consumed</p>
                            <p className="text-2xl font-bold text-slate-900">{totalQuantityConsumed.toFixed(2)}</p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border border-slate-200 p-4 rounded-2xl shadow-sm">
                <div className="relative">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                        type="text"
                        placeholder="Search by material, assigned to, department, user, or notes..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-11 h-11 bg-slate-50 border-slate-200 focus:bg-white focus:border-red-500 rounded-xl"
                    />
                </div>
            </div>

            {loadingAssignments ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                    <Loader2 className="h-10 w-10 animate-spin mb-4 text-red-500" />
                    <p className="font-medium">Loading assignment history...</p>
                </div>
            ) : filteredAssignments.length === 0 ? (
                <Card className="border-dashed border-2 border-slate-200 bg-slate-50/50">
                    <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                            <FileText className="w-8 h-8 text-slate-300" />
                        </div>
                        <h3 className="text-lg font-semibold text-slate-700 mb-2">No History Found</h3>
                        <p className="text-slate-500 max-w-sm mb-6">
                            Once you consume stock, the history of those assignments will appear here.
                        </p>
                        <Button variant="outline" onClick={() => setShowForm(true)}>
                            Add First Assignment
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-sm">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow className="hover:bg-transparent border-slate-200">
                                <TableHead className="font-semibold text-slate-700 h-12">Date & Time</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Raw Material</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12 text-right">Qty Consumed</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Assigned To</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Department</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Assigned By</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Notes</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {paginatedAssignments.map((entry) => (
                                <TableRow key={entry.id} className="hover:bg-slate-50/50 transition-colors border-slate-100">
                                    <TableCell className="text-slate-500 text-sm">
                                        <div className="flex flex-col">
                                            <span className="font-medium text-slate-900">
                                                {new Date(entry.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                                            </span>
                                            <span className="text-xs text-slate-400">
                                                {new Date(entry.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="font-bold text-slate-800">{entry.raw_material_name}</div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Badge className="bg-red-50 text-red-700 border-red-100 hover:bg-red-50 font-bold px-2 py-0.5">
                                            -{entry.quantity}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-sm font-medium text-slate-700">
                                            {entry.assigned_to_name || "—"}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-sm font-medium text-slate-700">
                                            {entry.department_name || "—"}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <div className="h-8 w-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-500 uppercase">
                                                {formatAssignmentCreatedBy(entry).charAt(0)}
                                            </div>
                                            <span className="text-sm font-semibold text-slate-700">{formatAssignmentCreatedBy(entry)}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <p className="max-w-[200px] truncate text-slate-500 text-sm italic" title={entry.notes ?? ""}>
                                            {entry.notes ?? "—"}
                                        </p>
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
                                    {Math.min(currentPage * itemsPerPage, filteredAssignments.length)}
                                </span>{" "}
                                of <span className="text-slate-900">{filteredAssignments.length}</span> records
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

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-bold flex items-center gap-2">
                            <div className="p-2 bg-red-100 rounded-lg">
                                <Share2 className="w-5 h-5 text-red-600" />
                            </div>
                            Assign <span className="text-red-500">Stock</span>
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-6 py-4">
                        <div className="space-y-2">
                            <Label className="text-sm font-bold text-slate-700">Raw Material *</Label>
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
                                triggerClassName="h-11 rounded-xl border-slate-200 bg-slate-50 focus:bg-white focus:border-red-500 transition-all"
                                contentClassName="rounded-xl"
                            >
                                <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50 focus:bg-white focus:border-red-500 transition-all">
                                    <SelectValue placeholder="Select raw material" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl">
                                    {materials.map((m) => (
                                        <SelectItem key={m.id} value={m.id} className="rounded-lg">
                                            {m.name} ({m.inventory_units?.name || "—"})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </SearchableSelect>
                            {formData.raw_material_id && (
                                <p className="text-xs font-medium text-slate-400 mt-1">
                                    Current Available Stock: <span className="text-red-600 font-bold">{currentStock}</span>
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-sm font-bold text-slate-700">Qty to Consume *</Label>
                                <Input
                                    type="number"
                                    min={0.0001}
                                    step={0.01}
                                    max={currentStock}
                                    value={formData.quantity || ""}
                                    onChange={(e) =>
                                        setFormData((p) => ({
                                            ...p,
                                            quantity: Number(e.target.value) || 0,
                                        }))
                                    }
                                    className="h-11 rounded-xl border-slate-200 bg-slate-50 focus:bg-white focus:border-red-500"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-sm font-bold text-slate-700">Notes</Label>
                                <Input
                                    value={formData.notes}
                                    onChange={(e) =>
                                        setFormData((p) => ({ ...p, notes: e.target.value }))
                                    }
                                    placeholder="e.g. Broken packaging"
                                    className="h-11 rounded-xl border-slate-200 bg-slate-50 focus:bg-white focus:border-red-500"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-sm font-bold text-slate-700">Assign To (Name)</Label>
                                <Input
                                    value={formData.assigned_to_name}
                                    onChange={(e) =>
                                        setFormData((p) => ({ ...p, assigned_to_name: e.target.value }))
                                    }
                                    placeholder="e.g. Ramesh"
                                    className="h-11 rounded-xl border-slate-200 bg-slate-50 focus:bg-white focus:border-red-500"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-sm font-bold text-slate-700">Department</Label>
                                <SearchableSelect
                                    value={formData.department_id || "__none"}
                                    onValueChange={(v) =>
                                        setFormData((p) => ({
                                            ...p,
                                            department_id: v === "__none" ? "" : v,
                                        }))
                                    }
                                    options={[
                                        {
                                            value: "__none",
                                            label: "No Department",
                                            keywords: "none no department",
                                        },
                                        ...departments.map((d) => ({
                                            value: d.id,
                                            label: d.name,
                                            keywords: `${d.name} ${d.code || ""}`,
                                        })),
                                    ]}
                                    placeholder="Select department"
                                    searchPlaceholder="Search departments..."
                                    emptyMessage="No department found."
                                    triggerClassName="h-11 rounded-xl border-slate-200 bg-slate-50 focus:bg-white focus:border-red-500 transition-all"
                                    contentClassName="rounded-xl"
                                >
                                    <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50 focus:bg-white focus:border-red-500 transition-all">
                                        <SelectValue placeholder="Select department" />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl">
                                        <SelectItem value="__none" className="rounded-lg">
                                            No Department
                                        </SelectItem>
                                        {departments.map((d) => (
                                            <SelectItem key={d.id} value={d.id} className="rounded-lg">
                                                {d.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </SearchableSelect>
                            </div>
                        </div>

                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider text-center">Assigned By</span>
                            <div className="flex items-center gap-2">
                                <User className="w-3 h-3 text-red-500" />
                                <span className="font-bold text-slate-900 text-sm">{getCurrentUserDisplay()}</span>
                            </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <Button variant="outline" onClick={() => setShowForm(false)} className="flex-1 h-11 rounded-xl border-slate-200">
                                Cancel
                            </Button>
                            <Button
                                onClick={handleSave}
                                disabled={
                                    saving ||
                                    !formData.raw_material_id ||
                                    formData.quantity <= 0 ||
                                    formData.quantity > currentStock
                                }
                                className="flex-1 h-11 bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-lg shadow-red-500/20"
                            >
                                {saving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    "Confirm Consumption"
                                )}
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};

const AssignStock = () => (
    <POSPermissionGuard module="pos_inventory_stock">
        <AssignStockContent />
    </POSPermissionGuard>
);

export default AssignStock;
