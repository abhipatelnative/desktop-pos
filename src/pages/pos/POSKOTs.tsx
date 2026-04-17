import React, { useState, useEffect, useMemo } from "react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import {
    Receipt, Search, Filter, Clock, Calendar,
    Printer, CheckCircle2, XCircle, Timer,
    UtensilsCrossed, RefreshCw, Loader2, ChevronLeft, ChevronRight
} from "lucide-react";
import { format } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { getKOTs, KOT, updateKOTStatus, reprintKOT } from "@/services/orderApi";

const POSKOTs = () => {
    const { toast } = useToast();
    const [kots, setKots] = useState<KOT[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedKOTId, setSelectedKOTId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState("all");
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
    const [dateFilter, setDateFilter] = useState("today");
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(20);
    const [pagination, setPagination] = useState<{ page: number; limit: number; total: number; totalPages: number } | null>(null);

    // Load Restaurant ID
    useEffect(() => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (storedRestaurant) {
            const parsed = JSON.parse(storedRestaurant);
            setRestaurantId(parsed.id);
        }
    }, []);

    // Fetch KOTs with pagination
    const fetchKOTs = async (page: number = currentPage) => {
        if (!restaurantId) return;

        setLoading(true);
        try {
            // Build date filter parameters
            let startDate: string | undefined;
            let endDate: string | undefined;

            if (dateFilter === "today") {
                const today = new Date();
                startDate = format(today, 'yyyy-MM-dd');
                endDate = format(today, 'yyyy-MM-dd');
            } else if (dateFilter === "yesterday") {
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                startDate = format(yesterday, 'yyyy-MM-dd');
                endDate = format(yesterday, 'yyyy-MM-dd');
            } else if (dateFilter === "week") {
                const weekAgo = new Date();
                weekAgo.setDate(weekAgo.getDate() - 7);
                startDate = format(weekAgo, 'yyyy-MM-dd');
                endDate = format(new Date(), 'yyyy-MM-dd');
            }
            // For "all", don't set date filters

            // Build status filter
            let status: string | undefined;
            if (activeTab === "pending") {
                status = 'PENDING';
            } else if (activeTab === "active") {
                // For active, we'll filter on frontend since backend doesn't support multiple statuses
                status = undefined;
            } else if (activeTab === "ready") {
                status = 'READY';
            } else if (activeTab === "served") {
                status = 'SERVED';
            } else if (activeTab === "cancelled") {
                status = 'CANCELLED';
            }

            // Fetch KOTs with pagination
            const response = await getKOTs(restaurantId, {
                page,
                limit: itemsPerPage,
                start_date: startDate,
                end_date: endDate,
                status
            });

            if (response.success && response.data) {
                setKots(response.data);
                if (response.pagination) {
                    setPagination(response.pagination);
                }
            } else {
                toast({
                    title: "Error fetching KOTs",
                    description: response.error,
                    variant: "destructive"
                });
            }
        } catch (error) {
            console.error("Error:", error);
            toast({
                title: "Error",
                description: "Failed to load KOTs",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (restaurantId) {
            setCurrentPage(1);
            fetchKOTs(1); // Reset to page 1 when restaurant changes
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [restaurantId]);

    // Refetch when filters or page change
    useEffect(() => {
        if (restaurantId) {
            fetchKOTs(currentPage);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentPage, dateFilter, activeTab]);

    // Filtered KOTs (only client-side search filter, rest is done on backend)
    const filteredKOTs = useMemo(() => {
        let filtered = kots;

        // Only apply search filter on client side (since it's complex with multiple fields)
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(k =>
                k.kot_number.toLowerCase().includes(query) ||
                k.pos_orders?.order_number?.toLowerCase().includes(query) ||
                k.table_number?.toLowerCase().includes(query) ||
                k.kitchen_departments?.name?.toLowerCase().includes(query)
            );
        }

        // For active tab, filter on client side since backend doesn't support multiple statuses
        if (activeTab === "active") {
            filtered = filtered.filter(k => ['PRINTED', 'ACKNOWLEDGED', 'PREPARING'].includes(k.status));
        }

        return filtered;
    }, [kots, activeTab, searchQuery]);

    // Use pagination from backend, or calculate from filtered results
    const totalPages = pagination?.totalPages || Math.ceil(filteredKOTs.length / itemsPerPage);
    const totalCount = pagination?.total || filteredKOTs.length;

    const selectedKOT = useMemo(() =>
        kots.find(k => k.id === selectedKOTId),
        [kots, selectedKOTId]
    );

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'PENDING': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
            case 'PRINTED': return 'bg-blue-100 text-blue-800 border-blue-200';
            case 'ACKNOWLEDGED': return 'bg-indigo-100 text-indigo-800 border-indigo-200';
            case 'PREPARING': return 'bg-orange-100 text-orange-800 border-orange-200';
            case 'READY': return 'bg-purple-100 text-purple-800 border-purple-200';
            case 'SERVED': return 'bg-green-100 text-green-800 border-green-200';
            case 'CANCELLED': return 'bg-red-100 text-red-800 border-red-200';
            default: return 'bg-slate-100 text-slate-800 border-slate-200';
        }
    };

    const handleStatusUpdate = async (kotId: string, newStatus: string) => {
        setUpdatingStatus(kotId);
        try {
            const response = await updateKOTStatus(kotId, newStatus);
            if (response.success) {
                fetchKOTs();
            } else {
                throw new Error(response.error || "Failed to update status");
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to update KOT status",
                variant: "destructive",
            });
        } finally {
            setUpdatingStatus(null);
        }
    };

    const handleReprintKOT = async (kotId: string) => {
        try {
            const res = await reprintKOT(kotId);
            if (res.success) {
                toast({ title: "KOT Reprint Sent", description: "The KOT has been sent to the kitchen printer." });
            } else {
                toast({ title: "Reprint Failed", description: res.error, variant: "destructive" });
            }
        } catch (error) {
            toast({ title: "Error", description: "Failed to reprint KOT", variant: "destructive" });
        }
    };

    return (
        <POSPermissionGuard module="pos_orders">
            <>
                <div className="h-full flex flex-col md:flex-row gap-4 p-2 sm:p-4 bg-slate-50/50">
                    {/* Left Panel: KOTs List */}
                    <div className={`
                        ${selectedKOTId ? 'hidden md:flex' : 'flex'} 
                        w-full md:w-1/3 flex-col gap-4 min-w-0 md:min-w-[350px] h-full
                    `}>
                        <div className="bg-white rounded-xl border shadow-sm p-4 space-y-4">
                            <div className="flex items-center justify-between">
                                <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
                                    <Receipt className="w-5 h-5 text-primary" />
                                    KOTs
                                </h2>
                                <div className="flex items-center gap-1">
                                    <Button variant="ghost" size="icon" onClick={() => fetchKOTs()} className="h-8 w-8">
                                        <RefreshCw className="w-4 h-4" />
                                    </Button>
                                </div>
                            </div>

                            <div className="space-y-3">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                    <Input
                                        placeholder="Search KOT #, Order #, Table..."
                                        className="pl-9 bg-slate-50"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                    />
                                </div>

                                <div className="flex items-center gap-2">
                                    <Filter className="w-4 h-4 text-slate-500" />
                                    <Select value={dateFilter} onValueChange={(value) => {
                                        setDateFilter(value);
                                        setCurrentPage(1);
                                    }}>
                                        <SelectTrigger className="w-32 h-8 text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="today">Today</SelectItem>
                                            <SelectItem value="yesterday">Yesterday</SelectItem>
                                            <SelectItem value="week">Last 7 Days</SelectItem>
                                            <SelectItem value="all">All Time</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <div className="text-xs text-slate-500 ml-auto">
                                        {totalCount} KOTs
                                    </div>
                                </div>
                            </div>

                            <Tabs defaultValue="all" value={activeTab} onValueChange={(value) => {
                                setActiveTab(value);
                                setCurrentPage(1);
                            }} className="w-full">
                                <TabsList className="grid w-full grid-cols-3 sm:grid-cols-6 h-auto sm:h-9 gap-1 bg-transparent sm:bg-muted">
                                    <TabsTrigger value="all" className="text-[10px] sm:text-xs py-1 sm:py-1.5 px-1 bg-muted sm:bg-transparent">All</TabsTrigger>
                                    <TabsTrigger value="pending" className="text-[10px] sm:text-xs py-1 sm:py-1.5 px-1 bg-muted sm:bg-transparent">Pending</TabsTrigger>
                                    <TabsTrigger value="active" className="text-[10px] sm:text-xs py-1 sm:py-1.5 px-1 bg-muted sm:bg-transparent">Active</TabsTrigger>
                                    <TabsTrigger value="ready" className="text-[10px] sm:text-xs py-1 sm:py-1.5 px-1 bg-muted sm:bg-transparent">Ready</TabsTrigger>
                                    <TabsTrigger value="served" className="text-[10px] sm:text-xs py-1 sm:py-1.5 px-1 bg-muted sm:bg-transparent">Served</TabsTrigger>
                                    <TabsTrigger value="cancelled" className="text-[10px] sm:text-xs py-1 sm:py-1.5 px-1 bg-muted sm:bg-transparent">Cancel</TabsTrigger>
                                </TabsList>
                            </Tabs>
                        </div>

                        <ScrollArea className="flex-1 bg-white rounded-xl border shadow-sm">
                            <div className="p-2 space-y-2">
                                {loading ? (
                                    <div className="p-8 text-center text-slate-500">Loading KOTs...</div>
                                ) : filteredKOTs.length === 0 ? (
                                    <div className="p-8 text-center text-slate-500">No KOTs found</div>
                                ) : (
                                    filteredKOTs.map((kot) => (
                                        <div
                                            key={kot.id}
                                            onClick={() => setSelectedKOTId(kot.id)}
                                            className={`
                                            p-4 rounded-lg border cursor-pointer transition-all hover:bg-slate-50
                                            ${selectedKOTId === kot.id ? 'border-primary ring-1 ring-primary/20 bg-primary/5' : 'border-slate-100'}
                                        `}
                                        >
                                            <div className="flex justify-between items-start mb-2">
                                                <div>
                                                    <div className="font-bold text-slate-800">{kot.kot_number}</div>
                                                    <div className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                                                        <Clock className="w-3 h-3" />
                                                        {format(new Date(kot.created_at), 'hh:mm a')}
                                                        {kot.pos_orders?.restaurant_tables?.table_number && (
                                                            <span className="ml-2 font-medium text-primary">Table {kot.pos_orders.restaurant_tables.table_number}</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <Badge variant="outline" className={`${getStatusColor(kot.status)} border rounded-md px-2 py-0.5 text-xs font-semibold`}>
                                                    {kot.status}
                                                </Badge>
                                            </div>

                                            <div className="flex justify-between items-center mt-3">
                                                <div className="text-xs text-slate-600">
                                                    {kot.kitchen_departments?.name || 'Multi-Dept'}
                                                    {kot.pos_orders?.order_number && (
                                                        <div className="text-xs text-slate-500 mt-0.5">Order: {kot.pos_orders.order_number}</div>
                                                    )}
                                                </div>
                                                <div className="text-xs text-slate-500">
                                                    {(() => {
                                                        const items = (Array.isArray(kot.items) ? kot.items : []).filter((i: any) => (i.quantity || i.qty || 0) > 0);
                                                        const totalQty = items.reduce((sum: number, item: any) => sum + (item.quantity || item.qty || 1), 0);
                                                        return `${totalQty} item${totalQty !== 1 ? 's' : ''}`;
                                                    })()}
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}

                                {/* Pagination */}
                                {totalPages > 1 && (
                                    <div className="flex items-center justify-between px-4 py-3 border-t bg-slate-50">
                                        <div className="text-xs text-slate-500">
                                            Page {currentPage} of {totalPages} ({totalCount} total KOTs)
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7"
                                                onClick={() => {
                                                    const newPage = Math.max(1, currentPage - 1);
                                                    setCurrentPage(newPage);
                                                }}
                                                disabled={currentPage === 1 || loading}
                                            >
                                                <ChevronLeft className="w-3 h-3" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7"
                                                onClick={() => {
                                                    const newPage = Math.min(totalPages, currentPage + 1);
                                                    setCurrentPage(newPage);
                                                }}
                                                disabled={currentPage === totalPages || loading}
                                            >
                                                <ChevronRight className="w-3 h-3" />
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </ScrollArea>
                    </div>

                    {/* Right Panel: KOT Details */}
                    <div className={`
                        ${selectedKOTId ? 'flex' : 'hidden md:flex'} 
                        flex-1 flex flex-col h-full min-w-0
                    `}>
                        {selectedKOT ? (
                            <Card className="h-full flex flex-col border-none shadow-sm bg-white overflow-hidden">
                                <CardHeader className="bg-slate-50/50 border-b pb-3 sm:pb-4 p-3 sm:p-6">
                                    <div className="flex flex-col sm:flex-row justify-between items-start gap-3">
                                        <div className="w-full sm:w-auto">
                                            <div className="flex items-center gap-2 sm:gap-3 mb-1">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 md:hidden -ml-2"
                                                    onClick={() => setSelectedKOTId(null)}
                                                >
                                                    <ChevronLeft className="w-5 h-5" />
                                                </Button>
                                                <CardTitle className="text-xl sm:text-2xl font-bold truncate">{selectedKOT.kot_number}</CardTitle>
                                                <Badge className={`${getStatusColor(selectedKOT.status)} border-none`}>
                                                    {selectedKOT.status}
                                                </Badge>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 ml-2 hover:bg-slate-200 rounded-full"
                                                    onClick={() => handleReprintKOT(selectedKOT.id)}
                                                    title="Reprint KOT"
                                                >
                                                    <Printer className="w-4 h-4 text-slate-600" />
                                                </Button>
                                            </div>
                                            <div className="flex items-center gap-4 text-sm mt-2 text-slate-500">
                                                <span className="flex items-center gap-1">
                                                    <Calendar className="w-4 h-4" />
                                                    {format(new Date(selectedKOT.created_at), 'MMM dd, yyyy')}
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <Clock className="w-4 h-4" />
                                                    {format(new Date(selectedKOT.created_at), 'hh:mm a')}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="sm:text-right space-y-1 w-full sm:w-auto flex flex-row sm:flex-col justify-between items-center sm:items-end">
                                            <div className="flex flex-col sm:items-end">
                                                {selectedKOT.pos_orders?.restaurant_tables?.table_number && (
                                                    <div className="text-base sm:text-lg font-bold text-primary">
                                                        Table {selectedKOT.pos_orders.restaurant_tables.table_number}
                                                    </div>
                                                )}
                                                <div className="text-xs sm:text-sm text-slate-500 font-medium">
                                                    {selectedKOT.kitchen_departments?.name || 'Multi-Dept'}
                                                </div>
                                            </div>
                                            {selectedKOT.pos_orders?.order_number && (
                                                <div className="text-xs sm:text-sm text-slate-500">
                                                    Order: {selectedKOT.pos_orders.order_number}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </CardHeader>

                                <CardContent className="flex-1 p-0 overflow-hidden">
                                    <div className="grid grid-cols-[1fr,auto,auto] gap-4 px-6 py-3 bg-slate-50 border-b text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                        <div>Item</div>
                                        <div className="text-center w-16">Qty</div>
                                        <div className="text-right w-24">Notes</div>
                                    </div>
                                    <ScrollArea className="h-full">
                                        <div className="p-6 space-y-4">
                                            {Array.isArray(selectedKOT.items) && selectedKOT.items.filter((i: any) => (i.quantity || i.qty || 0) > 0).map((item: any, index: number) => (
                                                <div key={index} className="grid grid-cols-[1fr,auto,auto] gap-4 items-start text-sm">
                                                    <div>
                                                        <div className="font-medium text-slate-800">
                                                            {item.item_name || item.name}
                                                            {item.variant_name && <span className="text-slate-500 font-normal ml-1">({item.variant_name})</span>}
                                                        </div>
                                                        {item.addons && Array.isArray(item.addons) && item.addons.length > 0 && (
                                                            <div className="flex flex-wrap gap-1 mt-1.5">
                                                                {item.addons.map((addon: any, idx: number) => (
                                                                    <Badge key={idx} variant="secondary" className="px-1.5 py-0 h-4 text-[10px] font-normal bg-slate-100 text-slate-600 border-none">
                                                                        + {addon.addon_name || addon.name || addon.addon?.name || (typeof addon === 'string' ? addon : 'Addon')}
                                                                        {addon.quantity > 1 && ` x${addon.quantity}`}
                                                                    </Badge>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="text-center w-16 font-medium text-slate-600">
                                                        x{item.quantity || item.qty || 1}
                                                    </div>
                                                    <div className="text-right w-24 text-xs text-slate-500">
                                                        {item.instructions || item.notes || '-'}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </ScrollArea>
                                </CardContent>

                                <CardContent className="bg-slate-50 p-4 sm:p-6 border-t">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                                        {selectedKOT.status === 'PENDING' && (
                                            <Button
                                                className="w-full gap-2 bg-blue-600 hover:bg-blue-700"
                                                onClick={() => handleStatusUpdate(selectedKOT.id, 'ACKNOWLEDGED')}
                                                disabled={updatingStatus === selectedKOT.id}
                                            >
                                                {updatingStatus === selectedKOT.id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <CheckCircle2 className="w-4 h-4" />
                                                )}
                                                Acknowledge
                                            </Button>
                                        )}
                                        {selectedKOT.status === 'ACKNOWLEDGED' && (
                                            <Button
                                                className="w-full gap-2 bg-orange-600 hover:bg-orange-700"
                                                onClick={() => handleStatusUpdate(selectedKOT.id, 'PREPARING')}
                                                disabled={updatingStatus === selectedKOT.id}
                                            >
                                                {updatingStatus === selectedKOT.id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <Timer className="w-4 h-4" />
                                                )}
                                                Start Preparing
                                            </Button>
                                        )}
                                        {selectedKOT.status === 'PREPARING' && (
                                            <Button
                                                className="w-full gap-2 bg-purple-600 hover:bg-purple-700"
                                                onClick={() => handleStatusUpdate(selectedKOT.id, 'READY')}
                                                disabled={updatingStatus === selectedKOT.id}
                                            >
                                                {updatingStatus === selectedKOT.id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <CheckCircle2 className="w-4 h-4" />
                                                )}
                                                Mark Ready
                                            </Button>
                                        )}
                                        {selectedKOT.status === 'READY' && (
                                            <Button
                                                className="w-full gap-2 bg-green-600 hover:bg-green-700"
                                                onClick={() => handleStatusUpdate(selectedKOT.id, 'SERVED')}
                                                disabled={updatingStatus === selectedKOT.id}
                                            >
                                                {updatingStatus === selectedKOT.id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <CheckCircle2 className="w-4 h-4" />
                                                )}
                                                Mark Served
                                            </Button>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center bg-white rounded-xl border border-dashed border-slate-200 text-slate-400 p-8 text-center">
                                <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-4">
                                    <Receipt className="w-10 h-10 text-slate-300" />
                                </div>
                                <h3 className="text-xl font-semibold text-slate-600 mb-2">No KOT Selected</h3>
                                <p className="max-w-xs mx-auto text-sm">
                                    Select a KOT from the list on the left to view its details and update status.
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </>
        </POSPermissionGuard>
    );
};

export default POSKOTs;

