/**
 * Bulk Import Controller
 * 
 * Handles importing historical bills from external systems
 */

import { Request, Response } from 'express';
import { supabase } from '../config';

interface BulkImportRequest {
    table_id?: string;
    bill_number?: string;
    invoice_number?: string;
    table_number?: string;
    cashier_name?: string;
    cashier_phone?: string;
    created_at: string;
    customer_name?: string;
    customer_phone?: string;
    order_type?: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
    payment_mode?: string;
    subtotal?: number;
    tax_amount?: number;
    service_charge?: number;
    discount_amount?: number;
    round_off?: number;
    tax_breakdown?: Array<{
        id: string;
        title: string;
        tax_type: 'FORWARD' | 'BACKWARD';
        type: 'PERCENTAGE' | 'FIXED';
        rate: number;
        amount: number;
    }>;
    total_amount?: number;
    paid_amount?: number;
    items: Array<{
        item_id?: string;
        item_name: string;
        quantity: number;
        unit_price: number;
        tax_amount?: number;
        total_amount?: number;
        department_name?: string;
        notes?: string;
    }>;
}

export const bulkImportBill = async (req: Request, res: Response) => {
    try {
        const restaurantId = req.params.restaurantId;
        const importData: BulkImportRequest = req.body;

        // Validate required fields
        // Accept either table_id (preferred) or table_number
        if (!importData.created_at || !importData.items || importData.items.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: created_at, items (with at least 1 item)'
            });
        }

        // Start transaction
        const { data: transactionResult, error: transactionError } = await supabase.rpc('bulk_import_bill', {
            p_restaurant_id: restaurantId,
            p_bill_data: importData,
            p_current_user_id: req.user?.id || null
        });

        if (transactionError) {
            console.error('Bulk import error:', transactionError);
            return res.status(500).json({
                success: false,
                error: transactionError.message
            });
        }

        return res.status(200).json({
            success: true,
            data: transactionResult,
            message: 'Bill imported successfully'
        });

    } catch (error: any) {
        console.error('Bulk import controller error:', error);
        return res.status(500).json({
            success: false,
            error: error.message || 'Failed to import bill'
        });
    }
};