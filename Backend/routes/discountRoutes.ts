/**
 * Discount Routes
 * 
 * API routes for discount unlock, OTP verification, and coupon management.
 */

import { Router } from 'express';
import discountController from '../controllers/discountController';

const router = Router();

// Discount unlock with PIN verification
router.post('/unlock', discountController.unlockDiscount);

// OTP management
router.post('/otp/request', discountController.requestOTP);
router.post('/otp/verify', discountController.verifyOTP);

// Coupon management
router.get('/coupons/:restaurantId', discountController.getCoupons);
router.get('/coupons/all/:restaurantId', discountController.getAllCoupons);
router.post('/coupons', discountController.createCoupon);
router.put('/coupons/:couponId', discountController.updateCoupon);
router.delete('/coupons/:couponId', discountController.deleteCoupon);
router.post('/coupons/validate', discountController.validateCoupon);

// Apply discount to order
router.post('/apply', discountController.applyDiscount);

export default router;
