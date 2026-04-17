/**
 * Discount Sidebar Component
 * 
 * Sliding sidebar panel for applying coupon and custom discounts
 * in POS Terminal. Includes unlock buttons for security flow.
 */

import React, { useState, useEffect } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useToast } from '@/hooks/use-toast';
import {
    Ticket,
    Percent,
    Lock,
    Unlock,
    Loader2,
    X,
    Tag,
    IndianRupee,
    Trash2,
    CheckCircle
} from 'lucide-react';
import { validateCoupon, getCoupons, Coupon, AppliedDiscount } from '@/services/discountApi';
import DiscountUnlockDialog from './DiscountUnlockDialog';

interface DiscountSettings {
    coupon_discount_enabled: boolean;
    coupon_discount_otp_required: boolean;
    custom_discount_enabled: boolean;
    custom_discount_otp_required: boolean;
    max_discount_percentage?: number;
    max_discount_amount?: number;
}

interface DiscountSidebarProps {
    open: boolean;
    onClose: () => void;
    restaurantId: string;
    orderId?: string;
    orderTotal: number;
    orderSubtotal?: number;
    orderType?: string;
    settings: DiscountSettings;
    couponUnlocked: boolean;
    customUnlocked: boolean;
    onCouponUnlock: () => void;
    onCustomUnlock: () => void;
    onDiscountApplied: (discount: AppliedDiscount) => void;
    appliedDiscount: AppliedDiscount | null;
    onRemoveDiscount: () => void;
    currentUserName?: string;
}

const DiscountSidebar: React.FC<DiscountSidebarProps> = ({
    open,
    onClose,
    restaurantId,
    orderId,
    orderTotal,
    orderSubtotal,
    orderType = 'DINE_IN',
    settings,
    couponUnlocked,
    customUnlocked,
    onCouponUnlock,
    onCustomUnlock,
    onDiscountApplied,
    appliedDiscount,
    onRemoveDiscount,
    currentUserName
}) => {
    const { toast } = useToast();

    // Unlock dialog state
    const [showUnlockDialog, setShowUnlockDialog] = useState(false);
    const [unlockType, setUnlockType] = useState<'COUPON' | 'CUSTOM'>('COUPON');

    // Coupon section state
    const [couponCode, setCouponCode] = useState('');
    const [couponLoading, setCouponLoading] = useState(false);
    const [couponValidated, setCouponValidated] = useState<{
        couponId: string;
        name: string;
        discountAmount: number;
        discountPercentage: number | null;
    } | null>(null);
    
    // Available coupons state
    const [availableCoupons, setAvailableCoupons] = useState<Coupon[]>([]);
    const [couponsLoading, setCouponsLoading] = useState(false);

    // Custom discount section state
    const [customType, setCustomType] = useState<'percentage' | 'amount'>('percentage');
    const [customValue, setCustomValue] = useState('');
    const [customReason, setCustomReason] = useState('');

    // Fetch available coupons when sidebar opens
    useEffect(() => {
        if (open && restaurantId && settings.coupon_discount_enabled) {
            fetchAvailableCoupons();
        }
    }, [open, restaurantId, settings.coupon_discount_enabled]);

    const fetchAvailableCoupons = async () => {
        setCouponsLoading(true);
        try {
            const response = await getCoupons(restaurantId);
            if (response.success && response.data) {
                setAvailableCoupons(response.data);
            }
        } catch (error) {
            console.error('Error fetching coupons:', error);
        } finally {
            setCouponsLoading(false);
        }
    };

    // Reset state when sidebar closes
    useEffect(() => {
        if (!open) {
            setCouponCode('');
            setCouponValidated(null);
            setCustomValue('');
            setCustomReason('');
        }
    }, [open]);

    // Quick select coupon from available list
    const handleSelectCoupon = async (coupon: Coupon) => {
        setCouponCode(coupon.code);
        setCouponLoading(true);
        try {
            const orderAmountBase = typeof orderSubtotal === 'number' && !isNaN(orderSubtotal)
                ? orderSubtotal
                : orderTotal;

            const response = await validateCoupon({
                restaurantId,
                code: coupon.code,
                orderAmount: orderAmountBase,
                orderType
            });

            if (!response.success) {
                throw new Error(response.error || 'Invalid coupon code');
            }

            setCouponValidated({
                couponId: response.data!.couponId,
                name: response.data!.name,
                discountAmount: response.data!.discountAmount,
                discountPercentage: response.data!.discountPercentage
            });

            toast({
                title: 'Coupon Selected',
                description: `${response.data!.name} - ₹${response.data!.discountAmount.toFixed(2)} discount`,
            });
        } catch (error: any) {
            setCouponValidated(null);
            toast({
                title: 'Coupon Error',
                description: error.message || 'Coupon code is not valid',
                variant: 'destructive'
            });
        } finally {
            setCouponLoading(false);
        }
    };

    const handleUnlockClick = (type: 'COUPON' | 'CUSTOM') => {
        setUnlockType(type);
        setShowUnlockDialog(true);
    };

    const handleUnlockSuccessLocal = () => {
        handleUnlockSuccess();
    };

    const handleValidateCoupon = async () => {
        if (!couponCode.trim()) {
            toast({
                title: 'Enter Coupon Code',
                description: 'Please enter a coupon code to validate',
                variant: 'destructive'
            });
            return;
        }

        setCouponLoading(true);
        try {
            // Use subtotal as the base amount for coupon validation when available,
            // otherwise fall back to the full order total.
            const orderAmountBase =
                typeof orderSubtotal === 'number' && !isNaN(orderSubtotal)
                    ? orderSubtotal
                    : orderTotal;

            const response = await validateCoupon({
                restaurantId,
                code: couponCode.trim().toUpperCase(),
                orderAmount: orderAmountBase,
                orderType
            });

            if (!response.success) {
                throw new Error(response.error || 'Invalid coupon code');
            }

            setCouponValidated({
                couponId: response.data!.couponId,
                name: response.data!.name,
                discountAmount: response.data!.discountAmount,
                discountPercentage: response.data!.discountPercentage
            });

            toast({
                title: 'Coupon Valid',
                description: `${response.data!.name} - ₹${response.data!.discountAmount.toFixed(2)} discount`,
            });
        } catch (error: any) {
            setCouponValidated(null);
            toast({
                title: 'Invalid Coupon',
                description: error.message || 'Coupon code is not valid',
                variant: 'destructive'
            });
        } finally {
            setCouponLoading(false);
        }
    };

    const handleApplyCoupon = () => {
        if (!couponValidated) return;

        onDiscountApplied({
            type: 'COUPON',
            amount: couponValidated.discountAmount,
            percentage: couponValidated.discountPercentage || undefined,
            code: couponCode.trim().toUpperCase(),
            reason: `Coupon: ${couponValidated.name}`,
            couponId: couponValidated.couponId
        });

        toast({
            title: 'Coupon Applied',
            description: `Discount of ₹${couponValidated.discountAmount.toFixed(2)} applied`,
        });
    };

    const handleApplyCustomDiscount = () => {
        const value = parseFloat(customValue);

        if (isNaN(value) || value <= 0) {
            toast({
                title: 'Invalid Value',
                description: 'Please enter a valid discount value',
                variant: 'destructive'
            });
            return;
        }

        if (!customReason.trim()) {
            toast({
                title: 'Reason Required',
                description: 'Please provide a reason for the custom discount',
                variant: 'destructive'
            });
            return;
        }

        let discountAmount: number;
        let discountPercentage: number | undefined;

        // Use subtotal as the base for percentage discounts when available,
        // otherwise fall back to the full order total.
        const percentageBase = typeof orderSubtotal === 'number' && !isNaN(orderSubtotal)
            ? orderSubtotal
            : orderTotal;

        if (customType === 'percentage') {
            // Validate percentage limits
            const maxPercentage = settings.max_discount_percentage || 100;
            if (value > maxPercentage) {
                toast({
                    title: 'Exceeds Limit',
                    description: `Maximum discount percentage is ${maxPercentage}%`,
                    variant: 'destructive'
                });
                return;
            }

            discountPercentage = value;
            discountAmount = (percentageBase * value) / 100;

            // Apply max amount cap if set
            if (settings.max_discount_amount && discountAmount > settings.max_discount_amount) {
                discountAmount = settings.max_discount_amount;
            }
        } else {
            // Validate amount limits
            const maxAmount = settings.max_discount_amount || orderTotal;
            if (value > maxAmount) {
                toast({
                    title: 'Exceeds Limit',
                    description: `Maximum discount amount is ₹${maxAmount}`,
                    variant: 'destructive'
                });
                return;
            }

            if (value > orderTotal) {
                toast({
                    title: 'Invalid Amount',
                    description: 'Discount cannot exceed order total',
                    variant: 'destructive'
                });
                return;
            }

            discountAmount = value;
        }

        onDiscountApplied({
            type: 'CUSTOM',
            amount: Math.round(discountAmount * 100) / 100,
            percentage: discountPercentage,
            reason: customReason.trim()
        });

        toast({
            title: 'Discount Applied',
            description: `Custom discount of ₹${discountAmount.toFixed(2)} applied`,
        });
    };

    const handleRemoveDiscount = () => {
        onRemoveDiscount();
        setCouponCode('');
        setCouponValidated(null);
        setCustomValue('');
        setCustomReason('');
        toast({
            title: 'Discount Removed',
            description: 'Discount has been removed from the order',
        });
    };

    // Check if coupon needs unlock
    // If a discount is already applied, no OTP needed for editing/changing (user already verified)
    const alreadyHasDiscount = !!appliedDiscount;
    const couponNeedsUnlock = settings.coupon_discount_otp_required && !couponUnlocked && !alreadyHasDiscount;
    const customNeedsUnlock = settings.custom_discount_otp_required && !customUnlocked && !alreadyHasDiscount;

    const handleApplyCouponClick = () => {
        if (!couponValidated) return;

        if (couponNeedsUnlock) {
            setUnlockType('COUPON');
            setShowUnlockDialog(true);
        } else {
            handleApplyCoupon();
        }
    };

    const handleApplyCustomClick = () => {
        if (customNeedsUnlock) {
            setUnlockType('CUSTOM');
            setShowUnlockDialog(true);
        } else {
            handleApplyCustomDiscount();
        }
    };

    const handleUnlockSuccess = () => {
        if (unlockType === 'COUPON') {
            onCouponUnlock();
            handleApplyCoupon();
        } else {
            onCustomUnlock();
            handleApplyCustomDiscount();
        }
        setShowUnlockDialog(false);
    };

    return (
        <>
            <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
                <SheetContent className="w-[400px] sm:w-[450px] overflow-y-auto">
                    <SheetHeader className="pb-4 border-b">
                        <SheetTitle className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Tag className="w-5 h-5 text-purple-600" />
                                Add Discount
                            </div>
                            {/* <Button variant="ghost" size="icon" onClick={onClose}>
                                <X className="w-4 h-4" />
                            </Button> */}
                        </SheetTitle>
                    </SheetHeader>

                    <div className="py-6 space-y-6">
                        {/* Applied Discount Display */}
                        {appliedDiscount && (
                            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <CheckCircle className="w-5 h-5 text-green-600" />
                                        <span className="font-medium text-green-700">Applied Discount</span>
                                    </div>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={handleRemoveDiscount}
                                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                    >
                                        <Trash2 className="w-4 h-4 mr-1" />
                                        Remove
                                    </Button>
                                </div>
                                <div className="text-sm text-green-700">
                                    <p className="font-medium">₹{appliedDiscount.amount.toFixed(2)}</p>
                                    <p className="text-green-600">{appliedDiscount.reason}</p>
                                    {appliedDiscount.code && (
                                        <p className="text-xs text-green-500 mt-1">
                                            Code: {appliedDiscount.code}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Coupon Code Section */}
                        {settings.coupon_discount_enabled && (
                            <div className="p-4 border rounded-lg space-y-4">
                                <div className="flex items-center gap-2">
                                    <Ticket className="w-5 h-5 text-blue-600" />
                                    <h3 className="font-semibold">Coupon Code Discount</h3>
                                </div>

                                {/* Available Coupons List */}
                                {!appliedDiscount && availableCoupons.length > 0 && (
                                    <div className="space-y-2">
                                        <Label className="text-xs text-gray-500">Available Coupons</Label>
                                        <div className="max-h-40 overflow-y-auto space-y-2">
                                            {couponsLoading ? (
                                                <div className="flex items-center justify-center py-4">
                                                    <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                                                </div>
                                            ) : (
                                                availableCoupons.map((coupon) => (
                                                    <div
                                                        key={coupon.id}
                                                        onClick={() => !couponLoading && handleSelectCoupon(coupon)}
                                                        className={`p-2 border rounded-lg cursor-pointer transition-all ${
                                                            couponCode === coupon.code
                                                                ? 'border-blue-500 bg-blue-50'
                                                                : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between">
                                                            <div>
                                                                <p className="font-medium text-sm text-gray-800">{coupon.name}</p>
                                                                <p className="text-xs text-gray-500">
                                                                    Code: <span className="font-mono font-bold text-blue-600">{coupon.code}</span>
                                                                </p>
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="font-bold text-green-600 text-sm">
                                                                    {coupon.discount_type === 'PERCENTAGE'
                                                                        ? `${coupon.discount_value}% OFF`
                                                                        : `₹${coupon.discount_value} OFF`
                                                                    }
                                                                </p>
                                                                {coupon.min_order_amount > 0 && (
                                                                    <p className="text-[10px] text-gray-400">
                                                                        Min: ₹{coupon.min_order_amount}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Manual Entry */}
                                <div className="space-y-3">
                                    <Label className="text-xs text-gray-500">Or Enter Code Manually</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            placeholder="Enter coupon code"
                                            value={couponCode}
                                            onChange={(e) => {
                                                setCouponCode(e.target.value.toUpperCase());
                                                setCouponValidated(null);
                                            }}
                                            className="flex-1"
                                            disabled={!!appliedDiscount}
                                        />
                                        <Button
                                            onClick={handleValidateCoupon}
                                            variant="outline"
                                            disabled={!couponCode.trim() || couponLoading || !!appliedDiscount}
                                        >
                                            {couponLoading ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                                'Validate'
                                            )}
                                        </Button>
                                    </div>

                                    {couponValidated && !appliedDiscount && (
                                        <div className="p-3 bg-green-50 rounded-lg">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="font-medium text-green-700">{couponValidated.name}</p>
                                                    <p className="text-sm text-green-600">
                                                        Discount: ₹{couponValidated.discountAmount.toFixed(2)}
                                                        {couponValidated.discountPercentage &&
                                                            ` (${couponValidated.discountPercentage}%)`
                                                        }
                                                    </p>
                                                </div>
                                                <Button
                                                    onClick={handleApplyCouponClick}
                                                    size="sm"
                                                    className="bg-green-600 hover:bg-green-700"
                                                >
                                                    {couponNeedsUnlock ? <Lock className="w-3 h-3 mr-2" /> : null}
                                                    Apply
                                                </Button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Custom Discount Section */}
                        {settings.custom_discount_enabled && (
                            <div className="p-4 border rounded-lg space-y-4">
                                <div className="flex items-center gap-2">
                                    <Percent className="w-5 h-5 text-purple-600" />
                                    <h3 className="font-semibold">Custom Discount</h3>
                                </div>

                                <div className="space-y-4">
                                    <RadioGroup
                                        value={customType}
                                        onValueChange={(v) => setCustomType(v as 'percentage' | 'amount')}
                                        className="flex gap-4"
                                        defaultValue="percentage"
                                    >
                                        <div className="flex items-center space-x-2">
                                            <RadioGroupItem value="percentage" id="percentage" disabled={!!appliedDiscount} />
                                            <Label htmlFor="percentage" className="flex items-center gap-1 cursor-pointer">
                                                <Percent className="w-4 h-4" />
                                                Percentage
                                            </Label>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <RadioGroupItem value="amount" id="amount" disabled={!!appliedDiscount} />
                                            <Label htmlFor="amount" className="flex items-center gap-1 cursor-pointer">
                                                <IndianRupee className="w-4 h-4" />
                                                Amount
                                            </Label>
                                        </div>
                                    </RadioGroup>

                                    <div className="space-y-2">
                                        <Label>
                                            {customType === 'percentage' ? 'Discount Percentage' : 'Discount Amount'}
                                        </Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
                                                {customType === 'percentage' ? '%' : '₹'}
                                            </span>
                                            <Input
                                                type="number"
                                                placeholder={customType === 'percentage' ? 'e.g. 10' : 'e.g. 100'}
                                                value={customValue}
                                                onChange={(e) => setCustomValue(e.target.value)}
                                                className="pl-8"
                                                disabled={!!appliedDiscount}
                                                min="0"
                                                max={customType === 'percentage' ? '100' : orderTotal.toString()}
                                            />
                                        </div>
                                        {settings.max_discount_percentage && customType === 'percentage' && (
                                            <p className="text-xs text-gray-500">
                                                Max: {settings.max_discount_percentage}%
                                            </p>
                                        )}
                                        {settings.max_discount_amount && customType === 'amount' && (
                                            <p className="text-xs text-gray-500">
                                                Max: ₹{settings.max_discount_amount}
                                            </p>
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        <Label>Reason *</Label>
                                        <Input
                                            placeholder="Enter reason for discount"
                                            value={customReason}
                                            onChange={(e) => setCustomReason(e.target.value)}
                                            disabled={!!appliedDiscount}
                                        />
                                    </div>

                                    {customValue && !appliedDiscount && (
                                        <div className="p-3 bg-purple-50 rounded-lg">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="text-sm text-purple-600">Calculated Discount:</p>
                                                    <p className="font-medium text-purple-700">
                                                        ₹{(() => {
                                                            const value = parseFloat(customValue || '0');
                                                            if (isNaN(value) || value <= 0) return '0.00';

                                                            if (customType === 'percentage') {
                                                                const base = typeof orderSubtotal === 'number' && !isNaN(orderSubtotal)
                                                                    ? orderSubtotal
                                                                    : orderTotal;
                                                                return ((base * value) / 100).toFixed(2);
                                                            }

                                                            return value.toFixed(2);
                                                        })()}
                                                    </p>
                                                </div>
                                                <Button
                                                    onClick={handleApplyCustomClick}
                                                    size="sm"
                                                    className="bg-purple-600 hover:bg-purple-700"
                                                    disabled={!customReason.trim()}
                                                >
                                                    {customNeedsUnlock ? <Lock className="w-3 h-3 mr-2" /> : null}
                                                    Apply
                                                </Button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Order Summary */}
                        {/* <div className="p-4 bg-gray-50 rounded-lg">
                            <div className="flex justify-between text-sm mb-2">
                                <span className="text-gray-600">Order Total:</span>
                                <span className="font-medium">
                                    ₹{(appliedDiscount ? orderTotal + appliedDiscount.amount : orderTotal).toFixed(2)}
                                </span>
                            </div>
                            {appliedDiscount && (
                                <>
                                    <div className="flex justify-between text-sm text-green-600 mb-2">
                                        <span>Discount:</span>
                                        <span>-₹{appliedDiscount.amount.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between font-semibold pt-2 border-t">
                                        <span>Net Amount:</span>
                                     
                                        <span>₹{orderTotal.toFixed(2)}</span>
                                    </div>
                                </>
                            )}
                        </div> */}

                        {/* Close Button */}
                        <Button
                            variant="outline"
                            className="w-full"
                            onClick={onClose}
                        >
                            Close
                        </Button>
                    </div>
                </SheetContent>
            </Sheet>

            {/* Unlock Dialog */}
            <DiscountUnlockDialog
                open={showUnlockDialog}
                onClose={() => setShowUnlockDialog(false)}
                discountType={unlockType}
                restaurantId={restaurantId}
                orderId={orderId}
                otpRequired={unlockType === 'COUPON'
                    ? settings.coupon_discount_otp_required
                    : settings.custom_discount_otp_required
                }
                onUnlockSuccess={handleUnlockSuccessLocal}
                currentUserName={currentUserName}
            />
        </>
    );
};

export default DiscountSidebar;
