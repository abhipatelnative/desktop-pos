/**
 * Tables, Areas & Sections Controller
 * 
 * Handles business logic for restaurant table management.
 * Hierarchy: Restaurant → Areas → Sections → Tables
 */

import { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from '../config/credentials';

// Initialize Supabase client with service role (for server-side operations)
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const ALLOWED_TABLE_STATUSES = new Set(['AVAILABLE', 'OCCUPIED']);

// ============================================
// AREAS MANAGEMENT
// ============================================

/**
 * Get all areas for a restaurant
 */
export const getAreas = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { is_active } = req.query;

        let query = supabase
            .from('restaurant_areas')
            .select(`
                *,
                sections:restaurant_sections(
                    *,
                    tables:restaurant_tables(*)
                )
            `)
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('display_order', { ascending: true })
            // Order nested sections by display_order
            .order('display_order', { ascending: true, foreignTable: 'restaurant_sections' })
            // Order nested tables by display_order, then table_number
            .order('display_order', { ascending: true, foreignTable: 'restaurant_sections.restaurant_tables' })
            .order('table_number', { ascending: true, foreignTable: 'restaurant_sections.restaurant_tables' });

        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        const { data, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data: data || []
        });
    } catch (error: any) {
        console.error('Error fetching areas:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch areas'
        });
    }
};

/**
 * Get area by ID
 */
export const getAreaById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('restaurant_areas')
            .select('*, sections:restaurant_sections(*, tables:restaurant_tables(*))')
            .eq('id', id)
            .eq('is_deleted', false)
            // Order nested sections by display_order
            .order('display_order', { ascending: true, foreignTable: 'restaurant_sections' })
            // Order nested tables by display_order, then table_number
            .order('display_order', { ascending: true, foreignTable: 'restaurant_sections.restaurant_tables' })
            .order('table_number', { ascending: true, foreignTable: 'restaurant_sections.restaurant_tables' })
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Area not found'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error fetching area:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch area'
        });
    }
};

/**
 * Create area
 */
export const createArea = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            name,
            code,
            description,
            display_order,
            floor_number,
            is_active
        } = req.body;

        if (!name) {
            return res.status(400).json({
                success: false,
                error: 'name is required'
            });
        }

        const { data, error } = await supabase
            .from('restaurant_areas')
            .insert({
                restaurant_id: restaurantId,
                name: name.trim(),
                code: code?.trim().toUpperCase() || null,
                description: description?.trim() || null,
                display_order: display_order || 0,
                floor_number: floor_number || 0,
                is_active: is_active !== undefined ? is_active : true
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Area created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error creating area:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create area'
        });
    }
};

/**
 * Update area
 */
export const updateArea = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const {
            name,
            code,
            description,
            display_order,
            floor_number,
            is_active
        } = req.body;

        const updateData: any = {};

        if (name !== undefined) updateData.name = name.trim();
        if (code !== undefined) updateData.code = code?.trim().toUpperCase() || null;
        if (description !== undefined) updateData.description = description?.trim() || null;
        if (display_order !== undefined) updateData.display_order = display_order;
        if (floor_number !== undefined) updateData.floor_number = floor_number;
        if (is_active !== undefined) updateData.is_active = is_active;

        const { data, error } = await supabase
            .from('restaurant_areas')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Area not found'
            });
        }

        res.json({
            success: true,
            message: 'Area updated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error updating area:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update area'
        });
    }
};

/**
 * Delete area (soft delete)
 */
export const deleteArea = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('restaurant_areas')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Area not found'
            });
        }

        res.json({
            success: true,
            message: 'Area deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting area:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete area'
        });
    }
};

// ============================================
// SECTIONS MANAGEMENT
// ============================================

/**
 * Get all sections for an area
 */
export const getSections = async (req: Request, res: Response) => {
    try {
        const { restaurantId, areaId } = req.params;
        const { is_active } = req.query;

        let query = supabase
            .from('restaurant_sections')
            .select('*, tables:restaurant_tables(*)')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('display_order', { ascending: true });

        if (areaId) {
            query = query.eq('area_id', areaId);
        }

        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        const { data, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data: data || []
        });
    } catch (error: any) {
        console.error('Error fetching sections:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch sections'
        });
    }
};

/**
 * Get section by ID
 */
export const getSectionById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('restaurant_sections')
            .select('*, area:restaurant_areas(*), tables:restaurant_tables(*)')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Section not found'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error fetching section:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch section'
        });
    }
};

/**
 * Create section
 */
export const createSection = async (req: Request, res: Response) => {
    try {
        const { restaurantId, areaId } = req.params;
        const {
            name,
            code,
            description,
            display_order,
            is_smoking_allowed,
            is_ac,
            is_outdoor,
            price_markup_percentage,
            is_active
        } = req.body;

        if (!name || !areaId) {
            return res.status(400).json({
                success: false,
                error: 'name and areaId are required'
            });
        }

        const { data, error } = await supabase
            .from('restaurant_sections')
            .insert({
                restaurant_id: restaurantId,
                area_id: areaId,
                name: name.trim(),
                code: code?.trim().toUpperCase() || null,
                description: description?.trim() || null,
                display_order: display_order || 0,
                is_smoking_allowed: is_smoking_allowed || false,
                is_ac: is_ac !== undefined ? is_ac : true,
                is_outdoor: is_outdoor || false,
                price_markup_percentage: price_markup_percentage || 0,
                is_active: is_active !== undefined ? is_active : true
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Section created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error creating section:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create section'
        });
    }
};

/**
 * Update section
 */
export const updateSection = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const {
            name,
            code,
            description,
            display_order,
            is_smoking_allowed,
            is_ac,
            is_outdoor,
            price_markup_percentage,
            is_active
        } = req.body;

        console.log('Updating section:', id, 'with data:', { name, code });

        const updateData: any = {};

        if (name !== undefined) updateData.name = name.trim();
        if (code !== undefined) updateData.code = code?.trim().toUpperCase() || null;
        if (description !== undefined) updateData.description = description?.trim() || null;
        if (display_order !== undefined) updateData.display_order = display_order;
        if (is_smoking_allowed !== undefined) updateData.is_smoking_allowed = is_smoking_allowed;
        if (is_ac !== undefined) updateData.is_ac = is_ac;
        if (is_outdoor !== undefined) updateData.is_outdoor = is_outdoor;
        if (price_markup_percentage !== undefined) updateData.price_markup_percentage = price_markup_percentage;
        if (is_active !== undefined) updateData.is_active = is_active;

        const { data, error } = await supabase
            .from('restaurant_sections')
            .update(updateData)
            .eq('id', id)
            .select('*');

        if (error) {
            console.error('Supabase error:', error);
            throw error;
        }

        if (!data || data.length === 0) {
            console.error('Section not found:', id);
            return res.status(404).json({
                success: false,
                error: 'Section not found'
            });
        }

        console.log('Section updated successfully:', data[0]);

        res.json({
            success: true,
            message: 'Section updated successfully',
            data: data[0]
        });
    } catch (error: any) {
        console.error('Error updating section:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update section'
        });
    }
};

/**
 * Delete section (soft delete)
 */
export const deleteSection = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('restaurant_sections')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Section not found'
            });
        }

        res.json({
            success: true,
            message: 'Section deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting section:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete section'
        });
    }
};

// ============================================
// TABLES MANAGEMENT
// ============================================

/**
 * Get all tables for a restaurant/area/section
 * Supports filtering by table status: empty, occupied, all
 */
export const getTables = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { area_id, section_id, is_active, status, table_status } = req.query;

        // Fetch tables with order information for status display
        let query = supabase
            .from('restaurant_tables')
            .select(`
                *,
                area:restaurant_areas(*),
                section:restaurant_sections(*)
            `)
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('table_number', { ascending: true });

        if (area_id) {
            query = query.eq('area_id', area_id as string);
        }

        if (section_id) {
            query = query.eq('section_id', section_id as string);
        }

        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        // Legacy support for table_status parameter
        if (table_status) {
            query = query.eq('status', table_status as string);
        }

        const { data: tables, error } = await query;

        if (error) throw error;

        // Apply status filtering after fetching (to check current_order_id)
        let filteredTables = tables || [];

        if (status) {
            if (status === 'empty') {
                filteredTables = filteredTables.filter((t: any) =>
                    t.status === 'AVAILABLE' && !t.current_order_id
                );
            } else if (status === 'occupied') {
                filteredTables = filteredTables.filter((t: any) =>
                    t.status === 'OCCUPIED' || t.current_order_id
                );
            }
            // 'all' doesn't filter anything
        }

        if (error) throw error;

        // Fetch current orders separately for tables that have current_order_id
        // This avoids the relationship schema cache issue
        const tablesWithOrders = await Promise.all(
            filteredTables.map(async (table: any) => {
                if (table.current_order_id) {
                    try {
                        const { data: order } = await supabase
                            .from('pos_orders')
                            .select('id, order_number, total_amount, status')
                            .eq('id', table.current_order_id)
                            .single();

                        if (order) {
                            table.current_order = order;
                        }
                    } catch (orderError) {
                        // If order not found, just continue without it
                        console.warn(`Order ${table.current_order_id} not found for table ${table.id}`);
                    }
                }
                return table;
            })
        );

        res.json({
            success: true,
            data: tablesWithOrders || []
        });
    } catch (error: any) {
        console.error('Error fetching tables:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch tables'
        });
    }
};

/**
 * Get complete hierarchy: Floors → Areas → Sections → Tables
 * Groups areas by floor_number and includes all nested data with orders
 * Supports filtering by table status: empty, occupied, all
 */
export const getTablesHierarchy = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            is_active,
            area_id,
            area_code,
            section_id,
            section_code,
            table_status,
            status, // New parameter for filtering: empty, occupied, all
            table_id,
            floor_number
        } = req.query;

        // Fetch all areas with their sections and tables
        let areasQuery = supabase
            .from('restaurant_areas')
            .select(`
                *,
                sections:restaurant_sections(
                    *,
                    tables:restaurant_tables(*)
                )
            `)
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('floor_number', { ascending: true })
            .order('display_order', { ascending: true })
            // Order nested sections by display_order
            .order('display_order', { ascending: true, foreignTable: 'restaurant_sections' })
            // Order nested tables by display_order, then table_number
            .order('display_order', { ascending: true, foreignTable: 'restaurant_sections.restaurant_tables' })
            .order('table_number', { ascending: true, foreignTable: 'restaurant_sections.restaurant_tables' });

        // Filter areas
        if (is_active !== undefined) {
            areasQuery = areasQuery.eq('is_active', is_active === 'true');
        }
        if (area_id) {
            areasQuery = areasQuery.eq('id', area_id as string);
        }
        if (area_code) {
            areasQuery = areasQuery.eq('code', area_code as string);
        }
        if (floor_number !== undefined) {
            areasQuery = areasQuery.eq('floor_number', parseInt(floor_number as string));
        }

        const { data: areas, error: areasError } = await areasQuery;

        if (areasError) throw areasError;

        // Group areas by floor_number
        const floorsMap = new Map<number, {
            floor_number: number;
            floor_name: string;
            areas: any[];
        }>();

        // Process each area and group by floor
        (areas || []).forEach((area: any) => {
            const floorNum = area.floor_number || 0;

            // Get or create floor group
            if (!floorsMap.has(floorNum)) {
                // Generate floor name based on floor number
                let floorName = '';
                if (floorNum === 0) floorName = 'Ground Floor';
                else if (floorNum === 1) floorName = 'First Floor';
                else if (floorNum === 2) floorName = 'Second Floor';
                else if (floorNum === 3) floorName = 'Third Floor';
                else if (floorNum === -1) floorName = 'Basement';
                else floorName = `Floor ${floorNum}`;

                floorsMap.set(floorNum, {
                    floor_number: floorNum,
                    floor_name: floorName,
                    areas: []
                });
            }

            // Filter sections and tables
            let sections = (area.sections || []).filter((section: any) => !section.is_deleted);

            // Filter sections by section_id
            if (section_id) {
                sections = sections.filter((s: any) => s.id === section_id);
            }

            // Filter sections by section_code
            if (section_code) {
                sections = sections.filter((s: any) => s.code === section_code);
            }

            const processedSections = sections.map((section: any) => {
                let tables = (section.tables || []).filter((t: any) => !t.is_deleted);

                // Filter tables by is_active
                if (is_active !== undefined) {
                    tables = tables.filter((t: any) =>
                        is_active === 'true' ? t.is_active !== false : true
                    );
                }

                // Filter tables by status (empty, occupied, all)
                if (status) {
                    if (status === 'empty') {
                        tables = tables.filter((t: any) =>
                            t.status === 'AVAILABLE' && !t.current_order_id
                        );
                    } else if (status === 'occupied') {
                        tables = tables.filter((t: any) =>
                            t.status === 'OCCUPIED' || t.current_order_id
                        );
                    }
                    // 'all' doesn't filter anything
                }

                // Filter tables by specific table_status (legacy support)
                if (table_status) {
                    tables = tables.filter((t: any) => t.status === table_status);
                }

                // Filter tables by table_id
                if (table_id) {
                    tables = tables.filter((t: any) => t.id === table_id);
                }

                return {
                    ...section,
                    tables: tables
                };
            });

            // Only include sections that have tables (unless no table filters are applied)
            const sectionsWithTables = processedSections.filter((section: any) =>
                section.tables.length > 0 || (!table_status && !status && !table_id)
            );

            // Only add area if it has sections with tables (unless no filters applied)
            if (sectionsWithTables.length > 0 || (!section_id && !section_code && !table_status && !status && !table_id)) {
                // Add area to its floor group
                const floor = floorsMap.get(floorNum)!;
                floor.areas.push({
                    ...area,
                    sections: sectionsWithTables
                });
            }
        });

        // Convert map to array and sort by floor_number
        const floors = Array.from(floorsMap.values())
            .sort((a, b) => a.floor_number - b.floor_number);

        // ============================================
        // OPTIMIZED: Batch fetch all orders and items in 2 queries instead of N queries
        // ============================================

        // Collect all unique order IDs from all tables
        const allOrderIds = new Set<string>();
        floors.forEach(floor => {
            floor.areas.forEach(area => {
                area.sections.forEach((section: any) => {
                    section.tables?.forEach((table: any) => {
                        if (table.current_order_id) {
                            allOrderIds.add(table.current_order_id);
                        }
                    });
                });
            });
        });

        // Batch fetch orders AND items IN PARALLEL
        const ordersMap = new Map<string, any>();
        const itemsMap = new Map<string, any[]>();
        if (allOrderIds.size > 0) {
            const orderIdsArray = Array.from(allOrderIds);
            const [ordersResult, itemsResult] = await Promise.all([
                supabase
                    .from('pos_orders')
                    .select('id, order_number, total_amount, tax_amount, round_off, subtotal, discount_amount, status, order_time, created_at')
                    .in('id', orderIdsArray),
                supabase
                    .from('pos_order_items')
                    .select('*')
                    .in('order_id', orderIdsArray)
            ]);

            ordersResult.data?.forEach(order => {
                ordersMap.set(order.id, order);
            });

            itemsResult.data?.forEach(item => {
                if (!itemsMap.has(item.order_id)) {
                    itemsMap.set(item.order_id, []);
                }
                itemsMap.get(item.order_id)!.push(item);
            });
        }

        // Attach orders and items to tables (no more queries!)
        const processedFloors = floors.map(floor => ({
            ...floor,
            areas: floor.areas.map(area => ({
                ...area,
                sections: area.sections.map((section: any) => ({
                    ...section,
                    tables: section.tables?.map((table: any) => {
                        if (table.current_order_id && ordersMap.has(table.current_order_id)) {
                            const order = ordersMap.get(table.current_order_id);
                            const orderItems = itemsMap.get(table.current_order_id) || [];

                            // Transform unit_price to base_price
                            const transformedItems = orderItems.map((item: any) => {
                                const { unit_price, ...rest } = item;
                                return {
                                    ...rest,
                                    base_price: unit_price
                                };
                            });

                            table.current_order = {
                                ...order,
                                items: transformedItems
                            };
                        }
                        return table;
                    }) || []
                }))
            }))
        }));

        res.json({
            success: true,
            data: processedFloors
        });
    } catch (error: any) {
        console.error('Error fetching tables hierarchy:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch tables hierarchy'
        });
    }
};

/**
 * Get table by ID
 */
export const getTableById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('restaurant_tables')
            .select('*, area:restaurant_areas(*), section:restaurant_sections(*)')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Table not found'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error fetching table:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch table'
        });
    }
};

/**
 * Create table
 */
export const createTable = async (req: Request, res: Response) => {
    try {
        const { restaurantId, areaId, sectionId } = req.params;
        const {
            table_number,
            name,
            capacity,
            min_capacity,
            shape,
            position_x,
            position_y,
            width,
            height,
            rotation,
            status,
            is_active,
            display_order
        } = req.body;

        if (!table_number || !areaId || !sectionId) {
            return res.status(400).json({
                success: false,
                error: 'table_number, areaId, and sectionId are required'
            });
        }

        const normalizedStatus = status ? String(status).toUpperCase() : 'AVAILABLE';
        if (!ALLOWED_TABLE_STATUSES.has(normalizedStatus)) {
            return res.status(400).json({
                success: false,
                error: 'status must be either AVAILABLE or OCCUPIED'
            });
        }

        const { data, error } = await supabase
            .from('restaurant_tables')
            .insert({
                restaurant_id: restaurantId,
                area_id: areaId,
                section_id: sectionId,
                table_number: table_number.trim(),
                name: name?.trim() || null,
                capacity: capacity || 4,
                min_capacity: min_capacity || 1,
                shape: shape || 'ROUND',
                position_x: position_x || 0,
                position_y: position_y || 0,
                width: width || 100,
                height: height || 100,
                rotation: rotation || 0,
                status: normalizedStatus,
                is_active: is_active !== undefined ? is_active : true,
                display_order: display_order || 0
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Table created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error creating table:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create table'
        });
    }
};

/**
 * Update table
 */
export const updateTable = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const {
            table_number,
            name,
            capacity,
            min_capacity,
            shape,
            position_x,
            position_y,
            width,
            height,
            rotation,
            status,
            is_active,
            display_order
        } = req.body;

        const updateData: any = {};

        if (table_number !== undefined) updateData.table_number = table_number.trim();
        if (name !== undefined) updateData.name = name?.trim() || null;
        if (capacity !== undefined) updateData.capacity = capacity;
        if (min_capacity !== undefined) updateData.min_capacity = min_capacity;
        if (shape !== undefined) updateData.shape = shape;
        if (position_x !== undefined) updateData.position_x = position_x;
        if (position_y !== undefined) updateData.position_y = position_y;
        if (width !== undefined) updateData.width = width;
        if (height !== undefined) updateData.height = height;
        if (rotation !== undefined) updateData.rotation = rotation;
        if (status !== undefined) {
            const normalizedStatus = String(status).toUpperCase();
            if (!ALLOWED_TABLE_STATUSES.has(normalizedStatus)) {
                return res.status(400).json({
                    success: false,
                    error: 'status must be either AVAILABLE or OCCUPIED'
                });
            }
            updateData.status = normalizedStatus;
        }
        if (is_active !== undefined) updateData.is_active = is_active;
        if (display_order !== undefined) updateData.display_order = display_order;

        const { data, error } = await supabase
            .from('restaurant_tables')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Table not found'
            });
        }

        res.json({
            success: true,
            message: 'Table updated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error updating table:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update table'
        });
    }
};

/**
 * Delete table (soft delete)
 */
export const deleteTable = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('restaurant_tables')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Table not found'
            });
        }

        res.json({
            success: true,
            message: 'Table deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting table:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete table'
        });
    }
};

