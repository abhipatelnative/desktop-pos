import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
    Table as TableIcon, Loader2, Layers,
    Users, Clock, Zap, Settings, Receipt, RefreshCw, Move,
    Eye, Printer, Check, CreditCard, Plus, Trash2, IndianRupee
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
    getTablesHierarchy,
    RestaurantArea,
    RestaurantSection,
    RestaurantTable,
    getRestaurantById,
    Restaurant,
} from "@/services/posApi";
import {
    getCachedTablesHierarchy,
    getCachedTablesHierarchyImmediate,
    getCachedBillingOrders,
    setCachedTablesHierarchy,
    setCachedBillingOrders,
    getTablesCacheAge,
    formatCacheAge,
    clearRestaurantCache,
    TableHierarchy,
    updateTableInCache,
    BillingOrderCache,
} from "@/utils/posCache";
import { socketService } from "@/services/socketService";
import { useSocket } from "@/contexts/SocketContext";
import { supabase } from "@/integrations/supabase/client";
import { moveTable, printBillMobile, printSplitBill, settleBill, getOrderById, Order, SettleBillRequest } from "@/services/orderApi";


interface PrintedOrder {
    id: string;
    original_order_id: string; // Actual order ID (without split suffix)
    order_number: string;
    table_id: string;
    table_number: string;
    total_amount: number;
    customer_name?: string;
    created_at: string;
    updated_at: string;
    bill_id?: string;
    status: 'BILLING' | 'PAID';
    is_split_bill?: boolean;
    split_person_name?: string;
    split_percentage?: number;
    is_partial_payment?: boolean;
    paid_amount?: number;
    remaining_amount?: number;
}

type RestaurantTax = {
    id: string;
    tax_type: 'FORWARD' | 'BACKWARD';
    title: string;
    order_types: { delivery: boolean; pickup: boolean; dine_in: boolean };
    type: 'PERCENTAGE' | 'FIXED';
    amount: number;
    description?: string;
    is_active: boolean;
};

type SettleSettings = {
    restaurantId: string;
    gstEnabled: boolean;
    taxes: RestaurantTax[];
    roundingEnabled: boolean;
    roundingMethod: string;
    roundingTo: number;
};

type SettleTaxBreakdown = {
    id: string;
    title: string;
    tax_type: 'FORWARD' | 'BACKWARD';
    type: 'PERCENTAGE' | 'FIXED';
    rate: number;
    amount: number;
};

type SettleTotals = {
    subtotal: number;
    discountAmount: number;
    discountPercentage: number;
    taxAmount: number;
    taxBreakdown: SettleTaxBreakdown[];
    roundOff: number;
    total: number;
    isSplit: boolean;
    splitRatio: number;
    splitPersonName?: string;
};

const PAYMENT_METHOD_METADATA: Record<string, { label: string; icon: string; color: string; id: string }> = {
    cash: { id: 'CASH', label: 'Cash', icon: '💵', color: 'green' },
    upi: { id: 'UPI', label: 'UPI', icon: '📱', color: 'blue' },
    card: { id: 'CARD', label: 'Card', icon: '💳', color: 'purple' },
    wallet: { id: 'WALLET', label: 'Wallet', icon: '💰', color: 'orange' },
    bank_transfer: { id: 'BANK_TRANSFER', label: 'Bank Transfer', icon: '🏦', color: 'slate' },
    gpay: { id: 'GPAY', label: 'Gpay', icon: '💸', color: 'green' },
};

const getPaymentConfig = (key: string) => {
    const normalizedKey = key.toLowerCase().replace(/[\s_-]/g, '');
    const foundKey = Object.keys(PAYMENT_METHOD_METADATA).find(k => k.replace(/[\s_-]/g, '') === normalizedKey);
    return foundKey ? PAYMENT_METHOD_METADATA[foundKey] : { id: key, label: key, icon: '💰', color: 'slate' };
};

const getPaymentColorClasses = (color: string, isActive: boolean) => {
    const colors: Record<string, { active: string; inactive: string }> = {
        green: { active: 'bg-green-600 border-green-700 text-white', inactive: 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100' },
        blue: { active: 'bg-blue-600 border-blue-700 text-white', inactive: 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100' },
        purple: { active: 'bg-purple-600 border-purple-700 text-white', inactive: 'bg-purple-50 border-purple-200 text-purple-700 hover:bg-purple-100' },
        orange: { active: 'bg-orange-600 border-orange-700 text-white', inactive: 'bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100' },
        slate: { active: 'bg-slate-600 border-slate-700 text-white', inactive: 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100' },
    };
    return colors[color] || colors.slate;
};

const roundToTwo = (num: number): number => Math.round(num * 100) / 100;

const buildSettleSettings = (restaurant: Restaurant): SettleSettings => {
    return {
        restaurantId: restaurant.id,
        gstEnabled: restaurant.is_gst_enabled !== false,
        taxes: (restaurant.taxes || []) as RestaurantTax[],
        roundingEnabled: restaurant.rounding_enabled === true,
        roundingMethod: restaurant.rounding_method || 'ROUND_NEAREST',
        roundingTo: parseFloat(String(restaurant.rounding_to ?? 1)) || 1,
    };
};

const computeSettleTotals = (
    order: Order,
    target: PrintedOrder | null,
    settings: SettleSettings
): SettleTotals => {
    const items = order.pos_order_items || [];
    const subtotal = roundToTwo(items.reduce((sum, item) => {
        const qty = Number(item.quantity || 0);
        const cancelledQty = Number((item as any).cancelled_quantity || 0);
        const effectiveQty = (item as any).is_cancelled ? 0 : Math.max(0, qty - cancelledQty);
        const unitPrice = Number(item.unit_price || 0);
        return sum + unitPrice * effectiveQty;
    }, 0));

    const discountPercentage = Number(order.discount_percentage || 0);
    const discountAmount = roundToTwo(discountPercentage > 0
        ? (subtotal * discountPercentage) / 100
        : Number(order.discount_amount || 0));

    const discountedAmount = Math.max(0, subtotal - discountAmount);
    const orderTypeKey = order.order_type === 'DELIVERY' ? 'delivery' : order.order_type === 'DINE_IN' ? 'dine_in' : 'pickup';
    const applicableTaxes = settings.gstEnabled
        ? settings.taxes.filter(tax => tax.is_active !== false && tax.order_types?.[orderTypeKey] === true)
        : [];

    const fullTaxBreakdown: SettleTaxBreakdown[] = applicableTaxes.map((tax) => {
        const rate = Number(tax.amount || 0);
        let amount = 0;
        if (tax.type === 'PERCENTAGE') {
            if (tax.tax_type === 'FORWARD') {
                amount = (discountedAmount * rate) / 100;
            } else {
                const baseAmount = discountedAmount / (1 + rate / 100);
                amount = discountedAmount - baseAmount;
            }
        } else {
            amount = rate;
        }

        return {
            id: tax.id,
            title: tax.title,
            tax_type: tax.tax_type,
            type: tax.type,
            rate,
            amount
        };
    });

    const fullTaxAmount = roundToTwo(fullTaxBreakdown.reduce((sum, tax) => sum + tax.amount, 0));
    const forwardTaxAmount = fullTaxBreakdown
        .filter(tax => tax.tax_type === 'FORWARD')
        .reduce((sum, tax) => sum + tax.amount, 0);

    const totalBeforeRounding = roundToTwo(subtotal + forwardTaxAmount - discountAmount);

    let roundOff = 0;
    if (settings.roundingEnabled && settings.roundingMethod !== 'NONE') {
        const roundingTo = settings.roundingTo > 0 ? settings.roundingTo : 1;
        let rounded = totalBeforeRounding;
        switch (settings.roundingMethod) {
            case 'ROUND_UP':
                rounded = Math.ceil(totalBeforeRounding / roundingTo) * roundingTo;
                break;
            case 'ROUND_DOWN':
                rounded = Math.floor(totalBeforeRounding / roundingTo) * roundingTo;
                break;
            case 'ROUND_NEAREST':
            default:
                rounded = Math.round(totalBeforeRounding / roundingTo) * roundingTo;
                break;
        }
        rounded = roundToTwo(rounded);
        roundOff = roundToTwo(rounded - totalBeforeRounding);
    }

    const fullTotal = roundToTwo(totalBeforeRounding + roundOff);

    const splitConfig = target?.split_person_name
        ? (order.split_config || []).find((split: any) => split.customer_name === target.split_person_name)
        : null;
    const ratioFromConfig = splitConfig ? Number(splitConfig.percentage || 0) / 100 : null;
    const ratioFromTarget = target?.split_percentage ? Number(target.split_percentage) / 100 : null;
    const splitRatioRaw = ratioFromConfig ?? ratioFromTarget ?? 1;
    const splitRatio = Math.max(0, Math.min(1, Number.isFinite(splitRatioRaw) ? splitRatioRaw : 1));
    const isSplit = splitRatio !== 1;

    const applyRatio = (value: number) => roundToTwo(value * splitRatio);
    const taxBreakdown = isSplit
        ? fullTaxBreakdown.map(tax => ({ ...tax, amount: roundToTwo(tax.amount * splitRatio) }))
        : fullTaxBreakdown;
    const taxAmount = isSplit ? roundToTwo(fullTaxAmount * splitRatio) : fullTaxAmount;

    return {
        subtotal: isSplit ? applyRatio(subtotal) : subtotal,
        discountAmount: isSplit ? applyRatio(discountAmount) : discountAmount,
        discountPercentage,
        taxAmount,
        taxBreakdown,
        roundOff: isSplit ? applyRatio(roundOff) : roundOff,
        total: isSplit ? applyRatio(fullTotal) : fullTotal,
        isSplit,
        splitRatio,
        splitPersonName: target?.split_person_name
    };
};


const TablesView = () => {
    const navigate = useNavigate();
    const { toast } = useToast();

    // Initialize loading to false if cache exists (prevents flash of loading state)
    const [loading, setLoading] = useState(() => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (storedRestaurant) {
            try {
                const restaurantData = JSON.parse(storedRestaurant);
                const cachedHierarchy = getCachedTablesHierarchyImmediate(restaurantData.id);
                return !cachedHierarchy; // false if cache exists, true if no cache
            } catch {
                return true;
            }
        }
        return true;
    });
    const [refreshing, setRefreshing] = useState(false);
    // Initialize state from cache immediately to prevent loading flash
    const getInitialCacheState = () => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (storedRestaurant) {
            try {
                const restaurantData = JSON.parse(storedRestaurant);
                const cachedHierarchy = getCachedTablesHierarchyImmediate(restaurantData.id);
                const cachedBillingOrders = getCachedBillingOrders(restaurantData.id);
                if (cachedHierarchy) {
                    const cachedAreas = cachedHierarchy.areas.map(area => ({
                        id: area.id,
                        name: area.name,
                        floor_number: area.floor_number,
                        display_order: area.display_order,
                    }));
                    // Show all areas and sections by default
                    const allSections = cachedHierarchy.areas.flatMap(area =>
                        area.sections.map(s => ({
                            id: s.id,
                            name: s.name,
                            code: s.code,
                            display_order: s.display_order,
                        }))
                    );

                    // Get all tables from all areas
                    const allTables: RestaurantTable[] = cachedHierarchy.areas.flatMap(area =>
                        area.sections.flatMap(section =>
                            section.tables.map(table => ({
                                id: table.id,
                                table_number: table.table_number,
                                capacity: table.capacity,
                                status: table.status,
                                display_order: table.display_order || 0,
                                occupied_at: table.occupied_at,
                                current_covers: table.current_covers || 0,
                                current_order_id: table.current_order_id,
                                current_order: table.current_order,
                                section_id: section.id,
                                section_name: section.name,
                                area_id: area.id,
                                area_name: area.name,
                                area_display_order: area.display_order,
                                section_display_order: section.display_order,
                            } as unknown as RestaurantTable))
                        )
                    ).sort((a, b) => {
                        // 1. Sort by area display_order
                        const areaOrderA = (a as any).area_display_order ?? 999;
                        const areaOrderB = (b as any).area_display_order ?? 999;
                        if (areaOrderA !== areaOrderB) return areaOrderA - areaOrderB;

                        // 2. Sort by section display_order
                        const sectionOrderA = (a as any).section_display_order ?? 999;
                        const sectionOrderB = (b as any).section_display_order ?? 999;
                        if (sectionOrderA !== sectionOrderB) return sectionOrderA - sectionOrderB;

                        // 3. Sort by table display_order
                        const tableOrderA = a.display_order ?? 999;
                        const tableOrderB = b.display_order ?? 999;
                        if (tableOrderA !== tableOrderB) return tableOrderA - tableOrderB;

                        // 4. Fallback: sort by table_number
                        const numA = parseInt(a.table_number.replace(/\D/g, '')) || 0;
                        const numB = parseInt(b.table_number.replace(/\D/g, '')) || 0;
                        return numA - numB;
                    });

                    return {
                        restaurantId: restaurantData.id,
                        hierarchy: cachedHierarchy,
                        areas: cachedAreas,
                        selectedAreaId: null,
                        selectedArea: null,
                        sections: allSections,
                        tables: allTables,
                        billingOrders: cachedBillingOrders || [],
                    };
                }
            } catch (error) {
                console.error('Error loading cache:', error);
            }
        }
        return null;
    };

    const initialCache = getInitialCacheState();

    const [restaurantId, setRestaurantId] = useState<string | null>(initialCache?.restaurantId || null);
    const [hierarchy, setHierarchy] = useState<TableHierarchy | null>(initialCache?.hierarchy || null);
    const [areas, setAreas] = useState<RestaurantArea[]>(initialCache?.areas || []);
    const [selectedAreaId, setSelectedAreaId] = useState<string | null>(initialCache?.selectedAreaId || null);
    const [selectedArea, setSelectedArea] = useState<RestaurantArea | null>(initialCache?.selectedArea || null);
    const [sections, setSections] = useState<RestaurantSection[]>(initialCache?.sections || []);
    const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
    const [tables, setTables] = useState<RestaurantTable[]>(initialCache?.tables || []);
    const [cacheAge, setCacheAge] = useState<number | null>(null);
    const [printedOrders, setPrintedOrders] = useState<PrintedOrder[]>(initialCache?.billingOrders as PrintedOrder[] || []);
    const [moveTableDialogOpen, setMoveTableDialogOpen] = useState(false);
    const [selectedOrderForMove, setSelectedOrderForMove] = useState<{ orderId: string; tableId: string; tableNumber: string } | null>(null);
    const [selectedNewTableId, setSelectedNewTableId] = useState<string>("");
    const [movingTable, setMovingTable] = useState(false);
    const [printingButtons, setPrintingButtons] = useState<Record<string, boolean>>({});
    const [settleDialogOpen, setSettleDialogOpen] = useState(false);
    const [settleTargetOrder, setSettleTargetOrder] = useState<PrintedOrder | null>(null);
    const [settleOrderDetails, setSettleOrderDetails] = useState<Order | null>(null);
    const [settleLoading, setSettleLoading] = useState(false);
    const [settlingDirect, setSettlingDirect] = useState(false);
    const [settlePaymentMode, setSettlePaymentMode] = useState<string>('CASH');
    const [settlePaidAmount, setSettlePaidAmount] = useState<number>(0);
    const [settleShowPaymentSplit, setSettleShowPaymentSplit] = useState(false);
    const [settlePaymentSplits, setSettlePaymentSplits] = useState<Array<{ id: string; method: string; amount: number; customerPaid?: number }>>([]);
    const [settleSettings, setSettleSettings] = useState<SettleSettings | null>(null);
    const settleComputed = useMemo(() => {
        if (!settleOrderDetails || !settleSettings) return null;
        return computeSettleTotals(settleOrderDetails, settleTargetOrder, settleSettings);
    }, [settleOrderDetails, settleTargetOrder, settleSettings]);

    // Move mode and new dialog states
    const [moveModeEnabled, setMoveModeEnabled] = useState(false);
    const [activeMoveTab, setActiveMoveTab] = useState<'table' | 'kot' | 'item'>('table');
    const [selectedKOTs, setSelectedKOTs] = useState<string[]>([]);
    const [selectedItems, setSelectedItems] = useState<string[]>([]);
    const [itemQuantities, setItemQuantities] = useState<Record<string, number>>({});
    const [orderDetails, setOrderDetails] = useState<any>(null);
    const [orderKOTs, setOrderKOTs] = useState<any[]>([]);
    const [orderItems, setOrderItems] = useState<any[]>([]);
    const [loadingOrderData, setLoadingOrderData] = useState(false);

    // Use Socket Context for real-time updates
    const { refreshTrigger, restaurantId: contextRestaurantId, lastTableUpdate, lastOrderUpdate, lastReconnect, isConnected } = useSocket();

    // Debounce refs to prevent reflow storm on mount
    const lastLoadTimeRef = useRef<number>(Date.now()); // Treat initial cache load as a "load"
    const mountedRef = useRef(false);
    const lastSocketWakeAttemptRef = useRef(0);
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);

    // On mount: If cache was loaded in initial state, refetch full data in background so min/amount stay correct when returning from terminal
    // If no cache, do full load with loading state
    useEffect(() => {
        mountedRef.current = true;
        if (initialCache && restaurantId) {
            // Cache already rendered — refetch hierarchy + billing orders in background (loadData(true) does both)
            loadData(true);
        } else {
            // No cache, do full load
            loadData();
        }
    }, []);

    // Wake the socket back up when the user interacts with the page after the tab was idle.
    useEffect(() => {
        if (!restaurantId) return;

        const attemptSocketWake = () => {
            if (isConnected) return;

            const now = Date.now();
            if (now - lastSocketWakeAttemptRef.current < 3000) {
                return;
            }

            lastSocketWakeAttemptRef.current = now;
            const wasReconnected = socketService.ensureConnected(restaurantId);
            if (wasReconnected) {
                console.log('🔄 TablesView: user activity triggered socket reconnect');
            }
        };

        const handleVisibilityWake = () => {
            if (document.visibilityState === 'visible') {
                attemptSocketWake();
            }
        };

        window.addEventListener('focus', attemptSocketWake);
        window.addEventListener('pageshow', attemptSocketWake);
        window.addEventListener('online', attemptSocketWake);
        window.addEventListener('scroll', attemptSocketWake, { passive: true });
        window.addEventListener('pointerdown', attemptSocketWake, { passive: true });
        window.addEventListener('touchstart', attemptSocketWake, { passive: true });
        scrollContainerRef.current?.addEventListener('scroll', attemptSocketWake, { passive: true });
        document.addEventListener('visibilitychange', handleVisibilityWake);

        return () => {
            window.removeEventListener('focus', attemptSocketWake);
            window.removeEventListener('pageshow', attemptSocketWake);
            window.removeEventListener('online', attemptSocketWake);
            window.removeEventListener('scroll', attemptSocketWake);
            window.removeEventListener('pointerdown', attemptSocketWake);
            window.removeEventListener('touchstart', attemptSocketWake);
            scrollContainerRef.current?.removeEventListener('scroll', attemptSocketWake);
            document.removeEventListener('visibilitychange', handleVisibilityWake);
        };
    }, [restaurantId, isConnected]);

    // Handle socket table-updated events - update cache AND state instantly
    useEffect(() => {
        if (lastTableUpdate && restaurantId) {
            const { tableId, table_id, status, current_order_id, occupied_at, current_covers, current_order } = lastTableUpdate;
            const id = tableId || table_id;

            if (id) {
                // Update localStorage cache
                const updatedHierarchy = updateTableInCache(restaurantId, id, {
                    status,
                    current_order_id,
                    occupied_at,
                    current_covers,
                    current_order
                });

                // Update state directly from the updated cache
                if (updatedHierarchy) {
                    processHierarchyData(updatedHierarchy, restaurantId);
                }
            }
        }
    }, [lastTableUpdate, restaurantId]);

    // Handle socket order-updated events - refresh billing orders (debounced)
    useEffect(() => {
        if (lastOrderUpdate && restaurantId) {
            const now = Date.now();
            if (now - lastLoadTimeRef.current < 2000) return; // Skip if loaded <2s ago
            loadBillingOrders(restaurantId);
        }
    }, [lastOrderUpdate, restaurantId]);

    // Reload data whenever socket refresh trigger changes (skip initial mount)
    useEffect(() => {
        if (!mountedRef.current) return; // Skip pre-mount triggers
        if (refreshTrigger > 0 && restaurantId) {
            const now = Date.now();
            if (now - lastLoadTimeRef.current < 2000) return; // Skip if loaded <2s ago
            loadData(true);
        }
    }, [refreshTrigger]);

    // Handle socket reconnection - refresh all data when socket reconnects after being idle
    useEffect(() => {
        if (lastReconnect && restaurantId) {
            // Check if we've refreshed very recently to avoid double-triggers
            const now = Date.now();
            const lastRefreshTime = parseInt(sessionStorage.getItem('last_pos_refresh') || '0');
            if (now - lastRefreshTime > 5000) {
                console.log('⚡ Socket reconnected after idle! Refreshing table data...');
                sessionStorage.setItem('last_pos_refresh', now.toString());
                loadData(true);
            }
        }
    }, [lastReconnect]);

    // Reload data when restaurant changes
    useEffect(() => {
        if (contextRestaurantId && contextRestaurantId !== restaurantId) {
            console.log('🔄 Restaurant changed, reloading tables for:', contextRestaurantId);
            loadData(true);
        }
    }, [contextRestaurantId, restaurantId]);

    // Listen for move-table socket event
    useEffect(() => {
        if (!restaurantId) return;

        const handleMoveTable = () => {
            console.log('🔄 move-table event received, refreshing table data');
            loadData(true);
        };

        // Set up listener
        if (socketService.isConnected()) {
            socketService.on('move-table', handleMoveTable);
            console.log('✅ Registered move-table socket listener');
        } else {
            // Wait for connection
            const connectHandler = () => {
                socketService.on('move-table', handleMoveTable);
                console.log('✅ Registered move-table socket listener after connection');
            };
            socketService.on('connect', connectHandler);

            // Cleanup connect handler
            return () => {
                socketService.off('connect', connectHandler);
            };
        }

        // Cleanup
        return () => {
            socketService.off('move-table', handleMoveTable);
            console.log('🧹 Cleaned up move-table socket listener');
        };
    }, [restaurantId]);


    useEffect(() => {
        if (selectedAreaId && hierarchy) {
            loadAreaDetails(selectedAreaId);
        } else if (hierarchy && !selectedAreaId) {
            // When no area selected, show all sections from all areas
            const allSections = hierarchy.areas.flatMap(area =>
                area.sections.map(s => ({
                    id: s.id,
                    name: s.name,
                    code: s.code,
                } as RestaurantSection))
            );
            setSections(allSections);
            setSelectedSectionId(null);
        }
    }, [selectedAreaId, hierarchy]);


    useEffect(() => {
        if (hierarchy) {
            filterTables();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hierarchy, selectedAreaId, selectedSectionId]);


    // Filter tables from cached hierarchy based on selected area/section
    const filterTables = () => {
        if (!hierarchy) {
            setTables([]);
            return;
        }


        let filteredTables: RestaurantTable[] = [];


        hierarchy.areas.forEach(area => {
            if (selectedAreaId && area.id !== selectedAreaId) return;


            area.sections.forEach(section => {
                if (selectedSectionId && section.id !== selectedSectionId) return;


                filteredTables = [...filteredTables, ...section.tables.map(t => ({
                    ...t,
                    section_id: section.id,
                    area_id: area.id,
                    area_name: area.name,
                    area_display_order: (area as any).display_order ?? 999,
                    section_display_order: (section as any).display_order ?? 999,
                    table_display_order: (t as any).display_order ?? 999,
                } as RestaurantTable & { area_name: string; area_display_order: number; section_display_order: number; table_display_order: number }))];
            });
        });

        // Verify display orders are coming through
        if (filteredTables.length > 0) {
            console.log('🔍 [TABLE-ORDER-DEBUG] Sample table orders:', filteredTables.slice(0, 5).map(t => ({
                table: t.table_number,
                order: (t as any).table_display_order
            })));
        }


        // Sort tables by display_order hierarchy: area -> section -> table, then fallback to table_number
        const sortedTables = filteredTables.sort((a, b) => {
            // 1. Sort by area display_order (when showing all areas)
            const areaOrderA = (a as any).area_display_order ?? 999;
            const areaOrderB = (b as any).area_display_order ?? 999;
            if (areaOrderA !== areaOrderB) return areaOrderA - areaOrderB;

            // 2. Sort by section display_order (when showing all sections)
            const sectionOrderA = (a as any).section_display_order ?? 999;
            const sectionOrderB = (b as any).section_display_order ?? 999;
            if (sectionOrderA !== sectionOrderB) return sectionOrderA - sectionOrderB;

            // 3. Sort by table display_order
            const tableOrderA = (a as any).table_display_order ?? 999;
            const tableOrderB = (b as any).table_display_order ?? 999;
            if (tableOrderA !== tableOrderB) return tableOrderA - tableOrderB;

            // 4. Fallback: sort by table_number (numeric extraction)
            const numA = parseInt(a.table_number.replace(/\D/g, '')) || 0;
            const numB = parseInt(b.table_number.replace(/\D/g, '')) || 0;
            return numA - numB;
        });


        setTables(sortedTables);
    };


    const loadData = async (forceRefresh = false) => {
        try {
            // Only show loading state if NOT a background refresh
            if (!forceRefresh) {
                setLoading(true);
            }
            if (forceRefresh) setRefreshing(true);


            const storedRestaurant = localStorage.getItem("pos_current_restaurant");


            if (!storedRestaurant) {
                toast({
                    title: "Error",
                    description: "No restaurant selected",
                    variant: "destructive",
                });
                navigate("/pos/select-restaurant");
                return;
            }


            const restaurantData = JSON.parse(storedRestaurant);
            setRestaurantId(restaurantData.id);


            // For background refresh, fetch silently and only update when complete
            // For initial load, check cache first
            if (!forceRefresh) {
                const cachedHierarchy = getCachedTablesHierarchy(restaurantData.id);
                if (cachedHierarchy) {
                    console.log('📑 Using cached tables hierarchy');
                    processHierarchyData(cachedHierarchy, restaurantData.id);
                    // Don't return here - we still need to fetch billing orders!
                }
            }


            // Fetch tables hierarchy and billing orders IN PARALLEL (these are independent)
            const billingQuery = supabase
                .from('pos_orders')
                .select(`
                    id,
                    order_number,
                    table_id,
                    status,
                    total_amount,
                    customer_name,
                    created_at,
                    updated_at,
                    is_split_bill,
                    split_config,
                    restaurant_tables!pos_orders_table_id_fkey(table_number),
                    pos_bills(id, bill_status, payment_status, customer_name, split_percentage, total_amount)
                `)
                .eq('restaurant_id', restaurantData.id)
                .in('status', ['BILLING', 'PAID'])
                .order('created_at', { ascending: false });

            const [response, billingResult] = await Promise.all([
                getTablesHierarchy(restaurantData.id, { is_active: true }),
                billingQuery
            ]);

            if (response.success && response.data) {
                // Transform API response to our cache format
                const hierarchyData: TableHierarchy = {
                    areas: response.data.flatMap(floor =>
                        floor.areas.map(area => ({
                            id: area.id,
                            name: area.name,
                            display_order: (area as any).display_order,
                            floor_number: floor.floor_number,
                            sections: area.sections.map(section => ({
                                id: section.id,
                                name: section.name,
                                code: section.code,
                                display_order: (section as any).display_order,
                                tables: section.tables.map(table => ({
                                    id: table.id,
                                    table_number: table.table_number,
                                    capacity: table.capacity,
                                    status: table.status,
                                    display_order: (table as any).display_order || 0,
                                    occupied_at: table.occupied_at,
                                    current_covers: table.current_covers || 0,
                                    current_order_id: table.current_order_id,
                                    current_order: table.current_order_id ? {
                                        id: table.current_order_id,
                                        total_amount: (table as any).current_order?.total_amount || 0,
                                    } : undefined,
                                })),
                            })),
                        }))
                    ),
                };

                // Cache the data
                setCachedTablesHierarchy(restaurantData.id, hierarchyData);

                // Update UI with fresh data
                processHierarchyData(hierarchyData, restaurantData.id);
            }

            // Process billing orders from the parallel query
            const { data: billingOrders, error: billingError } = billingResult;

            if (billingError) {
                console.error('Error loading billing orders:', billingError);
            }

            if (billingOrders) {
                // Filter and format orders locally to ensure we catch the right ones
                const formattedOrders: PrintedOrder[] = billingOrders
                    .filter((order: any) => {
                        const orderIsPaid = order.status === 'PAID';
                        const orderIsCompleted = order.status === 'COMPLETED';
                        const billIsPaid = order.pos_bills?.some((b: any) => b.payment_status === 'PAID');
                        const billIsPartial = order.pos_bills?.some((b: any) => b.payment_status === 'PARTIAL');
                        const billIsSettled = order.pos_bills?.some((b: any) => b.bill_status === 'SETTLED');
                        const hasPrintedBill = order.pos_bills?.some((b: any) => b.bill_status === 'PRINTED' || b.bill_status === 'ACTIVE');

                        if (order.is_split_bill && order.split_config && Array.isArray(order.split_config)) {
                            // For split bills, exclude only if ALL persons are already settled
                            const allSplitSettled = order.split_config.every((split: any) => {
                                if (split.is_settled) return true;
                                const splitBill = order.pos_bills?.find((b: any) => b.customer_name === split.customer_name);
                                return splitBill?.bill_status === 'SETTLED';
                            });

                            if (allSplitSettled) {
                                return false;
                            }

                            return true;
                        } else {
                            // For regular bills, exclude if settled or completed
                            if (billIsSettled || orderIsCompleted) {
                                return false;
                            }
                        }

                        // Include if:
                        // 1. Order is PAID status (payment confirmed, not yet settled)
                        // 2. Bill payment_status is PAID but not SETTLED
                        // 3. Bill has PRINTED/ACTIVE status (waiting for payment)
                        // 4. Bill payment_status is PARTIAL (partial payment recorded)
                        return orderIsPaid || (billIsPaid && !billIsSettled) || hasPrintedBill || (billIsPartial && !billIsSettled);
                    })
                    .flatMap((order: any) => {
                        // Determine final status: PAID if order is PAID OR bill payment_status is PAID (but not SETTLED)
                        const orderIsPaid = order.status === 'PAID';
                        const billIsPaid = order.pos_bills?.some((b: any) => b.payment_status === 'PAID');
                        const billIsSettled = order.pos_bills?.some((b: any) => b.bill_status === 'SETTLED');
                        const finalStatus = (orderIsPaid || (billIsPaid && !billIsSettled)) ? 'PAID' : 'BILLING';

                        // Check if this is a split bill
                        if (order.is_split_bill && order.split_config && Array.isArray(order.split_config)) {
                            // Create individual PrintedOrder entries for each split person
                            return order.split_config
                                .filter((split: any) => {
                                    if (split.is_settled) return false;
                                    const splitBill = order.pos_bills?.find((b: any) => b.customer_name === split.customer_name);
                                    return splitBill?.bill_status !== 'SETTLED';
                                })
                                .map((split: any) => {
                                    const splitBill = order.pos_bills?.find((b: any) =>
                                        b.customer_name === split.customer_name
                                    );

                                    const isPartialPayment = splitBill?.is_part_payment && splitBill?.payment_status === 'PARTIAL';
                                    const remainingAmount = isPartialPayment ? (splitBill?.due_amount || 0) : 0;
                                    const paidAmount = isPartialPayment ? (splitBill?.paid_amount || 0) : 0;

                                    return {
                                        id: `${order.id}-${split.customer_name}`,
                                        original_order_id: order.id,
                                        order_number: order.order_number,
                                        table_id: order.table_id,
                                        table_number: order.restaurant_tables?.table_number || 'N/A',
                                        total_amount: splitBill?.total_amount || ((order.total_amount || 0) * split.percentage) / 100,
                                        customer_name: split.customer_name,
                                        created_at: order.created_at,
                                        updated_at: order.updated_at,
                                        bill_id: splitBill?.id,
                                        status: (splitBill?.payment_status === 'PAID' || split.is_paid) ? 'PAID' : 'BILLING',
                                        is_split_bill: true,
                                        split_person_name: split.customer_name,
                                        split_percentage: split.percentage,
                                        is_partial_payment: isPartialPayment,
                                        paid_amount: paidAmount,
                                        remaining_amount: remainingAmount
                                    } as PrintedOrder;
                                });
                        } else {
                            // Regular non-split order
                            const bill = order.pos_bills?.find((b: any) => b.bill_status === 'PRINTED' || (b.payment_status === 'PAID' && b.bill_status !== 'SETTLED') || (b.payment_status === 'PARTIAL' && b.bill_status !== 'SETTLED'));
                            const isPartialPayment = bill?.is_part_payment && bill?.payment_status === 'PARTIAL';
                            const remainingAmount = isPartialPayment ? (bill?.due_amount || 0) : 0;
                            const paidAmount = isPartialPayment ? (bill?.paid_amount || 0) : 0;
                            return [{
                                id: order.id,
                                original_order_id: order.id,
                                order_number: order.order_number,
                                table_id: order.table_id,
                                table_number: order.restaurant_tables?.table_number || 'N/A',
                                total_amount: order.total_amount || 0,
                                customer_name: order.customer_name,
                                created_at: order.created_at,
                                updated_at: order.updated_at,
                                bill_id: bill?.id,
                                status: finalStatus,
                                is_partial_payment: isPartialPayment,
                                paid_amount: paidAmount,
                                remaining_amount: remainingAmount
                            } as PrintedOrder];
                        }
                    });

                // Filter out ₹0 orders as they are likely mistakes or cancelled orders
                const activePrintedOrders = formattedOrders.filter(o => o.total_amount > 0);
                setPrintedOrders(activePrintedOrders);
                // Cache billing orders for instant loading on next visit
                setCachedBillingOrders(restaurantData.id, activePrintedOrders);
            }
        } catch (error: unknown) {
            console.error("Error loading data:", error);
            const errorMessage = error instanceof Error ? error.message : "Failed to load data";
            toast({
                title: "Error",
                description: errorMessage,
                variant: "destructive",
            });
        } finally {
            setLoading(false);
            setRefreshing(false);
            lastLoadTimeRef.current = Date.now();
        }
    };

    // Load only billing orders (for socket order-updated events)
    const loadBillingOrders = async (restId: string) => {
        try {
            const { data: billingOrders, error: billingError } = await supabase
                .from('pos_orders')
                .select(`
                    id,
                    order_number,
                    table_id,
                    status,
                    total_amount,
                    customer_name,
                    created_at,
                    updated_at,
                    is_split_bill,
                    split_config,
                    restaurant_tables!pos_orders_table_id_fkey(table_number),
                    pos_bills(id, bill_status, payment_status, customer_name, split_percentage, total_amount)
                `)
                .eq('restaurant_id', restId)
                .in('status', ['BILLING', 'PAID'])
                .order('created_at', { ascending: false });

            if (billingError) {
                console.error('Error loading billing orders:', billingError);
                return;
            }

            if (billingOrders) {
                const formattedOrders: PrintedOrder[] = billingOrders
                    .filter((order: any) => {
                        const orderIsPaid = order.status === 'PAID';
                        const orderIsCompleted = order.status === 'COMPLETED';
                        const billIsPaid = order.pos_bills?.some((b: any) => b.payment_status === 'PAID');
                        const billIsPartial = order.pos_bills?.some((b: any) => b.payment_status === 'PARTIAL');
                        const billIsSettled = order.pos_bills?.some((b: any) => b.bill_status === 'SETTLED');
                        const hasPrintedBill = order.pos_bills?.some((b: any) => b.bill_status === 'PRINTED');

                        if (order.is_split_bill && order.split_config && Array.isArray(order.split_config)) {
                            const allSplitSettled = order.split_config.every((split: any) => {
                                if (split.is_settled) return true;
                                const splitBill = order.pos_bills?.find((b: any) => b.customer_name === split.customer_name);
                                return splitBill?.bill_status === 'SETTLED';
                            });
                            if (allSplitSettled || orderIsCompleted) return false;
                            return true;
                        } else {
                            if (billIsSettled || orderIsCompleted) return false;
                        }
                        return orderIsPaid || (billIsPaid && !billIsSettled) || hasPrintedBill || (billIsPartial && !billIsSettled);
                    })
                    .flatMap((order: any) => {
                        const orderIsPaid = order.status === 'PAID';
                        const billIsPaid = order.pos_bills?.some((b: any) => b.payment_status === 'PAID');
                        const billIsSettled = order.pos_bills?.some((b: any) => b.bill_status === 'SETTLED');
                        const finalStatus = (orderIsPaid || (billIsPaid && !billIsSettled)) ? 'PAID' : 'BILLING';

                        if (order.is_split_bill && order.split_config && Array.isArray(order.split_config)) {
                            return order.split_config
                                .filter((split: any) => {
                                    if (split.is_settled) return false;
                                    const splitBill = order.pos_bills?.find((b: any) => b.customer_name === split.customer_name);
                                    return splitBill?.bill_status !== 'SETTLED';
                                })
                                .map((split: any) => {
                                    const splitBill = order.pos_bills?.find((b: any) => b.customer_name === split.customer_name);
                                    const isPartialPayment = splitBill?.is_part_payment && splitBill?.payment_status === 'PARTIAL';
                                    const remainingAmount = isPartialPayment ? (splitBill?.due_amount || 0) : 0;
                                    const paidAmount = isPartialPayment ? (splitBill?.paid_amount || 0) : 0;

                                    return {
                                        id: `${order.id}-${split.customer_name}`,
                                        original_order_id: order.id,
                                        order_number: order.order_number,
                                        table_id: order.table_id,
                                        table_number: order.restaurant_tables?.table_number || 'N/A',
                                        total_amount: splitBill?.total_amount || ((order.total_amount || 0) * split.percentage) / 100,
                                        customer_name: split.customer_name,
                                        created_at: order.created_at,
                                        updated_at: order.updated_at,
                                        bill_id: splitBill?.id,
                                        status: (splitBill?.payment_status === 'PAID' || split.is_paid) ? 'PAID' : 'BILLING',
                                        is_split_bill: true,
                                        split_person_name: split.customer_name,
                                        split_percentage: split.percentage,
                                        is_partial_payment: isPartialPayment,
                                        paid_amount: paidAmount,
                                        remaining_amount: remainingAmount
                                    } as PrintedOrder;
                                });
                        } else {
                            const bill = order.pos_bills?.find((b: any) => b.bill_status === 'PRINTED' || (b.payment_status === 'PAID' && b.bill_status !== 'SETTLED') || (b.payment_status === 'PARTIAL' && b.bill_status !== 'SETTLED'));
                            const isPartialPayment = bill?.is_part_payment && bill?.payment_status === 'PARTIAL';
                            const remainingAmount = isPartialPayment ? (bill?.due_amount || 0) : 0;
                            const paidAmount = isPartialPayment ? (bill?.paid_amount || 0) : 0;

                            return [{
                                id: order.id,
                                original_order_id: order.id,
                                order_number: order.order_number,
                                table_id: order.table_id,
                                table_number: order.restaurant_tables?.table_number || 'N/A',
                                total_amount: order.total_amount || 0,
                                customer_name: order.customer_name,
                                created_at: order.created_at,
                                updated_at: order.updated_at,
                                bill_id: bill?.id,
                                status: finalStatus,
                                is_partial_payment: isPartialPayment,
                                paid_amount: paidAmount,
                                remaining_amount: remainingAmount
                            } as PrintedOrder];
                        }
                    });

                const activePrintedOrders = formattedOrders.filter(o => o.total_amount > 0);
                setPrintedOrders(activePrintedOrders);
                // Cache billing orders for instant loading on next visit
                setCachedBillingOrders(restId, activePrintedOrders);
                lastLoadTimeRef.current = Date.now();
            }
        } catch (error) {
            console.error('Error loading billing orders:', error);
        }
    };


    const processHierarchyData = (hierarchyData: TableHierarchy, restId: string) => {
        setHierarchy(hierarchyData);


        // Extract areas for dropdown
        const extractedAreas = hierarchyData.areas
            .map(area => ({
                id: area.id,
                name: area.name,
                floor_number: area.floor_number,
                display_order: area.display_order,
            } as RestaurantArea))
            .sort((a, b) => a.display_order - b.display_order);


        setAreas(extractedAreas);


        // Don't change selectedAreaId if it's already set (preserve user's selection or initial "All Areas" state)
        // Only set sections and selectedArea if an area is currently selected
        if (selectedAreaId) {
            const area = hierarchyData.areas.find(a => a.id === selectedAreaId);
            if (area) {
                setSelectedArea({
                    id: area.id,
                    name: area.name,
                    floor_number: area.floor_number,
                } as RestaurantArea);

                const extractedSections = area.sections.map(s => ({
                    id: s.id,
                    name: s.name,
                    code: s.code,
                } as RestaurantSection));

                setSections(extractedSections);
            }
        } else {
            // If no area selected (showing all), set all sections
            const allSections = hierarchyData.areas.flatMap(area =>
                area.sections.map(s => ({
                    id: s.id,
                    name: s.name,
                    code: s.code,
                } as RestaurantSection))
            );
            setSections(allSections);
        }


        // Update cache age
        setCacheAge(getTablesCacheAge(restId));
    };


    const loadAreaDetails = (areaId: string) => {
        if (!hierarchy) return;


        const area = hierarchy.areas.find(a => a.id === areaId);
        if (area) {
            setSelectedArea({
                id: area.id,
                name: area.name,
                floor_number: area.floor_number,
            } as RestaurantArea);


            // Extract sections from hierarchy
            const extractedSections = area.sections.map(s => ({
                id: s.id,
                name: s.name,
                code: s.code,
            } as RestaurantSection));


            setSections(extractedSections);
            setSelectedSectionId(null);
        }
    };


    const handleRefresh = () => {
        if (restaurantId) {
            clearRestaurantCache(restaurantId);
        }
        loadData(true);
    };


    const getStatusColor = (status: string, table: RestaurantTable, printedOrders: PrintedOrder[]) => {
        // Check if there is an active running order that is NOT yet printed/billing
        const hasNewRunningOrder = table.current_order_id && !printedOrders.some(o => o.id === table.current_order_id || o.original_order_id === table.current_order_id);

        // Check if table has paid or billing orders (for the boxes)
        const tablePrintedOrders = printedOrders.filter(o => o.table_id === table.id);
        const hasPaidOrder = tablePrintedOrders.some(o => o.status === 'PAID');
        const hasPrintedOrder = tablePrintedOrders.some(o => o.status === 'BILLING');

        // PRIORITY 1: If table has a TRULY new running order, show as occupied/running
        // This takes precedence over the "available" state used for tables with printed bills
        if (hasNewRunningOrder) {
            return 'bg-yellow-200 hover:bg-yellow-300 border-2 border-yellow-400 text-slate-800';
        }

        // PRIORITY 2: If table has printed/billing boxes but NO new running order, 
        // show as available so the user knows they can start a new order
        if (hasPaidOrder || hasPrintedOrder) {
            return 'bg-white hover:bg-slate-50 border-2 border-slate-300 text-slate-700';
        }

        switch (status) {
            case 'AVAILABLE':
            case 'SETTLED':
                return 'bg-white hover:bg-slate-50 border-2 border-slate-300 text-slate-700';
            case 'OCCUPIED':
                return 'bg-yellow-200 hover:bg-yellow-300 border-2 border-yellow-400 text-slate-800';
            case 'RESERVED':
                return 'bg-gradient-to-br from-blue-500 to-blue-600 text-white border-2 border-blue-700';
            case 'BILLING':
                return 'bg-gradient-to-br from-yellow-500 to-yellow-600 text-white border-2 border-yellow-700';
            case 'PRINTED':
                return 'bg-gradient-to-br from-orange-500 to-orange-600 text-white border-2 border-orange-700';
            case 'BLOCKED':
                return 'bg-slate-700 hover:bg-slate-800 text-white border-2 border-slate-900';
        }
        return 'bg-white hover:bg-slate-50 border-2 border-slate-300 text-slate-700';
    };


    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'AVAILABLE':
                return 'Available';
            case 'OCCUPIED':
                return 'Running';
            case 'RESERVED':
                return 'Reserved';
            case 'BILLING':
                return 'Billing';
            case 'PRINTED':
                return 'Printed';
            case 'BLOCKED':
                return 'Blocked';
        }
        return status;
    };


    const calculateTimeElapsed = (occupiedAt?: string) => {
        if (!occupiedAt) return null;
        const occupied = new Date(occupiedAt);
        const now = new Date();
        const diffMs = now.getTime() - occupied.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        return diffMins;
    };


    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0,
        }).format(amount);
    };


    const handleTableClick = (table: RestaurantTable, event?: React.MouseEvent) => {
        // If move mode is enabled, open move dialog
        if (moveModeEnabled) {
            // Check if table has an active order to move
            if (table.current_order_id) {
                setSelectedOrderForMove({
                    orderId: table.current_order_id,
                    tableId: table.id,
                    tableNumber: table.table_number
                });
                setMoveTableDialogOpen(true);
                loadOrderDataForMove(table.current_order_id);
            } else {
                toast({
                    title: "No Order",
                    description: "This table has no active order to move",
                    variant: "destructive",
                });
            }
            return;
        }

        // Check for right-click to show move table option (legacy)
        if (event && event.button === 2) {
            event.preventDefault();
            // Check if table has an active order (not in billing mode)
            const hasPrintedOrders = printedOrders.some(o => o.table_id === table.id);
            if (table.current_order_id && (table.status === 'OCCUPIED' || table.status === 'BILLING') && !hasPrintedOrders) {
                setSelectedOrderForMove({
                    orderId: table.current_order_id,
                    tableId: table.id,
                    tableNumber: table.table_number
                });
                setMoveTableDialogOpen(true);
                loadOrderDataForMove(table.current_order_id);
                return;
            }
        }

        // Don't allow clicking blocked tables
        if (table.status === 'BLOCKED') {
            return;
        }

        // Check if this table has printed orders (Pay Bill/Settle mode)
        const hasPrintedOrders = printedOrders.some(o => o.table_id === table.id);
        // Auto-open full order for all statuses except AVAILABLE and OCCUPIED.
        const shouldOpenFullOrder = table.status !== 'AVAILABLE' && table.status !== 'OCCUPIED';
        const latestPrintedOrder = printedOrders
            .filter(o => o.table_id === table.id)
            .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0];

        // Check if there's a NEW running order (not in the printed orders list)
        const hasNewRunningOrder = table.current_order_id && !printedOrders.some(o => o.id === table.current_order_id || o.original_order_id === table.current_order_id);

        // If table has printed orders AND a new running order, open the running order
        if (hasPrintedOrders && hasNewRunningOrder) {
            if (table.current_order_id) {
                navigate(`/pos/terminal?table=${table.id}&orderId=${table.current_order_id}${shouldOpenFullOrder ? '&viewFullOrder=true' : ''}`);
            } else {
                navigate(`/pos/terminal?table=${table.id}`);
            }
            return;
        }

        // If table has printed orders but NO new running order, force create new order
        // The printed orders can only be accessed via their colored boxes (Pay Bill/Settle)
        if (hasPrintedOrders && !hasNewRunningOrder) {
            if (shouldOpenFullOrder && latestPrintedOrder?.original_order_id) {
                navigate(
                    `/pos/terminal?table=${table.id}&orderId=${latestPrintedOrder.original_order_id}&viewFullOrder=true${latestPrintedOrder.split_person_name ? `&splitPerson=${encodeURIComponent(latestPrintedOrder.split_person_name)}` : ''}`
                );
            } else {
                navigate(`/pos/terminal?table=${table.id}&newOrder=true`);
            }
            return;
        }

        // For available tables, create new order with explicit flag
        if (table.status === 'AVAILABLE') {
            navigate(`/pos/terminal?table=${table.id}&newOrder=true`);
            return;
        }

        // For occupied tables (without printed orders), open existing order
        // For non-gray/non-yellow statuses, load full order directly.
        if (table.current_order_id) {
            navigate(`/pos/terminal?table=${table.id}&orderId=${table.current_order_id}${shouldOpenFullOrder ? '&viewFullOrder=true' : ''}`);
        } else {
            navigate(`/pos/terminal?table=${table.id}`);
        }
    };

    const handlePrintQuickBill = async (
        table: RestaurantTable | { table_number: string, id: string; current_order_id?: string },
        specificOrderId?: string,
        isSplitBill?: boolean,
        splitPersonName?: string,
        billId?: string,
        printKey?: string
    ) => {
        const orderId = specificOrderId || (table as any).current_order_id || (table as any).current_order?.id;
        if (!orderId) {
            toast({
                title: "No Order",
                description: "This table/order has no active order ID.",
                variant: "destructive",
            });
            return;
        }

        if (printKey) {
            setPrintingButtons(prev => ({ ...prev, [printKey]: true }));
        }

        try {
            let res: { success: boolean, data?: any, error?: string };

            if (isSplitBill && splitPersonName) {
                console.log(`🖨️ Printing split bill for ${splitPersonName}...`);
                res = await printSplitBill(orderId, splitPersonName, billId);
            } else {
                console.log(`🖨️ Printing regular bill for order ${orderId}...`);
                res = await printBillMobile(orderId);
            }

            if (res.success) {
                toast({
                    title: isSplitBill ? "Split Bill Printed" : "Bill Printed",
                    description: isSplitBill
                        ? `Bill for ${splitPersonName} (Table ${table.table_number}) has been sent to the printer.`
                        : `Bill for table ${table.table_number} has been sent to the printer.`,
                });
            } else {
                throw new Error(res.error || "Failed to print bill");
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to print bill",
                variant: "destructive",
            });
        } finally {
            if (printKey) {
                setPrintingButtons(prev => ({ ...prev, [printKey]: false }));
            }
        }
    };

    const calculateSettleTotalPaidFromSplits = () => {
        return settlePaymentSplits.reduce((sum, split) => sum + split.amount, 0);
    };

    const calculateSettleRemainingAmount = () => {
        const total = settleComputed?.total ?? (
            settleTargetOrder?.remaining_amount && settleTargetOrder.remaining_amount > 0
                ? settleTargetOrder.remaining_amount
                : (settleTargetOrder?.total_amount || 0)
        );
        return Math.max(0, total - calculateSettleTotalPaidFromSplits());
    };

    const addSettlePaymentSplit = (method: string) => {
        setSettlePaymentSplits(prev => [
            ...prev,
            {
                id: `split_${Date.now()}_${prev.length + 1}`,
                method,
                amount: 0,
                customerPaid: method === 'CASH' ? 0 : undefined
            }
        ]);
    };

    const updateSettlePaymentSplit = (id: string, updates: Partial<{ id: string; method: string; amount: number; customerPaid?: number }>) => {
        setSettlePaymentSplits(prev => prev.map(split => split.id === id ? { ...split, ...updates } : split));
    };

    const removeSettlePaymentSplit = (id: string) => {
        setSettlePaymentSplits(prev => prev.filter(split => split.id !== id));
    };

    const autoFillSettleRemaining = (id: string) => {
        const remaining = calculateSettleRemainingAmount();
        if (remaining > 0) {
            updateSettlePaymentSplit(id, { amount: remaining });
        }
    };

    const openDirectSettleDialog = async (printedOrder: PrintedOrder) => {
        setSettleDialogOpen(true);
        setSettleLoading(true);
        setSettleTargetOrder(printedOrder);

        try {
            const orderRes = await getOrderById(printedOrder.original_order_id) as any;
            if (!orderRes.success || !orderRes.data) {
                throw new Error(orderRes.error || "Failed to load order details");
            }

            const order = orderRes.data as Order;
            let resolvedSettings = settleSettings;
            if (!resolvedSettings || resolvedSettings.restaurantId !== order.restaurant_id) {
                if (resolvedSettings && resolvedSettings.restaurantId !== order.restaurant_id) {
                    setSettleSettings(null);
                }
                resolvedSettings = null;
                const restaurantIdToLoad = order.restaurant_id || restaurantId;
                if (restaurantIdToLoad) {
                    const settingsRes = await getRestaurantById(restaurantIdToLoad);
                    if (settingsRes.success && settingsRes.data) {
                        resolvedSettings = buildSettleSettings(settingsRes.data);
                        setSettleSettings(resolvedSettings);
                    }
                }
            }
            const targetBill = order.pos_bills?.find((bill: any) =>
                (printedOrder.bill_id && bill.id === printedOrder.bill_id) ||
                (printedOrder.split_person_name && bill.customer_name === printedOrder.split_person_name)
            ) || order.pos_bills?.[0];

            let billPayments = targetBill?.pos_payments || [];
            if (targetBill?.id) {
                const { data: freshBillPayments } = await supabase
                    .from('pos_payments')
                    .select('*')
                    .eq('bill_id', targetBill.id)
                    .order('created_at', { ascending: true });

                if (freshBillPayments && freshBillPayments.length > 0) {
                    billPayments = freshBillPayments;
                }
            }

            let preBillPayments: any[] = [];
            const { data: rawPreBillPayments } = await supabase
                .from('pos_payments')
                .select('*')
                .eq('order_id', printedOrder.original_order_id)
                .is('bill_id', null)
                .order('created_at', { ascending: true });

            if (rawPreBillPayments && rawPreBillPayments.length > 0) {
                preBillPayments = printedOrder.split_person_name
                    ? rawPreBillPayments.filter((payment: any) => payment.customer_name === printedOrder.split_person_name)
                    : rawPreBillPayments;
            }

            const allPayments = [...preBillPayments, ...billPayments];
            const totalPaid = allPayments.reduce((sum: number, payment: any) => sum + Number(payment.amount || 0), 0);
            const firstPayment = allPayments[0];
            const computedTotals = resolvedSettings ? computeSettleTotals(order, printedOrder, resolvedSettings) : null;
            const resolvedBillTotal = Number(computedTotals?.total ?? targetBill?.total_amount ?? printedOrder.total_amount ?? 0);
            const resolvedRemainingAmount = Math.max(0, resolvedBillTotal - totalPaid);
            const defaultAmount = totalPaid > 0 ? resolvedRemainingAmount : resolvedBillTotal;
            const hasSavedPartPayment =
                targetBill?.is_part_payment === true ||
                targetBill?.payment_status === 'PARTIAL' ||
                printedOrder.is_partial_payment === true ||
                preBillPayments.length > 0 ||
                billPayments.length > 1;

            setSettleOrderDetails(order);
            setSettlePaymentMode(firstPayment?.payment_method || targetBill?.payment_mode || 'CASH');
            setSettlePaidAmount(totalPaid > 0 ? totalPaid : defaultAmount);

            if (hasSavedPartPayment && allPayments.length > 0) {
                setSettleShowPaymentSplit(true);
                setSettlePaymentSplits(allPayments.map((payment: any, index: number) => ({
                    id: payment.id || `split_${Date.now()}_${index}`,
                    method: payment.payment_method,
                    amount: Number(payment.amount || 0),
                    customerPaid: Number(payment.customer_paid || payment.amount || 0)
                })));
            } else if (allPayments.length === 1) {
                setSettleShowPaymentSplit(false);
                setSettlePaymentSplits([]);
            } else {
                setSettleShowPaymentSplit(false);
                setSettlePaymentSplits([]);
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to open settle dialog",
                variant: "destructive",
            });
            setSettleDialogOpen(false);
            setSettleTargetOrder(null);
        } finally {
            setSettleLoading(false);
        }
    };

    const resetDirectSettleState = () => {
        setSettleDialogOpen(false);
        setSettleTargetOrder(null);
        setSettleOrderDetails(null);
        setSettlePaymentSplits([]);
        setSettleShowPaymentSplit(false);
        setSettlePaidAmount(0);
        setSettlePaymentMode('CASH');
        setSettleLoading(false);
        setSettlingDirect(false);
    };

    const handleDirectSettle = async () => {
        if (!settleTargetOrder || !settleOrderDetails) return;

        const targetBill = settleOrderDetails.pos_bills?.find((bill: any) =>
            (settleTargetOrder.bill_id && bill.id === settleTargetOrder.bill_id) ||
            (settleTargetOrder.split_person_name && bill.customer_name === settleTargetOrder.split_person_name)
        ) || settleOrderDetails.pos_bills?.[0];

        const computedTotals = settleComputed;
        const settleTotal = Number(computedTotals?.total ?? targetBill?.total_amount ?? settleTargetOrder.total_amount ?? 0);
        const paymentAmount = settleShowPaymentSplit
            ? calculateSettleTotalPaidFromSplits()
            : Number(settlePaidAmount || 0);

        if (paymentAmount <= 0) {
            toast({
                title: "Payment Required",
                description: "Enter the payment amount before settling.",
                variant: "destructive",
            });
            return;
        }

        setSettlingDirect(true);
        try {
            const settleData: SettleBillRequest = {
                subtotal: Number(computedTotals?.subtotal ?? targetBill?.subtotal ?? settleOrderDetails.subtotal ?? 0),
                tax_amount: Number(computedTotals?.taxAmount ?? targetBill?.tax_amount ?? settleOrderDetails.tax_amount ?? 0),
                service_charge: computedTotals ? 0 : Number(targetBill?.service_charge || settleOrderDetails.service_charge || 0),
                tax_breakdown: computedTotals?.taxBreakdown ?? settleOrderDetails.tax_breakdown,
                discount_amount: Number(computedTotals?.discountAmount ?? targetBill?.discount_amount ?? settleOrderDetails.discount_amount ?? 0),
                discount_percentage: computedTotals?.discountPercentage ?? settleOrderDetails.discount_percentage,
                discount_reason: settleOrderDetails.discount_reason,
                discount_code: settleOrderDetails.discount_code,
                round_off: Number(computedTotals?.roundOff ?? targetBill?.round_off ?? settleOrderDetails.round_off ?? 0),
                total_amount: settleTotal,
                payment_mode: settleShowPaymentSplit ? settlePaymentSplits[0]?.method || 'CASH' : settlePaymentMode,
                paid_amount: paymentAmount,
                payment_amount: paymentAmount,
                customer_paid: settleShowPaymentSplit
                    ? (settlePaymentSplits.find(split => split.method === 'CASH')?.customerPaid || paymentAmount)
                    : paymentAmount,
                payments: settleShowPaymentSplit ? settlePaymentSplits.map(split => ({
                    method: split.method,
                    amount: split.amount,
                    customer_paid: split.customerPaid || split.amount
                })) : undefined,
                customer_name: settleOrderDetails.customer_name,
                customer_phone: settleOrderDetails.customer_phone,
                customer_email: settleOrderDetails.customer_email,
                customer_gst: settleOrderDetails.customer_gst,
                is_gst_bill: (settleOrderDetails as any).is_gst_bill,
                table_number: settleTargetOrder.table_number || settleOrderDetails.restaurant_tables?.table_number,
                split_person_name: settleTargetOrder.split_person_name,
                print_bill: false,
            };

            const response = await settleBill(settleTargetOrder.original_order_id, settleData) as any;
            if (!response.success) {
                throw new Error(response.error || "Failed to settle bill");
            }

            toast({
                title: "Settled",
                description: "Bill settled successfully.",
            });

            resetDirectSettleState();
            await loadData(true);
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to settle bill",
                variant: "destructive",
            });
        } finally {
            setSettlingDirect(false);
        }
    };

    // Load order data for move dialog
    const loadOrderDataForMove = async (orderId: string) => {
        setLoadingOrderData(true);
        try {
            const { data: order, error } = await supabase
                .from('pos_orders')
                .select(`
                    *,
                    items:pos_order_items(*),
                    kots:kot_tickets(*)
                `)
                .eq('id', orderId)
                .single();

            if (error) throw error;

            setOrderDetails(order);
            setOrderKOTs(order.kots || []);

            // Ensure items have kot_number field and log for debugging
            const itemsWithKOT = (order.items || []).map((item: any) => ({
                ...item,
                kot_number: item.kot_number || null // Ensure kot_number is set (even if null)
            }));
            setOrderItems(itemsWithKOT);

            console.log('📦 Loaded items for move:', itemsWithKOT.length, 'items');
            itemsWithKOT.forEach((item: any) => {
                console.log(`  - ${item.item_name}: KOT=${item.kot_number || 'NO KOT'}`);
            });

            // Initialize item quantities
            const quantities: Record<string, number> = {};
            itemsWithKOT.forEach((item: any) => {
                quantities[item.id] = item.quantity;
            });
            setItemQuantities(quantities);
        } catch (error: any) {
            console.error('Error loading order data:', error);
            toast({
                title: "Error",
                description: "Failed to load order data",
                variant: "destructive",
            });
        } finally {
            setLoadingOrderData(false);
        }
    };

    // Group items by KOT number for better display
    const orderItemsGroupedByKOT = useMemo(() => {
        const grouped: Record<string, any[]> = {};

        orderItems.forEach((item: any) => {
            // Use KOT number if available, otherwise group as "NO_KOT"
            const kotNumber = item.kot_number && item.kot_number !== 'NO_KOT' && item.kot_number.trim() !== ''
                ? item.kot_number
                : 'NO_KOT';
            if (!grouped[kotNumber]) {
                grouped[kotNumber] = [];
            }
            grouped[kotNumber].push(item);
        });

        // Convert to array and sort: KOTs first (by KOT number), then NO_KOT at the end
        const groups = Object.entries(grouped).map(([kotNumber, items]) => ({
            kot_number: kotNumber,
            items: items.sort((a: any, b: any) => a.item_name.localeCompare(b.item_name)) // Sort items within group by name
        }));

        // Sort groups: KOTs first (sorted by KOT number), then NO_KOT at the end
        return groups.sort((a, b) => {
            if (a.kot_number === 'NO_KOT') return 1; // NO_KOT goes to end
            if (b.kot_number === 'NO_KOT') return -1;
            // Sort KOTs by number (extract numeric part for proper sorting)
            const numA = parseInt(a.kot_number.split('-').pop() || '0') || 0;
            const numB = parseInt(b.kot_number.split('-').pop() || '0') || 0;
            return numA - numB;
        });
    }, [orderItems]);

    // Group available tables by section for move dialog
    const tablesForMoveBySection = useMemo(() => {
        const availableTables = tables.filter(t => t.id !== selectedOrderForMove?.tableId && t.status !== 'BLOCKED');
        const grouped: Record<string, { section: RestaurantSection; tables: RestaurantTable[] }> = {};

        sections.forEach(section => {
            const sectionTables = availableTables.filter(t => t.section_id === section.id);
            if (sectionTables.length > 0) {
                grouped[section.id] = {
                    section,
                    tables: sectionTables.sort((a, b) => {
                        const numA = parseInt(a.table_number.replace(/\D/g, '')) || 0;
                        const numB = parseInt(b.table_number.replace(/\D/g, '')) || 0;
                        return numA - numB;
                    })
                };
            }
        });

        return grouped;
    }, [tables, sections, selectedOrderForMove]);

    // Reset move state
    const resetMoveState = () => {
        setSelectedOrderForMove(null);
        setSelectedNewTableId("");
        setSelectedKOTs([]);
        setSelectedItems([]);
        setItemQuantities({});
        setOrderDetails(null);
        setOrderKOTs([]);
        setOrderItems([]);
        setActiveMoveTab('table');
    };

    // Update item quantity
    const updateItemQuantity = (itemId: string, delta: number) => {
        const currentQty = itemQuantities[itemId] || 1;
        const newQty = Math.max(1, Math.min(currentQty + delta, orderItems.find((i: any) => i.id === itemId)?.quantity || 1));
        setItemQuantities({
            ...itemQuantities,
            [itemId]: newQty
        });
    };

    const handleMoveTable = async () => {
        if (!selectedOrderForMove || !selectedNewTableId) {
            toast({
                title: "Error",
                description: "Please select a table to move to",
                variant: "destructive",
            });
            return;
        }

        // Validate based on active tab
        if (activeMoveTab === 'kot' && selectedKOTs.length === 0) {
            toast({
                title: "Error",
                description: "Please select at least one KOT to move",
                variant: "destructive",
            });
            return;
        }

        if (activeMoveTab === 'item' && selectedItems.length === 0) {
            toast({
                title: "Error",
                description: "Please select at least one item to move",
                variant: "destructive",
            });
            return;
        }

        setMovingTable(true);
        try {
            const response = await moveTable(
                selectedOrderForMove.orderId,
                selectedNewTableId,
                {
                    moveType: activeMoveTab === 'table' ? 'complete' : activeMoveTab === 'kot' ? 'kot' : 'items',
                    kotIds: activeMoveTab === 'kot' ? selectedKOTs : undefined,
                    itemIds: activeMoveTab === 'item' ? selectedItems : undefined,
                    itemQuantities: activeMoveTab === 'item' ? itemQuantities : undefined,
                }
            );

            if (response.success) {
                toast({
                    title: "Success",
                    description: `Items moved successfully`,
                });
                setMoveTableDialogOpen(false);
                resetMoveState();
                // Refresh data to reflect changes
                loadData(true);
            } else {
                toast({
                    title: "Error",
                    description: response.error || "Failed to move table",
                    variant: "destructive",
                });
            }
        } catch (error: any) {
            console.error("Move table error:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to move table",
                variant: "destructive",
            });
        } finally {
            setMovingTable(false);
        }
    };


    // Helper to check if table has pending printed order
    const hasPrintedOrder = (tableId: string) => {
        return printedOrders.some(o => o.table_id === tableId);
    };


    // Get table color - override to orange if has printed order
    const getTableColor = (table: RestaurantTable) => {
        if (hasPrintedOrder(table.id)) {
            return 'bg-orange-500 hover:bg-orange-600 text-white'; // Orange for printed bill pending
        }
        return getStatusColor(table.status, table, printedOrders);
    };


    if (loading) {
        return (
            <>
                <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                        <Loader2 className="w-8 h-8 animate-spin text-red-500 mx-auto mb-4" />
                        <p className="text-slate-600">Loading tables...</p>
                    </div>
                </div>
            </>
        );
    }


    if (areas.length === 0) {
        return (
            <>
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                                <TableIcon className="w-6 h-6 text-red-500" />
                                Table View
                            </h2>
                        </div>
                        <Button
                            onClick={() => navigate("/pos/tables")}
                            variant="outline"
                            className="border-red-300 text-red-600 hover:bg-red-50"
                        >
                            <Settings className="w-4 h-4 mr-2" />
                            Manage Tables
                        </Button>
                    </div>
                    <Card className="border-red-200 bg-white shadow-md">
                        <CardContent className="p-12 text-center">
                            <TableIcon className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                            <h3 className="text-xl font-semibold text-slate-800 mb-2">No Areas Found</h3>
                            <p className="text-slate-600 mb-6">Create areas and tables to get started</p>
                            <Button
                                onClick={() => navigate("/pos/tables")}
                                className="bg-red-500 hover:bg-red-600 text-white"
                            >
                                <Zap className="w-4 h-4 mr-2" />
                                Quick Setup
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </>
        );
    }


    // Group tables by area and section for display
    const tablesBySection = !selectedAreaId ?
        // When showing all areas, group by area first (sorted by display_order)
        hierarchy?.areas
            .sort((a, b) => ((a as any).display_order || 0) - ((b as any).display_order || 0))
            .reduce((acc, area) => {
                area.sections
                    .sort((a, b) => ((a as any).display_order || 0) - ((b as any).display_order || 0))
                    .forEach(section => {
                        const sectionTables = tables.filter(t => t.section_id === section.id);
                        if (sectionTables.length > 0) {
                            acc[`${area.id} - ${section.id}`] = {
                                section: { ...section, area_name: area.name },
                                tables: sectionTables,
                            };
                        }
                    });
                return acc;
            }, {} as Record<string, { section: any; tables: RestaurantTable[] }>) || {}
        :
        // When area is selected, group by sections only (sorted by display_order)
        sections
            .sort((a, b) => a.display_order - b.display_order)
            .reduce((acc, section) => {
                const sectionTables = tables.filter(t => t.section_id === section.id);
                if (sectionTables.length > 0 || !selectedSectionId) {
                    acc[section.id] = {
                        section,
                        tables: sectionTables,
                    };
                }
                return acc;
            }, {} as Record<string, { section: RestaurantSection; tables: RestaurantTable[] }>);


    // Calculate statistics
    const stats = {
        total: tables.length,
        available: tables.filter(t => t.status === 'AVAILABLE').length,
        occupied: tables.filter(t => t.status === 'OCCUPIED').length,
        reserved: tables.filter(t => t.status === 'RESERVED').length,
        billing: tables.filter(t => t.status === 'BILLING').length,
        printed: printedOrders.length,
        cleaning: tables.filter(t => t.status === 'CLEANING').length,
        blocked: tables.filter(t => t.status === 'BLOCKED').length,
    };

    const directSettleBill = settleOrderDetails?.pos_bills?.find((bill: any) =>
        (settleTargetOrder?.bill_id && bill.id === settleTargetOrder.bill_id) ||
        (settleTargetOrder?.split_person_name && bill.customer_name === settleTargetOrder.split_person_name)
    ) || settleOrderDetails?.pos_bills?.[0];
    const directSettleBillNumber = directSettleBill?.bill_number || directSettleBill?.invoice_number || null;
    const directSettleTotal = Number(settleComputed?.total ?? directSettleBill?.total_amount ?? settleTargetOrder?.total_amount ?? 0);
    const directSettlePaidAmount = settleShowPaymentSplit
        ? calculateSettleTotalPaidFromSplits()
        : settlePaidAmount;
    const directSettleRemaining = Math.max(0, directSettleTotal - directSettlePaidAmount);
    const cashSplit = settlePaymentSplits.find(split => split.method === 'CASH');
    const directSettleCashReturn = settleShowPaymentSplit
        ? Math.max(0, (cashSplit?.customerPaid || 0) - (cashSplit?.amount || 0))
        : Math.max(0, settlePaidAmount - directSettleTotal);


    return (
        <>
            <div className="h-full flex flex-col overflow-hidden">
                {/* Header with Filters - responsive layout */}
                <div className="flex-shrink-0 bg-white border-b border-red-200 px-3 sm:px-4 py-2 sm:py-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        {/* Title row: Table View + LIVE badge */}
                        <h2 className="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2 flex-shrink-0">
                            <TableIcon className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 flex-shrink-0" />
                            <span className="truncate">Table View</span>
                            <div className={cn(
                                "flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border flex-shrink-0",
                                isConnected
                                    ? "bg-green-50 text-green-700 border-green-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                            )} style={{
                                backgroundColor: isConnected ? '#f0fdf4' : '#fef2f2',
                                color: isConnected ? '#15803d' : '#b91c1c',
                                borderColor: isConnected ? '#bbf7d0' : '#fecaca'
                            }}>
                                <div className={cn(
                                    "w-1.5 h-1.5 rounded-full",
                                    isConnected ? "bg-green-500 animate-pulse" : "bg-red-500"
                                )} style={{ backgroundColor: isConnected ? '#22c55e' : '#ef4444' }}></div>
                                {isConnected ? "Live" : "Offline"}
                            </div>
                        </h2>
                        {/* Controls row - wraps on small screens */}
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                            {/* Move Mode Switch */}
                            <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 bg-white rounded-lg border border-slate-300">
                                <Switch
                                    checked={moveModeEnabled}
                                    onCheckedChange={setMoveModeEnabled}
                                />
                                <label className="text-xs sm:text-sm font-medium cursor-pointer text-slate-700 whitespace-nowrap hidden sm:inline">
                                    Move Mode
                                </label>
                            </div>

                            {/* Cache age - hide on very small to save space */}
                            {cacheAge !== null && (
                                <span className="text-xs text-slate-500 hidden sm:inline">
                                    {formatCacheAge(cacheAge)}
                                </span>
                            )}
                            <Button
                                onClick={handleRefresh}
                                variant="outline"
                                size="sm"
                                disabled={refreshing}
                                className="border-slate-300 text-slate-600 hover:bg-slate-50 h-8 shrink-0"
                                title={refreshing ? 'Syncing...' : 'Refresh'}
                            >
                                <RefreshCw className={`w-3.5 h-3.5 sm:mr-1.5 ${refreshing ? 'animate-spin' : ''}`} />
                                <span className="hidden sm:inline ml-0 sm:ml-0">{refreshing ? 'Syncing...' : 'Refresh'}</span>
                            </Button>

                            {/* Area and Section Selectors - responsive widths */}
                            <Select
                                value={selectedAreaId || "all"}
                                onValueChange={(value) => {
                                    setSelectedAreaId(value === "all" ? null : value);
                                    setSelectedSectionId(null);
                                }}
                            >
                                <SelectTrigger className="h-8 min-w-0 w-[100px] sm:w-[140px] md:w-[160px]">
                                    <SelectValue placeholder="Area" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Areas</SelectItem>
                                    {areas.map((area) => (
                                        <SelectItem key={area.id} value={area.id}>
                                            {area.name} {area.floor_number ? `- Floor ${area.floor_number}` : ''}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {sections.length > 0 && (
                                <Select
                                    value={selectedSectionId || "all"}
                                    onValueChange={(value) => setSelectedSectionId(value === "all" ? null : value)}
                                >
                                    <SelectTrigger className="h-8 min-w-0 w-[100px] sm:w-[140px] md:w-[160px]">
                                        <SelectValue placeholder="Section" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Sections</SelectItem>
                                        {sections.map((section) => (
                                            <SelectItem key={section.id} value={section.id}>
                                                {section.name} {section.code ? `(${section.code})` : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}

                            <Button
                                onClick={() => navigate("/pos/tables")}
                                variant="outline"
                                size="sm"
                                className="border-red-300 text-red-600 hover:bg-red-50 h-8 shrink-0"
                                title="Manage tables"
                            >
                                <Settings className="w-3.5 h-3.5 sm:mr-1.5" />
                                <span className="hidden md:inline">Manage</span>
                            </Button>
                            <Button
                                onClick={() => navigate("/pos/tables/quick-setup")}
                                variant="outline"
                                size="sm"
                                className="border-red-300 text-red-600 hover:bg-red-50 h-8 shrink-0"
                                title="Quick Setup"
                            >
                                <Zap className="w-3.5 h-3.5 sm:mr-1.5" />
                                <span className="hidden md:inline">Quick Setup</span>
                            </Button>
                        </div>
                    </div>

                    {/* Status Legend - responsive gap and wrap */}
                    <div className="flex items-center gap-2 sm:gap-4 flex-wrap mt-2 pt-2 border-t border-slate-200">
                        <div className="flex items-center gap-1.5">
                            <div className="w-2.5 h-2.5 rounded-full bg-slate-100 border border-slate-300"></div>
                            <span className="text-xs text-slate-600">Available</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-red-500 to-red-600"></div>
                            <span className="text-xs text-slate-600">Running</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-yellow-500 to-yellow-600"></div>
                            <span className="text-xs text-slate-600">Billing</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-orange-500 to-orange-600"></div>
                            <span className="text-xs text-slate-600">Printed</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-blue-500 to-blue-600"></div>
                            <span className="text-xs text-slate-600">Reserved</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div className="w-2.5 h-2.5 rounded-full bg-slate-700"></div>
                            <span className="text-xs text-slate-600">Blocked</span>
                        </div>
                        <div className="w-full sm:w-auto sm:ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-3">
                            <span className="text-xs text-slate-600">Total: <strong>{stats.total}</strong></span>
                            <span className="text-xs text-slate-600">Available: <strong className="text-green-600">{stats.available}</strong></span>
                            <span className="text-xs text-slate-600">Running: <strong className="text-red-600">{stats.occupied}</strong></span>
                            <span className="text-xs text-slate-600">Billing: <strong className="text-yellow-600">{stats.billing}</strong></span>
                            <span className="text-xs text-slate-600">Printed: <strong className="text-orange-600">{stats.printed}</strong></span>
                        </div>
                    </div>
                </div>

                {/* Table Grid */}
                <div ref={scrollContainerRef} className="flex-1 overflow-y-auto bg-slate-50 p-4">
                    {Object.keys(tablesBySection).length === 0 ? (
                        <Card className="border-red-200 bg-white shadow-md">
                            <CardContent className="p-12 text-center">
                                <Layers className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                                <h3 className="text-xl font-semibold text-slate-800 mb-2">No Tables Found</h3>
                                <p className="text-slate-600 mb-6">Create tables for this area</p>
                                <Button
                                    onClick={() => navigate(`/pos/tables/quick-setup/${selectedAreaId}`)}
                                    className="bg-red-500 hover:bg-red-600 text-white"
                                >
                                    <Zap className="w-4 h-4 mr-2" />
                                    Quick Setup
                                </Button>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="space-y-4">
                            {Object.values(tablesBySection).map(({ section, tables: sectionTables }) => (
                                <div key={section.id} className="bg-red-50/50 border border-red-200 rounded-lg p-3">
                                    {/* Section Header - Cleaner Design */}
                                    <div className="mb-3">
                                        <h3 className="text-sm font-semibold text-slate-700">
                                            {!selectedAreaId && (section as any).area_name && (
                                                <span className="text-red-600">{(section as any).area_name} - </span>
                                            )}
                                            {section.name}
                                        </h3>
                                    </div>

                                    {/* Table Grid - Simpler Cards */}
                                    <div className="grid grid-cols-4 sm:grid-cols-7 md:grid-cols-10 lg:grid-cols-11 xl:grid-cols-[repeat(14,minmax(0,1fr))] gap-2">
                                        {sectionTables.map((table) => {
                                            const timeElapsed = calculateTimeElapsed(table.occupied_at);
                                            const isOccupied = table.status === 'OCCUPIED' || table.status === 'BILLING';
                                            // Get ALL printed orders for this table (not just one)
                                            // Sort by updated_at ascending (latest last)
                                            const tablePrintedOrders = printedOrders
                                                .filter(o => o.table_id === table.id)
                                                .sort((a, b) => new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime());

                                            return (
                                                <div key={table.id} className={`contents ${tablePrintedOrders.length > 0 ? 'bg-slate-100/50 rounded-md p-1 border border-slate-200' : ''}`}>
                                                    {/* Paid/Printed Orders Boxes */}
                                                    {tablePrintedOrders.map((printedOrder) => {
                                                        const isPaid = printedOrder.status === 'PAID';
                                                        // Brown/Amber for paid, Green for printed (billing)
                                                        const boxColor = isPaid
                                                            ? "bg-amber-700 hover:bg-amber-800"
                                                            : "bg-green-500 hover:bg-green-600";
                                                        const printedOrderTimeElapsed = calculateTimeElapsed(printedOrder.created_at);
                                                        const printedOrderPrintKey = `printed_${table.id}_${printedOrder.id}`;
                                                        const isPrintedOrderPrinting = !!printingButtons[printedOrderPrintKey];

                                                        // Extract the actual order ID (remove split person suffix if present)
                                                        const actualOrderId = printedOrder.id.includes('-')
                                                            ? printedOrder.id.split('-')[0]
                                                            : printedOrder.id;

                                                        return (
                                                            <div key={printedOrder.id} className="relative">
                                                                <button
                                                                    onClick={() => navigate(`/pos/terminal?table=${table.id}&orderId=${printedOrder.original_order_id}&action=pay${printedOrder.split_person_name ? `&splitPerson=${encodeURIComponent(printedOrder.split_person_name)}` : ''}`)}
                                                                    className={`${boxColor} border text-white rounded-lg p-1 transition-all duration-200 shadow-sm hover:shadow-lg hover:-translate-y-0.5 flex flex-col items-center justify-center gap-0.5 aspect-square text-center relative overflow-hidden w-full`}
                                                                >
                                                                    <div className="font-extrabold text-xl leading-none">{table.table_number}</div>
                                                                    {printedOrder.is_split_bill && printedOrder.split_person_name && (
                                                                        <div className="text-[9px] font-semibold opacity-90 truncate max-w-full px-0.5">
                                                                            {printedOrder.split_person_name}
                                                                        </div>
                                                                    )}
                                                                    <div className="text-xs font-medium opacity-90">
                                                                        ₹{Math.round(printedOrder.total_amount).toLocaleString('en-IN')}
                                                                    </div>
                                                                    {printedOrderTimeElapsed !== null && (
                                                                        <div className="text-[10px] font-medium bg-black/15 px-1.5 py-0.5 rounded-full mt-0.5">
                                                                            {printedOrderTimeElapsed} min
                                                                        </div>
                                                                    )}
                                                                    {printedOrder.is_partial_payment && printedOrder.remaining_amount && printedOrder.remaining_amount > 0 && (
                                                                        <div className="absolute top-1 left-1 right-1">
                                                                            <div className="text-[8px] font-bold bg-orange-600 text-white rounded-full px-1.5 py-0.5 shadow-md">
                                                                                Partial: ₹{Math.round(printedOrder.remaining_amount).toLocaleString('en-IN')} left
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </button>

                                                                {/* Quick Action Icons for Printed/Paid Boxes */}
                                                                <div className="absolute -bottom-1.5 left-0 right-0 flex justify-center gap-1 z-[100]">
                                                                    <button
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            e.preventDefault();
                                                                            navigate(`/pos/terminal?table=${table.id}&orderId=${printedOrder.original_order_id}&viewFullOrder=true${printedOrder.split_person_name ? `&splitPerson=${encodeURIComponent(printedOrder.split_person_name)}` : ''}`);
                                                                        }}
                                                                        className="bg-white hover:bg-blue-50 rounded-full p-1.5 shadow-xl z-[100] border-2 border-blue-500"
                                                                        title="View Full Order"
                                                                        onMouseDown={(e) => e.stopPropagation()}
                                                                        style={{ pointerEvents: 'auto' }}
                                                                    >
                                                                        <Eye className="w-3.5 h-3.5 text-blue-600" />
                                                                    </button>
                                                                    <button
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            e.preventDefault();
                                                                            openDirectSettleDialog(printedOrder);
                                                                        }}
                                                                        className="hidden sm:inline-flex bg-white hover:bg-amber-50 rounded-full p-1.5 shadow-xl z-[100] border-2 border-amber-500"
                                                                        title="Settle Bill"
                                                                        onMouseDown={(e) => e.stopPropagation()}
                                                                        style={{ pointerEvents: 'auto' }}
                                                                    >
                                                                        <Check className="w-3.5 h-3.5 text-amber-600" />
                                                                    </button>
                                                                    <button
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            e.preventDefault();
                                                                            if (isPrintedOrderPrinting) return;
                                                                            handlePrintQuickBill(
                                                                                table,
                                                                                printedOrder.original_order_id,
                                                                                printedOrder.is_split_bill,
                                                                                printedOrder.split_person_name,
                                                                                printedOrder.bill_id,
                                                                                printedOrderPrintKey
                                                                            );
                                                                        }}
                                                                        className={cn(
                                                                            "bg-white hover:bg-green-50 rounded-full p-1.5 shadow-xl z-[100] border-2 border-green-500",
                                                                            isPrintedOrderPrinting && "opacity-80 cursor-not-allowed"
                                                                        )}
                                                                        title="Reprint Bill"
                                                                        onMouseDown={(e) => e.stopPropagation()}
                                                                        style={{ pointerEvents: 'auto' }}
                                                                        disabled={isPrintedOrderPrinting}
                                                                    >
                                                                        {isPrintedOrderPrinting ? (
                                                                            <Loader2 className="w-3.5 h-3.5 text-green-600 animate-spin" />
                                                                        ) : (
                                                                            <Printer className="w-3.5 h-3.5 text-green-600" />
                                                                        )}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                    {/* Normal Table Status Card - ALWAYS RENDERED LAST */}
                                                    <div className="relative">
                                                        <button
                                                            onClick={() => handleTableClick(table)}
                                                            className={`${getStatusColor(table.status, table, printedOrders)} rounded-lg p-1 transition-all duration-200 shadow-sm hover:shadow-lg hover:-translate-y-0.5 flex flex-col items-center justify-center gap-0.5 aspect-square text-center relative w-full`}
                                                        >
                                                            <div className="font-extrabold text-xl leading-none">{table.table_number}</div>

                                                            {/* Show time ONLY if there's a NEW running order (not in printed orders) */}
                                                            {(() => {
                                                                const hasNewRunningOrder = table.current_order_id && !tablePrintedOrders.some(o => o.id === table.current_order_id || o.original_order_id === table.current_order_id);
                                                                return hasNewRunningOrder && timeElapsed !== null && (
                                                                    <div className="text-[11px] font-medium bg-black/10 px-1.5 py-0.5 rounded-full mt-0.5">
                                                                        {timeElapsed} min
                                                                    </div>
                                                                );
                                                            })()}

                                                            {/* Show covers ONLY if there's a NEW running order (not in printed orders) */}
                                                            {(() => {
                                                                const hasNewRunningOrder = table.current_order_id && !tablePrintedOrders.some(o => o.id === table.current_order_id || o.original_order_id === table.current_order_id);
                                                                return hasNewRunningOrder && table.current_covers > 0 && (
                                                                    <div className="text-[11px] flex items-center gap-0.5 absolute top-1 right-1 opacity-80">
                                                                        <Users className="w-3.5 h-3.5" />
                                                                        {table.current_covers}
                                                                    </div>
                                                                );
                                                            })()}

                                                            {/* Show billing amount ONLY if in BILLING status and NO printed orders */}
                                                             {/* Show amount for Running or Billing when we have current_order total */}
                                                             {(() => {
                                                                const hasNewRunningOrder = table.current_order_id && !tablePrintedOrders.some(o => o.id === table.current_order_id || o.original_order_id === table.current_order_id);
                                                                const showAmount = (table as any).current_order?.total_amount != null && (hasNewRunningOrder || (table.status === 'BILLING' && tablePrintedOrders.length === 0));
                                                                return showAmount ? (
                                                                    <div className="text-xs font-medium">
                                                                        ₹{Math.round((table as any).current_order?.total_amount || 0).toLocaleString('en-IN')}
                                                                    </div>
                                                                ) : null;
                                                            })()}
                                                        </button>
                                                        {/* Quick Action Icons */}
                                                        {(() => {
                                                            // Don't show icons for available or blocked tables
                                                            if (table.status === 'AVAILABLE' || table.status === 'BLOCKED') return null;

                                                            const orderId = table.current_order_id || (table as any).current_order?.id;
                                                            if (!orderId) return null;

                                                            // NEW: Only show icons if this is a NEW running order (one that isn't already displayed as a printed/paid box)
                                                            const hasNewRunningOrder = !tablePrintedOrders.some(o => o.original_order_id === orderId);
                                                            if (!hasNewRunningOrder) return null;

                                                            const normalPrintKey = `table_${table.id}_${orderId}`;
                                                            const isNormalPrintLoading = !!printingButtons[normalPrintKey];

                                                            return (
                                                                <div className="absolute -bottom-1.5 left-0 right-0 flex justify-center gap-2 z-[100]">
                                                                    <button
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            e.preventDefault();
                                                                            navigate(`/pos/terminal?table=${table.id}&orderId=${orderId}&viewFullOrder=true`);
                                                                        }}
                                                                        className="bg-white hover:bg-blue-50 rounded-full p-1.5 shadow-xl z-[100] border-2 border-blue-500"
                                                                        title="View Full Order"
                                                                        onMouseDown={(e) => e.stopPropagation()}
                                                                        style={{ pointerEvents: 'auto' }}
                                                                    >
                                                                        <Eye className="w-3.5 h-3.5 text-blue-600" />
                                                                    </button>
                                                                    <button
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            e.preventDefault();
                                                                            if (isNormalPrintLoading) return;
                                                                            handlePrintQuickBill(table, undefined, undefined, undefined, undefined, normalPrintKey);
                                                                        }}
                                                                        className={cn(
                                                                            "bg-white hover:bg-green-50 rounded-full p-1.5 shadow-xl z-[100] border-2 border-green-500",
                                                                            isNormalPrintLoading && "opacity-80 cursor-not-allowed"
                                                                        )}
                                                                        title="Print Bill"
                                                                        onMouseDown={(e) => e.stopPropagation()}
                                                                        style={{ pointerEvents: 'auto' }}
                                                                        disabled={isNormalPrintLoading}
                                                                    >
                                                                        {isNormalPrintLoading ? (
                                                                            <Loader2 className="w-3.5 h-3.5 text-green-600 animate-spin" />
                                                                        ) : (
                                                                            <Printer className="w-3.5 h-3.5 text-green-600" />
                                                                        )}
                                                                    </button>
                                                                </div>
                                                            );
                                                        })()}
                                                        {/* Move Table Button - Only visible for occupied tables (even if there are printed/paid orders) */}
                                                        {(() => {
                                                            const orderId = table.current_order_id || (table as any).current_order?.id;
                                                            const isOccupiedOrBilling = table.status === 'OCCUPIED' || table.status === 'BILLING';
                                                            return orderId && isOccupiedOrBilling ? (
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        e.preventDefault();
                                                                        setSelectedOrderForMove({
                                                                            orderId: orderId,
                                                                            tableId: table.id,
                                                                            tableNumber: table.table_number
                                                                        });
                                                                        setMoveTableDialogOpen(true);
                                                                        loadOrderDataForMove(orderId);
                                                                    }}
                                                                    className="absolute -top-1 -left-1 bg-white hover:bg-red-50 rounded-full p-1.5 shadow-xl z-[100] border-2 border-red-500"
                                                                    title="Move to another table"
                                                                    onMouseDown={(e) => e.stopPropagation()}
                                                                    style={{ pointerEvents: 'auto' }}
                                                                >
                                                                    <Move className="w-4 h-4 text-red-600" />
                                                                </button>
                                                            ) : null;
                                                        })()}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Table State Combinations Reference */}
                    <div className="mt-8 bg-white border border-slate-200 rounded-lg p-6 shadow-sm mx-4 mb-8">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                <Layers className="w-5 h-5 text-red-500" />
                                Table State Combinations Reference
                            </h3>
                            <Badge variant="outline" className="text-slate-500 font-normal">Visual Guide</Badge>
                        </div>
                        <div className="overflow-x-auto rounded-lg border border-slate-100">
                            <table className="w-full text-sm border-collapse">
                                <thead>
                                    <tr className="bg-slate-50">
                                        <th className="border-b border-slate-200 px-4 py-3 text-left font-semibold text-slate-700">Visual Card</th>
                                        <th className="border-b border-slate-200 px-4 py-3 text-left font-semibold text-slate-700">Table Status</th>
                                        <th className="border-b border-slate-200 px-4 py-3 text-left font-semibold text-slate-700">Order/Bill Status</th>
                                        <th className="border-b border-slate-200 px-4 py-3 text-left font-semibold text-slate-700">What it means</th>
                                        <th className="border-b border-slate-200 px-4 py-3 text-left font-semibold text-slate-700">Click Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {/* Case 1: Available */}
                                    <tr className="hover:bg-slate-50/50 transition-colors">
                                        <td className="px-4 py-4">
                                            <div className="w-14 h-14 bg-white border-2 border-slate-300 rounded-lg flex items-center justify-center text-slate-700 font-bold text-xl shadow-sm">1</div>
                                        </td>
                                        <td className="px-4 py-4 font-medium text-slate-600">AVAILABLE</td>
                                        <td className="px-4 py-4 text-slate-400">No active order</td>
                                        <td className="px-4 py-4 text-slate-600 text-xs leading-relaxed">Table is clean and ready for new guests.</td>
                                        <td className="px-4 py-4 text-blue-600 font-medium text-xs">Start New Order</td>
                                    </tr>

                                    {/* Case 2: Occupied/Running */}
                                    <tr className="bg-yellow-50/20 hover:bg-yellow-50/40 transition-colors">
                                        <td className="px-4 py-4">
                                            <div className="w-14 h-14 bg-yellow-200 border-2 border-yellow-400 rounded-lg flex flex-col items-center justify-center text-slate-800 shadow-sm">
                                                <span className="font-bold text-xl">2</span>
                                                <span className="text-[10px] font-medium opacity-80">15 min</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 font-medium text-yellow-700">OCCUPIED</td>
                                        <td className="px-4 py-4 text-yellow-600">Active Order</td>
                                        <td className="px-4 py-4 text-slate-600 text-xs leading-relaxed">Guests are currently at the table. Order is being processed.</td>
                                        <td className="px-4 py-4 text-yellow-700 font-medium text-xs">Modify Order / Print Bill</td>
                                    </tr>

                                    {/* Case 3: Printed / Pay Bill */}
                                    <tr className="bg-green-50/20 hover:bg-green-50/40 transition-colors">
                                        <td className="px-4 py-4">
                                            <div className="w-14 h-14 bg-green-500 rounded-lg flex flex-col items-center justify-center text-white relative shadow-md">
                                                <span className="font-bold text-xl">3</span>
                                                <span className="text-[9px] font-bold">₹1,250</span>
                                                <span className="text-[8px] bg-black/20 rounded-full px-1.5 absolute bottom-1">Pay Bill</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 font-medium text-green-700">AVAILABLE*</td>
                                        <td className="px-4 py-4 text-green-600 italic">Bill Printed</td>
                                        <td className="px-4 py-4 text-slate-600 text-xs leading-relaxed">Bill has been presented to guest. Table is physically occupied but technically free for next order.</td>
                                        <td className="px-4 py-4 text-green-700 font-medium text-xs">Collect Payment</td>
                                    </tr>

                                    {/* Case 4: Paid / Settle */}
                                    <tr className="bg-amber-50/20 hover:bg-amber-50/40 transition-colors">
                                        <td className="px-4 py-4">
                                            <div className="w-14 h-14 bg-amber-700 rounded-lg flex flex-col items-center justify-center text-white relative shadow-md">
                                                <span className="font-bold text-xl">4</span>
                                                <span className="text-[9px] font-bold">₹2,400</span>
                                                <span className="text-[8px] bg-black/20 rounded-full px-1.5 absolute bottom-1">Settle</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 font-medium text-amber-800">AVAILABLE*</td>
                                        <td className="px-4 py-4 text-amber-700 italic">Paid (Pending Settle)</td>
                                        <td className="px-4 py-4 text-slate-600 text-xs leading-relaxed">Payment received. Needs final accountant settlement to clear.</td>
                                        <td className="px-4 py-4 text-amber-800 font-medium text-xs">Final Settlement</td>
                                    </tr>

                                    {/* Case 5: Combined States (The "Multiple Boxes") */}
                                    <tr className="hover:bg-slate-50/50 transition-colors">
                                        <td className="px-4 py-4">
                                            <div className="flex gap-1.5 items-center">
                                                <div className="w-10 h-10 bg-green-500 rounded-lg flex flex-col items-center justify-center text-white text-[10px] shadow-sm">
                                                    <span className="font-bold">5</span>
                                                    <span>Pay</span>
                                                </div>
                                                <div className="w-10 h-10 bg-yellow-200 border-2 border-yellow-400 rounded-lg flex items-center justify-center text-slate-800 font-bold shadow-sm">5</div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 font-medium text-slate-700">OCCUPIED</td>
                                        <td className="px-4 py-4 text-slate-600 font-semibold underline decoration-red-400 decoration-2">Dual State</td>
                                        <td className="px-4 py-4 text-slate-600 text-xs leading-relaxed">Pending bill from previous guest AND a live running order for new guests.</td>
                                        <td className="px-4 py-4 text-slate-700 font-medium text-xs">Access respective card</td>
                                    </tr>

                                    {/* Case 6: Blocked */}
                                    <tr className="bg-slate-50 hover:bg-slate-100 transition-colors">
                                        <td className="px-4 py-4">
                                            <div className="w-14 h-14 bg-slate-700 border-2 border-slate-900 rounded-lg flex items-center justify-center text-white font-bold text-xl opacity-80">🚫</div>
                                        </td>
                                        <td className="px-4 py-4 font-medium text-slate-500">BLOCKED</td>
                                        <td className="px-4 py-4 text-slate-400">—</td>
                                        <td className="px-4 py-4 text-slate-600 text-xs leading-relaxed">Table is out of service (Maintenance / VIP Hold).</td>
                                        <td className="px-4 py-4 text-slate-400 text-xs italic">Disabled</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                        <div className="mt-4 flex items-start gap-2 bg-blue-50/50 p-3 rounded-md border border-blue-100">
                            <div className="bg-blue-500 text-white rounded-full p-0.5 mt-0.5">
                                <Zap className="w-3 h-3" />
                            </div>
                            <p className="text-[11px] text-blue-700 italic leading-snug">
                                <strong>Note:</strong> When a table has a printed bill, it shows the colored box for payment AND a white "Available" card simultaneously. This allows the server to immediately seat new guests and start a new order even while the previous guest's payment is being processed.
                            </p>
                        </div>
                    </div>
                </div>

                <Dialog open={settleDialogOpen} onOpenChange={(open) => {
                    if (!open) {
                        resetDirectSettleState();
                    }
                }}>
                    <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden p-0 flex flex-col">
                        <DialogHeader className="px-5 py-4 border-b bg-white">
                            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
                                <CreditCard className="w-5 h-5 text-emerald-600" />
                                Settle Bill
                            </DialogTitle>
                            <DialogDescription className="text-sm text-slate-600">
                                {settleTargetOrder
                                    ? `Table ${settleTargetOrder.table_number} • Amount to settle: ₹${directSettleTotal.toFixed(2)}`
                                    : "Settle the table directly from table view."}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex-1 overflow-y-auto bg-slate-50 px-5 py-4">
                            {settleLoading ? (
                                <div className="py-16 flex items-center justify-center text-slate-500">
                                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                                    Loading bill details...
                                </div>
                            ) : (
                                <div className="flex flex-col md:flex-row gap-6">
                                    {/* Left column: form and options */}
                                    <div className="flex-1 min-w-0 space-y-4">
                                    {settleComputed && (
                                        <div className="rounded-lg border bg-white p-4 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <div className="text-sm font-semibold text-slate-700">Bill Summary</div>
                                                {settleComputed.isSplit && (
                                                    <Badge variant="outline" className="bg-white text-[10px]">
                                                        {settleComputed.splitPersonName || 'Split'} • {(settleComputed.splitRatio * 100).toFixed(0)}%
                                                    </Badge>
                                                )}
                                            </div>
                                            {directSettleBillNumber && (
                                                <div className="rounded-lg border border-emerald-100 bg-emerald-50/70 px-3 py-3">
                                                    <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                                                        Bill No
                                                    </div>
                                                    <Badge
                                                        variant="outline"
                                                        className="mt-2 h-auto rounded-full border-emerald-200 bg-white px-4 py-1.5 text-base font-bold tracking-wide text-emerald-700 shadow-sm"
                                                    >
                                                        {directSettleBillNumber}
                                                    </Badge>
                                                </div>
                                            )}
                                            <div className="flex items-center justify-between text-sm text-slate-600">
                                                <span>Subtotal</span>
                                                <span className="font-medium text-slate-800">₹{settleComputed.subtotal.toFixed(2)}</span>
                                            </div>
                                            {settleComputed.discountAmount > 0 && (
                                                <div className="flex items-center justify-between text-sm text-slate-600">
                                                    <span>
                                                        Discount{settleComputed.discountPercentage > 0 ? ` (${settleComputed.discountPercentage.toFixed(2)}%)` : ''}
                                                    </span>
                                                    <span className="font-medium text-red-600">-₹{settleComputed.discountAmount.toFixed(2)}</span>
                                                </div>
                                            )}
                                            {(settleComputed.taxBreakdown.length > 0 || settleComputed.taxAmount > 0) && (
                                                <div className="space-y-1">
                                                    <div className="flex items-center justify-between text-sm text-slate-600">
                                                        <span>Tax</span>
                                                        <span className="font-medium text-slate-800">₹{settleComputed.taxAmount.toFixed(2)}</span>
                                                    </div>
                                                    {settleComputed.taxBreakdown.length > 0 && (
                                                        <div className="space-y-0.5 pl-2">
                                                            {settleComputed.taxBreakdown.map((tax) => (
                                                                <div key={tax.id} className="flex items-center justify-between text-[11px] text-slate-500">
                                                                    <span className="truncate">
                                                                        {tax.title}{tax.type === 'PERCENTAGE' ? ` (${tax.rate}%)` : ` (₹${tax.rate})`}
                                                                    </span>
                                                                    <span>₹{tax.amount.toFixed(2)}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                            <div className="flex items-center justify-between text-sm text-slate-600">
                                                <span>Round Off</span>
                                                <span className={`font-medium ${settleComputed.roundOff < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                                                    {settleComputed.roundOff >= 0 ? '+' : ''}₹{settleComputed.roundOff.toFixed(2)}
                                                </span>
                                            </div>
                                            <Separator />
                                            <div className="flex items-center justify-between text-base font-semibold text-slate-800">
                                                <span>Net Total</span>
                                                <span>₹{settleComputed.total.toFixed(2)}</span>
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex items-center justify-between rounded-lg border bg-white px-4 py-3">
                                        <div>
                                            <div className="text-sm font-semibold text-slate-700">Payment Strategy</div>
                                            <div className="text-xs text-slate-500">Use one method or enable part payment.</div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-medium text-slate-500">Part Payment</span>
                                            <Switch
                                                checked={settleShowPaymentSplit}
                                                onCheckedChange={(checked) => {
                                                    setSettleShowPaymentSplit(checked);
                                                    if (!checked) {
                                                        setSettlePaymentSplits([]);
                                                    } else if (settlePaymentSplits.length === 0) {
                                                        addSettlePaymentSplit(settlePaymentMode || 'CASH');
                                                    }
                                                }}
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                                        {Object.keys(PAYMENT_METHOD_METADATA).map((key) => {
                                            const config = getPaymentConfig(key);
                                            const isActive = settleShowPaymentSplit
                                                ? settlePaymentSplits.some(split => split.method === config.id)
                                                : settlePaymentMode === config.id;
                                            const colorClasses = getPaymentColorClasses(config.color, isActive);

                                            return (
                                                <button
                                                    key={config.id}
                                                    type="button"
                                                    onClick={() => {
                                                        if (settleShowPaymentSplit) {
                                                            if (!settlePaymentSplits.some(split => split.method === config.id)) {
                                                                addSettlePaymentSplit(config.id);
                                                            }
                                                        } else {
                                                            setSettlePaymentMode(config.id);
                                                        }
                                                    }}
                                                    className={cn(
                                                        "h-11 rounded-md border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 px-2",
                                                        isActive ? colorClasses.active : colorClasses.inactive
                                                    )}
                                                >
                                                    <span>{config.icon}</span>
                                                    <span>{config.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {!settleShowPaymentSplit && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label className="text-sm font-medium text-slate-600">Payment Method</Label>
                                                <Select value={settlePaymentMode} onValueChange={setSettlePaymentMode}>
                                                    <SelectTrigger className="bg-white">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {Object.keys(PAYMENT_METHOD_METADATA).map((key) => {
                                                            const config = getPaymentConfig(key);
                                                            return (
                                                                <SelectItem key={config.id} value={config.id}>
                                                                    {config.icon} {config.label}
                                                                </SelectItem>
                                                            );
                                                        })}
                                                    </SelectContent>
                                                </Select>
                                            </div>

                                            <div className="space-y-2">
                                                <Label className="text-sm font-medium text-slate-600">Paid Amount</Label>
                                                <div className="relative">
                                                    <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                                    <Input
                                                        type="number"
                                                        value={settlePaidAmount || ""}
                                                        onChange={(e) => setSettlePaidAmount(parseFloat(e.target.value) || 0)}
                                                        min="0"
                                                        step="0.01"
                                                        placeholder="0.00"
                                                        className="pl-9 bg-white font-semibold"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {settleShowPaymentSplit && (
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-sm font-medium text-slate-600">Payment Splits</Label>
                                                <Badge variant="outline" className="bg-white">{settlePaymentSplits.length} Methods</Badge>
                                            </div>

                                            {settlePaymentSplits.map((split, index) => (
                                                <div key={split.id} className="rounded-lg border bg-white p-4 space-y-3 shadow-sm">
                                                    <div className="flex items-center gap-2">
                                                        <Select
                                                            value={split.method}
                                                            onValueChange={(value) => {
                                                                updateSettlePaymentSplit(split.id, {
                                                                    method: value,
                                                                    customerPaid: value === 'CASH' ? split.customerPaid || split.amount || 0 : undefined
                                                                });
                                                            }}
                                                        >
                                                            <SelectTrigger className="h-10 flex-1 bg-slate-50">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {Object.keys(PAYMENT_METHOD_METADATA).map((key) => {
                                                                    const config = getPaymentConfig(key);
                                                                    return (
                                                                        <SelectItem key={config.id} value={config.id}>
                                                                            {config.icon} {config.label}
                                                                        </SelectItem>
                                                                    );
                                                                })}
                                                            </SelectContent>
                                                        </Select>

                                                        {index === settlePaymentSplits.length - 1 && (
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-10 px-3"
                                                                onClick={() => autoFillSettleRemaining(split.id)}
                                                            >
                                                                Fill
                                                            </Button>
                                                        )}

                                                        {settlePaymentSplits.length > 1 && (
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="icon"
                                                                className="h-10 w-10 text-red-500"
                                                                onClick={() => removeSettlePaymentSplit(split.id)}
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </Button>
                                                        )}
                                                    </div>

                                                    <div className={cn("grid gap-3", split.method === 'CASH' ? "md:grid-cols-2" : "grid-cols-1")}>
                                                        <div className="space-y-2">
                                                            <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Amount</Label>
                                                            <Input
                                                                type="number"
                                                                value={split.amount || ""}
                                                                onChange={(e) => updateSettlePaymentSplit(split.id, {
                                                                    amount: parseFloat(e.target.value) || 0
                                                                })}
                                                                min="0"
                                                                step="0.01"
                                                                className="bg-slate-50 font-semibold"
                                                            />
                                                        </div>

                                                        {split.method === 'CASH' && (
                                                            <div className="space-y-2">
                                                                <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Customer Paid</Label>
                                                                <Input
                                                                    type="number"
                                                                    value={split.customerPaid || ""}
                                                                    onChange={(e) => updateSettlePaymentSplit(split.id, {
                                                                        customerPaid: parseFloat(e.target.value) || 0
                                                                    })}
                                                                    min="0"
                                                                    step="0.01"
                                                                    className="bg-slate-50 font-semibold"
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}

                                            <Button
                                                type="button"
                                                variant="outline"
                                                className="w-full h-10 border-dashed"
                                                onClick={() => addSettlePaymentSplit('CASH')}
                                            >
                                                <Plus className="w-4 h-4 mr-2" />
                                                Add Payment Method
                                            </Button>
                                        </div>
                                    )}
                                    </div>

                                    {/* Right column: summary totals */}
                                    <div className="shrink-0 w-full md:w-72 space-y-4">
                                        <div className="grid grid-cols-2 md:grid-cols-1 gap-3">
                                            <div className="rounded-lg border bg-white p-3">
                                                <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Bill Total</div>
                                                <div className="mt-1 text-2xl font-bold text-slate-900">₹{directSettleTotal.toFixed(2)}</div>
                                            </div>
                                            <div className="rounded-lg border bg-white p-3">
                                                <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Total Paid</div>
                                                <div className="mt-1 text-2xl font-bold text-blue-600">₹{directSettlePaidAmount.toFixed(2)}</div>
                                            </div>
                                            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                                                <div className="text-[11px] uppercase tracking-wide text-emerald-700 font-semibold">Remaining</div>
                                                <div className="mt-1 text-2xl font-bold text-emerald-700">₹{directSettleRemaining.toFixed(2)}</div>
                                            </div>
                                            <div className="rounded-lg border bg-white p-3">
                                                <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Change Return</div>
                                                <div className="mt-1 text-2xl font-bold text-slate-800">₹{directSettleCashReturn.toFixed(2)}</div>
                                            </div>
                                        </div>

                                        {settleShowPaymentSplit && settlePaymentSplits.length > 0 && (
                                            <>
                                                <Separator />
                                                <p className="text-xs text-slate-500">
                                                    The bill can stay partially paid if total paid is less than the remaining amount.
                                                </p>
                                            </>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <DialogFooter className="px-5 py-4 border-t bg-white flex-row gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                className="flex-1"
                                onClick={resetDirectSettleState}
                                disabled={settlingDirect}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                                onClick={handleDirectSettle}
                                disabled={
                                    settleLoading ||
                                    settlingDirect ||
                                    !settleTargetOrder ||
                                    !settleOrderDetails ||
                                    (settleShowPaymentSplit
                                        ? settlePaymentSplits.length === 0 || calculateSettleTotalPaidFromSplits() === 0
                                        : settlePaidAmount <= 0)
                                }
                            >
                                {settlingDirect ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Settling...
                                    </>
                                ) : (
                                    <>Settle ₹{directSettlePaidAmount.toFixed(2)}</>
                                )}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Move KOT/Items Dialog */}
                <Dialog open={moveTableDialogOpen} onOpenChange={(open) => {
                    setMoveTableDialogOpen(open);
                    if (!open) {
                        resetMoveState();
                    }
                }}>
                    <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
                        <DialogHeader>
                            <DialogTitle>
                                Move KOT/Items - {selectedOrderForMove?.tableNumber}
                            </DialogTitle>
                        </DialogHeader>

                        {loadingOrderData ? (
                            <div className="flex items-center justify-center py-20">
                                <Loader2 className="w-8 h-8 animate-spin text-red-500" />
                            </div>
                        ) : (
                            <>
                                <Tabs value={activeMoveTab} onValueChange={(v) => setActiveMoveTab(v as any)} className="flex-1 flex flex-col overflow-hidden">
                                    <TabsList className="grid w-full grid-cols-3">
                                        <TabsTrigger value="table">Table Wise</TabsTrigger>
                                        <TabsTrigger value="kot">KOT Wise</TabsTrigger>
                                        <TabsTrigger value="item">Item Wise</TabsTrigger>
                                    </TabsList>

                                    {/* Tab 1: Table Wise - Complete Table Move */}
                                    <TabsContent value="table" className="flex-1 overflow-auto mt-4">
                                        <div className="flex justify-center items-center min-h-[400px] py-4">
                                            <div className="w-full max-w-5xl">
                                                <div className="mb-4 text-center">
                                                    <h3 className="text-lg font-semibold text-slate-700 mb-2">Select Target Table</h3>
                                                    <p className="text-sm text-slate-500">Complete table move (all items and KOTs)</p>
                                                </div>
                                                <div className="border rounded-lg p-4 overflow-y-auto max-h-[500px]">
                                                    <div className="space-y-5">
                                                        {Object.entries(tablesForMoveBySection).map(([sectionId, { section, tables: sectionTables }]) => (
                                                            <div key={sectionId}>
                                                                {/* Section Header */}
                                                                <div className="mb-3">
                                                                    <h4 className="text-sm font-semibold text-slate-700 border-b border-slate-200 pb-2">{section.name}</h4>
                                                                </div>
                                                                {/* Tables Grid */}
                                                                <div className="grid grid-cols-6 gap-3">
                                                                    {sectionTables.map((table) => (
                                                                        <button
                                                                            key={table.id}
                                                                            onClick={() => setSelectedNewTableId(table.id)}
                                                                            className={cn(
                                                                                "w-16 h-16 rounded border-2 flex items-center justify-center font-bold text-lg transition-all",
                                                                                selectedNewTableId === table.id
                                                                                    ? "border-red-500 bg-red-50 text-red-700 shadow-md"
                                                                                    : table.status === 'AVAILABLE'
                                                                                        ? "border-dashed border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
                                                                                        : "border-solid border-slate-400 bg-slate-50 hover:bg-slate-100 text-slate-700"
                                                                            )}
                                                                        >
                                                                            {table.table_number}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </TabsContent>

                                    {/* Tab 2: KOT Wise - Move Specific KOTs */}
                                    <TabsContent value="kot" className="flex-1 overflow-auto mt-4">
                                        <div className="grid grid-cols-2 gap-4 min-h-[400px]">
                                            {/* Left: KOT List */}
                                            <div className="border rounded-lg p-4 overflow-y-auto max-h-[500px]">
                                                <h3 className="font-semibold mb-3 text-slate-700">Select KOT(s)</h3>
                                                {orderKOTs.length === 0 ? (
                                                    <div className="text-center text-slate-400 py-8">No KOTs found</div>
                                                ) : (
                                                    orderKOTs.map((kot: any) => (
                                                        <div key={kot.id} className="mb-3 p-3 border rounded hover:bg-slate-50">
                                                            <div className="flex items-center gap-2">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={selectedKOTs.includes(kot.id)}
                                                                    onChange={(e) => {
                                                                        if (e.target.checked) {
                                                                            setSelectedKOTs([...selectedKOTs, kot.id]);
                                                                        } else {
                                                                            setSelectedKOTs(selectedKOTs.filter(id => id !== kot.id));
                                                                        }
                                                                    }}
                                                                    className="w-4 h-4"
                                                                />
                                                                <div className="flex-1">
                                                                    <div className="font-medium text-slate-800">KOT No: {kot.kot_number}</div>
                                                                    <div className="text-sm text-slate-500">
                                                                        Table No. {kot.table_number}
                                                                    </div>
                                                                    <div className="text-xs text-slate-400 mt-1">
                                                                        {Array.isArray(kot.items) ? kot.items.length : 0} items
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            {/* Items list */}
                                                            {Array.isArray(kot.items) && kot.items.length > 0 && (
                                                                <div className="mt-2 ml-6 text-sm text-slate-600">
                                                                    {kot.items.slice(0, 3).map((item: any, idx: number) => (
                                                                        <div key={idx} className="text-xs">
                                                                            • {item.item_name || item.name} x{item.quantity || 1}
                                                                        </div>
                                                                    ))}
                                                                    {kot.items.length > 3 && (
                                                                        <div className="text-xs text-slate-400">+ {kot.items.length - 3} more</div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    ))
                                                )}
                                            </div>

                                            {/* Right: Table Grid - Grouped by Section */}
                                            <div className="border rounded-lg p-4 overflow-y-auto max-h-[450px]">
                                                <h3 className="font-semibold mb-3 text-slate-700">Select Target Table</h3>
                                                <div className="space-y-4">
                                                    {Object.entries(tablesForMoveBySection).map(([sectionId, { section, tables: sectionTables }]) => (
                                                        <div key={sectionId}>
                                                            {/* Section Header */}
                                                            <div className="mb-2">
                                                                <h4 className="text-sm font-semibold text-slate-600">{section.name}</h4>
                                                            </div>
                                                            {/* Tables Grid */}
                                                            <div className="grid grid-cols-4 gap-3">
                                                                {sectionTables.map((table) => (
                                                                    <button
                                                                        key={table.id}
                                                                        onClick={() => setSelectedNewTableId(table.id)}
                                                                        className={cn(
                                                                            "w-16 h-16 rounded border-2 flex items-center justify-center font-bold text-lg transition-all",
                                                                            selectedNewTableId === table.id
                                                                                ? "border-red-500 bg-red-50 text-red-700 shadow-md"
                                                                                : table.status === 'AVAILABLE'
                                                                                    ? "border-dashed border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
                                                                                    : "border-solid border-slate-400 bg-slate-50 hover:bg-slate-100 text-slate-700"
                                                                        )}
                                                                    >
                                                                        {table.table_number}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </TabsContent>

                                    {/* Tab 3: Item Wise - Move Specific Items */}
                                    <TabsContent value="item" className="flex-1 overflow-auto mt-4">
                                        <div className="grid grid-cols-2 gap-4 min-h-[400px]">
                                            {/* Left: Item List */}
                                            <div className="border rounded-lg p-4 overflow-y-auto max-h-[500px]">
                                                <h3 className="font-semibold mb-3 text-slate-700">Select Items</h3>
                                                {orderItemsGroupedByKOT.length === 0 ? (
                                                    <div className="text-center text-slate-400 py-8">No items found</div>
                                                ) : (
                                                    <div className="space-y-3">
                                                        {orderItemsGroupedByKOT.map((group: any) => {
                                                            const isNoKOT = group.kot_number === 'NO_KOT';
                                                            return (
                                                                <div key={group.kot_number} className="space-y-2">
                                                                    {/* KOT Header - Show for each KOT group */}
                                                                    {!isNoKOT && (
                                                                        <div className="flex items-center gap-2 px-2 py-1.5 bg-orange-50 border border-orange-200 rounded-md">
                                                                            <Receipt className="w-4 h-4 text-orange-600 flex-shrink-0" />
                                                                            <span className="text-xs font-bold text-orange-700">
                                                                                KOT No. {group.kot_number}
                                                                            </span>
                                                                            <Badge variant="secondary" className="ml-auto text-xs">
                                                                                {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                                                                            </Badge>
                                                                        </div>
                                                                    )}

                                                                    {/* Items in this KOT group */}
                                                                    {group.items.map((item: any) => {
                                                                        const canMove = !['SERVED', 'READY'].includes(item.status);
                                                                        return (
                                                                            <div
                                                                                key={item.id}
                                                                                className={cn(
                                                                                    "p-2.5 border rounded-lg transition-colors",
                                                                                    !canMove
                                                                                        ? "opacity-50 bg-slate-50 border-slate-200"
                                                                                        : "bg-white border-slate-200 hover:border-orange-300 hover:bg-orange-50/30"
                                                                                )}
                                                                            >

                                                                                {/* Item Row */}
                                                                                <div className="flex items-center gap-3">
                                                                                    <input
                                                                                        type="checkbox"
                                                                                        checked={selectedItems.includes(item.id)}
                                                                                        disabled={!canMove}
                                                                                        onChange={(e) => {
                                                                                            if (e.target.checked) {
                                                                                                setSelectedItems([...selectedItems, item.id]);
                                                                                            } else {
                                                                                                setSelectedItems(selectedItems.filter(id => id !== item.id));
                                                                                            }
                                                                                        }}
                                                                                        className="w-4 h-4 text-orange-600 border-slate-300 rounded focus:ring-orange-500 disabled:opacity-50"
                                                                                    />
                                                                                    <div className="flex-1 min-w-0">
                                                                                        <div className="font-medium text-sm text-slate-800 truncate">{item.item_name}</div>
                                                                                        <div className="flex items-center gap-2 mt-0.5">
                                                                                            {item.variant_name && (
                                                                                                <span className="text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                                                                                                    {item.variant_name}
                                                                                                </span>
                                                                                            )}
                                                                                            {item.status && (
                                                                                                <span className={cn(
                                                                                                    "text-xs px-1.5 py-0.5 rounded",
                                                                                                    item.status === 'PENDING' ? "bg-yellow-100 text-yellow-700" :
                                                                                                        item.status === 'PREPARING' ? "bg-blue-100 text-blue-700" :
                                                                                                            item.status === 'READY' ? "bg-green-100 text-green-700" :
                                                                                                                item.status === 'SERVED' ? "bg-slate-100 text-slate-700" :
                                                                                                                    "bg-slate-100 text-slate-600"
                                                                                                )}>
                                                                                                    {item.status}
                                                                                                </span>
                                                                                            )}
                                                                                        </div>
                                                                                    </div>
                                                                                    {/* <div className="flex items-center gap-1.5">
                                                                                    <button
                                                                                        onClick={() => updateItemQuantity(item.id, -1)}
                                                                                        disabled={!canMove || (itemQuantities[item.id] || item.quantity) <= 1}
                                                                                        className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center text-sm hover:bg-red-50 hover:border-red-300 hover:text-red-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                                                                    >
                                                                                        -
                                                                                    </button>
                                                                                    <input
                                                                                        type="number"
                                                                                        value={itemQuantities[item.id] || item.quantity}
                                                                                        onChange={(e) => {
                                                                                            const newQty = Math.max(1, Math.min(parseInt(e.target.value) || 1, item.quantity));
                                                                                            setItemQuantities({
                                                                                                ...itemQuantities,
                                                                                                [item.id]: newQty
                                                                                            });
                                                                                        }}
                                                                                        className="w-12 text-center border border-slate-300 rounded text-sm font-medium focus:border-orange-400 focus:ring-1 focus:ring-orange-400"
                                                                                        min="1"
                                                                                        max={item.quantity}
                                                                                        disabled={!canMove}
                                                                                    />
                                                                                    <button
                                                                                        onClick={() => updateItemQuantity(item.id, 1)}
                                                                                        disabled={!canMove || (itemQuantities[item.id] || item.quantity) >= item.quantity}
                                                                                        className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center text-sm hover:bg-green-50 hover:border-green-300 hover:text-green-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                                                                    >
                                                                                        +
                                                                                    </button>
                                                                                </div> */}
                                                                                    {!canMove && (
                                                                                        <span className="text-xs text-red-500 whitespace-nowrap font-medium">Cannot move</span>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Right: Table Grid - Grouped by Section */}
                                            <div className="border rounded-lg p-4 overflow-y-auto max-h-[450px]">
                                                <h3 className="font-semibold mb-3 text-slate-700">Select Target Table</h3>
                                                <div className="space-y-4">
                                                    {Object.entries(tablesForMoveBySection).map(([sectionId, { section, tables: sectionTables }]) => (
                                                        <div key={sectionId}>
                                                            {/* Section Header */}
                                                            <div className="mb-2">
                                                                <h4 className="text-sm font-semibold text-slate-600">{section.name}</h4>
                                                            </div>
                                                            {/* Tables Grid */}
                                                            <div className="grid grid-cols-4 gap-3">
                                                                {sectionTables.map((table) => (
                                                                    <button
                                                                        key={table.id}
                                                                        onClick={() => setSelectedNewTableId(table.id)}
                                                                        className={cn(
                                                                            "w-16 h-16 rounded border-2 flex items-center justify-center font-bold text-lg transition-all",
                                                                            selectedNewTableId === table.id
                                                                                ? "border-red-500 bg-red-50 text-red-700 shadow-md"
                                                                                : table.status === 'AVAILABLE'
                                                                                    ? "border-dashed border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
                                                                                    : "border-solid border-slate-400 bg-slate-50 hover:bg-slate-100 text-slate-700"
                                                                        )}
                                                                    >
                                                                        {table.table_number}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </TabsContent>
                                </Tabs>

                                <DialogFooter className="mt-4">
                                    <Button
                                        variant="outline"
                                        onClick={() => {
                                            setMoveTableDialogOpen(false);
                                            resetMoveState();
                                        }}
                                        disabled={movingTable}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        onClick={handleMoveTable}
                                        disabled={movingTable || !selectedNewTableId}
                                        className="bg-red-500 hover:bg-red-600 text-white"
                                    >
                                        {movingTable ? (
                                            <>
                                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                                Moving...
                                            </>
                                        ) : (
                                            <>
                                                <Move className="w-4 h-4 mr-2" />
                                                Move
                                            </>
                                        )}
                                    </Button>
                                </DialogFooter>
                            </>
                        )}
                    </DialogContent>
                </Dialog>
            </div>
        </>
    );
};



export default TablesView;

