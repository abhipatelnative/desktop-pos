import { supabase } from '@/integrations/supabase/client';

export const customerLogout = async () => {
    try {
        // Get customer session from localStorage
        const customerSession = localStorage.getItem('customer_session');

        if (customerSession) {
            const customer = JSON.parse(customerSession);

            // Update customer islogin status to false
            const { error } = await supabase
                .from('customers')
                .update({ islogin: false })
                .eq('id', customer.id);

            if (error) {
                console.error('Error updating customer logout status:', error);
            }
        }

        // Clear customer session and cart from localStorage
        localStorage.removeItem('customer_session');
        localStorage.removeItem('cart_items');

        return { success: true };
    } catch (error) {
        console.error('Customer logout error:', error);
        return { success: false, error };
    }
};

export const getCustomerSession = () => {
    const customerSession = localStorage.getItem('customer_session');
    return customerSession ? JSON.parse(customerSession) : null;
};

export const isCustomerLoggedIn = () => {
    return !!localStorage.getItem('customer_session');
};
