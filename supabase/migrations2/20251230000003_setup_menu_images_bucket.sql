-- =====================================================
-- Migration: Setup Supabase Storage Bucket for Menu Images
-- Created: 2025-12-30
-- Description: Create and configure storage bucket for menu item and category images
-- =====================================================

-- Create storage bucket if it doesn't exist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'images',
    'images',
    true,
    5242880, -- 5MB in bytes
    ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

-- Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Authenticated users can upload menu images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update menu images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete menu images" ON storage.objects;
DROP POLICY IF EXISTS "Public can view menu images" ON storage.objects;

-- Create storage policy for authenticated users to upload images
CREATE POLICY "Authenticated users can upload menu images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'images' AND
    (storage.foldername(name))[1] IN ('menu-items', 'menu-categories')
);

-- Create storage policy for authenticated users to update their own images
CREATE POLICY "Authenticated users can update menu images"
ON storage.objects FOR UPDATE
TO authenticated
USING (
    bucket_id = 'images' AND
    (storage.foldername(name))[1] IN ('menu-items', 'menu-categories')
);

-- Create storage policy for authenticated users to delete their own images
CREATE POLICY "Authenticated users can delete menu images"
ON storage.objects FOR DELETE
TO authenticated
USING (
    bucket_id = 'images' AND
    (storage.foldername(name))[1] IN ('menu-items', 'menu-categories')
);

-- Create storage policy for public read access
CREATE POLICY "Public can view menu images"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'images');

COMMENT ON POLICY "Authenticated users can upload menu images" ON storage.objects IS 'Allows authenticated users to upload menu item and category images';
COMMENT ON POLICY "Authenticated users can update menu images" ON storage.objects IS 'Allows authenticated users to update menu images';
COMMENT ON POLICY "Authenticated users can delete menu images" ON storage.objects IS 'Allows authenticated users to delete menu images';
COMMENT ON POLICY "Public can view menu images" ON storage.objects IS 'Allows public read access to menu images';

