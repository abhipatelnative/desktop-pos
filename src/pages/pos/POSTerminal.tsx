import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
    UtensilsCrossed, ShoppingCart, Menu, Plus, Minus, X, Loader2,
    Save, Printer, Pause, Receipt, User, Phone, MapPin,
    ChevronUp, ChevronDown, Table as TableIcon, FileText, CreditCard, Check, RefreshCw, XCircle, Download, Eye,
    Scissors, Users, Split, Trash2, IndianRupee, Tag, Pencil
} from "lucide-react";
import DiscountSidebar from "@/components/pos/DiscountSidebar";
import { AppliedDiscount } from "@/services/discountApi";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
    getMenuCategories, getMenuItems, MenuCategory, MenuItem,
    getRestaurantById, getAreas, RestaurantTable, Restaurant,
    getItemVariants, ItemVariant, getItemAddons, ItemAddon,
    getCaptainsAndWaiters, getOrderKOTs, updateKOT, cancelOrderItem, reduceOrderItemQuantity, addItemsToOrder
} from "@/services/posApi";

import {
    createOrder,
    CreateOrderRequest,
    OrderItemRequest,
    settleBill,
    SettleBillRequest,
    Order,
    getOrderById,
    OrderItem,
    markOrderAsPaid,
    markSplitPersonAsPaid,
    markOrderAsUnpaid,
    updatePaymentMethod,
    printBillMobile,
    printSplitBill,
    getOrders,
    splitBill,
    SplitBillRequest,
    deleteKOT,
    reprintKOT,
    recordPreBillPayment
} from "@/services/orderApi";
import {
    SplitPerson,
    generateEqualSplits,
    balanceSplits,
    validateSplits,
    divideItemQuantities
} from "@/utils/splitBillUtils";
import OrderListPanel from "@/components/pos/OrderListPanel";
import ViewKOTModal from "@/components/pos/ViewKOTModal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { generateBillPDF } from "@/utils/billPdfGenerator";
import { socketService } from "@/services/socketService";
import {
    getCachedMenuCategories,
    setCachedMenuCategories,
    getCachedMenuItems,
    setCachedMenuItems,
    getCachedMenuItemsByCategory,
    getMenuCacheAge,
    formatCacheAge,
    clearRestaurantCache,
    MenuCategoryCache,
    MenuItemCache,
    updateTableInCache,
} from "@/utils/posCache";

// Cart item with variant and addons support
interface CartItemAddon {
    addon: ItemAddon;
    quantity: number;
}

interface CartItem {
    id: string; // Unique cart item ID (item + variant + addons combination)
    item: MenuItem;
    variant?: ItemVariant;
    addons: CartItemAddon[];
    quantity: number;
    notes?: string;
    isExisting?: boolean; // Flag to mark items from existing order
    sentQuantity?: number; // Quantity that was already sent to kitchen (for KOT)
    is_open_item?: boolean; // Marks custom open items (no auto notes)
    // Price override (click price → modal)
    priceOverride?: number;
    priceChangeReason?: string;
    originalUnitPrice?: number;
    // Cancellation tracking
    orderItemId?: string; // pos_order_items.id for existing items
    orderItemIds?: string[]; // Stores multiple source pos_order_items IDs for combined rows
    cancelledQuantity?: number; // Quantity that has been cancelled
    isCancelled?: boolean; // Whether item is fully cancelled
    cancelReason?: string; // Reason for cancellation
}


type OrderType = "DINE_IN" | "TAKEAWAY" | "DELIVERY";
// Dynamic Payment Mode Helper
const PAYMENT_METHOD_METADATA: Record<string, { label: string; icon: string; color: string }> = {
    cash: { label: 'Cash', icon: '💵', color: 'green' },
    upi: { label: 'UPI', icon: '📱', color: 'blue' },
    card: { label: 'Card', icon: '💳', color: 'purple' },
    wallet: { label: 'Wallet', icon: '💰', color: 'orange' },
    bank_transfer: { label: 'Bank Transfer', icon: '🏦', color: 'slate' },
    credit: { label: 'Due/Credit', icon: '📋', color: 'red' },
    food_coupon: { label: 'Food Coupon', icon: '🎫', color: 'pink' },
    cheque: { label: 'Cheque', icon: '📝', color: 'slate' },
    online: { label: 'Online', icon: '🌐', color: 'blue' },
};

const getPaymentConfig = (key: string) => {
    const normalizedKey = key.toLowerCase();
    const metadata = PAYMENT_METHOD_METADATA[normalizedKey] || {
        label: key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' '),
        icon: '💸',
        color: 'slate'
    };
    return { id: key.toUpperCase(), ...metadata };
};

// Map color names to Tailwind classes to ensure safe purging
const getPaymentColorClasses = (color: string, isActive: boolean) => {
    const colors: Record<string, { active: string, inactive: string }> = {
        green: { active: 'bg-green-500 border-green-600 text-white', inactive: 'bg-green-50 border-green-300 text-green-700 hover:bg-green-100' },
        blue: { active: 'bg-blue-500 border-blue-600 text-white', inactive: 'bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100' },
        purple: { active: 'bg-purple-500 border-purple-600 text-white', inactive: 'bg-purple-50 border-purple-300 text-purple-700 hover:bg-purple-100' },
        orange: { active: 'bg-orange-500 border-orange-600 text-white', inactive: 'bg-orange-50 border-orange-300 text-orange-700 hover:bg-orange-100' },
        red: { active: 'bg-red-500 border-red-600 text-white', inactive: 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100' },
        pink: { active: 'bg-pink-500 border-pink-600 text-white', inactive: 'bg-pink-50 border-pink-300 text-pink-700 hover:bg-pink-100' },
        slate: { active: 'bg-slate-600 border-slate-700 text-white', inactive: 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200' },
    };
    return colors[color] || colors['slate'];
};

type PaymentMode = string;

// Helper function to extract only the sequence number from bill number
// Example: "BILL-20250115-0001" -> "0001"
const getBillSequenceNumber = (billNumber: string): string => {
    if (!billNumber) return '';
    // Extract the last part after the last hyphen
    const parts = billNumber.split('-');
    return parts[parts.length - 1] || billNumber;
};

const POSTerminal = () => {
    const [availableCaptains, setAvailableCaptains] = useState<any[]>([]);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { toast } = useToast();
    const prevTableIdRef = useRef<string | null>(null);
    const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingMenu, setLoadingMenu] = useState(false);
    const [loadingTables, setLoadingTables] = useState(false);
    const [tableId, setTableId] = useState<string | null>(null);
    const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null);
    const [allTables, setAllTables] = useState<RestaurantTable[]>([]);

    // Menu data
    const [categories, setCategories] = useState<MenuCategory[]>([]);
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
    const [items, setItems] = useState<MenuItem[]>([]);
    const [allMenuItems, setAllMenuItems] = useState<MenuItem[]>([]); // All cached menu items
    const [menuCacheAge, setMenuCacheAge] = useState<number | null>(null);
    const [refreshingMenu, setRefreshingMenu] = useState(false);
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [filteredItems, setFilteredItems] = useState<MenuItem[]>([]);
    const [searchInputRef, setSearchInputRef] = useState<HTMLInputElement | null>(null);
    const [itemsVersion, setItemsVersion] = useState(0); // Force re-render counter

    // Cart
    const [cart, setCart] = useState<CartItem[]>([]);
    const [existingOrderId, setExistingOrderId] = useState<string | null>(null);
    const [existingOrderItems, setExistingOrderItems] = useState<string[]>([]); // IDs of items already in order
    const [isOrderPaid, setIsOrderPaid] = useState<boolean>(false);

    // Order details
    const [orderType, setOrderType] = useState<OrderType>("DINE_IN");
    const [tableNumber, setTableNumber] = useState<string>("");
    const [customerName, setCustomerName] = useState<string>("");
    const [customerPhone, setCustomerPhone] = useState<string>("");
    const [customerEmail, setCustomerEmail] = useState<string>("");
    const [customerAddress, setCustomerAddress] = useState<string>("");
    const [customerGst, setCustomerGst] = useState<string>("");
    const [numberOfPerson, setNumberOfPerson] = useState<number>(1);
    const [isGstBill, setIsGstBill] = useState<boolean>(false);
    const [orderNotes, setOrderNotes] = useState<string>("");
    const [billNumber, setBillNumber] = useState<string>("");
    const [captainId, setCaptainId] = useState<string>("");
    const [discountAmount, setDiscountAmount] = useState<number>(0);
    const [discountPercentage, setDiscountPercentage] = useState<number>(0);
    const [roundOffEnabled, setRoundOffEnabled] = useState<boolean>(false);
    const [customerPaidAmount, setCustomerPaidAmount] = useState<number>(0);
    const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");

    // Multiple Payments State
    interface PaymentSplit {
        id: string;
        method: PaymentMode;
        amount: number;
        customerPaid?: number; // For cash change calculation
    }
    const [paymentSplits, setPaymentSplits] = useState<PaymentSplit[]>([]);
    const [showPaymentSplit, setShowPaymentSplit] = useState<boolean>(false);
    const [isPartPaymentPanelOpen, setIsPartPaymentPanelOpen] = useState(false);
    const paymentSplitIdCounterRef = useRef(0);
    const partPaymentPanelRef = useRef<HTMLDivElement | null>(null);
    const firstPartPaymentAmountInputRef = useRef<HTMLInputElement | null>(null);
    const partPaymentSnapshotRef = useRef<{ showPaymentSplit: boolean; paymentSplits: PaymentSplit[] } | null>(null);
    const [remainingPaymentMethod, setRemainingPaymentMethod] = useState<PaymentMode>("CASH");
    const [billPrinted, setBillPrinted] = useState<boolean>(false);

    const [tipAmount, setTipAmount] = useState<number>(0);
    const [tipPercentage, setTipPercentage] = useState<number>(0);

    // Restaurant settings
    const [deliveryEnabled, setDeliveryEnabled] = useState<boolean>(false);
    const [dineInEnabled, setDineInEnabled] = useState<boolean>(true);
    const [takeawayEnabled, setTakeawayEnabled] = useState<boolean>(true);
    const [paymentMethodsEnabled, setPaymentMethodsEnabled] = useState<any>({});
    const [roundingEnabled, setRoundingEnabled] = useState<boolean>(false);
    const [roundingMethod, setRoundingMethod] = useState<string>("ROUND_NEAREST");
    const [roundingTo, setRoundingTo] = useState<number>(1);
    const [discountEnabled, setDiscountEnabled] = useState<boolean>(true);
    const [tipEnabled, setTipEnabled] = useState<boolean>(true);
    const [tipSuggestions, setTipSuggestions] = useState<number[]>([]);
    const [gstEnabled, setGstEnabled] = useState<boolean>(true);
    // New taxes array from restaurant settings
    const [restaurantTaxes, setRestaurantTaxes] = useState<Array<{
        id: string;
        tax_type: 'FORWARD' | 'BACKWARD';
        title: string;
        order_types: { delivery: boolean; pickup: boolean; dine_in: boolean };
        type: 'PERCENTAGE' | 'FIXED';
        amount: number;
        description?: string;
        is_active: boolean;
    }>>([]);
    // Legacy GST settings (kept for backward compatibility)
    const [gstPercentage, setGstPercentage] = useState<number>(5); // Restaurant-level GST percentage
    const [isGstInclusive, setIsGstInclusive] = useState<boolean>(false); // Restaurant-level GST inclusive setting

    // Note: Service Charge is now part of the taxes array - no separate state needed

    // Give Off (Waive Off) Options
    const [giveOffGst, setGiveOffGst] = useState<boolean>(false);

    // UI Toggle States (New for the requested UI changes)
    const [isCustomerDetailsOpen, setIsCustomerDetailsOpen] = useState(false);
    const [isNotesOpen, setIsNotesOpen] = useState(false);
    const [isSummaryExpanded, setIsSummaryExpanded] = useState(false);
    const [showTaxDetails, setShowTaxDetails] = useState(false); // Toggle for tax breakdown details
    const [isKotCommentOpen, setIsKotCommentOpen] = useState(false); // KOT comment toggle
    const [kotComment, setKotComment] = useState<string>(""); // KOT-specific comment   
    const [loadingFullOrder, setLoadingFullOrder] = useState(false); // New flag to track active order loading

    // KOT Creation State
    const [creatingOrder, setCreatingOrder] = useState(false);
    const [settlingBill, setSettlingBill] = useState(false);
    const [printingBill, setPrintingBill] = useState(false);
    const [printingSplitBill, setPrintingSplitBill] = useState(false);
    const [updatingPaymentMethod, setUpdatingPaymentMethod] = useState(false);
    const [markingAsPaid, setMarkingAsPaid] = useState(false);
    const [lastSettledBill, setLastSettledBill] = useState<any>(null); // Store last settled bill for PDF generation
    const [orderMetadata, setOrderMetadata] = useState<Order | null>(null); // Full order object metadata
    const [selectedSplitPerson, setSelectedSplitPerson] = useState<string | null>(null); // For settling a specific split
    const [splitPersonBaseline, setSplitPersonBaseline] = useState<{
        customer_name: string;
        customer_phone: string;
        customer_email: string;
        customer_address: string;
        customer_gst: string;
        is_gst_bill: boolean;
        number_of_person: number;
        captain_id: string;
        notes: string;
    } | null>(null);
    const [splitPersonDirty, setSplitPersonDirty] = useState(false);
    const splitPaymentSyncSeqRef = useRef(0);

    // View KOT Modal State
    const [showViewKOTModal, setShowViewKOTModal] = useState(false);
    const [viewKOTModalTitle, setViewKOTModalTitle] = useState<string | undefined>(undefined);
    const [pendingDeleteItem, setPendingDeleteItem] = useState<string | null>(null);

    // KOT Editing Mode State (Inline in Cart)
    const [isKOTEditingMode, setIsKOTEditingMode] = useState(false);
    const [kots, setKots] = useState<any[]>([]);
    const [editingKotItems, setEditingKotItems] = useState<Record<string, Record<string, number>>>({});
    const [loadingKOTs, setLoadingKOTs] = useState(false);
    const [savingKOTs, setSavingKOTs] = useState(false);
    const [allOrderItems, setAllOrderItems] = useState<any[]>([]); // All order items including cancelled ones

    // Item Selection Modal State
    const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
    const [itemVariants, setItemVariants] = useState<ItemVariant[]>([]);
    const [availableAddons, setAvailableAddons] = useState<ItemAddon[]>([]);
    const [selectedVariant, setSelectedVariant] = useState<ItemVariant | null>(null);
    const [selectedAddons, setSelectedAddons] = useState<{ addon: ItemAddon; quantity: number }[]>([]);
    const [loadingItemDetails, setLoadingItemDetails] = useState(false);
    const [itemQuantity, setItemQuantity] = useState(1);
    const [itemNotes, setItemNotes] = useState<string>(''); // Notes for item being added from modal
    const [editingNotesFor, setEditingNotesFor] = useState<string | null>(null); // Track which cart item's notes is being edited
    const [notesDialogOpen, setNotesDialogOpen] = useState(false); // Control notes dialog popup
    const [currentCartItemForNotes, setCurrentCartItemForNotes] = useState<CartItem | null>(null); // Current cart item being edited in dialog
    const [tempNotes, setTempNotes] = useState<string>(''); // Temporary notes while editing in dialog
    const [isQuickViewOpen, setIsQuickViewOpen] = useState(false); // Quick View slider state

    // Price change modal (click price → popup)
    const [priceChangeDialogOpen, setPriceChangeDialogOpen] = useState(false);
    const [currentCartItemForPriceChange, setCurrentCartItemForPriceChange] = useState<CartItem | null>(null);
    const [tempPriceOverride, setTempPriceOverride] = useState<string>('');
    const [tempPriceChangeReason, setTempPriceChangeReason] = useState<string>('');

    // Discount State
    const [showDiscountSidebar, setShowDiscountSidebar] = useState(false);
    const [couponUnlocked, setCouponUnlocked] = useState(false);
    const [customDiscountUnlocked, setCustomDiscountUnlocked] = useState(false);
    const [appliedDiscount, setAppliedDiscount] = useState<AppliedDiscount | null>(null);
    const [discountSettings, setDiscountSettings] = useState({
        coupon_discount_otp_required: false,
        custom_discount_otp_required: false,
        coupon_discount_enabled: true,
        custom_discount_enabled: true
    });

    // Master Notes
    const [masterNotes, setMasterNotes] = useState<any[]>([]);

    // Open Item State
    const [openItem, setOpenItem] = useState<MenuItem | null>(null); // System Open Item
    const [showOpenItemModal, setShowOpenItemModal] = useState(false);
    const [currentOpenItem, setCurrentOpenItem] = useState<MenuItem | null>(null); // Currently selected open item
    const [openItemName, setOpenItemName] = useState('');
    const [openItemPrice, setOpenItemPrice] = useState('');

    // Old Bill Entry State
    const [isOldBill, setIsOldBill] = useState(false);
    const [customBillDate, setCustomBillDate] = useState<string>('');
    const [customBillNumber, setCustomBillNumber] = useState<string>('');

    // Split Bill State
    const [showSplitBillSheet, setShowSplitBillSheet] = useState(false);
    const [splitPersons, setSplitPersons] = useState<SplitPerson[]>([]);
    const [customSplitPercent, setCustomSplitPercent] = useState<string>("50");
    const [splittingBill, setSplittingBill] = useState(false);
    const lastCustomerLookupPhoneRef = useRef<string>("");

    // ... (Keep existing UseEffects: loadRestaurant, loadMenuData, etc.) ...
    useEffect(() => {
        loadRestaurant();
        const tableParam = searchParams.get('table');
        if (tableParam) {
            setTableId(tableParam);
        }
    }, [searchParams]);

    useEffect(() => {
        if (!isPartPaymentPanelOpen) return;

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                closePartPaymentPanel('discard');
            }
        };

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', handleEscape);

        const focusTimer = window.setTimeout(() => {
            if (firstPartPaymentAmountInputRef.current) {
                firstPartPaymentAmountInputRef.current.focus();
                firstPartPaymentAmountInputRef.current.select();
            } else {
                partPaymentPanelRef.current?.focus();
            }
        }, 50);

        return () => {
            window.clearTimeout(focusTimer);
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', handleEscape);
        };
    }, [isPartPaymentPanelOpen]);

    // Handle orderId and action from URL (e.g. from TablesView "Pay Now")
    useEffect(() => {
        const orderIdParam = searchParams.get('orderId');
        const actionParam = searchParams.get('action');
        const viewFullOrder = searchParams.get('viewFullOrder') === 'true';
        const shouldLoadFullOrder = viewFullOrder || actionParam === 'pay';
        const splitPersonParam = searchParams.get('splitPerson');

        // URL split person should initialize selection on navigation,
        // but should not keep overriding manual user changes afterwards.
        if (splitPersonParam) {
            setSelectedSplitPerson(splitPersonParam);
        }

        if (orderIdParam && restaurant?.id) {
            // Wait for menu items ONLY IF we need to map a full order to the cart
            if (shouldLoadFullOrder && allMenuItems.length === 0) {
                console.log('⏳ Waiting for menu items before loading full order...');
                return;
            }

            console.log('🔗 URL Order ID detected:', orderIdParam, 'Action:', actionParam, 'viewFullOrder:', viewFullOrder, 'shouldLoadFullOrder:', shouldLoadFullOrder);

            // Only load if not already loaded or different order OR if cart is suspiciously empty
            if (existingOrderId !== orderIdParam || (shouldLoadFullOrder && cart.length === 0 && !loadingFullOrder)) {
                console.log('📥 Loading order from URL...');

                // Set the existing order ID first
                setExistingOrderId(orderIdParam);

                // Only load full order details when explicitly requested.
                if (shouldLoadFullOrder) {
                    setLoadingFullOrder(true);
                    loadFullOrderToCart(orderIdParam).finally(() => {
                        setLoadingFullOrder(false);
                    });
                } else {
                    // Keep terminal lightweight on normal table click.
                    setCart([]);
                    setExistingOrderItems([]);
                    setAllOrderItems([]);
                    setOrderMetadata(null);
                    setIsOrderPaid(false);
                    setBillPrinted(false);
                }

            } else if (splitPersonParam) {
                // Same order reopened for another split person from TablesView.
                setSelectedSplitPerson(splitPersonParam);
            }
        }
    }, [searchParams, existingOrderId, restaurant?.id, allMenuItems.length, cart.length, loadingFullOrder]);

    useEffect(() => {
        if (restaurant?.id) {
            loadMenuData();
            loadTables();
            loadAllAddons();
            loadRestaurantSettings();
            loadCaptains();
            loadMasterNotes();
            loadOpenItem();
            generateBillNumber();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [restaurant?.id]); // Only trigger when restaurant ID changes, not the whole object

    // Keep payment UI state in sync with the selected split person.
    useEffect(() => {
        const syncSplitPersonPaymentState = async () => {
            if (!existingOrderId || !orderMetadata?.is_split_bill || !selectedSplitPerson) return;

            const requestSeq = ++splitPaymentSyncSeqRef.current;

            const splitConfig = (orderMetadata.split_config as any[]) || [];
            const personConfig = splitConfig.find((p: any) => p.customer_name === selectedSplitPerson);

            const targetBill = orderMetadata.pos_bills?.find((b: any) =>
                b.customer_name === selectedSplitPerson || (personConfig?.bill_id && b.id === personConfig.bill_id)
            );

            if (!targetBill?.id) {
                if (requestSeq !== splitPaymentSyncSeqRef.current) return;
                setPaymentSplits([]);
                setShowPaymentSplit(false);
                setCustomerPaidAmount(0);
                setPaymentMode("CASH");
                setAppliedDiscount(null);
                return;
            }

            // Keep discount UI aligned with selected split person.
            // If split bill discount is not persisted yet, fall back to order-level discount.
            setAppliedDiscount(resolveAppliedDiscountForSplitContext(orderMetadata, targetBill));

            const { data: existingPayments, error } = await supabase
                .from('pos_payments')
                .select('*')
                .eq('bill_id', targetBill.id)
                .order('created_at', { ascending: true });

            if (requestSeq !== splitPaymentSyncSeqRef.current) return;

            if (error) {
                console.error('Failed to sync split payment state:', error);
                return;
            }

            const payments = existingPayments || [];
            if (payments.length === 0) {
                setPaymentSplits([]);
                setShowPaymentSplit(false);
                setCustomerPaidAmount(Number(targetBill.paid_amount) || 0);
                setPaymentMode("CASH");
                return;
            }

            const mappedSplits = payments.map((p: any) => ({
                id: `existing_${p.id}`,
                method: p.payment_method as PaymentMode,
                amount: Number(p.amount) || 0,
                customerPaid: p.customer_paid ? Number(p.customer_paid) : undefined
            }));

            setPaymentSplits(mappedSplits);

            const isPartPayment = targetBill.is_part_payment === true || targetBill.payment_status === 'PARTIAL' || mappedSplits.length > 1;
            setShowPaymentSplit(isPartPayment);

            const primaryMethod = mappedSplits[0]?.method;
            if (primaryMethod) {
                setPaymentMode(primaryMethod);
            }

            if (mappedSplits.length === 1) {
                setCustomerPaidAmount(Number(mappedSplits[0].amount) || 0);
            } else {
                const cashSplit = payments.find((p: any) => p.payment_method === 'CASH');
                setCustomerPaidAmount(Number(cashSplit?.customer_paid ?? cashSplit?.amount ?? 0));
            }
        };

        syncSplitPersonPaymentState();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedSplitPerson, existingOrderId, orderMetadata?.id, orderMetadata?.is_split_bill, orderMetadata?.split_config, orderMetadata?.pos_bills]);

    const getSplitConfigEntry = (metadata: Order | null, personName?: string | null) => {
        if (!metadata?.split_config || !personName) return null;
        return (metadata.split_config as any[]).find((person: any) => person.customer_name === personName) || null;
    };

    const getSplitBillForPerson = (metadata: Order | null, personName?: string | null) => {
        if (!metadata?.pos_bills || !personName) return null;
        const splitConfigEntry = getSplitConfigEntry(metadata, personName);
        return metadata.pos_bills.find((bill: any) =>
            bill.customer_name === personName || (splitConfigEntry?.bill_id && bill.id === splitConfigEntry.bill_id)
        ) || null;
    };

    const buildAppliedDiscountFromSource = (source: any): AppliedDiscount | null => {
        if (!source) return null;

        const amount = Number(source.discount_amount || 0);
        const percentage = Number(source.discount_percentage || 0);
        const code = source.discount_code || undefined;
        const reason = source.discount_reason || undefined;
        const hasDiscount = amount > 0 || percentage > 0 || !!code || !!reason;
        if (!hasDiscount) return null;

        const isCoupon = !!code;
        return {
            type: isCoupon ? 'COUPON' : 'CUSTOM',
            amount: amount,
            percentage: percentage > 0 ? percentage : undefined,
            code,
            reason: reason || (isCoupon ? 'Coupon Discount' : 'Custom Discount'),
        };
    };

    const resolveAppliedDiscountForSplitContext = (orderSource: any, splitBillSource: any): AppliedDiscount | null => {
        // Always use order-level discount as the base amount.
        // calculateDiscount() handles proportionalization per split person.
        return buildAppliedDiscountFromSource(orderSource) || buildAppliedDiscountFromSource(splitBillSource);
    };

    const buildSplitPersonProfile = (metadata: Order | null, personName?: string | null) => {
        if (!metadata?.is_split_bill || !personName) return null;

        const splitConfigEntry: any = getSplitConfigEntry(metadata, personName);
        const splitBill: any = getSplitBillForPerson(metadata, personName);
        const details = (splitConfigEntry?.details && typeof splitConfigEntry.details === 'object')
            ? splitConfigEntry.details
            : {};

        const resolvedName = splitBill?.customer_name || splitConfigEntry?.customer_name || personName || '';

        return {
            customer_name: resolvedName,
            customer_phone: splitBill?.customer_phone ?? details.customer_phone ?? metadata.customer_phone ?? '',
            customer_email: splitBill?.customer_email ?? details.customer_email ?? metadata.customer_email ?? '',
            customer_address: splitBill?.customer_address ?? details.customer_address ?? metadata.customer_address ?? '',
            customer_gst: splitBill?.customer_gstin ?? details.customer_gst ?? metadata.customer_gst ?? '',
            is_gst_bill: splitBill?.is_gst_bill ?? details.is_gst_bill ?? (metadata as any).is_gst_bill ?? false,
            number_of_person: Number(splitBill?.covers ?? details.number_of_person ?? (metadata as any).number_of_person ?? 1) || 1,
            captain_id: details.captain_id ?? (metadata as any).captain_id ?? '',
            notes: details.notes ?? metadata.notes ?? ''
        };
    };

    const getCurrentSplitProfileSnapshot = (personNameOverride?: string) => ({
        customer_name: (customerName || personNameOverride || selectedSplitPerson || '').trim(),
        customer_phone: (customerPhone || '').trim(),
        customer_email: (customerEmail || '').trim(),
        customer_address: (customerAddress || '').trim(),
        customer_gst: (customerGst || '').trim(),
        is_gst_bill: !!isGstBill,
        number_of_person: Number(numberOfPerson) > 0 ? Number(numberOfPerson) : 1,
        captain_id: (captainId || '').trim(),
        notes: (orderNotes || '').trim()
    });

    const applySplitPersonProfileToForm = (profile: {
        customer_name: string;
        customer_phone: string;
        customer_email: string;
        customer_address: string;
        customer_gst: string;
        is_gst_bill: boolean;
        number_of_person: number;
        captain_id: string;
        notes: string;
    }) => {
        setCustomerName(profile.customer_name || '');
        setCustomerPhone(profile.customer_phone || '');
        setCustomerEmail(profile.customer_email || '');
        setCustomerAddress(profile.customer_address || '');
        setCustomerGst(profile.customer_gst || '');
        setIsGstBill(!!profile.is_gst_bill);
        setNumberOfPerson(Number(profile.number_of_person) > 0 ? Number(profile.number_of_person) : 1);
        setCaptainId(profile.captain_id || '');
        setOrderNotes(profile.notes || '');
    };

    const handleCustomerPhoneLookup = async (phoneInput?: string) => {
        const phone = (phoneInput ?? customerPhone ?? '').trim();
        if (!restaurant?.id || phone.length < 6) return;
        if (phone === lastCustomerLookupPhoneRef.current) return;

        lastCustomerLookupPhoneRef.current = phone;

        try {
            const response = await getOrders(restaurant.id, {
                customer_phone: phone,
                limit: 1,
                sort_by: 'created_at',
                sort_order: 'desc'
            });

            const match = response.data?.[0];
            if (!match) return;

            if (!customerName?.trim()) setCustomerName(match.customer_name || "");
            if (!customerEmail?.trim()) setCustomerEmail(match.customer_email || "");
            if (!customerAddress?.trim()) setCustomerAddress(match.customer_address || "");
            if (!customerGst?.trim() && match.customer_gst) {
                setCustomerGst((match.customer_gst || "").toUpperCase());
            }
            if (!isGstBill && (match as any).is_gst_bill) {
                setIsGstBill(true);
            }
        } catch (error) {
            console.error("Customer lookup failed:", error);
        }
    };

    useEffect(() => {
        if (restaurant?.id && selectedCategoryId) {
            loadMenuItems(selectedCategoryId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedCategoryId]); // Only trigger when category changes

    // Filter items based on search query
    useEffect(() => {
        if (searchQuery.trim()) {
            const filtered = allMenuItems.filter(item =>
                item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.code?.toLowerCase().includes(searchQuery.toLowerCase())
            );
            setFilteredItems(filtered);
        } else {
            setFilteredItems([]);
        }
    }, [searchQuery, allMenuItems]);

    // ✅ Common function to check if order has active items and redirect if not
    const checkAndRedirectIfNoActiveItems = async (orderIdToCheck?: string) => {
        const targetOrderId = orderIdToCheck || existingOrderId;
        // Only check if we have an order id
        if (!targetOrderId) return;

        try {
            console.log('🎯 [REDIRECT-CHECK] Checking for active items in order:', targetOrderId);

            // Check if there are any active items in the database
            const { data: activeItems } = await supabase
                .from('pos_order_items')
                .select('id, quantity, is_cancelled')
                .eq('order_id', targetOrderId)
                .eq('is_cancelled', false)
                .gt('quantity', 0);

            console.log('🎯 [REDIRECT-CHECK] Active items found:', activeItems?.length || 0);

            // If no active items, update table status and redirect
            if (!activeItems || activeItems.length === 0) {
                console.log('🎯 [REDIRECT-CHECK] No active items in database');

                // ✅ Update table status to AVAILABLE from frontend
                if (selectedTable) {
                    console.log('🎯 [REDIRECT-CHECK] Updating table status to AVAILABLE:', selectedTable.table_number);

                    const { data: tableUpdateResult, error: tableUpdateError } = await supabase
                        .from('restaurant_tables')
                        .update({
                            status: 'AVAILABLE',
                            current_order_id: null,
                            occupied_at: null
                        })
                        .eq('id', selectedTable.id)
                        .eq('current_order_id', targetOrderId)
                        .select('id')
                        .maybeSingle();

                    if (tableUpdateError) {
                        console.error('🎯 [REDIRECT-CHECK] ❌ Error updating table:', tableUpdateError);
                    } else if (!tableUpdateResult) {
                        console.log('🎯 [REDIRECT-CHECK] ⏭️ Skipping table clear (table points to a different running order)');
                    } else {
                        console.log('🎯 [REDIRECT-CHECK] ✅ Table updated to AVAILABLE');

                        // Update localStorage cache immediately for instant navigation
                        if (restaurant?.id) {
                            updateTableInCache(restaurant.id, selectedTable.id, {
                                status: 'AVAILABLE',
                                current_order_id: null,
                                occupied_at: null
                            });
                            console.log('🎯 [REDIRECT-CHECK] ✅ Cache updated for table');
                        }
                    }
                }

                // Redirect to tables view
                console.log('🎯 [REDIRECT-CHECK] Redirecting to tables view...');
                toast({
                    title: "Table Available",
                    description: "No items remaining. Returning to table selection.",
                });

                // Small delay to ensure user sees the toast
                setTimeout(() => {
                    navigate('/pos/tables/view');
                }, 500);
            } else {
                console.log('🎯 [REDIRECT-CHECK] Active items exist, staying on page');
            }
        } catch (error) {
            console.error('🎯 [REDIRECT-CHECK] ❌ Error checking order items:', error);
        }
    };

    // Auto-save customer details to localStorage for persistence across refreshes
    useEffect(() => {
        const isSplitPersonContext = !!(orderMetadata?.is_split_bill && selectedSplitPerson);
        if (restaurant?.id && !isSplitPersonContext) {
            const customerData = {
                name: customerName,
                phone: customerPhone,
                email: customerEmail,
                address: customerAddress,
                gst: customerGst,
                isGstBill: isGstBill,
                captainId: captainId,
                notes: orderNotes,
                numberOfPerson: numberOfPerson
            };
            localStorage.setItem(`pos_customer_${restaurant?.id}_${tableId || 'walkin'}`, JSON.stringify(customerData));
        }
    }, [customerName, customerPhone, customerEmail, customerAddress, customerGst, captainId, orderNotes, numberOfPerson, restaurant?.id, tableId, orderMetadata?.is_split_bill, selectedSplitPerson]);

    // Load persisted customer details on table/restaurant change
    useEffect(() => {
        const isSplitPersonContext = !!(orderMetadata?.is_split_bill && selectedSplitPerson);
        if (restaurant?.id && !existingOrderId && !isSplitPersonContext) {
            const saved = localStorage.getItem(`pos_customer_${restaurant.id}_${tableId || 'walkin'}`);
            if (saved) {
                try {
                    const data = JSON.parse(saved);
                    setCustomerName(data.name || "");
                    setCustomerPhone(data.phone || "");
                    setCustomerEmail(data.email || "");
                    setCustomerAddress(data.address || "");
                    setCustomerGst(data.gst || "");
                    setIsGstBill(data.isGstBill || false);
                    setCaptainId(data.captainId || "");
                    setOrderNotes(data.notes || "");
                    if (data.numberOfPerson) setNumberOfPerson(data.numberOfPerson);
                } catch (e) {
                    console.error("Error parsing saved customer data", e);
                }
            }
        }
    }, [restaurant?.id, tableId, existingOrderId, orderMetadata?.is_split_bill, selectedSplitPerson]);

    useEffect(() => {
        if (!orderMetadata?.is_split_bill || !selectedSplitPerson) {
            setSplitPersonBaseline(null);
            setSplitPersonDirty(false);
            return;
        }

        const profile = buildSplitPersonProfile(orderMetadata, selectedSplitPerson);
        if (!profile) return;

        applySplitPersonProfileToForm(profile);
        setSplitPersonBaseline(profile);
        setSplitPersonDirty(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedSplitPerson, orderMetadata?.id, orderMetadata?.split_config, orderMetadata?.pos_bills]);

    useEffect(() => {
        if (!orderMetadata?.is_split_bill || !selectedSplitPerson || !splitPersonBaseline) {
            if (splitPersonDirty) setSplitPersonDirty(false);
            return;
        }

        const current = getCurrentSplitProfileSnapshot();
        const isChanged =
            current.customer_name !== splitPersonBaseline.customer_name ||
            current.customer_phone !== splitPersonBaseline.customer_phone ||
            current.customer_email !== splitPersonBaseline.customer_email ||
            current.customer_address !== splitPersonBaseline.customer_address ||
            current.customer_gst !== splitPersonBaseline.customer_gst ||
            current.is_gst_bill !== splitPersonBaseline.is_gst_bill ||
            current.number_of_person !== splitPersonBaseline.number_of_person ||
            current.captain_id !== splitPersonBaseline.captain_id ||
            current.notes !== splitPersonBaseline.notes;

        if (isChanged !== splitPersonDirty) {
            setSplitPersonDirty(isChanged);
        }
    }, [
        orderMetadata?.is_split_bill,
        selectedSplitPerson,
        splitPersonBaseline,
        customerName,
        customerPhone,
        customerEmail,
        customerAddress,
        customerGst,
        isGstBill,
        numberOfPerson,
        captainId,
        orderNotes,
        splitPersonDirty
    ]);


    // Keyboard shortcuts for search
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Ctrl+F or Ctrl+K to focus search
            if ((e.ctrlKey && (e.key === 'f' || e.key === 'k')) || e.key === 'F3') {
                e.preventDefault();
                searchInputRef?.focus();
            }
            // Escape to clear search
            if (e.key === 'Escape' && searchQuery) {
                setSearchQuery('');
                searchInputRef?.blur();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [searchInputRef, searchQuery]);

    useEffect(() => {
        if (tableId && allTables.length > 0) {
            const table = allTables.find(t => t.id === tableId);
            if (table) {
                // Determine if this is a genuine table navigation (URL change)
                const isTableNavigation = tableId !== prevTableIdRef.current;

                if (isTableNavigation) {
                    console.log(`📌 [NAV] Table changed from ${prevTableIdRef.current} to ${tableId} - Checking if reset needed`);

                    const orderIdInUrl = searchParams.get('orderId');
                    const viewFullOrder = searchParams.get('viewFullOrder') === 'true';
                    const actionParam = searchParams.get('action');
                    const isOrderLoading = viewFullOrder || actionParam === 'pay' || orderIdInUrl;

                    if (!isOrderLoading) {
                        console.log(`📌 [NAV] Resetting state for fresh table ${tableId}`);
                        // Clear cart when changing tables WITHOUT an order link
                        setCart([]);
                        setExistingOrderId(null);
                        setExistingOrderItems([]);
                        setAllOrderItems([]);
                    } else {
                        console.log(`📌 [NAV] Preserving state/loading for table ${tableId} because Order in URL`);
                    }

                    // Update the ref to current table
                    prevTableIdRef.current = tableId;
                } else {
                    // console.log(`📌 [SYNC] Table metadata update for ${table.table_number} - Preserving cart state`);
                }

                setSelectedTable(table);
                setTableNumber(table.table_number);
                setOrderType("DINE_IN");

                // If this wasn't a navigation (just a metadata sync from socket), we don't need to reload the order
                if (!isTableNavigation) return;

                // Check if newOrder parameter is set (force new order, don't load existing)
                const newOrderParam = searchParams.get('newOrder');
                if (newOrderParam === 'true') {
                    console.log(`📋 newOrder = true - skipping existing order load for table ${table.table_number}`);
                    return; // Skip loading existing order
                }

                // If orderId is explicitly provided in URL, we don't need to discover it
                // This prevents clearing the cart that might already be loading from the orderId useEffect
                const orderIdParam = searchParams.get('orderId');
                if (orderIdParam) {
                    // Preserve linked order context so "View Full Order" stays actionable.
                    setExistingOrderId(orderIdParam);
                    console.log(`📋 orderId provided in URL - linked to table ${table.table_number} `);
                    return;
                }

                // Directly query for active order on this table (bypass cache)
                const loadActiveOrderForTable = async () => {
                    try {
                        // First priority: trust table.current_order_id from table state.
                        if (table.current_order_id) {
                            const { data: currentTableOrder, error: currentTableOrderError } = await supabase
                                .from('pos_orders')
                                .select('id, status')
                                .eq('id', table.current_order_id)
                                .in('status', ['PENDING', 'IN_PROGRESS', 'RUNNING', 'BILLING'])
                                .maybeSingle();

                            if (currentTableOrder && !currentTableOrderError) {
                                console.log(`📋 Using table.current_order_id for table ${table.table_number}: ${currentTableOrder.id} (${currentTableOrder.status})`);
                                const viewFullOrder = searchParams.get('viewFullOrder') === 'true';
                                if (viewFullOrder) {
                                    loadFullOrderToCart(currentTableOrder.id);
                                } else {
                                    setExistingOrderId(currentTableOrder.id);
                                }
                                return;
                            }
                        }

                        // Fallback: pick active running order on table, excluding billing history.
                        const { data: activeOrder, error } = await supabase
                            .from('pos_orders')
                            .select('id, status')
                            .eq('table_id', tableId)
                            .in('status', ['PENDING', 'IN_PROGRESS', 'RUNNING'])
                            .order('updated_at', { ascending: false })
                            .order('created_at', { ascending: false })
                            .limit(1)
                            .maybeSingle();

                        if (activeOrder && !error) {
                            console.log(`📋 Found active order for table ${table.table_number}: ${activeOrder.id} (${activeOrder.status})`);
                            const viewFullOrder = searchParams.get('viewFullOrder') === 'true';
                            if (viewFullOrder) {
                                loadFullOrderToCart(activeOrder.id);
                            } else {
                                setExistingOrderId(activeOrder.id);
                            }
                        } else {
                            console.log(`📋 No active running order for table ${table.table_number} - opening fresh order`);
                        }
                    } catch (err) {
                        console.log(`📋 No active order for table ${table.table_number} - opening fresh order`);
                    }
                };

                loadActiveOrderForTable();
            }
        }
    }, [tableId, allTables, searchParams]);

    // Auto-sync displayed items when allMenuItems or selectedCategoryId changes
    // This fixes the stale closure issue where socket event handlers update allMenuItems
    // but the displayed items don't refresh
    useEffect(() => {
        if (selectedCategoryId && allMenuItems.length > 0) {
            // ✅ Filter for current category AND active items only
            const categoryItems = allMenuItems.filter(item =>
                item.category_id === selectedCategoryId && item.is_active
            );
            const sortedItems = [...categoryItems].sort((a, b) => a.display_order - b.display_order);

            console.log(`⚡[AUTO - SYNC] Triggered for category ${selectedCategoryId}`);
            console.log(`⚡[AUTO - SYNC] Total items in allMenuItems: ${allMenuItems.length} `);
            console.log(`⚡[AUTO - SYNC] Active items for this category: ${categoryItems.length} `);
            console.log(`⚡[AUTO - SYNC] First 3 items: `, sortedItems.slice(0, 3).map(i => ({
                name: i.name,
                is_active: i.is_active,
                base_price: i.base_price
            })));

            setItems(sortedItems);
            setItemsVersion(prev => prev + 1); // Force re-render

            console.log(`⚡[AUTO - SYNC] ✅ Updated items state with ${sortedItems.length} active items`);
        }
    }, [allMenuItems, selectedCategoryId]);

    // Socket.IO for real-time menu updates
    useEffect(() => {
        if (!restaurant?.id) return;

        console.log('🔍 DEBUG: socketService type:', typeof socketService);
        console.log('🔍 DEBUG: socketService value:', socketService);

        if (!socketService) {
            console.warn('⚠️ Socket service is not available');
            return;
        }

        // Auto-update displayed items when allMenuItems or selectedCategoryId changes
        // This ensures socket events that update allMenuItems automatically refresh the UI
        // Note: This logic is already handled in the main useEffect hooks at the top of the component

        console.log('🔌 Setting up Socket.IO for menu updates');
        const socket = socketService.connect(restaurant.id);

        if (!socket) {
            console.warn('⚠️ Failed to initialize socket connection');
            return;
        }

        // Handler for item_edit event
        const handleItemEdit = (payload: any) => {
            console.log('⚡ item_edit event received:', payload);
            const itemId = payload.item_id || payload.id;
            if (!itemId) return;

            setAllMenuItems(prevItems => {
                console.log(`🔍 Searching for item ${itemId} in ${prevItems.length} items`);
                const foundItem = prevItems.find(item => item.id === itemId);
                console.log(`🔍 Item found: `, foundItem ? `Yes - ${foundItem.name} ` : 'No');

                const updatedItems = prevItems.map(item => {
                    if (item.id === itemId) {
                        const updatedItem = { ...item };
                        if (payload.name !== undefined) updatedItem.name = payload.name;
                        if (payload.code !== undefined) updatedItem.code = payload.code;
                        if (payload.short_name !== undefined) updatedItem.short_name = payload.short_name;
                        if (payload.description !== undefined) updatedItem.description = payload.description;
                        if (payload.base_price !== undefined) updatedItem.base_price = payload.base_price;
                        if (payload.food_type !== undefined) updatedItem.food_type = payload.food_type;
                        if (payload.image_url !== undefined) updatedItem.image_url = payload.image_url;
                        if (payload.is_available !== undefined) updatedItem.is_active = payload.is_available;
                        if (payload.department_id !== undefined) updatedItem.department_id = payload.department_id;
                        console.log('✅ Updated item in allMenuItems:', updatedItem.name, 'is_active:', updatedItem.is_active);
                        return updatedItem;
                    }
                    return item;
                });

                console.log(`📊 Returning ${updatedItems.length} items(changed: ${updatedItems !== prevItems})`);
                return updatedItems;
            });
        };

        // Handler for item_add event
        const handleItemAdd = (payload: any) => {
            console.log('⚡ item_add event received:', payload);
            const itemId = payload.item_id || payload.id;
            if (!itemId) return;

            setAllMenuItems(prevItems => {
                const exists = prevItems.find(item => item.id === itemId);
                if (exists) {
                    console.log('⚠️ Item already exists, treating as edit');
                    // Item already exists, treat as edit
                    handleItemEdit(payload);
                    return prevItems;
                }

                // Create new item object
                const newItem: MenuItem = {
                    id: itemId,
                    restaurant_id: restaurant.id,
                    category_id: payload.category_id,
                    name: payload.name || '',
                    short_name: payload.short_name || null,
                    code: payload.code || null,
                    description: payload.description || null,
                    image_url: payload.image_url || null,
                    base_price: payload.base_price || 0,
                    food_type: payload.food_type || 'VEG',
                    is_active: payload.is_available !== undefined ? payload.is_available : true,
                    department_id: payload.department_id || null,
                    is_open_item: payload.is_open_item || false,
                    variants: payload.variants || [],
                    addons: payload.addons || [],
                    display_order: 0,
                    is_bestseller: false,
                    is_new: false,
                    is_recommended: false,
                    preparation_time_minutes: 15,
                    calories: null,
                    tags: [],
                    is_deleted: false
                };

                console.log('✅ Added new item to allMenuItems:', newItem.name);
                return [...prevItems, newItem];
            });
        };

        // Handler for item_remove event (supports both object and string format)
        const handleItemRemove = (payload: any) => {
            console.log('⚡ item_remove event received:', payload);
            const itemId = typeof payload === 'string' ? payload : (payload.item_id || payload.id);
            if (!itemId) return;

            setAllMenuItems(prevItems => {
                const removedItem = prevItems.find(item => item.id === itemId);
                if (removedItem) {
                    console.log('✅ Removed item from allMenuItems:', removedItem.name);
                }
                return prevItems.filter(item => item.id !== itemId);
            });
        };

        // Handler for item_active event
        const handleItemActive = (payload: any) => {
            console.log('⚡ item_active event received:', payload);
            const itemId = typeof payload === 'string' ? payload : (payload.item_id || payload.id);
            if (!itemId) return;

            setAllMenuItems(prevItems => {
                return prevItems.map(item => {
                    if (item.id === itemId) {
                        console.log('✅ Activated item in allMenuItems:', item.name);
                        return { ...item, is_active: true };
                    }
                    return item;
                });
            });
        };

        // Handler for item_inactive event
        const handleItemInactive = (payload: any) => {
            console.log('⚡ item_inactive event received:', payload);
            const itemId = typeof payload === 'string' ? payload : (payload.item_id || payload.id);
            if (!itemId) return;

            setAllMenuItems(prevItems => {
                console.log(`🔍[INACTIVE] Searching for item ${itemId} in ${prevItems.length} items`);
                const foundItem = prevItems.find(item => item.id === itemId);
                console.log(`🔍[INACTIVE] Item found: `, foundItem ? `Yes - ${foundItem.name} (currently active: ${foundItem.is_active})` : 'No');

                const updatedItems = prevItems.map(item => {
                    if (item.id === itemId) {
                        console.log('✅ Deactivated item in allMenuItems:', item.name, '(was active:', item.is_active, ')');
                        return { ...item, is_active: false };
                    }
                    return item;
                });

                console.log(`📊[INACTIVE] Returning ${updatedItems.length} items`);
                return updatedItems;
            });
        };

        // Handler for category_edit event
        const handleCategoryEdit = (payload: any) => {
            console.log('⚡ category_edit event received:', payload);
            const categoryId = payload.id || payload.category_id;
            if (!categoryId) {
                console.error('❌ DEBUG: category_edit missing ID');
                return;
            }

            setCategories(prevCategories => {
                const exists = prevCategories.find(c => c.id === categoryId);
                console.log('DEBUG: Processing edit for category', categoryId, 'Exists in state:', !!exists);

                if (!exists) {
                    console.warn('⚠️ DEBUG: Edited category not found in state, triggering menu refresh to fetch it');
                    // If we receive an edit for a category we don't have (e.g. it was inactive), reload to get it.
                    loadMenuData(true);
                    return prevCategories;
                }

                const updatedCategories = prevCategories.map(category => {
                    if (category.id === categoryId) {
                        const updatedCategory = { ...category };
                        if (payload.name !== undefined) updatedCategory.name = payload.name;
                        if (payload.code !== undefined) updatedCategory.code = payload.code;
                        if (payload.description !== undefined) updatedCategory.description = payload.description;
                        if (payload.image_url !== undefined) updatedCategory.image_url = payload.image_url;
                        if (payload.display_order !== undefined) updatedCategory.display_order = payload.display_order;
                        if (payload.department_id !== undefined) updatedCategory.department_id = payload.department_id;
                        if (payload.is_active !== undefined) updatedCategory.is_active = payload.is_active;
                        return updatedCategory;
                    }
                    return category;
                });

                // Re-sort by display_order
                const sortedCategories = [...updatedCategories].sort((a, b) => a.display_order - b.display_order);

                // Update localStorage cache
                if (restaurant?.id) {
                    const cacheKey = `menu_${restaurant.id} `;
                    const cached = localStorage.getItem(cacheKey);
                    if (cached) {
                        try {
                            const parsedCache = JSON.parse(cached);
                            parsedCache.categories = sortedCategories;
                            parsedCache.timestamp = Date.now();
                            localStorage.setItem(cacheKey, JSON.stringify(parsedCache));
                        } catch (e) {
                            console.error('Error updating menu cache:', e);
                        }
                    }
                }

                return sortedCategories;
            });
        };

        // Handler for category_add event
        const handleCategoryAdd = (payload: any) => {
            console.log('⚡ category_add event received:', payload);
            const categoryId = payload.id || payload.category_id;
            if (!categoryId) {
                console.error('❌ DEBUG: category_add missing ID');
                return;
            }

            setCategories(prevCategories => {
                // Check if category already exists
                const exists = prevCategories.find(c => c.id === categoryId);
                if (exists) {
                    // Category exists, treat as edit/update
                    console.log('DEBUG: Added category already exists, updating properties');
                    const updatedCategories = prevCategories.map(category => {
                        if (category.id === categoryId) {
                            return { ...category, ...payload };
                        }
                        return category;
                    });
                    const sortedCategories = [...updatedCategories].sort((a, b) => a.display_order - b.display_order);
                    return sortedCategories;
                }

                // Add new category
                console.log('DEBUG: Adding new category to state:', payload.name);
                const newCategory: MenuCategory = {
                    id: categoryId,
                    restaurant_id: restaurant.id,
                    name: payload.name || 'New Category',
                    code: payload.code || null,
                    description: payload.description || null,
                    image_url: payload.image_url || null,
                    display_order: payload.display_order || 0,
                    department_id: payload.department_id || null,
                    is_food: payload.is_food !== undefined ? payload.is_food : true,
                    is_veg: payload.is_veg !== undefined ? payload.is_veg : true,
                    is_active: payload.is_active !== undefined ? payload.is_active : true,
                    is_deleted: false,
                    available_from: payload.available_from || null,
                    available_until: payload.available_until || null,
                    available_days: payload.available_days || null
                };

                const updatedCategories = [...prevCategories, newCategory];
                const sortedCategories = updatedCategories.sort((a, b) => a.display_order - b.display_order);

                // Update localStorage cache
                if (restaurant?.id) {
                    const cacheKey = `menu_${restaurant.id} `;
                    const cached = localStorage.getItem(cacheKey);
                    if (cached) {
                        try {
                            const parsedCache = JSON.parse(cached);
                            parsedCache.categories = sortedCategories;
                            parsedCache.timestamp = Date.now();
                            localStorage.setItem(cacheKey, JSON.stringify(parsedCache));
                        } catch (e) {
                            console.error('Error updating menu cache:', e);
                        }
                    }
                }

                return sortedCategories;
            });
        };

        // Handler for category_remove event
        const handleCategoryRemove = (payload: any) => {
            console.log('⚡ category_remove event received:', payload);
            const categoryId = typeof payload === 'string' ? payload : (payload.id || payload.category_id);
            if (!categoryId) return;

            setCategories(prevCategories => {
                const updatedCategories = prevCategories.filter(c => c.id !== categoryId);

                // Update localStorage cache
                if (restaurant?.id) {
                    const cacheKey = `menu_${restaurant.id} `;
                    const cached = localStorage.getItem(cacheKey);
                    if (cached) {
                        try {
                            const parsedCache = JSON.parse(cached);
                            parsedCache.categories = updatedCategories;
                            parsedCache.timestamp = Date.now();
                            localStorage.setItem(cacheKey, JSON.stringify(parsedCache));
                        } catch (e) {
                            console.error('Error updating menu cache:', e);
                        }
                    }
                }

                // If removed category was selected, select first available category
                if (selectedCategoryId === categoryId && updatedCategories.length > 0) {
                    setSelectedCategoryId(updatedCategories[0].id);
                }

                return updatedCategories;
            });
        };

        // Handler for category_active event
        const handleCategoryActive = (payload: any) => {
            console.log('⚡ category_active event received:', payload);
            const categoryId = typeof payload === 'string' ? payload : (payload.id || payload.category_id);
            if (!categoryId) return;

            setCategories(prevCategories => {
                // Check if category already exists
                const exists = prevCategories.find(c => c.id === categoryId);
                if (exists) {
                    console.log('DEBUG: Activating existing category');
                    // Update existing category
                    const updatedCategories = prevCategories.map(c =>
                        c.id === categoryId ? { ...c, is_active: true } : c
                    );

                    // Update localStorage cache
                    if (restaurant?.id) {
                        const cacheKey = `menu_${restaurant.id} `;
                        const cached = localStorage.getItem(cacheKey);
                        if (cached) {
                            try {
                                const parsedCache = JSON.parse(cached);
                                parsedCache.categories = updatedCategories;
                                parsedCache.timestamp = Date.now();
                                localStorage.setItem(cacheKey, JSON.stringify(parsedCache));
                            } catch (e) {
                                console.error('Error updating menu cache:', e);
                            }
                        }
                    }

                    return updatedCategories;
                } else {
                    console.warn('⚠️ DEBUG: Activating missing category, triggering full menu refresh to fetch it');
                    // Ensure the category appears by reloading data from server
                    loadMenuData(true);
                    return prevCategories;
                }
            });
        };

        // Handler for category_inactive event
        const handleCategoryInactive = (payload: any) => {
            console.log('⚡ category_inactive event received:', payload);
            const categoryId = typeof payload === 'string' ? payload : (payload.id || payload.category_id);
            if (!categoryId) return;

            setCategories(prevCategories => {
                const exists = prevCategories.find(c => c.id === categoryId);
                console.log('DEBUG: Deactivating category', categoryId, 'Exists in state:', !!exists);

                // Mark category as inactive instead of removing it
                const updatedCategories = prevCategories.map(c =>
                    c.id === categoryId ? { ...c, is_active: false } : c
                );

                // Update localStorage cache
                if (restaurant?.id) {
                    const cacheKey = `menu_${restaurant.id} `;
                    const cached = localStorage.getItem(cacheKey);
                    if (cached) {
                        try {
                            const parsedCache = JSON.parse(cached);
                            parsedCache.categories = updatedCategories;
                            parsedCache.timestamp = Date.now();
                            localStorage.setItem(cacheKey, JSON.stringify(parsedCache));
                        } catch (e) {
                            console.error('Error updating menu cache:', e);
                        }
                    }
                }

                return updatedCategories;
            });
        };

        // Handler for order-updated event (when order is moved, merged, or cancelled)
        const handleOrderUpdated = async (payload: any) => {
            console.log('⚡ order-updated event received:', payload);

            // Robust extraction of order ID
            const updatedOrderId = payload.orderId || payload.id || payload.order?.id;
            const currentOrderId = existingOrderId;

            if (updatedOrderId && updatedOrderId === currentOrderId) {
                console.log('🔄 Current order updated, syncing items...');

                // 1. If payload contains newItems, add them immediately
                if (payload.newItems && Array.isArray(payload.newItems)) {
                    console.log(`🆕 [SILENT-SYNC] Processing ${payload.newItems.length} new items from payload`);

                    const mappedNewItems = payload.newItems.map((ci: any) => {
                        const itemId = ci.item_id || ci.menu_item_id || ci.id;
                        const menuItem = allMenuItems.find(mi => mi.id === itemId);
                        if (!menuItem) return null;

                        const isOpenItem = ci.is_open_item || false;
                        const displayName = isOpenItem && ci.custom_name ? ci.custom_name : ci.item_name || menuItem.name;
                        const displayPrice = isOpenItem && ci.custom_price ? ci.custom_price : ci.unit_price || menuItem.base_price;
                        const variant = ci.variant_name ? menuItem.variants?.find(v => v.name === ci.variant_name) : undefined;

                        const priceSignature = !isOpenItem ? getPriceChangeSignatureFromServerItem(ci) : undefined;
                        const cartId = isOpenItem && ci.id
                            ? `db_${ci.id}`
                            : generateCartItemId(menuItem.id, variant?.id, undefined, priceSignature);
                        const qty = Number(ci.quantity) || 0;
                        const sourceOrderItemIds: string[] = Array.isArray(ci.order_item_ids)
                            ? ci.order_item_ids.filter(Boolean)
                            : (ci.id ? [ci.id] : []);

                        const base: CartItem = {
                            id: cartId,
                            item: { ...menuItem, name: displayName, base_price: displayPrice },
                            variant: variant || undefined,
                            addons: [],
                            quantity: qty,
                            isExisting: true,
                            sentQuantity: qty,
                            orderItemId: sourceOrderItemIds[0],
                            orderItemIds: sourceOrderItemIds,
                            is_open_item: isOpenItem,
                            notes: ci.instructions || undefined
                        };
                        return base;
                    }).filter(Boolean) as CartItem[];

                    if (mappedNewItems.length > 0) {
                        setCart(prevCart => {
                            const newItemIds = new Set(
                                mappedNewItems.flatMap(ni => (ni.orderItemIds && ni.orderItemIds.length > 0)
                                    ? ni.orderItemIds
                                    : (ni.orderItemId ? [ni.orderItemId] : []))
                            );
                            const filteredPrev = prevCart.filter(item => {
                                const itemIds = (item.orderItemIds && item.orderItemIds.length > 0)
                                    ? item.orderItemIds
                                    : (item.orderItemId ? [item.orderItemId] : []);
                                if (itemIds.length === 0) return true;
                                return !itemIds.some(id => newItemIds.has(id));
                            });
                            return [...filteredPrev, ...mappedNewItems];
                        });
                    }
                }

                try {
                    const { getOrderSummary } = await import('@/services/posApi');
                    const res = await getOrderSummary(updatedOrderId);

                    if (res.success && res.data && Array.isArray(res.data.combinedItems)) {
                        const combined = res.data.combinedItems as any[];

                        // Map server items to CartItem format
                        const serverCartItems = combined.map((ci: any) => {
                            const itemId = ci.item_id || ci.menu_item_id || ci.id;
                            const menuItem = allMenuItems.find(mi => mi.id === itemId);
                            if (!menuItem) return null;

                            const isOpenItem = ci.is_open_item || false;
                            const displayName = isOpenItem && ci.custom_name ? ci.custom_name : ci.item_name || menuItem.name;
                            const displayPrice = isOpenItem && ci.custom_price ? ci.custom_price : ci.unit_price || menuItem.base_price;
                            const variant = ci.variant_name ? menuItem.variants?.find(v => v.name === ci.variant_name) : undefined;

                            const priceSignature = !isOpenItem ? getPriceChangeSignatureFromServerItem(ci) : undefined;
                            const cartId = isOpenItem && ci.id
                                ? `db_${ci.id}`
                                : generateCartItemId(menuItem.id, variant?.id, undefined, priceSignature);
                            const qty = Number(ci.quantity) || 0;
                            const sourceOrderItemIds: string[] = Array.isArray(ci.order_item_ids)
                                ? ci.order_item_ids.filter(Boolean)
                                : (ci.id ? [ci.id] : []);

                            const base: CartItem = {
                                id: cartId,
                                item: { ...menuItem, name: displayName, base_price: displayPrice },
                                variant: variant || undefined,
                                addons: [],
                                quantity: qty,
                                isExisting: true,
                                sentQuantity: qty,
                                orderItemId: sourceOrderItemIds[0],
                                orderItemIds: sourceOrderItemIds,
                                is_open_item: isOpenItem,
                                notes: ci.instructions || undefined
                            };
                            if (ci.price_change_reason || ci.original_unit_price != null) {
                                (base as CartItem).priceOverride = displayPrice;
                                (base as CartItem).priceChangeReason = ci.price_change_reason || undefined;
                                (base as CartItem).originalUnitPrice = ci.original_unit_price;
                            }
                            return base;
                        }).filter(Boolean) as CartItem[];

                        // SILENT MERGE: Preservation of local unsaved items and syncing server items
                        setCart(prevCart => {
                            const unsavedItems = prevCart.filter(item => !item.isExisting);
                            console.log(`🔄 [SILENT-SYNC] Final merge: ${serverCartItems.length} server items, ${unsavedItems.length} unsaved local items`);
                            return [...unsavedItems, ...serverCartItems];
                        });

                        setAllOrderItems(res.data.items || []);
                    }
                } catch (loadError) {
                    console.error('❌ Error in silent order sync:', loadError);
                }
            }
        };

        // Handler for table-updated event (when table status changes)
        const handleTableUpdated = async (payload: any) => {
            console.log('⚡ table-updated event received:', payload);
            const currentTable = selectedTable; // Capture current value
            const currentOrderId = existingOrderId; // Capture current value
            const tableId = payload.tableId || payload.table_id;
            const normalizedOrderId = payload.current_order_id !== undefined
                ? payload.current_order_id
                : (payload.orderId ?? null);


            // Update both cache formats for proper sync
            if (restaurant?.id && tableId) {
                // Update new hierarchical cache format
                updateTableInCache(restaurant.id, tableId, {
                    status: payload.status,
                    current_order_id: normalizedOrderId,
                    occupied_at: payload.status === 'OCCUPIED' ? new Date().toISOString() : null,
                    current_order: normalizedOrderId ? { id: normalizedOrderId, total_amount: 0 } : null
                });
                console.log(`✅ Updated table cache for ${tableId}: ${payload.status}`);

                // Also update old flat cache format for POSTerminal's allTables state
                const cacheKey = `tables_${restaurant.id}`;
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    try {
                        const { tables, timestamp } = JSON.parse(cached);
                        const updatedTables = tables.map((t: RestaurantTable) => {
                            if (t.id === tableId) {
                                return {
                                    ...t,
                                    status: payload.status,
                                    current_order_id: normalizedOrderId,
                                    occupied_at: payload.status === 'OCCUPIED' ? (t.occupied_at || new Date().toISOString()) : null,
                                };
                            }
                            return t;
                        });
                        localStorage.setItem(cacheKey, JSON.stringify({ tables: updatedTables, timestamp }));
                        setAllTables(updatedTables);
                    } catch (e) {
                        console.error('Error updating cached tables:', e);
                    }
                }
            }

            // If current table becomes AVAILABLE and we have an order, check if order is empty
            if (currentTable && tableId === currentTable.id) {
                if (payload.status === 'AVAILABLE' && normalizedOrderId === null) {
                    console.log('🔄 Current table became AVAILABLE, clearing cart...');

                    // Clear cart and order if table is now available
                    if (currentOrderId) {
                        setCart([]);
                        setExistingOrderId(null);
                        setExistingOrderItems([]);
                        toast({
                            title: "Table Available",
                            description: "Table is now available. Order has been moved or cancelled.",
                            duration: 3000
                        });
                    }
                } else if (payload.status === 'OCCUPIED' && normalizedOrderId) {
                    // Table is now occupied with a different order
                    // If we have the old order, refresh to see if it still exists
                    if (currentOrderId && normalizedOrderId !== currentOrderId) {
                        console.log('🔄 Table now has different order, checking current order...');
                        await handleOrderUpdated({ orderId: currentOrderId });
                    }
                }
            }
        };

        // Set up listeners
        const setupListeners = () => {
            if (socketService.isConnected()) {
                console.log('🔌  DEBUG: setupListeners starting for restaurant:', restaurant.id);

                socketService.on('item_edit', handleItemEdit);
                socketService.on('item_add', handleItemAdd);
                socketService.on('item_remove', handleItemRemove);
                socketService.on('item_active', handleItemActive);
                socketService.on('item_inactive', handleItemInactive);

                console.log('🔌  DEBUG: Registering category listeners...');
                socketService.on('category_edit', handleCategoryEdit);
                socketService.on('category_add', handleCategoryAdd);
                socketService.on('category_remove', handleCategoryRemove);
                socketService.on('category_active', handleCategoryActive);
                socketService.on('category_inactive', handleCategoryInactive);

                // Register order and table update listeners
                console.log('🔌  DEBUG: Registering order/table update listeners...');
                socketService.on('order-updated', handleOrderUpdated);
                socketService.on('table-updated', handleTableUpdated);

                console.log('🔌  DEBUG: Menu update socket listeners set up COMPLETE - Ready for events');
            } else {
                console.warn('🔌  DEBUG: Socket NOT connected when setupListeners called');
            }
        };

        // Set up listeners immediately if already connected, otherwise wait for connection
        let connectHandler: (() => void) | null = null;
        if (socketService.isConnected()) {
            setupListeners();
        } else {
            connectHandler = setupListeners;
            socket.on('connect', connectHandler);
        }

        return () => {
            console.log('🔌  Cleaning up menu update Socket.IO listeners');
            if (connectHandler) {
                socket.off('connect', connectHandler);
            }
            if (socketService) {
                socketService.off('item_edit', handleItemEdit);
                socketService.off('item_add', handleItemAdd);
                socketService.off('item_remove', handleItemRemove);
                socketService.off('item_active', handleItemActive);
                socketService.off('item_inactive', handleItemInactive);
                socketService.off('category_edit', handleCategoryEdit);
                socketService.off('category_add', handleCategoryAdd);
                socketService.off('category_remove', handleCategoryRemove);
                socketService.off('category_active', handleCategoryActive);
                socketService.off('category_inactive', handleCategoryInactive);
                socketService.off('order-updated', handleOrderUpdated);
                socketService.off('table-updated', handleTableUpdated);
            }
        };
    }, [restaurant?.id, existingOrderId, selectedTable?.id, allMenuItems, toast]); // Include dependencies for order/table handlers

    // Helper function to get current user ID
    const getCurrentUserId = async (): Promise<string | null> => {
        try {
            const { data: { user }, error } = await supabase.auth.getUser();
            if (error || !user) {
                console.warn('⚠️ Could not get current user ID:', error);
                return null;
            }
            return user.id;
        } catch (error) {
            console.error('❌ Error getting user ID:', error);
            return null;
        }
    };

    // ... (Keep existing helper functions: loadRestaurant, loadTables, calculations, addToCart, etc.) ...
    const loadCaptains = async () => {
        if (!restaurant?.id) return;
        try {
            const response = await getCaptainsAndWaiters(restaurant.id);
            if (response.success && response.data) {
                setAvailableCaptains(response.data);
            }
        } catch (error) {
            console.error('Error loading captains:', error);
        }
    };

    const loadMasterNotes = async () => {
        if (!restaurant?.id) return;
        try {
            const { data } = await supabase
                .from('notes_master')
                .select('*')
                .eq('restaurant_id', restaurant.id)
                .eq('is_active', true)
                .order('content');
            if (data) setMasterNotes(data);
        } catch (error) {
            console.error('Error loading master notes:', error);
        }
    };

    // Load KOTs for the current order
    const loadKOTs = async () => {
        if (!existingOrderId) {
            console.warn('⚠️ No order ID to load KOTs for');
            return;
        }

        setLoadingKOTs(true);
        try {
            console.log('🍳 Loading KOTs for order:', existingOrderId);
            const response = await getOrderKOTs(existingOrderId);

            if (response.success && response.data) {
                // Filter out CANCEL ticket types
                const filteredKOTs = response.data.filter((kot: any) => kot.ticket_type !== 'CANCEL');
                setKots(filteredKOTs);
                console.log('✅ Loaded', filteredKOTs.length, 'KOTs');

                // Initialize editing state for all KOTs
                const initialEditState: Record<string, Record<string, number>> = {};
                filteredKOTs.forEach((kot: any) => {
                    initialEditState[kot.id] = {};
                    kot.items?.forEach((item: any) => {
                        const key = item.order_item_id;
                        initialEditState[kot.id][key] = item.quantity;
                    });
                });
                console.log('?? [LOAD-KOTS] Initializing editingKotItems:', initialEditState);
                setEditingKotItems(initialEditState);
            } else {
                console.error('❌ Failed to load KOTs:', response.error);
                toast({
                    title: "Error",
                    description: response.error || "Failed to load KOTs",
                    variant: "destructive"
                });
            }
        } catch (error) {
            console.error('❌ Error loading KOTs:', error);
            toast({
                title: "Error",
                description: "Failed to load KOTs",
                variant: "destructive"
            });
        } finally {
            setLoadingKOTs(false);
        }
    };

    // Save all KOT edits
    const saveAllKOTEdits = async () => {
        // ✅ Pre-save check: ensure at least 1 item survives after all edits
        let survivingItems = 0;
        for (const kot of kots) {
            const kotEdits = editingKotItems[kot.id] || {};
            for (const item of (kot.items || [])) {
                const key = item.order_item_id;
                if (!key) continue;
                const effectiveQty = kotEdits[key] !== undefined ? kotEdits[key] : (item.quantity || 0);
                if (effectiveQty > 0 && !item.is_cancelled) survivingItems++;
            }
        }
        if (survivingItems === 0) {
            toast({
                title: "⚠️ Cannot Save",
                description: "Saving would cancel all items. An order must have at least one item. Please keep at least one item or add a new one.",
                variant: "destructive",
                duration: 5000
            });
            return;
        }

        setSavingKOTs(true);
        try {

            console.log('?? [SAVE-KOTS] Starting save with editingKotItems:', editingKotItems);
            console.log('?? [SAVE-KOTS] Current KOTs:', kots.map(k => ({ id: k.id, number: k.kot_number, items: k.items.map(i => ({ name: i.item_name, qty: i.quantity, order_item_id: i.order_item_id })) })));
            console.log('💾 Saving all KOT edits...');

            // Process each KOT that has changes
            for (const kot of kots) {
                const kotEdits = editingKotItems[kot.id] || {};
                console.log('?? [SAVE-KOT] Processing KOT:', { kotId: kot.id, kotNumber: kot.kot_number });
                console.log('?? [SAVE-KOT] KOT edits:', kotEdits);
                console.log('?? [SAVE-KOT] KOT items:', kot.items.map((i: any) => ({ name: i.item_name, qty: i.quantity, order_item_id: i.order_item_id })));

                // Build updated items payload
                const updatedItems = kot.items.map((item: any) => {
                    if (!item.order_item_id) { console.error('Missing order_item_id:', item); return item; } const itemKey = item.order_item_id;
                    console.log('?? [SAVE-KOT] Item mapping:', { itemName: item.item_name, itemKey, originalQty: item.quantity, newQty: kotEdits[itemKey] ?? item.quantity, kotEdits: kotEdits[itemKey] });
                    const newQty = kotEdits[itemKey] ?? item.quantity;
                    const unitPrice = item.unit_price || 0;

                    // Calculate tax per unit from original values
                    const originalTax = item.tax_amount || 0;
                    const originalQty = item.quantity || 1;
                    const taxPerUnit = originalQty > 0 ? originalTax / originalQty : 0;

                    // Calculate new values
                    const lineTotal = unitPrice * newQty;
                    const taxAmount = taxPerUnit * newQty;
                    const totalAmount = lineTotal + taxAmount;

                    return {
                        ...item,
                        quantity: newQty,
                        line_total: lineTotal,
                        tax_amount: taxAmount,
                        total_amount: totalAmount
                    };
                });

                // Call updateKOT API
                const response = await updateKOT(kot.id, updatedItems, false, 'VIEW_KOT');

                if (!response.success) {
                    throw new Error(response.error || `Failed to update KOT #${kot.kot_number} `);
                }

                console.log(`✅ Saved KOT #${kot.kot_number} `);
            }

            toast({
                title: "Success",
                description: "All KOT edits saved successfully",
                duration: 3000
            });

            // Reload KOTs and cart to get updated data
            await loadKOTs();
            if (existingOrderId) {
                await loadFullOrderToCart(existingOrderId);
            }

        } catch (error: any) {
            console.error('❌ Error saving KOT edits:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to save KOT edits",
                variant: "destructive"
            });
        } finally {
            setSavingKOTs(false);
        }
    };

    // Save and print only modified KOTs
    const saveAndPrintModifiedKOTs = async () => {
        setSavingKOTs(true);
        try {
            console.log('🍳 Saving and printing modified KOTs...');

            const modifiedKOTIds: string[] = [];

            // Process each KOT and identify which ones were modified
            for (const kot of kots) {
                const kotEdits = editingKotItems[kot.id] || {};
                console.log('?? [SAVE-KOT] Processing KOT:', { kotId: kot.id, kotNumber: kot.kot_number });
                console.log('?? [SAVE-KOT] KOT edits:', kotEdits);
                console.log('?? [SAVE-KOT] KOT items:', kot.items.map((i: any) => ({ name: i.item_name, qty: i.quantity, order_item_id: i.order_item_id })));
                let hasChanges = false;

                // Check if any item quantity changed
                for (const item of kot.items) {
                    if (!item.order_item_id) { console.error('Missing order_item_id:', item); return item; } const itemKey = item.order_item_id;
                    const newQty = kotEdits[itemKey] ?? item.quantity;
                    if (newQty !== item.quantity) {
                        hasChanges = true;
                        break;
                    }
                }

                if (!hasChanges) {
                    console.log(` Skipping KOT #${kot.kot_number} (no changes)`);
                    continue;
                }

                // Build updated items payload
                const updatedItems = kot.items.map((item: any) => {
                    if (!item.order_item_id) { console.error('Missing order_item_id:', item); return item; }
                    const itemKey = item.order_item_id;
                    console.log('?? [SAVE-KOT] Item mapping:', { itemName: item.item_name, itemKey, originalQty: item.quantity, newQty: kotEdits[itemKey] ?? item.quantity, kotEdits: kotEdits[itemKey] });
                    const newQty = kotEdits[itemKey] ?? item.quantity;
                    const unitPrice = item.unit_price || 0;

                    // Calculate tax per unit from original values
                    const originalTax = item.tax_amount || 0;
                    const originalQty = item.quantity || 1;
                    const taxPerUnit = originalQty > 0 ? originalTax / originalQty : 0;

                    // Calculate new values
                    const lineTotal = unitPrice * newQty;
                    const taxAmount = taxPerUnit * newQty;
                    const totalAmount = lineTotal + taxAmount;

                    return {
                        ...item,
                        quantity: newQty,
                        line_total: lineTotal,
                        tax_amount: taxAmount,
                        total_amount: totalAmount,
                        original_quantity: item.quantity // Store original quantity for comparison
                    };
                });

                // Call updateKOT API with reprint=true to send to both kitchen and section printers
                const response = await updateKOT(kot.id, updatedItems, true, 'VIEW_KOT');

                if (!response.success) {
                    throw new Error(response.error || `Failed to update KOT #${kot.kot_number} `);
                }

                modifiedKOTIds.push(kot.id);
                console.log(`✅ Saved and printed KOT #${kot.kot_number} `);
            }

            if (modifiedKOTIds.length === 0) {
                toast({
                    title: "No Changes",
                    description: "No KOTs were modified",
                    duration: 2000
                });
            } else {
                toast({
                    title: "Success! ✅ ",
                    description: `${modifiedKOTIds.length} modified KOT(s) saved and sent to kitchen and section printers`,
                    duration: 3000
                });
            }

            // Reload KOTs and cart to get updated data
            await loadKOTs();
            if (existingOrderId) {
                await loadFullOrderToCart(existingOrderId);
            }

        } catch (error: any) {
            console.error('❌ Error saving and printing KOTs:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to save and print KOTs",
                variant: "destructive"
            });
        } finally {
            setSavingKOTs(false);
        }
    };

    // Delete a KOT
    const handleDeleteKOT = async (kotId: string, kotNumber: string) => {
        // ✅ Block if deleting this KOT would leave zero active items
        const kotToDelete = kots.find(k => k.id === kotId);
        if (kotToDelete) {
            const kotItemIds = (kotToDelete.items || []).filter((i: any) => !i.is_cancelled && (i.quantity || 0) > 0).map((i: any) => i.order_item_id).filter(Boolean);
            // Count active items in OTHER KOTs
            let activeInOtherKOTs = 0;
            for (const kot of kots) {
                if (kot.id === kotId) continue;
                for (const item of (kot.items || [])) {
                    if (!item.is_cancelled && (item.quantity || 0) > 0) activeInOtherKOTs++;
                }
            }
            if (activeInOtherKOTs === 0) {
                toast({
                    title: "⚠️ Cannot Delete KOT",
                    description: "This KOT contains the last items in the order. You need at least one item. Please add items to another KOT first.",
                    variant: "destructive",
                    duration: 5000
                });
                return;
            }
        }

        if (!confirm(`Are you sure you want to delete KOT #${kotNumber}? This will remove all items in this KOT from the order.`)) {
            return;
        }

        setSavingKOTs(true);
        try {
            console.log(` Deleting KOT #${kotNumber} (${kotId})...`);
            const response = await deleteKOT(kotId);

            if (response.success) {
                toast({
                    title: "KOT Deleted",
                    description: `KOT #${kotNumber} has been removed successfully.`,
                    duration: 3000
                });

                // Reload order data and KOTs
                const orderIdToCheck = (response as any)?.data?.orderId || existingOrderId;
                if (orderIdToCheck) {
                    await loadFullOrderToCart(orderIdToCheck);
                    await loadKOTs();
                    // Explicit DB-backed check for empty order after KOT deletion.
                    // This ensures redirect works even if cart state is stale.
                    await checkAndRedirectIfNoActiveItems(orderIdToCheck);
                }
            } else {
                throw new Error(response.error || "Failed to delete KOT");
            }
        } catch (error: any) {
            console.error('❌ Error deleting KOT:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to delete KOT",
                variant: "destructive"
            });
        } finally {
            setSavingKOTs(false);
        }
    };

    // Reprint a KOT (simple reprint without modification)
    const handlePrintKOT = async (kotId: string, kotNumber: string) => {
        setSavingKOTs(true);
        try {
            console.log(`🍳 Reprinting KOT #${kotNumber} (${kotId})...`);

            // Call the reprint API endpoint which will send the KOT to all configured printers
            const { reprintKOT } = await import('@/services/orderApi');
            const response = await reprintKOT(kotId);

            if (response.success) {
                toast({
                    title: "KOT Sent to Printers",
                    description: `KOT #${kotNumber} sent to kitchen printers.`,
                    duration: 3000
                });
            } else {
                throw new Error(response.error || "Failed to reprint KOT");
            }
        } catch (error: any) {
            console.error('❌ Error reprinting KOT:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to reprint KOT",
                variant: "destructive"
            });
        } finally {
            setSavingKOTs(false);
        }
    };

    // Cancel a specific item in a KOT (defer to save)
    const handleCancelKOTItem = (kotId: string, item: any, itemKey: string) => {
        console.log('?? [CANCEL-ITEM] Marking item for cancellation:', { kotId, itemKey, item: item.item_name });

        // ✅ Block if this is the last active item across all KOTs
        // Count all active items across all KOTs (considering already-pending edits)
        let totalActiveAcrossKOTs = 0;
        for (const kot of kots) {
            const kotEdits = editingKotItems[kot.id] || {};
            for (const kotItem of (kot.items || [])) {
                const key = kotItem.order_item_id;
                if (!key) continue;
                // Skip the item we're about to cancel
                if (kot.id === kotId && key === itemKey) continue;
                // Use edited quantity if available, otherwise original
                const effectiveQty = kotEdits[key] !== undefined ? kotEdits[key] : (kotItem.quantity || 0);
                if (effectiveQty > 0 && !kotItem.is_cancelled) {
                    totalActiveAcrossKOTs++;
                }
            }
        }
        console.log(`🛡️ [LAST-ITEM-CHECK-KOT] Active items after cancel would be: ${totalActiveAcrossKOTs}`);
        if (totalActiveAcrossKOTs === 0) {
            toast({
                title: "⚠️ Last Item in Order",
                description: "This is the last item in the order. You need at least one item. Please add another item before cancelling this one.",
                variant: "destructive",
                duration: 5000
            });
            return;
        }

        setEditingKotItems(prev => {
            console.log('?? [CANCEL-ITEM] Previous state:', prev);
            return {
                ...prev,
                [kotId]: {
                    ...prev[kotId],
                    [itemKey]: 0 // Set quantity to 0 to mark as pending cancellation
                }
            };
        });

        toast({
            title: "Item Marked for Cancellation",
            description: `"${item.item_name}" will be cancelled when you save the KOT.`,
            duration: 3000
        });
    };

    // Load Open Item from API
    const loadOpenItem = async () => {
        if (!restaurant?.id) return;
        try {
            console.log('🔄 Loading Open Item configuration...');
            const { apiRequest } = await import('@/services/api');

            const response = await apiRequest(`/ pos / restaurants / ${restaurant.id}/open-item`);
            console.log('✅ loadOpenItem response:', response);

            if (response.success && response.data?.item && response.data?.category) {
                const openItemData = response.data.item;
                const openCategoryData = response.data.category;

                setOpenItem(openItemData);
                console.log('✅ Open Item loaded:', openItemData.name);

                // Add Open Item category to categories if not already present
                setCategories((prevCategories) => {
                    const exists = prevCategories.some(c => c.id === openCategoryData.id);
                    if (!exists) {
                        console.log(' Adding Open Item category to menu');
                        return [...prevCategories, openCategoryData].sort((a, b) => a.display_order - b.display_order);
                    }
                    return prevCategories;
                });

                // Add Open Item to allMenuItems if not already present
                setAllMenuItems((prevItems) => {
                    const exists = prevItems.some(i => i.id === openItemData.id);
                    if (!exists) {
                        console.log(' Adding Open Item to menu items');
                        return [...prevItems, openItemData];
                    }
                    return prevItems;
                });
            } else {
                console.warn('loadOpenItem returned success but missing item/category data', response);
            }
        } catch (error) {
            console.error('❌ Error loading Open Item:', error);
        }
    };

    const loadRestaurant = async () => {
        try {
            const storedRestaurant = localStorage.getItem("pos_current_restaurant");
            if (storedRestaurant) {
                const restaurantData = JSON.parse(storedRestaurant);

                // Check cache first
                const cacheKey = `restaurant_${restaurantData.id}`;
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    const { restaurant: cachedRestaurant, timestamp } = JSON.parse(cached);
                    const cacheAge = Date.now() - timestamp;

                    // Use cache if less than 30 minutes old
                    if (cacheAge < 1800000) {
                        console.log('Using cached restaurant data');
                        setRestaurant(cachedRestaurant);
                        setLoading(false);
                        return;
                    }
                }

                // Fetch fresh data from API
                const response = await getRestaurantById(restaurantData.id);
                if (response.success && response.data) {
                    setRestaurant(response.data);

                    // Cache the restaurant data
                    localStorage.setItem(cacheKey, JSON.stringify({
                        restaurant: response.data,
                        timestamp: Date.now()
                    }));

                    console.log('Restaurant loaded from API:', response.data.id);
                } else {
                    throw new Error('Failed to fetch restaurant data');
                }
            } else {
                toast({ title: "No Restaurant Selected", description: "Please select a restaurant first", variant: "destructive" });
                navigate("/pos/select-restaurant");
            }
        } catch (error) {
            console.error('Error loading restaurant:', error);
            navigate("/pos/select-restaurant");
        } finally {
            setLoading(false);
        }
    };

    const loadRestaurantSettings = async () => {
        if (!restaurant) return;

        const applySettings = (settings: any) => {
            console.log('🍽️ Applying restaurant settings:', settings);
            setDineInEnabled(settings.dine_in_enabled !== false);
            setTakeawayEnabled(settings.takeaway_enabled !== false);
            setDeliveryEnabled(settings.delivery_enabled || false);
            setPaymentMethodsEnabled(settings.payment_methods_enabled || {});

            const isRoundingEnabled = settings.rounding_enabled === true;
            const method = settings.rounding_method || "ROUND_NEAREST";
            const roundTo = parseFloat(settings.rounding_to) || 1;

            setRoundingEnabled(isRoundingEnabled);
            setRoundingMethod(method);
            setRoundingTo(roundTo);

            if (isRoundingEnabled) {
                setRoundOffEnabled(true);
            }

            setDiscountEnabled(settings.discount_enabled !== false);
            setDiscountSettings({
                coupon_discount_otp_required: settings.coupon_discount_otp_required === true,
                custom_discount_otp_required: settings.custom_discount_otp_required === true,
                coupon_discount_enabled: settings.coupon_discount_enabled !== false,
                custom_discount_enabled: settings.custom_discount_enabled !== false
            });
            setTipEnabled(settings.tip_enabled !== false);
            setTipSuggestions(settings.tip_suggestions || [5, 10, 15, 20]);
            setGstEnabled(settings.is_gst_enabled !== false);

            // Load new taxes array - this is the primary tax configuration now
            const taxes = settings.taxes || [];
            setRestaurantTaxes(taxes);

            // Legacy GST settings are no longer used - all tax config is in taxes array
            setGstPercentage(0);
            setIsGstInclusive(false);
        };

        // 1. 📦 Try to load from localStorage "pos_restaurants" first (Requested by User)
        try {
            const storedPosRestaurants = localStorage.getItem("pos_restaurants");
            if (storedPosRestaurants) {
                const parsed = JSON.parse(storedPosRestaurants);
                // Find current restaurant by ID
                const current = parsed.find((r: any) =>
                    (r.restaurant && r.restaurant.id === restaurant.id) ||
                    (r.restaurant_id === restaurant.id)
                );

                if (current && current.restaurant) {
                    console.log('📦 Loaded settings from localStorage [pos_restaurants]');
                    applySettings(current.restaurant);
                }
            }
        } catch (e) {
            console.warn("⚠️ Error reading pos_restaurants from localStorage:", e);
        }

        // 2. 🌐 Always fetch fresh restaurant data from API
        try {
            const response = await getRestaurantById(restaurant.id);
            if (response.success && response.data) {
                console.log('🌐 Fresh restaurant settings loaded from API');
                applySettings(response.data);

                // ✅ Sync back to localStorage "pos_restaurants" to keep cache fresh
                try {
                    const storedPosRestaurants = localStorage.getItem("pos_restaurants");
                    if (storedPosRestaurants) {
                        const parsed = JSON.parse(storedPosRestaurants);
                        const index = parsed.findIndex((r: any) =>
                            (r.restaurant && r.restaurant.id === restaurant.id) ||
                            (r.restaurant_id === restaurant.id)
                        );

                        if (index !== -1) {
                            if (parsed[index].restaurant) {
                                // Merge existing with new data
                                parsed[index].restaurant = { ...parsed[index].restaurant, ...response.data };
                                localStorage.setItem("pos_restaurants", JSON.stringify(parsed));
                                console.log('💾 Synced fresh settings to localStorage [pos_restaurants]');
                            }
                        }
                    }
                } catch (e) {
                    console.error("Error updating pos_restaurants cache:", e);
                }
            }
        } catch (error) {
            console.error('❌ Error fetching restaurant settings from API:', error);
        }
    };

    const loadTables = async () => {
        if (!restaurant?.id) return;

        const cacheKey = `tables_${restaurant.id}`;

        // Check localStorage cache first
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
            const { tables, timestamp } = JSON.parse(cached);
            const cacheAge = Date.now() - timestamp;

            // Use cache if less than 30 minutes old AND has data
            if (cacheAge < 1800000 && tables && tables.length > 0) {
                console.log('📑 Using cached tables data');
                setAllTables(tables);
                return;
            }
        }

        setLoadingTables(true);
        try {
            const areasResponse = await getAreas(restaurant.id);
            if (areasResponse.success && areasResponse.data) {
                const tables: RestaurantTable[] = [];
                areasResponse.data.forEach((area: any) => {
                    // Tables are now nested inside sections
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
                tables.sort((a, b) => {
                    const numA = parseInt(a.table_number.replace(/\D/g, '')) || 0;
                    const numB = parseInt(b.table_number.replace(/\D/g, '')) || 0;
                    return numA - numB;
                });
                setAllTables(tables);

                // Cache the tables
                localStorage.setItem(cacheKey, JSON.stringify({
                    tables,
                    timestamp: Date.now()
                }));
            }
        } catch (error) {
            console.error('Error loading tables:', error);
            toast({ title: "Error", description: "Failed to load tables", variant: "destructive" });
        } finally {
            setLoadingTables(false);
        }
    };

    const loadExistingOrder = async (orderId: string) => {
        try {
            const { data, error } = await supabase
                .from('pos_orders')
                .select('id, status, customer_name, customer_phone, customer_email, delivery_address, customer_gst, is_gst_bill, captain_id, notes, order_type, table_id, discount_amount, discount_percentage, discount_reason, discount_code')
                .eq('id', orderId)
                .in('status', ['PENDING', 'IN_PROGRESS', 'RUNNING', 'BILLING']) // Only load active orders

                .single();
            if (error) throw error;
            if (data?.id) {
                console.log('📥 Loading existing order data:', data);
                setExistingOrderId(orderId);
                setCart([]);

                // Set customer details from order
                if (data.customer_name) setCustomerName(data.customer_name);
                if (data.customer_phone) setCustomerPhone(data.customer_phone);
                if (data.customer_email) {
                    console.log('✉️ Setting customer email:', data.customer_email);
                    setCustomerEmail(data.customer_email);
                }
                if (data.customer_address) setCustomerAddress(data.customer_address);
                if (data.customer_gst) {
                    console.log('🔢 Setting customer GST:', data.customer_gst);
                    setCustomerGst(data.customer_gst);
                }
                if (data.is_gst_bill !== undefined) {
                    console.log('✅ Setting is_gst_bill:', data.is_gst_bill);
                    setIsGstBill(data.is_gst_bill);
                }
                if (data.captain_id) setCaptainId(data.captain_id);
                if (data.notes) setOrderNotes(data.notes);
                if (data.order_type) setOrderType(data.order_type as OrderType);

                // Load discount information from order
                if (data.discount_amount || data.discount_percentage) {
                    const isCoupon = !!data.discount_code;
                    console.log('💰 Loading discount from order:', {
                        type: isCoupon ? 'COUPON' : 'CUSTOM',
                        amount: data.discount_amount,
                        percentage: data.discount_percentage,
                        reason: data.discount_reason,
                        code: data.discount_code
                    });
                    setAppliedDiscount({
                        type: isCoupon ? 'COUPON' : 'CUSTOM',
                        amount: data.discount_amount || 0,
                        percentage: data.discount_percentage || 0,
                        reason: data.discount_reason || undefined,
                        code: data.discount_code || undefined
                    });
                }

                toast({
                    title: "Order Loaded",
                    description: "Existing order linked. Add new items to generate KOT.",
                    duration: 2000
                });
            }
        } catch (error) {
            console.error('Error loading existing order:', error);
            // If order is not active (settled/cancelled), don't load it - stay on empty cart
        }
    };

    const generateBillNumber = () => {
        // Generate temporary order number for display
        // Final Invoice Number will be generated by backend on settlement
        const timestamp = Date.now().toString().slice(-6);
        setBillNumber(`ORD-${timestamp}`);
    };

    const loadMenuData = async (forceRefresh = false) => {
        if (!restaurant?.id) return;

        const cacheKey = `menu_${restaurant.id}`;

        // Check localStorage cache first (unless force refresh)
        if (!forceRefresh) {
            const cached = localStorage.getItem(cacheKey);
            if (cached) {
                const { categories: cachedCategories, items: cachedItems, timestamp } = JSON.parse(cached);
                const cacheAge = Date.now() - timestamp;

                // Use cache if less than 1 hour old
                if (cacheAge < 3600000) {
                    console.log('📑 Using localStorage cached menu data');
                    const sortedCategories = [...cachedCategories].sort((a, b) => a.display_order - b.display_order);
                    setCategories(sortedCategories);
                    setAllMenuItems(cachedItems);
                    setMenuCacheAge(cacheAge);

                    if (sortedCategories.length > 0 && !selectedCategoryId) {
                        setSelectedCategoryId(sortedCategories[0].id);
                    }

                    if (selectedCategoryId) {
                        const categoryItems = cachedItems.filter(item => item.category_id === selectedCategoryId);
                        setItems(categoryItems);
                    }

                    setLoadingMenu(false);
                    return;
                }
            }
        }

        setLoadingMenu(true);
        if (forceRefresh) setRefreshingMenu(true);

        try {

            // Fetch from API
            console.log('🔄 Fetching menu data from API...');
            const [categoriesResponse, allItemsResponse] = await Promise.all([
                getMenuCategories(restaurant.id, { is_active: true }),
                getMenuItems(restaurant.id) // ✅ Fetch ALL items (including inactive) so socket events can update them
            ]);

            if (categoriesResponse.success && allItemsResponse.success) {
                const sortedCategories = [...categoriesResponse.data].sort((a, b) => a.display_order - b.display_order);
                const enrichedItems = allItemsResponse.data.map(item => {
                    const category = sortedCategories.find(c => c.id === item.category_id);
                    return { ...item, department_id: item.department_id || category?.department_id };
                });

                // Cache in localStorage
                localStorage.setItem(cacheKey, JSON.stringify({
                    categories: sortedCategories,
                    items: enrichedItems,
                    timestamp: Date.now()
                }));

                setCategories(sortedCategories);
                setAllMenuItems(enrichedItems);
                setMenuCacheAge(0);

                if (sortedCategories.length > 0 && !selectedCategoryId) {
                    setSelectedCategoryId(sortedCategories[0].id);
                }

                if (selectedCategoryId || sortedCategories[0]?.id) {
                    const catId = selectedCategoryId || sortedCategories[0].id;
                    const categoryItems = enrichedItems.filter(item => item.category_id === catId);
                    setItems([...categoryItems].sort((a, b) => a.display_order - b.display_order));
                }


            }
        } catch (error: any) {
            toast({ title: "Error", description: "Failed to load menu", variant: "destructive" });
        } finally {
            setLoadingMenu(false);
            setRefreshingMenu(false);
        }
    };

    // Load menu items for a specific category (from cache or state)
    const loadMenuItems = async (categoryId: string) => {
        if (!restaurant?.id) return;

        // First try to get from allMenuItems (already loaded)
        if (allMenuItems.length > 0) {
            const category = categories.find(c => c.id === categoryId);
            const categoryItems = allMenuItems
                .filter(item => item.category_id === categoryId)
                .map(item => ({
                    ...item,
                    department_id: item.department_id || category?.department_id || undefined
                }));
            const sortedItems = [...categoryItems].sort((a, b) => a.display_order - b.display_order);
            setItems(sortedItems);
            return;
        }

        // Fallback to cache
        const cachedItems = getCachedMenuItemsByCategory(restaurant.id, categoryId);
        if (cachedItems) {
            setItems(cachedItems as unknown as MenuItem[]);
            return;
        }

        // Fallback to API call
        try {
            const itemsResponse = await getMenuItems(restaurant.id, { category_id: categoryId, is_active: true });
            if (itemsResponse.success && itemsResponse.data) {
                const category = categories.find(c => c.id === categoryId);
                const enrichedItems = itemsResponse.data.map(item => ({
                    ...item,
                    department_id: item.department_id || category?.department_id || undefined
                }));
                const sortedItems = [...enrichedItems].sort((a, b) => a.display_order - b.display_order);
                setItems(sortedItems);
            }
        } catch (error: unknown) {
            console.error("Error loading menu items", error);
        }
    };

    // Handle menu refresh
    const handleRefreshMenu = () => {
        if (restaurant?.id) {
            localStorage.removeItem(`menu_${restaurant.id}`);
            localStorage.removeItem(`addons_${restaurant.id}`);

            // Clear all variants cache for this restaurant
            Object.keys(localStorage).forEach(key => {
                if (key.startsWith('variants_')) {
                    localStorage.removeItem(key);
                }
            });
        }
        loadMenuData(true);
        loadAllAddons();
    };

    // Handle full refresh (menu, restaurant, tables)
    const handleFullRefresh = async () => {
        if (!restaurant?.id) return;

        setRefreshingMenu(true);
        try {
            localStorage.removeItem(`menu_${restaurant.id}`);
            localStorage.removeItem(`addons_${restaurant.id}`);
            localStorage.removeItem(`restaurant_${restaurant.id}`);
            localStorage.removeItem(`tables_${restaurant.id}`);

            // Clear all variants cache
            Object.keys(localStorage).forEach(key => {
                if (key.startsWith('variants_')) {
                    localStorage.removeItem(key);
                }
            });

            await Promise.all([
                loadMenuData(true),
                loadAllAddons(),
                loadTables(),
                loadRestaurantSettings()
            ]);
        } catch (error) {
            toast({ title: "Refresh Failed", description: "Failed to refresh data", variant: "destructive" });
        } finally {
            setRefreshingMenu(false);
        }
    };

    const loadFullOrderToCart = async (orderId?: string, skipCart = false) => {
        const targetOrderId = orderId || existingOrderId;
        console.log('🚀 [LOAD-ORDER] loadFullOrderToCart called:', { orderId, skipCart, targetOrderId, existingOrderId });
        if (!targetOrderId) {
            console.log('⚠️ [LOAD-ORDER] No targetOrderId, returning early');
            return;
        }
        try {
            // First check if order exists and is not cancelled
            const { data: orderCheck, error: orderCheckError } = await supabase
                .from('pos_orders')
                .select('id, status')
                .eq('id', targetOrderId)
                .single();

            if (orderCheckError || !orderCheck) {
                console.log('❌ Order not found:', targetOrderId);
                if (!skipCart) setCart([]);
                setExistingOrderId(null);
                setExistingOrderItems([]);
                // Instead of toast, redirect to tables view gracefully
                navigate('/pos/tables/view');
                return;
            }

            if (orderCheck.status === 'CANCELLED') {
                console.log('❌ Order is cancelled:', targetOrderId);
                if (!skipCart) setCart([]);
                setExistingOrderId(null);
                setExistingOrderItems([]);
                // Instead of toast, redirect to tables view gracefully
                navigate('/pos/tables/view');
                return;
            }

            const { getOrderSummary } = await import('@/services/posApi');
            console.log(' [LOAD-ORDER] Calling getOrderSummary for:', targetOrderId);
            const res = await getOrderSummary(targetOrderId);
            console.log(' [LOAD-ORDER] getOrderSummary response:', { success: res.success, hasData: !!res.data, combinedItemsLength: res.data?.combinedItems?.length });
            if (res.success && res.data && Array.isArray(res.data.combinedItems)) {
                const combined = res.data.combinedItems as any[];

                // Check if there are any active items
                if (combined.length === 0) {
                    console.log('⚠️ [LOAD-ORDER] Order has no items - EARLY RETURN (payment loading skipped!)');
                    if (!skipCart) setCart([]);
                    setExistingOrderItems([]);
                    setAllOrderItems([]);
                    await checkAndRedirectIfNoActiveItems(targetOrderId);
                    return;
                }
                console.log('✅ [LOAD-ORDER] Order has', combined.length, 'items, continuing to load payments...');
                const newCart = combined.map((ci: any) => {
                    const itemId = ci.item_id || ci.menu_item_id || ci.id;
                    const menuItem = allMenuItems.find(mi => mi.id === itemId);
                    if (!menuItem) return null;

                    // For open items, use the custom name and price from the order
                    const isOpenItem = ci.is_open_item || false;
                    const displayName = isOpenItem && ci.custom_name ? ci.custom_name : ci.item_name || menuItem.name;
                    // For open items with a price change, unit_price is the updated price;
                    // custom_price retains the original open-item price.
                    const hasPriceChange = (ci as any).price_change_reason || (ci as any).original_unit_price != null;
                    const displayPrice = isOpenItem
                        ? (hasPriceChange ? (ci.unit_price || ci.custom_price || menuItem.base_price) : (ci.custom_price || ci.unit_price || menuItem.base_price))
                        : ci.unit_price || menuItem.base_price;

                    const variant = ci.variant_name ? menuItem.variants?.find(v => v.name === ci.variant_name) : undefined;

                    // ✅ Keep changed-price lines unique while preserving default merge behavior for normal rows.
                    const priceSignature = !isOpenItem ? getPriceChangeSignatureFromServerItem(ci) : undefined;
                    const cartId = isOpenItem && ci.id
                        ? `db_${ci.id}`  // Use pos_order_items.id for existing open items
                        : generateCartItemId(menuItem.id, variant?.id, undefined, priceSignature);

                    const qty = Number(ci.quantity) || 0;
                    const sourceOrderItemIds: string[] = Array.isArray(ci.order_item_ids)
                        ? ci.order_item_ids.filter(Boolean)
                        : (ci.id ? [ci.id] : []);

                    const cartItem: CartItem = {
                        id: cartId,
                        item: {
                            ...menuItem,
                            name: displayName,
                            base_price: displayPrice
                        },
                        variant: variant || undefined,
                        addons: ci.addons || [],
                        quantity: qty,
                        isExisting: true,
                        sentQuantity: qty,
                        orderItemId: sourceOrderItemIds[0],
                        orderItemIds: sourceOrderItemIds,
                        is_open_item: isOpenItem,
                        notes: ci.instructions || undefined,
                        ...((ci as any).price_change_reason || (ci as any).original_unit_price != null
                            ? {
                                priceOverride: displayPrice,
                                priceChangeReason: (ci as any).price_change_reason || undefined,
                                originalUnitPrice: (ci as any).original_unit_price
                            }
                            : {})
                    };
                    return cartItem;
                }).filter(Boolean) as CartItem[];

                // ✅ Combine existing open items with same name and price
                const combinedCart: CartItem[] = [];
                const openItemMap = new Map<string, CartItem>();

                newCart.forEach(item => {
                    const isOpenItem = item.is_open_item === true;

                    if (isOpenItem) {
                        // For open items, use name+price as key
                        const key = `${item.item.name}_${item.item.base_price}`;
                        const existing = openItemMap.get(key);

                        if (existing) {
                            // Combine quantities
                            existing.quantity += item.quantity;
                            existing.sentQuantity = (existing.sentQuantity || 0) + (item.sentQuantity || 0);
                            // Merge all source order-item IDs for accurate KOT sync.
                            const existingIds = new Set<string>([
                                ...(existing.orderItemIds || []),
                                ...(existing.orderItemId ? [existing.orderItemId] : [])
                            ]);
                            const itemIds = [
                                ...(item.orderItemIds || []),
                                ...(item.orderItemId ? [item.orderItemId] : [])
                            ].filter(Boolean) as string[];
                            itemIds.forEach(id => existingIds.add(id));
                            existing.orderItemIds = Array.from(existingIds);
                            existing.orderItemId = existing.orderItemIds[0];
                        } else {
                            // First occurrence of this open item
                            openItemMap.set(key, { ...item });
                        }
                    } else {
                        // Regular items - add directly
                        combinedCart.push(item);
                    }
                });

                // Add combined open items to cart
                openItemMap.forEach(item => combinedCart.push(item));

                if (!skipCart) {
                    setCart(combinedCart);
                }

                setOrderMetadata(res.data.order);
                setAllOrderItems(res.data.items || []); // Store all items for cancellation status check
                setExistingOrderId(targetOrderId);
                setBillPrinted(false); // Reset session print state


                // Debug logging for split bill check
                console.log('🔍 [LOAD-ORDER] Order Metadata Set:', {
                    order_id: res.data.order?.id,
                    is_split_bill: res.data.order?.is_split_bill,
                    pos_bills_count: res.data.order?.pos_bills?.length || 0,
                    pos_bills: res.data.order?.pos_bills
                });

                // Resolve split person selection: URL splitPerson (from TablesView click) has highest priority.
                const requestedSplitPerson = searchParams.get('splitPerson');
                let effectiveSelectedSplitPerson = selectedSplitPerson;
                if (res.data.order?.is_split_bill && res.data.order?.split_config && res.data.order.split_config.length > 0) {
                    const splitConfig = res.data.order.split_config as any[];
                    const requestedPersonExists = !!requestedSplitPerson && splitConfig.some(
                        (p: any) => p.customer_name === requestedSplitPerson
                    );

                    if (requestedPersonExists && requestedSplitPerson !== selectedSplitPerson) {
                        console.log('🎯Selecting split person from URL:', requestedSplitPerson);
                        setSelectedSplitPerson(requestedSplitPerson);
                        effectiveSelectedSplitPerson = requestedSplitPerson;
                    } else if (!effectiveSelectedSplitPerson) {
                        const firstUnpaid = splitConfig.find((p: any) => !p.is_paid);
                        if (firstUnpaid) {
                            console.log('🎯Auto-selecting first unpaid person:', firstUnpaid.customer_name);
                            setSelectedSplitPerson(firstUnpaid.customer_name);
                            effectiveSelectedSplitPerson = firstUnpaid.customer_name;
                        } else {
                            // All persons are paid, select first person for viewing
                            console.log('🎯All persons paid, auto-selecting first person:', splitConfig[0].customer_name);
                            setSelectedSplitPerson(splitConfig[0].customer_name);
                            effectiveSelectedSplitPerson = splitConfig[0].customer_name;
                        }
                    }
                } else {
                    setSelectedSplitPerson(null);
                    effectiveSelectedSplitPerson = null;
                }


                // Set customer details from order summary
                if (res.data.order) {
                    const order = res.data.order;
                    const isSplitContext = !!(order.is_split_bill && effectiveSelectedSplitPerson);

                    if (isSplitContext) {
                        const splitProfile = buildSplitPersonProfile(order, effectiveSelectedSplitPerson);
                        if (splitProfile) {
                            applySplitPersonProfileToForm(splitProfile);
                            setSplitPersonBaseline(splitProfile);
                            setSplitPersonDirty(false);
                        } else {
                            setCustomerName(order.customer_name || "");
                            setCustomerPhone(order.customer_phone || "");
                            setCustomerEmail(order.customer_email || "");
                            setCustomerAddress(order.customer_address || "");
                            setCustomerGst(order.customer_gst || "");
                            setIsGstBill(order.is_gst_bill || false);
                            setCaptainId(order.captain_id || "");
                            setNumberOfPerson(Number(order.number_of_person) || 1);
                            setOrderNotes(order.notes || "");
                        }
                    } else {
                        setCustomerName(order.customer_name || "");
                        setCustomerPhone(order.customer_phone || "");
                        setCustomerEmail(order.customer_email || "");
                        setCustomerAddress(order.customer_address || "");
                        setCustomerGst(order.customer_gst || "");
                        setIsGstBill(order.is_gst_bill || false);
                        setCaptainId(order.captain_id || "");
                        setNumberOfPerson(Number(order.number_of_person) || 1);
                        setOrderNotes(order.notes || "");
                    }

                    if (order.order_type) setOrderType(order.order_type as OrderType);

                    // Restore order-level discount state (may be overridden by split-bill specific discount below).
                    const restoredOrderDiscount = buildAppliedDiscountFromSource(order);
                    setAppliedDiscount(restoredOrderDiscount);

                    // Recover table info if missing or redirected via orderId
                    if (order.table_id && tableId !== order.table_id) {
                        console.log(' Recovering table info from order:', order.table_id);
                        setTableId(order.table_id);
                        if (order.restaurant_tables) {
                            setTableNumber(order.restaurant_tables.table_number);
                        }
                        // Also try to find and set selectedTable if we have allTables
                        if (allTables.length > 0) {
                            const foundTable = allTables.find(t => t.id === order.table_id);
                            if (foundTable) setSelectedTable(foundTable);
                        }
                        setOrderType("DINE_IN");
                    }
                }


                // Load existing partial payments if bill exists (check this before setting order paid status)
                let hasPartialPayments = false;

                // Determine which bill to look at for payment status/splits
                let targetBill = null;
                if (res.data.order?.pos_bills && res.data.order.pos_bills.length > 0) {
                    if (res.data.order.is_split_bill) {
                        // For split bills, find the bill for the currently selected person
                        // Use the local variable matching what we just set or the existing state
                        const currentPerson = effectiveSelectedSplitPerson || (res.data.order.split_config?.find((p: any) => !p.is_paid)?.customer_name);
                        if (currentPerson) {
                            const personConfig = (res.data.order.split_config as any[])?.find((p: any) => p.customer_name === currentPerson);
                            targetBill = res.data.order.pos_bills.find((b: any) =>
                                b.customer_name === currentPerson || (personConfig?.bill_id && b.id === personConfig.bill_id)
                            );
                        }
                    }

                    // Fallback to first bill if not a split or no matching person bill found
                    if (!targetBill) {
                        targetBill = res.data.order.pos_bills[0];
                    }
                }

                // For split-bill view, discount must come from selected person's bill.
                // This keeps discount display/calculation in sync with backend split bill values.
                if (res.data.order?.is_split_bill && effectiveSelectedSplitPerson && targetBill) {
                    const restoredSplitDiscount = resolveAppliedDiscountForSplitContext(res.data.order, targetBill);
                    setAppliedDiscount(restoredSplitDiscount);
                }

                // Load payments linked to bill (if bill exists)
                let billPayments: any[] = [];
                if (targetBill) {
                    const bill = targetBill;
                    const { data: existingPayments, error: paymentsError } = await supabase
                        .from('pos_payments')
                        .select('*')
                        .eq('bill_id', bill.id)
                        .order('created_at', { ascending: true });

                    if (!paymentsError && existingPayments && existingPayments.length > 0) {
                        console.log('💰 Loading existing bill payments:', existingPayments);
                        billPayments = existingPayments;
                    }
                }

                // Load pre-bill payments (payments with order_id and NULL bill_id)
                let preBillPayments: any[] = [];
                console.log('🔍 [LOAD-PAYMENTS] Loading pre-bill payments for order:', targetOrderId);
                const { data: preBillPaymentData, error: preBillPaymentError } = await supabase
                    .from('pos_payments')
                    .select('*')
                    .eq('order_id', targetOrderId)
                    .is('bill_id', null)
                    .order('created_at', { ascending: true });

                console.log('🔍 [LOAD-PAYMENTS] Pre-bill payment query result:', {
                    data: preBillPaymentData,
                    error: preBillPaymentError,
                    count: preBillPaymentData?.length || 0
                });

                if (!preBillPaymentError && preBillPaymentData && preBillPaymentData.length > 0) {
                    console.log('💰 Loading pre-bill payments:', preBillPaymentData);
                    preBillPayments = preBillPaymentData;
                } else {
                    console.log('[LOAD-PAYMENTS] No pre-bill payments found for order:', targetOrderId);
                }

                // FILTER PAYMENTS FOR SPLIT BILLS
                // For split bills, only show payments belonging to the selected person
                const isOrderSplitBill = res.data.order?.is_split_bill;
                const currentSelectedPerson = effectiveSelectedSplitPerson || (res.data.order?.split_config as any[])?.find((p: any) => !p.is_paid)?.customer_name;

                if (isOrderSplitBill && currentSelectedPerson) {
                    console.log(` Filtering payments for split bill person: ${currentSelectedPerson}`);
                    // billPayments are already fetched by target bill_id,
                    // so they belong to the currently selected split bill.

                    // For pre-bill payments: only show if they have matching customer_name
                    // Pre-bill payments without customer_name are excluded to avoid confusion
                    preBillPayments = preBillPayments.filter(p => {
                        const matches = p.customer_name === currentSelectedPerson;
                        if (!matches && p.customer_name) {
                            console.log(`  ❌ Excluding pre-bill payment: ${p.payment_method} ₹${p.amount} (belongs to ${p.customer_name})`);
                        } else if (!p.customer_name) {
                            console.log(`  ⚠️ Excluding pre-bill payment without customer_name: ${p.payment_method} ₹${p.amount}`);
                        }
                        return matches;
                    });

                    console.log(`✅ Filtered payments: ${billPayments.length} bill payments, ${preBillPayments.length} pre-bill payments for ${currentSelectedPerson}`);
                }

                // Combine all payments (pre-bill + bill payments)
                const allPayments = [...preBillPayments, ...billPayments];

                console.log('🔍 [PAYMENT-LOAD] allPayments:', {
                    count: allPayments.length,
                    preBillCount: preBillPayments.length,
                    billPaymentsCount: billPayments.length,
                    payments: allPayments
                });

                if (allPayments.length > 0) {
                    console.log('💰 Total existing payments:', allPayments.length, '(', preBillPayments.length, 'pre-bill,', billPayments.length, 'bill)');

                    // Check if this is actually a partial payment (bill has is_part_payment flag OR payment_status is PARTIAL)
                    const isActualPartPayment = targetBill?.is_part_payment === true || targetBill?.payment_status === 'PARTIAL';
                    const hasBillBackedPayments = !!targetBill;
                    const hasMultipleBillPayments = hasBillBackedPayments && billPayments.length > 1;
                    // Only treat pre-bill payments as partial when bill is not generated yet
                    hasPartialPayments = isActualPartPayment || (!hasBillBackedPayments && preBillPayments.length > 0) || hasMultipleBillPayments;

                    // Auto-open payment split if:
                    // 1. It's actually a partial payment (bill has PARTIAL state/flag), OR
                    // 2. Bill is not generated yet and there are multiple pre-bill payments, OR
                    // 3. Generated bill already has multiple payment rows (saved split payment).
                    // Split bills have their own per-person payment mechanism.
                    const hasMultiplePayments = allPayments.length > 1;
                    const hasMultiplePreBillPayments = !hasBillBackedPayments && hasMultiplePayments;
                    if (!isOrderSplitBill && (isActualPartPayment || hasMultiplePreBillPayments || hasMultipleBillPayments)) {
                        console.log('✅ Auto-enabling part payment for order with', isActualPartPayment ? 'actual partial payment' : (hasMultipleBillPayments ? 'multiple bill payments' : 'multiple pre-bill payments'));
                        setShowPaymentSplit(true);
                    } else if (!isOrderSplitBill) {
                        console.log('ℹ️ Not auto-enabling part payment toggle for non-partial bill-backed order');
                        setShowPaymentSplit(false);
                    } else {
                        console.log('⚠️ Skipping auto-enable part payment for split bill (has own payment mechanism)');
                    }

                    // If exactly one payment, we STILL set customerPaidAmount
                    // as a fallback for other parts of the UI that might use it
                    if (allPayments.length === 1) {
                        setCustomerPaidAmount(Number(allPayments[0].amount) || 0);
                        // Also set the single payment mode from the stored payment
                        const storedMethod = allPayments[0].payment_method as PaymentMode;
                        if (storedMethod) {
                            console.log(`💳 Setting payment mode from stored payment: ${storedMethod}`);
                            setPaymentMode(storedMethod);
                        }
                    } else if (allPayments.length > 1) {
                        // Multiple payments - set payment mode from the first/primary payment
                        const primaryMethod = allPayments[0].payment_method as PaymentMode;
                        if (primaryMethod) {
                            console.log(`💳 Setting payment mode from primary payment: ${primaryMethod}`);
                            setPaymentMode(primaryMethod);
                        }
                    }

                    const splits: PaymentSplit[] = allPayments.map((p: any) => ({
                        id: `existing_${p.id}`,
                        method: p.payment_method as PaymentMode,
                        amount: Number(p.amount) || 0,
                        customerPaid: p.customer_paid ? Number(p.customer_paid) : undefined
                    }));
                    console.log('💳 [PAYMENT-RESTORE] Setting paymentSplits:', splits);
                    setPaymentSplits(splits);

                    // Check if there's a remaining amount
                    const totalPaid = allPayments.reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);

                    // Calculate total from bill if available, otherwise from order
                    const orderTotal = res.data.order?.total_amount || 0;
                    const billTotal = targetBill ? (Number(targetBill.total_amount) || 0) : orderTotal;
                    const remaining = billTotal - totalPaid;

                    if (remaining > 0) {
                        console.log(`💰 Remaining amount: ₹${remaining.toFixed(2)}`);
                    } else if (remaining === 0) {
                        console.log('✅ Order fully paid via existing payments');
                    }
                }



                // Check payment status - prioritize bill payment_status over order status
                const bill = targetBill; // Use the bill we identified above
                const billPaymentStatus = bill?.payment_status;
                const orderStatus = res.data.order?.status;

                // For split bills, check if ALL persons are paid
                const isSplitBill = res.data.order?.is_split_bill;
                let allSplitPersonsPaid = false;
                if (isSplitBill && res.data.order?.split_config) {
                    const splitConfig = res.data.order.split_config as any[];
                    allSplitPersonsPaid = splitConfig.every((person: any) => person.is_paid === true);
                    console.log(`🔍 Split Bill Status: ${splitConfig.filter((p: any) => p.is_paid).length}/${splitConfig.length} persons paid`);
                }

                // Order is fully paid only if:
                // - For split bills: ALL persons are paid
                // - For regular bills: bill payment_status is PAID (not PARTIAL)
                if (isSplitBill) {
                    if (allSplitPersonsPaid) {
                        console.log('✅ Split Bill: ALL persons PAID');
                        setIsOrderPaid(true);
                    } else {
                        console.log('💰 Split Bill: Some persons still unpaid');
                        setIsOrderPaid(false);
                    }
                } else if (billPaymentStatus === 'PAID') {
                    console.log('✅ Order is fully PAID (bill payment_status: PAID)');
                    setIsOrderPaid(true);
                    if (!hasPartialPayments) {
                        // Only set customer paid amount if no partial payments (to avoid confusion)
                        // Set customer paid amount from the bill we found or fall back to order total
                        setCustomerPaidAmount(bill ? (Number(bill.total_amount) || 0) : res.data.order.total_amount);

                    }

                } else if (billPaymentStatus === 'PARTIAL') {
                    // Partial payment - order is NOT fully paid
                    console.log('💰 Order has PARTIAL payment - not fully paid');
                    setIsOrderPaid(false);
                    // Don't reset customerPaidAmount if we have partial payments loaded
                    if (!hasPartialPayments) {
                        setCustomerPaidAmount(0);
                    }
                } else {
                    // No payment or PENDING
                    setIsOrderPaid(false);
                    if (!hasPartialPayments) {
                        setCustomerPaidAmount(0); // Reset for unpaid orders (only if no partial payments)
                    }
                }

            } else {
                toast({ title: "Error", description: res.error || "Failed to load order summary", variant: "destructive" });
            }
        } catch {
            toast({ title: "Error", description: "Could not load full order", variant: "destructive" });
        }
    };

    // Load all addons for the restaurant (for item selection)
    const loadAllAddons = async () => {
        if (!restaurant?.id) return;

        const cacheKey = `addons_${restaurant.id}`;

        // Check localStorage cache first
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
            const { addons, timestamp } = JSON.parse(cached);
            const cacheAge = Date.now() - timestamp;

            // Use cache if less than 1 hour old
            if (cacheAge < 3600000) {
                console.log('📑 Using cached addons data');
                setAvailableAddons(addons);
                return;
            }
        }

        try {
            const addonsResponse = await getItemAddons(restaurant.id, { is_active: true });
            if (addonsResponse.success && addonsResponse.data) {
                setAvailableAddons(addonsResponse.data);

                // Cache the addons
                localStorage.setItem(cacheKey, JSON.stringify({
                    addons: addonsResponse.data,
                    timestamp: Date.now()
                }));
            }
        } catch (error: unknown) {
            console.error("Error loading addons", error);
        }
    };

    // Handle item click - open selection modal
    const handleItemClick = async (item: MenuItem) => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }

        console.log('🔍 handleItemClick:', {
            name: item.name,
            is_open_item: (item as any).is_open_item,
            item: item
        });

        // Check if this is an open item - show custom name/price modal instead
        if ((item as any).is_open_item === true) {
            console.log('✅ Opening Open Item modal for:', item.name);
            setCurrentOpenItem(item); // Store the clicked open item
            setOpenItemName('');
            setOpenItemPrice('');
            setShowOpenItemModal(true);
            return;
        }

        setSelectedItem(item);
        setItemQuantity(1);
        setSelectedAddons([]);

        // Auto-populate notes if item has notes or description
        const itemNotesValue = item.notes || item.description || '';
        setItemNotes(itemNotesValue);

        setLoadingItemDetails(true);

        try {
            const cacheKey = `variants_${item.id}`;

            // Check localStorage cache first
            const cached = localStorage.getItem(cacheKey);
            if (cached) {
                const { variants, timestamp } = JSON.parse(cached);
                const cacheAge = Date.now() - timestamp;

                // Use cache if less than 1 hour old
                if (cacheAge < 3600000) {
                    console.log('📑 Using cached variants data for item:', item.name);
                    const activeVariants = variants.filter(v => v.is_active && !v.is_deleted);
                    setItemVariants(activeVariants);
                    const defaultVariant = activeVariants.find(v => v.is_default) || activeVariants[0];
                    setSelectedVariant(defaultVariant || null);
                    setLoadingItemDetails(false);
                    return;
                }
            }

            // Load variants from API
            const variantsResponse = await getItemVariants(item.id);
            if (variantsResponse.success && variantsResponse.data) {
                const activeVariants = variantsResponse.data.filter(v => v.is_active && !v.is_deleted);
                setItemVariants(activeVariants);

                // Cache the variants
                localStorage.setItem(cacheKey, JSON.stringify({
                    variants: variantsResponse.data,
                    timestamp: Date.now()
                }));

                // Auto-select default variant or first variant
                const defaultVariant = activeVariants.find(v => v.is_default) || activeVariants[0];
                setSelectedVariant(defaultVariant || null);
            } else {
                setItemVariants([]);
                setSelectedVariant(null);
            }
        } catch (error: unknown) {
            console.error("Error loading item details", error);
            setItemVariants([]);
            setSelectedVariant(null);
        } finally {
            setLoadingItemDetails(false);
        }
    };

    // Get addons linked to a specific item
    const getItemLinkedAddons = (item: MenuItem): ItemAddon[] => {
        if (!item.addons || item.addons.length === 0) return [];
        return item.addons
            .map(mapping => availableAddons.find(a => a.id === mapping.addon_id))
            .filter((addon): addon is ItemAddon => addon !== undefined && addon.is_active);
    };

    // Close item selection modal
    const closeItemModal = () => {
        setSelectedItem(null);
        setItemVariants([]);
        setSelectedVariant(null);
        setSelectedAddons([]);
        setItemQuantity(1);
        setItemNotes(''); // Reset notes when modal closes
    };

    // Toggle addon selection
    const toggleAddon = (addon: ItemAddon) => {
        setSelectedAddons(prev => {
            const existing = prev.find(a => a.addon.id === addon.id);
            if (existing) {
                return prev.filter(a => a.addon.id !== addon.id);
            } else {
                return [...prev, { addon, quantity: 1 }];
            }
        });
    };

    // Update addon quantity
    const updateAddonQuantity = (addonId: string, quantity: number) => {
        if (quantity <= 0) {
            setSelectedAddons(prev => prev.filter(a => a.addon.id !== addonId));
        } else {
            setSelectedAddons(prev => prev.map(a =>
                a.addon.id === addonId ? { ...a, quantity } : a
            ));
        }
    };

    const getPriceChangeSignatureFromServerItem = (item: any): string | undefined => {
        const reason = String(item?.price_change_reason || '').trim().toLowerCase();
        const hasExplicitPriceChangeReason = reason.length > 0;
        const unitPrice = Number(item?.unit_price ?? item?.custom_price ?? 0);
        const originalUnitPrice = Number(item?.original_unit_price ?? item?.unit_price ?? 0);
        const hasPriceDifference = item?.original_unit_price != null && Math.abs(originalUnitPrice - unitPrice) > 0.0001;
        const hasPriceChange = hasExplicitPriceChangeReason || hasPriceDifference;
        if (!hasPriceChange) return undefined;
        return `pc_${unitPrice.toFixed(2)}_${originalUnitPrice.toFixed(2)}_${reason}`;
    };

    // Generate unique cart item ID
    const generateCartItemId = (itemId: string, variantId?: string, addonIds?: string[], priceSignature?: string) => {
        const parts = [itemId];
        if (variantId) parts.push(variantId);
        if (addonIds && addonIds.length > 0) parts.push(addonIds.sort().join('-'));
        if (priceSignature) parts.push(`price_${priceSignature}`);
        return parts.join('_');
    };

    // Add item to cart with variant and addons
    const addToCart = () => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }
        if (!selectedItem) return;

        const cartItemId = generateCartItemId(
            selectedItem.id,
            selectedVariant?.id,
            selectedAddons.map(a => a.addon.id)
        );

        setCart((prevCart) => {
            const existingItem = prevCart.find((ci) => ci.id === cartItemId);
            if (existingItem) {
                // If item exists, increase quantity
                // Keep existing flags - this allows re-printing when quantity increases
                // Update notes if new notes provided, otherwise keep existing notes
                return prevCart.map((ci) =>
                    ci.id === cartItemId
                        ? {
                            ...ci,
                            quantity: ci.quantity + itemQuantity,
                            notes: itemNotes || ci.notes || selectedItem.notes || selectedItem.description || undefined,
                            // Keep isExisting and sentQuantity as they are
                            // This allows the item to be sent again if quantity increased
                        }
                        : ci
                );
            } else {
                // New item - not existing, no sent quantity
                return [...prevCart, {
                    id: cartItemId,
                    item: selectedItem,
                    variant: selectedVariant || undefined,
                    addons: selectedAddons,
                    quantity: itemQuantity,
                    notes: itemNotes || undefined, // Include notes from modal
                    isExisting: false,
                    sentQuantity: 0
                }];
            }
        });

        closeItemModal();
    };

    // Quick add to cart (no variants/addons - for simple items)
    const quickAddToCart = (item: MenuItem) => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }
        const cartItemId = generateCartItemId(item.id);

        console.log(`🛒 quickAddToCart called for: ${item.name}, CartItemId: ${cartItemId}`);
        console.log(`   Current cart items:`, cart.map(ci => ({ id: ci.id, name: ci.item.name, qty: ci.quantity, sentQty: ci.sentQuantity })));

        setCart((prevCart) => {
            const existingItem = prevCart.find((ci) => ci.id === cartItemId);

            console.log(`   Looking for cartItemId: ${cartItemId}`);
            console.log(`   All cart IDs:`, prevCart.map(ci => ci.id));
            console.log(`   Found existing:`, existingItem ? `YES - ${existingItem.item.name}` : 'NO');

            if (existingItem) {
                // If item exists, increase quantity
                // Keep existing isExisting and sentQuantity flags
                // This allows re-printing when quantity increases
                console.log(`    INCREMENTING: ${item.name}, Old Qty: ${existingItem.quantity}, New Qty: ${existingItem.quantity + 1}, SentQty: ${existingItem.sentQuantity || 0}`);
                return prevCart.map((ci) =>
                    ci.id === cartItemId
                        ? {
                            ...ci,
                            quantity: ci.quantity + 1,
                            // Keep isExisting and sentQuantity - don't reset them
                        }
                        : ci
                );
            } else {
                // New item - not existing, no sent quantity
                console.log(`    NEW ITEM: ${item.name}`);
                return [...prevCart, {
                    id: cartItemId,
                    item,
                    addons: [],
                    quantity: 1,
                    notes: item.notes || item.description || undefined, // Include notes from item
                    isExisting: false,
                    sentQuantity: 0
                }];
            }
        });
    };

    // Add Open Item to cart with custom name and price
    const addOpenItemToCart = () => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }
        if (!currentOpenItem) {
            toast({
                title: 'Error',
                description: 'No open item selected',
                variant: 'destructive'
            });
            return;
        }

        const customName = openItemName.trim();
        const customPrice = parseFloat(openItemPrice);

        if (!customName) {
            toast({
                title: 'Error',
                description: 'Please enter item name',
                variant: 'destructive'
            });
            return;
        }

        if (isNaN(customPrice) || customPrice <= 0) {
            toast({
                title: 'Error',
                description: 'Please enter a valid price',
                variant: 'destructive'
            });
            return;
        }

        // ✅ Check if open item with same name+price exists (only among NEW items, not DB items)
        setCart((prevCart) => {
            const existingOpenItem = prevCart.find((ci) =>
                ci.item.name === customName &&
                ci.item.base_price === customPrice &&
                ci.is_open_item === true &&
                !ci.isExisting // ✅ Only check new items, not existing DB items
            );

            if (existingOpenItem) {
                // Increase quantity of existing NEW cart item
                console.log(`✅ Open Item already exists in cart (new item), increasing quantity: ${customName}`);
                return prevCart.map((ci) =>
                    ci.id === existingOpenItem.id
                        ? { ...ci, quantity: ci.quantity + 1 }
                        : ci
                );
            } else {
                // Create unique cart item ID for open items (use timestamp for uniqueness)
                const cartItemId = `open_${Date.now()}`;

                // Create a modified item object with custom name and price
                const customItem: MenuItem = {
                    ...currentOpenItem,
                    name: customName,
                    short_name: customName,
                    base_price: customPrice,
                };

                // Add new open item to cart
                console.log(`✅ Adding new Open Item: ${customName} @ ₹${customPrice}`);
                return [
                    ...prevCart,
                    {
                        id: cartItemId,
                        item: customItem,
                        addons: [],
                        quantity: 1,
                        isExisting: false,
                        sentQuantity: 0,
                        is_open_item: true,
                        orderItemId: undefined // Will be set after DB insert
                    }
                ];
            }
        });

        console.log(`✅ Open Item processed: ${customName} @ ₹${customPrice}`);

        // Close modal and reset
        setShowOpenItemModal(false);
        setCurrentOpenItem(null);
        setOpenItemName('');
        setOpenItemPrice('');
    };

    // Cancellation modal states
    const [pendingCancelItem, setPendingCancelItem] = useState<CartItem | null>(null);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [newQuantityForReduce, setNewQuantityForReduce] = useState<number | null>(null);
    const [managerUserId, setManagerUserId] = useState<string | null>(null);
    const [partPaymentCancelled, setPartPaymentCancelled] = useState(false);

    // ✅ Helper: Check if cancelling the given item(s) would leave the order with zero active items
    const isLastActiveItemInOrder = (excludeOrderItemIds?: string[]): boolean => {
        if (!existingOrderId) return false; // No saved order yet, allow cart removal

        // Count active items from allOrderItems (DB source of truth)
        const excludeSet = new Set(excludeOrderItemIds || []);
        const activeDbItems = allOrderItems.filter((oi: any) =>
            !oi.is_cancelled && (oi.quantity || 0) > 0 && !excludeSet.has(oi.id)
        );

        // Also count unsent cart items (not yet in DB)
        const unsentCartItems = cart.filter(ci => !ci.isExisting && !ci.isCancelled && (ci.quantity || 0) > 0);

        const totalActive = activeDbItems.length + unsentCartItems.length;
        console.log(`🛡️ [LAST-ITEM-CHECK] Active DB items: ${activeDbItems.length}, Unsent cart items: ${unsentCartItems.length}, Total: ${totalActive}`);
        return totalActive === 0;
    };

    const showLastItemWarning = () => {
        toast({
            title: "⚠️ Last Item in Order",
            description: "This is the last item in the order. You need at least one item. Please add another item before cancelling this one.",
            variant: "destructive",
            duration: 5000
        });
    };

    const openCancelDialog = (cartItem: CartItem) => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }

        // ✅ Block cancellation if this is the last active item in the order
        if (cartItem.isExisting && cartItem.orderItemId) {
            const idsToExclude = cartItem.orderItemIds?.length ? cartItem.orderItemIds : [cartItem.orderItemId];
            if (isLastActiveItemInOrder(idsToExclude)) {
                showLastItemWarning();
                return;
            }
        } else if (cartItem.isExisting) {
            // Existing item without orderItemId — still check
            if (isLastActiveItemInOrder()) {
                showLastItemWarning();
                return;
            }
        }

        setPendingCancelItem(cartItem);
        setShowCancelDialog(true);
    };

    const executeCancelOrReduce = async () => {
        if (!pendingCancelItem) { setShowCancelDialog(false); return; }

        try {
            const isKOTSentItem = (pendingCancelItem.sentQuantity || 0) > 0 && pendingCancelItem.orderItemId;

            if (isKOTSentItem) {
                // Item was sent to kitchen - call backend API immediately to properly cancel
                // Use cancel_all_matching to handle combined items (same item across multiple KOTs)
                console.log(` Cancelling KOT-sent item via API: ${pendingCancelItem.item.name} (orderItemId: ${pendingCancelItem.orderItemId})`);

                const { cancelOrderItem } = await import('@/services/posApi');
                const result = await cancelOrderItem(
                    pendingCancelItem.orderItemId!,
                    'Cancelled from POS Terminal',
                    undefined,
                    undefined,
                    true // cancel_all_matching: cancel ALL pos_order_items rows for same item_id+variant_id
                );

                if (!result.success) {
                    throw new Error(result.error || 'Failed to cancel item');
                }

                console.log(`✅ Backend cancellation successful:`, result.data);
                const removedItemIds: string[] = Array.isArray(result.data?.removedItemIds) && result.data.removedItemIds.length > 0
                    ? result.data.removedItemIds.filter(Boolean)
                    : (pendingCancelItem.orderItemId ? [pendingCancelItem.orderItemId] : []);
                const removedItemIdsSet = new Set(removedItemIds);

                // Keep unsent local cart items intact. Remove only cancelled DB-linked rows.
                setCart(prev => prev.filter(ci => {
                    const sourceIds = [
                        ...(ci.orderItemIds || []),
                        ...(ci.orderItemId ? [ci.orderItemId] : [])
                    ].filter(Boolean);
                    if (sourceIds.length > 0) {
                        return !sourceIds.some(id => removedItemIdsSet.has(id));
                    }
                    return ci.id !== pendingCancelItem.id;
                }));

                // Keep local cancellation status in sync without full order reload.
                setAllOrderItems(prev => prev.filter((oi: any) => !removedItemIdsSet.has(oi.id)));
                setKots(prev => prev
                    .map((kot: any) => ({
                        ...kot,
                        items: (kot.items || []).filter((it: any) => !removedItemIdsSet.has(it.order_item_id))
                    }))
                    .filter((kot: any) => (kot.items || []).length > 0)
                );
                setEditingKotItems(prev => {
                    const next: Record<string, Record<string, number>> = { ...prev };
                    Object.keys(next).forEach((kotId) => {
                        const entries = Object.entries(next[kotId] || {})
                            .filter(([orderItemId]) => !removedItemIdsSet.has(orderItemId));
                        if (entries.length === 0) {
                            delete next[kotId];
                        } else {
                            next[kotId] = Object.fromEntries(entries);
                        }
                    });
                    return next;
                });

                toast({ title: 'Item Cancelled', description: `"${pendingCancelItem.item.name}" has been cancelled from all KOTs.` });
            } else {
                // Item not yet sent to kitchen - just remove from cart locally
                console.log(` Removing unsent item from cart: ${pendingCancelItem.item.name}`);
                setCart(prev => prev.filter(ci => ci.id !== pendingCancelItem.id));
                toast({ title: 'Item Removed', description: `"${pendingCancelItem.item.name}" removed from cart.` });
            }
        } catch (err: any) {
            console.error("Remove Error:", err);
            toast({ title: 'Error', description: err.message || 'Operation failed', variant: 'destructive' });
        } finally {
            setShowCancelDialog(false);
            setPendingCancelItem(null);
        }
    };

    const updateCartQuantity = (cartItemId: string, quantity: number) => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }
        if (quantity <= 0) { removeFromCart(cartItemId); return; }
        // Ensure quantity is rounded to 2 decimal places to avoid floating point issues
        const roundedQuantity = Math.round(quantity * 100) / 100;
        setCart((prevCart) => prevCart.map((ci) => ci.id === cartItemId ? { ...ci, quantity: roundedQuantity } : ci));
    };

    const removeFromCart = (cartItemId: string) => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }
        setCart((prevCart) => prevCart.filter((ci) => ci.id !== cartItemId));
    };

    // Update notes for a cart item
    const updateCartItemNotes = (cartItemId: string, notes: string) => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }
        setCart((prevCart) => prevCart.map((ci) =>
            ci.id === cartItemId ? { ...ci, notes } : ci
        ));
    };

    // Open price-change modal for a cart item
    const openPriceChangeModal = (cartItem: CartItem) => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }
        setCurrentCartItemForPriceChange(cartItem);
        setTempPriceOverride(cartItem.priceOverride != null ? String(cartItem.priceOverride) : String(getCartItemBasePrice(cartItem)));
        setTempPriceChangeReason(cartItem.priceChangeReason || '');
        setPriceChangeDialogOpen(true);
    };

    // Apply price override + reason, or clear override
    const applyPriceChange = (clearOverride: boolean) => {
        if (isSplitCartLocked()) {
            showSplitCartLockedWarning();
            return;
        }
        if (!currentCartItemForPriceChange) return;
        if (!clearOverride) {
            const reason = tempPriceChangeReason.trim();
            if (!reason) {
                toast({ title: 'Reason required', description: 'Please enter a reason for the price change.', variant: 'destructive' });
                return;
            }
            const newPrice = parseFloat(tempPriceOverride);
            if (isNaN(newPrice) || newPrice < 0) {
                toast({ title: 'Invalid price', description: 'Please enter a valid price.', variant: 'destructive' });
                return;
            }
        }
        const id = currentCartItemForPriceChange.id;
        setCart((prev) => prev.map((ci) => {
            if (ci.id !== id) return ci;
            if (clearOverride)
                return { ...ci, priceOverride: undefined, priceChangeReason: undefined, originalUnitPrice: undefined };
            const newPrice = parseFloat(tempPriceOverride);
            const base = getCartItemBasePrice(ci);
            return {
                ...ci,
                priceOverride: newPrice,
                priceChangeReason: tempPriceChangeReason.trim() || undefined,
                originalUnitPrice: base
            };
        }));
        setPriceChangeDialogOpen(false);
        setCurrentCartItemForPriceChange(null);
        setTempPriceOverride('');
        setTempPriceChangeReason('');
    };

    // Base price (menu/variant + addons) without override
    const getCartItemBasePrice = (cartItem: CartItem) => {
        let price = cartItem.variant?.price || cartItem.item?.base_price || 0;
        if (cartItem.addons && Array.isArray(cartItem.addons)) {
            cartItem.addons.forEach(a => {
                if (a?.addon?.price) price += a.addon.price * (a.quantity || 1);
            });
        }
        return price;
    };

    // Effective unit price: override if set, else base
    const getCartItemPrice = (cartItem: CartItem) => {
        if (cartItem.priceOverride != null && cartItem.priceOverride > 0)
            return cartItem.priceOverride;
        return getCartItemBasePrice(cartItem);
    };

    // Helper function to round monetary values to 2 decimal places
    // This prevents floating-point precision errors
    const roundToTwo = (num: number): number => {
        return Math.round(num * 100) / 100;
    };

    const calculateSubtotal = () => {
        // Calculate subtotal - for now, all items at their base price
        // Backward taxes will be extracted during tax calculation
        return roundToTwo(cart.reduce((sum, ci) => {
            const itemPrice = getCartItemPrice(ci);
            return sum + itemPrice * ci.quantity;
        }, 0));
    };

    // Get applicable taxes based on current order type
    const getApplicableTaxes = () => {
        if (!gstEnabled) return [];

        const orderTypeKey = orderType === 'DINE_IN' ? 'dine_in' :
            orderType === 'DELIVERY' ? 'delivery' : 'pickup';

        return restaurantTaxes.filter(tax =>
            tax.is_active !== false &&
            tax.order_types?.[orderTypeKey] === true
        );
    };

    // Calculate individual tax amounts for display
    const calculateTaxBreakdown = () => {
        const subtotal = calculateSubtotal();
        const discountAmount = calculateDiscount();
        const discountedAmount = subtotal - discountAmount;
        const applicableTaxes = getApplicableTaxes();

        return applicableTaxes.map(tax => {
            let taxAmount = 0;
            if (tax.type === 'PERCENTAGE') {
                if (tax.tax_type === 'FORWARD') {
                    // Forward tax: calculated on top of discounted amount
                    taxAmount = (discountedAmount * tax.amount) / 100;
                } else {
                    // Backward tax: extracted from the discounted amount
                    // If price is 100 and tax is 5%, base = 100/1.05 = 95.24, tax = 4.76
                    const baseAmount = discountedAmount / (1 + tax.amount / 100);
                    taxAmount = discountedAmount - baseAmount;
                }
            } else {
                // Fixed amount tax
                taxAmount = tax.amount;
            }

            return {
                ...tax,
                calculatedAmount: taxAmount
            };
        });
    };

    const calculateTax = () => {
        if (!gstEnabled) return 0;

        const taxBreakdown = calculateTaxBreakdown();
        return roundToTwo(taxBreakdown.reduce((sum, tax) => sum + tax.calculatedAmount, 0));
    };

    // Get total tax percentage for display (sum of all percentage-based taxes)
    const getTotalTaxPercentage = () => {
        const applicableTaxes = getApplicableTaxes();
        return applicableTaxes
            .filter(tax => tax.type === 'PERCENTAGE')
            .reduce((sum, tax) => sum + tax.amount, 0);
    };

    const calculateDiscount = () => {
        if (appliedDiscount) {
            const subtotal = calculateSubtotal();
            const hasPercentageDiscount = Number(appliedDiscount.percentage || 0) > 0;
            const computedOrderDiscount = hasPercentageDiscount
                ? roundToTwo((subtotal * Number(appliedDiscount.percentage || 0)) / 100)
                : roundToTwo(Number(appliedDiscount.amount || 0));

            // For split orders, proportionalize the discount by this person's share.
            // For percentage discounts, computedOrderDiscount is recalculated on current subtotal.
            if (selectedSplitPerson && orderMetadata?.is_split_bill) {
                const splitPerson = (orderMetadata.split_config as any[])?.find(
                    (p: any) => p.customer_name === selectedSplitPerson
                );
                if (splitPerson) {
                    return roundToTwo(computedOrderDiscount * (Number(splitPerson.percentage) / 100));
                }
            }
            return computedOrderDiscount;
        }
        // Fallback: split bill DB value when appliedDiscount is not set
        if (selectedSplitPerson && orderMetadata?.is_split_bill) {
            const splitBill: any = getSplitBillForPerson(orderMetadata, selectedSplitPerson);
            if (splitBill?.discount_amount !== undefined && splitBill?.discount_amount !== null) {
                return roundToTwo(Number(splitBill.discount_amount) || 0);
            }
        }
        const subtotal = calculateSubtotal();
        return roundToTwo(discountPercentage > 0 ? (subtotal * discountPercentage) / 100 : discountAmount);
    };

    const calculateTip = () => {
        const subtotal = calculateSubtotal();
        const discountedAmount = subtotal - calculateDiscount();
        return roundToTwo(tipPercentage > 0 ? (discountedAmount * tipPercentage) / 100 : tipAmount);
    };

    // Note: Service charge is now configured as a tax in the taxes array
    // No separate calculateServiceCharge function needed

    // Modified to respect give off options
    const calculateTaxWithGiveOff = () => {
        if (giveOffGst) return 0;
        return calculateTax();
    };

    // Service charge is now included in calculateTax() as part of taxes array
    const calculateTotalBeforeRounding = () => {
        const subtotal = calculateSubtotal();
        const discount = calculateDiscount();
        const tip = calculateTip();

        if (giveOffGst) {
            return roundToTwo(subtotal - discount + tip);
        }

        // Only add FORWARD (Exclusive) taxes to the total
        // BACKWARD (Inclusive) taxes are already part of the subtotal
        const forwardTaxes = calculateTaxBreakdown()
            .filter(tax => tax.tax_type === 'FORWARD')
            .reduce((sum, tax) => sum + tax.calculatedAmount, 0);

        return roundToTwo(subtotal + forwardTaxes - discount + tip);
    };

    const calculateRoundOff = () => {
        console.log('calculateRoundOff called:', { roundOffEnabled, roundingEnabled, roundingMethod, roundingTo });

        if (!roundOffEnabled || !roundingEnabled) {
            console.log('Round Off Disabled:', { roundOffEnabled, roundingEnabled });
            return 0;
        }

        // If method is NONE, don't round
        if (roundingMethod === "NONE") {
            console.log('Rounding method is NONE, skipping round off');
            return 0;
        }

        const total = calculateTotalBeforeRounding();

        console.log('Round Off Calculation:', {
            total,
            roundingTo,
            roundingMethod
        });

        // Ensure roundingTo is a valid positive number
        if (roundingTo <= 0) {
            console.log('Invalid roundingTo value:', roundingTo);
            return 0;
        }

        let rounded: number;
        switch (roundingMethod) {
            case "ROUND_UP":
                rounded = Math.ceil(total / roundingTo) * roundingTo;
                break;
            case "ROUND_DOWN":
                rounded = Math.floor(total / roundingTo) * roundingTo;
                break;
            case "ROUND_NEAREST":
            default:
                rounded = Math.round(total / roundingTo) * roundingTo;
                break;
        }

        // Round to 2 decimal places to avoid floating point issues
        rounded = Math.round(rounded * 100) / 100;
        const roundOffAmount = Math.round((rounded - total) * 100) / 100;

        console.log('Round Off Result:', { total, rounded, roundOffAmount, method: roundingMethod, to: roundingTo });

        return roundOffAmount;
    };

    const calculateFinalTotal = () => {
        const fullTotal = roundToTwo(calculateTotalBeforeRounding() + calculateRoundOff());
        if (selectedSplitPerson && orderMetadata?.split_config) {
            const splitBill: any = getSplitBillForPerson(orderMetadata, selectedSplitPerson);
            if (splitBill?.total_amount !== undefined && splitBill?.total_amount !== null) {
                return roundToTwo(Number(splitBill.total_amount) || 0);
            }
            const person = orderMetadata.split_config.find(p => p.customer_name === selectedSplitPerson);
            if (person) {
                return roundToTwo((fullTotal * person.percentage) / 100);
            }
        }
        return fullTotal;
    };

    const calculateDisplaySubtotal = () => {
        if (selectedSplitPerson && orderMetadata?.is_split_bill) {
            const splitBill: any = getSplitBillForPerson(orderMetadata, selectedSplitPerson);
            if (splitBill?.subtotal !== undefined && splitBill?.subtotal !== null) {
                return roundToTwo(Number(splitBill.subtotal) || 0);
            }
            const splitPerson = (orderMetadata.split_config as any[])?.find((p: any) => p.customer_name === selectedSplitPerson);
            if (splitPerson) {
                return roundToTwo(calculateSubtotal() * (Number(splitPerson.percentage) / 100));
            }
        }
        return calculateSubtotal();
    };

    const calculateDisplayTax = () => {
        if (selectedSplitPerson && orderMetadata?.is_split_bill) {
            const splitBill: any = getSplitBillForPerson(orderMetadata, selectedSplitPerson);
            if (splitBill?.tax_amount !== undefined && splitBill?.tax_amount !== null) {
                return roundToTwo(Number(splitBill.tax_amount) || 0);
            }
            const splitPerson = (orderMetadata.split_config as any[])?.find((p: any) => p.customer_name === selectedSplitPerson);
            if (splitPerson) {
                return roundToTwo(calculateTax() * (Number(splitPerson.percentage) / 100));
            }
        }
        return calculateTax();
    };

    const calculateDisplayDiscount = () => {
        if (selectedSplitPerson && orderMetadata?.is_split_bill) {
            // Prefer live appliedDiscount (proportionalized via calculateDiscount)
            if (appliedDiscount) {
                return calculateDiscount();
            }
            // Fallback: split bill DB value
            const splitBill: any = getSplitBillForPerson(orderMetadata, selectedSplitPerson);
            if (splitBill?.discount_amount !== undefined && splitBill?.discount_amount !== null) {
                return roundToTwo(Number(splitBill.discount_amount) || 0);
            }
            const splitPerson = (orderMetadata.split_config as any[])?.find((p: any) => p.customer_name === selectedSplitPerson);
            if (splitPerson) {
                return roundToTwo(calculateDiscount() * (Number(splitPerson.percentage) / 100));
            }
        }
        return calculateDiscount();
    };

    const calculateDisplayRoundOff = () => {
        if (selectedSplitPerson && orderMetadata?.is_split_bill) {
            const splitBill: any = getSplitBillForPerson(orderMetadata, selectedSplitPerson);
            if (splitBill?.round_off !== undefined && splitBill?.round_off !== null) {
                return roundToTwo(Number(splitBill.round_off) || 0);
            }
            const splitPerson = (orderMetadata.split_config as any[])?.find((p: any) => p.customer_name === selectedSplitPerson);
            if (splitPerson) {
                return roundToTwo(calculateRoundOff() * (Number(splitPerson.percentage) / 100));
            }
        }
        return calculateRoundOff();
    };

    const isSplitCartLocked = () => !!(orderMetadata?.is_split_bill && selectedSplitPerson);
    const showSplitCartLockedWarning = () => {
        toast({
            title: "Warning",
            description: "Can not change in cart item.",
            variant: "destructive"
        });
    };
    // Calculate total from all payment splits
    const calculateTotalPaidFromSplits = () => {
        return paymentSplits.reduce((sum, split) => sum + split.amount, 0);
    };

    // Calculate change (only for cash payments)
    const calculateChange = () => {
        const cashSplit = paymentSplits.find(s => s.method === 'CASH');
        if (cashSplit && cashSplit.customerPaid) {
            return Math.max(0, cashSplit.customerPaid - cashSplit.amount);
        }
        // Fallback to old method if no payment splits
        if (paymentSplits.length === 0) {
            return Math.max(0, customerPaidAmount - calculateFinalTotal());
        }
        return 0;
    };

    const getCartItemCount = () => cart.reduce((sum, ci) => sum + ci.quantity, 0);

    const getNextPaymentSplitId = (suffix: string = '') => {
        paymentSplitIdCounterRef.current += 1;
        return `split_${Date.now()}_${paymentSplitIdCounterRef.current}${suffix}`;
    };

    // Add payment split
    const addPaymentSplit = (method: PaymentMode) => {
        const newSplit: PaymentSplit = {
            id: getNextPaymentSplitId(),
            method,
            amount: 0,
            customerPaid: method === 'CASH' ? 0 : undefined
        };
        setPaymentSplits(prev => [...prev, newSplit]);
    };

    // New Auto-Split logic for Phase 10
    const handlePartPaymentAutoSplit = (method: PaymentMode) => {
        const total = calculateFinalTotal();

        // If method is CASH, just set it as a single split of CASH
        if (method === 'CASH') {
            setPaymentSplits([{
                id: getNextPaymentSplitId('_cash'),
                method: 'CASH',
                amount: total,
                customerPaid: total
            }]);
            return;
        }

        // If method is NOT CASH, set it as 1st split and CASH as 2nd split.
        // Refinement Phase 12: Preserve existing amount if available.
        setPaymentSplits(prev => {
            const existingAmount = (prev.length > 0 && prev[0].method !== 'CASH')
                ? prev[0].amount
                : 0;

            return [
                {
                    id: prev[0]?.id || getNextPaymentSplitId('_1'),
                    method: method,
                    amount: existingAmount,
                },
                {
                    id: prev[1]?.id || getNextPaymentSplitId('_2'),
                    method: 'CASH',
                    amount: Math.max(0, total - existingAmount),
                    customerPaid: Math.max(0, total - existingAmount)
                }
            ];
        });
    };

    // Remove payment split
    const removePaymentSplit = (id: string) => {
        // Track explicit split cancellation so Save can trigger mark-unpaid flow.
        setPartPaymentCancelled(true);
        setPaymentSplits(prev => prev.filter(s => s.id !== id));
    };

    // Update payment split amount
    const updatePaymentSplit = (id: string, updates: Partial<PaymentSplit>) => {
        setPaymentSplits(prev => {
            const newSplits = prev.map(s => s.id === id ? { ...s, ...updates } : s);

            // Auto-balance logic for Phase 10:
            // If we have 2 splits and the second one is CASH, and we just updated the FIRST split's amount
            if (newSplits.length === 2 && newSplits[1].method === 'CASH' && updates.amount !== undefined && id === newSplits[0].id) {
                const total = calculateFinalTotal();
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

    // Calculate remaining amount to split
    const calculateRemainingAmount = () => {
        const totalPaid = calculateTotalPaidFromSplits();
        const finalTotal = calculateFinalTotal();
        return Math.max(0, finalTotal - totalPaid);
    };

    const partPaymentTotal = calculateFinalTotal();
    const totalSplitAmount = showPaymentSplit ? roundToTwo(calculateTotalPaidFromSplits()) : 0;
    const overflowingSplit = showPaymentSplit
        ? paymentSplits.find(split => (split.amount || 0) > partPaymentTotal)
        : undefined;
    const hasCombinedSplitOverflow = showPaymentSplit && (totalSplitAmount - partPaymentTotal) > 0.009;
    const hasCashPartPaymentOverflow = !!overflowingSplit || hasCombinedSplitOverflow;

    // Auto-fill remaining amount to next split
    const autoFillRemaining = (id: string) => {
        const remaining = calculateRemainingAmount();
        if (remaining > 0) {
            updatePaymentSplit(id, { amount: remaining });
        }
    };

    const getPaymentMethodsList = () =>
        Object.entries(paymentMethodsEnabled)
            .filter(([_, enabled]) => enabled === true)
            .map(([key]) => getPaymentConfig(key));

    const hasPartPaymentDraftChanges = () => {
        if (!partPaymentSnapshotRef.current) return false;
        const currentState = JSON.stringify({
            showPaymentSplit,
            paymentSplits
        });
        const snapshotState = JSON.stringify(partPaymentSnapshotRef.current);
        return currentState !== snapshotState;
    };

    const openPartPaymentPanel = (enablePartPayment: boolean = true) => {
        partPaymentSnapshotRef.current = {
            showPaymentSplit,
            paymentSplits: paymentSplits.map(split => ({ ...split }))
        };

        if (enablePartPayment && !showPaymentSplit) {
            setShowPaymentSplit(true);
            if (paymentSplits.length === 0) {
                if (paymentMode !== 'CASH') {
                    handlePartPaymentAutoSplit(paymentMode);
                } else {
                    addPaymentSplit(paymentMode);
                }
            }
        }

        setIsPartPaymentPanelOpen(true);
    };

    const restorePartPaymentSnapshot = () => {
        const snapshot = partPaymentSnapshotRef.current;
        if (snapshot) {
            setShowPaymentSplit(snapshot.showPaymentSplit);
            setPaymentSplits(snapshot.paymentSplits.map(split => ({ ...split })));
        }
        setIsPartPaymentPanelOpen(false);
        partPaymentSnapshotRef.current = null;
    };

    const closePartPaymentPanel = (mode: 'save' | 'discard' = 'save') => {
        if (mode === 'discard') {
            if (hasPartPaymentDraftChanges()) {
                const shouldDiscard = window.confirm('Discard part payment changes?');
                if (!shouldDiscard) return;
            }
            restorePartPaymentSnapshot();
            return;
        }

        setIsPartPaymentPanelOpen(false);
        partPaymentSnapshotRef.current = null;
    };

    const disablePartPayment = () => {
        setShowPaymentSplit(false);
        setIsPartPaymentPanelOpen(false);
        setPaymentSplits([]);
        partPaymentSnapshotRef.current = null;
    };

    // Helper function to check if split bill has saved bills
    const hasSavedBillsForSplitOrder = () => {
        // Check if order is a split bill by checking split_config
        // split_config is always present when a split bill is created
        const result = orderMetadata?.is_split_bill &&
            orderMetadata?.split_config &&
            orderMetadata.split_config.length > 0;

        // Debug logging
        console.log('🔍 [SPLIT-BILL-CHECK] hasSavedBillsForSplitOrder:', result, {
            is_split_bill: orderMetadata?.is_split_bill,
            split_config_exists: !!orderMetadata?.split_config,
            split_config_count: orderMetadata?.split_config?.length || 0,
            pos_bills_exists: !!orderMetadata?.pos_bills,
            pos_bills_count: orderMetadata?.pos_bills?.length || 0,
            orderMetadata_exists: !!orderMetadata
        });

        return result;
    };

    const handleSplitPersonSelect = (personName: string, isSettled?: boolean) => {
        if (isSettled) return;
        if (!personName || personName === selectedSplitPerson) return;

        if (splitPersonDirty) {
            toast({
                title: "Unsaved Changes",
                description: "Save current split person details before switching.",
                variant: "destructive"
            });
            return;
        }

        setSelectedSplitPerson(personName);
    };

    const saveSplitPersonProfileIfDirty = async () => {
        if (!existingOrderId || !hasSavedBillsForSplitOrder() || !selectedSplitPerson) return true;
        if (!splitPersonDirty) return true;

        const nextName = (customerName || '').trim();
        if (!nextName) {
            toast({
                title: "Name Required",
                description: "Split person name cannot be empty.",
                variant: "destructive"
            });
            return false;
        }

        const duplicateName = ((orderMetadata?.split_config as any[]) || []).some((person: any) =>
            String(person?.customer_name || '').trim().toLowerCase() === nextName.toLowerCase() &&
            String(person?.customer_name || '').trim().toLowerCase() !== String(selectedSplitPerson).trim().toLowerCase()
        );

        if (duplicateName) {
            toast({
                title: "Duplicate Name",
                description: "Split person name must be unique.",
                variant: "destructive"
            });
            return false;
        }

        try {
            const userId = await getCurrentUserId();
            const response = await addItemsToOrder(existingOrderId, [], {
                generate_kot: false,
                print_kot: false,
                split_person_name: selectedSplitPerson,
                customer_name: nextName,
                customer_phone: (customerPhone?.trim() || null) as any,
                customer_email: (customerEmail?.trim() || null) as any,
                customer_address: (customerAddress?.trim() || null) as any,
                customer_gst: (customerGst?.trim() || null) as any,
                is_gst_bill: isGstBill,
                number_of_person: (Number(numberOfPerson) > 0 ? Number(numberOfPerson) : null) as any,
                captain_id: (captainId?.trim() || null) as any,
                notes: (orderNotes?.trim() || null) as any
            } as any, userId || undefined) as any;

            if (!response?.success) {
                toast({
                    title: "Save Failed",
                    description: response?.error || "Could not save split person details.",
                    variant: "destructive"
                });
                return false;
            }

            const nextSelectedName = (response?.data?.updated_split_person?.customer_name || nextName).trim();
            if (nextSelectedName && nextSelectedName !== selectedSplitPerson) {
                setSelectedSplitPerson(nextSelectedName);
            }

            if (response?.data?.order) {
                setOrderMetadata(response.data.order);
                const refreshedProfile = buildSplitPersonProfile(response.data.order, nextSelectedName || selectedSplitPerson);
                if (refreshedProfile) {
                    applySplitPersonProfileToForm(refreshedProfile);
                    setSplitPersonBaseline(refreshedProfile);
                } else {
                    setSplitPersonBaseline(getCurrentSplitProfileSnapshot(nextSelectedName || selectedSplitPerson));
                }
            } else {
                setSplitPersonBaseline(getCurrentSplitProfileSnapshot(nextSelectedName || selectedSplitPerson));
            }

            setSplitPersonDirty(false);
            return true;
        } catch (error: any) {
            toast({
                title: "Save Failed",
                description: error?.message || "Could not save split person details.",
                variant: "destructive"
            });
            return false;
        }
    };

    // Helper function to check if bill has been printed
    const hasBillBeenPrinted = () => {
        // Check if there are any bills created (printed)
        const result = orderMetadata?.pos_bills &&
            orderMetadata.pos_bills.length > 0;

        console.log('🔍 [BILL-PRINT-CHECK] hasBillBeenPrinted:', result, {
            pos_bills_count: orderMetadata?.pos_bills?.length || 0
        });

        return result;
    };
    const isTakeawayOrDelivery = orderType === "TAKEAWAY" || orderType === "DELIVERY";

    const handleSaveForTakeawayDelivery = async () => {
        if (hasCashPartPaymentOverflow) return;
        if (!existingOrderId && cart.length === 0) return;

        if (orderMetadata?.is_split_bill && !selectedSplitPerson) {
            toast({
                title: "Select Person",
                description: "Please select a split person first.",
                variant: "destructive"
            });
            return;
        }

        if (orderMetadata?.is_split_bill) {
            const splitProfileSaved = await saveSplitPersonProfileIfDirty();
            if (!splitProfileSaved) return;
        }

        setPrintingBill(true);
        try {
            const saveResult = await handleCreateKOT(true, false);
            if (!saveResult.success) return;

            const orderIdToPrint = saveResult.orderId || existingOrderId;
            if (!orderIdToPrint) {
                throw new Error("Order ID not found");
            }

            if (orderMetadata?.is_split_bill) {
                await handlePrintSplitBill();
                return;
            }

            const response = await printBillMobile(orderIdToPrint);
            if (!response.success) {
                toast({
                    title: "Error",
                    description: response.error || "Failed to print bill",
                    variant: "destructive"
                });
                return;
            }

            toast({
                title: "Saved & Printed",
                description: `KOT and bill ${getBillSequenceNumber(response.data?.bill?.bill_number || '')} sent to printer.`,
                duration: 3000
            });
            setBillPrinted(true);
            await loadFullOrderToCart(orderIdToPrint);
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.message || "Failed to save and print.",
                variant: "destructive"
            });
        } finally {
            setPrintingBill(false);
        }
    };

    const shouldDisableSaveButton = () => {
        if (hasCashPartPaymentOverflow) return true;

        // If it's a split bill with saved bills
        if (hasSavedBillsForSplitOrder()) {
            // Allow only if a person is selected and they aren't paid yet
            if (selectedSplitPerson) {
                const personConfig = (orderMetadata?.split_config as any[])?.find(
                    (p: any) => p.customer_name === selectedSplitPerson
                );
                const isPersonPaid = !!personConfig?.is_paid;
                // For paid split person, allow Save to update payment method
                if (isPersonPaid) return false;
                return isOrderPaid;
            }
            return true;
        }

        // For paid regular orders, allow Save to update payment method
        if (isOrderPaid) return !existingOrderId;

        // If order exists, allow saving to update details (even if cart is empty)
        if (existingOrderId) return false;

        // If new order (no ID), disable if cart is empty (cannot create empty order)
        return cart.length === 0;
    };

    // Helper function to check if split button should be disabled
    const shouldDisableSplitButton = () => {
        if (hasCashPartPaymentOverflow) return true;

        // Disable for new orders that haven't been saved yet
        if (!existingOrderId) return true;

        // If it's already a split bill, we should keep it enabled 
        // until all persons are paid
        if (orderMetadata?.is_split_bill) {
            const allPaid = orderMetadata.split_config?.every(p => p.is_paid);
            return allPaid || isOrderPaid;
        }

        // Disable only if order is already paid
        return isOrderPaid;
    };

    const handleDiscountChange = (type: "amount" | "percentage", value: number) => {
        if (type === "amount") { setDiscountAmount(value); setDiscountPercentage(0); }
        else { setDiscountPercentage(value); setDiscountAmount(0); }
    };

    const handleTipChange = (type: "amount" | "percentage", value: number) => {
        if (type === "amount") { setTipAmount(value); setTipPercentage(0); }
        else { setTipPercentage(value); setTipAmount(0); }
    };

    const handleAction = async (action: string) => {
        if (cart.length === 0) {
            toast({ title: "Error", description: "Cart is empty", variant: "destructive" });
            return;
        }
        toast({ title: "Action", description: `${action} action simulated` });
    };

    // Quick Settle: Create order and settle bill in one action
    const handleQuickSettle = async () => {
        if (cart.length === 0) {
            toast({
                title: "Empty Cart",
                description: "Please add items to cart before settling",
                variant: "destructive"
            });
            return;
        }

        setSettlingBill(true);
        setCreatingOrder(true);

        try {
            let orderId = existingOrderId;

            // Get detailed tax breakdown for storage
            const taxBreakdown = giveOffGst ? [] : calculateTaxBreakdown().map(tax => ({
                id: tax.id,
                title: tax.title,
                tax_type: tax.tax_type,
                type: tax.type,
                rate: tax.amount,
                amount: tax.calculatedAmount
            }));

            // Step 1: Create order if it doesn't exist
            if (!orderId) {
                console.log('📦 Quick Settle: Creating order first...');

                const orderItems: OrderItemRequest[] = cart.map(item => {
                    const unitPrice = getCartItemPrice(item);
                    const base: OrderItemRequest = {
                        item_id: item.item.id,
                        variant_id: item.variant?.id,
                        item_name: item.item.name,
                        variant_name: item.variant?.name,
                        quantity: item.quantity,
                        unit_price: unitPrice,
                        total_amount: unitPrice * item.quantity,
                        notes: item.notes
                    };
                    if (item.priceOverride != null && item.priceChangeReason) {
                        base.price_change_reason = item.priceChangeReason;
                        base.original_unit_price = item.originalUnitPrice;
                    }
                    return base;
                });

                const orderData: CreateOrderRequest = {
                    table_id: tableId || undefined,
                    order_type: orderType,
                    customer_name: customerName || undefined,
                    customer_phone: customerPhone || undefined,
                    customer_email: customerEmail || undefined,
                    customer_address: customerAddress || undefined,
                    customer_gst: customerGst || undefined,
                    is_gst_bill: isGstBill || false,
                    captain_id: captainId || undefined,
                    notes: orderNotes || undefined,
                    items: orderItems,
                    subtotal: calculateSubtotal(),
                    tax_amount: calculateTaxWithGiveOff(),
                    tax_breakdown: taxBreakdown,
                    service_charge: 0, // Service charge is now part of taxes
                    discount_amount: calculateDiscount(),
                    discount_percentage: appliedDiscount?.percentage || 0,
                    discount_reason: appliedDiscount?.reason || undefined,
                    discount_code: appliedDiscount?.code || undefined,
                    round_off: calculateRoundOff(),
                    total_amount: calculateFinalTotal(),
                    generate_kot: false, // Quick Settle doesn't need KOT
                    custom_date: isOldBill && customBillDate ? new Date(customBillDate).toISOString() : undefined
                } as CreateOrderRequest & { custom_bill_number?: string };

                // Add custom_bill_number if provided (may not be in type definition)
                if (isOldBill && customBillNumber) {
                    (orderData as any).custom_bill_number = customBillNumber;
                }

                const userId = await getCurrentUserId();
                const createResponse = await createOrder(restaurant!.id, orderData, userId);

                if (!createResponse.success || !createResponse.data?.order?.id) {
                    throw new Error(createResponse.error || "Failed to create order");
                }

                orderId = createResponse.data.order.id;
                setExistingOrderId(orderId);

                toast({
                    title: "Order Created",
                    description: "Order created successfully, now settling bill...",
                    duration: 2000
                });
            }

            // Step 2: Settle the bill
            console.log('💰 Quick Settle: Settling bill...');

            const finalTotal = calculateFinalTotal();
            let totalPaid = showPaymentSplit && paymentSplits.length > 0
                ? calculateTotalPaidFromSplits()
                : customerPaidAmount || finalTotal;

            // If difference is less than 1 paisa, treat as full payment
            if (Math.abs(totalPaid - finalTotal) < 0.01) {
                totalPaid = finalTotal;
            }

            const customerPaidTotal = showPaymentSplit && paymentSplits.length > 0
                ? paymentSplits.reduce((sum, split) => sum + (split.customerPaid || split.amount), 0)
                : customerPaidAmount || finalTotal;

            const primaryPaymentMode = showPaymentSplit && paymentSplits.length > 0
                ? paymentSplits[0].method
                : paymentMode;

            const settlementData: SettleBillRequest = {
                tip_amount: tipAmount,
                round_off: calculateRoundOff(),
                total_amount: finalTotal,
                paid_amount: totalPaid,
                payment_amount: totalPaid,
                customer_paid: customerPaidTotal,
                payment_mode: primaryPaymentMode,
                payments: (paymentSplits.length > 0 && showPaymentSplit) ? paymentSplits.map(split => ({
                    method: split.method,
                    amount: split.amount,
                    customer_paid: split.customerPaid || split.amount
                })) : undefined,
                customer_name: customerName || undefined,
                customer_phone: customerPhone || undefined,
                customer_email: customerEmail || undefined,
                table_number: tableNumber || undefined,
                custom_date: isOldBill && customBillDate ? new Date(customBillDate).toISOString() : undefined,
                custom_bill_number: isOldBill && customBillNumber ? customBillNumber : undefined,
                print_bill: false,
                print_kot: false
            };

            const userId = await getCurrentUserId();
            const settleResponse = await settleBill(orderId, settlementData, userId) as any;

            if (settleResponse.success && settleResponse.data) {
                const changeAmount = calculateChange();
                const dueAmount = Math.max(0, calculateFinalTotal() - totalPaid);

                // Store the settled bill data for PDF generation
                const billDataForPDF = {
                    ...settleResponse.data.bill,
                    items: cart.map(item => ({
                        item_name: item.item.name,
                        quantity: item.quantity,
                        unit_price: getCartItemPrice(item),
                        total_price: item.quantity * getCartItemPrice(item),
                        variant_name: item.variant?.name,
                        addons: item.addons?.map(a => ({ name: a.addon.name, price: a.addon.price })),
                        instructions: item.notes
                    })),
                    subtotal: calculateSubtotal(),
                    tax_amount: calculateTaxWithGiveOff(),
                    tax_breakdown: taxBreakdown,
                    discount_amount: calculateDiscount(),
                    total_amount: calculateFinalTotal(),
                    paid_amount: totalPaid,
                    payment_method: (paymentSplits.length > 0 && showPaymentSplit) ? paymentSplits.map(s => `${s.method}: ₹${s.amount}`).join(', ') : primaryPaymentMode,
                    change_amount: changeAmount,
                    due_amount: dueAmount,
                    customer_name: customerName,
                    customer_phone: customerPhone,
                    customer_email: customerEmail,
                    customer_address: customerAddress,
                    table_number: tableNumber,
                    order_type: orderType,
                    waiter_name: captainId ? (availableCaptains.find(c => c.user_id === captainId)?.users?.first_name || '') + ' ' + (availableCaptains.find(c => c.user_id === captainId)?.users?.last_name || '') : undefined,
                    notes: orderNotes
                };

                setLastSettledBill(billDataForPDF);

                toast({
                    title: "Quick Settle Complete! ✅",
                    description: `Order created and bill ${getBillSequenceNumber(settleResponse.data.bill?.bill_number || '')} settled successfully`,
                    duration: 3000
                });

                if (changeAmount > 0) {
                    toast({
                        title: "Change Amount",
                        description: `Change to return: ₹${changeAmount.toFixed(2)}`,
                        duration: 5000
                    });
                }

                if (dueAmount > 0) {
                    toast({
                        title: "⚠️ Bill Settled with Remaining Amount",
                        description: `Bill settled successfully. ₹${dueAmount.toFixed(2)} remaining to be paid. Payment Status: PARTIAL`,
                        variant: "default",
                        duration: 6000
                    });
                }

                // Clear cart and reset form
                setTimeout(() => {
                    setCart([]);
                    setExistingOrderId(null);
                    setBillPrinted(false);

                    setExistingOrderItems([]);
                    setCustomerName("");
                    setCustomerPhone("");
                    setCustomerEmail("");
                    setCustomerAddress("");
                    setCaptainId("");
                    setOrderNotes("");
                    setDiscountAmount(0);
                    setDiscountPercentage(0);
                    setRoundOffEnabled(false);
                    setCustomerPaidAmount(0);
                    setPaymentMode("CASH");
                    setPaymentSplits([]);
                    setShowPaymentSplit(false);
                    setTipAmount(0);
                    setTipPercentage(0);
                    setCustomBillDate('');
                    setCustomBillNumber('');
                    generateBillNumber();
                }, 2000);
            } else {
                throw new Error(settleResponse.error || "Failed to settle bill");
            }
        } catch (error: any) {
            console.error('Quick Settle error:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to quick settle. Please try again.",
                variant: "destructive"
            });
        } finally {
            setSettlingBill(false);
            setCreatingOrder(false);
        }
    };

    const handleSettleBill = async (printBill: boolean = true) => {
        if (cart.length === 0) {
            toast({ title: "Error", description: "Cart is empty. Add items first.", variant: "destructive" });
            return;
        }

        if (!existingOrderId) {
            toast({
                title: "Error",
                description: "Please generate KOT first before settling bill",
                variant: "destructive"
            });
            return;
        }

        // Validation for split bill: A person must be selected
        if (orderMetadata?.is_split_bill && !selectedSplitPerson) {
            toast({
                title: "Selection Required",
                description: "Please select a person to settle from the split bill list.",
                variant: "destructive"
            });
            return;
        }

        // Common validation for payment inputs before settling
        const finalTotal = calculateFinalTotal();
        const currentDiscountAmount = calculateDiscount();
        const currentDiscountPercentage = appliedDiscount?.percentage || 0;
        const currentDiscountReason = appliedDiscount?.reason || undefined;
        const currentDiscountCode = appliedDiscount?.code || undefined;
        const existingDiscountAmount = Number(orderMetadata?.discount_amount || 0);
        const existingDiscountPercentage = Number(orderMetadata?.discount_percentage || 0);
        const existingDiscountReason = orderMetadata?.discount_reason || undefined;
        const existingDiscountCode = orderMetadata?.discount_code || undefined;
        const shouldSyncDiscountBeforeSettle =
            Math.abs(existingDiscountAmount - currentDiscountAmount) > 0.009
            || existingDiscountPercentage !== Number(currentDiscountPercentage)
            || (existingDiscountReason || '') !== (currentDiscountReason || '')
            || (existingDiscountCode || '') !== (currentDiscountCode || '');

        if (showPaymentSplit) {
            const totalPaidSplits = calculateTotalPaidFromSplits();
            if (paymentSplits.length === 0 || totalPaidSplits === 0) {
                toast({
                    title: "Payment Required",
                    description: "Add at least one payment method with amount before Settle & Save in Part Payment mode.",
                    variant: "destructive"
                });
                return;
            }
        } else {
            // Single payment mode: require a paid amount unless explicitly using credit/due
            if (customerPaidAmount <= 0 && paymentMode !== 'CREDIT') {
                toast({
                    title: "Payment Required",
                    description: "Enter the paid amount, or switch to Part Payment / Credit before Settle & Save.",
                    variant: "destructive"
                });
                return;
            }
        }

        setSettlingBill(true);

        try {
            if (shouldSyncDiscountBeforeSettle && existingOrderId) {
                const { updateOrderDiscount } = await import('@/services/posApi');
                const discountRes = await updateOrderDiscount(existingOrderId, {
                    discount_amount: currentDiscountAmount,
                    discount_percentage: currentDiscountPercentage,
                    discount_reason: currentDiscountReason,
                    discount_code: currentDiscountCode
                });

                if (!discountRes?.success) {
                    throw new Error(discountRes?.error || 'Could not save discount before settlement.');
                }
            }

            // Get detailed tax breakdown for storage
            const taxBreakdown = giveOffGst ? [] : calculateTaxBreakdown().map(tax => ({
                id: tax.id,
                title: tax.title,
                tax_type: tax.tax_type,
                type: tax.type,
                rate: tax.amount,
                amount: tax.calculatedAmount
            }));

            // Calculate final totals and payment amounts
            const finalTotal = calculateFinalTotal();

            // Use payment splits if available, otherwise fallback to single payment
            let totalPaid: number;
            let primaryPaymentMode: PaymentMode;
            let customerPaidTotal: number;

            if (paymentSplits.length > 0 && showPaymentSplit) {
                totalPaid = calculateTotalPaidFromSplits();
                primaryPaymentMode = paymentSplits[0].method;
                const cashSplit = paymentSplits.find(s => s.method === 'CASH');
                customerPaidTotal = cashSplit?.customerPaid || totalPaid;
            } else {
                // Fallback to old single payment method
                const tendered = customerPaidAmount > 0 ? customerPaidAmount : 0;
                totalPaid = Math.min(tendered, finalTotal);
                primaryPaymentMode = paymentMode;
                customerPaidTotal = tendered;
            }

            // If difference is less than 1 paisa, treat as full payment
            if (Math.abs(totalPaid - finalTotal) < 0.01) {
                totalPaid = finalTotal;
            }

            // Calculate remaining amount before settling
            const remainingAmount = Math.max(0, finalTotal - totalPaid);

            // Show warning if there's a remaining amount and get confirmation
            if (remainingAmount > 0.01) {
                const confirmMessage = `Bill Total: ₹${finalTotal.toFixed(2)}\nPaid Amount: ₹${totalPaid.toFixed(2)}\n\n⚠️ Remaining Amount: ₹${remainingAmount.toFixed(2)}\n\nThis bill will be settled with ₹${remainingAmount.toFixed(2)} remaining (PARTIAL PAYMENT).\n\nDo you want to continue?`;
                if (!confirm(confirmMessage)) {
                    setSettlingBill(false);
                    return;
                }
            }

            const fullSubtotal = calculateSubtotal();
            const fullTaxAmount = calculateTaxWithGiveOff();
            const fullServiceCharge = 0;
            const fullDiscountAmount = calculateDiscount();
            const fullRoundOff = calculateRoundOff();
            const isSplitSettlement = !!(orderMetadata?.is_split_bill && selectedSplitPerson);
            const splitConfig = ((orderMetadata?.split_config as any[]) || []).find(
                (p: any) => p.customer_name === selectedSplitPerson
            );
            const splitRatio = isSplitSettlement ? ((Number(splitConfig?.percentage || 100) || 100) / 100) : 1;
            const splitBill = isSplitSettlement
                ? ((orderMetadata?.pos_bills as any[]) || []).find((b: any) =>
                    b.customer_name === selectedSplitPerson || (splitConfig?.bill_id && b.id === splitConfig.bill_id)
                )
                : null;
            const shouldUseStoredSplitValues = isSplitSettlement && splitBill?.bill_status === 'SETTLED';
            const resolveSplitAmount = (splitValue: any, fullValue: number) => {
                if (!isSplitSettlement) return roundToTwo(fullValue || 0);
                if (shouldUseStoredSplitValues && splitValue !== undefined && splitValue !== null) {
                    return roundToTwo(Number(splitValue) || 0);
                }
                return roundToTwo((Number(fullValue || 0) * splitRatio));
            };
            const splitFallbackTaxBreakdown = taxBreakdown.map((tax: any) => ({
                ...tax,
                amount: roundToTwo((Number(tax?.amount || 0) * splitRatio))
            }));
            const settleSubtotal = resolveSplitAmount(splitBill?.subtotal, fullSubtotal);
            const settleTaxAmount = resolveSplitAmount(splitBill?.tax_amount, fullTaxAmount);
            const settleServiceCharge = resolveSplitAmount(splitBill?.service_charge, fullServiceCharge);
            const settleDiscountAmount = resolveSplitAmount(splitBill?.discount_amount, fullDiscountAmount);
            const settleRoundOff = resolveSplitAmount(splitBill?.round_off, fullRoundOff);
            const settleTaxBreakdown = isSplitSettlement
                ? ((shouldUseStoredSplitValues && Array.isArray(splitBill?.tax_breakdown) && splitBill.tax_breakdown.length > 0)
                    ? splitBill.tax_breakdown
                    : splitFallbackTaxBreakdown)
                : taxBreakdown;
            const settleDiscountPercentage = isSplitSettlement
                ? (shouldUseStoredSplitValues
                    ? (splitBill?.discount_percentage ?? appliedDiscount?.percentage ?? discountPercentage ?? 0)
                    : (appliedDiscount?.percentage ?? discountPercentage ?? 0))
                : (appliedDiscount?.percentage || 0);
            const settleDiscountReason = isSplitSettlement
                ? (shouldUseStoredSplitValues
                    ? (splitBill?.discount_reason ?? appliedDiscount?.reason)
                    : appliedDiscount?.reason)
                : appliedDiscount?.reason;
            const settleDiscountCode = isSplitSettlement
                ? (shouldUseStoredSplitValues
                    ? (splitBill?.discount_code ?? appliedDiscount?.code)
                    : appliedDiscount?.code)
                : appliedDiscount?.code;
            const settleTotalAmount = isSplitSettlement
                ? resolveSplitAmount(splitBill?.total_amount, finalTotal)
                : finalTotal;

            const settlementData: SettleBillRequest = {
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
                paid_amount: totalPaid,
                payment_amount: totalPaid,
                customer_paid: customerPaidTotal,
                payment_mode: primaryPaymentMode,
                // Add payments array for multiple payments
                payments: (paymentSplits.length > 0 && showPaymentSplit) ? paymentSplits.map(split => ({
                    method: split.method,
                    amount: split.amount,
                    customer_paid: split.customerPaid || split.amount
                })) : undefined,
                customer_name: customerName || undefined,
                customer_phone: customerPhone || undefined,
                customer_email: customerEmail || undefined,
                customer_gst: customerGst || undefined,
                is_gst_bill: isGstBill,
                table_number: tableNumber || undefined,
                custom_date: isOldBill && customBillDate ? new Date(customBillDate).toISOString() : undefined,
                custom_bill_number: isOldBill && customBillNumber ? customBillNumber : undefined,
                split_person_name: selectedSplitPerson || undefined,
                print_bill: printBill,
                print_kot: false
            };

            console.log('💰 Settling bill with data:', settlementData);

            const userId = await getCurrentUserId();
            const response = await settleBill(existingOrderId, settlementData, userId);

            if (response.success && response.data) {
                const changeAmount = calculateChange(); // Use our calculated change from splits
                const dueAmount = Math.max(0, finalTotal - totalPaid);

                // Store the settled bill data for PDF generation
                const billDataForPDF = {
                    ...response.data.bill,
                    items: cart.map(item => ({
                        item_name: item.item.name,
                        quantity: item.quantity,
                        unit_price: getCartItemPrice(item),
                        total_price: item.quantity * getCartItemPrice(item),
                        variant_name: item.variant?.name,
                        addons: item.addons?.map(a => ({ name: a.addon?.name || '', price: a.addon?.price || 0 })),
                        instructions: item.notes
                    })),
                    subtotal: calculateSubtotal(),
                    tax_amount: calculateTaxWithGiveOff(),
                    tax_breakdown: taxBreakdown,
                    discount_amount: calculateDiscount(),
                    total_amount: calculateFinalTotal(),
                    paid_amount: totalPaid,
                    payment_method: (paymentSplits.length > 0 && showPaymentSplit) ? paymentSplits.map(s => `${s.method}: ₹${s.amount}`).join(', ') : primaryPaymentMode,
                    change_amount: changeAmount,
                    due_amount: dueAmount,
                    // payment_method assignment removed (was duplicate)
                    customer_name: customerName,
                    customer_phone: customerPhone,
                    customer_email: customerEmail,
                    customer_address: customerAddress,
                    customer_gst: customerGst,
                    table_number: tableNumber,
                    order_type: orderType,
                    waiter_name: availableCaptains.find(c => c.id === captainId)?.name,
                    notes: orderNotes
                };

                setLastSettledBill(billDataForPDF);

                // Note: Printing is handled by Print Agent via backend socket event
                // The backend emits 'print-bill' to the print agent when print_bill=true
                // No need for frontend print dialog anymore

                // Show success toast for this person
                const personName = selectedSplitPerson || "Bill";
                toast({
                    title: selectedSplitPerson ? `${selectedSplitPerson} - Paid ✅ ` : "Bill Settled! ✅ ",
                    description: `Bill ${getBillSequenceNumber(response.data.bill?.bill_number || '')} settled successfully`,
                    duration: 3000
                });

                if (changeAmount > 0) {
                    toast({
                        title: "Change Amount",
                        description: `Change to return: ₹${changeAmount.toFixed(2)}`,
                        duration: 5000
                    });
                }

                if (dueAmount > 0) {
                    toast({
                        title: "⚠️ Bill Settled with Remaining Amount",
                        description: `Bill settled successfully. ₹${dueAmount.toFixed(2)} remaining to be paid. Payment Status: PARTIAL`,
                        variant: "default",
                        duration: 6000
                    });
                }

                // Check if this is a split bill with remaining persons
                const isAllPaid = response.data.all_paid !== false; // Default to true if not provided
                const remainingSplits = response.data.remaining_splits || [];

                if (!isAllPaid && remainingSplits.length > 0) {
                    // Split bill with remaining persons - stay on page
                    console.log(`✅ Split bill: ${remainingSplits.length} person(s) remaining`);

                    // Refresh order metadata to get updated split_config
                    await loadFullOrderToCart(existingOrderId);

                    // Clear selection for next person
                    setSelectedSplitPerson(null);
                    setCustomerPaidAmount(0);
                    setPaymentSplits([]);
                    setShowPaymentSplit(false);

                    toast({
                        title: "Next Person",
                        description: `${remainingSplits.length} person(s) remaining. Select next person to settle.`,
                        duration: 4000
                    });
                } else {
                    // All splits paid or not a split bill - clear and navigate
                    console.log(`✅ All splits paid or not a split bill - navigating to tables`);

                    // DON'T clear lastSettledBill - keep it for PDF generation
                    // Clear cart and reset form after a delay to allow PDF buttons to show
                    setTimeout(() => {
                        setCart([]);
                        setExistingOrderId(null);
                        setBillPrinted(false);

                        setExistingOrderItems([]);
                        setCustomerName("");
                        setCustomerPhone("");
                        setCustomerEmail("");
                        setCustomerAddress("");
                        setCaptainId("");
                        setOrderNotes("");
                        setDiscountAmount(0);
                        setDiscountPercentage(0);
                        setTipAmount(0);
                        setTipPercentage(0);
                        setCustomerPaidAmount(0);
                        setPaymentSplits([]);
                        setShowPaymentSplit(false);
                        setTableNumber("");
                        setSelectedTable(null);
                        setTableId(null);
                        generateBillNumber();
                    }, 500); // Small delay to show PDF buttons

                    // Navigate after showing success message
                    setTimeout(() => {
                        navigate("/pos/tables/view");
                    }, 1000);
                }
            } else {
                toast({
                    title: "Error",
                    description: response.error || "Failed to settle bill",
                    variant: "destructive"
                });
            }
        } catch (error: any) {
            console.error('Bill settlement error:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to settle bill",
                variant: "destructive"
            });
        } finally {
            setSettlingBill(false);
        }
    };

    // --- Split Bill Functions ---
    const openSplitBillUI = (numPeople: number = 2) => {
        if (!existingOrderId) {
            toast({
                title: "Error",
                description: "Save the order first to split bill",
                variant: "destructive"
            });
            return;
        }
        const total = calculateFinalTotal();
        const initialSplits = generateEqualSplits(numPeople, total);
        setSplitPersons(initialSplits);
        setShowSplitBillSheet(true);
    };

    const handleSplitBill = async () => {
        if (!existingOrderId) return;

        const { valid, error } = validateSplits(splitPersons);
        if (!valid) {
            toast({
                title: "Invalid Split",
                description: error,
                variant: "destructive"
            });
            return;
        }

        // Apply balancing to splits to ensure they sum to exactly 100% and the correct total amount
        const balancedSplits = balanceSplits(splitPersons, calculateFinalTotal());
        // No need to setSplitPersons back here as we are closing the sheet anyway, 
        // but it helps for consistency if we stayed.

        setSplittingBill(true);
        try {
            const splitData: SplitBillRequest = {
                splits: balancedSplits.map(p => ({
                    customer_name: p.name,
                    percentage: p.percentage
                })),
                print_bills: false // ❌ Don't generate bill automatically as requested
            };

            const response = await splitBill(existingOrderId, splitData);
            if (response.success) {
                toast({
                    title: "Bill Split Successfully! ✅",
                    description: `Order has been split into ${splitPersons.length} bills.`,
                });
                setShowSplitBillSheet(false);

                // Refresh tables but STAY on the page
                loadTables();
                // ✅ Reload current order to show the newly created split configuration
                if (existingOrderId) {
                    await loadFullOrderToCart(existingOrderId);
                }
                // navigate('/pos/tables/view'); // ❌ Removed navigation
            } else {
                toast({
                    title: "Split Bill Failed",
                    description: response.error || "An error occurred",
                    variant: "destructive"
                });
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to split bill",
                variant: "destructive"
            });
        } finally {
            setSplittingBill(false);
        }
    };

    const updateSplitPerson = (id: string, updates: Partial<SplitPerson>) => {
        setSplitPersons(prev => {
            const index = prev.findIndex(p => p.id === id);
            if (index === -1) return prev;

            const total = calculateFinalTotal();
            const newSplits = [...prev];
            const updated = { ...newSplits[index], ...updates };

            // If percentage changed, update amount
            if (updates.percentage !== undefined) {
                updated.amount = Number((total * (updates.percentage / 100)).toFixed(2));
            }
            // If amount changed, update percentage
            else if (updates.amount !== undefined) {
                updated.percentage = Number(((updates.amount / total) * 100).toFixed(2));
            }

            newSplits[index] = updated;
            return newSplits;
        });
    };

    // PDF Generation Functions
    const handleDownloadBillPDF = () => {
        if (!lastSettledBill) {
            toast({
                title: "No Bill Available",
                description: "Please settle a bill first to download PDF",
                variant: "destructive"
            });
            return;
        }

        try {
            const restaurantData = {
                name: restaurant?.name || 'Restaurant',
                tagline: (restaurant as any)?.tagline || '',
                address: restaurant?.address || '',
                city: restaurant?.city || '',
                state: restaurant?.state || '',
                phone: restaurant?.phone || '',
                email: restaurant?.email || '',
                gstin: restaurant?.gstin || '',
                hsn_number: (restaurant as any)?.hsn_number || '996331',
                fssai: (restaurant as any)?.fssai_license || restaurant?.fssai_number || ''
            };

            generateBillPDF(lastSettledBill, restaurantData, 'download');

            toast({
                title: "PDF Downloaded",
                description: "Bill PDF has been downloaded successfully",
                duration: 3000
            });
        } catch (error: any) {
            console.error('PDF generation error:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to generate PDF",
                variant: "destructive"
            });
        }
    };

    const handleOpenBillPDF = () => {
        if (!lastSettledBill) {
            toast({
                title: "No Bill Available",
                description: "Please settle a bill first to view PDF",
                variant: "destructive"
            });
            return;
        }

        try {
            const restaurantDataForPDF = {
                name: restaurant?.name || 'Restaurant',
                tagline: (restaurant as any)?.tagline || '',
                address: restaurant?.address || '',
                city: restaurant?.city || '',
                state: restaurant?.state || '',
                gstin: restaurant?.gstin || '',
                hsn_number: (restaurant as any)?.hsn_number || '996331',
                fssai_number: (restaurant as any)?.fssai_license || restaurant?.fssai_number || ''
            };

            generateBillPDF(lastSettledBill, restaurantDataForPDF, 'open');

            toast({
                title: "PDF Opened",
                description: "Bill PDF opened in new tab",
                duration: 3000
            });
        } catch (error: any) {
            console.error('PDF generation error:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to generate PDF",
                variant: "destructive"
            });
        }
    };

    // Save + eBill combined function: Settles the bill and automatically downloads PDF
    const handleSaveAndEBill = async () => {
        if (cart.length === 0) {
            toast({ title: "Error", description: "Cart is empty. Add items first.", variant: "destructive" });
            return;
        }

        if (!existingOrderId) {
            toast({
                title: "Error",
                description: "Please generate KOT first before settling bill",
                variant: "destructive"
            });
            return;
        }

        setSettlingBill(true);

        try {
            // Get detailed tax breakdown for storage
            const taxBreakdown = giveOffGst ? [] : calculateTaxBreakdown().map(tax => ({
                id: tax.id,
                title: tax.title,
                tax_type: tax.tax_type,
                type: tax.type,
                rate: tax.amount,
                amount: tax.calculatedAmount
            }));

            // Calculate final totals and payment amounts
            const finalTotal = calculateFinalTotal();
            const tendered = customerPaidAmount || finalTotal;
            const actualPayment = Math.min(tendered, finalTotal);

            const settlementData: SettleBillRequest = {
                subtotal: calculateSubtotal(),
                tax_amount: calculateTaxWithGiveOff(),
                service_charge: 0,
                tax_breakdown: taxBreakdown,
                discount_amount: calculateDiscount(),
                discount_percentage: appliedDiscount?.percentage || 0,
                discount_reason: appliedDiscount?.reason,
                discount_code: appliedDiscount?.code,
                round_off: calculateRoundOff(),
                total_amount: finalTotal,
                paid_amount: actualPayment,
                payment_amount: actualPayment,
                customer_paid: tendered,
                payment_mode: paymentMode,
                customer_name: customerName || undefined,
                customer_phone: customerPhone || undefined
            };

            const userId = await getCurrentUserId();
            const response = await settleBill(existingOrderId, settlementData, userId);

            if (response.success && response.data) {
                const changeAmount = Math.max(0, tendered - finalTotal);
                const dueAmount = Math.max(0, finalTotal - tendered);

                // Build bill data for PDF
                const billDataForPDF = {
                    bill_number: response.data.bill?.bill_number || '',
                    invoice_number: response.data.bill?.bill_number || '',
                    created_at: new Date().toISOString(),
                    items: cart.map(item => ({
                        item_name: item.item.name,
                        name: item.item.name,
                        quantity: item.quantity,
                        unit_price: getCartItemPrice(item),
                        price: getCartItemPrice(item),
                        total_price: getCartItemPrice(item) * item.quantity,
                        variant_name: item.variant?.name,
                        addons: item.addons?.map(a => ({ name: a.addon.name, price: a.addon.price }))
                    })),
                    subtotal: calculateSubtotal(),
                    tax_amount: calculateTaxWithGiveOff(),
                    tax_breakdown: taxBreakdown,
                    total_quantity: cart.reduce((sum, item) => sum + item.quantity, 0),
                    discount_amount: calculateDiscount(),
                    round_off: calculateRoundOff(),
                    total_amount: finalTotal,
                    paid_amount: actualPayment,
                    change_amount: changeAmount,
                    due_amount: dueAmount,
                    payment_method: paymentMode,
                    customer_name: customerName,
                    cashier_name: availableCaptains.find(c => c.id === captainId)?.name || '',
                    table_number: tableNumber,
                    order_type: orderType,
                    pax: parseInt(tableNumber) || 0
                };

                setLastSettledBill(billDataForPDF);

                // Automatically download PDF after settling
                const restaurantDataForPDF = {
                    name: restaurant?.name || 'Restaurant',
                    tagline: (restaurant as any)?.tagline || '',
                    address: restaurant?.address || '',
                    city: restaurant?.city || '',
                    state: restaurant?.state || '',
                    gstin: restaurant?.gstin || '',
                    hsn_number: (restaurant as any)?.hsn_number || '996331',
                    fssai_number: (restaurant as any)?.fssai_license || restaurant?.fssai_number || ''
                };

                generateBillPDF(billDataForPDF, restaurantDataForPDF, 'download');

                toast({
                    title: "eBill Generated! ✅ ",
                    description: `Bill ${getBillSequenceNumber(response.data.bill?.bill_number || '')} settled and PDF downloaded`,
                    duration: 3000
                });

                // Clear cart after delay and navigate back to tables
                setTimeout(() => {
                    setCart([]);
                    setExistingOrderId(null);
                    setExistingOrderItems([]);
                    setCustomerName("");
                    setCustomerPhone("");
                    setCustomerEmail("");
                    setCustomerAddress("");
                    setCaptainId("");
                    setOrderNotes("");
                    setDiscountAmount(0);
                    setDiscountPercentage(0);
                    setTipAmount(0);
                    setTipPercentage(0);
                    setCustomerPaidAmount(0);
                    setGiveOffGst(false);

                    // Navigate back to tables to show updated status
                    navigate("/pos/tables/view");
                }, 1000);
            } else {
                toast({
                    title: "Error",
                    description: response.error || "Failed to settle bill",
                    variant: "destructive"
                });
            }
        } catch (error: any) {
            console.error('Save and eBill error:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to save and generate eBill",
                variant: "destructive"
            });
        } finally {
            setSettlingBill(false);
        }
    };

    const handlePrintSplitBill = async () => {
        if (!existingOrderId || !selectedSplitPerson) {
            toast({
                title: "Error",
                description: "Please select a person to print their bill",
                variant: "destructive"
            });
            return;
        }

        setPrintingSplitBill(true);
        try {
            // Keep order discount in sync before split print so backend can calculate correct split discount.
            const currentDiscountAmount = calculateDiscount();
            const currentDiscountPercentage = appliedDiscount?.percentage || 0;
            const currentDiscountReason = appliedDiscount?.reason || undefined;
            const currentDiscountCode = appliedDiscount?.code || undefined;
            const existingDiscountAmount = Number(orderMetadata?.discount_amount || 0);
            const existingDiscountPercentage = Number(orderMetadata?.discount_percentage || 0);
            const existingDiscountReason = orderMetadata?.discount_reason || undefined;
            const existingDiscountCode = orderMetadata?.discount_code || undefined;
            const shouldSyncDiscount =
                Math.abs(existingDiscountAmount - currentDiscountAmount) > 0.009
                || existingDiscountPercentage !== Number(currentDiscountPercentage)
                || (existingDiscountReason || '') !== (currentDiscountReason || '')
                || (existingDiscountCode || '') !== (currentDiscountCode || '');

            if (orderMetadata?.is_split_bill && shouldSyncDiscount) {
                const { updateOrderDiscount } = await import('@/services/posApi');
                const discountRes = await updateOrderDiscount(existingOrderId, {
                    discount_amount: currentDiscountAmount,
                    discount_percentage: currentDiscountPercentage,
                    discount_reason: currentDiscountReason,
                    discount_code: currentDiscountCode
                });

                if (!discountRes?.success) {
                    toast({
                        title: "Error",
                        description: discountRes?.error || "Could not save discount before split print.",
                        variant: "destructive"
                    });
                    setPrintingSplitBill(false);
                    return;
                }
            }

            // 1. Check if there are unsent items in the cart
            const hasUnsentItems = cart.some(item => !item.isExisting || (item.sentQuantity || 0) < item.quantity);
            let orderIdToPrint = existingOrderId;

            if (hasUnsentItems) {
                console.log('🔄 Save & Print Split: Found unsent items, saving first...');
                const result = await handleCreateKOT(false, false); // Save without printing KOT and without navigation
                if (!result.success) {
                    setPrintingSplitBill(false);
                    return;
                }
                orderIdToPrint = result.orderId || existingOrderId;

                // Refresh the order data to ensure we have the latest bill IDs
                await loadFullOrderToCart(orderIdToPrint);
            }

            // 2. Find the selected person's bill_id from split_config
            // We need to get the latest order metadata after potential save
            const { data: latestOrder } = await supabase
                .from('pos_orders')
                .select('split_config')
                .eq('id', orderIdToPrint)
                .single();

            const personConfig = (latestOrder?.split_config as any[])?.find(
                (p: any) => p.customer_name === selectedSplitPerson
            );

            // 3. Print the split bill
            const response = await printSplitBill(
                orderIdToPrint,
                selectedSplitPerson,
                personConfig?.bill_id
            );

            if (response.success) {
                toast({
                    title: "Split Bill Printed! ✅ ",
                    description: `Bill for ${selectedSplitPerson} sent to printer`,
                    duration: 3000
                });

                // Refresh the order data to show finalized billing state
                await loadFullOrderToCart(orderIdToPrint);
            } else {
                toast({
                    title: "Error",
                    description: response.error || "Failed to print split bill",
                    variant: "destructive"
                });
            }
        } catch (error: any) {
            console.error('Print split bill error:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to print split bill",
                variant: "destructive"
            });
        } finally {
            setPrintingSplitBill(false);
        }
    };

    // ✅ Sync existing cart items with their source KOTs
    const syncExistingItemsWithKOTs = async (
        orderId: string,
        existingItems: CartItem[],
        shouldPrint: boolean = false
    ): Promise<{ success: boolean; error?: string }> => {
        try {
            console.log('🙂 ========== SYNC START ==========');
            console.log('🙂 Order ID:', orderId);
            console.log('🙂 Existing items to sync:', existingItems.length);
            existingItems.forEach((item, idx) => {
                console.log(`🙂   [${idx}] ${item.item.name}: qty=${item.quantity}, orderItemId=${item.orderItemId}, sentQty=${item.sentQuantity}`);
            });

            // 1. Fetch all KOTs for this order
            console.log('🙂 Step 1: Fetching KOTs for order:', orderId);
            const kotsRes = await getOrderKOTs(orderId);
            console.log('🙂 KOTs fetch result:', kotsRes.success ? 'SUCCESS' : 'FAILED');
            if (!kotsRes.success) {
                console.log('🙂 ❌ Failed to fetch KOTs:', kotsRes.error);
                return { success: false, error: 'Failed to fetch KOTs' };
            }

            const kots = kotsRes.data || [];
            console.log('🙂 Found', kots.length, 'KOT(s)');
            if (kots.length === 0) {
                console.log('🙂 ℹ️ No existing KOTs found, skipping sync');
                return { success: true };
            }

            kots.forEach((kot, idx) => {
                console.log(`🙂   KOT[${idx}]: ${kot.kot_number}, items=${kot.items?.length || 0}, created=${kot.created_at}`);
            });

            // 2. Build map: orderItemId → [{kotId, quantity, created_at, kotNumber}]
            console.log('🙂 Step 2: Building KOT item map');
            const kotItemMap = new Map<string, Array<{
                kotId: string;
                kotNumber: string;
                orderItemId: string;
                quantity: number;
                created_at: string;
                unitPrice: number;
                priceChangeReason: string | null;
                originalUnitPrice: number | null;
            }>>();

            kots.forEach(kot => {
                const kotItems = Array.isArray(kot.items) ? kot.items : [];
                console.log(`🙂   Processing KOT ${kot.kot_number} with ${kotItems.length} items`);
                kotItems.forEach((item: any) => {
                    const key = item.order_item_id;
                    console.log(`🙂     - Item: ${item.item_name}, orderItemId=${key}, qty=${item.quantity}`);
                    if (!key) return;
                    if (!kotItemMap.has(key)) {
                        kotItemMap.set(key, []);
                    }
                    kotItemMap.get(key)!.push({
                        kotId: kot.id,
                        kotNumber: kot.kot_number,
                        orderItemId: key,
                        quantity: Number(item.quantity),
                        created_at: kot.created_at,
                        unitPrice: Number(item.unit_price || 0),
                        priceChangeReason: item.price_change_reason || null,
                        originalUnitPrice: item.original_unit_price != null ? Number(item.original_unit_price) : null
                    });
                });
            });

            console.log('🙂 KOT item map created with', kotItemMap.size, 'unique order items');

            // 3. Process each existing cart item and determine KOT updates
            console.log('🙂 Step 3: Processing cart items and determining updates');
            const kotUpdates = new Map<string, Array<{
                orderItemId: string;
                newQuantity: number;
                newUnitPrice?: number;
                priceChangeReason?: string | null;
                originalUnitPrice?: number | null;
            }>>();

            // First, process items that are in the cart
            for (const cartItem of existingItems) {
                console.log(`🙂 Processing cart item: ${cartItem.item.name}`);
                const sourceOrderItemIds = [
                    ...(cartItem.orderItemIds || []),
                    ...(cartItem.orderItemId ? [cartItem.orderItemId] : [])
                ].filter(Boolean) as string[];
                const uniqueSourceOrderItemIds = Array.from(new Set(sourceOrderItemIds));

                if (uniqueSourceOrderItemIds.length === 0) {
                    console.log(`🙂   ⚠️ No orderItemId, skipping`);
                    continue;
                }

                const kotSources = uniqueSourceOrderItemIds.flatMap(sourceId => kotItemMap.get(sourceId) || []);
                console.log(`🙂   Found ${kotSources.length} KOT source(s) for this item across ${uniqueSourceOrderItemIds.length} order item ID(s)`);
                if (kotSources.length === 0) {
                    console.log(`🙂   ⚠️ No KOT sources found, skipping`);
                    continue;
                }

                const desiredUnitPrice = Number(getCartItemPrice(cartItem));
                const desiredPriceChangeReason = (cartItem.priceOverride != null && cartItem.priceChangeReason)
                    ? cartItem.priceChangeReason
                    : null;
                const desiredOriginalUnitPrice = cartItem.priceOverride != null
                    ? (cartItem.originalUnitPrice != null ? Number(cartItem.originalUnitPrice) : null)
                    : null;

                const hasPricingChange = kotSources.some(source =>
                    Number(source.unitPrice || 0) !== desiredUnitPrice ||
                    (source.priceChangeReason || null) !== desiredPriceChangeReason ||
                    ((source.originalUnitPrice != null ? Number(source.originalUnitPrice) : null) !== desiredOriginalUnitPrice)
                );

                // Sort by created_at DESC (newest first) for FIFO
                kotSources.sort((a, b) =>
                    new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                );

                const totalKotQty = kotSources.reduce((sum, k) => sum + k.quantity, 0);
                const cartQty = cartItem.quantity;
                const touchedOrderItemIds = new Set<string>();

                console.log(`🙂   Item ${cartItem.item.name}: KOT qty=${totalKotQty}, Cart qty=${cartQty}`);

                if (cartQty < totalKotQty) {
                    // Quantity reduced - apply FIFO reduction (reduce from newest first)
                    let qtyToRemove = totalKotQty - cartQty;
                    console.log(` Reducing by ${qtyToRemove} using FIFO (newest first)`);

                    for (const kotSource of kotSources) {
                        if (qtyToRemove <= 0) break;

                        const removeFromThisKot = Math.min(qtyToRemove, kotSource.quantity);
                        const newQty = kotSource.quantity - removeFromThisKot;

                        console.log(`KOT ${kotSource.kotNumber}: ${kotSource.quantity} → ${newQty} (removed ${removeFromThisKot})`);

                        // Track update for this KOT
                        if (!kotUpdates.has(kotSource.kotId)) {
                            kotUpdates.set(kotSource.kotId, []);
                        }

                        kotUpdates.get(kotSource.kotId)!.push({
                            orderItemId: kotSource.orderItemId,
                            newQuantity: newQty,
                            newUnitPrice: desiredUnitPrice,
                            priceChangeReason: desiredPriceChangeReason,
                            originalUnitPrice: desiredOriginalUnitPrice
                        });
                        touchedOrderItemIds.add(kotSource.orderItemId);

                        qtyToRemove -= removeFromThisKot;
                    }
                } else if (cartQty > totalKotQty) {
                    // Quantity increased - update the most recent (newest) KOT
                    const qtyToAdd = cartQty - totalKotQty;
                    const newestKot = kotSources[0]; // Already sorted DESC, so [0] is newest
                    const newQty = newestKot.quantity + qtyToAdd;

                    console.log(`Increasing by ${qtyToAdd} - updating newest KOT ${newestKot.kotNumber}`);
                    console.log(`KOT ${newestKot.kotNumber}: ${newestKot.quantity} → ${newQty} (added ${qtyToAdd})`);

                    // Track update for this KOT
                    if (!kotUpdates.has(newestKot.kotId)) {
                        kotUpdates.set(newestKot.kotId, []);
                    }

                    kotUpdates.get(newestKot.kotId)!.push({
                        orderItemId: newestKot.orderItemId,
                        newQuantity: newQty,
                        newUnitPrice: desiredUnitPrice,
                        priceChangeReason: desiredPriceChangeReason,
                        originalUnitPrice: desiredOriginalUnitPrice
                    });
                    touchedOrderItemIds.add(newestKot.orderItemId);
                } else {
                    if (hasPricingChange) {
                        console.log(`Quantity same, syncing updated price details`);
                    } else {
                        console.log(`No change needed (qty/pricing same)`);
                    }
                }

                if (hasPricingChange) {
                    for (const kotSource of kotSources) {
                        if (touchedOrderItemIds.has(kotSource.orderItemId)) continue;
                        if (!kotUpdates.has(kotSource.kotId)) {
                            kotUpdates.set(kotSource.kotId, []);
                        }
                        kotUpdates.get(kotSource.kotId)!.push({
                            orderItemId: kotSource.orderItemId,
                            newQuantity: kotSource.quantity,
                            newUnitPrice: desiredUnitPrice,
                            priceChangeReason: desiredPriceChangeReason,
                            originalUnitPrice: desiredOriginalUnitPrice
                        });
                    }
                }
            }

            // ✅ NEW: Check for items that exist in KOTs but are NOT in the cart (removed items)
            console.log(' Step 3b: Checking for removed items (in KOT but not in cart)');
            const cartOrderItemIds = new Set(
                existingItems.flatMap(item => {
                    const ids = [
                        ...(item.orderItemIds || []),
                        ...(item.orderItemId ? [item.orderItemId] : [])
                    ].filter(Boolean) as string[];
                    return ids;
                })
            );

            for (const [orderItemId, kotSources] of kotItemMap) {
                if (!cartOrderItemIds.has(orderItemId)) {
                    // This item is in KOT but not in cart - it was removed
                    console.log(`    Item with orderItemId=${orderItemId} was removed from cart`);

                    // Set quantity to 0 for all KOTs containing this item
                    for (const kotSource of kotSources) {
                        console.log(`     Removing from KOT ${kotSource.kotNumber}: ${kotSource.quantity} → 0`);

                        if (!kotUpdates.has(kotSource.kotId)) {
                            kotUpdates.set(kotSource.kotId, []);
                        }

                        kotUpdates.get(kotSource.kotId)!.push({
                            orderItemId: orderItemId,
                            newQuantity: 0
                        });
                    }
                }
            }

            // 4. Apply all KOT updates
            console.log(' Step 4: Applying KOT updates');
            if (kotUpdates.size === 0) {
                console.log(' No KOT updates needed');
                console.log(' ========== SYNC END (No changes) ==========');
                return { success: true };
            }

            console.log(` Applying updates to ${kotUpdates.size} KOT(s)`);

            for (const [kotId, updates] of kotUpdates) {
                // Fetch full KOT to get all items
                const kot = kots.find(k => k.id === kotId);
                if (!kot) {
                    console.log(`KOT not found in list: ${kotId}`);
                    continue;
                }

                console.log(`Processing KOT: ${kot.kot_number}`);
                console.log(`Updates to apply:`, updates);

                // Update quantities for modified items
                const updatedItems = kot.items.map((item: any) => {
                    const update = updates.find(u => u.orderItemId === item.order_item_id);
                    if (update) {
                        // Recalculate totals based on new quantity
                        const unitPrice = update.newUnitPrice != null ? update.newUnitPrice : (item.unit_price || 0);
                        const oldQty = parseFloat(item.quantity) || 0; // Store original quantity
                        const newQty = update.newQuantity;
                        const lineTotal = unitPrice * newQty;
                        const taxAmount = item.tax_amount && oldQty > 0 ? (item.tax_amount / oldQty) * newQty : 0;
                        const totalAmount = lineTotal + taxAmount;

                        console.log(`       ${item.item_name}: qty ${item.quantity} → ${newQty}, line_total ${item.line_total} → ${lineTotal}`);
                        const updatedItem: any = {
                            ...item,
                            quantity: newQty,
                            original_quantity: oldQty, // ✅ Add original_quantity for detailed print
                            unit_price: unitPrice,
                            line_total: lineTotal,
                            tax_amount: taxAmount,
                            total_amount: totalAmount
                        };
                        if (Object.prototype.hasOwnProperty.call(update, 'priceChangeReason')) {
                            updatedItem.price_change_reason = update.priceChangeReason ?? null;
                        }
                        if (Object.prototype.hasOwnProperty.call(update, 'originalUnitPrice')) {
                            updatedItem.original_unit_price = update.originalUnitPrice ?? null;
                        }
                        return updatedItem;
                    }
                    return item;
                }).filter((item: any) => item.quantity >= 0); // Keep cancellations (qty 0) for sync

                console.log(`     Updated items count: ${updatedItems.length} (original: ${kot.items.length})`);

                if (updatedItems.length === 0) {
                    // KOT is now empty, delete it
                    console.log(`      Deleting empty KOT: ${kot.kot_number}`);
                    const deleteRes = await deleteKOT(kotId);
                    if (!deleteRes.success) {
                        console.error('     ❌ Failed to delete KOT:', deleteRes.error);
                    } else {
                        console.log(`     ✅ KOT deleted successfully`);
                    }
                } else {
                    // Update KOT with new quantities
                    console.log(`      Updating KOT: ${kot.kot_number} with ${updatedItems.length} items`);
                    console.log('     Items to update:', JSON.stringify(updatedItems, null, 2));
                    const updateRes = await updateKOT(kotId, updatedItems, shouldPrint, 'POS_TERMINAL'); // Use shouldPrint parameter
                    if (!updateRes.success) {
                        console.error('     ❌ Failed to update KOT:', updateRes.error);
                        return { success: false, error: `Failed to update KOT ${kot.kot_number}` };
                    } else {
                        console.log(`     ✅ KOT updated successfully`);
                        console.log(`      Updated KOT ticket_type:`, updateRes.data?.ticket_type || 'NOT SET');
                        console.log(`      Full response:`, JSON.stringify(updateRes.data, null, 2));
                    }
                }
            }

            console.log(' ✅ KOT sync completed successfully');
            console.log(' ========== SYNC END (Success) ==========');
            return { success: true };

        } catch (error: any) {
            console.error(' ❌ KOT sync error:', error);
            console.log(' ========== SYNC END (Error) ==========');
            return { success: false, error: error.message || 'Failed to sync KOTs' };
        }
    };
    const handleUpdatePaymentMethodForPaidOrder = async () => {
        if (!existingOrderId) return;

        const isSplitBill = hasSavedBillsForSplitOrder();
        const splitPersonName = isSplitBill ? selectedSplitPerson || undefined : undefined;
        const splitPersonConfig = (isSplitBill && splitPersonName)
            ? (orderMetadata?.split_config as any[])?.find((p: any) => p.customer_name === splitPersonName)
            : undefined;
        const targetBillId = (isSplitBill && splitPersonName)
            ? (
                orderMetadata?.pos_bills?.find((b: any) => b.customer_name === splitPersonName)?.id ||
                splitPersonConfig?.bill_id
            )
            : undefined;

        if (isSplitBill && !splitPersonName) {
            toast({
                title: "Select Person",
                description: "Please select a split person first.",
                variant: "destructive"
            });
            return;
        }
        if (isSplitBill && !targetBillId) {
            toast({
                title: "Bill Not Found",
                description: "Unable to find the selected split bill. Please refresh and try again.",
                variant: "destructive"
            });
            return;
        }

        if (showPaymentSplit && paymentSplits.length === 0) {
            toast({
                title: "Add Payment Methods",
                description: "Please add at least one payment method split.",
                variant: "destructive"
            });
            return;
        }

        setUpdatingPaymentMethod(true);
        try {
            const shouldMarkUnpaidBeforeSave =
                showPaymentSplit &&
                partPaymentCancelled &&
                (
                    (!isSplitBill && isOrderPaid) ||
                    (!!isSplitBill && !!splitPersonConfig?.is_paid)
                );

            if (shouldMarkUnpaidBeforeSave) {
                const unpaidRes = await markOrderAsUnpaid(existingOrderId, targetBillId) as any;
                if (!unpaidRes?.success) {
                    toast({
                        title: "Revert Failed",
                        description: unpaidRes?.error || "Could not mark as unpaid before saving payment changes.",
                        variant: "destructive"
                    });
                    return;
                }
                setPartPaymentCancelled(false);
                if (!isSplitBill) {
                    setIsOrderPaid(false);
                }
            }

            const response = await updatePaymentMethod(
                existingOrderId,
                showPaymentSplit ? undefined : paymentMode,
                showPaymentSplit
                    ? paymentSplits.map(split => ({
                        method: split.method,
                        amount: split.amount,
                        customer_paid: split.customerPaid || split.amount
                    }))
                    : undefined,
                targetBillId,
                splitPersonName
            ) as any;

            if (response?.success) {
                setPartPaymentCancelled(false);
                toast({
                    title: "Payment Method Updated",
                    description: showPaymentSplit
                        ? "Part payment methods updated."
                        : `Payment method changed to ${paymentMode}${splitPersonName ? ` for ${splitPersonName}` : ''}.`
                });
                await loadFullOrderToCart(existingOrderId);
            } else {
                toast({
                    title: "Update Failed",
                    description: response?.error || "Could not update payment method.",
                    variant: "destructive"
                });
            }
        } catch (error: any) {
            toast({
                title: "Update Failed",
                description: error?.message || "Could not update payment method.",
                variant: "destructive"
            });
        } finally {
            setUpdatingPaymentMethod(false);
        }
    };
    const handleCreateKOT = async (printKOT: boolean = true, shouldNavigate: boolean = true): Promise<{ success: boolean, orderId?: string }> => {
        // Allow empty cart if we are updating an existing order (e.g. customer details)
        if (cart.length === 0 && !existingOrderId) {
            toast({ title: "Error", description: "Cart is empty. Add items first.", variant: "destructive" });
            return { success: false };
        }

        if (orderType === "DINE_IN" && !tableNumber) {
            toast({ title: "Error", description: "Please select a table", variant: "destructive" });
            return { success: false };
        }


        setCreatingOrder(true);

        try {

            if (existingOrderId) {
                const existingItems = cart.filter(item =>
                    item.isExisting && item.orderItemId && (item.sentQuantity || 0) > 0 && !item.isCancelled
                );
                if (existingItems.length > 0) {
                    console.log('🔄 Syncing existing items with KOTs...');
                    const syncResult = await syncExistingItemsWithKOTs(existingOrderId, existingItems, printKOT);
                    if (!syncResult.success) {
                        toast({
                            title: "KOT Sync Failed",
                            description: syncResult.error || "Failed to sync cart with existing KOTs",
                            variant: "destructive"
                        });
                        setCreatingOrder(false);
                        return { success: false };
                    }
                    // ✅ Update sentQuantity for synced items WITHOUT full reload
                    // (Full reload would bring back items user removed from cart)
                    console.log(' Updating sentQuantity for synced items...');
                    const updatedCart = cart.map(item => {
                        // If this item was synced, update its sentQuantity to match current quantity
                        if (item.isExisting && item.orderItemId && existingItems.some(ei => ei.orderItemId === item.orderItemId)) {
                            return {
                                ...item,
                                sentQuantity: item.quantity
                            };
                        }
                        return item;
                    });
                    setCart(updatedCart);
                    console.log(' Cart updated with new sentQuantity values');
                    // Check if there are new items to send
                    const newItems = cart.filter(item =>
                        !item.isExisting || (item.sentQuantity || 0) === 0
                    );
                    if (newItems.length === 0) {
                        // Only existing items were synced, but check if there's a discount or customer details to save
                        const hasDiscount = appliedDiscount && (appliedDiscount.amount > 0 || appliedDiscount.percentage > 0);
                        const hasCustomerDetails = customerName || customerPhone || customerEmail || customerAddress || customerGst;
                        const hadCustomerDetailsBefore = orderMetadata?.customer_name || orderMetadata?.customer_phone || orderMetadata?.customer_email || orderMetadata?.customer_address || (orderMetadata as any)?.customer_gst;
                        const isCustomerDataCleared = !hasCustomerDetails && !!hadCustomerDetailsBefore;
                        if (!hasDiscount && !hasCustomerDetails && !isCustomerDataCleared) {
                            // Nothing else to save, return success
                            toast({
                                title: "KOT Updated",
                                description: "Kitchen Order Ticket has been updated successfully",
                            });
                            setCreatingOrder(false);
                            return { success: true, orderId: existingOrderId };
                        }
                        // If there's a discount or customer details to save, continue to call addItemsToOrder
                        console.log('💾 No new items, but discount/customer details need to be saved');
                    } else {
                        // If there are new items, continue to create new KOT for them
                        console.log(' Found', newItems.length, 'new items to send after sync');
                    }
                }
            }

            // ✅ STEP 2: Get items that need to be sent for NEW KOT
            // Send items that are:
            // 1. New items (not existing OR sentQuantity is 0)
            // Note: Quantity changes (increases/decreases) are already handled by sync above
            console.log('🔍 BEFORE KOT GENERATION - Cart State:');
            cart.forEach(item => {
                console.log(`   Item: ${item.item.name}, Qty: ${item.quantity}, isExisting: ${item.isExisting}, sentQty: ${item.sentQuantity || 0}`);
            });

            const itemsToSend = cart.map(cartItem => {
                const sentQty = cartItem.sentQuantity || 0;
                const currentQty = cartItem.quantity;

                // Calculate quantity to send
                let quantityToSend = 0;
                if (!cartItem.isExisting || sentQty === 0) {
                    // New item - send full quantity
                    quantityToSend = currentQty;
                    console.log(`   ✅ NEW ITEM: ${cartItem.item.name} - Sending full quantity: ${quantityToSend}`);
                } else {
                    // Existing item - skip (all changes handled by sync)
                    quantityToSend = 0;
                    console.log(`     SKIP: ${cartItem.item.name} - Existing item, changes handled by sync`);
                }

                return {
                    ...cartItem,
                    quantityToSend
                };
            }).filter(cartItem => cartItem.quantityToSend > 0); // Only include items with quantity to send

            // Allow proceeding if itemsToSend is empty BUT customer details or discount are being updated
            // Check if we have an existing order and if any customer details or discount might have changed
            // Since we don't track dirty state for customer details explicitly, we'll assume if save is clicked and no items, it might be a detail update

            const hasDiscount = appliedDiscount && (appliedDiscount.amount > 0 || appliedDiscount.percentage > 0);
            const hasCustomerDetails = customerName || customerPhone || customerEmail || customerAddress || customerGst;
            const hadCustomerDetailsBefore2 = orderMetadata?.customer_name || orderMetadata?.customer_phone || orderMetadata?.customer_email || orderMetadata?.customer_address || (orderMetadata as any)?.customer_gst;
            const isCustomerDataCleared2 = !hasCustomerDetails && !!hadCustomerDetailsBefore2;

            console.log('🔍 SAVE BUTTON CHECK:');
            console.log(`   - itemsToSend.length: ${itemsToSend.length}`);
            console.log(`   - existingOrderId: ${existingOrderId}`);
            console.log(`   - hasDiscount: ${hasDiscount}`);
            console.log(`   - appliedDiscount: ${JSON.stringify(appliedDiscount)}`);
            console.log(`   - hasCustomerDetails: ${hasCustomerDetails}`);

            if (itemsToSend.length === 0 && !existingOrderId && !hasDiscount && !hasCustomerDetails && !isCustomerDataCleared2) {
                // No new items to send, no existing order, no discount, no customer details - nothing to do
                console.log('❌ EARLY RETURN: Nothing to save');
                setCreatingOrder(false);
                return { success: true, orderId: existingOrderId || undefined };
            }
            console.log('✅ PROCEEDING: Will call API to save');
            // If existingOrderId exists and itemsToSend is empty, we proceed to call addItemsToOrder (which now handles customer updates and discount)

            // Map items with correct quantities (only send the difference for existing items)
            const orderItems: OrderItemRequest[] = itemsToSend.map(cartItem => {
                const unitPrice = getCartItemPrice(cartItem);
                const base: OrderItemRequest = {
                    item_id: cartItem.item.id,
                    variant_id: cartItem.variant?.id || undefined,
                    department_id: cartItem.item.department_id || undefined,
                    item_name: cartItem.item.name,
                    variant_name: cartItem.variant?.name,
                    quantity: cartItem.quantityToSend,
                    unit_price: unitPrice,
                    total_amount: unitPrice * cartItem.quantityToSend,
                    addons: cartItem.addons.map(a => ({
                        addon_id: a.addon.id,
                        addon_name: a.addon.name,
                        quantity: a.quantity,
                        price: a.addon.price
                    })),
                    notes: cartItem.notes,
                    is_open_item: cartItem.is_open_item === true || (cartItem.item as any).is_open_item || false
                };
                if (cartItem.priceOverride != null && cartItem.priceChangeReason) {
                    base.price_change_reason = cartItem.priceChangeReason;
                    base.original_unit_price = cartItem.originalUnitPrice;
                }
                return base;
            });


            // Get detailed tax breakdown for storage
            const taxBreakdown = giveOffGst ? [] : calculateTaxBreakdown().map(tax => ({
                id: tax.id,
                title: tax.title,
                tax_type: tax.tax_type,
                type: tax.type,
                rate: tax.amount,
                amount: tax.calculatedAmount
            }));

            const orderData: CreateOrderRequest = {
                order_id: existingOrderId || undefined,
                table_id: orderType === "DINE_IN" ? selectedTable?.id : undefined,
                order_type: orderType,
                customer_name: customerName || undefined,
                customer_phone: customerPhone || undefined,
                customer_email: customerEmail || undefined,
                customer_address: customerAddress || undefined,
                customer_gst: customerGst || undefined,
                is_gst_bill: isGstBill || false,
                number_of_person: numberOfPerson || 1,
                captain_id: captainId || undefined,
                created_by: captainId || undefined,
                subtotal: calculateSubtotal(),
                tax_amount: calculateTaxWithGiveOff(),
                service_charge: 0,
                tax_breakdown: taxBreakdown,
                discount_amount: calculateDiscount(),
                discount_percentage: appliedDiscount?.percentage || 0,
                discount_reason: appliedDiscount?.reason,
                discount_code: appliedDiscount?.code,
                total_amount: calculateFinalTotal(),
                notes: orderNotes || undefined,
                kot_comment: kotComment || undefined, // KOT-specific comment
                generate_kot: true,
                print_kot: printKOT,
                custom_date: isOldBill && customBillDate ? new Date(customBillDate).toISOString() : undefined,
                items: orderItems
            };

            console.log('🛒 Cart Items:', cart);
            console.log('📦 Items to send for KOT:', orderItems);
            console.log('📋 Full Order Data:', orderData);
            console.log('💰 Discount Info:', {
                appliedDiscount,
                calculateDiscount: calculateDiscount(),
                discount_amount: calculateDiscount(),
                discount_percentage: appliedDiscount?.percentage || 0,
                discount_reason: appliedDiscount?.reason || undefined,
                discount_code: appliedDiscount?.code || undefined
            });
            console.log('🔍 Debug - Items breakdown:');
            itemsToSend.forEach(item => {
                console.log(`   - ${item.item.name}: Current Qty=${item.quantity}, Sent Qty=${item.sentQuantity || 0}, Sending Qty=${item.quantityToSend}`);
            });

            let response: any;

            // Get current user ID for API calls
            const userId = await getCurrentUserId();

            // Use different API based on whether order already exists
            if (existingOrderId) {
                // Existing order - use addItemsToOrder API
                console.log(`📦 Using addItemsToOrder API for existing order: ${existingOrderId}`);
                const { addItemsToOrder } = await import('@/services/posApi');
                // Build options object with discount information
                const addItemsOptions: any = {
                    generate_kot: orderItems.length > 0, // Only generate KOT if there are items
                    print_kot: orderItems.length > 0 && printKOT, // Only print if items exist
                    kot_comment: kotComment || undefined,
                    subtotal: calculateSubtotal(),
                    tax_amount: calculateTaxWithGiveOff(),
                    tax_breakdown: taxBreakdown,
                    total_amount: calculateFinalTotal(),
                    // Pass discount information
                    discount_amount: calculateDiscount(),
                    // Pass customer customer details for update
                    customer_name: customerName || null,
                    customer_phone: customerPhone || null,
                    customer_email: customerEmail || null,
                    customer_address: customerAddress || null,
                    customer_gst: customerGst || null,
                    is_gst_bill: isGstBill || false,
                    captain_id: captainId || null,
                    number_of_person: numberOfPerson || undefined,
                    notes: orderNotes || null,
                    clear_customer_fields: true,
                    split_person_name: orderMetadata?.is_split_bill && selectedSplitPerson ? selectedSplitPerson : undefined,
                    // birthday, anniversary, locality are not in state currently (handled by mobile app), so skipping
                };

                // Always include discount fields if discount is applied
                if (appliedDiscount) {
                    addItemsOptions.discount_percentage = appliedDiscount.percentage || 0;
                    addItemsOptions.discount_reason = appliedDiscount.reason;
                    addItemsOptions.discount_code = appliedDiscount.code || null;
                } else {
                    // No discount applied - explicitly set to 0/null
                    addItemsOptions.discount_percentage = 0;
                    addItemsOptions.discount_reason = null;
                    addItemsOptions.discount_code = null;
                }

                console.log('🔍 CALLING addItemsToOrder with:');
                console.log(`   - Items count: ${orderItems.length}`);
                console.log(`   - Discount amount: ${addItemsOptions.discount_amount}`);
                console.log(`   - Discount reason: ${addItemsOptions.discount_reason}`);
                console.log(`   - Generate KOT: ${addItemsOptions.generate_kot}`);
                console.log(`   - Order ID: ${existingOrderId}`);

                response = await addItemsToOrder(existingOrderId, orderItems, addItemsOptions, userId);
            } else {
                // New order - use createOrder API
                console.log('📦 Using createOrder API for new order');
                response = await createOrder(restaurant!.id, orderData, userId);
            }

            console.log('\n' + '='.repeat(60));
            console.log('✅ FRONTEND: Backend Response Received');
            console.log('='.repeat(60));
            if (response.success && response.data) {
                console.log('📦 Order:', response.data.order?.order_number);
                console.log('📝 Order Items:', response.data.items?.length || 0);
                console.log('🎟️ KOT Tickets:', response.data.kots?.length || 0);

                if (response.data.kots && response.data.kots.length > 0) {
                    response.data.kots.forEach((kot: any, idx: number) => {
                        console.log(`\n   KOT ${idx + 1}:`);
                        console.log(`   - Number: ${kot.kot_number}`);
                        console.log(`   - Table: ${kot.table_number || 'N/A'}`);
                        console.log(`   - Items: ${kot.items?.length || 0}`);
                        if (kot.items) {
                            kot.items.forEach((item: any, i: number) => {
                                console.log(`      ${i + 1}. ${item.item_name} x${item.quantity}`);
                            });
                        }
                    });
                }
                console.log('='.repeat(60) + '\n');
            }

            if (response.success) {
                toast({
                    title: itemsToSend.length > 0 ? "Success! ✅" : "Saved",
                    description: itemsToSend.length > 0 ? `KOT generated for ${itemsToSend.length} items!` : "Order details updated successfully",
                    duration: 3000
                });

                if (printKOT && response.data.kots && response.data.kots.length > 0) {
                    const kotNumbers = response.data.kots.map((k: any) => k.kot_number).join(', ');
                    toast({
                        title: "KOT Printed 🍳",
                        description: `KOT Numbers: ${kotNumbers}`,
                        duration: 5000
                    });
                }

                // Update sentQuantity for items that were sent
                // This tracks how much of each item has been sent to kitchen
                const sentItemIds = new Set(itemsToSend.map(item => item.id));
                const backendOrderItems = [...(response.data.items || [])];
                console.log('🔄 UPDATING CART - Items sent:', Array.from(sentItemIds));

                setCart(prevCart => {
                    // Create a copy of backend items to "consume" them as we match
                    let availableBackendItems = [...backendOrderItems];

                    const updatedCart = prevCart.map(item => {
                        if (sentItemIds.has(item.id)) {
                            const sentItem = itemsToSend.find(si => si.id === item.id);
                            const oldSentQty = item.sentQuantity || 0;
                            const newSentQuantity = oldSentQty + (sentItem?.quantityToSend || 0);

                            // Find best matching backend item
                            // Improved matching: Item ID + Variant + Addons (if possible)
                            let matchIndex = -1;
                            const isOpenItem = item.is_open_item === true;

                            if (isOpenItem) {
                                matchIndex = availableBackendItems.findIndex((oi: any) =>
                                    oi.is_open_item &&
                                    oi.custom_name === item.item.name &&
                                    Number(oi.custom_price) === Number(item.item.base_price)
                                );
                            } else {
                                matchIndex = availableBackendItems.findIndex((oi: any) =>
                                    oi.item_id === item.item.id &&
                                    !oi.is_open_item &&
                                    (item.variant ? oi.variant_id === item.variant.id : !oi.variant_id)
                                );
                            }

                            // If no exact match with variant, try matching by just item ID (fallback)
                            if (matchIndex === -1 && !isOpenItem) {
                                matchIndex = availableBackendItems.findIndex((oi: any) =>
                                    oi.item_id === item.item.id && !oi.is_open_item
                                );
                            }

                            let matchingOrderItem: any = null;
                            if (matchIndex !== -1) {
                                // "Consume" this backend item so it can't be matched again
                                matchingOrderItem = availableBackendItems[matchIndex];
                                availableBackendItems.splice(matchIndex, 1);
                                console.log(`✅ Matched cart item ${item.item.name} to DB ID ${matchingOrderItem.id}`);
                            } else {
                                console.warn(`⚠️ Could not find backend ID for sent item: ${item.item.name}`);
                            }

                            const newCartId = isOpenItem && matchingOrderItem?.id
                                ? `db_${matchingOrderItem.id}`
                                : item.id;

                            return {
                                ...item,
                                id: newCartId,
                                isExisting: true,
                                sentQuantity: newSentQuantity,
                                orderItemId: matchingOrderItem?.id || item.orderItemId
                            };
                        }
                        return item;
                    });

                    // Combine and cleanup
                    const cartMap = new Map<string, CartItem>();
                    updatedCart.forEach(item => {
                        const existing = cartMap.get(item.id);
                        if (existing) {
                            // Merge quantities if IDs match (handles some race conditions)
                            existing.quantity = Math.max(existing.quantity, item.quantity);
                            existing.sentQuantity = Math.max(existing.sentQuantity || 0, item.sentQuantity || 0);
                            if (!existing.orderItemId) existing.orderItemId = item.orderItemId;
                        } else {
                            cartMap.set(item.id, { ...item });
                        }
                    });

                    return Array.from(cartMap.values());
                });

                // Update existing order ID
                if (response.data.order?.id) {
                    setExistingOrderId(response.data.order.id);
                }
                // Clear cart after successful KOT to start fresh for next KOT
                setCart([]);

                // Clear kot comment after successful KOT
                setKotComment("");

                // Redirect to tables view after successful KOT if shouldNavigate is true
                if (shouldNavigate) {
                    setTimeout(() => {
                        navigate("/pos/tables/view");
                    }, 1000); // Small delay to show success toasts
                }

                return { success: true, orderId: response.data.order?.id || existingOrderId || undefined };
            } else {
                toast({
                    title: "Error",
                    description: response.error || "Failed to create order",
                    variant: "destructive"
                });
                return { success: false };
            }
        } catch (error: any) {
            console.error('Order creation error:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to create order",
                variant: "destructive"
            });
            return { success: false };
        } finally {
            setCreatingOrder(false);
        }
    };

    if (loading) {
        return (
            <>
                <div className="flex items-center justify-center h-full">
                    <Loader2 className="w-12 h-12 text-red-500 animate-spin" />
                </div>
            </>
        );
    }

    const selectedHeaderSplitBill: any = selectedSplitPerson
        ? getSplitBillForPerson(orderMetadata, selectedSplitPerson)
        : null;
    const headerBillNumber = orderMetadata?.is_split_bill
        ? selectedHeaderSplitBill?.bill_number
        : (lastSettledBill?.bill_number || orderMetadata?.pos_bills?.[0]?.bill_number);

    return (
        <>
            <>
                <div className="p-4 h-[calc(100vh-theme(spacing.16))] flex flex-col gap-4">
                    {/* Header */}
                    <div className="flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-4">
                            <div>
                                <h2 className="text-2xl font-bold text-slate-800">POS Terminal</h2>

                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleFullRefresh}
                                disabled={refreshingMenu}
                                className="border-green-200 text-green-600 hover:bg-green-50 flex items-center gap-2"
                            >
                                {refreshingMenu ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <RefreshCw className="w-4 h-4" />
                                )}
                                Refresh All
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => navigate("/pos/tables/view")}
                                className="border-red-500 text-red-600 hover:bg-red-50 flex items-center gap-2"
                            >
                                <Plus className="w-4 h-4" />
                                New Order
                            </Button>
                        </div>
                        <div className="flex items-center gap-2">
                            {restaurant?.id && (
                                <OrderListPanel
                                    restaurantId={restaurant.id}
                                    onSelectOrder={async (order) => {
                                        // Load the selected order into the cart
                                        if (order.table_id) {
                                            setTableId(order.table_id);
                                        }
                                        // Automatically load full order to cart
                                        if (order.id) {
                                            setExistingOrderId(order.id);
                                            await loadFullOrderToCart(order.id);
                                        }
                                    }}
                                />
                            )}
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={async () => {
                                    setIsKOTEditingMode(false);
                                    await loadFullOrderToCart();
                                }}
                                disabled={!existingOrderId}
                                className="border-blue-200 text-blue-600 hover:bg-blue-50 flex items-center gap-2"
                            >
                                <FileText className="w-4 h-4" />
                                View Full Order
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={async () => {
                                    setIsKOTEditingMode(true);
                                    await loadKOTs();
                                }}
                                disabled={!existingOrderId}
                                className="border-purple-200 text-purple-600 hover:bg-purple-50 flex items-center gap-2"
                            >
                                <Eye className="w-4 h-4" />
                                View KOT
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => navigate("/pos/tables/view")} className="border-slate-200 text-slate-600 hover:bg-slate-50">
                                Back to Tables
                            </Button>
                        </div>
                    </div>

                    <div className="flex-1 grid grid-cols-1 lg:grid-cols-5 gap-4 min-h-0">
                        {/* Left Sidebar - Menu Categories */}
                        <div className="lg:col-span-1 flex flex-col min-h-0">
                            <Card className="border-red-200 bg-white shadow-md flex flex-col h-full overflow-hidden">
                                <CardHeader className="bg-white border-b py-3 px-4 shrink-0">
                                    <CardTitle className="text-slate-800 flex items-center gap-2 text-md">
                                        <Menu className="w-4 h-4 text-red-500" /> Categories
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="p-0 overflow-y-auto flex-1">
                                    {loadingMenu ? (
                                        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 text-red-500 animate-spin" /></div>
                                    ) : (
                                        <div className="divide-y">
                                            {categories.map((category) => (
                                                <button
                                                    key={category.id}
                                                    onClick={() => setSelectedCategoryId(category.id)}
                                                    className={`w-full text-left p-3 hover:bg-slate-50 transition-colors flex justify-between items-center ${selectedCategoryId === category.id ? 'bg-red-50 border-l-4 border-red-500' : ''}`}
                                                >
                                                    <span className={`font-medium text-sm ${selectedCategoryId === category.id ? 'text-red-700' : 'text-slate-700'}`}>{category.name}</span>
                                                    <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">{category.items?.length || 0}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>

                        {/* Middle - Menu Items */}
                        <div className="lg:col-span-2 flex flex-col min-h-0">
                            <Card className="border-red-200 bg-white shadow-md flex flex-col h-full overflow-hidden">
                                <CardHeader className="bg-white border-b py-3 px-4 shrink-0">
                                    <CardTitle className="text-slate-800 flex items-center justify-between gap-2 text-md w-full">
                                        <div className="flex items-center gap-2">
                                            <UtensilsCrossed className="w-4 h-4 text-red-500" />
                                            {categories.find((c) => c.id === selectedCategoryId)?.name || "Menu Items"}
                                        </div>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setIsQuickViewOpen(true)}
                                            className="h-8 border-red-200 text-red-600 hover:bg-red-50 flex items-center gap-2"
                                        >
                                            <Eye className="w-3.5 h-3.5" />
                                            Quick View
                                        </Button>
                                    </CardTitle>
                                    {/* Search Input */}
                                    <div className="mt-2 relative">
                                        <Input
                                            ref={setSearchInputRef}
                                            placeholder="Search by name, code, or description... (Ctrl+F)"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="h-8 text-sm pr-16"
                                        />
                                        {searchQuery && (
                                            <button
                                                onClick={() => setSearchQuery('')}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                </CardHeader>
                                <CardContent className="p-4 overflow-y-auto flex-1 bg-slate-50/50">
                                    {loadingMenu ? (
                                        <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 text-red-500 animate-spin" /></div>
                                    ) : searchQuery.trim() ? (
                                        // Show search results
                                        filteredItems.length > 0 ? (
                                            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-3">
                                                {filteredItems.map((item) => {
                                                    const hasVariants = item.variants && item.variants.length > 0;
                                                    const itemLinkedAddons = getItemLinkedAddons(item);
                                                    const hasAddons = itemLinkedAddons.length > 0;
                                                    const isOpenItem = (item as any).is_open_item === true;
                                                    const needsSelection = hasVariants || hasAddons || isOpenItem;
                                                    const menuItemLocked = isSplitCartLocked();

                                                    return (
                                                        <Card
                                                            key={item.id}
                                                            className={`border-slate-200 group transition-all relative ${menuItemLocked
                                                                ? 'opacity-60 cursor-not-allowed'
                                                                : 'hover:border-red-400 hover:shadow-md cursor-pointer'
                                                                }`}
                                                            onClick={() => {
                                                                if (menuItemLocked) {
                                                                    showSplitCartLockedWarning();
                                                                    return;
                                                                }
                                                                needsSelection ? handleItemClick(item) : quickAddToCart(item);
                                                            }}
                                                        >
                                                            <CardContent className="p-3">
                                                                {item.image_url && (
                                                                    <div className="w-full h-24 mb-2 rounded bg-slate-100 overflow-hidden">
                                                                        <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" onError={(e: React.SyntheticEvent<HTMLImageElement>) => e.currentTarget.style.display = 'none'} />
                                                                    </div>
                                                                )}
                                                                <div className="flex justify-between items-start mb-1">
                                                                    <h4 className="font-semibold text-slate-800 text-sm line-clamp-1" title={item.name}>{item.name}</h4>
                                                                    <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${item.food_type === 'VEG' ? "bg-green-500" :
                                                                        item.food_type === 'VEGAN' ? "bg-emerald-600" :
                                                                            item.food_type === 'EGG' ? "bg-yellow-500" :
                                                                                "bg-red-500"
                                                                        }`} />
                                                                </div>

                                                                {/* Variant/Addon Indicators */}
                                                                {(hasVariants || hasAddons) && (
                                                                    <div className="flex gap-1 mb-1 flex-wrap">
                                                                        {hasVariants && (
                                                                            <span className="text-[9px] bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded">
                                                                                {item.variants?.length} sizes
                                                                            </span>
                                                                        )}
                                                                        {hasAddons && (
                                                                            <span className="text-[9px] bg-purple-100 text-purple-600 px-1.5 py-0.5 rounded">
                                                                                +{itemLinkedAddons.length} addon{itemLinkedAddons.length > 1 ? 's' : ''}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                )}

                                                                <div className="flex items-center justify-between mt-2">
                                                                    <div>
                                                                        {hasVariants && item.variants && item.variants.length > 0 ? (
                                                                            <span className="font-bold text-red-600 text-sm">
                                                                                ₹{Math.min(...item.variants.map(v => v.price))}+
                                                                            </span>
                                                                        ) : (
                                                                            <span className="font-bold text-red-600 text-sm">₹{item.base_price}</span>
                                                                        )}
                                                                    </div>
                                                                    <Button
                                                                        size="icon"
                                                                        className="h-6 w-6 bg-red-100 text-red-600 hover:bg-red-600 hover:text-white rounded-full"
                                                                        disabled={menuItemLocked}
                                                                    >
                                                                        <Plus className="w-3 h-3" />
                                                                    </Button>
                                                                </div>
                                                            </CardContent>
                                                        </Card>
                                                    );
                                                })}
                                            </div>
                                        ) : (
                                            <div className="text-center py-12 text-slate-500">
                                                No items found for "{searchQuery}"
                                            </div>
                                        )
                                    ) : items.length === 0 ? (
                                        <div className="text-center py-12 text-slate-500">No items available</div>
                                    ) : (
                                        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-3">
                                            {items.map((item) => {
                                                const hasVariants = item.variants && item.variants.length > 0;
                                                const itemLinkedAddons = getItemLinkedAddons(item);
                                                const hasAddons = itemLinkedAddons.length > 0;
                                                const isOpenItem = (item as any).is_open_item === true;
                                                const needsSelection = hasVariants || hasAddons || isOpenItem;
                                                const menuItemLocked = isSplitCartLocked();

                                                return (
                                                    <Card
                                                        key={item.id}
                                                        className={`border-slate-200 group transition-all relative ${menuItemLocked
                                                            ? 'opacity-60 cursor-not-allowed'
                                                            : 'hover:border-red-400 hover:shadow-md cursor-pointer'
                                                            }`}
                                                        onClick={() => {
                                                            if (menuItemLocked) {
                                                                showSplitCartLockedWarning();
                                                                return;
                                                            }
                                                            needsSelection ? handleItemClick(item) : quickAddToCart(item);
                                                        }}
                                                    >
                                                        <CardContent className="p-3">
                                                            {item.image_url && (
                                                                <div className="w-full h-24 mb-2 rounded bg-slate-100 overflow-hidden">
                                                                    <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" onError={(e: React.SyntheticEvent<HTMLImageElement>) => e.currentTarget.style.display = 'none'} />
                                                                </div>
                                                            )}
                                                            <div className="flex justify-between items-start mb-1">
                                                                <h4 className="font-semibold text-slate-800 text-sm line-clamp-1" title={item.name}>{item.name}</h4>
                                                                <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${item.food_type === 'VEG' ? "bg-green-500" :
                                                                    item.food_type === 'VEGAN' ? "bg-emerald-600" :
                                                                        item.food_type === 'EGG' ? "bg-yellow-500" :
                                                                            "bg-red-500"
                                                                    }`} />
                                                            </div>

                                                            {/* Variant/Addon Indicators */}
                                                            {(hasVariants || hasAddons) && (
                                                                <div className="flex gap-1 mb-1 flex-wrap">
                                                                    {hasVariants && (
                                                                        <span className="text-[9px] bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded">
                                                                            {item.variants?.length} sizes
                                                                        </span>
                                                                    )}
                                                                    {hasAddons && (
                                                                        <span className="text-[9px] bg-purple-100 text-purple-600 px-1.5 py-0.5 rounded">
                                                                            +{itemLinkedAddons.length} addon{itemLinkedAddons.length > 1 ? 's' : ''}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}

                                                            <div className="flex items-center justify-between mt-2">
                                                                <div>
                                                                    {hasVariants && item.variants && item.variants.length > 0 ? (
                                                                        <span className="font-bold text-red-600 text-sm">
                                                                            ₹{Math.min(...item.variants.map(v => v.price))}+
                                                                        </span>
                                                                    ) : (
                                                                        <span className="font-bold text-red-600 text-sm">₹{item.base_price}</span>
                                                                    )}
                                                                </div>
                                                                <Button
                                                                    size="icon"
                                                                    className="h-6 w-6 bg-red-100 text-red-600 hover:bg-red-600 hover:text-white rounded-full"
                                                                    disabled={menuItemLocked}
                                                                >
                                                                    <Plus className="w-3 h-3" />
                                                                </Button>
                                                            </div>
                                                        </CardContent>
                                                    </Card>
                                                );
                                            })}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>

                        {/* Right Sidebar - Enhanced Cart */}
                        <div className="lg:col-span-2 flex flex-col min-h-0">
                            <Card className="border-red-200 bg-white shadow-md flex flex-col h-full overflow-hidden">
                                {/* 1. Header & Tabs */}
                                <div className="shrink-0 bg-white z-10">
                                    <CardHeader className="py-3 px-4 border-b">
                                        <div className="flex justify-between items-center">
                                            <CardTitle className="text-slate-800 flex items-center gap-2 text-md">
                                                {isKOTEditingMode ? (
                                                    <Receipt className="w-4 h-4 text-purple-500" />
                                                ) : (
                                                    <ShoppingCart className="w-4 h-4 text-red-500" />
                                                )}
                                                {isKOTEditingMode ? "KOT Management" : "Current Order"}
                                                {selectedSplitPerson && (
                                                    <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200 text-xs">
                                                        Split: {selectedSplitPerson}
                                                    </Badge>
                                                )}
                                                {headerBillNumber && (
                                                    <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 text-xs font-semibold">
                                                        Bill {getBillSequenceNumber(headerBillNumber)}
                                                    </Badge>
                                                )}
                                            </CardTitle>
                                            <Badge variant="secondary" className={isKOTEditingMode ? "bg-purple-100 text-purple-700" : "bg-red-100 text-red-700"}>
                                                {isKOTEditingMode ? `${kots.length} KOTs` : `${getCartItemCount()} Items`}
                                            </Badge>
                                        </div>
                                    </CardHeader>

                                    {/* Order details - always visible */}

                                    <div className="px-2 pt-2 pb-0">
                                        <Tabs value={orderType} onValueChange={(v) => {
                                            const newType = v as OrderType;
                                            setOrderType(newType);
                                            // Auto-open customer details for Takeaway/Delivery
                                            if (newType === 'TAKEAWAY' || newType === 'DELIVERY') {
                                                setIsCustomerDetailsOpen(true);
                                            }
                                        }} className="w-full">
                                            <TabsList className={`grid w-full h-9 bg-slate-100 rounded-lg p-1 ${[dineInEnabled, takeawayEnabled, deliveryEnabled].filter(Boolean).length === 3 ? 'grid-cols-3' : [dineInEnabled, takeawayEnabled, deliveryEnabled].filter(Boolean).length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                                {dineInEnabled && <TabsTrigger value="DINE_IN" className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-red-600 data-[state=active]:shadow-sm data-[state=inactive]:text-slate-600 hover:text-slate-900 transition-all rounded-md">Dine In</TabsTrigger>}
                                                {takeawayEnabled && <TabsTrigger value="TAKEAWAY" className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-red-600 data-[state=active]:shadow-sm data-[state=inactive]:text-slate-600 hover:text-slate-900 transition-all rounded-md">Takeaway</TabsTrigger>}
                                                {deliveryEnabled && <TabsTrigger value="DELIVERY" className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-red-600 data-[state=active]:shadow-sm data-[state=inactive]:text-slate-600 hover:text-slate-900 transition-all rounded-md">Delivery</TabsTrigger>}
                                            </TabsList>
                                        </Tabs>
                                    </div>

                                    {/* 2. Collapsible Details Bar (Icons) */}
                                    <div className="flex items-center gap-2 px-3 py-2 border-b mt-1 overflow-x-auto">
                                        {/* Table Selector (Only for Dine In) */}
                                        {orderType === "DINE_IN" && (
                                            <div className="flex items-center gap-1 bg-slate-100 rounded-md px-2 py-1 flex-1 min-w-[120px]">
                                                <TableIcon className="w-3 h-3 text-slate-500" />
                                                <Select
                                                    value={tableNumber || ""}
                                                    onValueChange={(val) => {
                                                        setTableNumber(val);
                                                        const t = allTables.find(tbl => tbl.table_number === val);
                                                        if (t) {
                                                            setSelectedTable(t);
                                                            setTableId(t.id);
                                                        }
                                                    }}
                                                >
                                                    <SelectTrigger className="h-6 border-0 bg-transparent p-0 text-xs focus:ring-0 w-full">
                                                        <SelectValue placeholder="Table No.">
                                                            {tableNumber || "Select Table"}
                                                        </SelectValue>
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {allTables.map(t => (
                                                            <SelectItem key={t.id} value={t.table_number}>
                                                                {t.table_number} ({t.status})
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        )}

                                        {/* Customer Toggle */}
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className={`h-8 w-8 p-0 transition-colors ${isCustomerDetailsOpen ? "bg-red-100 text-red-600" : "text-slate-500 hover:bg-slate-100"}`}
                                            onClick={() => setIsCustomerDetailsOpen(!isCustomerDetailsOpen)}
                                            title="Customer Details"
                                        >
                                            <User className="w-4 h-4" />
                                        </Button>

                                        {/* Notes Toggle */}
                                        {/* <Button
                                            variant="ghost"
                                            size="sm"
                                            className={`h-8 w-8 p-0 transition-colors ${isNotesOpen ? "bg-blue-100 text-blue-600" : "text-slate-500 hover:bg-slate-100"}`}
                                            onClick={() => setIsNotesOpen(!isNotesOpen)}
                                            title="Order Notes"
                                        >
                                            <FileText className="w-4 h-4" />
                                        </Button> */}

                                        {/* KOT Comment Toggle */}
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className={`h-8 w-8 p-0 transition-colors ${isKotCommentOpen ? "bg-orange-100 text-orange-600" : "text-slate-500 hover:bg-slate-100"}`}
                                            onClick={() => setIsKotCommentOpen(!isKotCommentOpen)}
                                            title="KOT Comment"
                                        >
                                            <Receipt className="w-4 h-4" />
                                        </Button>

                                        {/* Old Bill Toggle */}
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className={`h-8 w-8 p-0 transition-colors ${isOldBill ? "bg-amber-100 text-amber-600" : "text-slate-500 hover:bg-slate-100"}`}
                                            onClick={() => setIsOldBill(!isOldBill)}
                                            title="Old Bill Entry"
                                        >
                                            <Receipt className="w-4 h-4" />
                                        </Button>
                                    </div>

                                    {/* Collapsible Forms */}
                                    <Collapsible open={isCustomerDetailsOpen} className="bg-slate-50 border-b">
                                        <CollapsibleContent className="p-3 space-y-2 animate-in slide-in-from-top-2">
                                            <div className="flex gap-2">
                                                <Input placeholder="Name *" value={customerName} onChange={e => setCustomerName(e.target.value)} className="h-7 text-xs bg-white flex-1" />
                                                <Input
                                                    placeholder="Phone *"
                                                    value={customerPhone}
                                                    onChange={e => {
                                                        const nextPhone = e.target.value;
                                                        setCustomerPhone(nextPhone);
                                                        if (nextPhone.trim() !== lastCustomerLookupPhoneRef.current) {
                                                            lastCustomerLookupPhoneRef.current = "";
                                                        }
                                                    }}
                                                    onKeyDown={async (e) => {
                                                        if (e.key !== 'Enter') return;
                                                        e.preventDefault();
                                                        await handleCustomerPhoneLookup(customerPhone);
                                                    }}
                                                    className="h-7 text-xs bg-white flex-1"
                                                />
                                            </div>
                                            <div className="flex gap-2">
                                                <Input placeholder="GST Number (Optional)" value={customerGst} onChange={e => setCustomerGst(e.target.value)} className="h-7 text-xs bg-white flex-1" />
                                                <Input placeholder="Email (Optional)" value={customerEmail} onChange={e => setCustomerEmail(e.target.value)} className="h-7 text-xs bg-white flex-1" />
                                            </div>
                                            <div className="flex gap-2">
                                                <Input placeholder="Address (Optional)" value={customerAddress} onChange={e => setCustomerAddress(e.target.value)} className="h-7 text-xs bg-white flex-1" />
                                            </div>
                                            <div className="flex gap-4 items-center">
                                                <label className="flex items-center gap-2 text-xs cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={isGstBill}
                                                        onChange={e => setIsGstBill(e.target.checked)}
                                                        className="h-4 w-4 bg-white border-slate-300 text-blue-600 focus:ring-blue-500 rounded cursor-pointer"
                                                    />
                                                    <span>Is GST Bill</span>
                                                </label>

                                                <div className="flex items-center gap-2 flex-1">
                                                    <Users className="w-3.5 h-3.5 text-slate-500" />
                                                    <Input
                                                        type="number"
                                                        placeholder="Number of Persons"
                                                        value={numberOfPerson || ""}
                                                        onChange={e => setNumberOfPerson(Number(e.target.value) || 0)}
                                                        className="h-7 text-xs bg-white w-20"
                                                        min="1"
                                                    />
                                                    <span className="text-[10px] text-slate-500 font-medium uppercase tracking-tight">Persons</span>
                                                </div>
                                            </div>
                                            <div className="flex gap-2">
                                                <Select value={captainId} onValueChange={setCaptainId}>
                                                    <SelectTrigger className="h-7 text-xs bg-white flex-1">
                                                        <SelectValue placeholder="Captain/Waiter" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {availableCaptains.map(captain => (
                                                            <SelectItem key={captain.id} value={captain.user_id}>
                                                                {captain.users?.first_name} {captain.users?.last_name} ({captain.pos_role})
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            {orderType === "DELIVERY" && (
                                                <Input placeholder="Delivery Address *" value={customerAddress} onChange={e => setCustomerAddress(e.target.value)} className="h-7 text-xs bg-white w-full" />
                                            )}
                                        </CollapsibleContent>
                                    </Collapsible>

                                    {/* KOT Comment Section */}
                                    <Collapsible open={isKotCommentOpen} className="bg-orange-50 border-b">
                                        <CollapsibleContent className="p-3 animate-in slide-in-from-top-2">
                                            <div className="flex items-center gap-2 mb-2">
                                                <Receipt className="w-4 h-4 text-orange-600" />
                                                <Label className="text-xs font-semibold text-orange-700">KOT Comment (Optional)</Label>
                                            </div>
                                            <Textarea
                                                placeholder="Add special instructions for this KOT (e.g., 'Rush order', 'No onions', etc.)..."
                                                value={kotComment}
                                                onChange={e => setKotComment(e.target.value)}
                                                className="h-16 text-xs bg-white resize-none"
                                                maxLength={500}
                                            />
                                            {kotComment.length > 0 && (
                                                <div className="text-[10px] text-slate-500 mt-1 text-right">
                                                    {kotComment.length}/500
                                                </div>
                                            )}
                                        </CollapsibleContent>
                                    </Collapsible>

                                    <Collapsible open={isNotesOpen} className="bg-slate-50 border-b">
                                        <CollapsibleContent className="p-3 animate-in slide-in-from-top-2">
                                            <Textarea placeholder="Kitchen instructions..." value={orderNotes} onChange={e => setOrderNotes(e.target.value)} className="h-16 text-xs bg-white resize-none" />
                                            {masterNotes.length > 0 && (
                                                <div className="flex flex-wrap gap-1 mt-2">
                                                    {masterNotes.map(note => (
                                                        <Badge
                                                            key={note.id}
                                                            variant="outline"
                                                            className="cursor-pointer hover:bg-slate-100 text-[10px] px-2 py-0.5 border-slate-200"
                                                            onClick={() => {
                                                                const current = orderNotes || '';
                                                                const newContent = current ? `${current}, ${note.content}` : note.content;
                                                                setOrderNotes(newContent);
                                                            }}
                                                        >
                                                            {note.content}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            )}
                                        </CollapsibleContent>
                                    </Collapsible>

                                    <Collapsible open={isOldBill} className="bg-amber-50 border-b">
                                        <CollapsibleContent className="p-3 space-y-2 animate-in slide-in-from-top-2">
                                            <div className="flex items-center gap-2 mb-2">
                                                <Receipt className="w-4 h-4 text-amber-600" />
                                                <Label className="text-xs font-semibold text-amber-700">Old Bill Entry</Label>
                                            </div>
                                            <div className="space-y-2">
                                                <div className="flex gap-2">
                                                    <div className="flex-1">
                                                        <Label className="text-[10px] text-amber-700 mb-1 block">Bill Date & Time</Label>
                                                        <Input
                                                            type="datetime-local"
                                                            value={customBillDate}
                                                            onChange={e => setCustomBillDate(e.target.value)}
                                                            className="h-7 text-xs bg-white border-amber-300 focus:border-amber-500"
                                                        />
                                                    </div>
                                                    <div className="flex-1">
                                                        <Label className="text-[10px] text-amber-700 mb-1 block">Bill Number</Label>
                                                        <Input
                                                            placeholder="Custom Bill #"
                                                            value={customBillNumber}
                                                            onChange={e => setCustomBillNumber(e.target.value)}
                                                            className="h-7 text-xs bg-white border-amber-300 focus:border-amber-500"
                                                        />
                                                    </div>
                                                </div>
                                                <div>
                                                    <Label className="text-[10px] text-amber-700 mb-1 block">Captain/Waiter</Label>
                                                    <Select value={captainId} onValueChange={setCaptainId}>
                                                        <SelectTrigger className="h-7 text-xs bg-white border-amber-300 focus:border-amber-500">
                                                            <SelectValue placeholder="Select Captain/Waiter" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {availableCaptains.map(captain => (
                                                                <SelectItem key={captain.id} value={captain.user_id}>
                                                                    {captain.users?.first_name} {captain.users?.last_name} ({captain.pos_role})
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                            </div>
                                        </CollapsibleContent>
                                    </Collapsible>
                                </div>

                                {/* 3. Cart Items List (Scrollable) */}
                                <div className="flex-1 overflow-y-auto px-2 py-1 bg-slate-50/30">
                                    {isKOTEditingMode ? (
                                        // KOT Editing Mode - Display KOT items in cart
                                        loadingKOTs ? (
                                            <div className="h-full flex flex-col items-center justify-center text-slate-400">
                                                <Loader2 className="w-8 h-8 mb-2 animate-spin" />
                                                <p className="text-sm font-medium">Loading KOTs...</p>
                                            </div>
                                        ) : kots.filter((kot: any) => {
                                            // Only show KOTs that have at least one active (not cancelled/0 qty) item
                                            return kot.items?.some((item: any) => {
                                                const itemKey = item.order_item_id;
                                                const currentQty = editingKotItems[kot.id]?.[itemKey] ?? item.quantity;
                                                const itemInOrder = allOrderItems.find(oi => oi.id === item.order_item_id);
                                                const isItemCancelled = itemInOrder?.is_cancelled || false;
                                                const isPendingCancel = currentQty === 0;
                                                return !(isItemCancelled || isPendingCancel);
                                            });
                                        }).length === 0 ? (
                                            <div className="h-full flex flex-col items-center justify-center text-slate-400 opacity-60">
                                                <Receipt className="w-12 h-12 mb-2" />
                                                <p className="text-sm font-medium">No KOTs Found</p>
                                                <p className="text-xs mt-1">This order has no active KOTs</p>
                                            </div>
                                        ) : (
                                            <div className="space-y-0">
                                                {kots.filter((kot: any) => {
                                                    // Only show KOTs that have at least one active (not cancelled/0 qty) item
                                                    return kot.items?.some((item: any) => {
                                                        const itemKey = item.order_item_id;
                                                        const currentQty = editingKotItems[kot.id]?.[itemKey] ?? item.quantity;
                                                        const itemInOrder = allOrderItems.find(oi => oi.id === item.order_item_id);
                                                        const isItemCancelled = itemInOrder?.is_cancelled || false;
                                                        const isPendingCancel = currentQty === 0;
                                                        return !(isItemCancelled || isPendingCancel);
                                                    });
                                                }).map((kot: any) => (
                                                    <React.Fragment key={kot.id}>
                                                        {/* KOT Group Header */}
                                                        <div className="sticky top-0 bg-purple-100 border-t border-b border-purple-200 px-3 py-1.5 z-10">
                                                            <div className="flex items-center justify-between">
                                                                <div className="flex items-center gap-2">
                                                                    <Receipt className="w-3.5 h-3.5 text-purple-600" />
                                                                    <span className="font-bold text-xs text-purple-900">KOT #{kot.kot_number}</span>
                                                                    {kot.captain_name && (
                                                                        <span className="text-[10px] text-slate-500 font-medium flex items-center gap-1 ml-1">
                                                                            <User className="w-2.5 h-2.5" />
                                                                            {kot.captain_name}
                                                                        </span>
                                                                    )}
                                                                    <Badge variant="outline" className="text-[9px] bg-white border-purple-300 text-purple-700 px-1 py-0">
                                                                        {kot.status}
                                                                    </Badge>
                                                                </div>
                                                                <div className="flex items-center gap-1">
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-7 w-7 p-0 text-purple-600 hover:bg-purple-200 hover:text-purple-700"
                                                                        onClick={() => handlePrintKOT(kot.id, kot.kot_number)}
                                                                        title="Reprint KOT"
                                                                        disabled={savingKOTs}
                                                                    >
                                                                        <Printer className="w-3.5 h-3.5" />
                                                                    </Button>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-7 w-7 p-0 text-red-500 hover:bg-red-100 hover:text-red-600"
                                                                        onClick={() => handleDeleteKOT(kot.id, kot.kot_number)}
                                                                        title="Delete KOT"
                                                                        disabled={savingKOTs}
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
                                                                    </Button>
                                                                    <span className="text-[10px] text-purple-600 ml-1">
                                                                        {new Date(kot.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* KOT Items - Filter out cancelled and 0 quantity items */}
                                                        {kot.items?.filter((item: any) => {
                                                            const itemKey = item.order_item_id;
                                                            const currentQty = editingKotItems[kot.id]?.[itemKey] ?? item.quantity;
                                                            const itemInOrder = allOrderItems.find(oi => oi.id === item.order_item_id);
                                                            const isItemCancelled = itemInOrder?.is_cancelled || false;
                                                            const isPendingCancel = currentQty === 0;
                                                            return !(isItemCancelled || isPendingCancel);
                                                        }).map((item: any, idx: number) => {
                                                            const itemKey = item.order_item_id;
                                                            const currentQty = editingKotItems[kot.id]?.[itemKey] ?? item.quantity;
                                                            const unitPrice = item.unit_price || 0;
                                                            const itemInOrder = allOrderItems.find(oi => oi.id === item.order_item_id);
                                                            const isItemCancelled = itemInOrder?.is_cancelled || false;
                                                            const isPendingCancel = currentQty === 0;
                                                            const isEffectivelyCancelled = isItemCancelled || isPendingCancel;

                                                            return (
                                                                <div
                                                                    key={idx}
                                                                    className={`bg-purple-50/30 border-t border-b border-slate-200 py-2.5 px-3 ${isEffectivelyCancelled ? 'opacity-50 grayscale-[0.5]' : ''}`}
                                                                >
                                                                    <div className="flex items-center justify-between gap-3">
                                                                        {/* 1. Item Info */}
                                                                        <div className="flex-1 min-w-0">
                                                                            <div className="font-bold text-sm leading-tight text-slate-900">
                                                                                {item.item_name || 'Item'}
                                                                                {item.variant_name && <span className="text-slate-500 font-normal ml-1 text-xs">({item.variant_name})</span>}
                                                                                {isEffectivelyCancelled && (
                                                                                    <Badge variant="destructive" className="ml-2 text-[9px] h-4 px-1 py-0 uppercase">
                                                                                        Cancelled
                                                                                    </Badge>
                                                                                )}
                                                                            </div>
                                                                            <div className="flex items-center gap-2 mt-0.5">
                                                                                <span className={`text-xs font-medium text-slate-500 ${isEffectivelyCancelled ? 'line-through' : ''}`}>₹{unitPrice.toFixed(0)}</span>
                                                                            </div>
                                                                            {item.addons && item.addons.length > 0 && (
                                                                                <div className="flex flex-wrap gap-1 mt-1.5">
                                                                                    {item.addons.map((addon: any, addonIdx: number) => (
                                                                                        <span key={addonIdx} className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                                                                                            + {addon.addon_name || addon.addon?.name || addon.name || 'Addon'} {addon.quantity > 1 ? `x${addon.quantity}` : ''}
                                                                                        </span>
                                                                                    ))}
                                                                                </div>
                                                                            )}
                                                                            {item.instructions && (
                                                                                <div className="text-[10px] text-slate-500 mt-1 italic">
                                                                                    Note: {item.instructions}
                                                                                </div>
                                                                            )}
                                                                        </div>

                                                                        {/* 2. Quantity Controls */}
                                                                        <div className="flex items-center gap-1.5">
                                                                            <Button
                                                                                variant="outline"
                                                                                size="sm"
                                                                                className="h-7 w-7 p-0 border-red-300 text-red-600 hover:bg-red-50"
                                                                                onClick={() => {
                                                                                    const newQty = Math.max(0, currentQty - 1);
                                                                                    setEditingKotItems(prev => ({
                                                                                        ...prev,
                                                                                        [kot.id]: {
                                                                                            ...prev[kot.id],
                                                                                            [itemKey]: newQty
                                                                                        }
                                                                                    }));
                                                                                }}
                                                                                disabled={isItemCancelled || currentQty <= 0}
                                                                            >
                                                                                <Minus className="w-3 h-3" />
                                                                            </Button>
                                                                            <Input
                                                                                type="number"
                                                                                min="0"
                                                                                value={currentQty}
                                                                                onChange={(e) => {
                                                                                    const val = parseInt(e.target.value) || 0;
                                                                                    setEditingKotItems(prev => ({
                                                                                        ...prev,
                                                                                        [kot.id]: {
                                                                                            ...prev[kot.id],
                                                                                            [itemKey]: val
                                                                                        }
                                                                                    }));
                                                                                }}
                                                                                className="w-12 h-7 text-center text-sm font-bold text-slate-900 bg-white border border-slate-300 focus-visible:ring-1 focus-visible:ring-purple-400 focus-visible:ring-offset-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none p-0"
                                                                                disabled={isItemCancelled}
                                                                            />
                                                                            <Button
                                                                                variant="outline"
                                                                                size="sm"
                                                                                className="h-7 w-7 p-0 border-blue-300 text-blue-600 hover:bg-blue-50"
                                                                                onClick={() => {
                                                                                    const newQty = currentQty + 1;
                                                                                    setEditingKotItems(prev => ({
                                                                                        ...prev,
                                                                                        [kot.id]: {
                                                                                            ...prev[kot.id],
                                                                                            [itemKey]: newQty
                                                                                        }
                                                                                    }));
                                                                                }}
                                                                                disabled={isItemCancelled}
                                                                            >
                                                                                <Plus className="w-3 h-3" />
                                                                            </Button>
                                                                            {/* Cancel Item Button */}
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                className="h-7 w-7 p-0 text-red-600 hover:bg-red-100 ml-1"
                                                                                onClick={() => handleCancelKOTItem(kot.id, item, itemKey)}
                                                                                title={isEffectivelyCancelled ? "Item already cancelled" : "Cancel this item (cannot be saved)"}
                                                                                disabled={savingKOTs || isEffectivelyCancelled}
                                                                            >
                                                                                <XCircle className="w-4 h-4" />
                                                                            </Button>
                                                                        </div>

                                                                        {/* 3. Total Price */}
                                                                        <div className="text-right min-w-[60px]">
                                                                            <div className="font-bold text-sm text-slate-900">
                                                                                ₹{(unitPrice * currentQty).toFixed(0)}
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </React.Fragment>
                                                ))}
                                            </div>
                                        )
                                    ) : cart.filter(item => !item.isCancelled && item.quantity > 0).length === 0 ? (
                                        <div className="h-full flex flex-col items-center justify-center text-slate-400 opacity-60">
                                            <ShoppingCart className="w-12 h-12 mb-2" />
                                            <p className="text-sm font-medium">Empty Cart</p>
                                            <p className="text-xs mt-1">Add items to get started</p>
                                        </div>
                                    ) : (
                                        <div className="space-y-0">
                                            {orderMetadata?.is_split_bill && selectedSplitPerson && (
                                                <div className="px-3 py-1 text-[10px] font-semibold text-orange-700 bg-orange-50 border-b border-orange-100">
                                                    Can not change in cart item.
                                                </div>
                                            )}
                                            {cart.filter(item => !item.isCancelled && item.quantity > 0).map((cartItem) => {
                                                const unitPrice = getCartItemPrice(cartItem);
                                                const isSentToKitchen = (cartItem.sentQuantity || 0) > 0;
                                                const isCancelled = cartItem.isCancelled;
                                                const isSplitPreviewMode = !!(orderMetadata?.is_split_bill && orderMetadata?.split_config?.length && selectedSplitPerson);

                                                // Calculate split quantities when a person is selected
                                                const getSplitQuantity = () => {
                                                    if (selectedSplitPerson && orderMetadata?.split_config) {
                                                        const person = orderMetadata.split_config.find(p => p.customer_name === selectedSplitPerson);
                                                        if (person) {
                                                            const splitRatio = person.percentage / 100;
                                                            return Number((cartItem.quantity * splitRatio).toFixed(2));
                                                        }
                                                    }
                                                    return cartItem.quantity;
                                                };

                                                const getSplitTotalPrice = () => {
                                                    if (selectedSplitPerson && orderMetadata?.split_config) {
                                                        const person = orderMetadata.split_config.find(p => p.customer_name === selectedSplitPerson);
                                                        if (person) {
                                                            const splitRatio = person.percentage / 100;
                                                            return Number((unitPrice * cartItem.quantity * splitRatio).toFixed(2));
                                                        }
                                                    }
                                                    return unitPrice * cartItem.quantity;
                                                };

                                                const displayQuantity = getSplitQuantity();
                                                const displayTotalPrice = getSplitTotalPrice();
                                                return (
                                                    <div
                                                        key={cartItem.id}
                                                        className={`bg-white border-t border-b border-slate-200 py-1.5 px-2.5 transition-colors ${isCancelled ? 'opacity-50' : ''} ${isSentToKitchen ? 'bg-green-50/30' : ''}`}
                                                    >
                                                        <div className="flex items-center justify-between gap-2">
                                                            {/* 1. Item Info */}
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <div className={`font-bold text-sm leading-tight ${isCancelled ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                                                                    {cartItem.item?.name || 'Item'}
                                                                    {cartItem.variant && <span className="text-slate-500 font-normal ml-1 text-[10px]">({cartItem.variant.name})</span>}
                                                                    </div>
                                                                    {isSentToKitchen && !isCancelled && (
                                                                        <Badge className="bg-green-500 text-white hover:bg-green-500 text-[8px] px-1.5 py-0 h-4 border-0 rounded-full">
                                                                            <Check className="w-2 h-2 mr-0.5" /> Sent ({cartItem.sentQuantity})
                                                                        </Badge>
                                                                    )}
                                                                    {isCancelled && (
                                                                        <Badge className="bg-red-500 text-white hover:bg-red-500 text-[8px] px-1.5 py-0 h-4 border-0 rounded-full">
                                                                            <XCircle className="w-2 h-2 mr-0.5" /> Cancelled
                                                                        </Badge>
                                                                    )}
                                                                </div>
                                                                {cartItem.notes && (
                                                                    <div className="flex items-center gap-1 mt-0.5">
                                                                        <FileText className="w-2.5 h-2.5 text-orange-500 flex-shrink-0" />
                                                                        <span className="text-[10px] text-orange-700 italic truncate">
                                                                            "{cartItem.notes}"
                                                                        </span>
                                                                    </div>
                                                                )}
                                                                <div className="flex items-center gap-2 mt-0.5">
                                                                    <span className="text-xs font-medium text-slate-500">₹{unitPrice.toFixed(0)}</span>
                                                                </div>
                                                                {/* Addons display */}
                                                                {cartItem.addons && cartItem.addons.length > 0 && (
                                                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                                                        {cartItem.addons.map((addon: any, addonIdx: number) => (
                                                                            <span key={addonIdx} className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                                                                                + {addon.addon_name || addon.addon?.name || addon.name || 'Addon'} {addon.quantity > 1 ? `x${addon.quantity}` : ''}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                )}

                                                                {cartItem.priceChangeReason && (
                                                                    <div className="text-[10px] text-green-700 mt-0.5 italic">
                                                                        Price changed: {cartItem.priceChangeReason}
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {/* 2. Right Side - Controls & Price */}
                                                            <div className="flex items-center gap-1.5">
                                                                {/* Price (click to change + reason) */}
                                                                {isCancelled ? (
                                                                    <div className="font-black text-[15px] text-slate-300 line-through">
                                                                        ₹{displayTotalPrice.toFixed(0)}
                                                                        {selectedSplitPerson && (
                                                                            <span className="text-[10px] text-orange-600 ml-1">({selectedSplitPerson})</span>
                                                                        )}
                                                                    </div>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            if (!isSplitPreviewMode) {
                                                                                openPriceChangeModal(cartItem);
                                                                            }
                                                                        }}
                                                                        disabled={isSplitPreviewMode}
                                                                        className={`font-black text-[15px] text-right ${isSplitPreviewMode
                                                                            ? 'text-slate-500 cursor-not-allowed'
                                                                            : 'text-slate-900 hover:text-green-600 hover:underline cursor-pointer'
                                                                            }`}
                                                                    >
                                                                        ₹{displayTotalPrice.toFixed(0)}
                                                                        {selectedSplitPerson && (
                                                                            <span className="text-[10px] text-orange-600 ml-1">({selectedSplitPerson})</span>
                                                                        )}
                                                                    </button>
                                                                )}

                                                                {/* Controls */}
                                                                {!isCancelled && (
                                                                    <>
                                                                        {/* Notes Button */}
                                                                        <button
                                                                            onClick={() => {
                                                                                if (!isSplitPreviewMode) {
                                                                                    setCurrentCartItemForNotes(cartItem);
                                                                                    setTempNotes(cartItem.notes || '');
                                                                                    setNotesDialogOpen(true);
                                                                                }
                                                                            }}
                                                                            disabled={isSplitPreviewMode}
                                                                            className={`w-6 h-6 flex items-center justify-center rounded border transition-all ${cartItem.notes
                                                                                ? 'bg-orange-500 text-white border-orange-600'
                                                                                : 'bg-white text-slate-400 border-slate-300 hover:border-slate-400'
                                                                                }`}
                                                                        >
                                                                            <FileText className="w-3 h-3" />
                                                                        </button>

                                                                        {/* Quantity Controls */}
                                                                        <div className="flex items-center border border-slate-300 rounded overflow-hidden">
                                                                            <button
                                                                                onClick={() => updateCartQuantity(cartItem.id, cartItem.quantity - 1)}
                                                                                disabled={isSplitPreviewMode}
                                                                                className="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-red-500 hover:text-white border-r border-slate-300 transition-all"
                                                                            >
                                                                                <Minus className="w-3 h-3" />
                                                                            </button>
                                                                            <div className="relative group">
                                                                                <Input
                                                                                    type="number"
                                                                                    step="0.01"
                                                                                    min="0.01"
                                                                                    value={selectedSplitPerson ? displayQuantity : cartItem.quantity}
                                                                                    onChange={(e) => {
                                                                                        if (isSplitPreviewMode) return;
                                                                                        const val = parseFloat(e.target.value);
                                                                                        if (!isNaN(val)) {
                                                                                            updateCartQuantity(cartItem.id, val);
                                                                                        }
                                                                                    }}
                                                                                    readOnly={isSplitPreviewMode}
                                                                                    className="w-12 h-6 text-center text-xs font-bold text-slate-900 bg-white border-0 focus-visible:ring-0 focus-visible:ring-offset-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none p-0"
                                                                                />
                                                                                {selectedSplitPerson && displayQuantity !== cartItem.quantity && (
                                                                                    <span className="absolute -bottom-3 left-0 right-0 text-[8px] text-orange-600 text-center font-bold pointer-events-none">
                                                                                        Total: {cartItem.quantity}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <button
                                                                                onClick={() => updateCartQuantity(cartItem.id, cartItem.quantity + 1)}
                                                                                disabled={isSplitPreviewMode}
                                                                                className="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-green-500 hover:text-white border-l border-slate-300 transition-all"
                                                                            >
                                                                                <Plus className="w-3 h-3" />
                                                                            </button>
                                                                        </div>

                                                                        {/* Remove Button */}
                                                                        {isSentToKitchen ? (
                                                                            <button
                                                                                onClick={() => openCancelDialog(cartItem)}
                                                                                disabled={isSplitPreviewMode}
                                                                                className="w-6 h-6 flex items-center justify-center bg-white text-red-500 hover:bg-red-500 hover:text-white border border-red-300 hover:border-red-500 rounded transition-all"
                                                                            >
                                                                                <XCircle className="w-3.5 h-3.5" />
                                                                            </button>
                                                                        ) : (
                                                                            <button
                                                                                onClick={() => removeFromCart(cartItem.id)}
                                                                                disabled={isSplitPreviewMode}
                                                                                className="w-6 h-6 flex items-center justify-center bg-white text-slate-400 hover:bg-red-500 hover:text-white border border-slate-300 hover:border-red-500 rounded transition-all"
                                                                            >
                                                                                <X className="w-3.5 h-3.5" />
                                                                            </button>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}


                                </div>

                                {/* 4. Bottom Section: Calculations Drawer + Actions (Fixed) */}
                                <div className="shrink-0 min-h-0 max-h-[70%] overflow-y-auto overscroll-contain border-t bg-white shadow-[0_-5px_15px_-5px_rgba(0,0,0,0.1)] z-20">
                                    {/* Summary & Discounts Section (Sticky above footer) */}
                                    {!isKOTEditingMode && (
                                        <div className="shrink-0 bg-white border-t border-slate-200 z-10">
                                            {/* Summary Toggle Header */}
                                            <div
                                                className="flex items-center justify-between px-4 py-2 bg-slate-50 cursor-pointer border-b hover:bg-slate-100 transition-colors"
                                                onClick={() => setIsSummaryExpanded(!isSummaryExpanded)}
                                            >
                                                <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                                                    <span>Summary & Discounts</span>
                                                    {isSummaryExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
                                                </div>
                                                <div className="flex items-center gap-2 text-xs text-slate-500">
                                                    {gstEnabled && getApplicableTaxes().length > 0 && (
                                                        <span className={giveOffGst ? 'text-red-400' : ''}>
                                                            Tax ({getTotalTaxPercentage()}%): {giveOffGst ? '₹0' : `₹${calculateDisplayTax().toFixed(2)}`}
                                                        </span>
                                                    )}
                                                    {calculateDisplayDiscount() > 0 && (
                                                        <span className="text-green-600 font-bold">
                                                            Discount: -₹{calculateDisplayDiscount().toFixed(2)}
                                                        </span>
                                                    )}
                                                    {/* Note: Service charge is now part of taxes array and shown in tax breakdown */}
                                                </div>
                                            </div>

                                            {/* Up-Drawer Content (Discounts, Tips, Details) */}
                                            <Collapsible open={isSummaryExpanded}>
                                                <CollapsibleContent className="px-4 py-3 space-y-3 bg-white border-b animate-in slide-in-from-bottom-2">
                                                    <div className="space-y-1">
                                                        <div className="flex justify-between text-xs text-slate-600"><span>Subtotal</span><span>₹{calculateDisplaySubtotal().toFixed(2)}</span></div>

                                                        {/* Tax with breakdown and Give Off option */}
                                                        {gstEnabled && getApplicableTaxes().length > 0 && (
                                                            <div className="space-y-1">
                                                                {/* Total Tax Row */}
                                                                <div className="flex justify-between items-center text-xs">
                                                                    <div className="flex items-center gap-2">
                                                                        <span className={giveOffGst ? 'text-slate-400 line-through' : 'text-slate-600'}>
                                                                            Tax ({getTotalTaxPercentage()}%)
                                                                        </span>
                                                                        {/* More button to show breakdown */}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setShowTaxDetails(!showTaxDetails)}
                                                                            className="text-[9px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 hover:bg-blue-100"
                                                                        >
                                                                            {showTaxDetails ? 'Less' : 'More'}
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setGiveOffGst(!giveOffGst)}
                                                                            className={`text-[9px] px-1.5 py-0.5 rounded ${giveOffGst ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                                                                        >
                                                                            {giveOffGst ? 'Waived' : 'Give Off'}
                                                                        </button>
                                                                    </div>
                                                                    <span className={giveOffGst ? 'text-slate-400 line-through' : 'text-slate-600 font-medium'}>
                                                                        ₹{calculateDisplayTax().toFixed(2)}
                                                                    </span>
                                                                </div>

                                                                {/* Tax Breakdown Details */}
                                                                {showTaxDetails && !giveOffGst && (
                                                                    <div className="ml-4 pl-2 border-l-2 border-blue-200 space-y-1 py-1">
                                                                        {calculateTaxBreakdown().map((tax) => (
                                                                            <div key={tax.id} className="flex justify-between text-[10px] text-slate-500">
                                                                                <span className="flex items-center gap-1">
                                                                                    <span className={`w-1.5 h-1.5 rounded-full ${tax.tax_type === 'FORWARD' ? 'bg-green-400' : 'bg-purple-400'}`}></span>
                                                                                    {tax.title}
                                                                                    <span className="text-slate-400">
                                                                                        ({tax.type === 'PERCENTAGE' ? `${tax.amount}%` : `₹${tax.amount}`})
                                                                                    </span>
                                                                                </span>
                                                                                <span>₹{tax.calculatedAmount.toFixed(2)}</span>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}

                                                        {/* Note: Service Charge is now part of taxes array and shown in tax breakdown above */}
                                                    </div>

                                                    <Separator />

                                                    {/* Enhanced Discount/Tip Controls */}
                                                    {/* Enhanced Discount/Tip Controls - Compact Row */}
                                                    <div className="grid grid-cols-1 gap-2">
                                                        {discountEnabled && (
                                                            <div className="bg-orange-50 border border-orange-200 rounded-lg p-2 flex flex-col justify-center">
                                                                <div className="flex items-center justify-between mb-1.5">
                                                                    <Label className="text-[10px] font-bold text-orange-700 flex items-center gap-1">
                                                                        <span className="w-1.5 h-1.5 bg-orange-500 rounded-full"></span>
                                                                        DISCOUNT
                                                                    </Label>
                                                                    {calculateDisplayDiscount() > 0 && (
                                                                        <span className="text-[10px] font-bold text-orange-600">
                                                                            -₹{calculateDisplayDiscount().toFixed(0)}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {appliedDiscount ? (
                                                                    <div className="flex items-center justify-between bg-white border border-orange-200 rounded p-1.5 shadow-sm">
                                                                        <span className="text-[9px] font-bold text-orange-700 truncate max-w-[80px]" title={appliedDiscount.reason}>
                                                                            {appliedDiscount.reason}
                                                                        </span>
                                                                        <div className="flex gap-1 shrink-0">
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="icon"
                                                                                className="h-5 w-5 text-blue-500 hover:text-blue-700 hover:bg-blue-50"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setShowDiscountSidebar(true);
                                                                                }}
                                                                                title="Edit"
                                                                            >
                                                                                <Pencil className="w-2.5 h-2.5" />
                                                                            </Button>
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="icon"
                                                                                className="h-5 w-5 text-red-500 hover:text-red-700 hover:bg-red-50"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setAppliedDiscount(null);
                                                                                    toast({
                                                                                        title: "Removed",
                                                                                        description: "Discount removed",
                                                                                    });
                                                                                }}
                                                                                title="Remove"
                                                                            >
                                                                                <X className="w-2.5 h-2.5" />
                                                                            </Button>
                                                                        </div>
                                                                    </div>
                                                                ) : calculateDisplayDiscount() > 0 ? (
                                                                    <div className="flex items-center justify-between bg-white border border-orange-200 rounded p-1.5 shadow-sm">
                                                                        <span className="text-[9px] font-bold text-orange-700">
                                                                            Split Discount
                                                                        </span>
                                                                        <span className="text-[10px] font-bold text-orange-600">
                                                                            -₹{calculateDisplayDiscount().toFixed(2)}
                                                                        </span>
                                                                    </div>
                                                                ) : (
                                                                    <Button
                                                                        variant="outline"
                                                                        size="sm"
                                                                        className="w-full h-7 text-[10px] border-orange-300 text-orange-600 hover:bg-orange-100 font-bold"
                                                                        onClick={() => setShowDiscountSidebar(true)}
                                                                    >
                                                                        <Tag className="w-3 h-3 mr-1" />
                                                                        Apply
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        )}

                                                        {/* {tipEnabled && (
                                                            <div className="bg-green-50 border border-green-200 rounded-lg p-2">
                                                                <div className="flex items-center justify-between mb-1.5">
                                                                    <Label className="text-[10px] font-bold text-green-700 flex items-center gap-1">
                                                                        <span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span>
                                                                        TIP
                                                                    </Label>
                                                                    {(tipAmount > 0 || tipPercentage > 0) && (
                                                                        <span className="text-[10px] font-bold text-green-600">
                                                                            +₹{calculateTip().toFixed(0)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="flex gap-1 mb-1">
                                                                    <div className="relative flex-1">
                                                                        <span className="absolute left-1.5 top-1 text-[9px] text-green-500">₹</span>
                                                                        <Input
                                                                            type="number"
                                                                            value={tipAmount || ''}
                                                                            onChange={(e) => handleTipChange("amount", parseFloat(e.target.value) || 0)}
                                                                            className="h-6 pl-3 text-[10px] bg-white border-green-300 focus:border-green-500"
                                                                            placeholder="Amt"
                                                                        />
                                                                    </div>
                                                                    <div className="relative w-10">
                                                                        <Input
                                                                            type="number"
                                                                            value={tipPercentage || ''}
                                                                            onChange={(e) => handleTipChange("percentage", parseFloat(e.target.value) || 0)}
                                                                            className="h-6 pr-3 text-[10px] text-right bg-white border-green-300 focus:border-green-500"
                                                                            placeholder="%"
                                                                        />
                                                                        <span className="absolute right-0.5 top-1 text-[9px] text-green-500">%</span>
                                                                    </div>
                                                                </div>
                                                                {tipSuggestions && tipSuggestions.length > 0 && (
                                                                    <div className="flex gap-1 overflow-x-auto pb-0.5 no-scrollbar">
                                                                        {tipSuggestions.slice(0, 3).map((percentage) => (
                                                                            <button
                                                                                key={percentage}
                                                                                type="button"
                                                                                onClick={() => handleTipChange("percentage", percentage)}
                                                                                className={`px-1.5 py-0.5 text-[9px] font-bold rounded border transition-colors ${tipPercentage === percentage
                                                                                    ? 'bg-green-500 text-white border-green-600'
                                                                                    : 'bg-white text-green-600 border-green-200 hover:bg-green-50'
                                                                                    }`}
                                                                            >
                                                                                {percentage}%
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )} */}
                                                    </div>

                                                    {/* Round Off Section */}
                                                    {roundingEnabled && (
                                                        <div className="flex items-center justify-between pt-1">
                                                            <Label className="text-xs text-slate-600">
                                                                Round Off
                                                                <span className="text-[10px] text-slate-400 ml-1">
                                                                    ({roundingMethod === "ROUND_UP" ? "↑" : roundingMethod === "ROUND_DOWN" ? "↓" : roundingMethod === "NONE" ? "Off" : "~"} to ₹{roundingTo})
                                                                </span>
                                                            </Label>
                                                            <div className="flex items-center gap-2">
                                                                {(() => {
                                                                    const roundOff = calculateDisplayRoundOff();
                                                                    return (
                                                                        <span className={`text-xs font-medium ${roundOff !== 0 ? (roundOff > 0 ? 'text-green-600' : 'text-red-600') : 'text-slate-500'}`}>
                                                                            {roundOff > 0 ? "+" : ""}{roundOff !== 0 ? `₹${roundOff.toFixed(2)}` : "₹0.00"}
                                                                        </span>
                                                                    );
                                                                })()}
                                                                <Switch checked={roundOffEnabled} onCheckedChange={setRoundOffEnabled} className="scale-75 origin-right" />
                                                            </div>
                                                        </div>
                                                    )}
                                                </CollapsibleContent>
                                            </Collapsible>
                                        </div>
                                    )}

                                    {!isKOTEditingMode && (
                                        <>


                                            {/* Main Footer (Compact Version) */}
                                            <div className="p-2 bg-white border-t-2 border-slate-200 space-y-1.5">
                                                {/* Split Person Selection */}
                                                {orderMetadata?.is_split_bill && orderMetadata.split_config && (
                                                    <div className="space-y-1 mb-1 p-1.5 bg-orange-50 border border-orange-200 rounded-lg">
                                                        <Label className="text-[10px] font-bold uppercase text-orange-600">Select Person to Settle</Label>
                                                        <div className="flex flex-wrap gap-2">
                                                            {orderMetadata.split_config.map((person) => {
                                                                const isSelected = selectedSplitPerson === person.customer_name;
                                                                const isPaid = person.is_paid;
                                                                const isSettled = person.is_settled;

                                                                let colorClasses = "";
                                                                if (isSettled) {
                                                                    // Slate for Settled stage
                                                                    colorClasses = "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed";
                                                                } else if (isPaid) {
                                                                    // Amber for Paid/Settlement stage
                                                                    colorClasses = isSelected
                                                                        ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-600"
                                                                        : "bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200";
                                                                } else {
                                                                    // Green for Unpaid/Billing stage
                                                                    colorClasses = isSelected
                                                                        ? "bg-green-500 hover:bg-green-600 text-white border-green-600"
                                                                        : "bg-green-50 hover:bg-green-100 text-green-700 border-green-200";
                                                                }

                                                                return (
                                                                    <Button
                                                                        key={person.customer_name}
                                                                        variant={isSelected ? "default" : "outline"}
                                                                        size="sm"
                                                                        className={`h-8 text-[10px] font-bold uppercase border-2 shadow-sm transition-all ${colorClasses}`}
                                                                        onClick={() => handleSplitPersonSelect(person.customer_name, isSettled)}
                                                                        disabled={isSettled}
                                                                    >
                                                                        <span className="flex items-center gap-1">
                                                                            {person.customer_name} ({person.percentage}%)
                                                                            {isPaid && <Check className="w-3 h-3" />}
                                                                        </span>
                                                                    </Button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                                {/* Row 1: Total Display - Compact */}
                                                <div className="flex justify-between items-center pb-1 border-b border-slate-100">
                                                    <span className="text-sm font-semibold text-slate-600">Total Amount</span>
                                                    <div className="text-2xl font-black text-slate-900">₹{calculateFinalTotal().toFixed(0)}</div>
                                                </div>
                                                {(() => {
                                                    // Show remaining only when part payment is OFF and user adds items after full payment.
                                                    if (showPaymentSplit || orderMetadata?.is_split_bill || !isOrderPaid) return null;
                                                    const paidFromBill = (orderMetadata?.pos_bills || []).reduce((maxPaid: number, bill: any) => {
                                                        const paid = Number(bill?.paid_amount || 0);
                                                        return paid > maxPaid ? paid : maxPaid;
                                                    }, 0);
                                                    const paidBaseline = paidFromBill > 0 ? paidFromBill : Number(customerPaidAmount || 0);
                                                    const remainingAmount = roundToTwo(Math.max(0, calculateFinalTotal() - paidBaseline));
                                                    if (remainingAmount <= 0) return null;

                                                    return (
                                                        <div className="flex justify-between items-center pb-1 border-b border-slate-100">
                                                            <span className="text-xs font-semibold text-orange-600">Remaining Amount</span>
                                                            <span className="text-sm font-black text-orange-700">₹{remainingAmount.toFixed(2)}</span>
                                                        </div>
                                                    );
                                                })()}

                                                {/* Part Payment Toggle - Compact */}
                                                <div className="flex items-center justify-between mb-1">
                                                    <Label className="text-xs font-semibold text-slate-600">Payment Method</Label>
                                                    <div className="flex items-center gap-2">
                                                        {!hasSavedBillsForSplitOrder() && (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                className={`h-6 px-2 text-[10px] font-bold ${shouldDisableSplitButton()
                                                                    ? "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed"
                                                                    : "border-orange-300 bg-orange-50 text-orange-600 hover:bg-orange-100 hover:border-orange-400"
                                                                    }`}
                                                                onClick={() => openSplitBillUI(2)}
                                                                disabled={hasCashPartPaymentOverflow || shouldDisableSplitButton()}
                                                            >
                                                                <Scissors className="w-3 h-3 mr-1" />
                                                                Split Bill
                                                            </Button>
                                                        )}
                                                        <Label htmlFor="splitPayment" className="text-xs text-slate-500 cursor-pointer">
                                                            Part Payment
                                                        </Label>
                                                        <Switch
                                                            id="splitPayment"
                                                            checked={showPaymentSplit}
                                                            onCheckedChange={(checked) => {
                                                                if (!checked) {
                                                                    disablePartPayment();
                                                                } else {
                                                                    openPartPaymentPanel(true);
                                                                }
                                                            }}
                                                            className="scale-75"
                                                        />
                                                    </div>
                                                </div>


                                                {/* Dynamic Payment Modes - Compact */}
                                                {!isTakeawayOrDelivery && !showPaymentSplit && (
                                                    <div className="flex flex-wrap gap-1 mb-2">
                                                        {Object.entries(paymentMethodsEnabled)
                                                            .filter(([_, enabled]) => enabled === true)
                                                            .map(([key]) => {
                                                                const config = getPaymentConfig(key);
                                                                const isActive = paymentMode === config.id;
                                                                const colorClasses = getPaymentColorClasses(config.color, isActive);
                                                                return (
                                                                    <button
                                                                        key={config.id}
                                                                        onClick={() => setPaymentMode(config.id as PaymentMode)}
                                                                        className={`flex-grow flex items-center justify-center gap-1 px-2 py-1 rounded-none border-2 text-[11px] font-bold transition-all shadow-sm ${isActive ? colorClasses.active : colorClasses.inactive
                                                                            }`}
                                                                    >
                                                                        <span className="text-xs">{config.icon}</span>
                                                                        <span>{config.label}</span>
                                                                    </button>
                                                                );
                                                            })}
                                                    </div>
                                                )}

                                                {/* Multiple Payment Methods (Part Payment Mode) */}
                                                {!isTakeawayOrDelivery && showPaymentSplit && false && (
                                                    <div className="space-y-2 mb-2 max-h-40 overflow-y-auto">
                                                        {paymentSplits.map((split, index) => (
                                                            <div key={split.id} className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-2">
                                                                <div className="flex items-center justify-between">
                                                                    <Select
                                                                        value={split.method}
                                                                        onValueChange={(value) => {
                                                                            updatePaymentSplit(split.id, {
                                                                                method: value as PaymentMode,
                                                                                customerPaid: value === 'CASH' ? split.customerPaid || 0 : undefined
                                                                            });
                                                                        }}
                                                                    >
                                                                        <SelectTrigger className="h-7 text-xs bg-white w-32">
                                                                            <SelectValue />
                                                                        </SelectTrigger>
                                                                        <SelectContent>
                                                                            {Object.entries(paymentMethodsEnabled)
                                                                                .filter(([_, enabled]) => enabled === true)
                                                                                .map(([key]) => {
                                                                                    const config = getPaymentConfig(key);
                                                                                    return (
                                                                                        <SelectItem key={config.id} value={config.id}>
                                                                                            {config.icon} {config.label}
                                                                                        </SelectItem>
                                                                                    );
                                                                                })}
                                                                        </SelectContent>
                                                                    </Select>
                                                                    <div className="flex items-center gap-1">
                                                                        {index === paymentSplits.length - 1 && (
                                                                            <Button
                                                                                size="sm"
                                                                                variant="ghost"
                                                                                className="h-6 w-6 p-0 text-xs"
                                                                                onClick={() => autoFillRemaining(split.id)}
                                                                                title="Fill remaining amount"
                                                                            >
                                                                                ₹
                                                                            </Button>
                                                                        )}
                                                                        {paymentSplits.length > 1 && (
                                                                            <Button
                                                                                size="sm"
                                                                                variant="ghost"
                                                                                className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                                                                                onClick={() => removePaymentSplit(split.id)}
                                                                            >
                                                                                <X className="w-3 h-3" />
                                                                            </Button>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <div className="flex gap-2">
                                                                    <div className="flex-1">
                                                                        <Input
                                                                            type="number"
                                                                            value={split.amount || ''}
                                                                            onChange={(e) => {
                                                                                const value = parseFloat(e.target.value) || 0;
                                                                                updatePaymentSplit(split.id, { amount: value });
                                                                            }}
                                                                            placeholder="Amount"
                                                                            className="h-7 text-xs bg-white"
                                                                            min="0"
                                                                            max={partPaymentTotal}
                                                                            step="0.01"
                                                                        />
                                                                        {split.amount > partPaymentTotal && (
                                                                            <div className="text-[10px] text-red-600 mt-1 font-semibold">
                                                                                Amount cannot exceed bill total (₹{partPaymentTotal.toFixed(2)}).
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    {split.method === 'CASH' && (
                                                                        <div className="flex-1">
                                                                            <Input
                                                                                type="number"
                                                                                value={split.customerPaid || ''}
                                                                                onChange={(e) => {
                                                                                    const value = parseFloat(e.target.value) || 0;
                                                                                    updatePaymentSplit(split.id, { customerPaid: value });
                                                                                }}
                                                                                placeholder="Cash given"
                                                                                className="h-7 text-xs bg-white"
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
                                                            className="w-full h-8 text-xs border-dashed"
                                                            onClick={() => addPaymentSplit('CASH')}
                                                        >
                                                            <Plus className="w-3 h-3 mr-1" />
                                                            Add Payment Method
                                                        </Button>

                                                        {/* Payment Summary */}
                                                        <div className="bg-blue-50 border border-blue-200 rounded p-2 space-y-1">
                                                            {/* Show existing payments breakdown */}
                                                            {paymentSplits.length > 0 && (
                                                                <div className="mb-2 pb-2 border-b border-blue-200">
                                                                    <div className="text-[10px] font-semibold text-slate-600 mb-1">Payments Made:</div>
                                                                    {paymentSplits.map((split, idx) => {
                                                                        const config = getPaymentConfig(split.method.toLowerCase());
                                                                        return (
                                                                            <div key={split.id || idx} className="flex justify-between text-xs mb-0.5">
                                                                                <span className="text-slate-600">
                                                                                    {config.icon} {config.label}:
                                                                                </span>
                                                                                <span className="font-bold text-slate-700">₹{split.amount.toFixed(2)}</span>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}
                                                            <div className="flex justify-between text-xs">
                                                                <span className="text-slate-600">Total Paid:</span>
                                                                <span className="font-bold text-blue-700">₹{calculateTotalPaidFromSplits().toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between text-xs">
                                                                <span className="text-slate-600">Bill Total:</span>
                                                                <span className="font-bold text-slate-700">₹{calculateFinalTotal().toFixed(2)}</span>
                                                            </div>
                                                            {calculateRemainingAmount() > 0 && (
                                                                <div className="flex justify-between text-xs">
                                                                    <span className="text-orange-600">Remaining:</span>
                                                                    <span className="font-bold text-orange-700">₹{calculateRemainingAmount().toFixed(2)}</span>
                                                                </div>
                                                            )}
                                                            {calculateChange() > 0 && (
                                                                <div className="flex justify-between text-xs">
                                                                    <span className="text-green-600">Change:</span>
                                                                    <span className="font-bold text-green-700">₹{calculateChange().toFixed(2)}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                        {hasCashPartPaymentOverflow && (
                                                            <div className="bg-red-50 border border-red-200 rounded p-2">
                                                                <div className="text-xs font-semibold text-red-700">
                                                                    Warning: Payment amount cannot be greater than total order amount (₹{partPaymentTotal.toFixed(2)}).
                                                                </div>
                                                                {hasCombinedSplitOverflow && (
                                                                    <div className="text-[11px] text-red-700 mt-1">
                                                                        Total split amount (₹{totalSplitAmount.toFixed(2)}) exceeds bill total.
                                                                    </div>
                                                                )}
                                                                <div className="text-[11px] text-red-600 mt-1">
                                                                    Please correct amount to continue.
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {!isTakeawayOrDelivery && showPaymentSplit && (
                                                    <div className="mb-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 shadow-sm space-y-1.5">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
                                                                <CreditCard className="w-4 h-4 text-blue-600" />
                                                                Part Payment Active
                                                            </div>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-6 px-2.5 text-[11px]"
                                                                onClick={() => openPartPaymentPanel(false)}
                                                            >
                                                                Edit
                                                            </Button>
                                                        </div>

                                                        {paymentSplits.length > 0 && (
                                                            <div className="flex flex-wrap gap-1">
                                                                {paymentSplits.map((split) => {
                                                                    const config = getPaymentConfig(split.method.toLowerCase());
                                                                    return (
                                                                        <div key={split.id} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 border border-slate-200">
                                                                            <span className="text-[10px] font-medium text-slate-600">
                                                                                {config.icon} {config.label}
                                                                            </span>
                                                                            <span className="text-[10px] font-bold text-slate-800">Rs. {split.amount.toFixed(2)}</span>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}

                                                        <div className="flex flex-wrap gap-1.5">
                                                            <div className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-2 py-0.5">
                                                                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Paid</span>
                                                                <span className="text-[11px] font-black text-blue-700">Rs. {calculateTotalPaidFromSplits().toFixed(2)}</span>
                                                            </div>
                                                            <div className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-2 py-0.5">
                                                                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Remaining</span>
                                                                <span className={`text-[11px] font-black ${calculateRemainingAmount() > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                                                                    Rs. {calculateRemainingAmount().toFixed(2)}
                                                                </span>
                                                            </div>
                                                            {calculateChange() > 0 && (
                                                                <div className="inline-flex items-center gap-1.5 rounded-full bg-white border border-green-200 px-2 py-0.5">
                                                                    <span className="text-[10px] font-semibold uppercase tracking-wide text-green-600">Change</span>
                                                                    <span className="text-[11px] font-black text-green-700">Rs. {calculateChange().toFixed(2)}</span>
                                                                </div>
                                                            )}
                                                        </div>

                                                        {hasCashPartPaymentOverflow && (
                                                            <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[10px] font-semibold text-red-700">
                                                                Payment split total cannot exceed â‚¹{partPaymentTotal.toFixed(2)}.
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Row 3: Settlement - Inline (Compact) */}
                                                {!showPaymentSplit && (
                                                    <div className="flex items-center gap-2">
                                                        <Input
                                                            type="number"
                                                            value={customerPaidAmount || ''}
                                                            onChange={(e) => setCustomerPaidAmount(parseFloat(e.target.value) || 0)}
                                                            placeholder={calculateFinalTotal().toFixed(0)}
                                                            className="h-8 flex-1 text-sm font-semibold text-center bg-slate-50 border-2 border-slate-300"
                                                        />
                                                        {/* Regular Settle Button - Show if order exists and bill is generated */}
                                                        {existingOrderId && (hasBillBeenPrinted() || billPrinted) && (
                                                            <Button
                                                                className={`flex-1 h-8 font-bold text-sm border-2 ${isOrderPaid
                                                                    ? "bg-blue-600 hover:bg-blue-700 border-blue-700 text-white"
                                                                    : "bg-green-600 hover:bg-green-700 border-green-700 text-white"
                                                                    }`}
                                                                onClick={() => handleSettleBill(false)}
                                                                disabled={hasCashPartPaymentOverflow || settlingBill || (cart.length === 0 && !selectedSplitPerson)}
                                                            >
                                                                {settlingBill ? <Loader2 className="w-4 h-4 animate-spin" /> : (isOrderPaid ? 'Settle & Close' : 'Settle & Save')}
                                                            </Button>
                                                        )}
                                                        <div className="flex items-center gap-1.5">
                                                            <Checkbox
                                                                id="isPaid"
                                                                checked={customerPaidAmount >= calculateFinalTotal() || (selectedSplitPerson && (orderMetadata?.split_config as any[])?.find(p => p.customer_name === selectedSplitPerson)?.is_paid)}
                                                                onCheckedChange={(checked) => {
                                                                    if (checked) {
                                                                        setCustomerPaidAmount(calculateFinalTotal());
                                                                    } else {
                                                                        setCustomerPaidAmount(0);
                                                                    }
                                                                }}
                                                            />
                                                            <Label htmlFor="isPaid" className="text-xs font-medium text-slate-600 cursor-pointer whitespace-nowrap">Paid</Label>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Settlement Buttons for Part Payment */}
                                                {showPaymentSplit && (
                                                    <div className="flex gap-2">
                                                        {/* Quick Settle Button for Part Payment */}
                                                        {/* <Button
                                                    className={`flex-1 h-9 font-bold text-sm border-2 bg-blue-600 hover:bg-blue-700 border-blue-700 text-white ${cart.length === 0 || settlingBill || creatingOrder
                                                        ? "opacity-50 cursor-not-allowed"
                                                        : ""
                                                        }`}
                                                    onClick={() => {
                                                        if (paymentSplits.length === 0 || calculateTotalPaidFromSplits() === 0) {
                                                            toast({
                                                                title: "Error",
                                                                description: "Please add at least one payment method with amount",
                                                                variant: "destructive"
                                                            });
                                                            return;
                                                        }
                                                        handleQuickSettle();
                                                    }}
                                                    disabled={cart.length === 0 || settlingBill || creatingOrder}
                                                >
                                                    {(settlingBill || creatingOrder) ? (
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                    ) : (
                                                        <>
                                                            <Check className="w-3 h-3 mr-1" />
                                                            Quick Settle
                                                        </>
                                                    )}
                                                </Button> */}

                                                        {/* Regular Settle Button for Part Payment - Show if order exists AND bill is generated */}
                                                        {/* Show for unpaid orders OR for paid orders (to allow settling/closing) */}
                                                        {existingOrderId && (hasBillBeenPrinted() || billPrinted) && (
                                                            <Button
                                                                className={`flex-1 h-9 font-bold text-sm border-2 ${settlingBill
                                                                    ? "bg-slate-400 border-slate-500 text-white cursor-not-allowed"
                                                                    : isOrderPaid
                                                                        ? "bg-blue-600 hover:bg-blue-700 border-blue-700 text-white"
                                                                        : calculateTotalPaidFromSplits() >= calculateFinalTotal()
                                                                            ? "bg-green-600 hover:bg-green-700 border-green-700 text-white"
                                                                            : "bg-orange-600 hover:bg-orange-700 border-orange-700 text-white"
                                                                    }`}
                                                                onClick={() => {
                                                                    if (!isOrderPaid && (paymentSplits.length === 0 || calculateTotalPaidFromSplits() === 0)) {
                                                                        toast({
                                                                            title: "Error",
                                                                            description: "Please add at least one payment method with amount",
                                                                            variant: "destructive"
                                                                        });
                                                                        return;
                                                                    }
                                                                    handleSettleBill(false);
                                                                }}
                                                                disabled={hasCashPartPaymentOverflow || settlingBill || (cart.length === 0 && !selectedSplitPerson)}
                                                            >
                                                                {settlingBill ? (
                                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                                ) : isOrderPaid ? (
                                                                    'Settle & Close'
                                                                ) : (
                                                                    `Settle & Save ${calculateTotalPaidFromSplits() >= calculateFinalTotal() ? '✓' : `(₹${calculateRemainingAmount().toFixed(0)} remaining)`}`
                                                                )}
                                                            </Button>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Change Return Display */}
                                                {((!showPaymentSplit && paymentMode === 'CASH' && customerPaidAmount > calculateFinalTotal()) ||
                                                    (showPaymentSplit && calculateChange() > 0)) && (
                                                        <div className="bg-green-50 border border-green-100 rounded-lg p-2 flex justify-between items-center">
                                                            <span className="text-[10px] text-green-600 font-bold uppercase">Change Return</span>
                                                            <span className="text-sm font-black text-green-700">₹{calculateChange().toFixed(0)}</span>
                                                        </div>
                                                    )}
                                            </div>
                                        </>
                                    )}


                                    <div className={`${isTakeawayOrDelivery ? "grid grid-cols-1" : "grid grid-flow-col auto-cols-fr"} gap-2 pt-2 pb-2 border-t border-slate-200 flex-shrink-0 sticky bottom-0 z-10 bg-white`}>
                                        {isTakeawayOrDelivery ? (
                                            <Button
                                                variant="outline"
                                                className={`h-10 border-2 shadow-sm ${(!existingOrderId && cart.length === 0) || creatingOrder || printingBill || printingSplitBill
                                                    ? "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed"
                                                    : "border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100 hover:border-blue-400"
                                                    }`}
                                                onClick={handleSaveForTakeawayDelivery}
                                                disabled={hasCashPartPaymentOverflow || (!existingOrderId && cart.length === 0) || creatingOrder || printingBill || printingSplitBill}
                                            >
                                                {(creatingOrder || printingBill || printingSplitBill) ? (
                                                    <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                                                ) : (
                                                    <Save className="w-4 h-4 mr-1" />
                                                )}
                                                <span className="text-[10px] font-bold uppercase">Save</span>
                                            </Button>
                                        ) : (
                                            <>
                                                {isKOTEditingMode ? (
                                                    <>
                                                        {/* Back to Cart Button */}
                                                        <Button
                                                            variant="outline"
                                                            className="h-10 border-2 border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 shadow-sm"
                                                            onClick={() => {
                                                                setIsKOTEditingMode(false);
                                                                setKots([]);
                                                                setEditingKotItems({});
                                                            }}
                                                        >
                                                            <X className="w-4 h-4 mr-1" />
                                                            <span className="text-[10px] font-bold uppercase">Back</span>
                                                        </Button>

                                                        {/* Save KOT Button */}
                                                        <Button
                                                            variant="outline"
                                                            className="h-10 border-2 border-purple-300 bg-purple-50 text-purple-700 hover:bg-purple-100 shadow-sm"
                                                            disabled={hasCashPartPaymentOverflow || savingKOTs}
                                                            onClick={saveAllKOTEdits}
                                                        >
                                                            {savingKOTs ? (
                                                                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                                                            ) : (
                                                                <Save className="w-4 h-4 mr-1" />
                                                            )}
                                                            <span className="text-[10px] font-bold uppercase">Save KOT</span>
                                                        </Button>

                                                        {/* Save & Print Button */}
                                                        <Button
                                                            className="h-10 border-2 bg-purple-600 border-purple-700 hover:bg-purple-700 text-white shadow-md"
                                                            disabled={hasCashPartPaymentOverflow || savingKOTs}
                                                            onClick={saveAndPrintModifiedKOTs}
                                                        >
                                                            {savingKOTs ? (
                                                                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                                                            ) : (
                                                                <Printer className="w-4 h-4 mr-1" />
                                                            )}
                                                            <span className="text-[10px] font-black uppercase">Save & Print</span>
                                                        </Button>
                                                    </>
                                                ) : (
                                                    <>
                                                        {/* View KOT Button */}
                                                        <Button
                                                            variant="outline"
                                                            className={`order-5 h-10 border-2 shadow-sm ${!existingOrderId
                                                                ? "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed"
                                                                : "border-purple-300 bg-purple-50 text-purple-600 hover:bg-purple-100 hover:border-purple-400"
                                                                }`}
                                                            onClick={async () => {
                                                                setIsKOTEditingMode(true);
                                                                await loadKOTs();
                                                            }}
                                                            disabled={hasCashPartPaymentOverflow || !existingOrderId}
                                                        >
                                                            <Eye className="w-4 h-4 mr-1" />
                                                            <span className="text-[10px] font-bold uppercase">View KOT</span>
                                                        </Button>

                                                        {/* Normal Mode Buttons */}
                                                        {/* KOT Only (No Print) Button */}
                                                        <Button
                                                            variant="outline"
                                                            className={`order-3 h-10 border-2 shadow-sm ${cart.length === 0 || creatingOrder
                                                                ? "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed"
                                                                : "border-orange-300 bg-orange-50 text-orange-600 hover:bg-orange-100 hover:border-orange-400"
                                                                }`}
                                                            onClick={() => handleCreateKOT(false)}
                                                            disabled={hasCashPartPaymentOverflow || cart.length === 0 || creatingOrder}
                                                        >
                                                            {creatingOrder ? (
                                                                <Loader2 className="w-4 h-4 animate-spin" />
                                                            ) : (
                                                                <>
                                                                    <Receipt className="w-4 h-4 mr-1" />
                                                                    <span className="text-[10px] font-bold uppercase">KOT</span>
                                                                </>
                                                            )}
                                                        </Button>

                                                        {/* KOT & Print Button - Primary Action */}
                                                        <Button
                                                            className={`order-4 h-10 border-2 shadow-md ${cart.length === 0 || creatingOrder
                                                                ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                                                                : "bg-orange-500 border-orange-600 hover:bg-orange-600 hover:border-orange-700 text-white"
                                                                }`}
                                                            onClick={() => handleCreateKOT(true)}
                                                            disabled={hasCashPartPaymentOverflow || cart.length === 0 || creatingOrder}
                                                        >
                                                            {creatingOrder ? (
                                                                <Loader2 className="w-4 h-4 animate-spin" />
                                                            ) : (
                                                                <>
                                                                    <Printer className="w-4 h-4 mr-1" />
                                                                    <span className="text-[10px] font-black uppercase">KOT+Print</span>
                                                                </>
                                                            )}
                                                        </Button>
                                                    </>
                                                )}


                                                {/* Save & Print Button */}
                                                {/* Print Bill Button - Conditional based on split bill */}
                                                {orderMetadata?.is_split_bill ? (
                                                    // SPLIT BILL: Print selected person's bill
                                                    <Button
                                                        variant="outline"
                                                        className={`order-2 h-10 border-2 shadow-sm ${(!existingOrderId && cart.length === 0) || !selectedSplitPerson || printingSplitBill
                                                            ? "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed"
                                                            : "border-purple-300 bg-purple-50 text-purple-600 hover:bg-purple-100 hover:border-purple-400"
                                                            }`}
                                                        onClick={handlePrintSplitBill}
                                                        disabled={hasCashPartPaymentOverflow || (!existingOrderId && cart.length === 0) || !selectedSplitPerson || printingSplitBill} // fixed truncation
                                                    >
                                                        {printingSplitBill ? (
                                                            <Loader2 className="w-4 h-4 animate-spin" />
                                                        ) : (
                                                            <>
                                                                <Printer className="w-4 h-4 mr-1" />
                                                                <span className="text-[10px] font-bold uppercase">
                                                                    Save & Print Split Bill
                                                                </span>
                                                            </>
                                                        )}
                                                    </Button>
                                                ) : (
                                                    // REGULAR BILL: Existing print logic
                                                    <Button
                                                        variant="outline"
                                                        className={`order-2 h-10 border-2 shadow-sm ${(!existingOrderId && cart.length === 0) || printingBill
                                                            ? "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed"
                                                            : "border-green-300 bg-green-50 text-green-600 hover:bg-green-100 hover:border-green-400"
                                                            }`}
                                                        onClick={async () => {
                                                            if (!existingOrderId && cart.length === 0) return;

                                                            setPrintingBill(true);
                                                            try {
                                                                // Check if there are unsent items in the cart
                                                                const hasUnsentItems = cart.some(item => !item.isExisting || (item.sentQuantity || 0) < item.quantity);
                                                                let orderIdToPrint = existingOrderId;

                                                                if (hasUnsentItems) {
                                                                    console.log('🔄 Save & Print: Found unsent items, saving first...');
                                                                    const result = await handleCreateKOT(false, false); // Save without printing KOT and without navigation
                                                                    if (!result.success) {
                                                                        setPrintingBill(false);
                                                                        return;
                                                                    }
                                                                    orderIdToPrint = result.orderId || existingOrderId;
                                                                } else if (existingOrderId) {
                                                                    // No unsent items - always update discount fields (even if removed/null)
                                                                    console.log('🔄 Save & Print: Updating order with discount before printing...');
                                                                    const { updateOrderDiscount } = await import('@/services/posApi');
                                                                    await updateOrderDiscount(existingOrderId, {
                                                                        discount_amount: appliedDiscount ? calculateDiscount() : 0,
                                                                        discount_percentage: appliedDiscount?.percentage || 0,
                                                                        discount_reason: appliedDiscount?.reason || null,
                                                                        discount_code: appliedDiscount?.code || null
                                                                    });
                                                                }

                                                                // Then call print-bill-mobile API
                                                                // We need the ID, which might have just been created
                                                                if (!orderIdToPrint) {
                                                                    throw new Error("Order ID not found");
                                                                }

                                                                const response = await printBillMobile(orderIdToPrint);

                                                                if (response.success) {
                                                                    toast({
                                                                        title: "Bill Printed! ✅ ",
                                                                        description: `Bill ${getBillSequenceNumber(response.data?.bill?.bill_number || '')} generated and sent to printer`,
                                                                        duration: 3000
                                                                    });

                                                                    // Mark bill as printed to show Settle & Save button
                                                                    setBillPrinted(true);

                                                                    // Refresh the order data to show finalized bill state
                                                                    await loadFullOrderToCart(orderIdToPrint);

                                                                    // Redirect to tables view after a delay
                                                                    setTimeout(() => {
                                                                        navigate("/pos/tables/view");
                                                                    }, 1000);
                                                                } else {
                                                                    toast({
                                                                        title: "Error",
                                                                        description: response.error || "Failed to print bill",
                                                                        variant: "destructive"
                                                                    });
                                                                }
                                                            } catch (error: any) {
                                                                console.error('Print bill error:', error);
                                                                toast({
                                                                    title: "Error",
                                                                    description: error.message || "Failed to print bill",
                                                                    variant: "destructive"
                                                                });
                                                            } finally {
                                                                setPrintingBill(false);
                                                            }
                                                        }}
                                                        disabled={hasCashPartPaymentOverflow || (!existingOrderId && cart.length === 0) || printingBill}
                                                    >
                                                        {printingBill ? (
                                                            <Loader2 className="w-4 h-4 animate-spin" />
                                                        ) : (
                                                            <>
                                                                <Printer className="w-4 h-4 mr-1" />
                                                                <span className="text-[10px] font-bold uppercase">
                                                                    {hasBillBeenPrinted() ? "Print Bill" : "Save & Print"}
                                                                </span>
                                                            </>
                                                        )}
                                                    </Button>
                                                )}

                                                {/* Save Button - Used for save/KOT and payment-method updates */}
                                                <Button
                                                    variant="outline"
                                                    className={`order-1 h-10 border-2 shadow-sm ${shouldDisableSaveButton()
                                                        ? "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed"
                                                        : "border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100 hover:border-blue-400"
                                                        }`}
                                                    onClick={async () => {
                                                        try {
                                                            const isSplitBill = hasSavedBillsForSplitOrder();
                                                            const hasUnsentItems = cart.some(item => {
                                                                const sentQty = item.sentQuantity || 0;
                                                                return !item.isExisting || item.quantity > sentQty;
                                                            });
                                                            const selectedSplitConfig = (
                                                                isSplitBill &&
                                                                selectedSplitPerson &&
                                                                (orderMetadata?.split_config as any[])?.find((p: any) => p.customer_name === selectedSplitPerson)
                                                            );
                                                            const hasBill = !!(orderMetadata?.pos_bills && orderMetadata.pos_bills.length > 0);
                                                            const canUpdatePaymentMethodOnSave = !!existingOrderId && (
                                                                (!isSplitBill && hasBill) ||
                                                                (!!selectedSplitConfig)
                                                            );

                                                            if (isSplitBill && !selectedSplitPerson) {
                                                                toast({
                                                                    title: "Select Person",
                                                                    description: "Please select a split person first.",
                                                                    variant: "destructive"
                                                                });
                                                                return;
                                                            }

                                                            if (hasUnsentItems) {
                                                                console.log("💾 Save clicked with unsent items - triggering handleCreateKOT (no print)");
                                                                await handleCreateKOT(false);
                                                                if (canUpdatePaymentMethodOnSave) {
                                                                    await handleUpdatePaymentMethodForPaidOrder();
                                                                }
                                                                return;
                                                            }

                                                            if (isSplitBill) {
                                                                if (!selectedSplitPerson) {
                                                                    toast({
                                                                        title: "Select Person",
                                                                        description: "Please select a split person first.",
                                                                        variant: "destructive"
                                                                    });
                                                                    return;
                                                                }

                                                                const splitProfileSaved = await saveSplitPersonProfileIfDirty();
                                                                if (!splitProfileSaved) {
                                                                    return;
                                                                }
                                                            }

                                                            // Persist discount for existing orders even when no new KOT is created.
                                                            // This prevents early payment-method branches from skipping discount save.
                                                            if (existingOrderId) {
                                                                try {
                                                                    const { updateOrderDiscount } = await import('@/services/posApi');
                                                                    const discountRes = await updateOrderDiscount(existingOrderId, {
                                                                        discount_amount: appliedDiscount ? calculateDiscount() : 0,
                                                                        discount_percentage: appliedDiscount?.percentage || 0,
                                                                        discount_reason: appliedDiscount?.reason || null,
                                                                        discount_code: appliedDiscount?.code || null
                                                                    }) as any;

                                                                    if (!discountRes?.success) {
                                                                        toast({
                                                                            title: "Discount Save Failed",
                                                                            description: discountRes?.error || "Could not save discount changes.",
                                                                            variant: "destructive"
                                                                        });
                                                                        return;
                                                                    }
                                                                } catch (error: any) {
                                                                    toast({
                                                                        title: "Discount Save Failed",
                                                                        description: error?.message || "Could not save discount changes.",
                                                                        variant: "destructive"
                                                                    });
                                                                    return;
                                                                }
                                                            }

                                                            if (canUpdatePaymentMethodOnSave) {
                                                                // Save customer data and order details first
                                                                await handleCreateKOT(false);
                                                                await handleUpdatePaymentMethodForPaidOrder();
                                                                return;
                                                            }

                                                            // Check if payment data is entered (for pre-bill payment)
                                                            // Allow saving if:
                                                            // 1. Amount is entered (customerPaidAmount > 0)
                                                            // 2. OR payment method is different from default (user selected a specific method)
                                                            // 3. OR Part Payment is enabled with splits (even with 0 amounts - to save payment methods)
                                                            const hasPaymentData = showPaymentSplit
                                                                ? paymentSplits.length > 0  // Allow saving part payment splits even with 0 amounts
                                                                : customerPaidAmount > 0 || paymentMode !== 'CASH';

                                                            console.log('💾 [SAVE DEBUG] hasPaymentData:', hasPaymentData,
                                                                '| showPaymentSplit:', showPaymentSplit,
                                                                '| customerPaidAmount:', customerPaidAmount,
                                                                '| paymentMode:', paymentMode,
                                                                '| existingOrderId:', existingOrderId,
                                                                '| hasBill:', hasBill,
                                                                '| hasSavedBillsForSplitOrder():', hasSavedBillsForSplitOrder());

                                                            // PRE-BILL PAYMENT: Record/Update payment before bill generation
                                                            // This works for both new payments AND updating existing pre-bill payments (e.g., changing payment method)
                                                            // Also saves discount if applied
                                                            if (hasPaymentData && existingOrderId && !hasBill && !hasSavedBillsForSplitOrder()) {
                                                                try {
                                                                    // 1. First, save discount to order if applied
                                                                    if (appliedDiscount) {
                                                                        console.log('💰 Saving discount with pre-bill payment:', appliedDiscount);
                                                                        const { updateOrderDiscount } = await import('@/services/posApi');
                                                                        await updateOrderDiscount(existingOrderId, {
                                                                            discount_amount: calculateDiscount(),
                                                                            discount_percentage: appliedDiscount.percentage || 0,
                                                                            discount_reason: appliedDiscount.reason || undefined,
                                                                            discount_code: appliedDiscount.code || undefined
                                                                        });
                                                                    }

                                                                    // 2. Then save payment data
                                                                    let paymentData: any;
                                                                    if (showPaymentSplit && paymentSplits.length > 0) {
                                                                        // Part payment mode - send payment splits
                                                                        // Filter out existing payments (they will be replaced) and only send current state
                                                                        paymentData = {
                                                                            payments: paymentSplits.map(split => ({
                                                                                method: split.method,
                                                                                amount: split.amount,
                                                                                customer_paid: split.customerPaid || split.amount
                                                                            }))
                                                                        };
                                                                    } else {
                                                                        // Single payment mode
                                                                        paymentData = {
                                                                            paid_amount: customerPaidAmount,
                                                                            payment_mode: paymentMode
                                                                        };
                                                                    }

                                                                    console.log('💳 [SAVE-PAYMENT] Sending payment data:', {
                                                                        orderId: existingOrderId,
                                                                        paymentData,
                                                                        showPaymentSplit,
                                                                        customerPaidAmount,
                                                                        paymentMode
                                                                    });

                                                                    const res = await recordPreBillPayment(existingOrderId, paymentData) as any;
                                                                    console.log('💳 [SAVE-PAYMENT] Response:', res);
                                                                    if (res.success) {
                                                                        const paidAmount = showPaymentSplit ? calculateTotalPaidFromSplits() : customerPaidAmount;
                                                                        const discountInfo = appliedDiscount ? ` + Discount ₹${calculateDiscount().toFixed(2)}` : '';
                                                                        toast({
                                                                            title: "Saved! 💰",
                                                                            description: `₹${paidAmount.toFixed(2)} (${showPaymentSplit ? 'Part Payment' : paymentMode})${discountInfo} saved.`,
                                                                            duration: 4000
                                                                        });
                                                                        // Reload order to show updated payment status
                                                                        await loadFullOrderToCart(existingOrderId);
                                                                    } else {
                                                                        toast({
                                                                            title: "Error",
                                                                            description: res.error || "Failed to save payment",
                                                                            variant: "destructive"
                                                                        });
                                                                    }
                                                                } catch (err) {
                                                                    console.error('Error saving pre-bill payment:', err);
                                                                    toast({ title: "Error", description: "Failed to process request", variant: "destructive" });
                                                                }
                                                                return;
                                                            }

                                                            if (hasSavedBillsForSplitOrder()) {
                                                                if (selectedSplitPerson) {
                                                                    await handleUpdatePaymentMethodForPaidOrder();
                                                                } else {
                                                                    toast({
                                                                        title: "Select Person",
                                                                        description: "Please select a split person first.",
                                                                        variant: "destructive"
                                                                    });
                                                                }
                                                            } else {
                                                                // Save order updates (customer details, etc.) even with no new items
                                                                console.log("💾 Save clicked - triggering handleCreateKOT for potential updates");
                                                                await handleCreateKOT(false); // Don't print KOT if just saving details

                                                                toast({
                                                                    title: "Saved",
                                                                    description: "Order details updated.",
                                                                });
                                                            }
                                                        } finally {
                                                            navigate("/pos/tables/view");
                                                        }
                                                    }}
                                                    disabled={hasCashPartPaymentOverflow || shouldDisableSaveButton() || updatingPaymentMethod}
                                                >
                                                    {updatingPaymentMethod ? (
                                                        <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                                                    ) : (
                                                        <Save className="w-4 h-4 mr-1" />
                                                    )}
                                                    <span className="text-[10px] font-bold uppercase">Save</span>
                                                </Button>

                                                {/* Mark as Paid Button - Show only when payment is entered (for orders WITH bills) */}
                                                {!isOrderPaid && (
                                                    <>
                                                        {/* Show for split bill persons */}
                                                        {hasSavedBillsForSplitOrder() && selectedSplitPerson && !(orderMetadata?.split_config as any[])?.find(p => p.customer_name === selectedSplitPerson)?.is_paid && (
                                                            <Button
                                                                variant="outline"
                                                                className="order-6 h-10 border-2 shadow-sm border-green-400 bg-green-50 text-green-600 hover:bg-green-100 hover:border-green-500"
                                                                onClick={async () => {
                                                                    try {
                                                                        const res = await markSplitPersonAsPaid(existingOrderId!, {
                                                                            split_person_name: selectedSplitPerson,
                                                                            paid_amount: customerPaidAmount || calculateFinalTotal(),
                                                                            payment_mode: paymentMode
                                                                        }) as any;
                                                                        if (res.success) {
                                                                            toast({
                                                                                title: "Payment Recorded",
                                                                                description: `${selectedSplitPerson} marked as PAID.`,
                                                                                duration: 3000
                                                                            });
                                                                            await loadFullOrderToCart(existingOrderId!);

                                                                            // If this was the last person or they just want to go back
                                                                            setTimeout(() => {
                                                                                navigate("/pos/tables/view");
                                                                            }, 1000);
                                                                        } else {
                                                                            toast({
                                                                                title: "Error",
                                                                                description: res.error || "Failed to mark as paid",
                                                                                variant: "destructive"
                                                                            });
                                                                        }
                                                                    } catch (err) {
                                                                        toast({ title: "Error", description: "Failed to process request", variant: "destructive" });
                                                                    }
                                                                }}
                                                                disabled={hasCashPartPaymentOverflow}
                                                            >
                                                                <Check className="w-4 h-4 mr-1" />
                                                                <span className="text-[10px] font-bold uppercase">Mark as Paid</span>
                                                            </Button>
                                                        )}

                                                        {/* Show for regular orders WITH bills when payment is entered */}
                                                        {!hasSavedBillsForSplitOrder() && existingOrderId && orderMetadata?.pos_bills && orderMetadata.pos_bills.length > 0 && (
                                                            (showPaymentSplit ? paymentSplits.length > 0 && calculateTotalPaidFromSplits() > 0 : customerPaidAmount > 0) && (
                                                                <Button
                                                                    variant="outline"
                                                                    className={
                                                                        (() => {
                                                                            const isFullyPaidNow = showPaymentSplit
                                                                                ? calculateTotalPaidFromSplits() >= calculateFinalTotal()
                                                                                : customerPaidAmount >= calculateFinalTotal();
                                                                            return isFullyPaidNow
                                                                                ? "order-6 h-10 border-2 shadow-sm border-green-400 bg-green-50 text-green-600 hover:bg-green-100 hover:border-green-500"
                                                                                : "order-6 h-10 border-2 shadow-sm border-yellow-400 bg-yellow-50 text-yellow-600 hover:bg-yellow-100 hover:border-yellow-500";
                                                                        })()
                                                                    }
                                                                    onClick={async () => {
                                                                        if (!existingOrderId) return;

                                                                        const total = calculateFinalTotal();
                                                                        const isFullyPaid = showPaymentSplit
                                                                            ? calculateTotalPaidFromSplits() >= total
                                                                            : customerPaidAmount >= total;

                                                                        const isPartial = !isFullyPaid;

                                                                        // Show full-screen loader immediately for smooth transition
                                                                        if (!isPartial) setMarkingAsPaid(true);

                                                                        toast({
                                                                            title: "Processing Payment...",
                                                                            description: isPartial ? "Recording partial payment" : "Marking order as paid"
                                                                        });
                                                                        try {
                                                                            let paymentData: any;
                                                                            if (showPaymentSplit && paymentSplits.length > 0) {
                                                                                paymentData = {
                                                                                    payments: paymentSplits.map(split => ({
                                                                                        method: split.method,
                                                                                        amount: split.amount,
                                                                                        customer_paid: split.customerPaid || split.amount
                                                                                    })),
                                                                                    append_payment: false
                                                                                };
                                                                            } else {
                                                                                paymentData = {
                                                                                    paid_amount: customerPaidAmount,
                                                                                    payment_mode: paymentMode
                                                                                };
                                                                            }

                                                                            const res = await markOrderAsPaid(existingOrderId, paymentData) as any;
                                                                            if (res.success) {
                                                                                if (isPartial) {
                                                                                    toast({
                                                                                        title: "Partial Payment Recorded",
                                                                                        description: `₹${showPaymentSplit ? calculateTotalPaidFromSplits().toFixed(2) : customerPaidAmount.toFixed(2)} paid. ₹${(total - (showPaymentSplit ? calculateTotalPaidFromSplits() : customerPaidAmount)).toFixed(2)} remaining.`,
                                                                                        duration: 4000
                                                                                    });
                                                                                    setIsOrderPaid(false);
                                                                                    await loadFullOrderToCart(existingOrderId);
                                                                                } else {
                                                                                    toast({
                                                                                        title: "Payment Recorded ✅ ",
                                                                                        description: "Order marked as PAID.",
                                                                                        duration: 3000
                                                                                    });
                                                                                    setIsOrderPaid(true);
                                                                                    // Pre-populate cache so TablesView renders the correct state immediately
                                                                                    if (restaurant?.id && tableId) {
                                                                                        updateTableInCache(restaurant.id, tableId, {
                                                                                            status: 'AVAILABLE',
                                                                                            current_order_id: null,
                                                                                            occupied_at: null,
                                                                                            current_covers: 0,
                                                                                            current_order: null
                                                                                        });
                                                                                    }
                                                                                    // Navigate immediately — no need to reload order data since we're leaving
                                                                                    navigate("/pos/tables/view");
                                                                                }
                                                                            } else {
                                                                                setMarkingAsPaid(false);
                                                                                toast({
                                                                                    title: "Error",
                                                                                    description: res.error || "Failed to mark as paid",
                                                                                    variant: "destructive"
                                                                                });
                                                                            }
                                                                        } catch (err) {
                                                                            setMarkingAsPaid(false);
                                                                            toast({ title: "Error", description: "Failed to process request", variant: "destructive" });
                                                                        }
                                                                    }}
                                                                    disabled={hasCashPartPaymentOverflow}
                                                                >
                                                                    <Check className="w-4 h-4 mr-1" />
                                                                    <span className="text-[10px] font-bold uppercase">
                                                                        {(showPaymentSplit ? calculateTotalPaidFromSplits() >= calculateFinalTotal() : customerPaidAmount >= calculateFinalTotal())
                                                                            ? "Mark Paid"
                                                                            : "Mark Partial Paid"}
                                                                    </span>
                                                                </Button>
                                                            )
                                                        )}
                                                    </>
                                                )}

                                                {/* Mark as Unpaid Button - Show if regular order is PAID or current split person is PAID */}
                                                {(() => {
                                                    const isSplitBill = hasSavedBillsForSplitOrder();
                                                    const currentPersonPaid = isSplitBill && selectedSplitPerson && (orderMetadata?.split_config as any[])?.find((p: any) => p.customer_name === selectedSplitPerson)?.is_paid;
                                                    const regularOrderPaid = !isSplitBill && isOrderPaid;

                                                    const shouldShow = (regularOrderPaid || currentPersonPaid) && existingOrderId;

                                                    if (shouldShow) {
                                                        console.log('🔍 Mark as Unpaid button showing:', {
                                                            isSplitBill,
                                                            currentPersonPaid,
                                                            regularOrderPaid,
                                                            selectedPerson: selectedSplitPerson
                                                        });
                                                    }
                                                    return shouldShow;
                                                })() && (
                                                        <Button
                                                            variant="outline"
                                                            className="h-10 border-2 shadow-sm border-red-300 bg-red-50 text-red-600 hover:bg-red-100 hover:border-red-400"
                                                            onClick={async () => {
                                                                const isSplitBill = hasSavedBillsForSplitOrder();

                                                                // Find bill ID for split person if applicable
                                                                let targetBillId: string | undefined;
                                                                if (isSplitBill && selectedSplitPerson) {
                                                                    const bill = orderMetadata?.pos_bills?.find((b: any) => b.customer_name === selectedSplitPerson);
                                                                    targetBillId = bill?.id;
                                                                    if (!targetBillId) {
                                                                        toast({ title: "Error", description: "Bill ID not found for this person", variant: "destructive" });
                                                                        return;
                                                                    }
                                                                }

                                                                const confirmMsg = isSplitBill
                                                                    ? `Are you sure you want to mark ${selectedSplitPerson}'s bill as UNPAID?`
                                                                    : "Are you sure you want to mark this order as UNPAID? This will revert payment records.";

                                                                if (confirm(confirmMsg)) {
                                                                    try {
                                                                        const res = await markOrderAsUnpaid(existingOrderId!, targetBillId) as any;
                                                                        if (res.success) {
                                                                            toast({
                                                                                title: isSplitBill ? "Person Reverted" : "Order Reverted",
                                                                                description: isSplitBill
                                                                                    ? `${selectedSplitPerson}'s bill is now UNPAID.`
                                                                                    : "Order is now in UNPAID status. Table is re-occupied.",
                                                                            });
                                                                            if (!isSplitBill) {
                                                                                setIsOrderPaid(false);
                                                                                setCustomerPaidAmount(0);
                                                                            }
                                                                            // Refresh order to reflect billing status
                                                                            await loadFullOrderToCart(existingOrderId!);

                                                                            // Redirect to tables view after marking as unpaid
                                                                            setTimeout(() => {
                                                                                navigate('/pos/tables/view');
                                                                            }, 1000);
                                                                        } else {
                                                                            toast({
                                                                                title: "Error",
                                                                                description: res.error || "Failed to revert status",
                                                                                variant: "destructive"
                                                                            });
                                                                        }
                                                                    } catch (err) {
                                                                        toast({ title: "Error", description: "Failed to process request", variant: "destructive" });
                                                                    }
                                                                }
                                                            }}
                                                            disabled={hasCashPartPaymentOverflow}
                                                        >
                                                            <RefreshCw className="w-4 h-4 mr-1" />
                                                            <span className="text-[10px] font-bold uppercase">Mark Unpaid</span>
                                                        </Button>
                                                    )}

                                            </>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        </div>
                    </div>
                </div >

                {/* Item Selection Modal (Variant & Addon Selection) */}
                {
                    selectedItem && (

                        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                            <Card className="w-full max-w-lg bg-white shadow-2xl rounded-xl overflow-hidden">
                                {/* Modal Header */}
                                <div className="bg-gradient-to-r from-red-500 to-red-600 text-white p-4">
                                    <div className="flex items-start justify-between">
                                        <div className="flex-1 min-w-0">
                                            <h3 className="font-bold text-lg">{selectedItem.name}</h3>
                                            {selectedItem.description && (
                                                <p className="text-white/80 text-sm mt-1 line-clamp-2">{selectedItem.description}</p>
                                            )}
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="text-white hover:bg-white/20 -mr-2 -mt-1"
                                            onClick={closeItemModal}
                                        >
                                            <X className="w-5 h-5" />
                                        </Button>
                                    </div>
                                    <div className="flex items-center gap-2 mt-2">
                                        <div className={`w-3 h-3 rounded-full ${selectedItem.food_type === 'VEG' ? "bg-green-400" :
                                            selectedItem.food_type === 'VEGAN' ? "bg-emerald-400" :
                                                selectedItem.food_type === 'EGG' ? "bg-yellow-400" :
                                                    "bg-red-300"
                                            }`} />
                                        <span className="text-sm text-white/90">
                                            {selectedItem.food_type === 'VEG' ? 'Vegetarian' :
                                                selectedItem.food_type === 'VEGAN' ? 'Vegan' :
                                                    selectedItem.food_type === 'EGG' ? 'Contains Egg' : 'Non-Vegetarian'}
                                        </span>
                                    </div>
                                </div>

                                <div className="p-4 max-h-[60vh] overflow-y-auto">
                                    {loadingItemDetails ? (
                                        <div className="flex justify-center py-8">
                                            <Loader2 className="w-8 h-8 text-red-500 animate-spin" />
                                        </div>
                                    ) : (
                                        <div className="space-y-5">
                                            {/* Variant Selection */}
                                            {itemVariants.length > 0 && (
                                                <div>
                                                    <Label className="text-sm font-semibold text-slate-700 flex items-center gap-2 mb-3">
                                                        <span>Choose Size / Variant</span>
                                                        <span className="text-red-500">*</span>
                                                    </Label>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        {itemVariants.map((variant) => (
                                                            <button
                                                                key={variant.id}
                                                                type="button"
                                                                onClick={() => setSelectedVariant(variant)}
                                                                className={`p-3 rounded-lg border-2 text-left transition-all ${selectedVariant?.id === variant.id
                                                                    ? 'border-red-500 bg-red-50'
                                                                    : 'border-slate-200 hover:border-red-300 hover:bg-slate-50'
                                                                    }`}
                                                            >
                                                                <div className="flex justify-between items-start">
                                                                    <div>
                                                                        <div className="font-medium text-slate-800">{variant.name}</div>
                                                                        <div className="text-xs text-slate-500 capitalize">{variant.variant_type.toLowerCase()}</div>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="font-bold text-red-600">₹{variant.price}</span>
                                                                        {selectedVariant?.id === variant.id && (
                                                                            <Check className="w-4 h-4 text-red-500" />
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {/* Addon Selection - Only show addons linked to this specific item */}
                                            {selectedItem && getItemLinkedAddons(selectedItem).length > 0 && (
                                                <div>
                                                    <Label className="text-sm font-semibold text-slate-700 mb-3 block">
                                                        Add Extra (Optional)
                                                    </Label>
                                                    <div className="space-y-2">
                                                        {getItemLinkedAddons(selectedItem).map((addon) => {
                                                            const selected = selectedAddons.find(a => a.addon.id === addon.id);
                                                            return (
                                                                <div
                                                                    key={addon.id}
                                                                    className={`flex items-center justify-between p-3 rounded-lg border-2 transition-all ${selected
                                                                        ? 'border-purple-500 bg-purple-50'
                                                                        : 'border-slate-200 hover:border-purple-300'
                                                                        }`}
                                                                >
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleAddon(addon)}
                                                                        className="flex-1 text-left flex items-center gap-3"
                                                                    >
                                                                        <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${selected
                                                                            ? 'border-purple-500 bg-purple-500'
                                                                            : 'border-slate-300'
                                                                            }`}>
                                                                            {selected && <Check className="w-3 h-3 text-white" />}
                                                                        </div>
                                                                        <div>
                                                                            <div className="font-medium text-slate-800">{addon.name}</div>
                                                                            {addon.description && (
                                                                                <div className="text-xs text-slate-500">{addon.description}</div>
                                                                            )}
                                                                        </div>
                                                                    </button>
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="font-semibold text-purple-600">+₹{addon.price}</span>
                                                                        {selected && (
                                                                            <div className="flex items-center bg-purple-100 rounded-md">
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => updateAddonQuantity(addon.id, (selected?.quantity || 1) - 1)}
                                                                                    className="w-6 h-6 flex items-center justify-center text-purple-600 hover:bg-purple-200 rounded-l-md"
                                                                                >
                                                                                    <Minus className="w-3 h-3" />
                                                                                </button>
                                                                                <span className="w-6 text-center text-xs font-semibold text-purple-700">
                                                                                    {selected.quantity}
                                                                                </span>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => updateAddonQuantity(addon.id, (selected?.quantity || 1) + 1)}
                                                                                    className="w-6 h-6 flex items-center justify-center text-purple-600 hover:bg-purple-200 rounded-r-md"
                                                                                >
                                                                                    <Plus className="w-3 h-3" />
                                                                                </button>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}

                                            {/* No variants/addons message */}
                                            {itemVariants.length === 0 && selectedItem && getItemLinkedAddons(selectedItem).length === 0 && (
                                                <div className="text-center py-4 text-slate-500">
                                                    <p>Base Price: <span className="font-bold text-red-600">₹{selectedItem.base_price}</span></p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Modal Footer */}
                                <div className="border-t bg-slate-50 p-4">
                                    {/* Special Instructions Input */}
                                    <div className="mb-3">
                                        <div className="flex items-center gap-2 mb-1">
                                            <FileText className="w-3 h-3 text-orange-500" />
                                            <Label className="text-xs font-medium text-slate-600">Special Instructions (Optional)</Label>
                                        </div>
                                        <Input
                                            placeholder="e.g., No onion, Extra spicy, Less salt..."
                                            value={itemNotes}
                                            onChange={(e) => setItemNotes(e.target.value)}
                                            className="h-8 text-xs bg-white border-orange-200 focus:border-orange-400"
                                        />
                                        {masterNotes.length > 0 && (
                                            <div className="flex flex-wrap gap-1 mt-2">
                                                {masterNotes.map(note => (
                                                    <Badge
                                                        key={note.id}
                                                        variant="outline"
                                                        className="cursor-pointer hover:bg-orange-100 text-[10px] px-2 py-0.5 border-orange-200 text-orange-700 bg-white"
                                                        onClick={() => {
                                                            const current = itemNotes || '';
                                                            const parts = current.split(',').map(s => s.trim());
                                                            if (!parts.includes(note.content)) {
                                                                const newContent = current ? `${current}, ${note.content}` : note.content;
                                                                setItemNotes(newContent);
                                                            }
                                                        }}
                                                    >
                                                        + {note.content}
                                                    </Badge>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between mb-3">
                                        {/* Quantity Selector */}
                                        <div className="flex items-center gap-2">
                                            <Label className="text-sm text-slate-600 ">Qty:</Label>
                                            <div className="flex items-center bg-white border border-slate-200 rounded-lg">
                                                <button
                                                    type="button"
                                                    onClick={() => setItemQuantity(Math.max(1, itemQuantity - 1))}
                                                    className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-l-lg"
                                                >
                                                    <Minus className="w-4 h-4" />
                                                </button>
                                                <span className="w-10 text-center font-semibold">{itemQuantity}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setItemQuantity(itemQuantity + 1)}
                                                    className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-r-lg"
                                                >
                                                    <Plus className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Total Price */}
                                        <div className="text-right">
                                            <div className="text-xs text-slate-500">Total</div>
                                            <div className="text-xl font-bold text-slate-900">
                                                ₹{(
                                                    ((selectedVariant?.price || selectedItem.base_price) +
                                                        selectedAddons.reduce((sum, a) => sum + a.addon.price * a.quantity, 0)) *
                                                    itemQuantity
                                                ).toFixed(2)}
                                            </div>
                                        </div>
                                    </div>

                                    <Button
                                        className="w-full h-12 bg-red-600 hover:bg-red-700 text-white font-bold text-lg"
                                        onClick={addToCart}
                                        disabled={(itemVariants.length > 0 && !selectedVariant) || isSplitCartLocked()}
                                    >
                                        <Plus className="w-5 h-5 mr-2" />
                                        Add to Cart
                                    </Button>
                                </div>
                            </Card>
                        </div>
                    )
                }

                {/* View KOT Modal */}
                <ViewKOTModal
                    isOpen={showViewKOTModal}
                    onClose={() => {
                        setShowViewKOTModal(false);
                        setViewKOTModalTitle(undefined);
                    }}
                    orderId={existingOrderId || ""}
                    title={viewKOTModalTitle}
                    allOrderItems={allOrderItems}
                    onEditKOT={() => {
                        toast({
                            title: "Edit KOT",
                            description: "Editing KOT does not change cart. Use new cart for fresh KOT.",
                        });
                    }}
                    onSaveEdit={async () => {
                        // ✅ Reload cart to reflect KOT changes
                        if (existingOrderId) {
                            await loadFullOrderToCart(existingOrderId);

                            // ✅ Check if order has active items, redirect if not
                            await checkAndRedirectIfNoActiveItems();
                        }
                        setShowViewKOTModal(false);
                    }}
                    menuItems={allMenuItems}
                    onReprintKOT={async (kotId) => {
                        try {
                            const { apiRequest } = await import('@/services/api');
                            const response = await apiRequest(`/kots/${kotId}/reprint`, {
                                method: 'POST'
                            });
                            if ((response as any).success) {
                                toast({
                                    title: "KOT Reprint Sent",
                                    description: "Reprint command sent to kitchen printer.",
                                });
                            } else {
                                toast({
                                    title: "Reprint Failed",
                                    description: (response as any).error || "Could not send reprint command.",
                                    variant: "destructive"
                                });
                            }
                        } catch (err) {
                            toast({
                                title: "Reprint Failed",
                                description: "Could not send reprint command.",
                                variant: "destructive"
                            });
                        }
                    }}
                />
                <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                            <AlertDialogDescription>
                                Do you want to cancel this item? This will be applied when you save the order or print a KOT.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel onClick={() => setPendingCancelItem(null)}>No, Keep it</AlertDialogCancel>
                            <AlertDialogAction onClick={executeCancelOrReduce} className="bg-red-600 hover:bg-red-700">
                                Yes, Cancel
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>

                <Dialog open={showOpenItemModal} onOpenChange={setShowOpenItemModal}>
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
                            <Button variant="outline" onClick={() => {
                                setShowOpenItemModal(false);
                                setCurrentOpenItem(null);
                                setOpenItemName('');
                                setOpenItemPrice('');
                            }}>
                                Cancel
                            </Button>
                            <Button
                                onClick={addOpenItemToCart}
                                disabled={!openItemName.trim() || !openItemPrice}
                                className="bg-green-500 hover:bg-green-600"
                            >
                                <Plus className="w-4 h-4 mr-2" />
                                Add to Order
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Notes Dialog Popup */}
                <Dialog open={notesDialogOpen} onOpenChange={setNotesDialogOpen}>
                    <DialogContent className="sm:max-w-[500px]">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <FileText className="w-5 h-5 text-orange-500" />
                                Special Instructions
                            </DialogTitle>
                            <DialogDescription>
                                {currentCartItemForNotes && (
                                    <span className="text-slate-600">
                                        Add notes for: <span className="font-semibold">{currentCartItemForNotes.item.name}</span>
                                    </span>
                                )}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4 py-4">
                            {/* Custom Notes Input */}
                            <div>
                                <Label className="text-sm font-medium text-slate-700 mb-2 block">
                                    Custom Notes
                                </Label>
                                <Textarea
                                    placeholder="Type custom instructions (e.g., No onion, Extra spicy, Less salt...)"
                                    value={tempNotes}
                                    onChange={(e) => setTempNotes(e.target.value)}
                                    className="min-h-[80px] text-sm bg-white border-orange-200 focus:border-orange-400 focus:ring-orange-400"
                                />
                            </div>

                            {/* Master Notes List */}
                            {masterNotes.length > 0 && (
                                <div>
                                    <Label className="text-sm font-medium text-slate-700 mb-3 block">
                                        Quick Add Notes
                                    </Label>
                                    <div className="max-h-[200px] overflow-y-auto border border-slate-200 rounded-lg p-2 bg-slate-50">
                                        <div className="grid grid-cols-1 gap-2">
                                            {masterNotes.map(note => {
                                                const noteContent = note.content || note.name || '';
                                                const isSelected = tempNotes.includes(noteContent);
                                                return (
                                                    <button
                                                        key={note.id}
                                                        type="button"
                                                        onClick={() => {
                                                            const current = tempNotes || '';
                                                            const parts = current.split(',').map(s => s.trim()).filter(s => s);

                                                            if (isSelected) {
                                                                // Remove note if already selected
                                                                const newParts = parts.filter(p => p !== noteContent);
                                                                setTempNotes(newParts.join(', '));
                                                            } else {
                                                                // Add note if not selected
                                                                const newParts = [...parts, noteContent];
                                                                setTempNotes(newParts.join(', '));
                                                            }
                                                        }}
                                                        className={`text-left p-3 rounded-lg border-2 transition-all ${isSelected
                                                            ? 'bg-orange-100 border-orange-400 text-orange-900'
                                                            : 'bg-white border-slate-200 hover:border-orange-300 hover:bg-orange-50 text-slate-700'
                                                            }`}
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${isSelected
                                                                ? 'border-orange-500 bg-orange-500'
                                                                : 'border-slate-300'
                                                                }`}>
                                                                {isSelected && <Check className="w-3 h-3 text-white" />}
                                                            </div>
                                                            <span className="text-sm font-medium">{noteContent}</span>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Current Notes Preview */}
                            {tempNotes && (
                                <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg">
                                    <div className="flex items-start gap-2">
                                        <FileText className="w-4 h-4 text-orange-600 mt-0.5 flex-shrink-0" />
                                        <div>
                                            <div className="text-xs font-medium text-orange-800 mb-1">Preview:</div>
                                            <div className="text-sm text-orange-900 italic">"{tempNotes}"</div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        <DialogFooter className="gap-2">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setNotesDialogOpen(false);
                                    setTempNotes('');
                                    setCurrentCartItemForNotes(null);
                                }}
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={() => {
                                    if (currentCartItemForNotes) {
                                        updateCartItemNotes(currentCartItemForNotes.id, tempNotes);
                                    }
                                    setNotesDialogOpen(false);
                                    setTempNotes('');
                                    setCurrentCartItemForNotes(null);
                                }}
                                className="bg-orange-500 hover:bg-orange-600"
                            >
                                <Check className="w-4 h-4 mr-2" />
                                Save Notes
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Price Change Dialog (click price → popup) */}
                <Dialog open={priceChangeDialogOpen} onOpenChange={setPriceChangeDialogOpen}>
                    <DialogContent className="sm:max-w-[420px]">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <IndianRupee className="w-5 h-5 text-green-600" />
                                Change Item Price
                            </DialogTitle>
                            <DialogDescription>
                                {currentCartItemForPriceChange && (
                                    <span className="text-slate-600">
                                        Override price for: <span className="font-semibold">{currentCartItemForPriceChange.item.name}</span>
                                    </span>
                                )}
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label htmlFor="priceOverride">New unit price (₹) *</Label>
                                <Input
                                    id="priceOverride"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="0.00"
                                    value={tempPriceOverride}
                                    onChange={(e) => setTempPriceOverride(e.target.value)}
                                    className="bg-white"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="priceChangeReason">Reason for change *</Label>
                                <Textarea
                                    id="priceChangeReason"
                                    placeholder="e.g. Staff discount, Promotion, Complimentary..."
                                    value={tempPriceChangeReason}
                                    onChange={(e) => setTempPriceChangeReason(e.target.value)}
                                    className="min-h-[72px] text-sm bg-white resize-none"
                                />
                            </div>
                            {currentCartItemForPriceChange?.priceOverride != null && (
                                <p className="text-xs text-slate-500">
                                    Current override: ₹{currentCartItemForPriceChange.priceOverride} — {currentCartItemForPriceChange.priceChangeReason || 'No reason'}
                                </p>
                            )}
                        </div>
                        <DialogFooter className="gap-2">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setPriceChangeDialogOpen(false);
                                    setCurrentCartItemForPriceChange(null);
                                    setTempPriceOverride('');
                                    setTempPriceChangeReason('');
                                }}
                            >
                                Cancel
                            </Button>
                            {currentCartItemForPriceChange?.priceOverride != null && (
                                <Button
                                    variant="outline"
                                    className="text-amber-700 border-amber-300 hover:bg-amber-50"
                                    onClick={() => applyPriceChange(true)}
                                >
                                    Clear override
                                </Button>
                            )}
                            <Button
                                className="bg-green-600 hover:bg-green-700"
                                onClick={() => applyPriceChange(false)}
                                disabled={!tempPriceOverride.trim() || !tempPriceChangeReason.trim()}
                            >
                                <Check className="w-4 h-4 mr-2" />
                                Apply
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {isPartPaymentPanelOpen && (
                    <div className="fixed inset-0 z-[120]">
                        <button
                            type="button"
                            aria-label="Close part payment panel"
                            className="absolute inset-0 bg-black/50"
                            onClick={() => closePartPaymentPanel('discard')}
                        />

                        <div
                            ref={partPaymentPanelRef}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="part-payment-panel-title"
                            tabIndex={-1}
                            className="absolute right-0 top-0 h-full w-[90%] md:w-[60%] xl:w-[46%] bg-white shadow-2xl flex flex-col transform transition-transform duration-300 ease-in-out translate-x-0"
                        >
                            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
                                <div>
                                    <div className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                                        <CreditCard className="w-4 h-4 text-blue-600" />
                                        <span id="part-payment-panel-title">Part Payment</span>
                                    </div>
                                    <p className="mt-1 text-xs text-slate-600">
                                        Total amount to pay: Rs. {partPaymentTotal.toFixed(2)}
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-full"
                                    onClick={() => closePartPaymentPanel('discard')}
                                    aria-label="Close part payment panel"
                                >
                                    <X className="w-4 h-4" />
                                </Button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
                                {paymentSplits.map((split, index) => (
                                    <Card key={split.id} className="rounded-lg border border-slate-200 shadow-md bg-white">
                                        <CardContent className="p-3 space-y-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="space-y-1 flex-1">
                                                    <Label className="text-xs font-medium text-slate-700">Payment Method</Label>
                                                    <Select
                                                        value={split.method}
                                                        onValueChange={(value) => {
                                                            updatePaymentSplit(split.id, {
                                                                method: value as PaymentMode,
                                                                customerPaid: value === 'CASH' ? split.customerPaid || 0 : undefined
                                                            });
                                                        }}
                                                    >
                                                        <SelectTrigger className="h-9 bg-white text-sm">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {getPaymentMethodsList().map((config) => (
                                                                <SelectItem key={config.id} value={config.id}>
                                                                    {config.icon} {config.label}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div className="flex items-center gap-2 pt-5">
                                                    {index === paymentSplits.length - 1 && (
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            className="h-9 px-2.5 text-xs"
                                                            onClick={() => autoFillRemaining(split.id)}
                                                        >
                                                            Fill
                                                        </Button>
                                                    )}
                                                    {paymentSplits.length > 1 && (
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-9 w-9 text-red-500 hover:text-red-700 hover:bg-red-50"
                                                            onClick={() => removePaymentSplit(split.id)}
                                                            aria-label="Remove payment split"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>

                                            <div className={`grid gap-3 ${split.method === 'CASH' ? 'md:grid-cols-2' : 'grid-cols-1'}`}>
                                                <div className="space-y-1">
                                                    <Label className="text-xs font-medium text-slate-700">Amount</Label>
                                                    <Input
                                                        ref={index === 0 ? firstPartPaymentAmountInputRef : undefined}
                                                        type="number"
                                                        inputMode="decimal"
                                                        value={split.amount || ''}
                                                        onChange={(e) => {
                                                            const value = parseFloat(e.target.value) || 0;
                                                            updatePaymentSplit(split.id, { amount: value });
                                                        }}
                                                        placeholder="0.00"
                                                        className="h-10 text-base font-bold bg-white"
                                                        min="0"
                                                        max={partPaymentTotal}
                                                        step="0.01"
                                                        aria-label={`Amount for payment split ${index + 1}`}
                                                    />
                                                    {split.amount > partPaymentTotal && (
                                                        <p className="text-xs font-medium text-red-600">
                                                            Amount cannot exceed bill total of Rs. {partPaymentTotal.toFixed(2)}.
                                                        </p>
                                                    )}
                                                </div>

                                                {split.method === 'CASH' && (
                                                    <div className="space-y-1">
                                                        <Label className="text-xs font-medium text-slate-700">Customer Paid</Label>
                                                        <Input
                                                            type="number"
                                                            inputMode="decimal"
                                                            value={split.customerPaid || ''}
                                                            onChange={(e) => {
                                                                const value = parseFloat(e.target.value) || 0;
                                                                updatePaymentSplit(split.id, { customerPaid: value });
                                                            }}
                                                            placeholder="0.00"
                                                            className="h-10 text-base font-bold bg-white"
                                                            min="0"
                                                            step="0.01"
                                                            aria-label={`Customer paid amount for cash split ${index + 1}`}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}

                                <Button
                                    type="button"
                                    variant="outline"
                                    className="w-full h-10 border-dashed border-slate-300 bg-white text-sm"
                                    onClick={() => addPaymentSplit('CASH')}
                                >
                                    <Plus className="w-4 h-4 mr-2" />
                                    Add Payment Method
                                </Button>
                            </div>

                            <div className="sticky bottom-0 border-t border-slate-200 bg-white p-4 space-y-3">
                                <div className="grid grid-cols-2 gap-2">
                                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                                        <div className="text-xs font-medium text-slate-500">Bill Total</div>
                                        <div className="text-xl font-bold text-slate-900">Rs. {partPaymentTotal.toFixed(2)}</div>
                                    </div>
                                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                                        <div className="text-xs font-medium text-slate-500">Total Paid</div>
                                        <div className="text-xl font-bold text-blue-700">Rs. {totalSplitAmount.toFixed(2)}</div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <div className={`rounded-lg border p-2.5 ${calculateRemainingAmount() > 0 ? 'border-orange-200 bg-orange-50' : 'border-green-200 bg-green-50'}`}>
                                        <div className={`text-xs font-medium ${calculateRemainingAmount() > 0 ? 'text-orange-600' : 'text-green-600'}`}>Remaining</div>
                                        <div className={`text-lg font-bold ${calculateRemainingAmount() > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                                            Rs. {calculateRemainingAmount().toFixed(2)}
                                        </div>
                                    </div>
                                    <div className={`rounded-lg border p-2.5 ${calculateChange() > 0 ? 'border-green-200 bg-green-50' : 'border-slate-200 bg-slate-50'}`}>
                                        <div className={`text-xs font-medium ${calculateChange() > 0 ? 'text-green-600' : 'text-slate-500'}`}>Change Return</div>
                                        <div className={`text-lg font-bold ${calculateChange() > 0 ? 'text-green-700' : 'text-slate-700'}`}>
                                            Rs. {calculateChange().toFixed(2)}
                                        </div>
                                    </div>
                                </div>

                                {hasCashPartPaymentOverflow && (
                                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                                        Total split amount (Rs. {totalSplitAmount.toFixed(2)}) exceeds bill total. Correct it before continuing.
                                    </div>
                                )}

                                {!hasCashPartPaymentOverflow && calculateRemainingAmount() > 0 && (
                                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                                        Remaining amount is Rs. {calculateRemainingAmount().toFixed(2)}. This will be treated as partial payment until settled.
                                    </div>
                                )}

                                <div className="flex gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="flex-1 h-10 text-sm"
                                        onClick={() => closePartPaymentPanel('discard')}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="button"
                                        className="flex-1 h-10 text-sm bg-blue-600 hover:bg-blue-700"
                                        onClick={() => closePartPaymentPanel('save')}
                                        disabled={hasCashPartPaymentOverflow || paymentSplits.length === 0}
                                    >
                                        Save & Continue
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Split Bill Sheet */}
                <Sheet open={showSplitBillSheet} onOpenChange={setShowSplitBillSheet}>
                    <SheetContent side="right" className="w-[400px] sm:w-[540px] flex flex-col h-full bg-slate-50">
                        <SheetHeader className="pb-4 border-b">
                            <SheetTitle className="flex items-center gap-2 text-xl font-bold">
                                <Scissors className="w-5 h-5 text-orange-500" />
                                Split Bill
                            </SheetTitle>
                            <SheetDescription>
                                Divide order #{getBillSequenceNumber(billNumber)} into multiple bills.
                            </SheetDescription>
                        </SheetHeader>

                        <div className="flex-1 overflow-y-auto py-6 space-y-6 px-1">
                            {/* Quick Actions */}
                            <div className="space-y-3 px-1">
                                <Label className="text-xs font-bold uppercase text-slate-500">Quick Split</Label>
                                <div className="grid grid-cols-4 gap-2">
                                    {[2, 3, 4, 5].map(n => (
                                        <Button
                                            key={n}
                                            variant="outline"
                                            className="flex flex-col h-16 border-2 hover:border-orange-500 hover:bg-orange-50"
                                            onClick={() => setSplitPersons(generateEqualSplits(n, calculateFinalTotal()))}
                                        >
                                            <span className="text-lg font-bold">{n}</span>
                                            <span className="text-[10px] uppercase">People</span>
                                        </Button>
                                    ))}
                                </div>
                            </div>
                            {/* Split List */}
                            <div className="space-y-4 px-1">
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs font-bold uppercase text-slate-500">Custom Splits</Label>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-8 text-orange-600 hover:text-orange-700 hover:bg-orange-50"
                                        onClick={() => {
                                            const total = calculateFinalTotal();
                                            const newSplit: SplitPerson = {
                                                id: `split_${Date.now()}`,
                                                name: `Person ${splitPersons.length + 1}`,
                                                percentage: 0,
                                                amount: 0
                                            };
                                            setSplitPersons([...splitPersons, newSplit]);
                                        }}
                                    >
                                        <Plus className="w-4 h-4 mr-1" />
                                        Add Person
                                    </Button>
                                </div>

                                <div className="space-y-3">
                                    {splitPersons.map((person, idx) => (
                                        <Card key={person.id} className="border-2 shadow-sm">
                                            <CardContent className="p-3 space-y-3">
                                                <div className="flex items-center gap-3">
                                                    <div className="bg-slate-100 w-8 h-8 rounded-full flex items-center justify-center font-bold text-slate-600 flex-shrink-0">
                                                        {idx + 1}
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
                                                        onClick={() => setSplitPersons(splitPersons.filter(p => p.id !== person.id))}
                                                        disabled={splitPersons.length <= 1}
                                                    >
                                                        <X className="w-4 h-4" />
                                                    </Button>
                                                </div>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="space-y-1">
                                                        <Label className="text-[10px] uppercase text-slate-400">Percentage %</Label>
                                                        <div className="relative">
                                                            <Input
                                                                type="number"
                                                                className="h-10 text-lg font-bold pr-8"
                                                                value={person.percentage || ''}
                                                                onChange={(e) => updateSplitPerson(person.id, { percentage: parseFloat(e.target.value) || 0 })}
                                                                step="0.01"
                                                            />
                                                            <span className="absolute right-3 top-2.5 text-slate-400 font-bold">%</span>
                                                        </div>
                                                    </div>
                                                    <div className="space-y-1">
                                                        <Label className="text-[10px] uppercase text-slate-400">Amount ₹</Label>
                                                        <div className="relative">
                                                            <Input
                                                                type="number"
                                                                className="h-10 text-lg font-bold pl-7"
                                                                value={person.amount || ''}
                                                                onChange={(e) => updateSplitPerson(person.id, { amount: parseFloat(e.target.value) || 0 })}
                                                                step="0.01"
                                                            />
                                                            <span className="absolute left-3 top-2.5 text-slate-400 font-bold">₹</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <SheetFooter className="p-4 bg-white border-t space-y-4 sm:space-y-0 sm:flex-col mt-auto">
                            <div className="w-full space-y-2 mb-4">
                                <div className="flex justify-between items-center px-1">
                                    <span className="text-sm font-semibold text-slate-600">Total Allocated</span>
                                    <span className={`text-lg font-black ${Math.abs(splitPersons.reduce((s, p) => s + p.percentage, 0) - 100) < 0.05
                                        ? "text-green-600"
                                        : "text-red-600"
                                        }`}>
                                        {splitPersons.reduce((s, p) => s + p.percentage, 0).toFixed(2)}%
                                    </span>
                                </div>
                                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full transition-all ${Math.abs(splitPersons.reduce((s, p) => s + p.percentage, 0) - 100) < 0.05
                                            ? "bg-green-500"
                                            : "bg-red-500"
                                            }`}
                                        style={{ width: `${Math.min(100, splitPersons.reduce((s, p) => s + p.percentage, 0))}%` }}
                                    />
                                </div>
                                {Math.abs(splitPersons.reduce((s, p) => s + p.percentage, 0) - 100) > 0.05 && (
                                    <p className="text-[10px] text-red-500 text-center font-bold italic">
                                        The total percentage must equal 100.00%
                                    </p>
                                )}
                            </div>

                            <div className="flex gap-3 w-full">
                                <Button
                                    variant="outline"
                                    className="flex-1 h-12 font-bold"
                                    onClick={() => setShowSplitBillSheet(false)}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    className="flex-1 h-12 bg-orange-600 hover:bg-orange-700 text-white font-bold text-lg shadow-lg"
                                    disabled={splittingBill || Math.abs(splitPersons.reduce((s, p) => s + p.percentage, 0) - 100) > 0.05}
                                    onClick={handleSplitBill}
                                >
                                    {splittingBill ? <Loader2 className="w-5 h-5 animate-spin" /> : "Confirm Split"}
                                </Button>
                            </div>
                        </SheetFooter>
                    </SheetContent>
                </Sheet>

                {/* Discount Sidebar */}
                <DiscountSidebar
                    open={showDiscountSidebar}
                    onClose={() => setShowDiscountSidebar(false)}
                    restaurantId={restaurant?.id || ''}
                    orderId={existingOrderId || undefined}
                    orderTotal={calculateFinalTotal()}
                    orderSubtotal={calculateSubtotal()}
                    orderType={orderType}
                    settings={discountSettings}
                    couponUnlocked={couponUnlocked}
                    customUnlocked={customDiscountUnlocked}
                    onCouponUnlock={() => setCouponUnlocked(true)}
                    onCustomUnlock={() => setCustomDiscountUnlocked(true)}
                    onDiscountApplied={(discount) => {
                        setAppliedDiscount(discount);
                        toast({
                            title: "Discount Applied",
                            description: `₹${discount.amount.toFixed(2)} discount applied`,
                        });
                    }}
                    appliedDiscount={appliedDiscount}
                    onRemoveDiscount={() => {
                        setAppliedDiscount(null);
                        toast({
                            title: "Discount Removed",
                            description: "Discount has been removed from the order",
                        });
                    }}
                />

                {/* Item Quick View Sidebar */}
                <Sheet open={isQuickViewOpen} onOpenChange={setIsQuickViewOpen}>
                    <SheetContent side="right" className="w-[350px] sm:w-[400px] flex flex-col h-full bg-white p-0 overflow-hidden border-l border-slate-200">
                        <SheetHeader className="p-4 bg-slate-900 shrink-0">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="bg-red-500 p-1.5 rounded-md">
                                        <Eye className="w-4 h-4 text-white" />
                                    </div>
                                    <SheetTitle className="text-lg font-bold text-white tracking-tight">
                                        Item Summary
                                    </SheetTitle>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setIsQuickViewOpen(false)}
                                    className="rounded-full hover:bg-slate-800 h-8 w-8 text-slate-400"
                                >
                                    <X className="w-4 h-4" />
                                </Button>
                            </div>
                        </SheetHeader>

                        <div className="flex-1 overflow-y-auto bg-slate-50/50">
                            {cart.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center space-y-3">
                                    <ShoppingCart className="w-12 h-12 opacity-10" />
                                    <p className="text-sm font-medium">Cart is empty</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-200">
                                    {cart.map((ci) => (
                                        <div key={ci.id} className="p-1 bg-white hover:bg-slate-50 transition-colors">
                                            <div className="flex justify-between items-center gap-4">
                                                <div className="flex-1 min-w-0">
                                                    <div className="font-bold text-slate-800 text-sm truncate">
                                                        {ci.item.name}
                                                        {ci.variant && <span className="text-slate-500 font-normal ml-1 text-xs">({ci.variant.name})</span>}
                                                    </div>
                                                    {ci.addons && ci.addons.length > 0 && (
                                                        <div className="flex flex-wrap gap-1 mt-1">
                                                            {ci.addons.map((addon: any, idx: number) => (
                                                                <span key={idx} className="text-[9px] bg-slate-50 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                                                                    + {addon.addon_name || addon.addon?.name || addon.name || 'Addon'} {addon.quantity > 1 ? `x${addon.quantity}` : ''}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="shrink-0">
                                                    <Badge variant="secondary" className="bg-slate-100 text-slate-700 border-slate-200 px-3 py-1 font-black text-sm rounded-lg min-w-[40px] justify-center">
                                                        {ci.quantity}
                                                    </Badge>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="p-4 bg-white border-t border-slate-100 shrink-0">
                            <Button
                                className="w-full h-11 bg-slate-900 hover:bg-black text-white font-bold rounded-lg shadow-sm flex items-center justify-center gap-2"
                                onClick={() => setIsQuickViewOpen(false)}
                            >
                                Close Summary
                                <ChevronDown className="w-4 h-4 opacity-50" />
                            </Button>
                        </div>
                    </SheetContent>
                </Sheet>

                {/* Full-screen loading overlay for mark-as-paid transition */}
                {/* {markingAsPaid && (
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center z-[100] transition-opacity">
                        <div className="bg-white rounded-2xl p-8 shadow-2xl flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-200">
                            <Loader2 className="w-10 h-10 text-green-500 animate-spin" />
                            <div className="text-center">
                                <p className="text-lg font-bold text-slate-800">Processing Payment</p>
                                <p className="text-sm text-slate-500 mt-1">Marking order as paid...</p>
                            </div>
                        </div>
                    </div>
                )} */}
            </>
        </>
    );
};

export default POSTerminal;
