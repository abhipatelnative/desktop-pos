-- Create leads table
CREATE TABLE IF NOT EXISTS leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  contact VARCHAR(20) NOT NULL,
  whatsapp_number VARCHAR(20),
  address TEXT,
  preferred_method VARCHAR(50) NOT NULL CHECK (preferred_method IN ('call', 'email', 'whatsapp')),
  properties JSONB NOT NULL DEFAULT '[]'::jsonb,
  check_in_date DATE,
  check_out_date DATE,
  check_in_time TIME,
  check_out_time TIME,
  purpose_of_booking TEXT,
  status VARCHAR(50) DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'converted', 'closed')),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create RLS policies
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to insert leads
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'leads' AND policyname = 'Allow authenticated users to insert leads') THEN
    CREATE POLICY "Allow authenticated users to insert leads" ON leads
      FOR INSERT TO authenticated
      WITH CHECK (true);
  END IF;
END $$;

-- Allow authenticated users to view leads
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'leads' AND policyname = 'Allow authenticated users to view leads') THEN
    CREATE POLICY "Allow authenticated users to view leads" ON leads
      FOR SELECT TO authenticated
      USING (true);
  END IF;
END $$;

-- Allow authenticated users to update leads
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'leads' AND policyname = 'Allow authenticated users to update leads') THEN
    CREATE POLICY "Allow authenticated users to update leads" ON leads
      FOR UPDATE TO authenticated
      USING (true);
  END IF;
END $$;

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION update_leads_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_leads_updated_at_trigger
  BEFORE UPDATE ON leads
  FOR EACH ROW
  EXECUTE FUNCTION update_leads_updated_at();