/**
 * Menu Management Controller
 * 
 * Handles business logic for menu categories, items, variants, and addons.
 */

import { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { Server } from 'socket.io';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from '../config/credentials';

// Extend Request type to include file
interface MulterRequest extends Request {
    file?: Express.Multer.File;
}

// Initialize Supabase client with service role (for server-side operations)
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// ============================================
// MENU CATEGORIES MANAGEMENT
// ============================================

/**
 * Get all menu categories for a restaurant
 */
export const getMenuCategories = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { is_active, department_id } = req.query;

        // Create the menu categories query
        let categoriesQuery = supabase
            .from('menu_categories')
            .select(`
                *, 
                items:menu_items(
                    *,
                    variants:item_variants(*),
                    addons:item_addon_mapping(
                        addon_id,
                        is_default,
                        is_required,
                        addons:item_addons(*)
                    )
                )
            `)
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .eq('items.is_active', true)
            .eq('items.is_deleted', false)
            .order('display_order', { ascending: true });

        if (is_active !== undefined) {
            categoriesQuery = categoriesQuery.eq('is_active', is_active === 'true');
        }

        if (department_id) {
            categoriesQuery = categoriesQuery.eq('department_id', department_id as string);
        }

        // Create the notes query (fetching only active notes)
        const notesQuery = supabase
            .from('notes_master')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .eq('is_active', true)
            .order('display_order', { ascending: true })
            .order('created_at', { ascending: false });

        // Execute both queries in parallel
        const [categoriesResult, notesResult] = await Promise.all([
            categoriesQuery,
            notesQuery
        ]);

        if (categoriesResult.error) throw categoriesResult.error;
        if (notesResult.error) throw notesResult.error;

        const data = categoriesResult.data;
        const notes = notesResult.data;

        // Transform the data to flatten addon structure and set base_price from default variant
        const transformedData = (data || []).map((category: any) => ({
            ...category,
            items: (category.items || []).map((item: any) => {
                // Check if item has variants and find the default one
                const rawVariants = item.variants || [];
                const variants = rawVariants.filter((v: any) => !v.is_deleted);
                const defaultVariant = variants.find((v: any) => v.is_default && v.is_active);
                const firstActiveVariant = variants.find((v: any) => v.is_active);

                // Use default variant price if available, otherwise first active variant, otherwise original base_price
                const effectiveBasePrice = defaultVariant?.price ?? firstActiveVariant?.price ?? item.base_price;

                return {
                    ...item,
                    base_price: effectiveBasePrice,
                    original_base_price: item.base_price, // Keep original for reference
                    variants: variants, // Return only non-deleted variants
                    addons: (item.addons || []).map((addonMapping: any) => ({
                        addon_id: addonMapping.addon_id,
                        is_default: addonMapping.is_default,
                        is_required: addonMapping.is_required,
                        ...addonMapping.addons
                    }))
                };
            })
        }));

        res.json({
            success: true,
            data: transformedData,
            notes: notes || []
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch menu categories';
        console.error('Error fetching menu categories:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Get menu category by ID
 */
export const getMenuCategoryById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('menu_categories')
            .select('*, items:menu_items(*)')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Menu category not found'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch menu category';
        console.error('Error fetching menu category:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Create menu category
 */
export const createMenuCategory = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            name,
            code,
            description,
            image_url,
            display_order,
            department_id,
            is_food,
            is_veg,
            available_from,
            available_until,
            available_days,
            is_active
        } = req.body;

        if (!name) {
            return res.status(400).json({
                success: false,
                error: 'name is required'
            });
        }

        // Check if a category with the same code exists (including deleted/inactive ones)
        if (code) {
            const { data: existingCategory } = await supabase
                .from('menu_categories')
                .select('id, is_deleted, is_active')
                .eq('restaurant_id', restaurantId)
                .eq('code', code.trim().toUpperCase())
                .single();

            // If exists and is deleted or inactive, update it instead of creating new
            if (existingCategory) {
                const { data: updatedCategory, error: updateError } = await supabase
                    .from('menu_categories')
                    .update({
                        name: name.trim(),
                        description: description?.trim() || null,
                        image_url: image_url || null,
                        display_order: display_order || 0,
                        department_id: department_id && department_id.trim() !== '' ? department_id.trim() : null,
                        is_food: is_food !== undefined ? is_food : true,
                        is_veg: is_veg !== undefined ? is_veg : true,
                        available_from: available_from || null,
                        available_until: available_until || null,
                        available_days: available_days || null,
                        is_active: is_active !== undefined ? is_active : true,
                        is_deleted: false
                    })
                    .eq('id', existingCategory.id)
                    .select()
                    .single();

                if (updateError) throw updateError;

                // Emit socket event for category update/reactivation
                const io: Server = req.app.get('io');
                if (io && updatedCategory) {
                    const socketPayload = {
                        id: updatedCategory.id,
                        category_id: updatedCategory.id,
                        name: updatedCategory.name,
                        code: updatedCategory.code,
                        description: updatedCategory.description,
                        image_url: updatedCategory.image_url,
                        display_order: updatedCategory.display_order,
                        department_id: updatedCategory.department_id,
                        is_active: updatedCategory.is_active
                    };
                    io.to(`restaurant:${restaurantId}`).emit('category_add', socketPayload);
                    console.log(`⚡ Emitted category_add event for reactivated category: ${updatedCategory.id}`);
                }

                return res.status(200).json({
                    success: true,
                    message: 'Menu category reactivated successfully',
                    data: updatedCategory
                });
            }
        }

        const { data, error } = await supabase
            .from('menu_categories')
            .insert({
                restaurant_id: restaurantId,
                name: name.trim(),
                code: code?.trim().toUpperCase() || null,
                description: description?.trim() || null,
                image_url: image_url || null,
                display_order: display_order || 0,
                department_id: department_id && department_id.trim() !== '' ? department_id.trim() : null,
                is_food: is_food !== undefined ? is_food : true,
                is_veg: is_veg !== undefined ? is_veg : true,
                available_from: available_from || null,
                available_until: available_until || null,
                available_days: available_days || null,
                is_active: is_active !== undefined ? is_active : true
            })
            .select()
            .single();

        if (error) throw error;

        // Emit socket event for new category
        const io: Server = req.app.get('io');
        if (io && data) {
            const socketPayload = {
                id: data.id,
                category_id: data.id,
                name: data.name,
                code: data.code,
                description: data.description,
                image_url: data.image_url,
                display_order: data.display_order,
                department_id: data.department_id,
                is_active: data.is_active
            };
            io.to(`restaurant:${restaurantId}`).emit('category_add', socketPayload);
            console.log(`⚡ Emitted category_add event for category: ${data.id}`);
        }

        res.status(201).json({
            success: true,
            message: 'Menu category created successfully',
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create menu category';
        console.error('Error creating menu category:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Update menu category
 */
export const updateMenuCategory = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const updateData: any = {};

        const allowedFields = [
            'name', 'code', 'description', 'image_url', 'display_order',
            'department_id', 'is_food', 'is_veg',
            'available_from', 'available_until', 'available_days', 'is_active'
        ];

        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                if (field === 'name' || field === 'code' || field === 'description') {
                    updateData[field] = req.body[field]?.trim() || null;
                } else if (field === 'code' && req.body[field]) {
                    updateData[field] = req.body[field].trim().toUpperCase();
                } else if (field === 'department_id') {
                    // Convert empty strings to null for UUID fields
                    updateData[field] = req.body[field] && req.body[field].trim() !== '' ? req.body[field].trim() : null;
                } else {
                    updateData[field] = req.body[field];
                }
            }
        });

        const { data, error } = await supabase
            .from('menu_categories')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Menu category not found'
            });
        }

        // Emit socket event for category update
        const io: Server = req.app.get('io');
        if (io && data) {
            const restaurantId = data.restaurant_id;

            // Build payload with only changed fields (like item_edit)
            const socketPayload: any = {
                id: data.id,
                category_id: data.id
            };

            // Only include fields that were actually updated
            if (updateData.name !== undefined) socketPayload.name = data.name;
            if (updateData.code !== undefined) socketPayload.code = data.code;
            if (updateData.description !== undefined) socketPayload.description = data.description;
            if (updateData.image_url !== undefined) socketPayload.image_url = data.image_url;
            if (updateData.display_order !== undefined) socketPayload.display_order = data.display_order;
            if (updateData.department_id !== undefined) socketPayload.department_id = data.department_id;
            if (updateData.is_active !== undefined) socketPayload.is_active = data.is_active;

            io.to(`restaurant:${restaurantId}`).emit('category_edit', socketPayload);
            console.log(`⚡ Emitted category_edit event for category: ${data.id}`);

            // Also emit category_active/category_inactive if is_active changed
            if (updateData.is_active !== undefined) {
                if (data.is_active) {
                    io.to(`restaurant:${restaurantId}`).emit('category_active', { id: data.id, category_id: data.id });
                    console.log(`⚡ Emitted category_active event for category: ${data.id}`);
                } else {
                    io.to(`restaurant:${restaurantId}`).emit('category_inactive', { id: data.id, category_id: data.id });
                    console.log(`⚡ Emitted category_inactive event for category: ${data.id}`);
                }
            }
        }

        res.json({
            success: true,
            message: 'Menu category updated successfully',
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update menu category';
        console.error('Error updating menu category:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Delete menu category (soft delete)
 */
export const deleteMenuCategory = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        // 1. Fetch category data to get restaurant_id
        const { data: category, error: fetchError } = await supabase
            .from('menu_categories')
            .select('restaurant_id')
            .eq('id', id)
            .single();

        if (fetchError || !category) {
            return res.status(404).json({
                success: false,
                error: 'Menu category not found'
            });
        }

        const restaurantId = category.restaurant_id;

        // 2. Soft delete the category
        const { error: categoryError } = await supabase
            .from('menu_categories')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id);

        if (categoryError) throw categoryError;

        // 3. Find and soft delete all items in this category
        const { data: itemsToDelete, error: itemsFetchError } = await supabase
            .from('menu_items')
            .select('id')
            .eq('category_id', id)
            .eq('is_deleted', false);

        if (itemsFetchError) throw itemsFetchError;

        // Soft delete items if found
        if (itemsToDelete && itemsToDelete.length > 0) {
            const itemIds = itemsToDelete.map(item => item.id);

            const { error: itemsDeleteError } = await supabase
                .from('menu_items')
                .update({ is_deleted: true, is_active: false })
                .in('id', itemIds);

            if (itemsDeleteError) throw itemsDeleteError;

            // Emit socket event for each item deletion
            const io: Server = req.app.get('io');
            if (io) {
                itemIds.forEach(itemId => {
                    io.to(`restaurant:${restaurantId}`).emit('item_remove', { item_id: itemId, id: itemId });
                    io.to(`restaurant:${restaurantId}`).emit('item_remove', itemId);
                });
                console.log(`⚡ Emitted item_remove events for ${itemIds.length} items from deleted category: ${id}`);
            }
        }

        // 4. Emit socket event for category deletion
        const io: Server = req.app.get('io');
        if (io) {
            io.to(`restaurant:${restaurantId}`).emit('category_remove', { id: id, category_id: id });
            io.to(`restaurant:${restaurantId}`).emit('category_remove', id);
            console.log(`⚡ Emitted category_remove event for category: ${id}`);
        }

        res.json({
            success: true,
            message: 'Menu category and associated items deleted successfully'
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete menu category';
        console.error('Error deleting menu category:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

// ============================================
// MENU ITEMS MANAGEMENT
// ============================================

/**
 * Get all menu items for a restaurant or category
 */
export const getMenuItems = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { category_id, is_active, department_id } = req.query;

        let query = supabase
            .from('menu_items')
            .select('*, category:menu_categories(*), variants:item_variants(*), addons:item_addon_mapping(addon_id, is_default, is_required, addons:item_addons(*)), menu_item_departments(department_id, kitchen_departments(id, name))')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('display_order', { ascending: true });

        if (category_id) {
            query = query.eq('category_id', category_id as string);
        }

        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        if (department_id) {
            query = query.eq('department_id', department_id as string);
        }

        const { data, error } = await query;

        if (error) throw error;

        // Transform data to use default variant price as base_price and extract department_ids
        const transformedData = (data || []).map((item: any) => {
            const rawVariants = item.variants || [];
            const variants = rawVariants.filter((v: any) => !v.is_deleted);
            const defaultVariant = variants.find((v: any) => v.is_default && v.is_active);
            const firstActiveVariant = variants.find((v: any) => v.is_active);

            // Use default variant price if available, otherwise first active variant, otherwise original base_price
            const effectiveBasePrice = defaultVariant?.price ?? firstActiveVariant?.price ?? item.base_price;

            // Extract department_ids from menu_item_departments
            const departmentIds = item.menu_item_departments
                ?.map((mid: any) => mid.department_id)
                .filter(Boolean) || [];

            // Extract departments info
            const departments = item.menu_item_departments
                ?.map((mid: any) => mid.kitchen_departments)
                .filter(Boolean) || [];

            return {
                ...item,
                base_price: effectiveBasePrice,
                original_base_price: item.base_price, // Keep original for reference
                variants: variants, // Return only non-deleted variants
                department_ids: departmentIds.length > 0 ? departmentIds : (item.department_id ? [item.department_id] : []), // New: multiple departments
                departments: departments, // Populated department info
            };
        });

        res.json({
            success: true,
            data: transformedData
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch menu items';
        console.error('Error fetching menu items:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Get menu item by ID
 */
export const getMenuItemById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('menu_items')
            .select('*, category:menu_categories(*), variants:item_variants(*), addons:item_addon_mapping(addon_id, is_default, is_required, addons:item_addons(*)), menu_item_departments(department_id, kitchen_departments(id, name))')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Menu item not found'
            });
        }

        // Extract department_ids from menu_item_departments
        const departmentIds = data.menu_item_departments
            ?.map((mid: any) => mid.department_id)
            .filter(Boolean) || [];

        // Extract departments info
        const departments = data.menu_item_departments
            ?.map((mid: any) => mid.kitchen_departments)
            .filter(Boolean) || [];

        const variants = (data.variants || []).filter((v: any) => !v.is_deleted);

        const transformedData = {
            ...data,
            variants,
            department_ids: departmentIds.length > 0 ? departmentIds : (data.department_id ? [data.department_id] : []),
            departments: departments,
        };

        res.json({
            success: true,
            data: transformedData
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch menu item';
        console.error('Error fetching menu item:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Create menu item
 */
export const createMenuItem = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            category_id,
            name,
            short_name,
            code,
            description,
            image_url,
            base_price,
            cost_price,
            // Note: gst_percentage and is_gst_inclusive are now at restaurant level, not per-item
            hsn_code,
            department_id, // Legacy: single department
            department_ids, // New: multiple departments array
            food_type, // Replaces is_veg: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG'
            is_bestseller,
            is_new,
            is_recommended,
            preparation_time_minutes,
            allergens,
            calories,
            tags,
            display_order,
            is_active,
            is_open_item
        } = req.body;

        if (!category_id || !name || base_price === undefined) {
            return res.status(400).json({
                success: false,
                error: 'category_id, name, and base_price are required'
            });
        }

        // Determine department_id (legacy) - use first from department_ids array or fallback to department_id
        const finalDepartmentId = (department_ids && Array.isArray(department_ids) && department_ids.length > 0)
            ? department_ids[0]
            : (department_id && department_id.trim() !== '' ? department_id.trim() : null);

        // Check if an item with the same code exists in this restaurant
        if (code) {
            const { data: existingItem, error: checkError } = await supabase
                .from('menu_items')
                .select('id, name, is_deleted')
                .eq('restaurant_id', restaurantId)
                .eq('code', code.trim().toUpperCase())
                .maybeSingle();

            if (checkError) throw checkError;

            if (existingItem) {
                if (!existingItem.is_deleted) {
                    // Item exists and is active - don't allow duplicate code
                    return res.status(400).json({
                        success: false,
                        error: `An active item with code "${code.toUpperCase()}" already exists: ${existingItem.name}`
                    });
                } else {
                    // Item exists but is deleted - reactivate and update it
                    console.log(`Reactivating deleted item ${existingItem.id} with code ${code}`);
                    const { data: reactivatedItem, error: updateError } = await supabase
                        .from('menu_items')
                        .update({
                            category_id,
                            name: name.trim(),
                            short_name: short_name?.trim() || null,
                            description: description?.trim() || null,
                            image_url: image_url || null,
                            base_price: parseFloat(base_price),
                            cost_price: cost_price ? parseFloat(cost_price) : null,
                            hsn_code: hsn_code || null,
                            department_id: finalDepartmentId,
                            food_type: food_type || 'VEG',
                            is_bestseller: is_bestseller || false,
                            is_new: is_new || false,
                            is_recommended: is_recommended || false,
                            is_open_item: is_open_item || false,
                            preparation_time_minutes: preparation_time_minutes || 15,
                            allergens: allergens || [],
                            calories: calories || null,
                            tags: tags || [],
                            display_order: display_order || 0,
                            is_active: is_active !== undefined ? is_active : true,
                            is_deleted: false // Reactivate
                        })
                        .eq('id', existingItem.id)
                        .select()
                        .single();

                    if (updateError) throw updateError;

                    // Support multiple departments for reactivated item
                    const deptIdsToInsert = (department_ids && Array.isArray(department_ids) && department_ids.length > 0)
                        ? department_ids.filter((id: string) => id && id.trim() !== '')
                        : (finalDepartmentId ? [finalDepartmentId] : []);

                    if (deptIdsToInsert.length > 0) {
                        // Clear existing departments first
                        await supabase.from('menu_item_departments').delete().eq('menu_item_id', existingItem.id);

                        const junctionInserts = deptIdsToInsert.map((deptId: string) => ({
                            menu_item_id: existingItem.id,
                            department_id: deptId.trim()
                        }));

                        const { error: junctionError } = await supabase
                            .from('menu_item_departments')
                            .insert(junctionInserts);

                        if (junctionError) console.error('Error updating departments for reactivated item:', junctionError);
                    }

                    // Emit socket event for reactivation (similar to category_add)
                    const io: Server = req.app.get('io');
                    if (io && reactivatedItem) {
                        io.to(`restaurant:${restaurantId}`).emit('item_add', reactivatedItem);
                    }

                    return res.status(200).json({
                        success: true,
                        message: 'Menu item reactivated successfully',
                        data: reactivatedItem
                    });
                }
            }
        }

        const { data, error } = await supabase
            .from('menu_items')
            .insert({
                restaurant_id: restaurantId,
                category_id,
                name: name.trim(),
                code: code?.trim().toUpperCase() || null,
                short_name: short_name?.trim() || null,
                description: description?.trim() || null,
                image_url: image_url || null,
                base_price: parseFloat(base_price),
                cost_price: cost_price ? parseFloat(cost_price) : null,
                hsn_code: hsn_code || null,
                department_id: finalDepartmentId,
                food_type: food_type || 'VEG',
                is_bestseller: is_bestseller || false,
                is_new: is_new || false,
                is_recommended: is_recommended || false,
                is_open_item: is_open_item || false,
                preparation_time_minutes: preparation_time_minutes || 15,
                allergens: allergens || [],
                calories: calories || null,
                tags: tags || [],
                display_order: display_order || 0,
                is_active: is_active !== undefined ? is_active : true
            })
            .select()
            .single();

        if (error) throw error;

        // Handle multiple departments: Insert into menu_item_departments junction table
        const deptIdsToInsert = (department_ids && Array.isArray(department_ids) && department_ids.length > 0)
            ? department_ids.filter((id: string) => id && id.trim() !== '')
            : (finalDepartmentId ? [finalDepartmentId] : []);

        if (deptIdsToInsert.length > 0) {
            const junctionInserts = deptIdsToInsert.map((deptId: string) => ({
                menu_item_id: data.id,
                department_id: deptId.trim()
            }));

            const { error: junctionError } = await supabase
                .from('menu_item_departments')
                .insert(junctionInserts);

            if (junctionError) {
                console.error('Error inserting menu_item_departments:', junctionError);
            }
        }

        // Emit socket event for new menu item
        const io: Server = req.app.get('io');
        if (io && data) {
            // Fetch variants and addons for the new item
            const { data: variants } = await supabase
                .from('item_variants')
                .select('*')
                .eq('item_id', data.id)
                .eq('is_deleted', false);

            const { data: addonMappings } = await supabase
                .from('item_addon_mapping')
                .select(`
                    addon_id,
                    is_default,
                    is_required,
                    max_quantity,
                    addons:item_addons(*)
                `)
                .eq('item_id', data.id);

            const addons = addonMappings?.map((mapping: any) => ({
                id: mapping.addons?.id,
                name: mapping.addons?.name,
                price: mapping.addons?.price,
                description: mapping.addons?.description,
                is_default: mapping.is_default,
                is_required: mapping.is_required,
                max_quantity: mapping.max_quantity || 1
            })) || [];

            const socketPayload = {
                item_id: data.id,
                category_id: data.category_id,
                name: data.name,
                code: data.code,
                short_name: data.short_name,
                description: data.description,
                base_price: data.base_price,
                food_type: data.food_type,
                image_url: data.image_url,
                is_available: data.is_active,
                department_id: data.department_id,
                is_open_item: data.is_open_item,
                variants: variants?.map((v: any) => ({
                    id: v.id,
                    name: v.name,
                    price: v.price,
                    variant_type: v.variant_type,
                    is_default: v.is_default
                })) || [],
                addons: addons
            };

            io.to(`restaurant:${restaurantId}`).emit('item_add', socketPayload);
            console.log(`⚡ Emitted item_add event for item: ${data.id}`);
        }

        res.status(201).json({
            success: true,
            message: 'Menu item created successfully',
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create menu item';
        console.error('Error creating menu item:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Bulk update department assignments for multiple menu items
 */
export const bulkUpdateDepartmentAssignments = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { assignments } = req.body; // Array of { item_id: string, department_ids: string[] }

        if (!assignments || !Array.isArray(assignments)) {
            return res.status(400).json({
                success: false,
                error: 'assignments array is required'
            });
        }

        console.log(`📦 Bulk updating department assignments for ${assignments.length} items`);

        // Process all updates in a transaction-like manner
        const results = [];
        const errors = [];

        for (const assignment of assignments) {
            const { item_id, department_ids } = assignment;

            if (!item_id) {
                errors.push({ item_id: null, error: 'item_id is required' });
                continue;
            }

            try {
                // Verify item belongs to restaurant
                const { data: item, error: itemError } = await supabase
                    .from('menu_items')
                    .select('id, restaurant_id')
                    .eq('id', item_id)
                    .eq('restaurant_id', restaurantId)
                    .single();

                if (itemError || !item) {
                    errors.push({ item_id, error: 'Item not found or does not belong to restaurant' });
                    continue;
                }

                // Update legacy department_id to first department for backward compatibility
                const firstDeptId = (Array.isArray(department_ids) && department_ids.length > 0 && department_ids[0]?.trim())
                    ? department_ids[0].trim()
                    : null;

                // Update menu_items table
                const { error: updateError } = await supabase
                    .from('menu_items')
                    .update({ department_id: firstDeptId })
                    .eq('id', item_id);

                if (updateError) {
                    errors.push({ item_id, error: updateError.message });
                    continue;
                }

                // Delete existing department assignments
                const { error: deleteError } = await supabase
                    .from('menu_item_departments')
                    .delete()
                    .eq('menu_item_id', item_id);

                if (deleteError) {
                    errors.push({ item_id, error: `Failed to delete existing assignments: ${deleteError.message}` });
                    continue;
                }

                // Insert new department assignments
                if (Array.isArray(department_ids) && department_ids.length > 0) {
                    const validDeptIds = department_ids
                        .filter((id: string) => id && id.trim() !== '')
                        .map((id: string) => id.trim());

                    if (validDeptIds.length > 0) {
                        const deptAssignments = validDeptIds.map((deptId: string) => ({
                            menu_item_id: item_id,
                            department_id: deptId
                        }));

                        const { error: insertError } = await supabase
                            .from('menu_item_departments')
                            .insert(deptAssignments);

                        if (insertError) {
                            errors.push({ item_id, error: `Failed to insert assignments: ${insertError.message}` });
                            continue;
                        }
                    }
                }

                results.push({ item_id, success: true });
            } catch (error: any) {
                errors.push({ item_id, error: error.message || 'Unknown error' });
            }
        }

        // Emit socket events for updated items
        const io: Server = req.app.get('io');
        for (const result of results) {
            if (result.success) {
                // Fetch updated item to emit
                const { data: updatedItem } = await supabase
                    .from('menu_items')
                    .select('*, menu_item_departments(department_id)')
                    .eq('id', result.item_id)
                    .single();

                if (updatedItem) {
                    const departmentIds = (updatedItem.menu_item_departments || []).map((d: any) => d.department_id);
                    io.to(`restaurant:${restaurantId}`).emit('item_edit', {
                        item_id: updatedItem.id,
                        department_id: updatedItem.department_id,
                        department_ids: departmentIds
                    });
                }
            }
        }

        console.log(`✅ Bulk update completed: ${results.length} successful, ${errors.length} errors`);

        res.json({
            success: true,
            message: `Updated ${results.length} items${errors.length > 0 ? `, ${errors.length} errors` : ''}`,
            data: {
                successful: results.length,
                failed: errors.length,
                results,
                errors: errors.length > 0 ? errors : undefined
            }
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to bulk update department assignments';
        console.error('Error bulk updating department assignments:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Update menu item
 */
export const updateMenuItem = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        // Fetch current item to check for existing image and restaurant_id
        const { data: currentItem, error: fetchError } = await supabase
            .from('menu_items')
            .select('restaurant_id, image_url')
            .eq('id', id)
            .single();

        if (fetchError || !currentItem) {
            return res.status(404).json({
                success: false,
                error: 'Menu item not found'
            });
        }

        const updateData: any = {};

        const allowedFields = [
            'category_id', 'name', 'short_name', 'code', 'description', 'image_url',
            'base_price', 'cost_price', 'hsn_code',
            'department_id', 'department_ids', 'food_type', // Added department_ids
            'is_bestseller', 'is_new', 'is_recommended', 'is_open_item',
            'preparation_time_minutes', 'allergens', 'calories', 'tags',
            'display_order', 'is_active'
        ];

        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                if (field === 'name' || field === 'short_name' || field === 'code' || field === 'description' || field === 'image_url') {
                    updateData[field] = req.body[field]?.trim() || null;
                } else if (field === 'code' && req.body[field]) {
                    updateData[field] = req.body[field].trim().toUpperCase();
                } else if (field === 'base_price' || field === 'cost_price') {
                    // Handle numeric fields - allow 0 as valid value
                    // Note: gst_percentage is now at restaurant level, not per-item
                    // Check if value is explicitly null/undefined vs 0 or empty string
                    if (req.body[field] === null || req.body[field] === undefined) {
                        // For base_price, never allow null as it's required
                        if (field === 'base_price') {
                            // Skip updating base_price if null/undefined - keep existing value
                            return;
                        }
                        // For other numeric fields, allow null
                        updateData[field] = null;
                    } else if (req.body[field] === '' || req.body[field] === ' ') {
                        // Empty string - for base_price, skip; for others, set to null
                        if (field === 'base_price') {
                            return; // Skip updating base_price
                        }
                        updateData[field] = null;
                    } else {
                        // Parse the number value (including 0)
                        const numValue = parseFloat(req.body[field]);
                        if (!isNaN(numValue)) {
                            updateData[field] = numValue;
                        } else {
                            // Invalid number - for base_price, skip; for others, set to null
                            if (field === 'base_price') {
                                return; // Skip updating base_price
                            }
                            updateData[field] = null;
                        }
                    }
                } else if (field === 'department_id' || field === 'category_id') {
                    // Convert empty strings to null for UUID fields
                    updateData[field] = req.body[field] && req.body[field].trim() !== '' ? req.body[field].trim() : null;
                } else if (field === 'department_ids') {
                    // Handle department_ids array - don't add to updateData, handle separately
                    // Skip adding to updateData - we'll handle it after the update
                } else {
                    updateData[field] = req.body[field];
                }
            }
        });

        // Update legacy department_id to first department for backward compatibility
        const departmentIds = req.body.department_ids;
        if (departmentIds !== undefined) {
            if (Array.isArray(departmentIds) && departmentIds.length > 0) {
                const firstDeptId = departmentIds[0] && departmentIds[0].trim() !== '' ? departmentIds[0].trim() : null;
                updateData.department_id = firstDeptId;
            } else {
                updateData.department_id = null;
            }
        }

        // Check code uniqueness if code is being updated
        if (updateData.code) {
            const { data: conflictingItem } = await supabase
                .from('menu_items')
                .select('id, name')
                .eq('restaurant_id', currentItem.restaurant_id)
                .eq('code', updateData.code)
                .eq('is_deleted', false) // Only check active items
                .neq('id', id) // Exclude current item
                .maybeSingle();

            if (conflictingItem) {
                return res.status(400).json({
                    success: false,
                    error: `An active item with code "${updateData.code}" already exists: ${conflictingItem.name}`
                });
            }
        }

        const { data, error } = await supabase
            .from('menu_items')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Menu item not found'
            });
        }

        // Cleanup old image from storage if it was changed
        if (req.body.image_url !== undefined && currentItem?.image_url && req.body.image_url !== currentItem.image_url) {
            await deleteImageFromStorage(currentItem.image_url);
        }

        // Update menu_item_departments junction table if department_ids was provided
        if (departmentIds !== undefined) {
            // Delete existing department associations
            const { error: deleteError } = await supabase
                .from('menu_item_departments')
                .delete()
                .eq('menu_item_id', id);

            if (deleteError) {
                console.error('Error deleting menu_item_departments:', deleteError);
            }

            // Insert new department associations
            if (Array.isArray(departmentIds) && departmentIds.length > 0) {
                const validDeptIds = departmentIds.filter((deptId: string) => deptId && deptId.trim() !== '');
                if (validDeptIds.length > 0) {
                    const junctionInserts = validDeptIds.map((deptId: string) => ({
                        menu_item_id: id,
                        department_id: deptId.trim()
                    }));

                    const { error: insertError } = await supabase
                        .from('menu_item_departments')
                        .insert(junctionInserts);

                    if (insertError) {
                        console.error('Error inserting menu_item_departments:', insertError);
                    }
                }
            }
        }

        // Emit socket event for menu item update
        const io: Server = req.app.get('io');
        if (io && data) {
            // Get restaurant_id from the item
            const restaurantId = data.restaurant_id;

            // Build payload with only changed fields
            const socketPayload: any = {
                item_id: data.id,
                id: data.id // Support both item_id and id
            };

            // Only include fields that were actually updated
            if (updateData.name !== undefined) socketPayload.name = data.name;
            if (updateData.code !== undefined) socketPayload.code = data.code;
            if (updateData.short_name !== undefined) socketPayload.short_name = data.short_name;
            if (updateData.description !== undefined) socketPayload.description = data.description;
            if (updateData.base_price !== undefined) socketPayload.base_price = data.base_price;
            if (updateData.food_type !== undefined) socketPayload.food_type = data.food_type;
            if (updateData.image_url !== undefined) socketPayload.image_url = data.image_url;
            if (updateData.is_active !== undefined) socketPayload.is_available = data.is_active;
            if (updateData.department_id !== undefined) socketPayload.department_id = data.department_id;

            io.to(`restaurant:${restaurantId}`).emit('item_edit', socketPayload);
            console.log(`⚡ Emitted item_edit event for item: ${data.id}`);

            // Also emit item_active/item_inactive if is_active changed
            if (updateData.is_active !== undefined) {
                if (data.is_active) {
                    io.to(`restaurant:${restaurantId}`).emit('item_active', { item_id: data.id, id: data.id });
                    console.log(`⚡ Emitted item_active event for item: ${data.id}`);
                } else {
                    io.to(`restaurant:${restaurantId}`).emit('item_inactive', { item_id: data.id, id: data.id });
                    console.log(`⚡ Emitted item_inactive event for item: ${data.id}`);
                }
            }
        }

        res.json({
            success: true,
            message: 'Menu item updated successfully',
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update menu item';
        console.error('Error updating menu item:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Delete menu item (soft delete)
 */
export const deleteMenuItem = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        // 1. Soft delete the menu item
        const { data, error } = await supabase
            .from('menu_items')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Menu item not found'
            });
        }

        // 2. Soft delete associated variants
        const { error: variantsError } = await supabase
            .from('item_variants')
            .update({ is_deleted: true, is_active: false })
            .eq('item_id', id);

        if (variantsError) {
            console.error('Error soft-deleting item variants:', variantsError);
            // Continue as the item itself is already soft-deleted
        }

        // Emit socket event for menu item deletion
        const io: Server = req.app.get('io');
        if (io && data) {
            const restaurantId = data.restaurant_id;
            // Support both object and string format
            io.to(`restaurant:${restaurantId}`).emit('item_remove', { item_id: data.id, id: data.id });
            io.to(`restaurant:${restaurantId}`).emit('item_remove', data.id); // Also emit as string
            console.log(`⚡ Emitted item_remove event for item: ${data.id}`);
        }

        res.json({
            success: true,
            message: 'Menu item deleted successfully'
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete menu item';
        console.error('Error deleting menu item:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

// ============================================
// ITEM VARIANTS MANAGEMENT
// ============================================

/**
 * Get all variants for a menu item
 */
export const getItemVariants = async (req: Request, res: Response) => {
    try {
        const { itemId } = req.params;

        const { data, error } = await supabase
            .from('item_variants')
            .select('*')
            .eq('item_id', itemId)
            .eq('is_deleted', false)
            .order('display_order', { ascending: true });

        if (error) throw error;

        res.json({
            success: true,
            data: data || []
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch item variants';
        console.error('Error fetching item variants:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Create item variant
 */
export const createItemVariant = async (req: Request, res: Response) => {
    try {
        const { itemId } = req.params;
        const {
            name,
            variant_type,
            price,
            cost_price,
            display_order,
            is_default,
            is_active
        } = req.body;

        if (!name || price === undefined) {
            return res.status(400).json({
                success: false,
                error: 'name and price are required'
            });
        }

        // If setting as default, unset other defaults for this item
        if (is_default) {
            await supabase
                .from('item_variants')
                .update({ is_default: false })
                .eq('item_id', itemId);
        }

        const { data, error } = await supabase
            .from('item_variants')
            .insert({
                item_id: itemId,
                name: name.trim(),
                variant_type: variant_type || 'SIZE',
                price: parseFloat(price),
                cost_price: cost_price ? parseFloat(cost_price) : null,
                display_order: display_order || 0,
                is_default: is_default || false,
                is_active: is_active !== undefined ? is_active : true
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Item variant created successfully',
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create item variant';
        console.error('Error creating item variant:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Update item variant
 */
export const updateItemVariant = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const updateData: any = {};

        const allowedFields = [
            'name', 'variant_type', 'price', 'cost_price',
            'display_order', 'is_default', 'is_active'
        ];

        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                if (field === 'name') {
                    updateData[field] = req.body[field]?.trim();
                } else if (field === 'price' || field === 'cost_price') {
                    updateData[field] = parseFloat(req.body[field]);
                } else {
                    updateData[field] = req.body[field];
                }
            }
        });

        // If setting as default, unset other defaults for this item
        if (updateData.is_default) {
            const { data: variant } = await supabase
                .from('item_variants')
                .select('item_id')
                .eq('id', id)
                .single();

            if (variant) {
                await supabase
                    .from('item_variants')
                    .update({ is_default: false })
                    .eq('item_id', variant.item_id)
                    .neq('id', id);
            }
        }

        const { data, error } = await supabase
            .from('item_variants')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Item variant not found'
            });
        }

        res.json({
            success: true,
            message: 'Item variant updated successfully',
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update item variant';
        console.error('Error updating item variant:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Delete item variant (soft delete)
 */
export const deleteItemVariant = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('item_variants')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Item variant not found'
            });
        }

        res.json({
            success: true,
            message: 'Item variant deleted successfully'
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete item variant';
        console.error('Error deleting item variant:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

// ============================================
// ITEM ADDONS MANAGEMENT
// ============================================

/**
 * Get all addons for a restaurant
 */
export const getItemAddons = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { is_active, addon_type } = req.query;

        let query = supabase
            .from('item_addons')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('name', { ascending: true });

        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        if (addon_type) {
            query = query.eq('addon_type', addon_type as string);
        }

        const { data, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data: data || []
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch item addons';
        console.error('Error fetching item addons:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Get addon by ID
 */
export const getItemAddonById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('item_addons')
            .select('*')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Item addon not found'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to fetch item addon';
        console.error('Error fetching item addon:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Create item addon
 */
export const createItemAddon = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            name,
            description,
            price,
            applicable_categories,
            applicable_items,
            addon_type,
            max_quantity,
            is_active
        } = req.body;

        if (!name || price === undefined) {
            return res.status(400).json({
                success: false,
                error: 'name and price are required'
            });
        }

        const { data, error } = await supabase
            .from('item_addons')
            .insert({
                restaurant_id: restaurantId,
                name: name.trim(),
                description: description?.trim() || null,
                price: parseFloat(price),
                applicable_categories: applicable_categories || [],
                applicable_items: applicable_items || [],
                addon_type: addon_type || 'EXTRA',
                max_quantity: max_quantity || 5,
                is_active: is_active !== undefined ? is_active : true
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Item addon created successfully',
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to create item addon';
        console.error('Error creating item addon:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Update item addon
 */
export const updateItemAddon = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const updateData: any = {};

        const allowedFields = [
            'name', 'description', 'price', 'applicable_categories',
            'applicable_items', 'addon_type', 'max_quantity', 'is_active'
        ];

        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                if (field === 'name' || field === 'description') {
                    updateData[field] = req.body[field]?.trim() || null;
                } else if (field === 'price') {
                    updateData[field] = parseFloat(req.body[field]);
                } else {
                    updateData[field] = req.body[field];
                }
            }
        });

        const { data, error } = await supabase
            .from('item_addons')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Item addon not found'
            });
        }

        res.json({
            success: true,
            message: 'Item addon updated successfully',
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to update item addon';
        console.error('Error updating item addon:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Delete item addon (soft delete)
 */
export const deleteItemAddon = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('item_addons')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Item addon not found'
            });
        }

        res.json({
            success: true,
            message: 'Item addon deleted successfully'
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to delete item addon';
        console.error('Error deleting item addon:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

// ============================================
// ITEM ADDON MAPPING MANAGEMENT
// ============================================

/**
 * Link addon to menu item
 */
export const linkItemAddon = async (req: Request, res: Response) => {
    try {
        const { itemId } = req.params;
        const { addon_id, is_default, is_required } = req.body;

        if (!addon_id) {
            return res.status(400).json({
                success: false,
                error: 'addon_id is required'
            });
        }

        const { data, error } = await supabase
            .from('item_addon_mapping')
            .upsert({
                item_id: itemId,
                addon_id,
                is_default: is_default || false,
                is_required: is_required || false
            }, {
                onConflict: 'item_id,addon_id'
            })
            .select()
            .single();

        if (error) throw error;

        res.json({
            success: true,
            message: 'Addon linked to item successfully',
            data
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to link addon';
        console.error('Error linking addon:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Unlink addon from menu item
 */
export const unlinkItemAddon = async (req: Request, res: Response) => {
    try {
        const { itemId, addonId } = req.params;

        const { error } = await supabase
            .from('item_addon_mapping')
            .delete()
            .eq('item_id', itemId)
            .eq('addon_id', addonId);

        if (error) throw error;

        res.json({
            success: true,
            message: 'Addon unlinked from item successfully'
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to unlink addon';
        console.error('Error unlinking addon:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

// ============================================
// MENU IMAGE UPLOAD MANAGEMENT
// ============================================

/**
 * Upload menu item image
 */
export const uploadMenuItemImage = async (req: MulterRequest, res: Response) => {
    try {
        const { restaurantId } = req.params;

        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: 'No file uploaded'
            });
        }

        const file = req.file;
        const fileExt = file.originalname.split('.').pop();
        const fileName = `menu-items/${restaurantId}/${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
        const filePath = fileName;

        // Upload to Supabase Storage
        const { error: uploadError } = await supabase.storage
            .from('images')
            .upload(filePath, file.buffer, {
                contentType: file.mimetype,
                upsert: false
            });

        if (uploadError) {
            console.error('Supabase upload error:', uploadError);
            throw uploadError;
        }

        // Get public URL
        const { data: urlData } = supabase.storage
            .from('images')
            .getPublicUrl(filePath);

        if (!urlData) {
            throw new Error('Failed to get public URL');
        }

        res.json({
            success: true,
            message: 'Image uploaded successfully',
            data: {
                image_url: urlData.publicUrl,
                file_path: filePath
            }
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to upload image';
        console.error('Error uploading menu item image:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

/**
 * Helper to delete an image from Supabase storage given its public URL
 */
const deleteImageFromStorage = async (imageUrl: string | null) => {
    if (!imageUrl) return;

    try {
        // Supabase public URL format: .../storage/v1/object/public/images/path/to/file
        const marker = '/public/images/';
        const index = imageUrl.indexOf(marker);

        if (index !== -1) {
            const path = imageUrl.substring(index + marker.length);
            if (path) {
                const { error } = await supabase.storage
                    .from('images')
                    .remove([path]);

                if (error) {
                    console.error('Error removing image from storage:', error);
                } else {
                    console.log('Successfully removed image from storage:', path);
                }
            }
        }
    } catch (error) {
        console.error('Error parsing image URL for deletion:', error);
    }
};

/**
 * Upload menu category image
 */
export const uploadMenuCategoryImage = async (req: MulterRequest, res: Response) => {
    try {
        const { restaurantId } = req.params;

        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: 'No file uploaded'
            });
        }

        const file = req.file;
        const fileExt = file.originalname.split('.').pop();
        const fileName = `menu-categories/${restaurantId}/${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
        const filePath = fileName;

        // Upload to Supabase Storage
        const { error: uploadError } = await supabase.storage
            .from('images')
            .upload(filePath, file.buffer, {
                contentType: file.mimetype,
                upsert: false
            });

        if (uploadError) {
            console.error('Supabase upload error:', uploadError);
            throw uploadError;
        }

        // Get public URL
        const { data: urlData } = supabase.storage
            .from('images')
            .getPublicUrl(filePath);

        if (!urlData) {
            throw new Error('Failed to get public URL');
        }

        res.json({
            success: true,
            message: 'Image uploaded successfully',
            data: {
                image_url: urlData.publicUrl,
                file_path: filePath
            }
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to upload image';
        console.error('Error uploading menu category image:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};

// ============================================
// OPEN ITEM MANAGEMENT
// ============================================

/**
 * Ensure Open Item category and menu item exist for a restaurant
 * Creates them if they don't exist, returns the open item
 */
export const ensureOpenItemExists = async (restaurantId: string): Promise<{
    category: any;
    item: any;
} | null> => {
    try {
        // Check if ANY Open Item exists for this restaurant
        // We no longer enforce a specific category code 'OPEN_ITEM'
        const { data: item } = await supabase
            .from('menu_items')
            .select(`
                *,
                category:menu_categories(*)
            `)
            .eq('restaurant_id', restaurantId)
            .eq('is_open_item', true)
            .eq('is_active', true)
            .eq('is_deleted', false)
            .maybeSingle(); // Use maybeSingle() to avoid error if none or multiple (returns first)

        if (!item) {
            console.log(`⚠️ Open Item menu item not found for restaurant ${restaurantId}`);
            return null;
        }

        // Return structure expected by frontend
        return {
            category: item.category,
            item: item
        };
    } catch (error) {
        console.error('Error in ensureOpenItemExists:', error);
        return null;
    }
};

/**
 * Get or create Open Item for a restaurant (API endpoint)
 */
export const getOpenItem = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;

        const result = await ensureOpenItemExists(restaurantId);

        if (!result) {
            return res.status(500).json({
                success: false,
                error: 'Failed to get or create Open Item'
            });
        }

        res.json({
            success: true,
            data: {
                category: result.category,
                item: result.item
            }
        });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to get Open Item';
        console.error('Error getting Open Item:', error);
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};
