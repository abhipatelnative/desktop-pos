import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    Zap, Plus, Trash2, Loader2, Save, Building2, Layers, Table,
    ChevronRight, ChevronDown, Edit, X
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import {
    createArea,
    updateArea,
    getAreaById,
    getSections,
    createSection,
    updateSection,
    createTable,
    updateTable,
    RestaurantArea,
    RestaurantSection,
} from "@/services/posApi";
import { Badge } from "@/components/ui/badge";


interface SectionConfig {
    id?: string; // Existing section ID if editing
    name: string;
    code: string;
    is_ac: boolean;
    is_smoking_allowed: boolean;
    is_outdoor: boolean;
    tables: TableConfig[];
}


interface TableConfig {
    id?: string; // Existing table ID if editing
    shape: "ROUND" | "RECTANGULAR" | "SQUARE" | "OVAL";
    capacity: number;
    table_numbers: string[]; // Manual table numbers entered by user
    name?: string; // Table name (optional)
}


const TablesQuickSetup = () => {
    const navigate = useNavigate();
    const { areaId } = useParams<{ areaId?: string }>();
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [loadingData, setLoadingData] = useState(false);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [editingAreaId, setEditingAreaId] = useState<string | null>(areaId || null);
    const [expandedSection, setExpandedSection] = useState<number | null>(0);


    // Area form
    const [areaData, setAreaData] = useState({
        name: "",
        code: "",
        description: "",
        floor_number: 0,
        display_order: 0,
    });


    // Sections array - start with empty tables array
    const [sections, setSections] = useState<SectionConfig[]>([
        {
            name: "",
            code: "",
            is_ac: true,
            is_smoking_allowed: false,
            is_outdoor: false,
            tables: [], // No default tables - user must add them
        },
    ]);


    useEffect(() => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (!storedRestaurant) {
            toast({
                title: "Error",
                description: "No restaurant selected",
                variant: "destructive",
            });
            navigate("/pos/select-restaurant");
            return;
        }
        const restaurantData = JSON.parse(storedRestaurant);
        setRestaurantId(restaurantData.id);


        // Load existing area if editing
        if (areaId) {
            loadExistingArea(areaId, restaurantData.id);
        }
    }, [areaId]);


    const loadExistingArea = async (id: string, resId: string) => {
        setLoadingData(true);
        try {
            console.log("Loading area:", id);
            const areaResponse = await getAreaById(id);
            console.log("Area response:", areaResponse);


            if (areaResponse.success && areaResponse.data) {
                const area = areaResponse.data;
                console.log("Area data:", area);


                setAreaData({
                    name: area.name,
                    code: area.code || "",
                    description: area.description || "",
                    floor_number: area.floor_number,
                    display_order: area.display_order,
                });


                // Use sections from area response (already includes tables)
                const areaSections = area.sections || [];
                console.log("Area sections:", areaSections);


                if (areaSections.length > 0) {
                    const loadedSections: SectionConfig[] = [];
                    let cumulativeTableNumber = 1;


                    // Filter out deleted sections and sort by display_order
                    const activeSections = areaSections
                        .filter((s: any) => !s.is_deleted)
                        .sort((a: any, b: any) => a.display_order - b.display_order);


                    for (const section of activeSections) {
                        // Filter out deleted tables
                        const sectionTables = (section.tables || []).filter((t: any) => !t.is_deleted);
                        const tableConfigs: TableConfig[] = [];


                        // Group tables by shape and capacity, preserving IDs
                        const tableGroups = new Map<string, { shape: string; capacity: number; ids: string[] }>();


                        for (const table of sectionTables) {
                            const key = `${table.shape}_${table.capacity}`;
                            if (tableGroups.has(key)) {
                                const group = tableGroups.get(key)!;
                                group.ids.push(table.id);
                            } else {
                                tableGroups.set(key, {
                                    shape: table.shape,
                                    capacity: table.capacity,
                                    ids: [table.id],
                                });
                            }
                        }


                        // Convert groups to table configs - store all IDs and names
                        for (const [key, group] of tableGroups) {
                            // Get names from first table in group (or generate default)
                            const firstTable = sectionTables.find(t => t.id === group.ids[0]);
                            const defaultName = firstTable?.name || `${group.shape} Table`;

                            // Get table numbers from actual tables
                            const tableNumbers = sectionTables
                                .filter(t => group.ids.includes(t.id))
                                .map(t => t.table_number)
                                .sort();

                            tableConfigs.push({
                                id: group.ids.join(','), // Store comma-separated IDs for reference
                                shape: group.shape as any,
                                capacity: group.capacity,
                                table_numbers: tableNumbers,
                                name: defaultName, // Store table name
                            });
                        }


                        // Don't add default table - user must add tables manually


                        const loadedSection: SectionConfig = {
                            id: section.id, // Store section ID for updates
                            name: section.name,
                            code: section.code || "",
                            is_ac: section.is_ac,
                            is_smoking_allowed: section.is_smoking_allowed,
                            is_outdoor: section.is_outdoor,
                            tables: tableConfigs,
                        };


                        console.log(`[LOAD] Loaded section:`, {
                            id: loadedSection.id,
                            name: loadedSection.name,
                            tablesCount: loadedSection.tables.length,
                            tableIds: loadedSection.tables.map(t => t.id)
                        });


                        loadedSections.push(loadedSection);
                    }


                    console.log("Loaded sections:", loadedSections);


                    if (loadedSections.length > 0) {
                        setSections(loadedSections);
                        // Auto-expand first section
                        setExpandedSection(0);
                    } else {
                        // If no sections exist, keep default empty section
                        console.log("No sections found, using default");
                    }
                } else {
                    console.log("No sections in area response");
                }
            } else {
                console.error("Area response failed:", areaResponse.error);
                toast({
                    title: "Error",
                    description: areaResponse.error || "Failed to load area data",
                    variant: "destructive",
                });
            }
        } catch (error: any) {
            console.error("Error loading area:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to load area data",
                variant: "destructive",
            });
        } finally {
            setLoadingData(false);
        }
    };


    // Removed recalculateTableNumbers - no longer needed with manual table numbers


    const addSection = () => {
        const sectionNumber = sections.length + 1;

        const newSection: SectionConfig = {
            name: `Section ${sectionNumber}`,
            code: `SEC${sectionNumber}`,
            is_ac: true,
            is_smoking_allowed: false,
            is_outdoor: false,
            tables: [], // No default tables - user must add them
        };

        setSections([...sections, newSection]);
        // Auto-expand the newly added section
        setExpandedSection(sections.length);
    };


    const removeSection = (index: number) => {
        const updated = sections.filter((_, i) => i !== index);
        setSections(updated);
    };


    const updateSection = (index: number, updates: Partial<SectionConfig>) => {
        const updated = [...sections];
        updated[index] = { ...updated[index], ...updates };
        setSections(updated);
    };


    const addTableToSection = (sectionIndex: number) => {
        const updated = [...sections];
        const section = updated[sectionIndex];

        section.tables.push({
            shape: "ROUND",
            capacity: 4,
            table_numbers: [""], // Empty string - user must enter table number
            name: "", // User can enter name if needed
        });
        setSections(updated);
    };


    const removeTableFromSection = (sectionIndex: number, tableIndex: number) => {
        const updated = [...sections];
        updated[sectionIndex].tables = updated[sectionIndex].tables.filter(
            (_, i) => i !== tableIndex
        );
        setSections(updated);
    };


    const updateTableInSection = (
        sectionIndex: number,
        tableIndex: number,
        updates: Partial<TableConfig>
    ) => {
        const updated = [...sections];
        updated[sectionIndex].tables[tableIndex] = {
            ...updated[sectionIndex].tables[tableIndex],
            ...updates,
        };
        setSections(updated);
    };

    const addTableNumberToGroup = (sectionIndex: number, tableIndex: number) => {
        const updated = [...sections];
        const table = updated[sectionIndex].tables[tableIndex];
        table.table_numbers.push("");
        setSections(updated);
    };

    const removeTableNumberFromGroup = (sectionIndex: number, tableIndex: number, numberIndex: number) => {
        const updated = [...sections];
        const table = updated[sectionIndex].tables[tableIndex];
        table.table_numbers = table.table_numbers.filter((_, i) => i !== numberIndex);
        setSections(updated);
    };

    const updateTableNumber = (sectionIndex: number, tableIndex: number, numberIndex: number, value: string) => {
        const updated = [...sections];
        const table = updated[sectionIndex].tables[tableIndex];
        table.table_numbers[numberIndex] = value.trim().toUpperCase();
        setSections(updated);
    };


    const calculateTotalTables = () => {
        return sections.reduce((total, section) => {
            return total + section.tables.reduce((sum, table) => {
                // Count only non-empty table numbers
                return sum + table.table_numbers.filter(num => num.trim() !== '').length;
            }, 0);
        }, 0);
    };


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!restaurantId) return;


        // Validation
        if (!areaData.name.trim()) {
            toast({
                title: "Error",
                description: "Area name is required",
                variant: "destructive",
            });
            return;
        }


        for (let i = 0; i < sections.length; i++) {
            const section = sections[i];
            if (!section.name.trim()) {
                toast({
                    title: "Error",
                    description: `Section ${i + 1} name is required`,
                    variant: "destructive",
                });
                return;
            }
            // Allow sections without tables - user can add tables later
        }


        setLoading(true);
        try {
            let areaId: string;


            // Step 1: Create or Update Area
            if (editingAreaId) {
                // Update existing area
                const areaResponse = await updateArea(editingAreaId, {
                    name: areaData.name.trim(),
                    code: areaData.code.trim() || undefined,
                    description: areaData.description.trim() || undefined,
                    floor_number: areaData.floor_number,
                    display_order: areaData.display_order,
                });


                if (!areaResponse.success || !areaResponse.data) {
                    throw new Error(areaResponse.error || "Failed to update area");
                }


                areaId = editingAreaId;
            } else {
                // Create new area
                const areaResponse = await createArea(restaurantId, {
                    name: areaData.name.trim(),
                    code: areaData.code.trim() || undefined,
                    description: areaData.description.trim() || undefined,
                    floor_number: areaData.floor_number,
                    display_order: areaData.display_order,
                    is_active: true,
                });


                if (!areaResponse.success || !areaResponse.data) {
                    throw new Error(areaResponse.error || "Failed to create area");
                }


                areaId = areaResponse.data.id;
            }
            let createdTables = 0;
            let updatedTables = 0;
            let createdSections = 0;
            let updatedSections = 0;


            // Step 2: Create or Update Sections and Tables
            for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
                const sectionConfig = sections[sectionIndex];
                let sectionId: string;


                console.log(`[PROCESS] Processing section ${sectionIndex + 1}:`, {
                    hasId: !!sectionConfig.id,
                    id: sectionConfig.id,
                    idType: typeof sectionConfig.id,
                    name: sectionConfig.name,
                    tablesCount: sectionConfig.tables.length
                });


                // Check if section exists (has ID) - update or create
                if (sectionConfig.id && sectionConfig.id.trim() !== '') {
                    // Update existing section
                    try {
                        console.log(`Updating section ${sectionIndex + 1} with ID:`, sectionConfig.id);
                        console.log(`Update data:`, {
                            name: sectionConfig.name.trim(),
                            code: sectionConfig.code.trim() || undefined,
                            display_order: sectionIndex,
                            is_ac: sectionConfig.is_ac,
                            is_smoking_allowed: sectionConfig.is_smoking_allowed,
                            is_outdoor: sectionConfig.is_outdoor,
                            is_active: true,
                        });


                        console.log(`[UPDATE] Calling updateSection for section ${sectionIndex + 1}...`);
                        const sectionResponse = await updateSection(sectionConfig.id, {
                            name: sectionConfig.name.trim(),
                            code: sectionConfig.code.trim() || undefined,
                            display_order: sectionIndex,
                            is_ac: sectionConfig.is_ac,
                            is_smoking_allowed: sectionConfig.is_smoking_allowed,
                            is_outdoor: sectionConfig.is_outdoor,
                            is_active: true,
                        });


                        console.log(`[UPDATE] Section ${sectionIndex + 1} update response:`, sectionResponse);


                        // Handle undefined response - treat as success if no error
                        if (sectionResponse === undefined || sectionResponse === null) {
                            console.warn(`[UPDATE] Section ${sectionIndex + 1} returned undefined response, assuming success`);
                            sectionId = sectionConfig.id;
                            updatedSections++;
                        } else if (!sectionResponse.success) {
                            console.error(`[UPDATE] Section update failed:`, sectionResponse.error);
                            throw new Error(sectionResponse.error || `Failed to update section ${sectionIndex + 1}`);
                        } else {
                            console.log(`[UPDATE] Section ${sectionIndex + 1} updated successfully!`);
                            sectionId = sectionConfig.id;
                            updatedSections++;
                        }
                    } catch (error: any) {
                        console.error(`Error updating section ${sectionIndex + 1}:`, error);
                        throw new Error(error.message || `Failed to update section ${sectionIndex + 1}`);
                    }
                } else {
                    // Create new section
                    try {
                        const sectionResponse = await createSection(restaurantId, areaId, {
                            name: sectionConfig.name.trim(),
                            code: sectionConfig.code.trim() || undefined,
                            display_order: sectionIndex,
                            is_ac: sectionConfig.is_ac,
                            is_smoking_allowed: sectionConfig.is_smoking_allowed,
                            is_outdoor: sectionConfig.is_outdoor,
                            price_markup_percentage: 0,
                            is_active: true,
                        });


                        console.log(`Section ${sectionIndex + 1} create response:`, sectionResponse);


                        if (!sectionResponse) {
                            throw new Error(`No response received when creating section ${sectionIndex + 1}`);
                        }


                        if (!sectionResponse.success) {
                            throw new Error(sectionResponse.error || `Failed to create section ${sectionIndex + 1}`);
                        }


                        if (!sectionResponse.data) {
                            throw new Error(`No data returned when creating section ${sectionIndex + 1}`);
                        }


                        sectionId = sectionResponse.data.id;
                        createdSections++;
                    } catch (error: any) {
                        console.error(`Error creating section ${sectionIndex + 1}:`, error);
                        throw new Error(error.message || `Failed to create section ${sectionIndex + 1}`);
                    }
                }


                // Handle Tables for this section (skip if no tables)
                if (sectionConfig.tables.length === 0) {
                    console.log(`[TABLES] Section ${sectionIndex + 1} has no tables, skipping`);
                    continue; // Skip sections without tables
                }


                console.log(`[TABLES] Processing ${sectionConfig.tables.length} table groups for section ${sectionIndex + 1}`);

                for (let tableGroupIndex = 0; tableGroupIndex < sectionConfig.tables.length; tableGroupIndex++) {
                    const tableConfig = sectionConfig.tables[tableGroupIndex];

                    // Check if this table group has existing IDs
                    const existingTableIds = tableConfig.id && tableConfig.id.trim() !== ''
                        ? tableConfig.id.split(',').filter(id => id.trim() !== '')
                        : [];

                    // Filter out empty table numbers
                    const validTableNumbers = tableConfig.table_numbers.filter(num => num.trim() !== '');

                    if (validTableNumbers.length === 0) {
                        console.warn(`[TABLES] Table group ${tableGroupIndex + 1} has no valid table numbers, skipping`);
                        continue;
                    }

                    console.log(`[TABLES] Table group ${tableGroupIndex + 1}:`, {
                        tableNumbers: validTableNumbers,
                        existingIds: existingTableIds,
                        name: tableConfig.name,
                        shape: tableConfig.shape,
                        capacity: tableConfig.capacity
                    });

                    let existingTableIndex = 0;

                    for (let i = 0; i < validTableNumbers.length; i++) {
                        const tableNumberStr = validTableNumbers[i].trim().toUpperCase();

                        if (!tableNumberStr) {
                            continue; // Skip empty table numbers
                        }

                        // Generate table name - use configured name or default
                        const tableName = tableConfig.name
                            ? (validTableNumbers.length > 1 ? `${tableConfig.name} ${i + 1}` : tableConfig.name)
                            : `${tableConfig.shape} Table`;

                        if (existingTableIndex < existingTableIds.length && existingTableIds[existingTableIndex] && existingTableIds[existingTableIndex].trim() !== '') {
                            // Update existing table
                            const existingTableId = existingTableIds[existingTableIndex].trim();
                            console.log(`[TABLES] [UPDATE] Updating table ${tableNumberStr} with ID: ${existingTableId}`);

                            try {
                                const tableResponse = await updateTable(existingTableId, {
                                    table_number: tableNumberStr,
                                    name: tableName || undefined,
                                    capacity: tableConfig.capacity,
                                    min_capacity: Math.max(1, Math.floor(tableConfig.capacity / 2)),
                                    shape: tableConfig.shape,
                                    is_active: true,
                                });

                                console.log(`[TABLES] [UPDATE] Response for table ${tableNumberStr}:`, tableResponse);

                                if (!tableResponse || !tableResponse.success) {
                                    console.warn(`[TABLES] [UPDATE] Failed to update table ${tableNumberStr}:`, tableResponse?.error);
                                    throw new Error(tableResponse?.error || `Failed to update table ${tableNumberStr}`);
                                } else {
                                    updatedTables++;
                                    console.log(`[TABLES] [UPDATE] Successfully updated table ${tableNumberStr}`);
                                }
                            } catch (error: any) {
                                console.error(`[TABLES] [UPDATE] Error updating table ${tableNumberStr}:`, error);
                                throw new Error(error.message || `Failed to update table ${tableNumberStr}`);
                            }
                            existingTableIndex++;
                        } else {
                            // Create new table
                            console.log(`[TABLES] [CREATE] Creating new table ${tableNumberStr} in section ${sectionId}`);

                            try {
                                const tableResponse = await createTable(restaurantId, areaId, sectionId, {
                                    table_number: tableNumberStr,
                                    name: tableName || undefined,
                                    capacity: tableConfig.capacity,
                                    min_capacity: Math.max(1, Math.floor(tableConfig.capacity / 2)),
                                    shape: tableConfig.shape,
                                    status: "AVAILABLE",
                                    is_active: true,
                                });

                                console.log(`[TABLES] [CREATE] Response for table ${tableNumberStr}:`, tableResponse);

                                if (!tableResponse || !tableResponse.success) {
                                    console.warn(`[TABLES] [CREATE] Failed to create table ${tableNumberStr}:`, tableResponse?.error);
                                    throw new Error(tableResponse?.error || `Failed to create table ${tableNumberStr}`);
                                } else {
                                    createdTables++;
                                    console.log(`[TABLES] [CREATE] Successfully created table ${tableNumberStr}`);
                                }
                            } catch (error: any) {
                                console.error(`[TABLES] [CREATE] Error creating table ${tableNumberStr}:`, error);
                                throw new Error(error.message || `Failed to create table ${tableNumberStr}. Table number may already exist.`);
                            }
                        }
                    }
                }


                console.log(`[TABLES] Completed processing tables for section ${sectionIndex + 1}. Updated: ${updatedTables}, Created: ${createdTables}`);
            }


            const sectionSummary = editingAreaId
                ? `${updatedSections} updated, ${createdSections} created`
                : `${createdSections} created`;
            const tableSummary = editingAreaId
                ? `${updatedTables} updated, ${createdTables} created`
                : `${createdTables} created`;


            toast({
                title: "Success",
                description: editingAreaId
                    ? `Area updated! Sections: ${sectionSummary}. Tables: ${tableSummary}.`
                    : `Quick setup completed! Sections: ${sectionSummary}. Tables: ${tableSummary}.`,
            });


            // Redirect to tables management page
            setTimeout(() => {
                navigate("/pos/tables");
            }, 1500);
        } catch (error: any) {
            console.error("Quick setup error:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to complete quick setup",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };


    if (loadingData) {
        return (
            <>
                <div className="flex items-center justify-center h-full">
                    <Loader2 className="w-12 h-12 text-red-500 animate-spin" />
                </div>
            </>
        );
    }


    return (
        <>
            <div className="p-6">
                <div className=" mx-auto">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                                {editingAreaId ? (
                                    <>
                                        <Edit className="w-6 h-6 text-red-500" />
                                        Edit Area - Quick Setup
                                    </>
                                ) : (
                                    <>
                                        <Zap className="w-6 h-6 text-red-500" />
                                        Quick Setup - Tables
                                    </>
                                )}
                            </h2>
                            <p className="text-slate-600 mt-1">
                                {editingAreaId
                                    ? "Edit area and add sections with sequential table numbering"
                                    : "Quickly create areas, sections, and tables with sequential numbering"
                                }
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            onClick={() => navigate("/pos/tables")}
                            className="border-red-200 text-red-600 hover:bg-red-50"
                        >
                            Back to Tables
                        </Button>
                    </div>


                    <form onSubmit={handleSubmit}>
                        {/* Area Configuration */}
                        <Card className="border-red-200 shadow-md mb-6">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Building2 className="w-5 h-5 text-red-500" />
                                    Area Configuration
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="area_name">Area Name *</Label>
                                        <Input
                                            id="area_name"
                                            value={areaData.name}
                                            onChange={(e) => setAreaData({ ...areaData, name: e.target.value })}
                                            placeholder="e.g., Ground Floor"
                                            required
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="area_code">Area Code</Label>
                                        <Input
                                            id="area_code"
                                            value={areaData.code}
                                            onChange={(e) => setAreaData({ ...areaData, code: e.target.value.toUpperCase() })}
                                            placeholder="e.g., GF"
                                            className="uppercase border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2 md:col-span-2">
                                        <Label htmlFor="area_description">Description</Label>
                                        <Textarea
                                            id="area_description"
                                            value={areaData.description}
                                            onChange={(e) => setAreaData({ ...areaData, description: e.target.value })}
                                            placeholder="Optional description"
                                            className="border-slate-200 focus:border-red-400"
                                            rows={2}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="area_floor">Floor Number</Label>
                                        <Input
                                            id="area_floor"
                                            type="number"
                                            value={areaData.floor_number}
                                            onChange={(e) => setAreaData({ ...areaData, floor_number: parseInt(e.target.value) || 0 })}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="area_order">Display Order</Label>
                                        <Input
                                            id="area_order"
                                            type="number"
                                            value={areaData.display_order}
                                            onChange={(e) => setAreaData({ ...areaData, display_order: parseInt(e.target.value) || 0 })}
                                            className="border-slate-200 focus:border-red-400"
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>


                        {/* Sections Configuration */}
                        <div className="space-y-4 mb-6">
                            <div className="flex items-center justify-between">
                                <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                                    <Layers className="w-5 h-5 text-red-500" />
                                    Sections Configuration
                                </h3>
                                <Button
                                    type="button"
                                    onClick={addSection}
                                    variant="outline"
                                    className="border-red-200 text-red-600 hover:bg-red-50"
                                >
                                    <Plus className="w-4 h-4 mr-2" />
                                    Add Section
                                </Button>
                            </div>


                            {sections.map((section, sectionIndex) => {
                                const isExpanded = expandedSection === sectionIndex;
                                const totalTablesInSection = section.tables.reduce((sum, t) => {
                                    return sum + t.table_numbers.filter(num => num.trim() !== '').length;
                                }, 0);


                                return (
                                    <Card key={sectionIndex} className="border-red-200 shadow-md">
                                        <CardHeader>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3 flex-1">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => setExpandedSection(isExpanded ? null : sectionIndex)}
                                                        className="p-1"
                                                    >
                                                        {isExpanded ? (
                                                            <ChevronDown className="w-5 h-5 text-red-500" />
                                                        ) : (
                                                            <ChevronRight className="w-5 h-5 text-red-500" />
                                                        )}
                                                    </Button>
                                                    <div className="flex-1">
                                                        <Input
                                                            value={section.name}
                                                            onChange={(e) => updateSection(sectionIndex, { name: e.target.value })}
                                                            placeholder={`Section ${sectionIndex + 1} Name *`}
                                                            className="border-slate-200 focus:border-red-400 font-semibold"
                                                            required
                                                        />
                                                    </div>
                                                    <Input
                                                        value={section.code}
                                                        onChange={(e) => updateSection(sectionIndex, { code: e.target.value.toUpperCase() })}
                                                        placeholder="Code"
                                                        className="w-24 uppercase border-slate-200 focus:border-red-400"
                                                    />
                                                    <Badge className="bg-red-500 text-white">
                                                        {totalTablesInSection} tables
                                                    </Badge>
                                                </div>
                                                <div className="flex gap-2">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => removeSection(sectionIndex)}
                                                        className="text-red-600 hover:text-red-700"
                                                        disabled={sections.length === 1}
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                        </CardHeader>


                                        {isExpanded && (
                                            <CardContent>
                                                <div className="space-y-4">
                                                    {/* Section Settings */}
                                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-red-50 rounded-lg">
                                                        <div className="flex items-center justify-between">
                                                            <Label htmlFor={`section_ac_${sectionIndex}`}>Air Conditioned</Label>
                                                            <Switch
                                                                id={`section_ac_${sectionIndex}`}
                                                                checked={section.is_ac}
                                                                onCheckedChange={(checked) => updateSection(sectionIndex, { is_ac: checked })}
                                                            />
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <Label htmlFor={`section_smoking_${sectionIndex}`}>Smoking Allowed</Label>
                                                            <Switch
                                                                id={`section_smoking_${sectionIndex}`}
                                                                checked={section.is_smoking_allowed}
                                                                onCheckedChange={(checked) => updateSection(sectionIndex, { is_smoking_allowed: checked })}
                                                            />
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <Label htmlFor={`section_outdoor_${sectionIndex}`}>Outdoor</Label>
                                                            <Switch
                                                                id={`section_outdoor_${sectionIndex}`}
                                                                checked={section.is_outdoor}
                                                                onCheckedChange={(checked) => updateSection(sectionIndex, { is_outdoor: checked })}
                                                            />
                                                        </div>
                                                    </div>


                                                    {/* Tables Configuration */}
                                                    <div>
                                                        <div className="flex items-center justify-between mb-3">
                                                            <Label className="text-sm font-semibold">Table Configurations</Label>
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => addTableToSection(sectionIndex)}
                                                                className="border-red-200 text-red-600 hover:bg-red-50"
                                                            >
                                                                <Plus className="w-3 h-3 mr-1" />
                                                                Add Table Group
                                                            </Button>
                                                        </div>


                                                        {section.tables.length === 0 ? (
                                                            <div className="text-center py-8 text-slate-500 border-2 border-dashed border-slate-200 rounded-lg">
                                                                <Table className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                                                                <p className="text-sm mb-3">No tables configured</p>
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => addTableToSection(sectionIndex)}
                                                                    className="border-red-200 text-red-600 hover:bg-red-50"
                                                                >
                                                                    <Plus className="w-3 h-3 mr-1" />
                                                                    Add Table Group
                                                                </Button>
                                                            </div>
                                                        ) : (
                                                            <div className="space-y-3">
                                                                {section.tables.map((table, tableIndex) => {
                                                                    return (
                                                                        <Card key={tableIndex} className="border-slate-200 bg-white">
                                                                            <CardContent className="p-4">
                                                                                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
                                                                                    <div className="space-y-1">
                                                                                        <Label className="text-xs">Table Name (Optional)</Label>
                                                                                        <Input
                                                                                            value={table.name || ''}
                                                                                            onChange={(e) => {
                                                                                                updateTableInSection(sectionIndex, tableIndex, {
                                                                                                    name: e.target.value.trim() || undefined
                                                                                                });
                                                                                            }}
                                                                                            placeholder={`${table.shape} Table`}
                                                                                            className="border-slate-200 focus:border-red-400"
                                                                                        />
                                                                                    </div>
                                                                                    <div className="space-y-1">
                                                                                        <Label className="text-xs">Shape</Label>
                                                                                        <Select
                                                                                            value={table.shape}
                                                                                            onValueChange={(value: any) => updateTableInSection(sectionIndex, tableIndex, { shape: value })}
                                                                                        >
                                                                                            <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                                                                <SelectValue />
                                                                                            </SelectTrigger>
                                                                                            <SelectContent>
                                                                                                <SelectItem value="ROUND">Round</SelectItem>
                                                                                                <SelectItem value="RECTANGULAR">Rectangular</SelectItem>
                                                                                                <SelectItem value="SQUARE">Square</SelectItem>
                                                                                                <SelectItem value="OVAL">Oval</SelectItem>
                                                                                            </SelectContent>
                                                                                        </Select>
                                                                                    </div>
                                                                                    <div className="space-y-1">
                                                                                        <Label className="text-xs">Capacity *</Label>
                                                                                        <Input
                                                                                            type="number"
                                                                                            value={table.capacity}
                                                                                            onChange={(e) => updateTableInSection(sectionIndex, tableIndex, { capacity: parseInt(e.target.value) || 4 })}
                                                                                            className="border-slate-200 focus:border-red-400"
                                                                                            min="1"
                                                                                            required
                                                                                        />
                                                                                    </div>
                                                                                    <div className="space-y-1 flex items-end">
                                                                                        <Button
                                                                                            type="button"
                                                                                            variant="outline"
                                                                                            size="sm"
                                                                                            onClick={() => removeTableFromSection(sectionIndex, tableIndex)}
                                                                                            className="text-red-600 hover:text-red-700 w-full"
                                                                                        >
                                                                                            <Trash2 className="w-4 h-4 mr-1" />
                                                                                            Remove Group
                                                                                        </Button>
                                                                                    </div>
                                                                                </div>

                                                                                {/* Table Numbers Input */}
                                                                                <div className="space-y-2">
                                                                                    <div className="flex items-center justify-between">
                                                                                        <Label className="text-xs font-semibold">Table Numbers * (Enter manually, e.g., T1, T2, VIP1)</Label>
                                                                                        <Button
                                                                                            type="button"
                                                                                            variant="outline"
                                                                                            size="sm"
                                                                                            onClick={() => addTableNumberToGroup(sectionIndex, tableIndex)}
                                                                                            className="text-xs border-red-200 text-red-600 hover:bg-red-50"
                                                                                        >
                                                                                            <Plus className="w-3 h-3 mr-1" />
                                                                                            Add Table Number
                                                                                        </Button>
                                                                                    </div>
                                                                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                                                                                        {table.table_numbers.map((tableNumber, numberIndex) => (
                                                                                            <div key={numberIndex} className="flex gap-1">
                                                                                                <Input
                                                                                                    value={tableNumber}
                                                                                                    onChange={(e) => updateTableNumber(sectionIndex, tableIndex, numberIndex, e.target.value)}
                                                                                                    placeholder="e.g., T1"
                                                                                                    className="border-slate-200 focus:border-red-400 text-sm"
                                                                                                    required
                                                                                                />
                                                                                                {table.table_numbers.length > 1 && (
                                                                                                    <Button
                                                                                                        type="button"
                                                                                                        variant="ghost"
                                                                                                        size="sm"
                                                                                                        onClick={() => removeTableNumberFromGroup(sectionIndex, tableIndex, numberIndex)}
                                                                                                        className="h-9 w-9 p-0 text-red-600 hover:text-red-700"
                                                                                                    >
                                                                                                        <X className="w-4 h-4" />
                                                                                                    </Button>
                                                                                                )}
                                                                                            </div>
                                                                                        ))}
                                                                                    </div>
                                                                                    {table.table_numbers.length === 0 && (
                                                                                        <p className="text-xs text-red-600">At least one table number is required</p>
                                                                                    )}
                                                                                </div>
                                                                            </CardContent>
                                                                        </Card>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </CardContent>
                                        )}
                                    </Card>
                                );
                            })}
                        </div>


                        {/* Summary */}
                        <Card className="border-red-200 shadow-md mb-6 bg-red-50">
                            <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-slate-600">Total Sections:</p>
                                        <p className="text-2xl font-bold text-slate-800">{sections.length}</p>
                                    </div>
                                    <div>
                                        <p className="text-sm text-slate-600">Total Tables:</p>
                                        <p className="text-2xl font-bold text-red-600">{calculateTotalTables()}</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>


                        {/* Submit Button */}
                        <div className="flex justify-end gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => navigate("/pos/tables")}
                                className="border-red-200 text-red-600 hover:bg-red-50"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={loading || sections.length === 0}
                                className="bg-red-500 hover:bg-red-600 text-white"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        {editingAreaId ? "Updating..." : "Creating..."}
                                    </>
                                ) : (
                                    <>
                                        <Save className="w-4 h-4 mr-2" />
                                        {editingAreaId ? "Update" : "Create All"} ({sections.length} sections, {calculateTotalTables()} tables)
                                    </>
                                )}
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
};


export default TablesQuickSetup;





