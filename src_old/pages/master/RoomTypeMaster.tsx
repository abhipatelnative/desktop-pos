import React, { useState, useEffect } from "react";
import {
    Plus,
    Edit,
    Trash2,
    Search,
    Eye,
    X,
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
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
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import RoomTypeMasterForm from "@/components/master-tables/RoomTypeMasterForm";
import { PermissionGuard } from "@/components/PermissionGuard";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

interface MasterGroup {
    id: string;
    name: string;
}

interface RoomTypeMaster {
    id: string;
    name: string;
    code: string;
    description?: string;
    base_occupancy: number;
    max_occupancy: number;
    extra_bed_capacity: number;
    extra_bed_charge: number;
    bed_type?: string;
    bed_count: number;
    price: number;
    is_active: boolean;
    created_at: string;
    master_property_id?: string | null;
    master_properties?: { name: string } | null;
}

const RoomTypeMaster = () => {
    const [roomTypeMasters, setRoomTypeMasters] = useState<RoomTypeMaster[]>([]);
    const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
    const [selectedMasterGroup, setSelectedMasterGroup] = useState<string>("all");
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingRoomTypeMaster, setEditingRoomTypeMaster] = useState<RoomTypeMaster | null>(null);
    const [viewingRoomTypeMaster, setViewingRoomTypeMaster] = useState<RoomTypeMaster | null>(null);
    const [deletingRoomTypeMaster, setDeletingRoomTypeMaster] = useState<RoomTypeMaster | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [itemsPerPage] = useState(12);
    const { toast } = useToast();

    useEffect(() => {
        fetchMasterGroups();
    }, []);

    const fetchMasterGroups = async () => {
        try {
            const { data, error } = await supabase
                .from("master_properties")
                .select("id, name")
                .eq("is_active", true)
                .eq("is_deleted", false)
                .order("name", { ascending: true });

            if (error) throw error;
            setMasterGroups(data || []);
        } catch (error) {
            console.error("Error fetching master groups:", error);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchTerm(searchTerm);
        }, 500);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    useEffect(() => {
        fetchRoomTypeMasters();
    }, [currentPage, debouncedSearchTerm, selectedMasterGroup]);

    useEffect(() => {
        setCurrentPage(1);
    }, [debouncedSearchTerm, selectedMasterGroup]);

    const fetchRoomTypeMasters = async () => {
        try {
            setLoading(true);

            let query = supabase
                .from("room_type_master")
                .select("*, master_properties(name)", { count: "exact" })
                .eq("is_deleted", false)
                .order("created_at", { ascending: false });

            if (selectedMasterGroup !== "all") {
                query = query.eq("master_property_id", selectedMasterGroup);
            }

            if (debouncedSearchTerm.trim()) {
                const searchPattern = `%${debouncedSearchTerm.trim()}%`;
                query = query.or(
                    `name.ilike.${searchPattern},code.ilike.${searchPattern},bed_type.ilike.${searchPattern}`
                );
            }

            const startRange = (currentPage - 1) * itemsPerPage;
            const endRange = startRange + itemsPerPage - 1;
            query = query.range(startRange, endRange);

            const { data, error, count } = await query;

            if (error) throw error;
            setRoomTypeMasters(data || []);
            setTotalCount(count || 0);
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to fetch room type masters",
                variant: "destructive",
            });
            setRoomTypeMasters([]);
            setTotalCount(0);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!deletingRoomTypeMaster) return;

        try {
            const { error } = await supabase
                .from("room_type_master")
                .update({ is_deleted: true })
                .eq("id", deletingRoomTypeMaster.id);

            if (error) throw error;

            toast({
                title: "Success",
                description: "Room type master deleted successfully",
            });
            fetchRoomTypeMasters();
            setDeletingRoomTypeMaster(null);
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to delete room type master",
                variant: "destructive",
            });
        }
    };

    const totalPages = Math.ceil(totalCount / itemsPerPage);

    return (
        <PermissionGuard module="Room_type" action="view">
            <div className="mx-auto">
                {/* Header */}
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30 mb-6">
                    <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
                    <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
                    <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl" />

                    <div className="relative z-10">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div className="flex-1">
                                <h1
                                    className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                                >
                                    Room Type <span className="text-[#81928d]">Master</span>
                                </h1>
                                <p className="text-slate-300 text-sm sm:text-base">
                                    Manage master room type templates
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                                    <div className="flex items-center gap-2 text-white">
                                        <Eye className="w-5 h-5 text-[#81928d]" />
                                        <span className="font-semibold">{totalCount}</span>
                                        <span className="text-sm text-slate-300">templates</span>
                                    </div>
                                </div>
                                <PermissionGuard module="Room_type" action="add" fallback={null}>
                                    <Button
                                        onClick={() => setShowForm(true)}
                                        className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                                    >
                                        <Plus className="w-4 h-4 mr-2" />
                                        Add Template
                                    </Button>
                                </PermissionGuard>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Search */}
                <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10 mb-6">
                    <div className="flex flex-col sm:flex-row gap-4">
                        <div className="flex-1 relative">
                            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
                            <Input
                                type="text"
                                placeholder="Search by name, code, or bed type..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
                            />
                        </div>
                        <div className="w-full sm:w-64">
                            <Select
                                value={selectedMasterGroup}
                                onValueChange={setSelectedMasterGroup}
                            >
                                <SelectTrigger className="h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]">
                                    <SelectValue placeholder="Filter by master group" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Master Groups</SelectItem>
                                    {masterGroups.map((group) => (
                                        <SelectItem key={group.id} value={group.id}>
                                            {group.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>

                {/* List View */}
                <div className="bg-white rounded-2xl border border-[#81928d]/20 shadow-sm ring-1 ring-[#81928d]/10 mb-6">
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="text-left p-4 font-semibold text-slate-700">Name</th>
                                    <th className="text-left p-4 font-semibold text-slate-700">Code</th>
                                    <th className="text-left p-4 font-semibold text-slate-700">Master Group</th>
                                    <th className="text-left p-4 font-semibold text-slate-700">Occupancy</th>
                                    <th className="text-left p-4 font-semibold text-slate-700">Bed Type</th>
                                    <th className="text-left p-4 font-semibold text-slate-700">Price</th>
                                    <th className="text-left p-4 font-semibold text-slate-700">Status</th>
                                    <th className="text-left p-4 font-semibold text-slate-700">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={8} className="p-12 text-center">
                                            <div className="animate-pulse">
                                                <div className="h-4 bg-gradient-to-r from-[#81928d]/20 to-[#81928d]/10 rounded-xl w-1/4 mx-auto"></div>
                                            </div>
                                        </td>
                                    </tr>
                                ) : roomTypeMasters.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="p-12 text-center">
                                            <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                                                <Eye className="h-12 w-12 text-[#81928d]" />
                                            </div>
                                            <h3
                                                className="text-xl font-semibold text-[#1e2a23] mb-2"
                                                style={{ fontFamily: "'Cormorant Garamond', serif" }}
                                            >
                                                No room type masters found
                                            </h3>
                                            <p className="text-slate-600 max-w-md mx-auto">
                                                {debouncedSearchTerm
                                                    ? "Try adjusting your search criteria."
                                                    : "Room type masters will appear here when added."}
                                            </p>
                                        </td>
                                    </tr>
                                ) : (
                                    roomTypeMasters.map((roomTypeMaster) => (
                                        <tr key={roomTypeMaster.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                                            <td className="p-4">
                                                <div className="font-medium text-slate-900">{roomTypeMaster.name}</div>
                                                {roomTypeMaster.description && (
                                                    <div className="text-sm text-slate-500 line-clamp-1">{roomTypeMaster.description}</div>
                                                )}
                                            </td>
                                            <td className="p-4 text-slate-700">{roomTypeMaster.code}</td>
                                            <td className="p-4 text-slate-700">
                                                {roomTypeMaster.master_properties?.name || <span className="text-slate-400">—</span>}
                                            </td>
                                            <td className="p-4 text-slate-700">
                                                {roomTypeMaster.base_occupancy}-{roomTypeMaster.max_occupancy} persons
                                            </td>
                                            <td className="p-4 text-slate-700">{roomTypeMaster.bed_type || "N/A"}</td>
                                            <td className="p-4 text-slate-700">₹{roomTypeMaster.price}/night</td>
                                            <td className="p-4">
                                                <Badge
                                                    variant={roomTypeMaster.is_active ? "default" : "secondary"}
                                                    className={`text-xs ${roomTypeMaster.is_active
                                                            ? "bg-green-100 text-green-800 border-green-200"
                                                            : "bg-slate-100 text-slate-600 border-slate-200"
                                                        }`}
                                                >
                                                    {roomTypeMaster.is_active ? "✓ Active" : "✕ Inactive"}
                                                </Badge>
                                            </td>
                                            <td className="p-4">
                                                <div className="flex gap-2">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => setViewingRoomTypeMaster(roomTypeMaster)}
                                                        className="hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors"
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Button>
                                                    <PermissionGuard module="Room_type" action="edit" fallback={null}>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => {
                                                                setEditingRoomTypeMaster(roomTypeMaster);
                                                                setShowForm(true);
                                                            }}
                                                            className="hover:bg-amber-500 hover:text-white hover:border-amber-500 transition-colors"
                                                        >
                                                            <Edit className="h-4 w-4" />
                                                        </Button>
                                                    </PermissionGuard>
                                                    <PermissionGuard module="Room_type" action="delete" fallback={null}>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => setDeletingRoomTypeMaster(roomTypeMaster)}
                                                            className="hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </PermissionGuard>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                    <div className="bg-white rounded-2xl border border-[#81928d]/20 overflow-hidden shadow-sm ring-1 ring-[#81928d]/10">
                        <div className="flex items-center justify-between p-4">
                            <div className="text-sm text-slate-700">
                                Showing {totalCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{" "}
                                {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} templates
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                                    disabled={currentPage === 1}
                                    className="h-8 px-3 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                    <span className="hidden sm:inline ml-1">Previous</span>
                                </Button>

                                <div className="flex items-center gap-1">
                                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                        const pageNum = i + 1;
                                        return (
                                            <Button
                                                key={pageNum}
                                                variant={currentPage === pageNum ? "default" : "outline"}
                                                size="sm"
                                                onClick={() => setCurrentPage(pageNum)}
                                                className={`h-8 w-8 p-0 rounded-lg transition-all duration-300 ${currentPage === pageNum
                                                        ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-md"
                                                        : "border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d]"
                                                    }`}
                                            >
                                                {pageNum}
                                            </Button>
                                        );
                                    })}
                                </div>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                                    disabled={currentPage === totalPages}
                                    className="h-8 px-3 rounded-lg border-[#81928d]/30 hover:bg-[#81928d]/10 hover:border-[#81928d] transition-all duration-300"
                                >
                                    <span className="hidden sm:inline mr-1">Next</span>
                                    <ChevronRight className="w-4 h-4" />
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Form Modal */}
                {showForm && (
                    <Dialog open={showForm} onOpenChange={(open) => {
                        if (!open) {
                            setShowForm(false);
                            setEditingRoomTypeMaster(null);
                        }
                    }}>
                        <DialogContent className="max-w-4xl max-h-[95vh] bg-white p-0 flex flex-col [&>button]:hidden">
                            <div className="flex h-full min-h-0">
                                <div className="flex-1 flex flex-col min-h-0">
                                    <div className="flex-shrink-0 p-6 border-b border-slate-200">
                                        <DialogHeader>
                                            <div className="flex justify-between items-center">
                                                <DialogTitle className="text-2xl font-semibold text-slate-900">
                                                    {editingRoomTypeMaster ? "Edit Room Type Master" : "Add New Room Type Master"}
                                                </DialogTitle>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => {
                                                        setShowForm(false);
                                                        setEditingRoomTypeMaster(null);
                                                    }}
                                                    className="h-8 w-8 p-0 hover:bg-slate-100"
                                                >
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </DialogHeader>
                                    </div>

                                    <div className="flex-1 overflow-y-auto p-6 scrollbar-hide">
                                        <RoomTypeMasterForm
                                            roomTypeMaster={editingRoomTypeMaster}
                                            onClose={() => {
                                                setShowForm(false);
                                                setEditingRoomTypeMaster(null);
                                            }}
                                            onSuccess={() => {
                                                fetchRoomTypeMasters();
                                                setShowForm(false);
                                                setEditingRoomTypeMaster(null);
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </DialogContent>
                    </Dialog>
                )}

                {/* View Modal */}
                {viewingRoomTypeMaster && (
                    <Dialog open={!!viewingRoomTypeMaster} onOpenChange={() => setViewingRoomTypeMaster(null)}>
                        <DialogContent className="max-w-4xl max-h-[95vh] overflow-hidden bg-white p-0 [&>button]:hidden">
                            <div className="flex h-full">
                                <div className="w-2/5 bg-slate-50 p-6">
                                    <div className="space-y-4">
                                        <div className="aspect-video bg-white rounded-lg overflow-hidden border border-slate-200">
                                            <img
                                                src="https://images.unsplash.com/photo-1631049307264-da0ec9d70304?q=80&w=400&auto=format&fit=crop"
                                                alt={viewingRoomTypeMaster.name}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex-1 overflow-y-auto p-6">
                                    <DialogHeader className="mb-6">
                                        <DialogTitle className="text-2xl font-semibold text-slate-900 flex items-center gap-3">
                                            {viewingRoomTypeMaster.name}
                                            <Badge
                                                variant={viewingRoomTypeMaster.is_active ? "default" : "secondary"}
                                                className={`text-sm ${viewingRoomTypeMaster.is_active
                                                        ? "bg-green-100 text-green-800 border-green-200"
                                                        : "bg-slate-100 text-slate-600 border-slate-200"
                                                    }`}
                                            >
                                                {viewingRoomTypeMaster.is_active ? "✓ Active" : "✕ Inactive"}
                                            </Badge>
                                        </DialogTitle>
                                    </DialogHeader>

                                    <div className="space-y-6">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="bg-slate-50 rounded-lg p-4">
                                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Code</label>
                                                <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomTypeMaster.code}</p>
                                            </div>
                                            <div className="bg-slate-50 rounded-lg p-4">
                                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Bed Type</label>
                                                <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomTypeMaster.bed_type || "N/A"}</p>
                                            </div>
                                            <div className="bg-slate-50 rounded-lg p-4">
                                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Base Occupancy</label>
                                                <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomTypeMaster.base_occupancy} persons</p>
                                            </div>
                                            <div className="bg-slate-50 rounded-lg p-4">
                                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Max Occupancy</label>
                                                <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomTypeMaster.max_occupancy} persons</p>
                                            </div>
                                            <div className="bg-slate-50 rounded-lg p-4">
                                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Bed Count</label>
                                                <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomTypeMaster.bed_count}</p>
                                            </div>
                                            <div className="bg-slate-50 rounded-lg p-4">
                                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Extra Bed Capacity</label>
                                                <p className="text-lg font-semibold text-slate-900 mt-1">{viewingRoomTypeMaster.extra_bed_capacity}</p>
                                            </div>
                                            <div className="bg-slate-50 rounded-lg p-4">
                                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Extra Bed Charge</label>
                                                <p className="text-lg font-semibold text-slate-900 mt-1">₹{viewingRoomTypeMaster.extra_bed_charge}</p>
                                            </div>
                                            <div className="bg-slate-50 rounded-lg p-4">
                                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">Base Price</label>
                                                <p className="text-lg font-semibold text-slate-900 mt-1">₹{viewingRoomTypeMaster.price}</p>
                                            </div>
                                        </div>

                                        {viewingRoomTypeMaster.description && (
                                            <div className="bg-slate-50 rounded-lg p-4">
                                                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide block mb-2">Description</label>
                                                <p className="text-slate-900 leading-relaxed">{viewingRoomTypeMaster.description}</p>
                                            </div>
                                        )}

                                        <div className="flex gap-3 pt-4 border-t border-slate-200">
                                            <PermissionGuard module="Room_type" action="edit" fallback={null}>
                                                <Button
                                                    onClick={() => {
                                                        setEditingRoomTypeMaster(viewingRoomTypeMaster);
                                                        setViewingRoomTypeMaster(null);
                                                        setShowForm(true);
                                                    }}
                                                    className="bg-[#81928d] hover:bg-[#6d7d78] text-white"
                                                >
                                                    <Edit className="h-4 w-4 mr-2" />
                                                    Edit Template
                                                </Button>
                                            </PermissionGuard>
                                            <Button variant="outline" onClick={() => setViewingRoomTypeMaster(null)}>
                                                Close
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </DialogContent>
                    </Dialog>
                )}

                {/* Delete Modal */}
                <AlertDialog open={!!deletingRoomTypeMaster} onOpenChange={() => setDeletingRoomTypeMaster(null)}>
                    <AlertDialogContent className="max-w-md">
                        <AlertDialogHeader>
                            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
                                <AlertTriangle className="h-5 w-5" />
                                Delete Room Type Master
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-slate-600">
                                Are you sure you want to delete <strong>"{deletingRoomTypeMaster?.name}"</strong>?
                                This action cannot be undone and will permanently remove the room type master template.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel onClick={() => setDeletingRoomTypeMaster(null)}>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700 text-white">
                                Delete Template
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </PermissionGuard>
    );
};

export default RoomTypeMaster;
