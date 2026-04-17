import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
    ChefHat, Loader2, Save, X, CheckSquare, Square, ChevronDown, ChevronRight,
    Building2, Search, Filter
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
    getMenuCategories,
    getMenuItems,
    updateMenuItem,
    bulkUpdateDepartmentAssignments,
    getKitchenDepartments,
    MenuCategory,
    MenuItem,
    KitchenDepartment,
} from "@/services/posApi";
import { Checkbox } from "@/components/ui/checkbox";

// Component for category department checkbox with indeterminate support
const CategoryDepartmentCheckbox = ({
    categoryId,
    departmentId,
    departmentName,
    isFullyAssigned,
    isPartiallyAssigned,
    onToggle
}: {
    categoryId: string;
    departmentId: string;
    departmentName: string;
    isFullyAssigned: boolean;
    isPartiallyAssigned: boolean;
    onToggle: (checked: boolean) => void;
}) => {
    const checkboxRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (checkboxRef.current) {
            const input = checkboxRef.current.querySelector('input[type="checkbox"]') as HTMLInputElement;
            if (input) {
                input.indeterminate = isPartiallyAssigned && !isFullyAssigned;
            }
        }
    }, [isFullyAssigned, isPartiallyAssigned]);

    return (
        <div className="flex items-center space-x-2">
            <Checkbox
                ref={checkboxRef}
                checked={isFullyAssigned}
                onCheckedChange={(checked) => onToggle(checked === true)}
                onClick={(e) => e.stopPropagation()}
                className="w-4 h-4"
            />
            <Label className="text-sm font-medium text-slate-700 cursor-pointer flex-1">
                {departmentName}
            </Label>
        </div>
    );
};

const DepartmentAssignment = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    // Data
    const [categories, setCategories] = useState<MenuCategory[]>([]);
    const [items, setItems] = useState<MenuItem[]>([]);
    const [departments, setDepartments] = useState<KitchenDepartment[]>([]);

    // UI State
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");

    // Assignment state: item_id -> department_ids[]
    const [assignments, setAssignments] = useState<Record<string, string[]>>({});
    const [originalAssignments, setOriginalAssignments] = useState<Record<string, string[]>>({});
    const [hasChanges, setHasChanges] = useState(false);

    const loadData = useCallback(async () => {
        try {
            setLoading(true);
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

            const [categoriesResponse, itemsResponse, departmentsResponse] = await Promise.all([
                getMenuCategories(restaurantData.id),
                getMenuItems(restaurantData.id),
                getKitchenDepartments(restaurantData.id),
            ]);

            if (categoriesResponse.success && categoriesResponse.data) {
                const sortedCategories = [...categoriesResponse.data].sort((a, b) => a.display_order - b.display_order);
                setCategories(sortedCategories);
            }
            if (itemsResponse.success && itemsResponse.data) {
                setItems(itemsResponse.data);
                // Initialize assignments from existing data
                const initialAssignments: Record<string, string[]> = {};
                itemsResponse.data.forEach((item: MenuItem) => {
                    const deptIds = item.department_ids || (item.department_id ? [item.department_id] : []);
                    // Sort department IDs for consistent comparison
                    initialAssignments[item.id] = [...deptIds].sort();
                });
                setAssignments(initialAssignments);
                setOriginalAssignments(JSON.parse(JSON.stringify(initialAssignments))); // Deep copy for comparison
            }
            if (departmentsResponse.success && departmentsResponse.data) {
                setDepartments(departmentsResponse.data);
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to load data";
            console.error("Error loading data:", error);
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [navigate, toast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Auto-expand categories when search query matches items in them
    useEffect(() => {
        if (!searchQuery.trim()) return;

        const searchLower = searchQuery.toLowerCase().trim();
        const newExpanded = new Set<string>();

        categories.forEach(category => {
            // Skip if category filter is active and doesn't match
            if (selectedCategoryFilter !== "all" && category.id !== selectedCategoryFilter) return;

            const categoryItems = items.filter(item => item.category_id === category.id);

            // Check if category matches
            const matchesCategory = category.name.toLowerCase().includes(searchLower);

            // Check if any items match
            const hasMatchingItems = categoryItems.some(item => {
                const itemNameMatch = item.name.toLowerCase().includes(searchLower);
                const itemDescMatch = item.description?.toLowerCase().includes(searchLower) || false;
                const itemDeptIds = assignments[item.id] || [];
                const matchesDept = itemDeptIds.some(deptId => {
                    const dept = departments.find(d => d.id === deptId);
                    return dept?.name.toLowerCase().includes(searchLower);
                });
                return itemNameMatch || itemDescMatch || matchesDept;
            });

            if (matchesCategory || hasMatchingItems) {
                newExpanded.add(category.id);
            }
        });

        // Merge with existing expanded categories to preserve manually expanded ones
        setExpandedCategories(prev => {
            const merged = new Set(prev);
            newExpanded.forEach(id => merged.add(id));
            return merged;
        });
    }, [searchQuery, selectedCategoryFilter, categories, items, departments, assignments]);

    const toggleCategoryExpanded = (categoryId: string) => {
        const newExpanded = new Set(expandedCategories);
        if (newExpanded.has(categoryId)) {
            newExpanded.delete(categoryId);
        } else {
            newExpanded.add(categoryId);
        }
        setExpandedCategories(newExpanded);
    };

    const getItemsForCategory = (categoryId: string) => {
        return items
            .filter(item => item.category_id === categoryId)
            .sort((a, b) => a.display_order - b.display_order);
    };

    // Helper function to compare two department ID arrays (sorted)
    const arraysEqual = (a: string[], b: string[]): boolean => {
        if (a.length !== b.length) return false;
        const sortedA = [...a].sort();
        const sortedB = [...b].sort();
        return sortedA.every((val, idx) => val === sortedB[idx]);
    };

    // Helper function to check if there are any changes
    const checkForChanges = (newAssignments: Record<string, string[]>): boolean => {
        for (const itemId in newAssignments) {
            const original = originalAssignments[itemId] || [];
            const current = newAssignments[itemId] || [];
            if (!arraysEqual([...original].sort(), [...current].sort())) {
                return true;
            }
        }
        // Also check for items that might have been removed
        for (const itemId in originalAssignments) {
            if (!(itemId in newAssignments)) {
                return true;
            }
        }
        return false;
    };

    const toggleItemDepartment = (itemId: string, departmentId: string) => {
        setAssignments(prev => {
            const current = prev[itemId] || [];
            const updated = current.includes(departmentId)
                ? current.filter(id => id !== departmentId)
                : [...current, departmentId];
            const newAssignments = { ...prev, [itemId]: updated };
            setHasChanges(checkForChanges(newAssignments));
            return newAssignments;
        });
    };

    const toggleCategoryAllDepartments = (categoryId: string, assign: boolean) => {
        const categoryItems = getItemsForCategory(categoryId);
        setAssignments(prev => {
            const updated = { ...prev };
            categoryItems.forEach(item => {
                if (assign) {
                    // Assign all departments to all items in category
                    updated[item.id] = departments.map(d => d.id);
                } else {
                    // Remove all departments from all items in category
                    updated[item.id] = [];
                }
            });
            setHasChanges(checkForChanges(updated));
            return updated;
        });
    };

    // Toggle a specific department for all items in a category
    const toggleCategoryDepartment = (categoryId: string, departmentId: string, assign: boolean) => {
        const categoryItems = getItemsForCategory(categoryId);
        setAssignments(prev => {
            const updated = { ...prev };
            categoryItems.forEach(item => {
                const currentDepts = updated[item.id] || [];
                if (assign) {
                    // Add department if not already present
                    if (!currentDepts.includes(departmentId)) {
                        updated[item.id] = [...currentDepts, departmentId];
                    }
                } else {
                    // Remove department if present
                    updated[item.id] = currentDepts.filter(id => id !== departmentId);
                }
            });
            setHasChanges(checkForChanges(updated));
            return updated;
        });
    };

    const toggleAllCategoriesAllDepartments = (assign: boolean) => {
        setAssignments(prev => {
            const updated = { ...prev };
            items.forEach(item => {
                if (assign) {
                    updated[item.id] = departments.map(d => d.id);
                } else {
                    updated[item.id] = [];
                }
            });
            setHasChanges(checkForChanges(updated));
            return updated;
        });
    };

    const isItemAssignedToDepartment = (itemId: string, departmentId: string) => {
        return (assignments[itemId] || []).includes(departmentId);
    };

    const isCategoryFullyAssigned = (categoryId: string, departmentId: string) => {
        const categoryItems = getItemsForCategory(categoryId);
        if (categoryItems.length === 0) return false;
        return categoryItems.every(item => isItemAssignedToDepartment(item.id, departmentId));
    };

    const isCategoryPartiallyAssigned = (categoryId: string, departmentId: string) => {
        const categoryItems = getItemsForCategory(categoryId);
        if (categoryItems.length === 0) return false;
        const assignedCount = categoryItems.filter(item => isItemAssignedToDepartment(item.id, departmentId)).length;
        return assignedCount > 0 && assignedCount < categoryItems.length;
    };

    const isAllCategoriesFullyAssigned = (departmentId: string) => {
        return items.every(item => isItemAssignedToDepartment(item.id, departmentId));
    };

    // Get all departments assigned to a category (including partial assignments)
    const getCategoryAssignedDepartments = (categoryId: string) => {
        const categoryItems = getItemsForCategory(categoryId);
        if (categoryItems.length === 0) return [];

        return departments.map(dept => {
            const assignedItems = categoryItems.filter(item => isItemAssignedToDepartment(item.id, dept.id));
            const isFullyAssigned = assignedItems.length === categoryItems.length;
            const isPartiallyAssigned = assignedItems.length > 0 && assignedItems.length < categoryItems.length;

            return {
                ...dept,
                isFullyAssigned,
                isPartiallyAssigned,
                assignedCount: assignedItems.length,
                totalCount: categoryItems.length
            };
        }).filter(dept => dept.isFullyAssigned || dept.isPartiallyAssigned);
    };

    const handleSave = async () => {
        if (!restaurantId) return;

        setSaving(true);
        try {
            // Only prepare assignments for items that have actually changed
            const changedAssignments: Array<{ item_id: string; department_ids: string[] }> = [];

            Object.entries(assignments).forEach(([itemId, departmentIds]) => {
                const originalDeptIds = originalAssignments[itemId] || [];
                const currentDeptIds = departmentIds || [];

                // Compare sorted arrays to check if assignment changed
                if (!arraysEqual(originalDeptIds, currentDeptIds)) {
                    changedAssignments.push({
                        item_id: itemId,
                        department_ids: currentDeptIds,
                    });
                }
            });

            // If no changes, show message and return
            if (changedAssignments.length === 0) {
                toast({
                    title: "No Changes",
                    description: "No department assignments were modified",
                });
                setSaving(false);
                return;
            }

            // Use single bulk update API call for only changed items
            const response = await bulkUpdateDepartmentAssignments(restaurantId, changedAssignments);

            if (response.success) {
                toast({
                    title: "Success",
                    description: `Department assignments updated for ${response.data?.successful || changedAssignments.length} item${response.data?.successful !== 1 ? 's' : ''}${response.data?.failed ? ` (${response.data.failed} errors)` : ''}`,
                });

                // Update original assignments to reflect the saved state
                const updatedOriginals = { ...originalAssignments };
                changedAssignments.forEach(({ item_id, department_ids }) => {
                    updatedOriginals[item_id] = [...department_ids].sort();
                });
                setOriginalAssignments(updatedOriginals);

                setHasChanges(false);
                await loadData(); // Reload to get updated data
            } else {
                throw new Error(response.error || "Failed to save assignments");
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : "Failed to save assignments";
            toast({ title: "Error", description: errorMessage, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    // Filter categories and items based on search
    const filteredCategories = categories.filter(cat => {
        // Apply category filter first
        if (selectedCategoryFilter !== "all" && cat.id !== selectedCategoryFilter) return false;

        // If no search query, return all categories
        if (!searchQuery.trim()) return true;

        const searchLower = searchQuery.toLowerCase().trim();
        const categoryItems = getItemsForCategory(cat.id);

        // Check if category name matches
        const matchesCategory = cat.name.toLowerCase().includes(searchLower);

        // Check if any item name or description matches
        const matchesItems = categoryItems.some(item => {
            const itemNameMatch = item.name.toLowerCase().includes(searchLower);
            const itemDescMatch = item.description?.toLowerCase().includes(searchLower) || false;
            return itemNameMatch || itemDescMatch;
        });

        // Check if any assigned department name matches
        const matchesDepartments = categoryItems.some(item => {
            const itemDeptIds = assignments[item.id] || [];
            return itemDeptIds.some(deptId => {
                const dept = departments.find(d => d.id === deptId);
                return dept?.name.toLowerCase().includes(searchLower);
            });
        });

        return matchesCategory || matchesItems || matchesDepartments;
    });

    const getFilteredItemsForCategory = (categoryId: string) => {
        const categoryItems = getItemsForCategory(categoryId);

        // If no search query, return all items
        if (!searchQuery.trim()) return categoryItems;

        const searchLower = searchQuery.toLowerCase().trim();

        return categoryItems.filter(item => {
            // Check item name
            const itemNameMatch = item.name.toLowerCase().includes(searchLower);

            // Check item description
            const itemDescMatch = item.description?.toLowerCase().includes(searchLower) || false;

            // Check assigned departments
            const itemDeptIds = assignments[item.id] || [];
            const matchesDept = itemDeptIds.some(deptId => {
                const dept = departments.find(d => d.id === deptId);
                return dept?.name.toLowerCase().includes(searchLower);
            });

            return itemNameMatch || itemDescMatch || matchesDept;
        });
    };

    if (loading) {
        return (
            <>
                <div className="flex items-center justify-center h-full">
                    <Loader2 className="h-8 w-8 animate-spin text-red-500" />
                    <p className="ml-2 text-slate-600">Loading departments and menu...</p>
                </div>
            </>
        );
    }

    return (
        <>
            <div className="p-6">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                            <ChefHat className="w-6 h-6 text-red-500" />
                            Assign Departments to Menu Items
                        </h2>
                        <p className="text-sm text-slate-500 mt-1">
                            Select departments for each menu item. Items can belong to multiple departments.
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        {hasChanges && (
                            <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-300">
                                Unsaved changes
                            </Badge>
                        )}
                        <Button
                            onClick={handleSave}
                            disabled={!hasChanges || saving}
                            className="bg-green-500 hover:bg-green-600 text-white"
                        >
                            {saving ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <Save className="w-4 h-4 mr-2" />
                                    Save All Changes
                                </>
                            )}
                        </Button>
                    </div>
                </div>

                {/* Filters */}
                <Card className="mb-6 border-slate-200">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-4">
                            <div className="flex-1">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
                                    <Input
                                        placeholder="Search categories, items, descriptions, or departments..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="pl-10 pr-10"
                                    />
                                    {searchQuery && (
                                        <button
                                            onClick={() => setSearchQuery("")}
                                            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                                            title="Clear search"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="w-64">
                                <select
                                    value={selectedCategoryFilter}
                                    onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                                >
                                    <option value="all">All Categories</option>
                                    {categories.map(cat => (
                                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* All Categories Section */}
                <Card className="mb-4 border-slate-200">
                    <CardHeader className="bg-gradient-to-r from-red-50 to-red-100 border-b">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <Checkbox
                                    checked={departments.length > 0 && departments.every(dept => isAllCategoriesFullyAssigned(dept.id))}
                                    onCheckedChange={(checked) => toggleAllCategoriesAllDepartments(checked === true)}
                                    className="w-5 h-5"
                                />
                                <CardTitle className="text-lg font-bold text-slate-800">
                                    All Categories ({categories.length} Categories, {items.length} Items)
                                </CardTitle>
                            </div>
                            <Badge variant="secondary" className="bg-white">
                                {Object.values(assignments).flat().length} assignments
                            </Badge>
                        </div>
                        <p className="text-xs text-slate-600 mt-2">
                            Selecting All Categories will assign all existing and future categories to the selected departments.
                        </p>
                    </CardHeader>
                    <CardContent className="p-0">
                        {/* Department checkboxes for All Categories */}
                        <div className="p-4 bg-slate-50 border-b">
                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                                {departments.map(dept => (
                                    <div key={dept.id} className="flex items-center space-x-2">
                                        <Checkbox
                                            checked={isAllCategoriesFullyAssigned(dept.id)}
                                            onCheckedChange={(checked) => toggleAllCategoriesAllDepartments(checked === true)}
                                            className="w-4 h-4"
                                        />
                                        <Label className="text-sm font-medium text-slate-700 cursor-pointer flex-1">
                                            {dept.name}
                                        </Label>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Search Results Info */}
                {searchQuery.trim() && (
                    <Card className="mb-4 border-blue-200 bg-blue-50">
                        <CardContent className="p-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Search className="w-4 h-4 text-blue-600" />
                                    <span className="text-sm font-medium text-blue-800">
                                        Found {filteredCategories.length} categor{filteredCategories.length !== 1 ? 'ies' : 'y'}
                                        {filteredCategories.reduce((total, cat) => total + getFilteredItemsForCategory(cat.id).length, 0) > 0 && (
                                            <span className="ml-1">
                                                with {filteredCategories.reduce((total, cat) => total + getFilteredItemsForCategory(cat.id).length, 0)} matching item{filteredCategories.reduce((total, cat) => total + getFilteredItemsForCategory(cat.id).length, 0) !== 1 ? 's' : ''}
                                            </span>
                                        )}
                                    </span>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setSearchQuery("")}
                                    className="h-7 px-2 text-xs text-blue-700 hover:text-blue-900 hover:bg-blue-100"
                                >
                                    Clear
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Categories List */}
                <div className="space-y-3">
                    {filteredCategories.length === 0 ? (
                        <Card className="border-slate-200">
                            <CardContent className="p-8 text-center text-slate-500">
                                <Search className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                                <p className="text-base font-medium mb-1">No results found</p>
                                <p className="text-sm">Try adjusting your search or category filter</p>
                            </CardContent>
                        </Card>
                    ) : (
                        filteredCategories.map((category) => {
                            const categoryItems = getFilteredItemsForCategory(category.id);
                            const isExpanded = expandedCategories.has(category.id);
                            const assignedCount = categoryItems.filter(item =>
                                (assignments[item.id] || []).length > 0
                            ).length;
                            const categoryAssignedDepartments = getCategoryAssignedDepartments(category.id);

                            // Get default department from category
                            const defaultDepartment = category.department_id
                                ? departments.find(dept => dept.id === category.department_id)
                                : null;

                            return (
                                <Card key={category.id} className="border-slate-200">
                                    {/* Category Header */}
                                    <CardHeader
                                        className={`cursor-pointer transition-colors ${isExpanded
                                            ? 'bg-gradient-to-r from-slate-50 to-white border-b-2 border-slate-200'
                                            : 'bg-white hover:bg-slate-50'
                                            }`}
                                        onClick={() => toggleCategoryExpanded(category.id)}
                                    >
                                        <div className="space-y-3">
                                            {/* Top Row: Category Name and Controls */}
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3 flex-1">
                                                    <div className="flex items-center gap-2">
                                                        {isExpanded ? (
                                                            <ChevronDown className="w-5 h-5 text-red-500 transition-transform" />
                                                        ) : (
                                                            <ChevronRight className="w-5 h-5 text-slate-400 transition-transform" />
                                                        )}
                                                        <Checkbox
                                                            checked={departments.length > 0 && departments.every(dept => isCategoryFullyAssigned(category.id, dept.id))}
                                                            onCheckedChange={(checked) => toggleCategoryAllDepartments(category.id, checked === true)}
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="w-5 h-5"
                                                        />
                                                    </div>
                                                    <div className="flex items-center gap-3 flex-1">
                                                        <CardTitle className="text-base font-bold text-slate-800">
                                                            {category.name}
                                                        </CardTitle>
                                                        <div className="flex items-center gap-2">
                                                            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300">
                                                                {categoryItems.length} item{categoryItems.length !== 1 ? 's' : ''}
                                                            </Badge>
                                                            {assignedCount > 0 && (
                                                                <Badge variant="secondary" className="bg-green-100 text-green-700 border-green-300">
                                                                    {assignedCount} assigned
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Default Department from Category */}
                                            {defaultDepartment && (
                                                <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                                                    <div className="flex items-center gap-2 flex-shrink-0">
                                                        <Building2 className="w-4 h-4 text-purple-500" />
                                                        <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                                            Default Department:
                                                        </span>
                                                    </div>
                                                    <Badge
                                                        className="bg-purple-100 text-purple-700 border-purple-300 font-semibold"
                                                    >
                                                        {defaultDepartment.name}
                                                    </Badge>
                                                </div>
                                            )}

                                            {/* Department Assignment Display (Item-level assignments) */}
                                            {categoryAssignedDepartments.length > 0 && (
                                                <div className="flex items-start gap-2 pt-2 border-t border-slate-200">
                                                    <div className="flex items-center gap-2 flex-shrink-0 pt-0.5">
                                                        <ChefHat className="w-4 h-4 text-red-500" />
                                                        <span className="text-xs font-semibold text-slate-600">Item Departments:</span>
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-2 flex-1">
                                                        {categoryAssignedDepartments.map(dept => (
                                                            <Badge
                                                                key={dept.id}
                                                                className={`transition-colors ${dept.isFullyAssigned
                                                                    ? 'bg-green-100 text-green-700 border-green-300'
                                                                    : 'bg-yellow-100 text-yellow-700 border-yellow-300'
                                                                    }`}
                                                                title={dept.isFullyAssigned
                                                                    ? `All ${dept.totalCount} items assigned`
                                                                    : `${dept.assignedCount} of ${dept.totalCount} items assigned`}
                                                            >
                                                                {dept.name}
                                                                {!dept.isFullyAssigned && (
                                                                    <span className="ml-1 text-xs opacity-75">
                                                                        ({dept.assignedCount}/{dept.totalCount})
                                                                    </span>
                                                                )}
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </CardHeader>

                                    {/* Category Departments and Items */}
                                    {isExpanded && (
                                        <CardContent className="p-0">
                                            {/* Department Assignment Section */}
                                            <div className="p-4 bg-gradient-to-r from-slate-50 to-white border-b border-slate-200">
                                                <div className="mb-3">
                                                    <Label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                                        Assign to All Items in Category
                                                    </Label>
                                                </div>
                                                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                                                    {departments.map(dept => {
                                                        const isFullyAssigned = isCategoryFullyAssigned(category.id, dept.id);
                                                        const isPartiallyAssigned = isCategoryPartiallyAssigned(category.id, dept.id);

                                                        return (
                                                            <div
                                                                key={dept.id}
                                                                className={`p-2 rounded-lg border transition-all ${isFullyAssigned
                                                                    ? 'bg-green-50 border-green-300'
                                                                    : isPartiallyAssigned
                                                                        ? 'bg-yellow-50 border-yellow-300'
                                                                        : 'bg-white border-slate-200 hover:border-slate-300'
                                                                    }`}
                                                            >
                                                                <CategoryDepartmentCheckbox
                                                                    categoryId={category.id}
                                                                    departmentId={dept.id}
                                                                    departmentName={dept.name}
                                                                    isFullyAssigned={isFullyAssigned}
                                                                    isPartiallyAssigned={isPartiallyAssigned}
                                                                    onToggle={(checked) => toggleCategoryDepartment(category.id, dept.id, checked)}
                                                                />
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            {/* Items List */}
                                            <div className="bg-white">
                                                {categoryItems.length === 0 ? (
                                                    <div className="p-8 text-center">
                                                        <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                                                        <p className="text-sm text-slate-500 italic">
                                                            No items found in this category.
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <div className="divide-y divide-slate-100">
                                                        {categoryItems.map((item, index) => {
                                                            const itemDeptIds = assignments[item.id] || [];
                                                            const hasOtherPrinter = false; // Can be enhanced to check if assigned to different printer

                                                            return (
                                                                <div
                                                                    key={item.id}
                                                                    className={`p-4 hover:bg-slate-50 transition-colors ${hasOtherPrinter
                                                                        ? 'bg-yellow-50'
                                                                        : 'bg-white'
                                                                        }`}
                                                                >
                                                                    <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                                                                        {/* Item Info Section */}
                                                                        <div className="flex items-start gap-3 flex-1 min-w-0">
                                                                            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center mt-0.5">
                                                                                <span className="text-xs font-semibold text-slate-600">
                                                                                    {index + 1}
                                                                                </span>
                                                                            </div>
                                                                            <div className="flex-1 min-w-0">
                                                                                <div className="flex items-center gap-2 flex-wrap">
                                                                                    <h4 className="font-semibold text-slate-900 text-sm">
                                                                                        {item.name}
                                                                                    </h4>
                                                                                    {itemDeptIds.length > 0 && (
                                                                                        <Badge
                                                                                            variant="secondary"
                                                                                            className="text-xs bg-green-100 text-green-700 border-green-300"
                                                                                        >
                                                                                            {itemDeptIds.length} dept{itemDeptIds.length > 1 ? 's' : ''}
                                                                                        </Badge>
                                                                                    )}
                                                                                    {itemDeptIds.length === 0 && (
                                                                                        <Badge
                                                                                            variant="outline"
                                                                                            className="text-xs text-slate-400 border-slate-200"
                                                                                        >
                                                                                            No departments
                                                                                        </Badge>
                                                                                    )}
                                                                                </div>
                                                                                {item.description && (
                                                                                    <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                                                                                        {item.description}
                                                                                    </p>
                                                                                )}
                                                                                {hasOtherPrinter && (
                                                                                    <p className="text-xs text-yellow-600 mt-1 flex items-center gap-1">
                                                                                        <span>⚠️</span>
                                                                                        Note: Assigned to different department
                                                                                    </p>
                                                                                )}
                                                                            </div>
                                                                        </div>

                                                                        {/* Department Checkboxes Section */}
                                                                        <div className="lg:w-auto w-full">
                                                                            <div className="flex flex-wrap gap-3 lg:justify-end">
                                                                                {departments.map(dept => {
                                                                                    const isAssigned = isItemAssignedToDepartment(item.id, dept.id);
                                                                                    return (
                                                                                        <div
                                                                                            key={dept.id}
                                                                                            className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-all cursor-pointer ${isAssigned
                                                                                                ? 'bg-green-50 border-green-300'
                                                                                                : 'bg-white border-slate-200 hover:border-slate-300'
                                                                                                }`}
                                                                                            onClick={() => toggleItemDepartment(item.id, dept.id)}
                                                                                        >
                                                                                            <Checkbox
                                                                                                checked={isAssigned}
                                                                                                onCheckedChange={() => toggleItemDepartment(item.id, dept.id)}
                                                                                                onClick={(e) => e.stopPropagation()}
                                                                                                className="w-4 h-4"
                                                                                            />
                                                                                            <Label className="text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                                                                                                {dept.name}
                                                                                            </Label>
                                                                                        </div>
                                                                                    );
                                                                                })}
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        </CardContent>
                                    )}
                                </Card>
                            );
                        })
                    )}
                </div>

                {/* Footer Note */}
                <Card className="mt-6 border-yellow-200 bg-yellow-50">
                    <CardContent className="p-4">
                        <p className="text-sm text-yellow-800">
                            <strong>Note:</strong> Items can belong to multiple departments. When an order is placed, KOTs will be printed to all departments that the items belong to.
                        </p>
                    </CardContent>
                </Card>
            </div>
        </>
    );
};

export default DepartmentAssignment;

