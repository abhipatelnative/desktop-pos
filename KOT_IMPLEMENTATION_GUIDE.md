# KOT Button Implementation Guide

## 📋 What You Need to Do

### Step 1: Create Order API Service

File already created: `Frontend/src/services/orderApi.ts`

This handles communication with your backend API.

### Step 2: Update POSTerminal.tsx

Add the following code to `Frontend/src/pages/pos/POSTerminal.tsx`:

#### A. Add Import (at top of file)
```typescript
import { createOrder, CreateOrderRequest, OrderItemRequest } from "@/services/orderApi";
```

#### B. Add State (with other useState hooks)
```typescript
const [creatingOrder, setCreatingOrder] = useState(false);
```

#### C. Add Handler Function (with other functions)
```typescript
const handleCreateKOT = async () => {
    if (cart.length === 0) {
        toast({ title: "Error", description: "Cart is empty", variant: "destructive" });
        return;
    }

    if (orderType === "DINE_IN" && !tableNumber) {
        toast({ title: "Error", description: "Please select a table", variant: "destructive" });
        return;
    }

    setCreatingOrder(true);

    try {
        const orderItems: OrderItemRequest[] = cart.map(cartItem => ({
            item_id: cartItem.item.id,
            variant_id: cartItem.variant?.id,
            department_id: cartItem.item.department_id || '',
            item_name: cartItem.item.name,
            variant_name: cartItem.variant?.name,
            quantity: cartItem.quantity,
            unit_price: getCartItemPrice(cartItem),
            total_amount: getCartItemPrice(cartItem) * cartItem.quantity,
            addons: cartItem.addons.map(a => ({
                addon_id: a.addon.id,
                addon_name: a.addon.name,
                quantity: a.quantity,
                price: a.addon.price
            })),
            notes: cartItem.notes
        }));

        const orderData: CreateOrderRequest = {
            table_id: orderType === "DINE_IN" ? selectedTable?.id : undefined,
            order_type: orderType,
            customer_name: customerName || undefined,
            customer_phone: customerPhone || undefined,
            customer_address: orderType === "DELIVERY" ? customerAddress : undefined,
            subtotal: calculateSubtotal(),
            tax_amount: calculateTaxWithGiveOff(),
            service_charge: calculateServiceCharge(),
            discount_amount: calculateDiscount(),
            total_amount: calculateFinalTotal(),
            notes: orderNotes || undefined,
            generate_kot: true,
            items: orderItems
        };

        const response = await createOrder(restaurant!.id, orderData);

        if (response.success) {
            toast({ 
                title: "Success! 🎉", 
                description: `Order ${response.data.order.order_number} created. KOT sent to kitchen!`
            });

            if (response.data.kots && response.data.kots.length > 0) {
                const kotNumbers = response.data.kots.map((k: any) => k.kot_number).join(', ');
                toast({ title: "KOT Printed 🖨️", description: `KOT: ${kotNumbers}` });
            }

            // Clear cart
            setCart([]);
            setCustomerName('');
            setCustomerPhone('');
            setOrderNotes('');
            setDiscountAmount(0);
            setTipAmount(0);
            generateBillNumber();

            if (orderType === "DINE_IN") loadTables();
        } else {
            toast({ title: "Error", description: response.error, variant: "destructive" });
        }
    } catch (error: any) {
        toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
        setCreatingOrder(false);
    }
};
```

#### D. Add Button (in the cart action buttons section)
```typescript
<Button
    onClick={handleCreateKOT}
    disabled={cart.length === 0 || creatingOrder}
    className="bg-red-600 hover:bg-red-700 text-white w-full"
>
    {creatingOrder ? (
        <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Creating Order...
        </>
    ) : (
        <>
            <Printer className="w-4 h-4 mr-2" />
            KOT & Print
        </>
    )}
</Button>
```

### Step 3: Add Backend URL to Environment

Create/Update `Frontend/.env`:
```env
VITE_BACKEND_URL=http://localhost:3002
```

### Step 4: Update Print Service for Thermal Printers

The current print service works for A4 printers. For **small thermal printers (58mm/80mm)**, update the printer type in database:

```sql
UPDATE printers 
SET printer_type = 'THERMAL',
    paper_width = 80  -- or 58 for 58mm printers
WHERE ip_address = '192.168.29.104';
```

## 🎯 What Happens When You Click KOT Button

1. **Frontend validates** cart and table
2. **Prepares order data** with all items, prices, taxes
3. **Calls backend API** `POST /api/orders/restaurants/{id}/orders`
4. **Backend creates**:
   - Order in `pos_orders` table
   - Order items in `pos_order_items` table
   - KOT tickets in `kot_tickets` table (grouped by department)
5. **Backend emits** Socket.IO event `new-kot`
6. **Print Agent receives** event instantly
7. **Print Agent generates** print data:
   - For THERMAL: ESC/POS commands
   - For INKJET/LASER: Plain text with `\r\n`
8. **Print Agent sends** to printer via TCP (port 9100)
9. **Printer prints** KOT
10. **Print Agent updates** KOT status to PRINTED
11. **Frontend shows** success message

## 📄 KOT Print Format (Thermal 80mm)

```
        *** KOT ***

    KOT: KOT-20251231-005

Date: 12/31/2025
Time: 10:45 AM

================================

ITEMS:
--------------------------------
1. Butter Chicken
   Qty: 2
   Size: Large
   Note: Extra spicy

2. Naan
   Qty: 3

================================

   Please prepare this order

================================
```

## ✅ Testing Steps

1. **Start Backend**:
   ```bash
   cd backend
   npm run dev
   ```

2. **Start Print Agent**:
   ```bash
   cd printagent
   npm start
   ```

3. **Start Frontend**:
   ```bash
   cd Frontend
   npm run dev
   ```

4. **Test Flow**:
   - Open POS Terminal
   - Add items to cart
   - Select table (for dine-in)
   - Click "KOT & Print" button
   - Check print agent logs
   - Check physical printer

## 🐛 Troubleshooting

**Cart is empty error:**
- Add items to cart first

**No printer assigned:**
- Link printer to department in database
- Check `department_printers` table

**Printer not printing:**
- Check printer IP is correct
- Verify printer is on port 9100
- Check printer type (THERMAL vs INKJET)

**Backend not responding:**
- Verify backend is running on port 3002
- Check VITE_BACKEND_URL in .env

## 📊 Database Requirements

Make sure these tables exist:
- `pos_orders`
- `pos_order_items`
- `kot_tickets`
- `printers`
- `department_printers`
- `kitchen_departments`

All migrations should already be in `Frontend/supabase/migrations2/`

## 🎉 Success Indicators

- ✅ Toast shows "Order created"
- ✅ Toast shows "KOT Printed"
- ✅ Cart clears automatically
- ✅ Print agent logs show "KOT printed successfully"
- ✅ Physical printer prints KOT
- ✅ Database shows order with status PENDING
- ✅ Database shows KOT with status PRINTED

You're all set! The complete order-to-print flow is now integrated! 🚀
