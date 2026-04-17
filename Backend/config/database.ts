/**
 * Database Configuration
 *
 * This file sets up the database client connection for the backend.
 * Supports both Supabase cloud and local PostgreSQL for desktop mode.
 * Import this file to use the database client anywhere in the app.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from './credentials';

// Create and export the Supabase client
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

console.log(`[Database] Initialized with URL: ${SUPABASE_URL}`);

// Create and export the Supabase client
export { supabase };
