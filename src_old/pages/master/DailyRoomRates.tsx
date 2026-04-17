import React, { useState, useEffect } from "react";
import { Calendar, Plus, Save, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { PermissionGuard } from "@/components/PermissionGuard";

interface MasterGroup {
    id: string;
    name: string;
}

interface Property {
    id: string;
    name: string;
    master_property_id: string | null;
}

interface RoomType {
    id: string;
    name: string;
    code: string;
    price: number;
}

interface DailyRate {
    id?: string;
    property_id: string;
    room_type_id: string;
    rate_date: string;
    base_price: number;
}

const DailyRoomRates = () => {
    const [properties, setProperties] = useState<Property[]>([]);
    const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
    const [selectedMasterGroup, setSelectedMasterGroup] = useState<string>("all");
    const [selectedProperty, setSelectedProperty] = useState<string>("");
    const [showBulkForm, setShowBulkForm] = useState(false);
    const [bulkFormData, setBulkFormData] = useState({
        startDate: "",
        endDate: "",
        roomTypeId: "",
        price: "",
    });
    const [currentWeekStart, setCurrentWeekStart] = useState(() => {
        const today = new Date();
        const dayOfWeek = today.getDay();
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - dayOfWeek);
        return startOfWeek;
    });
    const [rates, setRates] = useState<{ [key: string]: DailyRate }>({});
    const [inputValues, setInputValues] = useState<{ [key: string]: string }>({});
    const [daySwitches, setDaySwitches] = useState<{ [key: string]: boolean }>(
        {}
    );
    const [lastEditedDay, setLastEditedDay] = useState<string | null>(null);
    const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    // Helper functions
    const fetchMasterGroups = async () => {
        try {
            const { data, error } = await supabase
                .from("master_properties")
                .select("id, name")
                .eq("is_active", true)
                .eq("is_deleted", false)
                .order("name");

            if (error) throw error;
            setMasterGroups(data || []);
        } catch (error) {
            console.error("Error fetching master groups:", error);
        }
    };

    const fetchProperties = async () => {
        try {
            const { data, error } = await supabase
                .from("properties_admin")
                .select("id, name, master_property_id")
                .eq("is_active", true)
                .eq("is_deleted", false);

            if (error) throw error;
            setProperties(data || []);
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to fetch properties",
                variant: "destructive",
            });
        }
    };

    const fetchRoomTypes = async () => {
        try {
            const { data, error } = await supabase
                .from("room_types")
                .select("id, name, code, price")
                .eq("property_id", selectedProperty)
                .eq("is_active", true)
                .eq("is_deleted", false)
                .order("name");

            if (error) throw error;
            setRoomTypes(data || []);
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to fetch room types",
                variant: "destructive",
            });
        }
    };

    const getWeekDates = () => {
        const dates = [];
        for (let i = 0; i < 7; i++) {
            const date = new Date(currentWeekStart);
            date.setDate(currentWeekStart.getDate() + i);
            dates.push(date);
        }
        return dates;
    };

    const fetchRates = async () => {
        try {
            const endDate = new Date(currentWeekStart);
            endDate.setDate(currentWeekStart.getDate() + 6);

            const { data, error } = await supabase
                .from("daily_room_rates")
                .select("*")
                .eq("property_id", selectedProperty)
                .gte("rate_date", currentWeekStart.toISOString().split("T")[0])
                .lte("rate_date", endDate.toISOString().split("T")[0]);

            if (error) {
                console.log("daily_room_rates table might not be ready yet");
                return;
            }

            const ratesMap: { [key: string]: DailyRate } = {};
            data?.forEach((rate) => {
                const key = `${rate.room_type_id}-${rate.rate_date}`;
                ratesMap[key] = rate;
            });
            setRates(ratesMap);

            const weekDatesList = getWeekDates();
            const switches: { [key: string]: boolean } = {};
            weekDatesList.forEach((date) => {
                const dateStr = date.toISOString().split("T")[0];
                const hasRateForDay = data?.some((rate) => rate.rate_date === dateStr);
                switches[dateStr] = !!hasRateForDay;
            });
            setDaySwitches(switches);
        } catch (error) {
            console.error("Error fetching rates:", error);
        }
    };

    const updateRate = async (
        roomTypeId: string,
        date: string,
        price: number,
        options?: {
            showToast?: boolean;
            trackLastEdited?: boolean;
            userId?: string | null;
        }
    ) => {
        try {
            const key = `${roomTypeId}-${date}`;
            const existingRate = rates[key];
            const {
                showToast = true,
                trackLastEdited = true,
                userId,
            } = options || {};

            let effectiveUserId = userId ?? null;
            if (!effectiveUserId) {
                const {
                    data: { user },
                } = await supabase.auth.getUser();
                effectiveUserId = user?.id ?? null;
            }

            if (existingRate) {
                const { error } = await supabase
                    .from("daily_room_rates")
                    .update({
                        base_price: price,
                        updated_by: effectiveUserId,
                    })
                    .eq("id", existingRate.id);

                if (error) throw error;
            } else {
                const { error } = await supabase.from("daily_room_rates").insert({
                    property_id: selectedProperty,
                    room_type_id: roomTypeId,
                    rate_date: date,
                    base_price: price,
                    created_by: effectiveUserId,
                });

                if (error) throw error;
            }

            setRates((prev) => ({
                ...prev,
                [key]: {
                    ...existingRate,
                    property_id: selectedProperty,
                    room_type_id: roomTypeId,
                    rate_date: date,
                    base_price: price,
                },
            }));

            setDaySwitches((prev) => ({
                ...prev,
                [date]: true,
            }));

            if (trackLastEdited) {
                setLastEditedDay(date);
            }

            setInputValues((prev) => {
                const newValues = { ...prev };
                delete newValues[key];
                return newValues;
            });

            if (showToast) {
                toast({
                    title: "Success",
                    description: "Rate updated successfully",
                });
            }

            return true;
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to update rate",
                variant: "destructive",
            });

            return false;
        }
    };

    const handleDaySwitchChange = async (dateStr: string, checked: boolean) => {
        setDaySwitches((prev) => ({
            ...prev,
            [dateStr]: checked,
        }));

        if (!checked) {
            return;
        }

        if (!lastEditedDay) {
            toast({
                title: "Select Reference Day",
                description: "Update a day first, then apply it to others.",
            });
            return;
        }

        if (lastEditedDay === dateStr) {
            return;
        }

        const referenceRates = roomTypes
            .map((roomType) => {
                const key = `${roomType.id}-${lastEditedDay}`;
                const rateValue = rates[key]?.base_price;
                if (rateValue === undefined || rateValue === null) {
                    return null;
                }
                return {
                    roomTypeId: roomType.id,
                    price: rateValue,
                };
            })
            .filter((item): item is { roomTypeId: string; price: number } => !!item);

        if (referenceRates.length === 0) {
            toast({
                title: "No Rates Found",
                description:
                    "There are no saved rates to copy from the last edited day.",
            });
            return;
        }

        try {
            const {
                data: { user },
                error,
            } = await supabase.auth.getUser();

            if (error) {
                throw error;
            }

            const results = await Promise.all(
                referenceRates.map(({ roomTypeId, price }) =>
                    updateRate(roomTypeId, dateStr, price, {
                        showToast: false,
                        trackLastEdited: false,
                        userId: user?.id,
                    })
                )
            );

            if (results.every(Boolean)) {
                const sourceDate = new Date(lastEditedDay);
                const targetDate = new Date(dateStr);

                toast({
                    title: "Success",
                    description: `Applied rates from ${sourceDate.getDate()} ${months[sourceDate.getMonth()]
                        } to ${targetDate.getDate()} ${months[targetDate.getMonth()]}`,
                });
            }
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to apply rates to the selected day",
                variant: "destructive",
            });
        }
    };

    const handleBulkUpdate = async () => {
        try {
            setLoading(true);
            const {
                data: { user },
            } = await supabase.auth.getUser();

            const startDate = new Date(bulkFormData.startDate);
            const endDate = new Date(bulkFormData.endDate);
            const updates = [];

            for (
                let d = new Date(startDate);
                d <= endDate;
                d.setDate(d.getDate() + 1)
            ) {
                const dateStr = d.toISOString().split("T")[0];
                updates.push({
                    property_id: selectedProperty,
                    room_type_id: bulkFormData.roomTypeId,
                    rate_date: dateStr,
                    base_price: parseFloat(bulkFormData.price),
                    created_by: user?.id,
                });
            }

            const { error } = await supabase
                .from("daily_room_rates")
                .upsert(updates, { onConflict: "property_id,room_type_id,rate_date" });

            if (error) throw error;

            toast({
                title: "Success",
                description: "Bulk rates updated successfully",
            });

            setShowBulkForm(false);
            setBulkFormData({
                startDate: "",
                endDate: "",
                roomTypeId: "",
                price: "",
            });
            fetchRates();
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to update bulk rates",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const navigateWeek = (direction: number) => {
        setCurrentWeekStart((prev) => {
            const newDate = new Date(prev);
            newDate.setDate(prev.getDate() + direction * 7);
            return newDate;
        });
    };

    const getRateForDay = (roomTypeId: string, date: Date) => {
        const dateStr = date.toISOString().split("T")[0];
        const key = `${roomTypeId}-${dateStr}`;
        return rates[key]?.base_price || "";
    };

    const handleMasterGroupChange = (value: string) => {
        setSelectedMasterGroup(value);
        setSelectedProperty("");
    };

    const filteredProperties = selectedMasterGroup === "all"
        ? properties
        : properties.filter(p => p.master_property_id === selectedMasterGroup);

    const weekDates = getWeekDates();
    const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
    ];

    // Effects
    useEffect(() => {
        fetchMasterGroups();
        fetchProperties();
    }, []);

    useEffect(() => {
        if (selectedProperty) {
            fetchRoomTypes();
            fetchRates();
        }
    }, [selectedProperty, currentWeekStart]);

    useEffect(() => {
        const newSwitches: { [key: string]: boolean } = {};
        const currentWeekDates = getWeekDates();
        currentWeekDates.forEach((date) => {
            const dateStr = date.toISOString().split("T")[0];
            newSwitches[dateStr] = false;
        });
        setDaySwitches(newSwitches);
        setLastEditedDay(null);
    }, [currentWeekStart, selectedProperty]);

    useEffect(() => {
        if (filteredProperties.length > 0 && !selectedProperty) {
            setSelectedProperty(filteredProperties[0].id);
        } else if (filteredProperties.length === 0) {
            setSelectedProperty("");
        }
    }, [filteredProperties, selectedProperty]);





    return (
        <PermissionGuard module="Room_type" action="view">
            <div className="mx-auto">
                {/* Header */}
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30 mb-6">
                    <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
                    <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
                    <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl" />

                    <div className="relative z-10">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div className="flex-1">
                                <h1
                                    className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                                >
                                    Daily Room <span className="text-[#81928d]">Rates</span>
                                </h1>
                                <p className="text-slate-300 text-sm sm:text-base">
                                    Manage property-wise daily room pricing
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <PermissionGuard module="Room_type" action="add" fallback={null}>
                                    <Button
                                        onClick={() => setShowBulkForm(true)}
                                        className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium"
                                    >
                                        <Plus className="w-4 h-4 mr-2" />
                                        Bulk Update
                                    </Button>
                                </PermissionGuard>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Property Selection */}
                <Card className="mb-6">
                    <CardHeader>
                        <CardTitle>Property Selection</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <Label className="text-sm font-medium text-slate-700 mb-2 block">
                                    Master Group
                                </Label>
                                <Select value={selectedMasterGroup} onValueChange={handleMasterGroupChange}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="All Master Groups" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Master Groups</SelectItem>
                                        {masterGroups.map((group) => (
                                            <SelectItem key={group.id} value={group.id}>
                                                {group.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label className="text-sm font-medium text-slate-700 mb-2 block">
                                    Select Property
                                </Label>
                                <Select value={selectedProperty} onValueChange={setSelectedProperty}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select property" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {filteredProperties.map((property) => (
                                            <SelectItem key={property.id} value={property.id}>
                                                {property.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="flex items-center gap-2 pt-6">
                                <Button variant="outline" size="sm" onClick={() => navigateWeek(-1)}>
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>
                                <div className="text-lg font-semibold flex-1 text-center">
                                    {weekDates[0].getDate()} {months[weekDates[0].getMonth()]} -{" "}
                                    {weekDates[6].getDate()} {months[weekDates[6].getMonth()]}{" "}
                                    {weekDates[6].getFullYear()}
                                </div>
                                <Button variant="outline" size="sm" onClick={() => navigateWeek(1)}>
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Rates Calendar */}
                {selectedProperty && roomTypes.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Calendar className="h-5 w-5" />
                                Daily Rates Calendar
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr>
                                            <th className="border border-slate-300 p-3 bg-slate-100 text-left font-semibold min-w-[200px]">
                                                Room Type
                                            </th>
                                            {weekDates.map((date, index) => {
                                                const dateStr = date.toISOString().split("T")[0];
                                                return (
                                                    <th
                                                        key={index}
                                                        className="border border-slate-300 p-3 bg-slate-100 text-center font-semibold min-w-[120px]"
                                                    >
                                                        <div className="flex flex-col items-center gap-2">
                                                            <Switch
                                                                checked={!!daySwitches[dateStr]}
                                                                onCheckedChange={(checked) =>
                                                                    handleDaySwitchChange(dateStr, checked)
                                                                }
                                                            />
                                                            <div className="font-semibold">
                                                                {weekDays[date.getDay()]}
                                                            </div>
                                                            <div className="text-sm font-normal">
                                                                {date.getDate()} {months[date.getMonth()]}
                                                            </div>
                                                        </div>
                                                    </th>
                                                );
                                            })}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {roomTypes.map((roomType) => (
                                            <tr key={roomType.id} className="hover:bg-slate-50">
                                                <td className="border border-slate-300 p-3 bg-white">
                                                    <div className="font-medium">{roomType.name}</div>
                                                    <div className="text-sm text-slate-500">
                                                        ({roomType.code})
                                                    </div>
                                                    <div className="text-xs text-slate-400">
                                                        Base: ₹{roomType.price}
                                                    </div>
                                                </td>
                                                {weekDates.map((date, dayIndex) => {
                                                    const dateStr = date.toISOString().split("T")[0];
                                                    const inputKey = `${roomType.id}-${dateStr}`;
                                                    const currentRate = getRateForDay(roomType.id, date);

                                                    return (
                                                        <td
                                                            key={dayIndex}
                                                            className="border border-slate-300 p-2"
                                                        >
                                                            <Input
                                                                type="number"
                                                                value={
                                                                    inputValues[inputKey] !== undefined
                                                                        ? inputValues[inputKey]
                                                                        : currentRate
                                                                }
                                                                onChange={(e) => {
                                                                    setInputValues((prev) => ({
                                                                        ...prev,
                                                                        [inputKey]: e.target.value,
                                                                    }));
                                                                }}
                                                                onBlur={(e) => {
                                                                    const value = parseFloat(e.target.value) || 0;
                                                                    if (value > 0) {
                                                                        if (!daySwitches[dateStr]) {
                                                                            handleDaySwitchChange(dateStr, true);
                                                                        }
                                                                        updateRate(roomType.id, dateStr, value);
                                                                    }
                                                                    setInputValues((prev) => {
                                                                        const newValues = { ...prev };
                                                                        delete newValues[inputKey];
                                                                        return newValues;
                                                                    });
                                                                }}
                                                                className="w-full h-10 text-sm text-center border-slate-300 focus:ring-2 focus:ring-[#81928d] focus:border-[#81928d]"
                                                                placeholder={roomType.price.toString()}
                                                            />
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Bulk Update Modal */}
                {showBulkForm && (
                    <Dialog open={showBulkForm} onOpenChange={setShowBulkForm}>
                        <DialogContent className="max-w-md">
                            <DialogHeader>
                                <DialogTitle>Bulk Rate Update</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4">
                                <div>
                                    <Label>Start Date</Label>
                                    <Input
                                        type="date"
                                        value={bulkFormData.startDate}
                                        onChange={(e) =>
                                            setBulkFormData((prev) => ({
                                                ...prev,
                                                startDate: e.target.value,
                                            }))
                                        }
                                    />
                                </div>
                                <div>
                                    <Label>End Date</Label>
                                    <Input
                                        type="date"
                                        value={bulkFormData.endDate}
                                        min={bulkFormData.startDate || undefined}
                                        onChange={(e) =>
                                            setBulkFormData((prev) => ({
                                                ...prev,
                                                endDate: e.target.value,
                                            }))
                                        }
                                    />
                                </div>
                                <div>
                                    <Label>Room Type</Label>
                                    <Select
                                        value={bulkFormData.roomTypeId}
                                        onValueChange={(value) =>
                                            setBulkFormData((prev) => ({
                                                ...prev,
                                                roomTypeId: value,
                                            }))
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select room type" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {roomTypes.map((roomType) => (
                                                <SelectItem key={roomType.id} value={roomType.id}>
                                                    {roomType.name} ({roomType.code})
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div>
                                    <Label>Daily Price</Label>
                                    <Input
                                        type="number"
                                        value={bulkFormData.price}
                                        onChange={(e) =>
                                            setBulkFormData((prev) => ({
                                                ...prev,
                                                price: e.target.value,
                                            }))
                                        }
                                        placeholder="Enter daily price"
                                    />
                                </div>
                                <div className="flex gap-2 pt-4">
                                    <Button
                                        variant="outline"
                                        onClick={() => setShowBulkForm(false)}
                                        className="flex-1"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        onClick={handleBulkUpdate}
                                        disabled={
                                            loading ||
                                            !bulkFormData.startDate ||
                                            !bulkFormData.endDate ||
                                            !bulkFormData.roomTypeId ||
                                            !bulkFormData.price
                                        }
                                        className="flex-1 bg-[#81928d] hover:bg-[#6d7d78] text-white"
                                    >
                                        <Save className="h-4 w-4 mr-2" />
                                        {loading ? "Updating..." : "Update"}
                                    </Button>
                                </div>
                            </div>
                        </DialogContent>
                    </Dialog>
                )}
            </div>
        </PermissionGuard>
    );
};

export default DailyRoomRates;
