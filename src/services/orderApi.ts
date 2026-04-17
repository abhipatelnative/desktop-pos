// Frontend/src/services/orderApi.ts
import { apiRequest } from './api';
import { supabase } from '@/integrations/supabase/client';
import { API_BASE_URL, getAuthToken } from './api';

// Order response types
export interface OrderItem {
    id: string;
    item_id: string;
    item_name: string;
    variant_name?: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    total_amount: number;
    notes?: string;
    is_cancelled?: boolean;
    cancelled_quantity?: number;
    cancel_reason?: string;
}

export interface KOT {
    id: string;
    restaurant_id: string;
    order_id: string;
    department_id: string | null;
    kot_number: string;
    token_number?: number;
    table_number?: string;
    section_name?: string;
    order_type?: string;
    customer_name?: string;
    covers?: number;
    items: any; // JSONB array
    total_items: number;
    status: 'PENDING' | 'PRINTED' | 'ACKNOWLEDGED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
    ticket_type?: 'NEW' | 'CANCEL' | 'REPEAT' | 'MODIFY' | 'MOVE';
    printed_at?: string;
    acknowledged_at?: string;
    started_at?: string;
    ready_at?: string;
    served_at?: string;
    expected_ready_at?: string;
    created_at: string;
    updated_at?: string;
    notes?: string; // KOT-level comments/notes
    old_table_number?: string; // For MOVE KOTs
    old_kot_numbers?: string[]; // For MOVE KOTs
    move_type?: 'complete' | 'kot' | 'items'; // For MOVE KOTs
    kitchen_departments?: { name: string };
    pos_orders?: {
        order_number: string;
        table_id?: string;
        restaurant_tables?: { table_number: string };
    };
}

export interface Order {
    id: string;
    order_number: string;
    restaurant_id: string;
    table_id?: string;
    order_type: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
    status: 'PENDING' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';
    customer_name?: string;
    customer_phone?: string;
    customer_email?: string;
    customer_gst?: string;
    customer_address?: string;
    captain_name?: string;
    subtotal: number;
    tax_amount: number;
    service_charge: number;
    round_off?: number;
    tax_breakdown?: Array<{
        id: string;
        title: string;
        tax_type: 'FORWARD' | 'BACKWARD';
        type: 'PERCENTAGE' | 'FIXED';
        rate: number;
        amount: number;
    }>;
    discount_amount: number;
    discount_percentage?: number;
    discount_reason?: string;
    discount_code?: string;
    total_amount: number;
    notes?: string;
    created_at: string;
    updated_at?: string;
    completed_at?: string;
    birthday?: string;
    anniversary?: string;
    locality?: string;
    number_of_person?: number;
    is_split_bill?: boolean;
    split_config?: Array<{
        customer_name: string;
        percentage: number;
        is_paid?: boolean;
        is_settled?: boolean;
        bill_id?: string;
        details?: {
            customer_phone?: string | null;
            customer_email?: string | null;
            customer_address?: string | null;
            customer_gst?: string | null;
            is_gst_bill?: boolean | null;
            number_of_person?: number | null;
            captain_id?: string | null;
            notes?: string | null;
        };
    }>;
    imported_part_payment?: boolean; // Flag for orders imported with part payment
    edit_history?: OrderEditHistoryEntry[]; // Order edit history
    pos_order_items?: OrderItem[];
    restaurant_tables?: { table_number: string };
    kot_tickets?: KOT[];
    pos_bills?: PosBill[];
}

export interface OrderEditHistoryEntry {
    id: string;
    timestamp: string;
    action_type:
    | 'ORDER_CREATED'
    | 'ITEM_CANCELLED'
    | 'QUANTITY_REDUCED'
    | 'QUANTITY_INCREASED'
    | 'PAYMENT_METHOD_CHANGED'
    | 'TABLE_MOVED'
    | 'DISCOUNT_CHANGED'
    | 'CUSTOMER_INFO_UPDATED'
    | 'ORDER_CANCELLED'
    | 'BILL_GENERATED';
    performed_by?: string;
    performer_name?: string;
    details: {
        item_name?: string;
        variant_name?: string;
        old_quantity?: number;
        new_quantity?: number;
        cancelled_quantity?: number;
        cancel_reason?: string;
        old_value?: any;
        new_value?: any;
        old_table_number?: string;
        new_table_number?: string;
        payment_method?: string;
        old_payment_method?: string;
        amount?: number;
        description?: string;
        bill_number?: string;
        total_amount?: number;
    };
}

export interface GetOrdersParams {
    status?: string | string[];
    table_id?: string;
    order_type?: string | string[];    // 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'All'
    date?: string;
    start_date?: string;
    end_date?: string;
    page?: number;
    limit?: number;
    search?: string;           // Server-side search across order_number, customer, bills, items
    imported_part_payment?: boolean;
    sort_by?: 'created_at' | 'bill_number' | 'bill_date';
    sort_order?: 'asc' | 'desc';
    view_type?: 'orders' | 'bills';
    // Advanced filters (all handled server-side)
    order_number?: string;     // Filter by order number substring
    bill_number?: string;      // Filter by bill number substring (matches pos_bills.bill_number)
    customer_name?: string;    // Filter by customer name substring (matches pos_bills)
    customer_phone?: string;   // Filter by customer phone substring (matches pos_bills)
    customer_gstin?: string;   // Filter by customer GSTIN (matches pos_bills)
    table_number?: string;     // Filter by table number
    assigned_to?: string;     // Filter by assigned staff (name match)
    payment_type?: string | string[];     // Filter by payment method (CASH, UPI, CARD, etc.)
    bill_status?: string | string[];      // Filter by payment_status (PAID, PENDING, PARTIAL) or bill_status (GENERATED, CANCELLED)
    total_amount?: number;     // Filter by bill total_amount
    total_amount_op?: '=' | '>' | '<' | '>=' | '<='; // Comparison operator for total_amount
    is_gst_bill?: boolean | 'All'; // Filter by GST bill flag
    modified_only?: boolean;      // Filter for modified orders only
}

export interface PaginationInfo {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface GetOrdersResponse {
    success: boolean;
    data?: Order[];
    pagination?: PaginationInfo;
    error?: string;
    has_part_payment_orders?: boolean;
    part_payment_count?: number;
}

export interface CreateOrderRequest {
    order_id?: string; // For updating existing order
    table_id?: string;
    order_type: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
    customer_name?: string;
    customer_phone?: string;
    customer_email?: string;
    customer_address?: string;
    customer_gst?: string;
    is_gst_bill?: boolean;
    birthday?: string;
    anniversary?: string;
    locality?: string;
    number_of_person?: number;
    captain_id?: string;
    created_by?: string;
    confirmed_by?: string;
    subtotal: number;
    tax_amount: number;
    service_charge: number;
    tax_breakdown?: Array<{
        id: string;
        title: string;
        tax_type: 'FORWARD' | 'BACKWARD';
        type: 'PERCENTAGE' | 'FIXED';
        rate: number;
        amount: number;
    }>;
    discount_amount: number;
    discount_percentage?: number;
    discount_reason?: string;
    discount_code?: string;
    round_off?: number; // Rounding adjustment amount
    total_amount: number;
    notes?: string;
    kot_comment?: string; // KOT-specific comment/notes
    generate_kot: boolean;
    print_kot?: boolean;  // Optional: control whether to print KOT (default: true)
    custom_date?: string; // For old bill entry - ISO datetime string
    status?: string;
    cancel_reason?: string;
    items: OrderItemRequest[];
}

export interface PosPayment {
    id: string;
    bill_id: string;
    payment_method: string;
    amount: number;
    customer_paid?: number;
    return_to_customer?: number;
    reference_number?: string;
    status: string;
    created_at: string;
}

export interface PosBill {
    id: string;
    bill_number: string;
    invoice_number?: string;
    customer_name?: string;
    customer_phone?: string;
    customer_email?: string;
    customer_address?: string;
    customer_gstin?: string;
    is_gst_bill?: boolean;
    covers?: number;
    subtotal?: number;
    tax_amount?: number;
    discount_amount?: number;
    service_charge?: number;
    round_off?: number;
    total_amount: number;
    paid_amount?: number;
    due_amount?: number;
    payment_status: string;
    bill_status: string;
    created_at: string;
    /** @deprecated use pos_payments or is_part_payment instead */
    payment_mode?: string;
    is_part_payment?: boolean;
    billed_by?: string;
    cashier_name?: string;
    pos_payments?: PosPayment[]; // Array of payments for part payment support
}

export interface OrderItemRequest {
    order_item_id?: string;
    item_id: string;
    variant_id?: string;
    department_id?: string; // Made optional for flexibility
    item_name: string;
    variant_name?: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
    addons?: any[];
    notes?: string;
    is_open_item?: boolean; // Flag for open items with custom name/price
    price_change_reason?: string;
    original_unit_price?: number;
}

export const createOrder = async (
    restaurantId: string,
    orderData: CreateOrderRequest,
    userId?: string,
    source?: 'POS_TERMINAL' | 'ORDER_EDIT'
) => {
    try {
        const headers: Record<string, string> = {};
        if (userId) {
            headers['X-User-Id'] = userId;
        }
        return await apiRequest(`/orders/restaurants/${restaurantId}/orders`, {
            method: 'POST',
            body: JSON.stringify({
                ...orderData,
                source: source || 'POS_TERMINAL' // Default to POS_TERMINAL
            }),
            headers
        });
    } catch (error: any) {
        console.error('Create order error:', error);
        return { success: false, error: error.message };
    }
};

export const editOrder = async (orderId: string, orderData: any) => {
    try {
        return await apiRequest(`/orders/orders/${orderId}/edit`, {
            method: 'PUT',
            body: JSON.stringify(orderData)
        });
    } catch (error: any) {
        console.error('Edit order error:', error);
        return { success: false, error: error.message };
    }
};

export interface UpdateSplitBillProfileRequest {
    split_person_name: string;
    customer_name?: string;
    customer_phone?: string;
    customer_email?: string;
    customer_address?: string;
    customer_gst?: string;
    is_gst_bill?: boolean;
}

export const updateSplitBillProfile = async (orderId: string, profileData: UpdateSplitBillProfileRequest) => {
    try {
        return await apiRequest(`/orders/orders/${orderId}/items`, {
            method: 'POST',
            body: JSON.stringify(profileData)
        });
    } catch (error: any) {
        console.error('Update split bill profile error:', error);
        return { success: false, error: error.message };
    }
};

export const confirmOrder = async (orderId: string) => {
    try {
        return await apiRequest(`/orders/orders/${orderId}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status: 'CONFIRMED' })
        });
    } catch (error: any) {
        console.error('Confirm order error:', error);
        return { success: false, error: error.message };
    }
};

export interface PaymentSplitRequest {
    method: string;
    amount: number;
    customer_paid?: number; // For cash payments - amount given by customer
}

export interface SettleBillRequest {
    subtotal?: number;
    tax_amount?: number;
    service_charge?: number;
    tax_breakdown?: any[];
    discount_amount?: number;
    discount_percentage?: number;
    discount_reason?: string;
    discount_code?: string;
    round_off?: number;
    total_amount?: number;
    paid_amount?: number; // Amount recorded as paid (usually bill total or partial)
    payment_mode: string;
    payment_amount: number; // This seems redundant with paid_amount, keeping for compatibility
    customer_paid?: number; // Cash given (prev. tendered_amount)
    payments?: PaymentSplitRequest[]; // Array of payment splits for multiple payment methods
    tip_amount?: number;
    notes?: string;
    customer_name?: string;
    customer_phone?: string;
    customer_email?: string;
    customer_gst?: string;
    is_gst_bill?: boolean;
    table_number?: string;
    reference_number?: string;
    custom_date?: string; // For old bill entry - ISO datetime string
    custom_bill_number?: string; // For old bill entry
    confirmed_by?: string; // User ID who confirmed/settled the bill
    split_person_name?: string; // For settling a specific person in a split bill
    print_bill?: boolean; // Control auto bill printing on settlement
}

/**
 * Move order from one table to another
 */
export const moveTable = async (
    orderId: string,
    newTableId: string,
    options?: {
        moveType?: 'complete' | 'kot' | 'items';
        kotIds?: string[];
        itemIds?: string[];
        itemQuantities?: Record<string, number>;
    }
): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const response = await apiRequest<{ success: boolean; data?: any; error?: string }>(`/orders/orders/${orderId}/move-table`, {
            method: 'POST',
            body: JSON.stringify({
                newTableId,
                moveType: options?.moveType || 'complete',
                kotIds: options?.kotIds || [],
                itemIds: options?.itemIds || [],
                itemQuantities: options?.itemQuantities || {}
            }),
        });
        return response;
    } catch (error: any) {
        console.error('Move table error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Print bill mobile - Generates bill and prints it
 */
export const printSplitBill = async (
    orderId: string,
    splitPersonName: string,
    billId?: string,
    userId?: string
): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const headers: Record<string, string> = {};
        if (userId) {
            headers['X-User-Id'] = userId;
        }
        const response = await apiRequest<{ success: boolean; data?: any; error?: string }>(`/orders/${orderId}/print-split-bill`, {
            method: 'POST',
            body: JSON.stringify({
                split_person_name: splitPersonName,
                bill_id: billId
            }),
            headers
        });
        return response;
    } catch (error: any) {
        console.error('Print split bill error:', error);
        return { success: false, error: error.message };
    }
};

export const printBillMobile = async (
    orderId: string,
    userId?: string
): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const headers: Record<string, string> = {};
        if (userId) {
            headers['X-User-Id'] = userId;
        }
        const response = await apiRequest<{ success: boolean; data?: any; error?: string }>(`/orders/${orderId}/print-bill-mobile`, {
            method: 'POST',
            headers
        });
        return response;
    } catch (error: any) {
        console.error('Print bill mobile error:', error);
        return { success: false, error: error.message };
    }
};

export const settleBill = async (orderId: string, settleData: SettleBillRequest, userId?: string): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const headers: Record<string, string> = {};
        if (userId) {
            headers['X-User-Id'] = userId;
        }
        return await apiRequest<{ success: boolean; data?: any; error?: string }>(`/orders/orders/${orderId}/settle`, {
            method: 'POST',
            body: JSON.stringify(settleData),
            headers
        });
    } catch (error: any) {
        console.error('Settle bill error:', error);
        return { success: false, error: error.message };
    }
};

export interface SplitBillRequest {
    splits: Array<{
        customer_name?: string;
        percentage: number;
        payment_mode?: string;
    }>;
    print_bills?: boolean;
}

export const splitBill = async (orderId: string, splitData: SplitBillRequest, userId?: string): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const headers: Record<string, string> = {};
        if (userId) {
            headers['X-User-Id'] = userId;
        }
        return await apiRequest<{ success: boolean; data?: any; error?: string }>(`/orders/${orderId}/split-bill`, {
            method: 'POST',
            body: JSON.stringify(splitData),
            headers
        });
    } catch (error: any) {
        console.error('Split bill error:', error);
        return { success: false, error: error.message };
    }
};

// Get orders list with filters and pagination
// Get report data (settled bills) - SINGLE API CALL
export const getReportData = async (
    restaurantId: string,
    startDate: string,
    endDate: string,
    page: number = 1,
    limit: number = 20,
    paymentMethod?: string
): Promise<{
    success: boolean;
    data?: {
        orders: Order[];
        totals: {
            totalOrders: number;
            totalAmount: number;
            totalDiscount: number;
            totalCGST: number;
            totalSGST: number;
            totalGrandTotal: number;
        };
        summary?: {
            dayWise: any[];
            paymentMethods: any[];
            topItems: any[];
        };
        pagination: {
            page: number;
            limit: number;
            totalPages: number;
            totalRecords: number;
        };
    };
    error?: string
}> => {
    try {
        const queryParams = new URLSearchParams();
        queryParams.append('start_date', startDate);
        queryParams.append('end_date', endDate);
        queryParams.append('page', page.toString());
        queryParams.append('limit', limit.toString());
        if (paymentMethod && paymentMethod !== 'all') {
            queryParams.append('payment_method', paymentMethod);
        }

        const endpoint = `/orders/restaurants/${restaurantId}/reports?${queryParams.toString()}`;
        const response = await apiRequest<{
            success: boolean;
            data?: {
                orders: Order[];
                totals: any;
                pagination: any;
            };
            error?: string
        }>(endpoint);
        return response;
    } catch (error: any) {
        console.error('Get report data error:', error);
        return { success: false, error: error.message };
    }
};

export const getItemReportData = async (
    restaurantId: string,
    startDate: string,
    endDate: string
): Promise<{
    success: boolean;
    data?: {
        categories: Array<{
            categoryName: string;
            categoryId: string;
            items: Array<{
                name: string;
                quantity: number;
                amount: number;
                itemId: string;
            }>;
            totalQuantity: number;
            totalAmount: number;
        }>;
        grandTotalQuantity: number;
        grandTotalAmount: number;
    };
    error?: string
}> => {
    try {
        const queryParams = new URLSearchParams();
        queryParams.append('start_date', startDate);
        queryParams.append('end_date', endDate);

        const endpoint = `/orders/restaurants/${restaurantId}/item-report?${queryParams.toString()}`;
        return await apiRequest(endpoint);
    } catch (error: any) {
        console.error('Get item report data error:', error);
        return { success: false, error: error.message };
    }
};

// ============================================
// OPTIMIZED REPORT API FUNCTIONS
// ============================================

/**
 * Get Report Summary - aggregated totals, day-wise, and payment methods.
 * Used by Summary, Payment, and DayWise reports for fast loading.
 */
export const getReportSummary = async (
    restaurantId: string,
    startDate: string,
    endDate: string,
    paymentMethod?: string
): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const queryParams = new URLSearchParams();
        queryParams.append('start_date', startDate);
        queryParams.append('end_date', endDate);
        if (paymentMethod && paymentMethod !== 'all') {
            queryParams.append('payment_method', paymentMethod);
        }
        const endpoint = `/orders/restaurants/${restaurantId}/report-summary?${queryParams.toString()}`;
        return await apiRequest(endpoint);
    } catch (error: any) {
        console.error('Get report summary error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Get GST Report - paginated bill-level tax details with pre-computed totals.
 */
export const getGSTReportData = async (
    restaurantId: string,
    startDate: string,
    endDate: string,
    page: number = 1,
    limit: number = 50,
    paymentMethod?: string
): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const queryParams = new URLSearchParams();
        queryParams.append('start_date', startDate);
        queryParams.append('end_date', endDate);
        queryParams.append('page', page.toString());
        queryParams.append('limit', limit.toString());
        if (paymentMethod && paymentMethod !== 'all') {
            queryParams.append('payment_method', paymentMethod);
        }
        const endpoint = `/orders/restaurants/${restaurantId}/gst-report?${queryParams.toString()}`;
        return await apiRequest(endpoint);
    } catch (error: any) {
        console.error('Get GST report error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Get GST Bills Report - Bills with customer name, phone, GST number and related details.
 */
export const getGSTBillsReportData = async (
    restaurantId: string,
    startDate: string,
    endDate: string,
    page: number = 1,
    limit: number = 50,
    paymentMethod?: string
): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const queryParams = new URLSearchParams();
        queryParams.append('start_date', startDate);
        queryParams.append('end_date', endDate);
        queryParams.append('page', page.toString());
        queryParams.append('limit', limit.toString());
        if (paymentMethod && paymentMethod !== 'all') {
            queryParams.append('payment_method', paymentMethod);
        }
        const endpoint = `/orders/restaurants/${restaurantId}/gst-bills-report?${queryParams.toString()}`;
        return await apiRequest(endpoint);
    } catch (error: any) {
        console.error('Get GST bills report error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Get Day-Wise Report - aggregated daily breakdown.
 */
export const getDayWiseReportData = async (
    restaurantId: string,
    startDate: string,
    endDate: string,
    paymentMethod?: string
): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const queryParams = new URLSearchParams();
        queryParams.append('start_date', startDate);
        queryParams.append('end_date', endDate);
        if (paymentMethod && paymentMethod !== 'all') {
            queryParams.append('payment_method', paymentMethod);
        }
        const endpoint = `/orders/restaurants/${restaurantId}/daywise-report?${queryParams.toString()}`;
        return await apiRequest(endpoint);
    } catch (error: any) {
        console.error('Get day-wise report error:', error);
        return { success: false, error: error.message };
    }
};


export const getOrders = async (restaurantId: string, params?: GetOrdersParams): Promise<GetOrdersResponse> => {
    try {
        const queryParams = new URLSearchParams();
        if (params?.status) {
            const statusValue = Array.isArray(params.status) ? params.status.join(',') : params.status;
            queryParams.append('status', statusValue);
        }
        if (params?.table_id) queryParams.append('table_id', params.table_id);
        if (params?.order_type) {
            const orderTypeValue = Array.isArray(params.order_type) ? params.order_type.join(',') : params.order_type;
            queryParams.append('order_type', orderTypeValue);
        }
        if (params?.date) queryParams.append('date', params.date);
        if (params?.start_date) queryParams.append('start_date', params.start_date);
        if (params?.end_date) queryParams.append('end_date', params.end_date);
        if (params?.page) queryParams.append('page', params.page.toString());
        if (params?.limit) queryParams.append('limit', params.limit.toString());
        if (params?.search) queryParams.append('search', params.search);
        if (params?.imported_part_payment !== undefined) queryParams.append('imported_part_payment', params.imported_part_payment.toString());
        if (params?.sort_by) queryParams.append('sort_by', params.sort_by);
        if (params?.sort_order) queryParams.append('sort_order', params.sort_order);
        if (params?.view_type) queryParams.append('view_type', params.view_type);
        // Advanced filters
        if (params?.order_number) queryParams.append('order_number', params.order_number);
        if (params?.bill_number) queryParams.append('bill_number', params.bill_number);
        if (params?.customer_name) queryParams.append('customer_name', params.customer_name);
        if (params?.customer_phone) queryParams.append('customer_phone', params.customer_phone);
        if (params?.customer_gstin) queryParams.append('customer_gstin', params.customer_gstin);
        if (params?.table_number) queryParams.append('table_number', params.table_number);
        if (params?.assigned_to) queryParams.append('assigned_to', params.assigned_to);
        if (params?.payment_type && params.payment_type !== 'All') {
            const paymentTypeValue = Array.isArray(params.payment_type) ? params.payment_type.join(',') : params.payment_type;
            queryParams.append('payment_type', paymentTypeValue);
        }
        if (params?.bill_status && params.bill_status !== 'All') {
            const billStatusValue = Array.isArray(params.bill_status) ? params.bill_status.join(',') : params.bill_status;
            queryParams.append('bill_status', billStatusValue);
        }
        if (params?.total_amount !== undefined) queryParams.append('total_amount', params.total_amount.toString());
        if (params?.total_amount_op) queryParams.append('total_amount_op', params.total_amount_op);
        if (params?.is_gst_bill !== undefined && params.is_gst_bill !== 'All') queryParams.append('is_gst_bill', params.is_gst_bill.toString());
        if (params?.modified_only) queryParams.append('modified_only', 'true');

        const queryString = queryParams.toString();
        const endpoint = `/orders/restaurants/${restaurantId}/orders${queryString ? '?' + queryString : ''}`;

        const response = await apiRequest<GetOrdersResponse>(endpoint);
        return response;
    } catch (error: any) {
        console.error('Get orders error:', error);
        return { success: false, error: error.message, data: [] };
    }
};

// Get single order by ID
export const getOrderById = async (orderId: string) => {
    try {
        return await apiRequest<{ success: boolean; data?: Order; error?: string }>(`/orders/orders/${orderId}`);
    } catch (error: any) {
        console.error('Get order error:', error);
        return { success: false, error: error.message };
    }
};

// ============================================
// KOT API FUNCTIONS
// ============================================

export interface GetKOTsParams {
    status?: string;
    order_id?: string;
    start_date?: string;
    end_date?: string;
    page?: number;
    limit?: number;
}

export interface GetKOTsResponse {
    success: boolean;
    data?: KOT[];
    pagination?: PaginationInfo;
    error?: string;
}

/**
 * Get all KOTs for a restaurant with pagination
 */
export const getKOTs = async (restaurantId: string, params?: GetKOTsParams): Promise<GetKOTsResponse> => {
    try {
        const queryParams = new URLSearchParams();
        if (params?.status) queryParams.append('status', params.status);
        if (params?.order_id) queryParams.append('order_id', params.order_id);
        if (params?.start_date) queryParams.append('start_date', params.start_date);
        if (params?.end_date) queryParams.append('end_date', params.end_date);
        if (params?.page) queryParams.append('page', params.page.toString());
        if (params?.limit) queryParams.append('limit', params.limit.toString());

        const queryString = queryParams.toString();
        const endpoint = `/kots/restaurants/${restaurantId}/kots${queryString ? '?' + queryString : ''}`;

        return await apiRequest<GetKOTsResponse>(endpoint);
    } catch (error: any) {
        console.error('Get KOTs error:', error);
        return { success: false, error: error.message, data: [] };
    }
};

/**
 * Get pending KOTs for a restaurant
 */
export const getPendingKOTs = async (restaurantId: string) => {
    try {
        return await apiRequest<{ success: boolean; data?: KOT[]; error?: string }>(`/kots/restaurants/${restaurantId}/pending`);
    } catch (error: any) {
        console.error('Get pending KOTs error:', error);
        return { success: false, error: error.message, data: [] };
    }
};

/**
 * Update KOT status
 */
export const updateKOTStatus = async (kotId: string, status: string) => {
    try {
        return await apiRequest<{ success: boolean; data?: KOT; error?: string }>(`/kots/${kotId}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status })
        });
    } catch (error: any) {
        console.error('Update KOT status error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Reprint Bill
 */
export const reprintBill = async (orderId: string) => {
    try {
        return await apiRequest(`/orders/orders/${orderId}/reprint`, {
            method: 'POST'
        });
    } catch (error: any) {
        console.error('Reprint bill error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Fetch bill PDF blob for viewing in a new tab
 */
export const getBillPDFBlob = async (
    orderId: string,
    options?: {
        split_person_name?: string;
        bill_id?: string;
    }
): Promise<{ success: boolean; blob?: Blob; error?: string }> => {
    try {
        const token = await getAuthToken();
        if (!token) {
            return { success: false, error: 'Not authenticated. Please login again.' };
        }

        const queryParams = new URLSearchParams();
        if (options?.split_person_name) queryParams.append('split_person_name', options.split_person_name);
        if (options?.bill_id) queryParams.append('bill_id', options.bill_id);
        const querySuffix = queryParams.toString() ? `?${queryParams.toString()}` : '';

        // Primary: existing stable bill pdf route.
        // Fallback: newly introduced route (if backend has been updated/restarted).
        const endpoints = [
            `${API_BASE_URL}/orders/${orderId}/pdf${querySuffix}`,
            `${API_BASE_URL}/orders/orders/${orderId}/bill-pdf${querySuffix}`
        ];

        let response: Response | null = null;
        for (const endpoint of endpoints) {
            response = await fetch(endpoint, {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (response.ok) {
                break;
            }
        }

        if (!response) {
            return { success: false, error: 'Failed to fetch bill PDF' };
        }

        if (!response.ok) {
            let errorMessage = `Failed to fetch bill PDF (${response.status})`;
            try {
                const errorData = await response.json();
                errorMessage = errorData?.error || errorData?.message || errorMessage;
            } catch {
                // keep fallback error
            }
            return { success: false, error: errorMessage };
        }

        const blob = await response.blob();
        return { success: true, blob };
    } catch (error: any) {
        console.error('Get bill PDF error:', error);
        return { success: false, error: error.message || 'Failed to fetch bill PDF' };
    }
};

/**
 * Reprint KOT
 */
export const reprintKOT = async (kotId: string): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        return await apiRequest<{ success: boolean; data?: any; error?: string }>(`/kots/${kotId}/reprint`, {
            method: 'POST'
        });
    } catch (error: any) {
        console.error('Reprint KOT error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Delete KOT - Removes KOT and its items from order
 */
export const deleteKOT = async (kotId: string) => {
    try {
        return await apiRequest<{ success: boolean; data?: any; error?: string }>(`/kots/${kotId}`, {
            method: 'DELETE'
        });
    } catch (error: any) {
        console.error('Delete KOT error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Mark order as PAID (payment confirmed but not fully settled/cleared from table)
 * Supports both single payment and part payment (payment splits)
 */
export const markOrderAsPaid = async (
    orderId: string,
    paymentData: {
        paid_amount?: number,
        payment_mode?: string,
        payments?: Array<{ method: string, amount: number, customer_paid?: number }>,
        append_payment?: boolean
    }
) => {
    try {
        return await apiRequest(`/orders/${orderId}/mark-paid`, {
            method: 'POST',
            body: JSON.stringify(paymentData)
        });
    } catch (error: any) {
        console.error('Mark as paid error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Record pre-bill payment - Save payment against order BEFORE bill is generated
 * Payment records will have order_id set but bill_id = NULL
 * When bill is generated later, these payments will be automatically linked
 */
export const recordPreBillPayment = async (
    orderId: string,
    paymentData: {
        paid_amount?: number,
        payment_mode?: string,
        payments?: Array<{ method: string, amount: number, customer_paid?: number }>
    }
) => {
    try {
        return await apiRequest(`/orders/${orderId}/record-payment`, {
            method: 'POST',
            body: JSON.stringify(paymentData)
        });
    } catch (error: any) {
        console.error('Record pre-bill payment error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Mark a specific person's split bill as PAID
 */
export const markSplitPersonAsPaid = async (orderId: string, paymentData: { split_person_name: string, paid_amount: number, payment_mode: string }) => {
    try {
        return await apiRequest(`/orders/${orderId}/mark-split-paid`, {
            method: 'POST',
            body: JSON.stringify(paymentData)
        });
    } catch (error: any) {
        console.error('Mark split person as paid error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Mark order as UNPAID (revert from PAID status)
 * Optionally target a specific bill (for split bills)
 */
export const markOrderAsUnpaid = async (orderId: string, billId?: string) => {
    try {
        return await apiRequest(`/orders/${orderId}/mark-paid`, {
            method: 'POST',
            body: JSON.stringify({ is_unpaid: true, bill_id: billId })
        });
    } catch (error: any) {
        console.error('Mark as unpaid error:', error);
        return { success: false, error: error.message };
    }
};
export const updatePaymentMethod = async (
    orderId: string,
    paymentMethod?: string,
    payments?: PaymentSplitRequest[],
    billId?: string,
    splitPersonName?: string
) => {
    try {
        return await apiRequest<{ success: boolean; message?: string; error?: string }>(`/orders/orders/${orderId}/payment-method`, {
            method: 'PUT',
            body: JSON.stringify({ paymentMethod, payments, billId, splitPersonName })
        });
    } catch (error: any) {
        console.error('Update payment method error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Import Petpooja CSV data
 */
export const importPetpoojaData = async (restaurantId: string, file: File, userId: string) => {
    try {
        const token = await getAuthToken();
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch(`${API_BASE_URL}/pos/restaurants/${restaurantId}/import/petpooja`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'x-user-id': userId
            },
            body: formData
        });

        const data = await response.json();
        return data;
    } catch (error: any) {
        console.error('Import Petpooja data error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Start ZIP import process
 */
export const startZipImport = async (restaurantId: string, zipPath: string, userId: string): Promise<{ success: boolean; jobId?: string; error?: string }> => {
    try {
        return await apiRequest<{ success: boolean; jobId?: string; error?: string }>(`/pos/restaurants/${restaurantId}/import/zip`, {
            method: 'POST',
            body: JSON.stringify({ zipPath }),
            headers: {
                'x-user-id': userId
            }
        });
    } catch (error: any) {
        console.error('Start ZIP import error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Get import job status
 */
export const getImportJobStatus = async (jobId: string): Promise<{ success: boolean; job?: any; error?: string }> => {
    try {
        return await apiRequest<{ success: boolean; job?: any; error?: string }>(`/pos/import/job/${jobId}`);
    } catch (error: any) {
        console.error('Get import job status error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Get active import jobs for a restaurant
 */
export const getActiveImportJobs = async (restaurantId: string): Promise<{ success: boolean; jobs?: any[]; error?: string }> => {
    try {
        return await apiRequest<{ success: boolean; jobs?: any[]; error?: string }>(`/pos/restaurants/${restaurantId}/import/active-jobs`);
    } catch (error: any) {
        console.error('Get active import jobs error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Upload a ZIP or CSV file to the backend proxy to bypass front-end RLS
 */
export const uploadImportFile = async (file: File): Promise<{ success: boolean; path?: string; error?: string }> => {
    try {
        const formData = new FormData();
        formData.append('file', file);

        const token = await getAuthToken();
        const response = await fetch(`${API_BASE_URL}/pos/import/upload`, {
            method: 'POST',
            body: formData,
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Upload failed');
        }

        return await response.json();
    } catch (error: any) {
        console.error('Upload import file error:', error);
        return { success: false, error: error.message };
    }
};

// Toggle imported_part_payment flag
export const toggleImportedPartPayment = async (orderId: string, imported_part_payment: boolean): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
        const response = await apiRequest<{ success: boolean; data?: any; error?: string }>(`/orders/orders/${orderId}/imported-part-payment`, {
            method: 'PUT',
            body: JSON.stringify({ imported_part_payment }),
        });
        return response;
    } catch (error: any) {
        console.error('Toggle imported part payment error:', error);
        return { success: false, error: error.message };
    }
};

// Order Summary Report Types
export interface OrderSummaryPaymentMethod {
    method: string;
    paymentCount: number;
    orderCount: number;
    billCount: number;
    amount: number;
    percentage: number;
}

export interface OrderSummaryReportData {
    summary: {
        totalOrders: number;
        totalBills: number;
        totalPayments: number;
        totalAmount: number;
        partPaymentOrders: number;
    };
    paymentMethods: OrderSummaryPaymentMethod[];
    period: {
        startDate: string;
        endDate: string;
    };
}

// Get Order Summary Report - Payment method wise breakdown
export const getOrderSummaryReport = async (
    restaurantId: string,
    startDate: string,
    endDate: string
): Promise<{
    success: boolean;
    data?: OrderSummaryReportData;
    error?: string;
}> => {
    try {
        const queryParams = new URLSearchParams();
        queryParams.append('start_date', startDate);
        queryParams.append('end_date', endDate);

        const endpoint = `/orders/restaurants/${restaurantId}/order-summary-report?${queryParams.toString()}`;
        return await apiRequest(endpoint);
    } catch (error: any) {
        console.error('Get order summary report error:', error);
        return { success: false, error: error.message };
    }
};
