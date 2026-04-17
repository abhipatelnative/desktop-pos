-- Add status column to leads table
ALTER TABLE public.leads 
ADD COLUMN status varchar(50) NOT NULL DEFAULT 'pending';

-- Add constraint for valid status values
ALTER TABLE public.leads 
ADD CONSTRAINT leads_status_check CHECK (
  status IN ('pending', 'converted', 'cancelled')
);

-- Create index for better performance
CREATE INDEX idx_leads_status ON public.leads(status);