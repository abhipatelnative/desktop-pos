/**
 * Supabase Client Configuration
 * 
 * Import credentials from centralized credentials.ts file.
 * Change credentials in credentials.ts to update across the entire application.
 */
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import {
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY
} from './credentials';

// ==============================================
// REGULAR SUPABASE CLIENT (for normal operations)
// ==============================================
// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
        storage: localStorage,
        persistSession: true,
        autoRefreshToken: true,
    }
});

// ==============================================
// ADMIN SUPABASE CLIENT (for auth admin operations)
// ==============================================
// Import the admin client like this:
// import { supabaseAdmin } from "@/integrations/supabase/client";
// 
// WARNING: This client has full access to your database.
// Only use for admin operations like creating/deleting users.

export const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);