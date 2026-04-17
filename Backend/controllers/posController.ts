/**
 * POS Controller
 * 
 * Handles business logic for POS operations.
 * Phase 2: Restaurant Management & POS Login
 */

import { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from '../config/credentials';
import EmailService from '../services/emailService';

// Initialize Supabase client with service role (for server-side operations)
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Type definitions for joined relations
interface UserInfo {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone?: string;
}

interface POSUserWithUserInfo {
    id: string;
    user_id: string;
    pos_role: string;
    can_access_reports: boolean;
    can_modify_orders: boolean;
    can_apply_discounts: boolean;
    can_void_items: boolean;
    can_settle_bills: boolean;
    can_view_all_orders: boolean;
    can_delete_without_pass: boolean;
    can_move_table: boolean;
    max_discount_percentage: number;
    max_discount_amount: number;
    users: UserInfo | null;
}

// ============================================
// RESTAURANT MANAGEMENT
// ============================================

/**
 * Get all restaurants with optional filters
 */
export const getRestaurants = async (req: Request, res: Response) => {
    try {
        const { search, is_active, page = 1, limit = 12 } = req.query;

        let query = supabase
            .from('restaurants')
            .select('*', { count: 'exact' })
            .eq('is_deleted', false)
            .order('created_at', { ascending: false });

        // Apply search filter
        if (search) {
            const searchPattern = `%${search}%`;
            query = query.or(`name.ilike.${searchPattern},code.ilike.${searchPattern},city.ilike.${searchPattern}`);
        }

        // Apply active filter
        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        // Apply pagination
        const pageNum = parseInt(page as string) || 1;
        const limitNum = parseInt(limit as string) || 12;
        const startRange = (pageNum - 1) * limitNum;
        const endRange = startRange + limitNum - 1;
        query = query.range(startRange, endRange);

        const { data, error, count } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total: count || 0,
                totalPages: Math.ceil((count || 0) / limitNum)
            }
        });
    } catch (error: any) {
        console.error('Error fetching restaurants:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch restaurants'
        });
    }
};

/**
 * Get single restaurant by ID
 */
export const getRestaurantById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('restaurants')
            .select('*')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Restaurant not found'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error fetching restaurant:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch restaurant'
        });
    }
};

/**
 * Create a new restaurant
 */
export const createRestaurant = async (req: Request, res: Response) => {
    try {
        const {
            property_id,
            name,
            code,
            type,
            description,
            phone,
            email,
            address,
            city,
            state,
            pincode,
            opens_at,
            closes_at,
            is_active = true
        } = req.body;

        // Validate required fields
        if (!name || !code) {
            return res.status(400).json({
                success: false,
                error: 'Name and code are required'
            });
        }

        // Check if code already exists
        const { data: existingCode } = await supabase
            .from('restaurants')
            .select('id')
            .eq('code', code.toUpperCase())
            .eq('is_deleted', false)
            .single();

        if (existingCode) {
            return res.status(400).json({
                success: false,
                error: 'Restaurant code already exists'
            });
        }

        // Create restaurant
        const { data: restaurant, error } = await supabase
            .from('restaurants')
            .insert([{
                property_id,
                name,
                code: code.toUpperCase(),
                type: type || 'CASUAL_DINING',
                description,
                phone,
                email,
                address,
                city,
                state,
                pincode,
                opens_at,
                closes_at,
                is_active,
                is_setup_complete: false
            }])
            .select()
            .single();

        if (error) throw error;

        // Create default kitchen for the restaurant
        if (restaurant) {
            await supabase
                .from('kitchens')
                .insert([{
                    restaurant_id: restaurant.id,
                    name: 'Main Kitchen',
                    code: 'MAIN',
                    is_active: true
                }]);
        }

        res.status(201).json({
            success: true,
            message: 'Restaurant created successfully',
            data: restaurant
        });
    } catch (error: any) {
        console.error('Error creating restaurant:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create restaurant'
        });
    }
};

/**
 * Update restaurant
 */
export const updateRestaurant = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const updateData = req.body;

        // Remove fields that shouldn't be updated directly
        delete updateData.id;
        delete updateData.created_at;
        delete updateData.is_deleted;

        // Add updated_at timestamp
        updateData.updated_at = new Date().toISOString();

        // If code is being updated, check for duplicates
        if (updateData.code) {
            const { data: existingCode } = await supabase
                .from('restaurants')
                .select('id')
                .eq('code', updateData.code.toUpperCase())
                .eq('is_deleted', false)
                .neq('id', id)
                .single();

            if (existingCode) {
                return res.status(400).json({
                    success: false,
                    error: 'Restaurant code already exists'
                });
            }
            updateData.code = updateData.code.toUpperCase();
        }

        const { data, error } = await supabase
            .from('restaurants')
            .update(updateData)
            .eq('id', id)
            .eq('is_deleted', false)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Restaurant not found'
            });
        }

        res.json({
            success: true,
            message: 'Restaurant updated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error updating restaurant:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update restaurant'
        });
    }
};

/**
 * Soft delete restaurant
 */
export const deleteRestaurant = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('restaurants')
            .update({
                is_deleted: true,
                updated_at: new Date().toISOString()
            })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Restaurant not found'
            });
        }

        res.json({
            success: true,
            message: 'Restaurant deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting restaurant:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete restaurant'
        });
    }
};

// ============================================
// POS USER MANAGEMENT
// ============================================

/**
 * Get all POS users for a restaurant
 */
export const getPOSUsers = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;

        const { data, error } = await supabase
            .from('pos_users')
            .select(`
                *,
                users:user_id (
                    id,
                    first_name,
                    last_name,
                    email,
                    phone
                )
            `)
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('created_at', { ascending: false });

        if (error) throw error;

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error fetching POS users:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch POS users'
        });
    }
};

/**
 * Create a new POS user
 */
export const createPOSUser = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            user_id,
            pos_role,
            pin_code,
            can_access_reports = false,
            can_modify_orders = false,
            can_apply_discounts = false,
            can_void_items = false,
            can_settle_bills = true,
            can_view_all_orders = false,
            can_delete_without_pass = false,
            can_move_table = false,
            max_discount_percentage = 0,
            max_discount_amount = 0,
            default_shift
        } = req.body;

        // Validate required fields
        if (!user_id || !pos_role) {
            return res.status(400).json({
                success: false,
                error: 'User ID and POS role are required'
            });
        }

        // Check if user already has access to this restaurant
        const { data: existingUser } = await supabase
            .from('pos_users')
            .select('id')
            .eq('user_id', user_id)
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .single();

        if (existingUser) {
            return res.status(400).json({
                success: false,
                error: 'User already has POS access to this restaurant'
            });
        }

        const { data, error } = await supabase
            .from('pos_users')
            .insert([{
                user_id,
                restaurant_id: restaurantId,
                pos_role,
                pin_code,
                can_access_reports,
                can_modify_orders,
                can_apply_discounts,
                can_void_items,
                can_settle_bills,
                can_view_all_orders,
                can_delete_without_pass,
                can_move_table,
                max_discount_percentage,
                max_discount_amount,
                default_shift,
                is_active: true
            }])
            .select(`
                *,
                users:user_id (
                    id,
                    first_name,
                    last_name,
                    email,
                    phone
                )
            `)
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'POS user created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error creating POS user:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create POS user'
        });
    }
};

/**
 * Update POS user
 */
export const updatePOSUser = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const updateData = req.body;

        // Remove fields that shouldn't be updated directly
        delete updateData.id;
        delete updateData.user_id;
        delete updateData.restaurant_id;
        delete updateData.created_at;
        delete updateData.is_deleted;

        // Add updated_at timestamp
        updateData.updated_at = new Date().toISOString();

        const { data, error } = await supabase
            .from('pos_users')
            .update(updateData)
            .eq('id', id)
            .eq('is_deleted', false)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'POS user not found'
            });
        }

        res.json({
            success: true,
            message: 'POS user updated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error updating POS user:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update POS user'
        });
    }
};

// ============================================
// POS LOGIN
// ============================================

/**
 * POS Login with email and password
 * Returns user info and accessible restaurants
 */
/**
 * Search users by name or email
 * Used to find users to add to POS
 */
export const searchUsers = async (req: Request, res: Response) => {
    try {
        const { query } = req.query;

        if (!query || typeof query !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'Query parameter is required'
            });
        }

        const searchPattern = `%${query}%`;

        const { data, error } = await supabase
            .from('users')
            .select(`
                id,
                first_name,
                last_name,
                email,
                phone
            `)
            .or(`first_name.ilike.${searchPattern},last_name.ilike.${searchPattern},email.ilike.${searchPattern}`)
            .limit(20);

        if (error) throw error;

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error searching users:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to search users'
        });
    }
};

/**
 * Create a new system user
 * Creates Supabase Auth user and entry in users table
 */
export const createSystemUser = async (req: Request, res: Response) => {
    try {
        const { email, password, first_name, last_name, phone } = req.body;

        if (!email || !password || !first_name || !last_name) {
            return res.status(400).json({
                success: false,
                error: 'Email, password, first name and last name are required'
            });
        }

        // 1. Create Supabase Auth User
        const { data: authData, error: authError } = await supabase.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: {
                first_name,
                last_name,
                phone
            }
        });

        if (authError) {
            console.error('Error creating auth user:', authError);
            return res.status(400).json({
                success: false,
                error: authError.message
            });
        }

        if (!authData.user) {
            return res.status(500).json({
                success: false,
                error: 'Failed to create auth user'
            });
        }

        // 2. Create Public User Entry
        // Note: Triggers might handle this, but let's be explicit to ensure we get the ID back immediately
        // Check if user already exists (trigger might have created it)
        const { data: existingUser } = await supabase
            .from('users')
            .select('id')
            .eq('auth_user_id', authData.user.id)
            .single();

        let userId = existingUser?.id;
        let userData;

        if (!existingUser) {
            const { data: newUser, error: dbError } = await supabase
                .from('users')
                .insert([{
                    auth_user_id: authData.user.id,
                    email,
                    first_name,
                    last_name,
                    phone,
                    role_id: null // Default role, or fetch 'user' role id if needed
                }])
                .select()
                .single();

            if (dbError) {
                // If insertion fails, we might want to clean up the auth user, but for now just report error
                console.error('Error creating user record:', dbError);
                return res.status(500).json({
                    success: false,
                    error: 'User account created but profile setup failed: ' + dbError.message
                });
            }
            userId = newUser.id;
            userData = newUser;
        } else {
            // Update the existing user record if it was auto-created (e.g. by trigger)
            const { data: updatedUser, error: updateError } = await supabase
                .from('users')
                .update({
                    first_name,
                    last_name,
                    phone
                })
                .eq('id', userId)
                .select()
                .single();

            userData = updatedUser;
        }

        res.status(201).json({
            success: true,
            message: 'User created successfully',
            data: userData
        });

    } catch (error: any) {
        console.error('Error creating system user:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create system user'
        });
    }
};

/**
 * Update system user
 * Updates user details (email, password, first_name, last_name, phone)
 */
export const updateSystemUser = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params;
        const { email, password, first_name, last_name, phone } = req.body;

        if (!userId) {
            return res.status(400).json({
                success: false,
                error: 'User ID is required'
            });
        }

        // Get the user to find auth_user_id
        const { data: existingUser, error: fetchError } = await supabase
            .from('users')
            .select('id, auth_user_id, email')
            .eq('id', userId)
            .single();

        if (fetchError || !existingUser) {
            return res.status(404).json({
                success: false,
                error: 'User not found'
            });
        }

        // Update user record in users table
        const updateFields: any = {
            updated_at: new Date().toISOString()
        };
        if (first_name !== undefined) updateFields.first_name = first_name;
        if (last_name !== undefined) updateFields.last_name = last_name;
        if (phone !== undefined) updateFields.phone = phone;
        if (email !== undefined) updateFields.email = email;

        const { data: updatedUser, error: updateError } = await supabase
            .from('users')
            .update(updateFields)
            .eq('id', userId)
            .select()
            .single();

        if (updateError) throw updateError;

        // Update auth user if email or password changed
        if (existingUser.auth_user_id && (email || password)) {
            const authUpdate: any = {};
            if (email) authUpdate.email = email;
            if (password) authUpdate.password = password;

            const { error: authError } = await supabase.auth.admin.updateUserById(
                existingUser.auth_user_id,
                authUpdate
            );

            if (authError) {
                console.error('Error updating auth user:', authError);
                return res.status(400).json({
                    success: false,
                    error: authError.message || 'Failed to update authentication details'
                });
            }
        }

        res.json({
            success: true,
            message: 'User updated successfully',
            data: updatedUser
        });

    } catch (error: any) {
        console.error('Error updating system user:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update system user'
        });
    }
};

// ============================================
// POS LOGIN
// ============================================

/**
 * POS Context API
 *
 * REFACTORED: This is NO LONGER a login endpoint.
 * This endpoint loads user context (roles, restaurants, permissions) for authenticated users.
 *
 * Authentication MUST happen in the frontend using Supabase SDK.
 * The frontend then calls this endpoint with the JWT to get context data.
 *
 * REQUIRES: Valid JWT in Authorization header (enforced by authenticate middleware)
 */

// POSLOGIN 

export const captainLogin = async (req: Request, res: Response) => {
    try {
        const { email, password, sync_code, client_ip: bodyClientIp } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required'
            });
        }

        // Authenticate with Supabase Auth
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password: password.trim(),
        });

        if (authError || !authData.user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        // Check if user exists in users table and get role
        const { data: userData, error: userError } = await supabase
            .from('users')
            .select(`
                id,
                email,
                first_name,
                last_name,
                role_id,
                roles:role_id (
                    id,
                    name
                )
            `)
            .eq('auth_user_id', authData.user.id)
            .maybeSingle();

        if (userError) throw userError;

        if (!userData || !userData.id) {
            await supabase.auth.signOut();
            return res.status(404).json({
                success: false,
                message: 'User not found in system'
            });
        }

        // Initialize variables for IP verification
        let targetRestaurant: any = null;
        let clientIp: string | null = null;
        let expectedIp: string | null = null;
        let isIpCheckEnabled = false;
        let ipVerified = true; // Default to true (no check needed)
        let posUser: any = null;

        // If sync_code is provided, validate it and perform IP check
        if (sync_code) {
            // Validate sync_code and find the restaurant
            const { data: restaurant, error: restaurantError } = await supabase
                .from('restaurants')
                .select('id, name, code, sync_code, server_ip, is_ip_check_enabled')
                .eq('sync_code', sync_code.toUpperCase().trim())
                .eq('is_active', true)
                .eq('is_deleted', false)
                .single();

            if (restaurantError || !restaurant) {
                await supabase.auth.signOut();
                return res.status(401).json({
                    success: false,
                    message: 'Invalid sync code'
                });
            }

            targetRestaurant = restaurant;

            // Get client IP - from body if sent, otherwise detect from request
            const { getClientIp } = require('../utils/ipUtils');
            clientIp = bodyClientIp || getClientIp(req);
            expectedIp = targetRestaurant.server_ip || null;
            isIpCheckEnabled = targetRestaurant.is_ip_check_enabled || false;

            // IP Address Check for CAPTAIN role - only if enabled
            if (isIpCheckEnabled && expectedIp) {
                console.log(`🌐 IP Check - Client IP: ${clientIp}, Server IP: ${expectedIp}`);

                if (clientIp !== expectedIp) {
                    ipVerified = false;
                    await supabase.auth.signOut();
                    return res.status(403).json({
                        success: false,
                        message: 'Network verification required',
                        code: 'IP_MISMATCH_RECOVERY',
                        clientIp,
                        expectedIp,
                        isIpCheckEnabled,
                        restaurant_id: targetRestaurant.id
                    });
                }
            }

            // Get POS user with CAPTAIN role for this specific restaurant
            const { data: posUserData, error: posError } = await supabase
                .from('pos_users')
                .select(`
                    id,
                    restaurant_id,
                    pos_role,
                    can_access_reports,
                    can_modify_orders,
                    can_apply_discounts,
                    can_void_items,
                    can_settle_bills,
                    can_view_all_orders,
                    can_delete_without_pass,
                    can_move_table,
                    max_discount_percentage,
                    max_discount_amount,
                    restaurants:restaurant_id (
                        id,
                        name,
                        code,
                        type,
                        city,
                        logo_url,
                        banner_url,
                        opens_at,
                        closes_at,
                        is_active,
                        is_setup_complete,
                        sync_code
                    )
                `)
                .eq('user_id', userData.id)
                .eq('restaurant_id', targetRestaurant.id)
                .eq('pos_role', 'CAPTAIN')
                .eq('is_active', true)
                .eq('is_deleted', false)
                .single();

            if (posError || !posUserData) {
                await supabase.auth.signOut();
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You do not have CAPTAIN role for this restaurant.'
                });
            }

            posUser = posUserData;
        } else {
            // No sync_code provided - find the user's CAPTAIN role assignment directly
            // Skip IP verification in this case
            console.log('🔓 Captain login without sync_code - skipping IP verification');

            const { data: posUserData, error: posError } = await supabase
                .from('pos_users')
                .select(`
                    id,
                    restaurant_id,
                    pos_role,
                    can_access_reports,
                    can_modify_orders,
                    can_apply_discounts,
                    can_void_items,
                    can_settle_bills,
                    can_view_all_orders,
                    can_delete_without_pass,
                    can_move_table,
                    max_discount_percentage,
                    max_discount_amount,
                    restaurants:restaurant_id (
                        id,
                        name,
                        code,
                        type,
                        city,
                        logo_url,
                        banner_url,
                        opens_at,
                        closes_at,
                        is_active,
                        is_setup_complete,
                        sync_code
                    )
                `)
                .eq('user_id', userData.id)
                .eq('pos_role', 'CAPTAIN')
                .eq('is_active', true)
                .eq('is_deleted', false)
                .limit(1)
                .single();

            if (posError || !posUserData) {
                await supabase.auth.signOut();
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You do not have CAPTAIN role for any restaurant.'
                });
            }

            posUser = posUserData;
        }

        // Build restaurant data with permissions
        const restaurantData = {
            pos_user_id: posUser.id,
            restaurant_id: posUser.restaurant_id,
            pos_role: posUser.pos_role,
            restaurants: posUser.restaurants,
            permissions: {
                can_access_reports: posUser.can_access_reports || false,
                can_modify_orders: posUser.can_modify_orders || false,
                can_apply_discounts: posUser.can_apply_discounts || false,
                can_void_items: posUser.can_void_items || false,
                can_settle_bills: posUser.can_settle_bills !== undefined ? posUser.can_settle_bills : true,
                can_view_all_orders: posUser.can_view_all_orders || false,
                can_delete_without_pass: posUser.can_delete_without_pass || false,
                can_move_table: posUser.can_move_table || false,
                max_discount_percentage: posUser.max_discount_percentage || 0,
                max_discount_amount: posUser.max_discount_amount || 0
            }
        };

        // Handle roles - Supabase returns it as array or object depending on relationship
        const roleData = userData?.roles as any;
        const roleName = Array.isArray(roleData) ? roleData[0]?.name : roleData?.name;

        // Get POS_ADMIN PIN code for this restaurant
        const { data: adminPosUser } = await supabase
            .from('pos_users')
            .select('pin_code')
            .eq('restaurant_id', restaurantData.restaurant_id)
            .eq('pos_role', 'POS_ADMIN')
            .eq('is_active', true)
            .eq('is_deleted', false)
            .single();

        // Add admin_password to the restaurant response
        const restaurantWithAdminPassword = {
            ...restaurantData,
            admin_password: adminPosUser?.pin_code || null
        };

        res.json({
            success: true,
            message: 'Captain login successful',
            data: {
                user: {
                    id: authData.user.id,
                    email: authData.user.email,
                    first_name: userData?.first_name || '',
                    last_name: userData?.last_name || '',
                    role: roleName || 'user',
                    pos_role: 'CAPTAIN'
                },
                access_token: authData.session?.access_token || '',
                refresh_token: authData.session?.refresh_token || '',
                restaurants: [restaurantWithAdminPassword],
                // IP verification info
                ip_verification: {
                    clientIp,
                    expectedIp,
                    isIpCheckEnabled,
                    ipVerified
                }
            }
        });
    } catch (error: any) {
        console.error('Error in Captain login:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Login failed'
        });
    }
};

/** 
export const posLogin = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                error: 'Email and password are required'
            });
        }

        // Authenticate with Supabase Auth
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password: password.trim(),
        });

        if (authError || !authData.user) {
            return res.status(401).json({
                success: false,
                error: 'Invalid email or password'
            });
        }

        // Check if user exists in users table and get role
        const { data: userData, error: userError } = await supabase
            .from('users')
            .select(`
                id,
                email,
                first_name,
                last_name,
                role_id,
                roles:role_id (
                    id,
                    name
                )
            `)
            .eq('auth_user_id', authData.user.id)
            .maybeSingle();

        if (userError) throw userError;

        // Handle roles - Supabase returns it as array or object depending on relationship
        const roleData = userData?.roles as any;
        const roleName = Array.isArray(roleData) ? roleData[0]?.name : roleData?.name;

        // Check if user is admin (has admin role or pos-admin role)
        const isAdmin = roleName === 'admin' || roleName === 'pos-admin';

        let restaurants: any[] = [];

        if (isAdmin) {
            // Admin can see all active restaurants (including sync_code)
            const { data: allRestaurants, error: restaurantsError } = await supabase
                .from('restaurants')
                .select('*')
                .eq('is_active', true)
                .eq('is_deleted', false)
                .order('name', { ascending: true });

            if (restaurantsError) throw restaurantsError;

            restaurants = (allRestaurants || []).map(r => ({
                pos_user_id: null, // Admin doesn't have pos_user_id
                restaurant_id: r.id,
                pos_role: 'POS_ADMIN', // Match roles table name for consistent permission and display
                restaurant: r // Already includes sync_code via select('*')
            }));
        } else {
            // Regular users - get restaurants from pos_users table
            const { data: posUsers, error: posError } = await supabase
                .from('pos_users')
                .select(`
                    id,
                    restaurant_id,
                    pos_role,
                    restaurants:restaurant_id (
                        id,
                        name,
                        code,
                        type,
                        address,
                        city,
                        state,
                        pincode,
                        gstin,
                        fssai_number,
                        logo_url,
                        banner_url,
                        opens_at,
                        closes_at,
                        is_active,
                        is_setup_complete,
                        sync_code,
                        server_ip
                    )
                `)
                .eq('user_id', authData.user.id)
                .eq('is_active', true)
                .eq('is_deleted', false);

            if (posError) throw posError;

            // Filter out deleted restaurants
            restaurants = (posUsers || [])
                .filter(pu => pu.restaurants && !(pu.restaurants as any).is_deleted)
                .map(pu => ({
                    pos_user_id: pu.id,
                    restaurant_id: pu.restaurant_id,
                    pos_role: pu.pos_role,
                    restaurant: pu.restaurants
                }));
        }

        // If user doesn't have POS access
        if (!isAdmin && restaurants.length === 0) {
            await supabase.auth.signOut();
            return res.status(403).json({
                success: false,
                error: 'You don\'t have POS access. Please contact your administrator.'
            });
        }

        res.json({
            success: true,
            message: 'Login successful',
            data: {
                user: {
                    id: authData.user.id,
                    email: authData.user.email,
                    first_name: userData?.first_name || '',
                    last_name: userData?.last_name || '',
                    role: roleName || 'user',
                    is_admin: isAdmin
                },
                access_token: authData.session?.access_token || '',
                refresh_token: authData.session?.refresh_token || '',
                restaurants: restaurants
            }
        });
    } catch (error: any) {
        console.error('Error in POS login:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Login failed'
        });
    }
};
*/

export const posLogin = async (req: Request, res: Response) => {
    try {
        // User is already authenticated via middleware - req.user is populated
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'User not authenticated'
            });
        }

        const authUserId = req.user.id;

        // Load user data from users table
        const { data: userData, error: userError } = await supabase
            .from('users')
            .select(`
                id,
                email,
                first_name,
                last_name,
                role_id,
                roles:role_id (
                    id,
                    name
                )
            `)
            .eq('auth_user_id', authUserId)
            .maybeSingle();

        if (userError) throw userError;

        if (!userData) {
            return res.status(404).json({
                success: false,
                error: 'User not found in system'
            });
        }

        // Handle roles - Supabase returns it as array or object depending on relationship
        const roleData = userData?.roles as any;
        const roleName = Array.isArray(roleData) ? roleData[0]?.name : roleData?.name;

        // Check if user is admin (has admin role or pos-admin role)
        const isAdmin = roleName === 'admin' || roleName === 'pos-admin';

        let restaurants: any[] = [];

        if (isAdmin) {
            // Admin can see all active restaurants (including sync_code)
            const { data: allRestaurants, error: restaurantsError } = await supabase
                .from('restaurants')
                .select('*')
                .eq('is_active', true)
                .eq('is_deleted', false)
                .order('name', { ascending: true });

            if (restaurantsError) throw restaurantsError;

            restaurants = (allRestaurants || []).map(r => ({
                pos_user_id: null, // Admin doesn't have pos_user_id
                restaurant_id: r.id,
                pos_role: 'POS_ADMIN', // Match roles table name for consistent permission and display
                restaurant: r // Already includes sync_code via select('*')
            }));
        } else {
            // Regular users - get restaurants from pos_users table
            const { data: posUsers, error: posError } = await supabase
                .from('pos_users')
                .select(`
                    id,
                    restaurant_id,
                    pos_role,
                    restaurants:restaurant_id (
                        id,
                        name,
                        code,
                        type,
                        address,
                        city,
                        state,
                        pincode,
                        gstin,
                        fssai_number,
                        logo_url,
                        banner_url,
                        opens_at,
                        closes_at,
                        is_active,
                        is_setup_complete,
                        sync_code,
                        server_ip
                    )
                `)
                .eq('user_id', authUserId)
                .eq('is_active', true)
                .eq('is_deleted', false);

            if (posError) throw posError;

            // Filter out deleted restaurants
            restaurants = (posUsers || [])
                .filter(pu => pu.restaurants && !(pu.restaurants as any).is_deleted)
                .map(pu => ({
                    pos_user_id: pu.id,
                    restaurant_id: pu.restaurant_id,
                    pos_role: pu.pos_role,
                    restaurant: pu.restaurants
                }));
        }

        // If user doesn't have POS access
        if (!isAdmin && restaurants.length === 0) {
            return res.status(403).json({
                success: false,
                error: 'You don\'t have POS access. Please contact your administrator.'
            });
        }

        // Return context data (NO TOKENS - frontend already has them from Supabase)
        res.json({
            success: true,
            message: 'Context loaded successfully',
            data: {
                user: {
                    id: authUserId,
                    email: req.user.email,
                    first_name: userData?.first_name || '',
                    last_name: userData?.last_name || '',
                    role: roleName || 'user',
                    is_admin: isAdmin
                },
                // NO access_token or refresh_token - frontend manages these via Supabase SDK
                restaurants: restaurants
            }
        });
    } catch (error: any) {
        console.error('Error loading POS context:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to load context'
        });
    }
};

/**
 * Captain Context API
 *
 * REFACTORED: This is NO LONGER a login endpoint.
 * This endpoint loads captain context (restaurant, permissions) for authenticated users.
 *
 * Authentication MUST happen in the Flutter app using Supabase SDK.
 * The app then calls this endpoint with the JWT to get context data.
 *
 * REQUIRES: Valid JWT in Authorization header (enforced by authenticate middleware)
 * OPTIONAL: sync_code for IP verification and restaurant selection
 */

/** 
export const captainLogin = async (req: Request, res: Response) => {
    try {
        const { sync_code, client_ip: bodyClientIp } = req.body;

        // User is already authenticated via middleware - req.user is populated
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                message: 'User not authenticated'
            });
        }

        const authUserId = req.user.id;

        // Load user data from users table
        const { data: userData, error: userError } = await supabase
            .from('users')
            .select(`
                id,
                email,
                first_name,
                last_name,
                role_id,
                roles:role_id (
                    id,
                    name
                )
            `)
            .eq('auth_user_id', authUserId)
            .maybeSingle();

        if (userError) throw userError;

        if (!userData || !userData.id) {
            return res.status(404).json({
                success: false,
                message: 'User not found in system'
            });
        }

        // Initialize variables for IP verification
        let targetRestaurant: any = null;
        let clientIp: string | null = null;
        let expectedIp: string | null = null;
        let isIpCheckEnabled = false;
        let ipVerified = true; // Default to true (no check needed)
        let posUser: any = null;

        // If sync_code is provided, validate it and perform IP check
        if (sync_code) {
            // Validate sync_code and find the restaurant
            const { data: restaurant, error: restaurantError } = await supabase
                .from('restaurants')
                .select('id, name, code, sync_code, server_ip, is_ip_check_enabled')
                .eq('sync_code', sync_code.toUpperCase().trim())
                .eq('is_active', true)
                .eq('is_deleted', false)
                .single();

            if (restaurantError || !restaurant) {
                return res.status(401).json({
                    success: false,
                    message: 'Invalid sync code'
                });
            }

            targetRestaurant = restaurant;

            // Get client IP - from body if sent, otherwise detect from request
            const { getClientIp } = require('../utils/ipUtils');
            clientIp = bodyClientIp || getClientIp(req);
            expectedIp = targetRestaurant.server_ip || null;
            isIpCheckEnabled = targetRestaurant.is_ip_check_enabled || false;

            // IP Address Check for CAPTAIN role - only if enabled
            if (isIpCheckEnabled && expectedIp) {
                console.log(`🌐 IP Check - Client IP: ${clientIp}, Server IP: ${expectedIp}`);

                if (clientIp !== expectedIp) {
                    ipVerified = false;
                    return res.status(403).json({
                        success: false,
                        message: 'Network verification required',
                        code: 'IP_MISMATCH_RECOVERY',
                        clientIp,
                        expectedIp,
                        isIpCheckEnabled,
                        restaurant_id: targetRestaurant.id
                    });
                }
            }

            // Get POS user with CAPTAIN role for this specific restaurant
            const { data: posUserData, error: posError } = await supabase
                .from('pos_users')
                .select(`
                    id,
                    restaurant_id,
                    pos_role,
                    can_access_reports,
                    can_modify_orders,
                    can_apply_discounts,
                    can_void_items,
                    can_settle_bills,
                    can_view_all_orders,
                    can_delete_without_pass,
                    can_move_table,
                    max_discount_percentage,
                    max_discount_amount,
                    restaurants:restaurant_id (
                        id,
                        name,
                        code,
                        type,
                        city,
                        logo_url,
                        banner_url,
                        opens_at,
                        closes_at,
                        is_active,
                        is_setup_complete,
                        sync_code
                    )
                `)
                .eq('user_id', userData.id)
                .eq('restaurant_id', targetRestaurant.id)
                .eq('pos_role', 'CAPTAIN')
                .eq('is_active', true)
                .eq('is_deleted', false)
                .single();

            if (posError || !posUserData) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You do not have CAPTAIN role for this restaurant.'
                });
            }

            posUser = posUserData;
        } else {
            // No sync_code provided - find the user's CAPTAIN role assignment directly
            // Skip IP verification in this case
            console.log('🔓 Captain login without sync_code - skipping IP verification');

            const { data: posUserData, error: posError } = await supabase
                .from('pos_users')
                .select(`
                    id,
                    restaurant_id,
                    pos_role,
                    can_access_reports,
                    can_modify_orders,
                    can_apply_discounts,
                    can_void_items,
                    can_settle_bills,
                    can_view_all_orders,
                    can_delete_without_pass,
                    can_move_table,
                    max_discount_percentage,
                    max_discount_amount,
                    restaurants:restaurant_id (
                        id,
                        name,
                        code,
                        type,
                        city,
                        logo_url,
                        banner_url,
                        opens_at,
                        closes_at,
                        is_active,
                        is_setup_complete,
                        sync_code
                    )
                `)
                .eq('user_id', userData.id)
                .eq('pos_role', 'CAPTAIN')
                .eq('is_active', true)
                .eq('is_deleted', false)
                .limit(1)
                .single();

            if (posError || !posUserData) {
                return res.status(403).json({
                    success: false,
                    message : 'Access denied. You do not have CAPTAIN role for any restaurant.'
                });
            }

            posUser = posUserData;
        }

        // Build restaurant data with permissions
        const restaurantData = {
            pos_user_id: posUser.id,
            restaurant_id: posUser.restaurant_id,
            pos_role: posUser.pos_role,
            restaurants: posUser.restaurants,
            permissions: {
                can_access_reports: posUser.can_access_reports || false,
                can_modify_orders: posUser.can_modify_orders || false,
                can_apply_discounts: posUser.can_apply_discounts || false,
                can_void_items: posUser.can_void_items || false,
                can_settle_bills: posUser.can_settle_bills !== undefined ? posUser.can_settle_bills : true,
                can_view_all_orders: posUser.can_view_all_orders || false,
                can_delete_without_pass: posUser.can_delete_without_pass || false,
                can_move_table: posUser.can_move_table || false,
                max_discount_percentage: posUser.max_discount_percentage || 0,
                max_discount_amount: posUser.max_discount_amount || 0
            }
        };

        // Handle roles - Supabase returns it as array or object depending on relationship
        const roleData = userData?.roles as any;
        const roleName = Array.isArray(roleData) ? roleData[0]?.name : roleData?.name;

        // Get POS_ADMIN PIN code for this restaurant
        const { data: adminPosUser } = await supabase
            .from('pos_users')
            .select('pin_code')
            .eq('restaurant_id', restaurantData.restaurant_id)
            .eq('pos_role', 'POS_ADMIN')
            .eq('is_active', true)
            .eq('is_deleted', false)
            .single();

        // Add admin_password to the restaurant response
        const restaurantWithAdminPassword = {
            ...restaurantData,
            admin_password: adminPosUser?.pin_code || null
        };

        // Return context data (NO TOKENS - Flutter app already has them from Supabase)
        res.json({
            success: true,
            message: 'Captain context loaded successfully',
            data: {
                user: {
                    id: authUserId,
                    email: req.user.email,
                    first_name: userData?.first_name || '',
                    last_name: userData?.last_name || '',
                    role: roleName || 'user',
                    pos_role: 'CAPTAIN'
                },
                // NO access_token or refresh_token - Flutter app manages these via Supabase SDK
                restaurants: [restaurantWithAdminPassword],
                // IP verification info
                ip_verification: {
                    clientIp,
                    expectedIp,
                    isIpCheckEnabled,
                    ipVerified
                }
            }
        });
    } catch (error: any) {
        console.error('Error loading Captain context:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to load context'
        });
    }
};
*/

/**
 * Validate sync code for POS_ADMIN users
 * Returns restaurant data if sync code is valid
 */
export const validateSyncCode = async (req: Request, res: Response) => {
    try {
        const { sync_code } = req.body;

        if (!sync_code) {
            return res.status(400).json({
                success: false,
                error: 'Sync code is required'
            });
        }

        // Find restaurant by sync_code
        const { data: restaurant, error } = await supabase
            .from('restaurants')
            .select(`
                id,
                name,
                code,
                type,
                address,
                city,
                state,
                pincode,
                gstin,
                fssai_number,
                logo_url,
                banner_url,
                opens_at,
                closes_at,
                is_active,
                is_setup_complete,
                sync_code,
                server_ip,
                is_ip_check_enabled
            `)
            .eq('sync_code', sync_code.toUpperCase().trim())
            .eq('is_active', true)
            .eq('is_deleted', false)
            .single();

        if (error || !restaurant) {
            return res.status(401).json({
                success: false,
                error: 'Invalid sync code'
            });
        }

        // IP Address Check for POS_ADMIN users
        if (restaurant.is_ip_check_enabled && restaurant.server_ip) {
            const { getClientIp } = require('../utils/ipUtils');
            const clientIp = getClientIp(req);

            if (clientIp !== restaurant.server_ip) {
                console.log(`🚨 IP Mismatch during sync code validation. Expected: ${restaurant.server_ip}, Got: ${clientIp}`);
                return res.status(403).json({
                    success: false,
                    error: 'Network verification required',
                    code: 'IP_MISMATCH_RECOVERY',
                    detectedIp: clientIp,
                    expectedIp: restaurant.server_ip,
                    restaurant_id: restaurant.id
                });
            }
        }

        res.json({
            success: true,
            message: 'Sync code validated successfully',
            data: {
                restaurant
            }
        });
    } catch (error: any) {
        console.error('Error validating sync code:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to validate sync code'
        });
    }
};

/**
 * Validate PIN for quick POS login
 */
export const validatePIN = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { pin_code } = req.body;

        if (!pin_code) {
            return res.status(400).json({
                success: false,
                error: 'PIN code is required'
            });
        }

        const { data, error } = await supabase
            .from('pos_users')
            .select(`
                id,
                user_id,
                pos_role,
                can_access_reports,
                can_modify_orders,
                can_apply_discounts,
                can_void_items,
                can_settle_bills,
                can_view_all_orders,
                can_delete_without_pass,
                can_move_table,
                max_discount_percentage,
                max_discount_amount,
                users:user_id (
                    id,
                    first_name,
                    last_name,
                    email
                )
            `)
            .eq('restaurant_id', restaurantId)
            .eq('pin_code', pin_code)
            .eq('is_active', true)
            .eq('is_deleted', false)
            .single();

        if (error || !data) {
            return res.status(401).json({
                success: false,
                error: 'Invalid PIN'
            });
        }

        // Update last login timestamp
        await supabase
            .from('pos_users')
            .update({ last_login_at: new Date().toISOString() })
            .eq('id', data.id);

        // Cast and extract user info safely
        const posUserData = data as unknown as POSUserWithUserInfo;
        const userInfo = posUserData.users;

        res.json({
            success: true,
            message: 'PIN validated successfully',
            data: {
                pos_user_id: data.id,
                user_id: data.user_id,
                user_name: userInfo ? `${userInfo.first_name} ${userInfo.last_name}` : 'Unknown',
                email: userInfo?.email || '',
                pos_role: data.pos_role,
                permissions: {
                    can_access_reports: data.can_access_reports,
                    can_modify_orders: data.can_modify_orders,
                    can_apply_discounts: data.can_apply_discounts,
                    can_void_items: data.can_void_items,
                    can_settle_bills: data.can_settle_bills,
                    can_view_all_orders: data.can_view_all_orders,
                    can_delete_without_pass: data.can_delete_without_pass,
                    can_move_table: data.can_move_table,
                    max_discount_percentage: data.max_discount_percentage,
                    max_discount_amount: data.max_discount_amount
                }
            }
        });
    } catch (error: any) {
        console.error('Error validating PIN:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to validate PIN'
        });
    }
};

/**
 * Verify Manager PIN for authorization
 * Only validates PIN from users with MANAGER or POS_ADMIN roles
 * Used for authorizing actions like canceling items, voiding orders, etc.
 */
export const verifyManagerPIN = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { pin_code } = req.body;

        if (!pin_code) {
            return res.status(400).json({
                success: false,
                error: 'PIN code is required'
            });
        }

        // Query pos_users with manager/admin roles only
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

        // Check if PIN matches any manager's PIN
        const matchedUser = data?.find((user: any) => user.pin_code === pin_code);

        if (!matchedUser) {
            return res.status(401).json({
                success: false,
                error: 'Invalid manager PIN'
            });
        }

        // Cast and extract user info safely
        const posUserData = matchedUser as unknown as POSUserWithUserInfo;
        const userInfo = posUserData.users;

        console.log(`✅ Manager PIN verified: ${userInfo?.first_name} ${userInfo?.last_name} (${matchedUser.pos_role})`);

        res.json({
            success: true,
            message: 'Manager PIN verified successfully',
            data: {
                pos_user_id: matchedUser.id,
                user_id: matchedUser.user_id,
                user_name: userInfo ? `${userInfo.first_name} ${userInfo.last_name}` : 'Unknown',
                email: userInfo?.email || '',
                pos_role: matchedUser.pos_role
            }
        });
    } catch (error: any) {
        console.error('Error verifying manager PIN:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to verify manager PIN'
        });
    }
};

/**
 * Get captains and waiters for a restaurant
 */
export const getCaptainsAndWaiters = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;

        const { data, error } = await supabase
            .from('pos_users')
            .select(`
                id,
                user_id,
                pos_role,
                users:user_id (
                    id,
                    first_name,
                    last_name,
                    email,
                    phone
                )
            `)
            .eq('restaurant_id', restaurantId)
            .in('pos_role', ['CAPTAIN', 'WAITER'])
            .eq('is_active', true)
            .eq('is_deleted', false)
            .order('pos_role', { ascending: true });

        if (error) throw error;

        res.json({
            success: true,
            data: data || []
        });
    } catch (error: any) {
        console.error('Error fetching captains and waiters:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch captains and waiters'
        });
    }
};
/**
 * Get user's restaurants
 */
export const getUserRestaurants = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params;

        const { data, error } = await supabase
            .from('pos_users')
            .select(`
                id,
                restaurant_id,
                pos_role,
                restaurants:restaurant_id (
                    id,
                    name,
                    code,
                    type,
                    city,
                    logo_url,
                    banner_url,
                    opens_at,
                    closes_at,
                    is_active,
                    is_setup_complete,
                    sync_code,
                    server_ip
                )
            `)
            .eq('user_id', userId)
            .eq('is_active', true)
            .eq('is_deleted', false);

        if (error) throw error;

        // Filter out restaurants that are deleted
        const filteredData = data?.filter(pu =>
            pu.restaurants && !(pu.restaurants as any).is_deleted
        ) || [];

        res.json({
            success: true,
            data: filteredData.map(pu => ({
                pos_user_id: pu.id,
                restaurant_id: pu.restaurant_id,
                pos_role: pu.pos_role,
                restaurant: pu.restaurants
            }))
        });
    } catch (error: any) {
        console.error('Error fetching user restaurants:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch user restaurants'
        });
    }
};

// ============================================
// IP CHANGE OTP MANAGEMENT
// ============================================

/**
 * Request OTP for IP change verification
 * Generates a 6-digit OTP and sends it to the POS Admin's email
 */
export const requestIpChangeOTP = async (req: Request, res: Response) => {
    try {
        const { restaurant_id, current_ip } = req.body;

        if (!restaurant_id) {
            return res.status(400).json({
                success: false,
                error: 'Restaurant ID is required'
            });
        }

        // Get restaurant name
        const { data: restaurant, error: restaurantError } = await supabase
            .from('restaurants')
            .select('id, name')
            .eq('id', restaurant_id)
            .eq('is_deleted', false)
            .maybeSingle();

        if (restaurantError) {
            console.error('Error fetching restaurant:', restaurantError);
            return res.status(500).json({
                success: false,
                error: 'Error fetching restaurant'
            });
        }

        if (!restaurant) {
            return res.status(404).json({
                success: false,
                error: 'Restaurant not found'
            });
        }

        // Get POS users with can_update_ip permission for this restaurant
        const { data: authorizedUsers, error: usersError } = await supabase
            .from('pos_users')
            .select(`
                id,
                user_id,
                pos_role,
                users!inner(email, first_name, last_name)
            `)
            .eq('restaurant_id', restaurant_id)
            .eq('is_deleted', false)
            .or('can_update_ip.eq.true,pos_role.eq.POS_ADMIN');

        if (usersError) {
            console.error('Error fetching authorized users:', usersError);
            return res.status(500).json({
                success: false,
                error: 'Error fetching authorized users'
            });
        }

        if (!authorizedUsers || authorizedUsers.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No authorized users with IP update permission found'
            });
        }

        // Get admin emails from authorized users
        const adminEmails = authorizedUsers
            .map((u: any) => u.users?.email)
            .filter((email: string | undefined) => email);

        if (adminEmails.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No email found for authorized users'
            });
        }

        // Generate 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        // Store OTP in database
        const { error: otpError } = await supabase
            .from('ip_verification_otps')
            .insert({
                restaurant_id,
                otp_code: otp,
                new_ip: current_ip || 'unknown',
                expires_at: expiresAt.toISOString()
            });

        if (otpError) {
            console.error('Error storing OTP:', otpError);
            throw otpError;
        }

        // Send email with OTP to all authorized users
        const emailService = new EmailService();
        console.log(`📧 IP Change OTP for ${restaurant.name}: ${otp}`);
        console.log(`   Sending to authorized users: ${adminEmails.join(', ')}`);

        // Get the expected IP from the restaurant
        const { data: restaurantIp } = await supabase
            .from('restaurants')
            .select('server_ip')
            .eq('id', restaurant_id)
            .single();

        const expectedIp = restaurantIp?.server_ip || 'Unknown';

        // Send email to each authorized user
        for (const email of adminEmails) {
            try {
                await emailService.sendIPChangeOTPEmail({
                    recipientEmail: email,
                    otp,
                    restaurantName: restaurant.name,
                    currentIp: current_ip || 'Unknown',
                    expectedIp,
                });
            } catch (emailError) {
                console.error(`Failed to send email to ${email}:`, emailError);
            }
        }

        res.json({
            success: true,
            message: `OTP sent to ${adminEmails.length} authorized user(s)`,
            expiresAt: expiresAt.toISOString()
        });

    } catch (error: any) {
        console.error('Error requesting IP change OTP:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to send OTP'
        });
    }
};

/**
 * Verify IP change OTP and update restaurant IP
 * On success, broadcasts 'ip_mismatch_resolved' to all connected devices
 */
export const verifyIpChangeOTP = async (req: Request, res: Response) => {
    try {
        const { restaurant_id, otp, new_ip } = req.body;

        if (!restaurant_id || !otp) {
            return res.status(400).json({
                success: false,
                error: 'Restaurant ID and OTP are required'
            });
        }

        // Find valid OTP
        const { data: otpRecord, error: otpError } = await supabase
            .from('ip_verification_otps')
            .select('*')
            .eq('restaurant_id', restaurant_id)
            .eq('otp_code', otp)
            .eq('is_verified', false)
            .gt('expires_at', new Date().toISOString())
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        console.log('🔍 OTP Lookup:', { restaurant_id, otp, otpRecord, otpError });

        if (otpError) {
            console.error('OTP lookup error:', otpError);
            return res.status(500).json({
                success: false,
                error: 'Error verifying OTP'
            });
        }

        if (!otpRecord) {
            return res.status(400).json({
                success: false,
                error: 'Invalid or expired OTP'
            });
        }

        // Mark OTP as verified
        await supabase
            .from('ip_verification_otps')
            .update({ is_verified: true })
            .eq('id', otpRecord.id);

        // Update restaurant IP
        const { error: updateError } = await supabase
            .from('restaurants')
            .update({ server_ip: new_ip || otpRecord.new_ip })
            .eq('id', restaurant_id);

        if (updateError) {
            throw updateError;
        }

        // Broadcast resolution to all connected devices
        const io = req.app.get('io');
        if (io) {
            io.to(`restaurant:${restaurant_id}`).emit('ip_mismatch_resolved', {
                newIp: new_ip || otpRecord.new_ip,
                timestamp: new Date().toISOString()
            });
            console.log(`📡 Broadcasted ip_mismatch_resolved to restaurant:${restaurant_id}`);
        }

        res.json({
            success: true,
            message: 'IP address updated successfully',
            newIp: new_ip || otpRecord.new_ip
        });

    } catch (error: any) {
        console.error('Error verifying IP change OTP:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to verify OTP'
        });
    }
};
