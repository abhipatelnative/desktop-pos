DROP TABLE IF EXISTS public.room_billing CASCADE;

create table public.room_billing (
id uuid not null default gen_random_uuid (),
booking_id uuid not null,
total_amount numeric(12, 2) not null default 0.00,
advance_amount numeric(12, 2) not null default 0.00,
paid_amount numeric(12, 2) not null default 0.00,
discount_amount numeric(12, 2) not null default 0.00,
final_amount numeric(12, 2) not null default 0.00,
payment_status character varying(20) not null default 'unpaid'::character varying,
notes text null,
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
tax_percentage numeric(5, 2) not null default 0.00,
tax_amount numeric(12, 2) not null default 0.00,
discount_percentage numeric(5, 2) not null default 0.00,
extra_charge numeric(12, 2) not null default 0.00,
constraint room_billing_pkey primary key (id),
constraint room_billing_booking_id_fkey foreign KEY (booking_id) references room_bookings (id) on delete CASCADE,
constraint billing_amounts_check check (
(
(total_amount >= (0)::numeric)
and (advance_amount >= (0)::numeric)
and (paid_amount >= (0)::numeric)
and (discount_amount >= (0)::numeric)
and (discount_percentage >= (0)::numeric)
and (discount_percentage <= (100)::numeric)
and (tax_percentage >= (0)::numeric)
and (tax_percentage <= (100)::numeric)
and (tax_amount >= (0)::numeric)
and (final_amount >= (0)::numeric)
and (extra_charge >= (0)::numeric)
)
),
constraint billing_payment_status_check check (
(
(payment_status)::text = any (
(
array[
'unpaid'::character varying,
'partial'::character varying,
'paid'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_billing_booking_id on public.room_billing using btree (booking_id) TABLESPACE pg_default;

create index IF not exists idx_billing_payment_status on public.room_billing using btree (payment_status) TABLESPACE pg_default;

create trigger update_room_billing_updated_at BEFORE
update on room_billing for EACH row
execute FUNCTION update_updated_at_column ();