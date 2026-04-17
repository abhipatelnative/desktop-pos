import React, { useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Loader2, AlertTriangle } from "lucide-react";
import { apiRequest } from "@/services/api";

interface PasswordVerifyModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: (userId: string) => void;
    title?: string;
    description?: string;
}

export function PasswordVerifyModal({
    isOpen,
    onClose,
    onSuccess,
    title = "Manager Authorization Required",
    description = "Please enter manager password to proceed with this action."
}: PasswordVerifyModalProps) {
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleVerify = async () => {
        if (!password.trim()) {
            setError("Please enter password");
            return;
        }

        setLoading(true);
        setError(null);

        try {
            // Get current restaurant from localStorage
            const restaurantData = localStorage.getItem("pos_current_restaurant");
            if (!restaurantData) {
                setError("Restaurant not found");
                setLoading(false);
                return;
            }
            const restaurant = JSON.parse(restaurantData);

            // Call backend API for manager PIN verification using apiRequest
            const response = await apiRequest<{
                success: boolean;
                data?: { user_id: string };
                error?: string;
            }>(
                `/pos/restaurants/${restaurant.id}/verify-manager-pin`,
                {
                    method: 'POST',
                    body: JSON.stringify({ pin_code: password })
                }
            );

            if (response.success && response.data) {
                setPassword("");
                onSuccess(response.data.user_id);
            } else {
                setError(response.error || "Invalid manager password/PIN");
            }
        } catch (err: any) {
            console.error("Password verification error:", err);
            setError("Verification failed. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        setPassword("");
        setError(null);
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Lock className="w-5 h-5 text-red-500" />
                        {title}
                    </DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="password">Manager PIN / Password</Label>
                        <Input
                            id="password"
                            type="password"
                            placeholder="Enter manager PIN"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleVerify()}
                            autoFocus
                        />
                    </div>

                    {error && (
                        <div className="flex items-center gap-2 text-red-500 text-sm bg-red-50 p-3 rounded-lg">
                            <AlertTriangle className="w-4 h-4" />
                            {error}
                        </div>
                    )}
                </div>

                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={handleClose} disabled={loading}>
                        Cancel
                    </Button>
                    <Button
                        onClick={handleVerify}
                        disabled={loading || !password.trim()}
                        className="bg-red-500 hover:bg-red-600"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Verifying...
                            </>
                        ) : (
                            "Verify & Proceed"
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export default PasswordVerifyModal;
