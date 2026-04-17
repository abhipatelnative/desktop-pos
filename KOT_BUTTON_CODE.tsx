// ADD THIS TO POSTerminal.tsx

// 1. Import the order API at the top
import { createOrder, CreateOrderRequest, OrderItemRequest } from "@/services/orderApi";

// 2. Add this state for loading
const [creatingOrder, setCreatingOrder] = useState(false);

// 3. Add this function to handle KOT creation
const handleCreateKOT = async () => {
    if (cart.length === 0) {
        toast({ 
            title: "Error", 
            description: "Cart is empty. Add items first.", 
            variant: "destructive" 
        });
        return;
    }

    // Validate table for dine-in
    if (orderType === "DINE_IN" && !tableNumber) {
        toast({ 
            title: "Error", 
            description: "Please select a table", 
            variant: "destructive" 
        });
        return;
    }

    setCreatingOrder(true);

    try {
        // Prepare order items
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

        // Prepare order data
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
            generate_kot: true, // Always generate KOT
            items: orderItems
        };

        console.log('Creating order:', orderData);

        // Call backend API
        const response = await createOrder(restaurant!.id, orderData);

        if (response.success) {
            toast({ 
                title: "Success! 🎉", 
                description: `Order ${response.data.order.order_number} created. KOT sent to kitchen!`,
                duration: 3000
            });

            // Show KOT details
            if (response.data.kots && response.data.kots.length > 0) {
                const kotNumbers = response.data.kots.map((k: any) => k.kot_number).join(', ');
                toast({ 
                    title: "KOT Printed 🖨️", 
                    description: `KOT Numbers: ${kotNumbers}`,
                    duration: 5000
                });
            }

            // Clear cart and reset form
            setCart([]);
            setCustomerName('');
            setCustomerPhone('');
            setCustomerAddress('');
            setOrderNotes('');
            setDiscountAmount(0);
            setDiscountPercentage(0);
            setTipAmount(0);
            setTipPercentage(0);
            setGiveOffGst(false);
            setGiveOffServiceCharge(false);
            generateBillNumber();

            // If dine-in, reload tables to update status
            if (orderType === "DINE_IN") {
                loadTables();
            }
        } else {
            toast({ 
                title: "Error", 
                description: response.error || "Failed to create order", 
                variant: "destructive" 
            });
        }
    } catch (error: any) {
        console.error('Order creation error:', error);
        toast({ 
            title: "Error", 
            description: error.message || "Failed to create order", 
            variant: "destructive" 
        });
    } finally {
        setCreatingOrder(false);
    }
};

// 4. Add this KOT button in the action buttons section (replace existing handleAction buttons)
// Find the section with action buttons and add this:

<div className="grid grid-cols-2 gap-2 mt-3">
    {/* KOT Button - Primary Action */}
    <Button
        onClick={handleCreateKOT}
        disabled={cart.length === 0 || creatingOrder}
        className="bg-red-600 hover:bg-red-700 text-white"
    >
        {creatingOrder ? (
            <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating...
            </>
        ) : (
            <>
                <Printer className="w-4 h-4 mr-2" />
                KOT & Print
            </>
        )}
    </Button>

    {/* Save Draft Button */}
    <Button
        onClick={() => handleAction("Save Draft")}
        disabled={cart.length === 0}
        variant="outline"
        className="border-slate-300"
    >
        <Save className="w-4 h-4 mr-2" />
        Save Draft
    </Button>
</div>

// 5. IMPORTANT: Make sure your .env file has the backend URL
// Add to Frontend/.env:
// VITE_BACKEND_URL=http://localhost:3002
