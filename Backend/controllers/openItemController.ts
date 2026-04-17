import { Request, Response } from 'express';
import { supabase } from '../config/database';

export const openItemController = {
    // Get or create open item for restaurant
    getOpenItem: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;

        try {
            console.log(`🔍 Getting open item for restaurant: ${restaurantId}`);

            // Check if open item already exists
            const { data: existingItem, error: itemError } = await supabase
                .from('menu_items')
                .select('*, menu_categories(*)')
                .eq('restaurant_id', restaurantId)
                .eq('is_open_item', true)
                .eq('is_active', true)
                .single();

            if (existingItem && !itemError) {
                console.log(`✅ Found existing open item: ${existingItem.name}`);
                return res.json({
                    success: true,
                    data: {
                        item: existingItem,
                        category: existingItem.menu_categories
                    }
                });
            }

            // Create open item category if it doesn't exist
            let openCategory;
            const { data: existingCategory, error: categoryError } = await supabase
                .from('menu_categories')
                .select('*')
                .eq('restaurant_id', restaurantId)
                .eq('name', 'Open Items')
                .single();

            if (existingCategory && !categoryError) {
                openCategory = existingCategory;
            } else {
                // Create new category
                const { data: newCategory, error: newCategoryError } = await supabase
                    .from('menu_categories')
                    .insert({
                        restaurant_id: restaurantId,
                        name: 'Open Items',
                        description: 'Custom items with variable names and prices',
                        display_order: 999,
                        is_active: true
                    })
                    .select()
                    .single();

                if (newCategoryError) throw newCategoryError;
                openCategory = newCategory;
            }

            // Create open item
            const { data: newItem, error: newItemError } = await supabase
                .from('menu_items')
                .insert({
                    restaurant_id: restaurantId,
                    category_id: openCategory.id,
                    name: 'Open Item',
                    short_name: 'Open',
                    description: 'Custom item with variable name and price',
                    base_price: 0,
                    food_type: 'VEG',
                    is_active: true,
                    is_open_item: true,
                    display_order: 999
                })
                .select()
                .single();

            if (newItemError) throw newItemError;

            console.log(`✅ Created new open item: ${newItem.name}`);

            res.json({
                success: true,
                data: {
                    item: newItem,
                    category: openCategory
                }
            });
        } catch (error: any) {
            console.error('❌ Open item error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
};