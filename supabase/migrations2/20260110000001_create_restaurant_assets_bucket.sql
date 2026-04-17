-- =====================================================
-- Migration: Create restaurant assets storage bucket
-- Created: 2026-01-10
-- Description: Storage bucket for restaurant logos and assets
-- =====================================================

-- Note: Storage bucket creation should be done via Supabase Dashboard or supabase CLI
-- This migration only creates the RLS policies

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Authenticated users can upload restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Public can view restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete restaurant assets" ON storage.objects;

-- Create storage policy for authenticated users to upload
CREATE POLICY "Authenticated users can upload restaurant assets"
ON storage.objects FOR INSERT
WITH CHECK (
    bucket_id = 'restaurant-assets' 
    AND auth.uid() IS NOT NULL
);

-- Create storage policy for public read access
CREATE POLICY "Public can view restaurant assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'restaurant-assets');

-- Create storage policy for authenticated users to update
CREATE POLICY "Authenticated users can update restaurant assets"
ON storage.objects FOR UPDATE
USING (
    bucket_id = 'restaurant-assets' 
    AND auth.uid() IS NOT NULL
);

-- Create storage policy for authenticated users to delete
CREATE POLICY "Authenticated users can delete restaurant assets"
ON storage.objects FOR DELETE
USING (
    bucket_id = 'restaurant-assets' 
    AND auth.uid() IS NOT NULL
);