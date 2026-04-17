# Sequential Invoice Number Implementation

This document describes the implementation of sequential invoice numbers for the room billing system.

## Overview

The system now generates sequential invoice numbers in the format `INV-000001`, `INV-000002`, etc., instead of using random UUID slices. This provides better tracking and organization of invoices.

## Database Changes

### New Columns Added to `room_billing` table:
- `invoice_number` (VARCHAR(50), UNIQUE, NOT NULL) - Sequential invoice number for individual billing records
- `group_invoice_number` (VARCHAR(50)) - Shared invoice number for group bookings

### New Database Objects:
- **Sequence**: `room_billing_invoice_number_seq` - Generates sequential numbers
- **Function**: `generate_room_invoice_number()` - Formats sequential numbers as `INV-XXXXXX`
- **Function**: `assign_group_invoice_number()` - Handles group invoice number assignment
- **Trigger**: `assign_invoice_number_trigger` - Auto-assigns invoice numbers on insert

## How It Works

### For Individual Bookings:
1. When a new billing record is created, the trigger automatically assigns a sequential `invoice_number`
2. Format: `INV-000001`, `INV-000002`, etc.

### For Group Bookings:
1. All bookings in the same group share the same `group_invoice_number`
2. Each individual booking still gets its own unique `invoice_number`
3. The PDF generation uses `group_invoice_number` for group bookings and `invoice_number` for individual bookings

### Existing Data Handling:
1. The migration automatically backfills existing records with sequential numbers
2. Numbers are assigned based on creation date (oldest first)
3. The sequence is updated to continue from the highest existing number

## Code Changes

### Updated Files:
1. **RoomBookingsList.tsx** - Updated `generatePDF` function to use sequential numbers
2. **CreateRoomInvoice.tsx** - Updated PDF generation to use sequential numbers

### Display Logic:
```typescript
// Priority order for invoice number display:
1. group_invoice_number (for group bookings)
2. invoice_number (for individual bookings)  
3. UUID slice (fallback for old records)

const invoiceNumber = aggregatedBilling.group_invoice_number || 
                     aggregatedBilling.invoice_number || 
                     aggregatedBilling.id.slice(0, 8).toUpperCase();
```

## Migration Instructions

1. **Run the SQL migration**:
   ```sql
   -- Execute the migration file: migrations/add_sequential_invoice_numbers.sql
   ```

2. **Verify the implementation**:
   - Check that existing records have been assigned invoice numbers
   - Create a new booking and verify it gets a sequential number
   - Test group bookings to ensure they share group invoice numbers

## Benefits

1. **Sequential Tracking**: Easy to track invoice sequence and identify missing invoices
2. **Professional Format**: Standard invoice numbering format (INV-XXXXXX)
3. **Group Support**: Group bookings share the same invoice number while maintaining individual tracking
4. **Backward Compatibility**: Existing records are automatically migrated
5. **Audit Trail**: Clear sequence makes auditing easier

## Technical Details

### Database Constraints:
- `invoice_number` is UNIQUE to prevent duplicates
- Both columns are indexed for fast lookups
- Foreign key relationships are maintained

### Error Handling:
- If sequence generation fails, the system falls back to UUID-based numbers
- Unique constraint prevents duplicate invoice numbers
- Transaction rollback ensures data consistency

### Performance:
- Indexed columns ensure fast invoice number lookups
- Sequence-based generation is highly performant
- Minimal impact on existing queries

## Future Enhancements

1. **Custom Prefixes**: Allow different prefixes for different property types
2. **Yearly Reset**: Option to reset sequence each year (INV-2024-000001)
3. **Branch-wise Sequences**: Separate sequences for different branches
4. **Invoice Number Search**: Enhanced search functionality by invoice number