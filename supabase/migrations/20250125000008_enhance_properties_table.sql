-- Add new fields to properties table
ALTER TABLE public.properties 
ADD COLUMN IF NOT EXISTS property_type text DEFAULT 'hotel',
ADD COLUMN IF NOT EXISTS capacity text,
ADD COLUMN IF NOT EXISTS size text,
ADD COLUMN IF NOT EXISTS features text[],
ADD COLUMN IF NOT EXISTS original_price numeric(10, 2),
ADD COLUMN IF NOT EXISTS discount_percentage integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS available boolean DEFAULT true;

-- Insert sample properties with all details
INSERT INTO public.properties (
  name, description, image_url, location, price_per_night, rating, amenities, 
  property_type, capacity, size, features, original_price, discount_percentage, 
  is_featured, is_active, available
) VALUES 
(
  'Standard Room',
  'Cozy comfort with essential amenities, perfect for solo travelers or couples',
  'https://images.unsplash.com/photo-1562790351-d273a961e0e9?q=80&w=1600&auto=format&fit=crop',
  'Main Building',
  2999,
  4.8,
  ARRAY['WiFi', 'AC', 'Smart TV', 'Minibar', 'Room Service', 'Daily Housekeeping'],
  'hotel',
  '2 Adults',
  '280 sq ft',
  ARRAY['Queen Bed', 'City View', 'Work Desk', 'Tea/Coffee Maker'],
  3499,
  14,
  false,
  true,
  true
),
(
  'Deluxe Room',
  'Spacious elegance with premium amenities and modern comforts',
  'https://images.unsplash.com/photo-1554995207-c18c203602cb?q=80&w=1600&auto=format&fit=crop',
  'Premium Wing',
  4499,
  4.9,
  ARRAY['High-speed WiFi', 'Tea/Coffee', 'King Bed', 'Rain Shower', 'Work Desk', 'Mini Fridge'],
  'hotel',
  '2 Adults',
  '350 sq ft',
  ARRAY['King Size Bed', 'Rain Shower', 'Premium Linen', 'Balcony'],
  5299,
  15,
  true,
  true,
  true
),
(
  'Luxury Suite',
  'Ultimate comfort with separate living area and personalized service',
  'https://images.unsplash.com/photo-1635151227785-429f420c6b9d?w=1080&q=80',
  'Executive Floor',
  6999,
  4.9,
  ARRAY['Butler Service', 'Lounge Access', 'Luxury Linen', 'Soaking Tub', 'Premium Minibar', 'Concierge'],
  'hotel',
  '2 Adults + 1 Child',
  '520 sq ft',
  ARRAY['Separate Living Area', 'Soaking Tub', 'Butler Service', 'Premium Amenities'],
  8499,
  18,
  true,
  true,
  true
),
(
  'Grand Wedding Hall',
  'Elegant banquet hall perfect for weddings and large celebrations',
  'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?q=80&w=1760&auto=format&fit=crop',
  'Event Complex',
  85000,
  4.8,
  ARRAY['Mandap Setup', 'Audio System', 'Stage', 'Catering', 'Decoration', 'Valet Parking'],
  'event',
  '300-500 Guests',
  '4500 sq ft',
  ARRAY['Professional Stage', 'Bridal Suite', 'Kitchen Access', 'Photography Area'],
  100000,
  15,
  true,
  true,
  true
);