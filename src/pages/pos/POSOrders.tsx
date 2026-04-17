import React, { useState, useEffect, useMemo, useRef } from "react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import {
    Search, Filter, Clock, Calendar,
    User, Phone, DollarSign, Receipt,
    Printer, CheckCircle2, XCircle,
    UtensilsCrossed, Bike, Loader2, ChevronDown, ChevronUp,
    ChefHat, Package, ShoppingBag, FileText,
    Edit2, Save, X, Plus, Minus, Trash2, MoreHorizontal,
    ArrowUpDown,
    LayoutList,
    Wallet,
    FileX, Eye,
    ChevronLeft,
    ChevronRight,
    CreditCard,
    Upload,
    History,
    RefreshCw,
    MapPin,
    IndianRupee,
    Scissors,
    Check
} from "lucide-react";
import ImportCSVDialog from "@/components/pos/ImportCSVDialog";
import ImportProgressBar from "@/components/pos/ImportProgressBar";
import OrderEditHistoryDialog from "@/components/pos/OrderEditHistoryDialog";
import { format } from "date-fns";
import { formatBillCreatedAtList, formatBillCreatedAtTable, formatBillCreatedAtSheet, formatBillCreatedAtDate, formatBillCreatedAtTime, formatBillCreatedAtKotShort, formatBillCreatedAtKotCard } from "@/utils/posDateUtils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table";
import {
    Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter
} from "@/components/ui/sheet";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { getOrders, getKOTs, settleBill, reprintBill, printBillMobile, reprintKOT, SettleBillRequest, Order, OrderItem, KOT, createOrder, CreateOrderRequest, OrderItemRequest, updatePaymentMethod, toggleImportedPartPayment, getOrderById, getBillPDFBlob, editOrder, splitBill, SplitBillRequest, printSplitBill, markSplitPersonAsPaid, markOrderAsUnpaid, updateSplitBillProfile } from "@/services/orderApi";
import { generateBillPDF } from "@/utils/billPdfGenerator";
import { getAreas, RestaurantTable, getPOSUsers, getMenuCategories, getMenuItems, getItemVariants, MenuItem, MenuCategory, ItemVariant, POSUser } from "@/services/posApi";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SplitPerson, generateEqualSplits, balanceSplits, validateSplits } from "@/utils/splitBillUtils";

import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";

// Helper function to display bill number
const getBillSequenceNumber = (billNumber: string | null | undefined): string => {
    if (!billNumber) return '-';
    return billNumber;
};

// Payment Method Design Tokens
const PAYMENT_METHOD_METADATA: Record<string, { label: string; icon: string; color: string; id: string }> = {
    cash: { id: 'CASH', label: 'Cash', icon: '💵', color: 'green' },
    upi: { id: 'UPI', label: 'UPI', icon: '📱', color: 'blue' },
    card: { id: 'CARD', label: 'Card', icon: '💳', color: 'purple' },
    wallet: { id: 'WALLET', label: 'Wallet', icon: '💰', color: 'orange' },
    bank_transfer: { id: 'BANK_TRANSFER', label: 'Bank Transfer', icon: '🏦', color: 'slate' },
    credit: { id: 'CREDIT', label: 'Credit', icon: '⏳', color: 'red' },
    food_coupon: { id: 'COUPON', label: 'Food Coupon', icon: '🎫', color: 'pink' },
};

const getPaymentColorClasses = (color: string, isActive: boolean) => {
    const colors: Record<string, { active: string; inactive: string }> = {
        green: { active: 'bg-green-600 border-green-700 text-white', inactive: 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100' },
        blue: { active: 'bg-blue-600 border-blue-700 text-white', inactive: 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100' },
        purple: { active: 'bg-purple-600 border-purple-700 text-white', inactive: 'bg-purple-50 border-purple-200 text-purple-700 hover:bg-purple-100' },
        orange: { active: 'bg-orange-600 border-orange-700 text-white', inactive: 'bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100' },
        red: { active: 'bg-red-600 border-red-700 text-white', inactive: 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100' },
        pink: { active: 'bg-pink-600 border-pink-700 text-white', inactive: 'bg-pink-50 border-pink-200 text-pink-700 hover:bg-pink-100' },
        slate: { active: 'bg-slate-600 border-slate-700 text-white', inactive: 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100' },
    };
    return colors[color] || colors['slate'];
};

const getPaymentConfig = (key: string) => {
    const normalizedKey = key.toLowerCase().replace(/[\s_-]/g, '');
    const foundKey = Object.keys(PAYMENT_METHOD_METADATA).find(k => k.replace(/[\s_-]/g, '') === normalizedKey);
    return foundKey ? PAYMENT_METHOD_METADATA[foundKey] : { id: key, label: key, icon: '💰', color: 'slate' };
};

const cleanDisplayValue = (value: any, fallback: string) => {
    if (value === null || value === undefined) return fallback;
    const text = String(value).trim();
    if (!text) return fallback;
    const normalized = text.toLowerCase();
    if (normalized === 'null' || normalized === 'undefined') return fallback;
    return text;
};

const OrderCardSkeleton = () => (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm animate-pulse">
        <div className="mb-3 flex items-start justify-between">
            <div className="space-y-2">
                <div className="h-4 w-24 rounded bg-slate-200" />
                <div className="h-3 w-20 rounded bg-slate-100" />
            </div>
            <div className="h-6 w-20 rounded-full bg-slate-200" />
        </div>
        <div className="mb-3 h-10 rounded-lg bg-slate-100" />
        <div className="mb-3 grid grid-cols-3 gap-2">
            <div className="h-14 rounded-lg bg-slate-100" />
            <div className="h-14 rounded-lg bg-slate-100" />
            <div className="h-14 rounded-lg bg-slate-100" />
        </div>
        <div className="h-3 w-full rounded bg-slate-100" />
    </div>
);

const OrdersTableSkeleton = () => (
    <>
        {Array.from({ length: 6 }).map((_, index) => (
            <TableRow key={`orders-skeleton-${index}`} className="bg-white">
                <TableCell colSpan={15} className="py-0">
                    <div className="grid grid-cols-[40px_60px_100px_150px_120px_80px_minmax(200px,1fr)_100px_80px_100px_140px_120px_100px_160px_120px] gap-3 border-b border-slate-100 px-4 py-4 animate-pulse">
                        {Array.from({ length: 15 }).map((__, cellIndex) => (
                            <div key={`orders-skeleton-cell-${index}-${cellIndex}`} className="h-4 rounded bg-slate-100" />
                        ))}
                    </div>
                </TableCell>
            </TableRow>
        ))}
    </>
);

const OrdersEmptyState = ({
    icon: Icon,
    title,
    description,
    actionLabel,
    onAction,
}: {
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    description: string;
    actionLabel?: string;
    onAction?: () => void;
}) => (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
        <div className="mb-4 rounded-full bg-slate-100 p-4">
            <Icon className="h-8 w-8 text-slate-400" />
        </div>
        <p className="text-lg font-semibold text-slate-800">{title}</p>
        <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
        {actionLabel && onAction && (
            <Button variant="outline" size="sm" className="mt-4" onClick={onAction}>
                {actionLabel}
            </Button>
        )}
    </div>
);
const POSOrders = () => {
    const { toast } = useToast();

    // -- Data States --
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [restaurantData, setRestaurantData] = useState<any>(null);
    const [allTables, setAllTables] = useState<RestaurantTable[]>([]);
    const [staffNamesMap, setStaffNamesMap] = useState<Map<string, string>>(new Map());
    const [posUsers, setPosUsers] = useState<POSUser[]>([]);

    // -- UI States --
    const [searchQuery, setSearchQuery] = useState("");
    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(""); // For server-side search
    const [debouncedTotalAmount, setDebouncedTotalAmount] = useState(""); // For server-side amount filter
    const [activeTab, setActiveTab] = useState("all");
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(20);
    const [pagination, setPagination] = useState<{ page: number; limit: number; total: number; totalPages: number } | null>(null);
    const [showImportedPartPayment, setShowImportedPartPayment] = useState<boolean | undefined>(undefined);
    const [partPaymentCount, setPartPaymentCount] = useState<number>(0);
    const [statusFilter, setStatusFilter] = useState<string[]>(['BILLING', 'COMPLETED', 'PAID']);
    const [sortBy, setSortBy] = useState<'created_at' | 'bill_number' | 'bill_date'>('bill_date');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [sortingOrders, setSortingOrders] = useState(false);
    const sortDebounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingSortRef = React.useRef<{ sortBy: 'created_at' | 'bill_number' | 'bill_date'; sortOrder: 'asc' | 'desc' } | null>(null);
    const appliedSortRef = React.useRef<{ sortBy: 'created_at' | 'bill_number' | 'bill_date'; sortOrder: 'asc' | 'desc' }>({ sortBy, sortOrder });

    // -- Date filter (restored) --
    const [dateFilter, setDateFilter] = useState('today');
    const [customStartDate, setCustomStartDate] = useState('');
    const [customEndDate, setCustomEndDate] = useState('');

    // -- Advanced filters (auto-apply on change) --
    const [filterOrderType, setFilterOrderType] = useState<string[]>([]);       // empty = All
    const [filterPaymentType, setFilterPaymentType] = useState<string[]>([]);   // empty = All
    const [filterOtherStatus, setFilterOtherStatus] = useState<string[]>([]);   // bill payment/bill status; empty = All
    const [filterBillNumber, setFilterBillNumber] = useState('');
    const [filterCustomerName, setFilterCustomerName] = useState('');
    const [filterCustomerPhone, setFilterCustomerPhone] = useState('');
    const [filterCustomerGST, setFilterCustomerGST] = useState('');
    const [filterTableNumber, setFilterTableNumber] = useState('All');
    const [filterAssignedTo, setFilterAssignedTo] = useState('All');
    const [filterTotalAmount, setFilterTotalAmount] = useState('');
    const [filterTotalAmountOp, setFilterTotalAmountOp] = useState<'=' | '>' | '<' | '>=' | '<='>('=');
    const [filterGstin, setFilterGstin] = useState('All');                      // 'All' | 'true' | 'false'
    const [debouncedBillNumber, setDebouncedBillNumber] = useState('');
    const [debouncedCustomerName, setDebouncedCustomerName] = useState('');
    const [debouncedCustomerPhone, setDebouncedCustomerPhone] = useState('');
    const [debouncedCustomerGST, setDebouncedCustomerGST] = useState('');
    const [filterModifiedOnly, setFilterModifiedOnly] = useState(false);

    // -- Mobile filter panel toggle --
    const [showFilters, setShowFilters] = useState(false);

    const isSearchPending = searchQuery.trim() !== debouncedSearchQuery.trim();
    const activeFilterCount = useMemo(() => {
        const hasDefaultStatus =
            statusFilter.length === 3 &&
            statusFilter.includes('BILLING') &&
            statusFilter.includes('PAID') &&
            statusFilter.includes('COMPLETED');

        return [
            filterOrderType.length > 0 ? 1 : 0,
            filterPaymentType.length > 0 ? 1 : 0,
            filterOtherStatus.length > 0 ? 1 : 0,
            filterBillNumber.trim() ? 1 : 0,
            filterCustomerName.trim() ? 1 : 0,
            filterCustomerPhone.trim() ? 1 : 0,
            filterCustomerGST.trim() ? 1 : 0,
            filterTableNumber !== 'All' ? 1 : 0,
            filterAssignedTo !== 'All' ? 1 : 0,
            filterTotalAmount ? 1 : 0,
            filterGstin !== 'All' ? 1 : 0,
            dateFilter !== 'today' ? 1 : 0,
            !hasDefaultStatus ? 1 : 0,
            searchQuery.trim() ? 1 : 0,
            showImportedPartPayment ? 1 : 0,
            filterModifiedOnly ? 1 : 0,
        ].reduce((total, count) => total + count, 0);
    }, [
        dateFilter,
        filterGstin,
        filterAssignedTo,
        filterBillNumber,
        filterCustomerGST,
        filterCustomerName,
        filterCustomerPhone,
        filterOrderType,
        filterOtherStatus,
        filterPaymentType,
        filterTableNumber,
        filterTotalAmount,
        searchQuery,
        showImportedPartPayment,
        statusFilter,
        filterModifiedOnly,
    ]);


    // Debounce search query for server-side search
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchQuery(searchQuery.trim());
        }, 400); // 400ms debounce
        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Debounce amount filter
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedTotalAmount(filterTotalAmount.trim());
        }, 400);
        return () => clearTimeout(timer);
    }, [filterTotalAmount]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedBillNumber(filterBillNumber.trim());
            setDebouncedCustomerName(filterCustomerName.trim());
            setDebouncedCustomerPhone(filterCustomerPhone.trim());
            setDebouncedCustomerGST(filterCustomerGST.trim());
        }, 400);
        return () => clearTimeout(timer);
    }, [filterBillNumber, filterCustomerName, filterCustomerPhone, filterCustomerGST]);

    useEffect(() => {
        appliedSortRef.current = { sortBy, sortOrder };
    }, [sortBy, sortOrder]);

    useEffect(() => {
        return () => {
            if (sortDebounceRef.current) {
                clearTimeout(sortDebounceRef.current);
                sortDebounceRef.current = null;
            }
        };
    }, []);

    // -- Selection & Sheet State --
    const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
    const [isSheetOpen, setIsSheetOpen] = useState(false);

    // -- KOT States --
    const [orderKOTs, setOrderKOTs] = useState<KOT[]>([]);
    const [expandedKOTs, setExpandedKOTs] = useState<Set<string>>(new Set());

    // -- Action States (Settle/Edit) --
    const [showSettleDialog, setShowSettleDialog] = useState(false);
    const [settling, setSettling] = useState(false);
    const [paymentMode, setPaymentMode] = useState<string>("CASH");
    const [paidAmount, setPaidAmount] = useState<number>(0);
    const [tipAmount, setTipAmount] = useState<number>(0);
    const [paymentNotes, setPaymentNotes] = useState<string>("");

    // Part Payment States
    interface PaymentSplit {
        id: string;
        method: string;
        amount: number;
        customerPaid?: number;
    }
    const [paymentSplits, setPaymentSplits] = useState<PaymentSplit[]>([]);
    const [showPaymentSplit, setShowPaymentSplit] = useState<boolean>(false);
    const [showSplitBillSheet, setShowSplitBillSheet] = useState(false);
    const [splitPersons, setSplitPersons] = useState<SplitPerson[]>([]);
    const [splittingBill, setSplittingBill] = useState(false);
    const [selectedSplitPerson, setSelectedSplitPerson] = useState<string | null>(null);
    const [printingSplitBill, setPrintingSplitBill] = useState(false);
    const [markingSplitPaid, setMarkingSplitPaid] = useState(false);
    const [markingUnpaid, setMarkingUnpaid] = useState(false);

    // -- Edit Mode States --
    const [isEditMode, setIsEditMode] = useState(false);
    const [editingOrder, setEditingOrder] = useState<Order | null>(null);
    const [editingSplitPersonName, setEditingSplitPersonName] = useState<string | null>(null);
    const [editedItems, setEditedItems] = useState<OrderItem[]>([]);
    const [editedCustomerName, setEditedCustomerName] = useState<string>("");
    const [editedCustomerPhone, setEditedCustomerPhone] = useState<string>("");
    const [editedCustomerEmail, setEditedCustomerEmail] = useState<string>("");
    const [editedCustomerGST, setEditedCustomerGST] = useState<string>("");
    const [editedCustomerAddress, setEditedCustomerAddress] = useState<string>("");
    const lastCustomerLookupPhoneRef = useRef<string>("");
    const customerLookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [reprintingOrderId, setReprintingOrderId] = useState<string | null>(null);
    const [viewingBillOrderId, setViewingBillOrderId] = useState<string | null>(null);
    const [downloadingBillOrderId, setDownloadingBillOrderId] = useState<string | null>(null);
    const [editedTableId, setEditedTableId] = useState<string | null>(null);
    const [editedOrderType, setEditedOrderType] = useState<string>("DINE_IN");
    const [editedDiscountAmount, setEditedDiscountAmount] = useState<number>(0);
    const [editedTaxAmount, setEditedTaxAmount] = useState<number>(0);
    const [editedServiceCharge, setEditedServiceCharge] = useState<number>(0);
    const [editedTaxBreakdown, setEditedTaxBreakdown] = useState<any[]>([]);
    const [savingOrder, setSavingOrder] = useState(false);

    // -- New Feature States --
    const [showKOTSheet, setShowKOTSheet] = useState(false);
    const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [cancelReason, setCancelReason] = useState("");
    const [cancelling, setCancelling] = useState(false);
    const [showBillSheet, setShowBillSheet] = useState(false);
    const [billOrder, setBillOrder] = useState<Order | null>(null);
    const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);
    const [showImportDialog, setShowImportDialog] = useState(false);
    const [showRemoveFlagDialog, setShowRemoveFlagDialog] = useState(false);
    const [showHistoryDialog, setShowHistoryDialog] = useState(false);

    // -- Add Item States (for Edit Mode) --
    const [showAddItemSheet, setShowAddItemSheet] = useState(false);
    const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([]);
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
    const [menuSearchQuery, setMenuSearchQuery] = useState("");
    const [loadingMenuItems, setLoadingMenuItems] = useState(false);
    const [selectedMenuItem, setSelectedMenuItem] = useState<MenuItem | null>(null);
    const [addItemQuantity, setAddItemQuantity] = useState(1);
    const [itemVariants, setItemVariants] = useState<ItemVariant[]>([]);
    const [selectedVariant, setSelectedVariant] = useState<ItemVariant | null>(null);
    const [loadingVariants, setLoadingVariants] = useState(false);
    const [showOpenItemDialog, setShowOpenItemDialog] = useState(false);
    const [currentOpenItem, setCurrentOpenItem] = useState<MenuItem | null>(null);
    const [openItemName, setOpenItemName] = useState("");
    const [openItemPrice, setOpenItemPrice] = useState("");

    // Initial Load
    useEffect(() => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (storedRestaurant) {
            const parsed = JSON.parse(storedRestaurant);
            setRestaurantId(parsed.id);
            setRestaurantData(parsed);
            loadTables(parsed.id);
            loadPosUsers(parsed.id);
        }
    }, []);

    const loadTables = async (restId: string) => {
        try {
            const response = await getAreas(restId);
            if (response.success && response.data) {
                const tables: RestaurantTable[] = [];
                response.data.forEach((area: any) => {
                    // Tables are nested inside sections
                    if (area.sections && Array.isArray(area.sections)) {
                        area.sections.forEach((section: any) => {
                            if (section.tables && Array.isArray(section.tables)) {
                                section.tables.forEach((table: any) => {
                                    if (table && table.is_active && !table.is_deleted) {
                                        tables.push(table);
                                    }
                                });
                            }
                        });
                    }
                });
                // Sort tables by number
                tables.sort((a, b) => {
                    const numA = parseInt(a.table_number.replace(/\D/g, '')) || 0;
                    const numB = parseInt(b.table_number.replace(/\D/g, '')) || 0;
                    return numA - numB;
                });
                setAllTables(tables);
            }
        } catch (error) { console.error('Error loading tables:', error); }
    };

    // Fetch Staff Names
    const fetchStaffNames = async (userIds: string[]) => {
        if (!restaurantId || userIds.length === 0) return;

        try {
            // Get all POS users for the restaurant
            const response = await getPOSUsers(restaurantId);
            if (response.success && response.data) {
                const namesMap = new Map<string, string>();

                // Create map of user_id -> name
                // pos_users has user_id (UUID) and nested users object with first_name, last_name
                response.data.forEach((posUser: any) => {
                    if (posUser.user_id && userIds.includes(posUser.user_id)) {
                        // Access nested users object
                        const userInfo = posUser.users;
                        if (userInfo) {
                            const fullName = `${userInfo.first_name || ''} ${userInfo.last_name || ''}`.trim();
                            if (fullName) {
                                namesMap.set(posUser.user_id, fullName);
                            }
                        }
                    }
                });

                setStaffNamesMap(prev => {
                    const newMap = new Map(prev);
                    namesMap.forEach((name, id) => newMap.set(id, name));
                    return newMap;
                });
            }
        } catch (error) {
            console.error('Error fetching staff names:', error);
        }
    };

    const loadPosUsers = async (restId: string) => {
        try {
            const response = await getPOSUsers(restId);
            if (response.success && response.data) {
                setPosUsers(response.data.filter((user) => user.is_active && !user.is_deleted));
            }
        } catch (error) {
            console.error('Error loading POS users:', error);
        }
    };

    const resetAllFilters = () => {
        setStatusFilter(['BILLING', 'COMPLETED', 'PAID']);
        setFilterOrderType([]);
        setFilterPaymentType([]);
        setFilterOtherStatus([]);
        setFilterBillNumber('');
        setFilterCustomerName('');
        setFilterCustomerPhone('');
        setFilterCustomerGST('');
        setFilterTableNumber('All');
        setFilterAssignedTo('All');
        setFilterTotalAmount('');
        setFilterGstin('All');
        setDateFilter('today');
        setCustomStartDate('');
        setCustomEndDate('');
        setSearchQuery('');
        setShowImportedPartPayment(undefined);
        setFilterModifiedOnly(false);
        setCurrentPage(1);
    };

    // Fetch Orders
    const fetchOrders = async (page: number = currentPage, showLoading: boolean = false) => {
        if (!restaurantId) return;

        const isInitialLoad = orders.length === 0;
        if (isInitialLoad || showLoading) {
            setLoading(true);
        } else {
            setRefreshing(true);
        }


        try {
            // Compute date range from dateFilter
            let startDate: string | undefined;
            let endDate: string | undefined;
            let date: string | undefined;

            if (dateFilter === 'today') {
                date = format(new Date(), 'yyyy-MM-dd');
            } else if (dateFilter === 'yesterday') {
                const y = new Date(); y.setDate(y.getDate() - 1);
                date = format(y, 'yyyy-MM-dd');
            } else if (dateFilter === 'week') {
                const w = new Date(); w.setDate(w.getDate() - 7);
                startDate = format(w, 'yyyy-MM-dd');
                endDate = format(new Date(), 'yyyy-MM-dd');
            } else if (dateFilter === 'month') {
                const m = new Date(); m.setDate(m.getDate() - 30);
                startDate = format(m, 'yyyy-MM-dd');
                endDate = format(new Date(), 'yyyy-MM-dd');
            } else if (dateFilter === 'custom') {
                if (customStartDate) { startDate = customStartDate; }
                endDate = customEndDate || format(new Date(), 'yyyy-MM-dd');
            }
            // 'all' → no date filter (startDate/endDate/date all undefined)

            // Order status: use statusFilter array (multi-select); empty = all
            const statusParam = statusFilter.length > 0 ? statusFilter.join(',') : undefined;

            // Advanced filters
            const orderTypeParam = filterOrderType.length > 0 ? filterOrderType.join(',') : undefined;
            const paymentTypeParam = filterPaymentType.length > 0 ? filterPaymentType.join(',') : undefined;
            const otherStatusParam = filterOtherStatus.length > 0 ? filterOtherStatus.join(',') : undefined;

            const response = await getOrders(restaurantId, {
                page,
                limit: itemsPerPage,
                date,
                start_date: startDate,
                end_date: endDate,
                status: statusParam,
                search: debouncedSearchQuery || undefined,
                imported_part_payment: showImportedPartPayment,
                sort_by: sortBy,
                sort_order: sortOrder,
                view_type: 'bills',
                // Advanced filters
                order_type: orderTypeParam,
                bill_number: debouncedBillNumber || undefined,
                customer_name: debouncedCustomerName || undefined,
                customer_phone: debouncedCustomerPhone || undefined,
                customer_gstin: debouncedCustomerGST || undefined,
                table_number: filterTableNumber !== 'All' ? filterTableNumber : undefined,
                assigned_to: filterAssignedTo !== 'All' ? filterAssignedTo : undefined,
                payment_type: paymentTypeParam,
                bill_status: otherStatusParam,
                total_amount: debouncedTotalAmount ? parseFloat(debouncedTotalAmount) : undefined,
                total_amount_op: debouncedTotalAmount ? filterTotalAmountOp : undefined,
                is_gst_bill: filterGstin !== 'All' ? (filterGstin === 'true') : undefined,
                modified_only: filterModifiedOnly || undefined,
            });
            if (response.success && response.data) {
                setOrders(response.data);
                if (response.pagination) setPagination(response.pagination);
                setPartPaymentCount(response.part_payment_count || 0);

                // Extract all billed_by UUIDs from bills
                const userIds: string[] = [];
                response.data.forEach((order: Order) => {
                    if (order.pos_bills && order.pos_bills.length > 0) {
                        order.pos_bills.forEach((bill: any) => {
                            if (bill.billed_by && typeof bill.billed_by === 'string' && bill.billed_by.length > 10) {
                                userIds.push(bill.billed_by);
                            }
                        });
                    }
                });

                // Fetch staff names for all unique user IDs
                if (userIds.length > 0) {
                    const uniqueUserIds = [...new Set(userIds)];
                    fetchStaffNames(uniqueUserIds);
                }
            } else {
                // Handle error response
                const errorMsg = response.error || "Failed to load orders";
                if (errorMsg.includes("timeout") || errorMsg.includes("canceling statement")) {
                    toast({
                        title: "Query Timeout",
                        description: "Too much data to load. Please use date filters to narrow down the results.",
                        variant: "destructive",
                        duration: 5000
                    });
                } else {
                    toast({
                        title: "Error",
                        description: errorMsg,
                        variant: "destructive"
                    });
                }
                setOrders([]);
                setPagination(null);
            }
        } catch (error: any) {
            const errorMsg = error?.message || "Failed to load orders";
            if (errorMsg.includes("timeout") || errorMsg.includes("canceling statement")) {
                toast({
                    title: "Query Timeout",
                    description: "Too much data to load. Please use date filters to narrow down the results.",
                    variant: "destructive",
                    duration: 5000
                });
            } else {
                toast({
                    title: "Error",
                    description: errorMsg,
                    variant: "destructive"
                });
            }
            setOrders([]);
            setPagination(null);
        } finally {
            setLoading(false);
            setRefreshing(false);
            setSortingOrders(false);
        }
    };

    // Track previous filter values to detect changes (for resetting page to 1 when filters change)
    const prevFiltersRef = React.useRef({
        activeTab, dateFilter, customStartDate, customEndDate,
        debouncedSearchQuery, showImportedPartPayment,
        statusFilter, filterOrderType, filterPaymentType,
        filterOtherStatus, debouncedBillNumber, debouncedCustomerName, debouncedCustomerPhone, debouncedCustomerGST,
        filterTableNumber, filterAssignedTo, debouncedTotalAmount, filterTotalAmountOp, filterGstin,
        sortBy, sortOrder, filterModifiedOnly
    });

    // Fetch orders when restaurant, filters, search, or page change
    useEffect(() => {
        if (!restaurantId) return;

        const prev = prevFiltersRef.current;
        const filtersChanged = prev.activeTab !== activeTab ||
            prev.dateFilter !== dateFilter ||
            prev.customStartDate !== customStartDate ||
            prev.customEndDate !== customEndDate ||
            prev.debouncedSearchQuery !== debouncedSearchQuery ||
            prev.showImportedPartPayment !== showImportedPartPayment ||
            prev.statusFilter !== statusFilter ||
            prev.filterOrderType !== filterOrderType ||
            prev.filterPaymentType !== filterPaymentType ||
            prev.filterOtherStatus !== filterOtherStatus ||
            prev.debouncedBillNumber !== debouncedBillNumber ||
            prev.debouncedCustomerName !== debouncedCustomerName ||
            prev.debouncedCustomerPhone !== debouncedCustomerPhone ||
            prev.debouncedCustomerGST !== debouncedCustomerGST ||
            prev.filterTableNumber !== filterTableNumber ||
            prev.filterAssignedTo !== filterAssignedTo ||
            prev.debouncedTotalAmount !== debouncedTotalAmount ||
            prev.filterTotalAmountOp !== filterTotalAmountOp ||
            prev.filterGstin !== filterGstin ||
            prev.filterModifiedOnly !== filterModifiedOnly ||
            prev.sortBy !== sortBy ||
            prev.sortOrder !== sortOrder;

        const filters = {
            activeTab, dateFilter, customStartDate, customEndDate,
            debouncedSearchQuery, showImportedPartPayment,
            statusFilter, filterOrderType, filterPaymentType,
            filterOtherStatus, debouncedBillNumber, debouncedCustomerName, debouncedCustomerPhone, debouncedCustomerGST,
            filterTableNumber, filterAssignedTo, debouncedTotalAmount, filterTotalAmountOp, filterGstin,
            sortBy, sortOrder, filterModifiedOnly
        };
        if (filtersChanged && currentPage !== 1) {
            prevFiltersRef.current = filters;
            setCurrentPage(1);
            return;
        }
        prevFiltersRef.current = filters;

        const isInitialLoad = orders.length === 0 && currentPage === 1;
        fetchOrders(currentPage, isInitialLoad);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [restaurantId, activeTab, currentPage, dateFilter, customStartDate, customEndDate,
        debouncedSearchQuery, showImportedPartPayment, statusFilter,
        filterOrderType, filterPaymentType, filterOtherStatus,
        debouncedBillNumber, debouncedCustomerName, debouncedCustomerPhone, debouncedCustomerGST,
        filterTableNumber, filterAssignedTo,
        debouncedTotalAmount, filterTotalAmountOp, filterGstin,
        sortBy, sortOrder, filterModifiedOnly]);

    useEffect(() => {
        if (!selectedOrder?.is_split_bill || !selectedOrder.split_config?.length) {
            setSelectedSplitPerson(null);
            return;
        }
        setSelectedSplitPerson((prev) => {
            if (prev && selectedOrder.split_config?.some((person) => person.customer_name === prev && !person.is_settled)) {
                return prev;
            }
            return getPreferredSplitPerson(selectedOrder);
        });
    }, [selectedOrder]);

    // Auto-fill customer details when phone matches an existing customer (Edit mode)
    useEffect(() => {
        if (!isEditMode || !editingOrder || !restaurantId) return;
        if (editingOrder.is_split_bill && editingSplitPersonName) return;

        const phone = (editedCustomerPhone || '').trim();
        if (phone.length < 6) {
            lastCustomerLookupPhoneRef.current = "";
            return;
        }
        if (phone === lastCustomerLookupPhoneRef.current) return;

        if (customerLookupTimerRef.current) {
            clearTimeout(customerLookupTimerRef.current);
        }

        customerLookupTimerRef.current = setTimeout(async () => {
            lastCustomerLookupPhoneRef.current = phone;
            try {
                const response = await getOrders(restaurantId, {
                    customer_phone: phone,
                    limit: 1,
                    sort_by: 'created_at',
                    sort_order: 'desc'
                });
                const match = response.data?.[0];
                if (match) {
                    if (!editedCustomerName) setEditedCustomerName(match.customer_name || "");
                    if (!editedCustomerEmail) setEditedCustomerEmail(match.customer_email || "");
                    if (!editedCustomerAddress) setEditedCustomerAddress(match.customer_address || "");
                    if (!editedCustomerGST) setEditedCustomerGST((match.customer_gst || "").toUpperCase());
                }
            } catch (error) {
                console.error("Customer lookup failed:", error);
            }
        }, 400);

        return () => {
            if (customerLookupTimerRef.current) {
                clearTimeout(customerLookupTimerRef.current);
            }
        };
    }, [
        editedCustomerPhone,
        isEditMode,
        editingOrder,
        editingOrder?.is_split_bill,
        editingSplitPersonName,
        restaurantId,
        editedCustomerName,
        editedCustomerEmail,
        editedCustomerAddress,
        editedCustomerGST
    ]);

    // Filtering Logic (client-side for search, and exclude PENDING/CANCELLED status by default)
    const filteredOrders = useMemo(() => {
        // By default, exclude PENDING orders
        // Also exclude CANCELLED orders UNLESS user explicitly selects "cancelled" tab
        // Also exclude CANCELLED orders UNLESS user explicitly selects "cancelled" tab OR a specific status is selected
        let filtered = orders.filter(o => {
            // If any specific status or "all" is selected in the dropdown, show it
            const isDefaultStatus = statusFilter.length === 3 &&
                statusFilter.includes('BILLING') &&
                statusFilter.includes('PAID') &&
                statusFilter.includes('COMPLETED');
            if (!isDefaultStatus) return true;

            // Otherwise apply default filtering for "All Orders" and "Active" tabs

            // Always exclude PENDING by default
            if (o.status === 'PENDING') return false;

            // Exclude CANCELLED unless explicitly viewing cancelled tab
            if (o.status === 'CANCELLED' && activeTab !== 'cancelled') return false;

            return true;
        });

        // Only apply search filter client-side (backend already filters by status/date)
        if (searchQuery) {
            const query = searchQuery.toLowerCase().trim();
            // Remove ₹ symbol and commas for amount searches
            const cleanedQuery = query.replace(/[₹,]/g, '').trim();
            const numericQuery = parseFloat(cleanedQuery);
            const isNumericSearch = !isNaN(numericQuery) && cleanedQuery !== '';

            filtered = filtered.filter(o => {
                // Basic order fields
                if (o.order_number.toLowerCase().includes(query)) return true;
                if (o.customer_name?.toLowerCase().includes(query)) return true;
                if (o.customer_phone?.toLowerCase().includes(query)) return true;
                if (o.customer_email?.toLowerCase().includes(query)) return true;
                if (o.status.toLowerCase().includes(query)) return true;
                if (o.order_type.toLowerCase().includes(query)) return true;
                if (o.notes?.toLowerCase().includes(query)) return true;

                // Table number
                if (o.restaurant_tables?.table_number?.toString().toLowerCase().includes(query)) return true;

                // Split person names
                if (o.split_config?.some(person => person.customer_name?.toLowerCase().includes(query))) return true;
                if ((o.pos_bills as any[])?.some((bill: any) => (bill.customer_name || '').toLowerCase().includes(query))) return true;

                // Bill fields
                if (o.pos_bills?.some(b =>
                    b.invoice_number?.toLowerCase().includes(query) ||
                    b.bill_number.toLowerCase().includes(query) ||
                    b.payment_status?.toLowerCase().includes(query) ||
                    b.bill_status?.toLowerCase().includes(query) ||
                    b.cashier_name?.toLowerCase().includes(query)
                )) return true;

                // Payment methods
                if (o.pos_bills?.some(b =>
                    b.pos_payments?.some(p =>
                        p.payment_method.toLowerCase().includes(query) ||
                        p.reference_number?.toLowerCase().includes(query)
                    )
                )) return true;

                // Item names
                if (o.pos_order_items?.some(item =>
                    item.item_name.toLowerCase().includes(query) ||
                    item.variant_name?.toLowerCase().includes(query) ||
                    item.notes?.toLowerCase().includes(query)
                )) return true;

                // Amount search (if user types a number, search in amounts)
                if (isNumericSearch) {
                    if (o.pos_bills?.some((b: any) =>
                        b.total_amount?.toString().includes(cleanedQuery) ||
                        b.subtotal?.toString().includes(cleanedQuery) ||
                        b.tax_amount?.toString().includes(cleanedQuery) ||
                        b.discount_amount?.toString().includes(cleanedQuery)
                    )) return true;

                    const bill = o.pos_bills && o.pos_bills.length > 0 ? o.pos_bills[0] : null;
                    const orderTotal = bill?.total_amount || o.total_amount;
                    const orderSubtotal = bill?.subtotal || o.subtotal;
                    const orderTax = bill?.tax_amount || o.tax_amount;
                    const orderDiscount = bill?.discount_amount || o.discount_amount;

                    // Check if any amount matches (exact or starts with)
                    if (orderTotal.toString().includes(cleanedQuery)) return true;
                    if (orderSubtotal.toString().includes(cleanedQuery)) return true;
                    if (orderTax.toString().includes(cleanedQuery)) return true;
                    if (orderDiscount.toString().includes(cleanedQuery)) return true;

                    // Check item prices
                    if (o.pos_order_items?.some(item =>
                        item.unit_price.toString().includes(cleanedQuery) ||
                        item.line_total.toString().includes(cleanedQuery)
                    )) return true;
                }

                return false;
            });
        }
        return filtered;
    }, [activeTab, orders, searchQuery, statusFilter]);

    interface OrderListRow {
        key: string;
        order: Order;
        bill: any | null;
        splitPersonName?: string | null;
        isSplitRow: boolean;
    }

    const displayOrderRows = useMemo(() => {
        const rows: OrderListRow[] = [];

        filteredOrders.forEach((order: any, idx) => {
            const bill = order.pos_bills && order.pos_bills.length > 0 ? order.pos_bills[0] : null;

            rows.push({
                key: bill ? `${order.id}-bill-${bill.id}` : `${order.id}-order-${idx}`,
                order,
                bill,
                splitPersonName: bill?.customer_name || null,
                isSplitRow: !!(bill && order.is_split_bill)
            });
        });

        // Backend already handles sorting for main list, 
        // but if user clicks sort header we might still need this client-side 
        // for the items currently in memory.
        if (sortBy === 'bill_number') {
            rows.sort((a, b) => {
                const aBill = getBillSequenceNumber(a.bill?.bill_number);
                const bBill = getBillSequenceNumber(b.bill?.bill_number);
                const cmp = aBill.localeCompare(bBill, undefined, { numeric: true, sensitivity: 'base' });
                return sortOrder === 'asc' ? cmp : -cmp;
            });
        }

        return rows;
    }, [filteredOrders, sortBy, sortOrder]);

    // Calculate Summary Stats
    const stats = useMemo(() => {
        const total = pagination?.total || orders.length;
        const revenue = orders.reduce((acc, o) => {
            if (o.status !== 'CANCELLED') {
                const bill = o.pos_bills && o.pos_bills.length > 0 ? o.pos_bills[0] : null;
                return acc + (bill?.total_amount || o.total_amount);
            }
            return acc;
        }, 0);

        const pending = orders.filter(o => ['CONFIRMED', 'PREPARING', 'READY'].includes(o.status)).length;
        return { total, revenue, pending };
    }, [orders, pagination]);

    const handleSortColumnClick = (column: 'bill_number' | 'created_at') => {
        const baseSort = pendingSortRef.current || appliedSortRef.current;
        const nextSortBy: 'created_at' | 'bill_number' = column;
        const nextSortOrder: 'asc' | 'desc' =
            baseSort.sortBy === column
                ? (baseSort.sortOrder === 'asc' ? 'desc' : 'asc')
                : 'desc';

        pendingSortRef.current = {
            sortBy: nextSortBy,
            sortOrder: nextSortOrder
        };

        setSortingOrders(true);

        if (sortDebounceRef.current) {
            clearTimeout(sortDebounceRef.current);
        }

        sortDebounceRef.current = setTimeout(() => {
            const pendingSort = pendingSortRef.current;
            pendingSortRef.current = null;
            sortDebounceRef.current = null;

            if (!pendingSort) {
                setSortingOrders(false);
                return;
            }

            const applied = appliedSortRef.current;
            if (pendingSort.sortBy === applied.sortBy && pendingSort.sortOrder === applied.sortOrder) {
                setSortingOrders(false);
                return;
            }

            setSortBy(pendingSort.sortBy);
            setSortOrder(pendingSort.sortOrder);
        }, 250);
    };

    // Handlers
    const handleOrderClick = async (order: Order, splitPersonName?: string | null) => {
        setSelectedOrder(order);
        setIsEditMode(false); // Always open in view mode
        setIsSheetOpen(true);
        if (order.is_split_bill) {
            setSelectedSplitPerson(splitPersonName || getPreferredSplitPerson(order));
        } else {
            setSelectedSplitPerson(null);
        }
        if (!restaurantId) return;
        try {
            const [orderRes, kotRes] = await Promise.all([
                getOrderById(order.id) as any,
                getKOTs(restaurantId, { order_id: order.id })
            ]);
            if (orderRes?.success && orderRes.data) {
                const latestOrder = orderRes.data as Order;
                setSelectedOrder(latestOrder);
                if (latestOrder.is_split_bill) {
                    const requestedPerson = splitPersonName && latestOrder.split_config?.some((p) => p.customer_name === splitPersonName)
                        ? splitPersonName
                        : null;
                    setSelectedSplitPerson(requestedPerson || getPreferredSplitPerson(latestOrder));
                } else {
                    setSelectedSplitPerson(null);
                }
            }
            if (kotRes.success) setOrderKOTs(kotRes.data);
        } catch (error) {
            console.error("Failed to load fresh order details", error);
        }
    };

    const handleEditOrder = (order?: Order, splitPersonName?: string | null) => {
        const targetOrder = order || selectedOrder;
        if (!targetOrder) return;

        setIsEditMode(true);
        setEditingOrder(targetOrder);
        setEditingSplitPersonName(null);
        setEditedItems([...targetOrder.pos_order_items || []]);

        if (targetOrder.is_split_bill) {
            const splitPerson = splitPersonName || selectedSplitPerson || targetOrder.split_config?.[0]?.customer_name || null;
            if (!splitPerson) {
                toast({
                    title: "Selection Required",
                    description: "Select a split person before editing split bill details.",
                    variant: "destructive"
                });
                setIsEditMode(false);
                setEditingOrder(null);
                return;
            }

            setEditingSplitPersonName(splitPerson);

            const splitConfig = targetOrder.split_config?.find((person) => person.customer_name === splitPerson);
            const splitBill = (targetOrder.pos_bills as any[])?.find((bill: any) =>
                bill.customer_name === splitPerson || (splitConfig?.bill_id && bill.id === splitConfig.bill_id)
            );
            const splitDetails = (splitConfig?.details as any) || {};

            setEditedCustomerName(splitPerson || splitBill?.customer_name || targetOrder.customer_name || "");
            setEditedCustomerPhone(splitDetails.customer_phone || splitBill?.customer_phone || targetOrder.customer_phone || "");
            setEditedCustomerEmail(splitDetails.customer_email || splitBill?.customer_email || targetOrder.customer_email || "");
            setEditedCustomerGST(splitDetails.customer_gst || splitBill?.customer_gstin || targetOrder.customer_gst || "");
            setEditedCustomerAddress(splitDetails.customer_address || splitBill?.customer_address || targetOrder.customer_address || "");
        } else {
            const primaryBill = targetOrder.pos_bills?.[0] as any;
            setEditedCustomerName(primaryBill?.customer_name || targetOrder.customer_name || "");
            setEditedCustomerPhone(primaryBill?.customer_phone || targetOrder.customer_phone || "");
            setEditedCustomerEmail(primaryBill?.customer_email || targetOrder.customer_email || "");
            setEditedCustomerGST(primaryBill?.customer_gstin || primaryBill?.customer_gst || targetOrder.customer_gst || "");
            setEditedCustomerAddress(primaryBill?.customer_address || targetOrder.customer_address || "");
        }

        // Prefer bill data for amounts; fall back to order data if no bill exists
        const billForAmounts = (targetOrder.pos_bills?.[0]) as any;
        setEditedTableId(targetOrder.table_id || null);
        setEditedOrderType(targetOrder.order_type);
        setEditedDiscountAmount(billForAmounts?.discount_amount ?? targetOrder.discount_amount ?? 0);
        setEditedTaxAmount(billForAmounts?.tax_amount ?? targetOrder.tax_amount ?? 0);
        setEditedServiceCharge(billForAmounts?.service_charge ?? targetOrder.service_charge ?? 0);
        setEditedTaxBreakdown(billForAmounts?.tax_breakdown ?? targetOrder.tax_breakdown ?? []);
    };

    const handleSaveOrder = async () => {
        if (!editingOrder || !restaurantId || savingOrder) return;
        setSavingOrder(true);

        const refreshSheetOrderAndKOTs = async (orderId: string) => {
            try {
                const requests: Promise<any>[] = [getOrderById(orderId) as any];
                if (restaurantId) {
                    requests.push(getKOTs(restaurantId, { order_id: orderId }) as any);
                }

                const [orderRes, kotRes] = await Promise.all(requests);

                if (orderRes?.success && orderRes.data) {
                    setSelectedOrder(orderRes.data);
                }
                if (kotRes?.success) {
                    setOrderKOTs(kotRes.data || []);
                }
            } catch (err) {
                console.error("Failed to fetch updated order/KOT details immediately", err);
            }
        };

        try {
            if (editingOrder.is_split_bill) {
                if (!editingSplitPersonName) {
                    toast({ title: "Error", description: "Split person is not selected for editing.", variant: "destructive" });
                    return;
                }

                const response = await updateSplitBillProfile(editingOrder.id, {
                    split_person_name: editingSplitPersonName,
                    customer_name: editedCustomerName || undefined,
                    customer_phone: editedCustomerPhone || undefined,
                    customer_email: editedCustomerEmail || undefined,
                    customer_gst: editedCustomerGST || undefined,
                    customer_address: editedCustomerAddress || undefined
                }) as any;

                if (response.success) {
                    toast({ title: "Success", description: "Split bill profile updated successfully" });
                    setIsEditMode(false);
                    fetchOrders(currentPage, false);
                    await refreshSheetOrderAndKOTs(editingOrder.id);
                } else {
                    toast({ title: "Error", description: response.error || "Failed to update split bill profile", variant: "destructive" });
                }
                return;
            }

            const newSubtotal = computedEditSubtotal;
            const newTaxAmount = computedEditTaxAmount;
            const newTotal = computedEditGrandTotal;

            const itemsToUpdate: OrderItemRequest[] = editedItems.map(item => ({
                order_item_id: item.id,
                item_id: item.item_id,
                variant_id: (item as any).variant_id,
                item_name: item.item_name,
                variant_name: item.variant_name,
                quantity: item.quantity,
                unit_price: item.unit_price,
                total_amount: item.line_total,
                notes: item.notes,
                is_open_item: (item as any).is_open_item === true
            }));

            const roundOff = computedEditRoundOff;

            const orderData: CreateOrderRequest = {
                order_id: editingOrder.id,
                table_id: editedTableId || undefined,
                order_type: editedOrderType as any,
                customer_name: editedCustomerName || undefined,
                customer_phone: editedCustomerPhone || undefined,
                customer_email: editedCustomerEmail || undefined,
                customer_gst: editedCustomerGST || undefined,
                customer_address: editedCustomerAddress || undefined,
                subtotal: newSubtotal,
                tax_amount: newTaxAmount,
                service_charge: editedServiceCharge,
                discount_amount: editedDiscountAmount,
                total_amount: newTotal,
                round_off: roundOff,
                tax_breakdown: undefined, // Let backend regenerate this based on new tax amount
                items: itemsToUpdate,
                generate_kot: false
            };

            const response = await editOrder(editingOrder.id, orderData) as any;
            if (response.success) {
                toast({ title: "Success", description: "Order updated successfully" });
                setIsEditMode(false);

                // Refresh orders list in background
                fetchOrders(currentPage, false);

                // Update selectedOrder + KOT history in the open sheet immediately
                await refreshSheetOrderAndKOTs(editingOrder.id);
            }
        } catch (error) {
            toast({ title: "Error", description: "Failed to update order", variant: "destructive" });
        } finally {
            setSavingOrder(false);
        }
    };

    // -- Add Item Functions (for Edit Mode) --
    const loadMenuDataForAddItem = async () => {
        if (!restaurantId) return;
        setLoadingMenuItems(true);
        try {
            const categoriesRes = await getMenuCategories(restaurantId, { is_active: true });
            if (categoriesRes.success && categoriesRes.data) {
                setMenuCategories(categoriesRes.data);
                if (categoriesRes.data.length > 0 && !selectedCategoryId) {
                    setSelectedCategoryId(categoriesRes.data[0].id);
                }
            }
            const itemsRes = await getMenuItems(restaurantId, { is_active: true });
            if (itemsRes.success && itemsRes.data) {
                setMenuItems(itemsRes.data);
            }
        } catch (error) {
            toast({ title: "Error", description: "Failed to load menu items", variant: "destructive" });
        } finally {
            setLoadingMenuItems(false);
        }
    };

    const resolveSplitBillContext = (
        order?: Order | null,
        splitPersonName?: string | null,
        explicitBill?: any | null
    ): { splitPersonName?: string; billId?: string; bill?: any | null } => {
        if (!order?.is_split_bill) {
            return { bill: explicitBill || null };
        }

        const bills = (order.pos_bills as any[]) || [];
        const requestedPerson = splitPersonName || selectedSplitPerson || undefined;
        const splitConfig = requestedPerson
            ? order.split_config?.find((person) => person.customer_name === requestedPerson)
            : undefined;

        let targetBill = explicitBill || null;
        if (!targetBill && splitConfig?.bill_id) {
            targetBill = bills.find((bill: any) => bill.id === splitConfig.bill_id) || null;
        }
        if (!targetBill && requestedPerson) {
            targetBill = bills.find((bill: any) => bill.customer_name === requestedPerson) || null;
        }
        if (!targetBill && bills.length > 0) {
            targetBill = bills[0];
        }

        const resolvedSplitPerson = requestedPerson || targetBill?.customer_name || splitConfig?.customer_name || undefined;
        const resolvedBillId = targetBill?.id || splitConfig?.bill_id || undefined;

        return {
            splitPersonName: resolvedSplitPerson,
            billId: resolvedBillId,
            bill: targetBill
        };
    };

    const handleReprintBill = async (
        orderId: string,
        options?: { order?: Order | null; splitPersonName?: string | null; bill?: any | null }
    ) => {
        if (!orderId) return;

        const targetOrder =
            options?.order
            || (selectedOrder?.id === orderId ? selectedOrder : null)
            || orders.find((o) => o.id === orderId)
            || null;
        const splitContext = resolveSplitBillContext(targetOrder, options?.splitPersonName, options?.bill);

        setReprintingOrderId(orderId);
        try {
            console.log(`Requesting bill reprint for order: ${orderId}`);
            const response = targetOrder?.is_split_bill && splitContext.splitPersonName
                ? await printSplitBill(orderId, splitContext.splitPersonName, splitContext.billId)
                : await reprintBill(orderId);

            if (response.success) {
                toast({
                    title: "Bill Sent to Printer",
                    description: "The bill has been sent to the printer successfully.",
                    className: "bg-green-50 border-green-200 text-green-800",
                });
            } else {
                toast({
                    title: "Reprint Failed",
                    description: response.error || "There was an error reprinting the bill.",
                    variant: "destructive",
                });
            }
        } catch (error: any) {
            console.error('Reprint bill error:', error);
            toast({
                title: "Error",
                description: "An unexpected error occurred while reprinting.",
                variant: "destructive",
            });
        } finally {
            setReprintingOrderId(null);
        }
    };

    const handleViewBillPDF = async (
        orderId: string,
        options?: { order?: Order | null; splitPersonName?: string | null; bill?: any | null }
    ) => {
        if (!orderId) return;

        const targetOrder =
            options?.order
            || (selectedOrder?.id === orderId ? selectedOrder : null)
            || orders.find((o) => o.id === orderId)
            || null;
        const splitContext = resolveSplitBillContext(targetOrder, options?.splitPersonName, options?.bill);
        const pdfOptions = (splitContext.splitPersonName || splitContext.billId)
            ? {
                split_person_name: splitContext.splitPersonName,
                bill_id: splitContext.billId
            }
            : undefined;

        setViewingBillOrderId(orderId);
        try {
            const response = await getBillPDFBlob(orderId, pdfOptions);
            if (!response.success || !response.blob) {
                throw new Error(response.error || "Failed to generate bill PDF");
            }

            const pdfUrl = URL.createObjectURL(response.blob);
            const win = window.open(pdfUrl, "_blank", "noopener,noreferrer");

            if (!win) {
                URL.revokeObjectURL(pdfUrl);
                throw new Error("Popup blocked. Please allow popups and try again.");
            }

            setTimeout(() => URL.revokeObjectURL(pdfUrl), 3600000); // Wait 1 hour before revoking
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to open bill PDF",
                variant: "destructive",
            });
        } finally {
            setViewingBillOrderId(null);
        }
    };

    const handleDownloadBillPDF = async (
        order: Order,
        options?: { splitPersonName?: string | null; bill?: any | null }
    ) => {
        if (!order || !order.id) return;

        const splitContext = resolveSplitBillContext(order, options?.splitPersonName, options?.bill);
        const pdfOptions = (splitContext.splitPersonName || splitContext.billId)
            ? {
                split_person_name: splitContext.splitPersonName,
                bill_id: splitContext.billId
            }
            : undefined;

        setDownloadingBillOrderId(order.id);
        try {
            const response = await getBillPDFBlob(order.id, pdfOptions);
            if (!response.success || !response.blob) {
                throw new Error(response.error || "Failed to generate bill PDF");
            }

            const pdfUrl = URL.createObjectURL(response.blob);
            const link = document.createElement('a');
            link.href = pdfUrl;

            // Get bill number or order number for filename
            const billNumber = splitContext.bill?.bill_number
                || splitContext.bill?.invoice_number
                || order.pos_bills?.[0]?.bill_number
                || order.order_number;
            link.download = `Bill_${billNumber}.pdf`;

            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            // Clean up after 1 minute to ensure download completes in all browsers
            setTimeout(() => URL.revokeObjectURL(pdfUrl), 60000);

            toast({
                title: "Download Started",
                description: `Bill ${billNumber} is being downloaded.`,
            });
        } catch (error: any) {
            toast({
                title: "Download Failed",
                description: error.message || "Failed to download bill PDF",
                variant: "destructive",
            });
        } finally {
            setDownloadingBillOrderId(null);
        }
    };
    const handleOpenAddItemSheet = () => {
        setShowAddItemSheet(true);
        setSelectedMenuItem(null);
        setItemVariants([]);
        setSelectedVariant(null);
        setAddItemQuantity(1);
        setMenuSearchQuery("");
        setCurrentOpenItem(null);
        setOpenItemName("");
        setOpenItemPrice("");
        setShowOpenItemDialog(false);
        if (menuCategories.length === 0) {
            loadMenuDataForAddItem();
        }
    };

    const handleSelectMenuItemForAdd = async (item: MenuItem) => {
        if ((item as any).is_open_item === true) {
            setCurrentOpenItem(item);
            setOpenItemName("");
            setOpenItemPrice("");
            setShowOpenItemDialog(true);
            return;
        }

        setSelectedMenuItem(item);
        setAddItemQuantity(1);
        setSelectedVariant(null);
        if (item.variants && item.variants.length > 0) {
            setLoadingVariants(true);
            try {
                const variantsRes = await getItemVariants(item.id);
                if (variantsRes.success && variantsRes.data) {
                    setItemVariants(variantsRes.data);
                    if (variantsRes.data.length > 0) {
                        setSelectedVariant(variantsRes.data[0]);
                    }
                }
            } catch (error) {
                toast({ title: "Error", description: "Failed to load variants", variant: "destructive" });
            } finally {
                setLoadingVariants(false);
            }
        } else {
            setItemVariants([]);
        }
    };

    const handleAddItemToOrder = () => {
        if (!selectedMenuItem) return;
        const price = selectedVariant?.price ?? selectedMenuItem.base_price;
        const variantName = selectedVariant?.name || undefined;

        // Check if same item already exists in the list (same item_id + variant_name, case-insensitive)
        const existingIndex = editedItems.findIndex(item =>
            item.item_id === selectedMenuItem.id &&
            (item.variant_name || '').toLowerCase() === (variantName || '').toLowerCase()
        );

        if (existingIndex >= 0) {
            // Merge: increase quantity of existing item
            const updated = [...editedItems];
            const existing = updated[existingIndex];
            const newQty = (existing.quantity || 0) + addItemQuantity;
            updated[existingIndex] = {
                ...existing,
                quantity: newQty,
                line_total: price * newQty,
                total_amount: price * newQty
            };
            setEditedItems(updated);
        } else {
            // New item: add as new entry
            const lineTotal = price * addItemQuantity;
            const newItem: OrderItem = {
                id: `new_${Date.now()}`,
                item_id: selectedMenuItem.id,
                item_name: selectedMenuItem.name,
                variant_name: variantName,
                quantity: addItemQuantity,
                unit_price: price,
                line_total: lineTotal,
                total_amount: lineTotal
            };
            setEditedItems([...editedItems, newItem]);
        }

        setSelectedMenuItem(null);
        setItemVariants([]);
        setSelectedVariant(null);
        setAddItemQuantity(1);
        setShowAddItemSheet(false);
        toast({ title: "Item Added", description: `${selectedMenuItem.name}${selectedVariant ? ` (${selectedVariant.name})` : ''} x${addItemQuantity}` });
    };

    const handleAddOpenItemToOrder = () => {
        if (!currentOpenItem) return;

        const customName = openItemName.trim();
        const customPrice = parseFloat(openItemPrice);

        if (!customName) {
            toast({ title: "Error", description: "Please enter item name", variant: "destructive" });
            return;
        }

        if (isNaN(customPrice) || customPrice <= 0) {
            toast({ title: "Error", description: "Please enter a valid price", variant: "destructive" });
            return;
        }

        const existingIndex = editedItems.findIndex(item =>
            (item as any).is_open_item === true &&
            item.item_id === currentOpenItem.id &&
            item.item_name.trim().toLowerCase() === customName.toLowerCase() &&
            Math.abs(item.unit_price - customPrice) < 0.0001
        );

        if (existingIndex >= 0) {
            const updated = [...editedItems];
            const existing = updated[existingIndex];
            const newQty = (existing.quantity || 0) + 1;
            updated[existingIndex] = {
                ...existing,
                quantity: newQty,
                line_total: customPrice * newQty,
                total_amount: customPrice * newQty
            };
            setEditedItems(updated);
        } else {
            const lineTotal = customPrice;
            const newItem = {
                id: `open_${Date.now()}`,
                item_id: currentOpenItem.id,
                item_name: customName,
                variant_name: undefined,
                quantity: 1,
                unit_price: customPrice,
                line_total: lineTotal,
                total_amount: lineTotal,
                is_open_item: true
            } as OrderItem;

            setEditedItems([...editedItems, newItem]);
        }

        setShowOpenItemDialog(false);
        setCurrentOpenItem(null);
        setOpenItemName("");
        setOpenItemPrice("");
        toast({ title: "Open Item Added", description: `${customName} x1` });
    };

    const filteredMenuItems = useMemo(() => {
        let filtered = menuItems;
        if (selectedCategoryId) {
            filtered = filtered.filter(item => item.category_id === selectedCategoryId);
        }
        if (menuSearchQuery.trim()) {
            const query = menuSearchQuery.toLowerCase();
            filtered = filtered.filter(item =>
                item.name.toLowerCase().includes(query) ||
                item.code?.toLowerCase().includes(query)
            );
        }
        return filtered;
    }, [menuItems, selectedCategoryId, menuSearchQuery]);

    // Computed values for Edit Mode - dynamically recalculate when editedItems change
    const computedEditSubtotal = useMemo(() => {
        return editedItems.reduce((sum, item) => sum + item.line_total, 0);
    }, [editedItems]);

    const computedEditTaxAmount = useMemo(() => {
        // GST is 5% total (2.5% CGST + 2.5% SGST)
        // Tax is calculated on taxable value (Subtotal - Discount)
        const taxableValue = Math.max(0, computedEditSubtotal - editedDiscountAmount);
        return taxableValue * 0.05;
    }, [computedEditSubtotal, editedDiscountAmount]);

    const computedEditGrandTotal = useMemo(() => {
        const rawTotal = computedEditSubtotal + computedEditTaxAmount + editedServiceCharge - editedDiscountAmount;
        return Math.round(rawTotal); // Round to nearest rupee
    }, [computedEditSubtotal, computedEditTaxAmount, editedServiceCharge, editedDiscountAmount]);

    const computedEditRoundOff = useMemo(() => {
        const rawTotal = computedEditSubtotal + computedEditTaxAmount + editedServiceCharge - editedDiscountAmount;
        return Math.round(rawTotal) - rawTotal;
    }, [computedEditSubtotal, computedEditTaxAmount, editedServiceCharge, editedDiscountAmount]);

    const isSplitOrder = !!selectedOrder?.is_split_bill;
    const hasSavedBillsForSplitOrder = !!(selectedOrder?.is_split_bill && selectedOrder?.split_config && selectedOrder.split_config.length > 0);
    const selectedSplitConfig = selectedOrder?.split_config?.find((person) => person.customer_name === selectedSplitPerson);
    const selectedSplitBill = (() => {
        if (!selectedOrder?.pos_bills?.length) return selectedOrder?.pos_bills?.[0];
        if (!selectedOrder.is_split_bill) return selectedOrder.pos_bills[0];
        if (!selectedSplitPerson) return selectedOrder.pos_bills[0];
        const byPerson = (selectedOrder.pos_bills as any[]).find((bill: any) => bill.customer_name === selectedSplitPerson);
        if (byPerson) return byPerson;
        if (selectedSplitConfig?.bill_id) {
            const byBillId = (selectedOrder.pos_bills as any[]).find((bill: any) => bill.id === selectedSplitConfig.bill_id);
            if (byBillId) return byBillId;
        }
        return selectedOrder.pos_bills[0];
    })();
    const selectedSplitDetails = (selectedSplitConfig as any)?.details || {};
    const viewCustomerName = cleanDisplayValue(
        (selectedSplitBill as any)?.customer_name
        || selectedSplitDetails?.customer_name
        || selectedOrder?.customer_name,
        'Guest'
    );
    const viewCustomerPhone = cleanDisplayValue(
        (selectedSplitBill as any)?.customer_phone
        || selectedSplitDetails?.customer_phone
        || selectedOrder?.customer_phone,
        '--'
    );
    const viewCustomerEmail = cleanDisplayValue(
        (selectedSplitBill as any)?.customer_email
        || selectedSplitDetails?.customer_email
        || selectedOrder?.customer_email,
        '--'
    );
    const viewCustomerGST = cleanDisplayValue(
        (selectedSplitBill as any)?.customer_gstin
        || (selectedSplitBill as any)?.customer_gst
        || selectedSplitDetails?.customer_gst
        || selectedOrder?.customer_gst,
        '--'
    );
    const viewCustomerAddress = cleanDisplayValue(
        (selectedSplitBill as any)?.customer_address
        || selectedSplitDetails?.customer_address
        || selectedOrder?.customer_address
        || (selectedOrder as any)?.delivery_address,
        '--'
    );
    const effectiveTotal = useMemo(() => {
        if (!selectedOrder) return 0;
        if (selectedOrder.is_split_bill && selectedSplitConfig) {
            if ((selectedSplitBill as any)?.total_amount !== undefined && (selectedSplitBill as any)?.total_amount !== null) {
                return Number((selectedSplitBill as any).total_amount);
            }
            return Number(((selectedOrder.total_amount * selectedSplitConfig.percentage) / 100).toFixed(2));
        }
        // For non-split orders, prefer bill total over order total
        return (selectedSplitBill as any)?.total_amount ?? selectedOrder.total_amount;
    }, [selectedOrder, selectedSplitConfig, selectedSplitBill]);

    const getPreferredSplitPerson = (order: Order) => {
        if (!order?.is_split_bill || !order.split_config || order.split_config.length === 0) return null;
        return order.split_config.find((p) => !p.is_paid && !p.is_settled)?.customer_name
            || order.split_config.find((p) => !p.is_settled)?.customer_name
            || order.split_config[0]?.customer_name
            || null;
    };

    const refreshSelectedOrderContext = async (orderId: string) => {
        const orderRes = await getOrderById(orderId) as any;
        if (!orderRes.success || !orderRes.data) {
            throw new Error(orderRes.error || "Failed to refresh order");
        }
        const refreshedOrder = orderRes.data as Order;
        setSelectedOrder(refreshedOrder);
        if (refreshedOrder.is_split_bill) {
            setSelectedSplitPerson((prev) => {
                const stillExists = !!refreshedOrder.split_config?.some((p) => p.customer_name === prev);
                return stillExists ? prev : getPreferredSplitPerson(refreshedOrder);
            });
        } else {
            setSelectedSplitPerson(null);
        }
        fetchOrders(currentPage, false);
        return refreshedOrder;
    };

    // Part Payment Helper Functions
    const calculateTotalPaidFromSplits = () => {
        return paymentSplits.reduce((sum, split) => sum + split.amount, 0);
    };

    const addPaymentSplit = (method: string) => {
        const newSplit: PaymentSplit = {
            id: `split_${Date.now()}`,
            method,
            amount: 0,
            customerPaid: method === 'CASH' ? 0 : undefined
        };
        setPaymentSplits([...paymentSplits, newSplit]);
    };

    const handlePartPaymentAutoSplit = (method: string) => {
        if (!selectedOrder) return;
        const total = effectiveTotal;

        if (method === 'CASH') {
            setPaymentSplits([{
                id: `split_${Date.now()}_cash`,
                method: 'CASH',
                amount: total,
                customerPaid: total
            }]);
            return;
        }

        // Refinement Phase 12: Preserve existing amount if available.
        const existingAmount = (paymentSplits.length > 0 && paymentSplits[0].method !== 'CASH')
            ? paymentSplits[0].amount
            : 0;

        const splits: PaymentSplit[] = [
            {
                id: paymentSplits[0]?.id || `split_${Date.now()}_1`,
                method: method,
                amount: existingAmount
            },
            {
                id: paymentSplits[1]?.id || `split_${Date.now()}_2`,
                method: 'CASH',
                amount: Math.max(0, total - existingAmount),
                customerPaid: Math.max(0, total - existingAmount)
            }
        ];

        setPaymentSplits(splits);
        toast({
            title: "Auto-Split Active",
            description: `${getPaymentConfig(method).label} added. Balance set to Cash.`,
        });
    };

    const removePaymentSplit = (id: string) => {
        setPaymentSplits(paymentSplits.filter(s => s.id !== id));
    };

    const updatePaymentSplit = (id: string, updates: Partial<PaymentSplit>) => {
        setPaymentSplits(prev => {
            const newSplits = prev.map(s => s.id === id ? { ...s, ...updates } : s);

            // Auto-balance logic
            if (newSplits.length === 2 && newSplits[1].method === 'CASH' && updates.amount !== undefined && id === newSplits[0].id) {
                const total = effectiveTotal;
                const split1Amount = newSplits[0].amount || 0;
                const newSplit2Amount = Math.max(0, total - split1Amount);
                newSplits[1] = {
                    ...newSplits[1],
                    amount: newSplit2Amount,
                    customerPaid: newSplit2Amount
                };
            }

            return newSplits;
        });
    };

    const calculateRemainingAmount = () => {
        if (!selectedOrder) return 0;
        const totalPaid = calculateTotalPaidFromSplits();
        return Math.max(0, effectiveTotal - totalPaid);
    };

    const autoFillRemaining = (id: string) => {
        const remaining = calculateRemainingAmount();
        if (remaining > 0) {
            updatePaymentSplit(id, { amount: remaining });
        }
    };

    const handleSettlePayment = async () => {
        if (!selectedOrder) return;
        if (selectedOrder.is_split_bill && !selectedSplitPerson) {
            toast({
                title: "Selection Required",
                description: "Select a split person before settlement.",
                variant: "destructive"
            });
            return;
        }
        if (selectedOrder.is_split_bill && selectedSplitConfig?.is_settled) {
            toast({
                title: "Already Settled",
                description: `${selectedSplitPerson} is already settled.`,
                variant: "destructive"
            });
            return;
        }
        setSettling(true);
        try {
            let totalPaid: number;
            let primaryPaymentMode: string;
            let customerPaidTotal: number;

            if (paymentSplits.length > 0 && showPaymentSplit) {
                totalPaid = calculateTotalPaidFromSplits();
                primaryPaymentMode = paymentSplits[0].method;
                const cashSplit = paymentSplits.find(s => s.method === 'CASH');
                customerPaidTotal = cashSplit?.customerPaid || totalPaid;
            } else {
                const enteredAmount = paidAmount || effectiveTotal;
                totalPaid = enteredAmount > effectiveTotal ? effectiveTotal : enteredAmount;
                primaryPaymentMode = paymentMode;
                customerPaidTotal = enteredAmount;
            }

            const splitRatio = selectedOrder.is_split_bill && selectedSplitConfig
                ? Number(selectedSplitConfig.percentage || 0) / 100
                : 1;
            const resolveSplitAmount = (splitValue: any, orderValue: any) => {
                if (!selectedOrder.is_split_bill) return Number(orderValue || 0);
                if (splitValue !== undefined && splitValue !== null) return Number(splitValue);
                return Number((Number(orderValue || 0) * splitRatio).toFixed(2));
            };
            const splitFallbackTaxBreakdown = (selectedOrder.tax_breakdown || []).map((tax: any) => ({
                ...tax,
                amount: Number((Number(tax?.amount || 0) * splitRatio).toFixed(2))
            }));

            const settleSubtotal = resolveSplitAmount((selectedSplitBill as any)?.subtotal, selectedOrder.subtotal);
            const settleTaxAmount = resolveSplitAmount((selectedSplitBill as any)?.tax_amount, selectedOrder.tax_amount);
            const settleServiceCharge = resolveSplitAmount((selectedSplitBill as any)?.service_charge, selectedOrder.service_charge);
            const settleDiscountAmount = resolveSplitAmount((selectedSplitBill as any)?.discount_amount, selectedOrder.discount_amount);
            const settleRoundOff = resolveSplitAmount((selectedSplitBill as any)?.round_off, selectedOrder.round_off || 0);
            const settleTaxBreakdown = selectedOrder.is_split_bill
                ? (((selectedSplitBill as any)?.tax_breakdown && Array.isArray((selectedSplitBill as any)?.tax_breakdown))
                    ? (selectedSplitBill as any).tax_breakdown
                    : splitFallbackTaxBreakdown)
                : selectedOrder.tax_breakdown;
            const settleDiscountPercentage = selectedOrder.is_split_bill
                ? ((selectedSplitBill as any)?.discount_percentage ?? selectedOrder.discount_percentage ?? 0)
                : (selectedOrder.discount_percentage || 0);
            const settleDiscountReason = selectedOrder.is_split_bill
                ? ((selectedSplitBill as any)?.discount_reason ?? selectedOrder.discount_reason ?? undefined)
                : selectedOrder.discount_reason;
            const settleDiscountCode = selectedOrder.is_split_bill
                ? ((selectedSplitBill as any)?.discount_code ?? selectedOrder.discount_code ?? undefined)
                : selectedOrder.discount_code;
            const settleTotalAmount = selectedOrder.is_split_bill
                ? resolveSplitAmount((selectedSplitBill as any)?.total_amount, effectiveTotal)
                : effectiveTotal;

            const settleData: SettleBillRequest = {
                subtotal: settleSubtotal,
                tax_amount: settleTaxAmount,
                service_charge: settleServiceCharge,
                tax_breakdown: settleTaxBreakdown,
                discount_amount: settleDiscountAmount,
                discount_percentage: settleDiscountPercentage,
                discount_reason: settleDiscountReason,
                discount_code: settleDiscountCode,
                round_off: settleRoundOff,
                total_amount: settleTotalAmount,
                customer_name: selectedOrder.customer_name,
                customer_phone: selectedOrder.customer_phone,
                payment_mode: primaryPaymentMode,
                paid_amount: totalPaid,
                payment_amount: totalPaid,
                customer_paid: customerPaidTotal,
                split_person_name: selectedOrder.is_split_bill ? selectedSplitPerson || undefined : undefined,
                payments: (paymentSplits.length > 0 && showPaymentSplit) ? paymentSplits.map(split => ({
                    method: split.method,
                    amount: split.amount,
                    customer_paid: split.customerPaid || split.amount
                })) : undefined,
                print_bill: false,
                tip_amount: tipAmount || undefined,
                notes: paymentNotes || undefined,
            };

            const response = isUpdatingPayment
                ? await updatePaymentMethod(selectedOrder.id, undefined, (paymentSplits.length > 0 && showPaymentSplit) ? paymentSplits.map(split => ({
                    method: split.method,
                    amount: split.amount,
                    customer_paid: split.customerPaid || split.amount
                })) : [{
                    method: paymentMode,
                    amount: totalPaid,
                    customer_paid: customerPaidTotal
                }])
                : await settleBill(selectedOrder.id, settleData) as any;

            if (response.success) {
                toast({ title: "Success", description: isUpdatingPayment ? "Payment records updated" : "Payment settled successfully" });
                setShowSettleDialog(false);
                setIsUpdatingPayment(false);
                setPaymentSplits([]);
                setShowPaymentSplit(false);
                setPaidAmount(0);
                setTipAmount(0);
                setPaymentNotes("");

                const refreshedOrder = await refreshSelectedOrderContext(selectedOrder.id);
                const allPaid = response?.data?.all_paid !== false;
                if (selectedOrder.is_split_bill && !allPaid) {
                    const nextPerson = response?.data?.remaining_splits?.[0]?.customer_name || getPreferredSplitPerson(refreshedOrder);
                    if (nextPerson) setSelectedSplitPerson(nextPerson);
                    toast({
                        title: "Next Person",
                        description: "Split settled. Select the next person to continue."
                    });
                }
            }
        } catch (error) {
            toast({ title: "Error", description: "Failed to settle payment", variant: "destructive" });
        } finally {
            setSettling(false);
        }
    };

    const shouldDisableSplitActions = (order: Order | null) => {
        if (!order) return true;
        return order.status === 'COMPLETED' || order.status === 'CANCELLED';
    };

    const openSplitBillUI = (numPeople: number = 2) => {
        if (!selectedOrder) return;
        if (shouldDisableSplitActions(selectedOrder)) {
            toast({
                title: "Action Not Allowed",
                description: "Split bill is not allowed for completed or cancelled orders.",
                variant: "destructive"
            });
            return;
        }
        if (selectedOrder.is_split_bill) {
            toast({
                title: "Already Split",
                description: "This order is already split.",
                variant: "destructive"
            });
            return;
        }
        setSplitPersons(generateEqualSplits(numPeople, selectedOrder.total_amount));
        setShowSplitBillSheet(true);
    };

    const updateSplitPerson = (id: string, updates: Partial<SplitPerson>) => {
        const total = selectedOrder?.total_amount || 0;
        setSplitPersons((prev) => {
            const idx = prev.findIndex((p) => p.id === id);
            if (idx === -1) return prev;
            const next = [...prev];
            const merged = { ...next[idx], ...updates };
            if (updates.percentage !== undefined) {
                merged.amount = Number((total * (updates.percentage / 100)).toFixed(2));
            } else if (updates.amount !== undefined && total > 0) {
                merged.percentage = Number(((updates.amount / total) * 100).toFixed(2));
            }
            next[idx] = merged;
            return next;
        });
    };

    const handleSplitBillSubmit = async () => {
        if (!selectedOrder) return;
        if (selectedOrder.is_split_bill) {
            toast({ title: "Already Split", description: "This order has already been split.", variant: "destructive" });
            return;
        }
        if (shouldDisableSplitActions(selectedOrder)) {
            toast({ title: "Action Not Allowed", description: "Order is not actionable.", variant: "destructive" });
            return;
        }
        if (splitPersons.length < 2) {
            toast({ title: "Invalid Split", description: "At least 2 split persons are required.", variant: "destructive" });
            return;
        }

        const trimmedNames = splitPersons.map((p) => p.name.trim());
        if (trimmedNames.some((name) => !name)) {
            toast({ title: "Invalid Split", description: "Every split person needs a name.", variant: "destructive" });
            return;
        }
        if (new Set(trimmedNames.map((name) => name.toLowerCase())).size !== trimmedNames.length) {
            toast({ title: "Invalid Split", description: "Split person names must be unique.", variant: "destructive" });
            return;
        }

        const { valid, error } = validateSplits(splitPersons);
        if (!valid) {
            toast({ title: "Invalid Split", description: error || "Split is invalid.", variant: "destructive" });
            return;
        }

        const balancedSplits = balanceSplits(splitPersons, selectedOrder.total_amount);
        const splitData: SplitBillRequest = {
            splits: balancedSplits.map((p) => ({
                customer_name: p.name.trim(),
                percentage: p.percentage
            })),
            print_bills: false
        };

        setSplittingBill(true);
        try {
            const response = await splitBill(selectedOrder.id, splitData);
            if (!response.success) {
                toast({ title: "Split Bill Failed", description: response.error || "Failed to split bill.", variant: "destructive" });
                return;
            }

            toast({
                title: "Bill Split Successfully",
                description: `Order split into ${balancedSplits.length} bills.`
            });
            setShowSplitBillSheet(false);
            setSplitPersons([]);
            await refreshSelectedOrderContext(selectedOrder.id);
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to split bill.", variant: "destructive" });
        } finally {
            setSplittingBill(false);
        }
    };

    const handlePrintSplitBill = async () => {
        if (!selectedOrder || !selectedSplitPerson) {
            toast({ title: "Selection Required", description: "Select a split person to print.", variant: "destructive" });
            return;
        }
        if (shouldDisableSplitActions(selectedOrder)) return;
        setPrintingSplitBill(true);
        try {
            const splitConfig = selectedOrder.split_config?.find((p) => p.customer_name === selectedSplitPerson);
            const splitBillId = splitConfig?.bill_id
                || (selectedOrder.pos_bills as any[])?.find((bill: any) => bill.customer_name === selectedSplitPerson)?.id;
            const response = await printSplitBill(selectedOrder.id, selectedSplitPerson, splitBillId);
            if (!response.success) {
                toast({ title: "Error", description: response.error || "Failed to print split bill.", variant: "destructive" });
                return;
            }
            toast({ title: "Split Bill Printed", description: `Bill for ${selectedSplitPerson} sent to printer.` });
            await refreshSelectedOrderContext(selectedOrder.id);
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to print split bill.", variant: "destructive" });
        } finally {
            setPrintingSplitBill(false);
        }
    };

    const handleMarkSplitPersonPaid = async () => {
        if (!selectedOrder || !selectedSplitPerson) {
            toast({ title: "Selection Required", description: "Select a split person first.", variant: "destructive" });
            return;
        }
        if (shouldDisableSplitActions(selectedOrder)) return;
        if (selectedSplitConfig?.is_paid) {
            toast({ title: "Already Paid", description: `${selectedSplitPerson} is already paid.` });
            return;
        }

        const amountToMark = showPaymentSplit && paymentSplits.length > 0
            ? calculateTotalPaidFromSplits()
            : (paidAmount || effectiveTotal);
        const modeToMark = showPaymentSplit && paymentSplits.length > 0
            ? paymentSplits[0].method
            : paymentMode;

        setMarkingSplitPaid(true);
        try {
            const response = await markSplitPersonAsPaid(selectedOrder.id, {
                split_person_name: selectedSplitPerson,
                paid_amount: amountToMark,
                payment_mode: modeToMark
            }) as any;
            if (!response.success) {
                toast({ title: "Error", description: response.error || "Failed to mark split as paid.", variant: "destructive" });
                return;
            }
            toast({ title: "Payment Recorded", description: `${selectedSplitPerson} marked as paid.` });
            setPaidAmount(0);
            setPaymentSplits([]);
            setShowPaymentSplit(false);
            const refreshedOrder = await refreshSelectedOrderContext(selectedOrder.id);
            const nextPerson = getPreferredSplitPerson(refreshedOrder);
            if (nextPerson) setSelectedSplitPerson(nextPerson);
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to mark split as paid.", variant: "destructive" });
        } finally {
            setMarkingSplitPaid(false);
        }
    };

    const handleMarkSplitPersonUnpaid = async () => {
        if (!selectedOrder || !selectedSplitPerson) {
            toast({ title: "Selection Required", description: "Select a paid split person first.", variant: "destructive" });
            return;
        }
        const splitConfig = selectedOrder.split_config?.find((p) => p.customer_name === selectedSplitPerson);
        const splitBillId = splitConfig?.bill_id || (selectedSplitBill as any)?.id;
        if (!splitBillId) {
            toast({ title: "Error", description: "Unable to resolve split bill id.", variant: "destructive" });
            return;
        }

        setMarkingUnpaid(true);
        try {
            const response = await markOrderAsUnpaid(selectedOrder.id, splitBillId) as any;
            if (!response.success) {
                toast({ title: "Error", description: response.error || "Failed to mark split as unpaid.", variant: "destructive" });
                return;
            }
            toast({ title: "Reverted", description: `${selectedSplitPerson} marked as unpaid.` });
            await refreshSelectedOrderContext(selectedOrder.id);
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to mark split as unpaid.", variant: "destructive" });
        } finally {
            setMarkingUnpaid(false);
        }
    };

    const handleUpdatePaymentMethod = async (orderId: string, method: string) => {
        if (method === 'PART_PAYMENT') {
            const order = orders.find(o => o.id === orderId) || (selectedOrder?.id === orderId ? selectedOrder : null);
            if (order) {
                const splitForPerson = order.is_split_bill && selectedSplitPerson
                    ? order.split_config?.find((p) => p.customer_name === selectedSplitPerson)
                    : undefined;
                const settleTargetTotal = splitForPerson
                    ? Number(((order.total_amount * splitForPerson.percentage) / 100).toFixed(2))
                    : order.total_amount;
                setSelectedOrder(order);
                setPaidAmount(settleTargetTotal);

                // Initialize splits if it's already a part payment
                const targetBill = order.is_split_bill && selectedSplitPerson
                    ? (order.pos_bills as any[])?.find((bill: any) => bill.customer_name === selectedSplitPerson) || order.pos_bills?.[0]
                    : order.pos_bills?.[0];
                const existingPayments = targetBill?.pos_payments || [];
                if (existingPayments.length > 0) {
                    setPaymentSplits(existingPayments.map(p => ({
                        id: p.id,
                        method: p.payment_method,
                        amount: p.amount,
                        customerPaid: p.customer_paid
                    })));
                    setShowPaymentSplit(true);
                } else {
                    setPaymentSplits([]);
                    setShowPaymentSplit(false);
                    // Add initial split
                    addPaymentSplit('CASH');
                }

                setIsUpdatingPayment(true);
                setShowSettleDialog(true);
            }
            return;
        }

        try {
            const { updatePaymentMethod } = await import('@/services/orderApi');
            const response = await updatePaymentMethod(orderId, method);
            if (response.success) {
                toast({ title: "Success", description: `Payment method updated to ${method}` });
                fetchOrders(currentPage, false);

                // Update selectedOrder if it's the one being modified
                if (selectedOrder && selectedOrder.id === orderId) {
                    const { getOrderById } = await import('@/services/orderApi');
                    const orderRes = await getOrderById(orderId) as any;
                    if (orderRes.success && orderRes.data) {
                        setSelectedOrder(orderRes.data);
                    }
                }
            } else {
                toast({ title: "Error", description: response.error || "Failed to update payment method", variant: "destructive" });
            }
        } catch (error) {
            toast({ title: "Error", description: "Failed to update payment method", variant: "destructive" });
        }
    };

    const getEnabledPaymentMethods = () => {
        const storedRestaurants = localStorage.getItem("pos_restaurants");
        if (!storedRestaurants || !restaurantId) return ['CASH'];

        try {
            const restaurants = JSON.parse(storedRestaurants);
            const currentRest = restaurants.find((r: any) => r.restaurant_id === restaurantId);
            const methods = currentRest?.restaurant?.payment_methods_enabled;

            if (!methods) return ['CASH'];

            // Map keys to match the capitalization used in the app if they are standard keys
            const standardMap: Record<string, string> = {
                'cash': 'CASH',
                'upi': 'UPI',
                'card': 'CARD',
                'wallet': 'WALLET',
                'bank_transfer': 'BANK_TRANSFER',
                'credit': 'CREDIT',
                'food_coupon': 'COUPON',
                'gpay': 'GPAY'
            };

            const enabled = Object.keys(methods)
                .filter(key => methods[key] === true)
                .map(key => standardMap[key.toLowerCase()] || key);

            return enabled.length > 0 ? enabled : ['CASH'];
        } catch (e) {
            console.error("Error parsing enabled payment methods:", e);
            return ['CASH'];
        }
    };

    // Helper Functions
    const getStatusColor = (status: string) => {
        switch (status) {
            case 'PENDING': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
            case 'CONFIRMED': return 'bg-blue-100 text-blue-800 border-blue-200';
            case 'PREPARING': return 'bg-orange-100 text-orange-800 border-orange-200';
            case 'READY': return 'bg-purple-100 text-purple-800 border-purple-200';
            case 'COMPLETED': return 'bg-green-100 text-green-800 border-green-200';
            case 'CANCELLED': return 'bg-red-100 text-red-800 border-red-200';
            default: return 'bg-slate-100 text-slate-800 border-slate-200';
        }
    };

    const getKOTStatusColor = (status: string) => {
        switch (status) {
            case 'PENDING': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
            case 'PRINTED': return 'bg-blue-100 text-blue-800 border-blue-200';
            case 'ACKNOWLEDGED': return 'bg-purple-100 text-purple-800 border-purple-200';
            case 'READY': return 'bg-green-100 text-green-800 border-green-200';
            case 'CANCELLED': return 'bg-red-100 text-red-800 border-red-200';
            default: return 'bg-slate-100 text-slate-800 border-slate-200';
        }
    };

    const getOrderTypeIcon = (type: string) => {
        switch (type) {
            case 'DINE_IN': return <UtensilsCrossed className="w-3.5 h-3.5 mr-1" />;
            case 'TAKEAWAY': return <ShoppingBag className="w-3.5 h-3.5 mr-1" />;
            case 'DELIVERY': return <Bike className="w-3.5 h-3.5 mr-1" />;
            default: return <Receipt className="w-3.5 h-3.5 mr-1" />;
        }
    };



    return (
        <POSPermissionGuard module="pos_orders">
            <>
                <div className="flex flex-col gap-3 sm:gap-4 p-2 sm:p-4 bg-slate-50/50 min-h-full">

                    {/* ===== TOP: Date Range ===== */}
                    <div className="bg-white rounded-xl border shadow-sm px-3 py-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            {/* Date buttons */}
                            <div className="flex flex-wrap gap-1.5">
                                {([
                                    { key: 'today', label: 'Today' },
                                    { key: 'yesterday', label: 'Yesterday' },
                                    { key: 'week', label: '7 Days' },
                                    { key: 'month', label: '30 Days' },
                                    { key: 'custom', label: 'Custom' },
                                    { key: 'all', label: 'All' },
                                ] as { key: string; label: string }[]).map(({ key, label }) => (
                                    <Button
                                        key={key}
                                        size="sm"
                                        variant={dateFilter === key ? 'default' : 'outline'}
                                        onClick={() => { setDateFilter(key); setCurrentPage(1); }}
                                        className="h-7 text-xs px-3"
                                    >
                                        {label}
                                    </Button>
                                ))}
                            </div>
                            {/* Custom date inputs */}
                            {dateFilter === 'custom' && (
                                <div className="flex items-center gap-2">
                                    <Input type="date" value={customStartDate} onChange={e => { setCustomStartDate(e.target.value); setCurrentPage(1); }} className="h-7 text-xs w-[130px]" />
                                    <span className="text-xs text-slate-400">–</span>
                                    <Input type="date" value={customEndDate} onChange={e => { setCustomEndDate(e.target.value); setCurrentPage(1); }} min={customStartDate} className="h-7 text-xs w-[130px]" />
                                    {(customStartDate || customEndDate) && (
                                        <Button variant="ghost" size="sm" className="h-7 text-xs px-2" onClick={() => { setCustomStartDate(''); setCustomEndDate(''); }}>Clear</Button>
                                    )}
                                </div>
                            )}

                            {/* Actions on the right */}
                            <div className="flex items-center gap-2 sm:ml-auto">
                                <Button size="sm" variant="ghost" onClick={() => fetchOrders(currentPage, true)} disabled={refreshing || loading} className="h-7 px-2 text-slate-500 text-xs">
                                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''} mr-1`} />
                                    {refreshing ? 'Refreshing…' : 'Refresh'}
                                </Button>
                                <Button size="sm" variant="ghost" className="h-7 px-2 text-slate-500 text-xs" onClick={() => setShowImportDialog(true)}>
                                    <Upload className="w-3.5 h-3.5 mr-1" />Import
                                </Button>
                                {/* Mini stats */}
                                <div className="hidden sm:flex items-center gap-3 ml-2 pl-2 border-l text-xs text-slate-500">
                                    <span><span className="font-semibold text-slate-800">{pagination?.total ?? stats.total}</span> orders</span>
                                    <span className="text-green-600"><IndianRupee className="w-3 h-3 inline" /><span className="font-semibold">{stats.revenue.toLocaleString()}</span></span>
                                    <span className="text-orange-600"><Clock className="w-3 h-3 inline mr-0.5" /><span className="font-semibold">{stats.pending}</span> pending</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ===== ORDERS LIST CARD ===== */}
                    <Card className="border shadow-sm bg-white">
                        {/* Top: search + filter toggle + part-payment toggle */}
                        <div className="flex items-center gap-2 px-3 py-2.5 border-b">
                            {/* Common search bar */}
                            <div className="flex items-center gap-2 bg-slate-50 flex-1 px-3 py-1.5 rounded-lg border border-slate-200 transition-all focus-within:border-blue-300 focus-within:bg-white focus-within:shadow-sm">
                                {isSearchPending
                                    ? <Loader2 className="w-4 h-4 text-blue-500 animate-spin flex-shrink-0" />
                                    : <Search className="w-4 h-4 text-slate-400 flex-shrink-0" />}
                                <input
                                    className="bg-transparent border-none text-sm focus:outline-none w-full placeholder:text-slate-400"
                                    placeholder="Search by order no, bill no, customer name, phone…"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                />
                                {searchQuery && (
                                    <button onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-slate-600 p-0.5 flex-shrink-0">
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>

                            {/* Mobile filter toggle */}
                            <Button
                                size="sm"
                                variant={showFilters ? 'default' : 'outline'}
                                onClick={() => setShowFilters(v => !v)}
                                className="sm:hidden h-8 px-2.5 text-xs flex-shrink-0"
                            >
                                <Filter className="w-3.5 h-3.5 mr-1" />
                                Filters {activeFilterCount > 0 &&
                                    <span className="bg-rose-600 text-white rounded-full w-4 h-4 text-[10px] flex items-center justify-center ml-1">
                                        {activeFilterCount}
                                    </span>}
                            </Button>

                            {/* Part payment toggle */}
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                                <Label htmlFor="ppt-toggle" className="text-xs text-slate-500 cursor-pointer hidden md:block">Part Pmts</Label>
                                <Switch id="ppt-toggle" checked={showImportedPartPayment === true} onCheckedChange={c => setShowImportedPartPayment(c ? true : undefined)} className="data-[state=checked]:bg-orange-500" />
                            </div>
                        </div>

                        {(isSearchPending || activeFilterCount > 0) && (
                            <div className="border-b bg-slate-50/80 px-3 py-2">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    {isSearchPending && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-700">
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                            Searching orders...
                                        </span>
                                    )}
                                    {searchQuery.trim() && !isSearchPending && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-600">
                                            <Search className="h-3 w-3" />
                                            Search: "{searchQuery.trim()}"
                                        </span>
                                    )}
                                    {activeFilterCount > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 font-medium text-orange-700">
                                            <Filter className="h-3 w-3" />
                                            {activeFilterCount} active filter{activeFilterCount > 1 ? 's' : ''}
                                        </span>
                                    )}
                                    {/* Show applied filter values so they stay visible when filter panel is closed (e.g. after click elsewhere) */}
                                    {filterBillNumber.trim() && (
                                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700">
                                            Bill No: <span className="font-medium">{filterBillNumber.trim()}</span>
                                        </span>
                                    )}
                                    {filterCustomerName.trim() && (
                                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700">
                                            Customer: <span className="font-medium truncate max-w-[120px]">{filterCustomerName.trim()}</span>
                                        </span>
                                    )}
                                    {filterCustomerPhone.trim() && (
                                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700">
                                            Phone: <span className="font-medium">{filterCustomerPhone.trim()}</span>
                                        </span>
                                    )}
                                    {activeFilterCount > 0 && (
                                        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-slate-500 hover:text-rose-600" onClick={resetAllFilters}>
                                            Clear all
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ===== FILTER GRID (always visible on desktop, toggleable on mobile) ===== */}
                        <div className={`${showFilters ? 'block' : 'hidden'} sm:block border-b`}>
                            <div className="p-3 space-y-2">
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Bill No.</label>
                                        <Input
                                            value={filterBillNumber}
                                            onChange={e => { setFilterBillNumber(e.target.value); setCurrentPage(1); }}
                                            placeholder="Bill / invoice"
                                            className="h-8 text-xs"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Customer</label>
                                        <Input
                                            value={filterCustomerName}
                                            onChange={e => { setFilterCustomerName(e.target.value); setCurrentPage(1); }}
                                            placeholder="Customer name"
                                            className="h-8 text-xs"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Phone</label>
                                        <Input
                                            value={filterCustomerPhone}
                                            onChange={e => { setFilterCustomerPhone(e.target.value); setCurrentPage(1); }}
                                            placeholder="Phone number"
                                            className="h-8 text-xs"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">GST No.</label>
                                        <Input
                                            value={filterCustomerGST}
                                            onChange={e => { setFilterCustomerGST(e.target.value); setCurrentPage(1); }}
                                            placeholder="GST number"
                                            className="h-8 text-xs"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Table</label>
                                        <Select value={filterTableNumber} onValueChange={value => { setFilterTableNumber(value); setCurrentPage(1); }}>
                                            <SelectTrigger className="h-8 text-xs w-full font-normal">
                                                <SelectValue placeholder="All tables" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="All">All tables</SelectItem>
                                                {allTables.map((table) => (
                                                    <SelectItem key={table.id} value={table.table_number}>
                                                        Table {table.table_number}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    {/* Order Type — multi-select dropdown */}
                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Order Type</label>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="outline" size="sm" className="h-8 text-xs w-full justify-between font-normal">
                                                    <span className="truncate">{filterOrderType.length === 0 ? 'All' : filterOrderType.join(', ')}</span>
                                                    <ChevronDown className="w-3 h-3 ml-1 flex-shrink-0" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent className="w-44">
                                                {[
                                                    { value: 'DINE_IN', label: 'Dine In' },
                                                    { value: 'TAKEAWAY', label: 'Takeaway' },
                                                    { value: 'DELIVERY', label: 'Delivery' },
                                                ].map(item => (
                                                    <div key={item.value} className="flex items-center px-2 py-1.5 hover:bg-slate-50 cursor-pointer" onClick={e => { e.preventDefault(); setFilterOrderType(p => p.includes(item.value) ? p.filter(x => x !== item.value) : [...p, item.value]); setCurrentPage(1); }}>
                                                        <div className={`w-4 h-4 border rounded mr-2 flex items-center justify-center flex-shrink-0 ${filterOrderType.includes(item.value) ? 'bg-blue-600 border-blue-600' : 'border-slate-300'}`}>
                                                            {filterOrderType.includes(item.value) && <Check className="w-3 h-3 text-white" />}
                                                        </div>
                                                        <span className="text-sm">{item.label}</span>
                                                    </div>
                                                ))}
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem className="justify-center text-xs text-slate-500" onClick={() => { setFilterOrderType([]); setCurrentPage(1); }}>Clear</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>

                                    {/* Payment Type — options from restaurant's enabled payment methods */}
                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Payment Type</label>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="outline" size="sm" className="h-8 text-xs w-full justify-between font-normal">
                                                    <span className="truncate">{filterPaymentType.length === 0 ? 'All' : filterPaymentType.map(m => getPaymentConfig(m).label).join(', ')}</span>
                                                    <ChevronDown className="w-3 h-3 ml-1 flex-shrink-0" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent className="w-44">
                                                {getEnabledPaymentMethods().map(methodValue => {
                                                    const { label } = getPaymentConfig(methodValue);
                                                    return (
                                                        <div key={methodValue} className="flex items-center px-2 py-1.5 hover:bg-slate-50 cursor-pointer" onClick={e => { e.preventDefault(); setFilterPaymentType(p => p.includes(methodValue) ? p.filter(x => x !== methodValue) : [...p, methodValue]); setCurrentPage(1); }}>
                                                            <div className={`w-4 h-4 border rounded mr-2 flex items-center justify-center flex-shrink-0 ${filterPaymentType.includes(methodValue) ? 'bg-blue-600 border-blue-600' : 'border-slate-300'}`}>
                                                                {filterPaymentType.includes(methodValue) && <Check className="w-3 h-3 text-white" />}
                                                            </div>
                                                            <span className="text-sm">{label}</span>
                                                        </div>
                                                    );
                                                })}
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem className="justify-center text-xs text-slate-500" onClick={() => { setFilterPaymentType([]); setCurrentPage(1); }}>Clear</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>


                                    {/* GST Bills — filter by is_gst_bill */}
                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Assign To</label>
                                        <Select value={filterAssignedTo} onValueChange={value => { setFilterAssignedTo(value); setCurrentPage(1); }}>
                                            <SelectTrigger className="h-8 text-xs w-full font-normal">
                                                <SelectValue placeholder="All staff" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="All">All staff</SelectItem>
                                                {posUsers.map((user) => {
                                                    const fullName = `${user.users?.first_name || ''} ${user.users?.last_name || ''}`.trim() || user.users?.email || 'Unknown';
                                                    return (
                                                        <SelectItem key={user.id} value={fullName}>
                                                            {fullName}
                                                        </SelectItem>
                                                    );
                                                })}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">GST Bills</label>
                                        <Select value={filterGstin} onValueChange={v => { setFilterGstin(v); setCurrentPage(1); }}>
                                            <SelectTrigger className="h-8 text-xs w-full font-normal">
                                                <SelectValue placeholder="All" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="All">All bills</SelectItem>
                                                <SelectItem value="true">GST bills only</SelectItem>
                                                <SelectItem value="false">Non-GST only</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Modified Orders</label>
                                        <Button
                                            variant={filterModifiedOnly ? "default" : "outline"}
                                            size="sm"
                                            className={`h-8 text-xs w-full justify-center gap-1.5 font-normal ${filterModifiedOnly
                                                    ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700'
                                                    : 'border-slate-200 text-slate-600 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200'
                                                }`}
                                            onClick={() => { setFilterModifiedOnly(!filterModifiedOnly); setCurrentPage(1); }}
                                        >
                                            <Edit2 className="w-3 h-3" />
                                            {filterModifiedOnly ? 'Showing Modified' : 'All Orders'}
                                        </Button>
                                    </div>

                                    {/* Order Status — old-style multi-select with Default View preset */}
                                    <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Order Status</label>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="outline" size="sm" className="h-8 text-xs w-full justify-between font-normal border-blue-200 bg-blue-50/30 text-blue-700">
                                                    <span className="truncate">
                                                        {statusFilter.length === 0 ? 'All Statuses'
                                                            : (statusFilter.length === 3 && statusFilter.includes('BILLING') && statusFilter.includes('PAID') && statusFilter.includes('COMPLETED')) ? 'Default View'
                                                                : statusFilter.length === 1 ? statusFilter[0]
                                                                    : `${statusFilter.length} selected`}
                                                    </span>
                                                    <ChevronDown className="w-3 h-3 ml-1 flex-shrink-0" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent className="w-48">
                                                <DropdownMenuLabel className="text-xs">Filter by Status</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                {/* Default View preset */}
                                                <div className="flex items-center px-2 py-1.5 hover:bg-blue-50 cursor-pointer border-b mb-1 group" onClick={e => { e.preventDefault(); setStatusFilter(['BILLING', 'COMPLETED', 'PAID']); setCurrentPage(1); }}>
                                                    <div className="w-4 h-4 border rounded mr-2 flex items-center justify-center border-blue-300 group-hover:border-blue-500">
                                                        {statusFilter.length === 3 && statusFilter.includes('BILLING') && statusFilter.includes('PAID') && statusFilter.includes('COMPLETED') && <Check className="w-3 h-3 text-blue-600" />}
                                                    </div>
                                                    <span className="text-sm font-semibold text-blue-700">Default View</span>
                                                </div>
                                                {[
                                                    { value: 'PENDING', label: 'Pending' },
                                                    { value: 'CONFIRMED', label: 'Confirmed' },
                                                    { value: 'PREPARING', label: 'Preparing' },
                                                    { value: 'READY', label: 'Ready' },
                                                    { value: 'BILLING', label: 'Billing' },
                                                    { value: 'PAID', label: 'Paid' },
                                                    { value: 'COMPLETED', label: 'Settle' },
                                                    { value: 'CANCELLED', label: 'Cancelled' },
                                                    { value: 'RUNNING', label: 'Running' },
                                                ].map(s => (
                                                    <div key={s.value} className="flex items-center px-2 py-1.5 hover:bg-slate-50 cursor-pointer" onClick={e => { e.preventDefault(); setStatusFilter(p => p.includes(s.value) ? p.filter(x => x !== s.value) : [...p, s.value]); setCurrentPage(1); }}>
                                                        <div className={`w-4 h-4 border rounded mr-2 flex items-center justify-center flex-shrink-0 ${statusFilter.includes(s.value) ? 'bg-blue-600 border-blue-600' : 'border-slate-300'}`}>
                                                            {statusFilter.includes(s.value) && <Check className="w-3 h-3 text-white" />}
                                                        </div>
                                                        <span className="text-sm">{s.label}</span>
                                                    </div>
                                                ))}
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem className="justify-center text-xs text-slate-500" onClick={() => {
                                                    const allValues = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'BILLING', 'PAID', 'COMPLETED', 'CANCELLED', 'RUNNING'];
                                                    const allSelected = allValues.every(v => statusFilter.includes(v));
                                                    setStatusFilter(allSelected ? [] : allValues);
                                                    setCurrentPage(1);
                                                }}>{(['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'BILLING', 'PAID', 'COMPLETED', 'CANCELLED', 'RUNNING'].every(v => statusFilter.includes(v))) ? 'Deselect All' : 'Select All'}</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>

                                    {/* Bill Status — commented out */}
                                    {/* <div className="flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Bill Status</label>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="outline" size="sm" className="h-8 text-xs w-full justify-between font-normal">
                                                    <span className="truncate">
                                                        {filterOtherStatus.length === 0 ? 'All'
                                                            : filterOtherStatus.map(v => v === 'PENDING' ? 'Billed' : (v.charAt(0) + v.slice(1).toLowerCase())).join(', ')}
                                                    </span>
                                                    <ChevronDown className="w-3 h-3 ml-1 flex-shrink-0" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent className="w-44">
                                                {[
                                                    { value: 'PAID', label: 'Paid' },
                                                    { value: 'PENDING', label: 'Billed' },
                                                    { value: 'GENERATED', label: 'Generated' },
                                                    { value: 'SETTLED', label: 'Settled' },
                                                    { value: 'CANCELLED', label: 'Cancelled' },
                                                ].map(item => (
                                                    <div key={item.value} className="flex items-center px-2 py-1.5 hover:bg-slate-50 cursor-pointer" onClick={e => { e.preventDefault(); setFilterOtherStatus(p => p.includes(item.value) ? p.filter(x => x !== item.value) : [...p, item.value]); setCurrentPage(1); }}>
                                                        <div className={`w-4 h-4 border rounded mr-2 flex items-center justify-center flex-shrink-0 ${filterOtherStatus.includes(item.value) ? 'bg-blue-600 border-blue-600' : 'border-slate-300'}`}>
                                                            {filterOtherStatus.includes(item.value) && <Check className="w-3 h-3 text-white" />}
                                                        </div>
                                                        <span className="text-sm">{item.label}</span>
                                                    </div>
                                                ))}
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem className="justify-center text-xs text-slate-500" onClick={() => { setFilterOtherStatus([]); setCurrentPage(1); }}>Clear</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div> */}


                                    {/* Grand Total + GSTIN combined */}
                                    <div className="col-span-2 sm:col-span-1 flex flex-col gap-1">
                                        <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Final Total</label>
                                        <div className="flex gap-1">
                                            {/* Grand Total */}
                                            <Select value={filterTotalAmountOp} onValueChange={v => setFilterTotalAmountOp(v as any)}>
                                                <SelectTrigger className="h-8 text-xs w-16 flex-shrink-0"><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="=">=</SelectItem>
                                                    <SelectItem value=">">&gt;</SelectItem>
                                                    <SelectItem value="<">&lt;</SelectItem>
                                                    <SelectItem value=">=">&gt;=</SelectItem>
                                                    <SelectItem value="<=">&lt;=</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <Input type="number" placeholder="Amount" value={filterTotalAmount} onChange={e => { setFilterTotalAmount(e.target.value); setCurrentPage(1); }} className="h-8 text-xs flex-1 min-w-0" />
                                            {/* GSTIN */}
                                            {/* <Select value={filterGstin} onValueChange={v => { setFilterGstin(v); setCurrentPage(1); }}>
                                                <SelectTrigger className="h-8 text-xs w-20 flex-shrink-0"><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="All">GST: All</SelectItem>
                                                    <SelectItem value="true">GST ✓</SelectItem>
                                                    <SelectItem value="false">Non-GST</SelectItem>
                                                </SelectContent>
                                            </Select> */}
                                        </div>
                                    </div>
                                </div>

                                {/* Reset row */}
                                <div className="flex items-center gap-2">
                                    <Button size="sm" variant="ghost" className="h-7 px-3 text-xs text-slate-500 hover:text-rose-600" onClick={resetAllFilters}>
                                        Reset all filters
                                    </Button>
                                    {/* Active filter count badge */}
                                    {activeFilterCount > 0 && (
                                        <span className="text-xs text-slate-400">
                                            {activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''} active
                                        </span>
                                    )}
                                    {/* Desktop filter panel is always visible — no toggle needed */}
                                </div>
                            </div>
                        </div>

                        {/* Import Progress Bar */}
                        <ImportProgressBar />


                        {/* Part Payment Warning Banner */}
                        {partPaymentCount > 0 && !showImportedPartPayment && (
                            <div className="mx-3 mt-3 sm:mx-4 sm:mt-4 bg-orange-50 border border-orange-200 rounded-lg p-3 sm:p-4">
                                <div className="flex items-start gap-3">
                                    <div className="flex-shrink-0 mt-0.5">
                                        <svg className="w-5 h-5 text-orange-600" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                        </svg>
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-sm font-semibold text-orange-800 mb-1">
                                            Part Payment Orders Detected
                                        </h3>
                                        <p className="text-sm text-orange-700 mb-2 sm:mb-0">
                                            There {partPaymentCount === 1 ? 'is' : 'are'} <span className="font-semibold">{partPaymentCount}</span> order{partPaymentCount === 1 ? '' : 's'} imported with part payment status.
                                        </p>
                                    </div>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setShowImportedPartPayment(true)}
                                        className="flex-shrink-0 border-orange-300 text-orange-700 hover:bg-orange-100 mt-2 sm:mt-0"
                                    >
                                        View Orders
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* Mobile Cards Layout */}
                        <div className="block sm:hidden">
                            {loading || sortingOrders ? (
                                <div className="space-y-3 p-3">
                                    {Array.from({ length: 4 }).map((_, index) => (
                                        <OrderCardSkeleton key={`mobile-order-skeleton-${index}`} />
                                    ))}
                                </div>
                            ) : displayOrderRows.length === 0 ? (
                                <OrdersEmptyState
                                    icon={searchQuery.trim() ? Search : LayoutList}
                                    title={searchQuery.trim() ? 'No matching orders' : 'No orders found'}
                                    description={searchQuery.trim()
                                        ? `No orders matched "${searchQuery.trim()}". Try a different keyword or clear filters.`
                                        : 'There are no orders for the current view yet.'}
                                    actionLabel={activeFilterCount > 0 ? 'Clear filters' : undefined}
                                    onAction={activeFilterCount > 0 ? resetAllFilters : undefined}
                                />
                            ) : (
                                <div className="space-y-3 p-3">
                                    {displayOrderRows.map((row, index) => {
                                        const order = row.order;
                                        const bill = row.bill || (order.pos_bills && order.pos_bills.length > 0 ? order.pos_bills[0] : null);
                                        const payments = bill?.pos_payments || [];
                                        const billNumber = bill?.bill_number || null;
                                        const customerDisplayName = cleanDisplayValue(row.splitPersonName || order.customer_name, 'Guest');
                                        const sequenceNumber = (currentPage - 1) * itemsPerPage + index + 1;

                                        // Get status
                                        const getAccurateStatus = () => {
                                            if (order.status === 'CANCELLED') {
                                                return { label: 'CANCELLED', color: 'bg-red-100 text-red-800' };
                                            }
                                            if (bill) {
                                                if (bill.bill_status === 'SETTLED') {
                                                    return { label: 'SETTLED', color: 'bg-green-100 text-green-800' };
                                                }
                                                if (bill.payment_status === 'PAID') {
                                                    return { label: 'PAID', color: 'bg-emerald-100 text-emerald-800' };
                                                }
                                                if (bill.bill_status === 'PRINTED') {
                                                    return { label: 'BILLED', color: 'bg-blue-100 text-blue-800' };
                                                }
                                            }
                                            switch (order.status) {
                                                case 'COMPLETED':
                                                    return { label: 'COMPLETED', color: 'bg-green-100 text-green-800' };
                                                case 'READY':
                                                    return { label: 'READY', color: 'bg-purple-100 text-purple-800' };
                                                case 'PREPARING':
                                                    return { label: 'PROCESSING', color: 'bg-orange-100 text-orange-800' };
                                                case 'CONFIRMED':
                                                    return { label: 'CONFIRMED', color: 'bg-blue-100 text-blue-800' };
                                                default:
                                                    return { label: 'PENDING', color: 'bg-yellow-100 text-yellow-800' };
                                            }
                                        };

                                        const statusInfo = getAccurateStatus();

                                        return (
                                            <div
                                                key={row.key}
                                                className="bg-white border border-slate-200 rounded-lg p-4 active:bg-slate-50 transition-colors"
                                                onClick={() => handleOrderClick(order, row.splitPersonName)}
                                            >
                                                {/* Header Row */}
                                                <div className="flex items-center justify-between mb-3">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center text-sm font-bold text-slate-600">
                                                            {sequenceNumber}
                                                        </div>
                                                        <div>
                                                            <div className="font-mono font-bold text-slate-800">
                                                                {getBillSequenceNumber(billNumber)}
                                                            </div>
                                                            <div className="text-xs text-slate-500">
                                                                {formatBillCreatedAtList(order.pos_bills?.[0]?.created_at ?? order.created_at, restaurantId)}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <Badge className={`${statusInfo.color} border rounded-md font-medium text-xs px-2 py-1`}>
                                                        {statusInfo.label}
                                                    </Badge>
                                                </div>

                                                {/* Customer & Order Info */}
                                                <div className="space-y-2 mb-3">
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-2">
                                                            <User className="w-4 h-4 text-blue-500" />
                                                            <span className="text-sm font-medium text-slate-700">{customerDisplayName}</span>
                                                            {row.isSplitRow && (
                                                                <span className="text-xs bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full font-medium">
                                                                    Split
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span className="text-sm text-slate-600">
                                                            {(bill?.order_type || order.order_type) === 'DINE_IN' && (bill?.table_number || order.restaurant_tables?.table_number)
                                                                ? `Table ${bill?.table_number || order.restaurant_tables.table_number}`
                                                                : (bill?.order_type || order.order_type)}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Amount Info */}
                                                <div className="grid grid-cols-3 gap-3 mb-3 text-center">
                                                    <div className="bg-slate-50 rounded-lg p-2">
                                                        <div className="text-lg font-bold text-slate-900">
                                                            ₹{(bill?.total_amount || order.total_amount).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                                                        </div>
                                                        <div className="text-xs text-slate-500">Total</div>
                                                    </div>
                                                    <div className="bg-green-50 rounded-lg p-2">
                                                        <div className="text-lg font-bold text-green-600">
                                                            ₹{(bill?.subtotal || order.subtotal).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                                                        </div>
                                                        <div className="text-xs text-green-500">Subtotal</div>
                                                    </div>
                                                    <div className="bg-blue-50 rounded-lg p-2">
                                                        <div className="text-lg font-bold text-blue-600">
                                                            ₹{(bill?.tax_amount || order.tax_amount).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                                                        </div>
                                                        <div className="text-xs text-blue-500">Tax</div>
                                                    </div>
                                                </div>

                                                {/* Payment Info */}
                                                {(() => {
                                                    let paymentDisplay = 'Pending';
                                                    if (payments && payments.length > 0) {
                                                        if (payments.length === 1) {
                                                            const payment = payments[0];
                                                            const method = payment.payment_method || 'Pending';
                                                            paymentDisplay = method === 'CASH' ? 'Cash'
                                                                : method === 'UPI' ? 'UPI'
                                                                    : method === 'CARD' ? 'Card'
                                                                        : method;
                                                        } else {
                                                            paymentDisplay = `Part Payment (${payments.length} methods)`;
                                                        }
                                                    }
                                                    return (
                                                        <div className="flex items-center justify-between text-sm mb-3">
                                                            <div className="flex items-center gap-2">
                                                                <CreditCard className="w-4 h-4 text-green-500" />
                                                                <span className="text-slate-600">Payment:</span>
                                                            </div>
                                                            <span className="font-medium text-slate-800">{paymentDisplay}</span>
                                                        </div>
                                                    );
                                                })()}

                                                {/* Items Preview */}
                                                <div className="text-xs text-slate-500 mb-3 line-clamp-2">
                                                    {order.pos_order_items
                                                        ? order.pos_order_items.map(item => item.item_name).join(', ')
                                                        : 'No items'}
                                                </div>

                                                {/* Mobile Action Buttons */}
                                                <div className="flex gap-2 pt-3 border-t border-slate-100" onClick={(e) => e.stopPropagation()}>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="flex-1 h-8 text-xs"
                                                        onClick={() => handleOrderClick(order, row.splitPersonName)}
                                                    >
                                                        <Eye className="w-3 h-3 mr-1" />
                                                        View
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="flex-1 h-8 text-xs"
                                                        onClick={() => {
                                                            setSelectedOrder(order);
                                                            setSelectedSplitPerson(row.splitPersonName || null);
                                                            handleEditOrder(order, row.splitPersonName);
                                                            setIsSheetOpen(true);
                                                        }}
                                                    >
                                                        <Edit2 className="w-3 h-3 mr-1" />
                                                        Edit
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-8 px-2"
                                                        onClick={() => handleReprintBill(order.id, {
                                                            order,
                                                            splitPersonName: row.splitPersonName,
                                                            bill: row.bill
                                                        })}
                                                        disabled={reprintingOrderId === order.id}
                                                    >
                                                        {reprintingOrderId === order.id ? (
                                                            <Loader2 className="w-3 h-3 animate-spin" />
                                                        ) : (
                                                            <Printer className="w-3 h-3" />
                                                        )}
                                                    </Button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Desktop Table Layout */}
                        <div className="hidden sm:block overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-blue-50 sticky top-0 z-10 border-b border-blue-200">
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead className="w-[40px] text-center font-semibold text-slate-700">✓</TableHead>
                                        <TableHead className="w-[60px] text-center font-semibold text-slate-700">#</TableHead>
                                        <TableHead
                                            className="w-[100px] font-semibold text-slate-700 cursor-pointer hover:bg-blue-100 transition-colors"
                                            onClick={() => handleSortColumnClick('bill_number')}
                                        >
                                            <div className="flex items-center gap-1">
                                                Bill No.
                                                {sortBy === 'bill_number' ? (
                                                    sortOrder === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />
                                                ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
                                            </div>
                                        </TableHead>
                                        <TableHead className="w-[150px] font-semibold text-slate-700">Order Type</TableHead>
                                        <TableHead className="w-[120px] font-semibold text-slate-700">Customer Name</TableHead>
                                        <TableHead className="w-[80px] font-semibold text-slate-700">Assign To</TableHead>
                                        <TableHead className="min-w-[200px] font-semibold text-slate-700">Items</TableHead>
                                        <TableHead className="w-[100px] text-right font-semibold text-slate-700">My Amount (₹)</TableHead>
                                        <TableHead className="w-[80px] text-right font-semibold text-slate-700">Tax (₹)</TableHead>
                                        <TableHead className="w-[100px] text-right font-semibold text-slate-700">Discount (₹)</TableHead>
                                        <TableHead className="w-[140px] text-right font-semibold text-slate-700">Grand Total [Round Off] (₹)</TableHead>
                                        <TableHead className="w-[120px] font-semibold text-slate-700">Payment</TableHead>
                                        <TableHead className="w-[100px] font-semibold text-slate-700">Status</TableHead>
                                        <TableHead
                                            className="w-[160px] font-semibold text-slate-700 cursor-pointer hover:bg-blue-100 transition-colors"
                                            onClick={() => handleSortColumnClick('created_at')}
                                        >
                                            <div className="flex items-center gap-1">
                                                Created
                                                {sortBy === 'created_at' ? (
                                                    sortOrder === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />
                                                ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
                                            </div>
                                        </TableHead>
                                        <TableHead className="w-[120px] font-semibold text-slate-700">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {loading || sortingOrders ? (
                                        <OrdersTableSkeleton />
                                    ) : displayOrderRows.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={15} className="h-84 text-center">
                                                <OrdersEmptyState
                                                    icon={searchQuery.trim() ? Search : LayoutList}
                                                    title={searchQuery.trim() ? 'No matching orders' : 'No orders found'}
                                                    description={searchQuery.trim()
                                                        ? `No orders matched "${searchQuery.trim()}". Try a different keyword or clear filters.`
                                                        : 'There are no orders for the current view yet.'}
                                                    actionLabel={activeFilterCount > 0 ? 'Clear filters' : undefined}
                                                    onAction={activeFilterCount > 0 ? resetAllFilters : undefined}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        displayOrderRows.map((row, index) => {
                                            const order = row.order;
                                            // Get items list
                                            const itemsList = order.pos_order_items
                                                ? order.pos_order_items.map(item => item.item_name).join(', ')
                                                : 'No items';

                                            // Get payment methods from bill (support part payment)
                                            const bill = row.bill || (order.pos_bills && order.pos_bills.length > 0 ? order.pos_bills[0] : null);
                                            const payments = bill?.pos_payments || [];

                                            // Format payment display - show all payment methods for part payment
                                            let paymentDisplay = 'Pending';
                                            if (payments && payments.length > 0) {
                                                if (payments.length === 1) {
                                                    // Single payment
                                                    const payment = payments[0];
                                                    const method = payment.payment_method || 'Pending';
                                                    paymentDisplay = method === 'CASH' ? 'Cash'
                                                        : method === 'UPI' ? 'Other [UPI]'
                                                            : method === 'CARD' ? 'Card'
                                                                : method === 'WALLET' ? 'Wallet'
                                                                    : method === 'BANK_TRANSFER' ? 'Bank Transfer'
                                                                        : method !== 'Pending' ? `Other [${method}]`
                                                                            : 'Pending';
                                                } else {
                                                    // Part Payment - show all methods with amounts
                                                    const paymentMethods = payments.map((p: any) => {
                                                        const method = p.payment_method || 'Unknown';
                                                        const amount = p.amount || 0;
                                                        const methodLabel = method === 'CASH' ? 'Cash'
                                                            : method === 'CARD' ? 'Card'
                                                                : method === 'UPI' ? 'UPI'
                                                                    : method === 'WALLET' ? 'Wallet'
                                                                        : method;
                                                        return `${methodLabel}: ₹${amount.toFixed(0)}`;
                                                    });
                                                    paymentDisplay = paymentMethods.join(', ');
                                                }
                                            } else if (bill?.payment_mode) {
                                                // Fallback to old payment_mode field
                                                const paymentMethod = bill.payment_mode;
                                                paymentDisplay = paymentMethod === 'CASH' ? 'Cash'
                                                    : paymentMethod === 'UPI' ? 'Other [UPI]'
                                                        : paymentMethod === 'CARD' ? 'Card'
                                                            : paymentMethod && (paymentMethod.includes('G Pay') || paymentMethod.includes('UPI')) ? `Other [${paymentMethod}]`
                                                                : paymentMethod !== 'Pending' ? `Other [${paymentMethod}]`
                                                                    : 'Pending';
                                            }

                                            // Get assigned staff (from bill)
                                            // If billed_by is a UUID, get name from map, otherwise use billed_by as-is
                                            let assignedStaff: string | undefined;
                                            if (bill?.billed_by) {
                                                if (typeof bill.billed_by === 'string' && bill.billed_by.length > 10) {
                                                    // It's a UUID, get name from map
                                                    assignedStaff = staffNamesMap.get(bill.billed_by);
                                                } else {
                                                    // It's already a name
                                                    assignedStaff = bill.billed_by as string;
                                                }
                                            }

                                            // Format order type with table info
                                            const orderTypeDisplay = (bill?.order_type || order.order_type) === 'DINE_IN' && (bill?.table_number || order.restaurant_tables?.table_number)
                                                ? `Dine In (${bill?.table_number || order.restaurant_tables.table_number})`
                                                : (bill?.order_type || order.order_type) === 'DINE_IN'
                                                    ? 'Dine In'
                                                    : (bill?.order_type || order.order_type);

                                            // Determine accurate display status based on order + bill + payment states
                                            const getAccurateStatus = () => {
                                                // 1. Check if order is cancelled
                                                if (order.status === 'CANCELLED') {
                                                    return { label: 'CANCELLED', color: 'bg-red-100 text-red-800 border-red-200' };
                                                }

                                                // 2. Check bill status if bill exists
                                                if (bill) {
                                                    // Bill is settled (payment completed)
                                                    if (bill.bill_status === 'SETTLED') {
                                                        return { label: 'SETTLED', color: 'bg-green-100 text-green-800 border-green-200' };
                                                    }

                                                    // Bill is printed/generated and paid
                                                    if (bill.payment_status === 'PAID') {
                                                        return { label: 'PAID', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
                                                    }

                                                    // Bill exists and is printed but not paid
                                                    if (bill.bill_status === 'PRINTED') {
                                                        return { label: 'BILLED', color: 'bg-blue-100 text-blue-800 border-blue-200' };
                                                    }

                                                    // Bill exists but in pending state
                                                    if (bill.bill_status === 'PENDING') {
                                                        return { label: 'BILLING', color: 'bg-yellow-100 text-yellow-800 border-yellow-200' };
                                                    }
                                                }

                                                // 3. No bill - show order status
                                                switch (order.status) {
                                                    case 'COMPLETED':
                                                        return { label: 'COMPLETED', color: 'bg-green-100 text-green-800 border-green-200' };
                                                    case 'READY':
                                                        return { label: 'READY', color: 'bg-purple-100 text-purple-800 border-purple-200' };
                                                    case 'PREPARING':
                                                        return { label: 'PROCESSING', color: 'bg-orange-100 text-orange-800 border-orange-200' };
                                                    case 'CONFIRMED':
                                                        return { label: 'CONFIRMED', color: 'bg-blue-100 text-blue-800 border-blue-200' };
                                                    case 'PENDING':
                                                    default:
                                                        return { label: 'PENDING', color: 'bg-yellow-100 text-yellow-800 border-yellow-200' };
                                                }
                                            };

                                            const statusInfo = getAccurateStatus();

                                            // Round off value
                                            const roundOff = bill?.round_off || order.round_off || 0;

                                            // Sequence number per visible row
                                            const sequenceNumber = (currentPage - 1) * itemsPerPage + index + 1;

                                            // Bill number
                                            const billNumber = bill?.bill_number || null;
                                            const customerDisplayName = cleanDisplayValue(row.splitPersonName || order.customer_name, '');

                                            return (
                                                <TableRow
                                                    key={row.key}
                                                    className="cursor-pointer hover:bg-blue-50/30 group border-b border-slate-200 transition-colors bg-white"
                                                    onClick={() => handleOrderClick(order, row.splitPersonName)}
                                                >
                                                    {/* Checkbox */}
                                                    <TableCell className="text-center">
                                                        <input
                                                            type="checkbox"
                                                            className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
                                                            onClick={(e) => e.stopPropagation()}
                                                        />
                                                    </TableCell>

                                                    {/* Sequence Number */}
                                                    <TableCell className="text-center font-bold text-slate-700">
                                                        {sequenceNumber}
                                                    </TableCell>

                                                    {/* Bill No. */}
                                                    <TableCell className="font-mono font-semibold text-slate-800">
                                                        {getBillSequenceNumber(billNumber)}
                                                    </TableCell>

                                                    {/* Order Type */}
                                                    <TableCell className="text-sm text-slate-700">
                                                        {orderTypeDisplay}
                                                    </TableCell>

                                                    {/* Customer Name */}
                                                    <TableCell className="text-sm text-slate-700">
                                                        <div className="flex flex-col">
                                                            <span>{customerDisplayName}</span>
                                                            {row.isSplitRow && (
                                                                <span className="text-[10px] text-orange-600 font-medium">Split Bill</span>
                                                            )}
                                                        </div>
                                                    </TableCell>

                                                    {/* Assign To */}
                                                    <TableCell className="text-sm font-medium text-slate-700">
                                                        {assignedStaff || '-'}
                                                    </TableCell>

                                                    {/* Items */}
                                                    <TableCell className="text-xs text-slate-600 max-w-[200px]">
                                                        <div className="truncate" title={itemsList}>
                                                            {itemsList}
                                                        </div>
                                                    </TableCell>

                                                    {/* My Amount */}
                                                    <TableCell className="text-right font-semibold text-slate-800">
                                                        ₹{(bill?.subtotal || order.subtotal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </TableCell>

                                                    {/* Tax */}
                                                    <TableCell className="text-right font-semibold text-slate-800">
                                                        ₹{(bill?.tax_amount || order.tax_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </TableCell>

                                                    {/* Discount */}
                                                    <TableCell className="text-right font-semibold text-slate-800">
                                                        ({(bill?.discount_amount || order.discount_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                                                    </TableCell>

                                                    {/* Grand Total [Round Off] */}
                                                    <TableCell className="text-right font-bold text-slate-900">
                                                        <div className="flex flex-col items-end">
                                                            <span>₹{(bill?.total_amount || order.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                            {roundOff !== 0 && (
                                                                <span className="text-xs text-slate-500">[{roundOff > 0 ? '+' : ''}{roundOff.toFixed(2)}]</span>
                                                            )}
                                                        </div>
                                                    </TableCell>

                                                    {/* Payment */}
                                                    <TableCell className="text-sm text-slate-700">
                                                        <div className="max-w-[200px]" title={paymentDisplay}>
                                                            <span className="truncate block">{paymentDisplay}</span>
                                                            {payments && payments.length > 1 && (
                                                                <span className="text-xs text-blue-600 font-medium">Part Payment ({payments.length})</span>
                                                            )}
                                                        </div>
                                                    </TableCell>

                                                    {/* Status */}
                                                    <TableCell>
                                                        <Badge className={`${statusInfo.color} border rounded-md font-medium text-xs px-2 py-0.5`}>
                                                            {statusInfo.label}
                                                        </Badge>
                                                    </TableCell>

                                                    {/* Created */}
                                                    <TableCell className="text-xs text-slate-600">
                                                        {formatBillCreatedAtTable(order.pos_bills?.[0]?.created_at ?? order.created_at, restaurantId)}
                                                    </TableCell>

                                                    {/* Actions */}
                                                    <TableCell onClick={(e) => e.stopPropagation()}>
                                                        <TooltipProvider>
                                                            <div className="flex gap-1.5 items-center">
                                                                {/* View Only */}
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Button
                                                                            variant="ghost" size="icon" className="h-8 w-8 border border-slate-200 hover:bg-slate-50"
                                                                            onClick={() => handleOrderClick(order, row.splitPersonName)}
                                                                        >
                                                                            <Eye className="w-4 h-4 text-slate-600" />
                                                                        </Button>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>View Only</TooltipContent>
                                                                </Tooltip>

                                                                {/* View KOTs */}
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Button
                                                                            variant="ghost" size="icon" className="h-8 w-8 border border-slate-200 hover:bg-slate-50"
                                                                            onClick={() => {
                                                                                setSelectedOrder(order);
                                                                                setSelectedSplitPerson(row.splitPersonName || null);
                                                                                setShowKOTSheet(true);
                                                                                getKOTs(restaurantId!, { order_id: order.id }).then(res => {
                                                                                    if (res.success) setOrderKOTs(res.data);
                                                                                });
                                                                            }}
                                                                        >
                                                                            <Receipt className="w-4 h-4 text-slate-600" />
                                                                        </Button>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>View KOTs</TooltipContent>
                                                                </Tooltip>

                                                                <Separator orientation="vertical" className="h-6 mx-0.5" />

                                                                {/* Edit Order */}
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Button
                                                                            variant="ghost" size="icon" className="h-8 w-8 border border-blue-100 bg-blue-50/30 text-blue-600 hover:bg-blue-50"
                                                                            onClick={() => {
                                                                                setSelectedOrder(order);
                                                                                setSelectedSplitPerson(row.splitPersonName || null);
                                                                                handleEditOrder(order, row.splitPersonName);
                                                                                setIsSheetOpen(true);
                                                                            }}
                                                                        >
                                                                            <Edit2 className="w-4 h-4" />
                                                                        </Button>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>{order.is_split_bill ? "Edit Split Bill Profile" : "Edit Order"}</TooltipContent>
                                                                </Tooltip>

                                                                {/* Reprint Bill */}
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Button
                                                                            variant="ghost" size="icon"
                                                                            className={`h-8 w-8 border border-emerald-100 bg-emerald-50/30 text-emerald-600 hover:bg-emerald-50 ${reprintingOrderId === order.id ? 'animate-pulse' : ''}`}
                                                                            onClick={() => handleReprintBill(order.id, {
                                                                                order,
                                                                                splitPersonName: row.splitPersonName,
                                                                                bill: row.bill
                                                                            })}
                                                                            disabled={reprintingOrderId === order.id}
                                                                        >
                                                                            {reprintingOrderId === order.id ? (
                                                                                <Loader2 className="w-4 h-4 animate-spin" />
                                                                            ) : (
                                                                                <Printer className="w-4 h-4" />
                                                                            )}
                                                                        </Button>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>Reprint Bill</TooltipContent>
                                                                </Tooltip>

                                                                {/* Change Payment Method - New */}
                                                                <DropdownMenu>
                                                                    <Tooltip>
                                                                        <TooltipTrigger asChild>
                                                                            <DropdownMenuTrigger asChild>
                                                                                <Button variant="ghost" size="icon" className="h-8 w-8 border border-slate-200 hover:bg-slate-50">
                                                                                    <CreditCard className="w-4 h-4 text-slate-600" />
                                                                                </Button>
                                                                            </DropdownMenuTrigger>
                                                                        </TooltipTrigger>
                                                                        <TooltipContent>Update Payment</TooltipContent>
                                                                    </Tooltip>
                                                                    <DropdownMenuContent align="end" className="w-40">
                                                                        <DropdownMenuLabel className="text-[10px] text-slate-500 uppercase">New Method</DropdownMenuLabel>
                                                                        {getEnabledPaymentMethods().map(method => {
                                                                            const bill = row.bill || order.pos_bills?.[0];
                                                                            // Robust normalization for comparison - handles "Other [...]" wrappers and various delimiters
                                                                            const normalize = (s: string) => s.toUpperCase()
                                                                                .replace(/^OTHER\s*\[(.*)\]$/i, '$1')
                                                                                .replace(/^OTHER\s+/i, '')
                                                                                .replace(/[\s_\[\]-]/g, '');

                                                                            const normalizedMethod = normalize(method);
                                                                            const hasPayment = bill?.pos_payments?.some(p => normalize(p.payment_method) === normalizedMethod);
                                                                            const isSelectedMode = bill?.payment_mode && normalize(bill.payment_mode) === normalizedMethod;
                                                                            const existingMethod = hasPayment || isSelectedMode;

                                                                            return (
                                                                                <DropdownMenuItem
                                                                                    key={method}
                                                                                    className={`text-xs font-medium cursor-pointer flex justify-between items-center ${existingMethod ? 'bg-blue-50 text-blue-700' : ''}`}
                                                                                    onClick={() => {
                                                                                        setSelectedOrder(order);
                                                                                        setSelectedSplitPerson(row.splitPersonName || null);
                                                                                        handleUpdatePaymentMethod(order.id, method);
                                                                                    }}
                                                                                >
                                                                                    {method}
                                                                                    {existingMethod && <span className="text-[10px]">✓</span>}
                                                                                </DropdownMenuItem>
                                                                            );
                                                                        })}
                                                                        <DropdownMenuSeparator className="bg-slate-100" />
                                                                        <DropdownMenuItem
                                                                            className="text-xs font-semibold text-blue-600 cursor-pointer hover:bg-blue-50"
                                                                            onClick={() => {
                                                                                setSelectedOrder(order);
                                                                                setSelectedSplitPerson(row.splitPersonName || null);
                                                                                handleUpdatePaymentMethod(order.id, 'PART_PAYMENT');
                                                                            }}
                                                                        >
                                                                            <Plus className="w-3 h-3 mr-1" />
                                                                            Part Payment
                                                                        </DropdownMenuItem>
                                                                    </DropdownMenuContent>
                                                                </DropdownMenu>

                                                                {/* Edit History */}
                                                                <TooltipProvider>
                                                                    <Tooltip>
                                                                        <TooltipTrigger asChild>
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="icon"
                                                                                className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                                                                onClick={() => {
                                                                                    setSelectedOrder(order);
                                                                                    setSelectedSplitPerson(row.splitPersonName || null);
                                                                                    setShowHistoryDialog(true);
                                                                                }}
                                                                            >
                                                                                <History className="h-4 w-4" />
                                                                            </Button>
                                                                        </TooltipTrigger>
                                                                        <TooltipContent>Edit History</TooltipContent>
                                                                    </Tooltip>
                                                                </TooltipProvider>

                                                                {/* Remove Part Payment Flag */}
                                                                {order.imported_part_payment && (
                                                                    <Tooltip>
                                                                        <TooltipTrigger asChild>
                                                                            <Button
                                                                                variant="ghost" size="icon" className="h-8 w-8 border border-orange-200 bg-orange-50/30 text-orange-600 hover:bg-orange-50"
                                                                                onClick={() => { setSelectedOrder(order); setSelectedSplitPerson(row.splitPersonName || null); setShowRemoveFlagDialog(true); }}
                                                                            >
                                                                                <X className="w-4 h-4" />
                                                                            </Button>
                                                                        </TooltipTrigger>
                                                                        <TooltipContent>Remove Part Payment Flag</TooltipContent>
                                                                    </Tooltip>
                                                                )}

                                                                {/* Cancel Order */}
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Button
                                                                            variant="ghost" size="icon" className="h-8 w-8 border border-red-100 bg-red-50/30 text-red-600 hover:bg-red-50"
                                                                            onClick={() => { setSelectedOrder(order); setSelectedSplitPerson(row.splitPersonName || null); setShowCancelDialog(true); }}
                                                                        >
                                                                            <FileX className="w-4 h-4" />
                                                                        </Button>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>Cancel Order</TooltipContent>
                                                                </Tooltip>

                                                            </div>
                                                        </TooltipProvider>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </div>

                        {/* Mobile-Responsive Pagination Controls */}
                        {pagination && pagination.totalPages > 1 && (
                            <div className="px-3 sm:px-4 py-3 sm:py-2 border-t bg-white">
                                {/* Mobile: Stacked layout */}
                                <div className="block sm:hidden space-y-3">
                                    <div className="text-xs text-center text-slate-600">
                                        Page {currentPage} of {pagination.totalPages}
                                        <span className="block text-slate-500 mt-1">
                                            ({pagination.total} orders total)
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-center gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                if (currentPage > 1) {
                                                    setCurrentPage(currentPage - 1);
                                                }
                                            }}
                                            disabled={currentPage === 1 || loading}
                                            className="h-9 px-3"
                                        >
                                            <ChevronLeft className="w-4 h-4 mr-1" />
                                            Prev
                                        </Button>
                                        <div className="px-3 py-2 bg-blue-600 text-white rounded text-sm font-semibold">
                                            {currentPage}
                                        </div>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                if (currentPage < pagination.totalPages) {
                                                    setCurrentPage(currentPage + 1);
                                                }
                                            }}
                                            disabled={currentPage === pagination.totalPages || loading}
                                            className="h-9 px-3"
                                        >
                                            Next
                                            <ChevronRight className="w-4 h-4 ml-1" />
                                        </Button>
                                    </div>
                                </div>

                                {/* Desktop: Horizontal layout */}
                                <div className="hidden sm:flex items-center justify-between">
                                    <div className="text-sm text-slate-600">
                                        Showing{" "}
                                        <span className="font-semibold text-slate-900">
                                            {pagination.total === 0 ? 0 : (currentPage - 1) * pagination.limit + 1}
                                        </span>{" "}
                                        to{" "}
                                        <span className="font-semibold text-slate-900">
                                            {Math.min(currentPage * pagination.limit, pagination.total)}
                                        </span>{" "}
                                        of{" "}
                                        <span className="font-semibold text-slate-900">{pagination.total}</span>{" "}
                                        orders
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                if (currentPage > 1) {
                                                    setCurrentPage(currentPage - 1);
                                                }
                                            }}
                                            disabled={currentPage === 1 || loading}
                                            className="h-8"
                                        >
                                            <ChevronLeft className="w-4 h-4 mr-1" />
                                            Previous
                                        </Button>

                                        <div className="flex items-center gap-1">
                                            {/* Generate page numbers to display */}
                                            {(() => {
                                                const pagesToShow: number[] = [];
                                                const totalPages = pagination.totalPages;
                                                const current = currentPage;

                                                if (totalPages <= 7) {
                                                    // Show all pages if 7 or fewer
                                                    for (let i = 1; i <= totalPages; i++) {
                                                        pagesToShow.push(i);
                                                    }
                                                } else {
                                                    // Always show first page
                                                    pagesToShow.push(1);

                                                    // Determine page range around current page
                                                    let startPage = Math.max(2, current - 1);
                                                    let endPage = Math.min(totalPages - 1, current + 1);

                                                    // Adjust if we're near the start
                                                    if (current <= 3) {
                                                        startPage = 2;
                                                        endPage = Math.min(5, totalPages - 1);
                                                    }

                                                    // Adjust if we're near the end
                                                    if (current >= totalPages - 2) {
                                                        startPage = Math.max(2, totalPages - 4);
                                                        endPage = totalPages - 1;
                                                    }

                                                    // Add ellipsis after page 1 if needed
                                                    if (startPage > 2) {
                                                        pagesToShow.push(-1); // -1 represents ellipsis
                                                    }

                                                    // Add pages in range
                                                    for (let i = startPage; i <= endPage; i++) {
                                                        if (i !== 1 && i !== totalPages) {
                                                            pagesToShow.push(i);
                                                        }
                                                    }

                                                    // Add ellipsis before last page if needed
                                                    if (endPage < totalPages - 1) {
                                                        pagesToShow.push(-1); // -1 represents ellipsis
                                                    }

                                                    // Always show last page (if more than 1 page)
                                                    if (totalPages > 1) {
                                                        pagesToShow.push(totalPages);
                                                    }
                                                }

                                                return pagesToShow.map((pageNum, idx) => {
                                                    if (pageNum === -1) {
                                                        // Render ellipsis
                                                        return (
                                                            <span key={`ellipsis-${idx}`} className="px-2 text-slate-400">
                                                                ...
                                                            </span>
                                                        );
                                                    }

                                                    return (
                                                        <Button
                                                            key={pageNum}
                                                            variant={currentPage === pageNum ? "default" : "outline"}
                                                            size="sm"
                                                            onClick={() => setCurrentPage(pageNum)}
                                                            disabled={loading}
                                                            className={`h-8 w-8 p-0 ${currentPage === pageNum
                                                                ? "bg-blue-600 text-white border-blue-600"
                                                                : ""
                                                                }`}
                                                        >
                                                            {pageNum}
                                                        </Button>
                                                    );
                                                });
                                            })()}
                                        </div>

                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                if (currentPage < pagination.totalPages) {
                                                    setCurrentPage(currentPage + 1);
                                                }
                                            }}
                                            disabled={currentPage === pagination.totalPages || loading}
                                            className="h-8"
                                        >
                                            Next
                                            <ChevronRight className="w-4 h-4 ml-1" />
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </Card>

                    {/* 3. Side Sheet for Order Details */}
                    <Sheet open={isSheetOpen} onOpenChange={(open) => {
                        if (!isEditMode) setIsSheetOpen(open);
                        else {
                            // If editing, ask confirmation or just don't close
                            const confirm = window.confirm("Discard changes?");
                            if (confirm) {
                                setIsEditMode(false);
                                setIsSheetOpen(false);
                            }
                        }
                    }}>
                        <SheetContent className="w-full sm:max-w-[850px] p-0 flex flex-col bg-slate-50 border-l shadow-2xl">
                            {selectedOrder && (
                                <>
                                    <SheetHeader className="p-3 sm:p-6 bg-white border-b">
                                        <div className="flex flex-col gap-3">
                                            {/* Title and Action Row */}
                                            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex-1 min-w-0">
                                                            <SheetTitle className="text-lg sm:text-xl font-bold flex flex-col items-start gap-0.5">
                                                                <span className="truncate">#{selectedOrder.order_number}</span>
                                                                {selectedSplitBill?.bill_number && (
                                                                    <span className="text-base sm:text-lg font-mono font-bold text-slate-700 truncate">Bill No: {selectedSplitBill.bill_number}</span>
                                                                )}
                                                            </SheetTitle>
                                                            <SheetDescription className="flex items-center gap-2 mt-1 text-xs sm:text-sm">
                                                                <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 flex-shrink-0" />
                                                                <span className="truncate">{formatBillCreatedAtSheet(selectedOrder.pos_bills?.[0]?.created_at ?? selectedOrder.created_at, restaurantId)}</span>
                                                            </SheetDescription>
                                                        </div>
                                                        {/* Mobile collapse toggle - only show on mobile */}
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="sm:hidden p-1 h-8 w-8"
                                                            onClick={() => setIsHeaderCollapsed(!isHeaderCollapsed)}
                                                        >
                                                            {isHeaderCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                                                        </Button>
                                                    </div>
                                                </div>

                                                {/* Mobile: Stacked action buttons, Desktop: Horizontal */}
                                                <div className="flex flex-wrap items-center gap-1 sm:gap-2 w-full sm:w-auto">
                                                    {!isEditMode && (
                                                        <>
                                                            <Button
                                                                variant="default"
                                                                size="sm"
                                                                onClick={() => handleEditOrder(selectedOrder, selectedSplitPerson)}
                                                                className="h-8 bg-blue-600 hover:bg-blue-700 text-xs flex-1 sm:flex-none"
                                                            >
                                                                <Edit2 className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                                                <span>Edit</span>
                                                            </Button>

                                                            {/* Change Payment Method */}
                                                            <DropdownMenu>
                                                                <DropdownMenuTrigger asChild>
                                                                    <Button variant="outline" size="sm" className="h-8 border-slate-200 text-xs flex-1 sm:flex-none">
                                                                        <CreditCard className="w-3 h-3 sm:w-4 sm:h-4 mr-1 text-slate-600" />
                                                                        <span className="hidden sm:inline">Change Payment</span>
                                                                        <span className="sm:hidden">Payment</span>
                                                                    </Button>
                                                                </DropdownMenuTrigger>
                                                                <DropdownMenuContent align="end" className="w-40">
                                                                    <DropdownMenuLabel className="text-[10px] text-slate-500 uppercase">New Method</DropdownMenuLabel>
                                                                    {getEnabledPaymentMethods().map(method => {
                                                                        const bill = selectedSplitBill || selectedOrder.pos_bills?.[0];
                                                                        // Robust normalization for comparison - handles "Other [...]" wrappers and various delimiters
                                                                        const normalize = (s: string) => s.toUpperCase()
                                                                            .replace(/^OTHER\s*\[(.*)\]$/i, '$1')
                                                                            .replace(/^OTHER\s+/i, '')
                                                                            .replace(/[\s_\[\]-]/g, '');

                                                                        const normalizedMethod = normalize(method);
                                                                        const hasPayment = bill?.pos_payments?.some(p => normalize(p.payment_method) === normalizedMethod);
                                                                        const isSelectedMode = bill?.payment_mode && normalize(bill.payment_mode) === normalizedMethod;
                                                                        const existingMethod = hasPayment || isSelectedMode;

                                                                        return (
                                                                            <DropdownMenuItem
                                                                                key={method}
                                                                                className={`text-xs font-medium cursor-pointer flex justify-between items-center ${existingMethod ? 'bg-blue-50 text-blue-700' : ''}`}
                                                                                onClick={() => handleUpdatePaymentMethod(selectedOrder.id, method)}
                                                                            >
                                                                                {method}
                                                                                {existingMethod && <span className="text-[10px]">✓</span>}
                                                                            </DropdownMenuItem>
                                                                        );
                                                                    })}
                                                                    <DropdownMenuSeparator className="bg-slate-100" />
                                                                    <DropdownMenuItem
                                                                        className="text-xs font-semibold text-blue-600 cursor-pointer hover:bg-blue-50"
                                                                        onClick={() => handleUpdatePaymentMethod(selectedOrder.id, 'PART_PAYMENT')}
                                                                    >
                                                                        <Plus className="w-3 h-3 mr-1" />
                                                                        Part Payment
                                                                    </DropdownMenuItem>
                                                                </DropdownMenuContent>
                                                            </DropdownMenu>

                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => setShowCancelDialog(true)}
                                                                className="h-8 text-red-600 border-red-100 bg-red-50/30 hover:bg-red-50 hover:text-red-700 text-xs flex-1 sm:flex-none"
                                                            >
                                                                <FileX className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                                                <span>Cancel</span>
                                                            </Button>
                                                        </>
                                                    )}
                                                    {isEditMode && (
                                                        <>
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => setShowKOTSheet(true)}
                                                                className="h-8"
                                                            >
                                                                <FileText className="w-4 h-4 mr-1" />
                                                                View KOT
                                                            </Button>
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => setShowCancelDialog(true)}
                                                                className="h-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                                                            >
                                                                <XCircle className="w-4 h-4 mr-1" />
                                                                Cancel
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Collapsible Customer Details Section */}
                                            <div className={`transition-all duration-300 overflow-hidden ${isHeaderCollapsed ? 'max-h-0 opacity-0' : 'max-h-none opacity-100'
                                                } sm:max-h-none sm:opacity-100`}>
                                                <div className="space-y-4">
                                                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
                                                        <div className="flex items-center gap-2 text-slate-600 min-w-[140px]">
                                                            <User className="w-4 h-4 text-blue-500" />
                                                            <div className="flex flex-col">
                                                                <span className="text-[10px] uppercase text-slate-400 font-bold">Customer Name</span>
                                                                {isEditMode ? (
                                                                    <Input className="h-8 w-40 mt-1" value={editedCustomerName} onChange={e => setEditedCustomerName(e.target.value)} placeholder="Name" />
                                                                ) : (
                                                                    <span className="font-semibold text-slate-900">{viewCustomerName}</span>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-2 text-slate-600 min-w-[140px]">
                                                            <Phone className="w-4 h-4 text-green-500" />
                                                            <div className="flex flex-col">
                                                                <span className="text-[10px] uppercase text-slate-400 font-bold">Phone Number</span>
                                                                {isEditMode ? (
                                                                    <Input className="h-8 w-40 mt-1" value={editedCustomerPhone} onChange={e => setEditedCustomerPhone(e.target.value)} placeholder="Phone" />
                                                                ) : (
                                                                    <span className="font-semibold text-slate-900">{viewCustomerPhone}</span>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-2 text-slate-600 min-w-[140px]">
                                                            <UtensilsCrossed className="w-4 h-4 text-orange-500" />
                                                            <div className="flex flex-col">
                                                                <span className="text-[10px] uppercase text-slate-400 font-bold">Table / Type</span>
                                                                {isEditMode ? (
                                                                    <Select value={editedTableId || "none"} onValueChange={(v) => setEditedTableId(v === "none" ? null : v)}>
                                                                        <SelectTrigger className="h-8 w-40 mt-1"><SelectValue placeholder="Table" /></SelectTrigger>
                                                                        <SelectContent>
                                                                            <SelectItem value="none">Takeaway / Delivery</SelectItem>
                                                                            {allTables.map(t => <SelectItem key={t.id} value={t.id}>Table {t.table_number}</SelectItem>)}
                                                                        </SelectContent>
                                                                    </Select>
                                                                ) : (
                                                                    <span className="font-semibold text-slate-900">{selectedOrder.restaurant_tables ? `Table ${selectedOrder.restaurant_tables.table_number}` : selectedOrder.order_type}</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm pb-2">
                                                        <div className="flex items-center gap-2 text-slate-600 min-w-[140px]">
                                                            <FileText className="w-4 h-4 text-purple-500" />
                                                            <div className="flex flex-col">
                                                                <span className="text-[10px] uppercase text-slate-400 font-bold">Email Address</span>
                                                                {isEditMode ? (
                                                                    <Input className="h-8 w-56 mt-1" value={editedCustomerEmail} onChange={e => setEditedCustomerEmail(e.target.value)} placeholder="Email" />
                                                                ) : (
                                                                    <span className="font-semibold text-slate-900">{viewCustomerEmail}</span>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-2 text-slate-600 min-w-[140px]">
                                                            <Receipt className="w-4 h-4 text-emerald-500" />
                                                            <div className="flex flex-col">
                                                                <span className="text-[10px] uppercase text-slate-400 font-bold">GST Number</span>
                                                                {isEditMode ? (
                                                                    <Input className="h-8 w-56 mt-1" value={editedCustomerGST} onChange={e => setEditedCustomerGST(e.target.value.toUpperCase())} placeholder="GST Number" />
                                                                ) : (
                                                                    <span className="font-semibold text-slate-900 uppercase">{viewCustomerGST}</span>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-2 text-slate-600 min-w-[200px]">
                                                            <MapPin className="w-4 h-4 text-cyan-500" />
                                                            <div className="flex flex-col flex-1">
                                                                <span className="text-[10px] uppercase text-slate-400 font-bold">Address</span>
                                                                {isEditMode ? (
                                                                    <div className="mt-1">
                                                                        <Input className="h-8 w-full" value={editedCustomerAddress} onChange={e => setEditedCustomerAddress(e.target.value)} placeholder="Address" />
                                                                    </div>
                                                                ) : (
                                                                    <span className="font-semibold text-slate-900 truncate" title={viewCustomerAddress === '--' ? '' : viewCustomerAddress}>
                                                                        {viewCustomerAddress}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </SheetHeader>

                                    <ScrollArea className="flex-1 px-3 sm:px-6 py-3 sm:py-4">
                                        {/* {!isEditMode && isSplitOrder && selectedOrder.split_config && selectedOrder.split_config.length > 0 && (
                                            <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 mb-4 space-y-2">
                                                <div className="text-[10px] font-bold uppercase text-orange-700">Select Split Person</div>
                                                <div className="flex flex-wrap gap-2">
                                                    {selectedOrder.split_config.map((person) => {
                                                        const isSelected = selectedSplitPerson === person.customer_name;
                                                        const isPaid = !!person.is_paid;
                                                        const isSettled = !!person.is_settled;

                                                        let stateClasses = "";
                                                        if (isSettled) {
                                                            stateClasses = "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed";
                                                        } else if (isPaid) {
                                                            stateClasses = isSelected
                                                                ? "bg-amber-500 text-white border-amber-600"
                                                                : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100";
                                                        } else {
                                                            stateClasses = isSelected
                                                                ? "bg-green-600 text-white border-green-700"
                                                                : "bg-green-50 text-green-700 border-green-200 hover:bg-green-100";
                                                        }

                                                        return (
                                                            <Button
                                                                key={person.customer_name}
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                disabled={isSettled}
                                                                className={`h-8 text-[11px] border-2 font-semibold ${stateClasses}`}
                                                                onClick={() => setSelectedSplitPerson(person.customer_name)}
                                                            >
                                                                {person.customer_name} ({person.percentage}%)
                                                                {isPaid && <Check className="w-3 h-3 ml-1" />}
                                                            </Button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )} */}

                                        {/* Order Items */}
                                        <div className="bg-white rounded-lg border shadow-sm mb-4 overflow-hidden">
                                            {isEditMode && !editingOrder?.is_split_bill ? (
                                                <>
                                                    {/* Edit Mode Header */}
                                                    <div className="bg-slate-50 px-4 py-2 border-b text-xs font-semibold text-slate-500 uppercase flex items-center gap-3">
                                                        <span className="w-20">Actions</span>
                                                        <span className="flex-1">Item Name</span>
                                                        <span className="w-24">Notes</span>
                                                        <span className="w-24 text-center">Qty</span>
                                                        <span className="w-24 text-right">Unit Price</span>
                                                        <span className="w-24 text-right">Total</span>
                                                    </div>
                                                    <div className="divide-y">
                                                        {editedItems.map((item, idx) => (
                                                            <div key={idx} className="p-3 flex items-center gap-3 text-sm hover:bg-slate-50">
                                                                <div className="w-20 flex items-center gap-1">
                                                                    <Button
                                                                        size="icon"
                                                                        variant="ghost"
                                                                        className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                                                        onClick={() => {
                                                                            if (window.confirm(`Delete ${item.item_name}?`)) {
                                                                                setEditedItems(prev => prev.filter((_, i) => i !== idx));
                                                                            }
                                                                        }}
                                                                        title="Delete item"
                                                                    >
                                                                        <Trash2 className="w-4 h-4" />
                                                                    </Button>
                                                                    <Button
                                                                        size="icon"
                                                                        variant="ghost"
                                                                        className="h-7 w-7 text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                                                        onClick={() => {
                                                                            const note = window.prompt("Edit Notes:", item.notes || "");
                                                                            if (note !== null) {
                                                                                setEditedItems(prev => prev.map((it, i) =>
                                                                                    i === idx ? { ...it, notes: note } : it
                                                                                ));
                                                                            }
                                                                        }}
                                                                        title="Edit item details"
                                                                    >
                                                                        <Edit2 className="w-4 h-4" />
                                                                    </Button>
                                                                </div>

                                                                {/* Item Name */}
                                                                <div className="flex-1">
                                                                    <div className="font-medium text-slate-800">{item.item_name}</div>
                                                                    {item.variant_name && <div className="text-xs text-slate-500">{item.variant_name}</div>}
                                                                </div>

                                                                {/* Notes */}
                                                                <div className="w-24 text-xs text-slate-500 truncate" title={item.notes || '--'}>
                                                                    {item.notes || '--'}
                                                                </div>

                                                                {/* Quantity Controls */}
                                                                <div className="w-24 flex items-center justify-center gap-2">
                                                                    <Button
                                                                        size="icon"
                                                                        variant="outline"
                                                                        className="h-7 w-7 rounded-full text-slate-500 hover:text-blue-600 border-slate-200"
                                                                        onClick={() => {
                                                                            const newQty = Math.max(1, item.quantity - 1);
                                                                            if (newQty !== item.quantity) {
                                                                                setEditedItems(prev => prev.map((it, i) =>
                                                                                    i === idx ? { ...it, quantity: newQty, line_total: newQty * it.unit_price } : it
                                                                                ));
                                                                            }
                                                                        }}
                                                                    >
                                                                        <Minus className="w-3.5 h-3.5" />
                                                                    </Button>

                                                                    <span className="w-6 text-center font-bold text-slate-900">
                                                                        {item.quantity}
                                                                    </span>

                                                                    <Button
                                                                        size="icon"
                                                                        variant="outline"
                                                                        className="h-7 w-7 rounded-full text-slate-500 hover:text-blue-600 border-slate-200"
                                                                        onClick={() => {
                                                                            const newQty = item.quantity + 1;
                                                                            setEditedItems(prev => prev.map((it, i) =>
                                                                                i === idx ? { ...it, quantity: newQty, line_total: newQty * it.unit_price } : it
                                                                            ));
                                                                        }}
                                                                    >
                                                                        <Plus className="w-3.5 h-3.5" />
                                                                    </Button>
                                                                </div>

                                                                {/* Unit Price */}
                                                                <div className="w-24 text-right font-medium text-slate-700">
                                                                    ₹{item.unit_price.toFixed(2)}
                                                                </div>

                                                                {/* Total */}
                                                                <div className="w-24 text-right font-bold text-slate-900">
                                                                    ₹{item.line_total.toFixed(2)}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                    {/* Add Item Button */}
                                                    <div className="p-3 border-t border-dashed">
                                                        <Button
                                                            variant="outline"
                                                            className="w-full border-dashed border-green-300 text-green-600 hover:bg-green-50 hover:border-green-400"
                                                            onClick={handleOpenAddItemSheet}
                                                        >
                                                            <Plus className="w-4 h-4 mr-2" />
                                                            Add Item
                                                        </Button>
                                                    </div>
                                                </>
                                            ) : (
                                                <>
                                                    {/* View Mode Header */}
                                                    <div className="bg-slate-50 px-3 py-2 border-b text-xs font-semibold text-slate-500 uppercase flex gap-3">
                                                        <span className="flex-1">Item</span>
                                                        <span className="w-16 text-center">Qty</span>
                                                        <span className="w-20 text-right">Unit Price</span>
                                                        <span className="w-20 text-right">Total</span>
                                                    </div>
                                                    <div className="divide-y text-left">
                                                        {(selectedOrder.pos_order_items || []).map((item, idx) => {
                                                            // Calculate split quantity if this is a split order
                                                            let displayQuantity = item.quantity;
                                                            let displayTotal = item.line_total;

                                                            if (selectedOrder.is_split_bill && selectedSplitConfig) {
                                                                const splitRatio = selectedSplitConfig.percentage / 100;
                                                                displayQuantity = Number((item.quantity * splitRatio).toFixed(2));
                                                                displayTotal = Number((item.line_total * splitRatio).toFixed(2));
                                                            }

                                                            return (
                                                                <div key={idx} className="p-3 flex items-start gap-3 text-sm">
                                                                    <div className="flex-1 text-left">
                                                                        <div className="font-medium">{item.item_name}</div>
                                                                        {item.variant_name && <div className="text-xs text-slate-500">{item.variant_name}</div>}
                                                                        {item.notes && <div className="text-xs text-slate-500 mt-1">Note: {item.notes}</div>}
                                                                    </div>
                                                                    <div className="w-16 text-center">
                                                                        <span className="inline-block w-10 text-center font-medium">{displayQuantity}</span>
                                                                    </div>
                                                                    <div className="w-20 text-right text-slate-600">{item.unit_price.toFixed(2)}</div>
                                                                    <div className="w-20 text-right font-medium">{displayTotal.toFixed(2)}</div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </>
                                            )}
                                        </div>

                                        {/* Totals Section */}
                                        <div className="bg-white rounded-lg border shadow-sm mb-4 overflow-hidden">
                                            <div className="bg-slate-50 px-4 py-2 border-b text-xs font-semibold text-slate-500 uppercase">
                                                {isEditMode ? 'Order Summary' : 'Bill Summary'}
                                            </div>
                                            <div className="divide-y divide-slate-100">
                                                {/* Subtotal */}
                                                <div className="p-3 flex justify-between items-center text-sm font-medium">
                                                    <span className="text-slate-600">Subtotal</span>
                                                    <span className="text-slate-900">₹{(isEditMode ? computedEditSubtotal : ((selectedSplitBill as any)?.subtotal ?? selectedOrder.subtotal)).toFixed(2)}</span>
                                                </div>
                                                {/* CGST / SGST Breakdown */}
                                                {(() => {
                                                    const taxAmt = isEditMode ? computedEditTaxAmount : ((selectedSplitBill as any)?.tax_amount ?? selectedOrder.tax_amount);
                                                    const halfTax = taxAmt / 2;
                                                    return (
                                                        <>
                                                            <div className="p-3 flex justify-between items-center text-sm">
                                                                <span className="text-slate-600 uppercase font-medium">CGST (2.5%)</span>
                                                                <span className="font-medium text-slate-900">₹{halfTax.toFixed(2)}</span>
                                                            </div>
                                                            <div className="p-3 flex justify-between items-center text-sm">
                                                                <span className="text-slate-600 uppercase font-medium">SGST (2.5%)</span>
                                                                <span className="font-medium text-slate-900">₹{halfTax.toFixed(2)}</span>
                                                            </div>
                                                            {(isEditMode || ((selectedSplitBill as any)?.discount_amount ?? selectedOrder.discount_amount ?? 0) > 0) && (
                                                                <div className={`p-3 flex justify-between items-center text-sm ${isEditMode ? 'bg-blue-50/50' : ''}`}>
                                                                    <span className={`${isEditMode ? 'text-blue-700 font-semibold' : 'text-slate-600 font-medium'} uppercase`}>Discount Amount</span>
                                                                    {isEditMode ? (
                                                                        <Input
                                                                            type="number"
                                                                            className="h-8 w-24 text-right font-bold"
                                                                            value={editedDiscountAmount}
                                                                            onChange={e => setEditedDiscountAmount(parseFloat(e.target.value) || 0)}
                                                                        />
                                                                    ) : (
                                                                        <span className="font-medium text-red-600">-₹{((selectedSplitBill as any)?.discount_amount ?? selectedOrder.discount_amount ?? 0).toFixed(2)}</span>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </>
                                                    );
                                                })()}

                                                {/* Delivery / Container / Service Charges */}
                                                <div className="p-3 flex justify-between items-center text-sm">
                                                    <span className="text-slate-600 font-medium">Delivery Charge</span>
                                                    {isEditMode ? (
                                                        <Input
                                                            type="number"
                                                            className="h-8 w-24 text-right"
                                                            defaultValue="0.00"
                                                            onChange={(e) => {
                                                                // Logic to handle delivery charge if state exists, for now just UI
                                                            }}
                                                        />
                                                    ) : (
                                                        <span className="font-medium text-slate-900">0.00</span>
                                                    )}
                                                </div>
                                                <div className="p-3 flex justify-between items-center text-sm">
                                                    <span className="text-slate-600 font-medium">Container Charge</span>
                                                    {isEditMode ? (
                                                        <Input
                                                            type="number"
                                                            className="h-8 w-24 text-right"
                                                            defaultValue="0.00"
                                                            onChange={(e) => {
                                                                // Logic to handle container charge if state exists
                                                            }}
                                                        />
                                                    ) : (
                                                        <span className="font-medium text-slate-900">0.00</span>
                                                    )}
                                                </div>
                                                <div className="p-3 flex justify-between items-center text-sm">
                                                    <span className="text-slate-600 font-medium">Service Charge</span>
                                                    {isEditMode ? (
                                                        <Input
                                                            type="number"
                                                            className="h-8 w-24 text-right"
                                                            value={editedServiceCharge}
                                                            onChange={(e) => setEditedServiceCharge(parseFloat(e.target.value) || 0)}
                                                        />
                                                    ) : (
                                                        <span className="font-medium text-slate-900">{((selectedSplitBill as any)?.service_charge ?? selectedOrder.service_charge ?? 0).toFixed(2)}</span>
                                                    )}
                                                </div>

                                                {/* Round Off */}
                                                {(() => {
                                                    const roundOff = isEditMode ? computedEditRoundOff : ((selectedSplitBill as any)?.round_off ?? selectedOrder.round_off ?? 0);
                                                    return (
                                                        <div className="p-3 flex justify-between items-center text-sm">
                                                            <span className="text-slate-600 font-medium">Round Off</span>
                                                            <span className={`font-medium ${roundOff > 0 ? 'text-green-600' : roundOff < 0 ? 'text-red-600' : 'text-slate-900'}`}>{roundOff.toFixed(2)}</span>
                                                        </div>
                                                    );
                                                })()}

                                                {/* Grand Total */}
                                                <div className="p-4 flex justify-between items-center bg-slate-50/50">
                                                    <span className="text-base font-bold text-slate-900 uppercase">Grand Total</span>
                                                    <span className="text-xl font-black text-slate-900">
                                                        ₹{isEditMode
                                                            ? computedEditGrandTotal.toFixed(2)
                                                            : ((selectedSplitBill as any)?.total_amount ?? selectedOrder.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Payment Information Section */}
                                        {!isEditMode && selectedOrder.pos_bills && selectedOrder.pos_bills.length > 0 && (() => {
                                            const bill = selectedSplitBill || selectedOrder.pos_bills[0];
                                            if (!bill) return null;
                                            const payments = (bill.pos_payments || []).filter((p: any) => p.payment_method !== 'DISCOUNT');

                                            if (payments.length > 0) {
                                                return (
                                                    <div className="bg-white rounded-lg border shadow-sm mb-4 overflow-hidden">
                                                        <div className="bg-slate-50 px-4 py-2 border-b text-xs font-semibold text-slate-500 uppercase">
                                                            Payment Information {selectedOrder.is_split_bill && selectedSplitPerson ? `- ${selectedSplitPerson}` : ""}
                                                        </div>
                                                        <div className="p-4 space-y-2">
                                                            {payments.length === 1 ? (
                                                                <div className="flex justify-between items-center text-sm">
                                                                    <span className="text-slate-600">Payment Method:</span>
                                                                    <span className="font-semibold">
                                                                        {payments[0].payment_method === 'CASH' ? 'Cash' :
                                                                            payments[0].payment_method === 'CARD' ? 'Card' :
                                                                                payments[0].payment_method === 'UPI' ? 'UPI' :
                                                                                    payments[0].payment_method}
                                                                    </span>
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    <div className="text-xs font-semibold text-slate-600 mb-2">Part Payment ({payments.length} methods)</div>
                                                                    {payments.map((payment: any, idx: number) => (
                                                                        <div key={idx} className="flex justify-between items-center text-sm py-1 border-b border-slate-100 last:border-0">
                                                                            <span className="text-slate-600">
                                                                                {payment.payment_method === 'CASH' ? 'Cash' :
                                                                                    payment.payment_method === 'CARD' ? 'Card' :
                                                                                        payment.payment_method === 'UPI' ? 'UPI' :
                                                                                            payment.payment_method === 'WALLET' ? 'Wallet' :
                                                                                                payment.payment_method}
                                                                            </span>
                                                                            <span className="font-semibold text-slate-900">₹{payment.amount?.toFixed(2) || '0.00'}</span>
                                                                        </div>
                                                                    ))}
                                                                </>
                                                            )}
                                                            <div className="flex justify-between items-center text-sm pt-2 border-t border-slate-200 mt-2">
                                                                <span className="text-slate-600 font-semibold">Total Paid:</span>
                                                                <span className="font-bold text-green-600">
                                                                    ₹{payments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0).toFixed(2)}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        })()}

                                        {/* KOT History Section (Collapsible) */}
                                        {orderKOTs.length > 0 && !isEditMode && (
                                            <div className="space-y-2">
                                                <h4 className="text-xs font-semibold text-slate-500 uppercase">KOT History</h4>
                                                {(() => {
                                                    const availableQuantities = new Map<string, number>();
                                                    selectedOrder?.pos_order_items?.forEach(oi => {
                                                        if (oi.is_cancelled) return;
                                                        const key = `${oi.item_name}-${oi.variant_name || ''}`;
                                                        availableQuantities.set(key, (availableQuantities.get(key) || 0) + oi.quantity);
                                                    });

                                                    return orderKOTs.map(kot => {
                                                        const rawItems = Array.isArray(kot.items) ? kot.items : [];
                                                        const filteredItems = rawItems.reduce((acc: any[], ki: any) => {
                                                            const key = `${ki.item_name}-${ki.variant_name || ''}`;
                                                            const available = availableQuantities.get(key) || 0;
                                                            if (available <= 0) return acc;

                                                            const displayQty = Math.min(ki.quantity || 1, available);
                                                            availableQuantities.set(key, available - displayQty);

                                                            acc.push({ ...ki, displayQuantity: displayQty });
                                                            return acc;
                                                        }, []);

                                                        if (filteredItems.length === 0) return null;
                                                        return (
                                                            <div key={kot.id} className="bg-white border rounded p-3 text-sm">
                                                                <div className="flex justify-between items-center cursor-pointer" onClick={() => {
                                                                    const newSet = new Set(expandedKOTs);
                                                                    newSet.has(kot.id) ? newSet.delete(kot.id) : newSet.add(kot.id);
                                                                    setExpandedKOTs(newSet);
                                                                }}>
                                                                    <div className="flex items-center gap-2">
                                                                        <Badge variant="outline">{kot.kot_number}</Badge>
                                                                        <span className="text-xs text-slate-500">{formatBillCreatedAtKotShort(kot.created_at, restaurantId)}</span>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        <Badge className={getKOTStatusColor(kot.status)}>{kot.status}</Badge>
                                                                        {expandedKOTs.has(kot.id) ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                                                    </div>
                                                                </div>
                                                                {expandedKOTs.has(kot.id) && (
                                                                    <div className="mt-3 pt-3 border-t space-y-1">
                                                                        {filteredItems.map((ki: any, i: number) => (
                                                                            <div key={i} className="flex justify-between text-xs">
                                                                                <span className="text-slate-700">{ki.item_name} {ki.variant_name && `(${ki.variant_name})`}</span>
                                                                                <span className="font-mono">x{ki.displayQuantity}</span>
                                                                            </div>
                                                                        ))}
                                                                        <Button variant="outline" size="sm" className="w-full mt-2 h-7 text-xs" onClick={() => reprintKOT(kot.id)}>
                                                                            <Printer className="w-3 h-3 mr-2" /> Reprint KOT
                                                                        </Button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    });
                                                })()}
                                            </div>
                                        )}
                                    </ScrollArea>

                                    <SheetFooter className="p-3 sm:p-4 bg-white border-t">
                                        {isEditMode ? (
                                            <div className="flex w-full gap-3">
                                                <Button variant="outline" className="flex-1 border-slate-300 text-slate-700" onClick={() => setIsEditMode(false)}>Don't Save</Button>
                                                <Button className="flex-1 bg-[#b91c1c] hover:bg-[#991b1b] text-white" onClick={handleSaveOrder} disabled={savingOrder}>
                                                    {savingOrder && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Save Changes
                                                </Button>
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 w-full gap-2 sm:gap-3">
                                                <Button
                                                    variant="outline"
                                                    onClick={() => selectedOrder && handleViewBillPDF(selectedOrder.id, {
                                                        order: selectedOrder,
                                                        splitPersonName: selectedSplitPerson,
                                                        bill: selectedSplitBill
                                                    })}
                                                    disabled={!selectedOrder || viewingBillOrderId === selectedOrder.id}
                                                    className="h-10 sm:h-auto text-xs sm:text-sm"
                                                >
                                                    {viewingBillOrderId === selectedOrder?.id ? (
                                                        <Loader2 className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                                    ) : (
                                                        <FileText className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                                    )}
                                                    <span className="hidden sm:inline">View Bill</span>
                                                    <span className="sm:hidden">View</span>
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 h-10 sm:h-auto text-xs sm:text-sm"
                                                    onClick={() => handleReprintBill(selectedOrder.id, {
                                                        order: selectedOrder,
                                                        splitPersonName: selectedSplitPerson,
                                                        bill: selectedSplitBill
                                                    })}
                                                    disabled={reprintingOrderId === selectedOrder.id}
                                                >
                                                    {reprintingOrderId === selectedOrder.id ? (
                                                        <Loader2 className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                                    ) : (
                                                        <Printer className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                                    )}
                                                    <span className="hidden sm:inline">Reprint</span>
                                                    <span className="sm:hidden">Print</span>
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    className="border-blue-200 text-blue-700 hover:bg-blue-50 h-10 sm:h-auto text-xs sm:text-sm col-span-2 sm:col-span-1"
                                                    onClick={() => selectedOrder && handleDownloadBillPDF(selectedOrder, {
                                                        splitPersonName: selectedSplitPerson,
                                                        bill: selectedSplitBill
                                                    })}
                                                    disabled={!selectedOrder || downloadingBillOrderId === selectedOrder.id}
                                                >
                                                    {downloadingBillOrderId === selectedOrder?.id ? (
                                                        <Loader2 className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                                    ) : (
                                                        <Upload className="w-3 h-3 sm:w-4 sm:h-4 mr-1 rotate-180" />
                                                    )}
                                                    <span className="hidden sm:inline">Download</span>
                                                    <span className="sm:hidden">Download</span>
                                                </Button>
                                                {!hasSavedBillsForSplitOrder && (
                                                    <Button
                                                        variant="outline"
                                                        className="border-orange-200 text-orange-700 hover:bg-orange-50 h-10 sm:h-auto text-xs sm:text-sm"
                                                        onClick={() => openSplitBillUI(2)}
                                                        disabled={shouldDisableSplitActions(selectedOrder)}
                                                    >
                                                        <Scissors className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                                        <span className="hidden sm:inline">Split Bill</span>
                                                        <span className="sm:hidden">Split</span>
                                                    </Button>
                                                )}
                                                {hasSavedBillsForSplitOrder && (
                                                    <Button
                                                        variant="outline"
                                                        className="border-orange-200 text-orange-700 hover:bg-orange-50 h-10 sm:h-auto text-xs sm:text-sm"
                                                        onClick={handlePrintSplitBill}
                                                        disabled={!selectedSplitPerson || printingSplitBill || shouldDisableSplitActions(selectedOrder)}
                                                    >
                                                        {printingSplitBill ? <Loader2 className="w-3 h-3 sm:w-4 sm:h-4 mr-1 animate-spin" /> : <Printer className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />}
                                                        <span className="hidden sm:inline">Print Split Bill</span>
                                                        <span className="sm:hidden">Split Print</span>
                                                    </Button>
                                                )}
                                                {hasSavedBillsForSplitOrder && selectedSplitPerson && !selectedSplitConfig?.is_paid && !selectedSplitConfig?.is_settled && (
                                                    <Button
                                                        variant="outline"
                                                        className="border-green-200 text-green-700 hover:bg-green-50 h-10 sm:h-auto text-xs sm:text-sm"
                                                        onClick={handleMarkSplitPersonPaid}
                                                        disabled={markingSplitPaid || shouldDisableSplitActions(selectedOrder)}
                                                    >
                                                        {markingSplitPaid ? <Loader2 className="w-3 h-3 sm:w-4 sm:h-4 mr-1 animate-spin" /> : <Check className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />}
                                                        <span className="hidden sm:inline">Mark as Paid</span>
                                                        <span className="sm:hidden">Mark Paid</span>
                                                    </Button>
                                                )}
                                                {hasSavedBillsForSplitOrder && selectedSplitPerson && selectedSplitConfig?.is_paid && (
                                                    <Button
                                                        variant="outline"
                                                        className="border-red-200 text-red-700 hover:bg-red-50 h-10 sm:h-auto text-xs sm:text-sm"
                                                        onClick={handleMarkSplitPersonUnpaid}
                                                        disabled={markingUnpaid || shouldDisableSplitActions(selectedOrder)}
                                                    >
                                                        {markingUnpaid ? <Loader2 className="w-3 h-3 sm:w-4 sm:h-4 mr-1 animate-spin" /> : <RefreshCw className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />}
                                                        <span className="hidden sm:inline">Mark Unpaid</span>
                                                        <span className="sm:hidden">Unpaid</span>
                                                    </Button>
                                                )}
                                                {selectedOrder.status !== 'COMPLETED' && selectedOrder.status !== 'CANCELLED' ? (
                                                    <Button
                                                        className="bg-green-600 hover:bg-green-700 col-span-2 sm:col-span-1 h-12 sm:h-auto text-sm font-bold"
                                                        onClick={() => {
                                                            setPaidAmount(effectiveTotal);
                                                            setPaymentSplits([]);
                                                            setShowPaymentSplit(false);
                                                            setShowSettleDialog(true);
                                                        }}
                                                        disabled={selectedOrder.is_split_bill && !selectedSplitPerson}
                                                    >
                                                        <CreditCard className="w-4 h-4 mr-2" /> SETTLE ORDER
                                                    </Button>
                                                ) : (
                                                    <Button disabled variant="secondary" className="col-span-2 sm:col-span-1 h-10 sm:h-auto text-xs sm:text-sm">Order Closed</Button>
                                                )}
                                            </div>
                                        )}
                                    </SheetFooter>
                                </>
                            )}
                        </SheetContent>
                    </Sheet>

                    {/* Settle Sheet with Part Payment Support */}
                    <Sheet open={showSettleDialog} onOpenChange={(open) => {
                        if (!open) {
                            setPaymentSplits([]);
                            setShowPaymentSplit(false);
                            setIsUpdatingPayment(false);
                        }
                        setShowSettleDialog(open);
                    }}>
                        <SheetContent className="w-full sm:max-w-[500px] p-0 flex flex-col bg-slate-50 border-l shadow-2xl">
                            <SheetHeader className="p-4 sm:p-6 bg-white border-b sticky top-0 z-10 shadow-sm">
                                <SheetTitle className="text-lg sm:text-xl font-bold">{isUpdatingPayment ? "Update Payment Method" : "Settle Payment"}</SheetTitle>
                                <SheetDescription className="text-sm sm:text-base text-slate-500">Total Amount: <span className="font-bold text-black border-b-2 border-slate-900">₹{effectiveTotal.toFixed(2)}</span></SheetDescription>
                            </SheetHeader>

                            <ScrollArea className="flex-1 px-4 sm:px-6">
                                <div className="py-4 sm:py-6 space-y-4 sm:space-y-6">
                                    {/* Part Payment Toggle */}
                                    <div className="flex items-center justify-between bg-white p-3 rounded-lg border shadow-sm">
                                        <Label className="text-sm font-semibold text-slate-700">Payment Strategy</Label>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="partPaymentToggle" className="text-xs text-slate-500 cursor-pointer">
                                                Part Payment
                                            </Label>
                                            <Switch
                                                id="partPaymentToggle"
                                                checked={showPaymentSplit}
                                                onCheckedChange={(checked) => {
                                                    setShowPaymentSplit(checked);
                                                    if (!checked) {
                                                        setPaymentSplits([]);
                                                    } else if (paymentSplits.length === 0) {
                                                        if (paymentMode !== 'CASH') {
                                                            handlePartPaymentAutoSplit(paymentMode);
                                                        } else {
                                                            addPaymentSplit(paymentMode);
                                                        }
                                                    }
                                                }}
                                            />
                                        </div>
                                    </div>

                                    {/* Quick Payment Selectors - Mobile Responsive Grid */}
                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                                        {getEnabledPaymentMethods().map(key => {
                                            const config = getPaymentConfig(key);
                                            const isActive = showPaymentSplit
                                                ? paymentSplits.some(s => s.method === config.id)
                                                : paymentMode === config.id;
                                            const colorClasses = getPaymentColorClasses(config.color, isActive);

                                            return (
                                                <Button
                                                    key={config.id}
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => {
                                                        if (showPaymentSplit) {
                                                            handlePartPaymentAutoSplit(config.id);
                                                        } else {
                                                            setPaymentMode(config.id);
                                                        }
                                                    }}
                                                    className={`col-span-1 h-12 sm:h-10 gap-1 sm:gap-2 border-2 text-xs font-bold transition-all shadow-sm flex flex-col sm:flex-row items-center ${isActive ? colorClasses.active : colorClasses.inactive}`}
                                                >
                                                    <span className="text-sm sm:text-base">{config.icon}</span>
                                                    <span className="text-xs sm:text-sm leading-tight">{config.label}</span>
                                                </Button>
                                            );
                                        })}
                                    </div>

                                    {/* Single Payment Mode */}
                                    {!showPaymentSplit && (
                                        <div className="space-y-4">
                                            <div className="grid gap-2">
                                                <Label className="text-sm font-medium text-slate-600">Primary Payment Method</Label>
                                                <Select value={paymentMode} onValueChange={setPaymentMode}>
                                                    <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="CASH">💵 Cash</SelectItem>
                                                        <SelectItem value="UPI">📱 UPI</SelectItem>
                                                        <SelectItem value="CARD">💳 Card</SelectItem>
                                                        <SelectItem value="WALLET">💰 Wallet</SelectItem>
                                                        <SelectItem value="BANK_TRANSFER">🏦 Bank Transfer</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="grid gap-2">
                                                <Label className="text-sm font-medium text-slate-600">Received Amount</Label>
                                                <div className="relative">
                                                    <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                                    <Input
                                                        type="number"
                                                        value={paidAmount || ''}
                                                        onChange={e => setPaidAmount(parseFloat(e.target.value) || 0)}
                                                        className="pl-9 bg-white text-lg font-semibold"
                                                        placeholder="0.00"
                                                    />
                                                </div>
                                            </div>
                                            {paidAmount > effectiveTotal && (
                                                <div className="p-4 bg-green-50 border border-green-100 text-green-700 rounded-xl flex justify-between items-center">
                                                    <span className="text-sm font-medium">Change to return:</span>
                                                    <span className="text-xl font-bold">₹{(paidAmount - effectiveTotal).toFixed(2)}</span>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Part Payment Mode */}
                                    {showPaymentSplit && (
                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-sm font-medium text-slate-600">Payment Splits</Label>
                                                <Badge variant="outline" className="bg-white">{paymentSplits.length} Methods</Badge>
                                            </div>
                                            <div className="space-y-3">
                                                {paymentSplits.map((split, index) => (
                                                    <div key={split.id} className="bg-white border border-slate-200 shadow-sm rounded-xl p-4 space-y-4">
                                                        <div className="flex items-center justify-between">
                                                            <Select
                                                                value={split.method}
                                                                onValueChange={(value) => {
                                                                    if (showPaymentSplit && value !== 'CASH') {
                                                                        handlePartPaymentAutoSplit(value);
                                                                    } else {
                                                                        updatePaymentSplit(split.id, {
                                                                            method: value,
                                                                            customerPaid: value === 'CASH' ? split.customerPaid || 0 : undefined
                                                                        });
                                                                    }
                                                                }}
                                                            >
                                                                <SelectTrigger className="h-9 w-40 bg-slate-50 border-none shadow-none font-medium">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    <SelectItem value="CASH">💵 Cash</SelectItem>
                                                                    <SelectItem value="UPI">📱 UPI</SelectItem>
                                                                    <SelectItem value="CARD">💳 Card</SelectItem>
                                                                    <SelectItem value="WALLET">💰 Wallet</SelectItem>
                                                                    <SelectItem value="BANK_TRANSFER">🏦 Bank Transfer</SelectItem>
                                                                </SelectContent>
                                                            </Select>
                                                            <div className="flex items-center gap-1">
                                                                {index === paymentSplits.length - 1 && (
                                                                    <Button
                                                                        size="sm"
                                                                        variant="ghost"
                                                                        className="h-8 px-2 text-blue-600 hover:bg-blue-50"
                                                                        onClick={() => autoFillRemaining(split.id)}
                                                                        title="Fill remaining amount"
                                                                    >
                                                                        Auto-fill
                                                                    </Button>
                                                                )}
                                                                {paymentSplits.length > 1 && (
                                                                    <Button
                                                                        size="sm"
                                                                        variant="ghost"
                                                                        className="h-8 w-8 p-0 text-red-400 hover:text-red-700 hover:bg-red-50"
                                                                        onClick={() => removePaymentSplit(split.id)}
                                                                    >
                                                                        <Trash2 className="w-4 h-4" />
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div className="space-y-1.5">
                                                                <Label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Split Amount</Label>
                                                                <Input
                                                                    type="number"
                                                                    value={split.amount || ''}
                                                                    onChange={(e) => {
                                                                        const value = parseFloat(e.target.value) || 0;
                                                                        updatePaymentSplit(split.id, { amount: value });
                                                                    }}
                                                                    className="h-9 bg-slate-50 border-none shadow-none font-semibold"
                                                                    min="0"
                                                                    step="0.01"
                                                                />
                                                            </div>
                                                            {split.method === 'CASH' && (
                                                                <div className="space-y-1.5 border-l pl-4">
                                                                    <Label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Cash Given</Label>
                                                                    <Input
                                                                        type="number"
                                                                        value={split.customerPaid || ''}
                                                                        onChange={(e) => {
                                                                            const value = parseFloat(e.target.value) || 0;
                                                                            updatePaymentSplit(split.id, { customerPaid: value });
                                                                        }}
                                                                        className="h-9 bg-slate-50 border-none shadow-none font-semibold text-green-600"
                                                                        min="0"
                                                                        step="0.01"
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="w-full border-dashed bg-blue-50/50 hover:bg-blue-50 border-blue-200 text-blue-600 h-10"
                                                    onClick={() => addPaymentSplit('CASH')}
                                                >
                                                    <Plus className="w-4 h-4 mr-2" />
                                                    Add Another Method
                                                </Button>
                                            </div>

                                            {/* Payment Summary */}
                                            <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-4 shadow-xl">
                                                <div className="space-y-2">
                                                    <div className="flex justify-between text-xs text-slate-400">
                                                        <span>Aggregated Payment</span>
                                                        <span>Bill Total</span>
                                                    </div>
                                                    <div className="flex justify-between items-end">
                                                        <span className="text-2xl font-bold text-blue-400">₹{calculateTotalPaidFromSplits().toFixed(2)}</span>
                                                        <span className="text-lg font-medium text-slate-300">/ ₹{effectiveTotal.toFixed(2)}</span>
                                                    </div>
                                                </div>

                                                <Separator className="bg-slate-700" />

                                                {calculateRemainingAmount() > 0 && (
                                                    <div className="flex justify-between items-center">
                                                        <span className="text-sm text-slate-400">Pending Amount</span>
                                                        <span className="text-lg font-bold text-orange-400">₹{calculateRemainingAmount().toFixed(2)}</span>
                                                    </div>
                                                )}

                                                {(() => {
                                                    const cashSplit = paymentSplits.find(s => s.method === 'CASH');
                                                    const change = cashSplit && cashSplit.customerPaid ? Math.max(0, cashSplit.customerPaid - cashSplit.amount) : 0;
                                                    return change > 0 && (
                                                        <div className="flex justify-between items-center border-t border-slate-700 pt-3">
                                                            <span className="text-sm text-slate-400">Cash Return</span>
                                                            <span className="text-xl font-bold text-green-400">₹{change.toFixed(2)}</span>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </ScrollArea>

                            <SheetFooter className="p-4 sm:p-6 bg-white border-t sticky bottom-0 z-10 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                                <div className="flex flex-col sm:flex-row gap-3 w-full">
                                    <Button variant="outline" className="flex-1 h-11 sm:h-11 order-2 sm:order-1" onClick={() => {
                                        setShowSettleDialog(false);
                                        setPaymentSplits([]);
                                        setShowPaymentSplit(false);
                                        setIsUpdatingPayment(false);
                                    }}>Discard</Button>
                                    <Button
                                        onClick={handleSettlePayment}
                                        disabled={
                                            settling ||
                                            (showPaymentSplit && (paymentSplits.length === 0 || calculateTotalPaidFromSplits() === 0)) ||
                                            (!showPaymentSplit && !paidAmount)
                                        }
                                        className={`flex-[2] h-12 sm:h-11 font-bold text-sm sm:text-base order-1 sm:order-2 ${isUpdatingPayment ? "bg-blue-600 hover:bg-blue-700" : "bg-green-600 hover:bg-green-700 shadow-lg shadow-green-100"}`}
                                    >
                                        {settling ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                                        <span className="hidden sm:inline">
                                            {isUpdatingPayment
                                                ? `Update (₹${(showPaymentSplit ? calculateTotalPaidFromSplits() : (paidAmount || effectiveTotal || 0)).toFixed(0)})`
                                                : (showPaymentSplit ? `Complete Settlement (₹${calculateTotalPaidFromSplits().toFixed(0)})` : "Confirm & Settle")}
                                        </span>
                                        <span className="sm:hidden">
                                            {isUpdatingPayment ? "Update" : "Settle"} ₹{(showPaymentSplit ? calculateTotalPaidFromSplits() : (paidAmount || effectiveTotal || 0)).toFixed(0)}
                                        </span>
                                    </Button>
                                </div>
                            </SheetFooter>
                        </SheetContent>
                    </Sheet>

                    {/* Split Bill Sheet - Mobile Responsive */}
                    <Sheet open={showSplitBillSheet} onOpenChange={setShowSplitBillSheet}>
                        <SheetContent side="right" className="w-full sm:w-[400px] lg:w-[540px] flex flex-col h-full bg-slate-50">
                            <SheetHeader className="p-4 sm:pb-4 border-b">
                                <SheetTitle className="flex items-center gap-2 text-lg sm:text-xl font-bold">
                                    <Scissors className="w-4 h-4 sm:w-5 sm:h-5 text-orange-500" />
                                    Split Bill
                                </SheetTitle>
                                <SheetDescription className="text-sm">
                                    Divide order #{selectedOrder?.order_number} into multiple bills.
                                </SheetDescription>
                            </SheetHeader>

                            <div className="flex-1 overflow-y-auto py-4 sm:py-6 space-y-4 sm:space-y-6 px-1">
                                <div className="space-y-3 px-3 sm:px-1">
                                    <Label className="text-xs font-bold uppercase text-slate-500">Quick Split</Label>
                                    <div className="grid grid-cols-4 gap-2">
                                        {[2, 3, 4, 5].map((count) => (
                                            <Button
                                                key={count}
                                                variant="outline"
                                                className="flex flex-col h-14 sm:h-16 border-2 hover:border-orange-500 hover:bg-orange-50 text-xs"
                                                onClick={() => setSplitPersons(generateEqualSplits(count, selectedOrder?.total_amount || 0))}
                                            >
                                                <span className="text-base sm:text-lg font-bold">{count}</span>
                                                <span className="text-[10px] uppercase">People</span>
                                            </Button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-4 px-1">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-xs font-bold uppercase text-slate-500">Custom Splits</Label>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-8 text-orange-600 hover:text-orange-700 hover:bg-orange-50"
                                            onClick={() => {
                                                const newSplit: SplitPerson = {
                                                    id: `split_${Date.now()}`,
                                                    name: `Person ${splitPersons.length + 1}`,
                                                    percentage: 0,
                                                    amount: 0
                                                };
                                                setSplitPersons((prev) => [...prev, newSplit]);
                                            }}
                                        >
                                            <Plus className="w-4 h-4 mr-1" />
                                            Add Person
                                        </Button>
                                    </div>

                                    <div className="space-y-3">
                                        {splitPersons.map((person, index) => (
                                            <Card key={person.id} className="border-2 shadow-sm">
                                                <CardContent className="p-3 space-y-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className="bg-slate-100 w-8 h-8 rounded-full flex items-center justify-center font-bold text-slate-600 flex-shrink-0">
                                                            {index + 1}
                                                        </div>
                                                        <Input
                                                            className="flex-1 h-9 font-semibold"
                                                            value={person.name}
                                                            onChange={(e) => updateSplitPerson(person.id, { name: e.target.value })}
                                                            placeholder="Person Name"
                                                        />
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            className="text-red-500 h-8 w-8 hover:bg-red-50"
                                                            onClick={() => setSplitPersons(splitPersons.filter((p) => p.id !== person.id))}
                                                            disabled={splitPersons.length <= 1}
                                                        >
                                                            <X className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-4">
                                                        <div className="space-y-1">
                                                            <Label className="text-[10px] uppercase text-slate-400">Percentage %</Label>
                                                            <Input
                                                                type="number"
                                                                className="h-10 text-lg font-bold"
                                                                value={person.percentage || ''}
                                                                onChange={(e) => updateSplitPerson(person.id, { percentage: parseFloat(e.target.value) || 0 })}
                                                                step="0.01"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-[10px] uppercase text-slate-400">Amount</Label>
                                                            <Input
                                                                type="number"
                                                                className="h-10 text-lg font-bold"
                                                                value={person.amount || ''}
                                                                onChange={(e) => updateSplitPerson(person.id, { amount: parseFloat(e.target.value) || 0 })}
                                                                step="0.01"
                                                            />
                                                        </div>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <SheetFooter className="p-3 sm:p-4 bg-white border-t mt-auto">
                                <div className="w-full space-y-3 sm:space-y-2 mb-3 sm:mb-4">
                                    <div className="flex justify-between items-center px-1">
                                        <span className="text-sm font-semibold text-slate-600">Total Allocated</span>
                                        <span className={`text-base sm:text-lg font-black ${Math.abs(splitPersons.reduce((sum, person) => sum + person.percentage, 0) - 100) < 0.05 ? "text-green-600" : "text-red-600"}`}>
                                            {splitPersons.reduce((sum, person) => sum + person.percentage, 0).toFixed(2)}%
                                        </span>
                                    </div>
                                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full transition-all ${Math.abs(splitPersons.reduce((sum, person) => sum + person.percentage, 0) - 100) < 0.05 ? "bg-green-500" : "bg-red-500"}`}
                                            style={{ width: `${Math.min(100, splitPersons.reduce((sum, person) => sum + person.percentage, 0))}%` }}
                                        />
                                    </div>
                                    {Math.abs(splitPersons.reduce((sum, person) => sum + person.percentage, 0) - 100) > 0.05 && (
                                        <p className="text-[10px] text-red-500 text-center font-bold italic">The total percentage must equal 100.00%</p>
                                    )}
                                </div>

                                <div className="flex flex-col sm:flex-row gap-3 w-full">
                                    <Button
                                        variant="outline"
                                        className="flex-1 h-11 sm:h-12 font-bold order-2 sm:order-1"
                                        onClick={() => setShowSplitBillSheet(false)}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        className="flex-1 h-12 bg-orange-600 hover:bg-orange-700 text-white font-bold text-base sm:text-lg shadow-lg order-1 sm:order-2"
                                        disabled={splittingBill || Math.abs(splitPersons.reduce((sum, person) => sum + person.percentage, 0) - 100) > 0.05}
                                        onClick={handleSplitBillSubmit}
                                    >
                                        {splittingBill ? <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" /> : "Confirm Split"}
                                    </Button>
                                </div>
                            </SheetFooter>
                        </SheetContent>
                    </Sheet>

                    {/* 4. View KOT Sheet - Mobile Responsive */}
                    <Sheet open={showKOTSheet} onOpenChange={setShowKOTSheet}>
                        <SheetContent className="w-full sm:max-w-[850px] p-0 flex flex-col bg-slate-50 border-l shadow-2xl">
                            <SheetHeader className="p-4 sm:p-6 bg-white border-b sticky top-0 z-10 shadow-sm">
                                <SheetTitle className="text-lg sm:text-xl font-bold">
                                    <span className="hidden sm:inline">KOT Details {selectedOrder && `[Order No :- ${selectedOrder.order_number}]`}</span>
                                    <span className="sm:hidden">KOTs - #{selectedOrder?.order_number}</span>
                                </SheetTitle>
                                <SheetDescription className="text-sm">
                                    View all KOTs for this order
                                </SheetDescription>
                            </SheetHeader>

                            <ScrollArea className="flex-1 px-4 sm:px-6 py-3 sm:py-4">
                                {orderKOTs.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center h-64 text-slate-400">
                                        <ChefHat className="w-12 h-12 mb-2 opacity-20" />
                                        <p className="text-lg font-medium">No KOTs found</p>
                                        <p className="text-sm">This order has no KOTs yet</p>
                                    </div>
                                ) : (
                                    <>
                                        <div className="space-y-4">
                                            {(() => {
                                                const availableQuantities = new Map<string, number>();
                                                selectedOrder?.pos_order_items?.forEach(oi => {
                                                    if (oi.is_cancelled) return;
                                                    const key = `${oi.item_name}-${oi.variant_name || ''}`;
                                                    availableQuantities.set(key, (availableQuantities.get(key) || 0) + oi.quantity);
                                                });

                                                return orderKOTs.map((kot) => {
                                                    const rawKotItems = Array.isArray(kot.items) ? kot.items : [];
                                                    const kotItems = rawKotItems.reduce((acc: any[], ki: any) => {
                                                        const key = `${ki.item_name}-${ki.variant_name || ''}`;
                                                        const available = availableQuantities.get(key) || 0;
                                                        if (available <= 0) return acc;

                                                        const displayQty = Math.min(ki.quantity || 1, available);
                                                        availableQuantities.set(key, available - displayQty);

                                                        acc.push({ ...ki, displayQuantity: displayQty });
                                                        return acc;
                                                    }, []);

                                                    if (kotItems.length === 0) return null;
                                                    const totalQty = kotItems.reduce((sum: number, item: any) => sum + item.displayQuantity, 0);

                                                    return (
                                                        <div key={kot.id} className="bg-white rounded-lg border shadow-sm overflow-hidden">
                                                            {/* KOT Header */}
                                                            <div className="px-4 py-3 bg-slate-50 border-b flex justify-between items-center">
                                                                <div className="flex flex-col">
                                                                    <span className="text-xs font-bold text-slate-900">{kot.kot_number}</span>
                                                                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mt-0.5">
                                                                        <Clock className="w-3 h-3" />
                                                                        {formatBillCreatedAtKotCard(kot.created_at, restaurantId)}
                                                                    </div>
                                                                </div>
                                                                <Badge variant="outline" className={`${getKOTStatusColor(kot.status)} text-[10px] h-5 px-2 font-semibold`}>
                                                                    {kot.status}
                                                                </Badge>
                                                            </div>

                                                            {/* KOT Items */}
                                                            <div className="divide-y divide-slate-100">
                                                                {kotItems.map((item: any, i: number) => (
                                                                    <div key={i} className="px-4 py-3 flex justify-between items-start gap-3">
                                                                        <div className="flex-1">
                                                                            <div className="text-sm font-medium text-slate-800">{item.item_name}</div>
                                                                            {item.variant_name && (
                                                                                <div className="text-[11px] text-slate-500 mt-0.5">{item.variant_name}</div>
                                                                            )}
                                                                            {item.instructions && (
                                                                                <div className="text-[11px] text-orange-600 mt-1 font-medium bg-orange-50/50 px-2 py-1 rounded inline-block">
                                                                                    Note: {item.instructions}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                        <div className="flex flex-col items-end">
                                                                            <span className="text-sm font-bold text-slate-900 tabular-nums">
                                                                                × {item.displayQuantity}
                                                                            </span>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>

                                                            {/* KOT Footer */}
                                                            <div className="px-4 py-2.5 bg-slate-50/50 border-t flex justify-between items-center text-[11px]">
                                                                <div className="flex items-center gap-1.5 text-slate-600">
                                                                    <ChefHat className="w-3.5 h-3.5" />
                                                                    <span className="font-medium">{kot.kitchen_departments?.name || 'Main Kitchen'}</span>
                                                                </div>
                                                                <div className="font-semibold text-slate-700">
                                                                    Total Qty: {totalQty}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                });
                                            })()}
                                        </div>
                                        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                                            <FileText className="w-4 h-4" />
                                            <span>Modified KOT</span>
                                        </div>
                                    </>
                                )}
                            </ScrollArea>

                            <SheetFooter className="p-3 sm:p-4 bg-white border-t">
                                <Button variant="outline" onClick={() => setShowKOTSheet(false)} className="w-full h-10 sm:h-auto">
                                    Close
                                </Button>
                            </SheetFooter>
                        </SheetContent>
                    </Sheet>

                    {/* 5. Cancel Order Dialog - Mobile Responsive */}
                    <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
                        <DialogContent className="w-[95vw] max-w-[500px]">
                            <DialogHeader>
                                <DialogTitle className="text-lg sm:text-xl font-bold text-red-600">Cancel Order</DialogTitle>
                                <DialogDescription className="text-sm sm:text-base">
                                    This will cancel all items in the order. This action cannot be undone.
                                </DialogDescription>
                            </DialogHeader>

                            {selectedOrder && (
                                <div className="space-y-4">
                                    {/* Order Summary Box - Mobile Layout */}
                                    <div className="bg-white rounded-md p-3 sm:p-4 border shadow-sm space-y-2 sm:space-y-0">
                                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-2 sm:space-y-0">
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                                                <span className="text-sm font-bold text-slate-900">Order No.:</span>
                                                <span className="font-mono text-slate-700">{selectedOrder.order_number}</span>
                                            </div>
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                                                <span className="text-sm font-bold text-slate-900">Order Type:</span>
                                                <span className="text-slate-700 text-sm">
                                                    {selectedOrder.order_type === 'DINE_IN' && selectedOrder.restaurant_tables
                                                        ? `Dine In (${selectedOrder.restaurant_tables.table_number})`
                                                        : selectedOrder.order_type}
                                                </span>
                                            </div>
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                                                <span className="text-sm font-bold text-slate-900">Total:</span>
                                                <span className="font-bold text-slate-900">{selectedOrder.total_amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Cancel Reason */}
                                    <div className="space-y-2">
                                        <Label htmlFor="cancel-reason" className="text-sm font-semibold">
                                            Cancel Reason <span className="text-red-500">*</span>
                                        </Label>
                                        <textarea
                                            id="cancel-reason"
                                            className="w-full min-h-[100px] px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                                            placeholder="Please enter cancel reason..."
                                            value={cancelReason}
                                            onChange={(e) => setCancelReason(e.target.value)}
                                        />
                                        {cancelReason.trim() === '' && (
                                            <p className="text-xs text-red-500">Cancel reason is required</p>
                                        )}
                                    </div>
                                </div>
                            )}

                            <DialogFooter className="flex flex-col sm:flex-row gap-2">
                                <Button
                                    variant="outline"
                                    className="order-2 sm:order-1"
                                    onClick={() => {
                                        setShowCancelDialog(false);
                                        setCancelReason('');
                                    }}
                                    disabled={cancelling}
                                >
                                    Don't Cancel
                                </Button>
                                <Button
                                    variant="destructive"
                                    className="order-1 sm:order-2 bg-red-600 hover:bg-red-700"
                                    onClick={async () => {
                                        if (!selectedOrder || cancelReason.trim() === '') {
                                            toast({
                                                title: "Error",
                                                description: "Please enter a cancel reason",
                                                variant: "destructive"
                                            });
                                            return;
                                        }

                                        setCancelling(true);
                                        try {
                                            // Cancel all items in the order
                                            const cancelledItems = (selectedOrder.pos_order_items || []).map(item => ({
                                                ...item,
                                                is_cancelled: true,
                                                cancel_reason: cancelReason
                                            }));

                                            // Update order with cancelled items
                                            const response = (await editOrder(selectedOrder.id, {
                                                table_id: selectedOrder.table_id,
                                                order_type: selectedOrder.order_type,
                                                customer_name: selectedOrder.customer_name,
                                                customer_phone: selectedOrder.customer_phone,
                                                customer_email: selectedOrder.customer_email,
                                                subtotal: selectedOrder.subtotal,
                                                tax_amount: selectedOrder.tax_amount,
                                                service_charge: selectedOrder.service_charge,
                                                discount_amount: selectedOrder.discount_amount,
                                                round_off: selectedOrder.round_off,
                                                total_amount: selectedOrder.total_amount,
                                                tax_breakdown: selectedOrder.tax_breakdown,
                                                status: 'CANCELLED',
                                                cancel_reason: cancelReason,
                                                items: cancelledItems.map(item => ({
                                                    order_item_id: item.id,
                                                    item_id: item.item_id,
                                                    variant_id: (item as any).variant_id,
                                                    item_name: item.item_name,
                                                    variant_name: item.variant_name,
                                                    quantity: item.quantity,
                                                    unit_price: item.unit_price,
                                                    total_amount: item.line_total,
                                                    notes: item.notes,
                                                    is_cancelled: true,
                                                    cancel_reason: cancelReason
                                                })),
                                                generate_kot: false
                                            }) as any);

                                            if (response.success) {
                                                toast({
                                                    title: "Success",
                                                    description: "Order cancelled successfully"
                                                });
                                                setShowCancelDialog(false);
                                                setIsSheetOpen(false);
                                                setCancelReason('');
                                                fetchOrders(currentPage, false);
                                            } else {
                                                throw new Error((response as any).error || 'Failed to cancel order');
                                            }
                                        } catch (error: any) {
                                            toast({
                                                title: "Error",
                                                description: error.message || "Failed to cancel order",
                                                variant: "destructive"
                                            });
                                        } finally {
                                            setCancelling(false);
                                        }
                                    }}
                                    disabled={cancelling || cancelReason.trim() === ''}
                                >
                                    {cancelling && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                                    Cancel Order
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>

                    {/* 6. Bill Preview Sheet - Mobile Responsive */}
                    <Sheet open={showBillSheet} onOpenChange={setShowBillSheet}>
                        <SheetContent className="w-full sm:max-w-[850px] p-0 flex flex-col bg-slate-50 border-l shadow-2xl">
                            <SheetHeader className="p-4 sm:p-6 bg-white border-b sticky top-0 z-10 shadow-sm">
                                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                                    <div>
                                        <SheetTitle className="text-lg sm:text-xl font-bold">Bill Preview</SheetTitle>
                                        <SheetDescription className="text-sm">Previewing bill for Order No: {billOrder?.order_number}</SheetDescription>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-9 text-xs flex-1 sm:flex-none"
                                            onClick={() => {
                                                if (billOrder) {
                                                    const billData = {
                                                        ...billOrder,
                                                        created_at: billOrder.pos_bills?.[0]?.created_at ?? billOrder.created_at,
                                                        customer_name: billOrder.customer_name,
                                                        customer_phone: billOrder.customer_phone,
                                                        customer_address: billOrder.customer_address,
                                                        customer_gst: billOrder.customer_gst,
                                                        items: billOrder.pos_order_items?.map(item => ({
                                                            name: item.item_name,
                                                            quantity: item.quantity,
                                                            price: item.unit_price,
                                                            total_price: item.line_total,
                                                            variant_name: item.variant_name
                                                        }))
                                                    };
                                                    generateBillPDF(billData as any, restaurantData, 'download');
                                                }
                                            }}
                                        >
                                            <Package className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                            Download
                                        </Button>
                                        <Button
                                            className="bg-green-600 hover:bg-green-700 h-9 text-xs flex-1 sm:flex-none"
                                            size="sm"
                                            onClick={async () => {
                                                if (billOrder) {
                                                    try {
                                                        const res = await printBillMobile(billOrder.id);
                                                        if (res.success) {
                                                            toast({ title: "Success", description: "Bill sent to printer" });
                                                        } else {
                                                            toast({ title: "Error", description: res.error || "Failed to print", variant: "destructive" });
                                                        }
                                                    } catch (error) {
                                                        toast({ title: "Error", description: "Print command failed", variant: "destructive" });
                                                    }
                                                }
                                            }}
                                        >
                                            <Printer className="w-3 h-3 sm:w-4 sm:h-4 mr-1" />
                                            Print
                                        </Button>
                                    </div>
                                </div>
                            </SheetHeader>
                            <ScrollArea className="flex-1 p-0 bg-slate-200/50">
                                {billOrder && (
                                    <div className="flex justify-center p-8">
                                        <div className="bg-white shadow-xl w-full max-w-[500px] min-h-[700px] p-8 rounded-sm">
                                            {/* Simplified visual bill for preview */}
                                            <div className="text-center space-y-1 mb-6">
                                                <h2 className="text-2xl font-black uppercase tracking-widest">{restaurantData?.name || 'RESTAURANT'}</h2>
                                                <p className="text-xs text-slate-600">{restaurantData?.address || ''}</p>
                                                <p className="text-xs text-slate-600">GSTIN: {restaurantData?.gstin || restaurantData?.gst_number || '--'}</p>
                                            </div>

                                            <Separator className="my-2 border-black" />

                                            <div className="space-y-1 py-1">
                                                <div className="flex justify-between text-xs">
                                                    <span className="font-bold">Name:</span>
                                                    <span>{billOrder.customer_name || '-'}</span>
                                                </div>
                                                {(billOrder.customer_phone || billOrder.customer_gst) && (
                                                    <div className="flex justify-between text-xs">
                                                        <span>{billOrder.customer_phone ? `Ph: ${billOrder.customer_phone}` : ''}</span>
                                                        <span>{billOrder.customer_gst ? `GST: ${billOrder.customer_gst}` : ''}</span>
                                                    </div>
                                                )}
                                                {billOrder.customer_address && (
                                                    <div className="text-xs">
                                                        <span className="font-bold">Addr: </span>
                                                        <span className="break-words">{billOrder.customer_address}</span>
                                                    </div>
                                                )}
                                            </div>

                                            <Separator className="my-2 border-black" />

                                            <div className="flex justify-between text-[11px] font-mono mb-2">
                                                <div className="flex flex-col">
                                                    <span>Order: {billOrder.order_number}</span>
                                                    <span>Type: {billOrder.order_type?.replace('_', ' ')}</span>
                                                </div>
                                                <div className="flex flex-col text-right">
                                                    <span>Date: {formatBillCreatedAtDate(billOrder.pos_bills?.[0]?.created_at ?? billOrder.created_at, restaurantId)}</span>
                                                    <span>Time: {formatBillCreatedAtTime(billOrder.pos_bills?.[0]?.created_at ?? billOrder.created_at, restaurantId)}</span>
                                                </div>
                                            </div>

                                            <Table>
                                                <TableHeader>
                                                    <TableRow className="border-b border-black hover:bg-transparent">
                                                        <TableHead className="h-7 p-1 text-[11px] font-bold text-black uppercase">Item</TableHead>
                                                        <TableHead className="h-7 p-1 text-[11px] font-bold text-black text-center uppercase">Qty</TableHead>
                                                        <TableHead className="h-7 p-1 text-[11px] font-bold text-black text-right uppercase">Amount</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {billOrder.pos_order_items?.map((item, idx) => (
                                                        <TableRow key={idx} className="border-none hover:bg-transparent">
                                                            <TableCell className="p-1 py-1.5 text-[11px] font-medium leading-tight">
                                                                {item.item_name}
                                                                {item.variant_name && <span className="block text-[10px] text-slate-500 font-normal">({item.variant_name})</span>}
                                                            </TableCell>
                                                            <TableCell className="p-1 py-1.5 text-[11px] text-center font-mono">{item.quantity}</TableCell>
                                                            <TableCell className="p-1 py-1.5 text-[11px] text-right font-mono">{item.line_total.toFixed(2)}</TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>

                                            <div className="mt-4 pt-2 border-t border-black space-y-1">
                                                <div className="flex justify-between text-xs font-medium">
                                                    <span>Total Quantity:</span>
                                                    <span>{billOrder.pos_order_items?.reduce((sum, item) => sum + item.quantity, 0)}</span>
                                                </div>
                                                <div className="flex justify-between text-xs font-medium">
                                                    <span>Subtotal:</span>
                                                    <span>₹{billOrder.subtotal.toFixed(2)}</span>
                                                </div>

                                                {/* Dynamic Tax Breakdown */}
                                                {billOrder.tax_breakdown && billOrder.tax_breakdown.length > 0 ? (
                                                    billOrder.tax_breakdown.map((tax: any, idx: number) => (
                                                        <div key={idx} className="flex justify-between text-xs font-medium">
                                                            <span>{tax.title} ({tax.rate}%):</span>
                                                            <span>₹{tax.amount.toFixed(2)}</span>
                                                        </div>
                                                    ))
                                                ) : (
                                                    billOrder.tax_amount > 0 && (
                                                        <>
                                                            <div className="flex justify-between text-xs font-medium">
                                                                <span>CGST (2.5%):</span>
                                                                <span>₹{(billOrder.tax_amount / 2).toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between text-xs font-medium">
                                                                <span>SGST (2.5%):</span>
                                                                <span>₹{(billOrder.tax_amount / 2).toFixed(2)}</span>
                                                            </div>
                                                        </>
                                                    )
                                                )}

                                                {billOrder.service_charge > 0 && (
                                                    <div className="flex justify-between text-xs font-medium">
                                                        <span>Service Charge:</span>
                                                        <span>₹{billOrder.service_charge.toFixed(2)}</span>
                                                    </div>
                                                )}
                                                {billOrder.discount_amount > 0 && (
                                                    <div className="flex justify-between text-xs font-medium text-red-600">
                                                        <span>Discount:</span>
                                                        <span>-₹{billOrder.discount_amount.toFixed(2)}</span>
                                                    </div>
                                                )}
                                                {Math.abs(billOrder.round_off || 0) > 0 && (
                                                    <div className="flex justify-between text-[10px] text-slate-500 italic">
                                                        <span>Round Off:</span>
                                                        <span>{billOrder.round_off! > 0 ? '+' : ''}₹{billOrder.round_off!.toFixed(2)}</span>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="my-2 border-t-2 border-double border-black py-2">
                                                <div className="flex justify-between text-lg font-black tracking-tight">
                                                    <span>GRAND TOTAL</span>
                                                    <span>₹{billOrder.total_amount.toFixed(2)}</span>
                                                </div>
                                            </div>

                                            <Separator className="mb-2 border-black" />

                                            <div className="text-[10px] space-y-0.5">
                                                <div className="flex justify-between italic">
                                                    <span>Payment: {billOrder.pos_bills?.[0]?.pos_payments?.[0]?.payment_method || 'PENDING'}</span>
                                                    <span>Amount Paid: ₹{billOrder.pos_bills?.[0]?.paid_amount?.toFixed(2) || '0.00'}</span>
                                                </div>
                                                <div className="text-center font-bold mt-4 uppercase tracking-widest text-[11px]">
                                                    {restaurantData?.footer_text || 'Thank you for visiting!'}
                                                </div>
                                                <div className="text-center italic mt-1 font-medium">
                                                    Visit Again!
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </ScrollArea>
                            <SheetFooter className="p-3 sm:p-4 bg-white border-t border-slate-200">
                                <Button variant="ghost" className="w-full h-10 sm:h-auto text-slate-500" onClick={() => setShowBillSheet(false)}>Close Preview</Button>
                            </SheetFooter>
                        </SheetContent>
                    </Sheet>

                </div>
                {/* Import CSV Dialog */}
                {
                    restaurantId && (
                        <ImportCSVDialog
                            isOpen={showImportDialog}
                            onOpenChange={setShowImportDialog}
                            restaurantId={restaurantId}
                            onSuccess={() => fetchOrders(currentPage, true)}
                        />
                    )
                }

                {/* Remove Part Payment Flag Confirmation Dialog */}
                <Dialog open={showRemoveFlagDialog} onOpenChange={setShowRemoveFlagDialog}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Remove Part Payment Flag?</DialogTitle>
                            <DialogDescription>
                                Are you sure you want to remove the part payment flag from order #{selectedOrder?.order_number}?
                                This action cannot be undone.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setShowRemoveFlagDialog(false)}>
                                Cancel
                            </Button>
                            <Button
                                variant="destructive"
                                onClick={async () => {
                                    if (!selectedOrder) return;
                                    try {
                                        const result = await toggleImportedPartPayment(selectedOrder.id, false);
                                        if (result.success) {
                                            toast({ title: "Success", description: "Part payment flag removed successfully" });
                                            setShowRemoveFlagDialog(false);
                                            fetchOrders(currentPage, true);
                                        } else {
                                            toast({ title: "Error", description: result.error || "Failed to remove flag", variant: "destructive" });
                                        }
                                    } catch (error) {
                                        toast({ title: "Error", description: "Failed to remove flag", variant: "destructive" });
                                    }
                                }}
                            >
                                Remove Flag
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Import CSV Dialog */}
                {
                    restaurantId && (
                        <ImportCSVDialog
                            isOpen={showImportDialog}
                            onOpenChange={setShowImportDialog}
                            restaurantId={restaurantId}
                            onSuccess={() => fetchOrders(currentPage, true)}
                        />
                    )
                }

                {/* Order Edit History Dialog */}
                {selectedOrder && (
                    <OrderEditHistoryDialog
                        open={showHistoryDialog}
                        onOpenChange={setShowHistoryDialog}
                        history={selectedOrder.edit_history || []}
                        orderNumber={selectedOrder.order_number}
                    />
                )}

                {/* Add Item Sheet */}
                <Sheet open={showAddItemSheet} onOpenChange={setShowAddItemSheet}>
                    <SheetContent side="right" className="w-[500px] sm:max-w-[500px] flex flex-col p-0">
                        <SheetHeader className="p-6 pb-4 border-b">
                            <SheetTitle className="flex items-center gap-2">
                                <Plus className="w-5 h-5 text-green-600" />
                                Add Item to Order
                            </SheetTitle>
                        </SheetHeader>

                        {/* Search */}
                        <div className="px-6 py-3 border-b">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <Input
                                    placeholder="Search menu items..."
                                    value={menuSearchQuery}
                                    onChange={(e) => setMenuSearchQuery(e.target.value)}
                                    className="pl-10"
                                />
                            </div>
                        </div>

                        {/* Categories */}
                        <div className="px-6 py-3 border-b overflow-x-auto">
                            <div className="flex gap-2">
                                {menuCategories.map(cat => (
                                    <Button
                                        key={cat.id}
                                        size="sm"
                                        variant={selectedCategoryId === cat.id ? "default" : "outline"}
                                        onClick={() => setSelectedCategoryId(cat.id)}
                                        className="whitespace-nowrap"
                                    >
                                        {cat.name}
                                    </Button>
                                ))}
                            </div>
                        </div>

                        {/* Menu Items Grid */}
                        <ScrollArea className="flex-1 px-6 py-4">
                            {loadingMenuItems ? (
                                <div className="flex items-center justify-center py-8">
                                    <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                                </div>
                            ) : selectedMenuItem ? (
                                /* Item Selected - Show details and quantity */
                                <div className="space-y-4">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => { setSelectedMenuItem(null); setItemVariants([]); setSelectedVariant(null); }}
                                        className="mb-2"
                                    >
                                        <ChevronLeft className="w-4 h-4 mr-1" /> Back to Items
                                    </Button>
                                    <div className="bg-slate-50 rounded-lg p-4">
                                        <h3 className="font-semibold text-lg">{selectedMenuItem.name}</h3>
                                        <p className="text-slate-500 text-sm">Base Price: ₹{selectedMenuItem.base_price.toFixed(2)}</p>
                                    </div>

                                    {/* Variants */}
                                    {loadingVariants ? (
                                        <div className="flex items-center gap-2 text-slate-500">
                                            <Loader2 className="w-4 h-4 animate-spin" /> Loading variants...
                                        </div>
                                    ) : itemVariants.length > 0 && (
                                        <div className="space-y-2">
                                            <Label className="text-sm font-medium">Select Variant</Label>
                                            <div className="grid grid-cols-2 gap-2">
                                                {itemVariants.map(variant => (
                                                    <button
                                                        key={variant.id}
                                                        onClick={() => setSelectedVariant(variant)}
                                                        className={`p-3 rounded-lg border text-left transition-all ${selectedVariant?.id === variant.id
                                                            ? 'border-green-500 bg-green-50 ring-1 ring-green-500'
                                                            : 'border-slate-200 hover:border-slate-300'
                                                            }`}
                                                    >
                                                        <div className="font-medium text-sm">{variant.name}</div>
                                                        <div className="text-green-600 text-sm">₹{variant.price.toFixed(2)}</div>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Quantity */}
                                    <div className="space-y-2">
                                        <Label className="text-sm font-medium">Quantity</Label>
                                        <div className="flex items-center gap-3">
                                            <Button
                                                size="icon"
                                                variant="outline"
                                                onClick={() => setAddItemQuantity(Math.max(1, addItemQuantity - 1))}
                                            >
                                                <Minus className="w-4 h-4" />
                                            </Button>
                                            <span className="w-12 text-center text-lg font-semibold">{addItemQuantity}</span>
                                            <Button
                                                size="icon"
                                                variant="outline"
                                                onClick={() => setAddItemQuantity(addItemQuantity + 1)}
                                            >
                                                <Plus className="w-4 h-4" />
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Price Summary */}
                                    <div className="bg-green-50 rounded-lg p-4 text-green-800">
                                        <div className="flex justify-between items-center">
                                            <span>Total:</span>
                                            <span className="text-xl font-bold">
                                                ₹{((selectedVariant?.price ?? selectedMenuItem.base_price) * addItemQuantity).toFixed(2)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Add Button */}
                                    <Button
                                        className="w-full bg-green-600 hover:bg-green-700"
                                        onClick={handleAddItemToOrder}
                                        disabled={itemVariants.length > 0 && !selectedVariant}
                                    >
                                        <Plus className="w-4 h-4 mr-2" />
                                        Add to Order
                                    </Button>
                                </div>
                            ) : (
                                /* Menu Items Grid */
                                <div className="grid grid-cols-2 gap-3">
                                    {filteredMenuItems.map(item => (
                                        <button
                                            key={item.id}
                                            onClick={() => handleSelectMenuItemForAdd(item)}
                                            className="p-3 rounded-lg border border-slate-200 hover:border-green-300 hover:bg-green-50 text-left transition-all"
                                        >
                                            <div className="font-medium text-sm truncate">{item.name}</div>
                                            <div className="text-green-600 text-sm">₹{item.base_price.toFixed(2)}</div>
                                            {item.variants && item.variants.length > 0 && (
                                                <div className="text-xs text-slate-500 mt-1">{item.variants.length} variants</div>
                                            )}
                                        </button>
                                    ))}
                                    {filteredMenuItems.length === 0 && (
                                        <div className="col-span-2 text-center py-8 text-slate-400">
                                            No items found
                                        </div>
                                    )}
                                </div>
                            )}
                        </ScrollArea>
                    </SheetContent>
                </Sheet>

                <Dialog open={showOpenItemDialog} onOpenChange={setShowOpenItemDialog}>
                    <DialogContent className="max-w-sm">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <Plus className="w-5 h-5 text-green-500" />
                                Add Open Item
                            </DialogTitle>
                            <DialogDescription>
                                Enter custom item name and price
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label htmlFor="openItemName">Item Name *</Label>
                                <Input
                                    id="openItemName"
                                    placeholder="e.g. Special Combo"
                                    value={openItemName}
                                    onChange={(e) => setOpenItemName(e.target.value)}
                                    autoFocus
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="openItemPrice">Price (₹) *</Label>
                                <Input
                                    id="openItemPrice"
                                    type="number"
                                    placeholder="0.00"
                                    value={openItemPrice}
                                    onChange={(e) => setOpenItemPrice(e.target.value)}
                                    min="0"
                                    step="0.01"
                                />
                            </div>
                        </div>
                        <DialogFooter className="gap-2">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setShowOpenItemDialog(false);
                                    setCurrentOpenItem(null);
                                    setOpenItemName("");
                                    setOpenItemPrice("");
                                }}
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handleAddOpenItemToOrder}
                                disabled={!openItemName.trim() || !openItemPrice}
                                className="bg-green-500 hover:bg-green-600"
                            >
                                <Plus className="w-4 h-4 mr-2" />
                                Add to Order
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </>
        </POSPermissionGuard >

    );
};

export default POSOrders;
