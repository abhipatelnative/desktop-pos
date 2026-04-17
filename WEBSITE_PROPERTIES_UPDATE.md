# Website Properties Page Update

## Overview
Updated the website Properties page to fetch data from the `properties_admin` table instead of the static `properties` table, including support for the new pricing fields.

## Changes Made

### 1. Database Integration
- **Table Change**: Updated from `properties` to `properties_admin`
- **Query Update**: Added `is_deleted = false` filter for soft-deleted records
- **Field Mapping**: Mapped new database fields to display properties

### 2. Interface Updates
```typescript
interface DbProperty {
  id: string;
  name: string;
  description?: string;
  images?: string[];
  city: string;
  state: string;
  type: string;
  category: string;
  star_rating: number;
  original_price?: number;
  discount?: number;
  final_price?: number;
  is_active: boolean;
}
```

### 3. Data Mapping
- **Price**: Uses `final_price` or falls back to `original_price`
- **Rating**: Uses `star_rating` from database
- **Location**: Combines `city` and `state`
- **Type**: Uses property `type` field
- **Images**: Supports `images` array from database

### 4. Pricing Display
- Shows original price with strikethrough when discount applied
- Displays final price prominently
- Shows discount percentage in green badge
- Proper currency formatting with ₹ symbol

### 5. PropertyCard Component Updates
```jsx
{property.price > 0 && (
  <div className="flex items-center justify-center gap-2">
    {property.discount && property.discount > 0 ? (
      <>
        <span className="text-sm text-slate-400 line-through">₹{property.originalPrice}</span>
        <span className="text-lg font-semibold text-emerald-700">₹{property.price}</span>
        <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
          {property.discount}% OFF
        </span>
      </>
    ) : (
      <span className="text-lg font-semibold text-emerald-700">₹{property.price}</span>
    )}
  </div>
)}
```

## Features

### ✅ Database Integration
- Fetches real property data from `properties_admin`
- Filters active and non-deleted properties
- Orders by creation date (newest first)

### ✅ Pricing Support
- Displays pricing information when available
- Shows discount visualization
- Handles properties without pricing gracefully

### ✅ Backward Compatibility
- Falls back to static properties if no database data
- Maintains existing UI/UX
- Preserves all existing functionality

### ✅ Search & Filter
- Updated to work with new data structure
- Searches in property name and description
- Maintains price range filtering

## Usage

### 1. Database Setup
Ensure the `properties_admin` table has the pricing fields:
```sql
-- Run the pricing migration first
-- See: run_pricing_migration.sql
```

### 2. Add Properties
Use the Properties Master page to add properties with:
- Basic information (name, description, type, etc.)
- Pricing information (original price, discount, final price)
- Images and other details

### 3. Website Display
Properties will automatically appear on the website with:
- Property images and details
- Pricing information (if available)
- Discount badges and formatting
- Search and filter functionality

## Technical Details

### Data Flow
1. **Fetch**: `properties_admin` table → `DbProperty[]`
2. **Map**: Database fields → Display properties
3. **Filter**: Search term, type, price range
4. **Sort**: Price, rating, recommended
5. **Display**: PropertyCard components

### Fallback Logic
- If no database properties: Shows static properties
- If no pricing: Shows "Coming Soon" only
- If no images: Uses default placeholder

### Performance
- Single database query on page load
- Client-side filtering and sorting
- Optimized image loading with lazy loading

## Future Enhancements
- Real-time availability checking
- Booking integration
- Dynamic pricing based on dates
- Property comparison features
- Advanced filtering options