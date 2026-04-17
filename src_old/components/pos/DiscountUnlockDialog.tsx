/**
 * Discount Unlock Dialog Component
 * 
 * Multi-step dialog for PIN verification and OTP confirmation
 * to unlock discount features in POS Terminal.
 */

import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Lock, CheckCircle, Send, RefreshCw } from 'lucide-react';
import { unlockDiscount, requestDiscountOTP, verifyDiscountOTP } from '@/services/discountApi';

interface DiscountUnlockDialogProps {
    open: boolean;
    onClose: () => void;
    discountType: 'COUPON' | 'CUSTOM';
    restaurantId: string;
    orderId?: string;
    otpRequired: boolean;
    onUnlockSuccess: () => void;
    currentUserName?: string;
}

type Step = 'pin' | 'otp' | 'success';

const DiscountUnlockDialog: React.FC<DiscountUnlockDialogProps> = ({
    open,
    onClose,
    discountType,
    restaurantId,
    orderId,
    otpRequired,
    onUnlockSuccess,
    currentUserName = 'Unknown'
}) => {
    const { toast } = useToast();
    const [step, setStep] = useState<Step>('pin');
    const [loading, setLoading] = useState(false);

    // PIN step state
    const [pin, setPin] = useState('');
    const [reason, setReason] = useState('');
    const [unlockToken, setUnlockToken] = useState('');

    // OTP step state
    const [otp, setOtp] = useState('');
    const [otpRequestId, setOtpRequestId] = useState('');
    const [otpExpiresAt, setOtpExpiresAt] = useState<Date | null>(null);
    const [resendCountdown, setResendCountdown] = useState(0);

    // Reset state when dialog opens/closes
    useEffect(() => {
        if (open) {
            setStep('pin');
            setPin('');
            setReason('');
            setOtp('');
            setUnlockToken('');
            setOtpRequestId('');
            setOtpExpiresAt(null);
            setResendCountdown(0);
        }
    }, [open]);

    // Countdown timer for resend OTP
    useEffect(() => {
        if (resendCountdown > 0) {
            const timer = setTimeout(() => setResendCountdown(resendCountdown - 1), 1000);
            return () => clearTimeout(timer);
        }
    }, [resendCountdown]);

    const handlePinSubmit = async () => {
        if (!pin || pin.length < 4) {
            toast({
                title: 'Invalid PIN',
                description: 'Please enter a valid 4-6 digit PIN',
                variant: 'destructive'
            });
            return;
        }

        if (!reason.trim()) {
            toast({
                title: 'Reason Required',
                description: 'Please provide a reason for the discount',
                variant: 'destructive'
            });
            return;
        }

        setLoading(true);
        try {
            const response = await unlockDiscount({
                restaurantId,
                pin,
                reason: reason.trim(),
                discountType
            });

            if (!response.success) {
                throw new Error(response.error || 'Invalid PIN');
            }

            setUnlockToken(response.data?.unlockToken || '');

            if (otpRequired) {
                // Request OTP
                await handleRequestOTP();
            } else {
                // No OTP required, unlock directly
                setStep('success');
                setTimeout(() => {
                    onUnlockSuccess();
                    onClose();
                }, 1000);
            }
        } catch (error: any) {
            toast({
                title: 'Verification Failed',
                description: error.message || 'Invalid PIN. Please try again.',
                variant: 'destructive'
            });
        } finally {
            setLoading(false);
        }
    };

    const handleRequestOTP = async () => {
        setLoading(true);
        try {
            const response = await requestDiscountOTP({
                restaurantId,
                orderId,
                discountType,
                reason: reason.trim(),
                unlockToken,
                requestedByName: currentUserName
            });

            if (!response.success) {
                throw new Error(response.error || 'Failed to send OTP');
            }

            setOtpRequestId(response.data?.requestId || '');
            setOtpExpiresAt(response.data?.expiresAt ? new Date(response.data.expiresAt) : null);
            setResendCountdown(60); // 60 seconds before allowing resend
            setStep('otp');

            toast({
                title: 'OTP Sent',
                description: `OTP sent to ${response.data?.adminCount || 1} admin(s)`,
            });
        } catch (error: any) {
            toast({
                title: 'OTP Request Failed',
                description: error.message || 'Failed to send OTP. Please try again.',
                variant: 'destructive'
            });
        } finally {
            setLoading(false);
        }
    };

    const handleOtpSubmit = async () => {
        if (!otp || otp.length !== 6) {
            toast({
                title: 'Invalid OTP',
                description: 'Please enter a valid 6-digit OTP',
                variant: 'destructive'
            });
            return;
        }

        setLoading(true);
        try {
            const response = await verifyDiscountOTP({
                requestId: otpRequestId,
                otp
            });

            if (!response.success) {
                throw new Error(response.error || 'Invalid OTP');
            }

            setStep('success');
            toast({
                title: 'OTP Verified',
                description: 'Discount feature unlocked successfully!',
            });

            setTimeout(() => {
                onUnlockSuccess();
                onClose();
            }, 1000);
        } catch (error: any) {
            toast({
                title: 'Verification Failed',
                description: error.message || 'Invalid OTP. Please try again.',
                variant: 'destructive'
            });
        } finally {
            setLoading(false);
        }
    };

    const handleResendOTP = async () => {
        if (resendCountdown > 0) return;
        await handleRequestOTP();
    };

    const discountTypeLabel = discountType === 'COUPON' ? 'Coupon Code' : 'Custom';

    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Lock className="w-5 h-5 text-purple-600" />
                        Unlock {discountTypeLabel} Discount
                    </DialogTitle>
                </DialogHeader>

                {/* Step 1: PIN + Reason */}
                {step === 'pin' && (
                    <div className="space-y-4 pt-4">
                        <div className="text-center mb-4">
                            <div className="w-16 h-16 mx-auto bg-purple-100 rounded-full flex items-center justify-center mb-3">
                                <Lock className="w-8 h-8 text-purple-600" />
                            </div>
                            <p className="text-sm text-gray-600">
                                Enter your Manager/Admin PIN to unlock {discountTypeLabel.toLowerCase()} discount
                            </p>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="pin">PIN Code</Label>
                            <Input
                                id="pin"
                                type="password"
                                placeholder="Enter 4-6 digit PIN"
                                value={pin}
                                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                maxLength={6}
                                className="text-center text-2xl tracking-widest"
                                autoFocus
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="reason">Reason for Discount *</Label>
                            <Textarea
                                id="reason"
                                placeholder="Enter reason for applying discount..."
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                rows={3}
                            />
                        </div>

                        <div className="flex gap-3 pt-4">
                            <Button
                                variant="outline"
                                onClick={onClose}
                                className="flex-1"
                                disabled={loading}
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handlePinSubmit}
                                className="flex-1 bg-purple-600 hover:bg-purple-700"
                                disabled={loading || !pin || !reason.trim()}
                            >
                                {loading ? (
                                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                ) : null}
                                {otpRequired ? 'Verify & Send OTP' : 'Unlock'}
                            </Button>
                        </div>
                    </div>
                )}

                {/* Step 2: OTP Verification */}
                {step === 'otp' && (
                    <div className="space-y-4 pt-4">
                        <div className="text-center mb-4">
                            <div className="w-16 h-16 mx-auto bg-green-100 rounded-full flex items-center justify-center mb-3">
                                <Send className="w-8 h-8 text-green-600" />
                            </div>
                            <p className="text-sm text-gray-600">
                                OTP has been sent to authorized admins.
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                                Valid for 5 minutes
                            </p>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="otp">Enter OTP</Label>
                            <Input
                                id="otp"
                                type="text"
                                placeholder="Enter 6-digit OTP"
                                value={otp}
                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                maxLength={6}
                                className="text-center text-2xl tracking-widest"
                                autoFocus
                            />
                        </div>

                        <div className="flex justify-center">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleResendOTP}
                                disabled={resendCountdown > 0 || loading}
                                className="text-purple-600"
                            >
                                <RefreshCw className="w-4 h-4 mr-1" />
                                {resendCountdown > 0
                                    ? `Resend in ${resendCountdown}s`
                                    : 'Resend OTP'}
                            </Button>
                        </div>

                        <div className="flex gap-3 pt-4">
                            <Button
                                variant="outline"
                                onClick={() => setStep('pin')}
                                className="flex-1"
                                disabled={loading}
                            >
                                Back
                            </Button>
                            <Button
                                onClick={handleOtpSubmit}
                                className="flex-1 bg-purple-600 hover:bg-purple-700"
                                disabled={loading || otp.length !== 6}
                            >
                                {loading ? (
                                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                ) : null}
                                Verify OTP
                            </Button>
                        </div>
                    </div>
                )}

                {/* Step 3: Success */}
                {step === 'success' && (
                    <div className="space-y-4 pt-4">
                        <div className="text-center">
                            <div className="w-20 h-20 mx-auto bg-green-100 rounded-full flex items-center justify-center mb-4">
                                <CheckCircle className="w-12 h-12 text-green-600" />
                            </div>
                            <h3 className="text-lg font-semibold text-green-700">
                                Discount Unlocked!
                            </h3>
                            <p className="text-sm text-gray-600 mt-2">
                                You can now apply {discountTypeLabel.toLowerCase()} discount
                            </p>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};

export default DiscountUnlockDialog;
