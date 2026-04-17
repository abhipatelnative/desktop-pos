# Phase 1 Complete: Backend APIs + Socket.IO

## ✅ What Was Created

### 1. Order APIs
- **POST** `/api/orders/restaurants/:restaurantId/orders` - Create order
- **GET** `/api/orders/restaurants/:restaurantId/orders` - Get orders (with filters)
- **GET** `/api/orders/orders/:orderId` - Get single order
- **PUT** `/api/orders/orders/:orderId/status` - Update order status

### 2. KOT APIs
- **POST** `/api/kots/generate` - Generate KOT tickets
- **PUT** `/api/kots/:kotId/status` - Update KOT status
- **GET** `/api/kots/restaurants/:restaurantId/pending` - Get pending KOTs

### 3. Printer Sync API
- **POST** `/api/printers/sync` - Sync printers from agent

### 4. Socket.IO Events
- `new-order` - Emitted when order created
- `order-updated` - Emitted when order status changes
- `new-kot` - Emitted when KOT created
- `kot-updated` - Emitted when KOT status changes
- `table-updated` - Emitted when table status changes

### 5. Swagger Documentation
- All APIs documented in `swagger.yaml`
- Complete request/response schemas
- Authentication requirements

## 📋 API Usage Examples

### Create Order with KOT

```bash
POST http://localhost:3002/api/orders/restaurants/{restaurantId}/orders
Content-Type: application/json

{
  "table_id": "uuid-here",
  "order_type": "DINE_IN",
  "customer_name": "John Doe",
  "customer_phone": "1234567890",
  "subtotal": 500,
  "tax_amount": 50,
  "service_charge": 25,
  "discount_amount": 0,
  "total_amount": 575,
  "notes": "Extra spicy",
  "generate_kot": true,
  "items": [
    {
      "item_id": "uuid",
      "variant_id": "uuid",
      "department_id": "uuid",
      "item_name": "Butter Chicken",
      "variant_name": "Large",
      "quantity": 1,
      "base_price": 350,
      "final_price": 350,
      "addons": [],
      "notes": "Extra gravy"
    },
    {
      "item_id": "uuid",
      "department_id": "uuid",
      "item_name": "Naan",
      "quantity": 2,
      "base_price": 50,
      "final_price": 100
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "order": {
      "id": "uuid",
      "order_number": "ORD-20251230-001",
      "status": "PENDING",
      ...
    },
    "items": [...],
    "kots": [
      {
        "id": "uuid",
        "kot_number": "KOT-20251230-001",
        "department_id": "uuid",
        "status": "PENDING",
        "items": [...]
      }
    ]
  }
}
```

### Get Orders with Filters

```bash
GET http://localhost:3002/api/orders/restaurants/{restaurantId}/orders?status=PENDING&date=2025-12-30
```

### Update KOT Status

```bash
PUT http://localhost:3002/api/kots/{kotId}/status
Content-Type: application/json

{
  "status": "PRINTED"
}
```

### Get Pending KOTs

```bash
GET http://localhost:3002/api/kots/restaurants/{restaurantId}/pending
```

## 🔌 Socket.IO Integration

### Backend Emits Events

```typescript
// When order is created
io.to(`restaurant:${restaurantId}`).emit('new-order', { order, items });

// When KOT is created
io.to(`restaurant:${restaurantId}`).emit('new-kot', kot);
io.to(`department:${departmentId}`).emit('new-kot', kot);

// When KOT status changes
io.to(`restaurant:${restaurantId}`).emit('kot-updated', kot);
```

### Client Listens for Events

```javascript
const socket = io('http://localhost:3002');

// Join restaurant room
socket.emit('join-restaurant', restaurantId);

// Listen for new KOTs
socket.on('new-kot', (kot) => {
    console.log('New KOT:', kot.kot_number);
    // Print or display KOT
});

// Listen for KOT updates
socket.on('kot-updated', (kot) => {
    console.log('KOT updated:', kot.status);
    // Update UI
});
```

## 🚀 Testing

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Start Backend

```bash
npm run dev
```

Expected output:
```
╔════════════════════════════════════════════════╗
║     Meadow De Jalsa Backend API Server         ║
╠════════════════════════════════════════════════╣
║  Status:     Running                           ║
║  Port:       3002                              ║
║  Socket.IO:  Ready                             ║
╚════════════════════════════════════════════════╝
```

### 3. Test Socket.IO

```bash
node test-socket-kot.js
```

### 4. Test Order Creation

```bash
curl -X POST http://localhost:3002/api/orders/restaurants/YOUR-UUID/orders \
  -H "Content-Type: application/json" \
  -d '{
    "order_type": "DINE_IN",
    "subtotal": 500,
    "total_amount": 500,
    "generate_kot": true,
    "items": [
      {
        "item_id": "uuid",
        "department_id": "uuid",
        "item_name": "Test Item",
        "quantity": 1,
        "base_price": 500,
        "final_price": 500
      }
    ]
  }'
```

## 📊 Database Tables

Make sure these tables exist:

### pos_orders
```sql
CREATE TABLE pos_orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id UUID NOT NULL,
    table_id UUID,
    order_number VARCHAR(50) NOT NULL,
    order_type VARCHAR(20) NOT NULL,
    customer_name VARCHAR(255),
    customer_phone VARCHAR(20),
    subtotal DECIMAL(10,2) NOT NULL,
    tax_amount DECIMAL(10,2) DEFAULT 0,
    service_charge DECIMAL(10,2) DEFAULT 0,
    discount_amount DECIMAL(10,2) DEFAULT 0,
    total_amount DECIMAL(10,2) NOT NULL,
    status VARCHAR(20) DEFAULT 'PENDING',
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);
```

### pos_order_items
```sql
CREATE TABLE pos_order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL,
    item_id UUID NOT NULL,
    variant_id UUID,
    department_id UUID,
    item_name VARCHAR(255) NOT NULL,
    variant_name VARCHAR(100),
    quantity INTEGER NOT NULL,
    base_price DECIMAL(10,2) NOT NULL,
    final_price DECIMAL(10,2) NOT NULL,
    addons JSONB,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);
```

### kot_tickets
```sql
CREATE TABLE kot_tickets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id UUID NOT NULL,
    order_id UUID NOT NULL,
    department_id UUID,
    printer_id UUID,
    kot_number VARCHAR(50) NOT NULL,
    items JSONB NOT NULL,
    status VARCHAR(20) DEFAULT 'PENDING',
    printed_at TIMESTAMP,
    acknowledged_at TIMESTAMP,
    ready_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);
```

## 📖 Swagger Documentation

Access Swagger UI at:
```
http://localhost:3002/api-docs
```

(Note: You'll need to set up Swagger UI middleware if not already done)

## ✅ Verification Checklist

- [ ] Backend starts without errors
- [ ] Socket.IO shows "Ready" in startup
- [ ] Can create order via API
- [ ] Order creation generates KOT automatically
- [ ] KOT is grouped by department
- [ ] Socket.IO events are emitted
- [ ] Can update KOT status
- [ ] Can fetch pending KOTs
- [ ] Swagger documentation is complete

## 🎯 Next Steps

**Phase 2: Print Agent**
- Add Socket.IO client to print agent
- Listen for `new-kot` events
- Generate ESC/POS commands
- Print to correct printer
- Update KOT status to PRINTED

## 🐛 Troubleshooting

**Order creation fails:**
- Check restaurant_id is valid UUID
- Verify items have required fields
- Check department_id exists

**KOT not generated:**
- Verify `generate_kot: true` in request
- Check items have department_id
- Verify department_printers table has entries

**Socket events not received:**
- Ensure client joined restaurant room
- Check restaurant_id matches
- Verify backend is emitting (check logs)

**Swagger not showing new APIs:**
- Restart backend after swagger.yaml changes
- Clear browser cache
- Check YAML syntax is valid
