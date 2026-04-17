# Rooms Schema Cache Error Fix

## Problem
Error: "Could not find the 'properties_admin' column of 'rooms' in the schema cache"

## Root Cause
This is a Supabase schema cache issue where the PostgREST API cache becomes outdated after database schema changes.

## Solutions (Try in order)

### 1. Quick Fix - Refresh Browser
- Simply refresh your browser page
- This often clears client-side cache issues

### 2. Database Schema Cache Refresh
Run this in your Supabase SQL Editor:
```sql
NOTIFY pgrst, 'reload schema';
```

### 3. Verify Database Schema
Run the diagnostic script I created: `fix_rooms_query.sql`

### 4. Application-Level Fix
I've updated your `src/pages/master/Rooms.tsx` to handle schema cache errors with automatic retry logic.

### 5. If Problem Persists
1. Check your Supabase project dashboard
2. Verify the `rooms` table has `property_id` column (not `properties_admin`)
3. Ensure foreign key constraint exists: `rooms.property_id -> properties_admin.id`

## Database Schema Verification
Your `rooms` table should have:
- `property_id` (UUID, references properties_admin.id)
- NOT a column named `properties_admin`

The Supabase query syntax is correct:
```typescript
.select(`
  *,
  properties_admin (
    name
  )
`)
```

This creates a join, not a column reference.

## Prevention
- Always run `NOTIFY pgrst, 'reload schema';` after database migrations
- Use Supabase CLI for consistent schema management
- Test queries in SQL editor before using in application