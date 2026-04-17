/**
 * Discount Controller
 * 
 * Handles discount unlock flow with PIN verification, OTP generation,
 * and coupon code validation for POS terminal.
 */

import { Request, Response } from 'express';
import { supabase } from '../config/database';
import EmailService from '../services/emailService';

// Generate 6-digit OTP
const generateOTP = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Unlock discount by verifying PIN
 * Uses POS Admin or Manager PIN from pos_users table
 */
export const unlockDiscount = async (req: Request, res: Response) => {
    try {
        const { restaurantId, pin, reason, discountType } = req.body;

        if (!restaurantId || !pin || !reason || !discountType) {
            return res.status(400).json({
                success: false,
                error: 'Restaurant ID, PIN, reason, and discount type are required'
            });
        }

        if (!['COUPON', 'CUSTOM'].includes(discountType)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid discount type. Must be COUPON or CUSTOM'
            });
        }

        // Verify PIN against POS_ADMIN or MANAGER users
        const { data, error } = await supabase
            .from('pos_users')
            .select(`
                id,
                user_id,
                pos_role,
                pin_code,
                users:user_id (
                    id,
                    first_name,
                    last_name,
                    email
                )
            `)
            .eq('restaurant_id', restaurantId)
            .in('pos_role', ['POS_ADMIN', 'MANAGER'])
            .eq('is_active', true)
            .eq('is_deleted', false);

        if (error) throw error;

        // Check if PIN matches any admin/manager's PIN
        const matchedUser = data?.find((user: any) => user.pin_code === pin);

        if (!matchedUser) {
            return res.status(401).json({
                success: false,
                error: 'Invalid PIN. Please use valid Manager or Admin PIN.'
            });
        }

        // Extract user info
        const userInfo = matchedUser.users as any;

        console.log(`✅ Discount unlock verified: ${userInfo?.first_name} ${userInfo?.last_name} (${matchedUser.pos_role}) for ${discountType} discount`);

        // Generate unlock token (simple timestamp-based token for session)
        const unlockToken = Buffer.from(JSON.stringify({
            restaurantId,
            discountType,
            userId: matchedUser.user_id,
            reason,
            timestamp: Date.now()
        })).toString('base64');

        res.json({
            success: true,
            message: 'Discount unlocked successfully',
            data: {
                unlockToken,
                discountType,
                authorizedBy: {
                    userId: matchedUser.user_id,
                    userName: userInfo ? `${userInfo.first_name} ${userInfo.last_name}` : 'Unknown',
                    posRole: matchedUser.pos_role
                },
                reason
            }
        });
    } catch (error: any) {
        console.error('Error unlocking discount:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to unlock discount'
        });
    }
};

/**
 * Request OTP for discount approval
 * Sends OTP to POS Admin users who have can_receive_discount_otp enabled
 */
export const requestOTP = async (req: Request, res: Response) => {
    try {
        const { restaurantId, orderId, discountType, reason, unlockToken, requestedByName } = req.body;

        if (!restaurantId || !discountType || !reason) {
            return res.status(400).json({
                success: false,
                error: 'Restaurant ID, discount type, and reason are required'
            });
        }

        // Get restaurant name for email
        const { data: restaurant, error: restaurantError } = await supabase
            .from('restaurants')
            .select('name')
            .eq('id', restaurantId)
            .single();

        if (restaurantError) throw restaurantError;

        // Get POS admins who can receive OTP
        const { data: admins, error: adminsError } = await supabase
            .from('pos_users')
            .select(`
                id,
                user_id,
                users:user_id (
                    id,
                    first_name,
                    last_name,
                    email
                )
            `)
            .eq('restaurant_id', restaurantId)
            .eq('can_receive_discount_otp', true)
            .eq('is_active', true)
            .eq('is_deleted', false);

        if (adminsError) throw adminsError;

        if (!admins || admins.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No admin users configured to receive discount OTPs. Please configure in POS User settings.'
            });
        }

        // Generate OTP
        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        // Store OTP request
        const { data: otpRequest, error: otpError } = await supabase
            .from('discount_otp_requests')
            .insert({
                restaurant_id: restaurantId,
                order_id: orderId || null,
                otp_code: otp,
                discount_type: discountType,
                requested_by_name: requestedByName || 'Unknown',
                reason,
                status: 'PENDING',
                expires_at: expiresAt.toISOString()
            })
            .select()
            .single();

        if (otpError) throw otpError;

        // Send OTP to all eligible admins
        const emailService = new EmailService();
        const emailPromises = admins.map(async (admin: any) => {
            const userInfo = admin.users as any;
            if (userInfo?.email) {
                try {
                    await emailService.sendDiscountOTPEmail({
                        recipientEmail: userInfo.email,
                        recipientName: `${userInfo.first_name || ''} ${userInfo.last_name || ''}`.trim() || 'Admin',
                        otp,
                        restaurantName: restaurant?.name || 'Restaurant',
                        requestedBy: requestedByName || 'Unknown',
                        reason,
                        discountType
                    });
                    console.log(`✅ OTP sent to ${userInfo.email}`);
                } catch (emailError) {
                    console.error(`❌ Failed to send OTP to ${userInfo.email}:`, emailError);
                }
            }
        });

        await Promise.allSettled(emailPromises);

        res.json({
            success: true,
            message: 'OTP sent to authorized admins',
            data: {
                requestId: otpRequest.id,
                expiresAt: expiresAt.toISOString(),
                adminCount: admins.length
            }
        });
    } catch (error: any) {
        console.error('Error requesting OTP:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to request OTP'
        });
    }
};

/**
 * Verify OTP for discount approval
 */
export const verifyOTP = async (req: Request, res: Response) => {
    try {
        const { requestId, otp } = req.body;

        if (!requestId || !otp) {
            return res.status(400).json({
                success: false,
                error: 'Request ID and OTP are required'
            });
        }

        // Get OTP request
        const { data: otpRequest, error: fetchError } = await supabase
            .from('discount_otp_requests')
            .select('*')
            .eq('id', requestId)
            .single();

        if (fetchError || !otpRequest) {
            return res.status(404).json({
                success: false,
                error: 'OTP request not found'
            });
        }

        // Check if already verified or expired
        if (otpRequest.status === 'VERIFIED') {
            return res.status(400).json({
                success: false,
                error: 'OTP already verified'
            });
        }

        if (otpRequest.status === 'EXPIRED') {
            return res.status(400).json({
                success: false,
                error: 'OTP has expired. Please request a new one.'
            });
        }

        // Check expiry
        if (new Date(otpRequest.expires_at) < new Date()) {
            // Mark as expired
            await supabase
                .from('discount_otp_requests')
                .update({ status: 'EXPIRED' })
                .eq('id', requestId);

            return res.status(400).json({
                success: false,
                error: 'OTP has expired. Please request a new one.'
            });
        }

        // Verify OTP
        if (otpRequest.otp_code !== otp) {
            return res.status(401).json({
                success: false,
                error: 'Invalid OTP. Please try again.'
            });
        }

        // Mark as verified
        const { error: updateError } = await supabase
            .from('discount_otp_requests')
            .update({
                status: 'VERIFIED',
                verified_at: new Date().toISOString()
            })
            .eq('id', requestId);

        if (updateError) throw updateError;

        console.log(`✅ OTP verified for request ${requestId}`);

        res.json({
            success: true,
            message: 'OTP verified successfully',
            data: {
                requestId,
                discountType: otpRequest.discount_type,
                verified: true
            }
        });
    } catch (error: any) {
        console.error('Error verifying OTP:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to verify OTP'
        });
    }
};

/**
 * Get active coupons for a restaurant
 */
export const getCoupons = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;

        const { data, error } = await supabase
            .from('pos_coupon_codes')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .eq('is_active', true)
            .or('valid_until.is.null,valid_until.gte.' + new Date().toISOString())
            .order('created_at', { ascending: false });

        if (error) throw error;

        res.json({
            success: true,
            data: data || []
        });
    } catch (error: any) {
        console.error('Error fetching coupons:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch coupons'
        });
    }
};

/**
 * Validate a coupon code
 */
export const validateCoupon = async (req: Request, res: Response) => {
    try {
        const { restaurantId, code, orderAmount, orderType } = req.body;

        if (!restaurantId || !code) {
            return res.status(400).json({
                success: false,
                error: 'Restaurant ID and coupon code are required'
            });
        }

        // Fetch coupon
        const { data: coupon, error } = await supabase
            .from('pos_coupon_codes')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .eq('code', code.toUpperCase())
            .eq('is_active', true)
            .single();

        if (error || !coupon) {
            return res.status(404).json({
                success: false,
                error: 'Invalid coupon code'
            });
        }

        // Check validity dates
        const now = new Date();
        if (coupon.valid_from && new Date(coupon.valid_from) > now) {
            return res.status(400).json({
                success: false,
                error: 'Coupon is not yet valid'
            });
        }

        if (coupon.valid_until && new Date(coupon.valid_until) < now) {
            return res.status(400).json({
                success: false,
                error: 'Coupon has expired'
            });
        }

        // Check usage limits
        if (coupon.max_uses && coupon.used_count >= coupon.max_uses) {
            return res.status(400).json({
                success: false,
                error: 'Coupon usage limit reached'
            });
        }

        // Check minimum order amount
        if (coupon.min_order_amount && orderAmount < coupon.min_order_amount) {
            return res.status(400).json({
                success: false,
                error: `Minimum order amount is ₹${coupon.min_order_amount}`
            });
        }

        // Check order type
        if (orderType && coupon.applicable_order_types) {
            const applicableTypes = Array.isArray(coupon.applicable_order_types)
                ? coupon.applicable_order_types
                : JSON.parse(coupon.applicable_order_types);

            if (!applicableTypes.includes(orderType)) {
                return res.status(400).json({
                    success: false,
                    error: `Coupon not valid for ${orderType} orders`
                });
            }
        }

        // Calculate discount
        let discountAmount: number;
        let discountPercentage: number | null = null;

        if (coupon.discount_type === 'PERCENTAGE') {
            discountPercentage = coupon.discount_value;
            discountAmount = (orderAmount * coupon.discount_value) / 100;

            // Apply max discount cap if set
            if (coupon.max_discount_amount && discountAmount > coupon.max_discount_amount) {
                discountAmount = coupon.max_discount_amount;
            }
        } else {
            // FIXED discount
            discountAmount = Math.min(coupon.discount_value, orderAmount);
        }

        res.json({
            success: true,
            message: 'Coupon is valid',
            data: {
                couponId: coupon.id,
                code: coupon.code,
                name: coupon.name,
                discountType: coupon.discount_type,
                discountValue: coupon.discount_value,
                discountAmount: Math.round(discountAmount * 100) / 100,
                discountPercentage
            }
        });
    } catch (error: any) {
        console.error('Error validating coupon:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to validate coupon'
        });
    }
};

/**
 * Apply discount to an order
 */
export const applyDiscount = async (req: Request, res: Response) => {
    try {
        const { orderId, discountAmount, discountPercentage, discountReason, discountCode, couponId } = req.body;

        if (!orderId || discountAmount === undefined || !discountReason) {
            return res.status(400).json({
                success: false,
                error: 'Order ID, discount amount, and reason are required'
            });
        }

        // Get current order
        const { data: order, error: orderError } = await supabase
            .from('pos_orders')
            .select('*')
            .eq('id', orderId)
            .single();

        if (orderError || !order) {
            return res.status(404).json({
                success: false,
                error: 'Order not found'
            });
        }

        // Calculate new total
        const newTotal = order.subtotal + (order.tax_amount || 0) + (order.service_charge || 0) - discountAmount + (order.round_off || 0);

        // Update order with discount
        const { data: updatedOrder, error: updateError } = await supabase
            .from('pos_orders')
            .update({
                discount_amount: discountAmount,
                discount_percentage: discountPercentage || 0,
                discount_reason: discountReason,
                discount_code: discountCode || null,
                total_amount: newTotal
            })
            .eq('id', orderId)
            .select()
            .single();

        if (updateError) throw updateError;

        // If coupon was used, increment usage count
        if (couponId) {
            await supabase
                .from('pos_coupon_codes')
                .update({ used_count: supabase.rpc('increment', { x: 1 }) })
                .eq('id', couponId);
        }

        console.log(`✅ Discount applied to order ${orderId}: ₹${discountAmount}`);

        res.json({
            success: true,
            message: 'Discount applied successfully',
            data: {
                orderId,
                discountAmount,
                discountPercentage,
                discountReason,
                discountCode,
                newTotal
            }
        });
    } catch (error: any) {
        console.error('Error applying discount:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to apply discount'
        });
    }
};

/**
 * Create a new coupon
 */
export const createCoupon = async (req: Request, res: Response) => {
    try {
        const {
            restaurant_id,
            code,
            name,
            description,
            discount_type,
            discount_value,
            max_discount_amount,
            min_order_amount,
            max_uses,
            max_uses_per_customer,
            valid_from,
            valid_until,
            applicable_order_types,
            is_active
        } = req.body;

        if (!restaurant_id || !code || !name || !discount_type || discount_value === undefined) {
            return res.status(400).json({
                success: false,
                error: 'Restaurant ID, code, name, discount type, and discount value are required'
            });
        }

        // Check if code already exists for this restaurant
        const { data: existing, error: checkError } = await supabase
            .from('pos_coupon_codes')
            .select('id')
            .eq('restaurant_id', restaurant_id)
            .eq('code', code.toUpperCase())
            .maybeSingle();

        if (existing) {
            return res.status(400).json({
                success: false,
                error: 'Coupon code already exists for this restaurant'
            });
        }

        const { data, error } = await supabase
            .from('pos_coupon_codes')
            .insert({
                restaurant_id,
                code: code.toUpperCase(),
                name,
                description,
                discount_type,
                discount_value,
                max_discount_amount: max_discount_amount || null,
                min_order_amount: min_order_amount || 0,
                max_uses: max_uses || null,
                max_uses_per_customer: max_uses_per_customer || null,
                valid_from: valid_from || new Date().toISOString(),
                valid_until: valid_until || null,
                applicable_order_types: applicable_order_types || ['DINE_IN', 'TAKEAWAY', 'DELIVERY'],
                is_active: is_active !== false
            })
            .select()
            .single();

        if (error) throw error;

        console.log(`✅ Coupon created: ${code} for restaurant ${restaurant_id}`);

        res.json({
            success: true,
            message: 'Coupon created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error creating coupon:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create coupon'
        });
    }
};

/**
 * Update an existing coupon
 */
export const updateCoupon = async (req: Request, res: Response) => {
    try {
        const { couponId } = req.params;
        const {
            code,
            name,
            description,
            discount_type,
            discount_value,
            max_discount_amount,
            min_order_amount,
            max_uses,
            max_uses_per_customer,
            valid_from,
            valid_until,
            applicable_order_types,
            is_active
        } = req.body;

        // Get existing coupon to check restaurant_id
        const { data: existing, error: fetchError } = await supabase
            .from('pos_coupon_codes')
            .select('*')
            .eq('id', couponId)
            .single();

        if (fetchError || !existing) {
            return res.status(404).json({
                success: false,
                error: 'Coupon not found'
            });
        }

        // If code is being changed, check for duplicates
        if (code && code.toUpperCase() !== existing.code) {
            const { data: duplicate } = await supabase
                .from('pos_coupon_codes')
                .select('id')
                .eq('restaurant_id', existing.restaurant_id)
                .eq('code', code.toUpperCase())
                .neq('id', couponId)
                .maybeSingle();

            if (duplicate) {
                return res.status(400).json({
                    success: false,
                    error: 'Coupon code already exists for this restaurant'
                });
            }
        }

        const updateData: any = { updated_at: new Date().toISOString() };
        if (code !== undefined) updateData.code = code.toUpperCase();
        if (name !== undefined) updateData.name = name;
        if (description !== undefined) updateData.description = description;
        if (discount_type !== undefined) updateData.discount_type = discount_type;
        if (discount_value !== undefined) updateData.discount_value = discount_value;
        if (max_discount_amount !== undefined) updateData.max_discount_amount = max_discount_amount;
        if (min_order_amount !== undefined) updateData.min_order_amount = min_order_amount;
        if (max_uses !== undefined) updateData.max_uses = max_uses;
        if (max_uses_per_customer !== undefined) updateData.max_uses_per_customer = max_uses_per_customer;
        if (valid_from !== undefined) updateData.valid_from = valid_from;
        if (valid_until !== undefined) updateData.valid_until = valid_until;
        if (applicable_order_types !== undefined) updateData.applicable_order_types = applicable_order_types;
        if (is_active !== undefined) updateData.is_active = is_active;

        const { data, error } = await supabase
            .from('pos_coupon_codes')
            .update(updateData)
            .eq('id', couponId)
            .select()
            .single();

        if (error) throw error;

        console.log(`✅ Coupon updated: ${data.code}`);

        res.json({
            success: true,
            message: 'Coupon updated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error updating coupon:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update coupon'
        });
    }
};

/**
 * Delete a coupon
 */
export const deleteCoupon = async (req: Request, res: Response) => {
    try {
        const { couponId } = req.params;

        const { error } = await supabase
            .from('pos_coupon_codes')
            .delete()
            .eq('id', couponId);

        if (error) throw error;

        console.log(`✅ Coupon deleted: ${couponId}`);

        res.json({
            success: true,
            message: 'Coupon deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting coupon:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete coupon'
        });
    }
};

/**
 * Get all coupons for a restaurant (including inactive)
 */
export const getAllCoupons = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;

        const { data, error } = await supabase
            .from('pos_coupon_codes')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .order('created_at', { ascending: false });

        if (error) throw error;

        res.json({
            success: true,
            data: data || []
        });
    } catch (error: any) {
        console.error('Error fetching all coupons:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch coupons'
        });
    }
};

export default {
    unlockDiscount,
    requestOTP,
    verifyOTP,
    getCoupons,
    getAllCoupons,
    validateCoupon,
    applyDiscount,
    createCoupon,
    updateCoupon,
    deleteCoupon
};
