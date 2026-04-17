// Test Socket.IO and KOT API
const io = require('socket.io-client');
const axios = require('axios');

const BACKEND_URL = 'http://localhost:3002';
const RESTAURANT_ID = 'b02020ab-ccbc-4487-8955-e9b5819ca027'; // Replace with your restaurant ID

console.log('🧪 Testing Backend Socket.IO + KOT API\n');

// Test 1: Socket.IO Connection
console.log('1️⃣ Testing Socket.IO connection...');
const socket = io(BACKEND_URL, {
    transports: ['websocket', 'polling']
});

socket.on('connect', () => {
    console.log('✅ Socket.IO connected:', socket.id);
    
    // Join restaurant room
    socket.emit('join-restaurant', RESTAURANT_ID);
    console.log(`✅ Joined restaurant room: ${RESTAURANT_ID}\n`);
    
    // Listen for new KOT events
    socket.on('new-kot', (kot) => {
        console.log('📥 NEW KOT EVENT RECEIVED:');
        console.log('   KOT Number:', kot.kot_number);
        console.log('   Status:', kot.status);
        console.log('   Items:', kot.items?.length || 0);
        console.log('');
    });
    
    socket.on('kot-updated', (kot) => {
        console.log('🔄 KOT UPDATED EVENT:');
        console.log('   KOT Number:', kot.kot_number);
        console.log('   New Status:', kot.status);
        console.log('');
    });
    
    // Run API tests after socket connects
    setTimeout(runAPITests, 1000);
});

socket.on('disconnect', () => {
    console.log('❌ Socket.IO disconnected');
});

socket.on('connect_error', (error) => {
    console.error('❌ Socket.IO connection error:', error.message);
});

// Test 2: Get Pending KOTs
async function runAPITests() {
    try {
        console.log('2️⃣ Testing GET pending KOTs...');
        const response = await axios.get(
            `${BACKEND_URL}/api/kots/restaurants/${RESTAURANT_ID}/pending`
        );
        console.log('✅ Pending KOTs:', response.data.data?.length || 0);
        console.log('');
        
        // If there are pending KOTs, test status update
        if (response.data.data && response.data.data.length > 0) {
            const kotId = response.data.data[0].id;
            console.log('3️⃣ Testing KOT status update...');
            
            const updateResponse = await axios.put(
                `${BACKEND_URL}/api/kots/${kotId}/status`,
                { status: 'PRINTED' }
            );
            console.log('✅ Status updated:', updateResponse.data.data.status);
            console.log('   (Check if Socket.IO event was received above)');
        }
        
        console.log('\n✅ All tests completed!');
        console.log('   Keep this running to see real-time KOT events.');
        
    } catch (error) {
        console.error('❌ API Test failed:', error.message);
    }
}

// Keep process running
process.on('SIGINT', () => {
    console.log('\n👋 Closing connection...');
    socket.disconnect();
    process.exit(0);
});
