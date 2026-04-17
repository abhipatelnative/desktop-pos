-- Create room_bookings table
CREATE TABLE IF NOT EXISTS public.room_bookings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL,
  customer_id uuid NULL,
  guest_name character varying(255) NOT NULL,
  guest_email character varying(255) NULL,
  guest_phone character varying(20) NULL,
  guest_whatsapp character varying(20) NULL,
  guest_address text NULL,
  check_in_date date NOT NULL,
  check_out_date date NOT NULL,
  check_in_time time without time zone NOT NULL DEFAULT '14:00:00'::time without time zone,
  check_out_time time without time zone NOT NULL DEFAULT '11:00:00'::time without time zone,
  adults integer NOT NULL DEFAULT 1,
  children integer NOT NULL DEFAULT 0,
  rate numeric(10, 2) NOT NULL DEFAULT 0.00,
  advance_amount numeric(10, 2) NOT NULL DEFAULT 0.00,
  discount_percentage numeric(5, 2) NOT NULL DEFAULT 0.00,
  tax_percentage numeric(5, 2) NOT NULL DEFAULT 0.00,
  total_amount numeric(10, 2) NOT NULL DEFAULT 0.00,
  special_requests text NULL,
  status character varying(20) NOT NULL DEFAULT 'confirmed'::character varying,
  property_name character varying(255) NULL,
  room_number character varying(20) NULL,
  room_type character varying(100) NULL,
  is_active boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamp without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by uuid NULL,
  updated_by uuid NULL,
  
  CONSTRAINT room_bookings_pkey PRIMARY KEY (id),
  CONSTRAINT room_bookings_room_id_fkey FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
  CONSTRAINT room_bookings_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  CONSTRAINT room_bookings_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users (id),
  CONSTRAINT room_bookings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users (id),
  
  CONSTRAINT room_bookings_adults_check CHECK (adults >= 1),
  CONSTRAINT room_bookings_children_check CHECK (children >= 0),
  CONSTRAINT room_bookings_rate_check CHECK (rate >= 0),
  CONSTRAINT room_bookings_advance_amount_check CHECK (advance_amount >= 0),
  CONSTRAINT room_bookings_discount_percentage_check CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
  CONSTRAINT room_bookings_tax_percentage_check CHECK (tax_percentage >= 0),
  CONSTRAINT room_bookings_total_amount_check CHECK (total_amount >= 0),
  CONSTRAINT room_bookings_status_check CHECK (
    (status)::text = ANY (
      ARRAY[
        'confirmed'::character varying,
        'pending'::character varying,
        'checked_in'::character varying,
        'checked_out'::character varying,
        'cancelled'::character varying
      ]::text[]
    )
  ),
  CONSTRAINT room_bookings_dates_check CHECK (check_out_date > check_in_date)
) TABLESPACE pg_default;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_room_bookings_room_id ON public.room_bookings USING btree (room_id) TABLESPACE pg_default;
CREATE INDEX IF NOT EXISTS idx_room_bookings_customer_id ON public.room_bookings USING btree (customer_id) TABLESPACE pg_default;
CREATE INDEX IF NOT EXISTS idx_room_bookings_dates ON public.room_bookings USING btree (check_in_date, check_out_date) TABLESPACE pg_default;
CREATE INDEX IF NOT EXISTS idx_room_bookings_status ON public.room_bookings USING btree (status) TABLESPACE pg_default;
CREATE INDEX IF NOT EXISTS idx_room_bookings_created_at ON public.room_bookings USING btree (created_at) TABLESPACE pg_default;

-- Create trigger for updated_at
CREATE TRIGGER update_room_bookings_updated_at 
  BEFORE UPDATE ON room_bookings 
  FOR EACH ROW 
  EXECUTE FUNCTION update_updated_at_column();

-- Enable RLS (Row Level Security)
ALTER TABLE public.room_bookings ENABLE ROW LEVEL SECURITY;

-- Create RLS policies (adjust based on your auth requirements)
CREATE POLICY "Enable read access for authenticated users" ON public.room_bookings
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Enable insert for authenticated users" ON public.room_bookings
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Enable update for authenticated users" ON public.room_bookings
  FOR UPDATE USING (auth.role() = 'authenticated');

CREATE POLICY "Enable delete for authenticated users" ON public.room_bookings
  FOR DELETE USING (auth.role() = 'authenticated');