/**
 * Print Templates Management Page
 * 
 * Admin interface for managing KOT and Bill print templates.
 */

import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Plus, Edit, Trash2, Copy, Star, Loader2, Printer, Eye, Settings2 } from "lucide-react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    getPrintTemplates,
    getPrintTemplateById,
    createPrintTemplate,
    updatePrintTemplate,
    deletePrintTemplate,
    setDefaultTemplate,
    duplicatePrintTemplate,
    PrintTemplate,
    PrintTemplateConfig,
    DEFAULT_KOT_CONFIG,
    DEFAULT_BILL_CONFIG,
} from "@/services/printTemplateApi";

// Template type labels
const templateTypeLabels = {
    KOT: "Kitchen Order Ticket",
    BILL: "Bill / Invoice",
    REPORT: "Report"
};

const PrintTemplates = () => {
    const navigate = useNavigate();
    const { toast } = useToast();

    // State
    const [restaurant, setRestaurant] = useState<any>(null);
    const [templates, setTemplates] = useState<PrintTemplate[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [activeTab, setActiveTab] = useState<'KOT' | 'BILL'>('KOT');

    // Dialog states
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);
    const [editingTemplate, setEditingTemplate] = useState<PrintTemplate | null>(null);
    const [deletingTemplate, setDeletingTemplate] = useState<PrintTemplate | null>(null);
    const [previewTemplate, setPreviewTemplate] = useState<PrintTemplate | null>(null);

    // Form state
    const [formData, setFormData] = useState<{
        name: string;
        description: string;
        template_type: 'KOT' | 'BILL';
        paper_width: 58 | 80;
        is_active: boolean;
        template_config: PrintTemplateConfig;
    }>({
        name: '',
        description: '',
        template_type: 'KOT',
        paper_width: 80,
        is_active: true,
        template_config: DEFAULT_KOT_CONFIG
    });

    // Load restaurant and templates
    useEffect(() => {
        loadRestaurant();
    }, []);

    useEffect(() => {
        if (restaurant?.id) {
            loadTemplates();
        }
    }, [restaurant?.id]);

    const loadRestaurant = () => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (storedRestaurant) {
            setRestaurant(JSON.parse(storedRestaurant));
        } else {
            toast({ title: "No Restaurant", description: "Please select a restaurant", variant: "destructive" });
            navigate("/pos/select-restaurant");
        }
    };

    const loadTemplates = async () => {
        if (!restaurant?.id) return;
        setLoading(true);
        try {
            const response = await getPrintTemplates(restaurant.id);
            if (response.success && response.data) {
                setTemplates(response.data);
            }
        } catch (error) {
            console.error('Error loading templates:', error);
            toast({ title: "Error", description: "Failed to load templates", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleCreateNew = () => {
        const defaultConfig = activeTab === 'KOT' ? DEFAULT_KOT_CONFIG : DEFAULT_BILL_CONFIG;
        setFormData({
            name: '',
            description: '',
            template_type: activeTab,
            paper_width: 80,
            is_active: true,
            template_config: defaultConfig
        });
        setEditingTemplate(null);
        setIsDialogOpen(true);
    };

    const handleEdit = async (template: PrintTemplate) => {
        setFormData({
            name: template.name,
            description: template.description || '',
            template_type: template.template_type as 'KOT' | 'BILL',
            paper_width: template.paper_width,
            is_active: template.is_active,
            template_config: template.template_config
        });
        setEditingTemplate(template);
        setIsDialogOpen(true);
    };

    const handleSave = async () => {
        if (!restaurant?.id || !formData.name.trim()) {
            toast({ title: "Error", description: "Template name is required", variant: "destructive" });
            return;
        }

        setSaving(true);
        try {
            if (editingTemplate) {
                // Update
                const response = await updatePrintTemplate(editingTemplate.id, {
                    name: formData.name,
                    description: formData.description,
                    paper_width: formData.paper_width,
                    is_active: formData.is_active,
                    template_config: formData.template_config
                });

                if (response.success) {
                    toast({ title: "Success", description: "Template updated successfully" });
                    await loadTemplates();
                    setIsDialogOpen(false);
                } else {
                    throw new Error(response.error);
                }
            } else {
                // Create
                const response = await createPrintTemplate(restaurant.id, {
                    template_type: formData.template_type,
                    name: formData.name,
                    description: formData.description,
                    paper_width: formData.paper_width,
                    is_active: formData.is_active,
                    template_config: formData.template_config
                });

                if (response.success) {
                    toast({ title: "Success", description: "Template created successfully" });
                    await loadTemplates();
                    setIsDialogOpen(false);
                } else {
                    throw new Error(response.error);
                }
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to save template", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deletingTemplate) return;

        setSaving(true);
        try {
            const response = await deletePrintTemplate(deletingTemplate.id);
            if (response.success) {
                toast({ title: "Success", description: "Template deleted successfully" });
                await loadTemplates();
            } else {
                throw new Error(response.error);
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to delete template", variant: "destructive" });
        } finally {
            setSaving(false);
            setIsDeleteDialogOpen(false);
            setDeletingTemplate(null);
        }
    };

    const handleSetDefault = async (template: PrintTemplate) => {
        setSaving(true);
        try {
            const response = await setDefaultTemplate(template.id);
            if (response.success) {
                toast({ title: "Success", description: `"${template.name}" is now the default ${template.template_type} template` });
                await loadTemplates();
            } else {
                throw new Error(response.error);
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to set default", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const handleDuplicate = async (template: PrintTemplate) => {
        setSaving(true);
        try {
            const response = await duplicatePrintTemplate(template.id);
            if (response.success) {
                toast({ title: "Success", description: "Template duplicated successfully" });
                await loadTemplates();
            } else {
                throw new Error(response.error);
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to duplicate", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const updateConfig = (section: keyof PrintTemplateConfig, key: string, value: any) => {
        setFormData(prev => ({
            ...prev,
            template_config: {
                ...prev.template_config,
                [section]: {
                    ...prev.template_config[section],
                    [key]: value
                }
            }
        }));
    };

    // Filter templates by type
    const kotTemplates = templates.filter(t => t.template_type === 'KOT');
    const billTemplates = templates.filter(t => t.template_type === 'BILL');

    // Render template card
    const TemplateCard = ({ template }: { template: PrintTemplate }) => (
        <Card className={`relative ${template.is_default ? 'border-primary border-2' : ''} ${!template.is_active ? 'opacity-60' : ''}`}>
            <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                    <div className="flex-1">
                        <CardTitle className="text-base flex items-center gap-2">
                            {template.name}
                            {template.is_default && (
                                <Badge variant="default" className="text-[10px] h-5">
                                    <Star className="w-3 h-3 mr-1" /> Default
                                </Badge>
                            )}
                        </CardTitle>
                        <CardDescription className="text-xs mt-1">
                            {template.description || 'No description'}
                        </CardDescription>
                    </div>
                    <Badge variant={template.is_active ? "outline" : "secondary"} className="text-[10px]">
                        {template.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                </div>
            </CardHeader>
            <CardContent className="pt-0">
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                    <Printer className="w-3 h-3" />
                    <span>{template.paper_width}mm paper</span>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => { setPreviewTemplate(template); setIsPreviewOpen(true); }}>
                        <Eye className="w-3 h-3 mr-1" /> Preview
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleEdit(template)}>
                        <Edit className="w-3 h-3 mr-1" /> Edit
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleDuplicate(template)} disabled={saving}>
                        <Copy className="w-3 h-3 mr-1" /> Copy
                    </Button>
                    {!template.is_default && (
                        <>
                            <Button size="sm" variant="outline" onClick={() => handleSetDefault(template)} disabled={saving}>
                                <Star className="w-3 h-3 mr-1" /> Set Default
                            </Button>
                            <Button size="sm" variant="outline" className="text-red-600 hover:bg-red-50" onClick={() => { setDeletingTemplate(template); setIsDeleteDialogOpen(true); }}>
                                <Trash2 className="w-3 h-3" />
                            </Button>
                        </>
                    )}
                </div>
            </CardContent>
        </Card>
    );

    return (
        <POSPermissionGuard module="pos_printers">
            <>
                <div className="p-6 space-y-6">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                                <FileText className="w-7 h-7" />
                                Print Templates
                            </h1>
                            <p className="text-sm text-slate-600 mt-1">
                                Customize KOT and Bill print formats for your printers
                            </p>
                        </div>
                        <Button onClick={handleCreateNew}>
                            <Plus className="w-4 h-4 mr-2" />
                            New Template
                        </Button>
                    </div>

                    {/* Tabs */}
                    <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'KOT' | 'BILL')}>
                        <TabsList className="grid w-full max-w-md grid-cols-2">
                            <TabsTrigger value="KOT" className="flex items-center gap-2">
                                <FileText className="w-4 h-4" />
                                KOT Templates
                                <Badge variant="secondary" className="ml-1">{kotTemplates.length}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="BILL" className="flex items-center gap-2">
                                <FileText className="w-4 h-4" />
                                Bill Templates
                                <Badge variant="secondary" className="ml-1">{billTemplates.length}</Badge>
                            </TabsTrigger>
                        </TabsList>

                        <TabsContent value="KOT" className="mt-6">
                            {loading ? (
                                <div className="flex items-center justify-center py-12">
                                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                </div>
                            ) : kotTemplates.length === 0 ? (
                                <Card className="p-12 text-center">
                                    <FileText className="w-12 h-12 mx-auto text-slate-300 mb-4" />
                                    <h3 className="text-lg font-medium text-slate-700">No KOT Templates</h3>
                                    <p className="text-sm text-slate-500 mt-1">Create your first KOT template to customize kitchen order tickets</p>
                                    <Button className="mt-4" onClick={handleCreateNew}>
                                        <Plus className="w-4 h-4 mr-2" /> Create KOT Template
                                    </Button>
                                </Card>
                            ) : (
                                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {kotTemplates.map(template => (
                                        <TemplateCard key={template.id} template={template} />
                                    ))}
                                </div>
                            )}
                        </TabsContent>

                        <TabsContent value="BILL" className="mt-6">
                            {loading ? (
                                <div className="flex items-center justify-center py-12">
                                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                </div>
                            ) : billTemplates.length === 0 ? (
                                <Card className="p-12 text-center">
                                    <FileText className="w-12 h-12 mx-auto text-slate-300 mb-4" />
                                    <h3 className="text-lg font-medium text-slate-700">No Bill Templates</h3>
                                    <p className="text-sm text-slate-500 mt-1">Create your first Bill template to customize invoices</p>
                                    <Button className="mt-4" onClick={handleCreateNew}>
                                        <Plus className="w-4 h-4 mr-2" /> Create Bill Template
                                    </Button>
                                </Card>
                            ) : (
                                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {billTemplates.map(template => (
                                        <TemplateCard key={template.id} template={template} />
                                    ))}
                                </div>
                            )}
                        </TabsContent>
                    </Tabs>

                    {/* Edit/Create Dialog */}
                    <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                            <DialogHeader>
                                <DialogTitle>
                                    {editingTemplate ? 'Edit Template' : 'Create New Template'}
                                </DialogTitle>
                                <DialogDescription>
                                    Configure the print template settings for {formData.template_type === 'KOT' ? 'Kitchen Order Tickets' : 'Bills and Invoices'}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-6 py-4">
                                {/* Basic Info */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Template Name *</Label>
                                        <Input
                                            value={formData.name}
                                            onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                            placeholder="e.g., Standard KOT"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Paper Width</Label>
                                        <Select
                                            value={String(formData.paper_width)}
                                            onValueChange={(v) => setFormData(prev => ({ ...prev, paper_width: parseInt(v) as 58 | 80 }))}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="58">58mm (Small)</SelectItem>
                                                <SelectItem value="80">80mm (Standard)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label>Description</Label>
                                    <Textarea
                                        value={formData.description}
                                        onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                        placeholder="Optional description for this template"
                                        rows={2}
                                    />
                                </div>

                                {/* Configuration Sections */}
                                <Tabs defaultValue="header" className="w-full">
                                    <TabsList className="grid w-full grid-cols-5">
                                        <TabsTrigger value="header">Header</TabsTrigger>
                                        <TabsTrigger value="body">Body</TabsTrigger>
                                        <TabsTrigger value="totals">Totals</TabsTrigger>
                                        <TabsTrigger value="footer">Footer</TabsTrigger>
                                        <TabsTrigger value="format">Format</TabsTrigger>
                                    </TabsList>

                                    {/* Header Settings */}
                                    <TabsContent value="header" className="space-y-4 mt-4">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Restaurant Name</Label>
                                                <Switch
                                                    checked={formData.template_config.header.show_restaurant_name}
                                                    onCheckedChange={(v) => updateConfig('header', 'show_restaurant_name', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Logo</Label>
                                                <Switch
                                                    checked={formData.template_config.header.show_logo}
                                                    onCheckedChange={(v) => updateConfig('header', 'show_logo', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Address</Label>
                                                <Switch
                                                    checked={formData.template_config.header.show_restaurant_address}
                                                    onCheckedChange={(v) => updateConfig('header', 'show_restaurant_address', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Phone</Label>
                                                <Switch
                                                    checked={formData.template_config.header.show_restaurant_phone}
                                                    onCheckedChange={(v) => updateConfig('header', 'show_restaurant_phone', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show GSTIN</Label>
                                                <Switch
                                                    checked={formData.template_config.header.show_gstin}
                                                    onCheckedChange={(v) => updateConfig('header', 'show_gstin', v)}
                                                />
                                            </div>
                                            <div className="space-y-2 p-3 border rounded">
                                                <Label>Restaurant Name Size</Label>
                                                <Select
                                                    value={formData.template_config.header.restaurant_name_size}
                                                    onValueChange={(v) => updateConfig('header', 'restaurant_name_size', v)}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="small">Small</SelectItem>
                                                        <SelectItem value="normal">Normal</SelectItem>
                                                        <SelectItem value="large">Large</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                    </TabsContent>

                                    {/* Body Settings */}
                                    <TabsContent value="body" className="space-y-4 mt-4">
                                        <div className="space-y-2">
                                            <Label>Template Title (e.g., "*** KOT ***" or "TAX INVOICE")</Label>
                                            <Input
                                                value={formData.template_config.body.template_title}
                                                onChange={(e) => updateConfig('body', 'template_title', e.target.value)}
                                            />
                                        </div>
                                        <div className="grid grid-cols-3 gap-4">
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Title</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_template_title}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_template_title', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Number</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_number}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_number', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Date/Time</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_date_time}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_date_time', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Table</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_table_number}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_table_number', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Order Type</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_order_type}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_order_type', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Waiter</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_waiter_name}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_waiter_name', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Center Meta Info</Label>
                                                <Switch
                                                    checked={formData.template_config.body.centered_meta_details}
                                                    onCheckedChange={(v) => updateConfig('body', 'centered_meta_details', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Combined Date/Time</Label>
                                                <Switch
                                                    checked={formData.template_config.body.combined_date_time}
                                                    onCheckedChange={(v) => updateConfig('body', 'combined_date_time', v)}
                                                />
                                            </div>
                                            {formData.template_type === 'KOT' && (
                                                <div className="space-y-2 p-3 border rounded col-span-3"> {/* Full width for KOT label */}
                                                    <Label>KOT Label (e.g. KOT, TOKEN)</Label>
                                                    <Input
                                                        value={formData.template_config.body.kot_label || ''}
                                                        onChange={(e) => updateConfig('body', 'kot_label', e.target.value)}
                                                        placeholder="KOT"
                                                    />
                                                </div>
                                            )}
                                            <div className="space-y-2 p-3 border rounded col-span-3">
                                                <Label>Item Layout Style</Label>
                                                <Select
                                                    value={formData.template_config.body.item_layout || 'standard'}
                                                    onValueChange={(v) => updateConfig('body', 'item_layout', v)}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="standard">Standard (List)</SelectItem>
                                                        <SelectItem value="columns">Columns (Detailed)</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            {formData.template_config.body.item_layout === 'columns' && (
                                                <div className="space-y-2 p-3 border rounded col-span-3">
                                                    <Label>Column Widths (Item, Note, Qty) - comma separated</Label>
                                                    <Input
                                                        value={formData.template_config.body.column_widths ? formData.template_config.body.column_widths.join(',') : '14,12,4'}
                                                        onChange={(e) => {
                                                            const widths = e.target.value.split(',').map(n => parseInt(n.trim()) || 0);
                                                            updateConfig('body', 'column_widths', widths);
                                                        }}
                                                        placeholder="14,12,4"
                                                    />
                                                </div>
                                            )}
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Quantity</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_item_quantity}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_item_quantity', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Variants</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_variants}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_variants', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Addons</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_addons}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_addons', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Prices</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_item_price}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_item_price', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Show Instructions</Label>
                                                <Switch
                                                    checked={formData.template_config.body.show_instructions}
                                                    onCheckedChange={(v) => updateConfig('body', 'show_instructions', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label className="text-sm">Bold Item Names</Label>
                                                <Switch
                                                    checked={formData.template_config.formatting.bold_item_names}
                                                    onCheckedChange={(v) => updateConfig('formatting', 'bold_item_names', v)}
                                                />
                                            </div>
                                        </div>
                                    </TabsContent>

                                    {/* Totals Settings */}
                                    <TabsContent value="totals" className="space-y-4 mt-4">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Subtotal</Label>
                                                <Switch
                                                    checked={formData.template_config.totals.show_subtotal}
                                                    onCheckedChange={(v) => updateConfig('totals', 'show_subtotal', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Discount</Label>
                                                <Switch
                                                    checked={formData.template_config.totals.show_discount}
                                                    onCheckedChange={(v) => updateConfig('totals', 'show_discount', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Tax Breakdown</Label>
                                                <Switch
                                                    checked={formData.template_config.totals.show_tax_breakdown}
                                                    onCheckedChange={(v) => updateConfig('totals', 'show_tax_breakdown', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Service Charge</Label>
                                                <Switch
                                                    checked={formData.template_config.totals.show_service_charge}
                                                    onCheckedChange={(v) => updateConfig('totals', 'show_service_charge', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Round Off</Label>
                                                <Switch
                                                    checked={formData.template_config.totals.show_round_off}
                                                    onCheckedChange={(v) => updateConfig('totals', 'show_round_off', v)}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Show Grand Total</Label>
                                                <Switch
                                                    checked={formData.template_config.totals.show_grand_total}
                                                    onCheckedChange={(v) => updateConfig('totals', 'show_grand_total', v)}
                                                />
                                            </div>
                                        </div>
                                    </TabsContent>

                                    {/* Footer Settings */}
                                    <TabsContent value="footer" className="space-y-4 mt-4">
                                        <div className="flex items-center justify-between p-3 border rounded">
                                            <Label>Show Footer</Label>
                                            <Switch
                                                checked={formData.template_config.footer.show_footer}
                                                onCheckedChange={(v) => updateConfig('footer', 'show_footer', v)}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Footer Text</Label>
                                            <Textarea
                                                value={formData.template_config.footer.footer_text}
                                                onChange={(e) => updateConfig('footer', 'footer_text', e.target.value)}
                                                placeholder="Thank you for your order!"
                                                rows={2}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 border rounded">
                                            <Label>Show Order Notes</Label>
                                            <Switch
                                                checked={formData.template_config.footer.show_order_notes}
                                                onCheckedChange={(v) => updateConfig('footer', 'show_order_notes', v)}
                                            />
                                        </div>
                                    </TabsContent>

                                    {/* Format Settings */}
                                    <TabsContent value="format" className="space-y-4 mt-4">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2 p-3 border rounded">
                                                <Label>Font Size</Label>
                                                <Select
                                                    value={formData.template_config.formatting.font_size}
                                                    onValueChange={(v) => updateConfig('formatting', 'font_size', v)}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="small">Small</SelectItem>
                                                        <SelectItem value="normal">Normal</SelectItem>
                                                        <SelectItem value="large">Large</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-2 p-3 border rounded">
                                                <Label>Separator Style</Label>
                                                <Select
                                                    value={formData.template_config.formatting.separator_style}
                                                    onValueChange={(v) => updateConfig('formatting', 'separator_style', v)}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="solid">Solid (═══)</SelectItem>
                                                        <SelectItem value="dashed">Dashed (---)</SelectItem>
                                                        <SelectItem value="dotted">Dotted (...)</SelectItem>
                                                        <SelectItem value="none">None</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="flex items-center justify-between p-3 border rounded">
                                                <Label>Auto Cut Paper</Label>
                                                <Switch
                                                    checked={formData.template_config.formatting.paper_cut}
                                                    onCheckedChange={(v) => updateConfig('formatting', 'paper_cut', v)}
                                                />
                                            </div>
                                            <div className="space-y-2 p-3 border rounded">
                                                <Label>Blank Lines After</Label>
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    max="10"
                                                    value={formData.template_config.formatting.blank_lines_after}
                                                    onChange={(e) => updateConfig('formatting', 'blank_lines_after', parseInt(e.target.value) || 0)}
                                                />
                                            </div>
                                        </div>
                                    </TabsContent>
                                </Tabs>

                                {/* Active Switch */}
                                <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg">
                                    <div>
                                        <Label className="font-medium">Template Active</Label>
                                        <p className="text-xs text-muted-foreground">Inactive templates won't be available for printing</p>
                                    </div>
                                    <Switch
                                        checked={formData.is_active}
                                        onCheckedChange={(v) => setFormData(prev => ({ ...prev, is_active: v }))}
                                    />
                                </div>
                            </div>

                            <DialogFooter>
                                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                                <Button onClick={handleSave} disabled={saving}>
                                    {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                                    {editingTemplate ? 'Update Template' : 'Create Template'}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>

                    {/* Delete Confirmation Dialog */}
                    <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Delete Template</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Are you sure you want to delete "{deletingTemplate?.name}"? This action cannot be undone.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
                                    {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                                    Delete
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>

                    {/* Preview Dialog */}
                    <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
                        <DialogContent className="max-w-md">
                            <DialogHeader>
                                <DialogTitle>Template Preview</DialogTitle>
                                <DialogDescription>
                                    Preview of how the {previewTemplate?.template_type} will look when printed
                                </DialogDescription>
                            </DialogHeader>

                            {previewTemplate && (
                                <div className="bg-white border rounded-lg p-4 font-mono text-xs leading-relaxed max-h-[60vh] overflow-y-auto" style={{ fontFamily: 'Consolas, monospace' }}>
                                    {/* Simulated Thermal Receipt Preview */}
                                    <div className="text-center space-y-1">
                                        {previewTemplate.template_config.header.show_restaurant_name && (
                                            <div className={`font-bold ${previewTemplate.template_config.header.restaurant_name_size === 'large' ? 'text-base' : 'text-xs'}`}>
                                                {restaurant?.name || 'Restaurant Name'}
                                            </div>
                                        )}
                                        {previewTemplate.template_config.header.show_restaurant_address && (
                                            <div className="text-[10px]">{restaurant?.address || '123 Main Street'}</div>
                                        )}
                                        {previewTemplate.template_config.header.show_restaurant_phone && (
                                            <div className="text-[10px]">Tel: {restaurant?.phone || '9876543210'}</div>
                                        )}
                                        {previewTemplate.template_config.header.show_gstin && (
                                            <div className="text-[10px]">GSTIN: {restaurant?.gstin || '27XXXXX1234X1Z5'}</div>
                                        )}
                                    </div>

                                    {previewTemplate.template_config.body.show_template_title && (
                                        <div className="text-center font-bold my-2">
                                            {previewTemplate.template_config.body.template_title}
                                        </div>
                                    )}

                                    <div className="border-t border-dashed border-gray-400 my-2"></div>

                                    <div className="space-y-1">
                                        {previewTemplate.template_config.body.show_number && (
                                            <div className="font-bold">{previewTemplate.template_type}: KOT-20260102-001</div>
                                        )}
                                        {previewTemplate.template_config.body.show_date_time && (
                                            <div>Date: 02/01/2026  Time: 1:30 PM</div>
                                        )}
                                        {previewTemplate.template_config.body.show_table_number && (
                                            <div className="font-bold">Table: T01</div>
                                        )}
                                        {previewTemplate.template_config.body.show_order_type && (
                                            <div>Type: DINE_IN</div>
                                        )}
                                    </div>

                                    <div className="border-t border-dashed border-gray-400 my-2"></div>
                                    <div className="font-bold">ITEMS:</div>
                                    <div className="border-t border-dashed border-gray-400 my-1"></div>

                                    <div className="space-y-2">
                                        <div>
                                            <div className="font-bold">1. Chicken Biryani</div>
                                            {previewTemplate.template_config.body.show_item_quantity && (
                                                <div className="pl-3">Qty: 2</div>
                                            )}
                                            {previewTemplate.template_config.body.show_variants && (
                                                <div className="pl-3">Size: Full</div>
                                            )}
                                            {previewTemplate.template_config.body.show_addons && (
                                                <div className="pl-3">+ Extra Raita</div>
                                            )}
                                            {previewTemplate.template_config.body.show_item_price && (
                                                <div className="pl-3 text-right">₹450.00</div>
                                            )}
                                        </div>
                                        <div>
                                            <div className="font-bold">2. Butter Naan</div>
                                            {previewTemplate.template_config.body.show_item_quantity && (
                                                <div className="pl-3">Qty: 4</div>
                                            )}
                                            {previewTemplate.template_config.body.show_item_price && (
                                                <div className="pl-3 text-right">₹120.00</div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="border-t border-dashed border-gray-400 my-2"></div>

                                    {previewTemplate.template_config.totals.show_subtotal && (
                                        <div className="flex justify-between">
                                            <span>Subtotal:</span>
                                            <span>₹570.00</span>
                                        </div>
                                    )}
                                    {previewTemplate.template_config.totals.show_tax_breakdown && (
                                        <>
                                            <div className="flex justify-between text-[10px]">
                                                <span>CGST (2.5%):</span>
                                                <span>₹14.25</span>
                                            </div>
                                            <div className="flex justify-between text-[10px]">
                                                <span>SGST (2.5%):</span>
                                                <span>₹14.25</span>
                                            </div>
                                        </>
                                    )}
                                    {previewTemplate.template_config.totals.show_grand_total && (
                                        <div className="flex justify-between font-bold text-sm mt-1">
                                            <span>TOTAL:</span>
                                            <span>₹598.50</span>
                                        </div>
                                    )}

                                    {previewTemplate.template_config.footer.show_footer && (
                                        <>
                                            <div className="border-t border-dashed border-gray-400 my-2"></div>
                                            <div className="text-center text-[10px]">
                                                {previewTemplate.template_config.footer.footer_text}
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}

                            <DialogFooter>
                                <Button variant="outline" onClick={() => setIsPreviewOpen(false)}>Close</Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </>
        </POSPermissionGuard>
    );
};

export default PrintTemplates;
