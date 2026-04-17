/**
 * Discount API Service
 * 
 * API functions for discount unlock, OTP verification, and coupon management.
 */

import { apiRequest } from './api';

// Types
export interface UnlockDiscountRequest {
    restaurantId: string;
    pin: string;
    reason: string;
    discountType: 'COUPON' | 'CUSTOM';
}

export interface UnlockDiscountResponse {
    success: boolean;
    message: string;
    data?: {
        unlockToken: string;
        discountType: string;
        authorizedBy: {
            userId: string;
            userName: string;
            posRole: string;
        };
        reason: string;
    };
    error?: string;
}

export interface OTPRequest {
    restaurantId: string;
    orderId?: string;
    discountType: 'COUPON' | 'CUSTOM';
    reason: string;
    unlockToken?: string;
    requestedByName?: string;
}

export interface OTPRequestResponse {
    success: boolean;
    message: string;
    data?: {
        requestId: string;
        expiresAt: string;
        adminCount: number;
    };
    error?: string;
}

export interface OTPVerifyRequest {
    requestId: string;
    otp: string;
}

export interface OTPVerifyResponse {
    success: boolean;
    message: string;
    data?: {
        requestId: string;
        discountType: string;
        verified: boolean;
    };
    error?: string;
}

export interface ValidateCouponRequest {
    restaurantId: string;
    code: string;
    orderAmount: number;
    orderType: string;
}

export interface ValidateCouponResponse {
    success: boolean;
    message: string;
    data?: {
        couponId: string;
        code: string;
        name: string;
        discountType: 'PERCENTAGE' | 'FIXED';
        discountValue: number;
        discountAmount: number;
        discountPercentage: number | null;
    };
    error?: string;
}

export interface ApplyDiscountRequest {
    orderId: string;
    discountAmount: number;
    discountPercentage?: number;
    discountReason: string;
    discountCode?: string;
    couponId?: string;
}

export interface ApplyDiscountResponse {
    success: boolean;
    message: string;
    data?: {
        orderId: string;
        discountAmount: number;
        discountPercentage: number;
        discountReason: string;
        discountCode: string | null;
        newTotal: number;
    };
    error?: string;
}

export interface Coupon {
    id: string;
    restaurant_id: string;
    code: string;
    name: string;
    description: string | null;
    discount_type: 'PERCENTAGE' | 'FIXED';
    discount_value: number;
    max_discount_amount: number | null;
    min_order_amount: number;
    max_uses: number | null;
    used_count: number;
    valid_from: string;
    valid_until: string | null;
    applicable_order_types: string[];
    is_active: boolean;
}

export interface AppliedDiscount {
    type: 'COUPON' | 'CUSTOM';
    amount: number;
    percentage?: number;
    code?: string;
    reason: string;
    couponId?: string;
}

// API Functions

/**
 * Unlock discount by verifying PIN
 */
export const unlockDiscount = async (data: UnlockDiscountRequest): Promise<UnlockDiscountResponse> => {
    return apiRequest('/discount/unlock', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' }
    });
};

/**
 * Request OTP for discount approval
 */
export const requestDiscountOTP = async (data: OTPRequest): Promise<OTPRequestResponse> => {
    return apiRequest('/discount/otp/request', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' }
    });
};

/**
 * Verify OTP for discount approval
 */
export const verifyDiscountOTP = async (data: OTPVerifyRequest): Promise<OTPVerifyResponse> => {
    return apiRequest('/discount/otp/verify', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' }
    });
};

/**
 * Get active coupons for a restaurant
 */
export const getCoupons = async (restaurantId: string): Promise<{ success: boolean; data: Coupon[] }> => {
    return apiRequest(`/discount/coupons/${restaurantId}`);
};

/**
 * Validate a coupon code
 */
export const validateCoupon = async (data: ValidateCouponRequest): Promise<ValidateCouponResponse> => {
    return apiRequest('/discount/coupons/validate', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' }
    });
};

/**
 * Apply discount to an order
 */
export const applyDiscount = async (data: ApplyDiscountRequest): Promise<ApplyDiscountResponse> => {
    return apiRequest('/discount/apply', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' }
    });
};

// ============== Coupon CRUD Operations ==============

export interface CreateCouponRequest {
    restaurant_id: string;
    code: string;
    name: string;
    description?: string;
    discount_type: 'PERCENTAGE' | 'FIXED';
    discount_value: number;
    max_discount_amount?: number;
    min_order_amount?: number;
    max_uses?: number;
    max_uses_per_customer?: number;
    valid_from?: string;
    valid_until?: string;
    applicable_order_types?: string[];
    is_active?: boolean;
}

export interface UpdateCouponRequest {
    code?: string;
    name?: string;
    description?: string;
    discount_type?: 'PERCENTAGE' | 'FIXED';
    discount_value?: number;
    max_discount_amount?: number | null;
    min_order_amount?: number;
    max_uses?: number | null;
    max_uses_per_customer?: number | null;
    valid_from?: string;
    valid_until?: string | null;
    applicable_order_types?: string[];
    is_active?: boolean;
}

/**
 * Get all coupons for a restaurant (including inactive)
 */
export const getAllCoupons = async (restaurantId: string): Promise<{ success: boolean; data: Coupon[]; error?: string }> => {
    return apiRequest(`/discount/coupons/all/${restaurantId}`);
};

/**
 * Create a new coupon
 */
export const createCoupon = async (data: CreateCouponRequest): Promise<{ success: boolean; data?: Coupon; error?: string }> => {
    return apiRequest('/discount/coupons', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' }
    });
};

/**
 * Update an existing coupon
 */
export const updateCoupon = async (couponId: string, data: UpdateCouponRequest): Promise<{ success: boolean; data?: Coupon; error?: string }> => {
    return apiRequest(`/discount/coupons/${couponId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' }
    });
};

/**
 * Delete a coupon
 */
export const deleteCoupon = async (couponId: string): Promise<{ success: boolean; error?: string }> => {
    return apiRequest(`/discount/coupons/${couponId}`, {
        method: 'DELETE'
    });
};
