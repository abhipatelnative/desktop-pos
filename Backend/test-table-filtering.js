/**
 * Test script for table filtering API
 * Tests the new status query parameter: empty, occupied, all
 */

const API_BASE = 'http://localhost:3002/api/pos';
const RESTAURANT_ID = 'b02020ab-ccbc-4487-8955-e9b5819ca027';

// Test function
async function testTableFiltering() {
    console.log('🧪 Testing Table Filtering API\n');
    
    const testCases = [
        {
            name: 'All Tables',
            url: `${API_BASE}/restaurants/${RESTAURANT_ID}/tables/hierarchy?status=all`
        },
        {
            name: 'Empty Tables Only',
            url: `${API_BASE}/restaurants/${RESTAURANT_ID}/tables/hierarchy?status=empty`
        },
        {
            name: 'Occupied Tables Only',
            url: `${API_BASE}/restaurants/${RESTAURANT_ID}/tables/hierarchy?status=occupied`
        },
        {
            name: 'No Filter (Default)',
            url: `${API_BASE}/restaurants/${RESTAURANT_ID}/tables/hierarchy`
        }
    ];

    for (const testCase of testCases) {
        console.log(`\n📋 Testing: ${testCase.name}`);
        console.log(`🔗 URL: ${testCase.url}`);
        
        try {
            const response = await fetch(testCase.url, {
                headers: {
                    'Authorization': 'Bearer YOUR_TOKEN_HERE', // Replace with actual token
                    'Content-Type': 'application/json'
                }
            });
            
            if (response.ok) {
                const data = await response.json();
                console.log(`✅ Success: Found ${countTables(data.data)} tables`);
                
                // Show table statuses for verification
                const tableStatuses = getTableStatuses(data.data);
                console.log(`📊 Table Status Summary:`, tableStatuses);
            } else {
                console.log(`❌ Error: ${response.status} - ${response.statusText}`);
            }
        } catch (error) {
            console.log(`❌ Network Error:`, error.message);
        }
    }
}

// Helper function to count tables
function countTables(floors) {
    let count = 0;
    floors.forEach(floor => {
        floor.areas.forEach(area => {
            area.sections.forEach(section => {
                count += section.tables.length;
            });
        });
    });
    return count;
}

// Helper function to get table status summary
function getTableStatuses(floors) {
    const statuses = { AVAILABLE: 0, OCCUPIED: 0, RESERVED: 0, OUT_OF_ORDER: 0, WITH_ORDER: 0 };
    
    floors.forEach(floor => {
        floor.areas.forEach(area => {
            area.sections.forEach(section => {
                section.tables.forEach(table => {
                    statuses[table.status] = (statuses[table.status] || 0) + 1;
                    if (table.current_order_id) {
                        statuses.WITH_ORDER = (statuses.WITH_ORDER || 0) + 1;
                    }
                });
            });
        });
    });
    
    return statuses;
}

// Run the test
if (require.main === module) {
    testTableFiltering().catch(console.error);
}

module.exports = { testTableFiltering };