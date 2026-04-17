const axios = require('axios');

async function testRazorpayOrder() {
    try {
        console.log('🧪 Testing Razorpay Order Creation...');
        const response = await axios.post('http://localhost:3002/api/razorpay/create-order', {
            amount: 50000, // 500.00 INR in paise
            currency: "INR",
            receipt: "test_receipt_" + Date.now()
        });

        console.log('✅ Success! Order Details:');
        console.log(JSON.stringify(response.data, null, 2));

        if (response.data.success && response.data.order && response.data.order.id) {
            console.log('\n✨ Backend is working correctly!');
        } else {
            console.log('\n⚠️  Backend returned success but structure might be unexpected.');
        }
    } catch (error) {
        console.error('❌ Error testing Razorpay order:');
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error(error.message);
        }
        console.log('\n💡 Note: Ensure your server is running on port 3002 and RAZORPAY_KEY_ID/SECRET are configured.');
    }
}

testRazorpayOrder();
