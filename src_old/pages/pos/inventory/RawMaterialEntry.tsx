import React, { useState, useEffect, useCallback } from "react";
import { Plus, Edit, Trash2, Search, Package, Loader2, Sparkles, Upload, FileSpreadsheet, AlertCircle, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { SearchableSelect } from "@/components/ui/searchable-select";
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
    getRawMaterials,
    createRawMaterial,
    updateRawMaterial,
    deleteRawMaterial,
    getUnits,
    addStock,
    getRawMaterialStatement,
    importRawMaterials,
    RawMaterialImportResult,
    InventoryRawMaterial,
    InventoryUnit,
    RawMaterialStatementResponse,
} from "@/services/inventoryApi";
import * as XLSX from "xlsx";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const quantityFormatter = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

const RawMaterialEntryContent = () => {
    const [materials, setMaterials] = useState<InventoryRawMaterial[]>([]);
    const [units, setUnits] = useState<InventoryUnit[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingMaterial, setEditingMaterial] = useState<InventoryRawMaterial | null>(null);
    const [formData, setFormData] = useState({
        name: "",
        code: "",
        description: "",
        unit_id: "",
        min_stock: 0,
        reorder_level: 0,
        opening_stock: 0,
        current_stock: 0,
        is_active: true,
    });
    const [saving, setSaving] = useState(false);
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    // Import state
    const [importDialogOpen, setImportDialogOpen] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [importHasHeader, setImportHasHeader] = useState(true);
    const [importPreviewRows, setImportPreviewRows] = useState<{ name: string; unit: string }[]>([]);
    const [importParsing, setImportParsing] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState<RawMaterialImportResult | null>(null);

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    // Add stock state
    const [stockDialogOpen, setStockDialogOpen] = useState(false);
    const [stockMaterial, setStockMaterial] = useState<InventoryRawMaterial | null>(null);
    const [stockQty, setStockQty] = useState<number>(0);
    const [stockNotes, setStockNotes] = useState<string>("");
    const [stockSaving, setStockSaving] = useState(false);
    const [statementDialogOpen, setStatementDialogOpen] = useState(false);
    const [statementMaterial, setStatementMaterial] = useState<InventoryRawMaterial | null>(null);
    const [statementData, setStatementData] = useState<RawMaterialStatementResponse | null>(null);
    const [statementLoading, setStatementLoading] = useState(false);
    const [statementFromDate, setStatementFromDate] = useState(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    });
    const [statementToDate, setStatementToDate] = useState(() => new Date().toISOString().slice(0, 10));

    const fetchMaterials = useCallback(
        async (restId: string) => {
            try {
                setLoading(true);
                const [matRes, unitRes] = await Promise.all([
                    getRawMaterials(restId),
                    getUnits(restId),
                ]);
                if (matRes.success && matRes.data) setMaterials(matRes.data);
                else throw new Error(matRes.error);
                if (unitRes.success && unitRes.data) setUnits(unitRes.data);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch",
                    variant: "destructive",
                });
                setMaterials([]);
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
            fetchMaterials(data.id);
        }
    }, [fetchMaterials]);

    const handleSave = async () => {
        if (!formData.name.trim()) {
            toast({ title: "Error", description: "Name is required", variant: "destructive" });
            return;
        }
        if (!formData.unit_id) {
            toast({ title: "Error", description: "Unit is required", variant: "destructive" });
            return;
        }
        if (!restaurantId) return;
        setSaving(true);
        try {
            const basePayload = {
                name: formData.name.trim(),
                code: formData.code.trim() || undefined,
                description: formData.description.trim() || undefined,
                unit_id: formData.unit_id,
                min_stock: Number(formData.min_stock) || 0,
                reorder_level: Number(formData.reorder_level) || 0,
                is_active: formData.is_active,
                current_stock: Number(formData.current_stock) || 0,
            };

            const createPayload = {
                ...basePayload,
                opening_stock: Number(formData.opening_stock) || 0,
            };

            const response = editingMaterial
                ? await updateRawMaterial(editingMaterial.id, basePayload, restaurantId)
                : await createRawMaterial(createPayload, restaurantId);
            if (!response.success) throw new Error(response.error);
            toast({
                title: "Success",
                description: editingMaterial ? "Raw material updated" : "Raw material created",
            });
            fetchMaterials(restaurantId);
            setShowForm(false);
            setEditingMaterial(null);
            setFormData({
                name: "",
                code: "",
                description: "",
                unit_id: "",
                min_stock: 0,
                reorder_level: 0,
                opening_stock: 0,
                current_stock: 0,
                is_active: true,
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

    const handleOpenStockDialog = (m: InventoryRawMaterial) => {
        setStockMaterial(m);
        setStockQty(0);
        setStockNotes("");
        setStockDialogOpen(true);
    };

    const handleAddStock = async () => {
        if (!restaurantId || !stockMaterial) return;
        if (stockQty <= 0) {
            toast({ title: "Error", description: "Quantity must be greater than zero", variant: "destructive" });
            return;
        }
        setStockSaving(true);
        try {
            const res = await addStock(
                {
                    raw_material_id: stockMaterial.id,
                    quantity: stockQty,
                    notes: stockNotes || `Manual stock addition for ${stockMaterial.name}`,
                },
                restaurantId
            );
            if (!res.success) throw new Error(res.error);
            toast({ title: "Stock added", description: "Stock updated successfully" });
            if (restaurantId) {
                fetchMaterials(restaurantId);
            }
            setStockDialogOpen(false);
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.message || "Failed to add stock",
                variant: "destructive",
            });
        } finally {
            setStockSaving(false);
        }
    };

    const formatCurrency = (value: number) => currencyFormatter.format(Number(value || 0));
    const formatQuantity = (value: number) => quantityFormatter.format(Number(value || 0));

    const fetchStatement = useCallback(
        async (material: InventoryRawMaterial, dateRange?: { fromDate?: string; toDate?: string }) => {
            if (!restaurantId) return;
            setStatementLoading(true);
            try {
                const response = await getRawMaterialStatement(material.id, restaurantId, {
                    from_date: dateRange?.fromDate || undefined,
                    to_date: dateRange?.toDate || undefined,
                });
                if (!response.success || !response.data) {
                    throw new Error(response.error || "Failed to fetch material statement");
                }
                setStatementData(response.data);
            } catch (error: unknown) {
                toast({
                    title: "Error",
                    description: error instanceof Error ? error.message : "Failed to fetch material statement",
                    variant: "destructive",
                });
                setStatementData(null);
            } finally {
                setStatementLoading(false);
            }
        },
        [restaurantId, toast]
    );

    const handleOpenStatement = (material: InventoryRawMaterial) => {
        setStatementMaterial(material);
        setStatementDialogOpen(true);
        fetchStatement(material, { fromDate: statementFromDate, toDate: statementToDate });
    };

    const parseImportFile = async (f: File, header: boolean) => {
        setImportParsing(true);
        setImportPreviewRows([]);
        try {
            const data = await f.arrayBuffer();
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
            let unitCol = 1;

            if (header) {
                const headerRow = rows[0].map((v) => String(v || "").toLowerCase().trim());
                const nameCandidates = ["name", "item", "material", "raw material", "item name"];
                const unitCandidates = ["unit", "uom", "units"];

                const findIndex = (candidates: string[]) =>
                    headerRow.findIndex((h) => candidates.some((c) => h.includes(c)));

                const detectedName = findIndex(nameCandidates);
                const detectedUnit = findIndex(unitCandidates);

                if (detectedName >= 0) nameCol = detectedName;
                if (detectedUnit >= 0) unitCol = detectedUnit;

                dataRows = rows.slice(1);
            }

            const parsed = dataRows
                .map((r) => ({
                    name: String(r[nameCol] ?? "").trim(),
                    unit: String(r[unitCol] ?? "").trim(),
                }))
                .filter((r) => r.name.length > 0);

            if (parsed.length === 0) {
                toast({
                    title: "No valid rows",
                    description: "Could not find any rows with a name value.",
                    variant: "destructive",
                });
                return;
            }

            setImportPreviewRows(parsed.slice(0, 20));
        } catch (error: any) {
            console.error("Error parsing Excel:", error);
            toast({
                title: "Parse error",
                description: error?.message || "Failed to read Excel file.",
                variant: "destructive",
            });
        } finally {
            setImportParsing(false);
        }
    };

    const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

        await parseImportFile(selected, importHasHeader);
    };

    const handleImportHasHeaderToggle = async (checked: boolean) => {
        setImportHasHeader(checked);
        if (importFile) {
            await parseImportFile(importFile, checked);
        }
    };

    const handleRunImport = async () => {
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
            const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 }) as any[][];

            if (!rows || rows.length === 0) {
                throw new Error("The selected sheet does not contain any data.");
            }

            let dataRows = rows;
            let nameCol = 0;
            let unitCol = 1;

            if (importHasHeader) {
                const headerRow = rows[0].map((v) => String(v || "").toLowerCase().trim());
                const nameCandidates = ["name", "item", "material", "raw material", "item name"];
                const unitCandidates = ["unit", "uom", "units"];

                const findIndex = (candidates: string[]) =>
                    headerRow.findIndex((h) => candidates.some((c) => h.includes(c)));

                const detectedName = findIndex(nameCandidates);
                const detectedUnit = findIndex(unitCandidates);

                if (detectedName >= 0) nameCol = detectedName;
                if (detectedUnit >= 0) unitCol = detectedUnit;

                dataRows = rows.slice(1);
            }

            const payload = dataRows
                .map((r) => ({
                    name: String(r[nameCol] ?? "").trim(),
                    unit: String(r[unitCol] ?? "").trim(),
                }))
                .filter((r) => r.name.length > 0);

            if (payload.length === 0) {
                throw new Error("No valid rows to import (missing names).");
            }

            const response = await importRawMaterials(payload, restaurantId);
            if (!response.success || !response.data) {
                throw new Error(response.error || "Import failed");
            }

            setImportResult(response.data);
            toast({
                title: "Import complete",
                description: `Imported ${response.data.importedCount} materials. Skipped ${response.data.skipped.length} rows.`,
            });

            await fetchMaterials(restaurantId);
        } catch (error: any) {
            console.error("Import error:", error);
            toast({
                title: "Import failed",
                description: error?.message || "Failed to import raw materials.",
                variant: "destructive",
            });
        } finally {
            setImporting(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Are you sure you want to delete this raw material?")) return;
        if (!restaurantId) return;
        try {
            const response = await deleteRawMaterial(id, restaurantId);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Raw material deleted" });
            fetchMaterials(restaurantId);
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete",
                variant: "destructive",
            });
        }
    };

    const openEdit = (m: InventoryRawMaterial) => {
        setEditingMaterial(m);
        setFormData({
            name: m.name,
            code: m.code || "",
            description: m.description || "",
            unit_id: m.unit_id,
            min_stock: m.min_stock ?? 0,
            reorder_level: m.reorder_level ?? 0,
            // Opening stock is only used at creation time, keep as 0 when editing
            opening_stock: 0,
            current_stock: m.current_stock ?? 0,
            is_active: m.is_active ?? true,
        });
        setShowForm(true);
    };

    const filteredMaterials = materials.filter(
        (m) =>
            m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (m.code || "").toLowerCase().includes(searchTerm.toLowerCase())
    );

    const totalPages = Math.ceil(filteredMaterials.length / itemsPerPage);
    const paginatedMaterials = filteredMaterials.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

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
                            <Package className="w-6 h-6 text-red-600" />
                        </div>
                        Raw Material <span className="text-red-600">Entry</span>
                    </h1>
                    <p className="text-slate-500 font-medium">Manage raw materials for recipes and stock</p>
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
                            setEditingMaterial(null);
                            setFormData({
                                name: "",
                                code: "",
                                description: "",
                                unit_id: "",
                                min_stock: 0,
                                reorder_level: 0,
                                opening_stock: 0,
                                current_stock: 0,
                                is_active: true,
                            });
                            setShowForm(true);
                        }}
                        className="bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-500/20 rounded-xl"
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        Add Raw Material
                    </Button>
                </div>
            </div>

            <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border border-slate-200 p-4 rounded-2xl shadow-sm">
                <div className="relative">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                        type="text"
                        placeholder="Search raw materials..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-11 h-11 bg-slate-50 border-slate-200 focus:bg-white focus:border-red-500 rounded-xl"
                    />
                </div>
            </div>

            {filteredMaterials.length === 0 ? (
                <Card className="border-dashed border-2 border-slate-200 bg-slate-50/50">
                    <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                            <Sparkles className="w-8 h-8 text-slate-300" />
                        </div>
                        <h3 className="text-lg font-semibold text-slate-700 mb-2">No Raw Materials Found</h3>
                        <p className="text-slate-500 max-w-sm mb-6">
                            Add raw materials first. Ensure you have created units in Unit Master.
                        </p>
                        <Button variant="outline" onClick={() => setShowForm(true)}>
                            Add First Raw Material
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-sm">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow className="hover:bg-transparent border-slate-200">
                                <TableHead className="font-semibold text-slate-700 h-12">Material Details</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Unit</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Stock Levels (Low/Reorder)</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Current Stock</TableHead>
                                <TableHead className="font-semibold text-slate-700 h-12">Status</TableHead>
                                <TableHead className="text-right font-semibold text-slate-700 h-12">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {paginatedMaterials.map((m) => (
                                <TableRow key={m.id} className="hover:bg-slate-50/50 transition-colors border-slate-100">
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 bg-slate-100 rounded-lg shrink-0">
                                                <Package className="h-4 w-4 text-slate-500" />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-semibold text-slate-900 truncate">{m.name}</div>
                                                {m.code && <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">{m.code}</div>}
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="secondary" className="bg-slate-100 text-slate-700 hover:bg-slate-100 border-none">
                                            {m.inventory_units?.name || "—"}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2 text-sm">
                                            <div className="flex flex-col">
                                                <span className="text-slate-400 text-[10px] font-bold uppercase tracking-tight">Low</span>
                                                <span className="font-medium text-slate-700">{m.min_stock}</span>
                                            </div>
                                            <div className="w-px h-6 bg-slate-100 mx-1" />
                                            <div className="flex flex-col">
                                                <span className="text-slate-400 text-[10px] font-bold uppercase tracking-tight">Reorder</span>
                                                <span className="font-medium text-slate-700">{m.reorder_level}</span>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-col">
                                            <span className={`text-lg font-bold ${(m.current_stock ?? 0) <= (m.min_stock ?? 0) ? "text-red-500" : "text-slate-900"}`}>
                                                {m.current_stock ?? 0}
                                            </span>
                                            {(m.current_stock ?? 0) <= (m.min_stock ?? 0) && (
                                                <span className="text-[10px] text-red-400 font-semibold animate-pulse uppercase">Low Stock</span>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            variant="outline"
                                            className={
                                                m.is_active
                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-medium"
                                                    : "bg-slate-50 text-slate-500 border-slate-200 font-medium"
                                            }
                                        >
                                            <div className={`w-1.5 h-1.5 rounded-full mr-1.5 ${m.is_active ? "bg-emerald-500" : "bg-slate-400"}`} />
                                            {m.is_active ? "Active" : "Inactive"}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-1">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleOpenStockDialog(m)}
                                                className="h-9 px-3 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors font-medium text-xs"
                                            >
                                                <Plus className="h-3.5 w-3.5 mr-1" /> Stock
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleOpenStatement(m)}
                                                className="h-9 px-3 text-slate-600 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors font-medium text-xs"
                                            >
                                                <History className="h-3.5 w-3.5 mr-1" /> History
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openEdit(m)}
                                                className="h-9 w-9 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                            >
                                                <Edit className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => handleDelete(m.id)}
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
                            {Math.min(currentPage * itemsPerPage, filteredMaterials.length)}
                        </span>{" "}
                        of <span className="text-slate-900">{filteredMaterials.length}</span> materials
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

            {/* Add/Edit Raw Material */}
            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingMaterial ? "Edit Raw Material" : "Add Raw Material"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div>
                            <Label>Name *</Label>
                            <Input
                                value={formData.name}
                                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                                placeholder="e.g. Rice"
                            />
                        </div>
                        <div>
                            <Label>Code</Label>
                            <Input
                                value={formData.code}
                                onChange={(e) => setFormData((p) => ({ ...p, code: e.target.value }))}
                                placeholder="e.g. RM001"
                            />
                        </div>
                        <div>
                            <Label>Unit *</Label>
                            <SearchableSelect
                                value={formData.unit_id}
                                onValueChange={(v) => setFormData((p) => ({ ...p, unit_id: v }))}
                                options={units.map((u) => ({
                                    value: u.id,
                                    label: `${u.name}${u.code ? ` (${u.code})` : ""}`,
                                    keywords: `${u.name} ${u.code || ""}`,
                                }))}
                                placeholder="Select unit"
                                searchPlaceholder="Search units..."
                                emptyMessage="No unit found."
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
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label>Low Stock</Label>
                                <Input
                                    type="number"
                                    min={0}
                                    value={formData.min_stock}
                                    onChange={(e) =>
                                        setFormData((p) => ({ ...p, min_stock: Number(e.target.value) || 0 }))
                                    }
                                />
                            </div>
                            <div>
                                <Label>Reorder Level</Label>
                                <Input
                                    type="number"
                                    min={0}
                                    value={formData.reorder_level}
                                    onChange={(e) =>
                                        setFormData((p) => ({ ...p, reorder_level: Number(e.target.value) || 0 }))
                                    }
                                />
                            </div>
                        </div>
                        {!editingMaterial && (
                            <div>
                                <Label>Opening Stock</Label>
                                <Input
                                    type="number"
                                    min={0}
                                    step={0.01}
                                    value={formData.opening_stock}
                                    onChange={(e) =>
                                        setFormData((p) => ({
                                            ...p,
                                            opening_stock: Number(e.target.value) || 0,
                                        }))
                                    }
                                    placeholder="Initial quantity when starting inventory"
                                />
                            </div>
                        )}
                        {editingMaterial && (
                            <div>
                                <Label>Current Stock</Label>
                                <Input
                                    type="number"
                                    min={0}
                                    step={0.01}
                                    value={formData.current_stock}
                                    onChange={(e) =>
                                        setFormData((p) => ({
                                            ...p,
                                            current_stock: Number(e.target.value) || 0,
                                        }))
                                    }
                                    placeholder="Adjust current stock quantity"
                                />
                            </div>
                        )}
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

            {/* Import Raw Materials */}
            <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <FileSpreadsheet className="w-4 h-4 text-red-600" />
                            Import Raw Materials from Excel
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="import_file">Excel file (.xlsx, .xls)</Label>
                            <Input
                                id="import_file"
                                type="file"
                                accept=".xlsx,.xls"
                                onChange={handleImportFileChange}
                            />
                        </div>
                        <div className="flex items-center justify-between py-2 border rounded-xl px-3 bg-slate-50">
                            <div className="space-y-0.5">
                                <Label className="text-sm font-medium">First row is header</Label>
                                <p className="text-xs text-slate-500">
                                    Turn off if your sheet does not have a header row.
                                </p>
                            </div>
                            <Switch checked={importHasHeader} onCheckedChange={handleImportHasHeaderToggle} />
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
                                    Previewing first {importPreviewRows.length} rows. Name and Unit columns will be
                                    used for import.
                                </p>
                                <div className="border rounded-xl max-h-64 overflow-auto text-sm">
                                    <table className="w-full text-left">
                                        <thead className="bg-slate-100 text-xs text-slate-600">
                                            <tr>
                                                <th className="px-3 py-2 border-b">#</th>
                                                <th className="px-3 py-2 border-b">Name</th>
                                                <th className="px-3 py-2 border-b">Unit</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {importPreviewRows.map((row, index) => (
                                                <tr key={index} className="border-b last:border-0">
                                                    <td className="px-3 py-1.5 text-xs text-slate-500">
                                                        {index + 1}
                                                    </td>
                                                    <td className="px-3 py-1.5">{row.name}</td>
                                                    <td className="px-3 py-1.5">{row.unit}</td>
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
                                    materials. Skipped{" "}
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
                                                        <th className="px-3 py-2 border-b">Unit</th>
                                                        <th className="px-3 py-2 border-b">Reason</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {importResult.skipped.slice(0, 20).map((s, index) => (
                                                        <tr key={index} className="border-b last:border-0">
                                                            <td className="px-3 py-1.5">{s.row.name}</td>
                                                            <td className="px-3 py-1.5">{s.row.unit}</td>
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
                                onClick={handleRunImport}
                                disabled={!importFile || importing || importParsing}
                                className="bg-red-600 hover:bg-red-700 text-white rounded-xl"
                            >
                                {importing && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                                Start Import
                            </Button>
                        </div>
                        <p className="text-xs text-slate-500">
                            Note: This import only creates master records. Stock quantities remain zero and should be
                            managed via Purchase or Add Stock options.
                        </p>
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog open={statementDialogOpen} onOpenChange={setStatementDialogOpen}>
                <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden">
                    <DialogHeader>
                        <DialogTitle>
                            {statementMaterial ? `${statementMaterial.name} Statement` : "Material Statement"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 overflow-y-auto pr-2 max-h-[78vh]">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                            <div className="space-y-1">
                                <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">From</Label>
                                <Input
                                    type="date"
                                    value={statementFromDate}
                                    onChange={(e) => setStatementFromDate(e.target.value)}
                                    className="h-9"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">To</Label>
                                <Input
                                    type="date"
                                    value={statementToDate}
                                    onChange={(e) => setStatementToDate(e.target.value)}
                                    className="h-9"
                                />
                            </div>
                            <div className="md:col-span-2 flex items-end gap-2">
                                <Button
                                    variant="outline"
                                    className="h-9"
                                    onClick={() =>
                                        statementMaterial &&
                                        fetchStatement(statementMaterial, {
                                            fromDate: statementFromDate,
                                            toDate: statementToDate,
                                        })
                                    }
                                    disabled={statementLoading || !statementMaterial}
                                >
                                    {statementLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <History className="w-4 h-4 mr-2" />}
                                    Apply Statement Range
                                </Button>
                            </div>
                        </div>

                        {statementLoading && !statementData ? (
                            <div className="py-16 text-center text-slate-500">
                                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                                Loading statement...
                            </div>
                        ) : statementData ? (
                            <>
                                <div className="border rounded-xl overflow-hidden">
                                    <div className="px-4 py-3 border-b bg-slate-50/70">
                                        <p className="text-sm font-semibold text-slate-900">Statement Ledger</p>
                                        <p className="text-xs text-slate-500">Credit adds stock, debit consumes stock, balance is running stock after each movement.</p>
                                    </div>
                                    <div className="max-h-[420px] overflow-auto">
                                        <Table>
                                            <TableHeader className="bg-slate-50 sticky top-0 z-10">
                                                <TableRow>
                                                    <TableHead>Date</TableHead>
                                                    <TableHead>Source</TableHead>
                                                    <TableHead>Description</TableHead>
                                                    <TableHead className="text-right">Credit</TableHead>
                                                    <TableHead className="text-right">Debit</TableHead>
                                                    <TableHead className="text-right">Balance</TableHead>
                                                    <TableHead className="text-right">Amount</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {statementLoading && (
                                                    <TableRow>
                                                        <TableCell colSpan={7} className="py-4 text-center text-slate-500">
                                                            <span className="inline-flex items-center gap-2">
                                                                <Loader2 className="w-4 h-4 animate-spin" />
                                                                Refreshing statement...
                                                            </span>
                                                        </TableCell>
                                                    </TableRow>
                                                )}
                                                {statementData.transactions.length === 0 ? (
                                                    <TableRow>
                                                        <TableCell colSpan={7} className="py-8 text-center text-slate-500">
                                                            No transactions found for this period.
                                                        </TableCell>
                                                    </TableRow>
                                                ) : (
                                                    statementData.transactions.map((transaction) => (
                                                        <TableRow key={transaction.id}>
                                                            <TableCell>{new Date(transaction.created_at).toLocaleString()}</TableCell>
                                                            <TableCell>
                                                                <Badge variant="outline" className="border-slate-200 text-slate-600">
                                                                    {transaction.source}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell>
                                                                <div className="space-y-1">
                                                                    <p className="font-medium text-slate-900">{transaction.description}</p>
                                                                    <p className="text-xs text-slate-500">
                                                                        {transaction.reference_number || "-"}
                                                                        {transaction.supplier_name ? ` | ${transaction.supplier_name}` : ""}
                                                                        {transaction.assigned_to_name ? ` | ${transaction.assigned_to_name}` : ""}
                                                                        {transaction.department_name ? ` | ${transaction.department_name}` : ""}
                                                                    </p>
                                                                </div>
                                                            </TableCell>
                                                            <TableCell className="text-right text-emerald-700 font-medium">{formatQuantity(transaction.credit_qty)}</TableCell>
                                                            <TableCell className="text-right text-rose-700 font-medium">{formatQuantity(transaction.debit_qty)}</TableCell>
                                                            <TableCell className="text-right font-semibold text-slate-900">{formatQuantity(transaction.balance_after)}</TableCell>
                                                            <TableCell className="text-right">{transaction.amount != null ? formatCurrency(transaction.amount) : "-"}</TableCell>
                                                        </TableRow>
                                                    ))
                                                )}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="py-10 text-center text-slate-500">
                                Select a material and date range to view statement history.
                            </div>
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* Add Stock Dialog */}
            <Dialog open={stockDialogOpen} onOpenChange={setStockDialogOpen}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>
                            Add Stock{" "}
                            {stockMaterial ? `for ${stockMaterial.name}` : ""}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div>
                            <Label>Quantity</Label>
                            <Input
                                type="number"
                                min={0}
                                step={0.01}
                                value={stockQty}
                                onChange={(e) => setStockQty(Number(e.target.value) || 0)}
                            />
                        </div>
                        <div>
                            <Label>Notes</Label>
                            <Input
                                value={stockNotes}
                                onChange={(e) => setStockNotes(e.target.value)}
                                placeholder="Optional notes"
                            />
                        </div>
                        <div className="flex gap-2 pt-2">
                            <Button
                                variant="outline"
                                onClick={() => setStockDialogOpen(false)}
                                className="flex-1"
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handleAddStock}
                                disabled={stockSaving}
                                className="flex-1 bg-red-600 hover:bg-red-700"
                            >
                                {stockSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add Stock"}
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};

const RawMaterialEntry = () => (
    <POSPermissionGuard module="pos_inventory_masters">
        <RawMaterialEntryContent />
    </POSPermissionGuard>
);

export default RawMaterialEntry;
