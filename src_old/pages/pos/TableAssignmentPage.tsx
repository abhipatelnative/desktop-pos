import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ChevronLeft, Loader2, Save, Table, AlertCircle, CheckCircle2 } from "lucide-react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import {
    getTablesWithPrinterStatus,
    assignTablesToPrinter,
    SectionWithTables,
} from "@/services/posApi";

interface LocationState {
    printerId: string;
    printerName: string;
    restaurantId: string;
    printerType?: 'KOT' | 'BILL';
}

// Theme configuration for printer types
const THEME_COLORS = {
    KOT: {
        primary: 'blue',
        badge: 'bg-blue-100 text-blue-800',
        button: 'border-blue-500 text-blue-600 hover:bg-blue-50',
        header: 'text-blue-700',
        alert: 'border-blue-200 bg-blue-50 text-blue-800',
        card: 'border-blue-200',
        selected: 'border-blue-400 bg-blue-50 hover:bg-blue-100',
        selectBtn: 'border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100 data-[state=checked]:border-blue-500 data-[state=checked]:bg-blue-100',
        icon: 'text-blue-600',
        count: 'text-blue-600',
        selectAllBtn: 'border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100 data-[state=checked]:border-blue-500 data-[state=checked]:bg-blue-100',
        selectedSelectAllBtn: 'border-blue-500 bg-blue-100 text-blue-700',
        tableSelectedBg: 'border-blue-400 bg-blue-50 hover:bg-blue-100',
        assignedText: 'text-blue-600',
        buttonClass: 'bg-blue-600 hover:bg-blue-700',
    },
    BILL: {
        primary: 'green',
        badge: 'bg-green-100 text-green-800',
        button: 'border-green-500 text-green-600 hover:bg-green-50',
        header: 'text-green-700',
        alert: 'border-green-200 bg-green-50 text-green-800',
        card: 'border-green-200',
        selected: 'border-green-400 bg-green-50 hover:bg-green-100',
        selectBtn: 'border-green-300 bg-green-50 text-green-600 hover:bg-green-100 data-[state=checked]:border-green-500 data-[state=checked]:bg-green-100',
        icon: 'text-green-600',
        count: 'text-green-600',
        selectAllBtn: 'border-green-300 bg-green-50 text-green-600 hover:bg-green-100 data-[state=checked]:border-green-500 data-[state=checked]:bg-green-100',
        selectedSelectAllBtn: 'border-green-500 bg-green-100 text-green-700',
        tableSelectedBg: 'border-green-400 bg-green-50 hover:bg-green-100',
        assignedText: 'text-green-600',
        buttonClass: 'bg-green-600 hover:bg-green-700',
    }
};

const getTheme = (type: 'KOT' | 'BILL') => THEME_COLORS[type];

const TableAssignmentPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { toast } = useToast();

    const state = location.state as LocationState | null;
    const printerType = state?.printerType || 'KOT';
    const [loading, setLoading] = useState(true);
    const [savingTables, setSavingTables] = useState(false);
    const [tableSections, setTableSections] = useState<SectionWithTables[]>([]);
    const [selectedTableIds, setSelectedTableIds] = useState<Set<string>>(new Set());

    useEffect(() => {
        if (!state?.printerId || !state?.restaurantId) {
            toast({
                title: "Error",
                description: "Invalid navigation state",
                variant: "destructive",
            });
            navigate("/pos/printers");
            return;
        }

        loadTables();
    }, [state]);

    const loadTables = async () => {
        if (!state) return;

        try {
            setLoading(true);
            const response = await getTablesWithPrinterStatus(state.restaurantId, state.printerId, printerType);

            if (response.success && response.data) {
                setTableSections(response.data);

                // Pre-select tables already assigned to this printer
                const preSelected = new Set<string>();
                for (const section of response.data) {
                    for (const table of section.tables) {
                        if (table.is_assigned_to_current_printer) {
                            preSelected.add(table.id);
                        }
                    }
                }
                setSelectedTableIds(preSelected);
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to load tables",
                variant: "destructive",
            });
            navigate("/pos/printers");
        } finally {
            setLoading(false);
        }
    };

    const handleTableToggle = (tableId: string) => {
        setSelectedTableIds((prev) => {
            const newSet = new Set(prev);
            if (newSet.has(tableId)) {
                newSet.delete(tableId);
            } else {
                newSet.add(tableId);
            }
            return newSet;
        });
    };

    const handleSelectAllInSection = (sectionId: string) => {
        setSelectedTableIds((prev) => {
            const newSet = new Set(prev);
            const section = tableSections.find((s) => s.section_id === sectionId);

            if (!section) return newSet;

            const sectionTableIds = section.tables.map((t) => t.id);
            const allSelected = sectionTableIds.every((id) => newSet.has(id));

            if (allSelected) {
                // Deselect all in section
                sectionTableIds.forEach((id) => newSet.delete(id));
            } else {
                // Select all in section
                sectionTableIds.forEach((id) => newSet.add(id));
            }

            return newSet;
        });
    };

    const getTotalTables = () => {
        return tableSections.reduce((total, section) => total + section.tables.length, 0);
    };

    const getSectionSelectedCount = (sectionId: string) => {
        const section = tableSections.find((s) => s.section_id === sectionId);
        if (!section) return 0;
        return section.tables.filter((t) => selectedTableIds.has(t.id)).length;
    };

    const isSectionAllSelected = (sectionId: string) => {
        const section = tableSections.find((s) => s.section_id === sectionId);
        if (!section || section.tables.length === 0) return false;
        return section.tables.every((t) => selectedTableIds.has(t.id));
    };

    const handleSaveTableAssignments = async () => {
        if (!state?.printerId) return;

        setSavingTables(true);
        try {
            const response = await assignTablesToPrinter(state.printerId, Array.from(selectedTableIds), printerType);

            if (!response.success) throw new Error(response.error);

            toast({
                title: "Success",
                description: response.message || "Tables assigned successfully",
            });

            navigate("/pos/printers");
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to assign tables",
                variant: "destructive",
            });
        } finally {
            setSavingTables(false);
        }
    };

    if (loading) {
        return (
            <POSPermissionGuard module="pos_printers">
                <>
                    <div className="flex items-center justify-center h-full">
                        <Loader2 className="w-12 h-12 text-red-500 animate-spin" />
                    </div>
                </>
            </POSPermissionGuard>
        );
    }

    const totalTables = getTotalTables();
    const allSelected = selectedTableIds.size === totalTables && totalTables > 0;
    const theme = getTheme(printerType);

    return (
        <POSPermissionGuard module="pos_printers">
            <>
                <div className="p-6 bg-gradient-to-b from-slate-50 to-slate-100 min-h-screen">
                    {/* Enhanced Header */}
                    <div className="mb-6">
                        <div className="flex items-center gap-3 mb-4">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => navigate("/pos/printers")}
                                className="border-slate-300 text-slate-700"
                            >
                                <ChevronLeft className="w-4 h-4 mr-1" />
                                Back
                            </Button>
                            <div className="flex-1">
                                <div className="flex items-center gap-3 mb-1">
                                    <Table className={theme.icon} />
                                    <h1 className="text-2xl font-bold text-slate-900">
                                        Assign {printerType} Tables
                                    </h1>
                                    <Badge className={theme.badge}>{printerType} Printer</Badge>
                                </div>
                                <p className={`text-sm ${theme.header} font-medium`}>
                                    {state?.printerName}
                                </p>
                            </div>
                            <div className="text-right bg-white px-4 py-3 rounded-lg border border-slate-200 shadow-sm">
                                <div className={`text-2xl font-bold ${theme.count}`}>{selectedTableIds.size}</div>
                                <div className="text-xs text-slate-600 font-medium">tables selected</div>
                            </div>
                        </div>
                    </div>

                    {/* Info Alert - Theme colored */}
                    <Alert className={`mb-6 ${theme.alert} border-2`}>
                        <AlertCircle className={`h-5 w-5 ${theme.icon}`} />
                        <AlertDescription>
                            <strong>Assigned here:</strong> Table is assigned to this {printerType} printer.
                            <strong className="ml-3">Other printer:</strong> Will be reassigned if selected.
                        </AlertDescription>
                    </Alert>

                    {/* Tables Grid */}
                    {tableSections.length === 0 ? (
                        <Card className="border-slate-200 shadow-md">
                            <CardContent className="p-12 text-center">
                                <Table className="w-16 h-16 text-slate-400 mx-auto mb-4" />
                                <h3 className="text-lg font-semibold text-slate-800 mb-2">No Tables Found</h3>
                                <p className="text-slate-600">Create tables in your restaurant first</p>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="space-y-5">
                            {tableSections.map((section) => (
                                <Card key={section.section_id} className={`border-2 ${theme.card} shadow-md bg-white`}>
                                    {/* Section Header */}
                                    <CardHeader className="pb-2">
                                        <div className="flex items-center justify-between">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-3 mb-2">
                                                    <h3 className="text-lg font-semibold text-slate-900">
                                                        {section.section_name}
                                                    </h3>
                                                    <Badge variant="outline" className="text-slate-600">
                                                        {section.area_name}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-slate-500 font-medium">
                                                    {section.tables.length} tables in section
                                                </p>
                                            </div>

                                            {/* Section Select All Button */}
                                            <button
                                                onClick={() => handleSelectAllInSection(section.section_id)}
                                                className={`flex items-center gap-2 px-4 py-2 rounded-lg border-2 transition-all whitespace-nowrap font-medium text-sm ${
                                                    isSectionAllSelected(section.section_id)
                                                        ? theme.selectedSelectAllBtn
                                                        : theme.selectAllBtn
                                                }`}
                                                title={
                                                    isSectionAllSelected(section.section_id)
                                                        ? "Deselect all in this section"
                                                        : "Select all in this section"
                                                }
                                            >
                                                <Checkbox
                                                    checked={isSectionAllSelected(section.section_id)}
                                                    onCheckedChange={() =>
                                                        handleSelectAllInSection(section.section_id)
                                                    }
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="w-4 h-4"
                                                />
                                                {isSectionAllSelected(section.section_id) ? (
                                                    <>
                                                        <CheckCircle2 className="w-4 h-4" />
                                                        All Selected
                                                    </>
                                                ) : (
                                                    <>
                                                        <span>Select All ({getSectionSelectedCount(section.section_id)}/{section.tables.length})</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </CardHeader>

                                    {/* Table Cards Grid */}
                                    <CardContent className="pt-2">
                                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                                            {section.tables.map((table) => {
                                                const isSelected = selectedTableIds.has(table.id);
                                                const isCurrentPrinter = table.is_assigned_to_current_printer;
                                                const isOtherPrinter = table.is_assigned_to_other_printer;

                                                let cardClasses = "border-slate-200 hover:border-slate-400 bg-white";

                                                if (isCurrentPrinter) {
                                                    cardClasses = theme.tableSelectedBg;
                                                } else if (isSelected) {
                                                    cardClasses = theme.tableSelectedBg;
                                                } else if (isOtherPrinter) {
                                                    cardClasses = "border-slate-300 bg-slate-50 hover:bg-slate-100";
                                                }

                                                return (
                                                    <button
                                                        key={table.id}
                                                        onClick={() => handleTableToggle(table.id)}
                                                        className={`p-3 rounded-lg border-2 transition-all cursor-pointer group ${cardClasses}`}
                                                    >
                                                        <div className="space-y-2">
                                                            {/* Table Header */}
                                                            <div className="flex items-start justify-between">
                                                                <div className="flex-1 text-left">
                                                                    <div className="text-sm font-bold text-slate-900 group-hover:text-slate-700">
                                                                        {table.name || `T-${table.table_number}`}
                                                                    </div>
                                                                    <div className="text-xs text-slate-600 mt-0.5">
                                                                        {isCurrentPrinter ? (
                                                                            <span className={`${theme.assignedText} font-semibold`}>✓ Assigned</span>
                                                                        ) : table.status ? (
                                                                            <span className={table.status === "occupied" ? "text-orange-600" : "text-slate-600"}>
                                                                                {table.status === "occupied" ? "Occupied" : "Empty"}
                                                                            </span>
                                                                        ) : (
                                                                            <span className="text-slate-600">Empty</span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <Checkbox
                                                                    checked={isSelected}
                                                                    onCheckedChange={() => handleTableToggle(table.id)}
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="w-4 h-4 mt-0.5"
                                                                />
                                                            </div>

                                                            {/* Assigned Printer Info */}
                                                            {isOtherPrinter && (
                                                                <div className="text-xs font-semibold text-slate-700 bg-slate-200 px-2 py-1 rounded text-center">
                                                                    {table.assigned_printer_name || "Other"}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}

                    {/* Footer Action Bar */}
                    <div className="fixed bottom-0 left-0 right-0 backdrop-blur-sm bg-white/95 border-t border-slate-200 shadow-2xl">
                        <div className="max-w-7xl mx-auto p-4 flex items-center justify-between">
                            <div className="text-sm text-slate-700">
                                <span className={`font-bold ${theme.count} text-lg`}>{selectedTableIds.size}</span>
                                <span className="ml-2">of {totalTables} tables selected</span>
                            </div>
                            <div className="flex gap-3">
                                <Button
                                    variant="outline"
                                    onClick={() => navigate("/pos/printers")}
                                    className="border-slate-300 text-slate-700"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    onClick={handleSaveTableAssignments}
                                    disabled={savingTables || selectedTableIds.size === 0}
                                    className={`${theme.buttonClass} text-white font-semibold disabled:opacity-50`}
                                >
                                    {savingTables ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                            Saving...
                                        </>
                                    ) : (
                                        <>
                                            <Save className="w-4 h-4 mr-2" />
                                            Save {printerType} ({selectedTableIds.size})
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>

                    {/* Padding for fixed footer */}
                    <div className="h-20" />
                </div>
            </>
        </POSPermissionGuard>
    );
};

export default TableAssignmentPage;
