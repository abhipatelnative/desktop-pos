import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import {
    Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Card } from '@/components/ui/card';
import {
    ClipboardList, Search, Filter, RefreshCw, Loader2,
    Clock, CheckCircle, XCircle, ChefHat, Receipt,
    User, Phone, MapPin, UtensilsCrossed, ShoppingBag, Truck
} from 'lucide-react';
import { getOrders, Order } from '@/services/orderApi';

interface OrderListPanelProps {
    restaurantId: string;
    onSelectOrder?: (order: Order) => void;
}

const statusColors: Record<string, string> = {
    PENDING: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    CONFIRMED: 'bg-blue-100 text-blue-800 border-blue-300',
    PREPARING: 'bg-orange-100 text-orange-800 border-orange-300',
    READY: 'bg-green-100 text-green-800 border-green-300',
    COMPLETED: 'bg-slate-100 text-slate-800 border-slate-300',
    CANCELLED: 'bg-red-100 text-red-800 border-red-300',
};

const statusIcons: Record<string, React.ReactNode> = {
    PENDING: <Clock className="w-3 h-3" />,
    CONFIRMED: <CheckCircle className="w-3 h-3" />,
    PREPARING: <ChefHat className="w-3 h-3" />,
    READY: <Receipt className="w-3 h-3" />,
    COMPLETED: <CheckCircle className="w-3 h-3" />,
    CANCELLED: <XCircle className="w-3 h-3" />,
};

const orderTypeIcons: Record<string, React.ReactNode> = {
    DINE_IN: <UtensilsCrossed className="w-4 h-4" />,
    TAKEAWAY: <ShoppingBag className="w-4 h-4" />,
    DELIVERY: <Truck className="w-4 h-4" />,
};

const OrderListPanel: React.FC<OrderListPanelProps> = ({ restaurantId, onSelectOrder }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [orderTypeFilter, setOrderTypeFilter] = useState<string>('all');
    const [activeTab, setActiveTab] = useState<'current' | 'past'>('current');

    const loadOrders = async () => {
        if (!restaurantId) return;
        setLoading(true);
        try {
            const today = new Date().toISOString().split('T')[0];
            const params: any = {};
            
            if (activeTab === 'current') {
                // Current orders: today's orders that are not completed/cancelled
                params.date = today;
            }
            
            if (statusFilter !== 'all') {
                params.status = statusFilter;
            }
            if (orderTypeFilter !== 'all') {
                params.order_type = orderTypeFilter;
            }

            const response = await getOrders(restaurantId, params);
            if (response.success && response.data) {
                let filteredOrders = response.data;
                
                // Filter by tab
                if (activeTab === 'current') {
                    filteredOrders = filteredOrders.filter(o => 
                        !['COMPLETED', 'CANCELLED'].includes(o.status)
                    );
                } else {
                    filteredOrders = filteredOrders.filter(o => 
                        ['COMPLETED', 'CANCELLED'].includes(o.status)
                    );
                }
                
                setOrders(filteredOrders);
            }
        } catch (error) {
            console.error('Error loading orders:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen) {
            loadOrders();
        }
    }, [isOpen, activeTab, statusFilter, orderTypeFilter, restaurantId]);

    const filteredOrders = orders.filter(order => {
        if (!searchQuery) return true;
        const query = searchQuery.toLowerCase();
        return (
            order.order_number?.toLowerCase().includes(query) ||
            order.customer_name?.toLowerCase().includes(query) ||
            order.customer_phone?.includes(query) ||
            order.tables?.table_number?.toLowerCase().includes(query)
        );
    });

    const formatTime = (dateStr: string) => {
        try {
            return format(new Date(dateStr), 'hh:mm a');
        } catch {
            return '-';
        }
    };

    const formatDate = (dateStr: string) => {
        try {
            return format(new Date(dateStr), 'dd MMM yyyy');
        } catch {
            return '-';
        }
    };

    return (
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2">
                    <ClipboardList className="w-4 h-4" />
                    Orders
                </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-full sm:max-w-lg p-0">
                <SheetHeader className="p-4 border-b bg-slate-50">
                    <SheetTitle className="flex items-center gap-2">
                        <ClipboardList className="w-5 h-5 text-red-600" />
                        Order List
                    </SheetTitle>
                </SheetHeader>

                <div className="flex flex-col h-[calc(100vh-80px)]">
                    {/* Tabs */}
                    <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'current' | 'past')} className="w-full">
                        <TabsList className="w-full rounded-none border-b">
                            <TabsTrigger value="current" className="flex-1">Current Orders</TabsTrigger>
                            <TabsTrigger value="past" className="flex-1">Past Orders</TabsTrigger>
                        </TabsList>
                    </Tabs>

                    {/* Filters */}
                    <div className="p-3 border-b space-y-2 bg-white">
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input
                                    placeholder="Search order #, customer..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-9 h-9"
                                />
                            </div>
                            <Button variant="outline" size="icon" onClick={loadOrders} disabled={loading}>
                                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                            </Button>
                        </div>
                        <div className="flex gap-2">
                            <Select value={statusFilter} onValueChange={setStatusFilter}>
                                <SelectTrigger className="h-8 text-xs flex-1">
                                    <SelectValue placeholder="Status" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Status</SelectItem>
                                    <SelectItem value="PENDING">Pending</SelectItem>
                                    <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                                    <SelectItem value="PREPARING">Preparing</SelectItem>
                                    <SelectItem value="READY">Ready</SelectItem>
                                    <SelectItem value="COMPLETED">Completed</SelectItem>
                                    <SelectItem value="CANCELLED">Cancelled</SelectItem>
                                </SelectContent>
                            </Select>
                            <Select value={orderTypeFilter} onValueChange={setOrderTypeFilter}>
                                <SelectTrigger className="h-8 text-xs flex-1">
                                    <SelectValue placeholder="Type" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Types</SelectItem>
                                    <SelectItem value="DINE_IN">Dine In</SelectItem>
                                    <SelectItem value="TAKEAWAY">Takeaway</SelectItem>
                                    <SelectItem value="DELIVERY">Delivery</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Order List */}
                    <ScrollArea className="flex-1">
                        {loading ? (
                            <div className="flex items-center justify-center py-12">
                                <Loader2 className="w-8 h-8 text-red-500 animate-spin" />
                            </div>
                        ) : filteredOrders.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                                <ClipboardList className="w-12 h-12 mb-2" />
                                <p>No orders found</p>
                            </div>
                        ) : (
                            <div className="p-3 space-y-2">
                                {filteredOrders.map((order) => (
                                    <Card
                                        key={order.id}
                                        className="p-3 cursor-pointer hover:shadow-md transition-shadow border-l-4"
                                        style={{ borderLeftColor: order.status === 'PENDING' ? '#eab308' : order.status === 'PREPARING' ? '#f97316' : '#94a3b8' }}
                                        onClick={() => {
                                            onSelectOrder?.(order);
                                            setIsOpen(false);
                                        }}
                                    >
                                        <div className="flex items-start justify-between mb-2">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-slate-900">#{order.order_number}</span>
                                                    <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${statusColors[order.status]}`}>
                                                        {statusIcons[order.status]}
                                                        <span className="ml-1">{order.status}</span>
                                                    </Badge>
                                                </div>
                                                <div className="flex items-center gap-2 mt-1 text-xs text-slate-500">
                                                    {orderTypeIcons[order.order_type]}
                                                    <span>{order.order_type.replace('_', ' ')}</span>
                                                    {order.tables?.table_number && (
                                                        <>
                                                            <span>•</span>
                                                            <span>Table {order.tables.table_number}</span>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-bold text-red-600">₹{order.total_amount?.toFixed(2)}</div>
                                                <div className="text-[10px] text-slate-400">{formatTime(order.created_at)}</div>
                                            </div>
                                        </div>

                                        {/* Customer Info */}
                                        {(order.customer_name || order.customer_phone) && (
                                            <div className="flex items-center gap-3 text-xs text-slate-600 mb-2">
                                                {order.customer_name && (
                                                    <span className="flex items-center gap-1">
                                                        <User className="w-3 h-3" />
                                                        {order.customer_name}
                                                    </span>
                                                )}
                                                {order.customer_phone && (
                                                    <span className="flex items-center gap-1">
                                                        <Phone className="w-3 h-3" />
                                                        {order.customer_phone}
                                                    </span>
                                                )}
                                            </div>
                                        )}

                                        {/* Items Preview */}
                                        <div className="text-xs text-slate-500 bg-slate-50 rounded p-2">
                                            {order.pos_order_items?.slice(0, 3).map((item, idx) => (
                                                <div key={idx} className="flex justify-between">
                                                    <span className={item.is_cancelled ? 'line-through text-red-400' : ''}>
                                                        {item.quantity}x {item.item_name}
                                                        {item.variant_name && ` (${item.variant_name})`}
                                                    </span>
                                                    <span>₹{item.total_amount?.toFixed(2)}</span>
                                                </div>
                                            ))}
                                            {(order.pos_order_items?.length || 0) > 3 && (
                                                <div className="text-slate-400 mt-1">
                                                    +{(order.pos_order_items?.length || 0) - 3} more items
                                                </div>
                                            )}
                                        </div>

                                        {activeTab === 'past' && (
                                            <div className="text-[10px] text-slate-400 mt-2">
                                                {formatDate(order.created_at)}
                                            </div>
                                        )}
                                    </Card>
                                ))}
                            </div>
                        )}
                    </ScrollArea>
                </div>
            </SheetContent>
        </Sheet>
    );
};

export default OrderListPanel;