/**
 * Inventory Controller
 *
 * Handles CRUD and report operations for the Inventory module.
 */

import { Request, Response } from 'express';
import { supabase } from '../config/database';

// ============================================
// UNITS
// ============================================

export const getUnits = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { is_active } = req.query;

        let query = supabase
            .from('inventory_units')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('name', { ascending: true });

        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        const { data, error } = await query;
        if (error) throw error;

        res.json({ success: true, data: data || [] });
    } catch (error: any) {
        console.error('Error fetching units:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch units' });
    }
};

export const createUnit = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { name, code, description, is_active = true } = req.body;

        if (!name) {
            return res.status(400).json({ success: false, error: 'Name is required' });
        }

        const { data, error } = await supabase
            .from('inventory_units')
            .insert([{ restaurant_id: restaurantId, name, code, description, is_active }])
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({ success: true, message: 'Unit created successfully', data });
    } catch (error: any) {
        console.error('Error creating unit:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to create unit' });
    }
};

export const updateUnit = async (req: Request, res: Response) => {
    try {
        const { restaurantId, unitId } = req.params;
        const { name, code, description, is_active } = req.body;

        const updateData: Record<string, unknown> = {};
        if (name !== undefined) updateData.name = name;
        if (code !== undefined) updateData.code = code;
        if (description !== undefined) updateData.description = description;
        if (is_active !== undefined) updateData.is_active = is_active;

        const { data, error } = await supabase
            .from('inventory_units')
            .update(updateData)
            .eq('id', unitId)
            .eq('restaurant_id', restaurantId)
            .select()
            .single();

        if (error) throw error;
        if (!data) return res.status(404).json({ success: false, error: 'Unit not found' });

        res.json({ success: true, message: 'Unit updated successfully', data });
    } catch (error: any) {
        console.error('Error updating unit:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to update unit' });
    }
};

export const deleteUnit = async (req: Request, res: Response) => {
    try {
        const { restaurantId, unitId } = req.params;

        const { error } = await supabase
            .from('inventory_units')
            .update({ is_deleted: true })
            .eq('id', unitId)
            .eq('restaurant_id', restaurantId);

        if (error) throw error;

        res.json({ success: true, message: 'Unit deleted successfully' });
    } catch (error: any) {
        console.error('Error deleting unit:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to delete unit' });
    }
};

// ============================================
// SUPPLIERS
// ============================================

export const getSuppliers = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { search, is_active } = req.query;

        let query = supabase
            .from('inventory_suppliers')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('name', { ascending: true });

        if (search) {
            query = query.or(`name.ilike.%${search}%,code.ilike.%${search}%,contact_person.ilike.%${search}%`);
        }
        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        const { data, error } = await query;
        if (error) throw error;

        res.json({ success: true, data: data || [] });
    } catch (error: any) {
        console.error('Error fetching suppliers:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch suppliers' });
    }
};

export const createSupplier = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const body = req.body;

        const insertData = {
            restaurant_id: restaurantId,
            name: body.name,
            code: body.code,
            contact_person: body.contact_person,
            phone: body.phone,
            email: body.email,
            address: body.address,
            city: body.city,
            state: body.state,
            pincode: body.pincode,
            gstin: body.gstin,
            is_active: body.is_active !== false,
        };

        if (!insertData.name) {
            return res.status(400).json({ success: false, error: 'Name is required' });
        }

        const { data, error } = await supabase
            .from('inventory_suppliers')
            .insert([insertData])
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({ success: true, message: 'Supplier created successfully', data });
    } catch (error: any) {
        console.error('Error creating supplier:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to create supplier' });
    }
};

export const updateSupplier = async (req: Request, res: Response) => {
    try {
        const { restaurantId, supplierId } = req.params;
        const body = req.body;

        const updateData: Record<string, unknown> = {};
        const fields = ['name', 'code', 'contact_person', 'phone', 'email', 'address', 'city', 'state', 'pincode', 'gstin', 'is_active'];
        fields.forEach((f) => {
            if (body[f] !== undefined) updateData[f] = body[f];
        });

        const { data, error } = await supabase
            .from('inventory_suppliers')
            .update(updateData)
            .eq('id', supplierId)
            .eq('restaurant_id', restaurantId)
            .select()
            .single();

        if (error) throw error;
        if (!data) return res.status(404).json({ success: false, error: 'Supplier not found' });

        res.json({ success: true, message: 'Supplier updated successfully', data });
    } catch (error: any) {
        console.error('Error updating supplier:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to update supplier' });
    }
};

export const deleteSupplier = async (req: Request, res: Response) => {
    try {
        const { restaurantId, supplierId } = req.params;

        const { error } = await supabase
            .from('inventory_suppliers')
            .update({ is_deleted: true })
            .eq('id', supplierId)
            .eq('restaurant_id', restaurantId);

        if (error) throw error;

        res.json({ success: true, message: 'Supplier deleted successfully' });
    } catch (error: any) {
        console.error('Error deleting supplier:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to delete supplier' });
    }
};

interface SupplierImportRow {
    name: string;
    contact_person?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstin?: string;
}

export const importSuppliers = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { rows } = req.body as { rows?: SupplierImportRow[] };

        if (!rows || !Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No rows provided for import',
            });
        }

        const normalizeString = (v: unknown) =>
            (v ?? '')
                .toString()
                .trim()
                .replace(/\s+/g, ' ');

        const normalizedRows: SupplierImportRow[] = rows
            .map((row) => ({
                name: normalizeString(row.name),
                contact_person: normalizeString(row.contact_person),
                phone: (row.phone ?? '').toString().trim(),
                email: normalizeString(row.email),
                address: normalizeString(row.address),
                city: normalizeString(row.city),
                state: normalizeString(row.state),
                pincode: (row.pincode ?? '').toString().trim(),
                gstin: (row.gstin ?? '').toString().trim().toUpperCase(),
            }))
            .filter((row) => row.name.length > 0);

        if (normalizedRows.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No valid rows with name found for import',
            });
        }

        const { data: existingSuppliers, error: existingError } = await supabase
            .from('inventory_suppliers')
            .select('id, name, phone, gstin')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false);

        if (existingError) throw existingError;

        const gstinKey = new Map<string, string>();
        const namePhoneKey = new Map<string, string>();

        (existingSuppliers || []).forEach((s: any) => {
            const gst = (s.gstin || '').toString().trim().toUpperCase();
            const name = normalizeString(s.name).toLowerCase();
            const phone = (s.phone || '').toString().trim();

            if (gst) {
                gstinKey.set(gst, s.id);
            }
            if (name) {
                const key = `${name}::${phone}`;
                namePhoneKey.set(key, s.id);
            }
        });

        const skipped: { row: SupplierImportRow; reason: string }[] = [];
        const toInsert: any[] = [];

        for (const row of normalizedRows) {
            if (!row.name) {
                skipped.push({ row, reason: 'Missing name' });
                continue;
            }

            const gst = row.gstin || '';
            if (gst && gstinKey.has(gst)) {
                skipped.push({ row, reason: 'Supplier with same GSTIN already exists' });
                continue;
            }

            const nameLower = row.name.toLowerCase();
            const key = `${nameLower}::${row.phone || ''}`;
            if (namePhoneKey.has(key)) {
                skipped.push({ row, reason: 'Supplier with same name and phone already exists' });
                continue;
            }

            toInsert.push({
                restaurant_id: restaurantId,
                name: row.name,
                code: null,
                contact_person: row.contact_person || null,
                phone: row.phone || null,
                email: row.email || null,
                address: row.address || null,
                city: row.city || null,
                state: row.state || null,
                pincode: row.pincode || null,
                gstin: row.gstin || null,
                is_active: true,
                is_deleted: false,
            });

            if (gst) gstinKey.set(gst, 'new');
            namePhoneKey.set(key, 'new');
        }

        let importedCount = 0;
        if (toInsert.length > 0) {
            const { error: insertError } = await supabase
                .from('inventory_suppliers')
                .insert(toInsert);

            if (insertError) {
                return res.status(500).json({
                    success: false,
                    error: insertError.message || 'Failed to insert suppliers',
                });
            }
            importedCount = toInsert.length;
        }

        return res.json({
            success: true,
            data: {
                importedCount,
                skipped,
            },
        });
    } catch (error: any) {
        console.error('Error importing suppliers:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to import suppliers',
        });
    }
};

// ============================================
// RAW MATERIALS
// ============================================

export const getRawMaterials = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { search, is_active } = req.query;

        let query = supabase
            .from('inventory_raw_materials')
            .select(`
                *,
                inventory_units(id, name, code)
            `)
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('name', { ascending: true });

        if (search) {
            query = query.or(`name.ilike.%${search}%,code.ilike.%${search}%`);
        }
        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        const { data, error } = await query;
        if (error) throw error;

        res.json({ success: true, data: data || [] });
    } catch (error: any) {
        console.error('Error fetching raw materials:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch raw materials' });
    }
};

export const createRawMaterial = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const body = req.body;
        const userId = (req as any).user?.id;

        const openingStock = Number(body.opening_stock) || 0;
        const insertData = {
            restaurant_id: restaurantId,
            unit_id: body.unit_id,
            name: body.name,
            code: body.code,
            description: body.description,
            min_stock: Number(body.min_stock) || 0,
            reorder_level: Number(body.reorder_level) || 0,
            is_active: body.is_active !== false,
            opening_stock: openingStock,
            opening_stock_date: openingStock > 0 ? new Date().toISOString().slice(0, 10) : null,
            current_stock: openingStock,
            last_stock_updated_at: new Date().toISOString(),
        };

        if (!insertData.name || !insertData.unit_id) {
            return res.status(400).json({ success: false, error: 'Name and unit are required' });
        }

        const { data, error } = await supabase
            .from('inventory_raw_materials')
            .insert([insertData])
            .select(`
                *,
                inventory_units(id, name, code)
            `)
            .single();

        if (error) throw error;

        // If there is opening stock, create an initial ledger entry so reports are consistent
        if (openingStock > 0 && data?.id) {
            await supabase
                .from('inventory_stock')
                .insert([{
                    restaurant_id: restaurantId,
                    raw_material_id: data.id,
                    quantity: openingStock,
                    source: 'ADJUSTMENT',
                    notes: 'Opening stock',
                    created_by: userId,
                }]);
        }

        res.status(201).json({ success: true, message: 'Raw material created successfully', data });
    } catch (error: any) {
        console.error('Error creating raw material:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to create raw material' });
    }
};

export const updateRawMaterial = async (req: Request, res: Response) => {
    try {
        const { restaurantId, rawMaterialId } = req.params;
        const body = req.body;

        const updateData: Record<string, unknown> = {};
        const fields = ['unit_id', 'name', 'code', 'description', 'min_stock', 'reorder_level', 'is_active'];
        fields.forEach((f) => {
            if (body[f] !== undefined) {
                if (f === 'min_stock' || f === 'reorder_level') updateData[f] = Number(body[f]) || 0;
                else updateData[f] = body[f];
            }
        });

        // Handle current_stock adjustment
        const newCurrentStock = body.current_stock !== undefined ? Number(body.current_stock) || 0 : undefined;
        if (newCurrentStock !== undefined) {
            updateData.current_stock = newCurrentStock;
            updateData.last_stock_updated_at = new Date().toISOString();
        }

        const { data, error } = await supabase
            .from('inventory_raw_materials')
            .update(updateData)
            .eq('id', rawMaterialId)
            .eq('restaurant_id', restaurantId)
            .select(`
                *,
                inventory_units(id, name, code)
            `)
            .single();

        if (error) throw error;
        if (!data) return res.status(404).json({ success: false, error: 'Raw material not found' });

        // If current_stock was changed, create an adjustment ledger entry
        if (newCurrentStock !== undefined) {
            // Fetch old current_stock to calculate the difference
            const oldStock = (data as any).current_stock ?? 0;
            // The data returned already has the new value, so compute diff from what was sent
            // We need the previous stock value - fetch it before update next time or compute from ledger
            // For now, insert an adjustment entry so the ledger stays in sync
            const userId = (req as any).user?.id;
            const { data: stockSum } = await supabase
                .from('inventory_stock')
                .select('quantity')
                .eq('raw_material_id', rawMaterialId);
            const ledgerTotal = (stockSum || []).reduce((sum: number, r: any) => sum + Number(r.quantity || 0), 0);
            const diff = newCurrentStock - ledgerTotal;
            if (diff !== 0) {
                await supabase
                    .from('inventory_stock')
                    .insert([{
                        restaurant_id: restaurantId,
                        raw_material_id: rawMaterialId,
                        quantity: diff,
                        source: 'ADJUSTMENT',
                        notes: 'Manual stock correction from edit',
                        created_by: userId,
                    }]);
            }
        }

        res.json({ success: true, message: 'Raw material updated successfully', data });
    } catch (error: any) {
        console.error('Error updating raw material:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to update raw material' });
    }
};

export const deleteRawMaterial = async (req: Request, res: Response) => {
    try {
        const { restaurantId, rawMaterialId } = req.params;

        const { error } = await supabase
            .from('inventory_raw_materials')
            .update({ is_deleted: true })
            .eq('id', rawMaterialId)
            .eq('restaurant_id', restaurantId);

        if (error) throw error;

        res.json({ success: true, message: 'Raw material deleted successfully' });
    } catch (error: any) {
        console.error('Error deleting raw material:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to delete raw material' });
    }
};

// ============================================
// RAW MATERIAL IMPORT
// ============================================

interface RawMaterialImportRow {
    name: string;
    unit: string;
}

export const importRawMaterials = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { rows } = req.body as { rows?: RawMaterialImportRow[] };

        if (!rows || !Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No rows provided for import'
            });
        }

        // Normalize input
        const normalizedRows: RawMaterialImportRow[] = rows
            .map((row) => ({
                name: (row.name || '').trim(),
                unit: (row.unit || '').trim(),
            }))
            .filter((row) => row.name.length > 0);

        if (normalizedRows.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No valid rows with name found for import'
            });
        }

        // Fetch existing units for this restaurant
        const { data: existingUnits, error: unitsError } = await supabase
            .from('inventory_units')
            .select('id, name, code')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false);

        if (unitsError) throw unitsError;

        const unitIdByKey = new Map<string, string>();
        (existingUnits || []).forEach((u: any) => {
            const nameKey = (u.name || '').toString().trim().toLowerCase();
            const codeKey = (u.code || '').toString().trim().toLowerCase();
            if (nameKey) unitIdByKey.set(`name:${nameKey}`, u.id);
            if (codeKey) unitIdByKey.set(`code:${codeKey}`, u.id);
        });

        const skipped: { row: RawMaterialImportRow; reason: string }[] = [];

        // Resolve units, creating new ones if needed
        for (const row of normalizedRows) {
            if (!row.unit) {
                skipped.push({ row, reason: 'Missing unit' });
                continue;
            }
            const rawUnit = row.unit.toString().trim();
            const lower = rawUnit.toLowerCase();

            const existingId =
                unitIdByKey.get(`code:${lower}`) ||
                unitIdByKey.get(`name:${lower}`);

            if (!existingId) {
                // Create new unit
                const code = lower.replace(/\s+/g, '_').slice(0, 20) || null;
                const { data: createdUnit, error: createError } = await supabase
                    .from('inventory_units')
                    .insert([{
                        restaurant_id: restaurantId,
                        name: rawUnit,
                        code,
                        description: null,
                        is_active: true,
                    }])
                    .select('id, name, code')
                    .single();

                if (createError) {
                    skipped.push({ row, reason: `Failed to create unit: ${createError.message}` });
                    continue;
                }

                const nameKey = (createdUnit.name || '').toString().trim().toLowerCase();
                const codeKey = (createdUnit.code || '').toString().trim().toLowerCase();
                if (nameKey) unitIdByKey.set(`name:${nameKey}`, createdUnit.id);
                if (codeKey) unitIdByKey.set(`code:${codeKey}`, createdUnit.id);
            }
        }

        // Fetch existing raw materials to avoid duplicates (by name, case-insensitive)
        const { data: existingMaterials, error: materialsError } = await supabase
            .from('inventory_raw_materials')
            .select('id, name')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false);

        if (materialsError) throw materialsError;

        const existingNames = new Set<string>();
        (existingMaterials || []).forEach((m: any) => {
            const key = (m.name || '').toString().trim().toLowerCase();
            if (key) existingNames.add(key);
        });

        const toInsert: any[] = [];

        for (const row of normalizedRows) {
            if (!row.unit) {
                // Already recorded as skipped above
                continue;
            }

            const nameKey = row.name.toLowerCase();
            if (existingNames.has(nameKey)) {
                skipped.push({ row, reason: 'Raw material with same name already exists' });
                continue;
            }

            const unitLower = row.unit.toLowerCase();
            const unitId =
                unitIdByKey.get(`code:${unitLower}`) ||
                unitIdByKey.get(`name:${unitLower}`);

            if (!unitId) {
                skipped.push({ row, reason: 'Unit could not be resolved' });
                continue;
            }

            toInsert.push({
                restaurant_id: restaurantId,
                unit_id: unitId,
                name: row.name,
                code: null,
                description: null,
                min_stock: 0,
                reorder_level: 0,
                opening_stock: 0,
                current_stock: 0,
                is_active: true,
                is_deleted: false,
            });

            existingNames.add(nameKey);
        }

        let insertedCount = 0;
        if (toInsert.length > 0) {
            const { error: insertError } = await supabase
                .from('inventory_raw_materials')
                .insert(toInsert);

            if (insertError) {
                return res.status(500).json({
                    success: false,
                    error: insertError.message || 'Failed to insert raw materials',
                });
            }
            insertedCount = toInsert.length;
        }

        return res.json({
            success: true,
            data: {
                importedCount: insertedCount,
                skipped,
            },
        });
    } catch (error: any) {
        console.error('Error importing raw materials:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to import raw materials',
        });
    }
};

// ============================================
// RECIPES
// ============================================

export const getRecipes = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;

        const { data, error } = await supabase
            .from('inventory_item_recipes')
            .select(`
                *,
                menu_items(id, name, short_name, code),
                inventory_raw_materials(id, name, code, inventory_units(id, name, code))
            `)
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('created_at', { ascending: false });

        if (error) throw error;

        res.json({ success: true, data: data || [] });
    } catch (error: any) {
        console.error('Error fetching recipes:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch recipes' });
    }
};

export const createRecipe = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { menu_item_id, raw_material_id, quantity_per_serving = 1, notes } = req.body;

        if (!menu_item_id || !raw_material_id) {
            return res.status(400).json({ success: false, error: 'Menu item and raw material are required' });
        }

        const qty = Number(quantity_per_serving) || 1;

        // If a soft-deleted recipe exists for this (menu_item_id, raw_material_id), restore it instead of insert
        const { data: existing } = await supabase
            .from('inventory_item_recipes')
            .select('id, is_deleted')
            .eq('restaurant_id', restaurantId)
            .eq('menu_item_id', menu_item_id)
            .eq('raw_material_id', raw_material_id)
            .maybeSingle();

        if (existing?.id) {
            if (existing.is_deleted) {
                const { data, error } = await supabase
                    .from('inventory_item_recipes')
                    .update({
                        is_deleted: false,
                        quantity_per_serving: qty,
                        notes: notes ?? null,
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', existing.id)
                    .eq('restaurant_id', restaurantId)
                    .select(`
                        *,
                        menu_items(id, name, short_name),
                        inventory_raw_materials(id, name, inventory_units(id, name, code))
                    `)
                    .single();
                if (error) throw error;
                return res.status(200).json({ success: true, message: 'Recipe restored successfully', data });
            }
            return res.status(400).json({ success: false, error: 'This menu item already has this raw material in its recipe' });
        }

        const { data, error } = await supabase
            .from('inventory_item_recipes')
            .insert([{
                restaurant_id: restaurantId,
                menu_item_id,
                raw_material_id,
                quantity_per_serving: qty,
                notes,
            }])
            .select(`
                *,
                menu_items(id, name, short_name),
                inventory_raw_materials(id, name, inventory_units(id, name, code))
            `)
            .single();

        if (error) throw error;

        res.status(201).json({ success: true, message: 'Recipe created successfully', data });
    } catch (error: any) {
        console.error('Error creating recipe:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to create recipe' });
    }
};

export const updateRecipe = async (req: Request, res: Response) => {
    try {
        const { restaurantId, recipeId } = req.params;
        const { quantity_per_serving, notes, is_active } = req.body;

        const updateData: Record<string, unknown> = {};
        if (quantity_per_serving !== undefined) updateData.quantity_per_serving = Number(quantity_per_serving) || 1;
        if (notes !== undefined) updateData.notes = notes;
        if (is_active !== undefined) updateData.is_active = is_active;

        const { data, error } = await supabase
            .from('inventory_item_recipes')
            .update(updateData)
            .eq('id', recipeId)
            .eq('restaurant_id', restaurantId)
            .select()
            .single();

        if (error) throw error;
        if (!data) return res.status(404).json({ success: false, error: 'Recipe not found' });

        res.json({ success: true, message: 'Recipe updated successfully', data });
    } catch (error: any) {
        console.error('Error updating recipe:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to update recipe' });
    }
};

export const deleteRecipe = async (req: Request, res: Response) => {
    try {
        const { restaurantId, recipeId } = req.params;

        const { error } = await supabase
            .from('inventory_item_recipes')
            .update({ is_deleted: true })
            .eq('id', recipeId)
            .eq('restaurant_id', restaurantId);

        if (error) throw error;

        res.json({ success: true, message: 'Recipe deleted successfully' });
    } catch (error: any) {
        console.error('Error deleting recipe:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to delete recipe' });
    }
};

// ============================================
// PURCHASES
// ============================================

function roundCurrency(value: number): number {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/** Compute grand total for a purchase. When discount is "before tax", tax is applied on (subtotal - discount); when "after tax", discount is subtracted after adding tax. */
function computePurchaseGrandTotal(params: {
    items: Array<{ quantity: number; rate: number; amount?: number; cgst_pct?: number | null; sgst_pct?: number | null; igst_pct?: number | null }>;
    discount_type?: string;
    discount_value?: number;
    discount_before_tax?: boolean;
    other_charges_amount?: number;
    other_charges_cgst_pct?: number;
    other_charges_sgst_pct?: number;
    other_charges_igst_pct?: number;
    tcs_pct?: number;
    tds_pct?: number;
}): { subtotal: number; totalLineTax: number; discountAmount: number; otherChargesTotal: number; tcsAmount: number; tdsAmount: number; grandTotal: number } {
    const {
        items,
        discount_type,
        discount_value = 0,
        discount_before_tax = true,
        other_charges_amount = 0,
        other_charges_cgst_pct = 0,
        other_charges_sgst_pct = 0,
        other_charges_igst_pct = 0,
        tcs_pct = 0,
        tds_pct = 0,
    } = params;

    let subtotal = 0;
    const lineAmounts: number[] = [];
    for (const it of items) {
        const qty = Number(it.quantity) || 0;
        const rate = Number(it.rate) || 0;
        const rawAmount = it.amount != null ? Number(it.amount) : qty * rate;
        const amount = roundCurrency(rawAmount);
        subtotal += amount;
        lineAmounts.push(amount);
    }

    let discountAmount = 0;
    if (discount_type && discount_value != null && discount_value > 0) {
        if (discount_type === 'AMOUNT') {
            discountAmount = Number(discount_value);
        } else {
            const base = discount_before_tax ? subtotal : subtotal; // for % we need totalLineTax only when after_tax; computed below
            discountAmount = (base * Number(discount_value)) / 100;
        }
    }
    if (discount_type === 'PERCENTAGE' && !discount_before_tax && discount_value > 0) {
        // After tax: discount % applies to (subtotal + tax), so we need tax first (on full subtotal for this step)
        let taxOnFull = 0;
        for (let idx = 0; idx < items.length; idx++) {
            const amount = lineAmounts[idx];
            const it = items[idx];
            const cgst = Number(it.cgst_pct) || 0;
            const sgst = Number(it.sgst_pct) || 0;
            const igst = Number(it.igst_pct) || 0;
            if (igst > 0) taxOnFull += (amount * igst) / 100;
            else taxOnFull += (amount * (cgst + sgst)) / 100;
        }
        discountAmount = ((subtotal + taxOnFull) * Number(discount_value)) / 100;
    }

    let totalLineTax = 0;
    for (let idx = 0; idx < items.length; idx++) {
        const amount = lineAmounts[idx];
        const it = items[idx];
        const cgst = Number(it.cgst_pct) || 0;
        const sgst = Number(it.sgst_pct) || 0;
        const igst = Number(it.igst_pct) || 0;
        let taxable = amount;
        if (discount_before_tax && discountAmount > 0 && subtotal > 0) {
            const proportion = amount / subtotal;
            taxable = amount - discountAmount * proportion;
        }
        if (igst > 0) {
            totalLineTax += (taxable * igst) / 100;
        } else {
            totalLineTax += (taxable * (cgst + sgst)) / 100;
        }
    }

    const ocAmount = Number(other_charges_amount) || 0;
    const ocCgst = Number(other_charges_cgst_pct) || 0;
    const ocSgst = Number(other_charges_sgst_pct) || 0;
    const ocIgst = Number(other_charges_igst_pct) || 0;
    const otherChargesGst = ocIgst > 0 ? (ocAmount * ocIgst) / 100 : (ocAmount * (ocCgst + ocSgst)) / 100;
    const otherChargesTotal = ocAmount + otherChargesGst;

    const afterDiscountAndCharges = (subtotal - discountAmount) + totalLineTax + otherChargesTotal;
    const tcsAmount = (afterDiscountAndCharges * (Number(tcs_pct) || 0)) / 100;
    const tdsAmount = (afterDiscountAndCharges * (Number(tds_pct) || 0)) / 100;
    const grandTotal = Math.round((afterDiscountAndCharges + tcsAmount - tdsAmount) * 100) / 100;

    return { subtotal, totalLineTax, discountAmount, otherChargesTotal, tcsAmount, tdsAmount, grandTotal };
}

function normalizeAndValidatePurchaseItems(items: any[]): {
    ok: true;
    items: Array<{
        raw_material_id: string;
        quantity: number;
        rate: number;
        amount: number;
        batch_number?: string;
        cgst_pct: number | null;
        sgst_pct: number | null;
        igst_pct: number | null;
    }>;
} | {
    ok: false;
    error: string;
} {
    const normalized = items.map((it: any, idx: number) => {
        const rawMaterialId = (it.raw_material_id || '').toString().trim();
        const qty = Number(it.quantity);
        const rate = Number(it.rate);
        const cgst = it.cgst_pct != null ? Number(it.cgst_pct) : null;
        const sgst = it.sgst_pct != null ? Number(it.sgst_pct) : null;
        const igst = it.igst_pct != null ? Number(it.igst_pct) : null;

        if (!rawMaterialId) {
            return { error: `Item ${idx + 1}: raw_material_id is required` };
        }
        if (!Number.isFinite(qty) || qty <= 0) {
            return { error: `Item ${idx + 1}: quantity must be greater than 0` };
        }
        if (!Number.isFinite(rate) || rate < 0) {
            return { error: `Item ${idx + 1}: rate must be 0 or greater` };
        }
        if (cgst != null && (!Number.isFinite(cgst) || cgst < 0)) {
            return { error: `Item ${idx + 1}: cgst_pct must be 0 or greater` };
        }
        if (sgst != null && (!Number.isFinite(sgst) || sgst < 0)) {
            return { error: `Item ${idx + 1}: sgst_pct must be 0 or greater` };
        }
        if (igst != null && (!Number.isFinite(igst) || igst < 0)) {
            return { error: `Item ${idx + 1}: igst_pct must be 0 or greater` };
        }

        return {
            raw_material_id: rawMaterialId,
            quantity: qty,
            rate,
            amount: roundCurrency(qty * rate),
            batch_number: it.batch_number,
            cgst_pct: cgst,
            sgst_pct: sgst,
            igst_pct: igst,
        };
    });

    const invalid = normalized.find((it: any) => (it as any).error);
    if (invalid) {
        return { ok: false, error: (invalid as any).error };
    }

    return {
        ok: true,
        items: normalized as Array<{
            raw_material_id: string;
            quantity: number;
            rate: number;
            amount: number;
            batch_number?: string;
            cgst_pct: number | null;
            sgst_pct: number | null;
            igst_pct: number | null;
        }>,
    };
}

export const getPurchases = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { from_date, to_date, supplier_id, status, limit = 50 } = req.query;

        let query = supabase
            .from('inventory_purchases')
            .select(`
                *,
                inventory_suppliers(id, name, code)
            `)
            .eq('restaurant_id', restaurantId)
            .order('purchase_date', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(Number(limit) || 50);

        if (from_date) query = query.gte('purchase_date', from_date as string);
        if (to_date) query = query.lte('purchase_date', to_date as string);
        if (supplier_id) query = query.eq('supplier_id', supplier_id as string);
        if (status) query = query.eq('status', status as string);

        const { data, error } = await query;
        if (error) throw error;

        res.json({ success: true, data: data || [] });
    } catch (error: any) {
        console.error('Error fetching purchases:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch purchases' });
    }
};

export const getPurchaseById = async (req: Request, res: Response) => {
    try {
        const { restaurantId, purchaseId } = req.params;

        const { data: purchase, error: purchaseError } = await supabase
            .from('inventory_purchases')
            .select(`
                *,
                inventory_suppliers(*)
            `)
            .eq('id', purchaseId)
            .eq('restaurant_id', restaurantId)
            .single();

        if (purchaseError || !purchase) {
            return res.status(404).json({ success: false, error: 'Purchase not found' });
        }

        const { data: items, error: itemsError } = await supabase
            .from('inventory_purchase_items')
            .select(`
                *,
                inventory_raw_materials(id, name, code, inventory_units(id, name, code))
            `)
            .eq('purchase_id', purchaseId);

        if (itemsError) throw itemsError;

        res.json({
            success: true,
            data: { ...purchase, items: items || [] },
        });
    } catch (error: any) {
        console.error('Error fetching purchase:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch purchase' });
    }
};

export const createPurchase = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const userId = (req as any).user?.id;
        const {
            supplier_id,
            purchase_date,
            items,
            notes,
            status = 'COMPLETED',
            bill_url,
            discount_type,
            discount_value,
            discount_before_tax,
            other_charges_amount,
            other_charges_cgst_pct,
            other_charges_sgst_pct,
            other_charges_igst_pct,
            tcs_pct,
            tds_pct,
        } = req.body;

        if (!supplier_id || !purchase_date || !items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Supplier, purchase date, and at least one item are required',
            });
        }

        const normalizedItems = normalizeAndValidatePurchaseItems(items);
        if (!normalizedItems.ok) {
            return res.status(400).json({
                success: false,
                error: normalizedItems.error,
            });
        }
        const purchaseItems = normalizedItems.items;

        const { grandTotal } = computePurchaseGrandTotal({
            items: purchaseItems,
            discount_type,
            discount_value,
            discount_before_tax,
            other_charges_amount,
            other_charges_cgst_pct,
            other_charges_sgst_pct,
            other_charges_igst_pct,
            tcs_pct,
            tds_pct,
        });

        const { data: seq } = await supabase
            .from('document_sequences')
            .select('current_value')
            .eq('restaurant_id', restaurantId)
            .eq('type', 'PURCHASE')
            .single();

        const nextVal = (seq?.current_value ?? 0) + 1;
        const purchaseNumber = `PUR-${String(nextVal).padStart(6, '0')}`;

        const purchaseInsert: Record<string, unknown> = {
            restaurant_id: restaurantId,
            supplier_id,
            purchase_number: purchaseNumber,
            purchase_date,
            total_amount: grandTotal,
            status,
            notes,
            bill_url: bill_url || null,
            created_by: userId,
        };
        if (discount_type != null) purchaseInsert.discount_type = discount_type;
        if (discount_value != null) purchaseInsert.discount_value = discount_value;
        if (discount_before_tax != null) purchaseInsert.discount_before_tax = discount_before_tax;
        if (other_charges_amount != null) purchaseInsert.other_charges_amount = other_charges_amount;
        if (other_charges_cgst_pct != null) purchaseInsert.other_charges_cgst_pct = other_charges_cgst_pct;
        if (other_charges_sgst_pct != null) purchaseInsert.other_charges_sgst_pct = other_charges_sgst_pct;
        if (other_charges_igst_pct != null) purchaseInsert.other_charges_igst_pct = other_charges_igst_pct;
        if (tcs_pct != null) purchaseInsert.tcs_pct = tcs_pct;
        if (tds_pct != null) purchaseInsert.tds_pct = tds_pct;

        const { data: purchase, error: purchaseError } = await supabase
            .from('inventory_purchases')
            .insert([purchaseInsert])
            .select()
            .single();

        if (purchaseError) throw purchaseError;

        const itemsToInsert = purchaseItems.map((it: Record<string, unknown>) => ({
            ...it,
            purchase_id: purchase.id,
        }));

        const { data: insertedItems, error: itemsError } = await supabase
            .from('inventory_purchase_items')
            .insert(itemsToInsert)
            .select('id, raw_material_id, quantity, batch_number');

        if (itemsError) throw itemsError;

        await supabase.from('document_sequences').upsert(
            { restaurant_id: restaurantId, type: 'PURCHASE', current_value: nextVal },
            { onConflict: 'restaurant_id,type' }
        );

        for (const pi of insertedItems || []) {
            // Ledger entry
            await supabase.from('inventory_stock').insert([{
                restaurant_id: restaurantId,
                raw_material_id: pi.raw_material_id,
                quantity: pi.quantity,
                source: 'PURCHASE',
                purchase_item_id: pi.id,
                batch_number: pi.batch_number,
                notes: `Purchase ${purchaseNumber}`,
                created_by: userId,
            }]);

            // Update master current_stock snapshot
            const { data: rm } = await supabase
                .from('inventory_raw_materials')
                .select('current_stock')
                .eq('id', pi.raw_material_id)
                .maybeSingle();

            const newCurrent = (rm?.current_stock || 0) + (pi.quantity || 0);
            await supabase
                .from('inventory_raw_materials')
                .update({
                    current_stock: newCurrent,
                    last_stock_updated_at: new Date().toISOString(),
                })
                .eq('id', pi.raw_material_id)
                .eq('restaurant_id', restaurantId);
        }

        const { data: fullPurchase } = await supabase
            .from('inventory_purchases')
            .select(`
                *,
                inventory_suppliers(id, name, code)
            `)
            .eq('id', purchase.id)
            .single();

        const { data: fullItems } = await supabase
            .from('inventory_purchase_items')
            .select(`
                *,
                inventory_raw_materials(id, name, code, inventory_units(id, name, code))
            `)
            .eq('purchase_id', purchase.id);

        res.status(201).json({
            success: true,
            message: 'Purchase created successfully',
            data: { ...fullPurchase, items: fullItems || [] },
        });
    } catch (error: any) {
        console.error('Error creating purchase:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to create purchase' });
    }
};

export const updatePurchase = async (req: Request, res: Response) => {
    try {
        const { restaurantId, purchaseId } = req.params;
        const userId = (req as any).user?.id;
        const {
            supplier_id,
            purchase_date,
            items,
            notes,
            status,
            bill_url,
            discount_type,
            discount_value,
            discount_before_tax,
            other_charges_amount,
            other_charges_cgst_pct,
            other_charges_sgst_pct,
            other_charges_igst_pct,
            tcs_pct,
            tds_pct,
        } = req.body;

        if (!supplier_id || !purchase_date || !items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Supplier, purchase date, and at least one item are required',
            });
        }

        // Load existing items for this purchase
        const { data: existingItems, error: existingItemsError } = await supabase
            .from('inventory_purchase_items')
            .select('id, raw_material_id, quantity')
            .eq('purchase_id', purchaseId);

        if (existingItemsError) throw existingItemsError;

        // Reverse stock effects of existing items
        for (const it of existingItems || []) {
            // Decrement current_stock snapshot
            const { data: rm } = await supabase
                .from('inventory_raw_materials')
                .select('current_stock')
                .eq('id', it.raw_material_id)
                .maybeSingle();

            const newCurrent = (rm?.current_stock || 0) - (it.quantity || 0);
            await supabase
                .from('inventory_raw_materials')
                .update({
                    current_stock: newCurrent,
                    last_stock_updated_at: new Date().toISOString(),
                })
                .eq('id', it.raw_material_id)
                .eq('restaurant_id', restaurantId);

            // Remove corresponding stock ledger entries
            await supabase
                .from('inventory_stock')
                .delete()
                .eq('restaurant_id', restaurantId)
                .eq('source', 'PURCHASE')
                .eq('purchase_item_id', it.id);
        }

        const { error: deleteItemsError } = await supabase
            .from('inventory_purchase_items')
            .delete()
            .eq('purchase_id', purchaseId);
        if (deleteItemsError) throw deleteItemsError;

        // Rebuild items from request (with GST)
        const normalizedItems = normalizeAndValidatePurchaseItems(items);
        if (!normalizedItems.ok) {
            return res.status(400).json({
                success: false,
                error: normalizedItems.error,
            });
        }
        const purchaseItems = normalizedItems.items;

        const { grandTotal } = computePurchaseGrandTotal({
            items: purchaseItems,
            discount_type,
            discount_value,
            discount_before_tax,
            other_charges_amount,
            other_charges_cgst_pct,
            other_charges_sgst_pct,
            other_charges_igst_pct,
            tcs_pct,
            tds_pct,
        });

        // Update purchase header (keep purchase_number as is)
        const updatePayload: Record<string, unknown> = {
            supplier_id,
            purchase_date,
            total_amount: grandTotal,
            status: status || 'COMPLETED',
            notes,
        };
        if (req.body.hasOwnProperty('bill_url')) updatePayload.bill_url = bill_url ?? null;
        if (req.body.hasOwnProperty('discount_type')) updatePayload.discount_type = discount_type ?? null;
        if (req.body.hasOwnProperty('discount_value')) updatePayload.discount_value = discount_value ?? null;
        if (req.body.hasOwnProperty('discount_before_tax')) updatePayload.discount_before_tax = discount_before_tax;
        if (req.body.hasOwnProperty('other_charges_amount')) updatePayload.other_charges_amount = other_charges_amount ?? 0;
        if (req.body.hasOwnProperty('other_charges_cgst_pct')) updatePayload.other_charges_cgst_pct = other_charges_cgst_pct ?? null;
        if (req.body.hasOwnProperty('other_charges_sgst_pct')) updatePayload.other_charges_sgst_pct = other_charges_sgst_pct ?? null;
        if (req.body.hasOwnProperty('other_charges_igst_pct')) updatePayload.other_charges_igst_pct = other_charges_igst_pct ?? null;
        if (req.body.hasOwnProperty('tcs_pct')) updatePayload.tcs_pct = tcs_pct ?? null;
        if (req.body.hasOwnProperty('tds_pct')) updatePayload.tds_pct = tds_pct ?? null;
        const { data: updatedPurchase, error: purchaseError } = await supabase
            .from('inventory_purchases')
            .update(updatePayload)
            .eq('id', purchaseId)
            .eq('restaurant_id', restaurantId)
            .select()
            .single();

        if (purchaseError) throw purchaseError;

        // Insert new items
        const itemsToInsert = purchaseItems.map((it: Record<string, unknown>) => ({
            ...it,
            purchase_id: purchaseId,
        }));

        const { data: insertedItems, error: itemsError } = await supabase
            .from('inventory_purchase_items')
            .insert(itemsToInsert)
            .select('id, raw_material_id, quantity, batch_number');

        if (itemsError) throw itemsError;

        // Recreate stock ledger entries and update current_stock
        for (const pi of insertedItems || []) {
            await supabase.from('inventory_stock').insert([{
                restaurant_id: restaurantId,
                raw_material_id: pi.raw_material_id,
                quantity: pi.quantity,
                source: 'PURCHASE',
                purchase_item_id: pi.id,
                batch_number: pi.batch_number,
                notes: `Purchase ${updatedPurchase.purchase_number || updatedPurchase.id}`,
                created_by: userId,
            }]);

            const { data: rm } = await supabase
                .from('inventory_raw_materials')
                .select('current_stock')
                .eq('id', pi.raw_material_id)
                .maybeSingle();

            const newCurrent = (rm?.current_stock || 0) + (pi.quantity || 0);
            await supabase
                .from('inventory_raw_materials')
                .update({
                    current_stock: newCurrent,
                    last_stock_updated_at: new Date().toISOString(),
                })
                .eq('id', pi.raw_material_id)
                .eq('restaurant_id', restaurantId);
        }

        // Return updated purchase with items
        const { data: fullItems } = await supabase
            .from('inventory_purchase_items')
            .select(`
                *,
                inventory_raw_materials(id, name, code, inventory_units(id, name, code))
            `)
            .eq('purchase_id', purchaseId);

        res.json({
            success: true,
            message: 'Purchase updated successfully',
            data: { ...updatedPurchase, items: fullItems || [] },
        });
    } catch (error: any) {
        console.error('Error updating purchase:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to update purchase' });
    }
};

export const deletePurchase = async (req: Request, res: Response) => {
    try {
        const { restaurantId, purchaseId } = req.params;

        // 1. Fetch the purchase to make sure it exists
        const { data: purchase, error: purchaseError } = await supabase
            .from('inventory_purchases')
            .select('id')
            .eq('id', purchaseId)
            .eq('restaurant_id', restaurantId)
            .single();

        if (purchaseError || !purchase) {
            return res.status(404).json({ success: false, error: 'Purchase not found' });
        }

        // 2. Fetch all items of this purchase
        const { data: existingItems, error: existingItemsError } = await supabase
            .from('inventory_purchase_items')
            .select('id, raw_material_id, quantity')
            .eq('purchase_id', purchaseId);

        if (existingItemsError) throw existingItemsError;

        // 3. Reverse stock for each item
        for (const it of existingItems || []) {
            // Decrement current_stock in inventory_raw_materials
            const { data: rm } = await supabase
                .from('inventory_raw_materials')
                .select('current_stock')
                .eq('id', it.raw_material_id)
                .maybeSingle();

            const newCurrent = (rm?.current_stock || 0) - (it.quantity || 0);
            await supabase
                .from('inventory_raw_materials')
                .update({
                    current_stock: newCurrent,
                    last_stock_updated_at: new Date().toISOString(),
                })
                .eq('id', it.raw_material_id)
                .eq('restaurant_id', restaurantId);

            // Remove stock ledger entries
            await supabase
                .from('inventory_stock')
                .delete()
                .eq('restaurant_id', restaurantId)
                .eq('source', 'PURCHASE')
                .eq('purchase_item_id', it.id);
        }

        // 4. Delete purchase items
        const { error: deleteItemsError } = await supabase
            .from('inventory_purchase_items')
            .delete()
            .eq('purchase_id', purchaseId);
        if (deleteItemsError) throw deleteItemsError;

        // 5. Delete the purchase record
        const { error: deletePurchaseError } = await supabase
            .from('inventory_purchases')
            .delete()
            .eq('id', purchaseId)
            .eq('restaurant_id', restaurantId);
        if (deletePurchaseError) throw deletePurchaseError;

        res.json({ success: true, message: 'Purchase deleted and stock reversed successfully' });
    } catch (error: any) {
        console.error('Error deleting purchase:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to delete purchase' });
    }
};

// ============================================
// STOCK
// ============================================

export const getStock = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const result = await computeStockData(restaurantId);
        res.json({ success: true, data: result });
    } catch (error: any) {
        console.error('Error fetching stock:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch stock' });
    }
};

export const addStock = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const userId = (req as any).user?.id;
        const { raw_material_id, quantity, notes } = req.body;

        if (!raw_material_id || !quantity || Number(quantity) <= 0) {
            return res.status(400).json({ success: false, error: 'Raw material and positive quantity are required' });
        }

        const { data, error } = await supabase
            .from('inventory_stock')
            .insert([{
                restaurant_id: restaurantId,
                raw_material_id,
                quantity: Number(quantity),
                source: 'MANUAL',
                notes: notes || 'Manual stock addition',
                created_by: userId,
            }])
            .select()
            .single();

        if (error) throw error;

        // Update master current_stock snapshot
        const { data: rm } = await supabase
            .from('inventory_raw_materials')
            .select('current_stock')
            .eq('id', raw_material_id)
            .maybeSingle();

        const newCurrent = (rm?.current_stock || 0) + Number(quantity);
        await supabase
            .from('inventory_raw_materials')
            .update({
                current_stock: newCurrent,
                last_stock_updated_at: new Date().toISOString(),
            })
            .eq('id', raw_material_id)
            .eq('restaurant_id', restaurantId);

        res.status(201).json({ success: true, message: 'Stock added successfully', data });
    } catch (error: any) {
        console.error('Error adding stock:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to add stock' });
    }
};

export const assignStock = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const userId = (req as any).user?.id;
        const {
            raw_material_id,
            quantity,
            menu_item_id,
            order_id,
            department_id,
            assigned_to_name,
            notes,
            assignment_type = 'MANUAL'
        } = req.body;

        if (!raw_material_id || !quantity || Number(quantity) <= 0) {
            return res.status(400).json({ success: false, error: 'Raw material and positive quantity are required' });
        }

        const qty = Number(quantity);
        const assignedToName =
            typeof assigned_to_name === 'string' && assigned_to_name.trim().length > 0
                ? assigned_to_name.trim()
                : null;
        const departmentId =
            typeof department_id === 'string' && department_id.trim().length > 0
                ? department_id.trim()
                : null;

        if (departmentId) {
            const { data: dept, error: deptError } = await supabase
                .from('kitchen_departments')
                .select('id')
                .eq('id', departmentId)
                .eq('restaurant_id', restaurantId)
                .eq('is_deleted', false)
                .maybeSingle();

            if (deptError || !dept) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid department for this restaurant',
                });
            }
        }

        const { data: stockData } = await supabase
            .from('inventory_stock')
            .select('raw_material_id, quantity')
            .eq('restaurant_id', restaurantId)
            .gte('quantity', 0);

        const addMap = new Map<string, number>();
        (stockData || []).forEach((s: { raw_material_id: string; quantity: number }) => {
            addMap.set(s.raw_material_id, (addMap.get(s.raw_material_id) || 0) + s.quantity);
        });

        const { data: consData } = await supabase
            .from('inventory_stock')
            .select('raw_material_id, quantity')
            .eq('restaurant_id', restaurantId)
            .lt('quantity', 0);

        const consMap = new Map<string, number>();
        (consData || []).forEach((s: { raw_material_id: string; quantity: number }) => {
            consMap.set(s.raw_material_id, (consMap.get(s.raw_material_id) || 0) + Math.abs(s.quantity));
        });

        // Available = additions - consumptions only (assignments are already in inventory_stock as negative)
        const current = (addMap.get(raw_material_id) || 0) - (consMap.get(raw_material_id) || 0);

        if (current < qty) {
            return res.status(400).json({
                success: false,
                error: `Insufficient stock. Available: ${current}`,
            });
        }

        await supabase.from('inventory_stock_assignments').insert([{
            restaurant_id: restaurantId,
            raw_material_id,
            quantity: qty,
            menu_item_id: menu_item_id || null,
            order_id: order_id || null,
            department_id: departmentId,
            assigned_to_name: assignedToName,
            assignment_type,
            notes: notes || 'Manual consumption',
            created_by: userId,
        }]);

        await supabase.from('inventory_stock').insert([{
            restaurant_id: restaurantId,
            raw_material_id,
            quantity: -qty,
            source: 'CONSUMPTION',
            notes: notes || 'Stock consumption',
            created_by: userId,
        }]);

        // Decrement master current_stock snapshot
        const { data: rm } = await supabase
            .from('inventory_raw_materials')
            .select('current_stock')
            .eq('id', raw_material_id)
            .maybeSingle();

        const newCurrent = (rm?.current_stock || 0) - qty;
        await supabase
            .from('inventory_raw_materials')
            .update({
                current_stock: newCurrent,
                last_stock_updated_at: new Date().toISOString(),
            })
            .eq('id', raw_material_id)
            .eq('restaurant_id', restaurantId);

        res.json({ success: true, message: 'Stock assigned successfully' });
    } catch (error: any) {
        console.error('Error assigning stock:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to assign stock' });
    }
};

interface AssignmentFetchParams {
    restaurantId: string;
    limit: number;
    fromDate?: string;
    toDate?: string;
    rawMaterialId?: string;
    departmentId?: string;
    assignedTo?: string;
}

async function fetchStockAssignments(params: AssignmentFetchParams) {
    const { restaurantId, limit, fromDate, toDate, rawMaterialId, departmentId, assignedTo } = params;

    let query = supabase
        .from('inventory_stock_assignments')
        .select('id, raw_material_id, quantity, assignment_type, notes, created_at, created_by, department_id, assigned_to_name')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false })
        .limit(limit);

    if (fromDate) query = query.gte('created_at', fromDate);
    if (toDate) query = query.lte('created_at', `${toDate}T23:59:59.999Z`);
    if (rawMaterialId) query = query.eq('raw_material_id', rawMaterialId);
    if (departmentId) query = query.eq('department_id', departmentId);
    if (assignedTo) query = query.ilike('assigned_to_name', `%${assignedTo}%`);

    const { data: assignments, error: assignError } = await query;
    if (assignError) throw assignError;

    const list = assignments || [];
    if (list.length === 0) return [];

    const rawMaterialIds = [...new Set(list.map((a: any) => a.raw_material_id))];
    const departmentIds = [...new Set(list.map((a: any) => a.department_id).filter(Boolean))];
    const createdByIds = [...new Set(list.map((a: any) => a.created_by).filter(Boolean))];

    const { data: rawMaterials } = await supabase
        .from('inventory_raw_materials')
        .select('id, name, code')
        .in('id', rawMaterialIds);

    const rmMap = new Map<string, { name: string; code?: string }>();
    (rawMaterials || []).forEach((r: any) => {
        rmMap.set(r.id, { name: r.name, code: r.code || undefined });
    });

    const deptMap = new Map<string, { name: string }>();
    if (departmentIds.length > 0) {
        const { data: departments } = await supabase
            .from('kitchen_departments')
            .select('id, name')
            .in('id', departmentIds);
        (departments || []).forEach((d: any) => {
            deptMap.set(d.id, { name: d.name });
        });
    }

    const userMap = new Map<string, { id: string; email: string; first_name?: string; last_name?: string }>();
    if (createdByIds.length > 0) {
        const { data: users } = await supabase
            .from('users')
            .select('id, auth_user_id, email, first_name, last_name')
            .in('auth_user_id', createdByIds);
        (users || []).forEach((u: any) => {
            userMap.set(u.auth_user_id, {
                id: u.id,
                email: u.email,
                first_name: u.first_name || undefined,
                last_name: u.last_name || undefined,
            });
        });
    }

    return list.map((a: any) => {
        const rm = rmMap.get(a.raw_material_id);
        const dept = a.department_id ? deptMap.get(a.department_id) : undefined;
        const createdByUser = a.created_by ? userMap.get(a.created_by) : undefined;

        return {
            id: a.id,
            raw_material_id: a.raw_material_id,
            raw_material_name: rm?.name ?? '-',
            raw_material_code: rm?.code,
            assigned_to_name: a.assigned_to_name || null,
            department_id: a.department_id || null,
            department_name: dept?.name || null,
            quantity: a.quantity,
            assignment_type: a.assignment_type,
            notes: a.notes || null,
            created_at: a.created_at,
            created_by: a.created_by,
            created_by_user: createdByUser
                ? {
                    id: createdByUser.id,
                    email: createdByUser.email,
                    first_name: createdByUser.first_name,
                    last_name: createdByUser.last_name,
                }
                : undefined,
        };
    });
}

export const getStockAssignments = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const limitParam = req.query.limit;
        const limit = Math.min(parseInt(String(limitParam), 10) || 50, 200);

        const data = await fetchStockAssignments({
            restaurantId,
            limit,
        });

        res.json({ success: true, data });
    } catch (error: any) {
        console.error('Error fetching stock assignments:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch stock assignments' });
    }
};

export const getStockAssignmentReport = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { from_date, to_date, raw_material_id, department_id, assigned_to, limit } = req.query;
        const maxLimit = Math.min(parseInt(String(limit), 10) || 1000, 5000);

        const data = await fetchStockAssignments({
            restaurantId,
            limit: maxLimit,
            fromDate: from_date as string | undefined,
            toDate: to_date as string | undefined,
            rawMaterialId: raw_material_id as string | undefined,
            departmentId: department_id as string | undefined,
            assignedTo: assigned_to as string | undefined,
        });

        res.json({ success: true, data });
    } catch (error: any) {
        console.error('Error fetching stock assignment report:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch stock assignment report' });
    }
};

export const getLowStock = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;

        const stockData = await computeStockData(restaurantId);
        const lowStock = stockData.filter((s: { is_low_stock: boolean }) => s.is_low_stock);

        res.json({ success: true, data: lowStock });
    } catch (error: any) {
        console.error('Error fetching low stock:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch low stock' });
    }
};

export const getLowStockReport = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const stockData = await computeStockData(restaurantId);
        const lowStock = stockData.filter((s: { is_low_stock: boolean }) => s.is_low_stock);
        res.json({ success: true, data: lowStock });
    } catch (error: any) {
        console.error('Error fetching low stock report:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch low stock report' });
    }
};

async function computeStockData(restaurantId: string) {
    const { data: rawMaterials } = await supabase
        .from('inventory_raw_materials')
        .select(`id, name, code, min_stock, reorder_level, inventory_units(id, name, code)`)
        .eq('restaurant_id', restaurantId)
        .eq('is_deleted', false);

    const { data: stockAdditions } = await supabase
        .from('inventory_stock')
        .select('raw_material_id, quantity')
        .eq('restaurant_id', restaurantId)
        .gte('quantity', 0);

    const { data: stockConsumptions } = await supabase
        .from('inventory_stock')
        .select('raw_material_id, quantity')
        .eq('restaurant_id', restaurantId)
        .lt('quantity', 0);

    const addMap = new Map<string, number>();
    (stockAdditions || []).forEach((s: { raw_material_id: string; quantity: number }) => {
        addMap.set(s.raw_material_id, (addMap.get(s.raw_material_id) || 0) + s.quantity);
    });
    const consMap = new Map<string, number>();
    (stockConsumptions || []).forEach((s: { raw_material_id: string; quantity: number }) => {
        consMap.set(s.raw_material_id, (consMap.get(s.raw_material_id) || 0) + Math.abs(s.quantity));
    });

    // Current = additions - consumptions only. Assignments are already reflected as negative
    // rows in inventory_stock (CONSUMPTION); subtracting assignments again would double-count.
    return (rawMaterials || []).map((rm: any) => {
        const added = addMap.get(rm.id) || 0;
        const consumed = consMap.get(rm.id) || 0;
        const current = added - consumed;
        return {
            ...rm,
            current_stock: current,
            total_consumed: consumed,
            is_low_stock: rm.min_stock > 0 && current <= rm.min_stock,
        };
    });
}

export const getCurrentStockReport = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const stockData = await computeStockData(restaurantId);
        res.json({ success: true, data: stockData });
    } catch (error: any) {
        console.error('Error fetching current stock report:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch current stock report' });
    }
};

export const getStockSummaryReport = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { from_date, to_date } = req.query;

        const stockData = await computeStockData(restaurantId);

        let movementsQuery = supabase
            .from('inventory_stock')
            .select(`
                *,
                inventory_raw_materials(id, name, code, inventory_units(id, name, code))
            `)
            .eq('restaurant_id', restaurantId)
            .order('created_at', { ascending: false })
            .limit(200);

        if (from_date) movementsQuery = movementsQuery.gte('created_at', from_date as string);
        if (to_date) movementsQuery = movementsQuery.lte('created_at', to_date as string);

        const { data: movements } = await movementsQuery;

        res.json({
            success: true,
            data: {
                summary: stockData,
                movements: movements || [],
            },
        });
    } catch (error: any) {
        console.error('Error fetching stock summary:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch stock summary' });
    }
};

export const getPurchaseReport = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { from_date, to_date, supplier_id, raw_material_id } = req.query;

        let query = supabase
            .from('inventory_purchases')
            .select(`
                *,
                inventory_suppliers(id, name, code),
                inventory_purchase_items(
                    id,
                    purchase_id,
                    raw_material_id,
                    quantity,
                    rate,
                    amount,
                    batch_number,
                    cgst_pct,
                    sgst_pct,
                    igst_pct,
                    created_at,
                    inventory_raw_materials(id, name, code, inventory_units(id, name, code))
                )
            `)
            .eq('restaurant_id', restaurantId)
            .order('purchase_date', { ascending: false });

        if (from_date) query = query.gte('purchase_date', from_date as string);
        if (to_date) query = query.lte('purchase_date', to_date as string);
        if (supplier_id) query = query.eq('supplier_id', supplier_id as string);

        const { data, error } = await query;
        if (error) throw error;

        let result = (data || []) as any[];
        if (raw_material_id && String(raw_material_id).trim()) {
            const rid = String(raw_material_id).trim();
            result = result
                .map((p) => ({
                    ...p,
                    inventory_purchase_items: (p.inventory_purchase_items || []).filter(
                        (it: any) => it.raw_material_id === rid
                    ),
                }))
                .filter((p) => (p.inventory_purchase_items || []).length > 0);
        }

        res.json({ success: true, data: result });
    } catch (error: any) {
        console.error('Error fetching purchase report:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch purchase report' });
    }
};

function isIsoWithinRange(isoValue: string | undefined, fromDate?: string, toDate?: string): boolean {
    if (!isoValue) return true;
    const value = new Date(isoValue).getTime();
    if (Number.isNaN(value)) return true;

    if (fromDate) {
        const fromValue = new Date(`${fromDate}T00:00:00.000Z`).getTime();
        if (!Number.isNaN(fromValue) && value < fromValue) return false;
    }

    if (toDate) {
        const toValue = new Date(`${toDate}T23:59:59.999Z`).getTime();
        if (!Number.isNaN(toValue) && value > toValue) return false;
    }

    return true;
}

function toNumber(value: unknown): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

async function fetchPurchaseReportData(
    restaurantId: string,
    filters?: { fromDate?: string; toDate?: string; supplierId?: string }
) {
    let query = supabase
        .from('inventory_purchases')
        .select(`
            *,
            inventory_suppliers(id, name, code),
            inventory_purchase_items(
                id,
                purchase_id,
                raw_material_id,
                quantity,
                rate,
                amount,
                batch_number,
                cgst_pct,
                sgst_pct,
                igst_pct,
                created_at,
                inventory_raw_materials(id, name, code, inventory_units(id, name, code))
            )
        `)
        .eq('restaurant_id', restaurantId)
        .order('purchase_date', { ascending: false })
        .order('created_at', { ascending: false });

    if (filters?.fromDate) query = query.gte('purchase_date', filters.fromDate);
    if (filters?.toDate) query = query.lte('purchase_date', filters.toDate);
    if (filters?.supplierId) query = query.eq('supplier_id', filters.supplierId);

    const { data, error } = await query;
    if (error) throw error;

    return (data || []) as any[];
}

function enrichPurchaseLine(purchase: any, item: any) {
    const amount = roundCurrency(toNumber(item.amount));
    const cgstPct = toNumber(item.cgst_pct);
    const sgstPct = toNumber(item.sgst_pct);
    const igstPct = toNumber(item.igst_pct);
    const taxPct = igstPct > 0 ? igstPct : cgstPct + sgstPct;
    const lineTaxAmount = roundCurrency((amount * taxPct) / 100);

    return {
        id: item.id,
        purchase_id: purchase.id,
        raw_material_id: item.raw_material_id,
        raw_material_name: item.inventory_raw_materials?.name || '-',
        raw_material_code: item.inventory_raw_materials?.code || null,
        unit_name: item.inventory_raw_materials?.inventory_units?.name || null,
        quantity: toNumber(item.quantity),
        rate: toNumber(item.rate),
        amount,
        batch_number: item.batch_number || null,
        cgst_pct: cgstPct,
        sgst_pct: sgstPct,
        igst_pct: igstPct,
        tax_pct: taxPct,
        line_tax_amount: lineTaxAmount,
        line_total: roundCurrency(amount + lineTaxAmount),
        purchase_number: purchase.purchase_number || purchase.id,
        purchase_date: purchase.purchase_date,
        purchase_created_at: purchase.created_at,
        supplier_id: purchase.supplier_id,
        supplier_name: purchase.inventory_suppliers?.name || null,
        status: purchase.status,
        purchase_notes: purchase.notes || null,
    };
}

function getUtcDayRange(fromDate: string, toDate: string) {
    return {
        start: `${fromDate}T00:00:00.000Z`,
        end: `${toDate}T23:59:59.999Z`,
    };
}

function buildMaterialOption(material: any) {
    return {
        raw_material_id: material.id,
        raw_material_name: material.name,
        raw_material_code: material.code || null,
        unit_name: material.inventory_units?.name || null,
        current_stock: roundCurrency(toNumber(material.current_stock)),
        reorder_level: roundCurrency(toNumber(material.reorder_level)),
        min_stock: roundCurrency(toNumber(material.min_stock)),
        recommended_buy_qty: Math.max(
            roundCurrency(toNumber(material.reorder_level) - toNumber(material.current_stock)),
            0
        ),
    };
}

export const getInventoryDashboard = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { from_date, to_date, supplier_id, raw_material_id } = req.query;

        if (!from_date || !to_date) {
            return res.status(400).json({
                success: false,
                error: 'from_date and to_date are required',
            });
        }

        const fromDate = String(from_date);
        const toDate = String(to_date);
        const supplierId = supplier_id ? String(supplier_id) : undefined;
        const rawMaterialId = raw_material_id ? String(raw_material_id) : undefined;
        const dateRange = getUtcDayRange(fromDate, toDate);
        const recentPurchaseThreshold = new Date(Date.now() - (30 * 24 * 60 * 60 * 1000)).toISOString();

        const [
            materialsRes,
            filteredPurchases,
            assignments,
            allPurchaseItemsRes,
            recipesRes,
            soldItemsRes,
            billsRes,
            menuItemsRes,
            suppliersRes,
        ] = await Promise.all([
            supabase
                .from('inventory_raw_materials')
                .select('id, name, code, min_stock, reorder_level, current_stock, inventory_units(id, name, code)')
                .eq('restaurant_id', restaurantId)
                .eq('is_deleted', false)
                .order('name', { ascending: true }),
            fetchPurchaseReportData(restaurantId, {
                fromDate,
                toDate,
                supplierId,
            }),
            fetchStockAssignments({
                restaurantId,
                limit: 5000,
                fromDate,
                toDate,
                rawMaterialId,
            }),
            supabase
                .from('inventory_purchase_items')
                .select(`
                    id,
                    purchase_id,
                    raw_material_id,
                    quantity,
                    rate,
                    amount,
                    batch_number,
                    cgst_pct,
                    sgst_pct,
                    igst_pct,
                    created_at,
                    inventory_raw_materials(id, name, code, inventory_units(id, name, code)),
                    inventory_purchases!inner(
                        id,
                        restaurant_id,
                        supplier_id,
                        purchase_number,
                        purchase_date,
                        created_at,
                        status,
                        inventory_suppliers(id, name, code)
                    )
                `)
                .eq('inventory_purchases.restaurant_id', restaurantId)
                .order('created_at', { ascending: false }),
            supabase
                .from('inventory_item_recipes')
                .select(`
                    id,
                    menu_item_id,
                    raw_material_id,
                    quantity_per_serving,
                    notes,
                    menu_items(id, name, short_name, cost_price, base_price),
                    inventory_raw_materials(id, name, code, inventory_units(id, name, code))
                `)
                .eq('restaurant_id', restaurantId)
                .eq('is_deleted', false)
                .eq('is_active', true),
            supabase
                .from('pos_order_items')
                .select(`
                    id,
                    item_id,
                    item_name,
                    quantity,
                    line_total,
                    total_amount,
                    status,
                    created_at,
                    is_voided,
                    is_cancelled,
                    pos_orders!inner(restaurant_id)
                `)
                .eq('pos_orders.restaurant_id', restaurantId)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end)
                .order('created_at', { ascending: false }),
            supabase
                .from('pos_bills')
                .select('id, order_id, subtotal, discount_amount, cgst_amount, sgst_amount, service_charge, total_amount, bill_status, created_at')
                .eq('restaurant_id', restaurantId)
                .not('bill_status', 'in', '("CANCELLED","VOID")')
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end),
            supabase
                .from('menu_items')
                .select('id, name, short_name, cost_price, base_price, is_open_item')
                .eq('restaurant_id', restaurantId)
                .eq('is_deleted', false),
            supabase
                .from('inventory_suppliers')
                .select('id, name, code')
                .eq('restaurant_id', restaurantId)
                .eq('is_deleted', false)
                .order('name', { ascending: true }),
        ]);

        if (materialsRes.error) throw materialsRes.error;
        if (allPurchaseItemsRes.error) throw allPurchaseItemsRes.error;
        if (recipesRes.error) throw recipesRes.error;
        if (soldItemsRes.error) throw soldItemsRes.error;
        if (billsRes.error) throw billsRes.error;
        if (menuItemsRes.error) throw menuItemsRes.error;
        if (suppliersRes.error) throw suppliersRes.error;

        const materials = (materialsRes.data || []) as any[];
        const allPurchaseItemsRaw = (allPurchaseItemsRes.data || []) as any[];
        const recipes = (recipesRes.data || []) as any[];
        const soldItems = ((soldItemsRes.data || []) as any[]).filter((item) =>
            !item.is_voided && !item.is_cancelled && item.status !== 'CANCELLED' && item.status !== 'VOID'
        );
        const bills = (billsRes.data || []) as any[];
        const menuItems = (menuItemsRes.data || []) as any[];
        const suppliers = (suppliersRes.data || []) as any[];

        const materialMap = new Map<string, any>();
        for (const material of materials) {
            materialMap.set(material.id, material);
        }

        const weightedRateMap = new Map<string, {
            quantity: number;
            amount: number;
            weighted_rate: number;
            last_purchase_date: string | null;
            supplier_name: string | null;
        }>();
        const purchaseItemHistoryByMaterial = new Map<string, any[]>();

        for (const item of allPurchaseItemsRaw) {
            const purchase = item.inventory_purchases;
            const materialKey = item.raw_material_id;
            if (!materialKey) continue;
            const quantity = toNumber(item.quantity);
            const amount = roundCurrency(toNumber(item.amount));
            const existing = weightedRateMap.get(materialKey) || {
                quantity: 0,
                amount: 0,
                weighted_rate: 0,
                last_purchase_date: null,
                supplier_name: null,
            };
            existing.quantity += quantity;
            existing.amount += amount;
            const purchaseDate = purchase?.purchase_date || item.created_at || null;
            if (!existing.last_purchase_date || (purchaseDate && purchaseDate > existing.last_purchase_date)) {
                existing.last_purchase_date = purchaseDate;
                existing.supplier_name = purchase?.inventory_suppliers?.name || null;
            }
            existing.weighted_rate = existing.quantity > 0
                ? roundCurrency(existing.amount / existing.quantity)
                : 0;
            weightedRateMap.set(materialKey, existing);

            const historyEntry = {
                raw_material_id: materialKey,
                raw_material_name: item.inventory_raw_materials?.name || materialMap.get(materialKey)?.name || '-',
                unit_name: item.inventory_raw_materials?.inventory_units?.name || materialMap.get(materialKey)?.inventory_units?.name || null,
                rate: roundCurrency(toNumber(item.rate)),
                quantity,
                amount,
                purchase_id: purchase?.id || item.purchase_id,
                purchase_number: purchase?.purchase_number || purchase?.id || item.purchase_id,
                purchase_date: purchase?.purchase_date || item.created_at,
                supplier_id: purchase?.supplier_id || null,
                supplier_name: purchase?.inventory_suppliers?.name || null,
            };

            const existingHistory = purchaseItemHistoryByMaterial.get(materialKey) || [];
            existingHistory.push(historyEntry);
            purchaseItemHistoryByMaterial.set(materialKey, existingHistory);
        }

        const filteredPurchaseLines = filteredPurchases.flatMap((purchase: any) =>
            (purchase.inventory_purchase_items || []).map((item: any) => enrichPurchaseLine(purchase, item))
        ).filter((line) => !rawMaterialId || line.raw_material_id === rawMaterialId);

        const belowReorderMaterials = materials
            .filter((material) => !rawMaterialId || material.id === rawMaterialId)
            .filter((material) => toNumber(material.reorder_level) > 0 && toNumber(material.current_stock) <= toNumber(material.reorder_level));
        const belowMinMaterials = materials
            .filter((material) => !rawMaterialId || material.id === rawMaterialId)
            .filter((material) => toNumber(material.min_stock) > 0 && toNumber(material.current_stock) <= toNumber(material.min_stock));

        const lowStockAlerts = belowMinMaterials
            .sort((a, b) => {
                const aGap = toNumber(a.min_stock) - toNumber(a.current_stock);
                const bGap = toNumber(b.min_stock) - toNumber(b.current_stock);
                return bGap - aGap;
            })
            .slice(0, 8)
            .map((material) => ({
                ...buildMaterialOption(material),
                severity: toNumber(material.current_stock) <= 0 ? 'critical' : 'warning',
            }));

        let stockWorth = 0;
        const inventoryValueRows = materials
            .filter((material) => !rawMaterialId || material.id === rawMaterialId)
            .map((material) => {
                const rateInfo = weightedRateMap.get(material.id);
                const weightedRate = rateInfo?.weighted_rate || 0;
                const currentStock = roundCurrency(toNumber(material.current_stock));
                const stockValue = roundCurrency(currentStock * weightedRate);
                stockWorth += stockValue;
                return {
                    ...buildMaterialOption(material),
                    weighted_avg_purchase_rate: weightedRate,
                    stock_value: stockValue,
                    last_purchase_date: rateInfo?.last_purchase_date || null,
                };
            });

        const topRawMaterials = ((assignments as any[]) || [])
            .reduce<Map<string, any>>((acc, entry: any) => {
                const material = materialMap.get(entry.raw_material_id);
                if (!material) return acc;
                const rateInfo = weightedRateMap.get(entry.raw_material_id);
                const current = acc.get(entry.raw_material_id) || {
                    raw_material_id: entry.raw_material_id,
                    raw_material_name: entry.raw_material_name || material.name,
                    raw_material_code: entry.raw_material_code || material.code || null,
                    unit_name: material.inventory_units?.name || null,
                    consumed_qty: 0,
                    consumed_value: 0,
                    current_stock: roundCurrency(toNumber(material.current_stock)),
                };
                current.consumed_qty += toNumber(entry.quantity);
                current.consumed_value += toNumber(entry.quantity) * (rateInfo?.weighted_rate || 0);
                acc.set(entry.raw_material_id, current);
                return acc;
            }, new Map())
            .values();

        const topRawMaterialsList = Array.from(topRawMaterials)
            .map((item) => ({
                ...item,
                consumed_qty: roundCurrency(item.consumed_qty),
                consumed_value: roundCurrency(item.consumed_value),
            }))
            .sort((a, b) => b.consumed_value - a.consumed_value)
            .slice(0, 10);

        const recipeMap = new Map<string, any[]>();
        const rawMaterialUsageMap = new Map<string, { quantity: number; value: number; name: string; unit_name: string | null; code: string | null }>();
        for (const recipe of recipes) {
            const existing = recipeMap.get(recipe.menu_item_id) || [];
            existing.push(recipe);
            recipeMap.set(recipe.menu_item_id, existing);
        }

        const menuItemMap = new Map<string, any>();
        for (const menuItem of menuItems) {
            menuItemMap.set(menuItem.id, menuItem);
        }

        const itemProfitability = new Map<string, {
            item_id: string;
            item_name: string;
            sold_qty: number;
            revenue: number;
            estimated_cogs: number;
            estimated_profit: number;
            margin_pct: number;
            coverage: 'recipe' | 'fallback_cost' | 'missing';
        }>();

        let estimatedCogs = 0;
        let costedSalesCount = 0;
        let uncostedSalesCount = 0;

        for (const soldItem of soldItems) {
            const menuItemId = soldItem.item_id;
            const quantity = toNumber(soldItem.quantity);
            const revenue = roundCurrency(toNumber(soldItem.total_amount) || toNumber(soldItem.line_total));
            const menuItem = menuItemMap.get(menuItemId);
            const recipeLines = recipeMap.get(menuItemId) || [];

            let estimatedUnitCost = 0;
            let coverage: 'recipe' | 'fallback_cost' | 'missing' = 'missing';

            if (recipeLines.length > 0) {
                estimatedUnitCost = roundCurrency(recipeLines.reduce((sum, line) => {
                    const rateInfo = weightedRateMap.get(line.raw_material_id);
                    const lineCost = toNumber(line.quantity_per_serving) * (rateInfo?.weighted_rate || 0);
                    return sum + lineCost;
                }, 0));
                coverage = estimatedUnitCost > 0 ? 'recipe' : 'missing';

                for (const line of recipeLines) {
                    const material = materialMap.get(line.raw_material_id) || line.inventory_raw_materials;
                    if (!material) continue;
                    const rateInfo = weightedRateMap.get(line.raw_material_id);
                    const usageQty = quantity * toNumber(line.quantity_per_serving);
                    const usageValue = usageQty * (rateInfo?.weighted_rate || 0);
                    const current = rawMaterialUsageMap.get(line.raw_material_id) || {
                        quantity: 0,
                        value: 0,
                        name: material.name,
                        code: material.code || null,
                        unit_name: material.inventory_units?.name || null,
                    };
                    current.quantity += usageQty;
                    current.value += usageValue;
                    rawMaterialUsageMap.set(line.raw_material_id, current);
                }
            }

            if (coverage === 'missing' && toNumber(menuItem?.cost_price) > 0) {
                estimatedUnitCost = roundCurrency(toNumber(menuItem.cost_price));
                coverage = 'fallback_cost';
            }

            const itemCogs = roundCurrency(estimatedUnitCost * quantity);
            const itemProfit = roundCurrency(revenue - itemCogs);
            const marginPct = revenue > 0 ? roundCurrency((itemProfit / revenue) * 100) : 0;
            const existing = itemProfitability.get(menuItemId) || {
                item_id: menuItemId,
                item_name: soldItem.item_name || menuItem?.name || 'Item',
                sold_qty: 0,
                revenue: 0,
                estimated_cogs: 0,
                estimated_profit: 0,
                margin_pct: 0,
                coverage,
            };

            existing.sold_qty += quantity;
            existing.revenue += revenue;
            existing.estimated_cogs += itemCogs;
            existing.estimated_profit += itemProfit;
            existing.coverage = existing.coverage === 'recipe' ? 'recipe' : coverage;
            existing.margin_pct = existing.revenue > 0
                ? roundCurrency((existing.estimated_profit / existing.revenue) * 100)
                : 0;
            itemProfitability.set(menuItemId, existing);

            if (coverage === 'missing') {
                uncostedSalesCount += 1;
            } else {
                costedSalesCount += 1;
                estimatedCogs += itemCogs;
            }
        }

        const profitabilityRows = Array.from(itemProfitability.values())
            .map((item) => ({
                ...item,
                sold_qty: roundCurrency(item.sold_qty),
                revenue: roundCurrency(item.revenue),
                estimated_cogs: roundCurrency(item.estimated_cogs),
                estimated_profit: roundCurrency(item.estimated_profit),
                margin_pct: roundCurrency(item.margin_pct),
            }))
            .filter((item) => item.coverage !== 'missing');

        profitabilityRows.sort((a, b) => b.estimated_profit - a.estimated_profit);
        const highestMarginItem = profitabilityRows[0] || null;
        const lowestMarginItem = [...profitabilityRows].sort((a, b) => a.estimated_profit - b.estimated_profit)[0] || null;

        const netSales = roundCurrency(bills.reduce((sum, bill) => {
            const totalAmount = toNumber(bill.total_amount);
            const totalTax = toNumber(bill.cgst_amount) + toNumber(bill.sgst_amount);
            return sum + Math.max(totalAmount - totalTax, 0);
        }, 0));
        const industryBenchmarkPct = 45;
        const estimatedMarginPct = netSales > 0
            ? roundCurrency(((netSales - estimatedCogs) / netSales) * 100)
            : 0;
        const marginGapPct = roundCurrency(estimatedMarginPct - industryBenchmarkPct);

        const rawMaterialCostDrivers = Array.from(rawMaterialUsageMap.entries())
            .map(([materialKey, usage]) => ({
                raw_material_id: materialKey,
                raw_material_name: usage.name,
                raw_material_code: usage.code,
                unit_name: usage.unit_name,
                consumed_qty: roundCurrency(usage.quantity),
                consumed_value: roundCurrency(usage.value),
            }))
            .sort((a, b) => b.consumed_value - a.consumed_value)
            .slice(0, 8);

        const totalDriverValue = rawMaterialCostDrivers.reduce((sum, driver) => sum + driver.consumed_value, 0);
        const costDrivers = rawMaterialCostDrivers.map((driver) => ({
            ...driver,
            share_pct: totalDriverValue > 0 ? roundCurrency((driver.consumed_value / totalDriverValue) * 100) : 0,
        }));

        const supplierSpendMap = new Map<string, {
            supplier_id: string | null;
            supplier_name: string;
            purchase_count: number;
            total_amount: number;
        }>();
        const purchaseIdsBySupplier = new Map<string, Set<string>>();

        if (rawMaterialId) {
            for (const line of filteredPurchaseLines) {
                const supplierKey = line.supplier_id || 'unknown';
                const current = supplierSpendMap.get(supplierKey) || {
                    supplier_id: line.supplier_id || null,
                    supplier_name: line.supplier_name || 'Unknown supplier',
                    purchase_count: 0,
                    total_amount: 0,
                };
                const purchaseIds = purchaseIdsBySupplier.get(supplierKey) || new Set<string>();
                purchaseIds.add(line.purchase_id);
                purchaseIdsBySupplier.set(supplierKey, purchaseIds);
                current.purchase_count = purchaseIds.size;
                current.total_amount += line.line_total;
                supplierSpendMap.set(supplierKey, current);
            }
        } else {
            for (const purchase of filteredPurchases) {
                const supplierKey = purchase.supplier_id || 'unknown';
                const current = supplierSpendMap.get(supplierKey) || {
                    supplier_id: purchase.supplier_id || null,
                    supplier_name: purchase.inventory_suppliers?.name || 'Unknown supplier',
                    purchase_count: 0,
                    total_amount: 0,
                };
                current.purchase_count += 1;
                current.total_amount += toNumber(purchase.total_amount);
                supplierSpendMap.set(supplierKey, current);
            }
        }

        const supplierSpend = Array.from(supplierSpendMap.values())
            .map((row) => ({
                ...row,
                total_amount: roundCurrency(row.total_amount),
            }))
            .sort((a, b) => b.total_amount - a.total_amount)
            .slice(0, 5);

        const priceTrend = Array.from(purchaseItemHistoryByMaterial.entries())
            .filter(([materialKey]) => !rawMaterialId || materialKey === rawMaterialId)
            .map(([materialKey, lines]) => {
                const material = materialMap.get(materialKey);
                const sortedLines = [...lines].sort((a, b) => new Date(b.purchase_date).getTime() - new Date(a.purchase_date).getTime());
                const recentRates = sortedLines.slice(0, 5);
                const latestRate = recentRates[0]?.rate || 0;
                const oldestRate = recentRates[recentRates.length - 1]?.rate || latestRate;
                return {
                    raw_material_id: materialKey,
                    raw_material_name: material?.name || recentRates[0]?.raw_material_name || '-',
                    unit_name: material?.inventory_units?.name || recentRates[0]?.unit_name || null,
                    latest_rate: latestRate,
                    change_pct: oldestRate > 0 ? roundCurrency(((latestRate - oldestRate) / oldestRate) * 100) : 0,
                    rates: recentRates.map((rate) => ({
                        purchase_number: rate.purchase_number,
                        purchase_date: rate.purchase_date,
                        supplier_name: rate.supplier_name,
                        rate: rate.rate,
                    })),
                };
            })
            .sort((a, b) => new Date(b.rates[0]?.purchase_date || 0).getTime() - new Date(a.rates[0]?.purchase_date || 0).getTime())
            .slice(0, rawMaterialId ? 1 : 6);

        const recentPurchases = filteredPurchases
            .filter((purchase) => {
                if (!rawMaterialId) return true;
                return (purchase.inventory_purchase_items || []).some((item: any) => item.raw_material_id === rawMaterialId);
            })
            .slice(0, 6)
            .map((purchase) => ({
                id: purchase.id,
                purchase_number: purchase.purchase_number || purchase.id,
                purchase_date: purchase.purchase_date,
                supplier_name: purchase.inventory_suppliers?.name || 'Unknown supplier',
                total_amount: roundCurrency(toNumber(purchase.total_amount)),
                item_count: (purchase.inventory_purchase_items || []).length,
                status: purchase.status || 'POSTED',
            }));

        const filteredPurchaseValue = rawMaterialId
            ? roundCurrency(filteredPurchaseLines.reduce((sum, line) => sum + toNumber(line.line_total), 0))
            : roundCurrency(filteredPurchases.reduce((sum, purchase) => sum + toNumber(purchase.total_amount), 0));

        const uncostedItems = Array.from(itemProfitability.values())
            .filter((item) => item.coverage === 'missing')
            .sort((a, b) => b.revenue - a.revenue)
            .slice(0, 5);

        const pendingTasks: Array<{
            id: string;
            type: string;
            severity: 'critical' | 'warning' | 'info';
            title: string;
            description: string;
            cta_label: string;
            cta_path: string;
        }> = [];

        for (const material of belowReorderMaterials.slice(0, 4)) {
            pendingTasks.push({
                id: `low-${material.id}`,
                type: 'LOW_STOCK',
                severity: toNumber(material.current_stock) <= toNumber(material.min_stock) ? 'critical' : 'warning',
                title: `${material.name} needs restocking`,
                description: `Current ${roundCurrency(toNumber(material.current_stock))} ${material.inventory_units?.name || 'units'} against reorder ${roundCurrency(toNumber(material.reorder_level))}.`,
                cta_label: 'View material',
                cta_path: '/pos/inventory/raw-materials',
            });
        }

        for (const material of belowReorderMaterials
            .filter((entry) => {
                const rateInfo = weightedRateMap.get(entry.id);
                return !rateInfo?.last_purchase_date || new Date(rateInfo.last_purchase_date).toISOString() < recentPurchaseThreshold;
            })
            .slice(0, 3)) {
            pendingTasks.push({
                id: `stale-${material.id}`,
                type: 'NO_RECENT_PURCHASE',
                severity: 'warning',
                title: `${material.name} has no recent purchase`,
                description: `Below reorder level with no purchase activity in the last 30 days.`,
                cta_label: 'Open purchases',
                cta_path: '/pos/inventory/purchase',
            });
        }

        for (const item of uncostedItems) {
            pendingTasks.push({
                id: `recipe-${item.item_id}`,
                type: 'RECIPE_COST_GAP',
                severity: 'info',
                title: `${item.item_name} is missing recipe cost coverage`,
                description: `Sold ${roundCurrency(item.sold_qty)} times in the selected range, but recipe cost could not be computed.`,
                cta_label: 'Fix recipe',
                cta_path: '/pos/inventory/recipes',
            });
        }

        res.json({
            success: true,
            data: {
                filters: {
                    from_date: fromDate,
                    to_date: toDate,
                    supplier_id: supplierId || null,
                    raw_material_id: rawMaterialId || null,
                },
                margin_insights: {
                    industry_benchmark_pct: industryBenchmarkPct,
                    estimated_margin_pct: estimatedMarginPct,
                    margin_gap_pct: marginGapPct,
                    net_sales: roundCurrency(netSales),
                    estimated_cogs: roundCurrency(estimatedCogs),
                    costed_sales_count: costedSalesCount,
                    uncosted_sales_count: uncostedSalesCount,
                },
                current_inventory: {
                    stock_worth: roundCurrency(stockWorth),
                    total_materials: rawMaterialId ? inventoryValueRows.length : materials.length,
                    below_par_level_count: belowReorderMaterials.length,
                    below_min_level_count: belowMinMaterials.length,
                    low_stock_alerts: lowStockAlerts,
                    top_raw_materials: topRawMaterialsList,
                    valuation_rows: inventoryValueRows.sort((a, b) => b.stock_value - a.stock_value).slice(0, 12),
                },
                cogs_breakdown: {
                    total_cogs: roundCurrency(estimatedCogs),
                    top_cost_drivers: costDrivers,
                    highest_margin_item: highestMarginItem,
                    lowest_margin_item: lowestMarginItem,
                    uncosted_items: uncostedItems.map((item) => ({
                        item_id: item.item_id,
                        item_name: item.item_name,
                        sold_qty: roundCurrency(item.sold_qty),
                        revenue: roundCurrency(item.revenue),
                    })),
                },
                purchase_insights: {
                    purchase_value: filteredPurchaseValue,
                    purchase_order_count: recentPurchases.length > 0 ? filteredPurchases.filter((purchase) => {
                        if (!rawMaterialId) return true;
                        return (purchase.inventory_purchase_items || []).some((item: any) => item.raw_material_id === rawMaterialId);
                    }).length : 0,
                    supplier_spend: supplierSpend,
                    price_trend: priceTrend,
                    recent_purchases: recentPurchases,
                },
                pending_tasks: {
                    total_count: pendingTasks.length,
                    critical_count: pendingTasks.filter((task) => task.severity === 'critical').length,
                    warning_count: pendingTasks.filter((task) => task.severity === 'warning').length,
                    info_count: pendingTasks.filter((task) => task.severity === 'info').length,
                    tasks: pendingTasks.slice(0, 10),
                },
                lookups: {
                    suppliers: suppliers.map((supplier) => ({
                        id: supplier.id,
                        name: supplier.name,
                        code: supplier.code || null,
                    })),
                    raw_materials: materials.map((material) => ({
                        id: material.id,
                        name: material.name,
                        code: material.code || null,
                        unit_name: material.inventory_units?.name || null,
                    })),
                },
            },
        });
    } catch (error: any) {
        console.error('Error fetching inventory dashboard:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch inventory dashboard' });
    }
};

function buildAssignmentMatcher(assignments: any[]) {
    const working = assignments.map((entry) => ({ ...entry, _matched: false }));

    return (rawMaterialId: string, quantity: number, createdAt?: string | null) => {
        let bestMatch: any = null;
        let bestDelta = Number.POSITIVE_INFINITY;

        for (const assignment of working) {
            if (assignment._matched) continue;
            if (assignment.raw_material_id !== rawMaterialId) continue;
            if (Math.abs(toNumber(assignment.quantity) - Math.abs(quantity)) > 0.0001) continue;

            const ledgerTime = createdAt ? new Date(createdAt).getTime() : 0;
            const assignmentTime = assignment.created_at ? new Date(assignment.created_at).getTime() : 0;
            const delta = Math.abs(ledgerTime - assignmentTime);
            if (delta > 60_000) continue;

            if (delta < bestDelta) {
                bestMatch = assignment;
                bestDelta = delta;
            }
        }

        if (bestMatch) {
            bestMatch._matched = true;
        }

        return bestMatch;
    };
}

export const getRawMaterialWiseReport = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { from_date, to_date, raw_material_id, search } = req.query;

        const [stockData, purchases, assignmentEntries] = await Promise.all([
            computeStockData(restaurantId),
            fetchPurchaseReportData(restaurantId, {
                fromDate: from_date as string | undefined,
                toDate: to_date as string | undefined,
            }),
            fetchStockAssignments({
                restaurantId,
                limit: 5000,
                fromDate: from_date as string | undefined,
                toDate: to_date as string | undefined,
                rawMaterialId: raw_material_id as string | undefined,
            }),
        ]);

        const searchValue = (search || '').toString().trim().toLowerCase();
        const stockMap = new Map<string, any>();
        for (const material of stockData as any[]) {
            stockMap.set(material.id, material);
        }

        const purchaseItems = purchases.flatMap((purchase: any) =>
            (purchase.inventory_purchase_items || []).map((item: any) => enrichPurchaseLine(purchase, item))
        );

        const purchasesByMaterial = new Map<string, any[]>();
        for (const item of purchaseItems) {
            if (raw_material_id && item.raw_material_id !== raw_material_id) continue;
            if (searchValue) {
                const haystack = `${item.raw_material_name} ${item.raw_material_code || ''} ${item.supplier_name || ''}`.toLowerCase();
                if (!haystack.includes(searchValue)) continue;
            }
            const existing = purchasesByMaterial.get(item.raw_material_id) || [];
            existing.push(item);
            purchasesByMaterial.set(item.raw_material_id, existing);
        }

        const consumptionsByMaterial = new Map<string, any[]>();
        for (const entry of assignmentEntries as any[]) {
            if (searchValue) {
                const haystack = `${entry.raw_material_name || ''} ${entry.raw_material_code || ''} ${entry.department_name || ''} ${entry.assigned_to_name || ''}`.toLowerCase();
                if (!haystack.includes(searchValue)) continue;
            }
            const existing = consumptionsByMaterial.get(entry.raw_material_id) || [];
            existing.push(entry);
            consumptionsByMaterial.set(entry.raw_material_id, existing);
        }

        const materialIds = new Set<string>();
        stockMap.forEach((_value, key) => {
            if (raw_material_id && key !== raw_material_id) return;
            materialIds.add(key);
        });
        purchasesByMaterial.forEach((_value, key) => materialIds.add(key));
        consumptionsByMaterial.forEach((_value, key) => materialIds.add(key));

        const rows = Array.from(materialIds)
            .map((materialId) => {
                const material = stockMap.get(materialId);
                const purchaseEntries = (purchasesByMaterial.get(materialId) || []).sort(
                    (a, b) => new Date(b.purchase_date || b.purchase_created_at).getTime() - new Date(a.purchase_date || a.purchase_created_at).getTime()
                );
                const consumptionEntries = (consumptionsByMaterial.get(materialId) || []).sort(
                    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                );

                const purchaseCount = new Set(purchaseEntries.map((entry) => entry.purchase_id)).size;
                const supplierCount = new Set(purchaseEntries.map((entry) => entry.supplier_id).filter(Boolean)).size;
                const totalPurchasedQty = roundCurrency(purchaseEntries.reduce((sum, entry) => sum + toNumber(entry.quantity), 0));
                const totalPurchaseValue = roundCurrency(purchaseEntries.reduce((sum, entry) => sum + toNumber(entry.amount), 0));
                const totalPurchaseTax = roundCurrency(purchaseEntries.reduce((sum, entry) => sum + toNumber(entry.line_tax_amount), 0));
                // Use all-time consumed from stock ledger so it matches Current Stock (e.g. 15 - 6 + 1000 = 1009)
                const totalConsumedQty = roundCurrency(
                    material?.total_consumed != null ? toNumber(material.total_consumed) : consumptionEntries.reduce((sum, entry) => sum + toNumber(entry.quantity), 0)
                );
                const averageRate = totalPurchasedQty > 0 ? roundCurrency(totalPurchaseValue / totalPurchasedQty) : 0;
                const currentStock = toNumber(material?.current_stock);
                const reorderLevel = toNumber(material?.reorder_level);
                const recommendedBuyQty = Math.max(roundCurrency(reorderLevel - currentStock), 0);

                const lastPurchaseEntry = purchaseEntries[0];
                const hasSearchMatch = !searchValue || `${material?.name || ''} ${material?.code || ''}`.toLowerCase().includes(searchValue);
                const hasActivity = purchaseCount > 0 || totalConsumedQty > 0 || currentStock !== 0;
                if (!material && !hasActivity) return null;
                if (searchValue && !hasSearchMatch && purchaseEntries.length === 0 && consumptionEntries.length === 0) return null;

                return {
                    raw_material_id: materialId,
                    raw_material_name: material?.name || lastPurchaseEntry?.raw_material_name || consumptionEntries[0]?.raw_material_name || '-',
                    raw_material_code: material?.code || lastPurchaseEntry?.raw_material_code || consumptionEntries[0]?.raw_material_code || null,
                    unit_name: material?.inventory_units?.name || lastPurchaseEntry?.unit_name || null,
                    min_stock: toNumber(material?.min_stock),
                    reorder_level: reorderLevel,
                    current_stock: currentStock,
                    is_low_stock: Boolean(material?.is_low_stock),
                    purchase_count: purchaseCount,
                    supplier_count: supplierCount,
                    total_purchased_qty: totalPurchasedQty,
                    total_purchase_value: totalPurchaseValue,
                    total_purchase_tax: totalPurchaseTax,
                    total_consumed_qty: totalConsumedQty,
                    average_rate: averageRate,
                    last_purchase_date: lastPurchaseEntry?.purchase_date || null,
                    recommended_buy_qty: recommendedBuyQty,
                    purchase_entries: purchaseEntries,
                    consumption_entries: consumptionEntries,
                };
            })
            .filter(Boolean)
            .sort((a: any, b: any) => a.raw_material_name.localeCompare(b.raw_material_name));

        res.json({ success: true, data: rows });
    } catch (error: any) {
        console.error('Error fetching raw material wise report:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch raw material wise report' });
    }
};

export const getRawMaterialStatement = async (req: Request, res: Response) => {
    try {
        const { restaurantId, rawMaterialId } = req.params;
        const { from_date, to_date } = req.query;

        const [materialRes, ledgerRes, purchaseItemsRes, assignmentEntries] = await Promise.all([
            supabase
                .from('inventory_raw_materials')
                .select('id, name, code, min_stock, reorder_level, opening_stock, current_stock, inventory_units(id, name, code)')
                .eq('id', rawMaterialId)
                .eq('restaurant_id', restaurantId)
                .eq('is_deleted', false)
                .single(),
            supabase
                .from('inventory_stock')
                .select('id, raw_material_id, quantity, source, purchase_item_id, batch_number, notes, created_by, created_at')
                .eq('restaurant_id', restaurantId)
                .eq('raw_material_id', rawMaterialId)
                .order('created_at', { ascending: true }),
            supabase
                .from('inventory_purchase_items')
                .select(`
                    id,
                    purchase_id,
                    raw_material_id,
                    quantity,
                    rate,
                    amount,
                    batch_number,
                    cgst_pct,
                    sgst_pct,
                    igst_pct,
                    created_at,
                    inventory_purchases!inner(
                        id,
                        restaurant_id,
                        purchase_number,
                        purchase_date,
                        supplier_id,
                        status,
                        notes,
                        inventory_suppliers(id, name, code)
                    )
                `)
                .eq('raw_material_id', rawMaterialId)
                .eq('inventory_purchases.restaurant_id', restaurantId),
            fetchStockAssignments({
                restaurantId,
                limit: 5000,
                rawMaterialId,
            }),
        ]);

        if (materialRes.error || !materialRes.data) {
            return res.status(404).json({ success: false, error: 'Raw material not found' });
        }
        if (ledgerRes.error) throw ledgerRes.error;
        if (purchaseItemsRes.error) throw purchaseItemsRes.error;

        const material = materialRes.data as any;
        const ledgerRows = (ledgerRes.data || []) as any[];
        const purchaseItemMap = new Map<string, any>();
        for (const item of purchaseItemsRes.data || []) {
            purchaseItemMap.set(item.id, item);
        }

        const matchAssignment = buildAssignmentMatcher((assignmentEntries as any[]) || []);
        const fromDate = from_date as string | undefined;
        const toDate = to_date as string | undefined;

        const currentDate = new Date();
        const monthStart = new Date(Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth(), 1));
        const nextMonthStart = new Date(Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() + 1, 1));

        let runningBalance = 0;
        let openingBalance = 0;
        let purchasedQty = 0;
        let purchaseValue = 0;
        let manualAddQty = 0;
        let adjustmentQty = 0;
        let consumedQty = 0;
        let purchaseCount = 0;
        let consumptionCount = 0;

        let monthPurchasedQty = 0;
        let monthConsumedQty = 0;

        const seenPurchaseIds = new Set<string>();
        const transactions: any[] = [];

        for (const row of ledgerRows) {
            const quantity = toNumber(row.quantity);
            runningBalance += quantity;

            const createdAt = row.created_at;
            const inRequestedRange = isIsoWithinRange(createdAt, fromDate, toDate);
            const createdAtTime = createdAt ? new Date(createdAt).getTime() : 0;
            const isInCurrentMonth =
                createdAt &&
                createdAtTime >= monthStart.getTime() &&
                createdAtTime < nextMonthStart.getTime();

            if (!inRequestedRange) {
                if (!fromDate || createdAtTime < new Date(`${fromDate}T00:00:00.000Z`).getTime()) {
                    openingBalance = runningBalance;
                }
                if (isInCurrentMonth) {
                    if (row.source === 'PURCHASE') monthPurchasedQty += quantity;
                    if (row.source === 'CONSUMPTION') monthConsumedQty += Math.abs(quantity);
                }
                continue;
            }

            let description = row.notes || row.source;
            let referenceNumber: string | null = null;
            let supplierName: string | null = null;
            let assignedToName: string | null = null;
            let departmentName: string | null = null;
            let rate: number | null = null;
            let amount: number | null = null;
            let taxAmount: number | null = null;

            if (row.source === 'PURCHASE') {
                const purchaseItem = row.purchase_item_id ? purchaseItemMap.get(row.purchase_item_id) : null;
                const purchase = purchaseItem?.inventory_purchases;
                if (purchase?.id) seenPurchaseIds.add(purchase.id);
                referenceNumber = purchase?.purchase_number || purchase?.id || null;
                supplierName = purchase?.inventory_suppliers?.name || null;
                rate = purchaseItem ? toNumber(purchaseItem.rate) : null;
                amount = purchaseItem ? roundCurrency(toNumber(purchaseItem.amount)) : null;
                const taxPct = toNumber(purchaseItem?.igst_pct) > 0
                    ? toNumber(purchaseItem?.igst_pct)
                    : toNumber(purchaseItem?.cgst_pct) + toNumber(purchaseItem?.sgst_pct);
                taxAmount = amount != null ? roundCurrency((amount * taxPct) / 100) : null;
                description = `Purchase ${referenceNumber || ''}${supplierName ? ` from ${supplierName}` : ''}`.trim();
                purchasedQty += quantity;
                if (amount != null) purchaseValue += amount;
            } else if (row.source === 'MANUAL') {
                manualAddQty += quantity;
                description = row.notes || 'Manual stock addition';
            } else if (row.source === 'ADJUSTMENT') {
                adjustmentQty += quantity;
                description = row.notes || 'Stock adjustment';
            } else if (row.source === 'CONSUMPTION') {
                const assignment = matchAssignment(rawMaterialId, quantity, createdAt);
                assignedToName = assignment?.assigned_to_name || null;
                departmentName = assignment?.department_name || null;
                referenceNumber = assignment?.id || null;
                description = assignment
                    ? `Consumed${assignedToName ? ` by ${assignedToName}` : ''}${departmentName ? ` (${departmentName})` : ''}`
                    : row.notes || 'Consumption';
                consumedQty += Math.abs(quantity);
                consumptionCount += 1;
            }

            if (isInCurrentMonth) {
                if (row.source === 'PURCHASE') monthPurchasedQty += quantity;
                if (row.source === 'CONSUMPTION') monthConsumedQty += Math.abs(quantity);
            }

            transactions.push({
                id: row.id,
                created_at: createdAt,
                source: row.source,
                reference_number: referenceNumber,
                description,
                notes: row.notes || null,
                batch_number: row.batch_number || null,
                quantity,
                credit_qty: quantity > 0 ? roundCurrency(quantity) : 0,
                debit_qty: quantity < 0 ? roundCurrency(Math.abs(quantity)) : 0,
                balance_after: roundCurrency(runningBalance),
                supplier_name: supplierName,
                assigned_to_name: assignedToName,
                department_name: departmentName,
                rate,
                amount,
                tax_amount: taxAmount,
            });
        }

        purchaseCount = seenPurchaseIds.size;

        res.json({
            success: true,
            data: {
                material: {
                    id: material.id,
                    name: material.name,
                    code: material.code || null,
                    unit_name: material.inventory_units?.name || null,
                    unit_code: material.inventory_units?.code || null,
                    min_stock: toNumber(material.min_stock),
                    reorder_level: toNumber(material.reorder_level),
                    opening_stock: toNumber(material.opening_stock),
                    current_stock: roundCurrency(toNumber(material.current_stock)),
                },
                summary: {
                    opening_balance: roundCurrency(openingBalance),
                    purchased_qty: roundCurrency(purchasedQty),
                    purchase_value: roundCurrency(purchaseValue),
                    manual_add_qty: roundCurrency(manualAddQty),
                    adjustment_qty: roundCurrency(adjustmentQty),
                    consumed_qty: roundCurrency(consumedQty),
                    closing_balance: transactions.length > 0
                        ? roundCurrency(transactions[transactions.length - 1].balance_after)
                        : roundCurrency(openingBalance),
                    current_stock: roundCurrency(toNumber(material.current_stock)),
                    purchase_count: purchaseCount,
                    consumption_count: consumptionCount,
                    recommended_buy_qty: Math.max(
                        roundCurrency(toNumber(material.reorder_level) - toNumber(material.current_stock)),
                        0
                    ),
                },
                current_month: {
                    from_date: monthStart.toISOString().slice(0, 10),
                    to_date: new Date(nextMonthStart.getTime() - 1).toISOString().slice(0, 10),
                    purchased_qty: roundCurrency(monthPurchasedQty),
                    consumed_qty: roundCurrency(monthConsumedQty),
                    net_change: roundCurrency(monthPurchasedQty - monthConsumedQty),
                    closing_balance: roundCurrency(toNumber(material.current_stock)),
                    recommended_buy_qty: Math.max(
                        roundCurrency(toNumber(material.reorder_level) - toNumber(material.current_stock)),
                        0
                    ),
                },
                transactions: transactions.sort(
                    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                ),
            },
        });
    } catch (error: any) {
        console.error('Error fetching raw material statement:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch raw material statement' });
    }
};


