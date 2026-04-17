// debug-printer-link.js - Check printer-department relationship
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://whotybnlcucquzalbwtn.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indob3R5Ym5sY3VjcXV6YWxid3RuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg3MDU4MTEsImV4cCI6MjA3NDI4MTgxMX0.7NEmelmonwzjet5viRx7jFs2Z2dsEQjl7f-qHLBpBmA';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const RESTAURANT_ID = 'b02020ab-ccbc-4487-8955-e9b5819ca027';
const DEPARTMENT_ID = 'ce875fd7-e4e5-4be9-9fcb-c7d41c8d613f';

async function debugPrinterLink() {
    console.log('🔍 Debugging Printer-Department Link\n');

    // 1. Check printers table
    console.log('1️⃣ Checking printers table...');
    const { data: printers, error: printerError } = await supabase
        .from('printers')
        .select('*')
        .eq('restaurant_id', RESTAURANT_ID);

    if (printerError) {
        console.error('❌ Error:', printerError);
    } else {
        console.log(`✅ Found ${printers.length} printers:`);
        printers.forEach(p => {
            console.log(`   - ${p.name} (${p.ip_address}) ID: ${p.id}`);
        });
    }
    console.log('');

    // 2. Check department_printers table
    console.log('2️⃣ Checking department_printers table...');
    const { data: deptPrinters, error: deptError } = await supabase
        .from('department_printers')
        .select('*')
        .eq('department_id', DEPARTMENT_ID);

    if (deptError) {
        console.error('❌ Error:', deptError);
    } else {
        console.log(`✅ Found ${deptPrinters.length} links for department:`);
        deptPrinters.forEach(dp => {
            console.log(`   - Printer ID: ${dp.printer_id}`);
            console.log(`   - Is Primary: ${dp.is_primary}`);
        });
    }
    console.log('');

    // 3. Check with JOIN
    console.log('3️⃣ Checking with JOIN (like backend does)...');
    const { data: joined, error: joinError } = await supabase
        .from('department_printers')
        .select('printer_id, printers(*)')
        .eq('department_id', DEPARTMENT_ID)
        .maybeSingle();

    if (joinError) {
        console.error('❌ Error:', joinError);
    } else if (!joined) {
        console.error('❌ No printer link found!');
    } else {
        console.log('✅ Printer link found:');
        console.log(`   - Printer ID: ${joined.printer_id}`);
        console.log(`   - Printer Name: ${joined.printers?.name}`);
        console.log(`   - Printer IP: ${joined.printers?.ip_address}`);
        console.log(`   - Printer Port: ${joined.printers?.port}`);
    }
    console.log('');

    // 4. Check latest KOT
    console.log('4️⃣ Checking latest KOT...');
    const { data: kots, error: kotError } = await supabase
        .from('kot_tickets')
        .select('*, printers(*)')
        .eq('restaurant_id', RESTAURANT_ID)
        .order('created_at', { ascending: false })
        .limit(1);

    if (kotError) {
        console.error('❌ Error:', kotError);
    } else if (kots.length > 0) {
        const kot = kots[0];
        console.log('✅ Latest KOT:');
        console.log(`   - KOT Number: ${kot.kot_number}`);
        console.log(`   - Printer ID in KOT: ${kot.printer_id}`);
        console.log(`   - Printer Object: ${JSON.stringify(kot.printers)}`);
    }
}

debugPrinterLink().then(() => {
    console.log('\n✅ Debug complete!');
    process.exit(0);
}).catch(err => {
    console.error('❌ Debug failed:', err);
    process.exit(1);
});
