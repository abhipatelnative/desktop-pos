import { Request, Response } from 'express';
import Razorpay from 'razorpay';
import { supabase } from '../config/database';

/**
 * Resolve Razorpay credentials.
 * Priority: master_properties DB row → environment variables.
 */
const resolveRazorpayKeys = async (
    masterPropertyId?: string
): Promise<{ keyId: string; keySecret: string }> => {
    // Priority 1: Master Property keys from DB
    if (masterPropertyId) {
        try {
            const { data, error } = await supabase
                .from('master_properties')
                .select('razorpay_key_id, razorpay_key_secret')
                .eq('id', masterPropertyId)
                .single();

            if (!error && data?.razorpay_key_id && data?.razorpay_key_secret) {
                console.log('🔑 Using Master Property Razorpay keys for:', masterPropertyId);
                return { keyId: data.razorpay_key_id, keySecret: data.razorpay_key_secret };
            }
        } catch (err) {
            console.warn('⚠️ Failed to fetch master Razorpay keys, falling back to env:', err);
        }
    }

    // Priority 2: Environment variables (backward compatible)
    const keyId = process.env.VITE_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    return { keyId, keySecret };
};

/**
 * Handle Razorpay Order Creation
 */
export const createOrder = async (req: Request, res: Response) => {
    try {
        const { amount, currency, receipt, master_property_id } = req.body;

        if (!amount) {
            return res.status(400).json({
                error: 'Amount is required',
                details: 'Please provide the booking total amount'
            });
        }

        const { keyId, keySecret } = await resolveRazorpayKeys(master_property_id);

        if (!keyId || !keySecret) {
            console.error('❌ Razorpay keys missing');
            return res.status(500).json({
                error: 'Payment Gateway Configuration Error',
                details: 'Razorpay keys are not configured on the server.'
            });
        }

        const razorpay = new Razorpay({
            key_id: keyId,
            key_secret: keySecret,
        });

        // Razorpay expects amount in paise (integer)
        const amountInPaise = Math.round(Number(amount));

        const options = {
            amount: amountInPaise,
            currency: currency || 'INR',
            receipt: receipt || `receipt_${Date.now()}`,
        };

        console.log('💳 Creating Razorpay order:', options);

        const order = await razorpay.orders.create(options);

        console.log('✅ Razorpay order created:', order.id);

        res.status(200).json({
            success: true,
            order: order
        });
    } catch (error: any) {
        console.error('RAZORPAY ERROR:', error);
        res.status(500).json({
            error: 'Failed to create Razorpay order',
            details: error.message || 'Unknown error',
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
};

/**
 * Handle Payment Verification
 */
export const verifyPayment = async (req: Request, res: Response) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, master_property_id } = req.body;

        const { keySecret } = await resolveRazorpayKeys(master_property_id);
        if (!keySecret) {
            console.error('❌ Razorpay secret key is missing');
            throw new Error('Razorpay secret key is missing');
        }

        console.log('🔍 Verifying signature for Order:', razorpay_order_id);

        // Dynamic import of crypto
        const crypto = await import('crypto');
        const hmac = crypto.createHmac('sha256', keySecret);
        const data = razorpay_order_id + '|' + razorpay_payment_id;
        hmac.update(data);
        const generatedSignature = hmac.digest('hex');

        console.log('📊 Generated Signature:', generatedSignature);
        console.log('📊 Received Signature:', razorpay_signature);

        if (generatedSignature === razorpay_signature) {
            console.log('✅ Razorpay signature verified');
            res.status(200).json({
                success: true,
                verified: true,
                message: 'Payment verified successfully'
            });
        } else {
            console.error('❌ Razorpay signature verification failed');
            res.status(400).json({
                success: false,
                error: 'Invalid signature',
                details: 'Signature mismatch'
            });
        }
    } catch (error: any) {
        console.error('VERIFICATION ERROR:', error);
        res.status(500).json({
            error: 'Failed to verify payment',
            details: error.message || 'Unknown error'
        });
    }
};
