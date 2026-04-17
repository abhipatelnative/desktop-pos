# Phase 1: Backend Socket.IO + KOT API Setup

## ✅ What Was Implemented

### 1. Socket.IO Server
- Added Socket.IO to backend server
- Connection handling with rooms (restaurant & department)
- Real-time event broadcasting

### 2. KOT Controller
- `generateKOT` - Creates KOT tickets from order, groups by department
- `updateStatus` - Updates KOT status (PENDING → PRINTED → ACKNOWLEDGED → READY)
- `getPendingKOTs` - Fetches all pending KOTs for a restaurant

### 3. Socket.IO Events
- `new-kot` - Emitted when KOT is created
- `kot-updated` - Emitted when KOT status changes

## 🚀 Setup Instructions

### Step 1: Install Dependencies

```bash
cd backend
npm install
```

This will install `socket.io` package.

### Step 2: Start Backend

```bash
npm run dev
```

You should see:
```
╔════════════════════════════════════════════════╗
║     Meadow De Jalsa Backend API Server         ║
╠════════════════════════════════════════════════╣
║  Status:     Running                           ║
║  Port:       3002                              ║
║  Socket.IO:  Ready                             ║
╚════════════════════════════════════════════════╝
```

### Step 3: Test Socket.IO Connection

```bash
# In another terminal
cd backend
node test-socket-kot.js
```

Expected output:
```
🧪 Testing Backend Socket.IO + KOT API

1️⃣ Testing Socket.IO connection...
✅ Socket.IO connected: abc123
✅ Joined restaurant room: b02020ab-...

2️⃣ Testing GET pending KOTs...
✅ Pending KOTs: 0
```

## 📋 API Endpoints

### 1. Generate KOT
```http
POST /api/kots/generate
Content-Type: application/json

{
  "orderId": "uuid-here",
  "restaurantId": "uuid-here"
}
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "kot_number": "KOT-20251230-001",
      "order_id": "uuid",
      "department_id": "uuid",
      "printer_id": "uuid",
      "status": "PENDING",
      "items": [...],
      "printers": {...}
    }
  ]
}
```

### 2. Update KOT Status
```http
PUT /api/kots/:kotId/status
Content-Type: application/json

{
  "status": "PRINTED"
}
```

**Status values:** `PENDING`, `PRINTED`, `ACKNOWLEDGED`, `READY`

### 3. Get Pending KOTs
```http
GET /api/kots/restaurants/:restaurantId/pending
```

## 🔌 Socket.IO Events

### Client → Server

```javascript
// Join restaurant room
socket.emit('join-restaurant', restaurantId);

// Join department room (for Kitchen Display)
socket.emit('join-department', departmentId);

// Leave room
socket.emit('leave-restaurant', restaurantId);
```

### Server → Client

```javascript
// New KOT created
socket.on('new-kot', (kot) => {
    console.log('New KOT:', kot.kot_number);
    // Print or display KOT
});

// KOT status updated
socket.on('kot-updated', (kot) => {
    console.log('KOT updated:', kot.kot_number, kot.status);
    // Update UI
});
```

## 🧪 Manual Testing

### Test 1: Create a KOT manually

```bash
curl -X POST http://localhost:3002/api/kots/generate \
  -H "Content-Type: application/json" \
  -d '{
    "orderId": "YOUR-ORDER-UUID",
    "restaurantId": "YOUR-RESTAURANT-UUID"
  }'
```

### Test 2: Update KOT status

```bash
curl -X PUT http://localhost:3002/api/kots/KOT-UUID/status \
  -H "Content-Type: application/json" \
  -d '{"status": "PRINTED"}'
```

### Test 3: Get pending KOTs

```bash
curl http://localhost:3002/api/kots/restaurants/YOUR-RESTAURANT-UUID/pending
```

## 📊 Database Tables Required

Make sure these tables exist in Supabase:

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

### department_printers
```sql
CREATE TABLE department_printers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id UUID NOT NULL,
    department_id UUID NOT NULL,
    printer_id UUID NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);
```

## ✅ Verification Checklist

- [ ] Backend starts without errors
- [ ] Socket.IO shows "Ready" in startup message
- [ ] Test script connects successfully
- [ ] Can join restaurant room
- [ ] Can fetch pending KOTs
- [ ] Socket events are received

## 🎯 Next Steps

Once Phase 1 is verified:
- **Phase 2**: Print Agent - Add Socket.IO client and KOT printing
- **Phase 3**: Frontend - Kitchen Display with real-time updates

## 🐛 Troubleshooting

**Socket.IO not connecting:**
- Check CORS settings in server.ts
- Verify port 3002 is not blocked
- Check firewall settings

**KOT generation fails:**
- Verify order exists in database
- Check department_printers table has entries
- Verify restaurant_id is correct

**No Socket events received:**
- Ensure you joined the room first
- Check restaurant_id matches
- Verify backend is emitting events (check logs)
