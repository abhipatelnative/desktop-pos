-- Create celebration_events table
CREATE TABLE IF NOT EXISTS public.celebration_events (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  image_url text,
  category text NOT NULL,
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS
ALTER TABLE public.celebration_events ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Allow public read access to celebration_events" ON public.celebration_events
  FOR SELECT USING (is_active = true);

CREATE POLICY "Allow authenticated users to manage celebration_events" ON public.celebration_events
  FOR ALL USING (auth.role() = 'authenticated');

-- Create updated_at trigger
CREATE TRIGGER handle_celebration_events_updated_at
  BEFORE UPDATE ON public.celebration_events
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Insert sample celebration events
INSERT INTO public.celebration_events (title, description, image_url, category, display_order, is_active) VALUES
('Weddings', 'Create magical moments with our elegant wedding venues and comprehensive planning services', 'https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=1000&auto=format&fit=crop', 'Wedding', 1, true),
('Corporate Events', 'Professional venues and services for conferences, meetings, and corporate celebrations', 'https://images.unsplash.com/photo-1511578314322-379afb476865?q=80&w=1000&auto=format&fit=crop', 'Corporate', 2, true),
('Birthday Parties', 'Memorable birthday celebrations with personalized themes and entertainment', 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?q=80&w=1000&auto=format&fit=crop', 'Birthday', 3, true),
('Anniversary Celebrations', 'Intimate and grand anniversary celebrations in beautiful settings', 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?q=80&w=1000&auto=format&fit=crop', 'Anniversary', 4, true);