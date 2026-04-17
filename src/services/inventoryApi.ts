/**
 * Inventory API Service
 *
 * API calls for Inventory module operations.
 */

import { apiRequest } from './api';

export interface InventoryUnit {
    id: string;
    restaurant_id: string;
    name: string;
    code?: string;
    description?: string;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface InventorySupplier {
    id: string;
    restaurant_id: string;
    name: string;
    code?: string;
    contact_person?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstin?: string;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface InventoryRawMaterial {
    id: string;
    restaurant_id: string;
    unit_id: string;
    name: string;
    code?: string;
    description?: string;
    min_stock: number;
    reorder_level: number;
    opening_stock?: number;
    opening_stock_date?: string;
    current_stock?: number;
    is_active: boolean;
    is_deleted: boolean;
    inventory_units?: { id: string; name: string; code?: string };
    created_at?: string;
    updated_at?: string;
}

export interface InventoryRecipe {
    id: string;
    restaurant_id: string;
    menu_item_id: string;
    raw_material_id: string;
    quantity_per_serving: number;
    notes?: string;
    is_active: boolean;
    menu_items?: { id: string; name: string; short_name?: string; code?: string };
    inventory_raw_materials?: {
        id: string;
        name: string;
        code?: string;
        inventory_units?: { id: string; name: string; code?: string };
    };
    created_at?: string;
    updated_at?: string;
}

export interface InventoryPurchase {
    id: string;
    restaurant_id: string;
    supplier_id: string;
    purchase_number?: string;
    purchase_date: string;
    total_amount: number;
    status: string;
    notes?: string;
    bill_url?: string | null;
    discount_type?: string | null;
    discount_value?: number | null;
    discount_before_tax?: boolean | null;
    other_charges_amount?: number | null;
    other_charges_cgst_pct?: number | null;
    other_charges_sgst_pct?: number | null;
    other_charges_igst_pct?: number | null;
    tcs_pct?: number | null;
    tds_pct?: number | null;
    inventory_suppliers?: { id: string; name: string; code?: string };
    items?: InventoryPurchaseItem[];
    created_at?: string;
    updated_at?: string;
}

export interface InventoryPurchaseItem {
    id: string;
    purchase_id: string;
    raw_material_id: string;
    quantity: number;
    rate: number;
    amount: number;
    batch_number?: string;
    cgst_pct?: number | null;
    sgst_pct?: number | null;
    igst_pct?: number | null;
    inventory_raw_materials?: {
        id: string;
        name: string;
        code?: string;
        inventory_units?: { id: string; name: string; code?: string };
    };
}

export interface RawMaterialPurchaseEntry {
    id: string;
    purchase_id: string;
    raw_material_id: string;
    raw_material_name: string;
    raw_material_code?: string | null;
    unit_name?: string | null;
    quantity: number;
    rate: number;
    amount: number;
    batch_number?: string | null;
    cgst_pct?: number | null;
    sgst_pct?: number | null;
    igst_pct?: number | null;
    tax_pct: number;
    line_tax_amount: number;
    line_total: number;
    purchase_number: string;
    purchase_date: string;
    purchase_created_at?: string;
    supplier_id?: string | null;
    supplier_name?: string | null;
    status?: string;
    purchase_notes?: string | null;
}

export interface RawMaterialConsumptionEntry {
    id: string;
    raw_material_id: string;
    raw_material_name: string;
    raw_material_code?: string;
    assigned_to_name?: string | null;
    department_id?: string | null;
    department_name?: string | null;
    quantity: number;
    assignment_type: string;
    notes: string | null;
    created_at: string;
}

export interface RawMaterialWiseReportRow {
    raw_material_id: string;
    raw_material_name: string;
    raw_material_code?: string | null;
    unit_name?: string | null;
    min_stock: number;
    reorder_level: number;
    current_stock: number;
    is_low_stock: boolean;
    purchase_count: number;
    supplier_count: number;
    total_purchased_qty: number;
    total_purchase_value: number;
    total_purchase_tax: number;
    total_consumed_qty: number;
    average_rate: number;
    last_purchase_date?: string | null;
    recommended_buy_qty: number;
    purchase_entries: RawMaterialPurchaseEntry[];
    consumption_entries: RawMaterialConsumptionEntry[];
}

export interface RawMaterialStatementTransaction {
    id: string;
    created_at: string;
    source: "PURCHASE" | "ADJUSTMENT" | "MANUAL" | "CONSUMPTION";
    reference_number?: string | null;
    description: string;
    notes?: string | null;
    batch_number?: string | null;
    quantity: number;
    credit_qty: number;
    debit_qty: number;
    balance_after: number;
    supplier_name?: string | null;
    assigned_to_name?: string | null;
    department_name?: string | null;
    rate?: number | null;
    amount?: number | null;
    tax_amount?: number | null;
}

export interface RawMaterialStatementResponse {
    material: {
        id: string;
        name: string;
        code?: string | null;
        unit_name?: string | null;
        unit_code?: string | null;
        min_stock: number;
        reorder_level: number;
        opening_stock: number;
        current_stock: number;
    };
    summary: {
        opening_balance: number;
        purchased_qty: number;
        purchase_value: number;
        manual_add_qty: number;
        adjustment_qty: number;
        consumed_qty: number;
        closing_balance: number;
        current_stock: number;
        purchase_count: number;
        consumption_count: number;
        recommended_buy_qty: number;
    };
    current_month: {
        from_date: string;
        to_date: string;
        purchased_qty: number;
        consumed_qty: number;
        net_change: number;
        closing_balance: number;
        recommended_buy_qty: number;
    };
    transactions: RawMaterialStatementTransaction[];
}

export interface InventoryDashboardMaterialOption {
    id: string;
    name: string;
    code?: string | null;
    unit_name?: string | null;
}

export interface InventoryDashboardSupplierOption {
    id: string;
    name: string;
    code?: string | null;
}

export interface InventoryDashboardAlertRow {
    raw_material_id: string;
    raw_material_name: string;
    raw_material_code?: string | null;
    unit_name?: string | null;
    current_stock: number;
    reorder_level: number;
    min_stock: number;
    recommended_buy_qty: number;
    severity: "critical" | "warning";
}

export interface InventoryDashboardTopMaterialRow {
    raw_material_id: string;
    raw_material_name: string;
    raw_material_code?: string | null;
    unit_name?: string | null;
    consumed_qty: number;
    consumed_value: number;
    current_stock: number;
}

export interface InventoryDashboardValuationRow {
    raw_material_id: string;
    raw_material_name: string;
    raw_material_code?: string | null;
    unit_name?: string | null;
    current_stock: number;
    reorder_level: number;
    min_stock: number;
    recommended_buy_qty: number;
    weighted_avg_purchase_rate: number;
    stock_value: number;
    last_purchase_date?: string | null;
}

export interface InventoryDashboardMarginInsights {
    industry_benchmark_pct: number;
    estimated_margin_pct: number;
    margin_gap_pct: number;
    net_sales: number;
    estimated_cogs: number;
    costed_sales_count: number;
    uncosted_sales_count: number;
}

export interface InventoryDashboardProfitabilityItem {
    item_id: string;
    item_name: string;
    sold_qty: number;
    revenue: number;
    estimated_cogs?: number;
    estimated_profit?: number;
    margin_pct?: number;
}

export interface InventoryDashboardCostDriver {
    raw_material_id: string;
    raw_material_name: string;
    raw_material_code?: string | null;
    unit_name?: string | null;
    consumed_qty: number;
    consumed_value: number;
    share_pct: number;
}

export interface InventoryDashboardSupplierSpend {
    supplier_id?: string | null;
    supplier_name: string;
    purchase_count: number;
    total_amount: number;
}

export interface InventoryDashboardPriceTrendRow {
    raw_material_id: string;
    raw_material_name: string;
    unit_name?: string | null;
    latest_rate: number;
    change_pct: number;
    rates: Array<{
        purchase_number: string;
        purchase_date: string;
        supplier_name?: string | null;
        rate: number;
    }>;
}

export interface InventoryDashboardRecentPurchase {
    id: string;
    purchase_number: string;
    purchase_date: string;
    supplier_name: string;
    total_amount: number;
    item_count: number;
    status: string;
}

export interface InventoryDashboardTask {
    id: string;
    type: string;
    severity: "critical" | "warning" | "info";
    title: string;
    description: string;
    cta_label: string;
    cta_path: string;
}

export interface InventoryDashboardResponse {
    filters: {
        from_date: string;
        to_date: string;
        supplier_id?: string | null;
        raw_material_id?: string | null;
    };
    margin_insights: InventoryDashboardMarginInsights;
    current_inventory: {
        stock_worth: number;
        total_materials: number;
        below_par_level_count: number;
        below_min_level_count: number;
        low_stock_alerts: InventoryDashboardAlertRow[];
        top_raw_materials: InventoryDashboardTopMaterialRow[];
        valuation_rows: InventoryDashboardValuationRow[];
    };
    cogs_breakdown: {
        total_cogs: number;
        top_cost_drivers: InventoryDashboardCostDriver[];
        highest_margin_item?: InventoryDashboardProfitabilityItem | null;
        lowest_margin_item?: InventoryDashboardProfitabilityItem | null;
        uncosted_items: InventoryDashboardProfitabilityItem[];
    };
    purchase_insights: {
        purchase_value: number;
        purchase_order_count: number;
        supplier_spend: InventoryDashboardSupplierSpend[];
        price_trend: InventoryDashboardPriceTrendRow[];
        recent_purchases: InventoryDashboardRecentPurchase[];
    };
    pending_tasks: {
        total_count: number;
        critical_count: number;
        warning_count: number;
        info_count: number;
        tasks: InventoryDashboardTask[];
    };
    lookups: {
        suppliers: InventoryDashboardSupplierOption[];
        raw_materials: InventoryDashboardMaterialOption[];
    };
}

export interface StockItem {
    id: string;
    name: string;
    code?: string;
    min_stock: number;
    reorder_level: number;
    current_stock: number;
    is_low_stock: boolean;
    inventory_units?: { id: string; name: string; code?: string };
}

export interface StockAssignmentEntryCreatedBy {
    id: string;
    email: string;
    first_name?: string;
    last_name?: string;
}

export interface StockAssignmentEntry {
    id: string;
    raw_material_id: string;
    raw_material_name: string;
    raw_material_code?: string;
    assigned_to_name?: string | null;
    department_id?: string | null;
    department_name?: string | null;
    quantity: number;
    assignment_type: string;
    notes: string | null;
    created_at: string;
    created_by: string | null;
    created_by_user?: StockAssignmentEntryCreatedBy;
}

interface ApiResponse<T> {
    success: boolean;
    data?: T;
    message?: string;
    error?: string;
}

export interface RawMaterialImportResult {
    importedCount: number;
    skipped: { row: { name: string; unit: string }; reason: string }[];
}

export interface SupplierImportResult {
    importedCount: number;
    skipped: { row: any; reason: string }[];
}

function getRestaurantId(): string | null {
    try {
        const stored = localStorage.getItem('pos_current_restaurant');
        if (!stored) return null;
        const parsed = JSON.parse(stored);
        return parsed?.id || null;
    } catch {
        return null;
    }
}

// ============================================
// UNITS
// ============================================

export async function getUnits(restaurantId?: string): Promise<ApiResponse<InventoryUnit[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryUnit[]>>(`/inventory/restaurants/${id}/units`);
}

export async function createUnit(
    data: { name: string; code?: string; description?: string; is_active?: boolean },
    restaurantId?: string
): Promise<ApiResponse<InventoryUnit>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryUnit>>(`/inventory/restaurants/${id}/units`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

export async function updateUnit(
    unitId: string,
    data: { name?: string; code?: string; description?: string; is_active?: boolean },
    restaurantId?: string
): Promise<ApiResponse<InventoryUnit>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryUnit>>(`/inventory/restaurants/${id}/units/${unitId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

export async function deleteUnit(unitId: string, restaurantId?: string): Promise<ApiResponse<void>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<void>>(`/inventory/restaurants/${id}/units/${unitId}`, {
        method: 'DELETE',
    });
}

// ============================================
// SUPPLIERS
// ============================================

export async function getSuppliers(
    restaurantId?: string,
    params?: { search?: string; is_active?: boolean }
): Promise<ApiResponse<InventorySupplier[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    const q = new URLSearchParams();
    if (params?.search) q.append('search', params.search);
    if (params?.is_active !== undefined) q.append('is_active', String(params.is_active));
    const query = q.toString();
    return apiRequest<ApiResponse<InventorySupplier[]>>(
        `/inventory/restaurants/${id}/suppliers${query ? `?${query}` : ''}`
    );
}

export async function createSupplier(
    data: Partial<InventorySupplier>,
    restaurantId?: string
): Promise<ApiResponse<InventorySupplier>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventorySupplier>>(`/inventory/restaurants/${id}/suppliers`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

export async function updateSupplier(
    supplierId: string,
    data: Partial<InventorySupplier>,
    restaurantId?: string
): Promise<ApiResponse<InventorySupplier>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventorySupplier>>(
        `/inventory/restaurants/${id}/suppliers/${supplierId}`,
        { method: 'PUT', body: JSON.stringify(data) }
    );
}

export async function deleteSupplier(
    supplierId: string,
    restaurantId?: string
): Promise<ApiResponse<void>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<void>>(`/inventory/restaurants/${id}/suppliers/${supplierId}`, {
        method: 'DELETE',
    });
}

export async function importSuppliers(
    rows: Array<{
        name: string;
        contact_person?: string;
        phone?: string;
        email?: string;
        address?: string;
        city?: string;
        state?: string;
        pincode?: string;
        gstin?: string;
    }>,
    restaurantId?: string
): Promise<ApiResponse<SupplierImportResult>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<SupplierImportResult>>(
        `/inventory/restaurants/${id}/suppliers/import`,
        {
            method: 'POST',
            body: JSON.stringify({ rows }),
        }
    );
}

// ============================================
// RAW MATERIALS
// ============================================

export async function getRawMaterials(
    restaurantId?: string,
    params?: { search?: string; is_active?: boolean }
): Promise<ApiResponse<InventoryRawMaterial[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    const q = new URLSearchParams();
    if (params?.search) q.append('search', params.search);
    if (params?.is_active !== undefined) q.append('is_active', String(params.is_active));
    const query = q.toString();
    return apiRequest<ApiResponse<InventoryRawMaterial[]>>(
        `/inventory/restaurants/${id}/raw-materials${query ? `?${query}` : ''}`
    );
}

export async function createRawMaterial(
    data: {
        unit_id: string;
        name: string;
        code?: string;
        description?: string;
        min_stock?: number;
        reorder_level?: number;
        opening_stock?: number;
        is_active?: boolean;
    },
    restaurantId?: string
): Promise<ApiResponse<InventoryRawMaterial>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryRawMaterial>>(`/inventory/restaurants/${id}/raw-materials`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

export async function updateRawMaterial(
    rawMaterialId: string,
    data: Partial<InventoryRawMaterial>,
    restaurantId?: string
): Promise<ApiResponse<InventoryRawMaterial>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryRawMaterial>>(
        `/inventory/restaurants/${id}/raw-materials/${rawMaterialId}`,
        { method: 'PUT', body: JSON.stringify(data) }
    );
}

export async function deleteRawMaterial(
    rawMaterialId: string,
    restaurantId?: string
): Promise<ApiResponse<void>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<void>>(
        `/inventory/restaurants/${id}/raw-materials/${rawMaterialId}`,
        { method: 'DELETE' }
    );
}

export async function importRawMaterials(
    rows: { name: string; unit: string }[],
    restaurantId?: string
): Promise<ApiResponse<RawMaterialImportResult>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<RawMaterialImportResult>>(
        `/inventory/restaurants/${id}/raw-materials/import`,
        {
            method: 'POST',
            body: JSON.stringify({ rows }),
        }
    );
}

// ============================================
// RECIPES
// ============================================

export async function getRecipes(restaurantId?: string): Promise<ApiResponse<InventoryRecipe[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryRecipe[]>>(`/inventory/restaurants/${id}/recipes`);
}

export async function createRecipe(
    data: {
        menu_item_id: string;
        raw_material_id: string;
        quantity_per_serving?: number;
        notes?: string;
    },
    restaurantId?: string
): Promise<ApiResponse<InventoryRecipe>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryRecipe>>(`/inventory/restaurants/${id}/recipes`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

export async function updateRecipe(
    recipeId: string,
    data: { quantity_per_serving?: number; notes?: string; is_active?: boolean },
    restaurantId?: string
): Promise<ApiResponse<InventoryRecipe>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryRecipe>>(
        `/inventory/restaurants/${id}/recipes/${recipeId}`,
        { method: 'PUT', body: JSON.stringify(data) }
    );
}

export async function deleteRecipe(
    recipeId: string,
    restaurantId?: string
): Promise<ApiResponse<void>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<void>>(`/inventory/restaurants/${id}/recipes/${recipeId}`, {
        method: 'DELETE',
    });
}

// ============================================
// PURCHASES
// ============================================

export async function getPurchases(
    restaurantId?: string,
    params?: { from_date?: string; to_date?: string; supplier_id?: string; status?: string; limit?: number }
): Promise<ApiResponse<InventoryPurchase[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    const q = new URLSearchParams();
    if (params?.from_date) q.append('from_date', params.from_date);
    if (params?.to_date) q.append('to_date', params.to_date);
    if (params?.supplier_id) q.append('supplier_id', params.supplier_id);
    if (params?.status) q.append('status', params.status);
    if (params?.limit) q.append('limit', String(params.limit));
    const query = q.toString();
    return apiRequest<ApiResponse<InventoryPurchase[]>>(
        `/inventory/restaurants/${id}/purchases${query ? `?${query}` : ''}`
    );
}

export async function getPurchaseById(
    purchaseId: string,
    restaurantId?: string
): Promise<ApiResponse<InventoryPurchase>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryPurchase>>(
        `/inventory/restaurants/${id}/purchases/${purchaseId}`
    );
}

export async function createPurchase(
    data: {
        supplier_id: string;
        purchase_date: string;
        items: Array<{
            raw_material_id: string;
            quantity: number;
            rate: number;
            batch_number?: string;
            cgst_pct?: number;
            sgst_pct?: number;
            igst_pct?: number;
        }>;
        notes?: string;
        status?: string;
        bill_url?: string | null;
        discount_type?: string;
        discount_value?: number;
        discount_before_tax?: boolean;
        other_charges_amount?: number;
        other_charges_cgst_pct?: number;
        other_charges_sgst_pct?: number;
        other_charges_igst_pct?: number;
        tcs_pct?: number;
        tds_pct?: number;
    },
    restaurantId?: string
): Promise<ApiResponse<InventoryPurchase>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryPurchase>>(`/inventory/restaurants/${id}/purchases`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

export async function updatePurchase(
    purchaseId: string,
    data: {
        supplier_id: string;
        purchase_date: string;
        items: Array<{
            raw_material_id: string;
            quantity: number;
            rate: number;
            batch_number?: string;
            cgst_pct?: number;
            sgst_pct?: number;
            igst_pct?: number;
        }>;
        notes?: string;
        status?: string;
        bill_url?: string | null;
        discount_type?: string;
        discount_value?: number;
        discount_before_tax?: boolean;
        other_charges_amount?: number;
        other_charges_cgst_pct?: number;
        other_charges_sgst_pct?: number;
        other_charges_igst_pct?: number;
        tcs_pct?: number;
        tds_pct?: number;
    },
    restaurantId?: string
): Promise<ApiResponse<InventoryPurchase>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<InventoryPurchase>>(
        `/inventory/restaurants/${id}/purchases/${purchaseId}`,
        {
            method: 'PUT',
            body: JSON.stringify(data),
        }
    );
}

export async function deletePurchase(
    purchaseId: string,
    restaurantId?: string
): Promise<ApiResponse<unknown>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<unknown>>(
        `/inventory/restaurants/${id}/purchases/${purchaseId}`,
        { method: 'DELETE' }
    );
}

// ============================================
// STOCK
// ============================================

export async function getStock(restaurantId?: string): Promise<ApiResponse<StockItem[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<StockItem[]>>(`/inventory/restaurants/${id}/stock`);
}

export async function addStock(
    data: { raw_material_id: string; quantity: number; notes?: string },
    restaurantId?: string
): Promise<ApiResponse<unknown>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<unknown>>(`/inventory/restaurants/${id}/stock/add`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

export async function assignStock(
    data: {
        raw_material_id: string;
        quantity: number;
        menu_item_id?: string;
        order_id?: string;
        assigned_to_name?: string;
        department_id?: string;
        notes?: string;
        assignment_type?: 'RECIPE' | 'MANUAL';
    },
    restaurantId?: string
): Promise<ApiResponse<void>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<void>>(`/inventory/restaurants/${id}/stock/assign`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

export async function getStockAssignments(
    restaurantId?: string,
    params?: { limit?: number }
): Promise<ApiResponse<StockAssignmentEntry[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    const q = new URLSearchParams();
    if (params?.limit != null) q.append('limit', String(params.limit));
    const query = q.toString();
    return apiRequest<ApiResponse<StockAssignmentEntry[]>>(
        `/inventory/restaurants/${id}/stock/assignments${query ? `?${query}` : ''}`
    );
}

export async function getStockAssignmentReport(
    restaurantId?: string,
    params?: {
        from_date?: string;
        to_date?: string;
        raw_material_id?: string;
        department_id?: string;
        assigned_to?: string;
        limit?: number;
    }
): Promise<ApiResponse<StockAssignmentEntry[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    const q = new URLSearchParams();
    if (params?.from_date) q.append('from_date', params.from_date);
    if (params?.to_date) q.append('to_date', params.to_date);
    if (params?.raw_material_id) q.append('raw_material_id', params.raw_material_id);
    if (params?.department_id) q.append('department_id', params.department_id);
    if (params?.assigned_to) q.append('assigned_to', params.assigned_to);
    if (params?.limit != null) q.append('limit', String(params.limit));
    const query = q.toString();
    return apiRequest<ApiResponse<StockAssignmentEntry[]>>(
        `/inventory/restaurants/${id}/reports/stock-assignments${query ? `?${query}` : ''}`
    );
}

export async function getLowStock(restaurantId?: string): Promise<ApiResponse<StockItem[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<StockItem[]>>(`/inventory/restaurants/${id}/stock/low`);
}

// ============================================
// REPORTS
// ============================================

export async function getLowStockReport(
    restaurantId?: string
): Promise<ApiResponse<StockItem[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<StockItem[]>>(
        `/inventory/restaurants/${id}/reports/low-stock`
    );
}

export async function getCurrentStockReport(
    restaurantId?: string
): Promise<ApiResponse<StockItem[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    return apiRequest<ApiResponse<StockItem[]>>(
        `/inventory/restaurants/${id}/reports/current-stock`
    );
}

export async function getStockSummaryReport(
    restaurantId?: string,
    params?: { from_date?: string; to_date?: string }
): Promise<ApiResponse<{ summary: StockItem[]; movements: unknown[] }>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    const q = new URLSearchParams();
    if (params?.from_date) q.append('from_date', params.from_date);
    if (params?.to_date) q.append('to_date', params.to_date);
    const query = q.toString();
    return apiRequest<ApiResponse<{ summary: StockItem[]; movements: unknown[] }>>(
        `/inventory/restaurants/${id}/reports/stock-summary${query ? `?${query}` : ''}`
    );
}

export async function getPurchaseReport(
    restaurantId?: string,
    params?: { from_date?: string; to_date?: string; supplier_id?: string; raw_material_id?: string }
): Promise<ApiResponse<InventoryPurchase[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    const q = new URLSearchParams();
    if (params?.from_date) q.append('from_date', params.from_date);
    if (params?.to_date) q.append('to_date', params.to_date);
    if (params?.supplier_id) q.append('supplier_id', params.supplier_id);
    if (params?.raw_material_id) q.append('raw_material_id', params.raw_material_id);
    const query = q.toString();
    return apiRequest<ApiResponse<InventoryPurchase[]>>(
        `/inventory/restaurants/${id}/reports/purchase${query ? `?${query}` : ''}`
    );
}

export async function getRawMaterialWiseReport(
    restaurantId?: string,
    params?: { from_date?: string; to_date?: string; raw_material_id?: string; search?: string }
): Promise<ApiResponse<RawMaterialWiseReportRow[]>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    const q = new URLSearchParams();
    if (params?.from_date) q.append('from_date', params.from_date);
    if (params?.to_date) q.append('to_date', params.to_date);
    if (params?.raw_material_id) q.append('raw_material_id', params.raw_material_id);
    if (params?.search) q.append('search', params.search);
    const query = q.toString();
    return apiRequest<ApiResponse<RawMaterialWiseReportRow[]>>(
        `/inventory/restaurants/${id}/reports/raw-materials${query ? `?${query}` : ''}`
    );
}

export async function getRawMaterialStatement(
    rawMaterialId: string,
    restaurantId?: string,
    params?: { from_date?: string; to_date?: string }
): Promise<ApiResponse<RawMaterialStatementResponse>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    const q = new URLSearchParams();
    if (params?.from_date) q.append('from_date', params.from_date);
    if (params?.to_date) q.append('to_date', params.to_date);
    const query = q.toString();
    return apiRequest<ApiResponse<RawMaterialStatementResponse>>(
        `/inventory/restaurants/${id}/raw-materials/${rawMaterialId}/statement${query ? `?${query}` : ''}`
    );
}

export async function getInventoryDashboard(
    restaurantId?: string,
    params?: {
        from_date: string;
        to_date: string;
        supplier_id?: string;
        raw_material_id?: string;
    }
): Promise<ApiResponse<InventoryDashboardResponse>> {
    const id = restaurantId || getRestaurantId();
    if (!id) return { success: false, error: 'No restaurant selected' };
    if (!params?.from_date || !params?.to_date) {
        return { success: false, error: 'from_date and to_date are required' };
    }
    const q = new URLSearchParams();
    q.append('from_date', params.from_date);
    q.append('to_date', params.to_date);
    if (params.supplier_id && params.supplier_id !== 'all') q.append('supplier_id', params.supplier_id);
    if (params.raw_material_id && params.raw_material_id !== 'all') q.append('raw_material_id', params.raw_material_id);
    const query = q.toString();
    return apiRequest<ApiResponse<InventoryDashboardResponse>>(
        `/inventory/restaurants/${id}/dashboard?${query}`
    );
}
