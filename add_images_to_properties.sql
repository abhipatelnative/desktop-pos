-- Add images column to properties table for Content Management multiple image support
-- Run this SQL in your Supabase SQL editor or database client

-- Add images column to properties table
ALTER TABLE public.properties 
ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb;

-- Add comment for new column
COMMENT ON COLUMN properties.images IS 'JSON array of property image URLs for multiple image support';

-- Update existing records to include current image_url in images array
UPDATE public.properties 
SET images = CASE 
    WHEN image_url IS NOT NULL AND image_url != '' THEN jsonb_build_array(image_url)
    ELSE '[]'::jsonb
END
WHERE images IS NULL OR images = '[]'::jsonb;