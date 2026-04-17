/**
 * Tax Management Page
 * 
 * Allows viewing and managing tax reduction operations.
 * WARNING: This module involves tax manipulation which may be illegal.
 * Use at your own risk after consulting legal counsel.
 */

import React, { useState, useEffect } from "react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, DollarSign, TrendingDown, Calendar, Building2, RefreshCw, Loader2, Trash2 } from "lucide-react";
import { apiRequest } from "@/services/api";

interface TaxSummary {
    month: number;
    year: number;
    total_gst: number;
    cash_total_gst: number;
    total_orders: number;
    cash_orders: number;
    total_subtotal: number;
    cash_total_subtotal: number;
    by_restaurant: Array<{
        restaurant_id: string;
        total_gst: number;
        cash_total_gst: number;
        total_orders: number;
        cash_orders_count: number;
        total_subtotal: number;
    }>;
}

interface TaxSession {
    id: string;
    session_number: string;
    month: number;
    year: number;
    start_date?: string;
    end_date?: string;
    target_reduction_amount: number;
    actual_reduction_amount: number;
    original_total_gst: number;
    modified_total_gst: number;
    total_orders_modified: number;
    strategy: string;
    status: string;
    created_at: string;
    users?: {
        first_name: string;
        last_name: string;
    };
}

const TaxManagement = () => {
    return (
        <POSPermissionGuard module="pos_tax_management">
            <TaxManagementContent />
        </POSPermissionGuard>
    );
};

const TaxManagementContent = () => {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [executing, setExecuting] = useState(false);
    const [jobStatus, setJobStatus] = useState<{
        status: string;
        progress: number;
        totalOrders?: number;
        processedOrders?: number;
        result?: any;
        error?: string;
    } | null>(null);
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
    const [pollingInterval, setPollingInterval] = useState<NodeJS.Timeout | null>(null);

    // Form state
    const [useDateRange, setUseDateRange] = useState(false); // Toggle between month/year and date range
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [startDate, setStartDate] = useState<string>(() => {
        const date = new Date();
        date.setDate(1); // First day of current month
        return date.toISOString().split('T')[0];
    });
    const [endDate, setEndDate] = useState<string>(() => {
        const date = new Date();
        return date.toISOString().split('T')[0];
    });
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [targetReduction, setTargetReduction] = useState<number>(0);
    const [strategy, setStrategy] = useState<string>("COMBINED");

    // Custom strategy percentages
    const [qtyReductionPct, setQtyReductionPct] = useState<number>(25);
    const [itemRemovalPct, setItemRemovalPct] = useState<number>(35);
    const [discountPct, setDiscountPct] = useState<number>(40);

    // Data state
    const [summary, setSummary] = useState<TaxSummary | null>(null);
    const [sessions, setSessions] = useState<TaxSession[]>([]);
    const [sessionActualReductions, setSessionActualReductions] = useState<{ [key: string]: number }>({});

    // Load restaurant ID from localStorage
    useEffect(() => {
        // Try POS restaurant first
        const posRestaurant = localStorage.getItem("pos_current_restaurant");
        if (posRestaurant) {
            try {
                const parsed = JSON.parse(posRestaurant);
                setRestaurantId(parsed.id);
                console.log("Loaded restaurant ID:", parsed.id);
            } catch (e) {
                console.error("Failed to parse pos_current_restaurant:", e);
            }
        } else {
            // Fallback to selectedRestaurantId
            const storedRestaurantId = localStorage.getItem("selectedRestaurantId");
            if (storedRestaurantId) {
                setRestaurantId(storedRestaurantId);
                console.log("Loaded restaurant ID from fallback:", storedRestaurantId);
            }
        }
    }, []);

    // Fetch summary when month/year/date range/restaurant changes
    useEffect(() => {
        if (restaurantId) {
            fetchSummary();
            fetchSessions();

            // Check for active session in localStorage (restaurant-specific)
            const activeSessionId = localStorage.getItem(`active_tax_reduction_session_${restaurantId}`);
            if (activeSessionId) {
                console.log(`🔍 Resuming active tax reduction session for restaurant ${restaurantId}:`, activeSessionId);
                setCurrentSessionId(activeSessionId);
                setExecuting(true);

                // ✅ IMMEDIATELY CHECK ACTUAL STATUS FROM BACKEND
                // Don't assume it's IN_PROGRESS - it might be completed already
                checkSessionStatus(activeSessionId);
            } else {
                // Clear status if switching restaurants and no session is active for this restaurant
                console.log(`ℹ️ No active session found for restaurant ${restaurantId}`);
                setCurrentSessionId(null);
                setJobStatus(null);
                setExecuting(false);
            }
        }
    }, [selectedMonth, selectedYear, startDate, endDate, useDateRange, restaurantId]);

    // Poll for job status when job is in progress or pending
    useEffect(() => {
        if (!currentSessionId) return;

        // ✅ ALWAYS POLL IF WE HAVE A SESSION ID
        // This ensures we check the database status even if jobStatus is null
        // Stop polling only if we reach a terminal state
        if (jobStatus && (jobStatus.status === 'COMPLETED' || jobStatus.status === 'FAILED' || jobStatus.status === 'ROLLED_BACK')) {
            console.log(`⏹️ Stopping polling - terminal state reached: ${jobStatus.status}`);
            return;
        }

        let isMounted = true;
        let timeoutId: NodeJS.Timeout;

        const pollStatus = async () => {
            if (!isMounted) return;

            try {
                console.log("📡 Polling status for session:", currentSessionId);
                const statusResponse: any = await apiRequest(`/tax-reduction/status/${currentSessionId}`);

                if (!isMounted) return;

                console.log("📊 Full status response:", JSON.stringify(statusResponse, null, 2));

                if (statusResponse.success && statusResponse.data) {
                    const data = statusResponse.data;
                    const newStatus = data.status;

                    console.log(`✅ Status: ${newStatus}, Progress: ${data.progress}%, Processed: ${data.processedOrders || 'N/A'}/${data.totalOrders || 'N/A'}`);

                    // ✅ VERIFY SESSION BELONGS TO CURRENT RESTAURANT
                    if (data.session && data.session.restaurant_ids) {
                        const sessionRestaurants = data.session.restaurant_ids;
                        if (!sessionRestaurants.includes(restaurantId)) {
                            console.warn(`⚠️ Session ${currentSessionId} does not belong to restaurant ${restaurantId}. Clearing session.`);
                            setCurrentSessionId(null);
                            setJobStatus(null);
                            setExecuting(false);
                            localStorage.removeItem(`active_tax_reduction_session_${restaurantId}`);
                            return;
                        }
                    }

                    // ✅ UPDATE JOB STATUS WITH ALL AVAILABLE DATA
                    const updatedStatus = {
                        status: newStatus,
                        progress: data.progress !== undefined ? data.progress : 0,
                        totalOrders: data.totalOrders,
                        processedOrders: data.processedOrders !== undefined ? data.processedOrders : 0,
                        result: data.result,
                        error: data.error
                    };

                    console.log("📝 Setting job status:", updatedStatus);
                    setJobStatus(updatedStatus);

                    // ✅ CHECK IF JOB IS COMPLETE (TERMINAL STATE)
                    if (newStatus === 'COMPLETED' || newStatus === 'FAILED' || newStatus === 'ROLLED_BACK') {
                        console.log(`🎉 Job reached terminal state: ${newStatus}!`);
                        console.log(`⏹️ Stopping polling`);

                        if (newStatus === 'COMPLETED') {
                            toast({
                                title: "Success!",
                                description: `Tax reduction completed. Saved ₹${data.result?.totalReduction?.toFixed(2) || 0} by modifying ${data.result?.ordersModified || 0} orders.`,
                            });
                        } else if (newStatus === 'FAILED') {
                            toast({
                                title: "Error",
                                description: data.error || "Tax reduction failed",
                                variant: "destructive"
                            });
                        }

                        // Refresh data
                        fetchSummary();
                        fetchSessions();
                        setTargetReduction(0);
                        setExecuting(false);
                        setCurrentSessionId(null);
                        localStorage.removeItem(`active_tax_reduction_session_${restaurantId}`);

                        // Clear status after 5 seconds
                        setTimeout(() => {
                            if (isMounted) {
                                console.log(`🧹 Clearing job status from UI`);
                                setJobStatus(null);
                            }
                        }, 5000);

                        // ✅ DO NOT CONTINUE POLLING - Job is done!
                        return;
                    } else {
                        // Continue polling as long as it's PENDING or IN_PROGRESS
                        console.log(`⏳ Job still ${newStatus}, continuing to poll...`);
                        timeoutId = setTimeout(pollStatus, 2000);
                    }
                }
            } catch (error: any) {
                console.error("❌ Error polling status:", error);
                // Try again in 5 seconds on error
                if (isMounted) {
                    timeoutId = setTimeout(pollStatus, 5000);
                }
            }
        };

        // Start polling loop
        timeoutId = setTimeout(pollStatus, 1000);

        return () => {
            isMounted = false;
            if (timeoutId) clearTimeout(timeoutId);
        };
    }, [currentSessionId, jobStatus?.status]); // Re-run if session or status CATEGORY changes

    const fetchSummary = async () => {
        if (!restaurantId) {
            console.log("No restaurant ID available");
            return;
        }

        setLoading(true);
        try {
            let url = `/tax-reduction/monthly-summary?restaurant_ids=${restaurantId}`;
            if (useDateRange) {
                url += `&start_date=${startDate}&end_date=${endDate}`;
                console.log("Fetching summary for date range:", { startDate, endDate, restaurantId });
            } else {
                url += `&month=${selectedMonth}&year=${selectedYear}`;
                console.log("Fetching summary for:", { month: selectedMonth, year: selectedYear, restaurantId });
            }

            const response: any = await apiRequest(url);

            console.log("Summary response:", response);

            if (response.success) {
                setSummary(response.data);

                // ✅ REFRESH ACTUAL REDUCTIONS FOR SESSIONS MATCHING CURRENT FILTER
                // This ensures that when user changes month/year filter, the actual reduction
                // is recalculated for matching sessions
                setTimeout(() => {
                    refreshMatchingSessionReductions();
                }, 500); // Small delay to ensure sessions are loaded
            } else {
                console.error("Summary fetch failed:", response.error);
                toast({
                    title: "Error",
                    description: response.error || "Failed to fetch tax summary",
                    variant: "destructive"
                });
            }
        } catch (error: any) {
            console.error("Summary fetch error:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to fetch tax summary",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    };

    const fetchSessions = async () => {
        if (!restaurantId) return;

        try {
            const response: any = await apiRequest(
                `/tax-reduction/sessions?restaurant_id=${restaurantId}&limit=10`
            );

            console.log("Sessions response:", response);

            if (response.success) {
                setSessions(response.data);

                // ✅ Fetch actual reduction for each COMPLETED session
                // For other sessions, use database value as fallback
                const reductions: { [key: string]: number } = {};
                for (const session of response.data) {
                    if (session.status === "COMPLETED") {
                        // Try to get from localStorage/API calculation
                        const actualReduction = await fetchSessionActualReduction(session);
                        reductions[session.id] = actualReduction;
                    } else if (session.actual_reduction_amount !== null && session.actual_reduction_amount !== undefined) {
                        // ✅ For non-completed sessions, use database value if available
                        reductions[session.id] = session.actual_reduction_amount;
                    }
                }
                setSessionActualReductions(reductions);
            }
        } catch (error: any) {
            console.error("Failed to fetch sessions:", error);
        }
    };

    // ✅ CHECK SESSION STATUS FROM BACKEND
    // This is called when resuming a session from localStorage
    const checkSessionStatus = async (sessionId: string) => {
        try {
            console.log(`📡 Checking status for resumed session: ${sessionId}`);
            const statusResponse: any = await apiRequest(`/tax-reduction/status/${sessionId}`);

            if (statusResponse.success && statusResponse.data) {
                const data = statusResponse.data;
                const status = data.status;

                // ✅ VERIFY SESSION BELONGS TO CURRENT RESTAURANT
                if (data.session && data.session.restaurant_ids) {
                    const sessionRestaurants = data.session.restaurant_ids;
                    if (!sessionRestaurants.includes(restaurantId)) {
                        console.warn(`⚠️ Session ${sessionId} does not belong to restaurant ${restaurantId}. Clearing session.`);
                        setCurrentSessionId(null);
                        setJobStatus(null);
                        setExecuting(false);
                        localStorage.removeItem(`active_tax_reduction_session_${restaurantId}`);
                        return;
                    }
                }

                console.log(`✅ Session status: ${status}, Progress: ${data.progress || 0}%`);

                // Set the actual status from backend
                setJobStatus({
                    status: status,
                    progress: data.progress || 0,
                    totalOrders: data.totalOrders,
                    processedOrders: data.processedOrders,
                    result: data.result,
                    error: data.error
                });

                // If already completed or failed, clean up immediately
                if (status === 'COMPLETED' || status === 'FAILED') {
                    console.log(`ℹ️ Session ${sessionId} is already ${status}. Cleaning up.`);

                    if (status === 'COMPLETED') {
                        toast({
                            title: "Session Completed",
                            description: `Tax reduction was completed. Saved ₹${data.result?.totalReduction?.toFixed(2) || 0} by modifying ${data.result?.ordersModified || 0} orders.`,
                        });
                    }

                    // Refresh data
                    fetchSummary();
                    fetchSessions();
                    setTargetReduction(0);
                    setExecuting(false);
                    setCurrentSessionId(null);
                    localStorage.removeItem(`active_tax_reduction_session_${restaurantId}`);

                    // Clear status after 5 seconds
                    setTimeout(() => {
                        setJobStatus(null);
                    }, 5000);
                }
                // If still in progress, polling will continue via the useEffect
            }
        } catch (error: any) {
            console.error(`❌ Error checking session status:`, error);
            // If error, assume it's in progress and let polling handle it
            setJobStatus({ status: 'IN_PROGRESS', progress: 0 });
        }
    };

    // ✅ REFRESH ACTUAL REDUCTION FOR SESSIONS MATCHING CURRENT FILTER
    const refreshMatchingSessionReductions = async () => {
        if (!restaurantId || sessions.length === 0) return;

        console.log(`🔄 Refreshing actual reductions for sessions matching current filter...`);

        const reductions: { [key: string]: number } = { ...sessionActualReductions };
        let updatedCount = 0;

        for (const session of sessions) {
            if (session.status !== "COMPLETED") continue;

            // Check if session matches current filter
            let isMatch = false;

            if (useDateRange) {
                // Match by date range
                if (session.start_date === startDate && session.end_date === endDate) {
                    isMatch = true;
                }
            } else {
                // Match by month and year
                if (session.month === selectedMonth && session.year === selectedYear) {
                    isMatch = true;
                }
            }

            if (isMatch) {
                console.log(`✅ Found matching session: ${session.session_number} (${useDateRange ? `${startDate} to ${endDate}` : `${getMonthName(selectedMonth)} ${selectedYear}`})`);

                // Force recalculation by clearing cached value
                const actualReductionKey = session.start_date && session.end_date
                    ? `actual_reduction_${restaurantId}_${session.start_date}_${session.end_date}_${session.id}`
                    : `actual_reduction_${restaurantId}_${session.month}_${session.year}_${session.id}`;

                localStorage.removeItem(actualReductionKey);
                console.log(`🗑️ Cleared cached reduction for ${actualReductionKey}`);

                // Recalculate
                const actualReduction = await fetchSessionActualReduction(session);
                reductions[session.id] = actualReduction;
                updatedCount++;
            }
        }

        if (updatedCount > 0) {
            setSessionActualReductions(reductions);
            console.log(`✅ Updated ${updatedCount} session(s) matching current filter`);
        } else {
            console.log(`ℹ️ No sessions found matching current filter`);
        }
    };

    const fetchSessionActualReduction = async (session: TaxSession): Promise<number> => {
        try {
            // ✅ BUILD STORAGE KEY for calculated actual reduction
            const actualReductionKey = session.start_date && session.end_date
                ? `actual_reduction_${restaurantId}_${session.start_date}_${session.end_date}_${session.id}`
                : `actual_reduction_${restaurantId}_${session.month}_${session.year}_${session.id}`;

            // ✅ CHECK IF ACTUAL REDUCTION IS ALREADY CALCULATED AND STORED IN LOCALSTORAGE
            const storedReduction = localStorage.getItem(actualReductionKey);
            if (storedReduction) {
                try {
                    const parsedReduction = JSON.parse(storedReduction);
                    console.log(`💾 Retrieved cached actual reduction: ₹${parsedReduction.actual_reduction.toFixed(2)} for session ${session.session_number}`);
                    return parsedReduction.actual_reduction;
                } catch (parseError) {
                    console.warn(`⚠️ Failed to parse stored reduction data for ${actualReductionKey}`);
                }
            }

            // ✅ IF NOT IN LOCALSTORAGE, RETURN DATABASE VALUE DIRECTLY
            // Don't try to calculate by fetching API if localStorage is empty
            if (session.actual_reduction_amount !== null && session.actual_reduction_amount !== undefined) {
                console.log(`� Using database actual reduction (localStorage empty): ₹${session.actual_reduction_amount.toFixed(2)} for session ${session.session_number}`);
                return session.actual_reduction_amount;
            }

            // ✅ FALLBACK: If both localStorage and database are empty, return 0
            console.warn(`⚠️ No actual reduction found in localStorage or database for session ${session.session_number}, returning 0`);
            return 0;
        } catch (error: any) {
            console.error(`❌ Error fetching actual reduction for session ${session.session_number}:`, error);
            return session.actual_reduction_amount; // Fallback to stored value
        }
    };

    const handleExecuteReduction = async () => {
        if (!restaurantId || !targetReduction || targetReduction <= 0) {
            toast({
                title: "Validation Error",
                description: "Please enter a valid target reduction amount",
                variant: "destructive"
            });
            return;
        }

        if (!summary || targetReduction > summary.cash_total_gst) {
            toast({
                title: "Validation Error",
                description: "Target reduction cannot exceed cash order GST",
                variant: "destructive"
            });
            return;
        }

        // Confirmation dialog
        const confirmed = window.confirm(
            `⚠️ WARNING: You are about to modify ${summary.cash_orders} cash orders to reduce GST by ₹${targetReduction.toFixed(2)}.\n\n` +
            `This action may be ILLEGAL and could result in serious legal consequences.\n\n` +
            `Are you absolutely sure you want to proceed?`
        );

        if (!confirmed) return;

        setExecuting(true);
        setJobStatus({ status: 'IN_PROGRESS', progress: 0 });
        try {
            // ✅ STORE ORIGINAL GST IN LOCAL STORAGE BEFORE EXECUTING
            const storageKey = useDateRange
                ? `original_gst_${restaurantId}_${startDate}_${endDate}`
                : `original_gst_${restaurantId}_${selectedMonth}_${selectedYear}`;

            const originalGSTData = {
                total_gst: summary.total_gst,
                timestamp: new Date().toISOString(),
                month: useDateRange ? null : selectedMonth,
                year: useDateRange ? null : selectedYear,
                start_date: useDateRange ? startDate : null,
                end_date: useDateRange ? endDate : null,
                restaurant_id: restaurantId
            };

            localStorage.setItem(storageKey, JSON.stringify(originalGSTData));
            console.log(`💾 Stored original GST: ₹${summary.total_gst.toFixed(2)} for ${storageKey}`);

            // Step 1: Create session
            // ✅ ALWAYS USE CUSTOM STRATEGY - even for "Auto" mode
            const sessionData: any = {
                restaurant_ids: [restaurantId],
                target_reduction_amount: targetReduction,
                strategy: "CUSTOM", // Always send CUSTOM strategy
            };

            if (useDateRange) {
                sessionData.start_date = startDate;
                sessionData.end_date = endDate;
                sessionData.notes = `Tax reduction for ${startDate} to ${endDate}`;
            } else {
                sessionData.month = selectedMonth;
                sessionData.year = selectedYear;
                sessionData.notes = `Tax reduction for ${getMonthName(selectedMonth)} ${selectedYear}`;
            }

            // ✅ Add custom split percentages
            // If user selected "COMBINED" (Auto), use 50% item removal + 50% qty reduction
            // If user selected "CUSTOM", use their custom percentages
            if (strategy === "COMBINED") {
                sessionData.custom_split = {
                    qty_reduction_pct: 50,
                    item_removal_pct: 50,
                    discount_pct: 0
                };
            } else if (strategy === "CUSTOM") {
                sessionData.custom_split = {
                    qty_reduction_pct: qtyReductionPct,
                    item_removal_pct: itemRemovalPct,
                    discount_pct: discountPct
                };
            }

            const createResponse: any = await apiRequest("/tax-reduction/create-session", {
                method: "POST",
                body: JSON.stringify(sessionData)
            });

            if (!createResponse.success) {
                throw new Error(createResponse.error || "Failed to create session");
            }

            const sessionId = createResponse.data.id;

            // Step 2: Execute reduction (starts background job)
            const executeResponse: any = await apiRequest("/tax-reduction/execute", {
                method: "POST",
                body: JSON.stringify({ session_id: sessionId })
            });

            if (!executeResponse.success) {
                throw new Error(executeResponse.error || "Failed to start tax reduction");
            }

            // Set current session, start polling and save to storage (restaurant-specific)
            setCurrentSessionId(sessionId);
            localStorage.setItem(`active_tax_reduction_session_${restaurantId}`, sessionId);
            setJobStatus({
                status: 'IN_PROGRESS',
                progress: 0
            });

            toast({
                title: "Started",
                description: "Tax reduction started in background. You can navigate to other pages.",
            });
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to start tax reduction",
                variant: "destructive"
            });
            setExecuting(false);
            setJobStatus(null);
            setCurrentSessionId(null);
        }
    };


    const handleRollback = async (sessionId: string) => {
        const confirmed = window.confirm(
            "Are you sure you want to rollback this session? This will restore all orders to their original state."
        );

        if (!confirmed) return;

        try {
            const response: any = await apiRequest(`/tax-reduction/rollback/${sessionId}`, {
                method: "POST"
            });

            if (response.success) {
                toast({
                    title: "Success",
                    description: `Rolled back ${response.data.orders_restored} orders successfully`
                });
                fetchSessions();
                fetchSummary();
            } else {
                throw new Error(response.error);
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to rollback session",
                variant: "destructive"
            });
        }
    };

    const handleDeleteSession = async (sessionId: string) => {
        const confirmed = window.confirm(
            "Are you sure you want to delete this session history? This will permanently remove the record and its modifications from the database. This action cannot be undone."
        );

        if (!confirmed) return;

        try {
            const response: any = await apiRequest(`/tax-reduction/sessions/${sessionId}`, {
                method: "DELETE"
            });

            if (response.success) {
                toast({
                    title: "Success",
                    description: response.message || "Session history deleted successfully"
                });
                fetchSessions();
            } else {
                throw new Error(response.error);
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to delete session history",
                variant: "destructive"
            });
        }
    };

    const getMonthName = (month: number) => {
        const months = ["January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December"];
        return months[month - 1];
    };

    const getStatusBadge = (status: string) => {
        const variants: any = {
            PENDING: "secondary",
            IN_PROGRESS: "default",
            COMPLETED: "default",
            FAILED: "destructive",
            ROLLED_BACK: "outline"
        };
        return <Badge variant={variants[status] || "secondary"}>{status}</Badge>;
    };

    return (
        <>
            <div className="p-6 space-y-6">
                {/* Warning Banner */}
                <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                        <strong>LEGAL WARNING:</strong> This module involves tax manipulation which may be ILLEGAL in your jurisdiction.
                        Consult legal counsel before use. Use at your own risk.
                    </AlertDescription>
                </Alert>

                {/* Header */}
                <div>
                    <h1 className="text-3xl font-bold">Tax Management</h1>
                    <p className="text-muted-foreground">View and manage GST reduction operations</p>
                </div>

                {/* Month/Year or Date Range Selection */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Calendar className="h-5 w-5" />
                            Select Period
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center gap-3">
                            <Switch
                                id="useDateRange"
                                checked={useDateRange}
                                onCheckedChange={setUseDateRange}
                            />
                            <Label htmlFor="useDateRange" className="cursor-pointer">
                                Use Date Range (for smaller batches)
                            </Label>
                        </div>

                        {useDateRange ? (
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <Label>Start Date</Label>
                                    <Input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <Label>End Date</Label>
                                    <Input
                                        type="date"
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        min={startDate}
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <Label>Month</Label>
                                    <Select
                                        value={selectedMonth.toString()}
                                        onValueChange={(value) => setSelectedMonth(parseInt(value))}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
                                                <SelectItem key={month} value={month.toString()}>
                                                    {getMonthName(month)}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div>
                                    <Label>Year</Label>
                                    <Select
                                        value={selectedYear.toString()}
                                        onValueChange={(value) => setSelectedYear(parseInt(value))}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map((year) => (
                                                <SelectItem key={year} value={year.toString()}>
                                                    {year}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        )}
                        <Button onClick={fetchSummary} disabled={loading} className="w-full">
                            {loading ? "Loading..." : "Fetch Summary"}
                        </Button>
                    </CardContent>
                </Card>

                {/* GST Summary */}
                {summary && (
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-medium text-muted-foreground">
                                    Total GST (All Orders)
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-2">
                                    <DollarSign className="h-5 w-5 text-purple-600" />
                                    <span className="text-2xl font-bold">₹{summary.total_gst.toFixed(2)}</span>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Total from {summary.total_orders} settled orders
                                </p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-medium text-muted-foreground">
                                    Total GST (Cash Orders)
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-2">
                                    <DollarSign className="h-5 w-5 text-green-600" />
                                    <span className="text-2xl font-bold">₹{summary.cash_total_gst.toFixed(2)}</span>
                                </div>
                                <div className="mt-1 flex flex-col gap-0.5">
                                    <p className="text-xs text-muted-foreground">
                                        From {summary.cash_orders} cash orders
                                    </p>
                                    <p className="text-xs font-semibold text-green-600">
                                        Out of ₹{summary.total_gst.toFixed(2)} total GST
                                    </p>
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-medium text-muted-foreground">
                                    Total Subtotal
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-2">
                                    <Building2 className="h-5 w-5 text-blue-600" />
                                    <span className="text-2xl font-bold">₹{summary.total_subtotal.toFixed(2)}</span>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Before tax and discounts
                                </p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-medium text-muted-foreground">
                                    Cash Orders
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-2">
                                    <TrendingDown className="h-5 w-5 text-orange-600" />
                                    <span className="text-2xl font-bold">{summary.cash_orders}</span>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Eligible for modification
                                </p>
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* Progress Bar - Show when job is running or starting */}
                {(executing || (jobStatus && (jobStatus.status === 'IN_PROGRESS' || jobStatus.status === 'PENDING'))) && (
                    <Card className="border-blue-500">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                                {jobStatus?.processedOrders !== undefined && jobStatus?.processedOrders > 0
                                    ? "Tax Reduction in Progress"
                                    : "Starting Tax Reduction..."}
                            </CardTitle>
                            <CardDescription>
                                Processing orders in background. You can navigate to other pages.
                                {currentSessionId && (
                                    <span className="block text-xs mt-1 opacity-70">
                                        Session: {currentSessionId.substring(0, 8)}...
                                    </span>
                                )}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <div className="flex justify-between text-sm">
                                    <span>Progress</span>
                                    <span className="font-semibold">{jobStatus?.progress || 0}%</span>
                                </div>
                                <Progress value={jobStatus?.progress || 0} className="h-2" />
                                {jobStatus?.totalOrders && jobStatus?.processedOrders !== undefined && (
                                    <p className="text-xs text-muted-foreground text-center">
                                        Processed {jobStatus.processedOrders} of {jobStatus.totalOrders} orders
                                    </p>
                                )}
                                {(!jobStatus?.totalOrders || jobStatus?.processedOrders === undefined) && (
                                    <p className="text-xs text-muted-foreground text-center">
                                        Initializing...
                                    </p>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Tax Reduction Form */}
                {summary && summary.cash_orders > 0 && !executing && !(jobStatus && (jobStatus.status === 'IN_PROGRESS' || jobStatus.status === 'PENDING')) && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Execute Tax Reduction</CardTitle>
                            <CardDescription>
                                Modify cash orders to reduce reported GST amount
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div>
                                <Label>Target Reduction Amount (₹)</Label>
                                <Input
                                    type="number"
                                    value={targetReduction || ""}
                                    onChange={(e) => setTargetReduction(parseFloat(e.target.value) || 0)}
                                    placeholder="Enter amount to reduce"
                                    min="0"
                                    max={summary.cash_total_gst}
                                    step="100"
                                />
                                <p className="text-xs text-muted-foreground mt-1">
                                    Maximum: ₹{summary.cash_total_gst.toFixed(2)} ({((targetReduction / summary.cash_total_gst) * 100).toFixed(1)}% of eligible GST)
                                </p>
                            </div>

                            <div>
                                <Label>Strategy</Label>
                                <Select value={strategy} onValueChange={setStrategy}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="COMBINED">Auto (50% Removal + 50% Qty Reduction)</SelectItem>
                                        <SelectItem value="CUSTOM">Custom Split</SelectItem>
                                    </SelectContent>
                                </Select>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {strategy === "COMBINED" && "Automatically uses 50% item removal and 50% quantity reduction"}
                                    {strategy === "CUSTOM" && "Define your own split between qty, item removal & discount"}
                                </p>
                            </div>

                            {/* Custom Strategy Percentages */}
                            {strategy === "CUSTOM" && (
                                <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-sm font-semibold">Custom Split Percentages</Label>
                                        <Badge
                                            variant={(qtyReductionPct + itemRemovalPct + discountPct) === 100 ? "default" : "destructive"}
                                        >
                                            Total: {qtyReductionPct + itemRemovalPct + discountPct}%
                                        </Badge>
                                    </div>

                                    <div className="grid grid-cols-3 gap-4">
                                        <div>
                                            <Label className="text-xs">Qty Reduction %</Label>
                                            <Input
                                                type="number"
                                                value={qtyReductionPct}
                                                onChange={(e) => setQtyReductionPct(parseInt(e.target.value) || 0)}
                                                min="0"
                                                max="100"
                                                className="mt-1"
                                            />
                                            <p className="text-xs text-muted-foreground mt-1">
                                                ₹{((targetReduction * qtyReductionPct) / 100).toFixed(2)}
                                            </p>
                                        </div>
                                        <div>
                                            <Label className="text-xs">Item Removal %</Label>
                                            <Input
                                                type="number"
                                                value={itemRemovalPct}
                                                onChange={(e) => setItemRemovalPct(parseInt(e.target.value) || 0)}
                                                min="0"
                                                max="100"
                                                className="mt-1"
                                            />
                                            <p className="text-xs text-muted-foreground mt-1">
                                                ₹{((targetReduction * itemRemovalPct) / 100).toFixed(2)}
                                            </p>
                                        </div>
                                        <div>
                                            <Label className="text-xs">Discount %</Label>
                                            <Input
                                                type="number"
                                                value={discountPct}
                                                onChange={(e) => setDiscountPct(parseInt(e.target.value) || 0)}
                                                min="0"
                                                max="100"
                                                className="mt-1"
                                            />
                                            <p className="text-xs text-muted-foreground mt-1">
                                                ₹{((targetReduction * discountPct) / 100).toFixed(2)}
                                            </p>
                                        </div>
                                    </div>

                                    {(qtyReductionPct + itemRemovalPct + discountPct) !== 100 && (
                                        <p className="text-xs text-destructive">
                                            ⚠️ Percentages must add up to 100%
                                        </p>
                                    )}
                                </div>
                            )}

                            <Button
                                onClick={handleExecuteReduction}
                                disabled={
                                    executing ||
                                    !targetReduction ||
                                    targetReduction <= 0 ||
                                    (strategy === "CUSTOM" && (qtyReductionPct + itemRemovalPct + discountPct) !== 100)
                                }
                                className="w-full"
                                variant="destructive"
                            >
                                {executing ? "Processing..." : "Execute Tax Reduction"}
                            </Button>
                        </CardContent>
                    </Card>
                )}

                {/* Session History */}
                <Card>
                    <CardHeader>
                        <CardTitle>Recent Sessions</CardTitle>
                        <CardDescription>History of tax reduction operations</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {sessions.length === 0 ? (
                            <p className="text-center text-muted-foreground py-8">No sessions found</p>
                        ) : (
                            <div className="space-y-4">
                                {sessions.map((session) => (
                                    <div key={session.id} className="border rounded-lg p-4 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <p className="font-medium">{session.session_number}</p>
                                                <p className="text-sm text-muted-foreground">
                                                    {session.start_date && session.end_date
                                                        ? `${session.start_date} to ${session.end_date}`
                                                        : `${getMonthName(session.month)} ${session.year}`
                                                    } • {session.strategy}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {getStatusBadge(session.status)}
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                                                    onClick={() => handleDeleteSession(session.id)}
                                                    disabled={session.status === "IN_PROGRESS"}
                                                    title="Delete Session History"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </div>

                                        {session.status === "COMPLETED" && (
                                            <>
                                                <Separator />
                                                <div className="grid grid-cols-2 gap-4 text-sm">
                                                    <div>
                                                        <p className="text-muted-foreground">Target Reduction</p>
                                                        <p className="font-medium">₹{session.target_reduction_amount.toFixed(2)}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-muted-foreground">Actual Reduction</p>
                                                        <p className="font-medium text-green-600">
                                                            ₹{(() => {
                                                                // 🧪 FOR TESTING ONLY: Directly showing database value, bypassing localStorage cache
                                                                const actualReduction = session.actual_reduction_amount || 0;
                                                                return actualReduction.toFixed(2);
                                                            })()}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <p className="text-muted-foreground">Orders Modified</p>
                                                        <p className="font-medium">{session.total_orders_modified}</p>
                                                    </div>

                                                </div>

                                            </>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </>
    );
};

export default TaxManagement;

