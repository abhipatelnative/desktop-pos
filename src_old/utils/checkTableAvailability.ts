import { supabase } from "@/integrations/supabase/client";
import { NavigateFunction } from "react-router-dom";

export const checkAndRedirectIfNoActiveItems = async (
    orderId: string,
    tableId: string | null,
    tableNumber: string | null,
    navigate: NavigateFunction,
    toast: (props: any) => void
) => {
    if (!orderId) return;

    try {
        console.log('🎯 [REDIRECT-CHECK] Checking for active items in order:', orderId);

        const { data: activeItems } = await supabase
            .from('pos_order_items')
            .select('id, quantity, is_cancelled')
            .eq('order_id', orderId)
            .eq('is_cancelled', false)
            .gt('quantity', 0);

        console.log('🎯 [REDIRECT-CHECK] Active items found:', activeItems?.length || 0);

        if (!activeItems || activeItems.length === 0) {
            console.log('🎯 [REDIRECT-CHECK] No active items in database');

            if (tableId) {
                console.log('🎯 [REDIRECT-CHECK] Updating table status to AVAILABLE:', tableNumber);

                const { error: tableUpdateError } = await supabase
                    .from('restaurant_tables')
                    .update({
                        status: 'AVAILABLE',
                        current_order_id: null,
                        occupied_at: null
                    })
                    .eq('id', tableId);

                if (tableUpdateError) {
                    console.error('🎯 [REDIRECT-CHECK] ❌ Error updating table:', tableUpdateError);
                } else {
                    console.log('🎯 [REDIRECT-CHECK] ✅ Table updated to AVAILABLE');
                }
            }

            console.log('🎯 [REDIRECT-CHECK] Redirecting to tables view...');
            toast({
                title: "Table Available",
                description: "No items remaining. Returning to table selection.",
            });

            setTimeout(() => {
                navigate('/pos/tables/view');
            }, 500);
        } else {
            console.log('🎯 [REDIRECT-CHECK] Active items exist, staying on page');
        }
    } catch (error) {
        console.error('🎯 [REDIRECT-CHECK] ❌ Error checking order items:', error);
    }
};
