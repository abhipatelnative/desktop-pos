import React, { useState, useEffect, useCallback } from "react";
import { Plus, Edit, Trash2, Search, Ruler, Loader2, Sparkles } from "lucide-react";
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
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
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
    getUnits,
    createUnit,
    updateUnit,
    deleteUnit,
    InventoryUnit,
} from "@/services/inventoryApi";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const UnitMasterContent = () => {
    const [units, setUnits] = useState<InventoryUnit[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingUnit, setEditingUnit] = useState<InventoryUnit | null>(null);
    const [formData, setFormData] = useState({ name: "", code: "", description: "", is_active: true });
    const [saving, setSaving] = useState(false);
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const fetchUnits = useCallback(async (restId: string) => {
        try {
            setLoading(true);
            const response = await getUnits(restId);
            if (response.success && response.data) {
                setUnits(response.data);
            } else {
                throw new Error(response.error || "Failed to fetch units");
            }
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to fetch units",
                variant: "destructive",
            });
            setUnits([]);
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        const stored = localStorage.getItem("pos_current_restaurant");
        if (stored) {
            const data = JSON.parse(stored);
            setRestaurantId(data.id);
            fetchUnits(data.id);
        }
    }, [fetchUnits]);

    const handleSave = async () => {
        if (!formData.name.trim()) {
            toast({ title: "Error", description: "Name is required", variant: "destructive" });
            return;
        }
        if (!restaurantId) return;
        setSaving(true);
        try {
            const payload = {
                name: formData.name.trim(),
                code: formData.code.trim() || undefined,
                description: formData.description.trim() || undefined,
                is_active: formData.is_active,
            };
            const response = editingUnit
                ? await updateUnit(editingUnit.id, payload, restaurantId)
                : await createUnit(payload, restaurantId);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: editingUnit ? "Unit updated" : "Unit created" });
            fetchUnits(restaurantId);
            setShowForm(false);
            setEditingUnit(null);
            setFormData({ name: "", code: "", description: "", is_active: true });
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
        if (!confirm("Are you sure you want to delete this unit?")) return;
        if (!restaurantId) return;
        try {
            const response = await deleteUnit(id, restaurantId);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Unit deleted" });
            fetchUnits(restaurantId);
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete",
                variant: "destructive",
            });
        }
    };

    const openEdit = (unit: InventoryUnit) => {
        setEditingUnit(unit);
        setFormData({
            name: unit.name,
            code: unit.code || "",
            description: unit.description || "",
            is_active: unit.is_active ?? true,
        });
        setShowForm(true);
    };

    const filteredUnits = units.filter(
        (u) =>
            u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (u.code || "").toLowerCase().includes(searchTerm.toLowerCase())
    );

    const totalPages = Math.ceil(filteredUnits.length / itemsPerPage);
    const paginatedUnits = filteredUnits.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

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
        <div className="relative p-6 mx-auto space-y-8 min-h-[90vh]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1
                        className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3"
                        style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                        <div className="p-2 bg-red-100 rounded-lg">
                            <Ruler className="w-6 h-6 text-red-600" />
                        </div>
                        Unit <span className="text-red-600">Master</span>
                    </h1>
                    <p className="text-slate-500 font-medium">Manage measurement units (kg, L, pcs, box, etc.)</p>
                </div>
                <Button
                    onClick={() => {
                        setEditingUnit(null);
                        setFormData({ name: "", code: "", description: "", is_active: true });
                        setShowForm(true);
                    }}
                    className="bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-500/20 rounded-xl"
                >
                    <Plus className="w-4 h-4 mr-2" />
                    Add Unit
                </Button>
            </div>

            <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border border-slate-200 p-4 rounded-2xl shadow-sm">
                <div className="relative">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                        type="text"
                        placeholder="Search units..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-11 h-11 bg-slate-50 border-slate-200 focus:bg-white focus:border-red-500 rounded-xl"
                    />
                </div>
            </div>

            {filteredUnits.length === 0 ? (
                <Card className="border-dashed border-2 border-slate-200 bg-slate-50/50">
                    <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                            <Sparkles className="w-8 h-8 text-slate-300" />
                        </div>
                        <h3 className="text-lg font-semibold text-slate-700 mb-2">No Units Found</h3>
                        <p className="text-slate-500 max-w-sm mb-6">
                            Add units like kg, L, pcs, box for raw materials and stock tracking.
                        </p>
                        <Button variant="outline" onClick={() => setShowForm(true)}>
                            Add First Unit
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-sm">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow className="hover:bg-transparent border-slate-200">
                                <TableHead className="font-semibold text-slate-700 h-12">Unit Details</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Code</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Description</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Status</TableHead>
                                <TableHead className="text-right font-semibold text-slate-700 h-12">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {paginatedUnits.map((unit) => (
                                <TableRow key={unit.id} className="hover:bg-slate-50/50 transition-colors border-slate-100">
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 bg-slate-100 rounded-lg shrink-0">
                                                <Ruler className="h-4 w-4 text-slate-500" />
                                            </div>
                                            <div className="font-semibold text-slate-900">{unit.name}</div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="secondary" className="bg-slate-100 text-slate-700 hover:bg-slate-100 border-none font-bold px-2 py-0.5">
                                            {unit.code || "—"}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-slate-500 max-w-md truncate">
                                        {unit.description || <span className="text-slate-300 italic text-xs">No description</span>}
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            variant="outline"
                                            className={
                                                unit.is_active
                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-medium"
                                                    : "bg-slate-50 text-slate-500 border-slate-200 font-medium"
                                            }
                                        >
                                            <div className={`w-1.5 h-1.5 rounded-full mr-1.5 ${unit.is_active ? "bg-emerald-500" : "bg-slate-400"}`} />
                                            {unit.is_active ? "Active" : "Inactive"}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-1">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openEdit(unit)}
                                                className="h-9 w-9 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                            >
                                                <Edit className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => handleDelete(unit.id)}
                                                className="h-9 w-9 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}

            {totalPages > 1 && (
                <div className="flex items-center justify-between px-2 py-4">
                    <p className="text-sm text-slate-500 font-medium">
                        Showing <span className="text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
                        <span className="text-slate-900">
                            {Math.min(currentPage * itemsPerPage, filteredUnits.length)}
                        </span>{" "}
                        of <span className="text-slate-900">{filteredUnits.length}</span> units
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

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingUnit ? "Edit Unit" : "Add Unit"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div>
                            <Label>Name *</Label>
                            <Input
                                value={formData.name}
                                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                                placeholder="e.g. Kilogram"
                            />
                        </div>
                        <div>
                            <Label>Code</Label>
                            <Input
                                value={formData.code}
                                onChange={(e) => setFormData((p) => ({ ...p, code: e.target.value }))}
                                placeholder="e.g. kg"
                            />
                        </div>
                        <div>
                            <Label>Description</Label>
                            <Input
                                value={formData.description}
                                onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                                placeholder="Optional"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="is_active"
                                checked={formData.is_active}
                                onChange={(e) => setFormData((p) => ({ ...p, is_active: e.target.checked }))}
                            />
                            <Label htmlFor="is_active">Active</Label>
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

const UnitMaster = () => (
    <POSPermissionGuard module="pos_inventory_masters">
        <UnitMasterContent />
    </POSPermissionGuard>
);

export default UnitMaster;
