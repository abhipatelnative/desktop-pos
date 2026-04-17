// Test Order Creation and KOT Generation
const axios = require('axios');

const BACKEND_URL = 'http://localhost:3002';
const RESTAURANT_ID = 'b02020ab-ccbc-4487-8955-e9b5819ca027'; // Replace with your restaurant ID

console.log('🧪 Testing Order Creation + KOT Generation\n');

async function testOrderCreation() {
    try {
        console.log('1️⃣ Creating order...');
        
        const orderData = {
            order_type: 'DINE_IN',
            customer_name: 'Test Customer',
            customer_phone: '1234567890',
            subtotal: 500,
            tax_amount: 50,
            service_charge: 25,
            total_amount: 575,
            notes: 'Test order',
            generate_kot: true,
            items: [
                {
                    item_id: '1af14320-ea37-4e5b-ae79-7d2e01d9ab30',
                    department_id: 'ce875fd7-e4e5-4be9-9fcb-c7d41c8d613f',
                    item_name: 'Test Item 1',
                    quantity: 2,
                    unit_price: 200,
                    total_amount: 400
                },
                {
                    item_id: '47722066-18f9-4b2d-8c98-7530d6026e1b',
                    department_id: 'ce875fd7-e4e5-4be9-9fcb-c7d41c8d613f',
                    item_name: 'Test Item 2',
                    quantity: 1,
                    unit_price: 100,
                    total_amount: 100
                }
            ]
        };

        const response = await axios.post(
            `${BACKEND_URL}/api/orders/restaurants/${RESTAURANT_ID}/orders`,
            orderData
        );

        console.log('✅ Order created successfully!');
        console.log('   Order Number:', response.data.data.order.order_number);
        console.log('   Order ID:', response.data.data.order.id);
        console.log('   Items:', response.data.data.items.length);
        console.log('   KOTs Generated:', response.data.data.kots.length);
        console.log('');

        if (response.data.data.kots.length > 0) {
            console.log('📋 KOT Details:');
            response.data.data.kots.forEach((kot, index) => {
                console.log(`   KOT ${index + 1}:`);
                console.log(`     Number: ${kot.kot_number}`);
                console.log(`     Department: ${kot.department_id}`);
                console.log(`     Status: ${kot.status}`);
                console.log(`     Items: ${kot.items.length}`);
            });
            console.log('');

            // Test getting pending KOTs
            console.log('2️⃣ Fetching pending KOTs...');
            const pendingResponse = await axios.get(
                `${BACKEND_URL}/api/kots/restaurants/${RESTAURANT_ID}/pending`
            );
            console.log('✅ Pending KOTs:', pendingResponse.data.data.length);
            console.log('');

            // Test updating KOT status
            if (response.data.data.kots.length > 0) {
                const kotId = response.data.data.kots[0].id;
                console.log('3️⃣ Updating KOT status to PRINTED...');
                
                const updateResponse = await axios.put(
                    `${BACKEND_URL}/api/kots/${kotId}/status`,
                    { status: 'PRINTED' }
                );
                console.log('✅ KOT status updated:', updateResponse.data.data.status);
                console.log('   Printed at:', updateResponse.data.data.printed_at);
            }
        }

        console.log('\n✅ All tests passed!');
        console.log('   Check backend logs for Socket.IO events.');

    } catch (error) {
        console.error('❌ Test failed:', error.message);
        if (error.response) {
            console.error('   Response:', error.response.data);
        }
    }
}

testOrderCreation();
