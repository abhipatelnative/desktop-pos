-- Simple schema cache fix without permissions issues
SELECT pg_notify('pgrst', 'reload schema');

-- Add a dummy column and remove it to force schema refresh
ALTER TABLE public.rooms ADD COLUMN temp_col TEXT DEFAULT NULL;
ALTER TABLE public.rooms DROP COLUMN temp_col;

-- Force another schema reload
SELECT pg_notify('pgrst', 'reload schema');