import React, { useState, useEffect, useCallback } from "react";
import { Plus, Edit, Trash2, Search, Truck, Loader2, Sparkles, Upload, FileSpreadsheet, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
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
import { useToast } from "@/hooks/use-toast";
import {
    getSuppliers,
    createSupplier,
    updateSupplier,
    deleteSupplier,
    importSuppliers,
    SupplierImportResult,
    InventorySupplier,
} from "@/services/inventoryApi";
import * as XLSX from "xlsx";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const defaultForm = {
    name: "",
    code: "",
    contact_person: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    gstin: "",
    is_active: true,
};

const SupplierMasterContent = () => {
    const [suppliers, setSuppliers] = useState<InventorySupplier[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingSupplier, setEditingSupplier] = useState<InventorySupplier | null>(null);
    const [formData, setFormData] = useState(defaultForm);
    const [saving, setSaving] = useState(false);
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    const [importDialogOpen, setImportDialogOpen] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [importHasHeader, setImportHasHeader] = useState(true);
    const [importPreviewRows, setImportPreviewRows] = useState<any[]>([]);
    const [importParsing, setImportParsing] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState<SupplierImportResult | null>(null);

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const fetchSuppliers = useCallback(async (restId: string) => {
        try {
            setLoading(true);
            const response = await getSuppliers(restId);
            if (response.success && response.data) {
                setSuppliers(response.data);
            } else {
                throw new Error(response.error || "Failed to fetch suppliers");
            }
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to fetch suppliers",
                variant: "destructive",
            });
            setSuppliers([]);
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        const stored = localStorage.getItem("pos_current_restaurant");
        if (stored) {
            const data = JSON.parse(stored);
            setRestaurantId(data.id);
            fetchSuppliers(data.id);
        }
    }, [fetchSuppliers]);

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
                contact_person: formData.contact_person.trim() || undefined,
                phone: formData.phone.trim() || undefined,
                email: formData.email.trim() || undefined,
                address: formData.address.trim() || undefined,
                city: formData.city.trim() || undefined,
                state: formData.state.trim() || undefined,
                pincode: formData.pincode.trim() || undefined,
                gstin: formData.gstin.trim() || undefined,
                is_active: formData.is_active,
            };
            const response = editingSupplier
                ? await updateSupplier(editingSupplier.id, payload, restaurantId)
                : await createSupplier(payload, restaurantId);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: editingSupplier ? "Supplier updated" : "Supplier created" });
            fetchSuppliers(restaurantId);
            setShowForm(false);
            setEditingSupplier(null);
            setFormData(defaultForm);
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
        if (!confirm("Are you sure you want to delete this supplier?")) return;
        if (!restaurantId) return;
        try {
            const response = await deleteSupplier(id, restaurantId);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Supplier deleted" });
            fetchSuppliers(restaurantId);
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete",
                variant: "destructive",
            });
        }
    };

    const openEdit = (s: InventorySupplier) => {
        setEditingSupplier(s);
        setFormData({
            name: s.name,
            code: s.code || "",
            contact_person: s.contact_person || "",
            phone: s.phone || "",
            email: s.email || "",
            address: s.address || "",
            city: s.city || "",
            state: s.state || "",
            pincode: s.pincode || "",
            gstin: s.gstin || "",
            is_active: s.is_active ?? true,
        });
        setShowForm(true);
    };

    const filteredSuppliers = suppliers.filter(
        (s) =>
            s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (s.code || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
            (s.contact_person || "").toLowerCase().includes(searchTerm.toLowerCase())
    );

    const totalPages = Math.ceil(filteredSuppliers.length / itemsPerPage);
    const paginatedSuppliers = filteredSuppliers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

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
                            <Truck className="w-6 h-6 text-red-600" />
                        </div>
                        Supplier <span className="text-red-600">Master</span>
                    </h1>
                    <p className="text-slate-500 font-medium">Manage suppliers for purchase orders</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="outline"
                        onClick={() => setImportDialogOpen(true)}
                        className="rounded-xl border-slate-200"
                    >
                        <Upload className="w-4 h-4 mr-2" />
                        Import from Excel
                    </Button>
                    <Button
                        onClick={() => {
                            setEditingSupplier(null);
                            setFormData(defaultForm);
                            setShowForm(true);
                        }}
                        className="bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-500/20 rounded-xl"
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        Add Supplier
                    </Button>
                </div>
            </div>

            <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border border-slate-200 p-4 rounded-2xl shadow-sm">
                <div className="relative">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                        type="text"
                        placeholder="Search suppliers..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-11 h-11 bg-slate-50 border-slate-200 focus:bg-white focus:border-red-500 rounded-xl"
                    />
                </div>
            </div>

            {filteredSuppliers.length === 0 ? (
                <Card className="border-dashed border-2 border-slate-200 bg-slate-50/50">
                    <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                            <Sparkles className="w-8 h-8 text-slate-300" />
                        </div>
                        <h3 className="text-lg font-semibold text-slate-700 mb-2">No Suppliers Found</h3>
                        <p className="text-slate-500 max-w-sm mb-6">
                            Add suppliers to create purchase orders and track stock.
                        </p>
                        <Button variant="outline" onClick={() => setShowForm(true)}>
                            Add First Supplier
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-sm">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow className="hover:bg-transparent border-slate-200">
                                <TableHead className="font-semibold text-slate-700 h-12">Supplier Details</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Contact Person</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Phone</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Location</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Status</TableHead>
                                <TableHead className="text-right font-semibold text-slate-700 h-12">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {paginatedSuppliers.map((s) => (
                                <TableRow key={s.id} className="hover:bg-slate-50/50 transition-colors border-slate-100">
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 bg-slate-100 rounded-lg shrink-0">
                                                <Truck className="h-4 w-4 text-slate-500" />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-semibold text-slate-900 truncate">{s.name}</div>
                                                {s.code && <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">{s.code}</div>}
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-slate-600 font-medium">
                                        {s.contact_person || (
                                            <span className="text-slate-300 italic text-xs font-normal">Not added</span>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-slate-500 font-medium">
                                        {s.phone || (
                                            <span className="text-slate-300 italic text-xs font-normal">Not added</span>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-slate-500">
                                        {s.city || s.state ? (
                                            <div className="flex flex-col">
                                                <span className="font-medium text-slate-700">{s.city}</span>
                                                <span className="text-xs text-slate-400">{s.state}</span>
                                            </div>
                                        ) : (
                                            <span className="text-slate-300 italic text-xs">Not added</span>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            variant="outline"
                                            className={
                                                s.is_active
                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-medium"
                                                    : "bg-slate-50 text-slate-500 border-slate-200 font-medium"
                                            }
                                        >
                                            <div className={`w-1.5 h-1.5 rounded-full mr-1.5 ${s.is_active ? "bg-emerald-500" : "bg-slate-400"}`} />
                                            {s.is_active ? "Active" : "Inactive"}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-1">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openEdit(s)}
                                                className="h-9 w-9 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                            >
                                                <Edit className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => handleDelete(s.id)}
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
                            {Math.min(currentPage * itemsPerPage, filteredSuppliers.length)}
                        </span>{" "}
                        of <span className="text-slate-900">{filteredSuppliers.length}</span> suppliers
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

            {/* Add/Edit Supplier */}
            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editingSupplier ? "Edit Supplier" : "Add Supplier"}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div>
                            <Label>Name *</Label>
                            <Input
                                value={formData.name}
                                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                                placeholder="Supplier name"
                            />
                        </div>
                        <div>
                            <Label>Code</Label>
                            <Input
                                value={formData.code}
                                onChange={(e) => setFormData((p) => ({ ...p, code: e.target.value }))}
                                placeholder="e.g. SUP001"
                            />
                        </div>
                        <div>
                            <Label>Contact Person</Label>
                            <Input
                                value={formData.contact_person}
                                onChange={(e) => setFormData((p) => ({ ...p, contact_person: e.target.value }))}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label>Phone</Label>
                                <Input
                                    value={formData.phone}
                                    onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                                />
                            </div>
                            <div>
                                <Label>Email</Label>
                                <Input
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                                />
                            </div>
                        </div>
                        <div>
                            <Label>Address</Label>
                            <Textarea
                                value={formData.address}
                                onChange={(e) => setFormData((p) => ({ ...p, address: e.target.value }))}
                                rows={2}
                            />
                        </div>
                        <div className="grid grid-cols-3 gap-4">
                            <div>
                                <Label>City</Label>
                                <Input
                                    value={formData.city}
                                    onChange={(e) => setFormData((p) => ({ ...p, city: e.target.value }))}
                                />
                            </div>
                            <div>
                                <Label>State</Label>
                                <Input
                                    value={formData.state}
                                    onChange={(e) => setFormData((p) => ({ ...p, state: e.target.value }))}
                                />
                            </div>
                            <div>
                                <Label>Pincode</Label>
                                <Input
                                    value={formData.pincode}
                                    onChange={(e) => setFormData((p) => ({ ...p, pincode: e.target.value }))}
                                />
                            </div>
                        </div>
                        <div>
                            <Label>GSTIN</Label>
                            <Input
                                value={formData.gstin}
                                onChange={(e) => setFormData((p) => ({ ...p, gstin: e.target.value }))}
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
                            <Button onClick={handleSave} disabled={saving} className="flex-1 bg-red-600 hover:bg-red-700">
                                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Import Suppliers */}
            <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <FileSpreadsheet className="w-4 h-4 text-red-600" />
                            Import Suppliers from Excel
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="supplier_import_file">Excel file (.xlsx, .xls)</Label>
                            <Input
                                id="supplier_import_file"
                                type="file"
                                accept=".xlsx,.xls"
                                onChange={async (e) => {
                                    const selected = e.target.files?.[0] || null;
                                    setImportResult(null);
                                    setImportPreviewRows([]);
                                    setImportFile(selected);

                                    if (!selected) return;

                                    const ext = selected.name.split(".").pop()?.toLowerCase();
                                    if (!ext || !["xlsx", "xls"].includes(ext)) {
                                        toast({
                                            title: "Invalid file",
                                            description: "Please upload an Excel file (.xlsx or .xls).",
                                            variant: "destructive",
                                        });
                                        setImportFile(null);
                                        return;
                                    }

                                    setImportParsing(true);
                                    try {
                                        const data = await selected.arrayBuffer();
                                        const workbook = XLSX.read(data, { type: "array" });
                                        const sheetName = workbook.SheetNames[0];
                                        const sheet = workbook.Sheets[sheetName];

                                        const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 }) as any[][];
                                        if (!rows || rows.length === 0) {
                                            toast({
                                                title: "Empty sheet",
                                                description: "The selected sheet does not contain any data.",
                                                variant: "destructive",
                                            });
                                            return;
                                        }

                                        let dataRows = rows;
                                        let nameCol = 0;
                                        let phoneCol = 1;
                                        let gstCol = -1;
                                        let cityCol = -1;

                                        if (importHasHeader) {
                                            const headerRow = rows[0].map((v) =>
                                                String(v || "").toLowerCase().trim()
                                            );
                                            const findIndex = (candidates: string[]) =>
                                                headerRow.findIndex((h) =>
                                                    candidates.some((c) => h.includes(c))
                                                );

                                            const nameIdx = findIndex(["name", "supplier", "vendor", "party name"]);
                                            const phoneIdx = findIndex([
                                                "phone",
                                                "mobile",
                                                "contact no",
                                                "contact",
                                            ]);
                                            const gstIdx = findIndex(["gstin", "gst no", "gst number"]);
                                            const cityIdx = findIndex(["city"]);

                                            if (nameIdx >= 0) nameCol = nameIdx;
                                            if (phoneIdx >= 0) phoneCol = phoneIdx;
                                            if (gstIdx >= 0) gstCol = gstIdx;
                                            if (cityIdx >= 0) cityCol = cityIdx;

                                            dataRows = rows.slice(1);
                                        }

                                        const preview = dataRows
                                            .map((r) => ({
                                                name: String(r[nameCol] ?? "").trim(),
                                                phone: String(r[phoneCol] ?? "").trim(),
                                                gstin: gstCol >= 0 ? String(r[gstCol] ?? "").trim() : "",
                                                city: cityCol >= 0 ? String(r[cityCol] ?? "").trim() : "",
                                            }))
                                            .filter((r) => r.name.length > 0);

                                        if (preview.length === 0) {
                                            toast({
                                                title: "No valid rows",
                                                description: "Could not find any rows with a supplier name.",
                                                variant: "destructive",
                                            });
                                            return;
                                        }

                                        setImportPreviewRows(preview.slice(0, 20));
                                    } catch (error: any) {
                                        console.error("Supplier import parse error:", error);
                                        toast({
                                            title: "Parse error",
                                            description:
                                                error?.message || "Failed to read Excel file for suppliers.",
                                            variant: "destructive",
                                        });
                                    } finally {
                                        setImportParsing(false);
                                    }
                                }}
                            />
                        </div>
                        <div className="flex items-center justify-between py-2 border rounded-xl px-3 bg-slate-50">
                            <div className="space-y-0.5">
                                <Label className="text-sm font-medium">First row is header</Label>
                                <p className="text-xs text-slate-500">
                                    Turn off if your sheet does not have a header row.
                                </p>
                            </div>
                            <Switch
                                checked={importHasHeader}
                                onCheckedChange={setImportHasHeader}
                            />
                        </div>
                        {importParsing && (
                            <div className="flex items-center gap-2 text-sm text-slate-500">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Reading file...
                            </div>
                        )}
                        {importPreviewRows.length > 0 && (
                            <div className="space-y-2">
                                <p className="text-sm text-slate-500">
                                    Previewing first {importPreviewRows.length} rows. Name, Phone, GSTIN, and City
                                    columns will be used for import.
                                </p>
                                <div className="border rounded-xl max-h-64 overflow-auto text-sm">
                                    <table className="w-full text-left">
                                        <thead className="bg-slate-100 text-xs text-slate-600">
                                            <tr>
                                                <th className="px-3 py-2 border-b">#</th>
                                                <th className="px-3 py-2 border-b">Name</th>
                                                <th className="px-3 py-2 border-b">Phone</th>
                                                <th className="px-3 py-2 border-b">GSTIN</th>
                                                <th className="px-3 py-2 border-b">City</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {importPreviewRows.map((row, index) => (
                                                <tr key={index} className="border-b last:border-0">
                                                    <td className="px-3 py-1.5 text-xs text-slate-500">
                                                        {index + 1}
                                                    </td>
                                                    <td className="px-3 py-1.5">{row.name}</td>
                                                    <td className="px-3 py-1.5">{row.phone}</td>
                                                    <td className="px-3 py-1.5">{row.gstin}</td>
                                                    <td className="px-3 py-1.5">{row.city}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                        {importResult && (
                            <div className="space-y-2 text-sm">
                                <p className="text-slate-700">
                                    Imported{" "}
                                    <span className="font-semibold text-emerald-700">
                                        {importResult.importedCount}
                                    </span>{" "}
                                    suppliers. Skipped{" "}
                                    <span className="font-semibold text-amber-700">
                                        {importResult.skipped.length}
                                    </span>{" "}
                                    rows.
                                </p>
                                {importResult.skipped.length > 0 && (
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 text-amber-700 text-sm font-medium">
                                            <AlertCircle className="w-4 h-4" />
                                            Skipped rows (showing up to 20)
                                        </div>
                                        <div className="border rounded-xl max-h-40 overflow-auto bg-amber-50/40">
                                            <table className="w-full text-left text-xs">
                                                <thead className="bg-amber-100 text-amber-800">
                                                    <tr>
                                                        <th className="px-3 py-2 border-b">Name</th>
                                                        <th className="px-3 py-2 border-b">Phone</th>
                                                        <th className="px-3 py-2 border-b">GSTIN</th>
                                                        <th className="px-3 py-2 border-b">Reason</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {importResult.skipped.slice(0, 20).map((s, index) => (
                                                        <tr key={index} className="border-b last:border-0">
                                                            <td className="px-3 py-1.5">{s.row?.name}</td>
                                                            <td className="px-3 py-1.5">{s.row?.phone}</td>
                                                            <td className="px-3 py-1.5">{s.row?.gstin}</td>
                                                            <td className="px-3 py-1.5 text-amber-800">
                                                                {s.reason}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                        <div className="flex gap-2 pt-2 justify-end">
                            <Button
                                variant="outline"
                                onClick={() => setImportDialogOpen(false)}
                                className="rounded-xl"
                            >
                                Close
                            </Button>
                            <Button
                                onClick={async () => {
                                    if (!restaurantId) return;
                                    if (!importFile) {
                                        toast({
                                            title: "No file selected",
                                            description: "Please choose an Excel file before importing.",
                                            variant: "destructive",
                                        });
                                        return;
                                    }
                                    setImporting(true);
                                    try {
                                        const data = await importFile.arrayBuffer();
                                        const workbook = XLSX.read(data, { type: "array" });
                                        const sheetName = workbook.SheetNames[0];
                                        const sheet = workbook.Sheets[sheetName];
                                        const rows = XLSX.utils.sheet_to_json<any[]>(sheet, {
                                            header: 1,
                                        }) as any[][];

                                        if (!rows || rows.length === 0) {
                                            throw new Error(
                                                "The selected sheet does not contain any data."
                                            );
                                        }

                                        let dataRows = rows;
                                        let nameCol = 0;
                                        let phoneCol = 1;
                                        let gstCol = -1;
                                        let cityCol = -1;
                                        let contactCol = -1;
                                        let emailCol = -1;
                                        let addressCol = -1;
                                        let stateCol = -1;
                                        let pincodeCol = -1;

                                        if (importHasHeader) {
                                            const headerRow = rows[0].map((v) =>
                                                String(v || "").toLowerCase().trim()
                                            );
                                            const findIndex = (candidates: string[]) =>
                                                headerRow.findIndex((h) =>
                                                    candidates.some((c) => h.includes(c))
                                                );

                                            const nameIdx = findIndex(["name", "supplier", "vendor", "party name"]);
                                            const phoneIdx = findIndex([
                                                "phone",
                                                "mobile",
                                                "contact no",
                                                "contact",
                                            ]);
                                            const gstIdx = findIndex(["gstin", "gst no", "gst number"]);
                                            const cityIdx = findIndex(["city"]);
                                            const contactIdx = findIndex([
                                                "contact person",
                                                "contact name",
                                                "person",
                                            ]);
                                            const emailIdx = findIndex(["email", "mail"]);
                                            const addressIdx = findIndex(["address", "addr"]);
                                            const stateIdx = findIndex(["state"]);
                                            const pincodeIdx = findIndex(["pincode", "pin", "zip"]);

                                            if (nameIdx >= 0) nameCol = nameIdx;
                                            if (phoneIdx >= 0) phoneCol = phoneIdx;
                                            if (gstIdx >= 0) gstCol = gstIdx;
                                            if (cityIdx >= 0) cityCol = cityIdx;
                                            if (contactIdx >= 0) contactCol = contactIdx;
                                            if (emailIdx >= 0) emailCol = emailIdx;
                                            if (addressIdx >= 0) addressCol = addressIdx;
                                            if (stateIdx >= 0) stateCol = stateIdx;
                                            if (pincodeIdx >= 0) pincodeCol = pincodeIdx;

                                            dataRows = rows.slice(1);
                                        }

                                        const payload = dataRows
                                            .map((r) => ({
                                                name: String(r[nameCol] ?? "").trim(),
                                                contact_person:
                                                    contactCol >= 0
                                                        ? String(r[contactCol] ?? "").trim()
                                                        : undefined,
                                                phone: String(r[phoneCol] ?? "").trim() || undefined,
                                                email:
                                                    emailCol >= 0
                                                        ? String(r[emailCol] ?? "").trim()
                                                        : undefined,
                                                address:
                                                    addressCol >= 0
                                                        ? String(r[addressCol] ?? "").trim()
                                                        : undefined,
                                                city:
                                                    cityCol >= 0
                                                        ? String(r[cityCol] ?? "").trim()
                                                        : undefined,
                                                state:
                                                    stateCol >= 0
                                                        ? String(r[stateCol] ?? "").trim()
                                                        : undefined,
                                                pincode:
                                                    pincodeCol >= 0
                                                        ? String(r[pincodeCol] ?? "").trim()
                                                        : undefined,
                                                gstin:
                                                    gstCol >= 0
                                                        ? String(r[gstCol] ?? "").trim()
                                                        : undefined,
                                            }))
                                            .filter((row) => row.name.length > 0);

                                        if (payload.length === 0) {
                                            throw new Error(
                                                "No valid rows to import (missing supplier names)."
                                            );
                                        }

                                        const response = await importSuppliers(payload, restaurantId);
                                        if (!response.success || !response.data) {
                                            throw new Error(response.error || "Import failed");
                                        }

                                        setImportResult(response.data);
                                        toast({
                                            title: "Import complete",
                                            description: `Imported ${response.data.importedCount} suppliers. Skipped ${response.data.skipped.length} rows.`,
                                        });

                                        await fetchSuppliers(restaurantId);
                                    } catch (error: any) {
                                        console.error("Supplier import error:", error);
                                        toast({
                                            title: "Import failed",
                                            description:
                                                error?.message ||
                                                "Failed to import suppliers from Excel.",
                                            variant: "destructive",
                                        });
                                    } finally {
                                        setImporting(false);
                                    }
                                }}
                                disabled={!importFile || importing || importParsing}
                                className="bg-red-600 hover:bg-red-700 text-white rounded-xl"
                            >
                                {importing && (
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                )}
                                Start Import
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};

const SupplierMaster = () => (
    <POSPermissionGuard module="pos_inventory_masters">
        <SupplierMasterContent />
    </POSPermissionGuard>
);

export default SupplierMaster;
