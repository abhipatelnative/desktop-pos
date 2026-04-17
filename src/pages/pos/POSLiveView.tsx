import React, { useState, useEffect, useMemo, useCallback } from "react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import {
    Eye, Receipt, ChefHat, Search, Filter, RefreshCw, Clock,
    UtensilsCrossed, ShoppingBag, Bike, Phone, User, CheckCircle2,
    Timer, Loader2, ArrowLeft
} from "lucide-react";
import { format, differenceInMinutes, differenceInSeconds } from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { getOrders, getKOTs, Order, KOT, updateKOTStatus } from "@/services/orderApi";

// Helper function to extract only the sequence number from bill number
// Example: "BILL-20250115-0001" -> "0001"
const getBillSequenceNumber = (billNumber: string | null | undefined): string => {
    if (!billNumber) return '';
    // Extract the last part after the last hyphen
    const parts = billNumber.split('-');
    return parts[parts.length - 1] || billNumber;
};

const POSLiveView = () => {
    const { toast } = useToast();
    const navigate = useNavigate();
    const [activeView, setActiveView] = useState<"orders" | "kots">("orders");
    const [orders, setOrders] = useState<Order[]>([]);
    const [kots, setKots] = useState<KOT[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [orderTypeFilter, setOrderTypeFilter] = useState<string>("all");
    const [updatingKOT, setUpdatingKOT] = useState<string | null>(null);
    const [currentTime, setCurrentTime] = useState(new Date());

    // Update time every second for live timer
    useEffect(() => {
        const interval = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(interval);
    }, []);

    // Load Restaurant ID
    useEffect(() => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (storedRestaurant) {
            const parsed = JSON.parse(storedRestaurant);
            setRestaurantId(parsed.id);
        }
    }, []);

    // Fetch data
    const fetchData = useCallback(async () => {
        if (!restaurantId) return;
        setLoading(true);
        try {
            const [ordersRes, kotsRes] = await Promise.all([
                getOrders(restaurantId),
                getKOTs(restaurantId)
            ]);

            if (ordersRes.success && ordersRes.data) {
                // Filter only active orders (today's pending/preparing/ready)
                const activeOrders = ordersRes.data.filter(o =>
                    ['PENDING', 'CONFIRMED', 'PREPARING', 'READY'].includes(o.status)
                );
                setOrders(activeOrders);
            }

            if (kotsRes.success && kotsRes.data) {
                // Filter only active KOTs
                const activeKOTs = kotsRes.data.filter(k =>
                    ['PENDING', 'PRINTED', 'ACKNOWLEDGED', 'PREPARING', 'READY'].includes(k.status)
                );
                setKots(activeKOTs);
            }
        } catch (error) {
            console.error("Error fetching data:", error);
            toast({
                title: "Error",
                description: "Failed to load live data",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    }, [restaurantId, toast]);

    useEffect(() => {
        if (restaurantId) {
            fetchData();
            // Auto-refresh every 30 seconds
            const interval = setInterval(fetchData, 30000);
            return () => clearInterval(interval);
        }
    }, [restaurantId, fetchData]);

    // Filter orders
    const filteredOrders = useMemo(() => {
        let filtered = orders;

        if (statusFilter !== "all") {
            if (statusFilter === "foodready") {
                filtered = filtered.filter(o => o.status === 'READY');
            } else if (statusFilter === "dispatch") {
                filtered = filtered.filter(o => o.status === 'PREPARING');
            }
        }

        if (orderTypeFilter !== "all") {
            filtered = filtered.filter(o => o.order_type === orderTypeFilter);
        }

        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(o =>
                o.order_number.toLowerCase().includes(query) ||
                o.customer_name?.toLowerCase().includes(query) ||
                o.customer_phone?.includes(query)
            );
        }

        return filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }, [orders, statusFilter, orderTypeFilter, searchQuery]);

    // Filter KOTs
    const filteredKOTs = useMemo(() => {
        let filtered = kots;

        if (statusFilter !== "all") {
            if (statusFilter === "foodready") {
                filtered = filtered.filter(k => k.status === 'READY');
            } else if (statusFilter === "dispatch") {
                filtered = filtered.filter(k => k.status === 'SERVED');
            } else if (statusFilter === "pending") {
                filtered = filtered.filter(k => ['PENDING', 'PRINTED', 'ACKNOWLEDGED'].includes(k.status));
            }
        }

        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(k =>
                k.kot_number.toLowerCase().includes(query) ||
                k.table_number?.toLowerCase().includes(query) ||
                k.customer_name?.toLowerCase().includes(query)
            );
        }

        return filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }, [kots, statusFilter, searchQuery]);

    // Get elapsed time string
    const getElapsedTime = (createdAt: string) => {
        const created = new Date(createdAt);
        const mins = differenceInMinutes(currentTime, created);
        const secs = differenceInSeconds(currentTime, created) % 60;
        if (mins >= 60) {
            const hours = Math.floor(mins / 60);
            return `${hours}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    };

    // Get status colors for KOT cards
    const getKOTCardColor = (status: string) => {
        switch (status) {
            case 'PENDING':
            case 'PRINTED':
            case 'ACKNOWLEDGED':
                return 'bg-orange-500'; // Orange header for pending/preparing
            case 'PREPARING':
                return 'bg-orange-500';
            case 'READY':
                return 'bg-green-500'; // Green header for ready
            case 'SERVED':
                return 'bg-green-600';
            default:
                return 'bg-slate-500';
        }
    };

    // Get order type icon
    const getOrderTypeIcon = (type: string) => {
        switch (type) {
            case 'DINE_IN': return <UtensilsCrossed className="w-4 h-4" />;
            case 'TAKEAWAY': return <ShoppingBag className="w-4 h-4" />;
            case 'DELIVERY': return <Bike className="w-4 h-4" />;
            default: return <Receipt className="w-4 h-4" />;
        }
    };

    // Handle KOT status update
    const handleKOTStatusUpdate = async (kotId: string, newStatus: string) => {
        setUpdatingKOT(kotId);
        try {
            const response = await updateKOTStatus(kotId, newStatus);
            if (response.success) {
                toast({ title: "Success", description: `KOT marked as ${newStatus}` });
                fetchData();
            } else {
                throw new Error(response.error);
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setUpdatingKOT(null);
        }
    };

    // Count stats
    const foodReadyCount = activeView === "orders"
        ? orders.filter(o => o.status === 'READY').length
        : kots.filter(k => k.status === 'READY').length;

    const dispatchCount = activeView === "orders"
        ? orders.filter(o => o.status === 'PREPARING').length
        : kots.filter(k => k.status === 'PREPARING').length;

    return (
        <POSPermissionGuard module="pos_orders">
            <>
                <div className="h-full flex flex-col bg-slate-100">
                    {/* Header */}
                    <div className="bg-white border-b px-4 py-3 flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => navigate('/pos/terminal')}
                                className="gap-2"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                Back
                            </Button>

                            {/* View Toggle */}
                            <div className="flex items-center bg-slate-100 rounded-lg p-1">
                                <button
                                    onClick={() => setActiveView("orders")}
                                    className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${activeView === "orders"
                                        ? "bg-white shadow text-slate-900"
                                        : "text-slate-600 hover:text-slate-900"
                                        }`}
                                >
                                    <Receipt className="w-4 h-4" />
                                    Order View
                                </button>
                                <button
                                    onClick={() => setActiveView("kots")}
                                    className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${activeView === "kots"
                                        ? "bg-white shadow text-slate-900"
                                        : "text-slate-600 hover:text-slate-900"
                                        }`}
                                >
                                    <ChefHat className="w-4 h-4" />
                                    KOT View
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            {/* Status Filter Badges */}
                            <div className="flex items-center gap-2">
                                <Badge
                                    variant={statusFilter === "foodready" ? "default" : "outline"}
                                    className={`cursor-pointer ${statusFilter === "foodready" ? "bg-green-500" : ""}`}
                                    onClick={() => setStatusFilter(statusFilter === "foodready" ? "all" : "foodready")}
                                >
                                    Foodready {foodReadyCount}
                                </Badge>
                                <Badge
                                    variant={statusFilter === "dispatch" ? "default" : "outline"}
                                    className={`cursor-pointer ${statusFilter === "dispatch" ? "bg-orange-500" : ""}`}
                                    onClick={() => setStatusFilter(statusFilter === "dispatch" ? "all" : "dispatch")}
                                >
                                    Dispatch {dispatchCount}
                                </Badge>
                            </div>

                            <Button variant="ghost" size="icon" onClick={fetchData} disabled={loading}>
                                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                            </Button>
                        </div>
                    </div>

                    {/* Order Type Filters (for Order View) */}
                    {activeView === "orders" && (
                        <div className="bg-white border-b px-4 py-2 flex items-center gap-4">
                            <div className="relative flex-1 max-w-xs">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <Input
                                    placeholder="Enter order no."
                                    className="pl-9 h-9"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                {[
                                    { key: "all", label: "All", icon: null },
                                    { key: "DINE_IN", label: "Dine In", icon: <UtensilsCrossed className="w-4 h-4" /> },
                                    { key: "DELIVERY", label: "Delivery", icon: <Bike className="w-4 h-4" /> },
                                    { key: "TAKEAWAY", label: "Pick Up", icon: <ShoppingBag className="w-4 h-4" /> },
                                ].map(type => (
                                    <button
                                        key={type.key}
                                        onClick={() => setOrderTypeFilter(type.key)}
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-all ${orderTypeFilter === type.key
                                            ? "bg-slate-900 text-white"
                                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                            }`}
                                    >
                                        {type.icon}
                                        {type.label}
                                    </button>
                                ))}
                            </div>

                            <div className="ml-auto text-sm text-slate-500">
                                Total Orders | {filteredOrders.length}
                            </div>
                        </div>
                    )}

                    {/* KOT Search (for KOT View) */}
                    {activeView === "kots" && (
                        <div className="bg-white border-b px-4 py-2 flex items-center gap-4">
                            <div className="relative flex-1 max-w-xs">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <Input
                                    placeholder="Search KOT #, Table..."
                                    className="pl-9 h-9"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                            <div className="ml-auto text-sm text-slate-500">
                                Total KOTs | {filteredKOTs.length}
                            </div>
                        </div>
                    )}

                    {/* Content Area */}
                    <ScrollArea className="flex-1 p-4">
                        {loading ? (
                            <div className="flex items-center justify-center h-64">
                                <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                            </div>
                        ) : activeView === "orders" ? (
                            /* Order Cards Grid */
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {filteredOrders.length === 0 ? (
                                    <div className="col-span-full text-center py-12 text-slate-500">
                                        No active orders found
                                    </div>
                                ) : (
                                    filteredOrders.map(order => (
                                        <OrderCard
                                            key={order.id}
                                            order={order}
                                            elapsedTime={getElapsedTime(order.created_at)}
                                            getOrderTypeIcon={getOrderTypeIcon}
                                        />
                                    ))
                                )}
                            </div>
                        ) : (
                            /* KOT Cards Grid */
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {filteredKOTs.length === 0 ? (
                                    <div className="col-span-full text-center py-12 text-slate-500">
                                        No active KOTs found
                                    </div>
                                ) : (
                                    filteredKOTs.map(kot => (
                                        <KOTCard
                                            key={kot.id}
                                            kot={kot}
                                            elapsedTime={getElapsedTime(kot.created_at)}
                                            headerColor={getKOTCardColor(kot.status)}
                                            onStatusUpdate={handleKOTStatusUpdate}
                                            updating={updatingKOT === kot.id}
                                        />
                                    ))
                                )}
                            </div>
                        )}
                    </ScrollArea>
                </div>
            </>
        </POSPermissionGuard>
    );
};

// Order Card Component
interface OrderCardProps {
    order: Order;
    elapsedTime: string;
    getOrderTypeIcon: (type: string) => React.ReactNode;
}

const OrderCard: React.FC<OrderCardProps> = ({ order, elapsedTime, getOrderTypeIcon }) => {
    const isReady = order.status === 'READY';

    return (
        <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
            {/* Header */}
            <div className={`px-4 py-3 flex items-center justify-between ${isReady ? 'bg-green-500 text-white' : 'bg-orange-500 text-white'
                }`}>
                <div className="flex items-center gap-2">
                    <span className="font-semibold">
                        {order.restaurant_tables?.table_number
                            ? `Table ${order.restaurant_tables.table_number}`
                            : order.order_type.replace('_', ' ')}
                    </span>
                    {getOrderTypeIcon(order.order_type)}
                </div>
                <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span className="text-sm">{isReady ? 'Food Ready' : 'Preparing'}</span>
                </div>
            </div>

            {/* Order Info */}
            <div className="px-4 py-3 border-b bg-slate-50">
                <div className="flex items-center justify-between">
                    <div>
                        <div className="text-lg font-bold text-slate-800">
                            {getBillSequenceNumber(order.pos_bills?.[0]?.bill_number) || order.order_number}
                        </div>
                        <div className="text-xs text-slate-500">Token no.</div>
                    </div>
                    <div className="text-right">
                        <div className="text-lg font-bold text-red-500">{elapsedTime}</div>
                        <div className="text-xs text-slate-500">MM:SS</div>
                    </div>
                    {order.customer_name && (
                        <div className="text-right">
                            <div className="text-sm font-medium text-slate-700">
                                B: {order.customer_name}
                            </div>
                            {order.customer_phone && (
                                <div className="text-xs text-slate-500">W: 1</div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Items */}
            <div className="px-4 py-3 space-y-2 max-h-48 overflow-y-auto">
                {order.pos_order_items?.filter(i => !i.is_cancelled && i.quantity > 0).map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                            <span className="text-slate-600">{item.quantity}</span>
                            <span className="text-slate-800">
                                {item.item_name}
                            </span>
                        </div>
                        <div className="w-4 h-4 rounded-full border border-slate-300" />
                    </div>
                ))}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t bg-slate-50 flex items-center justify-between">
                <div className="text-sm text-slate-600">
                    ₹{order.total_amount.toFixed(2)}
                </div>
                <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" className="h-7 text-xs">
                        Info
                    </Button>
                    <Button
                        size="sm"
                        className={`h-7 text-xs ${isReady ? 'bg-green-500 hover:bg-green-600' : 'bg-orange-500 hover:bg-orange-600'}`}
                    >
                        {isReady ? 'Food Is Ready' : 'Preparing'}
                    </Button>
                </div>
            </div>
        </div>
    );
};

// KOT Card Component
interface KOTCardProps {
    kot: KOT;
    elapsedTime: string;
    headerColor: string;
    onStatusUpdate: (kotId: string, status: string) => void;
    updating: boolean;
}

const KOTCard: React.FC<KOTCardProps> = ({ kot, elapsedTime, headerColor, onStatusUpdate, updating }) => {
    const isReady = kot.status === 'READY';
    const isPending = ['PENDING', 'PRINTED', 'ACKNOWLEDGED'].includes(kot.status);
    const isPreparing = kot.status === 'PREPARING';

    const getNextStatus = () => {
        switch (kot.status) {
            case 'PENDING':
            case 'PRINTED':
            case 'ACKNOWLEDGED':
                return 'PREPARING';
            case 'PREPARING':
                return 'READY';
            case 'READY':
                return 'SERVED';
            default:
                return null;
        }
    };

    const getButtonLabel = () => {
        switch (kot.status) {
            case 'PENDING':
            case 'PRINTED':
            case 'ACKNOWLEDGED':
                return 'Start Preparing';
            case 'PREPARING':
                return 'Mark Ready';
            case 'READY':
                return 'Food Is Ready';
            default:
                return kot.status;
        }
    };

    const items = Array.isArray(kot.items) ? kot.items : [];

    return (
        <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
            {/* Header */}
            <div className={`px-4 py-3 flex items-center justify-between text-white ${headerColor}`}>
                <div className="flex flex-col">
                    <span className="text-xs opacity-80">Table</span>
                    <span className="text-xl font-bold">
                        {kot.table_number || kot.pos_orders?.restaurant_tables?.table_number || '-'}
                    </span>
                    <span className="text-xs opacity-80">
                        {kot.order_type?.replace('_', ' ') || 'DINE IN'}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5" />
                    <span className="text-sm font-medium">
                        {isReady ? 'Food Ready' : isPreparing ? 'Preparing' : 'Dispatch'}
                    </span>
                </div>
            </div>

            {/* KOT Info */}
            <div className="px-4 py-3 border-b bg-slate-50">
                <div className="flex items-center justify-between">
                    <div>
                        <div className="text-lg font-bold text-slate-800">
                            {kot.token_number || kot.kot_number.split('-').pop()}
                        </div>
                        <div className="text-xs text-slate-500">Token no.</div>
                    </div>
                    <div className="text-right">
                        <div className="text-lg font-bold text-red-500">{elapsedTime}</div>
                        <div className="text-xs text-slate-500">MM:SS</div>
                    </div>
                    {kot.customer_name && (
                        <div className="text-right">
                            <div className="text-sm font-medium text-slate-700">
                                B: {kot.customer_name}
                            </div>
                            <div className="text-xs text-slate-500">W: {kot.covers || 1}</div>
                        </div>
                    )}
                </div>
            </div>

            {/* Items */}
            <div className="px-4 py-3 space-y-2 max-h-48 overflow-y-auto">
                {items.filter((item: any) => {
                    const qty = item.quantity || item.qty || 0;
                    return qty > 0;
                }).map((item: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                            <span className="text-slate-600">{item.quantity || item.qty || 1}</span>
                            <span className="text-slate-800">{item.item_name || item.name}</span>
                        </div>
                        <div className="w-4 h-4 rounded-full border border-slate-300" />
                    </div>
                ))}
                {items.filter((i: any) => (i.quantity || i.qty || 0) > 0).length === 0 && (
                    <div className="text-sm text-slate-400 text-center py-2">No active items</div>
                )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t bg-slate-50 flex items-center justify-between">
                <div className="text-xs text-slate-500">
                    {kot.kitchen_departments?.name || 'Kitchen'}
                </div>
                <div className="flex items-center gap-2">
                    {getNextStatus() && (
                        <Button
                            size="sm"
                            className={`h-7 text-xs ${isReady ? 'bg-green-500 hover:bg-green-600' : 'bg-orange-500 hover:bg-orange-600'}`}
                            onClick={() => onStatusUpdate(kot.id, getNextStatus()!)}
                            disabled={updating}
                        >
                            {updating ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                                getButtonLabel()
                            )}
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default POSLiveView;
