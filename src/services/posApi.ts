/**
 * POS API Service
 * 
 * API calls for POS-related operations.
 * Phase 2: Restaurant Management & POS Login
 */

import { apiRequest, apiRequestPublic } from './api';

// ============================================
// RESTAURANT TYPES & API
// ============================================

export interface PaymentMethodsEnabled {
    cash?: boolean;
    card?: boolean;
    upi?: boolean;
    wallet?: boolean;
    bank_transfer?: boolean;
    credit?: boolean;
    food_coupon?: boolean;
}

export interface TaxGroup {
    name: string;
    percentage: number;
    applicable_on?: string[];
}

export interface TipSuggestion {
    percentage?: number;
    amount?: number;
}

export interface Restaurant {
    id: string;
    property_id: string;
    name: string;
    code: string;
    type: string;
    description?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstin?: string;
    fssai_number?: string;
    // Master toggle for tax calculations
    is_gst_enabled?: boolean;
    // Note: is_service_charge_enabled is dropped - service charge is now part of taxes array
    // New taxes array for advanced tax configuration (replaces old gst_percentage, is_gst_inclusive, service_charge_percentage, is_service_charge_enabled)
    taxes?: Array<{
        id: string;
        tax_type: 'FORWARD' | 'BACKWARD';
        title: string;
        order_types: { delivery: boolean; pickup: boolean; dine_in: boolean };
        type: 'PERCENTAGE' | 'FIXED';
        amount: number;
        description?: string;
        is_active: boolean;
    }>;
    // Feature flags & Settings
    dine_in_enabled?: boolean;
    takeaway_enabled?: boolean;
    delivery_enabled?: boolean;
    payment_methods_enabled?: PaymentMethodsEnabled;
    rounding_enabled?: boolean;
    rounding_method?: string;
    rounding_to?: number;
    discount_enabled?: boolean;
    tip_enabled?: boolean;
    tip_suggestions?: number[];
    logo_url?: string;
    banner_url?: string;
    opens_at?: string;
    closes_at?: string;
    is_active: boolean;
    is_setup_complete: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
    // IP Address Restriction
    server_ip?: string;
    is_ip_check_enabled?: boolean;
    sync_code?: string;
    // Comprehensive POS settings (from restaurant_pos_settings table)
    pos_settings?: Record<string, unknown>;
}

export interface RestaurantInput {
    property_id: string;
    name: string;
    code: string;
    type?: string;
    description?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstin?: string;
    fssai_number?: string;
    // Old fields removed: gst_percentage, service_charge_percentage, is_gst_inclusive
    // Tax configuration is now handled by the 'taxes' array
    logo_url?: string;
    banner_url?: string;
    opens_at?: string;
    closes_at?: string;
    is_active?: boolean;
    sync_code?: string;
}

export interface RestaurantsResponse {
    success: boolean;
    data?: Restaurant[];
    pagination?: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
    error?: string;
}

export interface RestaurantResponse {
    success: boolean;
    data?: Restaurant;
    message?: string;
    error?: string;
}

/**
 * Get all restaurants
 */
export async function getRestaurants(
    params?: { search?: string; is_active?: boolean; page?: number; limit?: number }
): Promise<RestaurantsResponse> {
    try {
        const queryParams = new URLSearchParams();
        if (params?.search) queryParams.append('search', params.search);
        if (params?.is_active !== undefined) queryParams.append('is_active', params.is_active.toString());
        if (params?.page) queryParams.append('page', params.page.toString());
        if (params?.limit) queryParams.append('limit', params.limit.toString());

        const query = queryParams.toString();
        return await apiRequest(`/pos/restaurants${query ? `?${query}` : ''}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch restaurants';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get restaurant by ID
 */
export async function getRestaurantById(id: string): Promise<RestaurantResponse> {
    try {
        return await apiRequest(`/pos/restaurants/${id}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch restaurant';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create restaurant
 */
export async function createRestaurant(
    data: RestaurantInput
): Promise<RestaurantResponse> {
    try {
        return await apiRequest(`/pos/restaurants`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create restaurant';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update restaurant
 */
export async function updateRestaurant(
    id: string,
    data: Partial<RestaurantInput>
): Promise<RestaurantResponse> {
    try {
        return await apiRequest(`/pos/restaurants/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update restaurant';
        return { success: false, error: errorMessage };
    }
}

/**
 * Delete restaurant
 */
export async function deleteRestaurant(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${id}`, {
            method: 'DELETE',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete restaurant';
        return { success: false, error: errorMessage };
    }
}

// ============================================
// POS LOGIN & USER MANAGEMENT
// ============================================

export interface POSUser {
    id: string;
    user_id: string;
    restaurant_id: string;
    pos_role: string;
    pin?: string;
    can_access_reports: boolean;
    can_modify_orders: boolean;
    can_apply_discounts: boolean;
    can_void_items: boolean;
    can_settle_bills: boolean;
    can_view_all_orders: boolean;
    can_delete_without_pass: boolean;
    can_move_table: boolean;
    can_receive_discount_otp?: boolean;
    max_discount_percentage: number;
    max_discount_amount: number;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
    users?: {
        id: string;
        first_name: string;
        last_name: string;
        email: string;
        phone?: string;
    };
}
export interface POSLoginResponse {
    success: boolean;
    data?: {
        user: Record<string, unknown>;
        restaurants: Record<string, unknown>[];
        token?: string;
    };
    error?: string;
}

/**
 * POS Context API
 *
 * REFACTORED: This is NO LONGER a login function.
 * This loads user context (roles, restaurants, permissions) for authenticated users.
 *
 * Authentication MUST happen first using Supabase SDK in the frontend.
 * This function requires a valid JWT in the Authorization header.
 */
export async function posLogin(
    email: string,
    password: string
): Promise<POSLoginResponse> {
    try {
        // Call the context API endpoint (requires authentication)
        return await apiRequest(`/pos/pos-context`, {
            method: 'POST',
            body: JSON.stringify({}), // No credentials needed - JWT is in header
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to load context';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get user's restaurants
 */
export async function getUserRestaurants(
    userId: string
): Promise<{ success: boolean; data?: Record<string, unknown>[]; error?: string }> {
    try {
        return await apiRequest(`/pos/users/${userId}/restaurants`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch user restaurants';
        return { success: false, error: errorMessage };
    }
}

/**
 * Validate sync code and get restaurant data
 * @param syncCode - The sync code to validate
 * @param authToken - Optional auth token (used for Token Gating before session is committed)
 */
export async function validateSyncCode(
    syncCode: string,
    authToken?: string
): Promise<{ success: boolean; data?: { restaurant: Restaurant }; message?: string; error?: string; code?: string; detectedIp?: string; expectedIp?: string; restaurant_id?: string }> {
    try {
        return await apiRequest(`/pos/validate-sync-code`, {
            method: 'POST',
            body: JSON.stringify({ sync_code: syncCode }),
        }, authToken);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to validate sync code';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get POS users for a restaurant
 */
export async function getPOSUsers(
    restaurantId: string
): Promise<{ success: boolean; data?: POSUser[]; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/pos-users`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch POS users';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create POS user
 */
export async function createPOSUser(
    restaurantId: string,
    data: any
): Promise<{ success: boolean; data?: POSUser; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/pos-users`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create POS user';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update POS user
 */
export async function updatePOSUser(
    id: string,
    data: any
): Promise<{ success: boolean; data?: POSUser; error?: string }> {
    try {
        return await apiRequest(`/pos/pos-users/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update POS user';
        return { success: false, error: errorMessage };
    }
}

/**
 * Search users
 */
export async function searchUsers(
    query: string
): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
        return await apiRequest(`/pos/users/search?query=${encodeURIComponent(query)}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to search users';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create system user
 */
export async function createSystemUser(
    data: any
): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
        return await apiRequest(`/pos/users/create`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create system user';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update system user
 */
export async function updateSystemUser(
    userId: string,
    data: any
): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
        return await apiRequest(`/pos/users/${userId}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update system user';
        return { success: false, error: errorMessage };
    }
}

// ============================================
// KITCHEN & DEPARTMENTS TYPES & API
// ============================================

export interface Kitchen {
    id: string;
    restaurant_id: string;
    name: string;
    code: string;
    description?: string;
    auto_accept_orders: boolean;
    default_prep_time_minutes: number;
    opens_at: string;
    closes_at: string;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface DepartmentPrinterLink {
    department_id: string;
    printer_id: string;
    is_primary: boolean;
    print_order?: number;
    printers?: Printer;
}

export interface KitchenDepartment {
    id: string;
    restaurant_id: string;
    kitchen_id: string;
    name: string;
    code: string;
    description?: string;
    display_order: number;
    color: string;
    auto_print_kot: boolean;
    default_prep_time_minutes: number;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
    printers?: DepartmentPrinterLink[];
}

export interface PrinterDepartmentLink {
    department_id: string;
    printer_id: string;
    is_primary: boolean;
    print_order?: number;
    kitchen_departments?: KitchenDepartment;
}

export interface Printer {
    id: string;
    restaurant_id: string;
    name: string;
    printer_type: 'THERMAL' | 'INKJET' | 'LASER' | 'DOT_MATRIX';
    connection_type: 'NETWORK' | 'USB' | 'BLUETOOTH' | 'SERIAL' | 'WIFI';
    ip_address?: string;
    port?: number;
    mac_address?: string;
    usb_device_path?: string;
    paper_width: number;
    dpi: number;
    print_logo: boolean;
    print_header: boolean;
    print_footer: boolean;
    header_text?: string;
    footer_text?: string;
    font_size: 'SMALL' | 'NORMAL' | 'LARGE';
    bold_item_names: boolean;
    is_kot_printer: boolean;
    is_bill_printer: boolean;
    is_report_printer: boolean;
    is_online: boolean;
    is_default: boolean;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
    departments?: PrinterDepartmentLink[];
}

export interface PrinterInput {
    name: string;
    printer_type: 'THERMAL' | 'INKJET' | 'LASER' | 'DOT_MATRIX';
    connection_type: 'NETWORK' | 'USB' | 'BLUETOOTH' | 'SERIAL' | 'WIFI';
    ip_address?: string;
    port?: number;
    mac_address?: string;
    usb_device_path?: string;
    paper_width?: number;
    dpi?: number;
    print_logo?: boolean;
    print_header?: boolean;
    print_footer?: boolean;
    header_text?: string;
    footer_text?: string;
    font_size?: 'SMALL' | 'NORMAL' | 'LARGE';
    bold_item_names?: boolean;
    is_kot_printer?: boolean;
    is_bill_printer?: boolean;
    is_report_printer?: boolean;
    is_online?: boolean;
    is_default?: boolean;
    is_active?: boolean;
}

/**
 * Get kitchen for restaurant
 */
export async function getKitchenForRestaurant(
    restaurantId: string
): Promise<Kitchen | null> {
    try {
        const response = await apiRequest<{ success: boolean; data?: Kitchen; error?: string }>(`/pos/restaurants/${restaurantId}/kitchen`);
        return response.success && response.data ? response.data : null;
    } catch (error: unknown) {
        console.error('Error fetching kitchen:', error);
        return null;
    }
}

/**
 * Get kitchen for restaurant (returns response object)
 */
export async function getKitchen(
    restaurantId: string
): Promise<{ success: boolean; data?: Kitchen; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/kitchen`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch kitchen';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create or update kitchen for restaurant
 */
export async function upsertKitchen(
    restaurantId: string,
    data: Partial<Kitchen>
): Promise<{ success: boolean; data?: Kitchen; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/kitchen`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to upsert kitchen';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get kitchen departments
 */
export async function getKitchenDepartments(
    restaurantId: string,
    params?: { kitchen_id?: string; is_active?: boolean }
): Promise<{ success: boolean; data?: KitchenDepartment[]; error?: string }> {
    try {
        const queryParams = new URLSearchParams();
        if (params?.kitchen_id) queryParams.append('kitchen_id', params.kitchen_id);
        if (params?.is_active !== undefined) queryParams.append('is_active', params.is_active.toString());

        const query = queryParams.toString();
        return await apiRequest(`/pos/restaurants/${restaurantId}/kitchen-departments${query ? `?${query}` : ''}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch kitchen departments';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create kitchen department
 */
export async function createKitchenDepartment(
    restaurantId: string,
    data: Partial<KitchenDepartment>
): Promise<{ success: boolean; data?: KitchenDepartment; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/kitchen-departments`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create kitchen department';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update kitchen department
 */
export async function updateKitchenDepartment(
    id: string,
    data: Partial<KitchenDepartment>
): Promise<{ success: boolean; data?: KitchenDepartment; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/kitchen-departments/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update kitchen department';
        return { success: false, error: errorMessage };
    }
}

/**
 * Delete kitchen department
 */
export async function deleteKitchenDepartment(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/kitchen-departments/${id}`, {
            method: 'DELETE',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete kitchen department';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get printers
 */
export async function getPrinters(
    restaurantId: string,
    params?: { is_active?: boolean; is_kot_printer?: boolean; is_bill_printer?: boolean }
): Promise<{ success: boolean; data?: Printer[]; error?: string }> {
    try {
        const queryParams = new URLSearchParams();
        if (params?.is_active !== undefined) queryParams.append('is_active', params.is_active.toString());
        if (params?.is_kot_printer !== undefined) queryParams.append('is_kot_printer', params.is_kot_printer.toString());
        if (params?.is_bill_printer !== undefined) queryParams.append('is_bill_printer', params.is_bill_printer.toString());

        const query = queryParams.toString();
        return await apiRequest(`/pos/restaurants/${restaurantId}/printers${query ? `?${query}` : ''}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch printers';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get printer by ID
 */
export async function getPrinterById(
    id: string
): Promise<{ success: boolean; data?: Printer; error?: string }> {
    try {
        return await apiRequest(`/pos/printers/${id}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch printer';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create printer
 */
export async function createPrinter(
    restaurantId: string,
    data: PrinterInput
): Promise<{ success: boolean; data?: Printer; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/printers`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create printer';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update printer
 */
export async function updatePrinter(
    id: string,
    data: Partial<PrinterInput>
): Promise<{ success: boolean; data?: Printer; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/printers/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update printer';
        return { success: false, error: errorMessage };
    }
}

/**
 * Delete printer
 */
export async function deletePrinter(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/printers/${id}`, {
            method: 'DELETE',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete printer';
        return { success: false, error: errorMessage };
    }
}

/**
 * Test printer connection
 */
export async function testPrinter(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/printers/${id}/test`, {
            method: 'POST',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to test printer';
        return { success: false, error: errorMessage };
    }
}

/**
 * Link department to printer
 */
export async function linkDepartmentPrinter(
    departmentId: string,
    data: { printer_id: string; is_primary?: boolean; print_order?: number }
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/kitchen-departments/${departmentId}/printers`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to link printer';
        return { success: false, error: errorMessage };
    }
}

/**
 * Unlink department from printer
 */
export async function unlinkDepartmentPrinter(
    departmentId: string,
    printerId: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/kitchen-departments/${departmentId}/printers/${printerId}`, {
            method: 'DELETE',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to unlink printer';
        return { success: false, error: errorMessage };
    }
}

// ============================================
// TABLE-PRINTER ASSIGNMENT API
// ============================================

export interface TableWithPrinterStatus {
    id: string;
    table_number: string;
    name?: string;
    capacity: number;
    status: string;
    assigned_printer_id: string | null;
    assigned_printer_name: string | null;
    is_assigned_to_current_printer: boolean;
    is_assigned_to_other_printer: boolean;
}

export interface SectionWithTables {
    section_id: string;
    section_name: string;
    section_code?: string;
    area_id: string;
    area_name: string;
    tables: TableWithPrinterStatus[];
}

/**
 * Get tables assigned to a printer, grouped by section
 */
export async function getTablesForPrinter(
    printerId: string
): Promise<{ success: boolean; data?: SectionWithTables[]; error?: string }> {
    try {
        return await apiRequest(`/pos/printers/${printerId}/tables`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch tables for printer';
        return { success: false, error: errorMessage };
    }
}

/**
 * Assign tables to a printer (replaces all existing assignments for this printer and type)
 */
export async function assignTablesToPrinter(
    printerId: string,
    tableIds: string[],
    printerType: 'KOT' | 'BILL' = 'KOT'
): Promise<{ success: boolean; message?: string; data?: { assigned_count: number; printer_type: string }; error?: string }> {
    try {
        return await apiRequest(`/pos/printers/${printerId}/tables`, {
            method: 'POST',
            body: JSON.stringify({ table_ids: tableIds, printer_type: printerType }),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to assign tables to printer';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get all tables for a restaurant with their printer assignment status
 * Used for the table selection popup in printer management
 */
export async function getTablesWithPrinterStatus(
    restaurantId: string,
    forPrinterId?: string,
    printerType: 'KOT' | 'BILL' = 'KOT'
): Promise<{ success: boolean; data?: SectionWithTables[]; error?: string }> {
    try {
        let params = '';
        if (forPrinterId) {
            params = `?for_printer_id=${forPrinterId}&printer_type=${printerType}`;
        }
        return await apiRequest(`/pos/restaurants/${restaurantId}/tables/printer-status${params}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch tables with printer status';
        return { success: false, error: errorMessage };
    }
}

/**
 * Remove all table assignments from a printer
 */
export async function removeAllTablesFromPrinter(
    printerId: string,
    printerType: 'KOT' | 'BILL' = 'KOT'
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/printers/${printerId}/tables?printer_type=${printerType}`, {
            method: 'DELETE',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to remove tables from printer';
        return { success: false, error: errorMessage };
    }
}


// ============================================
// TABLES TYPES & API
// ============================================

export interface RestaurantArea {
    id: string;
    restaurant_id: string;
    name: string;
    code?: string;
    description?: string;
    floor_number?: number;
    display_order: number;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
    sections?: RestaurantSection[];
}

export interface RestaurantSection {
    id: string;
    restaurant_id: string;
    area_id: string;
    name: string;
    code?: string;
    description?: string;
    display_order: number;
    is_ac: boolean;
    is_smoking_allowed: boolean;
    is_outdoor: boolean;
    price_markup_percentage: number;
    total_tables: number;
    total_capacity: number;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
    tables?: RestaurantTable[];
}

export interface RestaurantTable {
    id: string;
    restaurant_id: string;
    area_id: string;
    section_id: string;
    table_number: string;
    name?: string;
    capacity: number;
    min_capacity: number;
    shape: 'SQUARE' | 'ROUND' | 'RECTANGULAR' | 'OVAL';
    position_x: number;
    position_y: number;
    width: number;
    height: number;
    rotation: number;
    status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'BILLING' | 'PRINTED' | 'CLEANING' | 'BLOCKED';
    current_order_id?: string;
    current_covers: number;
    display_order: number;
    occupied_at?: string;
    assigned_waiter_id?: string;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
}

/**
 * Get all tables for a restaurant
 */
// ============================================
// NOTES MASTER API
// ============================================

export interface Note {
    id: string;
    restaurant_id: string;
    content: string;
    display_order: number;
    is_active: boolean;
    created_at?: string;
    updated_at?: string;
}

/**
 * Get notes for a restaurant
 */
export async function getNotes(
    restaurantId: string,
    params?: { search?: string; is_active?: boolean }
): Promise<{ success: boolean; data?: Note[]; error?: string }> {
    try {
        const queryParams = new URLSearchParams();
        if (params?.search) queryParams.append('search', params.search);
        if (params?.is_active !== undefined) queryParams.append('is_active', params.is_active.toString());

        const query = queryParams.toString();
        return await apiRequest(`/pos/restaurants/${restaurantId}/notes${query ? `?${query}` : ''}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch notes';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create a new note
 */
export async function createNote(
    restaurantId: string,
    data: { content: string; display_order?: number; is_active?: boolean }
): Promise<{ success: boolean; data?: Note; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/notes`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create note';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update a note
 */
export async function updateNote(
    id: string,
    data: { content?: string; display_order?: number; is_active?: boolean }
): Promise<{ success: boolean; data?: Note; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/notes/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update note';
        return { success: false, error: errorMessage };
    }
}

/**
 * Delete a note
 */
export async function deleteNote(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/notes/${id}`, {
            method: 'DELETE',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete note';
        return { success: false, error: errorMessage };
    }
}


/**
 * Get complete hierarchy: Floors → Areas → Sections → Tables
 * Returns nested structure grouped by floor_number
 */
export async function getTablesHierarchy(
    restaurantId: string,
    filters?: {
        is_active?: boolean;
        area_id?: string;
        area_code?: string;
        section_id?: string;
        section_code?: string;
        table_status?: string;
        table_id?: string;
        floor_number?: number;
        /** When true, appends cache-busting param so refresh always gets fresh data */
        cacheBust?: boolean;
    }
): Promise<{
    success: boolean;
    data?: Array<{
        floor_number: number;
        floor_name: string;
        areas: Array<{
            id: string;
            name: string;
            code?: string;
            display_order: number;
            floor_number: number;
            sections: Array<{
                id: string;
                name: string;
                code?: string;
                display_order: number;
                tables: RestaurantTable[];
            }>;
        }>;
    }>;
    error?: string
}> {
    try {
        const queryParams = new URLSearchParams();
        if (filters?.is_active !== undefined) queryParams.append('is_active', String(filters.is_active));
        if (filters?.area_id) queryParams.append('area_id', filters.area_id);
        if (filters?.area_code) queryParams.append('area_code', filters.area_code);
        if (filters?.section_id) queryParams.append('section_id', filters.section_id);
        if (filters?.section_code) queryParams.append('section_code', filters.section_code);
        if (filters?.table_status) queryParams.append('table_status', filters.table_status);
        if (filters?.table_id) queryParams.append('table_id', filters.table_id);
        if (filters?.floor_number !== undefined) queryParams.append('floor_number', String(filters.floor_number));
        if (filters?.cacheBust) queryParams.append('_t', String(Date.now()));

        const queryString = queryParams.toString();
        const url = `/pos/restaurants/${restaurantId}/tables/hierarchy${queryString ? `?${queryString}` : ''}`;

        return await apiRequest(url);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch tables hierarchy';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get all areas for a restaurant
 */
export async function getAreas(
    restaurantId: string
): Promise<{ success: boolean; data?: RestaurantArea[]; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/areas`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch areas';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get area by ID
 */
export async function getAreaById(
    id: string
): Promise<{ success: boolean; data?: RestaurantArea; error?: string }> {
    try {
        return await apiRequest(`/pos/areas/${id}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch area';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create area
 */
export async function createArea(
    restaurantId: string,
    data: Partial<RestaurantArea>
): Promise<{ success: boolean; data?: RestaurantArea; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/areas`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create area';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update area
 */
export async function updateArea(
    id: string,
    data: Partial<RestaurantArea>
): Promise<{ success: boolean; data?: RestaurantArea; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/areas/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update area';
        return { success: false, error: errorMessage };
    }
}

/**
 * Delete area
 */
export async function deleteArea(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/areas/${id}`, {
            method: 'DELETE',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete area';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get all sections for an area
 */
export async function getSections(
    restaurantId: string,
    areaId: string
): Promise<{ success: boolean; data?: RestaurantSection[]; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/areas/${areaId}/sections`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch sections';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get section by ID
 */
export async function getSectionById(
    id: string
): Promise<{ success: boolean; data?: RestaurantSection; error?: string }> {
    try {
        return await apiRequest(`/pos/sections/${id}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch section';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create section
 */
export async function createSection(
    restaurantId: string,
    areaId: string,
    data: Partial<RestaurantSection>
): Promise<{ success: boolean; data?: RestaurantSection; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/areas/${areaId}/sections`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create section';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update section
 */
export async function updateSection(
    id: string,
    data: Partial<RestaurantSection>
): Promise<{ success: boolean; data?: RestaurantSection; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/sections/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update section';
        return { success: false, error: errorMessage };
    }
}

/**
 * Delete section
 */
export async function deleteSection(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/sections/${id}`, {
            method: 'DELETE',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete section';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get all tables for a specific section
 */
export async function getTablesBySection(
    restaurantId: string,
    areaId: string,
    sectionId: string
): Promise<{ success: boolean; data?: RestaurantTable[]; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/areas/${areaId}/sections/${sectionId}/tables`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch tables';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get table by ID
 */
export async function getTableById(
    id: string
): Promise<{ success: boolean; data?: RestaurantTable; error?: string }> {
    try {
        return await apiRequest(`/pos/tables/${id}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch table';
        return { success: false, error: errorMessage };
    }
}

/**
 * Create table
 */
export async function createTable(
    restaurantId: string,
    areaId: string,
    sectionId: string,
    data: Partial<RestaurantTable>
): Promise<{ success: boolean; data?: RestaurantTable; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/areas/${areaId}/sections/${sectionId}/tables`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create table';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update table
 */
export async function updateTable(
    id: string,
    data: Partial<RestaurantTable>
): Promise<{ success: boolean; data?: RestaurantTable; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/tables/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update table';
        return { success: false, error: errorMessage };
    }
}

/**
 * Delete table
 */
export async function deleteTable(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        return await apiRequest(`/pos/tables/${id}`, {
            method: 'DELETE',
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete table';
        return { success: false, error: errorMessage };
    }
}

// ============================================
// MENU CATEGORIES TYPES & API
// ============================================

export interface MenuCategory {
    id: string;
    restaurant_id: string;
    department_id?: string;
    name: string;
    code?: string;
    description?: string;
    image_url?: string;
    display_order: number;
    is_food: boolean;
    is_veg: boolean;
    available_from?: string;
    available_until?: string;
    available_days?: string[];
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
    items?: MenuItem[];
}

export interface MenuCategoryInput {
    name: string;
    code?: string;
    description?: string;
    image_url?: string;
    display_order?: number;
    department_id?: string;
    is_food?: boolean;
    is_veg?: boolean;
    available_from?: string;
    available_until?: string;
    available_days?: string[];
    is_active?: boolean;
}

export interface MenuCategoriesResponse {
    success: boolean;
    data?: MenuCategory[];
    error?: string;
}

export interface MenuCategoryResponse {
    success: boolean;
    data?: MenuCategory;
    message?: string;
    error?: string;
}

/**
 * Get all menu categories for a restaurant
 */
export async function getMenuCategories(
    restaurantId: string,
    params?: { is_active?: boolean; department_id?: string }
): Promise<MenuCategoriesResponse> {
    const queryParams = new URLSearchParams();
    if (params?.is_active !== undefined) queryParams.append('is_active', params.is_active.toString());
    if (params?.department_id) queryParams.append('department_id', params.department_id);

    const query = queryParams.toString();
    return apiRequest(`/pos/restaurants/${restaurantId}/menu-categories${query ? `?${query}` : ''}`);
}

/**
 * Get menu category by ID
 */
export async function getMenuCategoryById(id: string): Promise<MenuCategoryResponse> {
    return apiRequest(`/pos/menu-categories/${id}`);
}

/**
 * Create menu category
 */
export async function createMenuCategory(
    restaurantId: string,
    data: MenuCategoryInput
): Promise<MenuCategoryResponse> {
    return apiRequest(`/pos/restaurants/${restaurantId}/menu-categories`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

/**
 * Update menu category
 */
export async function updateMenuCategory(
    id: string,
    data: Partial<MenuCategoryInput>
): Promise<MenuCategoryResponse> {
    return apiRequest(`/pos/menu-categories/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

/**
 * Delete menu category
 */
export async function deleteMenuCategory(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    return apiRequest(`/pos/menu-categories/${id}`, {
        method: 'DELETE',
    });
}

// ============================================
// MENU ITEMS TYPES & API
// ============================================

export interface MenuItem {
    id: string;
    restaurant_id: string;
    category_id: string;
    department_id?: string; // Legacy: kept for backward compatibility
    department_ids?: string[]; // New: array of department IDs (many-to-many)
    departments?: Array<{ id: string; name: string }>; // Populated departments
    name: string;
    short_name?: string;
    code?: string;
    description?: string;
    notes?: string; // Default notes for the menu item
    image_url?: string;
    base_price: number;
    cost_price?: number;
    // Note: gst_percentage and is_gst_inclusive are now at restaurant level
    hsn_code?: string;
    food_type: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG'; // Replaces is_veg boolean
    is_bestseller: boolean;
    is_new: boolean;
    is_recommended: boolean;
    preparation_time_minutes: number;
    allergens?: string[];
    calories?: number;
    tags?: string[];
    display_order: number;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
    category?: MenuCategory;
    variants?: ItemVariant[];
    addons?: ItemAddonMapping[];
}

export interface MenuItemInput {
    category_id: string;
    name: string;
    short_name?: string;
    code?: string;
    description?: string;
    image_url?: string;
    base_price: number;
    cost_price?: number;
    // Note: gst_percentage and is_gst_inclusive are now at restaurant level
    hsn_code?: string;
    department_id?: string; // Legacy: kept for backward compatibility
    department_ids?: string[]; // New: array of department IDs (many-to-many)
    food_type?: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG'; // Replaces is_veg boolean
    is_bestseller?: boolean;
    is_new?: boolean;
    is_recommended?: boolean;
    preparation_time_minutes?: number;
    allergens?: string[];
    calories?: number;
    tags?: string[];
    display_order?: number;
    is_active?: boolean;
}

export interface MenuItemsResponse {
    success: boolean;
    data?: MenuItem[];
    error?: string;
}

export interface MenuItemResponse {
    success: boolean;
    data?: MenuItem;
    message?: string;
    error?: string;
}

/**
 * Get all menu items for a restaurant or category
 */
export async function getMenuItems(
    restaurantId: string,
    params?: { category_id?: string; is_active?: boolean; department_id?: string }
): Promise<MenuItemsResponse> {
    const queryParams = new URLSearchParams();
    if (params?.category_id) queryParams.append('category_id', params.category_id);
    if (params?.is_active !== undefined) queryParams.append('is_active', params.is_active.toString());
    if (params?.department_id) queryParams.append('department_id', params.department_id);

    const query = queryParams.toString();
    return apiRequest(`/pos/restaurants/${restaurantId}/menu-items${query ? `?${query}` : ''}`);
}

/**
 * Get menu item by ID
 */
export async function getMenuItemById(id: string): Promise<MenuItemResponse> {
    return apiRequest(`/pos/menu-items/${id}`);
}

/**
 * Create menu item
 */
export async function createMenuItem(
    restaurantId: string,
    data: MenuItemInput
): Promise<MenuItemResponse> {
    return apiRequest(`/pos/restaurants/${restaurantId}/menu-items`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

/**
 * Update menu item
 */
export async function updateMenuItem(
    id: string,
    data: Partial<MenuItemInput>
): Promise<MenuItemResponse> {
    return apiRequest(`/pos/menu-items/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

/**
 * Delete menu item
 */
export async function deleteMenuItem(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    return apiRequest(`/pos/menu-items/${id}`, {
        method: 'DELETE',
    });
}

/**
 * Bulk update department assignments for multiple menu items
 */
export async function bulkUpdateDepartmentAssignments(
    restaurantId: string,
    assignments: Array<{ item_id: string; department_ids: string[] }>
): Promise<{
    success: boolean;
    message?: string;
    error?: string;
    data?: {
        successful: number;
        failed: number;
        results: Array<{ item_id: string; success: boolean }>;
        errors?: Array<{ item_id: string; error: string }>;
    };
}> {
    return apiRequest(`/pos/restaurants/${restaurantId}/menu-items/bulk-update-departments`, {
        method: 'POST',
        body: JSON.stringify({ assignments }),
    });
}

/**
 * Upload menu item image
 */
export async function uploadMenuItemImage(
    restaurantId: string,
    file: File
): Promise<{ success: boolean; data?: { image_url: string; file_path: string }; error?: string }> {
    try {
        const formData = new FormData();
        formData.append('image', file);

        // Get auth token using the same method as apiRequest
        const { supabase } = await import('@/integrations/supabase/client');
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;

        if (!token) {
            return { success: false, error: 'No authentication token found' };
        }

        const API_BASE_URL = import.meta.env.VITE_BACKEND_URL || 'https://backend.meadowdejalsa.in/api';
        const response = await fetch(`${API_BASE_URL}/pos/restaurants/${restaurantId}/menu-items/upload-image`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
            },
            body: formData,
        });

        const data = await response.json();
        return data;
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to upload image';
        return { success: false, error: errorMessage };
    }
}

/**
 * Upload menu category image
 */
export async function uploadMenuCategoryImage(
    restaurantId: string,
    file: File
): Promise<{ success: boolean; data?: { image_url: string; file_path: string }; error?: string }> {
    try {
        const formData = new FormData();
        formData.append('image', file);

        // Get auth token using the same method as apiRequest
        const { supabase } = await import('@/integrations/supabase/client');
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;

        if (!token) {
            return { success: false, error: 'No authentication token found' };
        }

        const API_BASE_URL = import.meta.env.VITE_BACKEND_URL || 'https://backend.meadowdejalsa.in/api';
        const response = await fetch(`${API_BASE_URL}/pos/restaurants/${restaurantId}/menu-categories/upload-image`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
            },
            body: formData,
        });

        const data = await response.json();
        return data;
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to upload image';
        return { success: false, error: errorMessage };
    }
}

// ============================================
// ITEM VARIANTS TYPES & API
// ============================================

export interface ItemVariant {
    id: string;
    item_id: string;
    name: string;
    variant_type: 'SIZE' | 'PORTION' | 'STYLE' | 'QUANTITY' | 'OTHER';
    price: number;
    cost_price?: number;
    display_order: number;
    is_default: boolean;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface ItemVariantInput {
    name: string;
    variant_type?: 'SIZE' | 'PORTION' | 'STYLE' | 'QUANTITY' | 'OTHER';
    price: number;
    cost_price?: number;
    display_order?: number;
    is_default?: boolean;
    is_active?: boolean;
}

export interface ItemVariantsResponse {
    success: boolean;
    data?: ItemVariant[];
    error?: string;
}

export interface ItemVariantResponse {
    success: boolean;
    data?: ItemVariant;
    message?: string;
    error?: string;
}

/**
 * Get all variants for a menu item
 */
export async function getItemVariants(itemId: string): Promise<ItemVariantsResponse> {
    return apiRequest(`/pos/menu-items/${itemId}/variants`);
}

/**
 * Create item variant
 */
export async function createItemVariant(
    itemId: string,
    data: ItemVariantInput
): Promise<ItemVariantResponse> {
    return apiRequest(`/pos/menu-items/${itemId}/variants`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

/**
 * Update item variant
 */
export async function updateItemVariant(
    id: string,
    data: Partial<ItemVariantInput>
): Promise<ItemVariantResponse> {
    return apiRequest(`/pos/item-variants/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

/**
 * Delete item variant
 */
export async function deleteItemVariant(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    return apiRequest(`/pos/item-variants/${id}`, {
        method: 'DELETE',
    });
}

// ============================================
// ITEM ADDONS TYPES & API
// ============================================

export interface ItemAddon {
    id: string;
    restaurant_id: string;
    name: string;
    description?: string;
    price: number;
    applicable_categories?: string[];
    applicable_items?: string[];
    addon_type: 'TOPPING' | 'SIDE' | 'EXTRA' | 'UPGRADE' | 'OTHER';
    max_quantity: number;
    is_active: boolean;
    is_deleted: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface ItemAddonInput {
    name: string;
    description?: string;
    price: number;
    applicable_categories?: string[];
    applicable_items?: string[];
    addon_type?: 'TOPPING' | 'SIDE' | 'EXTRA' | 'UPGRADE' | 'OTHER';
    max_quantity?: number;
    is_active?: boolean;
}

export interface ItemAddonMapping {
    id: string;
    item_id: string;
    addon_id: string;
    is_default: boolean;
    is_required: boolean;
    created_at?: string;
    addons?: ItemAddon;
}

export interface ItemAddonsResponse {
    success: boolean;
    data?: ItemAddon[];
    error?: string;
}

export interface ItemAddonResponse {
    success: boolean;
    data?: ItemAddon;
    message?: string;
    error?: string;
}

/**
 * Get all addons for a restaurant
 */
export async function getItemAddons(
    restaurantId: string,
    params?: { is_active?: boolean; addon_type?: string }
): Promise<ItemAddonsResponse> {
    const queryParams = new URLSearchParams();
    if (params?.is_active !== undefined) queryParams.append('is_active', params.is_active.toString());
    if (params?.addon_type) queryParams.append('addon_type', params.addon_type);

    const query = queryParams.toString();
    return apiRequest(`/pos/restaurants/${restaurantId}/addons${query ? `?${query}` : ''}`);
}

/**
 * Get addon by ID
 */
export async function getItemAddonById(id: string): Promise<ItemAddonResponse> {
    return apiRequest(`/pos/addons/${id}`);
}

/**
 * Create item addon
 */
export async function createItemAddon(
    restaurantId: string,
    data: ItemAddonInput
): Promise<ItemAddonResponse> {
    return apiRequest(`/pos/restaurants/${restaurantId}/addons`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

/**
 * Update item addon
 */
export async function updateItemAddon(
    id: string,
    data: Partial<ItemAddonInput>
): Promise<ItemAddonResponse> {
    return apiRequest(`/pos/addons/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

/**
 * Delete item addon
 */
export async function deleteItemAddon(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    return apiRequest(`/pos/addons/${id}`, {
        method: 'DELETE',
    });
}

/**
 * Link addon to menu item
 */
export async function linkItemAddon(
    itemId: string,
    data: { addon_id: string; is_default?: boolean; is_required?: boolean }
): Promise<{ success: boolean; message?: string; data?: ItemAddonMapping; error?: string }> {
    return apiRequest(`/pos/menu-items/${itemId}/addons`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

/**
 * Get captains and waiters for a restaurant
 */
export async function getCaptainsAndWaiters(
    restaurantId: string
): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/captains-waiters`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch captains and waiters';
        return { success: false, error: errorMessage };
    }
}

/**
 * Unlink addon from menu item
 */
export async function unlinkItemAddon(
    itemId: string,
    addonId: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    return apiRequest(`/pos/menu-items/${itemId}/addons/${addonId}`, {
        method: 'DELETE',
    });
}

// ============================================
// KOT MANAGEMENT APIs
// ============================================

/**
 * Add items to existing order and generate new KOT
 */
export async function addItemsToOrder(
    orderId: string,
    items: any[],
    options?: {
        generate_kot?: boolean;
        print_kot?: boolean;
        kot_comment?: string; // KOT-specific comment/notes
        tax_amount?: number;
        tax_breakdown?: Array<{
            id: string;
            title: string;
            tax_type: 'FORWARD' | 'BACKWARD';
            type: 'PERCENTAGE' | 'FIXED';
            rate: number;
            amount: number;
        }>;
        subtotal?: number;
        discount_amount?: number;
        discount_percentage?: number;
        discount_reason?: string;
        discount_code?: string;
        total_amount?: number;
        // Customer details update options
        customer_name?: string | null;
        customer_phone?: string | null;
        customer_email?: string | null;
        customer_address?: string | null;
        customer_gst?: string | null;
        is_gst_bill?: boolean;
        captain_id?: string | null;
        number_of_person?: number;
        notes?: string | null;
        split_person_name?: string;
        birthday?: string;
        anniversary?: string;
        clear_customer_fields?: boolean;
    },
    userId?: string
): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
        const headers: Record<string, string> = {};
        if (userId) {
            headers['X-User-Id'] = userId;
        }
        return await apiRequest(`/orders/orders/${orderId}/items`, {
            method: 'POST',
            body: JSON.stringify({
                items,
                generate_kot: options?.generate_kot ?? true,
                print_kot: options?.print_kot ?? true,
                kot_comment: options?.kot_comment,
                tax_amount: options?.tax_amount,
                tax_breakdown: options?.tax_breakdown,
                subtotal: options?.subtotal,
                discount_amount: options?.discount_amount,
                discount_percentage: options?.discount_percentage,
                discount_reason: options?.discount_reason,
                discount_code: options?.discount_code,
                total_amount: options?.total_amount,
                // Customer details
                customer_name: options?.customer_name,
                customer_phone: options?.customer_phone,
                customer_email: options?.customer_email,
                customer_address: options?.customer_address,
                customer_gst: options?.customer_gst,
                is_gst_bill: options?.is_gst_bill,
                captain_id: options?.captain_id,
                number_of_person: options?.number_of_person,
                notes: options?.notes,
                split_person_name: options?.split_person_name,
                birthday: options?.birthday,
                anniversary: options?.anniversary,
                clear_customer_fields: options?.clear_customer_fields
            }),
            headers
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to add items to order';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get all KOTs for an order
 */
export async function getOrderKOTs(
    orderId: string
): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
        return await apiRequest(`/orders/orders/${orderId}/kots`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch order KOTs';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get order summary with combined items
 */
export async function getOrderSummary(
    orderId: string
): Promise<{ success: boolean; data?: { order: any; items: any[]; combinedItems: any[]; kots: any[]; totals: any }; error?: string }> {
    try {
        return await apiRequest(`/orders/orders/${orderId}/summary`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch order summary';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update order discount fields
 */
export async function updateOrderDiscount(
    orderId: string,
    discountData: {
        discount_amount: number;
        discount_percentage?: number;
        discount_reason?: string;
        discount_code?: string;
    }
): Promise<{ success: boolean; error?: string }> {
    try {
        return await apiRequest(`/orders/orders/${orderId}/discount`, {
            method: 'PUT',
            body: JSON.stringify(discountData),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update order discount';
        return { success: false, error: errorMessage };
    }
}

/**
 * Update KOT items
 */
export async function updateKOT(
    kotId: string,
    items: any[],
    reprint: boolean = true,
    source: 'POS_TERMINAL' | 'VIEW_KOT' = 'VIEW_KOT'
): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
        console.log(`🌐 posApi.updateKOT called with source: ${source}`);
        return await apiRequest(`/kots/${kotId}`, {
            method: 'PUT',
            body: JSON.stringify({ items, reprint, source }),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update KOT';
        return { success: false, error: errorMessage };
    }
}

/**
 * Cancel order item (complete deletion)
 */
export async function cancelOrderItem(
    itemId: string,
    reason: string,
    cancelledBy?: string,
    notes?: string,
    cancelAllMatching?: boolean
): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
        return await apiRequest(`/orders/order-items/${itemId}/cancel`, {
            method: 'POST',
            body: JSON.stringify({
                reason,
                cancelled_by: cancelledBy,
                notes,
                cancel_all_matching: cancelAllMatching
            }),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to cancel item';
        return { success: false, error: errorMessage };
    }
}

/**
 * Reduce order item quantity
 */
export async function reduceOrderItemQuantity(
    itemId: string,
    newQuantity: number,
    reason: string,
    notes?: string
): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
        return await apiRequest(`/orders/order-items/${itemId}/reduce`, {
            method: 'PUT',
            body: JSON.stringify({ new_quantity: newQuantity, reason, notes }),
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to reduce item quantity';
        return { success: false, error: errorMessage };
    }
}

/**
 * Get cancel reasons for restaurant
 */
export async function getCancelReasons(
    restaurantId: string
): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
        return await apiRequest(`/orders/restaurants/${restaurantId}/cancel-reasons`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch cancel reasons';
        return { success: false, error: errorMessage };
    }
}

// ============================================
// ANALYTICS API
// ============================================

export interface AnalyticsSummary {
    kpis: {
        totalRevenue: number;
        billedRevenue: number;
        unbilledRevenue: number;
        netRevenue: number;
        totalTax: number;
        totalSubtotal: number;
        totalOrders: number;
        totalBills: number;
        billedOrders: number;
        printedOrders: number;
        unbilledOrders: number;
        avgOrderValue: number;
        tableTurnover: number;
        totalDiscount: number;
        totalCovers: number;
        revenuePerCover: number;
        peakHour: string;
    };
    comparison: {
        revenueChange: number;
        ordersChange: number;
        avgOrderChange: number;
    };
    orderTypeBreakdown: {
        type: string;
        label: string;
        orders: number;
        revenue: number;
        percentage: number;
        color: string;
    }[];
    hourlyTrend: { hour: string; orders: number; revenue: number }[];
    dailySales: { date: string; label: string; orders: number; revenue: number }[];
    topItems: { name: string; orders: number; revenue: number; percentage: number; itemId?: string }[];
    bottomItems: { name: string; orders: number; revenue: number; percentage: number }[];
    categoryBreakdown: { name: string; orders: number; revenue: number; color: string }[];
    paymentMethods: { name: string; amount: number; value: number; color: string }[];
    staffLeaderboard: { name: string; orders: number; revenue: number; billsSettled: number }[];
    cancellations: {
        totalCancelledQty: number;
        totalCancelledValue: number;
        cancelRate: number;
        topReasons: { reason: string; count: number }[];
        topItems: { name: string; count: number; value: number }[];
    };
    discounts: {
        totalDiscount: number;
        discountRate: number;
        ordersWithDiscount: number;
        topReasons: { reason: string; count: number; total: number }[];
    };
    kitchen: {
        avgPrepTimeMin: number;
        completedOrders: number;
        pendingOrders: number;
        activelyPreparing: number;
        departmentMetrics: {
            name: string;
            totalTickets: number;
            servedTickets: number;
            avgTurnMin: number;
        }[];
    };
}

/**
 * Get full analytics dashboard summary for a restaurant.
 * Primary data from pos_bills (billed orders) + pos_orders (unbilled/active orders).
 */
export async function getAnalyticsSummary(
    restaurantId: string,
    startDate: string,
    endDate: string
): Promise<{ success: boolean; data?: AnalyticsSummary; error?: string }> {
    try {
        return await apiRequest(
            `/orders/restaurants/${restaurantId}/analytics/summary?start_date=${startDate}&end_date=${endDate}`
        );
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch analytics';
        return { success: false, error: errorMessage };
    }
}

