// link-printer.js - Link printer to department
const axios = require('axios');

const BACKEND_URL = 'http://localhost:3002';
const RESTAURANT_ID = 'b02020ab-ccbc-4487-8955-e9b5819ca027';
const DEPARTMENT_ID = 'ce875fd7-e4e5-4be9-9fcb-c7d41c8d613f';

async function linkPrinter() {
    try {
        console.log('🔗 Linking printer to department...\n');

        // 1. Get printers for this restaurant
        console.log('1️⃣ Fetching printers...');
        const printersResponse = await axios.get(
            `${BACKEND_URL}/api/printers/restaurants/${RESTAURANT_ID}/printers`
        );

        const printers = printersResponse.data.data;
        console.log(`✅ Found ${printers.length} printers`);

        if (printers.length === 0) {
            console.error('❌ No printers found! Run printer scan first.');
            return;
        }

        // Use the first printer (or the one with IP 192.168.29.104)
        const printer = printers.find(p => p.ip_address === '192.168.29.104') || printers[0];
        console.log(`   Using printer: ${printer.name} (${printer.ip_address})`);
        console.log('');

        // 2. Link printer to department
        console.log('2️⃣ Linking printer to department...');
        const linkResponse = await axios.post(
            `${BACKEND_URL}/api/kitchen-departments/${DEPARTMENT_ID}/printers`,
            {
                printer_id: printer.id,
                is_primary: true,
                print_order: 1
            }
        );

        console.log('✅ Printer linked successfully!');
        console.log('');

        // 3. Verify the link
        console.log('3️⃣ Verifying link...');
        const deptResponse = await axios.get(
            `${BACKEND_URL}/api/kitchen-departments/${DEPARTMENT_ID}`
        );

        const linkedPrinters = deptResponse.data.data.printers || [];
        console.log(`✅ Department has ${linkedPrinters.length} printer(s) linked`);
        
        linkedPrinters.forEach(p => {
            console.log(`   - ${p.printers.name} (${p.printers.ip_address}:${p.printers.port})`);
        });

        console.log('\n✅ Setup complete! Now test order creation again.');

    } catch (error) {
        console.error('❌ Error:', error.message);
        if (error.response) {
            console.error('   Response:', error.response.data);
        }
    }
}

linkPrinter();
