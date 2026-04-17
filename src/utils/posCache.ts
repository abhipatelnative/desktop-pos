/**
 * POS Cache Utility
 * 
 * Manages localStorage caching for POS data (tables, menu, etc.)
 * to reduce API calls and improve performance.
 */

// Cache duration constants (in milliseconds)
const CACHE_DURATION = {
    TABLES: 5 * 60 * 1000,      // 5 minutes for tables (status changes frequently)
    MENU: 2 * 60 * 60 * 1000,   // 2 hours for menu data
    CATEGORIES: 2 * 60 * 60 * 1000, // 2 hours for categories
};

// Cache keys
const CACHE_KEYS = {
    TABLES_HIERARCHY: (restaurantId: string) => `pos_cache_tables_${restaurantId}`,
    BILLING_ORDERS: (restaurantId: string) => `pos_cache_billing_${restaurantId}`,
    MENU_CATEGORIES: (restaurantId: string) => `pos_cache_categories_${restaurantId}`,
    MENU_ITEMS: (restaurantId: string) => `pos_cache_menu_items_${restaurantId}`,
    CACHE_TIMESTAMP: (restaurantId: string, type: string) => `pos_cache_timestamp_${type}_${restaurantId}`,
};

// Types
export interface CachedData<T> {
    data: T;
    timestamp: number;
    restaurantId: string;
}

export interface TableHierarchy {
    areas: Array<{
        id: string;
        name: string;
        floor_number?: number;
        display_order?: number;
        sections: Array<{
            id: string;
            name: string;
            code?: string;
            display_order?: number;
            tables: Array<{
                id: string;
                table_number: string;
                capacity: number;
                status: string;
                display_order?: number;
                occupied_at?: string;
                current_covers?: number;
                current_order_id?: string;
                current_order?: {
                    id: string;
                    total_amount: number;
                };
            }>;
        }>;
    }>;
}

export interface MenuCategoryCache {
    id: string;
    name: string;
    display_order: number;
    is_active: boolean;
    department_id?: string;
}

export interface MenuItemCache {
    id: string;
    name: string;
    category_id: string;
    base_price: number;
    is_active: boolean;
    is_available: boolean;
    display_order: number;
    image_url?: string;
    description?: string;
    department_id?: string;
    addons?: Array<{ addon_id: string }>;
}

// ============================================
// CACHE UTILITIES
// ============================================

/**
 * Check if cache is valid (not expired)
 */
export const isCacheValid = (timestamp: number, duration: number): boolean => {
    return Date.now() - timestamp < duration;
};

/**
 * Get cached data from localStorage
 */
export const getCachedData = <T>(key: string): CachedData<T> | null => {
    try {
        const cached = localStorage.getItem(key);
        if (!cached) return null;
        return JSON.parse(cached) as CachedData<T>;
    } catch (error) {
        console.error(`Error reading cache for ${key}:`, error);
        return null;
    }
};

/**
 * Set cached data in localStorage
 */
export const setCachedData = <T>(key: string, data: T, restaurantId: string): void => {
    try {
        const cacheData: CachedData<T> = {
            data,
            timestamp: Date.now(),
            restaurantId,
        };
        localStorage.setItem(key, JSON.stringify(cacheData));
        
    } catch (error) {
        console.error(`Error setting cache for ${key}:`, error);
        // If quota exceeded, clear old caches
        if (error instanceof DOMException && error.name === 'QuotaExceededError') {
            clearAllPOSCache();
        }
    }
};

/**
 * Clear cache for a specific key
 */
export const clearCache = (key: string): void => {
    try {
        localStorage.removeItem(key);
        
    } catch (error) {
        console.error(`Error clearing cache for ${key}:`, error);
    }
};

/**
 * Clear all POS caches for a restaurant
 */
export const clearRestaurantCache = (restaurantId: string): void => {
    const keys = [
        CACHE_KEYS.TABLES_HIERARCHY(restaurantId),
        CACHE_KEYS.BILLING_ORDERS(restaurantId),
        CACHE_KEYS.MENU_CATEGORIES(restaurantId),
        CACHE_KEYS.MENU_ITEMS(restaurantId),
    ];
    keys.forEach(key => clearCache(key));
    
};

/**
 * Clear all POS caches
 */
export const clearAllPOSCache = (): void => {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('pos_cache_')) {
            keysToRemove.push(key);
        }
    }
    keysToRemove.forEach(key => localStorage.removeItem(key));
    
};

// ============================================
// TABLES CACHE
// ============================================

/**
 * Get cached tables hierarchy
 */
export const getCachedTablesHierarchy = (restaurantId: string): TableHierarchy | null => {
    const cacheKey = CACHE_KEYS.TABLES_HIERARCHY(restaurantId);
    const cached = getCachedData<TableHierarchy>(cacheKey);

    if (cached && cached.restaurantId === restaurantId && isCacheValid(cached.timestamp, CACHE_DURATION.TABLES)) {
        
        return cached.data;
    }

    return null;
};

/**
 * Set tables hierarchy cache
 */
export const setCachedTablesHierarchy = (restaurantId: string, data: TableHierarchy): void => {
    const cacheKey = CACHE_KEYS.TABLES_HIERARCHY(restaurantId);
    setCachedData(cacheKey, data, restaurantId);
};

/**
 * Get cache age in minutes for tables
 */
export const getTablesCacheAge = (restaurantId: string): number | null => {
    const cacheKey = CACHE_KEYS.TABLES_HIERARCHY(restaurantId);
    const cached = getCachedData<TableHierarchy>(cacheKey);
    if (cached) {
        return Math.floor((Date.now() - cached.timestamp) / 60000);
    }
    return null;
};

/**
 * Update a single table's status in the cache (for socket updates)
 * Returns the updated hierarchy if successful, null otherwise
 */
export const updateTableInCache = (
    restaurantId: string,
    tableId: string,
    updates: Partial<{
        status: string;
        current_order_id?: string | null;
        occupied_at?: string | null;
        current_covers?: number;
        current_order?: { id: string; total_amount: number } | null;
    }>
): TableHierarchy | null => {
    const cacheKey = CACHE_KEYS.TABLES_HIERARCHY(restaurantId);
    const cached = getCachedData<TableHierarchy>(cacheKey);

    if (!cached) {
        
        return null;
    }

    // Only apply defined fields so socket partial payloads don't wipe occupied_at/current_order
    const definedUpdates = Object.fromEntries(
        Object.entries(updates).filter(([, v]) => v !== undefined)
    ) as Partial<typeof updates>;
    

    let tableFound = false;
    const updatedHierarchy: TableHierarchy = {
        areas: cached.data.areas.map(area => ({
            ...area,
            sections: area.sections.map(section => ({
                ...section,
                tables: section.tables.map(table => {
                    if (table.id === tableId) {
                        tableFound = true;
                        return {
                            ...table,
                            ...definedUpdates,
                            current_order: updates.current_order !== undefined
                                ? updates.current_order
                                : table.current_order
                        };
                    }
                    return table;
                })
            }))
        }))
    };

    if (tableFound) {
        // Update cache with new data and current timestamp
        setCachedData(cacheKey, updatedHierarchy, restaurantId);
        
        return updatedHierarchy;
    }

    
    return null;
};

/**
 * Get tables hierarchy from cache (skip validity check - always return if exists)
 * Used for instant loading on page navigation
 */
export const getCachedTablesHierarchyImmediate = (restaurantId: string): TableHierarchy | null => {
    const cacheKey = CACHE_KEYS.TABLES_HIERARCHY(restaurantId);
    const cached = getCachedData<TableHierarchy>(cacheKey);

    if (cached && cached.restaurantId === restaurantId) {
        
        return cached.data;
    }

    return null;
};

// ============================================
// BILLING ORDERS CACHE
// ============================================

export interface BillingOrderCache {
    id: string;
    original_order_id: string;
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

/**
 * Get cached billing orders (immediate, no validity check)
 */
export const getCachedBillingOrders = (restaurantId: string): BillingOrderCache[] | null => {
    const cacheKey = CACHE_KEYS.BILLING_ORDERS(restaurantId);
    const cached = getCachedData<BillingOrderCache[]>(cacheKey);

    if (cached && cached.restaurantId === restaurantId) {
        
        return cached.data;
    }

    return null;
};

/**
 * Set billing orders cache
 */
export const setCachedBillingOrders = (restaurantId: string, data: BillingOrderCache[]): void => {
    const cacheKey = CACHE_KEYS.BILLING_ORDERS(restaurantId);
    setCachedData(cacheKey, data, restaurantId);
};

// ============================================
// MENU CATEGORIES CACHE
// ============================================

/**
 * Get cached menu categories
 */
export const getCachedMenuCategories = (restaurantId: string): MenuCategoryCache[] | null => {
    const cacheKey = CACHE_KEYS.MENU_CATEGORIES(restaurantId);
    const cached = getCachedData<MenuCategoryCache[]>(cacheKey);

    if (cached && cached.restaurantId === restaurantId && isCacheValid(cached.timestamp, CACHE_DURATION.CATEGORIES)) {
        
        return cached.data;
    }

    return null;
};

/**
 * Set menu categories cache
 */
export const setCachedMenuCategories = (restaurantId: string, data: MenuCategoryCache[]): void => {
    const cacheKey = CACHE_KEYS.MENU_CATEGORIES(restaurantId);
    setCachedData(cacheKey, data, restaurantId);
};

// ============================================
// MENU ITEMS CACHE
// ============================================

/**
 * Get cached menu items (all items for restaurant)
 */
export const getCachedMenuItems = (restaurantId: string): MenuItemCache[] | null => {
    const cacheKey = CACHE_KEYS.MENU_ITEMS(restaurantId);
    const cached = getCachedData<MenuItemCache[]>(cacheKey);

    if (cached && cached.restaurantId === restaurantId && isCacheValid(cached.timestamp, CACHE_DURATION.MENU)) {
        
        return cached.data;
    }

    return null;
};

/**
 * Set menu items cache
 */
export const setCachedMenuItems = (restaurantId: string, data: MenuItemCache[]): void => {
    const cacheKey = CACHE_KEYS.MENU_ITEMS(restaurantId);
    setCachedData(cacheKey, data, restaurantId);
};

/**
 * Get menu items by category from cache
 */
export const getCachedMenuItemsByCategory = (restaurantId: string, categoryId: string): MenuItemCache[] | null => {
    const allItems = getCachedMenuItems(restaurantId);
    if (allItems) {
        return allItems.filter(item => item.category_id === categoryId && item.is_active);
    }
    return null;
};

/**
 * Get menu cache age in minutes
 */
export const getMenuCacheAge = (restaurantId: string): number | null => {
    const cacheKey = CACHE_KEYS.MENU_ITEMS(restaurantId);
    const cached = getCachedData<MenuItemCache[]>(cacheKey);
    if (cached) {
        return Math.floor((Date.now() - cached.timestamp) / 60000);
    }
    return null;
};

// ============================================
// CACHE STATUS HELPERS
// ============================================

export interface CacheStatus {
    tablesValid: boolean;
    tablesCacheAge: number | null;
    menuValid: boolean;
    menuCacheAge: number | null;
    categoriesValid: boolean;
}

/**
 * Get overall cache status for a restaurant
 */
export const getCacheStatus = (restaurantId: string): CacheStatus => {
    const tablesCacheAge = getTablesCacheAge(restaurantId);
    const menuCacheAge = getMenuCacheAge(restaurantId);

    const tablesCache = getCachedData<TableHierarchy>(CACHE_KEYS.TABLES_HIERARCHY(restaurantId));
    const menuCache = getCachedData<MenuItemCache[]>(CACHE_KEYS.MENU_ITEMS(restaurantId));
    const categoriesCache = getCachedData<MenuCategoryCache[]>(CACHE_KEYS.MENU_CATEGORIES(restaurantId));

    return {
        tablesValid: tablesCache !== null && isCacheValid(tablesCache.timestamp, CACHE_DURATION.TABLES),
        tablesCacheAge,
        menuValid: menuCache !== null && isCacheValid(menuCache.timestamp, CACHE_DURATION.MENU),
        menuCacheAge,
        categoriesValid: categoriesCache !== null && isCacheValid(categoriesCache.timestamp, CACHE_DURATION.CATEGORIES),
    };
};

/**
 * Format cache age for display
 */
export const formatCacheAge = (minutes: number | null): string => {
    if (minutes === null) return 'Not cached';
    if (minutes < 1) return 'Just now';
    if (minutes === 1) return '1 min ago';
    if (minutes < 60) return `${minutes} mins ago`;
    const hours = Math.floor(minutes / 60);
    if (hours === 1) return '1 hour ago';
    return `${hours} hours ago`;
};

