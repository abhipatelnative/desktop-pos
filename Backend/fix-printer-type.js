// fix-printer-type.js - Update printer type to prevent ESC/POS on A4 printer
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://whotybnlcucquzalbwtn.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indob3R5Ym5sY3VjcXV6YWxid3RuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg3MDU4MTEsImV4cCI6MjA3NDI4MTgxMX0.7NEmelmonwzjet5viRx7jFs2Z2dsEQjl7f-qHLBpBmA';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const PRINTER_IP = '192.168.29.104';

async function fixPrinterType() {
    console.log('🔧 Fixing printer type...\n');

    // 1. Check current printer type
    console.log('1️⃣ Checking current printer type...');
    const { data: printer, error: fetchError } = await supabase
        .from('printers')
        .select('*')
        .eq('ip_address', PRINTER_IP)
        .single();

    if (fetchError) {
        console.error('❌ Error:', fetchError);
        return;
    }

    console.log(`   Current type: ${printer.printer_type}`);
    console.log(`   Printer name: ${printer.name}`);
    console.log('');

    // 2. Update to INKJET (for A4 printers)
    console.log('2️⃣ Updating printer type to INKJET...');
    const { data: updated, error: updateError } = await supabase
        .from('printers')
        .update({ 
            printer_type: 'INKJET',
            paper_width: 210  // A4 width in mm
        })
        .eq('ip_address', PRINTER_IP)
        .select()
        .single();

    if (updateError) {
        console.error('❌ Error:', updateError);
        return;
    }

    console.log('✅ Printer type updated!');
    console.log(`   New type: ${updated.printer_type}`);
    console.log(`   Paper width: ${updated.paper_width}mm`);
    console.log('');

    console.log('✅ Done! Now restart print agent and test again.');
    console.log('   The printer will now use plain text instead of ESC/POS commands.');
}

fixPrinterType().then(() => {
    process.exit(0);
}).catch(err => {
    console.error('❌ Failed:', err);
    process.exit(1);
});
