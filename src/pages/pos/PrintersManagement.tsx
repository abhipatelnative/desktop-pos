import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Printer, Plus, Edit, Trash2, Loader2, Save, X, Wifi, Usb, TestTube, Download, Star, Table } from "lucide-react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
    getPrinters,
    createPrinter,
    updatePrinter,
    deletePrinter,
    testPrinter,
    Printer as PrinterType,
    PrinterInput,
} from "@/services/posApi";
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
import { Badge } from "@/components/ui/badge";

const PrintersManagement = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [printers, setPrinters] = useState<PrinterType[]>([]);
    const [showForm, setShowForm] = useState(false);
    const [editingPrinter, setEditingPrinter] = useState<PrinterType | null>(null);
    const [deletingPrinter, setDeletingPrinter] = useState<PrinterType | null>(null);
    const [testingPrinter, setTestingPrinter] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState<PrinterInput>({
        name: "",
        printer_type: "THERMAL",
        connection_type: "NETWORK",
        ip_address: "",
        port: 9100,
        mac_address: "",
        usb_device_path: "",
        paper_width: 80,
        dpi: 203,
        print_logo: true,
        print_header: true,
        print_footer: true,
        header_text: "",
        footer_text: "",
        font_size: "NORMAL",
        bold_item_names: true,
        is_kot_printer: false,
        is_bill_printer: false,
        is_report_printer: false,
        is_online: true,
        is_default: false,
        is_active: true,
    });

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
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

            const response = await getPrinters(restaurantData.id);
            if (response.success && response.data) {
                setPrinters(response.data);
            }
        } catch (error: any) {
            console.error("Error loading printers:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to load printers",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!restaurantId) return;

        setSaving(true);
        try {
            if (editingPrinter) {
                const response = await updatePrinter(editingPrinter.id, formData);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Printer updated successfully" });
            } else {
                const response = await createPrinter(restaurantId, formData);
                if (!response.success) throw new Error(response.error);
                toast({ title: "Success", description: "Printer created successfully" });
            }

            setShowForm(false);
            setEditingPrinter(null);
            resetForm();
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to save printer",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deletingPrinter) return;

        try {
            const response = await deletePrinter(deletingPrinter.id);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Printer deleted successfully" });
            setDeletingPrinter(null);
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to delete printer",
                variant: "destructive",
            });
        }
    };

    const handleTest = async (printerId: string) => {
        setTestingPrinter(printerId);
        try {
            const response = await testPrinter(printerId);
            if (!response.success) throw new Error(response.error);
            toast({ title: "Success", description: "Printer test initiated" });
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to test printer",
                variant: "destructive",
            });
        } finally {
            setTestingPrinter(null);
        }
    };

    const resetForm = () => {
        setFormData({
            name: "",
            printer_type: "THERMAL",
            connection_type: "NETWORK",
            ip_address: "",
            port: 9100,
            mac_address: "",
            usb_device_path: "",
            paper_width: 80,
            dpi: 203,
            print_logo: true,
            print_header: true,
            print_footer: true,
            header_text: "",
            footer_text: "",
            font_size: "NORMAL",
            bold_item_names: true,
            is_kot_printer: false,
            is_bill_printer: false,
            is_report_printer: false,
            is_online: true,
            is_default: false,
            is_active: true,
        });
    };

    const handleEdit = (printer: PrinterType) => {
        setEditingPrinter(printer);
        setFormData({
            name: printer.name,
            printer_type: printer.printer_type,
            connection_type: printer.connection_type,
            ip_address: printer.ip_address || "",
            port: printer.port || 9100,
            mac_address: printer.mac_address || "",
            usb_device_path: printer.usb_device_path || "",
            paper_width: printer.paper_width,
            dpi: printer.dpi,
            print_logo: printer.print_logo,
            print_header: printer.print_header,
            print_footer: printer.print_footer,
            header_text: printer.header_text || "",
            footer_text: printer.footer_text || "",
            font_size: printer.font_size,
            bold_item_names: printer.bold_item_names,
            is_kot_printer: printer.is_kot_printer,
            is_bill_printer: printer.is_bill_printer,
            is_report_printer: printer.is_report_printer,
            is_online: printer.is_online,
            is_default: printer.is_default,
            is_active: printer.is_active,
        });
        setShowForm(true);
    };

    // Open table selector for a printer
    const handleOpenTableSelector = (printer: PrinterType, printerType: 'KOT' | 'BILL') => {
        navigate("/pos/table-assignment", {
            state: {
                printerId: printer.id,
                printerName: printer.name,
                restaurantId: restaurantId,
                printerType: printerType,
            },
        });
    };

    // Quick toggle default bill printer
    const handleToggleDefaultBillPrinter = async (printerId: string, currentIsDefault: boolean) => {
        try {
            const response = await updatePrinter(printerId, { is_default: !currentIsDefault });
            if (!response.success) throw new Error(response.error);

            const action = !currentIsDefault ? 'set as' : 'removed as';
            toast({
                title: "Success",
                description: `Printer ${action} default bill printer`
            });
            loadData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to update default printer",
                variant: "destructive",
            });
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

    return (
        <POSPermissionGuard module="pos_printers">
            <>
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                                <Printer className="w-6 h-6 text-red-500" />
                                Printer Management
                            </h2>
                            <p className="text-slate-600 mt-1">Configure printers for KOT and bill printing</p>
                        </div>
                        <div className="flex gap-2">
                            <Button
                                onClick={() => navigate("/pos/printer-agent-download")}
                                variant="outline"
                                className="border-blue-500 text-blue-600 hover:bg-blue-50"
                            >
                                <Download className="w-4 h-4 mr-2" />
                                Download Agent
                            </Button>
                            <Button
                                onClick={() => {
                                    resetForm();
                                    setEditingPrinter(null);
                                    setShowForm(true);
                                }}
                                className="bg-red-500 hover:bg-red-600 text-white"
                            >
                                <Plus className="w-4 h-4 mr-2" />
                                Add Printer
                            </Button>
                        </div>
                    </div>

                    {showForm && (
                        <Card className="border-red-200 shadow-md mb-6">
                            <CardHeader>
                                <CardTitle>{editingPrinter ? "Edit Printer" : "Add Printer"}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleSubmit} className="space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="name">Printer Name *</Label>
                                            <Input
                                                id="name"
                                                value={formData.name}
                                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                                required
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="printer_type">Printer Type *</Label>
                                            <Select
                                                value={formData.printer_type}
                                                onValueChange={(value: any) => setFormData({ ...formData, printer_type: value })}
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="THERMAL">Thermal</SelectItem>
                                                    <SelectItem value="DOT_MATRIX">Dot Matrix</SelectItem>
                                                    <SelectItem value="INKJET">Inkjet</SelectItem>
                                                    <SelectItem value="LASER">Laser</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="connection_type">Connection Type *</Label>
                                            <Select
                                                value={formData.connection_type}
                                                onValueChange={(value: any) => setFormData({ ...formData, connection_type: value })}
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="USB">USB</SelectItem>
                                                    <SelectItem value="NETWORK">Network</SelectItem>
                                                    <SelectItem value="BLUETOOTH">Bluetooth</SelectItem>
                                                    <SelectItem value="WIFI">WiFi</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        {formData.connection_type === "NETWORK" && (
                                            <>
                                                <div className="space-y-2">
                                                    <Label htmlFor="ip_address">IP Address</Label>
                                                    <Input
                                                        id="ip_address"
                                                        value={formData.ip_address}
                                                        onChange={(e) => setFormData({ ...formData, ip_address: e.target.value })}
                                                        placeholder="192.168.1.100"
                                                        className="border-slate-200 focus:border-red-400"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="port">Port</Label>
                                                    <Input
                                                        id="port"
                                                        type="number"
                                                        value={formData.port}
                                                        onChange={(e) => setFormData({ ...formData, port: parseInt(e.target.value) || 9100 })}
                                                        className="border-slate-200 focus:border-red-400"
                                                    />
                                                </div>
                                            </>
                                        )}
                                        {formData.connection_type === "USB" && (
                                            <div className="space-y-2">
                                                <Label htmlFor="usb_device_path">USB Device Path</Label>
                                                <Input
                                                    id="usb_device_path"
                                                    value={formData.usb_device_path}
                                                    onChange={(e) => setFormData({ ...formData, usb_device_path: e.target.value })}
                                                    placeholder="/dev/usb/lp0"
                                                    className="border-slate-200 focus:border-red-400"
                                                />
                                            </div>
                                        )}
                                        <div className="space-y-2">
                                            <Label htmlFor="mac_address">MAC Address</Label>
                                            <Input
                                                id="mac_address"
                                                value={formData.mac_address}
                                                onChange={(e) => setFormData({ ...formData, mac_address: e.target.value })}
                                                placeholder="00:11:22:33:44:55"
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="paper_width">Paper Width (mm)</Label>
                                            <Select
                                                value={formData.paper_width?.toString()}
                                                onValueChange={(value) => setFormData({ ...formData, paper_width: parseInt(value) })}
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="58">58mm</SelectItem>
                                                    <SelectItem value="80">80mm</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="dpi">DPI</Label>
                                            <Input
                                                id="dpi"
                                                type="number"
                                                value={formData.dpi}
                                                onChange={(e) => setFormData({ ...formData, dpi: parseInt(e.target.value) || 203 })}
                                                className="border-slate-200 focus:border-red-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="font_size">Font Size</Label>
                                            <Select
                                                value={formData.font_size}
                                                onValueChange={(value: any) => setFormData({ ...formData, font_size: value })}
                                            >
                                                <SelectTrigger className="border-slate-200 focus:border-red-400">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="SMALL">Small</SelectItem>
                                                    <SelectItem value="NORMAL">Normal</SelectItem>
                                                    <SelectItem value="LARGE">Large</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="header_text">Header Text</Label>
                                            <Textarea
                                                id="header_text"
                                                value={formData.header_text}
                                                onChange={(e) => setFormData({ ...formData, header_text: e.target.value })}
                                                className="border-slate-200 focus:border-red-400"
                                                rows={2}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="footer_text">Footer Text</Label>
                                            <Textarea
                                                id="footer_text"
                                                value={formData.footer_text}
                                                onChange={(e) => setFormData({ ...formData, footer_text: e.target.value })}
                                                className="border-slate-200 focus:border-red-400"
                                                rows={2}
                                            />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="is_kot_printer">KOT Printer</Label>
                                                <p className="text-xs text-slate-600">Print KOT tickets</p>
                                            </div>
                                            <Switch
                                                id="is_kot_printer"
                                                checked={formData.is_kot_printer}
                                                onCheckedChange={(checked) => setFormData({ ...formData, is_kot_printer: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="is_bill_printer">Bill Printer</Label>
                                                <p className="text-xs text-slate-600">Print bills/invoices</p>
                                            </div>
                                            <Switch
                                                id="is_bill_printer"
                                                checked={formData.is_bill_printer}
                                                onCheckedChange={(checked) => setFormData({ ...formData, is_bill_printer: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="is_report_printer">Report Printer</Label>
                                                <p className="text-xs text-slate-600">Print reports</p>
                                            </div>
                                            <Switch
                                                id="is_report_printer"
                                                checked={formData.is_report_printer}
                                                onCheckedChange={(checked) => setFormData({ ...formData, is_report_printer: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="print_logo">Print Logo</Label>
                                                <p className="text-xs text-slate-600">Include logo on print</p>
                                            </div>
                                            <Switch
                                                id="print_logo"
                                                checked={formData.print_logo}
                                                onCheckedChange={(checked) => setFormData({ ...formData, print_logo: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="print_header">Print Header</Label>
                                                <p className="text-xs text-slate-600">Include header</p>
                                            </div>
                                            <Switch
                                                id="print_header"
                                                checked={formData.print_header}
                                                onCheckedChange={(checked) => setFormData({ ...formData, print_header: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="print_footer">Print Footer</Label>
                                                <p className="text-xs text-slate-600">Include footer</p>
                                            </div>
                                            <Switch
                                                id="print_footer"
                                                checked={formData.print_footer}
                                                onCheckedChange={(checked) => setFormData({ ...formData, print_footer: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="bold_item_names">Bold Item Names</Label>
                                                <p className="text-xs text-slate-600">Make item names bold</p>
                                            </div>
                                            <Switch
                                                id="bold_item_names"
                                                checked={formData.bold_item_names}
                                                onCheckedChange={(checked) => setFormData({ ...formData, bold_item_names: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="is_default" className="flex items-center gap-1">
                                                    <Star className="w-4 h-4 text-blue-500" />
                                                    Default Bill Printer
                                                </Label>
                                                <p className="text-xs text-slate-600">Fallback when no section printer assigned</p>
                                            </div>
                                            <Switch
                                                id="is_default"
                                                checked={formData.is_default}
                                                onCheckedChange={(checked) => setFormData({ ...formData, is_default: checked })}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                                            <div>
                                                <Label htmlFor="is_active">Active</Label>
                                                <p className="text-xs text-slate-600">Enable this printer</p>
                                            </div>
                                            <Switch
                                                id="is_active"
                                                checked={formData.is_active}
                                                onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex justify-end gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => {
                                                setShowForm(false);
                                                setEditingPrinter(null);
                                                resetForm();
                                            }}
                                        >
                                            <X className="w-4 h-4 mr-2" />
                                            Cancel
                                        </Button>
                                        <Button type="submit" disabled={saving} className="bg-red-500 hover:bg-red-600 text-white">
                                            {saving ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                                    Saving...
                                                </>
                                            ) : (
                                                <>
                                                    <Save className="w-4 h-4 mr-2" />
                                                    Save
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>
                    )}

                    {/* Hide printer list when form is open */}
                    {!showForm && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {printers.map((printer) => (
                                <Card key={printer.id} className="border-red-200 shadow-md">
                                    <CardHeader>
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                {printer.connection_type === "NETWORK" || printer.connection_type === "WIFI" ? (
                                                    <Wifi className="w-5 h-5 text-red-500" />
                                                ) : (
                                                    <Usb className="w-5 h-5 text-red-500" />
                                                )}
                                                <CardTitle className="text-lg">{printer.name}</CardTitle>
                                            </div>
                                            <div className="flex gap-1">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleTest(printer.id)}
                                                    disabled={testingPrinter === printer.id}
                                                    className="text-red-600 hover:text-red-700"
                                                    title="Test Printer"
                                                >
                                                    {testingPrinter === printer.id ? (
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                    ) : (
                                                        <TestTube className="w-4 h-4" />
                                                    )}
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleEdit(printer)}
                                                    className="text-red-600 hover:text-red-700"
                                                >
                                                    <Edit className="w-4 h-4" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => setDeletingPrinter(printer)}
                                                    className="text-red-600 hover:text-red-700"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </Button>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap gap-2 mt-2">
                                            <Badge variant="outline" className="text-xs">
                                                {printer.printer_type}
                                            </Badge>
                                            <Badge variant="outline" className="text-xs">
                                                {printer.connection_type}
                                            </Badge>
                                            {printer.is_kot_printer && (
                                                <Badge className="text-xs bg-red-500">KOT</Badge>
                                            )}
                                            {printer.is_bill_printer && (
                                                <Badge className="text-xs bg-green-500">Bill</Badge>
                                            )}
                                            {printer.is_default && (
                                                <Badge className="text-xs bg-blue-500">Default</Badge>
                                            )}
                                            {!printer.is_active && (
                                                <Badge variant="destructive" className="text-xs">
                                                    Inactive
                                                </Badge>
                                            )}
                                            {printer.is_online ? (
                                                <Badge className="text-xs bg-green-500">Online</Badge>
                                            ) : (
                                                <Badge variant="destructive" className="text-xs">
                                                    Offline
                                                </Badge>
                                            )}
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-2">
                                        {printer.ip_address && (
                                            <div className="text-sm text-slate-600">
                                                <span className="font-medium">IP:</span> {printer.ip_address}
                                                {printer.port && `:${printer.port}`}
                                            </div>
                                        )}
                                        {printer.mac_address && (
                                            <div className="text-sm text-slate-600">
                                                <span className="font-medium">MAC:</span> {printer.mac_address}
                                            </div>
                                        )}
                                        <div className="text-sm text-slate-600">
                                            <span className="font-medium">Paper:</span> {printer.paper_width}mm
                                        </div>
                                        {printer.departments && printer.departments.length > 0 && (
                                            <div className="border-t pt-2 mt-2">
                                                <p className="text-xs font-medium text-slate-600 mb-1">Linked Departments:</p>
                                                <div className="flex flex-wrap gap-1">
                                                    {printer.departments.map((dept) => (
                                                        <Badge key={dept.department_id} variant="outline" className="text-xs">
                                                            {dept.kitchen_departments?.name || "Unknown"}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                        {printer.is_bill_printer && (
                                            <div className="border-t pt-2 mt-2">
                                                <Button
                                                    variant={printer.is_default ? "default" : "outline"}
                                                    size="sm"
                                                    onClick={() => handleToggleDefaultBillPrinter(printer.id, printer.is_default)}
                                                    className={printer.is_default
                                                        ? "w-full bg-blue-500 hover:bg-blue-600 text-white"
                                                        : "w-full border-blue-500 text-blue-600 hover:bg-blue-50"
                                                    }
                                                >
                                                    <Star className={`w-4 h-4 mr-2 ${printer.is_default ? 'fill-current' : ''}`} />
                                                    {printer.is_default ? 'Default Bill Printer' : 'Set as Default Bill Printer'}
                                                </Button>
                                                {printer.is_default && (
                                                    <p className="text-xs text-slate-600 mt-1 text-center">
                                                        Used when no section printer is assigned
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                        {/* Assign Tables Buttons - based on printer type */}
                                        <div className="border-t pt-2 mt-2 space-y-2">
                                            {printer.is_kot_printer && printer.is_bill_printer ? (
                                                // Printer supports both KOT and BILL
                                                <>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => handleOpenTableSelector(printer, 'KOT')}
                                                        className="w-full border-blue-500 text-blue-600 hover:bg-blue-50"
                                                    >
                                                        <Table className="w-4 h-4 mr-2" />
                                                        KOT Tables
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => handleOpenTableSelector(printer, 'BILL')}
                                                        className="w-full border-green-500 text-green-600 hover:bg-green-50"
                                                    >
                                                        <Table className="w-4 h-4 mr-2" />
                                                        Bill Tables
                                                    </Button>
                                                </>
                                            ) : printer.is_kot_printer ? (
                                                // Printer supports only KOT
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleOpenTableSelector(printer, 'KOT')}
                                                    className="w-full border-blue-500 text-blue-600 hover:bg-blue-50"
                                                >
                                                    <Table className="w-4 h-4 mr-2" />
                                                    Assign KOT Tables
                                                </Button>
                                            ) : printer.is_bill_printer ? (
                                                // Printer supports only BILL
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleOpenTableSelector(printer, 'BILL')}
                                                    className="w-full border-green-500 text-green-600 hover:bg-green-50"
                                                >
                                                    <Table className="w-4 h-4 mr-2" />
                                                    Assign Bill Tables
                                                </Button>
                                            ) : (
                                                // Printer has no enabled types
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    disabled
                                                    className="w-full"
                                                >
                                                    <Table className="w-4 h-4 mr-2" />
                                                    No printer type enabled
                                                </Button>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}

                    {printers.length === 0 && !showForm && (
                        <Card className="border-red-200 shadow-md">
                            <CardContent className="p-12 text-center">
                                <Printer className="w-16 h-16 text-red-400 mx-auto mb-4" />
                                <h3 className="text-lg font-semibold text-slate-800 mb-2">No Printers</h3>
                                <p className="text-slate-600 mb-4">Add your first printer to get started</p>
                                <Button
                                    onClick={() => {
                                        resetForm();
                                        setShowForm(true);
                                    }}
                                    className="bg-red-500 hover:bg-red-600 text-white"
                                >
                                    <Plus className="w-4 h-4 mr-2" />
                                    Add Printer
                                </Button>
                            </CardContent>
                        </Card>
                    )}

                    <AlertDialog open={!!deletingPrinter} onOpenChange={() => setDeletingPrinter(null)}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Delete Printer?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Are you sure you want to delete "{deletingPrinter?.name}"? This action cannot be undone.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleDelete} className="bg-red-500 hover:bg-red-600">
                                    Delete
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </>
        </POSPermissionGuard>
    );
};

export default PrintersManagement;

