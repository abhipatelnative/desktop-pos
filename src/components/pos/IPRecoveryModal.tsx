/**
 * IP Recovery Modal
 *
 * A blocking modal that appears when an IP mismatch is detected during POS usage.
 * Uses Socket.io to listen for ip_mismatch_lockdown and ip_mismatch_resolved events.
 * Only users with can_update_ip permission can trigger the OTP request.
 */

import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, ShieldAlert, Mail, CheckCircle2, LogOut } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequestPublic } from '@/services/api';
import { io, Socket } from 'socket.io-client';

interface IPRecoveryModalProps {
    restaurantId: string;
    canUpdateIp: boolean;
    detectedIp?: string;
    expectedIp?: string;
    onLogout?: () => void;
}

export const IPRecoveryModal: React.FC<IPRecoveryModalProps> = ({
    restaurantId,
    canUpdateIp,
    detectedIp: initialDetectedIp,
    expectedIp: initialExpectedIp,
    onLogout,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [detectedIp, setDetectedIp] = useState(initialDetectedIp || '');
    const [expectedIp, setExpectedIp] = useState(initialExpectedIp || '');
    const [otp, setOtp] = useState('');
    const [otpSent, setOtpSent] = useState(false);
    const [loading, setLoading] = useState(false);
    const [verifying, setVerifying] = useState(false);
    const { toast } = useToast();

    // Auto-open modal if initial IPs are provided (e.g., from sync code page)
    useEffect(() => {
        if (initialDetectedIp && initialExpectedIp) {
            setDetectedIp(initialDetectedIp);
            setExpectedIp(initialExpectedIp);
            setIsOpen(true);
        }
    }, [initialDetectedIp, initialExpectedIp]);

    useEffect(() => {
        // Connect to Socket.io
        const socket: Socket = io(import.meta.env.VITE_BACKEND_URL?.replace('/api', '') || 'https://backend.meadowdejalsa.in', {
            transports: ['polling', 'websocket'],
        });

        // Join restaurant room
        socket.emit('join-restaurant', restaurantId);

        // Listen for IP mismatch lockdown
        socket.on('ip_mismatch_lockdown', (data: { detectedIp: string; expectedIp: string }) => {
            console.log('🚨 IP Mismatch Lockdown received:', data);
            setDetectedIp(data.detectedIp);
            setExpectedIp(data.expectedIp);
            setIsOpen(true);
        });

        // Listen for IP mismatch resolved
        socket.on('ip_mismatch_resolved', (data: { newIp: string }) => {
            console.log('✅ IP Mismatch Resolved:', data);
            setIsOpen(false);
            setOtpSent(false);
            setOtp('');
            toast({
                title: 'Network Verified',
                description: 'Access has been restored.',
            });
        });

        return () => {
            socket.disconnect();
        };
    }, [restaurantId, toast]);

    // Handle initial props (for when component mounts with mismatch already detected)
    useEffect(() => {
        if (initialDetectedIp && initialExpectedIp) {
            setDetectedIp(initialDetectedIp);
            setExpectedIp(initialExpectedIp);
            setIsOpen(true);
        }
    }, [initialDetectedIp, initialExpectedIp]);

    const handleRequestOTP = async () => {
        setLoading(true);
        try {
            const response = await apiRequestPublic('/pos/request-ip-change-otp', {
                method: 'POST',
                body: JSON.stringify({
                    restaurant_id: restaurantId,
                    current_ip: detectedIp,
                }),
            });

            if (response.success) {
                setOtpSent(true);
                toast({
                    title: 'OTP Sent',
                    description: 'Check your admin email for the verification code.',
                });
            } else {
                throw new Error(response.error || 'Failed to send OTP');
            }
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message || 'Failed to request OTP',
                variant: 'destructive',
            });
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOTP = async () => {
        if (!otp.trim()) {
            toast({
                title: 'Error',
                description: 'Please enter the OTP',
                variant: 'destructive',
            });
            return;
        }

        setVerifying(true);
        try {
            const response = await apiRequestPublic('/pos/verify-ip-change-otp', {
                method: 'POST',
                body: JSON.stringify({
                    restaurant_id: restaurantId,
                    otp: otp.trim(),
                    new_ip: detectedIp,
                }),
            });

            if (response.success) {
                // Close modal immediately on success
                setIsOpen(false);
                setOtp('');
                setOtpSent(false);
                toast({
                    title: 'Success',
                    description: 'Network verified. Access restored!',
                });
                // Reload the page to refresh data with new IP
                window.location.reload();
            } else {
                throw new Error(response.error || 'Invalid OTP');
            }
        } catch (error: any) {
            toast({
                title: 'Verification Failed',
                description: error.message || 'Invalid or expired OTP',
                variant: 'destructive',
            });
        } finally {
            setVerifying(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={() => { /* Prevent closing */ }}>
            <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
                <DialogHeader>
                    <div className="flex items-center gap-2 text-amber-600">
                        <ShieldAlert className="h-6 w-6" />
                        <DialogTitle>Network Change Detected</DialogTitle>
                    </div>
                    <DialogDescription>
                        Your network connection has changed. Verification is required to continue.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    {/* IP Info */}
                    <div className="bg-slate-50 p-3 rounded-lg text-sm space-y-1">
                        <div className="flex justify-between">
                            <span className="text-slate-500">Expected IP:</span>
                            <span className="font-mono">{expectedIp}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Current IP:</span>
                            <span className="font-mono text-amber-600">{detectedIp}</span>
                        </div>
                    </div>

                    {/* OTP Request/Verify Form - visible to all users */}
                    {!otpSent ? (
                        <div className="space-y-3">
                            <p className="text-sm text-slate-600">
                                Click below to send a verification code to the admin email.
                            </p>
                            <Button
                                onClick={handleRequestOTP}
                                disabled={loading}
                                className="w-full"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Sending...
                                    </>
                                ) : (
                                    <>
                                        <Mail className="mr-2 h-4 w-4" />
                                        Request Verification Code
                                    </>
                                )}
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="flex items-center gap-2 text-green-600 text-sm">
                                <CheckCircle2 className="h-4 w-4" />
                                OTP sent to admin email
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="otp">Enter Verification Code</Label>
                                <Input
                                    id="otp"
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value)}
                                    placeholder="Enter 6-digit code"
                                    maxLength={6}
                                    className="text-center text-lg tracking-widest"
                                />
                            </div>
                            <Button
                                onClick={handleVerifyOTP}
                                disabled={verifying || !otp.trim()}
                                className="w-full bg-green-600 hover:bg-green-700"
                            >
                                {verifying ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Verifying...
                                    </>
                                ) : (
                                    'Verify & Update Network'
                                )}
                            </Button>
                            <Button
                                variant="ghost"
                                onClick={() => setOtpSent(false)}
                                className="w-full text-sm"
                            >
                                Request new code
                            </Button>
                        </div>
                    )}

                    {/* Logout Button */}
                    {onLogout && (
                        <div className="pt-4 border-t mt-4">
                            <Button
                                variant="outline"
                                onClick={onLogout}
                                className="w-full text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                            >
                                <LogOut className="mr-2 h-4 w-4" />
                                Logout
                            </Button>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default IPRecoveryModal;
