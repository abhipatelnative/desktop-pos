/**
 * Tax Management Page
 * 
 * Allows viewing and managing tax reduction operations.
 * WARNING: This module involves tax manipulation which may be illegal.
 * Use at your own risk after consulting legal counsel.
 */

import React, { useState, useEffect } from "react";
import POSLayout from "@/components/pos/POSLayout";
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
import { AlertTriangle, DollarSign, TrendingDown, Calendar, Building2, RefreshCw, Loader2 } from "lucide-react";
import { apiRequest } from "@/services/api";

interface TaxSummary {
    month: number;
    year: number;
    total_gst: number;
    total_orders: number;
    total_subtotal: number;
    cash_orders: number;
    by_restaurant: Array<{
        restaurant_id: string;
        total_gst: number;
        total_orders: number;
        total_subtotal: number;
    }>;
}

interface TaxSession {
    id: string;
    session_number: string;
    month: number;
    year: number;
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
        }
    }, [selectedMonth, selectedYear, startDate, endDate, useDateRange, restaurantId]);

    // Poll for job status when job is in progress
    useEffect(() => {
        if (!currentSessionId || !jobStatus || jobStatus.status !== 'IN_PROGRESS') {
            return;
        }

        const pollStatus = async () => {
            try {
                const statusResponse: any = await apiRequest(`/tax-reduction/status/${currentSessionId}`);
                if (statusResponse.success && statusResponse.data) {
                    setJobStatus({
                        status: statusResponse.data.status,
                        progress: statusResponse.data.progress || 0,
                        totalOrders: statusResponse.data.totalOrders,
                        processedOrders: statusResponse.data.processedOrders,
                        result: statusResponse.data.result,
                        error: statusResponse.data.error
                    });

                    // If completed or failed, stop polling
                    if (statusResponse.data.status === 'COMPLETED' || statusResponse.data.status === 'FAILED') {
                        if (statusResponse.data.status === 'COMPLETED') {
                            toast({
                                title: "Success!",
                                description: `Tax reduction completed. Saved ₹${statusResponse.data.result?.totalReduction?.toFixed(2) || 0} by modifying ${statusResponse.data.result?.ordersModified || 0} orders.`,
                            });
                        } else {
                            toast({
                                title: "Error",
                                description: statusResponse.data.error || "Tax reduction failed",
                                variant: "destructive"
                            });
                        }

                        // Refresh data
                        fetchSummary();
                        fetchSessions();
                        setTargetReduction(0);
                        setExecuting(false);
                        setCurrentSessionId(null);

                        // Clear status after 5 seconds
                        setTimeout(() => {
                            setJobStatus(null);
                        }, 5000);
                    }
                }
            } catch (error: any) {
                console.error("Error polling status:", error);
            }
        };

        // Poll every 2 seconds
        const interval = setInterval(pollStatus, 2000);

        // Initial poll
        pollStatus();

        return () => {
            clearInterval(interval);
        };
    }, [currentSessionId, jobStatus?.status]);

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
            }
        } catch (error: any) {
            console.error("Failed to fetch sessions:", error);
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

        if (!summary || targetReduction > summary.total_gst) {
            toast({
                title: "Validation Error",
                description: "Target reduction cannot exceed total GST",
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
        try {
            // Step 1: Create session
            const sessionData: any = {
                restaurant_ids: [restaurantId],
                target_reduction_amount: targetReduction,
                strategy,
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

            // Add custom split percentages if CUSTOM strategy
            if (strategy === "CUSTOM") {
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

            // Set current session and start polling
            setCurrentSessionId(sessionId);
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
        <POSLayout>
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
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-medium text-muted-foreground">
                                    Total GST Collected
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-2">
                                    <DollarSign className="h-5 w-5 text-green-600" />
                                    <span className="text-2xl font-bold">₹{summary.total_gst.toFixed(2)}</span>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    From {summary.cash_orders} cash orders
                                </p>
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

                {/* Progress Bar - Show when job is running */}
                {jobStatus && jobStatus.status === 'IN_PROGRESS' && (
                    <Card className="border-blue-500">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                                Tax Reduction in Progress
                            </CardTitle>
                            <CardDescription>
                                Processing orders in background. You can navigate to other pages.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <div className="flex justify-between text-sm">
                                    <span>Progress</span>
                                    <span>{jobStatus.progress}%</span>
                                </div>
                                <Progress value={jobStatus.progress} className="h-2" />
                                {jobStatus.totalOrders && jobStatus.processedOrders !== undefined && (
                                    <p className="text-xs text-muted-foreground text-center">
                                        Processed {jobStatus.processedOrders} of {jobStatus.totalOrders} orders
                                    </p>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Tax Reduction Form */}
                {summary && summary.cash_orders > 0 && !(jobStatus && jobStatus.status === 'IN_PROGRESS') && (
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
                                    max={summary.total_gst}
                                    step="100"
                                />
                                <p className="text-xs text-muted-foreground mt-1">
                                    Maximum: ₹{summary.total_gst.toFixed(2)} ({((targetReduction / summary.total_gst) * 100).toFixed(1)}% of total GST)
                                </p>
                            </div>

                            <div>
                                <Label>Strategy</Label>
                                <Select value={strategy} onValueChange={setStrategy}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="ITEM_REMOVAL">Item Removal Only</SelectItem>
                                        <SelectItem value="DISCOUNT">Discount Only</SelectItem>
                                        <SelectItem value="COMBINED">Combined (Auto)</SelectItem>
                                        <SelectItem value="CUSTOM">Custom Split</SelectItem>
                                    </SelectContent>
                                </Select>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {strategy === "ITEM_REMOVAL" && "Removes items or reduces qty from multi-item orders"}
                                    {strategy === "DISCOUNT" && "Applies discount to orders (max 15% per order)"}
                                    {strategy === "COMBINED" && "Automatically splits between item removal and discount"}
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
                                                    {getMonthName(session.month)} {session.year} • {session.strategy}
                                                </p>
                                            </div>
                                            {getStatusBadge(session.status)}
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
                                                        <p className="font-medium text-green-600">₹{session.actual_reduction_amount.toFixed(2)}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-muted-foreground">Orders Modified</p>
                                                        <p className="font-medium">{session.total_orders_modified}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-muted-foreground">Created By</p>
                                                        <p className="font-medium">
                                                            {session.users ? `${session.users.first_name} ${session.users.last_name}` : "Unknown"}
                                                        </p>
                                                    </div>
                                                </div>
                                                <Button
                                                    onClick={() => handleRollback(session.id)}
                                                    variant="outline"
                                                    size="sm"
                                                    className="w-full mt-2"
                                                >
                                                    <RefreshCw className="h-4 w-4 mr-2" />
                                                    Rollback
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </POSLayout>
    );
};

export default TaxManagement;

