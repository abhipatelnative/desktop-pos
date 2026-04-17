create table public.notes_master (
  id uuid not null default gen_random_uuid (),
  restaurant_id uuid not null,
  content text not null,
  is_active boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone null,
  constraint notes_master_pkey primary key (id),
  constraint notes_master_restaurant_id_fkey foreign key (restaurant_id) references restaurants (id)
);
