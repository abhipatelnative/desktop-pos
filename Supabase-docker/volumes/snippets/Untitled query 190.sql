-- ══════════════════════════════════════════════════════════════
-- Supabase Database Backup (Part 1: Schema/Migration)
-- Database: postgres
-- Generated: 2026-04-15T17:33:46.309Z
-- PostgreSQL: PostgreSQL 17.6 on aarch64-unknown-linux-gnu
-- ══════════════════════════════════════════════════════════════

BEGIN;


-- ══════════════════════════════════════════════════════════
-- EXTENSIONS
-- ══════════════════════════════════════════════════════════
CREATE EXTENSION IF NOT EXISTS "pg_graphql";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "supabase_vault";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ══════════════════════════════════════════════════════════
-- CUSTOM TYPES & ENUMS
-- ══════════════════════════════════════════════════════════
DO $$ BEGIN
  CREATE TYPE "public"."food_type_enum" AS ENUM ('VEG', 'NON_VEG', 'VEGAN', 'EGG');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "public"."log_level" AS ENUM ('DEBUG', 'INFO', 'WARN', 'ERROR');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "public"."log_source" AS ENUM ('BACKEND', 'FRONTEND', 'SYSTEM', 'DATABASE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ══════════════════════════════════════════════════════════
-- SEQUENCES
-- ══════════════════════════════════════════════════════════
CREATE SEQUENCE IF NOT EXISTS "public"."app_audit_logs_id_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."app_logs_id_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."global_invoice_number_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."kot_number_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."obs_activities_id_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."obs_api_calls_id_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."obs_errors_id_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."property_billing_invoice_number_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."property_invoice_number_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."room_billing_invoice_number_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

CREATE SEQUENCE IF NOT EXISTS "public"."room_invoice_number_seq"
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807;

SELECT setval('"public"."app_audit_logs_id_seq"', 1, true);
SELECT setval('"public"."app_logs_id_seq"', 14, true);
SELECT setval('"public"."global_invoice_number_seq"', 2, true);
SELECT setval('"public"."kot_number_seq"', 1, true);
SELECT setval('"public"."obs_activities_id_seq"', 1, true);
SELECT setval('"public"."obs_api_calls_id_seq"', 1, true);
SELECT setval('"public"."obs_errors_id_seq"', 1, true);
SELECT setval('"public"."property_billing_invoice_number_seq"', 116, true);
SELECT setval('"public"."property_invoice_number_seq"', 12, true);
SELECT setval('"public"."room_billing_invoice_number_seq"', 92, true);
SELECT setval('"public"."room_invoice_number_seq"', 6, true);

-- ══════════════════════════════════════════════════════════
-- TABLES
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS "public"."property_billing" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" UUID NOT NULL,
  "total_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "advance_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "paid_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "discount_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "final_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "payment_status" VARCHAR(20) DEFAULT 'unpaid'::character varying NOT NULL,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "tax_percentage" NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  "tax_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  "extra_charge" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "transaction_id" UUID,
  "invoice_number" VARCHAR(50) NOT NULL,
  "company_name" VARCHAR(255),
  "gst_no" VARCHAR(20),
  "master_property_id" UUID,
  "company_gst_number" VARCHAR(20),
  "bank_name" VARCHAR(255),
  "bank_account_holder_name" VARCHAR(255),
  "bank_account_number" VARCHAR(50),
  "bank_ifsc_code" VARCHAR(11),
  "bank_branch" VARCHAR(255),
  PRIMARY KEY ("id"),
  CONSTRAINT "property_billing_invoice_number_unique" UNIQUE ("invoice_number"),
  CONSTRAINT "billing_amounts_check" CHECK (((total_amount >= (0)::numeric) AND (advance_amount >= (0)::numeric) AND (paid_amount >= (0)::numeric) AND (discount_amount >= (0)::numeric) AND (discount_percentage >= (0)::numeric) AND (discount_percentage <= (100)::numeric) AND (tax_percentage >= (0)::numeric) AND (tax_percentage <= (100)::numeric) AND (tax_amount >= (0)::numeric) AND (final_amount >= (0)::numeric) AND (extra_charge >= (0)::numeric))),
  CONSTRAINT "billing_payment_status_check" CHECK (((payment_status)::text = ANY (ARRAY[('unpaid'::character varying)::text, ('partial'::character varying)::text, ('paid'::character varying)::text, ('refunded'::character varying)::text])))
);
CREATE TABLE IF NOT EXISTS "public"."property_bookings" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "lead_id" UUID,
  "customer_name" VARCHAR(255) NOT NULL,
  "customer_email" VARCHAR(255),
  "customer_contact" VARCHAR(20),
  "customer_whatsapp" VARCHAR(20),
  "customer_address" TEXT,
  "property_name" VARCHAR(255) NOT NULL,
  "check_in_date" DATE NOT NULL,
  "check_out_date" DATE,
  "check_in_time" TIME,
  "check_out_time" TIME,
  "rate" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "property_json" JSONB,
  "status" VARCHAR(50) DEFAULT 'booked'::character varying NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "customer_id" UUID,
  "company_name" VARCHAR(255),
  "gst_no" VARCHAR(20),
  "property_id" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "property_bookings_status_check" CHECK (((status)::text = ANY ((ARRAY['booked'::character varying, 'checked_in'::character varying, 'checked_out'::character varying, 'cancelled'::character varying])::text[])))
);
CREATE TABLE IF NOT EXISTS "public"."room_billing" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" UUID NOT NULL,
  "total_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "advance_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "paid_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "discount_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "final_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "payment_status" VARCHAR(20) DEFAULT 'unpaid'::character varying NOT NULL,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "tax_percentage" NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  "tax_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  "extra_charge" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "transaction_id" UUID,
  "extra_charges" JSONB DEFAULT '[]'::jsonb,
  "invoice_number" VARCHAR(50) NOT NULL,
  "company_name" VARCHAR(255),
  "gst_no" VARCHAR(20),
  "master_property_id" UUID,
  "company_gst_number" VARCHAR(20),
  "bank_name" VARCHAR(255),
  "bank_account_holder_name" VARCHAR(255),
  "bank_account_number" VARCHAR(50),
  "bank_ifsc_code" VARCHAR(11),
  "bank_branch" VARCHAR(255),
  PRIMARY KEY ("id"),
  CONSTRAINT "billing_amounts_check" CHECK (((total_amount >= (0)::numeric) AND (advance_amount >= (0)::numeric) AND (paid_amount >= (0)::numeric) AND (discount_amount >= (0)::numeric) AND (discount_percentage >= (0)::numeric) AND (discount_percentage <= (100)::numeric) AND (tax_percentage >= (0)::numeric) AND (tax_percentage <= (100)::numeric) AND (tax_amount >= (0)::numeric) AND (final_amount >= (0)::numeric) AND (extra_charge >= (0)::numeric))),
  CONSTRAINT "billing_payment_status_check" CHECK (((payment_status)::text = ANY (ARRAY[('unpaid'::character varying)::text, ('partial'::character varying)::text, ('paid'::character varying)::text, ('refunded'::character varying)::text])))
);
CREATE TABLE IF NOT EXISTS "public"."properties_admin" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "description" TEXT,
  "type" VARCHAR(50) NOT NULL,
  "category" VARCHAR(50) NOT NULL,
  "star_rating" INTEGER,
  "email" VARCHAR(255),
  "phone" VARCHAR(20),
  "alternate_phone" VARCHAR(20),
  "address_line1" TEXT NOT NULL,
  "address_line2" TEXT,
  "landmark" VARCHAR(255),
  "city" VARCHAR(100) NOT NULL,
  "state" VARCHAR(100) NOT NULL,
  "country" VARCHAR(100) DEFAULT 'India'::character varying NOT NULL,
  "pincode" VARCHAR(20) NOT NULL,
  "currency" VARCHAR(3) DEFAULT 'INR'::character varying NOT NULL,
  "fiscal_year_start" DATE DEFAULT '2024-04-01'::date,
  "check_in_time" TIME DEFAULT '14:00:00'::time without time zone NOT NULL,
  "check_out_time" TIME DEFAULT '12:00:00'::time without time zone NOT NULL,
  "late_check_out_until" TIME DEFAULT '14:00:00'::time without time zone,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "is_deleted" BOOLEAN DEFAULT false NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "created_by" UUID,
  "updated_by" UUID,
  "images" JSONB DEFAULT '[]'::jsonb,
  "original_price" NUMERIC(10,2),
  "discount" NUMERIC(5,2) DEFAULT 0.00,
  "final_price" NUMERIC(10,2),
  "external_property_code" VARCHAR(255),
  "master_property_id" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "properties_admin_code_key" UNIQUE ("code"),
  CONSTRAINT "properties_admin_category_check" CHECK (((category)::text = ANY ((ARRAY['BUDGET'::character varying, 'STANDARD'::character varying, 'DELUXE'::character varying, 'LUXURY'::character varying, 'SUPER_LUXURY'::character varying])::text[]))),
  CONSTRAINT "properties_admin_discount_check" CHECK (((discount >= (0)::numeric) AND (discount <= (100)::numeric))),
  CONSTRAINT "properties_admin_star_rating_check" CHECK (((star_rating >= 1) AND (star_rating <= 7))),
  CONSTRAINT "properties_admin_type_check" CHECK (((type)::text = ANY ((ARRAY['HOTEL'::character varying, 'RESORT'::character varying, 'VILLA'::character varying, 'APARTMENT'::character varying, 'HOSTEL'::character varying, 'BED_AND_BREAKFAST'::character varying, 'RESTAURANT'::character varying])::text[])))
);

CREATE TABLE IF NOT EXISTS "public"."room_bookings" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "room_id" UUID NOT NULL,
  "customer_id" UUID,
  "guest_name" VARCHAR(255) NOT NULL,
  "guest_email" VARCHAR(255),
  "guest_phone" VARCHAR(20),
  "guest_whatsapp" VARCHAR(20),
  "guest_address" TEXT,
  "check_in_date" DATE NOT NULL,
  "check_out_date" DATE NOT NULL,
  "check_in_time" TIME DEFAULT '14:00:00'::time without time zone NOT NULL,
  "check_out_time" TIME DEFAULT '11:00:00'::time without time zone NOT NULL,
  "adults" INTEGER DEFAULT 1 NOT NULL,
  "children" INTEGER DEFAULT 0 NOT NULL,
  "rate" NUMERIC(10,2) DEFAULT 0.00 NOT NULL,
  "advance_amount" NUMERIC(10,2) DEFAULT 0.00 NOT NULL,
  "special_requests" TEXT,
  "status" VARCHAR(20) DEFAULT 'confirmed'::character varying NOT NULL,
  "property_name" VARCHAR(255),
  "room_number" VARCHAR(20),
  "room_type" VARCHAR(100),
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "is_deleted" BOOLEAN DEFAULT false NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "created_by" UUID,
  "updated_by" UUID,
  "adult_guests" JSONB DEFAULT '[]'::jsonb,
  "child_guests" JSONB DEFAULT '[]'::jsonb,
  "booking_id" UUID,
  "room_type_id" UUID,
  "external_booking_id" VARCHAR(255),
  "booking_source" VARCHAR(50) DEFAULT 'direct'::character varying,
  "marketplace_commission" NUMERIC(10,2) DEFAULT 0,
  "marketplace_fee" NUMERIC(10,2) DEFAULT 0,
  "external_meta" JSONB DEFAULT '{}'::jsonb,
  "company_name" VARCHAR(255),
  "gst_no" VARCHAR(20),
  "discount_amount" NUMERIC(10,2) DEFAULT 0,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0,
  "tax_percentage" NUMERIC(10,2) DEFAULT 0,
  "total_amount" NUMERIC(10,2) DEFAULT 0,
  PRIMARY KEY ("id"),
  CONSTRAINT "room_bookings_adults_check" CHECK ((adults >= 1)),
  CONSTRAINT "room_bookings_advance_amount_check" CHECK ((advance_amount >= (0)::numeric)),
  CONSTRAINT "room_bookings_booking_source_check" CHECK (((booking_source)::text = ANY ((ARRAY['direct'::character varying, 'makemytrip'::character varying, 'booking_com'::character varying, 'goibibo'::character varying, 'other'::character varying])::text[]))),
  CONSTRAINT "room_bookings_children_check" CHECK ((children >= 0)),
  CONSTRAINT "room_bookings_dates_check" CHECK ((check_out_date > check_in_date)),
  CONSTRAINT "room_bookings_discount_amount_pos_check" CHECK ((discount_amount >= (0)::numeric)),
  CONSTRAINT "room_bookings_discount_percentage_pos_check" CHECK (((discount_percentage >= (0)::numeric) AND (discount_percentage <= (100)::numeric))),
  CONSTRAINT "room_bookings_rate_check" CHECK ((rate >= (0)::numeric)),
  CONSTRAINT "room_bookings_status_check" CHECK (((status)::text = ANY (ARRAY[('confirmed'::character varying)::text, ('pending'::character varying)::text, ('checked_in'::character varying)::text, ('checked_out'::character varying)::text, ('cancelled'::character varying)::text]))),
  CONSTRAINT "room_bookings_tax_percentage_pos_check" CHECK ((tax_percentage >= (0)::numeric)),
  CONSTRAINT "room_bookings_total_amount_pos_check" CHECK ((total_amount >= (0)::numeric))
);
-- Table: "public"."restaurants"
CREATE TABLE IF NOT EXISTS "public"."restaurants" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "property_id" UUID,
  "name" VARCHAR(255) NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "type" VARCHAR(50),
  "description" TEXT,
  "phone" VARCHAR(20),
  "email" VARCHAR(255),
  "address" TEXT,
  "city" VARCHAR(100),
  "state" VARCHAR(100),
  "pincode" VARCHAR(20),
  "gstin" VARCHAR(50),
  "fssai_number" VARCHAR(50),
  "currency" VARCHAR(3) DEFAULT 'INR'::character varying,
  "print_kot_on_save" BOOLEAN DEFAULT true,
  "print_bill_on_settle" BOOLEAN DEFAULT true,
  "kot_print_copies" INTEGER DEFAULT 1,
  "bill_print_copies" INTEGER DEFAULT 1,
  "invoice_prefix" VARCHAR(10) DEFAULT 'INV'::character varying,
  "kot_prefix" VARCHAR(10) DEFAULT 'KOT'::character varying,
  "order_prefix" VARCHAR(10) DEFAULT 'ORD'::character varying,
  "opens_at" TIME DEFAULT '09:00:00'::time without time zone,
  "closes_at" TIME DEFAULT '23:00:00'::time without time zone,
  "logo_url" TEXT,
  "banner_url" TEXT,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "is_setup_complete" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID,
  "updated_by" UUID,
  "is_gst_enabled" BOOLEAN DEFAULT true,
  "payment_methods_enabled" JSONB DEFAULT '{"upi": true, "card": true, "cash": true, "credit": false, "wallet": false, "food_coupon": false, "bank_transfer": false}'::jsonb,
  "rounding_enabled" BOOLEAN DEFAULT false,
  "rounding_method" VARCHAR(20) DEFAULT 'NONE'::character varying,
  "rounding_to" NUMERIC(5,2) DEFAULT 0.50,
  "discount_enabled" BOOLEAN DEFAULT true,
  "max_discount_percentage" NUMERIC(5,2) DEFAULT 50.00,
  "max_discount_amount" NUMERIC(10,2) DEFAULT 1000.00,
  "require_discount_approval" BOOLEAN DEFAULT false,
  "discount_approval_threshold" NUMERIC(5,2) DEFAULT 20.00,
  "auto_confirm_orders" BOOLEAN DEFAULT false,
  "require_table_selection" BOOLEAN DEFAULT true,
  "allow_order_modification" BOOLEAN DEFAULT true,
  "allow_order_cancellation" BOOLEAN DEFAULT true,
  "cancellation_time_limit_minutes" INTEGER DEFAULT 5,
  "minimum_order_amount" NUMERIC(10,2) DEFAULT 0.00,
  "order_timeout_minutes" INTEGER DEFAULT 30,
  "table_management_enabled" BOOLEAN DEFAULT true,
  "allow_table_sharing" BOOLEAN DEFAULT false,
  "max_guests_per_table" INTEGER DEFAULT 10,
  "receipt_footer_text" TEXT,
  "receipt_terms_conditions" TEXT,
  "receipt_show_qr_code" BOOLEAN DEFAULT false,
  "receipt_show_customer_details" BOOLEAN DEFAULT true,
  "receipt_show_payment_method" BOOLEAN DEFAULT true,
  "receipt_show_tax_breakdown" BOOLEAN DEFAULT true,
  "receipt_show_item_wise_tax" BOOLEAN DEFAULT false,
  "delivery_enabled" BOOLEAN DEFAULT false,
  "delivery_charge" NUMERIC(10,2) DEFAULT 0.00,
  "free_delivery_above_amount" NUMERIC(10,2) DEFAULT 0.00,
  "packaging_charge" NUMERIC(10,2) DEFAULT 0.00,
  "packaging_charge_per_item" BOOLEAN DEFAULT false,
  "tip_enabled" BOOLEAN DEFAULT true,
  "tip_suggestions" JSONB DEFAULT '[5, 10, 15, 20]'::jsonb,
  "tip_percentage_default" NUMERIC(5,2) DEFAULT 10.00,
  "tip_custom_amount_allowed" BOOLEAN DEFAULT true,
  "loyalty_program_enabled" BOOLEAN DEFAULT false,
  "loyalty_points_per_rupee" NUMERIC(5,2) DEFAULT 1.00,
  "loyalty_redeem_enabled" BOOLEAN DEFAULT false,
  "loyalty_points_per_rupee_redeem" NUMERIC(5,2) DEFAULT 1.00,
  "kitchen_display_enabled" BOOLEAN DEFAULT true,
  "kitchen_auto_refresh_seconds" INTEGER DEFAULT 30,
  "kitchen_show_preparation_time" BOOLEAN DEFAULT true,
  "kitchen_show_customer_name" BOOLEAN DEFAULT true,
  "tax_groups" JSONB DEFAULT '[]'::jsonb,
  "notify_on_new_order" BOOLEAN DEFAULT true,
  "notify_on_payment_received" BOOLEAN DEFAULT true,
  "notify_on_order_cancelled" BOOLEAN DEFAULT true,
  "default_language" VARCHAR(10) DEFAULT 'en'::character varying,
  "date_format" VARCHAR(20) DEFAULT 'DD/MM/YYYY'::character varying,
  "time_format" VARCHAR(10) DEFAULT '24H'::character varying,
  "require_pin_for_void" BOOLEAN DEFAULT true,
  "require_pin_for_discount" BOOLEAN DEFAULT false,
  "require_pin_for_refund" BOOLEAN DEFAULT true,
  "session_timeout_minutes" INTEGER DEFAULT 30,
  "pos_integration_enabled" BOOLEAN DEFAULT false,
  "online_ordering_enabled" BOOLEAN DEFAULT false,
  "delivery_partner_integration" JSONB DEFAULT '{}'::jsonb,
  "dine_in_enabled" BOOLEAN DEFAULT true,
  "takeaway_enabled" BOOLEAN DEFAULT true,
  "taxes" JSONB DEFAULT '[]'::jsonb,
  "hsn_number" VARCHAR(20) DEFAULT '996331'::character varying,
  "coupon_discount_enabled" BOOLEAN DEFAULT true,
  "coupon_discount_otp_required" BOOLEAN DEFAULT false,
  "custom_discount_enabled" BOOLEAN DEFAULT true,
  "custom_discount_otp_required" BOOLEAN DEFAULT false,
  "sync_code" VARCHAR(20),
  "server_ip" VARCHAR(45),
  "is_ip_check_enabled" BOOLEAN DEFAULT false,
  "smtp_host" TEXT,
  "smtp_port" INTEGER DEFAULT 587,
  "smtp_username" TEXT,
  "smtp_password" TEXT,
  "smtp_from_email" TEXT,
  "smtp_from_name" TEXT,
  "smtp_encryption" TEXT DEFAULT 'TLS'::text,
  "bill_token_secret" TEXT,
  "whatsapp_phone_number_id" TEXT,
  "whatsapp_access_token" TEXT,
  "whatsapp_api_version" TEXT DEFAULT 'v18.0'::text,
  PRIMARY KEY ("id"),
  CONSTRAINT "restaurants_code_unique" UNIQUE ("code"),
  CONSTRAINT "restaurants_sync_code_key" UNIQUE ("sync_code"),
  CONSTRAINT "restaurants_rounding_method_check" CHECK (((rounding_method)::text = ANY ((ARRAY['NONE'::character varying, 'ROUND_UP'::character varying, 'ROUND_DOWN'::character varying, 'ROUND_NEAREST'::character varying])::text[]))),
  CONSTRAINT "restaurants_time_format_check" CHECK (((time_format)::text = ANY ((ARRAY['12H'::character varying, '24H'::character varying])::text[]))),
  CONSTRAINT "restaurants_type_check" CHECK (((type)::text = ANY ((ARRAY['FINE_DINING'::character varying, 'QUICK_SERVICE'::character varying, 'CASUAL_DINING'::character varying, 'CAFE'::character varying, 'BAR'::character varying, 'CLOUD_KITCHEN'::character varying])::text[])))
);
CREATE TABLE IF NOT EXISTS "public"."customers" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255),
  "contact" VARCHAR(20),
  "whatsapp" VARCHAR(20),
  "address" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "id_proof_type" VARCHAR(50),
  "id_proof_image_url" TEXT,
  "password_hash" VARCHAR(255) DEFAULT 'temp_password'::character varying NOT NULL,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "islogin" BOOLEAN DEFAULT false NOT NULL,
  "guest_details" JSONB DEFAULT '[]'::jsonb,
  "gst_no" VARCHAR,
  "company_name" VARCHAR(255),
  PRIMARY KEY ("id")
);
-- Table: "public"."pos_orders"
CREATE TABLE IF NOT EXISTS "public"."pos_orders" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "order_number" VARCHAR(50) NOT NULL,
  "token_number" INTEGER,
  "order_type" VARCHAR(30),
  "order_source" VARCHAR(30) DEFAULT 'POS'::character varying,
  "table_id" UUID,
  "room_number" VARCHAR(20),
  "customer_id" UUID,
  "customer_name" VARCHAR(200),
  "customer_phone" VARCHAR(20),
  "customer_email" VARCHAR(255),
  "delivery_address" TEXT,
  "delivery_instructions" TEXT,
  "covers" INTEGER DEFAULT 1,
  "status" VARCHAR(30) DEFAULT 'PENDING'::character varying,
  "order_time" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "confirmed_at" TIMESTAMPTZ,
  "estimated_ready_time" TIMESTAMPTZ,
  "actual_ready_time" TIMESTAMPTZ,
  "served_time" TIMESTAMPTZ,
  "completed_at" TIMESTAMPTZ,
  "subtotal" NUMERIC(12,2) DEFAULT 0.00,
  "discount_amount" NUMERIC(12,2) DEFAULT 0.00,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "discount_reason" VARCHAR(200),
  "discount_code" VARCHAR(50),
  "tax_amount" NUMERIC(12,2) DEFAULT 0.00,
  "cgst_amount" NUMERIC(12,2) DEFAULT 0.00,
  "sgst_amount" NUMERIC(12,2) DEFAULT 0.00,
  "service_charge" NUMERIC(12,2) DEFAULT 0.00,
  "service_charge_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "round_off" NUMERIC(10,2) DEFAULT 0.00,
  "total_amount" NUMERIC(12,2) DEFAULT 0.00,
  "kot_printed" BOOLEAN DEFAULT false,
  "kot_print_count" INTEGER DEFAULT 0,
  "last_kot_time" TIMESTAMPTZ,
  "created_by" UUID,
  "confirmed_by" UUID,
  "served_by" UUID,
  "captain_id" UUID,
  "cancelled_reason" VARCHAR(200),
  "cancelled_by" UUID,
  "cancelled_at" TIMESTAMPTZ,
  "notes" TEXT,
  "is_priority" BOOLEAN DEFAULT false,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "tax_breakdown" JSONB DEFAULT '[]'::jsonb,
  "is_split_bill" BOOLEAN DEFAULT false,
  "split_config" JSONB,
  "customer_gst" VARCHAR(50),
  "is_gst_bill" BOOLEAN DEFAULT false,
  "customer_address" TEXT,
  "birthday" DATE,
  "anniversary" DATE,
  "locality" TEXT,
  "number_of_person" INTEGER DEFAULT 1,
  "imported_part_payment" BOOLEAN DEFAULT false,
  "edit_history" JSONB DEFAULT '[]'::jsonb,
  "bill_token" UUID,
  "created_offline" BOOLEAN DEFAULT false,
  "offline_created_at" TIMESTAMPTZ,
  PRIMARY KEY ("id"),
  CONSTRAINT "pos_orders_order_source_check" CHECK (((order_source)::text = ANY ((ARRAY['POS'::character varying, 'WEBSITE'::character varying, 'ZOMATO'::character varying, 'SWIGGY'::character varying, 'OTHER'::character varying])::text[]))),
  CONSTRAINT "pos_orders_order_type_check" CHECK (((order_type)::text = ANY ((ARRAY['DINE_IN'::character varying, 'TAKEAWAY'::character varying, 'DELIVERY'::character varying, 'ROOM_SERVICE'::character varying, 'ONLINE'::character varying])::text[]))),
  CONSTRAINT "pos_orders_status_check" CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'CONFIRMED'::character varying, 'PREPARING'::character varying, 'READY'::character varying, 'SERVED'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying, 'VOID'::character varying, 'BILLING'::character varying, 'PAID'::character varying])::text[])))
);
-- Table: "public"."accommodation_types"
CREATE TABLE IF NOT EXISTS "public"."accommodation_types" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "icon" TEXT NOT NULL,
  "features" TEXT[] DEFAULT '{}'::text[],
  "price" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'template1'::character varying,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."accommodation_types" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."amenities"
CREATE TABLE IF NOT EXISTS "public"."amenities" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'template1'::character varying,
  "description" TEXT,
  PRIMARY KEY ("id")
);


-- Table: "public"."amenities_admin"
CREATE TABLE IF NOT EXISTS "public"."amenities_admin" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "category" VARCHAR(50) NOT NULL,
  "sub_category" VARCHAR(100),
  "description" TEXT,
  "is_chargeable" BOOLEAN DEFAULT false NOT NULL,
  "charge_amount" NUMERIC(10,2) DEFAULT 0,
  "charge_type" VARCHAR(20),
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "is_deleted" BOOLEAN DEFAULT false NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "amenities_admin_category_check" CHECK (((category)::text = ANY ((ARRAY['ROOM'::character varying, 'BATHROOM'::character varying, 'TECHNOLOGY'::character varying, 'FACILITY'::character varying, 'SERVICE'::character varying])::text[]))),
  CONSTRAINT "amenities_admin_charge_type_check" CHECK (((charge_type)::text = ANY ((ARRAY['PER_NIGHT'::character varying, 'ONE_TIME'::character varying, 'PER_PERSON'::character varying])::text[])))
);


-- Table: "public"."app_audit_logs"
CREATE TABLE IF NOT EXISTS "public"."app_audit_logs" (
  "id" BIGINT DEFAULT nextval('app_audit_logs_id_seq'::regclass) NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "user_id" UUID,
  "restaurant_id" UUID,
  "action_type" VARCHAR(80) NOT NULL,
  "category" VARCHAR(40) NOT NULL,
  "message" TEXT NOT NULL,
  "before_data" JSONB,
  "after_data" JSONB,
  "ip_address" VARCHAR(45),
  "metadata" JSONB,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."app_audit_logs" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."app_logs"
CREATE TABLE IF NOT EXISTS "public"."app_logs" (
  "id" BIGINT DEFAULT nextval('app_logs_id_seq'::regclass) NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "log_level" VARCHAR(10) DEFAULT 'INFO'::character varying NOT NULL,
  "source" VARCHAR(20) DEFAULT 'BACKEND'::character varying NOT NULL,
  "user_id" UUID,
  "restaurant_id" UUID,
  "action_type" VARCHAR(80) NOT NULL,
  "category" VARCHAR(40),
  "message" TEXT NOT NULL,
  "stack_trace" TEXT,
  "request_data" JSONB,
  "response_data" JSONB,
  "ip_address" VARCHAR(45),
  "user_agent" TEXT,
  "http_method" VARCHAR(10),
  "http_path" TEXT,
  "http_status" SMALLINT,
  "duration_ms" INTEGER,
  "metadata" JSONB,
  PRIMARY KEY ("id"),
  CONSTRAINT "app_logs_log_level_check" CHECK (((log_level)::text = ANY ((ARRAY['ERROR'::character varying, 'WARNING'::character varying, 'INFO'::character varying])::text[]))),
  CONSTRAINT "app_logs_source_check" CHECK (((source)::text = ANY ((ARRAY['BACKEND'::character varying, 'FRONTEND'::character varying])::text[])))
);

ALTER TABLE "public"."app_logs" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."bill_send_logs"
CREATE TABLE IF NOT EXISTS "public"."bill_send_logs" (
  "id" UUID DEFAULT uuid_generate_v4() NOT NULL,
  "order_id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "channel" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "status" TEXT DEFAULT 'pending'::text NOT NULL,
  "error_message" TEXT,
  "sent_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "bill_send_logs_channel_check" CHECK ((channel = ANY (ARRAY['email'::text, 'whatsapp_api'::text, 'whatsapp_web'::text]))),
  CONSTRAINT "bill_send_logs_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text])))
);

ALTER TABLE "public"."bill_send_logs"
  ADD CONSTRAINT "bill_send_logs_order_id_fkey"
  FOREIGN KEY ("order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."bill_send_logs"
  ADD CONSTRAINT "bill_send_logs_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."bill_send_logs" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."blog_posts"
CREATE TABLE IF NOT EXISTS "public"."blog_posts" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "template_id" VARCHAR(50) DEFAULT 't1'::character varying NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "slug" VARCHAR(255) NOT NULL,
  "excerpt" TEXT,
  "content" TEXT,
  "featured_image" TEXT,
  "author" VARCHAR(255),
  "published_date" DATE DEFAULT CURRENT_DATE,
  "is_published" BOOLEAN DEFAULT false,
  "display_order" INTEGER DEFAULT 0,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id"),
  CONSTRAINT "blog_posts_slug_key" UNIQUE ("slug")
);

CREATE TABLE IF NOT EXISTS "public"."room_types" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "description" TEXT,
  "base_occupancy" INTEGER NOT NULL,
  "max_occupancy" INTEGER NOT NULL,
  "extra_bed_capacity" INTEGER DEFAULT 0,
  "extra_bed_charge" NUMERIC(10,2) DEFAULT 0,
  "bed_type" VARCHAR(100),
  "bed_count" INTEGER DEFAULT 1,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "is_deleted" BOOLEAN DEFAULT false NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "created_by" UUID,
  "updated_by" UUID,
  "image_url" TEXT,
  "price" NUMERIC(10,2) DEFAULT 0,
  "property_id" UUID,
  "room_type_master_id" UUID,
  "external_room_type_code" VARCHAR(255),
  PRIMARY KEY ("id"),
  CONSTRAINT "room_types_base_occupancy_check" CHECK ((base_occupancy > 0)),
  CONSTRAINT "room_types_check" CHECK ((max_occupancy >= base_occupancy)),
  CONSTRAINT "room_types_extra_bed_capacity_check" CHECK ((extra_bed_capacity >= 0)),
  CONSTRAINT "room_types_price_check" CHECK ((price >= (0)::numeric))
);
-- Table: "public"."booking_payments"
CREATE TABLE IF NOT EXISTS "public"."booking_payments" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "room_booking_id" UUID,
  "property_booking_id" UUID,
  "room_billing_id" UUID,
  "property_billing_id" UUID,
  "amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "payment_date" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "payment_type" VARCHAR(50) NOT NULL,
  "payment_method" VARCHAR(50),
  "transaction_reference" VARCHAR(255),
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "created_by" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "booking_id_presence_check" CHECK (((room_booking_id IS NOT NULL) OR (property_booking_id IS NOT NULL))),
  CONSTRAINT "booking_payments_amount_check" CHECK ((amount <> (0)::numeric)),
  CONSTRAINT "booking_payments_type_check" CHECK (((payment_type)::text = ANY ((ARRAY['advance'::character varying, 'final'::character varying, 'partial'::character varying, 'refund'::character varying])::text[])))
);

ALTER TABLE "public"."booking_payments"
  ADD CONSTRAINT "booking_payments_property_billing_id_fkey"
  FOREIGN KEY ("property_billing_id")
  REFERENCES "public"."property_billing" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."booking_payments"
  ADD CONSTRAINT "booking_payments_property_booking_id_fkey"
  FOREIGN KEY ("property_booking_id")
  REFERENCES "public"."property_bookings" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."booking_payments"
  ADD CONSTRAINT "booking_payments_room_billing_id_fkey"
  FOREIGN KEY ("room_billing_id")
  REFERENCES "public"."room_billing" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."booking_payments"
  ADD CONSTRAINT "booking_payments_room_booking_id_fkey"
  FOREIGN KEY ("room_booking_id")
  REFERENCES "public"."room_bookings" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."booking_payments" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."cancel_reasons"
CREATE TABLE IF NOT EXISTS "public"."cancel_reasons" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "reason_text" VARCHAR(200) NOT NULL,
  "reason_type" VARCHAR(50) DEFAULT 'GENERAL'::character varying,
  "is_active" BOOLEAN DEFAULT true,
  "display_order" INTEGER DEFAULT 0,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "cancel_reasons_reason_type_check" CHECK (((reason_type)::text = ANY ((ARRAY['GENERAL'::character varying, 'CUSTOMER'::character varying, 'KITCHEN'::character varying, 'SYSTEM'::character varying])::text[])))
);

ALTER TABLE "public"."cancel_reasons"
  ADD CONSTRAINT "cancel_reasons_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."cancel_reasons" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."carousel_images"
CREATE TABLE IF NOT EXISTS "public"."carousel_images" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "image_url" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0 NOT NULL,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."carousel_images" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."celebration_events"
CREATE TABLE IF NOT EXISTS "public"."celebration_events" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "image_url" TEXT,
  "category" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'template1'::character varying,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."celebration_events" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."company_configuration"
CREATE TABLE IF NOT EXISTS "public"."company_configuration" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "setting_category" VARCHAR(50) NOT NULL,
  "setting_key" VARCHAR(100) NOT NULL,
  "setting_value" TEXT,
  "setting_type" VARCHAR(20) DEFAULT 'text'::character varying,
  "is_encrypted" BOOLEAN DEFAULT false,
  "is_active" BOOLEAN DEFAULT true,
  "display_order" INTEGER DEFAULT 0,
  "description" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "created_by" UUID,
  "updated_by" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "company_configuration_setting_category_setting_key_key" UNIQUE ("setting_category", "setting_key")
);


-- Table: "public"."company_settings"
CREATE TABLE IF NOT EXISTS "public"."company_settings" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "setting_key" VARCHAR NOT NULL,
  "setting_value" TEXT,
  "setting_type" VARCHAR DEFAULT 'text'::character varying,
  "category" VARCHAR,
  "description" TEXT,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "created_by" UUID,
  "updated_by" UUID,
  "email_otp_expiry_minutes" INTEGER DEFAULT 10 NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "company_settings_setting_key_key" UNIQUE ("setting_key")
);

ALTER TABLE "public"."company_settings" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."contact_messages"
CREATE TABLE IF NOT EXISTS "public"."contact_messages" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "full_name" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(20) NOT NULL,
  "email" VARCHAR(255),
  "inquiry_type" VARCHAR(100) DEFAULT 'General Inquiry'::character varying NOT NULL,
  "preferred_date" DATE,
  "message" TEXT NOT NULL,
  "status" VARCHAR(50) DEFAULT 'new'::character varying,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "is_deleted" BOOLEAN DEFAULT false,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."contact_messages" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."customer_cart"
CREATE TABLE IF NOT EXISTS "public"."customer_cart" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "customer_id" UUID NOT NULL,
  "property_id" UUID,
  "property_name" VARCHAR(255) NOT NULL,
  "property_price" NUMERIC(10,2) NOT NULL,
  "quantity" INTEGER DEFAULT 1,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "check_in_date" DATE,
  "check_out_date" DATE,
  "check_in_time" TIME,
  "check_out_time" TIME,
  "nights" INTEGER,
  "guests" INTEGER,
  "special_requests" TEXT,
  "item_type" VARCHAR(20) DEFAULT 'property'::character varying,
  "room_id" UUID,
  "room_number" VARCHAR(20),
  "room_type" VARCHAR(100),
  "adults" INTEGER DEFAULT 1,
  "children" INTEGER DEFAULT 0,
  "room_type_id" UUID,
  "room_type_name" VARCHAR(100),
  "rooms_needed" INTEGER DEFAULT 1,
  PRIMARY KEY ("id"),
  CONSTRAINT "customer_cart_item_type_check" CHECK (((item_type)::text = ANY ((ARRAY['property'::character varying, 'room'::character varying])::text[])))
);

ALTER TABLE "public"."customer_cart"
  ADD CONSTRAINT "customer_cart_customer_id_fkey"
  FOREIGN KEY ("customer_id")
  REFERENCES "public"."customers" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."customer_cart"
  ADD CONSTRAINT "customer_cart_room_type_id_fkey"
  FOREIGN KEY ("room_type_id")
  REFERENCES "public"."room_types" ("id");
ALTER TABLE "public"."customer_cart"
  ADD CONSTRAINT "fk_customer_cart_property"
  FOREIGN KEY ("property_id")
  REFERENCES "public"."properties_admin" ("id")
  ON DELETE SET NULL;

-- Table: "public"."customers"


ALTER TABLE "public"."customers" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."daily_room_rates"
CREATE TABLE IF NOT EXISTS "public"."daily_room_rates" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "property_id" UUID NOT NULL,
  "room_type_id" UUID NOT NULL,
  "rate_date" DATE NOT NULL,
  "base_price" NUMERIC(10,2) DEFAULT 0 NOT NULL,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "created_by" UUID,
  "updated_by" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "daily_room_rates_unique" UNIQUE ("property_id", "room_type_id", "rate_date"),
  CONSTRAINT "daily_room_rates_base_price_check" CHECK ((base_price >= (0)::numeric))
);

ALTER TABLE "public"."daily_room_rates"
  ADD CONSTRAINT "daily_room_rates_property_id_fkey"
  FOREIGN KEY ("property_id")
  REFERENCES "public"."properties_admin" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."daily_room_rates"
  ADD CONSTRAINT "daily_room_rates_room_type_id_fkey"
  FOREIGN KEY ("room_type_id")
  REFERENCES "public"."room_types" ("id")
  ON DELETE CASCADE;
CREATE TABLE IF NOT EXISTS "public"."printers" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "printer_type" VARCHAR(30),
  "connection_type" VARCHAR(30),
  "ip_address" VARCHAR(45),
  "port" INTEGER DEFAULT 9100,
  "mac_address" VARCHAR(17),
  "usb_device_path" VARCHAR(255),
  "paper_width" INTEGER DEFAULT 80,
  "dpi" INTEGER DEFAULT 203,
  "print_logo" BOOLEAN DEFAULT true,
  "print_header" BOOLEAN DEFAULT true,
  "print_footer" BOOLEAN DEFAULT true,
  "header_text" TEXT,
  "footer_text" TEXT,
  "font_size" VARCHAR(10) DEFAULT 'NORMAL'::character varying,
  "bold_item_names" BOOLEAN DEFAULT true,
  "is_kot_printer" BOOLEAN DEFAULT false,
  "is_bill_printer" BOOLEAN DEFAULT false,
  "is_report_printer" BOOLEAN DEFAULT false,
  "is_online" BOOLEAN DEFAULT true,
  "is_default" BOOLEAN DEFAULT false,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "last_checked_at" TIMESTAMPTZ,
  "last_print_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "printers_connection_type_check" CHECK (((connection_type)::text = ANY ((ARRAY['USB'::character varying, 'NETWORK'::character varying, 'BLUETOOTH'::character varying, 'WIFI'::character varying])::text[])))
);
-- Table: "public"."department_printers"
CREATE TABLE IF NOT EXISTS "public"."department_printers" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "department_id" UUID NOT NULL,
  "printer_id" UUID NOT NULL,
  "is_primary" BOOLEAN DEFAULT false,
  "print_order" INTEGER DEFAULT 1,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "department_printers_unique" UNIQUE ("department_id", "printer_id")
);
CREATE TABLE IF NOT EXISTS "public"."kitchen_departments" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "kitchen_id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "code" VARCHAR(20) NOT NULL,
  "description" TEXT,
  "display_order" INTEGER DEFAULT 0,
  "color" VARCHAR(7) DEFAULT '#3B82F6'::character varying,
  "auto_print_kot" BOOLEAN DEFAULT true,
  "default_prep_time_minutes" INTEGER DEFAULT 15,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "kitchen_departments_code_unique" UNIQUE ("kitchen_id", "code")
);

ALTER TABLE "public"."department_printers"
  ADD CONSTRAINT "department_printers_department_id_fkey"
  FOREIGN KEY ("department_id")
  REFERENCES "public"."kitchen_departments" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."department_printers"
  ADD CONSTRAINT "department_printers_printer_id_fkey"
  FOREIGN KEY ("printer_id")
  REFERENCES "public"."printers" ("id")
  ON DELETE CASCADE;

-- Table: "public"."dining_experiences"
CREATE TABLE IF NOT EXISTS "public"."dining_experiences" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "icon" TEXT NOT NULL,
  "items" TEXT[] DEFAULT '{}'::text[],
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'template1'::character varying,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."dining_experiences" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."discount_otp_requests"
CREATE TABLE IF NOT EXISTS "public"."discount_otp_requests" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "order_id" UUID,
  "otp_code" VARCHAR(6) NOT NULL,
  "discount_type" VARCHAR(20) NOT NULL,
  "requested_by_user_id" UUID,
  "requested_by_name" VARCHAR(255),
  "reason" TEXT NOT NULL,
  "coupon_code" VARCHAR(50),
  "discount_amount" NUMERIC(12,2),
  "discount_percentage" NUMERIC(5,2),
  "status" VARCHAR(20) DEFAULT 'PENDING'::character varying,
  "verified_at" TIMESTAMPTZ,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "discount_otp_requests_discount_type_check" CHECK (((discount_type)::text = ANY ((ARRAY['COUPON'::character varying, 'CUSTOM'::character varying])::text[]))),
  CONSTRAINT "discount_otp_requests_status_check" CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'VERIFIED'::character varying, 'EXPIRED'::character varying, 'REJECTED'::character varying])::text[])))
);
CREATE TABLE IF NOT EXISTS "public"."users" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "auth_user_id" UUID,
  "email" VARCHAR NOT NULL,
  "first_name" VARCHAR,
  "last_name" VARCHAR,
  "role_id" UUID NOT NULL,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "created_by" UUID,
  "updated_by" UUID,
  "phone" VARCHAR(20),
  PRIMARY KEY ("id"),
  CONSTRAINT "users_email_key" UNIQUE ("email")
);
ALTER TABLE "public"."discount_otp_requests"
  ADD CONSTRAINT "discount_otp_requests_order_id_fkey"
  FOREIGN KEY ("order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."discount_otp_requests"
  ADD CONSTRAINT "discount_otp_requests_requested_by_user_id_fkey"
  FOREIGN KEY ("requested_by_user_id")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."discount_otp_requests"
  ADD CONSTRAINT "discount_otp_requests_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."discount_otp_requests" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."document_sequences"
CREATE TABLE IF NOT EXISTS "public"."document_sequences" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "type" VARCHAR(50) NOT NULL,
  "prefix" VARCHAR(20) DEFAULT ''::character varying,
  "current_value" BIGINT DEFAULT 0,
  "padding" INTEGER DEFAULT 4,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "document_sequences_unique" UNIQUE ("restaurant_id", "type")
);

ALTER TABLE "public"."document_sequences"
  ADD CONSTRAINT "document_sequences_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."document_sequences" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."event_packages"
CREATE TABLE IF NOT EXISTS "public"."event_packages" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "capacity" TEXT,
  "features" TEXT[] DEFAULT '{}'::text[],
  "price" TEXT,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."event_packages" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."event_venue_packages"
CREATE TABLE IF NOT EXISTS "public"."event_venue_packages" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "icon" TEXT NOT NULL,
  "price" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" TEXT DEFAULT 'template1'::text NOT NULL,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."event_venue_packages" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."events_showcase"
CREATE TABLE IF NOT EXISTS "public"."events_showcase" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "image_url" TEXT NOT NULL,
  "category" VARCHAR(100) NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'template1'::character varying,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."events_showcase" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."faqs"
CREATE TABLE IF NOT EXISTS "public"."faqs" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."faqs" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."feature_flags"
CREATE TABLE IF NOT EXISTS "public"."feature_flags" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "flag_key" VARCHAR(100) NOT NULL,
  "flag_name" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "is_enabled" BOOLEAN DEFAULT false,
  "category" VARCHAR(50) DEFAULT 'general'::character varying,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "template" VARCHAR(20) DEFAULT 'template1'::character varying NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "feature_flags_flag_key_key" UNIQUE ("flag_key")
);

ALTER TABLE "public"."feature_flags" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."features"
CREATE TABLE IF NOT EXISTS "public"."features" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "icon" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0 NOT NULL,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."features" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."gallery_images"
CREATE TABLE IF NOT EXISTS "public"."gallery_images" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "image_url" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" TEXT DEFAULT 'template1'::text NOT NULL,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."gallery_images" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."hero_sections"
CREATE TABLE IF NOT EXISTS "public"."hero_sections" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "template_id" VARCHAR(50) DEFAULT 't1'::character varying NOT NULL,
  "page_name" VARCHAR(100) NOT NULL,
  "title" TEXT,
  "subtitle" TEXT,
  "description" TEXT,
  "background_image" TEXT,
  "cta_text" VARCHAR(100),
  "cta_link" VARCHAR(255),
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id")
);


-- Table: "public"."inventory_item_recipes"
CREATE TABLE IF NOT EXISTS "public"."inventory_item_recipes" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "menu_item_id" UUID NOT NULL,
  "raw_material_id" UUID NOT NULL,
  "quantity_per_serving" NUMERIC(15,4) DEFAULT 1 NOT NULL,
  "notes" TEXT,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "inventory_item_recipes_unique" UNIQUE ("menu_item_id", "raw_material_id")
);
CREATE TABLE IF NOT EXISTS "public"."menu_items" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "category_id" UUID NOT NULL,
  "department_id" UUID,
  "name" VARCHAR(200) NOT NULL,
  "short_name" VARCHAR(50),
  "code" VARCHAR(20),
  "description" TEXT,
  "image_url" TEXT,
  "base_price" NUMERIC(10,2) NOT NULL,
  "cost_price" NUMERIC(10,2),
  "hsn_code" VARCHAR(20),
  "is_bestseller" BOOLEAN DEFAULT false,
  "is_new" BOOLEAN DEFAULT false,
  "is_recommended" BOOLEAN DEFAULT false,
  "is_available" BOOLEAN DEFAULT true,
  "preparation_time_minutes" INTEGER DEFAULT 15,
  "allergens" JSONB DEFAULT '[]'::jsonb,
  "calories" INTEGER,
  "tags" TEXT[],
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "food_type" "food_type_enum" DEFAULT 'VEG'::food_type_enum,
  "is_open_item" BOOLEAN DEFAULT false,
  PRIMARY KEY ("id"),
  CONSTRAINT "menu_items_code_unique" UNIQUE ("restaurant_id", "code")
);
CREATE TABLE IF NOT EXISTS "public"."inventory_raw_materials" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "unit_id" UUID NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "code" VARCHAR(50),
  "description" TEXT,
  "min_stock" NUMERIC(15,4) DEFAULT 0,
  "reorder_level" NUMERIC(15,4) DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "opening_stock" NUMERIC(15,4) DEFAULT 0,
  "opening_stock_date" DATE,
  "current_stock" NUMERIC(15,4) DEFAULT 0,
  "last_stock_updated_at" TIMESTAMPTZ,
  PRIMARY KEY ("id"),
  CONSTRAINT "inventory_raw_materials_code_unique" UNIQUE ("restaurant_id", "code")
);
ALTER TABLE "public"."inventory_item_recipes"
  ADD CONSTRAINT "inventory_item_recipes_menu_item_id_fkey"
  FOREIGN KEY ("menu_item_id")
  REFERENCES "public"."menu_items" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_item_recipes"
  ADD CONSTRAINT "inventory_item_recipes_raw_material_id_fkey"
  FOREIGN KEY ("raw_material_id")
  REFERENCES "public"."inventory_raw_materials" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_item_recipes"
  ADD CONSTRAINT "inventory_item_recipes_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_item_recipes" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."inventory_purchase_items"
CREATE TABLE IF NOT EXISTS "public"."inventory_purchase_items" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "purchase_id" UUID NOT NULL,
  "raw_material_id" UUID NOT NULL,
  "quantity" NUMERIC(15,4) NOT NULL,
  "rate" NUMERIC(15,4) NOT NULL,
  "amount" NUMERIC(15,2) NOT NULL,
  "batch_number" VARCHAR(100),
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "cgst_pct" NUMERIC(5,2),
  "sgst_pct" NUMERIC(5,2),
  "igst_pct" NUMERIC(5,2),
  PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "public"."inventory_purchases" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "purchase_number" VARCHAR(50),
  "purchase_date" DATE NOT NULL,
  "total_amount" NUMERIC(15,2) DEFAULT 0,
  "status" VARCHAR(50) DEFAULT 'COMPLETED'::character varying,
  "notes" TEXT,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "bill_url" TEXT,
  "discount_type" VARCHAR(20),
  "discount_value" NUMERIC(15,2),
  "discount_before_tax" BOOLEAN DEFAULT true,
  "other_charges_amount" NUMERIC(15,2) DEFAULT 0,
  "other_charges_cgst_pct" NUMERIC(5,2),
  "other_charges_sgst_pct" NUMERIC(5,2),
  "other_charges_igst_pct" NUMERIC(5,2),
  "tcs_pct" NUMERIC(5,2),
  "tds_pct" NUMERIC(5,2),
  PRIMARY KEY ("id"),
  CONSTRAINT "inventory_purchases_status_check" CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'PENDING'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying])::text[])))
);

ALTER TABLE "public"."inventory_purchase_items"
  ADD CONSTRAINT "inventory_purchase_items_purchase_id_fkey"
  FOREIGN KEY ("purchase_id")
  REFERENCES "public"."inventory_purchases" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_purchase_items"
  ADD CONSTRAINT "inventory_purchase_items_raw_material_id_fkey"
  FOREIGN KEY ("raw_material_id")
  REFERENCES "public"."inventory_raw_materials" ("id")
  ON DELETE RESTRICT;
ALTER TABLE "public"."inventory_purchase_items" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."inventory_purchases"
CREATE TABLE IF NOT EXISTS "public"."inventory_suppliers" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "code" VARCHAR(50),
  "contact_person" VARCHAR(100),
  "phone" VARCHAR(20),
  "email" VARCHAR(255),
  "address" TEXT,
  "city" VARCHAR(100),
  "state" VARCHAR(100),
  "pincode" VARCHAR(20),
  "gstin" VARCHAR(50),
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."inventory_purchases"
  ADD CONSTRAINT "inventory_purchases_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_purchases"
  ADD CONSTRAINT "inventory_purchases_supplier_id_fkey"
  FOREIGN KEY ("supplier_id")
  REFERENCES "public"."inventory_suppliers" ("id")
  ON DELETE RESTRICT;
ALTER TABLE "public"."inventory_purchases" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."inventory_raw_materials"
CREATE TABLE IF NOT EXISTS "public"."inventory_units" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "name" VARCHAR(50) NOT NULL,
  "code" VARCHAR(20),
  "description" TEXT,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "inventory_units_code_unique" UNIQUE ("restaurant_id", "code")
);

ALTER TABLE "public"."inventory_raw_materials"
  ADD CONSTRAINT "inventory_raw_materials_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_raw_materials"
  ADD CONSTRAINT "inventory_raw_materials_unit_id_fkey"
  FOREIGN KEY ("unit_id")
  REFERENCES "public"."inventory_units" ("id")
  ON DELETE RESTRICT;
ALTER TABLE "public"."inventory_raw_materials" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."inventory_stock"
CREATE TABLE IF NOT EXISTS "public"."inventory_stock" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "raw_material_id" UUID NOT NULL,
  "quantity" NUMERIC(15,4) NOT NULL,
  "source" VARCHAR(50) NOT NULL,
  "purchase_item_id" UUID,
  "batch_number" VARCHAR(100),
  "notes" TEXT,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "inventory_stock_source_check" CHECK (((source)::text = ANY ((ARRAY['PURCHASE'::character varying, 'ADJUSTMENT'::character varying, 'MANUAL'::character varying, 'CONSUMPTION'::character varying])::text[])))
);

ALTER TABLE "public"."inventory_stock"
  ADD CONSTRAINT "inventory_stock_purchase_item_id_fkey"
  FOREIGN KEY ("purchase_item_id")
  REFERENCES "public"."inventory_purchase_items" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."inventory_stock"
  ADD CONSTRAINT "inventory_stock_raw_material_id_fkey"
  FOREIGN KEY ("raw_material_id")
  REFERENCES "public"."inventory_raw_materials" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_stock"
  ADD CONSTRAINT "inventory_stock_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_stock" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."inventory_stock_assignments"
CREATE TABLE IF NOT EXISTS "public"."inventory_stock_assignments" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "raw_material_id" UUID NOT NULL,
  "menu_item_id" UUID,
  "quantity" NUMERIC(15,4) NOT NULL,
  "assignment_type" VARCHAR(50) DEFAULT 'RECIPE'::character varying,
  "order_id" UUID,
  "notes" TEXT,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "assigned_to_name" TEXT,
  "department_id" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "inventory_stock_assignments_assignment_type_check" CHECK (((assignment_type)::text = ANY ((ARRAY['RECIPE'::character varying, 'MANUAL'::character varying])::text[])))
);

ALTER TABLE "public"."inventory_stock_assignments"
  ADD CONSTRAINT "inventory_stock_assignments_department_id_fkey"
  FOREIGN KEY ("department_id")
  REFERENCES "public"."kitchen_departments" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."inventory_stock_assignments"
  ADD CONSTRAINT "inventory_stock_assignments_menu_item_id_fkey"
  FOREIGN KEY ("menu_item_id")
  REFERENCES "public"."menu_items" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."inventory_stock_assignments"
  ADD CONSTRAINT "inventory_stock_assignments_order_id_fkey"
  FOREIGN KEY ("order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."inventory_stock_assignments"
  ADD CONSTRAINT "inventory_stock_assignments_raw_material_id_fkey"
  FOREIGN KEY ("raw_material_id")
  REFERENCES "public"."inventory_raw_materials" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_stock_assignments"
  ADD CONSTRAINT "inventory_stock_assignments_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_stock_assignments" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."inventory_suppliers"


ALTER TABLE "public"."inventory_suppliers"
  ADD CONSTRAINT "inventory_suppliers_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_suppliers" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."inventory_units"


ALTER TABLE "public"."inventory_units"
  ADD CONSTRAINT "inventory_units_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."inventory_units" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."ip_verification_otps"
CREATE TABLE IF NOT EXISTS "public"."ip_verification_otps" (
  "id" UUID DEFAULT uuid_generate_v4() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "otp_code" VARCHAR(10) NOT NULL,
  "new_ip" VARCHAR(45) NOT NULL,
  "requested_by" UUID,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "is_verified" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."ip_verification_otps"
  ADD CONSTRAINT "ip_verification_otps_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;

-- Table: "public"."item_addon_mapping"
CREATE TABLE IF NOT EXISTS "public"."item_addon_mapping" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "item_id" UUID NOT NULL,
  "addon_id" UUID NOT NULL,
  "is_default" BOOLEAN DEFAULT false,
  "is_required" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "item_addon_mapping_unique" UNIQUE ("item_id", "addon_id")
);
CREATE TABLE IF NOT EXISTS "public"."item_addons" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "description" TEXT,
  "price" NUMERIC(10,2) DEFAULT 0.00 NOT NULL,
  "applicable_categories" UUID[],
  "applicable_items" UUID[],
  "addon_type" VARCHAR(50),
  "max_quantity" INTEGER DEFAULT 5,
  "is_available" BOOLEAN DEFAULT true,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "item_addons_addon_type_check" CHECK (((addon_type)::text = ANY ((ARRAY['TOPPING'::character varying, 'SIDE'::character varying, 'EXTRA'::character varying, 'UPGRADE'::character varying, 'OTHER'::character varying])::text[])))
);
ALTER TABLE "public"."item_addon_mapping"
  ADD CONSTRAINT "item_addon_mapping_addon_id_fkey"
  FOREIGN KEY ("addon_id")
  REFERENCES "public"."item_addons" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."item_addon_mapping"
  ADD CONSTRAINT "item_addon_mapping_item_id_fkey"
  FOREIGN KEY ("item_id")
  REFERENCES "public"."menu_items" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."item_addon_mapping" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."item_addons"


ALTER TABLE "public"."item_addons"
  ADD CONSTRAINT "item_addons_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."item_addons" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."item_variants"
CREATE TABLE IF NOT EXISTS "public"."item_variants" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "item_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "variant_type" VARCHAR(50),
  "price" NUMERIC(10,2) NOT NULL,
  "cost_price" NUMERIC(10,2),
  "display_order" INTEGER DEFAULT 0,
  "is_default" BOOLEAN DEFAULT false,
  "is_available" BOOLEAN DEFAULT true,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "item_variants_variant_type_check" CHECK (((variant_type)::text = ANY ((ARRAY['SIZE'::character varying, 'PORTION'::character varying, 'STYLE'::character varying, 'QUANTITY'::character varying, 'OTHER'::character varying])::text[])))
);

ALTER TABLE "public"."item_variants"
  ADD CONSTRAINT "item_variants_item_id_fkey"
  FOREIGN KEY ("item_id")
  REFERENCES "public"."menu_items" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."item_variants" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."kitchen_departments"

ALTER TABLE "public"."kitchen_departments"
  ADD CONSTRAINT "kitchen_departments_kitchen_id_fkey"
  FOREIGN KEY ("kitchen_id")
  REFERENCES "public"."kitchens" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."kitchen_departments"
  ADD CONSTRAINT "kitchen_departments_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."kitchen_departments" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."kitchens"


ALTER TABLE "public"."kitchens"
  ADD CONSTRAINT "kitchens_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."kitchens" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."kot_tickets"
CREATE TABLE IF NOT EXISTS "public"."kot_tickets" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "department_id" UUID,
  "kot_number" VARCHAR(30),
  "token_number" INTEGER,
  "table_number" VARCHAR(20),
  "section_name" VARCHAR(100),
  "order_type" VARCHAR(30),
  "customer_name" VARCHAR(200),
  "covers" INTEGER DEFAULT 1,
  "items" JSONB NOT NULL,
  "total_items" INTEGER DEFAULT 0,
  "status" VARCHAR(30) DEFAULT 'PENDING'::character varying,
  "printed_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "acknowledged_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ,
  "ready_at" TIMESTAMPTZ,
  "served_at" TIMESTAMPTZ,
  "expected_ready_at" TIMESTAMPTZ,
  "created_by" UUID,
  "acknowledged_by" UUID,
  "prepared_by" UUID,
  "printer_id" UUID,
  "is_reprint" BOOLEAN DEFAULT false,
  "reprint_count" INTEGER DEFAULT 0,
  "last_reprint_at" TIMESTAMPTZ,
  "notes" TEXT,
  "priority" VARCHAR(20) DEFAULT 'NORMAL'::character varying,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "ticket_type" VARCHAR(20) DEFAULT 'NEW'::character varying,
  "cancel_reason" VARCHAR(200),
  "cancel_notes" TEXT,
  "cancelled_by" UUID,
  "original_kot_id" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "kot_tickets_priority_check" CHECK (((priority)::text = ANY ((ARRAY['LOW'::character varying, 'NORMAL'::character varying, 'HIGH'::character varying, 'URGENT'::character varying])::text[]))),
  CONSTRAINT "kot_tickets_status_check" CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'PRINTED'::character varying, 'ACKNOWLEDGED'::character varying, 'PREPARING'::character varying, 'READY'::character varying, 'SERVED'::character varying, 'CANCELLED'::character varying])::text[]))),
  CONSTRAINT "kot_tickets_ticket_type_check" CHECK (((ticket_type)::text = ANY ((ARRAY['NEW'::character varying, 'CANCEL'::character varying, 'REPEAT'::character varying, 'MODIFY'::character varying, 'MOVE'::character varying])::text[])))
);

ALTER TABLE "public"."kot_tickets"
  ADD CONSTRAINT "kot_tickets_acknowledged_by_fkey"
  FOREIGN KEY ("acknowledged_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."kot_tickets"
  ADD CONSTRAINT "kot_tickets_cancelled_by_fkey"
  FOREIGN KEY ("cancelled_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."kot_tickets"
  ADD CONSTRAINT "kot_tickets_created_by_fkey"
  FOREIGN KEY ("created_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."kot_tickets"
  ADD CONSTRAINT "kot_tickets_department_id_fkey"
  FOREIGN KEY ("department_id")
  REFERENCES "public"."kitchen_departments" ("id");
ALTER TABLE "public"."kot_tickets"
  ADD CONSTRAINT "kot_tickets_order_id_fkey"
  FOREIGN KEY ("order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."kot_tickets"
  ADD CONSTRAINT "kot_tickets_original_kot_id_fkey"
  FOREIGN KEY ("original_kot_id")
  REFERENCES "public"."kot_tickets" ("id");
ALTER TABLE "public"."kot_tickets"
  ADD CONSTRAINT "kot_tickets_prepared_by_fkey"
  FOREIGN KEY ("prepared_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."kot_tickets"
  ADD CONSTRAINT "kot_tickets_printer_id_fkey"
  FOREIGN KEY ("printer_id")
  REFERENCES "public"."printers" ("id");
ALTER TABLE "public"."kot_tickets"
  ADD CONSTRAINT "kot_tickets_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."kot_tickets" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."leads"
CREATE TABLE IF NOT EXISTS "public"."leads" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "contact" VARCHAR(20) NOT NULL,
  "whatsapp_number" VARCHAR(20),
  "address" TEXT,
  "preferred_method" VARCHAR(50) NOT NULL,
  "properties" JSONB DEFAULT '[]'::jsonb NOT NULL,
  "check_in_date" DATE,
  "check_out_date" DATE,
  "check_in_time" TIME,
  "check_out_time" TIME,
  "purpose_of_booking" TEXT,
  "status" VARCHAR(50) DEFAULT 'new'::character varying,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id"),
  CONSTRAINT "leads_preferred_method_check" CHECK (((preferred_method)::text = ANY ((ARRAY['call'::character varying, 'email'::character varying, 'whatsapp'::character varying])::text[]))),
  CONSTRAINT "leads_status_check" CHECK (((status)::text = ANY ((ARRAY['new'::character varying, 'contacted'::character varying, 'converted'::character varying, 'closed'::character varying])::text[])))
);


-- Table: "public"."marketplace_bookings"
CREATE TABLE IF NOT EXISTS "public"."marketplace_bookings" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "external_booking_id" VARCHAR(255) NOT NULL,
  "room_booking_id" UUID,
  "marketplace_name" VARCHAR(50) DEFAULT 'makemytrip'::character varying NOT NULL,
  "marketplace_booking_data" JSONB DEFAULT '{}'::jsonb NOT NULL,
  "synced_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "marketplace_bookings_external_booking_id_key" UNIQUE ("external_booking_id")
);

ALTER TABLE "public"."marketplace_bookings"
  ADD CONSTRAINT "marketplace_bookings_room_booking_id_fkey"
  FOREIGN KEY ("room_booking_id")
  REFERENCES "public"."room_bookings" ("id")
  ON DELETE SET NULL;

-- Table: "public"."marketplace_config"
CREATE TABLE IF NOT EXISTS "public"."marketplace_config" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "marketplace_name" VARCHAR(50) NOT NULL,
  "api_key" VARCHAR(255),
  "api_secret" VARCHAR(255),
  "partner_id" VARCHAR(255),
  "webhook_secret" VARCHAR(255),
  "base_url" TEXT,
  "is_active" BOOLEAN DEFAULT true,
  "config_data" JSONB DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "marketplace_config_marketplace_name_key" UNIQUE ("marketplace_name")
);


-- Table: "public"."marketplace_sync_log"
CREATE TABLE IF NOT EXISTS "public"."marketplace_sync_log" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "sync_type" VARCHAR(50) NOT NULL,
  "room_type_id" UUID,
  "property_id" UUID,
  "status" VARCHAR(50) DEFAULT 'pending'::character varying NOT NULL,
  "request_payload" JSONB,
  "response_payload" JSONB,
  "error_message" TEXT,
  "retry_count" INTEGER DEFAULT 0,
  "synced_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "completed_at" TIMESTAMP,
  "marketplace_name" VARCHAR(50) DEFAULT 'makemytrip'::character varying,
  PRIMARY KEY ("id"),
  CONSTRAINT "marketplace_sync_log_status_check" CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'success'::character varying, 'failed'::character varying, 'retrying'::character varying])::text[])))
);

ALTER TABLE "public"."marketplace_sync_log"
  ADD CONSTRAINT "marketplace_sync_log_property_id_fkey"
  FOREIGN KEY ("property_id")
  REFERENCES "public"."properties_admin" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."marketplace_sync_log"
  ADD CONSTRAINT "marketplace_sync_log_room_type_id_fkey"
  FOREIGN KEY ("room_type_id")
  REFERENCES "public"."room_types" ("id")
  ON DELETE SET NULL;

-- Table: "public"."master_properties"
CREATE TABLE IF NOT EXISTS "public"."master_properties" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "description" TEXT,
  "email" VARCHAR(255),
  "phone" VARCHAR(20),
  "address_line1" TEXT,
  "city" VARCHAR(100),
  "state" VARCHAR(100),
  "country" VARCHAR(100) DEFAULT 'India'::character varying,
  "pincode" VARCHAR(20),
  "gst_number" VARCHAR(15),
  "gst_rules" JSONB DEFAULT '[]'::jsonb,
  "razorpay_key_id" VARCHAR(100),
  "razorpay_key_secret" VARCHAR(100),
  "razorpay_webhook_secret" VARCHAR(100),
  "is_razorpay_live" BOOLEAN DEFAULT false NOT NULL,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "is_deleted" BOOLEAN DEFAULT false NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "created_by" UUID,
  "updated_by" UUID,
  "to_display_on_website" BOOLEAN DEFAULT true NOT NULL,
  "is_online_booking_available" BOOLEAN DEFAULT false NOT NULL,
  "is_gst_inclusive" BOOLEAN DEFAULT false NOT NULL,
  "invoice_prefix" VARCHAR(10) DEFAULT 'INV'::character varying NOT NULL,
  "invoice_counter" INTEGER DEFAULT 0 NOT NULL,
  "invoice_start_from" INTEGER,
  "invoice_num_digits" INTEGER DEFAULT 4 NOT NULL,
  "invoice_prefix_history" TEXT[] DEFAULT '{}'::text[] NOT NULL,
  "bank_name" VARCHAR(255),
  "bank_account_holder_name" VARCHAR(255),
  "bank_account_number" VARCHAR(50),
  "bank_ifsc_code" VARCHAR(11),
  "bank_branch" VARCHAR(255),
  PRIMARY KEY ("id"),
  CONSTRAINT "master_properties_code_key" UNIQUE ("code"),
  CONSTRAINT "gst_rules_is_array" CHECK ((jsonb_typeof(gst_rules) = 'array'::text)),
  CONSTRAINT "invoice_num_digits_range" CHECK (((invoice_num_digits >= 3) AND (invoice_num_digits <= 8))),
  CONSTRAINT "online_booking_requires_website_display" CHECK (((NOT is_online_booking_available) OR to_display_on_website))
);

ALTER TABLE "public"."master_properties" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."menu_categories"
CREATE TABLE IF NOT EXISTS "public"."menu_categories" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "department_id" UUID,
  "name" VARCHAR(100) NOT NULL,
  "code" VARCHAR(20),
  "description" TEXT,
  "image_url" TEXT,
  "display_order" INTEGER DEFAULT 0,
  "is_food" BOOLEAN DEFAULT true,
  "is_veg" BOOLEAN DEFAULT true,
  "is_available" BOOLEAN DEFAULT true,
  "available_from" TIME,
  "available_until" TIME,
  "available_days" TEXT[],
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "menu_categories_code_unique" UNIQUE ("restaurant_id", "code")
);

ALTER TABLE "public"."menu_categories"
  ADD CONSTRAINT "menu_categories_department_id_fkey"
  FOREIGN KEY ("department_id")
  REFERENCES "public"."kitchen_departments" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."menu_categories"
  ADD CONSTRAINT "menu_categories_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."menu_categories" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."menu_item_departments"
CREATE TABLE IF NOT EXISTS "public"."menu_item_departments" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "menu_item_id" UUID NOT NULL,
  "department_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "menu_item_departments_unique" UNIQUE ("menu_item_id", "department_id")
);

ALTER TABLE "public"."menu_item_departments"
  ADD CONSTRAINT "menu_item_departments_department_id_fkey"
  FOREIGN KEY ("department_id")
  REFERENCES "public"."kitchen_departments" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."menu_item_departments"
  ADD CONSTRAINT "menu_item_departments_menu_item_id_fkey"
  FOREIGN KEY ("menu_item_id")
  REFERENCES "public"."menu_items" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."menu_item_departments" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."menu_items"


ALTER TABLE "public"."menu_items"
  ADD CONSTRAINT "menu_items_category_id_fkey"
  FOREIGN KEY ("category_id")
  REFERENCES "public"."menu_categories" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."menu_items"
  ADD CONSTRAINT "menu_items_department_id_fkey"
  FOREIGN KEY ("department_id")
  REFERENCES "public"."kitchen_departments" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."menu_items"
  ADD CONSTRAINT "menu_items_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."menu_items" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."menus"
CREATE TABLE IF NOT EXISTS "public"."menus" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "pdf_url" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'template1'::character varying,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."menus" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."notes_master"
CREATE TABLE IF NOT EXISTS "public"."notes_master" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "content" TEXT NOT NULL,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ,
  "display_order" INTEGER DEFAULT 0 NOT NULL,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."notes_master"
  ADD CONSTRAINT "notes_master_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id");

-- Table: "public"."obs_activities"
CREATE TABLE IF NOT EXISTS "public"."obs_activities" (
  "id" BIGINT DEFAULT nextval('obs_activities_id_seq'::regclass) NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "source" TEXT DEFAULT 'backend'::text NOT NULL,
  "request_id" TEXT,
  "session_id" TEXT,
  "event_name" TEXT NOT NULL,
  "event_category" TEXT,
  "action_status" TEXT,
  "method" TEXT,
  "path" TEXT,
  "route" TEXT,
  "user_id" UUID,
  "restaurant_id" UUID,
  "entity_type" TEXT,
  "entity_id" TEXT,
  "metadata" JSONB DEFAULT '{}'::jsonb NOT NULL,
  PRIMARY KEY ("id")
);


-- Table: "public"."obs_api_calls"
CREATE TABLE IF NOT EXISTS "public"."obs_api_calls" (
  "id" BIGINT DEFAULT nextval('obs_api_calls_id_seq'::regclass) NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "source" TEXT DEFAULT 'backend'::text NOT NULL,
  "request_id" TEXT,
  "session_id" TEXT,
  "method" TEXT,
  "path" TEXT,
  "route" TEXT,
  "status_code" INTEGER,
  "duration_ms" INTEGER,
  "success" BOOLEAN,
  "sampled" BOOLEAN DEFAULT false NOT NULL,
  "is_error" BOOLEAN DEFAULT false NOT NULL,
  "user_id" UUID,
  "restaurant_id" UUID,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "request_payload" JSONB,
  "response_payload" JSONB,
  "request_size_bytes" INTEGER,
  "response_size_bytes" INTEGER,
  "content_type" TEXT,
  "error_message" TEXT,
  "metadata" JSONB DEFAULT '{}'::jsonb NOT NULL,
  PRIMARY KEY ("id")
);


-- Table: "public"."obs_errors"
CREATE TABLE IF NOT EXISTS "public"."obs_errors" (
  "id" BIGINT DEFAULT nextval('obs_errors_id_seq'::regclass) NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "source" TEXT DEFAULT 'backend'::text NOT NULL,
  "severity" TEXT DEFAULT 'error'::text NOT NULL,
  "error_type" TEXT,
  "error_message" TEXT NOT NULL,
  "error_stack" TEXT,
  "request_id" TEXT,
  "session_id" TEXT,
  "method" TEXT,
  "path" TEXT,
  "route" TEXT,
  "status_code" INTEGER,
  "duration_ms" INTEGER,
  "user_id" UUID,
  "restaurant_id" UUID,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "request_payload" JSONB,
  "response_payload" JSONB,
  "metadata" JSONB DEFAULT '{}'::jsonb NOT NULL,
  PRIMARY KEY ("id")
);


-- Table: "public"."operating_hours"
CREATE TABLE IF NOT EXISTS "public"."operating_hours" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "service_name" TEXT NOT NULL,
  "icon" TEXT NOT NULL,
  "schedule" JSONB DEFAULT '{}'::jsonb NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."operating_hours" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."page_content"
CREATE TABLE IF NOT EXISTS "public"."page_content" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "template_id" VARCHAR(50) DEFAULT 't1'::character varying NOT NULL,
  "page_name" VARCHAR(100) NOT NULL,
  "section_name" VARCHAR(100) NOT NULL,
  "content_key" VARCHAR(100) NOT NULL,
  "content_value" TEXT,
  "content_type" VARCHAR(50) DEFAULT 'text'::character varying,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id"),
  CONSTRAINT "page_content_template_id_page_name_section_name_content_key_key" UNIQUE ("template_id", "page_name", "section_name", "content_key")
);


-- Table: "public"."permissions"
CREATE TABLE IF NOT EXISTS "public"."permissions" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR NOT NULL,
  "module" VARCHAR NOT NULL,
  "can_view" BOOLEAN DEFAULT false,
  "can_add" BOOLEAN DEFAULT false,
  "can_edit" BOOLEAN DEFAULT false,
  "can_delete" BOOLEAN DEFAULT false,
  "description" TEXT,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "created_by" UUID,
  "updated_by" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "permissions_name_key" UNIQUE ("name")
);


-- Table: "public"."pos_activity_logs"
CREATE TABLE IF NOT EXISTS "public"."pos_activity_logs" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID,
  "user_id" UUID,
  "user_name" TEXT,
  "page" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "details" JSONB,
  "table_id" UUID,
  "order_id" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."pos_activity_logs"
  ADD CONSTRAINT "pos_activity_logs_order_id_fkey"
  FOREIGN KEY ("order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."pos_activity_logs"
  ADD CONSTRAINT "pos_activity_logs_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_activity_logs"
  ADD CONSTRAINT "pos_activity_logs_table_id_fkey"
  FOREIGN KEY ("table_id")
  REFERENCES "public"."restaurant_tables" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."pos_activity_logs" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."pos_api_logs"
CREATE TABLE IF NOT EXISTS "public"."pos_api_logs" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID,
  "user_id" UUID,
  "method" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "request_body" JSONB,
  "query_params" JSONB,
  "response_status" INTEGER,
  "response_body" JSONB,
  "error_message" TEXT,
  "error_stack" TEXT,
  "duration_ms" INTEGER,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "source" TEXT DEFAULT 'BACKEND'::text,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."pos_api_logs"
  ADD CONSTRAINT "pos_api_logs_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."pos_api_logs" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."pos_bills"
CREATE TABLE IF NOT EXISTS "public"."pos_bills" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "bill_number" VARCHAR(50) NOT NULL,
  "invoice_number" VARCHAR(50),
  "customer_id" UUID,
  "customer_name" VARCHAR(200),
  "customer_phone" VARCHAR(20),
  "customer_gstin" VARCHAR(50),
  "table_number" VARCHAR(20),
  "order_type" VARCHAR(30),
  "covers" INTEGER DEFAULT 1,
  "subtotal" NUMERIC(12,2) NOT NULL,
  "discount_amount" NUMERIC(12,2) DEFAULT 0.00,
  "cgst_amount" NUMERIC(12,2) DEFAULT 0.00,
  "sgst_amount" NUMERIC(12,2) DEFAULT 0.00,
  "service_charge" NUMERIC(12,2) DEFAULT 0.00,
  "round_off" NUMERIC(10,2) DEFAULT 0.00,
  "total_amount" NUMERIC(12,2) NOT NULL,
  "paid_amount" NUMERIC(12,2) DEFAULT 0.00,
  "due_amount" NUMERIC(12,2) DEFAULT 0.00,
  "payment_status" VARCHAR(30) DEFAULT 'PENDING'::character varying,
  "is_printed" BOOLEAN DEFAULT false,
  "print_count" INTEGER DEFAULT 0,
  "bill_status" VARCHAR(30) DEFAULT 'ACTIVE'::character varying,
  "void_reason" VARCHAR(200),
  "voided_by" UUID,
  "billed_by" UUID,
  "settled_by" UUID,
  "settled_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "tax_breakdown" JSONB DEFAULT '[]'::jsonb,
  "tax_amount" NUMERIC(12,2) DEFAULT 0.00,
  "is_part_payment" BOOLEAN DEFAULT false,
  "is_split_bill" BOOLEAN DEFAULT false,
  "split_percentage" NUMERIC(5,2),
  "split_group_id" UUID,
  "split_person_name" VARCHAR(200),
  "is_gst_bill" BOOLEAN DEFAULT false,
  "customer_email" VARCHAR(200),
  "customer_address" TEXT,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "discount_reason" VARCHAR(200),
  "discount_code" VARCHAR(50),
  "created_offline" BOOLEAN DEFAULT false,
  "offline_created_at" TIMESTAMPTZ,
  PRIMARY KEY ("id"),
  CONSTRAINT "pos_bills_number_unique" UNIQUE ("restaurant_id", "bill_number"),
  CONSTRAINT "pos_bills_bill_status_check" CHECK (((bill_status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'SETTLED'::character varying, 'CANCELLED'::character varying, 'VOID'::character varying, 'PRINTED'::character varying])::text[]))),
  CONSTRAINT "pos_bills_payment_status_check" CHECK (((payment_status)::text = ANY ((ARRAY['PENDING'::character varying, 'PARTIAL'::character varying, 'PAID'::character varying, 'REFUNDED'::character varying])::text[])))
);

ALTER TABLE "public"."pos_bills"
  ADD CONSTRAINT "pos_bills_billed_by_fkey"
  FOREIGN KEY ("billed_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_bills"
  ADD CONSTRAINT "pos_bills_customer_id_fkey"
  FOREIGN KEY ("customer_id")
  REFERENCES "public"."customers" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."pos_bills"
  ADD CONSTRAINT "pos_bills_order_id_fkey"
  FOREIGN KEY ("order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_bills"
  ADD CONSTRAINT "pos_bills_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_bills"
  ADD CONSTRAINT "pos_bills_settled_by_fkey"
  FOREIGN KEY ("settled_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_bills"
  ADD CONSTRAINT "pos_bills_voided_by_fkey"
  FOREIGN KEY ("voided_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_bills" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."pos_bills_staging"
CREATE TABLE IF NOT EXISTS "public"."pos_bills_staging" (
  "id" UUID DEFAULT gen_random_uuid(),
  "restaurant_id" UUID,
  "order_id" UUID,
  "bill_number" VARCHAR(50),
  "invoice_number" VARCHAR(50),
  "customer_id" UUID,
  "customer_name" VARCHAR(200),
  "customer_phone" VARCHAR(20),
  "customer_gstin" VARCHAR(50),
  "table_number" VARCHAR(20),
  "order_type" VARCHAR(30),
  "covers" INTEGER DEFAULT 1,
  "subtotal" NUMERIC(12,2),
  "discount_amount" NUMERIC(12,2) DEFAULT 0.00,
  "cgst_amount" NUMERIC(12,2) DEFAULT 0.00,
  "sgst_amount" NUMERIC(12,2) DEFAULT 0.00,
  "service_charge" NUMERIC(12,2) DEFAULT 0.00,
  "round_off" NUMERIC(10,2) DEFAULT 0.00,
  "total_amount" NUMERIC(12,2),
  "paid_amount" NUMERIC(12,2) DEFAULT 0.00,
  "due_amount" NUMERIC(12,2) DEFAULT 0.00,
  "payment_status" VARCHAR(30) DEFAULT 'PENDING'::character varying,
  "is_printed" BOOLEAN DEFAULT false,
  "print_count" INTEGER DEFAULT 0,
  "bill_status" VARCHAR(30) DEFAULT 'ACTIVE'::character varying,
  "void_reason" VARCHAR(200),
  "voided_by" UUID,
  "billed_by" UUID,
  "settled_by" UUID,
  "settled_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "tax_breakdown" JSONB DEFAULT '[]'::jsonb,
  "tax_amount" NUMERIC(12,2) DEFAULT 0.00,
  "is_part_payment" BOOLEAN DEFAULT false,
  "is_split_bill" BOOLEAN DEFAULT false,
  "split_percentage" NUMERIC(5,2),
  "split_group_id" UUID,
  "split_person_name" VARCHAR(200),
  "customer_email" VARCHAR(200),
  "customer_address" TEXT,
  "is_gst_bill" BOOLEAN DEFAULT false,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "discount_reason" VARCHAR(200),
  "discount_code" VARCHAR(50)
);


-- Table: "public"."pos_coupon_codes"
CREATE TABLE IF NOT EXISTS "public"."pos_coupon_codes" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "discount_type" VARCHAR(20) NOT NULL,
  "discount_value" NUMERIC(12,2) NOT NULL,
  "max_discount_amount" NUMERIC(12,2),
  "min_order_amount" NUMERIC(12,2) DEFAULT 0,
  "max_uses" INTEGER,
  "used_count" INTEGER DEFAULT 0,
  "max_uses_per_customer" INTEGER,
  "valid_from" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "valid_until" TIMESTAMPTZ,
  "applicable_order_types" JSONB DEFAULT '["DINE_IN", "TAKEAWAY", "DELIVERY"]'::jsonb,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "coupon_code_unique_per_restaurant" UNIQUE ("restaurant_id", "code"),
  CONSTRAINT "pos_coupon_codes_discount_type_check" CHECK (((discount_type)::text = ANY ((ARRAY['PERCENTAGE'::character varying, 'FIXED'::character varying])::text[])))
);

ALTER TABLE "public"."pos_coupon_codes"
  ADD CONSTRAINT "pos_coupon_codes_created_by_fkey"
  FOREIGN KEY ("created_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_coupon_codes"
  ADD CONSTRAINT "pos_coupon_codes_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_coupon_codes" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."pos_import_jobs"
CREATE TABLE IF NOT EXISTS "public"."pos_import_jobs" (
  "id" UUID DEFAULT uuid_generate_v4() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "user_id" UUID,
  "zip_path" TEXT NOT NULL,
  "status" TEXT DEFAULT 'queued'::text NOT NULL,
  "total_files" INTEGER DEFAULT 0,
  "processed_files" INTEGER DEFAULT 0,
  "error_message" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "pos_import_jobs_status_check" CHECK ((status = ANY (ARRAY['queued'::text, 'processing'::text, 'completed'::text, 'failed'::text])))
);

ALTER TABLE "public"."pos_import_jobs"
  ADD CONSTRAINT "pos_import_jobs_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;

-- Table: "public"."pos_import_tasks"
CREATE TABLE IF NOT EXISTS "public"."pos_import_tasks" (
  "id" UUID DEFAULT uuid_generate_v4() NOT NULL,
  "job_id" UUID NOT NULL,
  "filename" TEXT NOT NULL,
  "status" TEXT DEFAULT 'queued'::text NOT NULL,
  "summary" JSONB,
  "error_message" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "pos_import_tasks_status_check" CHECK ((status = ANY (ARRAY['queued'::text, 'processing'::text, 'completed'::text, 'failed'::text])))
);

ALTER TABLE "public"."pos_import_tasks"
  ADD CONSTRAINT "pos_import_tasks_job_id_fkey"
  FOREIGN KEY ("job_id")
  REFERENCES "public"."pos_import_jobs" ("id")
  ON DELETE CASCADE;

-- Table: "public"."pos_order_items"
CREATE TABLE IF NOT EXISTS "public"."pos_order_items" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "order_id" UUID NOT NULL,
  "item_id" UUID NOT NULL,
  "variant_id" UUID,
  "item_name" VARCHAR(200) NOT NULL,
  "item_short_name" VARCHAR(50),
  "variant_name" VARCHAR(100),
  "item_code" VARCHAR(20),
  "quantity" NUMERIC(10,2) DEFAULT 1 NOT NULL,
  "unit_price" NUMERIC(10,2) NOT NULL,
  "addons" JSONB DEFAULT '[]'::jsonb,
  "addons_total" NUMERIC(10,2) DEFAULT 0.00,
  "discount_amount" NUMERIC(10,2) DEFAULT 0.00,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "gst_percentage" NUMERIC(5,2),
  "cgst_amount" NUMERIC(10,2) DEFAULT 0.00,
  "sgst_amount" NUMERIC(10,2) DEFAULT 0.00,
  "tax_amount" NUMERIC(10,2) DEFAULT 0.00,
  "line_total" NUMERIC(10,2) NOT NULL,
  "total_amount" NUMERIC(10,2) NOT NULL,
  "status" VARCHAR(30) DEFAULT 'PENDING'::character varying,
  "department_id" UUID,
  "kot_number" VARCHAR(30),
  "kot_printed_at" TIMESTAMPTZ,
  "ready_at" TIMESTAMPTZ,
  "served_at" TIMESTAMPTZ,
  "instructions" TEXT,
  "is_spicy" BOOLEAN DEFAULT false,
  "is_urgent" BOOLEAN DEFAULT false,
  "is_voided" BOOLEAN DEFAULT false,
  "void_reason" VARCHAR(200),
  "voided_by" UUID,
  "voided_at" TIMESTAMPTZ,
  "sequence_number" INTEGER DEFAULT 0,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "cancelled_quantity" INTEGER DEFAULT 0,
  "is_cancelled" BOOLEAN DEFAULT false,
  "cancel_reason" VARCHAR(200),
  "cancel_notes" TEXT,
  "cancelled_at" TIMESTAMPTZ,
  "cancelled_by" UUID,
  "is_open_item" BOOLEAN DEFAULT false,
  "custom_name" VARCHAR(200),
  "custom_price" NUMERIC(10,2),
  "price_change_reason" TEXT,
  "original_unit_price" NUMERIC(10,2),
  PRIMARY KEY ("id"),
  CONSTRAINT "pos_order_items_status_check" CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'SENT_TO_KITCHEN'::character varying, 'ACKNOWLEDGED'::character varying, 'PREPARING'::character varying, 'READY'::character varying, 'SERVED'::character varying, 'CANCELLED'::character varying, 'VOID'::character varying])::text[])))
);

ALTER TABLE "public"."pos_order_items"
  ADD CONSTRAINT "pos_order_items_cancelled_by_fkey"
  FOREIGN KEY ("cancelled_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_order_items"
  ADD CONSTRAINT "pos_order_items_department_id_fkey"
  FOREIGN KEY ("department_id")
  REFERENCES "public"."kitchen_departments" ("id");
ALTER TABLE "public"."pos_order_items"
  ADD CONSTRAINT "pos_order_items_item_id_fkey"
  FOREIGN KEY ("item_id")
  REFERENCES "public"."menu_items" ("id");
ALTER TABLE "public"."pos_order_items"
  ADD CONSTRAINT "pos_order_items_order_id_fkey"
  FOREIGN KEY ("order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_order_items"
  ADD CONSTRAINT "pos_order_items_variant_id_fkey"
  FOREIGN KEY ("variant_id")
  REFERENCES "public"."item_variants" ("id");
ALTER TABLE "public"."pos_order_items"
  ADD CONSTRAINT "pos_order_items_voided_by_fkey"
  FOREIGN KEY ("voided_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_order_items" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."pos_order_items_staging"
CREATE TABLE IF NOT EXISTS "public"."pos_order_items_staging" (
  "id" UUID DEFAULT gen_random_uuid(),
  "order_id" UUID,
  "item_id" UUID,
  "variant_id" UUID,
  "item_name" VARCHAR(200),
  "item_short_name" VARCHAR(50),
  "variant_name" VARCHAR(100),
  "item_code" VARCHAR(20),
  "quantity" NUMERIC(10,2) DEFAULT 1,
  "unit_price" NUMERIC(10,2),
  "addons" JSONB DEFAULT '[]'::jsonb,
  "addons_total" NUMERIC(10,2) DEFAULT 0.00,
  "discount_amount" NUMERIC(10,2) DEFAULT 0.00,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "gst_percentage" NUMERIC(5,2),
  "cgst_amount" NUMERIC(10,2) DEFAULT 0.00,
  "sgst_amount" NUMERIC(10,2) DEFAULT 0.00,
  "tax_amount" NUMERIC(10,2) DEFAULT 0.00,
  "line_total" NUMERIC(10,2),
  "total_amount" NUMERIC(10,2),
  "status" VARCHAR(30) DEFAULT 'PENDING'::character varying,
  "department_id" UUID,
  "kot_number" VARCHAR(30),
  "kot_printed_at" TIMESTAMPTZ,
  "ready_at" TIMESTAMPTZ,
  "served_at" TIMESTAMPTZ,
  "instructions" TEXT,
  "is_spicy" BOOLEAN DEFAULT false,
  "is_urgent" BOOLEAN DEFAULT false,
  "is_voided" BOOLEAN DEFAULT false,
  "void_reason" VARCHAR(200),
  "voided_by" UUID,
  "voided_at" TIMESTAMPTZ,
  "sequence_number" INTEGER DEFAULT 0,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "cancelled_quantity" INTEGER DEFAULT 0,
  "is_cancelled" BOOLEAN DEFAULT false,
  "cancel_reason" VARCHAR(200),
  "cancel_notes" TEXT,
  "cancelled_at" TIMESTAMPTZ,
  "cancelled_by" UUID,
  "is_open_item" BOOLEAN DEFAULT false,
  "custom_name" VARCHAR(200),
  "custom_price" NUMERIC(10,2),
  "price_change_reason" TEXT,
  "original_unit_price" NUMERIC(10,2)
);



ALTER TABLE "public"."pos_orders"
  ADD CONSTRAINT "pos_orders_cancelled_by_fkey"
  FOREIGN KEY ("cancelled_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_orders"
  ADD CONSTRAINT "pos_orders_captain_id_fkey"
  FOREIGN KEY ("captain_id")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_orders"
  ADD CONSTRAINT "pos_orders_confirmed_by_fkey"
  FOREIGN KEY ("confirmed_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_orders"
  ADD CONSTRAINT "pos_orders_created_by_fkey"
  FOREIGN KEY ("created_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_orders"
  ADD CONSTRAINT "pos_orders_customer_id_fkey"
  FOREIGN KEY ("customer_id")
  REFERENCES "public"."customers" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."pos_orders"
  ADD CONSTRAINT "pos_orders_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_orders"
  ADD CONSTRAINT "pos_orders_served_by_fkey"
  FOREIGN KEY ("served_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_orders"
  ADD CONSTRAINT "pos_orders_table_id_fkey"
  FOREIGN KEY ("table_id")
  REFERENCES "public"."restaurant_tables" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."pos_orders" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."pos_orders_staging"
CREATE TABLE IF NOT EXISTS "public"."pos_orders_staging" (
  "id" UUID DEFAULT gen_random_uuid(),
  "restaurant_id" UUID,
  "order_number" VARCHAR(50),
  "token_number" INTEGER,
  "order_type" VARCHAR(30),
  "order_source" VARCHAR(30) DEFAULT 'POS'::character varying,
  "table_id" UUID,
  "room_number" VARCHAR(20),
  "customer_id" UUID,
  "customer_name" VARCHAR(200),
  "customer_phone" VARCHAR(20),
  "customer_email" VARCHAR(255),
  "delivery_address" TEXT,
  "delivery_instructions" TEXT,
  "covers" INTEGER DEFAULT 1,
  "status" VARCHAR(30) DEFAULT 'PENDING'::character varying,
  "order_time" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "confirmed_at" TIMESTAMPTZ,
  "estimated_ready_time" TIMESTAMPTZ,
  "actual_ready_time" TIMESTAMPTZ,
  "served_time" TIMESTAMPTZ,
  "completed_at" TIMESTAMPTZ,
  "subtotal" NUMERIC(12,2) DEFAULT 0.00,
  "discount_amount" NUMERIC(12,2) DEFAULT 0.00,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "discount_reason" VARCHAR(200),
  "discount_code" VARCHAR(50),
  "tax_amount" NUMERIC(12,2) DEFAULT 0.00,
  "cgst_amount" NUMERIC(12,2) DEFAULT 0.00,
  "sgst_amount" NUMERIC(12,2) DEFAULT 0.00,
  "service_charge" NUMERIC(12,2) DEFAULT 0.00,
  "service_charge_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "round_off" NUMERIC(10,2) DEFAULT 0.00,
  "total_amount" NUMERIC(12,2) DEFAULT 0.00,
  "kot_printed" BOOLEAN DEFAULT false,
  "kot_print_count" INTEGER DEFAULT 0,
  "last_kot_time" TIMESTAMPTZ,
  "created_by" UUID,
  "confirmed_by" UUID,
  "served_by" UUID,
  "captain_id" UUID,
  "cancelled_reason" VARCHAR(200),
  "cancelled_by" UUID,
  "cancelled_at" TIMESTAMPTZ,
  "notes" TEXT,
  "is_priority" BOOLEAN DEFAULT false,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "tax_breakdown" JSONB DEFAULT '[]'::jsonb,
  "is_split_bill" BOOLEAN DEFAULT false,
  "split_config" JSONB,
  "customer_gst" VARCHAR(50),
  "is_gst_bill" BOOLEAN DEFAULT false,
  "customer_address" TEXT,
  "birthday" DATE,
  "anniversary" DATE,
  "locality" TEXT,
  "number_of_person" INTEGER DEFAULT 1,
  "imported_part_payment" BOOLEAN DEFAULT false,
  "edit_history" JSONB DEFAULT '[]'::jsonb
);


-- Table: "public"."pos_payments"
CREATE TABLE IF NOT EXISTS "public"."pos_payments" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "bill_id" UUID,
  "restaurant_id" UUID NOT NULL,
  "payment_method" VARCHAR(30) NOT NULL,
  "amount" NUMERIC(12,2) NOT NULL,
  "reference_number" VARCHAR(100),
  "card_last_four" VARCHAR(4),
  "card_type" VARCHAR(20),
  "upi_transaction_id" VARCHAR(100),
  "status" VARCHAR(20) DEFAULT 'SUCCESS'::character varying,
  "received_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "customer_paid" NUMERIC(12,2) DEFAULT 0.00,
  "return_to_customer" NUMERIC(12,2) DEFAULT 0.00,
  "order_id" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "pos_payments_status_check" CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'SUCCESS'::character varying, 'FAILED'::character varying, 'REFUNDED'::character varying])::text[])))
);

ALTER TABLE "public"."pos_payments"
  ADD CONSTRAINT "pos_payments_bill_id_fkey"
  FOREIGN KEY ("bill_id")
  REFERENCES "public"."pos_bills" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_payments"
  ADD CONSTRAINT "pos_payments_order_id_fkey"
  FOREIGN KEY ("order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_payments"
  ADD CONSTRAINT "pos_payments_received_by_fkey"
  FOREIGN KEY ("received_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."pos_payments"
  ADD CONSTRAINT "pos_payments_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_payments" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."pos_users"
CREATE TABLE IF NOT EXISTS "public"."pos_users" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "user_id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "pos_role" VARCHAR(50),
  "pin_code" VARCHAR(10),
  "can_access_reports" BOOLEAN DEFAULT false,
  "can_modify_orders" BOOLEAN DEFAULT false,
  "can_apply_discounts" BOOLEAN DEFAULT false,
  "can_void_items" BOOLEAN DEFAULT false,
  "can_settle_bills" BOOLEAN DEFAULT true,
  "can_view_all_orders" BOOLEAN DEFAULT false,
  "max_discount_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "max_discount_amount" NUMERIC(10,2) DEFAULT 0.00,
  "default_shift" VARCHAR(20),
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "last_login_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "can_delete_without_pass" BOOLEAN DEFAULT false,
  "can_move_table" BOOLEAN DEFAULT false,
  "can_receive_discount_otp" BOOLEAN DEFAULT false,
  "can_update_ip" BOOLEAN DEFAULT false,
  PRIMARY KEY ("id"),
  CONSTRAINT "pos_users_unique" UNIQUE ("user_id", "restaurant_id"),
  CONSTRAINT "pos_users_default_shift_check" CHECK (((default_shift)::text = ANY ((ARRAY['MORNING'::character varying, 'AFTERNOON'::character varying, 'EVENING'::character varying, 'NIGHT'::character varying, 'FULL_DAY'::character varying])::text[]))),
  CONSTRAINT "pos_users_pos_role_check" CHECK (((pos_role)::text = ANY ((ARRAY['POS_ADMIN'::character varying, 'MANAGER'::character varying, 'CAPTAIN'::character varying, 'CASHIER'::character varying, 'CHEF'::character varying, 'WAITER'::character varying])::text[])))
);

ALTER TABLE "public"."pos_users"
  ADD CONSTRAINT "pos_users_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_users"
  ADD CONSTRAINT "pos_users_user_id_fkey"
  FOREIGN KEY ("user_id")
  REFERENCES "public"."users" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."pos_users" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."print_templates"
CREATE TABLE IF NOT EXISTS "public"."print_templates" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "template_type" VARCHAR(30) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "description" TEXT,
  "template_config" JSONB DEFAULT '{"body": {"date_format": "DD/MM/YYYY", "item_format": "numbered", "show_addons": true, "show_covers": false, "show_number": true, "time_format": "12h", "show_variants": true, "quantity_style": "large", "show_date_time": true, "template_title": "KOT", "show_item_notes": true, "show_item_price": false, "show_order_type": true, "show_waiter_name": false, "instruction_style": "bold", "quantity_position": "before_name", "show_instructions": true, "show_table_number": true, "show_customer_name": false, "show_item_quantity": true, "show_template_title": true}, "footer": {"show_terms": false, "terms_text": "", "footer_text": "Thank you for your order!", "show_footer": true, "show_order_notes": true, "custom_footer_lines": [], "show_preparation_time": false}, "header": {"show_logo": false, "show_gstin": false, "custom_header_lines": [], "restaurant_name_size": "large", "show_restaurant_name": true, "show_restaurant_phone": false, "show_restaurant_address": false}, "totals": {"show_discount": true, "show_subtotal": true, "show_round_off": true, "show_grand_total": true, "grand_total_style": "large_bold", "show_tax_breakdown": true, "show_service_charge": true}, "payment": {"show_change": true, "show_qr_code": false, "show_amount_paid": true, "show_payment_mode": true}, "formatting": {"font_size": "normal", "paper_cut": true, "line_width": 32, "separator_char": "-", "bold_item_names": true, "separator_style": "dashed", "blank_lines_after": 3}}'::jsonb NOT NULL,
  "paper_width" INTEGER DEFAULT 80,
  "is_default" BOOLEAN DEFAULT false,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "print_templates_paper_width_check" CHECK ((paper_width = ANY (ARRAY[58, 80]))),
  CONSTRAINT "print_templates_template_type_check" CHECK (((template_type)::text = ANY ((ARRAY['KOT'::character varying, 'BILL'::character varying, 'REPORT'::character varying])::text[])))
);

ALTER TABLE "public"."print_templates"
  ADD CONSTRAINT "print_templates_created_by_fkey"
  FOREIGN KEY ("created_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."print_templates"
  ADD CONSTRAINT "print_templates_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;

-- Table: "public"."printers"


ALTER TABLE "public"."printers"
  ADD CONSTRAINT "printers_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;

-- Table: "public"."properties"
CREATE TABLE IF NOT EXISTS "public"."properties" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "image_url" TEXT NOT NULL,
  "location" TEXT NOT NULL,
  "price_per_night" NUMERIC(10,2),
  "rating" NUMERIC(2,1) DEFAULT 5.0,
  "amenities" TEXT[],
  "is_featured" BOOLEAN DEFAULT false NOT NULL,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "property_type" TEXT DEFAULT 'hotel'::text,
  "capacity" TEXT,
  "size" TEXT,
  "features" TEXT[],
  "original_price" NUMERIC(10,2),
  "discount_percentage" INTEGER DEFAULT 0,
  "available" BOOLEAN DEFAULT true,
  "images" JSONB DEFAULT '[]'::jsonb,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."properties" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."properties_admin"

ALTER TABLE "public"."properties_admin"
  ADD CONSTRAINT "properties_admin_master_property_id_fkey"
  FOREIGN KEY ("master_property_id")
  REFERENCES "public"."master_properties" ("id")
  ON DELETE SET NULL;

-- Table: "public"."property_billing"


ALTER TABLE "public"."property_billing"
  ADD CONSTRAINT "property_billing_booking_id_fkey"
  FOREIGN KEY ("booking_id")
  REFERENCES "public"."property_bookings" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."property_billing"
  ADD CONSTRAINT "property_billing_master_property_id_fkey"
  FOREIGN KEY ("master_property_id")
  REFERENCES "public"."master_properties" ("id");
ALTER TABLE "public"."property_billing"
  ADD CONSTRAINT "property_billing_transaction_id_fkey"
  FOREIGN KEY ("transaction_id")
  REFERENCES "public"."transactions" ("id")
  ON DELETE SET NULL;

-- Table: "public"."property_bookings"


ALTER TABLE "public"."property_bookings"
  ADD CONSTRAINT "fk_property_bookings_customer"
  FOREIGN KEY ("customer_id")
  REFERENCES "public"."customers" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."property_bookings"
  ADD CONSTRAINT "fk_property_bookings_lead"
  FOREIGN KEY ("lead_id")
  REFERENCES "public"."leads" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."property_bookings"
  ADD CONSTRAINT "fk_property_bookings_property"
  FOREIGN KEY ("property_id")
  REFERENCES "public"."properties_admin" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."property_bookings"
  ADD CONSTRAINT "property_bookings_customer_id_fkey"
  FOREIGN KEY ("customer_id")
  REFERENCES "public"."customers" ("id")
  ON DELETE CASCADE;

-- Table: "public"."refund_policies"
CREATE TABLE IF NOT EXISTS "public"."refund_policies" (
  "id" UUID DEFAULT uuid_generate_v4() NOT NULL,
  "name" TEXT NOT NULL,
  "refund_percentage" NUMERIC(5,2) NOT NULL,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "min_days_before_checkin" INTEGER,
  "max_days_before_checkin" INTEGER,
  "processing_time_hours" INTEGER DEFAULT 48,
  "is_no_refund" BOOLEAN DEFAULT false,
  "master_property_id" UUID,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."refund_policies"
  ADD CONSTRAINT "refund_policies_master_property_id_fkey"
  FOREIGN KEY ("master_property_id")
  REFERENCES "public"."master_properties" ("id")
  ON DELETE SET NULL;

-- Table: "public"."refund_requests"
CREATE TABLE IF NOT EXISTS "public"."refund_requests" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" UUID NOT NULL,
  "booking_type" TEXT NOT NULL,
  "customer_id" UUID NOT NULL,
  "payment_id" TEXT NOT NULL,
  "refund_id" TEXT,
  "amount_requested" NUMERIC(10,2) NOT NULL,
  "amount_refunded" NUMERIC(10,2),
  "reason" TEXT NOT NULL,
  "status" TEXT DEFAULT 'requested'::text NOT NULL,
  "requested_by" UUID,
  "processed_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "approved_at" TIMESTAMPTZ,
  "rejected_at" TIMESTAMPTZ,
  "refunded_at" TIMESTAMPTZ,
  "policy_applied_id" UUID,
  "suggested_amount" NUMERIC(12,2),
  "policy_snapshot" JSONB,
  PRIMARY KEY ("id"),
  CONSTRAINT "refund_requests_booking_type_check" CHECK ((booking_type = ANY (ARRAY['room'::text, 'property'::text]))),
  CONSTRAINT "refund_requests_status_check" CHECK ((status = ANY (ARRAY['requested'::text, 'approved'::text, 'rejected'::text, 'refunded'::text])))
);

ALTER TABLE "public"."refund_requests"
  ADD CONSTRAINT "refund_requests_customer_id_fkey"
  FOREIGN KEY ("customer_id")
  REFERENCES "public"."customers" ("id");
ALTER TABLE "public"."refund_requests"
  ADD CONSTRAINT "refund_requests_policy_applied_id_fkey"
  FOREIGN KEY ("policy_applied_id")
  REFERENCES "public"."refund_policies" ("id");

-- Table: "public"."refund_transactions"
CREATE TABLE IF NOT EXISTS "public"."refund_transactions" (
  "id" UUID DEFAULT uuid_generate_v4() NOT NULL,
  "refund_request_id" UUID,
  "amount" NUMERIC(12,2) NOT NULL,
  "razorpay_refund_id" TEXT,
  "status" TEXT DEFAULT 'success'::text NOT NULL,
  "notes" TEXT,
  "processed_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."refund_transactions"
  ADD CONSTRAINT "refund_transactions_refund_request_id_fkey"
  FOREIGN KEY ("refund_request_id")
  REFERENCES "public"."refund_requests" ("id")
  ON DELETE CASCADE;

-- Table: "public"."restaurant_areas"
CREATE TABLE IF NOT EXISTS "public"."restaurant_areas" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "code" VARCHAR(20),
  "description" TEXT,
  "display_order" INTEGER DEFAULT 0,
  "floor_number" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "restaurant_areas_code_unique" UNIQUE ("restaurant_id", "code")
);

ALTER TABLE "public"."restaurant_areas"
  ADD CONSTRAINT "restaurant_areas_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."restaurant_areas" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."restaurant_sections"
CREATE TABLE IF NOT EXISTS "public"."restaurant_sections" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "area_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "code" VARCHAR(20),
  "description" TEXT,
  "display_order" INTEGER DEFAULT 0,
  "is_smoking_allowed" BOOLEAN DEFAULT false,
  "is_ac" BOOLEAN DEFAULT true,
  "is_outdoor" BOOLEAN DEFAULT false,
  "price_markup_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "total_tables" INTEGER DEFAULT 0,
  "total_capacity" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "restaurant_sections_code_unique" UNIQUE ("area_id", "code")
);

ALTER TABLE "public"."restaurant_sections"
  ADD CONSTRAINT "restaurant_sections_area_id_fkey"
  FOREIGN KEY ("area_id")
  REFERENCES "public"."restaurant_areas" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."restaurant_sections"
  ADD CONSTRAINT "restaurant_sections_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."restaurant_sections" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."restaurant_tables"
CREATE TABLE IF NOT EXISTS "public"."restaurant_tables" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "area_id" UUID NOT NULL,
  "section_id" UUID NOT NULL,
  "table_number" VARCHAR(20) NOT NULL,
  "name" VARCHAR(100),
  "capacity" INTEGER DEFAULT 4,
  "min_capacity" INTEGER DEFAULT 1,
  "shape" VARCHAR(20),
  "position_x" INTEGER DEFAULT 0,
  "position_y" INTEGER DEFAULT 0,
  "width" INTEGER DEFAULT 100,
  "height" INTEGER DEFAULT 100,
  "rotation" INTEGER DEFAULT 0,
  "status" VARCHAR(20) DEFAULT 'AVAILABLE'::character varying,
  "current_order_id" UUID,
  "current_covers" INTEGER DEFAULT 0,
  "occupied_at" TIMESTAMPTZ,
  "assigned_waiter_id" UUID,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "display_order" INTEGER DEFAULT 0,
  PRIMARY KEY ("id"),
  CONSTRAINT "restaurant_tables_number_unique" UNIQUE ("restaurant_id", "table_number"),
  CONSTRAINT "restaurant_tables_shape_check" CHECK (((shape)::text = ANY ((ARRAY['SQUARE'::character varying, 'ROUND'::character varying, 'RECTANGULAR'::character varying, 'OVAL'::character varying])::text[]))),
  CONSTRAINT "restaurant_tables_status_check" CHECK (((status)::text = ANY ((ARRAY['AVAILABLE'::character varying, 'OCCUPIED'::character varying, 'RESERVED'::character varying, 'BILLING'::character varying, 'PRINTED'::character varying, 'CLEANING'::character varying, 'BLOCKED'::character varying])::text[])))
);

ALTER TABLE "public"."restaurant_tables"
  ADD CONSTRAINT "fk_restaurant_tables_current_order"
  FOREIGN KEY ("current_order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."restaurant_tables"
  ADD CONSTRAINT "restaurant_tables_area_id_fkey"
  FOREIGN KEY ("area_id")
  REFERENCES "public"."restaurant_areas" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."restaurant_tables"
  ADD CONSTRAINT "restaurant_tables_assigned_waiter_id_fkey"
  FOREIGN KEY ("assigned_waiter_id")
  REFERENCES "public"."users" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."restaurant_tables"
  ADD CONSTRAINT "restaurant_tables_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."restaurant_tables"
  ADD CONSTRAINT "restaurant_tables_section_id_fkey"
  FOREIGN KEY ("section_id")
  REFERENCES "public"."restaurant_sections" ("id")
  ON DELETE CASCADE;


ALTER TABLE "public"."restaurants"
  ADD CONSTRAINT "restaurants_property_id_fkey"
  FOREIGN KEY ("property_id")
  REFERENCES "public"."properties_admin" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."restaurants" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."role_permissions"
CREATE TABLE IF NOT EXISTS "public"."role_permissions" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "role_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "created_by" UUID,
  "updated_by" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "role_permissions_role_id_permission_id_key" UNIQUE ("role_id", "permission_id")
);

ALTER TABLE "public"."role_permissions"
  ADD CONSTRAINT "role_permissions_permission_id_fkey"
  FOREIGN KEY ("permission_id")
  REFERENCES "public"."permissions" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."role_permissions"
  ADD CONSTRAINT "role_permissions_role_id_fkey"
  FOREIGN KEY ("role_id")
  REFERENCES "public"."roles" ("id")
  ON DELETE CASCADE;

-- Table: "public"."roles"
CREATE TABLE IF NOT EXISTS "public"."roles" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR NOT NULL,
  "description" TEXT,
  "is_active" BOOLEAN DEFAULT true,
  "is_deleted" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "created_by" UUID,
  "updated_by" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "roles_name_key" UNIQUE ("name")
);


-- Table: "public"."room_amenities"
CREATE TABLE IF NOT EXISTS "public"."room_amenities" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "room_id" UUID NOT NULL,
  "amenity_id" UUID NOT NULL,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "room_amenities_room_amenity_unique" UNIQUE ("room_id", "amenity_id")
);

ALTER TABLE "public"."room_amenities"
  ADD CONSTRAINT "room_amenities_amenity_id_fkey"
  FOREIGN KEY ("amenity_id")
  REFERENCES "public"."amenities_admin" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."room_amenities"
  ADD CONSTRAINT "room_amenities_room_id_fkey"
  FOREIGN KEY ("room_id")
  REFERENCES "public"."rooms" ("id")
  ON DELETE CASCADE;

-- Table: "public"."room_billing"


ALTER TABLE "public"."room_billing"
  ADD CONSTRAINT "room_billing_booking_id_fkey"
  FOREIGN KEY ("booking_id")
  REFERENCES "public"."room_bookings" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."room_billing"
  ADD CONSTRAINT "room_billing_master_property_id_fkey"
  FOREIGN KEY ("master_property_id")
  REFERENCES "public"."master_properties" ("id");
ALTER TABLE "public"."room_billing"
  ADD CONSTRAINT "room_billing_transaction_id_fkey"
  FOREIGN KEY ("transaction_id")
  REFERENCES "public"."transactions" ("id")
  ON DELETE SET NULL;

-- Table: "public"."room_bookings"


ALTER TABLE "public"."room_bookings"
  ADD CONSTRAINT "room_bookings_customer_id_fkey"
  FOREIGN KEY ("customer_id")
  REFERENCES "public"."customers" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."room_bookings"
  ADD CONSTRAINT "room_bookings_room_id_fkey"
  FOREIGN KEY ("room_id")
  REFERENCES "public"."rooms" ("id")
  ON DELETE CASCADE;

-- Table: "public"."room_type_amenities"
CREATE TABLE IF NOT EXISTS "public"."room_type_amenities" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "room_type_id" UUID NOT NULL,
  "amenity_id" UUID NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "room_type_amenities_room_type_id_amenity_id_key" UNIQUE ("room_type_id", "amenity_id")
);

ALTER TABLE "public"."room_type_amenities"
  ADD CONSTRAINT "room_type_amenities_amenity_id_fkey"
  FOREIGN KEY ("amenity_id")
  REFERENCES "public"."amenities_admin" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."room_type_amenities"
  ADD CONSTRAINT "room_type_amenities_room_type_id_fkey"
  FOREIGN KEY ("room_type_id")
  REFERENCES "public"."room_types" ("id")
  ON DELETE CASCADE;

-- Table: "public"."room_type_master"
CREATE TABLE IF NOT EXISTS "public"."room_type_master" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "description" TEXT,
  "base_occupancy" INTEGER NOT NULL,
  "max_occupancy" INTEGER NOT NULL,
  "extra_bed_capacity" INTEGER DEFAULT 0,
  "extra_bed_charge" NUMERIC(10,2) DEFAULT 0,
  "bed_type" VARCHAR(100),
  "bed_count" INTEGER DEFAULT 1,
  "price" NUMERIC(10,2) DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "is_deleted" BOOLEAN DEFAULT false NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "created_by" UUID,
  "updated_by" UUID,
  "master_property_id" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "room_type_master_base_occupancy_check" CHECK ((base_occupancy > 0)),
  CONSTRAINT "room_type_master_check" CHECK ((max_occupancy >= base_occupancy)),
  CONSTRAINT "room_type_master_extra_bed_capacity_check" CHECK ((extra_bed_capacity >= 0)),
  CONSTRAINT "room_type_master_price_check" CHECK ((price >= (0)::numeric))
);

ALTER TABLE "public"."room_type_master"
  ADD CONSTRAINT "room_type_master_master_property_id_fkey"
  FOREIGN KEY ("master_property_id")
  REFERENCES "public"."master_properties" ("id");

-- Table: "public"."room_type_master_amenities"
CREATE TABLE IF NOT EXISTS "public"."room_type_master_amenities" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "room_type_master_id" UUID NOT NULL,
  "amenity_id" UUID NOT NULL,
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "room_type_master_amenities_unique" UNIQUE ("room_type_master_id", "amenity_id")
);

ALTER TABLE "public"."room_type_master_amenities"
  ADD CONSTRAINT "room_type_master_amenities_amenity_id_fkey"
  FOREIGN KEY ("amenity_id")
  REFERENCES "public"."amenities_admin" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."room_type_master_amenities"
  ADD CONSTRAINT "room_type_master_amenities_room_type_master_id_fkey"
  FOREIGN KEY ("room_type_master_id")
  REFERENCES "public"."room_type_master" ("id")
  ON DELETE CASCADE;

-- Table: "public"."room_types"


ALTER TABLE "public"."room_types"
  ADD CONSTRAINT "room_types_property_id_fkey"
  FOREIGN KEY ("property_id")
  REFERENCES "public"."properties_admin" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."room_types"
  ADD CONSTRAINT "room_types_room_type_master_id_fkey"
  FOREIGN KEY ("room_type_master_id")
  REFERENCES "public"."room_type_master" ("id")
  ON DELETE CASCADE;

-- Table: "public"."rooms"
CREATE TABLE IF NOT EXISTS "public"."rooms" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "property_id" UUID NOT NULL,
  "room_type_id" UUID NOT NULL,
  "room_number" VARCHAR(20) NOT NULL,
  "floor" INTEGER,
  "wing" VARCHAR(50),
  "view_type" VARCHAR(50),
  "status" VARCHAR(20) DEFAULT 'AVAILABLE'::character varying NOT NULL,
  "key_code" VARCHAR(50),
  "tax_percentages" VARCHAR(50),
  "is_active" BOOLEAN DEFAULT true NOT NULL,
  "is_deleted" BOOLEAN DEFAULT false NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "created_by" UUID,
  "updated_by" UUID,
  "images" JSONB DEFAULT '[]'::jsonb,
  "original_price" NUMERIC(10,2),
  "discount" NUMERIC(5,2) DEFAULT 0.00,
  "final_price" NUMERIC(10,2),
  PRIMARY KEY ("id"),
  CONSTRAINT "rooms_property_id_room_number_key" UNIQUE ("property_id", "room_number"),
  CONSTRAINT "rooms_discount_check" CHECK (((discount >= (0)::numeric) AND (discount <= (100)::numeric))),
  CONSTRAINT "rooms_floor_check" CHECK ((floor >= 0)),
  CONSTRAINT "rooms_status_check" CHECK (((status)::text = ANY ((ARRAY['AVAILABLE'::character varying, 'OCCUPIED'::character varying, 'MAINTENANCE'::character varying, 'OUT_OF_ORDER'::character varying, 'CLEANING'::character varying])::text[])))
);

ALTER TABLE "public"."rooms"
  ADD CONSTRAINT "rooms_property_id_fkey"
  FOREIGN KEY ("property_id")
  REFERENCES "public"."properties_admin" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."rooms"
  ADD CONSTRAINT "rooms_room_type_id_fkey"
  FOREIGN KEY ("room_type_id")
  REFERENCES "public"."room_types" ("id")
  ON DELETE CASCADE;

-- Table: "public"."services"
CREATE TABLE IF NOT EXISTS "public"."services" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "icon" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'template1'::character varying,
  "image_url" TEXT,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."services" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."staging_kot_tickets"
CREATE TABLE IF NOT EXISTS "public"."staging_kot_tickets" (
  "id" UUID,
  "restaurant_id" UUID,
  "order_id" UUID,
  "department_id" UUID,
  "kot_number" VARCHAR(30),
  "token_number" INTEGER,
  "table_number" VARCHAR(20),
  "section_name" VARCHAR(100),
  "order_type" VARCHAR(30),
  "customer_name" VARCHAR(200),
  "covers" INTEGER,
  "items" JSONB,
  "total_items" INTEGER,
  "status" VARCHAR(30),
  "printed_at" TIMESTAMPTZ,
  "acknowledged_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ,
  "ready_at" TIMESTAMPTZ,
  "served_at" TIMESTAMPTZ,
  "expected_ready_at" TIMESTAMPTZ,
  "created_by" UUID,
  "acknowledged_by" UUID,
  "prepared_by" UUID,
  "printer_id" UUID,
  "is_reprint" BOOLEAN,
  "reprint_count" INTEGER,
  "last_reprint_at" TIMESTAMPTZ,
  "notes" TEXT,
  "priority" VARCHAR(20),
  "created_at" TIMESTAMPTZ,
  "updated_at" TIMESTAMPTZ,
  "ticket_type" VARCHAR(20),
  "cancel_reason" VARCHAR(200),
  "cancel_notes" TEXT,
  "cancelled_by" UUID,
  "original_kot_id" UUID
);


-- Table: "public"."swipe_cards"
CREATE TABLE IF NOT EXISTS "public"."swipe_cards" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "image_url" TEXT NOT NULL,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'template1'::character varying,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."swipe_cards" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."table_printers"
CREATE TABLE IF NOT EXISTS "public"."table_printers" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "table_id" UUID NOT NULL,
  "table_printer_id" UUID,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "bill_printer_id" UUID,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."table_printers"
  ADD CONSTRAINT "table_printers_bill_printer_id_fkey"
  FOREIGN KEY ("bill_printer_id")
  REFERENCES "public"."printers" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."table_printers"
  ADD CONSTRAINT "table_printers_printer_id_fkey"
  FOREIGN KEY ("table_printer_id")
  REFERENCES "public"."printers" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."table_printers"
  ADD CONSTRAINT "table_printers_table_id_fkey"
  FOREIGN KEY ("table_id")
  REFERENCES "public"."restaurant_tables" ("id")
  ON DELETE CASCADE;

-- Table: "public"."tax_reduction_modifications"
CREATE TABLE IF NOT EXISTS "public"."tax_reduction_modifications" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "session_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "original_subtotal" NUMERIC(12,2) NOT NULL,
  "original_tax_amount" NUMERIC(12,2) NOT NULL,
  "original_discount_amount" NUMERIC(12,2) DEFAULT 0.00,
  "original_total_amount" NUMERIC(12,2) NOT NULL,
  "original_items" JSONB NOT NULL,
  "original_tax_breakdown" JSONB DEFAULT '[]'::jsonb,
  "modified_subtotal" NUMERIC(12,2) NOT NULL,
  "modified_tax_amount" NUMERIC(12,2) NOT NULL,
  "modified_discount_amount" NUMERIC(12,2) DEFAULT 0.00,
  "modified_total_amount" NUMERIC(12,2) NOT NULL,
  "modified_items" JSONB NOT NULL,
  "modified_tax_breakdown" JSONB DEFAULT '[]'::jsonb,
  "modification_type" VARCHAR(30) NOT NULL,
  "items_removed" JSONB DEFAULT '[]'::jsonb,
  "discount_applied" NUMERIC(12,2) DEFAULT 0.00,
  "discount_percentage" NUMERIC(5,2) DEFAULT 0.00,
  "tax_reduction_amount" NUMERIC(12,2) NOT NULL,
  "modified_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "modified_by" UUID NOT NULL,
  "is_rolled_back" BOOLEAN DEFAULT false,
  "rolled_back_at" TIMESTAMPTZ,
  "rolled_back_by" UUID,
  PRIMARY KEY ("id"),
  CONSTRAINT "tax_reduction_modifications_modification_type_check" CHECK (((modification_type)::text = ANY ((ARRAY['ITEM_REMOVAL'::character varying, 'DISCOUNT_ADDED'::character varying, 'COMBINED'::character varying])::text[])))
);

ALTER TABLE "public"."tax_reduction_modifications"
  ADD CONSTRAINT "tax_reduction_modifications_modified_by_fkey"
  FOREIGN KEY ("modified_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."tax_reduction_modifications"
  ADD CONSTRAINT "tax_reduction_modifications_order_id_fkey"
  FOREIGN KEY ("order_id")
  REFERENCES "public"."pos_orders" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."tax_reduction_modifications"
  ADD CONSTRAINT "tax_reduction_modifications_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id")
  REFERENCES "public"."restaurants" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."tax_reduction_modifications"
  ADD CONSTRAINT "tax_reduction_modifications_rolled_back_by_fkey"
  FOREIGN KEY ("rolled_back_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."tax_reduction_modifications"
  ADD CONSTRAINT "tax_reduction_modifications_session_id_fkey"
  FOREIGN KEY ("session_id")
  REFERENCES "public"."tax_reduction_sessions" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."tax_reduction_modifications" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."tax_reduction_sessions"
CREATE TABLE IF NOT EXISTS "public"."tax_reduction_sessions" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "session_number" VARCHAR(50) NOT NULL,
  "month" INTEGER,
  "year" INTEGER,
  "restaurant_ids" UUID[] NOT NULL,
  "target_reduction_amount" NUMERIC(12,2) NOT NULL,
  "actual_reduction_amount" NUMERIC(12,2) DEFAULT 0.00,
  "original_total_gst" NUMERIC(12,2) DEFAULT 0.00,
  "modified_total_gst" NUMERIC(12,2) DEFAULT 0.00,
  "total_orders_modified" INTEGER DEFAULT 0,
  "total_items_removed" INTEGER DEFAULT 0,
  "total_discounts_applied" INTEGER DEFAULT 0,
  "strategy" VARCHAR(30) NOT NULL,
  "status" VARCHAR(30) DEFAULT 'PENDING'::character varying,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  "started_at" TIMESTAMPTZ,
  "completed_at" TIMESTAMPTZ,
  "rolled_back_at" TIMESTAMPTZ,
  "notes" TEXT,
  "error_message" TEXT,
  "last_processed_order_id" UUID,
  "current_batch" INTEGER DEFAULT 0,
  "batch_size" INTEGER DEFAULT 50,
  "total_orders_processed" INTEGER DEFAULT 0,
  "failed_orders_count" INTEGER DEFAULT 0,
  "start_date" DATE,
  "end_date" DATE,
  PRIMARY KEY ("id"),
  CONSTRAINT "tax_reduction_sessions_session_number_key" UNIQUE ("session_number"),
  CONSTRAINT "tax_reduction_sessions_month_check" CHECK (((month >= 1) AND (month <= 12))),
  CONSTRAINT "tax_reduction_sessions_status_check" CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'IN_PROGRESS'::character varying, 'COMPLETED'::character varying, 'FAILED'::character varying, 'ROLLED_BACK'::character varying])::text[]))),
  CONSTRAINT "tax_reduction_sessions_strategy_check" CHECK (((strategy)::text = ANY ((ARRAY['ITEM_REMOVAL'::character varying, 'DISCOUNT'::character varying, 'COMBINED'::character varying, 'CUSTOM'::character varying])::text[]))),
  CONSTRAINT "tax_reduction_sessions_target_reduction_amount_check" CHECK ((target_reduction_amount > (0)::numeric)),
  CONSTRAINT "tax_reduction_sessions_year_check" CHECK (((year >= 2020) AND (year <= 2100)))
);

ALTER TABLE "public"."tax_reduction_sessions"
  ADD CONSTRAINT "tax_reduction_sessions_created_by_fkey"
  FOREIGN KEY ("created_by")
  REFERENCES "public"."users" ("id");
ALTER TABLE "public"."tax_reduction_sessions"
  ADD CONSTRAINT "tax_reduction_sessions_last_processed_order_id_fkey"
  FOREIGN KEY ("last_processed_order_id")
  REFERENCES "public"."pos_orders" ("id");
ALTER TABLE "public"."tax_reduction_sessions" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."team_members"
CREATE TABLE IF NOT EXISTS "public"."team_members" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" TEXT NOT NULL,
  "position" TEXT NOT NULL,
  "experience" TEXT,
  "specialty" TEXT,
  "bio" TEXT,
  "image_url" TEXT,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "template" VARCHAR(50) DEFAULT 'template1'::character varying,
  PRIMARY KEY ("id")
);

ALTER TABLE "public"."team_members" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."template_gallery"
CREATE TABLE IF NOT EXISTS "public"."template_gallery" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "template_id" VARCHAR(50) DEFAULT 't1'::character varying NOT NULL,
  "page_name" VARCHAR(100) NOT NULL,
  "section_name" VARCHAR(100) NOT NULL,
  "title" VARCHAR(255),
  "description" TEXT,
  "image_url" TEXT NOT NULL,
  "alt_text" VARCHAR(255),
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id")
);


-- Table: "public"."template_services"
CREATE TABLE IF NOT EXISTS "public"."template_services" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "template_id" VARCHAR(50) DEFAULT 't1'::character varying NOT NULL,
  "page_name" VARCHAR(100) NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "icon" VARCHAR(100),
  "image_url" TEXT,
  "link_url" VARCHAR(255),
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id")
);


-- Table: "public"."template_testimonials"
CREATE TABLE IF NOT EXISTS "public"."template_testimonials" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "template_id" VARCHAR(50) DEFAULT 't1'::character varying NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "position" VARCHAR(255),
  "company" VARCHAR(255),
  "testimonial" TEXT NOT NULL,
  "avatar_url" TEXT,
  "rating" INTEGER DEFAULT 5,
  "display_order" INTEGER DEFAULT 0,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY ("id")
);


-- Table: "public"."templates"
CREATE TABLE IF NOT EXISTS "public"."templates" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "is_active" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  PRIMARY KEY ("id")
);


-- Table: "public"."transactions"
CREATE TABLE IF NOT EXISTS "public"."transactions" (
  "id" UUID DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" UUID,
  "customer_id" UUID NOT NULL,
  "provider" VARCHAR(50) NOT NULL,
  "provider_payment_id" VARCHAR(255),
  "provider_order_id" VARCHAR(255),
  "amount" NUMERIC(12,2) NOT NULL,
  "currency" VARCHAR(10) DEFAULT 'INR'::character varying NOT NULL,
  "status" VARCHAR(50) DEFAULT 'pending'::character varying NOT NULL,
  "meta" JSONB,
  "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
  "deduction_amount" NUMERIC(12,2) DEFAULT 0.00 NOT NULL,
  "parent_transaction_id" UUID,
  "marketplace_payment_id" VARCHAR(255),
  "marketplace_payment_link" TEXT,
  "marketplace_payment_status" VARCHAR(50),
  "marketplace_name" VARCHAR(50),
  PRIMARY KEY ("id"),
  CONSTRAINT "transactions_deduction_amount_check" CHECK ((deduction_amount >= (0)::numeric))
);

ALTER TABLE "public"."transactions"
  ADD CONSTRAINT "transactions_customer_id_fkey"
  FOREIGN KEY ("customer_id")
  REFERENCES "public"."customers" ("id")
  ON DELETE CASCADE;
ALTER TABLE "public"."transactions"
  ADD CONSTRAINT "transactions_parent_transaction_id_fkey"
  FOREIGN KEY ("parent_transaction_id")
  REFERENCES "public"."transactions" ("id")
  ON DELETE SET NULL;
ALTER TABLE "public"."transactions" ENABLE ROW LEVEL SECURITY;

-- Table: "public"."users"


ALTER TABLE "public"."users"
  ADD CONSTRAINT "users_role_id_fkey"
  FOREIGN KEY ("role_id")
  REFERENCES "public"."roles" ("id");


-- ══════════════════════════════════════════════════════════
-- VIEWS
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE VIEW "public"."v_table_printer_assignments" AS
 SELECT tp.table_id,
    tp.table_printer_id,
    tp.bill_printer_id,
    kp.name AS kot_printer_name,
    kp.printer_type AS kot_printer_type,
    bp.name AS bill_printer_name,
    bp.printer_type AS bill_printer_type,
        CASE
            WHEN ((tp.table_printer_id IS NOT NULL) AND (tp.bill_printer_id IS NOT NULL)) THEN 'BOTH'::text
            WHEN (tp.table_printer_id IS NOT NULL) THEN 'KOT_ONLY'::text
            WHEN (tp.bill_printer_id IS NOT NULL) THEN 'BILL_ONLY'::text
            ELSE 'NONE'::text
        END AS assignment_type
   FROM ((table_printers tp
     LEFT JOIN printers kp ON ((tp.table_printer_id = kp.id)))
     LEFT JOIN printers bp ON ((tp.bill_printer_id = bp.id)));


-- ══════════════════════════════════════════════════════════
-- FUNCTIONS & PROCEDURES
-- ══════════════════════════════════════════════════════════
-- Function: public.add_default_cancel_reasons
CREATE OR REPLACE FUNCTION public.add_default_cancel_reasons(p_restaurant_id uuid)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO public.cancel_reasons (restaurant_id, reason_text, reason_type, display_order)
    VALUES
        (p_restaurant_id, 'Customer changed mind', 'CUSTOMER', 1),
        (p_restaurant_id, 'Item not available', 'KITCHEN', 2),
        (p_restaurant_id, 'Wrong item ordered', 'CUSTOMER', 3),
        (p_restaurant_id, 'Long wait time', 'CUSTOMER', 4),
        (p_restaurant_id, 'Quality issue', 'KITCHEN', 5),
        (p_restaurant_id, 'Duplicate order', 'SYSTEM', 6),
        (p_restaurant_id, 'Customer left', 'CUSTOMER', 7),
        (p_restaurant_id, 'Other', 'GENERAL', 99)
    ON CONFLICT DO NOTHING;
END;
$function$
;

-- Function: public.allocate_rooms
CREATE OR REPLACE FUNCTION public.allocate_rooms(p_property_id uuid, p_room_type_id uuid, p_rooms_needed integer, p_check_in_date date, p_check_out_date date, p_customer_id uuid, p_rate numeric, p_guests integer DEFAULT 2, p_special_requests text DEFAULT NULL::text, p_check_in_time time without time zone DEFAULT '14:00:00'::time without time zone, p_check_out_time time without time zone DEFAULT '12:00:00'::time without time zone)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    available_rooms UUID[];
    allocated_rooms JSON[] := '{}';
    room_record JSON;
    booking_uuid UUID;
    i INTEGER := 0;
    customer_name TEXT;
    customer_email TEXT;
    customer_phone TEXT;
BEGIN
    -- Validate input parameters
    IF p_rooms_needed <= 0 THEN
        RAISE EXCEPTION 'Number of rooms needed must be greater than 0';
    END IF;
    
    IF p_check_in_date >= p_check_out_date THEN
        RAISE EXCEPTION 'Check-in date must be before check-out date';
    END IF;
    
    -- Get customer details
    SELECT name, email, contact INTO customer_name, customer_email, customer_phone
    FROM customers WHERE id = p_customer_id;
    
    IF customer_name IS NULL THEN
        RAISE EXCEPTION 'Customer not found';
    END IF;
    
    -- Find available rooms
    SELECT ARRAY_AGG(r.id ORDER BY r.room_number) INTO available_rooms
    FROM rooms r
    WHERE r.property_id = p_property_id
      AND r.room_type_id = p_room_type_id
      AND r.is_active = true
      AND r.status = 'AVAILABLE'
      AND r.id NOT IN (
          SELECT rb.room_id
          FROM room_bookings rb
          WHERE rb.room_id = r.id
            AND rb.status NOT IN ('cancelled', 'checked_out')
            AND (
                (rb.check_in_date <= p_check_in_date AND rb.check_out_date > p_check_in_date)
                OR (rb.check_in_date < p_check_out_date AND rb.check_out_date >= p_check_out_date)
                OR (rb.check_in_date >= p_check_in_date AND rb.check_out_date <= p_check_out_date)
            )
      );
    
    -- Check availability
    IF available_rooms IS NULL OR array_length(available_rooms, 1) < p_rooms_needed THEN
        RAISE EXCEPTION 'Not enough available rooms. Requested: %, Available: %', 
            p_rooms_needed, COALESCE(array_length(available_rooms, 1), 0);
    END IF;
    
    -- Generate booking ID
    booking_uuid := gen_random_uuid();
    
    -- Allocate rooms
    FOR i IN 1..p_rooms_needed LOOP
        INSERT INTO room_bookings (
            booking_id,
            room_id,
            room_type_id,
            customer_id,
            guest_name,
            guest_email,
            guest_phone,
            check_in_date,
            check_out_date,
            check_in_time,
            check_out_time,
            adults,
            rate,
            special_requests,
            status,
            room_number,
            room_type,
            property_name
        ) VALUES (
            booking_uuid,
            available_rooms[i],
            p_room_type_id,
            p_customer_id,
            customer_name,
            customer_email,
            customer_phone,
            p_check_in_date,
            p_check_out_date,
            p_check_in_time,
            p_check_out_time,
            p_guests,
            p_rate,
            p_special_requests,
            'confirmed',
            (SELECT room_number FROM rooms WHERE id = available_rooms[i]),
            (SELECT name FROM room_types WHERE id = p_room_type_id),
            (SELECT name FROM properties WHERE id = p_property_id)
        );
        
        -- Build response
        SELECT json_build_object(
            'booking_id', booking_uuid,
            'room_booking_id', rb.id,
            'room_id', rb.room_id,
            'room_number', rb.room_number,
            'room_type', rb.room_type,
            'property_name', rb.property_name,
            'check_in_date', rb.check_in_date,
            'check_out_date', rb.check_out_date,
            'rate', rb.rate
        ) INTO room_record
        FROM room_bookings rb
        WHERE rb.room_id = available_rooms[i] 
        AND rb.customer_id = p_customer_id
        AND rb.booking_id = booking_uuid
        ORDER BY rb.id DESC
        LIMIT 1;
        
        allocated_rooms := allocated_rooms || room_record;
    END LOOP;
    
    RETURN array_to_json(allocated_rooms);
    
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Room allocation failed: %', SQLERRM;
END;
$function$
;

-- Function: public.assign_invoice_number_with_grouping
CREATE OR REPLACE FUNCTION public.assign_invoice_number_with_grouping()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$DECLARE
  booking_record RECORD;
  existing_invoice VARCHAR(50);
  v_master_id UUID;
  v_next_inv VARCHAR(50);
  time_window_seconds INTEGER := 60; -- 1 minutes
  retry_count INTEGER := 0;
  v_cache_key TEXT;
BEGIN
  -- Resolve master_property_id
  SELECT
    rb.customer_id,
    rb.check_in_date,
    rb.check_out_date,
    rb.created_at,
    rb.id AS booking_id,
    pa.master_property_id
  INTO booking_record
  FROM public.room_bookings rb
  LEFT JOIN public.rooms rm ON rm.id = rb.room_id
  LEFT JOIN public.properties_admin pa ON pa.id = rm.property_id
  WHERE rb.id = NEW.booking_id
  LIMIT 1;

  IF booking_record IS NOT NULL THEN
    NEW.master_property_id := booking_record.master_property_id;
  END IF;

  IF booking_record IS NULL OR booking_record.master_property_id IS NULL THEN
    NEW.invoice_number := COALESCE(NEW.invoice_number, generate_room_invoice_number());
    RETURN NEW;
  END IF;

  v_master_id := booking_record.master_property_id;
  
  -- SANITIZED CACHE KEY (Prefix with 'm' and 'c' to fix 42602)
  v_cache_key := 'invoice_group.m' || REPLACE(v_master_id::text, '-', '_') || '.c' || REPLACE(booking_record.customer_id::text, '-', '_');

  -- Transaction-level advisory lock to serialize group lookups
  PERFORM pg_advisory_xact_lock(hashtext('invoice_group_' || v_master_id::varchar || '_' || booking_record.customer_id::varchar));

  -- CHECK TRANSACTION-LOCAL CACHE
  BEGIN
    existing_invoice := current_setting(v_cache_key, true);
  EXCEPTION WHEN OTHERS THEN
    existing_invoice := NULL;
  END;

  IF existing_invoice IS NULL OR existing_invoice = '' THEN
    SELECT rb2.invoice_number INTO existing_invoice
    FROM public.room_billing rb2
    INNER JOIN public.room_bookings rb ON rb.id = rb2.booking_id
    WHERE rb2.invoice_number IS NOT NULL
      AND rb2.master_property_id = v_master_id
      AND rb.customer_id = booking_record.customer_id
      AND rb.check_in_date = booking_record.check_in_date
      AND rb.check_out_date = booking_record.check_out_date
      AND ABS(EXTRACT(EPOCH FROM (rb.created_at - booking_record.created_at))) <= time_window_seconds
      AND rb2.id != NEW.id
    ORDER BY rb2.created_at ASC
    LIMIT 1;
  END IF;

  IF existing_invoice IS NOT NULL THEN
    NEW.invoice_number := existing_invoice;
  ELSE
    LOOP
      v_next_inv := generate_next_invoice_number(v_master_id);
      
      IF NOT EXISTS (SELECT 1 FROM public.room_billing WHERE master_property_id = v_master_id AND invoice_number = v_next_inv) AND
         NOT EXISTS (SELECT 1 FROM public.property_billing WHERE master_property_id = v_master_id AND invoice_number = v_next_inv) THEN
        NEW.invoice_number := v_next_inv;
        
        -- STORE IN TRANSACTION CACHE
        PERFORM set_config(v_cache_key, NEW.invoice_number, true);
        
        EXIT;
      END IF;
      
      retry_count := retry_count + 1;
      IF retry_count >= 10 THEN
        RAISE EXCEPTION 'Failed to generate a unique room invoice number after 10 retries';
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;$function$
;

-- Function: public.assign_property_invoice_number
CREATE OR REPLACE FUNCTION public.assign_property_invoice_number()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_master_id UUID;
  v_next_inv VARCHAR(50);
  retry_count INTEGER := 0;
BEGIN
  -- Only assign if invoice_number is NULL
  IF NEW.invoice_number IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- Resolve master_property_id from booking → property → master
  SELECT pa.master_property_id INTO v_master_id
  FROM public.property_bookings pb
  JOIN public.properties_admin pa ON pa.id = pb.property_id
  WHERE pb.id = NEW.booking_id;

  -- Auto-populate master_property_id on the billing row
  NEW.master_property_id := v_master_id;

  -- If no master, fallback to old sequence
  IF v_master_id IS NULL THEN
    NEW.invoice_number := generate_property_invoice_number();
    RETURN NEW;
  END IF;

  -- Generate from master counter with collision-checking loop
  LOOP
    v_next_inv := generate_next_invoice_number(v_master_id);
    
    -- Check for conflicts directly
    IF NOT EXISTS (SELECT 1 FROM public.room_billing WHERE master_property_id = v_master_id AND invoice_number = v_next_inv) AND
       NOT EXISTS (SELECT 1 FROM public.property_billing WHERE master_property_id = v_master_id AND invoice_number = v_next_inv) THEN
      NEW.invoice_number := v_next_inv;
      EXIT;
    END IF;
    
    retry_count := retry_count + 1;
    IF retry_count >= 10 THEN
      RAISE EXCEPTION 'Failed to generate a unique property invoice number after 10 retries';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$function$
;

-- Function: public.bulk_import_bill
CREATE OR REPLACE FUNCTION public.bulk_import_bill(p_restaurant_id uuid, p_bill_data jsonb, p_current_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_order_id UUID;
    v_bill_id UUID;
    v_kot_id UUID;
    v_payment_id UUID;

    v_table_id UUID;
    v_table_number VARCHAR(50);
    v_department_id UUID;

    v_order_number VARCHAR(50);
    v_kot_number VARCHAR(50);
    v_bill_number VARCHAR(50);
    v_date_str VARCHAR(8);

    v_next_order_num INTEGER;
    v_next_kot_num INTEGER;
    v_next_bill_num INTEGER;

    v_item JSONB;
    v_result JSONB;

    -- CALCULATED VALUES
    v_subtotal DECIMAL := 0;
    v_tax DECIMAL := 0;
    v_discount DECIMAL := 0;
    v_service_charge DECIMAL := 0;
    v_round_off DECIMAL := 0;
    v_total DECIMAL := 0;
BEGIN

------------------------------------------------
-- DATE
------------------------------------------------
v_date_str := to_char(
  COALESCE((p_bill_data->>'created_at')::timestamp, NOW()),
  'YYYYMMDD'
);

------------------------------------------------
-- ORDER NUMBER
------------------------------------------------
SELECT COALESCE(
    MAX(CAST(split_part(order_number,'-',3) AS INT)),0
)+1 INTO v_next_order_num
FROM pos_orders
WHERE restaurant_id = p_restaurant_id
AND order_number LIKE 'ORD-'||v_date_str||'-%';

v_order_number :=
'ORD-'||v_date_str||'-'||LPAD(v_next_order_num::TEXT,3,'0');

------------------------------------------------
-- KOT NUMBER
------------------------------------------------
SELECT COALESCE(
    MAX(CAST(split_part(kot_number,'-',3) AS INT)),0
)+1 INTO v_next_kot_num
FROM kot_tickets
WHERE restaurant_id = p_restaurant_id
AND kot_number LIKE 'KOT-'||v_date_str||'-%';

v_kot_number :=
'KOT-'||v_date_str||'-'||LPAD(v_next_kot_num::TEXT,3,'0');

------------------------------------------------
-- BILL NUMBER
------------------------------------------------
SELECT COALESCE(
    MAX(CAST(split_part(bill_number,'-',3) AS INT)),0
)+1 INTO v_next_bill_num
FROM pos_bills
WHERE restaurant_id = p_restaurant_id
AND bill_number LIKE 'BILL-'||v_date_str||'-%';

v_bill_number :=
COALESCE(
  p_bill_data->>'bill_number',
  'BILL-'||v_date_str||'-'||LPAD(v_next_bill_num::TEXT,4,'0')
);

------------------------------------------------
-- TABLE
------------------------------------------------
IF p_bill_data->>'table_id' IS NOT NULL THEN
  v_table_id := (p_bill_data->>'table_id')::UUID;

  SELECT table_number INTO v_table_number
  FROM restaurant_tables
  WHERE id = v_table_id
  AND restaurant_id = p_restaurant_id;

ELSIF p_bill_data->>'table_number' IS NOT NULL THEN
  v_table_number := p_bill_data->>'table_number';

  SELECT id INTO v_table_id
  FROM restaurant_tables
  WHERE restaurant_id = p_restaurant_id
  AND table_number = v_table_number
  LIMIT 1;
END IF;

------------------------------------------------
-- DEPARTMENT
------------------------------------------------
SELECT id INTO v_department_id
FROM kitchen_departments
WHERE restaurant_id = p_restaurant_id
AND is_active = true
ORDER BY name
LIMIT 1;

------------------------------------------------
-- AUTO CALCULATIONS
------------------------------------------------
FOR v_item IN
SELECT * FROM jsonb_array_elements(p_bill_data->'items')
LOOP
  v_subtotal :=
  v_subtotal +
  ((v_item->>'unit_price')::DECIMAL *
   COALESCE((v_item->>'quantity')::DECIMAL,1));
END LOOP;

v_discount :=
COALESCE((p_bill_data->>'discount_amount')::DECIMAL,0);

v_tax :=
COALESCE((p_bill_data->>'tax_amount')::DECIMAL,0);

v_service_charge :=
COALESCE((p_bill_data->>'service_charge')::DECIMAL,0);

v_round_off :=
COALESCE((p_bill_data->>'round_off')::DECIMAL,0);

v_total :=
v_subtotal
- v_discount
+ v_tax
+ v_service_charge
+ v_round_off;

------------------------------------------------
-- CREATE ORDER
------------------------------------------------
INSERT INTO pos_orders(
 id, restaurant_id, order_number,
 table_id, order_type, status,
 customer_name, customer_phone,
 subtotal, tax_amount, service_charge,
 discount_amount, round_off,
 tax_breakdown, total_amount,
 created_by, confirmed_by, served_by,
 created_at, completed_at,
 confirmed_at, served_time
)
VALUES(
 gen_random_uuid(),
 p_restaurant_id,
 v_order_number,
 v_table_id,
 COALESCE(p_bill_data->>'order_type','DINE_IN'),
 'COMPLETED',
 p_bill_data->>'customer_name',
 p_bill_data->>'customer_phone',
 v_subtotal,
 v_tax,
 v_service_charge,
 v_discount,
 v_round_off,
 p_bill_data->'tax_breakdown',
 v_total,
 p_current_user_id,
 p_current_user_id,
 p_current_user_id,
 (p_bill_data->>'created_at')::timestamp,
 (p_bill_data->>'created_at')::timestamp,
 (p_bill_data->>'created_at')::timestamp,
 (p_bill_data->>'created_at')::timestamp
)
RETURNING id INTO v_order_id;

------------------------------------------------
-- ORDER ITEMS
------------------------------------------------
FOR v_item IN
SELECT * FROM jsonb_array_elements(p_bill_data->'items')
LOOP
DECLARE
 v_item_id UUID;
 v_qty DECIMAL;
 v_price DECIMAL;
 v_line DECIMAL;
BEGIN

 v_qty := COALESCE((v_item->>'quantity')::DECIMAL,1);
 v_price := (v_item->>'unit_price')::DECIMAL;
 v_line := v_qty * v_price;

 SELECT id INTO v_item_id
 FROM menu_items
 WHERE restaurant_id = p_restaurant_id
 AND LOWER(name)=LOWER(v_item->>'item_name')
 LIMIT 1;

 INSERT INTO pos_order_items(
  order_id,item_id,item_name,
  quantity,unit_price,
  line_total,tax_amount,
  total_amount,department_id,
  status,created_at,served_at
 )
 VALUES(
  v_order_id,
  v_item_id,
  v_item->>'item_name',
  v_qty,
  v_price,
  v_line,
  COALESCE((v_item->>'tax_amount')::DECIMAL,0),
  v_line + COALESCE((v_item->>'tax_amount')::DECIMAL,0),
  v_department_id,
  'SERVED',
  (p_bill_data->>'created_at')::timestamp,
  (p_bill_data->>'created_at')::timestamp
 );

END;
END LOOP;

------------------------------------------------
-- BILL
------------------------------------------------
INSERT INTO pos_bills(
 id,restaurant_id,order_id,
 bill_number,invoice_number,
 table_number,
 subtotal,tax_amount,
 service_charge,discount_amount,
 round_off,tax_breakdown,
 total_amount,paid_amount,
 payment_status,bill_status,
 billed_by,created_at,updated_at
)
VALUES(
 gen_random_uuid(),
 p_restaurant_id,
 v_order_id,
 v_bill_number,
 v_bill_number,
 v_table_number,
 v_subtotal,
 v_tax,
 v_service_charge,
 v_discount,
 v_round_off,
 p_bill_data->'tax_breakdown',
 v_total,
 v_total,
 'PAID',
 'SETTLED',
 p_current_user_id,
 (p_bill_data->>'created_at')::timestamp,
 (p_bill_data->>'created_at')::timestamp
)
RETURNING id INTO v_bill_id;

------------------------------------------------
-- PAYMENT
------------------------------------------------
INSERT INTO pos_payments(
 bill_id,restaurant_id,
 payment_method,amount,
 status,received_by,created_at
)
VALUES(
 v_bill_id,
 p_restaurant_id,
 COALESCE(p_bill_data->>'payment_mode','CASH'),
 v_total,
 'SUCCESS',
 p_current_user_id,
 (p_bill_data->>'created_at')::timestamp
)
RETURNING id INTO v_payment_id;

------------------------------------------------
-- KOT
------------------------------------------------
INSERT INTO kot_tickets(
 id,restaurant_id,order_id,
 department_id,kot_number,
 table_number,order_type,
 status,items,total_items,
 created_at,served_at
)
VALUES(
 gen_random_uuid(),
 p_restaurant_id,
 v_order_id,
 v_department_id,
 v_kot_number,
 v_table_number,
 COALESCE(p_bill_data->>'order_type','DINE_IN'),
 'SERVED',
 p_bill_data->'items',
 jsonb_array_length(p_bill_data->'items'),
 (p_bill_data->>'created_at')::timestamp,
 (p_bill_data->>'created_at')::timestamp
)
RETURNING id INTO v_kot_id;

------------------------------------------------
-- RETURN
------------------------------------------------
RETURN jsonb_build_object(
 'success',true,
 'order_id',v_order_id,
 'bill_id',v_bill_id,
 'kot_id',v_kot_id,
 'payment_id',v_payment_id,
 'subtotal',v_subtotal,
 'discount',v_discount,
 'tax',v_tax,
 'total',v_total
);

EXCEPTION
WHEN OTHERS THEN
 RAISE EXCEPTION
 'Bulk import failed: %',
 SQLERRM;
END;
$function$
;

-- Function: public.bulk_import_bill
CREATE OR REPLACE FUNCTION public.bulk_import_bill(p_restaurant_id uuid, p_bill_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_order_id UUID;
    v_bill_id UUID;
    v_kot_id UUID;
    v_payment_id UUID;
    v_cashier_id UUID;
    v_table_id UUID;
    v_department_id UUID;
    v_order_number VARCHAR(50);
    v_kot_number VARCHAR(50);
    v_date_str VARCHAR(8);
    v_next_order_num INTEGER;
    v_next_kot_num INTEGER;
    v_item JSONB;
    v_result JSONB;
BEGIN
    -- Extract date string from created_at (YYYYMMDD format)
    v_date_str := to_char((p_bill_data->>'created_at')::timestamp, 'YYYYMMDD');
    
    -- Generate Order Number: ORD-YYYYMMDD-XXX
    SELECT COALESCE(
        MAX(CAST(split_part(order_number, '-', 3) AS INTEGER)), 0
    ) + 1 INTO v_next_order_num
    FROM pos_orders 
    WHERE restaurant_id = p_restaurant_id 
    AND order_number LIKE 'ORD-' || v_date_str || '-%';
    
    v_order_number := 'ORD-' || v_date_str || '-' || LPAD(v_next_order_num::TEXT, 3, '0');
    
    -- Generate KOT Number: KOT-YYYYMMDD-XXX
    SELECT COALESCE(
        MAX(CAST(split_part(kot_number, '-', 3) AS INTEGER)), 0
    ) + 1 INTO v_next_kot_num
    FROM kot_tickets 
    WHERE kot_number LIKE 'KOT-' || v_date_str || '-%';
    
    v_kot_number := 'KOT-' || v_date_str || '-' || LPAD(v_next_kot_num::TEXT, 3, '0');
    
    -- Find or create cashier
    SELECT id INTO v_cashier_id
    FROM users 
    WHERE LOWER(first_name) = LOWER(split_part(p_bill_data->>'cashier_name', ' ', 1))
    AND (phone = p_bill_data->>'cashier_phone' OR p_bill_data->>'cashier_phone' IS NULL)
    LIMIT 1;
    
    -- Create cashier if not found
    IF v_cashier_id IS NULL THEN
        -- Get pos-cashier role
        DECLARE
            v_cashier_role_id UUID;
        BEGIN
            SELECT id INTO v_cashier_role_id FROM roles WHERE name = 'pos-cashier' LIMIT 1;
            
            INSERT INTO users (
                email, 
                first_name, 
                last_name, 
                phone, 
                role_id,
                created_at
            ) VALUES (
                LOWER(split_part(p_bill_data->>'cashier_name', ' ', 1)) || '@import.pos',
                split_part(p_bill_data->>'cashier_name', ' ', 1),
                COALESCE(split_part(p_bill_data->>'cashier_name', ' ', 2), ''),
                p_bill_data->>'cashier_phone',
                COALESCE(v_cashier_role_id, (SELECT id FROM roles WHERE name = 'Guest' LIMIT 1)),
                (p_bill_data->>'created_at')::timestamp
            ) RETURNING id INTO v_cashier_id;
        END;
    END IF;
    
    -- Find table by number
    SELECT id INTO v_table_id
    FROM restaurant_tables 
    WHERE restaurant_id = p_restaurant_id 
    AND table_number = p_bill_data->>'table_number'
    LIMIT 1;
    
    -- Get default department (Kitchen)
    SELECT id INTO v_department_id
    FROM kitchen_departments 
    WHERE restaurant_id = p_restaurant_id 
    AND LOWER(name) LIKE '%kitchen%'
    LIMIT 1;
    
    -- If no kitchen department, get first active department
    IF v_department_id IS NULL THEN
        SELECT id INTO v_department_id
        FROM kitchen_departments 
        WHERE restaurant_id = p_restaurant_id 
        AND is_active = true
        LIMIT 1;
    END IF;
    
    -- Create Order
    INSERT INTO pos_orders (
        id,
        restaurant_id,
        order_number,
        table_id,
        order_type,
        status,
        customer_name,
        customer_phone,
        subtotal,
        tax_amount,
        service_charge,
        discount_amount,
        total_amount,
        created_by,
        confirmed_by,
        served_by,
        created_at,
        completed_at,
        confirmed_at,
        served_time
    ) VALUES (
        gen_random_uuid(),
        p_restaurant_id,
        v_order_number,
        v_table_id,
        p_bill_data->>'order_type',
        'COMPLETED',
        p_bill_data->>'customer_name',
        p_bill_data->>'customer_phone',
        (p_bill_data->>'subtotal')::decimal,
        (p_bill_data->>'tax_amount')::decimal,
        (p_bill_data->>'service_charge')::decimal,
        (p_bill_data->>'discount_amount')::decimal,
        (p_bill_data->>'total_amount')::decimal,
        v_cashier_id,
        v_cashier_id,
        v_cashier_id,
        (p_bill_data->>'created_at')::timestamp,
        (p_bill_data->>'created_at')::timestamp,
        (p_bill_data->>'created_at')::timestamp,
        (p_bill_data->>'created_at')::timestamp
    ) RETURNING id INTO v_order_id;
    
    -- Create Order Items
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_bill_data->'items')
    LOOP
        -- Create a dummy menu item for historical data
        DECLARE
            v_dummy_item_id UUID;
            v_dummy_category_id UUID;
        BEGIN
            -- Get or create a "Historical Items" category
            SELECT id INTO v_dummy_category_id
            FROM menu_categories 
            WHERE restaurant_id = p_restaurant_id 
            AND name = 'Historical Items'
            LIMIT 1;
            
            IF v_dummy_category_id IS NULL THEN
                INSERT INTO menu_categories (
                    id,
                    restaurant_id,
                    name,
                    description,
                    display_order,
                    is_active,
                    created_at
                ) VALUES (
                    gen_random_uuid(),
                    p_restaurant_id,
                    'Historical Items',
                    'Items imported from historical bills',
                    999,
                    false,
                    (p_bill_data->>'created_at')::timestamp
                ) RETURNING id INTO v_dummy_category_id;
            END IF;
            
            -- Create dummy menu item
            INSERT INTO menu_items (
                id,
                restaurant_id,
                category_id,
                name,
                base_price,
                display_order,
                is_active,
                created_at
            ) VALUES (
                gen_random_uuid(),
                p_restaurant_id,
                v_dummy_category_id,
                v_item->>'item_name',
                (v_item->>'unit_price')::decimal,
                999,
                false,
                (p_bill_data->>'created_at')::timestamp
            ) RETURNING id INTO v_dummy_item_id;
            
            -- Insert order item with valid item_id
            INSERT INTO pos_order_items (
                order_id,
                item_id,
                item_name,
                quantity,
                unit_price,
                line_total,
                total_amount,
                department_id,
                status,
                served_at,
                created_at
            ) VALUES (
                v_order_id,
                v_dummy_item_id,
                v_item->>'item_name',
                (v_item->>'quantity')::decimal,
                (v_item->>'unit_price')::decimal,
                (v_item->>'total_amount')::decimal,
                (v_item->>'total_amount')::decimal,
                v_department_id,
                'SERVED',
                (p_bill_data->>'created_at')::timestamp,
                (p_bill_data->>'created_at')::timestamp
            );
        END;
    END LOOP;
    
    -- Create Bill
    INSERT INTO pos_bills (
        id,
        restaurant_id,
        order_id,
        bill_number,
        invoice_number,
        subtotal,
        total_amount,
        payment_status,
        bill_status,
        created_at
    ) VALUES (
        gen_random_uuid(),
        p_restaurant_id,
        v_order_id,
        p_bill_data->>'bill_number',
        COALESCE(p_bill_data->>'invoice_number', p_bill_data->>'bill_number'),
        (p_bill_data->>'subtotal')::decimal,
        (p_bill_data->>'total_amount')::decimal,
        'PAID',
        'SETTLED',
        (p_bill_data->>'created_at')::timestamp
    ) RETURNING id INTO v_bill_id;
    
    -- Create Payment
    INSERT INTO pos_payments (
        bill_id,
        restaurant_id,
        payment_method,
        amount,
        status,
        created_at
    ) VALUES (
        v_bill_id,
        p_restaurant_id,
        p_bill_data->>'payment_mode',
        (p_bill_data->>'paid_amount')::decimal,
        'SUCCESS',
        (p_bill_data->>'created_at')::timestamp
    ) RETURNING id INTO v_payment_id;
    
    -- Create KOT
    INSERT INTO kot_tickets (
        id,
        restaurant_id,
        order_id,
        department_id,
        kot_number,
        status,
        items,
        total_items,
        created_at,
        served_at
    ) VALUES (
        gen_random_uuid(),
        p_restaurant_id,
        v_order_id,
        v_department_id,
        v_kot_number,
        'SERVED',
        p_bill_data->'items',
        jsonb_array_length(p_bill_data->'items'),
        (p_bill_data->>'created_at')::timestamp,
        (p_bill_data->>'created_at')::timestamp
    ) RETURNING id INTO v_kot_id;
    
    -- Return result
    v_result := jsonb_build_object(
        'order_id', v_order_id,
        'order_number', v_order_number,
        'bill_id', v_bill_id,
        'kot_id', v_kot_id,
        'kot_number', v_kot_number,
        'cashier_id', v_cashier_id,
        'message', 'Bill imported successfully'
    );
    
    RETURN v_result;
    
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Bulk import failed: %', SQLERRM;
END;
$function$
;

-- Function: public.cleanup_generated_orders
CREATE OR REPLACE FUNCTION public.cleanup_generated_orders(p_restaurant_name text, p_start_date date, p_end_date date)
 RETURNS TABLE(orders_deleted integer, bills_deleted integer, payments_deleted integer)
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_restaurant_id UUID;
    v_order_count INTEGER;
    v_bill_count INTEGER;
    v_payment_count INTEGER;
BEGIN
    -- Get restaurant ID
    SELECT id INTO v_restaurant_id 
    FROM public.restaurants 
    WHERE name = p_restaurant_name 
    LIMIT 1;
    
    IF v_restaurant_id IS NULL THEN
        RAISE EXCEPTION 'Restaurant not found: %', p_restaurant_name;
    END IF;
    
    -- Count records to be deleted
    SELECT COUNT(*) INTO v_payment_count
    FROM pos_payments p
    JOIN pos_bills b ON p.bill_id = b.id
    JOIN pos_orders o ON b.order_id = o.id
    WHERE o.restaurant_id = v_restaurant_id
    AND o.order_time >= p_start_date
    AND o.order_time < p_end_date + INTERVAL '1 day';
    
    SELECT COUNT(*) INTO v_bill_count
    FROM pos_bills b
    JOIN pos_orders o ON b.order_id = o.id
    WHERE o.restaurant_id = v_restaurant_id
    AND o.order_time >= p_start_date
    AND o.order_time < p_end_date + INTERVAL '1 day';
    
    SELECT COUNT(*) INTO v_order_count
    FROM pos_orders
    WHERE restaurant_id = v_restaurant_id
    AND order_time >= p_start_date
    AND order_time < p_end_date + INTERVAL '1 day';
    
    -- Delete (cascade will handle related records)
    DELETE FROM pos_orders
    WHERE restaurant_id = v_restaurant_id
    AND order_time >= p_start_date
    AND order_time < p_end_date + INTERVAL '1 day';
    
    orders_deleted := v_order_count;
    bills_deleted := v_bill_count;
    payments_deleted := v_payment_count;
    
    RAISE NOTICE '🗑️ Deleted % orders, % bills, % payments', v_order_count, v_bill_count, v_payment_count;
    
    RETURN NEXT;
END;
$function$
;

-- Function: public.cleanup_old_logs
CREATE OR REPLACE FUNCTION public.cleanup_old_logs()
 RETURNS TABLE(deleted_logs bigint, deleted_audit_logs bigint)
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_deleted_logs BIGINT;
    v_deleted_audit BIGINT;
BEGIN
    -- Delete regular logs older than 60 days
    WITH deleted AS (
        DELETE FROM app_logs
        WHERE created_at < NOW() - INTERVAL '60 days'
        RETURNING 1
    )
    SELECT COUNT(*) INTO v_deleted_logs FROM deleted;

    -- Delete audit logs older than 365 days
    WITH deleted AS (
        DELETE FROM app_audit_logs
        WHERE created_at < NOW() - INTERVAL '365 days'
        RETURNING 1
    )
    SELECT COUNT(*) INTO v_deleted_audit FROM deleted;

    RETURN QUERY SELECT v_deleted_logs, v_deleted_audit;
END;
$function$
;

-- Function: public.commit_order_reduction_v3
CREATE OR REPLACE FUNCTION public.commit_order_reduction_v3(p_session_id uuid, p_order_id uuid, p_bill_id uuid, p_modified_items jsonb, p_removed_item_ids jsonb, p_bill_updates jsonb, p_audit_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_item JSONB;
    v_tax_entry JSONB;
    v_customer_paid NUMERIC;
    v_cgst NUMERIC := 0;
    v_sgst NUMERIC := 0;
    v_restaurant_id UUID;
    v_round_off NUMERIC;
    v_final_total NUMERIC;
    v_modification_id UUID;
    v_items_updated INTEGER := 0;
    v_items_deleted INTEGER := 0;
BEGIN
    -- ========================================
    -- STEP 0: FETCH CONTEXT
    -- ========================================
    SELECT restaurant_id INTO v_restaurant_id 
    FROM pos_orders 
    WHERE id = p_order_id;
    
    IF v_restaurant_id IS NULL THEN
        RAISE EXCEPTION 'Order not found: %', p_order_id;
    END IF;
    
    SELECT customer_paid INTO v_customer_paid 
    FROM pos_payments 
    WHERE bill_id = p_bill_id 
    LIMIT 1;

    -- ========================================
    -- STEP 1: EXTRACT CGST/SGST FROM TAX BREAKDOWN
    -- ========================================
    IF p_bill_updates->'tax_breakdown' IS NOT NULL THEN
        FOR v_tax_entry IN SELECT * FROM jsonb_array_elements(p_bill_updates->'tax_breakdown') 
        LOOP
            IF v_tax_entry->>'title' ILIKE '%CGST%' OR v_tax_entry->>'title' ILIKE '%Central%' THEN
                v_cgst := v_cgst + (v_tax_entry->>'amount')::NUMERIC;
            ELSIF v_tax_entry->>'title' ILIKE '%SGST%' OR v_tax_entry->>'title' ILIKE '%State%' THEN
                v_sgst := v_sgst + (v_tax_entry->>'amount')::NUMERIC;
            END IF;
        END LOOP;
    END IF;

    -- ========================================
    -- STEP 2: DELETE REMOVED ITEMS
    -- ========================================
    IF p_removed_item_ids IS NOT NULL AND jsonb_array_length(p_removed_item_ids) > 0 THEN
        WITH deleted AS (
            DELETE FROM pos_order_items 
            WHERE id = ANY(ARRAY(SELECT jsonb_array_elements_text(p_removed_item_ids)::UUID))
            RETURNING id
        )
        SELECT COUNT(*) INTO v_items_deleted FROM deleted;
    END IF;

    -- ========================================
    -- STEP 3: UPDATE MODIFIED ITEMS
    -- ========================================
    IF p_modified_items IS NOT NULL THEN
        FOR v_item IN SELECT * FROM jsonb_array_elements(p_modified_items) 
        LOOP
            UPDATE pos_order_items SET
                quantity = (v_item->>'quantity')::NUMERIC,
                line_total = (v_item->>'line_total')::NUMERIC,
                tax_amount = (v_item->>'tax_amount')::NUMERIC,
                cgst_amount = (v_item->>'cgst_amount')::NUMERIC,
                sgst_amount = (v_item->>'sgst_amount')::NUMERIC,
                total_amount = (v_item->>'total_amount')::NUMERIC,
                updated_at = NOW()
            WHERE id = (v_item->>'id')::UUID;
            
            v_items_updated := v_items_updated + 1;
        END LOOP;
    END IF;

    -- ========================================
    -- STEP 4: CALCULATE ROUNDING
    -- ========================================
    v_final_total := (p_bill_updates->>'total_amount')::NUMERIC;
    v_round_off := ROUND(v_final_total) - v_final_total;
    v_final_total := ROUND(v_final_total);

    -- ========================================
    -- STEP 5: UPDATE POS_ORDERS
    -- ========================================
    UPDATE pos_orders SET
        subtotal = (p_bill_updates->>'subtotal')::NUMERIC,
        tax_amount = (p_bill_updates->>'tax_amount')::NUMERIC,
        tax_breakdown = p_bill_updates->'tax_breakdown',
        discount_amount = (p_bill_updates->>'discount_amount')::NUMERIC,
        total_amount = v_final_total,
        round_off = v_round_off,
        cgst_amount = v_cgst,
        sgst_amount = v_sgst,
        updated_at = NOW()
    WHERE id = p_order_id;

    -- ========================================
    -- STEP 6: UPDATE POS_BILLS
    -- ========================================
    UPDATE pos_bills SET
        subtotal = (p_bill_updates->>'subtotal')::NUMERIC,
        tax_amount = (p_bill_updates->>'tax_amount')::NUMERIC,
        tax_breakdown = p_bill_updates->'tax_breakdown',
        discount_amount = (p_bill_updates->>'discount_amount')::NUMERIC,
        total_amount = v_final_total,
        round_off = v_round_off,
        paid_amount = v_final_total,
        due_amount = 0,
        cgst_amount = v_cgst,
        sgst_amount = v_sgst,
        updated_at = NOW()
    WHERE id = p_bill_id;

    -- ========================================
    -- STEP 7: UPDATE PAYMENTS
    -- ========================================
    UPDATE pos_payments SET
        amount = v_final_total,
        return_to_customer = GREATEST(0, COALESCE(v_customer_paid, v_final_total) - v_final_total),
        updated_at = NOW()
    WHERE bill_id = p_bill_id;

    -- ========================================
    -- STEP 8: INSERT AUDIT LOG
    -- ========================================
    INSERT INTO tax_reduction_modifications (
        session_id,
        order_id,
        restaurant_id,
        modification_type,
        tax_reduction_amount,
        discount_applied,
        discount_percentage,
        items_removed,
        original_items,
        modified_items,
        original_subtotal,
        original_tax_amount,
        original_discount_amount,
        original_total_amount,
        original_tax_breakdown,
        modified_subtotal,
        modified_tax_amount,
        modified_discount_amount,
        modified_total_amount,
        modified_tax_breakdown,
        modified_by,
        modified_at
    ) VALUES (
        p_session_id,
        p_order_id,
        v_restaurant_id,
        COALESCE(p_audit_data->>'modification_type', 'COMBINED'),
        (p_audit_data->>'tax_reduction_amount')::NUMERIC,
        (p_audit_data->>'discount_applied')::NUMERIC,
        (p_audit_data->>'discount_percentage')::NUMERIC,
        p_audit_data->'items_removed',  -- ✅ Changed from ::INTEGER to JSONB (same as original_items)
        p_audit_data->'original_items',
        p_modified_items,
        (p_audit_data->>'original_subtotal')::NUMERIC,
        (p_audit_data->>'original_tax_amount')::NUMERIC,
        (p_audit_data->>'original_discount_amount')::NUMERIC,
        (p_audit_data->>'original_total_amount')::NUMERIC,
        p_audit_data->'original_tax_breakdown',
        (p_bill_updates->>'subtotal')::NUMERIC,
        (p_bill_updates->>'tax_amount')::NUMERIC,
        (p_bill_updates->>'discount_amount')::NUMERIC,
        v_final_total,
        p_bill_updates->'tax_breakdown',
        (p_audit_data->>'user_id')::UUID,
        NOW()
    )
    RETURNING id INTO v_modification_id;

    -- ========================================
    -- STEP 9: RETURN SUCCESS RESULT
    -- ========================================
    RETURN jsonb_build_object(
        'success', true,
        'modification_id', v_modification_id,
        'final_total', v_final_total,
        'round_off', v_round_off,
        'items_updated', v_items_updated,
        'items_deleted', v_items_deleted,
        'cgst_amount', v_cgst,
        'sgst_amount', v_sgst
    );

EXCEPTION
    WHEN OTHERS THEN
        -- Automatic rollback will occur
        RAISE EXCEPTION 'commit_order_reduction_v3 failed: % (SQLSTATE: %)', SQLERRM, SQLSTATE;
END;
$function$
;

-- Function: public.create_bill_atomic
CREATE OR REPLACE FUNCTION public.create_bill_atomic(p_restaurant_id uuid, p_order_id uuid, p_customer_name text DEFAULT NULL::text, p_customer_phone text DEFAULT NULL::text, p_customer_email text DEFAULT NULL::text, p_customer_address text DEFAULT NULL::text, p_customer_gstin text DEFAULT NULL::text, p_is_gst_bill boolean DEFAULT false, p_table_number text DEFAULT NULL::text, p_order_type text DEFAULT NULL::text, p_subtotal numeric DEFAULT 0, p_discount_amount numeric DEFAULT 0, p_discount_percentage numeric DEFAULT 0, p_discount_reason text DEFAULT NULL::text, p_discount_code text DEFAULT NULL::text, p_tax_amount numeric DEFAULT 0, p_tax_breakdown jsonb DEFAULT NULL::jsonb, p_round_off numeric DEFAULT 0, p_total_amount numeric DEFAULT 0, p_paid_amount numeric DEFAULT 0, p_due_amount numeric DEFAULT 0, p_payment_status text DEFAULT 'PENDING'::text, p_bill_status text DEFAULT 'PRINTED'::text, p_billed_by uuid DEFAULT NULL::uuid, p_custom_bill_number text DEFAULT NULL::text, p_cgst_amount numeric DEFAULT 0, p_sgst_amount numeric DEFAULT 0, p_service_charge numeric DEFAULT 0, p_is_part_payment boolean DEFAULT false, p_custom_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_custom_settled_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_configured_start BIGINT;
    v_prefix TEXT;
    v_padding INT;
    v_next_value BIGINT;
    v_bill_number TEXT;
    v_bill_id UUID;
    v_result JSONB;
BEGIN
    -- 1. Determine Bill Number
    IF p_custom_bill_number IS NOT NULL AND p_custom_bill_number != '' THEN
        v_bill_number := p_custom_bill_number;
    ELSE
        -- Generate sequence-based bill number
        -- Ensure sequence row exists
        INSERT INTO document_sequences (restaurant_id, type, prefix, current_value, padding)
        VALUES (p_restaurant_id, 'INVOICE', 'BILL-', 0, 4)
        ON CONFLICT (restaurant_id, type) DO NOTHING;

        -- Lock the row with FOR UPDATE
        SELECT current_value, COALESCE(prefix, 'BILL-'), COALESCE(padding, 4)
        INTO v_configured_start, v_prefix, v_padding
        FROM document_sequences
        WHERE restaurant_id = p_restaurant_id AND type = 'INVOICE'
        FOR UPDATE;

        -- Calculate next value
        v_next_value := COALESCE(v_configured_start, 0) + 1;

        -- Update sequence
        UPDATE document_sequences
        SET current_value = v_next_value,
            updated_at = NOW()
        WHERE restaurant_id = p_restaurant_id AND type = 'INVOICE';

        -- Generate bill number WITHOUT prefix (only store numeric part: 82935 instead of BILL-82935)
        v_bill_number := LPAD(v_next_value::TEXT, v_padding, '0');
    END IF;

    -- 2. INSERT the bill (still holding the lock)
    INSERT INTO pos_bills (
        restaurant_id,
        order_id,
        bill_number,
        invoice_number,
        customer_name,
        customer_phone,
        customer_email,
        customer_address,
        customer_gstin,
        is_gst_bill,
        table_number,
        order_type,
        subtotal,
        discount_amount,
        discount_percentage,
        discount_reason,
        discount_code,
        tax_amount,
        tax_breakdown,
        cgst_amount,
        sgst_amount,
        service_charge,
        round_off,
        total_amount,
        paid_amount,
        due_amount,
        payment_status,
        bill_status,
        billed_by,
        is_part_payment,
        created_at,
        settled_at,
        updated_at
    ) VALUES (
        p_restaurant_id,
        p_order_id,
        v_bill_number,
        v_bill_number,
        p_customer_name,
        p_customer_phone,
        p_customer_email,
        p_customer_address,
        p_customer_gstin,
        p_is_gst_bill,
        p_table_number,
        p_order_type,
        p_subtotal,
        p_discount_amount,
        p_discount_percentage,
        p_discount_reason,
        p_discount_code,
        p_tax_amount,
        p_tax_breakdown,
        p_cgst_amount,
        p_sgst_amount,
        p_service_charge,
        p_round_off,
        p_total_amount,
        p_paid_amount,
        p_due_amount,
        p_payment_status,
        p_bill_status,
        p_billed_by,
        p_is_part_payment,
        COALESCE(p_custom_created_at, NOW()),
        p_custom_settled_at,
        NOW()
    )
    RETURNING id INTO v_bill_id;

    -- Build result
    SELECT jsonb_build_object(
        'id', b.id,
        'bill_number', b.bill_number,
        'invoice_number', b.bill_number,
        'restaurant_id', b.restaurant_id,
        'order_id', b.order_id,
        'customer_name', b.customer_name,
        'customer_phone', b.customer_phone,
        'customer_email', b.customer_email,
        'customer_address', b.customer_address,
        'customer_gstin', b.customer_gstin,
        'is_gst_bill', b.is_gst_bill,
        'table_number', b.table_number,
        'order_type', b.order_type,
        'subtotal', b.subtotal,
        'discount_amount', b.discount_amount,
        'discount_percentage', b.discount_percentage,
        'tax_amount', b.tax_amount,
        'tax_breakdown', b.tax_breakdown,
        'cgst_amount', b.cgst_amount,
        'sgst_amount', b.sgst_amount,
        'service_charge', b.service_charge,
        'round_off', b.round_off,
        'total_amount', b.total_amount,
        'paid_amount', b.paid_amount,
        'due_amount', b.due_amount,
        'payment_status', b.payment_status,
        'bill_status', b.bill_status,
        'created_at', b.created_at
    ) INTO v_result
    FROM pos_bills b
    WHERE b.id = v_bill_id;

    -- Transaction commits here, lock released AFTER insert
    RETURN v_result;
END;
$function$
;

-- Function: public.create_default_kitchen_departments
CREATE OR REPLACE FUNCTION public.create_default_kitchen_departments()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    -- Insert default departments
    INSERT INTO public.kitchen_departments (kitchen_id, restaurant_id, name, code, color, display_order)
    VALUES 
        (NEW.id, NEW.restaurant_id, 'Hot Kitchen', 'HOT', '#EF4444', 1),
        (NEW.id, NEW.restaurant_id, 'Cold Kitchen', 'COLD', '#3B82F6', 2),
        (NEW.id, NEW.restaurant_id, 'Beverages', 'BEV', '#10B981', 3);
    
    RETURN NEW;
END;
$function$
;

-- Function: public.create_kot_atomic
CREATE OR REPLACE FUNCTION public.create_kot_atomic(p_restaurant_id uuid, p_order_id uuid, p_department_id uuid, p_printer_id uuid, p_items jsonb, p_status text DEFAULT 'PENDING'::text, p_custom_date date DEFAULT NULL::date, p_created_by uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_next_sequence BIGINT;
    v_max_existing BIGINT;
    v_prefix TEXT;
    v_padding INT;
    v_date_str TEXT;
    v_kot_number TEXT;
    v_date DATE;
    v_start_of_day TIMESTAMP;
    v_end_of_day TIMESTAMP;
    v_lock_id BIGINT;
    v_kot_id UUID;
    v_result JSONB;
BEGIN
    -- Generate KOT number
    v_prefix := 'KOT-';
    v_padding := 3;
    v_date := COALESCE(p_custom_date, CURRENT_DATE);
    v_date_str := TO_CHAR(v_date, 'YYYYMMDD');
    
    -- Use transaction-level advisory lock
    v_lock_id := abs(hashtext(p_restaurant_id::text || v_date_str));
    PERFORM pg_advisory_xact_lock(v_lock_id);
    
    -- Get max existing sequence for today
    v_start_of_day := (v_date || ' 00:00:00')::TIMESTAMP;
    v_end_of_day := (v_date || ' 23:59:59')::TIMESTAMP;
    
    SELECT COALESCE(MAX(
        CASE 
            WHEN kot_number IS NOT NULL 
                AND LENGTH(SPLIT_PART(kot_number, '-', 3)) > 0 
                AND SPLIT_PART(kot_number, '-', 3) ~ '^\d+$'
            THEN CAST(SPLIT_PART(kot_number, '-', 3) AS BIGINT)
            ELSE NULL
        END
    ), 0)
    INTO v_max_existing
    FROM kot_tickets
    WHERE restaurant_id = p_restaurant_id
      AND created_at >= v_start_of_day
      AND created_at < (v_end_of_day + INTERVAL '1 second');
    
    v_next_sequence := v_max_existing + 1;
    v_kot_number := v_prefix || v_date_str || '-' || LPAD(v_next_sequence::TEXT, v_padding, '0');
    
    -- INSERT the KOT ticket
    INSERT INTO kot_tickets (
        restaurant_id,
        order_id,
        department_id,
        printer_id,
        kot_number,
        items,
        status,
        notes,  -- Insert notes
        created_by,
        created_at,
        updated_at
    ) VALUES (
        p_restaurant_id,
        p_order_id,
        p_department_id,
        p_printer_id,
        v_kot_number,
        p_items,
        p_status,
        p_notes,  -- Insert notes
        p_created_by,
        NOW(),
        NOW()
    )
    RETURNING id INTO v_kot_id;
    
    -- Build result
    v_result := jsonb_build_object(
        'id', v_kot_id,
        'kot_number', v_kot_number,
        'restaurant_id', p_restaurant_id,
        'order_id', p_order_id,
        'department_id', p_department_id,
        'printer_id', p_printer_id,
        'items', p_items,
        'status', p_status,
        'notes', p_notes  -- Include notes in result
    );
    
    RETURN v_result;
END;
$function$
;

-- Function: public.create_kot_atomic
CREATE OR REPLACE FUNCTION public.create_kot_atomic(p_restaurant_id uuid, p_order_id uuid, p_department_id uuid, p_printer_id uuid, p_items jsonb, p_status text DEFAULT 'PENDING'::text, p_custom_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_next_sequence BIGINT;
    v_max_existing BIGINT;
    v_prefix TEXT;
    v_padding INT;
    v_date_str TEXT;
    v_kot_number TEXT;
    v_date DATE;
    v_start_of_day TIMESTAMP;
    v_end_of_day TIMESTAMP;
    v_lock_id BIGINT;
    v_kot_id UUID;
    v_result JSONB;
BEGIN
    -- Generate KOT number
    v_prefix := 'KOT-';
    v_padding := 3;
    v_date := COALESCE(p_custom_date, CURRENT_DATE);
    v_date_str := TO_CHAR(v_date, 'YYYYMMDD');
    
    -- Use transaction-level advisory lock
    v_lock_id := abs(hashtext(p_restaurant_id::text || v_date_str));
    PERFORM pg_advisory_xact_lock(v_lock_id);
    
    -- Get max existing sequence for today
    v_start_of_day := (v_date || ' 00:00:00')::TIMESTAMP;
    v_end_of_day := (v_date || ' 23:59:59')::TIMESTAMP;
    
    SELECT COALESCE(MAX(
        CASE 
            WHEN kot_number IS NOT NULL 
                AND LENGTH(SPLIT_PART(kot_number, '-', 3)) > 0 
                AND SPLIT_PART(kot_number, '-', 3) ~ '^\d+$'
            THEN CAST(SPLIT_PART(kot_number, '-', 3) AS BIGINT)
            ELSE NULL
        END
    ), 0)
    INTO v_max_existing
    FROM kot_tickets
    WHERE restaurant_id = p_restaurant_id
      AND created_at >= v_start_of_day
      AND created_at < (v_end_of_day + INTERVAL '1 second');
    
    v_next_sequence := v_max_existing + 1;
    v_kot_number := v_prefix || v_date_str || '-' || LPAD(v_next_sequence::TEXT, v_padding, '0');
    
    -- INSERT the KOT ticket (still holding the lock)
    INSERT INTO kot_tickets (
        restaurant_id,
        order_id,
        department_id,
        printer_id,
        kot_number,
        items,
        status,
        created_at,
        updated_at
    ) VALUES (
        p_restaurant_id,
        p_order_id,
        p_department_id,
        p_printer_id,
        v_kot_number,
        p_items,
        p_status,
        NOW(),
        NOW()
    )
    RETURNING id INTO v_kot_id;
    
    -- Build result
    v_result := jsonb_build_object(
        'id', v_kot_id,
        'kot_number', v_kot_number,
        'restaurant_id', p_restaurant_id,
        'order_id', p_order_id,
        'department_id', p_department_id,
        'printer_id', p_printer_id,
        'items', p_items,
        'status', p_status
    );
    
    -- Transaction commits here, lock released AFTER insert
    RETURN v_result;
END;
$function$
;

-- Function: public.create_order_transaction
CREATE OR REPLACE FUNCTION public.create_order_transaction(p_order_data jsonb, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_new_order_id UUID;
    v_inserted_order JSONB;
BEGIN
    -- 1. Insert the Order
    INSERT INTO pos_orders (
        restaurant_id, order_number, table_id, order_type, 
        customer_name, customer_phone, customer_email, customer_gst, customer_address,
        is_gst_bill, number_of_person, birthday, anniversary, locality,
        captain_id, created_by, confirmed_by, served_by,
        subtotal, tax_amount, cgst_amount, sgst_amount, tax_breakdown, service_charge,
        discount_amount, discount_percentage, discount_reason, discount_code,
        round_off, total_amount, status, notes, order_time, created_at, updated_at
    ) VALUES (
        (p_order_data->>'restaurant_id')::UUID, p_order_data->>'order_number', (p_order_data->>'table_id')::UUID, p_order_data->>'order_type',
        p_order_data->>'customer_name', p_order_data->>'customer_phone', p_order_data->>'customer_email', p_order_data->>'customer_gst', p_order_data->>'customer_address',
        COALESCE((p_order_data->>'is_gst_bill')::BOOLEAN, false), (p_order_data->>'number_of_person')::INT, 
        (p_order_data->>'birthday')::DATE, (p_order_data->>'anniversary')::DATE, p_order_data->>'locality',
        (p_order_data->>'captain_id')::UUID, (p_order_data->>'created_by')::UUID, (p_order_data->>'confirmed_by')::UUID, (p_order_data->>'served_by')::UUID,
        (p_order_data->>'subtotal')::NUMERIC, (p_order_data->>'tax_amount')::NUMERIC,
        (p_order_data->>'cgst_amount')::NUMERIC, (p_order_data->>'sgst_amount')::NUMERIC, p_order_data->'tax_breakdown', (p_order_data->>'service_charge')::NUMERIC,
        (p_order_data->>'discount_amount')::NUMERIC, (p_order_data->>'discount_percentage')::NUMERIC, p_order_data->>'discount_reason', p_order_data->>'discount_code',
        (p_order_data->>'round_off')::NUMERIC, (p_order_data->>'total_amount')::NUMERIC,
        'PENDING', p_order_data->>'notes', (p_order_data->>'order_time')::TIMESTAMPTZ, NOW(), NOW()
    ) RETURNING id INTO v_new_order_id;

    -- 2. Insert Items (Bulk)
    INSERT INTO pos_order_items (
        order_id, item_id, variant_id, department_id, item_name, variant_name,
        quantity, unit_price, line_total, tax_amount, total_amount,
        addons, instructions, is_open_item, custom_name, custom_price,
        is_cancelled, cancel_reason, cancelled_at, created_at
    )
    SELECT 
        v_new_order_id, (item->>'item_id')::UUID, (item->>'variant_id')::UUID, (item->>'department_id')::UUID, 
        item->>'item_name', item->>'variant_name',
        (item->>'quantity')::NUMERIC, (item->>'unit_price')::NUMERIC, (item->>'line_total')::NUMERIC, 
        (item->>'tax_amount')::NUMERIC, (item->>'total_amount')::NUMERIC,
        COALESCE(item->'addons', '[]'::jsonb), item->>'instructions', 
        COALESCE((item->>'is_open_item')::BOOLEAN, false), item->>'custom_name', (item->>'custom_price')::NUMERIC,
        COALESCE((item->>'is_cancelled')::BOOLEAN, false), item->>'cancel_reason', (item->>'cancelled_at')::TIMESTAMPTZ, NOW()
    FROM jsonb_array_elements(p_items) AS item;

    -- 3. Update Table Status (if table_id exists)
    IF (p_order_data->>'table_id') IS NOT NULL THEN
        UPDATE restaurant_tables 
        SET status = 'OCCUPIED', current_order_id = v_new_order_id, occupied_at = NOW()
        WHERE id = (p_order_data->>'table_id')::UUID;
    END IF;

    -- 4. Return the new order
    SELECT to_jsonb(o) INTO v_inserted_order FROM pos_orders o WHERE id = v_new_order_id;
    RETURN v_inserted_order;
END;
$function$
;

-- Function: public.ensure_single_default_template
CREATE OR REPLACE FUNCTION public.ensure_single_default_template()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    -- If setting a template as default, unset other defaults of same type for same restaurant
    IF NEW.is_default = true THEN
        UPDATE public.print_templates
        SET is_default = false, updated_at = CURRENT_TIMESTAMP
        WHERE restaurant_id = NEW.restaurant_id
        AND template_type = NEW.template_type
        AND id != NEW.id
        AND is_default = true;
    END IF;
    
    RETURN NEW;
END;
$function$
;

-- Function: public.fix_group_invoice_numbers
CREATE OR REPLACE FUNCTION public.fix_group_invoice_numbers()
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  billing_rec RECORD;
  group_invoice VARCHAR(50);
  booking_record RECORD;
  time_window_seconds INTEGER := 300; -- 5 minutes
  fixed_count INTEGER := 0;
BEGIN
  -- Process all billing records to ensure groups have consistent invoice numbers
  FOR billing_rec IN 
    SELECT rb.id, rb.booking_id, rb.created_at, rb.invoice_number
    FROM room_billing rb
    ORDER BY rb.created_at ASC
  LOOP
    -- Get booking details
    SELECT 
      rb.customer_id,
      rb.check_in_date,
      rb.check_out_date,
      rb.created_at
    INTO booking_record
    FROM room_bookings rb
    WHERE rb.id = billing_rec.booking_id
    LIMIT 1;
    
    -- Skip if booking not found
    IF booking_record IS NULL THEN
      CONTINUE;
    END IF;
    
    -- Find the earliest invoice number for this group
    SELECT rb2.invoice_number INTO group_invoice
    FROM room_billing rb2
    INNER JOIN room_bookings rb ON rb.id = rb2.booking_id
    WHERE rb2.invoice_number IS NOT NULL
      AND rb.customer_id = booking_record.customer_id
      AND rb.check_in_date = booking_record.check_in_date
      AND rb.check_out_date = booking_record.check_out_date
      AND ABS(EXTRACT(EPOCH FROM (rb.created_at - booking_record.created_at))) <= time_window_seconds
      AND rb2.id != billing_rec.id
    ORDER BY rb2.created_at ASC, rb2.invoice_number ASC
    LIMIT 1;
    
    -- Update if invoice number doesn't match the group's invoice
    IF group_invoice IS NOT NULL AND billing_rec.invoice_number != group_invoice THEN
      UPDATE room_billing 
      SET invoice_number = group_invoice 
      WHERE id = billing_rec.id;
      fixed_count := fixed_count + 1;
    END IF;
  END LOOP;
  
  RETURN fixed_count;
END;
$function$
;

-- Function: public.generate_bulk_orders
CREATE OR REPLACE FUNCTION public.generate_bulk_orders(p_restaurant_name text, p_start_date date, p_end_date date, p_target_total numeric, p_avg_order_amount numeric, p_discount_min_percent numeric DEFAULT 0, p_discount_max_percent numeric DEFAULT 0, p_discount_order_percent numeric DEFAULT 0)
 RETURNS TABLE(orders_created integer, total_amount_generated numeric, avg_order_amount numeric)
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_restaurant_id UUID;
    v_order_id UUID;
    v_bill_id UUID;
    v_order_number TEXT;
    v_bill_number TEXT;
    v_current_total DECIMAL(12,2) := 0;
    v_order_count INTEGER := 0;
    v_order_amount DECIMAL(12,2);
    v_subtotal_original DECIMAL(12,2);
    v_subtotal_discounted DECIMAL(12,2);
    v_tax_amount DECIMAL(12,2);
    v_cgst DECIMAL(12,2);
    v_sgst DECIMAL(12,2);
    v_service_charge DECIMAL(12,2);
    v_round_off DECIMAL(12,2);
    v_discount_percent DECIMAL(5,2) := 0;
    v_discount_amount DECIMAL(12,2) := 0;
    v_order_date TIMESTAMP WITH TIME ZONE;
    v_days_count INTEGER;
    v_current_day INTEGER;
    v_order_number_seq INTEGER := 0;
    v_bill_number_seq INTEGER := 0;
    v_payment_method TEXT := 'CASH';
    v_items_jsonb JSONB;
    v_tax_breakdown_final JSONB;
    v_order_types TEXT[] := ARRAY['DINE_IN', 'TAKEAWAY', 'DINE_IN', 'DINE_IN'];
    v_order_type TEXT;
    v_customer_names TEXT[] := ARRAY['Rahul Sharma', 'Priya Patel', 'Amit Kumar', 'Neha Singh', 'Vikram Mehta', 'Anjali Gupta', 'Rajesh Verma', 'Pooja Reddy', 'Suresh Nair', 'Kavita Joshi'];
    v_menu_item_ids UUID[];
    v_menu_item_names TEXT[];
    v_menu_item_prices DECIMAL[];
    v_item_count INTEGER;
    v_random_idx INTEGER;
    v_item_qty INTEGER;
    v_item_price DECIMAL;
    v_item_name TEXT;
    v_item_id UUID;
    v_line_total DECIMAL;
    v_run_prefix TEXT;
    i INTEGER;
    v_apply_discount BOOLEAN;
BEGIN
    -- Generate a unique prefix for this run
    v_run_prefix := LPAD(floor(random() * 999)::TEXT, 3, '0');

    -- Get restaurant ID
    SELECT id INTO v_restaurant_id 
    FROM public.restaurants 
    WHERE name = p_restaurant_name AND is_deleted = false
    LIMIT 1;

    IF v_restaurant_id IS NULL THEN
        RAISE EXCEPTION 'Restaurant with name "%" not found', p_restaurant_name;
    END IF;

    -- Get menu items
    SELECT 
        array_agg(id),
        array_agg(name),
        array_agg(base_price)
    INTO v_menu_item_ids, v_menu_item_names, v_menu_item_prices
    FROM public.menu_items
    WHERE restaurant_id = v_restaurant_id AND is_available = true AND is_deleted = false;

    IF v_menu_item_ids IS NULL OR array_length(v_menu_item_ids, 1) = 0 THEN
        RAISE EXCEPTION 'No menu items found for restaurant "%"', p_restaurant_name;
    END IF;

    v_days_count := (p_end_date - p_start_date) + 1;

    -- Main loop
    WHILE v_current_total < p_target_total LOOP
        -- Random order amount (original subtotal before discount)
        v_order_amount := p_avg_order_amount * (0.7 + (random() * 0.6));

        IF v_current_total + v_order_amount > p_target_total THEN
            v_order_amount := p_target_total - v_current_total;
            IF v_order_amount < 50 THEN EXIT; END IF;
        END IF;

        -- Generate items and compute original subtotal
        v_subtotal_original := 0;
        v_item_count := 2 + floor(random() * 4)::INTEGER;

        v_current_day := floor(random() * v_days_count)::INTEGER;
        v_order_date := (p_start_date::date + v_current_day * INTERVAL '1 day')::timestamp with time zone 
                        + (floor(random() * 12) + 10) * INTERVAL '1 hour'
                        + floor(random() * 60) * INTERVAL '1 minute';

        v_order_number_seq := v_order_number_seq + 1;
        v_order_number := 'ORD-' || to_char(v_order_date, 'YYYYMMDD') || '-' || v_run_prefix || '-' || LPAD(v_order_number_seq::TEXT, 4, '0');
        v_order_type := v_order_types[1 + floor(random() * array_length(v_order_types, 1))::INTEGER];

        v_order_id := gen_random_uuid();
        v_items_jsonb := '[]'::jsonb;

        FOR i IN 1..v_item_count LOOP
            v_random_idx := LEAST(1 + floor(random() * array_length(v_menu_item_ids, 1))::INTEGER, array_length(v_menu_item_ids, 1));
            v_item_id := v_menu_item_ids[v_random_idx];
            v_item_name := v_menu_item_names[v_random_idx];
            v_item_price := COALESCE(v_menu_item_prices[v_random_idx], 200);
            v_item_qty := 1 + floor(random() * 5)::INTEGER;
            v_line_total := v_item_price * v_item_qty;
            v_subtotal_original := v_subtotal_original + v_line_total;

            v_items_jsonb := v_items_jsonb || jsonb_build_object(
                'item_id', v_item_id,
                'item_name', v_item_name,
                'quantity', v_item_qty,
                'unit_price', v_item_price,
                'line_total', v_line_total
            );
        END LOOP;

        -- Determine if this order gets a discount
        v_apply_discount := (random() * 100) < p_discount_order_percent;
        IF v_apply_discount AND p_discount_max_percent > 0 THEN
            v_discount_percent := p_discount_min_percent + (random() * (p_discount_max_percent - p_discount_min_percent));
            v_discount_amount := ROUND(v_subtotal_original * v_discount_percent / 100, 2);
            v_subtotal_discounted := v_subtotal_original - v_discount_amount;
        ELSE
            v_discount_percent := 0;
            v_discount_amount := 0;
            v_subtotal_discounted := v_subtotal_original;
        END IF;

        -- Calculations based on discounted subtotal
        v_tax_amount := ROUND(v_subtotal_discounted * 0.05, 2);
        v_cgst := ROUND(v_tax_amount / 2, 2);
        v_sgst := v_tax_amount - v_cgst;
        v_service_charge := ROUND(v_subtotal_discounted * 0.05, 2);
        v_order_amount := v_subtotal_discounted + v_tax_amount + v_service_charge;
        v_round_off := ROUND(v_order_amount) - v_order_amount;
        v_order_amount := ROUND(v_order_amount);

        -- Tax breakdown
        v_tax_breakdown_final := jsonb_build_array(
            jsonb_build_object('id', 'tax_' || floor(extract(epoch from v_order_date))::text || '1', 'title', 'CGST', 'tax_type', 'FORWARD', 'type', 'PERCENTAGE', 'rate', 2.5, 'amount', v_cgst),
            jsonb_build_object('id', 'tax_' || floor(extract(epoch from v_order_date))::text || '2', 'title', 'SGST', 'tax_type', 'FORWARD', 'type', 'PERCENTAGE', 'rate', 2.5, 'amount', v_sgst)
        );

        -- Insert Order (with discount fields)
        INSERT INTO public.pos_orders (
            id, restaurant_id, order_number, order_type, order_source,
            customer_name, customer_phone, status, subtotal, tax_amount,
            tax_breakdown, cgst_amount, sgst_amount, service_charge,
            round_off, total_amount, discount_amount, discount_percentage,
            order_time, confirmed_at, served_time, completed_at, created_at, updated_at
        ) VALUES (
            v_order_id, v_restaurant_id, v_order_number, v_order_type, 'POS',
            v_customer_names[1 + floor(random() * array_length(v_customer_names, 1))::INTEGER],
            '98' || LPAD((floor(random() * 100000000)::BIGINT)::TEXT, 8, '0'),
            'COMPLETED', v_subtotal_discounted, v_tax_amount, v_tax_breakdown_final, v_cgst, v_sgst,
            v_service_charge, v_round_off, v_order_amount, v_discount_amount, v_discount_percent,
            v_order_date, v_order_date + INTERVAL '1 minute', v_order_date + INTERVAL '20 minutes',
            v_order_date + INTERVAL '45 minutes', v_order_date, v_order_date + INTERVAL '45 minutes'
        );

        -- Insert Order Items (unchanged, using original line totals)
        FOR i IN 0..jsonb_array_length(v_items_jsonb) - 1 LOOP
            v_item_id := (v_items_jsonb->i->>'item_id')::UUID;
            v_item_name := v_items_jsonb->i->>'item_name';
            v_item_qty := (v_items_jsonb->i->>'quantity')::INTEGER;
            v_item_price := (v_items_jsonb->i->>'unit_price')::DECIMAL;
            v_line_total := (v_items_jsonb->i->>'line_total')::DECIMAL;

            INSERT INTO public.pos_order_items (
                order_id, item_id, item_name, quantity, unit_price, line_total,
                total_amount, tax_amount, status, created_at
            ) VALUES (
                v_order_id, v_item_id, v_item_name, v_item_qty, v_item_price, v_line_total,
                v_line_total * 1.05, v_line_total * 0.05, 'SERVED', v_order_date
            );
        END LOOP;

        -- Bill
        v_bill_number_seq := v_bill_number_seq + 1;
        v_bill_number := 'INV-' || to_char(v_order_date, 'YYYYMMDD') || '-' || v_run_prefix || '-' || LPAD(v_bill_number_seq::TEXT, 4, '0');

        INSERT INTO public.pos_bills (
            id, restaurant_id, order_id, bill_number, invoice_number,
            customer_name, order_type, subtotal, tax_amount, tax_breakdown,
            cgst_amount, sgst_amount, service_charge, round_off, total_amount,
            discount_amount, discount_percentage, paid_amount, due_amount, payment_status,
            bill_status, settled_at, created_at, updated_at
        ) VALUES (
            gen_random_uuid(), v_restaurant_id, v_order_id, v_bill_number, v_bill_number,
            v_customer_names[1 + floor(random() * array_length(v_customer_names, 1))::INTEGER],
            v_order_type, v_subtotal_discounted, v_tax_amount, v_tax_breakdown_final,
            v_cgst, v_sgst, v_service_charge, v_round_off, v_order_amount,
            v_discount_amount, v_discount_percent, v_order_amount, 0, 'PAID',
            'SETTLED', v_order_date + INTERVAL '45 minutes', v_order_date, v_order_date + INTERVAL '45 minutes'
        ) RETURNING id INTO v_bill_id;

        -- Payment
        INSERT INTO public.pos_payments (
            bill_id, restaurant_id, payment_method, amount, customer_paid,
            return_to_customer, status, created_at
        ) VALUES (
            v_bill_id, v_restaurant_id, v_payment_method, v_order_amount,
            CASE WHEN v_payment_method = 'CASH' THEN CEIL(v_order_amount / 100) * 100 ELSE v_order_amount END,
            CASE WHEN v_payment_method = 'CASH' THEN CEIL(v_order_amount / 100) * 100 - v_order_amount ELSE 0 END,
            'SUCCESS', v_order_date + INTERVAL '45 minutes'
        );

        v_current_total := v_current_total + v_order_amount;
        v_order_count := v_order_count + 1;
    END LOOP;

    orders_created := v_order_count;
    total_amount_generated := v_current_total;
    avg_order_amount := CASE WHEN v_order_count > 0 THEN v_current_total / v_order_count ELSE 0 END;

    RETURN NEXT;
END;
$function$
;

-- Function: public.generate_bulk_orders
CREATE OR REPLACE FUNCTION public.generate_bulk_orders(p_restaurant_name text, p_start_date date, p_end_date date, p_avg_order_amount numeric, p_target_total numeric)
 RETURNS TABLE(orders_created integer, total_amount_generated numeric, avg_order_amount numeric)
 LANGUAGE plpgsql
AS $function$DECLARE
    v_restaurant_id UUID;
    v_order_id UUID;
    v_bill_id UUID;
    v_order_number TEXT;
    v_bill_number TEXT;
    v_current_total DECIMAL(12,2) := 0;
    v_order_count INTEGER := 0;
    v_order_amount DECIMAL(12,2);
    v_subtotal DECIMAL(12,2);
    v_tax_amount DECIMAL(12,2);
    v_cgst DECIMAL(12,2);
    v_sgst DECIMAL(12,2);
    v_service_charge DECIMAL(12,2);
    v_round_off DECIMAL(12,2);
    v_order_date TIMESTAMP WITH TIME ZONE;
    v_days_count INTEGER;
    v_current_day INTEGER;
    v_order_number_seq INTEGER := 0;
    v_bill_number_seq INTEGER := 0;
    v_payment_method TEXT := 'CASH';  -- ALWAYS CASH for Tax Management compatibility
    v_items_jsonb JSONB;             -- Stores items for this order
    v_tax_breakdown_final JSONB;    -- Stores tax breakdown
    v_order_types TEXT[] := ARRAY['DINE_IN', 'TAKEAWAY', 'DINE_IN', 'DINE_IN']; -- More dine-in
    v_order_type TEXT;
    v_customer_names TEXT[] := ARRAY['Rahul Sharma', 'Priya Patel', 'Amit Kumar', 'Neha Singh', 'Vikram Mehta', 'Anjali Gupta', 'Rajesh Verma', 'Pooja Reddy', 'Suresh Nair', 'Kavita Joshi'];
    v_menu_item_ids UUID[];
    v_menu_item_names TEXT[];
    v_menu_item_prices DECIMAL[];
    v_item_count INTEGER;
    v_random_idx INTEGER;
    v_item_qty INTEGER;
    v_item_price DECIMAL;
    v_item_name TEXT;
    v_item_id UUID;
    v_line_total DECIMAL;
    v_run_prefix TEXT; -- Unique prefix for this run to avoid collisions
    i INTEGER;
BEGIN
    -- Generate a unique prefix for this run (3 random digits)
    v_run_prefix := LPAD(floor(random() * 999)::TEXT, 3, '0');
    
    -- =====================================================
    -- STEP 1: Get restaurant ID
    -- =====================================================
    SELECT id INTO v_restaurant_id 
    FROM public.restaurants 
    WHERE name = p_restaurant_name 
    AND is_deleted = false
    LIMIT 1;
    
    IF v_restaurant_id IS NULL THEN
        RAISE EXCEPTION 'Restaurant with name "%" not found', p_restaurant_name;
    END IF;
    
    -- =====================================================
    -- STEP 2: Get menu items for this restaurant
    -- =====================================================
    SELECT 
        array_agg(id),
        array_agg(name),
        array_agg(base_price)
    INTO v_menu_item_ids, v_menu_item_names, v_menu_item_prices
    FROM public.menu_items
    WHERE restaurant_id = v_restaurant_id 
    AND is_available = true
    AND is_deleted = false;
    
    IF v_menu_item_ids IS NULL OR array_length(v_menu_item_ids, 1) = 0 THEN
        RAISE EXCEPTION 'No menu items found for restaurant "%"', p_restaurant_name;
    END IF;
    
    -- Calculate number of days
    v_days_count := (p_end_date - p_start_date) + 1;
    
    -- =====================================================
    -- STEP 3: Generate orders until target is reached
    -- =====================================================
    WHILE v_current_total < p_target_total LOOP
        -- Random order amount with variance
        v_order_amount := p_avg_order_amount * (0.7 + (random() * 0.6));
        
        -- Don't exceed target
        IF v_current_total + v_order_amount > p_target_total THEN
            v_order_amount := p_target_total - v_current_total;
            IF v_order_amount < 50 THEN EXIT; END IF;
        END IF;
        
        -- Generate random items
        v_subtotal := 0;
        v_item_count := 2 + floor(random() * 4)::INTEGER; 
        
        v_current_day := floor(random() * v_days_count)::INTEGER;
        v_order_date := (p_start_date::date + v_current_day * INTERVAL '1 day')::timestamp with time zone 
                        + (floor(random() * 12) + 10) * INTERVAL '1 hour'
                        + floor(random() * 60) * INTERVAL '1 minute';
        
        v_order_number_seq := v_order_number_seq + 1;
        v_order_number := 'ORD-' || to_char(v_order_date, 'YYYYMMDD') || '-' || v_run_prefix || '-' || LPAD(v_order_number_seq::TEXT, 4, '0');
        v_order_type := v_order_types[1 + floor(random() * array_length(v_order_types, 1))::INTEGER];
        
        v_order_id := gen_random_uuid();
        v_items_jsonb := '[]'::jsonb;
        
        FOR i IN 1..v_item_count LOOP
            v_random_idx := LEAST(1 + floor(random() * array_length(v_menu_item_ids, 1))::INTEGER, array_length(v_menu_item_ids, 1));
            v_item_id := v_menu_item_ids[v_random_idx];
            v_item_name := v_menu_item_names[v_random_idx];
            v_item_price := COALESCE(v_menu_item_prices[v_random_idx], 200);
            v_item_qty := 1 + floor(random() * 5)::INTEGER;
            v_line_total := v_item_price * v_item_qty;
            v_subtotal := v_subtotal + v_line_total;
            
            v_items_jsonb := v_items_jsonb || jsonb_build_object(
                'item_id', v_item_id,
                'item_name', v_item_name,
                'quantity', v_item_qty,
                'unit_price', v_item_price,
                'line_total', v_line_total
            );
        END LOOP;

        -- Calculations (5% total GST to match sample 2.5% + 2.5%)
        v_tax_amount := ROUND(v_subtotal * 0.05, 2);
        v_cgst := ROUND(v_tax_amount / 2, 2);
        v_sgst := v_tax_amount - v_cgst;
        v_service_charge := ROUND(v_subtotal * 0.05, 2);
        v_order_amount := v_subtotal + v_tax_amount + v_service_charge;
        v_round_off := ROUND(v_order_amount) - v_order_amount;
        v_order_amount := ROUND(v_order_amount);
        
        -- Build CORRECT tax breakdown
        v_tax_breakdown_final := jsonb_build_array(
            jsonb_build_object('id', 'tax_' || floor(extract(epoch from v_order_date))::text || '1', 'title', 'CGST', 'tax_type', 'FORWARD', 'type', 'PERCENTAGE', 'rate', 2.5, 'amount', v_cgst),
            jsonb_build_object('id', 'tax_' || floor(extract(epoch from v_order_date))::text || '2', 'title', 'SGST', 'tax_type', 'FORWARD', 'type', 'PERCENTAGE', 'rate', 2.5, 'amount', v_sgst)
        );

        -- Insert Order
        INSERT INTO public.pos_orders (
            id, restaurant_id, order_number, order_type, order_source,
            customer_name, customer_phone, status, subtotal, tax_amount,
            tax_breakdown, cgst_amount, sgst_amount, service_charge,
            round_off, total_amount, order_time, confirmed_at, served_time,
            completed_at, created_at, updated_at
        ) VALUES (
            v_order_id, v_restaurant_id, v_order_number, v_order_type, 'POS',
            v_customer_names[1 + floor(random() * array_length(v_customer_names, 1))::INTEGER],
            '98' || LPAD((floor(random() * 100000000)::BIGINT)::TEXT, 8, '0'),
            'COMPLETED', v_subtotal, v_tax_amount, v_tax_breakdown_final, v_cgst, v_sgst, 
            v_service_charge, v_round_off, v_order_amount, v_order_date,
            v_order_date + INTERVAL '1 minute', v_order_date + INTERVAL '20 minutes',
            v_order_date + INTERVAL '45 minutes', v_order_date, v_order_date + INTERVAL '45 minutes'
        );

        -- Insert Order Items
        FOR i IN 0..jsonb_array_length(v_items_jsonb) - 1 LOOP
            v_item_id := (v_items_jsonb->i->>'item_id')::UUID;
            v_item_name := v_items_jsonb->i->>'item_name';
            v_item_qty := (v_items_jsonb->i->>'quantity')::INTEGER;
            v_item_price := (v_items_jsonb->i->>'unit_price')::DECIMAL;
            v_line_total := (v_items_jsonb->i->>'line_total')::DECIMAL;

            INSERT INTO public.pos_order_items (
                order_id, item_id, item_name, quantity, unit_price, line_total, 
                total_amount, tax_amount, status, created_at
            ) VALUES (
                v_order_id, v_item_id, v_item_name, v_item_qty, v_item_price, v_line_total,
                v_line_total * 1.05, v_line_total * 0.05, 'SERVED', v_order_date
            );
        END LOOP;
        
        -- Insert Bill
        v_bill_number_seq := v_bill_number_seq + 1;
        v_bill_number := 'INV-' || to_char(v_order_date, 'YYYYMMDD') || '-' || v_run_prefix || '-' || LPAD(v_bill_number_seq::TEXT, 4, '0');
        
        INSERT INTO public.pos_bills (
            id, restaurant_id, order_id, bill_number, invoice_number,
            customer_name, order_type, subtotal, tax_amount, tax_breakdown,
            cgst_amount, sgst_amount, service_charge, round_off, total_amount,
            paid_amount, due_amount, payment_status, bill_status, settled_at,
            created_at, updated_at
        ) VALUES (
            gen_random_uuid(), v_restaurant_id, v_order_id, v_bill_number, v_bill_number,
            v_customer_names[1 + floor(random() * array_length(v_customer_names, 1))::INTEGER],
            v_order_type, v_subtotal, v_tax_amount, v_tax_breakdown_final, -- FIXED HERE
            v_cgst, v_sgst, v_service_charge, v_round_off, v_order_amount,
            v_order_amount, 0, 'PAID', 'SETTLED', v_order_date + INTERVAL '45 minutes',
            v_order_date, v_order_date + INTERVAL '45 minutes'
        ) RETURNING id INTO v_bill_id;
        
        -- Insert Payment
        INSERT INTO public.pos_payments (
            bill_id, restaurant_id, payment_method, amount, customer_paid,
            return_to_customer, status, created_at
        ) VALUES (
            v_bill_id, v_restaurant_id, v_payment_method, v_order_amount,
            CASE WHEN v_payment_method = 'CASH' THEN CEIL(v_order_amount / 100) * 100 ELSE v_order_amount END,
            CASE WHEN v_payment_method = 'CASH' THEN CEIL(v_order_amount / 100) * 100 - v_order_amount ELSE 0 END,
            'SUCCESS', v_order_date + INTERVAL '45 minutes'
        );
        
        v_current_total := v_current_total + v_order_amount;
        v_order_count := v_order_count + 1;
    END LOOP;
    
    orders_created := v_order_count;
    total_amount_generated := v_current_total;
    avg_order_amount := CASE WHEN v_order_count > 0 THEN v_current_total / v_order_count ELSE 0 END;
    
    RETURN NEXT;
END;$function$
;

-- Function: public.generate_cancel_kot_number
CREATE OR REPLACE FUNCTION public.generate_cancel_kot_number(p_restaurant_id uuid)
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_prefix VARCHAR(10);
    v_date_part VARCHAR(8);
    v_seq INTEGER;
    v_kot_number VARCHAR(30);
BEGIN
    -- Get restaurant prefix
    SELECT COALESCE(kot_prefix, 'CAN') INTO v_prefix
    FROM public.restaurants
    WHERE id = p_restaurant_id;
    
    v_prefix := 'CAN'; -- Always use CAN for cancel KOTs
    
    -- Date part
    v_date_part := TO_CHAR(CURRENT_DATE, 'YYYYMMDD');
    
    -- Get next sequence for today (cancel KOTs)
    SELECT COALESCE(MAX(
        CAST(
            NULLIF(REGEXP_REPLACE(kot_number, '[^0-9]', '', 'g'), '')
            AS INTEGER
        )
    ), 0) + 1 INTO v_seq
    FROM public.kot_tickets
    WHERE restaurant_id = p_restaurant_id
    AND ticket_type = 'CANCEL'
    AND DATE(created_at) = CURRENT_DATE;
    
    -- Format: CAN-20260103-001
    v_kot_number := v_prefix || '-' || v_date_part || '-' || LPAD(v_seq::TEXT, 3, '0');
    
    RETURN v_kot_number;
END;
$function$
;

-- Function: public.generate_kot_number
CREATE OR REPLACE FUNCTION public.generate_kot_number(p_restaurant_id uuid)
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_prefix VARCHAR(10);
    v_date_part VARCHAR(8);
    v_seq INTEGER;
    v_kot_number VARCHAR(30);
BEGIN
    -- Get restaurant prefix
    SELECT COALESCE(kot_prefix, 'KOT') INTO v_prefix
    FROM public.restaurants
    WHERE id = p_restaurant_id;
    
    -- Date part
    v_date_part := TO_CHAR(CURRENT_DATE, 'YYYYMMDD');
    
    -- Get next sequence for today
    SELECT COALESCE(MAX(
        CAST(
            NULLIF(REGEXP_REPLACE(kot_number, '[^0-9]', '', 'g'), '')
            AS INTEGER
        )
    ), 0) + 1 INTO v_seq
    FROM public.kot_tickets
    WHERE restaurant_id = p_restaurant_id
    AND DATE(created_at) = CURRENT_DATE;
    
    -- Format: KOT-20251229-001
    v_kot_number := v_prefix || '-' || v_date_part || '-' || LPAD(v_seq::TEXT, 3, '0');
    
    RETURN v_kot_number;
END;
$function$
;

-- Function: public.generate_kot_transaction
CREATE OR REPLACE FUNCTION public.generate_kot_transaction(p_restaurant_id uuid, p_order_id uuid, p_user_id uuid, p_item_ids uuid[], p_notes text, p_custom_date timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_order_record RECORD;
    v_restaurant_record JSONB;
    v_kot_number TEXT;
    v_kot_id UUID;
    v_captain_name TEXT := 'Waiter';
    v_table_printer JSONB := NULL;
    v_table_number TEXT := NULL;
    v_kot_record JSONB;
    v_items_json JSONB;
    v_total_items INT;
    v_current_count INT;
BEGIN
    -- 1. Lock the order row to prevent race conditions
    SELECT * INTO v_order_record FROM pos_orders WHERE id = p_order_id FOR UPDATE;

    -- 2. Fetch Table number separately
    SELECT table_number INTO v_table_number FROM restaurant_tables WHERE id = v_order_record.table_id;

    -- 3. Fetch Restaurant Info
    SELECT to_jsonb(r) INTO v_restaurant_record FROM restaurants r WHERE id = p_restaurant_id;

    -- 4. Resolve Captain Name
    SELECT 
        COALESCE(
            (SELECT CONCAT(u.first_name, ' ', u.last_name) FROM users u WHERE u.id = COALESCE(p_user_id, v_order_record.created_by)),
            'Waiter'
        )
    INTO v_captain_name;

    -- 5. Check Table Printer
    IF v_order_record.table_id IS NOT NULL THEN
        SELECT to_jsonb(p) INTO v_table_printer
        FROM table_printers tp
        JOIN printers p ON tp.table_printer_id = p.id
        WHERE tp.table_id = v_order_record.table_id
        LIMIT 1;
    END IF;

    -- 6. Generate KOT Number (Safely)
    SELECT COUNT(*) INTO v_current_count FROM kot_tickets WHERE order_id = p_order_id;
    v_kot_number := v_order_record.order_number || '-' || (v_current_count + 1)::TEXT;
    
    -- Safety check
    WHILE EXISTS (SELECT 1 FROM kot_tickets WHERE restaurant_id = p_restaurant_id AND kot_number = v_kot_number) LOOP
        v_current_count := v_current_count + 1;
        v_kot_number := v_order_record.order_number || '-' || (v_current_count + 1)::TEXT;
    END LOOP;

    -- 7. Prepare Items Snapshot
    SELECT jsonb_agg(to_jsonb(i)), COUNT(*) 
    INTO v_items_json, v_total_items
    FROM pos_order_items i
    WHERE i.id = ANY(p_item_ids);

    -- 8. Insert KOT
    INSERT INTO kot_tickets (
        restaurant_id, order_id, kot_number, department_id, 
        printer_id, status, ticket_type, priority, notes, items, total_items, 
        customer_name, table_number, covers, created_by, created_at
    ) VALUES (
        p_restaurant_id, p_order_id, v_kot_number, NULL, 
        (v_table_printer->>'id')::UUID, 'PENDING', 'NEW', 'NORMAL', p_notes, 
        COALESCE(v_items_json, '[]'::jsonb), COALESCE(v_total_items, 0),
        v_order_record.customer_name, v_table_number, 
        COALESCE(v_order_record.number_of_person, 1),
        COALESCE(p_user_id, v_order_record.created_by), COALESCE(p_custom_date, NOW())
    ) RETURNING id INTO v_kot_id;

    -- 9. Update Order Items
    UPDATE pos_order_items 
    SET kot_number = v_kot_number, status = 'SENT_TO_KITCHEN', kot_printed_at = NOW()
    WHERE id = ANY(p_item_ids);

    SELECT to_jsonb(k) INTO v_kot_record FROM kot_tickets k WHERE id = v_kot_id;

    RETURN jsonb_build_object(
        'kot', v_kot_record, 'restaurant', v_restaurant_record,
        'captain_name', v_captain_name, 'table_number', v_table_number,
        'order_type', v_order_record.order_type, 'table_printer', v_table_printer,
        'kot_number', v_kot_number
    );
END;
$function$
;

-- Function: public.generate_next_invoice_number
CREATE OR REPLACE FUNCTION public.generate_next_invoice_number(p_master_id uuid)
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_counter INTEGER;
  v_start_from INTEGER;
  v_prefix VARCHAR(10);
  v_digits INTEGER;
  v_next_num INTEGER;
  v_invoice_no VARCHAR(50);
  v_retry INTEGER := 0;
BEGIN
  -- Row-level lock: only one transaction can update at a time
  SELECT invoice_counter, invoice_start_from, invoice_prefix, invoice_num_digits
  INTO v_counter, v_start_from, v_prefix, v_digits
  FROM public.master_properties
  WHERE id = p_master_id
  FOR UPDATE;

  -- If master not found, return NULL (caller should fallback)
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Determine next number
  IF v_start_from IS NOT NULL THEN
    v_next_num := v_start_from;
  ELSE
    v_next_num := v_counter + 1;
  END IF;

  -- Build invoice number: PREFIX + zero-padded number (no dash for new format)
  v_invoice_no := v_prefix || LPAD(v_next_num::TEXT, v_digits, '0');

  -- Atomically update counter and clear start_from in same statement
  UPDATE public.master_properties
  SET invoice_counter = v_next_num,
      invoice_start_from = NULL
  WHERE id = p_master_id;

  RETURN v_invoice_no;
END;
$function$
;

-- Function: public.generate_property_invoice_number
CREATE OR REPLACE FUNCTION public.generate_property_invoice_number()
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
DECLARE
  next_num INTEGER;
  invoice_no VARCHAR(50);
BEGIN
  -- Get next value from sequence
  next_num := nextval('property_billing_invoice_number_seq');
  
  -- Format as INV-000001, INV-000002, etc.
  invoice_no := 'INV-' || LPAD(next_num::TEXT, 6, '0');
  
  RETURN invoice_no;
END;
$function$
;

-- Function: public.generate_room_invoice_number
CREATE OR REPLACE FUNCTION public.generate_room_invoice_number()
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
DECLARE
  next_num INTEGER;
  invoice_no VARCHAR(50);
BEGIN
  -- Get next value from sequence
  next_num := nextval('room_billing_invoice_number_seq');
  
  -- Format as INV-000001, INV-000002, etc.
  invoice_no := 'INV-' || LPAD(next_num::TEXT, 6, '0');
  
  RETURN invoice_no;
END;
$function$
;

-- Function: public.get_active_properties
CREATE OR REPLACE FUNCTION public.get_active_properties()
 RETURNS TABLE(id uuid, name character varying)
 LANGUAGE sql
AS $function$
  SELECT id, name 
  FROM public.properties_admin 
  WHERE is_active = true AND is_deleted = false 
  ORDER BY name;
$function$
;

-- Function: public.get_current_user_role
CREATE OR REPLACE FUNCTION public.get_current_user_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT r.name FROM public.users u 
    JOIN public.roles r ON u.role_id = r.id 
    WHERE u.id = auth.uid() AND u.is_active = true AND u.is_deleted = false;
$function$
;

-- Function: public.get_default_print_template
CREATE OR REPLACE FUNCTION public.get_default_print_template(p_restaurant_id uuid, p_template_type character varying)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_template_id UUID;
BEGIN
    SELECT id INTO v_template_id
    FROM public.print_templates
    WHERE restaurant_id = p_restaurant_id
    AND template_type = p_template_type
    AND is_default = true
    AND is_active = true
    AND is_deleted = false
    LIMIT 1;
    
    RETURN v_template_id;
END;
$function$
;

-- Function: public.get_department_printer
CREATE OR REPLACE FUNCTION public.get_department_printer(p_department_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_printer_id UUID;
BEGIN
    SELECT printer_id INTO v_printer_id
    FROM public.department_printers
    WHERE department_id = p_department_id
    AND is_primary = true
    LIMIT 1;
    
    -- If no primary, get the first one
    IF v_printer_id IS NULL THEN
        SELECT printer_id INTO v_printer_id
        FROM public.department_printers
        WHERE department_id = p_department_id
        ORDER BY print_order ASC
        LIMIT 1;
    END IF;
    
    RETURN v_printer_id;
END;
$function$
;

-- Function: public.get_item_report_rows
CREATE OR REPLACE FUNCTION public.get_item_report_rows(p_restaurant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone)
 RETURNS TABLE(item_id uuid, item_name text, variant_id uuid, variant_name text, quantity numeric, amount numeric)
 LANGUAGE sql
 STABLE
AS $function$
    SELECT
        poi.item_id,
        MAX(poi.item_name)::TEXT AS item_name,
        poi.variant_id,
        MAX(poi.variant_name)::TEXT AS variant_name,
        SUM(COALESCE(poi.quantity, 0)) AS quantity,
        SUM(COALESCE(poi.line_total, 0)) AS amount
    FROM public.pos_order_items poi
    JOIN public.pos_orders po ON po.id = poi.order_id
    WHERE po.restaurant_id = p_restaurant_id
      AND po.created_at >= p_start
      AND po.created_at <= p_end
      AND COALESCE(poi.is_cancelled, false) = false
    GROUP BY poi.item_id, poi.variant_id
    ORDER BY SUM(COALESCE(poi.line_total, 0)) DESC;
$function$
;

-- Function: public.get_next_bill_number
CREATE OR REPLACE FUNCTION public.get_next_bill_number(p_restaurant_id uuid, p_custom_date date DEFAULT NULL::date)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_next_sequence BIGINT;
    v_configured_start BIGINT;
    v_max_existing BIGINT;
    v_final_start BIGINT;
    v_prefix TEXT;
    v_padding INT;
    v_date_str TEXT;
    v_bill_number TEXT;
    v_date DATE;
BEGIN
    -- Lock and fetch current sequence configuration from document_sequences
    -- This prevents concurrent bill generation and ensures atomicity
    BEGIN
        SELECT COALESCE(current_value, 0), COALESCE(prefix, 'BILL')
        INTO v_configured_start, v_prefix
        FROM document_sequences
        WHERE restaurant_id = p_restaurant_id 
          AND type = 'INVOICE'
        FOR UPDATE;
        
        -- If no row found, set defaults
        IF v_configured_start IS NULL THEN
            v_configured_start := 0;
        END IF;
        IF v_prefix IS NULL THEN
            v_prefix := 'BILL';
        END IF;
    EXCEPTION WHEN OTHERS THEN
        -- Table might not exist yet, use defaults
        v_configured_start := 0;
        v_prefix := 'BILL';
    END;
    
    -- Ensure prefix ends with hyphen for proper formatting
    IF v_prefix IS NULL OR v_prefix = '' THEN
        v_prefix := 'BILL';
    END IF;
    IF NOT v_prefix LIKE '%-' THEN
        v_prefix := v_prefix || '-';
    END IF;
    
    -- Determine padding: Calculate from the "next number" value
    -- If current_value = 9999 (meaning next will be 10000), then padding = 5
    -- If current_value = 99 (meaning next will be 100), then padding = 3
    -- Minimum padding is 4 for consistency (0001, 0010, 0100, 1000, etc.)
    v_padding := LENGTH((v_configured_start + 1)::TEXT);
    IF v_padding < 4 THEN
        v_padding := 4;
    END IF;
    
    -- Get the maximum sequence currently in use from existing bills
    -- For format "BILL-20260206-10001", SPLIT_PART(..., '-', 3) extracts "10001"
    -- Safely handle NULL and invalid formats (bills with fewer than 3 hyphen-separated parts)
    BEGIN
        SELECT COALESCE(MAX(
            CASE 
                WHEN bill_number IS NOT NULL 
                    AND LENGTH(SPLIT_PART(bill_number, '-', 3)) > 0 
                    AND SPLIT_PART(bill_number, '-', 3) ~ '^\d+$'  -- Only numeric
                THEN CAST(SPLIT_PART(bill_number, '-', 3) AS BIGINT)
                ELSE NULL
            END
        ), 0)
        INTO v_max_existing
        FROM pos_bills
        WHERE restaurant_id = p_restaurant_id;
    EXCEPTION WHEN OTHERS THEN
        -- Table or query failed, use 0
        v_max_existing := 0;
    END;
    
    -- Determine the final starting point
    -- Use the maximum of: (configured_start, max_existing_in_db)
    -- This respects user's configuration while ensuring no duplicates
    v_final_start := GREATEST(v_configured_start, v_max_existing);
    
    -- Next sequence is final_start + 1
    v_next_sequence := v_final_start + 1;
    
    -- Use provided date or today
    v_date := COALESCE(p_custom_date, CURRENT_DATE);
    
    -- Format date without hyphens (YYYYMMDD)
    v_date_str := TO_CHAR(v_date, 'YYYYMMDD');
    
    -- Build complete bill number: PREFIX-DATE-SEQUENCE (with proper padding)
    v_bill_number := v_prefix || v_date_str || '-' || LPAD(v_next_sequence::TEXT, v_padding, '0');
    
    RETURN v_bill_number;
END;
$function$
;

-- Function: public.get_next_kot_number
CREATE OR REPLACE FUNCTION public.get_next_kot_number(p_restaurant_id uuid, p_custom_date date DEFAULT NULL::date)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_next_sequence BIGINT;
    v_max_existing BIGINT;
    v_prefix TEXT;
    v_padding INT;
    v_date_str TEXT;
    v_kot_number TEXT;
    v_date DATE;
    v_start_of_day TIMESTAMP;
    v_end_of_day TIMESTAMP;
    v_lock_id BIGINT;
BEGIN
    v_prefix := 'KOT-';
    v_padding := 3;
    v_date := COALESCE(p_custom_date, CURRENT_DATE);
    v_date_str := TO_CHAR(v_date, 'YYYYMMDD');
    
    v_lock_id := abs(hashtext(p_restaurant_id::text || v_date_str));
    
    -- CRITICAL FIX: Use transaction-level lock instead of session-level
    PERFORM pg_advisory_xact_lock(v_lock_id);
    
    v_start_of_day := (v_date || ' 00:00:00')::TIMESTAMP;
    v_end_of_day := (v_date || ' 23:59:59')::TIMESTAMP;
    
    BEGIN
        SELECT COALESCE(MAX(
            CASE 
                WHEN kot_number IS NOT NULL 
                    AND LENGTH(SPLIT_PART(kot_number, '-', 3)) > 0 
                    AND SPLIT_PART(kot_number, '-', 3) ~ '^\d+$'
                THEN CAST(SPLIT_PART(kot_number, '-', 3) AS BIGINT)
                ELSE NULL
            END
        ), 0)
        INTO v_max_existing
        FROM kot_tickets
        WHERE restaurant_id = p_restaurant_id
          AND created_at >= v_start_of_day
          AND created_at < (v_end_of_day + INTERVAL '1 second');
    EXCEPTION WHEN OTHERS THEN
        v_max_existing := 0;
    END;
    
    v_next_sequence := v_max_existing + 1;
    v_kot_number := v_prefix || v_date_str || '-' || LPAD(v_next_sequence::TEXT, v_padding, '0');
    
    RETURN v_kot_number;
END;
$function$
;

-- Function: public.get_next_property_invoice_number
CREATE OR REPLACE FUNCTION public.get_next_property_invoice_number()
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
BEGIN
  RETURN 'INVO-' || LPAD(nextval('public.property_invoice_number_seq')::TEXT, 4, '0');
END;
$function$
;

-- Function: public.get_next_room_invoice_number
CREATE OR REPLACE FUNCTION public.get_next_room_invoice_number()
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
BEGIN
  RETURN 'INVO-' || LPAD(nextval('public.room_invoice_number_seq')::TEXT, 4, '0');
END;
$function$
;

-- Function: public.get_next_sequence
CREATE OR REPLACE FUNCTION public.get_next_sequence(p_restaurant_id uuid, p_type character varying)
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_seq_record RECORD;
    v_next_val BIGINT;
    v_formatted VARCHAR;
    v_default_prefix VARCHAR;
BEGIN
    -- Determine default prefix
    IF p_type = 'INVOICE' THEN
        v_default_prefix := 'INV-';
    ELSIF p_type = 'KOT' THEN
        v_default_prefix := 'KOT-';
    ELSE
        v_default_prefix := 'DOC-';
    END IF;

    -- Try to find existing sequence
    SELECT * INTO v_seq_record 
    FROM public.document_sequences 
    WHERE restaurant_id = p_restaurant_id AND type = p_type
    FOR UPDATE; -- Lock the row

    -- If not found, create it (Initialize)
    IF NOT FOUND THEN
        INSERT INTO public.document_sequences (restaurant_id, type, prefix, current_value, padding)
        VALUES (p_restaurant_id, p_type, v_default_prefix, 0, 4)
        RETURNING * INTO v_seq_record;
    END IF;

    -- Increment value
    v_next_val := v_seq_record.current_value + 1;

    -- Update table
    UPDATE public.document_sequences
    SET current_value = v_next_val, updated_at = CURRENT_TIMESTAMP
    WHERE id = v_seq_record.id;

    -- Format output (Prefix + Padded Number)
    v_formatted := v_seq_record.prefix || LPAD(v_next_val::TEXT, v_seq_record.padding, '0');

    RETURN v_formatted;
END;
$function$
;

-- Function: public.get_next_unified_invoice_number
CREATE OR REPLACE FUNCTION public.get_next_unified_invoice_number()
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
BEGIN
  RETURN 'INVO-' || LPAD(nextval('public.global_invoice_number_seq')::TEXT, 4, '0');
END;
$function$
;

-- Function: public.get_room_types_by_property
CREATE OR REPLACE FUNCTION public.get_room_types_by_property(property_uuid uuid)
 RETURNS TABLE(id uuid, name character varying, code character varying, property_id uuid)
 LANGUAGE sql
AS $function$
  SELECT id, name, code, property_id
  FROM public.room_types 
  WHERE property_id = property_uuid 
    AND is_active = true 
    AND is_deleted = false;
$function$
;

-- Function: public.get_rooms_with_details
CREATE OR REPLACE FUNCTION public.get_rooms_with_details()
 RETURNS TABLE(id uuid, property_id uuid, room_type_id uuid, room_number character varying, floor integer, wing character varying, view_type character varying, status character varying, key_code character varying, tax_percentages character varying, is_active boolean, is_deleted boolean, created_at timestamp without time zone, updated_at timestamp without time zone, created_by uuid, updated_by uuid, images jsonb, properties_admin jsonb, room_types jsonb)
 LANGUAGE plpgsql
AS $function$
BEGIN
  RETURN QUERY
  SELECT 
    r.id,
    r.property_id,
    r.room_type_id,
    r.room_number,
    r.floor,
    r.wing,
    r.view_type,
    r.status,
    r.key_code,
    r.tax_percentages,
    r.is_active,
    r.is_deleted,
    r.created_at,
    r.updated_at,
    r.created_by,
    r.updated_by,
    r.images,
    jsonb_build_object('name', p.name) as properties_admin,
    jsonb_build_object('name', rt.name, 'code', rt.code) as room_types
  FROM public.rooms r
  LEFT JOIN public.properties_admin p ON r.property_id = p.id
  LEFT JOIN public.room_types rt ON r.room_type_id = rt.id
  WHERE r.is_deleted = false
  ORDER BY r.created_at DESC;
END;
$function$
;

-- Function: public.handle_new_user
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$DECLARE
    default_role_id UUID;
BEGIN
    -- Get default role ID (guest)
    SELECT id INTO default_role_id FROM public.roles WHERE name = 'guest';
    
    -- Insert into users table
    INSERT INTO public.users (
        id,
        auth_user_id, 
        email, 
        role_id, 
        created_at, 
        updated_at
    )
    VALUES (
        NEW.id,
        NEW.id, 
        NEW.email, 
        default_role_id, 
        now(), 
        now()
    );
    
    RETURN NEW;
END;$function$
;

-- Function: public.handle_updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$function$
;

-- Function: public.handle_user_deletion
CREATE OR REPLACE FUNCTION public.handle_user_deletion()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    -- Only proceed if the user is being marked as deleted
    IF NEW.is_deleted = true AND OLD.is_deleted = false THEN
        -- Delete the auth user if auth_user_id exists
        IF OLD.auth_user_id IS NOT NULL THEN
            -- Note: This requires a service role key to work
            -- The actual deletion will be handled by the frontend for better error handling
            -- This trigger serves as documentation of the intended behavior
            NULL;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$function$
;

-- Function: public.has_permission
CREATE OR REPLACE FUNCTION public.has_permission(module_name text, permission_type text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.users u
        JOIN public.role_permissions rp ON u.role_id = rp.role_id
        JOIN public.permissions p ON rp.permission_id = p.id
        WHERE u.id = auth.uid() 
        AND u.is_active = true 
        AND u.is_deleted = false
        AND rp.is_active = true 
        AND rp.is_deleted = false
        AND p.is_active = true 
        AND p.is_deleted = false
        AND p.module = module_name
        AND (
            (permission_type = 'view' AND p.can_view = true) OR
            (permission_type = 'add' AND p.can_add = true) OR
            (permission_type = 'edit' AND p.can_edit = true) OR
            (permission_type = 'delete' AND p.can_delete = true)
        )
    );
$function$
;

-- Function: public.track_invoice_prefix_change
CREATE OR REPLACE FUNCTION public.track_invoice_prefix_change()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF OLD.invoice_prefix IS DISTINCT FROM NEW.invoice_prefix THEN
    NEW.invoice_prefix_history := array_append(
      COALESCE(OLD.invoice_prefix_history, '{}'),
      OLD.invoice_prefix
    );
  END IF;
  RETURN NEW;
END;
$function$
;

-- Function: public.update_bill_on_payment
CREATE OR REPLACE FUNCTION public.update_bill_on_payment()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE 
    v_total_paid DECIMAL(12,2); 
    v_bill_total DECIMAL(12,2);
    v_target_bill_id UUID;
BEGIN
    -- Determine which bill to update
    IF (TG_OP = 'DELETE') THEN
        v_target_bill_id := OLD.bill_id;
    ELSE
        v_target_bill_id := NEW.bill_id;
    END IF;
    
    -- If no bill is associated (pre-bill payment), do nothing yet.
    -- The status will be updated when the bill_id is eventually assigned to this payment.
    IF v_target_bill_id IS NULL THEN
        RETURN NULL; -- Return value ignored for AFTER triggers, but NULL is safe
    END IF;

    -- Calculate total paid for this specific bill (only SUCCESS status)
    SELECT COALESCE(SUM(amount), 0) INTO v_total_paid 
    FROM public.pos_payments 
    WHERE bill_id = v_target_bill_id AND status = 'SUCCESS';
    
    SELECT total_amount INTO v_bill_total 
    FROM public.pos_bills 
    WHERE id = v_target_bill_id;
    
    -- Update bill status
    UPDATE public.pos_bills 
    SET paid_amount = v_total_paid, 
        due_amount = v_bill_total - v_total_paid,
        payment_status = CASE 
            WHEN v_total_paid >= v_bill_total THEN 'PAID' 
            WHEN v_total_paid > 0 THEN 'PARTIAL' 
            ELSE 'PENDING' 
        END
    WHERE id = v_target_bill_id;
    
    RETURN NULL;
END;
$function$
;

-- Function: public.update_items_on_kot_status_change
CREATE OR REPLACE FUNCTION public.update_items_on_kot_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_item JSONB;
    v_item_ids UUID[];
BEGIN
    -- Extract item IDs from KOT
    SELECT ARRAY_AGG((item->>'item_id')::UUID)
    INTO v_item_ids
    FROM jsonb_array_elements(NEW.items) AS item;
    
    -- Update order items based on KOT status
    IF NEW.status = 'ACKNOWLEDGED' THEN
        UPDATE public.pos_order_items
        SET status = 'ACKNOWLEDGED', updated_at = CURRENT_TIMESTAMP
        WHERE order_id = NEW.order_id
        AND item_id = ANY(v_item_ids)
        AND kot_number = NEW.kot_number;
        
    ELSIF NEW.status = 'PREPARING' THEN
        UPDATE public.pos_order_items
        SET status = 'PREPARING', updated_at = CURRENT_TIMESTAMP
        WHERE order_id = NEW.order_id
        AND item_id = ANY(v_item_ids)
        AND kot_number = NEW.kot_number;
        
    ELSIF NEW.status = 'READY' THEN
        UPDATE public.pos_order_items
        SET status = 'READY', ready_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE order_id = NEW.order_id
        AND item_id = ANY(v_item_ids)
        AND kot_number = NEW.kot_number;
    END IF;
    
    RETURN NEW;
END;
$function$
;

-- Function: public.update_leads_updated_at
CREATE OR REPLACE FUNCTION public.update_leads_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$
;

-- Function: public.update_marketplace_bookings_updated_at
CREATE OR REPLACE FUNCTION public.update_marketplace_bookings_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$function$
;

-- Function: public.update_marketplace_config_updated_at
CREATE OR REPLACE FUNCTION public.update_marketplace_config_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$function$
;

-- Function: public.update_order_totals
CREATE OR REPLACE FUNCTION public.update_order_totals()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_order_id UUID;
    v_subtotal DECIMAL(12,2);
    v_tax_amount DECIMAL(12,2);
    v_cgst DECIMAL(12,2);
    v_sgst DECIMAL(12,2);
BEGIN
    v_order_id := COALESCE(NEW.order_id, OLD.order_id);
    
    -- Calculate totals (handle custom prices for open items)
    SELECT 
        COALESCE(SUM(
            CASE 
                WHEN is_open_item = true AND custom_price IS NOT NULL 
                THEN custom_price * quantity
                ELSE line_total + addons_total - discount_amount
            END
        ), 0),
        COALESCE(SUM(tax_amount), 0),
        COALESCE(SUM(cgst_amount), 0),
        COALESCE(SUM(sgst_amount), 0)
    INTO v_subtotal, v_tax_amount, v_cgst, v_sgst
    FROM public.pos_order_items
    WHERE order_id = v_order_id
    AND is_voided = false
    AND is_cancelled = false;
    
    -- Update order
    UPDATE public.pos_orders
    SET 
        subtotal = v_subtotal,
        tax_amount = v_tax_amount,
        cgst_amount = v_cgst,
        sgst_amount = v_sgst,
        total_amount = v_subtotal + v_tax_amount + service_charge - discount_amount + round_off,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = v_order_id;
    
    RETURN COALESCE(NEW, OLD);
END;
$function$
;

-- Function: public.update_refund_requests_mod_time
CREATE OR REPLACE FUNCTION public.update_refund_requests_mod_time()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$
;

-- Function: public.update_room_billing_updated_at
CREATE OR REPLACE FUNCTION public.update_room_billing_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$
;

-- Function: public.update_room_bookings_updated_at
CREATE OR REPLACE FUNCTION public.update_room_bookings_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$function$
;

-- Function: public.update_section_table_counts
CREATE OR REPLACE FUNCTION public.update_section_table_counts()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    -- Update the section's table count and capacity
    UPDATE public.restaurant_sections
    SET 
        total_tables = (
            SELECT COUNT(*) FROM public.restaurant_tables 
            WHERE section_id = COALESCE(NEW.section_id, OLD.section_id) 
            AND is_deleted = false AND is_active = true
        ),
        total_capacity = (
            SELECT COALESCE(SUM(capacity), 0) FROM public.restaurant_tables 
            WHERE section_id = COALESCE(NEW.section_id, OLD.section_id) 
            AND is_deleted = false AND is_active = true
        ),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = COALESCE(NEW.section_id, OLD.section_id);
    
    RETURN COALESCE(NEW, OLD);
END;
$function$
;

-- Function: public.update_table_on_bill_paid
CREATE OR REPLACE FUNCTION public.update_table_on_bill_paid()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$DECLARE
    v_table_id UUID;
    v_remaining_unpaid_bills INTEGER;
BEGIN
    IF NEW.payment_status = 'PAID' AND (OLD.payment_status IS NULL OR OLD.payment_status != 'PAID') THEN
        SELECT COUNT(*) INTO v_remaining_unpaid_bills
        FROM public.pos_bills
        WHERE order_id = NEW.order_id
          AND payment_status != 'PAID'
          AND id != NEW.id;

        IF v_remaining_unpaid_bills = 0 THEN
            SELECT table_id INTO v_table_id FROM public.pos_orders WHERE id = NEW.order_id;
            IF v_table_id IS NOT NULL THEN
                UPDATE public.restaurant_tables
                SET
                    status = 'AVAILABLE',
                    current_order_id = NULL,
                    occupied_at = NULL,
                    current_covers = 0
                WHERE id = v_table_id;

                UPDATE public.pos_orders
                SET
                    status = 'COMPLETED',
                    completed_at = CURRENT_TIMESTAMP
                WHERE id = NEW.order_id;
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;$function$
;

-- Function: public.update_table_on_order_create
CREATE OR REPLACE FUNCTION public.update_table_on_order_create()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.table_id IS NOT NULL AND NEW.order_type = 'DINE_IN' THEN
        UPDATE public.restaurant_tables 
        SET 
            status = 'OCCUPIED',
            current_order_id = NEW.id,
            current_covers = COALESCE(NEW.covers, 1),
            occupied_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.table_id;
    END IF;
    RETURN NEW;
END;
$function$
;

-- Function: public.update_updated_at_column
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$function$
;

-- Function: public.validate_booking_id
CREATE OR REPLACE FUNCTION public.validate_booking_id()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.booking_id IS NOT NULL THEN
        -- Check if it exists in property_bookings
        IF NOT EXISTS (SELECT 1 FROM property_bookings WHERE id = NEW.booking_id) THEN
            -- Check if it exists in room_bookings
            IF NOT EXISTS (SELECT 1 FROM room_bookings WHERE id = NEW.booking_id) THEN
                RAISE EXCEPTION 'booking_id % does not exist in property_bookings or room_bookings', NEW.booking_id;
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$
;

-- Function: public.validate_bulk_import_data
CREATE OR REPLACE FUNCTION public.validate_bulk_import_data(p_restaurant_id uuid, p_bill_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_errors TEXT[] := ARRAY[]::TEXT[];
    v_warnings TEXT[] := ARRAY[]::TEXT[];
    v_item JSONB;
    v_item_count INTEGER := 0;
BEGIN
    -- Check required fields
    IF p_bill_data->'items' IS NULL THEN
        v_errors := array_append(v_errors, 'Items array is required');
    ELSIF jsonb_array_length(p_bill_data->'items') = 0 THEN
        v_errors := array_append(v_errors, 'Items array cannot be empty');
    END IF;
    
    -- Validate each item
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_bill_data->'items')
    LOOP
        v_item_count := v_item_count + 1;
        
        IF v_item->>'item_name' IS NULL OR v_item->>'item_name' = '' THEN
            v_errors := array_append(v_errors, 'Item ' || v_item_count || ': item_name is required');
        END IF;
        
        IF v_item->>'unit_price' IS NULL THEN
            v_errors := array_append(v_errors, 'Item ' || v_item_count || ': unit_price is required');
        END IF;
        
        IF v_item->>'quantity' IS NULL THEN
            v_warnings := array_append(v_warnings, 'Item ' || v_item_count || ': quantity not specified, will default to 1');
        END IF;
    END LOOP;
    
    -- Check table number
    IF p_bill_data->>'table_number' IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM restaurant_tables 
            WHERE restaurant_id = p_restaurant_id 
            AND table_number = p_bill_data->>'table_number'
        ) THEN
            v_warnings := array_append(v_warnings, 'Table number "' || p_bill_data->>'table_number' || '" not found');
        END IF;
    END IF;
    
    -- Return validation result
    RETURN jsonb_build_object(
        'valid', array_length(v_errors, 1) IS NULL,
        'errors', to_jsonb(v_errors),
        'warnings', to_jsonb(v_warnings),
        'item_count', v_item_count
    );
END;
$function$
;

-- Function: public.validate_invoice_settings
CREATE OR REPLACE FUNCTION public.validate_invoice_settings(p_master_id uuid, p_prefix character varying, p_start_from integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_current_counter INTEGER;
  v_current_prefix VARCHAR(10);
  v_prefix_history TEXT[];
  v_num_digits INTEGER;
  v_candidate_invoice VARCHAR(50);
  v_max_used_counter INTEGER;
  v_conflict_exists BOOLEAN;
  v_is_prefix_reuse BOOLEAN;
  v_result JSONB;
BEGIN
  -- Get current master state
  SELECT invoice_counter, invoice_prefix, invoice_prefix_history, invoice_num_digits
  INTO v_current_counter, v_current_prefix, v_prefix_history, v_num_digits
  FROM public.master_properties
  WHERE id = p_master_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Master property not found.');
  END IF;

  -- Check if this is a prefix switch-back
  v_is_prefix_reuse := p_prefix = ANY(COALESCE(v_prefix_history, '{}'));

  -- If start_from is provided, check for conflicts
  IF p_start_from IS NOT NULL THEN
    -- Build candidate invoice number
    v_candidate_invoice := p_prefix || LPAD(p_start_from::TEXT, v_num_digits, '0');

    -- Check room_billing for conflict
    SELECT EXISTS(
      SELECT 1 FROM public.room_billing
      WHERE master_property_id = p_master_id
        AND invoice_number = v_candidate_invoice
    ) INTO v_conflict_exists;

    -- Also check property_billing
    IF NOT v_conflict_exists THEN
      SELECT EXISTS(
        SELECT 1 FROM public.property_billing
        WHERE master_property_id = p_master_id
          AND invoice_number = v_candidate_invoice
      ) INTO v_conflict_exists;
    END IF;

    IF v_conflict_exists THEN
      -- Find max used counter for this prefix under this master
      SELECT COALESCE(MAX(
        CAST(NULLIF(REGEXP_REPLACE(invoice_number, '[^0-9]', '', 'g'), '') AS INTEGER)
      ), 0)
      INTO v_max_used_counter
      FROM (
        SELECT invoice_number FROM public.room_billing
        WHERE master_property_id = p_master_id
          AND invoice_number LIKE p_prefix || '%'
          AND SUBSTRING(invoice_number FROM LENGTH(p_prefix) + 1) ~ '^\d+$'
        UNION ALL
        SELECT invoice_number FROM public.property_billing
        WHERE master_property_id = p_master_id
          AND invoice_number LIKE p_prefix || '%'
          AND SUBSTRING(invoice_number FROM LENGTH(p_prefix) + 1) ~ '^\d+$'
      ) combined;

      RETURN jsonb_build_object(
        'valid', false,
        'conflict_invoice', v_candidate_invoice,
        'max_used_counter', v_max_used_counter,
        'current_counter', v_current_counter,
        'message', format(
          'Invoice number %s already exists. Please either change the format or increase the counter beyond %s.',
          v_candidate_invoice, v_max_used_counter
        )
      );
    END IF;
  END IF;

  -- Build result
  v_result := jsonb_build_object(
    'valid', true,
    'next_invoice', p_prefix || LPAD(
      COALESCE(p_start_from, v_current_counter + 1)::TEXT, v_num_digits, '0'
    ),
    'current_counter', v_current_counter
  );

  -- Add prefix switch-back warning if applicable
  IF v_is_prefix_reuse THEN
    v_result := v_result || jsonb_build_object(
      'warning', format(
        'Switching back to prefix ''%s'' which was previously used. This may cause conflicts with existing invoices.',
        p_prefix
      )
    );
  END IF;

  RETURN v_result;
END;
$function$
;

-- Function: public.validate_pos_pin
CREATE OR REPLACE FUNCTION public.validate_pos_pin(p_restaurant_id uuid, p_pin_code character varying)
 RETURNS TABLE(user_id uuid, pos_role character varying, user_name character varying)
 LANGUAGE plpgsql
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        pu.user_id,
        pu.pos_role,
        CONCAT(u.first_name, ' ', u.last_name)::VARCHAR(255) as user_name
    FROM public.pos_users pu
    JOIN public.users u ON u.id = pu.user_id
    WHERE pu.restaurant_id = p_restaurant_id
    AND pu.pin_code = p_pin_code
    AND pu.is_active = true
    AND pu.is_deleted = false
    LIMIT 1;
END;
$function$
;


-- ══════════════════════════════════════════════════════════
-- TRIGGERS
-- ══════════════════════════════════════════════════════════
CREATE OR REPLACE TRIGGER "handle_accommodation_types_updated_at"
  BEFORE UPDATE
  ON "public"."accommodation_types"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_amenities_updated_at"
  BEFORE UPDATE
  ON "public"."amenities"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "update_amenities_admin_updated_at"
  BEFORE UPDATE
  ON "public"."amenities_admin"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "set_bill_send_logs_updated_at"
  BEFORE UPDATE
  ON "public"."bill_send_logs"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "update_booking_payments_updated_at"
  BEFORE UPDATE
  ON "public"."booking_payments"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_cancel_reasons_updated_at"
  BEFORE UPDATE
  ON "public"."cancel_reasons"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_carousel_images_updated_at"
  BEFORE UPDATE
  ON "public"."carousel_images"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "handle_celebration_events_updated_at"
  BEFORE UPDATE
  ON "public"."celebration_events"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "update_company_configuration_updated_at"
  BEFORE UPDATE
  ON "public"."company_configuration"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_company_settings_updated_at"
  BEFORE UPDATE
  ON "public"."company_settings"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_contact_messages_updated_at"
  BEFORE UPDATE
  ON "public"."contact_messages"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "handle_updated_at"
  BEFORE UPDATE
  ON "public"."customer_cart"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_updated_at"
  BEFORE UPDATE
  ON "public"."customers"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "update_customers_updated_at"
  BEFORE UPDATE
  ON "public"."customers"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_daily_room_rates_updated_at"
  BEFORE UPDATE
  ON "public"."daily_room_rates"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "handle_dining_experiences_updated_at"
  BEFORE UPDATE
  ON "public"."dining_experiences"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "update_discount_otp_requests_updated_at"
  BEFORE UPDATE
  ON "public"."discount_otp_requests"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "handle_event_packages_updated_at"
  BEFORE UPDATE
  ON "public"."event_packages"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_event_venue_packages_updated_at"
  BEFORE UPDATE
  ON "public"."event_venue_packages"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_events_showcase_updated_at"
  BEFORE UPDATE
  ON "public"."events_showcase"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "update_faqs_updated_at"
  BEFORE UPDATE
  ON "public"."faqs"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_feature_flags_updated_at"
  BEFORE UPDATE
  ON "public"."feature_flags"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_features_updated_at"
  BEFORE UPDATE
  ON "public"."features"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "handle_gallery_images_updated_at"
  BEFORE UPDATE
  ON "public"."gallery_images"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "update_inventory_item_recipes_updated_at"
  BEFORE UPDATE
  ON "public"."inventory_item_recipes"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_inventory_purchases_updated_at"
  BEFORE UPDATE
  ON "public"."inventory_purchases"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_inventory_raw_materials_updated_at"
  BEFORE UPDATE
  ON "public"."inventory_raw_materials"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_inventory_suppliers_updated_at"
  BEFORE UPDATE
  ON "public"."inventory_suppliers"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_inventory_units_updated_at"
  BEFORE UPDATE
  ON "public"."inventory_units"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_item_addons_updated_at"
  BEFORE UPDATE
  ON "public"."item_addons"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_item_variants_updated_at"
  BEFORE UPDATE
  ON "public"."item_variants"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_kitchen_departments_updated_at"
  BEFORE UPDATE
  ON "public"."kitchen_departments"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_kitchens_updated_at"
  BEFORE UPDATE
  ON "public"."kitchens"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "trg_update_items_on_kot_status"
  AFTER UPDATE
  ON "public"."kot_tickets"
  FOR EACH ROW
  EXECUTE FUNCTION update_items_on_kot_status_change();

CREATE OR REPLACE TRIGGER "update_kot_tickets_updated_at"
  BEFORE UPDATE
  ON "public"."kot_tickets"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_leads_updated_at_trigger"
  BEFORE UPDATE
  ON "public"."leads"
  FOR EACH ROW
  EXECUTE FUNCTION update_leads_updated_at();

CREATE OR REPLACE TRIGGER "update_marketplace_bookings_updated_at"
  BEFORE UPDATE
  ON "public"."marketplace_bookings"
  FOR EACH ROW
  EXECUTE FUNCTION update_marketplace_bookings_updated_at();

CREATE OR REPLACE TRIGGER "update_marketplace_config_updated_at"
  BEFORE UPDATE
  ON "public"."marketplace_config"
  FOR EACH ROW
  EXECUTE FUNCTION update_marketplace_config_updated_at();

CREATE OR REPLACE TRIGGER "track_invoice_prefix_change_trigger"
  BEFORE UPDATE
  ON "public"."master_properties"
  FOR EACH ROW
  EXECUTE FUNCTION track_invoice_prefix_change();

CREATE OR REPLACE TRIGGER "update_master_properties_updated_at"
  BEFORE UPDATE
  ON "public"."master_properties"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_menu_categories_updated_at"
  BEFORE UPDATE
  ON "public"."menu_categories"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_menu_items_updated_at"
  BEFORE UPDATE
  ON "public"."menu_items"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "handle_menus_updated_at"
  BEFORE UPDATE
  ON "public"."menus"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_operating_hours_updated_at"
  BEFORE UPDATE
  ON "public"."operating_hours"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_updated_at_permissions"
  BEFORE UPDATE
  ON "public"."permissions"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "trg_table_cleaning_on_payment"
  AFTER UPDATE
  ON "public"."pos_bills"
  FOR EACH ROW
  EXECUTE FUNCTION update_table_on_bill_paid();

CREATE OR REPLACE TRIGGER "update_pos_bills_updated_at"
  BEFORE UPDATE
  ON "public"."pos_bills"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_pos_coupon_codes_updated_at"
  BEFORE UPDATE
  ON "public"."pos_coupon_codes"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "tr_pos_import_jobs_updated_at"
  BEFORE UPDATE
  ON "public"."pos_import_jobs"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "tr_pos_import_tasks_updated_at"
  BEFORE UPDATE
  ON "public"."pos_import_tasks"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "trg_update_order_totals"
  AFTER DELETE OR UPDATE OR INSERT
  ON "public"."pos_order_items"
  FOR EACH ROW
  EXECUTE FUNCTION update_order_totals();

CREATE OR REPLACE TRIGGER "update_pos_order_items_updated_at"
  BEFORE UPDATE
  ON "public"."pos_order_items"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "trg_table_occupied_on_order"
  AFTER INSERT
  ON "public"."pos_orders"
  FOR EACH ROW
  EXECUTE FUNCTION update_table_on_order_create();

CREATE OR REPLACE TRIGGER "update_pos_orders_updated_at"
  BEFORE UPDATE
  ON "public"."pos_orders"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "trg_update_bill_on_payment"
  AFTER DELETE OR INSERT OR UPDATE
  ON "public"."pos_payments"
  FOR EACH ROW
  EXECUTE FUNCTION update_bill_on_payment();

CREATE OR REPLACE TRIGGER "update_pos_users_updated_at"
  BEFORE UPDATE
  ON "public"."pos_users"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "trg_ensure_single_default_template"
  BEFORE INSERT OR UPDATE
  ON "public"."print_templates"
  FOR EACH ROW
  EXECUTE FUNCTION ensure_single_default_template();

CREATE OR REPLACE TRIGGER "update_print_templates_updated_at"
  BEFORE UPDATE
  ON "public"."print_templates"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_printers_updated_at"
  BEFORE UPDATE
  ON "public"."printers"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_properties_updated_at"
  BEFORE UPDATE
  ON "public"."properties"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_properties_admin_updated_at"
  BEFORE UPDATE
  ON "public"."properties_admin"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "assign_property_invoice_number_trigger"
  BEFORE INSERT
  ON "public"."property_billing"
  FOR EACH ROW
  EXECUTE FUNCTION assign_property_invoice_number();

CREATE OR REPLACE TRIGGER "update_property_billing_updated_at"
  BEFORE UPDATE
  ON "public"."property_billing"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "trg_refund_requests_updated_at"
  BEFORE UPDATE
  ON "public"."refund_requests"
  FOR EACH ROW
  EXECUTE FUNCTION update_refund_requests_mod_time();

CREATE OR REPLACE TRIGGER "update_restaurant_areas_updated_at"
  BEFORE UPDATE
  ON "public"."restaurant_areas"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_restaurant_sections_updated_at"
  BEFORE UPDATE
  ON "public"."restaurant_sections"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "trg_update_section_counts"
  AFTER INSERT OR DELETE OR UPDATE
  ON "public"."restaurant_tables"
  FOR EACH ROW
  EXECUTE FUNCTION update_section_table_counts();

CREATE OR REPLACE TRIGGER "update_restaurant_tables_updated_at"
  BEFORE UPDATE
  ON "public"."restaurant_tables"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_restaurants_updated_at"
  BEFORE UPDATE
  ON "public"."restaurants"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "handle_updated_at_role_permissions"
  BEFORE UPDATE
  ON "public"."role_permissions"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_updated_at_roles"
  BEFORE UPDATE
  ON "public"."roles"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "update_room_amenities_updated_at"
  BEFORE UPDATE
  ON "public"."room_amenities"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "assign_invoice_number_with_grouping_trigger"
  BEFORE INSERT
  ON "public"."room_billing"
  FOR EACH ROW
  EXECUTE FUNCTION assign_invoice_number_with_grouping();

CREATE OR REPLACE TRIGGER "update_room_billing_updated_at"
  BEFORE UPDATE
  ON "public"."room_billing"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_room_bookings_updated_at"
  BEFORE UPDATE
  ON "public"."room_bookings"
  FOR EACH ROW
  EXECUTE FUNCTION update_room_bookings_updated_at();

CREATE OR REPLACE TRIGGER "update_room_type_master_updated_at"
  BEFORE UPDATE
  ON "public"."room_type_master"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_room_type_master_amenities_updated_at"
  BEFORE UPDATE
  ON "public"."room_type_master_amenities"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_room_types_updated_at"
  BEFORE UPDATE
  ON "public"."room_types"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "update_rooms_updated_at"
  BEFORE UPDATE
  ON "public"."rooms"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "handle_services_updated_at"
  BEFORE UPDATE
  ON "public"."services"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_swipe_cards_updated_at"
  BEFORE UPDATE
  ON "public"."swipe_cards"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_team_members_updated_at"
  BEFORE UPDATE
  ON "public"."team_members"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "handle_templates_updated_at"
  BEFORE UPDATE
  ON "public"."templates"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "update_transactions_updated_at"
  BEFORE UPDATE
  ON "public"."transactions"
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER "validate_transactions_booking_id"
  BEFORE INSERT OR UPDATE
  ON "public"."transactions"
  FOR EACH ROW
  EXECUTE FUNCTION validate_booking_id();

CREATE OR REPLACE TRIGGER "handle_updated_at_users"
  BEFORE UPDATE
  ON "public"."users"
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE OR REPLACE TRIGGER "on_user_deleted"
  AFTER UPDATE
  ON "public"."users"
  FOR EACH ROW
  EXECUTE FUNCTION handle_user_deletion();


-- ══════════════════════════════════════════════════════════
-- INDEXES
-- ══════════════════════════════════════════════════════════
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_type ON public.app_audit_logs USING btree (action_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category ON public.app_audit_logs USING btree (category);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.app_audit_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_restaurant ON public.app_audit_logs USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON public.app_audit_logs USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_app_logs_action_type ON public.app_logs USING btree (action_type);
CREATE INDEX IF NOT EXISTS idx_app_logs_category ON public.app_logs USING btree (category);
CREATE INDEX IF NOT EXISTS idx_app_logs_created_at ON public.app_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_logs_level ON public.app_logs USING btree (log_level);
CREATE INDEX IF NOT EXISTS idx_app_logs_level_created ON public.app_logs USING btree (log_level, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_logs_restaurant ON public.app_logs USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_app_logs_restaurant_created ON public.app_logs USING btree (restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_logs_source ON public.app_logs USING btree (source);
CREATE INDEX IF NOT EXISTS idx_app_logs_user ON public.app_logs USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_bill_send_logs_order_id ON public.bill_send_logs USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_bill_send_logs_restaurant_id ON public.bill_send_logs USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS blog_posts_slug_key ON public.blog_posts USING btree (slug);
CREATE INDEX IF NOT EXISTS idx_booking_payments_payment_date ON public.booking_payments USING btree (payment_date);
CREATE INDEX IF NOT EXISTS idx_booking_payments_property_billing_id ON public.booking_payments USING btree (property_billing_id);
CREATE INDEX IF NOT EXISTS idx_booking_payments_property_booking_id ON public.booking_payments USING btree (property_booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_payments_room_billing_id ON public.booking_payments USING btree (room_billing_id);
CREATE INDEX IF NOT EXISTS idx_booking_payments_room_booking_id ON public.booking_payments USING btree (room_booking_id);
CREATE UNIQUE INDEX IF NOT EXISTS company_configuration_setting_category_setting_key_key ON public.company_configuration USING btree (setting_category, setting_key);
CREATE INDEX IF NOT EXISTS idx_company_configuration_active ON public.company_configuration USING btree (is_active);
CREATE INDEX IF NOT EXISTS idx_company_configuration_category ON public.company_configuration USING btree (setting_category);
CREATE UNIQUE INDEX IF NOT EXISTS company_settings_setting_key_key ON public.company_settings USING btree (setting_key);
CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at ON public.contact_messages USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON public.contact_messages USING btree (status);
CREATE UNIQUE INDEX IF NOT EXISTS customer_cart_unique_property ON public.customer_cart USING btree (customer_id, property_id, check_in_date, check_out_date) WHERE (((item_type)::text = 'property'::text) AND (property_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS customer_cart_unique_room ON public.customer_cart USING btree (customer_id, room_id, check_in_date, check_out_date) WHERE (((item_type)::text = 'room'::text) AND (room_id IS NOT NULL));
CREATE INDEX IF NOT EXISTS idx_customer_cart_customer_id ON public.customer_cart USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_cart_dates ON public.customer_cart USING btree (check_in_date, check_out_date);
CREATE INDEX IF NOT EXISTS idx_customer_cart_item_type ON public.customer_cart USING btree (item_type);
CREATE INDEX IF NOT EXISTS idx_customer_cart_property_id ON public.customer_cart USING btree (property_id);
CREATE INDEX IF NOT EXISTS idx_customer_cart_room_id ON public.customer_cart USING btree (room_id) WHERE (room_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_customer_cart_room_type_id ON public.customer_cart USING btree (room_type_id);
CREATE INDEX IF NOT EXISTS idx_customers_company_name ON public.customers USING btree (company_name);
CREATE INDEX IF NOT EXISTS idx_customers_contact ON public.customers USING btree (contact);
CREATE INDEX IF NOT EXISTS idx_customers_email ON public.customers USING btree (email);
CREATE INDEX IF NOT EXISTS idx_customers_guest_details ON public.customers USING gin (guest_details);
CREATE INDEX IF NOT EXISTS idx_customers_id_proof_type ON public.customers USING btree (id_proof_type);
CREATE INDEX IF NOT EXISTS idx_customers_is_active ON public.customers USING btree (is_active);
CREATE INDEX IF NOT EXISTS idx_customers_name ON public.customers USING btree (name);
CREATE UNIQUE INDEX IF NOT EXISTS daily_room_rates_unique ON public.daily_room_rates USING btree (property_id, room_type_id, rate_date);
CREATE INDEX IF NOT EXISTS idx_daily_room_rates_date ON public.daily_room_rates USING btree (rate_date);
CREATE INDEX IF NOT EXISTS idx_daily_room_rates_property_id ON public.daily_room_rates USING btree (property_id);
CREATE INDEX IF NOT EXISTS idx_daily_room_rates_property_room_type ON public.daily_room_rates USING btree (property_id, room_type_id);
CREATE INDEX IF NOT EXISTS idx_daily_room_rates_room_type_id ON public.daily_room_rates USING btree (room_type_id);
CREATE UNIQUE INDEX IF NOT EXISTS department_printers_unique ON public.department_printers USING btree (department_id, printer_id);
CREATE INDEX IF NOT EXISTS idx_department_printers_department_id ON public.department_printers USING btree (department_id);
CREATE INDEX IF NOT EXISTS idx_department_printers_printer_id ON public.department_printers USING btree (printer_id);
CREATE INDEX IF NOT EXISTS idx_discount_otp_expires ON public.discount_otp_requests USING btree (expires_at);
CREATE INDEX IF NOT EXISTS idx_discount_otp_restaurant ON public.discount_otp_requests USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_discount_otp_status ON public.discount_otp_requests USING btree (status) WHERE ((status)::text = 'PENDING'::text);
CREATE UNIQUE INDEX IF NOT EXISTS document_sequences_unique ON public.document_sequences USING btree (restaurant_id, type);
CREATE INDEX IF NOT EXISTS idx_faqs_display_order ON public.faqs USING btree (display_order);
CREATE INDEX IF NOT EXISTS idx_faqs_is_active ON public.faqs USING btree (is_active);
CREATE UNIQUE INDEX IF NOT EXISTS feature_flags_flag_key_key ON public.feature_flags USING btree (flag_key);
CREATE INDEX IF NOT EXISTS idx_feature_flags_category ON public.feature_flags USING btree (category);
CREATE INDEX IF NOT EXISTS idx_feature_flags_enabled ON public.feature_flags USING btree (is_enabled);
CREATE INDEX IF NOT EXISTS idx_feature_flags_key ON public.feature_flags USING btree (flag_key);
CREATE INDEX IF NOT EXISTS idx_feature_flags_template ON public.feature_flags USING btree (template);
CREATE INDEX IF NOT EXISTS idx_inventory_item_recipes_menu_item_id ON public.inventory_item_recipes USING btree (menu_item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_item_recipes_raw_material_id ON public.inventory_item_recipes USING btree (raw_material_id);
CREATE INDEX IF NOT EXISTS idx_inventory_item_recipes_restaurant_id ON public.inventory_item_recipes USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS inventory_item_recipes_unique ON public.inventory_item_recipes USING btree (menu_item_id, raw_material_id);
CREATE INDEX IF NOT EXISTS idx_inventory_purchase_items_purchase_id ON public.inventory_purchase_items USING btree (purchase_id);
CREATE INDEX IF NOT EXISTS idx_inventory_purchase_items_raw_material_id ON public.inventory_purchase_items USING btree (raw_material_id);
CREATE INDEX IF NOT EXISTS idx_inventory_purchases_date ON public.inventory_purchases USING btree (purchase_date);
CREATE INDEX IF NOT EXISTS idx_inventory_purchases_restaurant_id ON public.inventory_purchases USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_purchases_supplier_id ON public.inventory_purchases USING btree (supplier_id);
CREATE INDEX IF NOT EXISTS idx_inventory_raw_materials_restaurant_id ON public.inventory_raw_materials USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_raw_materials_unit_id ON public.inventory_raw_materials USING btree (unit_id);
CREATE UNIQUE INDEX IF NOT EXISTS inventory_raw_materials_code_unique ON public.inventory_raw_materials USING btree (restaurant_id, code);
CREATE INDEX IF NOT EXISTS idx_inventory_stock_created_at ON public.inventory_stock USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_inventory_stock_raw_material_id ON public.inventory_stock USING btree (raw_material_id);
CREATE INDEX IF NOT EXISTS idx_inventory_stock_restaurant_id ON public.inventory_stock USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_stock_assignments_created_at ON public.inventory_stock_assignments USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_inventory_stock_assignments_department_id ON public.inventory_stock_assignments USING btree (department_id);
CREATE INDEX IF NOT EXISTS idx_inventory_stock_assignments_raw_material_id ON public.inventory_stock_assignments USING btree (raw_material_id);
CREATE INDEX IF NOT EXISTS idx_inventory_stock_assignments_restaurant_id ON public.inventory_stock_assignments USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_suppliers_restaurant_id ON public.inventory_suppliers USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_units_restaurant_id ON public.inventory_units USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS inventory_units_code_unique ON public.inventory_units USING btree (restaurant_id, code);
CREATE INDEX IF NOT EXISTS idx_ip_verification_otps_restaurant ON public.ip_verification_otps USING btree (restaurant_id, is_verified, expires_at);
CREATE INDEX IF NOT EXISTS idx_item_addon_mapping_addon_id ON public.item_addon_mapping USING btree (addon_id);
CREATE INDEX IF NOT EXISTS idx_item_addon_mapping_item_id ON public.item_addon_mapping USING btree (item_id);
CREATE UNIQUE INDEX IF NOT EXISTS item_addon_mapping_unique ON public.item_addon_mapping USING btree (item_id, addon_id);
CREATE INDEX IF NOT EXISTS idx_item_addons_restaurant_id ON public.item_addons USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_item_variants_is_default ON public.item_variants USING btree (item_id, is_default) WHERE (is_default = true);
CREATE INDEX IF NOT EXISTS idx_item_variants_item_id ON public.item_variants USING btree (item_id);
CREATE INDEX IF NOT EXISTS idx_kitchen_departments_kitchen_id ON public.kitchen_departments USING btree (kitchen_id);
CREATE INDEX IF NOT EXISTS idx_kitchen_departments_restaurant_id ON public.kitchen_departments USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS kitchen_departments_code_unique ON public.kitchen_departments USING btree (kitchen_id, code);
CREATE INDEX IF NOT EXISTS idx_kitchens_restaurant_id ON public.kitchens USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS kitchens_restaurant_unique ON public.kitchens USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_kot_tickets_department_id ON public.kot_tickets USING btree (department_id);
CREATE INDEX IF NOT EXISTS idx_kot_tickets_order_id ON public.kot_tickets USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_kot_tickets_printed_at ON public.kot_tickets USING btree (restaurant_id, printed_at DESC);
CREATE INDEX IF NOT EXISTS idx_kot_tickets_restaurant_id ON public.kot_tickets USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_kot_tickets_status ON public.kot_tickets USING btree (restaurant_id, status);
CREATE INDEX IF NOT EXISTS idx_kot_tickets_ticket_type ON public.kot_tickets USING btree (restaurant_id, ticket_type);
CREATE UNIQUE INDEX IF NOT EXISTS kot_tickets_number_unique ON public.kot_tickets USING btree (restaurant_id, kot_number) WHERE (kot_number IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_marketplace_bookings_external_id ON public.marketplace_bookings USING btree (external_booking_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_bookings_marketplace_name ON public.marketplace_bookings USING btree (marketplace_name);
CREATE INDEX IF NOT EXISTS idx_marketplace_bookings_room_booking_id ON public.marketplace_bookings USING btree (room_booking_id);
CREATE UNIQUE INDEX IF NOT EXISTS marketplace_bookings_external_booking_id_key ON public.marketplace_bookings USING btree (external_booking_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_config_active ON public.marketplace_config USING btree (is_active);
CREATE INDEX IF NOT EXISTS idx_marketplace_config_name ON public.marketplace_config USING btree (marketplace_name);
CREATE UNIQUE INDEX IF NOT EXISTS marketplace_config_marketplace_name_key ON public.marketplace_config USING btree (marketplace_name);
CREATE INDEX IF NOT EXISTS idx_marketplace_sync_log_property_id ON public.marketplace_sync_log USING btree (property_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_sync_log_room_type_id ON public.marketplace_sync_log USING btree (room_type_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_sync_log_status ON public.marketplace_sync_log USING btree (status);
CREATE INDEX IF NOT EXISTS idx_marketplace_sync_log_sync_type ON public.marketplace_sync_log USING btree (sync_type);
CREATE INDEX IF NOT EXISTS idx_marketplace_sync_log_synced_at ON public.marketplace_sync_log USING btree (synced_at);
CREATE UNIQUE INDEX IF NOT EXISTS master_properties_code_key ON public.master_properties USING btree (code);
CREATE INDEX IF NOT EXISTS idx_menu_categories_department_id ON public.menu_categories USING btree (department_id);
CREATE INDEX IF NOT EXISTS idx_menu_categories_display_order ON public.menu_categories USING btree (restaurant_id, display_order);
CREATE INDEX IF NOT EXISTS idx_menu_categories_restaurant_id ON public.menu_categories USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS menu_categories_code_unique ON public.menu_categories USING btree (restaurant_id, code);
CREATE INDEX IF NOT EXISTS idx_menu_item_departments_department_id ON public.menu_item_departments USING btree (department_id);
CREATE INDEX IF NOT EXISTS idx_menu_item_departments_menu_item_id ON public.menu_item_departments USING btree (menu_item_id);
CREATE UNIQUE INDEX IF NOT EXISTS menu_item_departments_unique ON public.menu_item_departments USING btree (menu_item_id, department_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_category_id ON public.menu_items USING btree (category_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_department_id ON public.menu_items USING btree (department_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_is_available ON public.menu_items USING btree (restaurant_id, is_available) WHERE (is_available = true);
CREATE INDEX IF NOT EXISTS idx_menu_items_is_open_item ON public.menu_items USING btree (restaurant_id, is_open_item) WHERE (is_open_item = true);
CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant_id ON public.menu_items USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS menu_items_code_unique ON public.menu_items USING btree (restaurant_id, code);
CREATE INDEX IF NOT EXISTS idx_notes_master_restaurant_display_order ON public.notes_master USING btree (restaurant_id, display_order, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_obs_activities_created_at ON public.obs_activities USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_obs_activities_created_source ON public.obs_activities USING btree (created_at DESC, source);
CREATE INDEX IF NOT EXISTS idx_obs_activities_path ON public.obs_activities USING btree (path);
CREATE INDEX IF NOT EXISTS idx_obs_activities_request_id ON public.obs_activities USING btree (request_id);
CREATE INDEX IF NOT EXISTS idx_obs_activities_restaurant_id ON public.obs_activities USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_obs_activities_user_id ON public.obs_activities USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_obs_api_calls_created_at ON public.obs_api_calls USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_obs_api_calls_created_source ON public.obs_api_calls USING btree (created_at DESC, source);
CREATE INDEX IF NOT EXISTS idx_obs_api_calls_path ON public.obs_api_calls USING btree (path);
CREATE INDEX IF NOT EXISTS idx_obs_api_calls_request_id ON public.obs_api_calls USING btree (request_id);
CREATE INDEX IF NOT EXISTS idx_obs_api_calls_restaurant_id ON public.obs_api_calls USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_obs_api_calls_status_code ON public.obs_api_calls USING btree (status_code);
CREATE INDEX IF NOT EXISTS idx_obs_api_calls_user_id ON public.obs_api_calls USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_obs_errors_created_at ON public.obs_errors USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_obs_errors_created_source ON public.obs_errors USING btree (created_at DESC, source);
CREATE INDEX IF NOT EXISTS idx_obs_errors_path ON public.obs_errors USING btree (path);
CREATE INDEX IF NOT EXISTS idx_obs_errors_request_id ON public.obs_errors USING btree (request_id);
CREATE INDEX IF NOT EXISTS idx_obs_errors_restaurant_id ON public.obs_errors USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_obs_errors_user_id ON public.obs_errors USING btree (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS page_content_template_id_page_name_section_name_content_key_key ON public.page_content USING btree (template_id, page_name, section_name, content_key);
CREATE UNIQUE INDEX IF NOT EXISTS permissions_name_key ON public.permissions USING btree (name);
CREATE INDEX IF NOT EXISTS idx_pos_activity_logs_action ON public.pos_activity_logs USING btree (action);
CREATE INDEX IF NOT EXISTS idx_pos_activity_logs_created_at ON public.pos_activity_logs USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_pos_activity_logs_restaurant_id ON public.pos_activity_logs USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_pos_api_logs_created_at ON public.pos_api_logs USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_pos_api_logs_restaurant_id ON public.pos_api_logs USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_pos_api_logs_status ON public.pos_api_logs USING btree (response_status);
CREATE INDEX IF NOT EXISTS idx_pos_bills_is_gst_bill ON public.pos_bills USING btree (is_gst_bill);
CREATE INDEX IF NOT EXISTS idx_pos_bills_order_id ON public.pos_bills USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_pos_bills_restaurant_id ON public.pos_bills USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_pos_bills_split_group ON public.pos_bills USING btree (split_group_id) WHERE (split_group_id IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS pos_bills_number_unique ON public.pos_bills USING btree (restaurant_id, bill_number);
CREATE UNIQUE INDEX IF NOT EXISTS coupon_code_unique_per_restaurant ON public.pos_coupon_codes USING btree (restaurant_id, code);
CREATE INDEX IF NOT EXISTS idx_coupons_active ON public.pos_coupon_codes USING btree (is_active) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_coupons_code ON public.pos_coupon_codes USING btree (code);
CREATE INDEX IF NOT EXISTS idx_coupons_restaurant ON public.pos_coupon_codes USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_import_tasks_job_filename ON public.pos_import_tasks USING btree (job_id, filename);
CREATE INDEX IF NOT EXISTS idx_pos_order_items_active_order_id ON public.pos_order_items USING btree (order_id, id) INCLUDE (item_id, item_name, variant_id, variant_name, quantity, line_total) WHERE (COALESCE(is_cancelled, false) = false);
CREATE INDEX IF NOT EXISTS idx_pos_order_items_cancelled ON public.pos_order_items USING btree (order_id, is_cancelled);
CREATE INDEX IF NOT EXISTS idx_pos_order_items_department_id ON public.pos_order_items USING btree (department_id);
CREATE INDEX IF NOT EXISTS idx_pos_order_items_item_id ON public.pos_order_items USING btree (item_id);
CREATE INDEX IF NOT EXISTS idx_pos_order_items_kot_number ON public.pos_order_items USING btree (kot_number);
CREATE INDEX IF NOT EXISTS idx_pos_order_items_open_item ON public.pos_order_items USING btree (order_id, is_open_item) WHERE (is_open_item = true);
CREATE INDEX IF NOT EXISTS idx_pos_order_items_order_id ON public.pos_order_items USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_pos_order_items_status ON public.pos_order_items USING btree (status);
CREATE INDEX IF NOT EXISTS idx_pos_orders_bill_token ON public.pos_orders USING btree (bill_token);
CREATE INDEX IF NOT EXISTS idx_pos_orders_created_by ON public.pos_orders USING btree (created_by);
CREATE INDEX IF NOT EXISTS idx_pos_orders_created_offline ON public.pos_orders USING btree (created_offline) WHERE (created_offline = true);
CREATE INDEX IF NOT EXISTS idx_pos_orders_customer_id ON public.pos_orders USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_pos_orders_has_part_payment ON public.pos_orders USING btree (restaurant_id, imported_part_payment) WHERE (imported_part_payment = true);
CREATE INDEX IF NOT EXISTS idx_pos_orders_imported_part_payment ON public.pos_orders USING btree (restaurant_id, imported_part_payment) WHERE (imported_part_payment = true);
CREATE INDEX IF NOT EXISTS idx_pos_orders_is_gst_bill ON public.pos_orders USING btree (is_gst_bill);
CREATE INDEX IF NOT EXISTS idx_pos_orders_order_time ON public.pos_orders USING btree (restaurant_id, order_time DESC);
CREATE INDEX IF NOT EXISTS idx_pos_orders_restaurant_created_at ON public.pos_orders USING btree (restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pos_orders_restaurant_id ON public.pos_orders USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_pos_orders_status ON public.pos_orders USING btree (restaurant_id, status);
CREATE INDEX IF NOT EXISTS idx_pos_orders_table_id ON public.pos_orders USING btree (table_id);
CREATE INDEX IF NOT EXISTS idx_pos_orders_tax_breakdown ON public.pos_orders USING gin (tax_breakdown);
CREATE INDEX IF NOT EXISTS idx_pos_payments_bill_id ON public.pos_payments USING btree (bill_id);
CREATE INDEX IF NOT EXISTS idx_pos_payments_order_id ON public.pos_payments USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_pos_users_pin_code ON public.pos_users USING btree (restaurant_id, pin_code);
CREATE INDEX IF NOT EXISTS idx_pos_users_restaurant_id ON public.pos_users USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_pos_users_user_id ON public.pos_users USING btree (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS pos_users_unique ON public.pos_users USING btree (user_id, restaurant_id);
CREATE INDEX IF NOT EXISTS idx_print_templates_default ON public.print_templates USING btree (restaurant_id, template_type, is_default) WHERE ((is_default = true) AND (is_deleted = false));
CREATE INDEX IF NOT EXISTS idx_print_templates_restaurant_id ON public.print_templates USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_print_templates_type ON public.print_templates USING btree (restaurant_id, template_type);
CREATE INDEX IF NOT EXISTS idx_printers_is_bill ON public.printers USING btree (is_bill_printer) WHERE (is_bill_printer = true);
CREATE INDEX IF NOT EXISTS idx_printers_is_kot ON public.printers USING btree (is_kot_printer) WHERE (is_kot_printer = true);
CREATE INDEX IF NOT EXISTS idx_printers_restaurant_id ON public.printers USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_properties_admin_external_code ON public.properties_admin USING btree (external_property_code);
CREATE INDEX IF NOT EXISTS idx_properties_admin_master_id ON public.properties_admin USING btree (master_property_id);
CREATE UNIQUE INDEX IF NOT EXISTS properties_admin_code_key ON public.properties_admin USING btree (code);
CREATE INDEX IF NOT EXISTS idx_billing_booking_id ON public.property_billing USING btree (booking_id);
CREATE INDEX IF NOT EXISTS idx_billing_payment_status ON public.property_billing USING btree (payment_status);
CREATE INDEX IF NOT EXISTS idx_property_billing_company_name ON public.property_billing USING btree (company_name);
CREATE INDEX IF NOT EXISTS idx_property_billing_invoice_number ON public.property_billing USING btree (invoice_number);
CREATE INDEX IF NOT EXISTS idx_property_billing_master_invoice ON public.property_billing USING btree (master_property_id, invoice_number) WHERE (master_property_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_property_billing_master_property_id ON public.property_billing USING btree (master_property_id);
CREATE INDEX IF NOT EXISTS idx_property_billing_transaction_id ON public.property_billing USING btree (transaction_id);
CREATE UNIQUE INDEX IF NOT EXISTS property_billing_invoice_number_unique ON public.property_billing USING btree (invoice_number);
CREATE INDEX IF NOT EXISTS idx_property_bookings_check_in_date ON public.property_bookings USING btree (check_in_date);
CREATE INDEX IF NOT EXISTS idx_property_bookings_company_name ON public.property_bookings USING btree (company_name);
CREATE INDEX IF NOT EXISTS idx_property_bookings_customer_id ON public.property_bookings USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_property_bookings_lead_id ON public.property_bookings USING btree (lead_id);
CREATE INDEX IF NOT EXISTS idx_property_bookings_property_id ON public.property_bookings USING btree (property_id);
CREATE INDEX IF NOT EXISTS idx_property_bookings_status ON public.property_bookings USING btree (status);
CREATE INDEX IF NOT EXISTS idx_refund_booking ON public.refund_requests USING btree (booking_id);
CREATE INDEX IF NOT EXISTS idx_refund_created_at ON public.refund_requests USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_refund_customer ON public.refund_requests USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_refund_status ON public.refund_requests USING btree (status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_refund_id ON public.refund_requests USING btree (refund_id) WHERE (refund_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_refund_transactions_request_id ON public.refund_transactions USING btree (refund_request_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_areas_display_order ON public.restaurant_areas USING btree (restaurant_id, display_order);
CREATE INDEX IF NOT EXISTS idx_restaurant_areas_restaurant_id ON public.restaurant_areas USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS restaurant_areas_code_unique ON public.restaurant_areas USING btree (restaurant_id, code);
CREATE INDEX IF NOT EXISTS idx_restaurant_sections_area_id ON public.restaurant_sections USING btree (area_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_sections_display_order ON public.restaurant_sections USING btree (area_id, display_order);
CREATE INDEX IF NOT EXISTS idx_restaurant_sections_restaurant_id ON public.restaurant_sections USING btree (restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS restaurant_sections_code_unique ON public.restaurant_sections USING btree (area_id, code);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_area_id ON public.restaurant_tables USING btree (area_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_current_order ON public.restaurant_tables USING btree (current_order_id) WHERE (current_order_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_display_order ON public.restaurant_tables USING btree (section_id, display_order);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_restaurant_id ON public.restaurant_tables USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_section_id ON public.restaurant_tables USING btree (section_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_status ON public.restaurant_tables USING btree (restaurant_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS restaurant_tables_number_unique ON public.restaurant_tables USING btree (restaurant_id, table_number);
CREATE INDEX IF NOT EXISTS idx_restaurants_code ON public.restaurants USING btree (code);
CREATE INDEX IF NOT EXISTS idx_restaurants_delivery_enabled ON public.restaurants USING btree (is_active, delivery_enabled) WHERE ((is_active = true) AND (delivery_enabled = true));
CREATE INDEX IF NOT EXISTS idx_restaurants_is_active ON public.restaurants USING btree (is_active) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_restaurants_loyalty_enabled ON public.restaurants USING btree (is_active, loyalty_program_enabled) WHERE ((is_active = true) AND (loyalty_program_enabled = true));
CREATE INDEX IF NOT EXISTS idx_restaurants_order_types ON public.restaurants USING btree (is_active, dine_in_enabled, takeaway_enabled, delivery_enabled) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_restaurants_property_id ON public.restaurants USING btree (property_id);
CREATE INDEX IF NOT EXISTS idx_restaurants_sync_code ON public.restaurants USING btree (sync_code);
CREATE INDEX IF NOT EXISTS idx_restaurants_taxes ON public.restaurants USING gin (taxes);
CREATE UNIQUE INDEX IF NOT EXISTS restaurants_code_unique ON public.restaurants USING btree (code);
CREATE UNIQUE INDEX IF NOT EXISTS restaurants_sync_code_key ON public.restaurants USING btree (sync_code);
CREATE UNIQUE INDEX IF NOT EXISTS role_permissions_role_id_permission_id_key ON public.role_permissions USING btree (role_id, permission_id);
CREATE UNIQUE INDEX IF NOT EXISTS roles_name_key ON public.roles USING btree (name);
CREATE INDEX IF NOT EXISTS idx_room_amenities_amenity_id ON public.room_amenities USING btree (amenity_id);
CREATE INDEX IF NOT EXISTS idx_room_amenities_room_id ON public.room_amenities USING btree (room_id);
CREATE UNIQUE INDEX IF NOT EXISTS room_amenities_room_amenity_unique ON public.room_amenities USING btree (room_id, amenity_id);
CREATE INDEX IF NOT EXISTS idx_room_billing_company_name ON public.room_billing USING btree (company_name);
CREATE INDEX IF NOT EXISTS idx_room_billing_invoice_number ON public.room_billing USING btree (invoice_number);
CREATE INDEX IF NOT EXISTS idx_room_billing_master_invoice ON public.room_billing USING btree (master_property_id, invoice_number) WHERE (master_property_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_room_billing_master_property_id ON public.room_billing USING btree (master_property_id);
CREATE INDEX IF NOT EXISTS idx_room_billing_transaction_id ON public.room_billing USING btree (transaction_id) WHERE (transaction_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_room_bookings_adult_guests ON public.room_bookings USING gin (adult_guests);
CREATE INDEX IF NOT EXISTS idx_room_bookings_booking_source ON public.room_bookings USING btree (booking_source);
CREATE INDEX IF NOT EXISTS idx_room_bookings_child_guests ON public.room_bookings USING gin (child_guests);
CREATE INDEX IF NOT EXISTS idx_room_bookings_company_name ON public.room_bookings USING btree (company_name);
CREATE INDEX IF NOT EXISTS idx_room_bookings_created_at ON public.room_bookings USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_room_bookings_customer_id ON public.room_bookings USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_room_bookings_dates ON public.room_bookings USING btree (check_in_date, check_out_date);
CREATE INDEX IF NOT EXISTS idx_room_bookings_external_booking_id ON public.room_bookings USING btree (external_booking_id);
CREATE INDEX IF NOT EXISTS idx_room_bookings_room_id ON public.room_bookings USING btree (room_id);
CREATE INDEX IF NOT EXISTS idx_room_bookings_status ON public.room_bookings USING btree (status);
CREATE INDEX IF NOT EXISTS idx_room_type_amenities_amenity_id ON public.room_type_amenities USING btree (amenity_id);
CREATE INDEX IF NOT EXISTS idx_room_type_amenities_room_type_id ON public.room_type_amenities USING btree (room_type_id);
CREATE UNIQUE INDEX IF NOT EXISTS room_type_amenities_room_type_id_amenity_id_key ON public.room_type_amenities USING btree (room_type_id, amenity_id);
CREATE INDEX IF NOT EXISTS idx_room_type_master_master_property_id ON public.room_type_master USING btree (master_property_id);
CREATE INDEX IF NOT EXISTS idx_room_type_master_amenities_amenity_id ON public.room_type_master_amenities USING btree (amenity_id);
CREATE INDEX IF NOT EXISTS idx_room_type_master_amenities_room_type_master_id ON public.room_type_master_amenities USING btree (room_type_master_id);
CREATE UNIQUE INDEX IF NOT EXISTS room_type_master_amenities_unique ON public.room_type_master_amenities USING btree (room_type_master_id, amenity_id);
CREATE INDEX IF NOT EXISTS idx_room_types_external_code ON public.room_types USING btree (external_room_type_code);
CREATE INDEX IF NOT EXISTS idx_room_types_property_id ON public.room_types USING btree (property_id);
CREATE INDEX IF NOT EXISTS idx_room_types_room_type_master_id ON public.room_types USING btree (room_type_master_id);
CREATE INDEX IF NOT EXISTS idx_rooms_pricing ON public.rooms USING btree (original_price, final_price);
CREATE INDEX IF NOT EXISTS idx_rooms_type_status ON public.rooms USING btree (room_type_id, status, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS rooms_property_id_room_number_key ON public.rooms USING btree (property_id, room_number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_table_bill_printer ON public.table_printers USING btree (table_id) WHERE (bill_printer_id IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS idx_table_kot_printer ON public.table_printers USING btree (table_id) WHERE (table_printer_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_table_printers_bill_printer_id ON public.table_printers USING btree (bill_printer_id) WHERE (bill_printer_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_table_printers_kot_printer_id ON public.table_printers USING btree (table_printer_id) WHERE (table_printer_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_table_printers_printer_id ON public.table_printers USING btree (table_printer_id);
CREATE INDEX IF NOT EXISTS idx_table_printers_table_id ON public.table_printers USING btree (table_id);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_modifications_is_rolled_back ON public.tax_reduction_modifications USING btree (is_rolled_back);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_modifications_modified_at ON public.tax_reduction_modifications USING btree (modified_at DESC);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_modifications_order_id ON public.tax_reduction_modifications USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_modifications_restaurant_id ON public.tax_reduction_modifications USING btree (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_modifications_session_id ON public.tax_reduction_modifications USING btree (session_id);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_sessions_created_at ON public.tax_reduction_sessions USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_sessions_created_by ON public.tax_reduction_sessions USING btree (created_by);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_sessions_last_order ON public.tax_reduction_sessions USING btree (last_processed_order_id);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_sessions_month_year ON public.tax_reduction_sessions USING btree (month, year);
CREATE INDEX IF NOT EXISTS idx_tax_reduction_sessions_status ON public.tax_reduction_sessions USING btree (status);
CREATE UNIQUE INDEX IF NOT EXISTS tax_reduction_sessions_session_number_key ON public.tax_reduction_sessions USING btree (session_number);
CREATE INDEX IF NOT EXISTS idx_transactions_booking_id ON public.transactions USING btree (booking_id);
CREATE INDEX IF NOT EXISTS idx_transactions_customer_id ON public.transactions USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_transactions_deduction_amount ON public.transactions USING btree (deduction_amount) WHERE (deduction_amount > (0)::numeric);
CREATE INDEX IF NOT EXISTS idx_transactions_marketplace_name ON public.transactions USING btree (marketplace_name);
CREATE INDEX IF NOT EXISTS idx_transactions_marketplace_payment_id ON public.transactions USING btree (marketplace_payment_id);
CREATE INDEX IF NOT EXISTS idx_transactions_parent_transaction_id ON public.transactions USING btree (parent_transaction_id) WHERE (parent_transaction_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_transactions_provider ON public.transactions USING btree (provider);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON public.transactions USING btree (status);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON public.users USING btree (email);


-- ══════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY POLICIES
-- ══════════════════════════════════════════════════════════
CREATE POLICY "Allow authenticated users to manage accommodation_types"
  ON "public"."accommodation_types"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to accommodation_types"
  ON "public"."accommodation_types"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Allow authenticated users to manage amenities"
  ON "public"."amenities"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to amenities"
  ON "public"."amenities"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Authenticated users can manage amenities_admin"
  ON "public"."amenities_admin"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "service_role_all_audit_logs"
  ON "public"."app_audit_logs"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'service_role'::text))
;

CREATE POLICY "service_role_all_app_logs"
  ON "public"."app_logs"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'service_role'::text))
;

CREATE POLICY "Service role full access on bill_send_logs"
  ON "public"."bill_send_logs"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (true)
  WITH CHECK (true)
;

CREATE POLICY "Enable delete access for authenticated users"
  ON "public"."booking_payments"
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (true)
;

CREATE POLICY "Enable insert access for authenticated users"
  ON "public"."booking_payments"
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (true)
;

CREATE POLICY "Enable read access for authenticated users"
  ON "public"."booking_payments"
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (true)
;

CREATE POLICY "Enable update access for authenticated users"
  ON "public"."booking_payments"
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (true)
;

CREATE POLICY "Authenticated users can manage cancel_reasons"
  ON "public"."cancel_reasons"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Admins can manage carousel images"
  ON "public"."carousel_images"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((auth.jwt() ->> 'email'::text) = 'manager@redchili.com'::text))
;

CREATE POLICY "Anyone can view active carousel images"
  ON "public"."carousel_images"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Allow authenticated users to manage celebration_events"
  ON "public"."celebration_events"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to celebration_events"
  ON "public"."celebration_events"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Allow authenticated users to delete company configuration"
  ON "public"."company_configuration"
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to insert company configuration"
  ON "public"."company_configuration"
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to update company configuration"
  ON "public"."company_configuration"
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to view company configuration"
  ON "public"."company_configuration"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow all access to authenticated users"
  ON "public"."company_settings"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow all read access to settings"
  ON "public"."company_settings"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (true)
;

CREATE POLICY "Anyone can insert contact messages"
  ON "public"."contact_messages"
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK (true)
;

CREATE POLICY "Authenticated users can update contact messages"
  ON "public"."contact_messages"
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can view contact messages"
  ON "public"."contact_messages"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public insert for customers"
  ON "public"."customers"
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK (true)
;

CREATE POLICY "Allow public select for customers"
  ON "public"."customers"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (true)
;

CREATE POLICY "Allow public update for customers"
  ON "public"."customers"
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING (true)
;

CREATE POLICY "Enable all operations for authenticated users"
  ON "public"."customers"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage department_printers"
  ON "public"."department_printers"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to manage dining_experiences"
  ON "public"."dining_experiences"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to dining_experiences"
  ON "public"."dining_experiences"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Authenticated users can manage discount OTP requests"
  ON "public"."discount_otp_requests"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can insert sequences"
  ON "public"."document_sequences"
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can read sequences"
  ON "public"."document_sequences"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can update sequences"
  ON "public"."document_sequences"
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to manage event_packages"
  ON "public"."event_packages"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to event_packages"
  ON "public"."event_packages"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Allow authenticated users to manage event_venue_packages"
  ON "public"."event_venue_packages"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to event_venue_packages"
  ON "public"."event_venue_packages"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Allow authenticated users to manage events"
  ON "public"."events_showcase"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access for active events"
  ON "public"."events_showcase"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Anyone can view active faqs"
  ON "public"."faqs"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Authenticated users can manage faqs"
  ON "public"."faqs"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Anyone can view enabled flags"
  ON "public"."feature_flags"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_enabled = true))
;

CREATE POLICY "Authenticated users can manage flags"
  ON "public"."feature_flags"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Admins can manage features"
  ON "public"."features"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((auth.jwt() ->> 'email'::text) = 'manager@redchili.com'::text))
;

CREATE POLICY "Anyone can view active features"
  ON "public"."features"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Allow authenticated users to manage gallery_images"
  ON "public"."gallery_images"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to gallery_images"
  ON "public"."gallery_images"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Authenticated users can manage inventory_item_recipes"
  ON "public"."inventory_item_recipes"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage inventory_purchase_items"
  ON "public"."inventory_purchase_items"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage inventory_purchases"
  ON "public"."inventory_purchases"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage inventory_raw_materials"
  ON "public"."inventory_raw_materials"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage inventory_stock"
  ON "public"."inventory_stock"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage inventory_stock_assignments"
  ON "public"."inventory_stock_assignments"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage inventory_suppliers"
  ON "public"."inventory_suppliers"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage inventory_units"
  ON "public"."inventory_units"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage item_addon_mapping"
  ON "public"."item_addon_mapping"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage item_addons"
  ON "public"."item_addons"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage item_variants"
  ON "public"."item_variants"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage kitchen_departments"
  ON "public"."kitchen_departments"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage kitchens"
  ON "public"."kitchens"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage kot_tickets"
  ON "public"."kot_tickets"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to insert leads"
  ON "public"."leads"
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (true)
;

CREATE POLICY "Allow authenticated users to update leads"
  ON "public"."leads"
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (true)
;

CREATE POLICY "Allow authenticated users to view leads"
  ON "public"."leads"
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (true)
;

CREATE POLICY "Authenticated users can manage master_properties"
  ON "public"."master_properties"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage menu_categories"
  ON "public"."menu_categories"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage menu_item_departments"
  ON "public"."menu_item_departments"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage menu_items"
  ON "public"."menu_items"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to manage menus"
  ON "public"."menus"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to menus"
  ON "public"."menus"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Allow authenticated users to manage operating_hours"
  ON "public"."operating_hours"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to operating_hours"
  ON "public"."operating_hours"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Enable read for authenticated users"
  ON "public"."permissions"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to insert activity logs"
  ON "public"."pos_activity_logs"
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (true)
;

CREATE POLICY "Allow users to view their restaurant activity logs"
  ON "public"."pos_activity_logs"
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM pos_users
  WHERE ((pos_users.user_id = auth.uid()) AND (pos_users.restaurant_id = pos_activity_logs.restaurant_id)))))
;

CREATE POLICY "Allow service role to manage api logs"
  ON "public"."pos_api_logs"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (true)
  WITH CHECK (true)
;

CREATE POLICY "Authenticated users can manage pos_bills"
  ON "public"."pos_bills"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage coupon codes"
  ON "public"."pos_coupon_codes"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage pos_order_items"
  ON "public"."pos_order_items"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage pos_orders"
  ON "public"."pos_orders"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage pos_payments"
  ON "public"."pos_payments"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage pos_users"
  ON "public"."pos_users"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage print_templates"
  ON "public"."print_templates"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage printers"
  ON "public"."printers"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Admins can manage properties"
  ON "public"."properties"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((auth.jwt() ->> 'email'::text) = 'manager@redchili.com'::text))
;

CREATE POLICY "Allow authenticated users to manage properties"
  ON "public"."properties"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (true)
;

CREATE POLICY "Allow public read access for active properties"
  ON "public"."properties"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Anyone can view active properties"
  ON "public"."properties"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Authenticated users can manage properties_admin"
  ON "public"."properties_admin"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable delete for authenticated users only"
  ON "public"."property_billing"
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable insert for authenticated users only"
  ON "public"."property_billing"
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable read access for all users"
  ON "public"."property_billing"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (true)
;

CREATE POLICY "Enable update for authenticated users only"
  ON "public"."property_billing"
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public insert for property_bookings"
  ON "public"."property_bookings"
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK (true)
;

CREATE POLICY "Allow public select for property_bookings"
  ON "public"."property_bookings"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (true)
;

CREATE POLICY "Allow public update for property_bookings"
  ON "public"."property_bookings"
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING (true)
;

CREATE POLICY "Enable all operations for authenticated users"
  ON "public"."property_bookings"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage restaurant_areas"
  ON "public"."restaurant_areas"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage restaurant_sections"
  ON "public"."restaurant_sections"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage restaurant_tables"
  ON "public"."restaurant_tables"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage restaurants"
  ON "public"."restaurants"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can view restaurants"
  ON "public"."restaurants"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable read for authenticated users"
  ON "public"."role_permissions"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Admins can manage roles"
  ON "public"."roles"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((EXISTS ( SELECT 1
   FROM (users u
     JOIN roles r ON ((u.role_id = r.id)))
  WHERE ((u.auth_user_id = auth.uid()) AND ((r.name)::text = ANY ((ARRAY['admin'::character varying, 'Admin'::character varying, 'Super Admin'::character varying])::text[]))))))
;

CREATE POLICY "Authenticated users can view roles"
  ON "public"."roles"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable read for authenticated users"
  ON "public"."roles"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable delete for authenticated users"
  ON "public"."room_bookings"
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable insert for authenticated users"
  ON "public"."room_bookings"
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable read access for authenticated users"
  ON "public"."room_bookings"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable update for authenticated users"
  ON "public"."room_bookings"
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to manage room_type_amenities"
  ON "public"."room_type_amenities"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to room_type_amenities"
  ON "public"."room_type_amenities"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (true)
;

CREATE POLICY "Authenticated users can manage room_type_amenities"
  ON "public"."room_type_amenities"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage room_types"
  ON "public"."room_types"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage rooms"
  ON "public"."rooms"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to manage services"
  ON "public"."services"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to services"
  ON "public"."services"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Allow authenticated users to manage swipe cards"
  ON "public"."swipe_cards"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access for active swipe cards"
  ON "public"."swipe_cards"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Authenticated users can manage table_printers"
  ON "public"."table_printers"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage tax_reduction_modifications"
  ON "public"."tax_reduction_modifications"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Authenticated users can manage tax_reduction_sessions"
  ON "public"."tax_reduction_sessions"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow authenticated users to manage team_members"
  ON "public"."team_members"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Allow public read access to team_members"
  ON "public"."team_members"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((is_active = true))
;

CREATE POLICY "Allow public access for transactions"
  ON "public"."transactions"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (true)
;

CREATE POLICY "Service role can manage all transactions"
  ON "public"."transactions"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((auth.role() = 'service_role'::text))
;

CREATE POLICY "Users can insert their own transactions"
  ON "public"."transactions"
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((auth.uid() = customer_id))
;

CREATE POLICY "Users can view their own transactions"
  ON "public"."transactions"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.uid() = customer_id))
;

CREATE POLICY "Admins can delete users"
  ON "public"."users"
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((EXISTS ( SELECT 1
   FROM (users u
     JOIN roles r ON ((u.role_id = r.id)))
  WHERE ((u.auth_user_id = auth.uid()) AND ((r.name)::text = ANY ((ARRAY['admin'::character varying, 'Admin'::character varying, 'Super Admin'::character varying])::text[]))))))
;

CREATE POLICY "Admins can insert users"
  ON "public"."users"
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (users u
     JOIN roles r ON ((u.role_id = r.id)))
  WHERE ((u.auth_user_id = auth.uid()) AND ((r.name)::text = ANY ((ARRAY['admin'::character varying, 'Admin'::character varying, 'Super Admin'::character varying])::text[]))))))
;

CREATE POLICY "Admins can update users"
  ON "public"."users"
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((EXISTS ( SELECT 1
   FROM (users u
     JOIN roles r ON ((u.role_id = r.id)))
  WHERE ((u.auth_user_id = auth.uid()) AND ((r.name)::text = ANY ((ARRAY['admin'::character varying, 'Admin'::character varying, 'Super Admin'::character varying])::text[]))))))
;

CREATE POLICY "Authenticated users can view all users"
  ON "public"."users"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Enable read for authenticated users"
  ON "public"."users"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text))
;

CREATE POLICY "Users can update own profile"
  ON "public"."users"
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((auth.uid() = auth_user_id))
;

CREATE POLICY "Users can view own profile"
  ON "public"."users"
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.uid() = auth_user_id))
;


-- ══════════════════════════════════════════════════════════
-- TABLE GRANTS
-- ══════════════════════════════════════════════════════════
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."accommodation_types" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."accommodation_types" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."accommodation_types" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."amenities" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."amenities" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."amenities" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."amenities_admin" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."amenities_admin" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."amenities_admin" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."app_audit_logs" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."app_audit_logs" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."app_audit_logs" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."app_logs" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."app_logs" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."app_logs" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."bill_send_logs" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."bill_send_logs" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."bill_send_logs" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."blog_posts" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."blog_posts" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."blog_posts" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."booking_payments" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."booking_payments" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."booking_payments" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."cancel_reasons" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."cancel_reasons" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."cancel_reasons" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."carousel_images" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."carousel_images" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."carousel_images" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."celebration_events" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."celebration_events" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."celebration_events" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."company_configuration" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."company_configuration" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."company_configuration" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."company_settings" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."company_settings" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."company_settings" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."contact_messages" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."contact_messages" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."contact_messages" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."customer_cart" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."customer_cart" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."customer_cart" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."customers" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."customers" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."customers" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."daily_room_rates" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."daily_room_rates" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."daily_room_rates" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."department_printers" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."department_printers" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."department_printers" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."dining_experiences" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."dining_experiences" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."dining_experiences" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."discount_otp_requests" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."discount_otp_requests" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."discount_otp_requests" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."document_sequences" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."document_sequences" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."document_sequences" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."event_packages" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."event_packages" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."event_packages" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."event_venue_packages" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."event_venue_packages" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."event_venue_packages" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."events_showcase" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."events_showcase" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."events_showcase" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."faqs" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."faqs" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."faqs" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."feature_flags" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."feature_flags" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."feature_flags" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."features" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."features" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."features" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."gallery_images" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."gallery_images" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."gallery_images" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hero_sections" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hero_sections" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hero_sections" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_item_recipes" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_item_recipes" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_item_recipes" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_purchase_items" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_purchase_items" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_purchase_items" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_purchases" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_purchases" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_purchases" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_raw_materials" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_raw_materials" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_raw_materials" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_stock" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_stock" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_stock" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_stock_assignments" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_stock_assignments" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_stock_assignments" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_suppliers" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_suppliers" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_suppliers" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_units" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_units" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."inventory_units" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."ip_verification_otps" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."ip_verification_otps" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."ip_verification_otps" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."item_addon_mapping" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."item_addon_mapping" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."item_addon_mapping" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."item_addons" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."item_addons" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."item_addons" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."item_variants" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."item_variants" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."item_variants" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."kitchen_departments" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."kitchen_departments" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."kitchen_departments" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."kitchens" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."kitchens" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."kitchens" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."kot_tickets" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."kot_tickets" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."kot_tickets" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."leads" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."leads" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."leads" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."marketplace_bookings" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."marketplace_bookings" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."marketplace_bookings" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."marketplace_config" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."marketplace_config" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."marketplace_config" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."marketplace_sync_log" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."marketplace_sync_log" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."marketplace_sync_log" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."master_properties" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."master_properties" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."master_properties" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menu_categories" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menu_categories" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menu_categories" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menu_item_departments" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menu_item_departments" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menu_item_departments" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menu_items" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menu_items" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menu_items" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menus" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menus" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."menus" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."notes_master" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."notes_master" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."notes_master" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."obs_activities" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."obs_activities" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."obs_activities" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."obs_api_calls" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."obs_api_calls" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."obs_api_calls" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."obs_errors" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."obs_errors" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."obs_errors" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."operating_hours" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."operating_hours" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."operating_hours" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."page_content" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."page_content" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."page_content" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."permissions" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."permissions" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."permissions" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_activity_logs" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_activity_logs" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_activity_logs" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_api_logs" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_api_logs" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_api_logs" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_bills" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_bills" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_bills" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_bills_staging" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_bills_staging" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_bills_staging" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_coupon_codes" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_coupon_codes" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_coupon_codes" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_import_jobs" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_import_jobs" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_import_jobs" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_import_tasks" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_import_tasks" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_import_tasks" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_order_items" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_order_items" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_order_items" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_order_items_staging" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_order_items_staging" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_order_items_staging" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_orders" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_orders" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_orders" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_orders_staging" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_orders_staging" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_orders_staging" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_payments" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_payments" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_payments" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_users" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_users" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pos_users" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."print_templates" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."print_templates" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."print_templates" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."printers" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."printers" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."printers" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."properties" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."properties" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."properties" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."properties_admin" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."properties_admin" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."properties_admin" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."property_billing" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."property_billing" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."property_billing" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."property_bookings" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."property_bookings" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."property_bookings" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."refund_policies" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."refund_policies" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."refund_policies" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."refund_requests" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."refund_requests" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."refund_requests" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."refund_transactions" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."refund_transactions" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."refund_transactions" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurant_areas" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurant_areas" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurant_areas" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurant_sections" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurant_sections" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurant_sections" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurant_tables" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurant_tables" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurant_tables" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurants" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurants" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."restaurants" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."role_permissions" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."role_permissions" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."role_permissions" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."roles" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."roles" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."roles" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_amenities" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_amenities" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_amenities" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_billing" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_billing" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_billing" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_bookings" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_bookings" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_bookings" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_type_amenities" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_type_amenities" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_type_amenities" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_type_master" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_type_master" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_type_master" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_type_master_amenities" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_type_master_amenities" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_type_master_amenities" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_types" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_types" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."room_types" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."rooms" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."rooms" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."rooms" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."services" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."services" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."services" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."staging_kot_tickets" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."staging_kot_tickets" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."staging_kot_tickets" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."swipe_cards" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."swipe_cards" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."swipe_cards" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."table_printers" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."table_printers" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."table_printers" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."tax_reduction_modifications" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."tax_reduction_modifications" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."tax_reduction_modifications" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."tax_reduction_sessions" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."tax_reduction_sessions" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."tax_reduction_sessions" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."team_members" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."team_members" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."team_members" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."template_gallery" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."template_gallery" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."template_gallery" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."template_services" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."template_services" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."template_services" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."template_testimonials" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."template_testimonials" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."template_testimonials" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."templates" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."templates" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."templates" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."transactions" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."transactions" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."transactions" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."users" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."users" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."users" TO "service_role";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."v_table_printer_assignments" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."v_table_printer_assignments" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."v_table_printer_assignments" TO "service_role";


COMMIT;

-- ═════════════ END OF PART 1 (SCHEMA) ═════════════
