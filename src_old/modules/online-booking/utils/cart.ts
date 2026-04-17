import { supabase } from '@/integrations/supabase/client';
import { getCustomerSession } from './customerAuth';

export interface Guest {
    id: string;
    title: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    age?: number;
    isMainGuest: boolean;
}

export interface CartItem {
    id: string; // Unique cart item ID
    propertyId: string;
    propertyName: string;
    property?: any; // Full property object
    roomType?: any; // Room type object
    roomsNeeded?: number;
    checkInDate: string;
    checkOutDate: string;
    checkInTime: string;
    checkOutTime: string;
    rate: number;
    nights: number;
    total: number;
    guests?: number;
    guestDetails?: Guest[];
    specialRequests?: string;
    addedAt: string; // ISO timestamp
    subtotal?: number;
    taxPercentage?: number;
    taxAmount?: number;
}

// Database interface for customer_cart table
export interface DbCartItem {
    id: string;
    customer_id: string;
    property_id: string;
    property_name: string;
    property_price: number;
    quantity: number;
    room_type_id?: string;
    room_type_name?: string;
    rooms_needed?: number;
    check_in_date?: string;
    check_out_date?: string;
    check_in_time?: string;
    check_out_time?: string;
    nights?: number;
    guests?: number;
    special_requests?: string;
    created_at: string;
    updated_at: string;
}

// Helper function to convert database item to frontend CartItem
const dbItemToCartItem = (dbItem: DbCartItem): CartItem => {
    return {
        id: dbItem.id,
        propertyId: dbItem.property_id,
        propertyName: dbItem.property_name,
        roomType: dbItem.room_type_id ? {
            id: dbItem.room_type_id,
            name: dbItem.room_type_name
        } : undefined,
        roomsNeeded: dbItem.rooms_needed || 1,
        checkInDate: dbItem.check_in_date || '',
        checkOutDate: dbItem.check_out_date || '',
        checkInTime: dbItem.check_in_time || '',
        checkOutTime: dbItem.check_out_time || '',
        rate: dbItem.property_price,
        nights: dbItem.nights || 1,
        total: dbItem.property_price * (dbItem.nights || 1) * (dbItem.rooms_needed || 1),
        guests: dbItem.guests,
        specialRequests: dbItem.special_requests,
        addedAt: dbItem.created_at,
    };
};

// Helper function to convert frontend CartItem to database item
const cartItemToDbItem = (cartItem: Omit<CartItem, "id" | "addedAt">, customerId: string): Omit<DbCartItem, "id" | "created_at" | "updated_at"> => {
    return {
        customer_id: customerId,
        property_id: cartItem.propertyId,
        property_name: cartItem.propertyName,
        property_price: cartItem.rate,
        quantity: cartItem.roomsNeeded || 1,
        room_type_id: cartItem.roomType?.id,
        room_type_name: cartItem.roomType?.name,
        rooms_needed: cartItem.roomsNeeded || 1,
        check_in_date: cartItem.checkInDate,
        check_out_date: cartItem.checkOutDate,
        check_in_time: cartItem.checkInTime,
        check_out_time: cartItem.checkOutTime,
        nights: cartItem.nights,
        guests: cartItem.guests,
        special_requests: cartItem.specialRequests,
    };
};

export const getCart = async (): Promise<CartItem[]> => {
    try {
        const customer = getCustomerSession();
        if (!customer) return [];

        const { data, error } = await supabase
            .from('customer_cart')
            .select('*')
            .eq('customer_id', customer.id);

        if (error) throw error;

        return (data || []).map(dbItemToCartItem);
    } catch (error) {
        console.error("Error loading cart from database:", error);
        return [];
    }
};

export const addToCart = async (item: Omit<CartItem, "id" | "addedAt">): Promise<CartItem> => {
    try {
        const customer = getCustomerSession();
        if (!customer) {
            throw new Error("Please login to add items to cart");
        }

        const dbItem = cartItemToDbItem(item, customer.id);

        const { data, error } = await supabase
            .from('customer_cart')
            .insert(dbItem)
            .select()
            .single();

        if (error) throw error;

        // Dispatch event for UI updates
        window.dispatchEvent(new CustomEvent('cartUpdated'));

        return dbItemToCartItem(data);
    } catch (error) {
        console.error("Error adding to cart:", error);
        throw error;
    }
};

export const removeFromCart = async (itemId: string): Promise<void> => {
    try {
        const customer = getCustomerSession();
        if (!customer) return;

        const { error } = await supabase
            .from('customer_cart')
            .delete()
            .eq('id', itemId)
            .eq('customer_id', customer.id);

        if (error) throw error;

        // Dispatch event for UI updates
        window.dispatchEvent(new CustomEvent('cartUpdated'));
    } catch (error) {
        console.error("Error removing from cart:", error);
        throw error;
    }
};

export const updateCartItem = async (
    itemId: string,
    updates: Partial<CartItem>
): Promise<void> => {
    try {
        const customer = getCustomerSession();
        if (!customer) return;

        const updateData: Partial<DbCartItem> = {};
        if (updates.checkInDate !== undefined) updateData.check_in_date = updates.checkInDate;
        if (updates.checkOutDate !== undefined) updateData.check_out_date = updates.checkOutDate;
        if (updates.checkInTime !== undefined) updateData.check_in_time = updates.checkInTime;
        if (updates.checkOutTime !== undefined) updateData.check_out_time = updates.checkOutTime;
        if (updates.nights !== undefined) updateData.nights = updates.nights;
        if (updates.guests !== undefined) updateData.guests = updates.guests;
        if (updates.specialRequests !== undefined) updateData.special_requests = updates.specialRequests;
        if (updates.rate !== undefined) updateData.property_price = updates.rate;

        const { error } = await supabase
            .from('customer_cart')
            .update(updateData)
            .eq('id', itemId)
            .eq('customer_id', customer.id);

        if (error) throw error;

        // Dispatch event for UI updates
        window.dispatchEvent(new CustomEvent('cartUpdated'));
    } catch (error) {
        console.error("Error updating cart:", error);
        throw error;
    }
};

export const clearCart = async (): Promise<void> => {
    try {
        const customer = getCustomerSession();
        if (!customer) return;

        const { error } = await supabase
            .from('customer_cart')
            .delete()
            .eq('customer_id', customer.id);

        if (error) throw error;

        // Dispatch event for UI updates
        window.dispatchEvent(new CustomEvent('cartUpdated'));
    } catch (error) {
        console.error("Error clearing cart:", error);
        throw error;
    }
};

export const getCartTotal = async (): Promise<number> => {
    const cart = await getCart();
    return cart.reduce((total, item) => total + item.total, 0);
};

export const getCartItemCount = async (): Promise<number> => {
    const cart = await getCart();
    return cart.length;
};

// Clear all cart data (useful for logout)
export const clearAllCartData = async (): Promise<void> => {
    await clearCart();
};
