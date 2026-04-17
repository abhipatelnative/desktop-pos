import { supabase } from '@/integrations/supabase/client';
import { socketService } from '@/services/socketService';

/**
 * Comprehensive POS logout utility
 * Ensures complete session cleanup and removes all POS-related data
 */
export const performPOSLogout = async (): Promise<void> => {
    try {
        console.log('🚪 Starting POS logout process...');

        // Step 1: Disconnect socket FIRST to prevent any further real-time updates
        console.log('⚡ Disconnecting socket...');
        socketService.disconnect();

        // Step 2: Sign out from Supabase auth
        console.log('🔐 Signing out from Supabase...');
        await supabase.auth.signOut();

        // Step 3: Clear ALL POS-related localStorage items
        console.log('🧹 Clearing localStorage...');
        
        // Get ALL keys that start with 'pos_' (includes cache keys)
        const allKeys = Object.keys(localStorage);
        const posKeys = allKeys.filter(key => key.startsWith('pos_'));
        
        if (posKeys.length === 0) {
            console.log('   ℹ️ No POS keys found to remove');
        } else {
            console.log(`   Found ${posKeys.length} POS keys to remove`);
            posKeys.forEach(key => {
                localStorage.removeItem(key);
                console.log(`   ✓ Removed: ${key}`);
            });
        }

        // Step 4: Clear ALL sessionStorage items (for POS_ADMIN pending sessions)
        console.log('🧹 Clearing sessionStorage...');
        const sessionKeys = [
            'pos_pending_session',
            // Add any other session keys here
        ];

        sessionKeys.forEach(key => {
            sessionStorage.removeItem(key);
            console.log(`   ✓ Removed: ${key}`);
        });

        // Step 5: Clear any cached data (optional - add more as needed)
        console.log('🧹 Clearing cached data...');
        // Clear any IndexedDB or other storage if used
        
        console.log('✅ POS logout complete - all session data cleared');

    } catch (error) {
        console.error('❌ Error during POS logout:', error);
        // Even if there's an error, try to clear localStorage
        try {
            localStorage.clear(); // Nuclear option - clears everything
            sessionStorage.clear();
            console.log('⚠️ Performed emergency storage clear');
        } catch (clearError) {
            console.error('❌ Failed to clear storage:', clearError);
        }
        throw error; // Re-throw so caller can handle
    }
};

/**
 * Get all POS-related localStorage keys
 * Useful for debugging or auditing
 */
export const getPOSStorageKeys = (): string[] => {
    const allKeys = Object.keys(localStorage);
    return allKeys.filter(key => key.startsWith('pos_'));
};

/**
 * Check if user has an active POS session
 */
export const hasPOSSession = (): boolean => {
    const posUser = localStorage.getItem('pos_user');
    const posRestaurant = localStorage.getItem('pos_current_restaurant');
    return !!(posUser && posRestaurant);
};

/**
 * Get current POS session info (for debugging)
 */
export const getPOSSessionInfo = (): {
    user: any | null;
    restaurant: any | null;
    restaurants: any[] | null;
    permissions: string[] | null;
} => {
    try {
        return {
            user: JSON.parse(localStorage.getItem('pos_user') || 'null'),
            restaurant: JSON.parse(localStorage.getItem('pos_current_restaurant') || 'null'),
            restaurants: JSON.parse(localStorage.getItem('pos_restaurants') || 'null'),
            permissions: JSON.parse(localStorage.getItem('pos_user_permissions') || 'null')?.modules || null,
        };
    } catch (error) {
        console.error('Error getting POS session info:', error);
        return {
            user: null,
            restaurant: null,
            restaurants: null,
            permissions: null,
        };
    }
};
