/**
 * POS Coupons Management Page
 * 
 * Create, edit, and manage coupon codes for discounts
 */

import React, { useState, useEffect } from 'react';
import { POSPermissionGuard } from '@/components/pos/POSPermissionGuard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    Plus,
    Pencil,
    Trash2,
    Ticket,
    Loader2,
    Search,
    Percent,
    IndianRupee,
    Calendar,
    Tag
} from 'lucide-react';
import {
    getAllCoupons,
    createCoupon,
    updateCoupon,
    deleteCoupon,
    Coupon,
    CreateCouponRequest,
    UpdateCouponRequest
} from '@/services/discountApi';

const POSCoupons: React.FC = () => {
    const { toast } = useToast();
    const [coupons, setCoupons] = useState<Coupon[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [restaurantId, setRestaurantId] = useState<string>('');

    // Dialog state
    const [showDialog, setShowDialog] = useState(false);
    const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
    const [saving, setSaving] = useState(false);

    // Form state
    const [formData, setFormData] = useState({
        code: '',
        name: '',
        description: '',
        discount_type: 'PERCENTAGE' as 'PERCENTAGE' | 'FIXED',
        discount_value: '',
        max_discount_amount: '',
        min_order_amount: '',
        max_uses: '',
        valid_from: '',
        valid_until: '',
        applicable_order_types: ['DINE_IN', 'TAKEAWAY', 'DELIVERY'] as string[],
        is_active: true
    });

    // Delete confirmation
    const [deleteConfirm, setDeleteConfirm] = useState<Coupon | null>(null);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        const storedRestaurant = localStorage.getItem('pos_current_restaurant');
        if (storedRestaurant) {
            const restaurant = JSON.parse(storedRestaurant);
            setRestaurantId(restaurant.id);
            loadCoupons(restaurant.id);
        }
    }, []);

    const loadCoupons = async (restId: string) => {
        setLoading(true);
        try {
            const response = await getAllCoupons(restId);
            if (response.success) {
                setCoupons(response.data || []);
            } else {
                toast({
                    title: 'Error',
                    description: response.error || 'Failed to load coupons',
                    variant: 'destructive'
                });
            }
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message || 'Failed to load coupons',
                variant: 'destructive'
            });
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setFormData({
            code: '',
            name: '',
            description: '',
            discount_type: 'PERCENTAGE',
            discount_value: '',
            max_discount_amount: '',
            min_order_amount: '',
            max_uses: '',
            valid_from: '',
            valid_until: '',
            applicable_order_types: ['DINE_IN', 'TAKEAWAY', 'DELIVERY'],
            is_active: true
        });
    };

    const handleAddNew = () => {
        setEditingCoupon(null);
        resetForm();
        setShowDialog(true);
    };

    const handleEdit = (coupon: Coupon) => {
        setEditingCoupon(coupon);
        setFormData({
            code: coupon.code,
            name: coupon.name,
            description: coupon.description || '',
            discount_type: coupon.discount_type,
            discount_value: coupon.discount_value.toString(),
            max_discount_amount: coupon.max_discount_amount?.toString() || '',
            min_order_amount: coupon.min_order_amount?.toString() || '',
            max_uses: coupon.max_uses?.toString() || '',
            valid_from: coupon.valid_from ? new Date(coupon.valid_from).toISOString().split('T')[0] : '',
            valid_until: coupon.valid_until ? new Date(coupon.valid_until).toISOString().split('T')[0] : '',
            applicable_order_types: coupon.applicable_order_types || ['DINE_IN', 'TAKEAWAY', 'DELIVERY'],
            is_active: coupon.is_active
        });
        setShowDialog(true);
    };

    const handleSave = async () => {
        // Validation
        if (!formData.code.trim()) {
            toast({ title: 'Error', description: 'Coupon code is required', variant: 'destructive' });
            return;
        }
        if (!formData.name.trim()) {
            toast({ title: 'Error', description: 'Coupon name is required', variant: 'destructive' });
            return;
        }
        if (!formData.discount_value || parseFloat(formData.discount_value) <= 0) {
            toast({ title: 'Error', description: 'Valid discount value is required', variant: 'destructive' });
            return;
        }

        setSaving(true);
        try {
            if (editingCoupon) {
                // Update
                const updateData: UpdateCouponRequest = {
                    code: formData.code.toUpperCase(),
                    name: formData.name,
                    description: formData.description || undefined,
                    discount_type: formData.discount_type,
                    discount_value: parseFloat(formData.discount_value),
                    max_discount_amount: formData.max_discount_amount ? parseFloat(formData.max_discount_amount) : null,
                    min_order_amount: formData.min_order_amount ? parseFloat(formData.min_order_amount) : 0,
                    max_uses: formData.max_uses ? parseInt(formData.max_uses) : null,
                    valid_from: formData.valid_from ? new Date(formData.valid_from).toISOString() : undefined,
                    valid_until: formData.valid_until ? new Date(formData.valid_until).toISOString() : null,
                    applicable_order_types: formData.applicable_order_types,
                    is_active: formData.is_active
                };

                const response = await updateCoupon(editingCoupon.id, updateData);
                if (response.success) {
                    toast({ title: 'Success', description: 'Coupon updated successfully' });
                    setShowDialog(false);
                    loadCoupons(restaurantId);
                } else {
                    throw new Error(response.error);
                }
            } else {
                // Create
                const createData: CreateCouponRequest = {
                    restaurant_id: restaurantId,
                    code: formData.code.toUpperCase(),
                    name: formData.name,
                    description: formData.description || undefined,
                    discount_type: formData.discount_type,
                    discount_value: parseFloat(formData.discount_value),
                    max_discount_amount: formData.max_discount_amount ? parseFloat(formData.max_discount_amount) : undefined,
                    min_order_amount: formData.min_order_amount ? parseFloat(formData.min_order_amount) : 0,
                    max_uses: formData.max_uses ? parseInt(formData.max_uses) : undefined,
                    valid_from: formData.valid_from ? new Date(formData.valid_from).toISOString() : undefined,
                    valid_until: formData.valid_until ? new Date(formData.valid_until).toISOString() : undefined,
                    applicable_order_types: formData.applicable_order_types,
                    is_active: formData.is_active
                };

                const response = await createCoupon(createData);
                if (response.success) {
                    toast({ title: 'Success', description: 'Coupon created successfully' });
                    setShowDialog(false);
                    loadCoupons(restaurantId);
                } else {
                    throw new Error(response.error);
                }
            }
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message || 'Failed to save coupon',
                variant: 'destructive'
            });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteConfirm) return;

        setDeleting(true);
        try {
            const response = await deleteCoupon(deleteConfirm.id);
            if (response.success) {
                toast({ title: 'Success', description: 'Coupon deleted successfully' });
                setDeleteConfirm(null);
                loadCoupons(restaurantId);
            } else {
                throw new Error(response.error);
            }
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message || 'Failed to delete coupon',
                variant: 'destructive'
            });
        } finally {
            setDeleting(false);
        }
    };

    const handleToggleActive = async (coupon: Coupon) => {
        try {
            const response = await updateCoupon(coupon.id, { is_active: !coupon.is_active });
            if (response.success) {
                toast({
                    title: 'Success',
                    description: `Coupon ${!coupon.is_active ? 'activated' : 'deactivated'}`
                });
                loadCoupons(restaurantId);
            }
        } catch (error: any) {
            toast({
                title: 'Error',
                description: 'Failed to update coupon status',
                variant: 'destructive'
            });
        }
    };

    const toggleOrderType = (type: string) => {
        setFormData(prev => ({
            ...prev,
            applicable_order_types: prev.applicable_order_types.includes(type)
                ? prev.applicable_order_types.filter(t => t !== type)
                : [...prev.applicable_order_types, type]
        }));
    };

    const filteredCoupons = coupons.filter(coupon =>
        coupon.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        coupon.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const formatDate = (dateStr: string | null) => {
        if (!dateStr) return '-';
        return new Date(dateStr).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
    };

    return (
        <POSPermissionGuard module="pos_coupons">
            <>
                <div className="p-6 space-y-6">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <Ticket className="w-8 h-8 text-purple-600" />
                            <div>
                                <h1 className="text-2xl font-bold">Coupon Codes</h1>
                                <p className="text-gray-500 text-sm">Manage discount coupons for your restaurant</p>
                            </div>
                        </div>
                        <Button onClick={handleAddNew} className="bg-purple-600 hover:bg-purple-700">
                            <Plus className="w-4 h-4 mr-2" />
                            Add Coupon
                        </Button>
                    </div>

                    {/* Search */}
                    <Card>
                        <CardContent className="p-4">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <Input
                                    placeholder="Search by code or name..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-10"
                                />
                            </div>
                        </CardContent>
                    </Card>

                    {/* Coupons Table */}
                    <Card>
                        <CardContent className="p-0">
                            {loading ? (
                                <div className="flex items-center justify-center py-12">
                                    <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
                                </div>
                            ) : filteredCoupons.length === 0 ? (
                                <div className="text-center py-12 text-gray-500">
                                    <Ticket className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                                    <p>No coupons found</p>
                                    <Button onClick={handleAddNew} variant="outline" className="mt-4">
                                        <Plus className="w-4 h-4 mr-2" />
                                        Create First Coupon
                                    </Button>
                                </div>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Code</TableHead>
                                            <TableHead>Name</TableHead>
                                            <TableHead>Discount</TableHead>
                                            <TableHead>Min Order</TableHead>
                                            <TableHead>Usage</TableHead>
                                            <TableHead>Valid Until</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredCoupons.map((coupon) => (
                                            <TableRow key={coupon.id}>
                                                <TableCell>
                                                    <span className="font-mono font-bold text-purple-600">
                                                        {coupon.code}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="font-medium">{coupon.name}</TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-1">
                                                        {coupon.discount_type === 'PERCENTAGE' ? (
                                                            <>
                                                                <Percent className="w-3 h-3 text-green-600" />
                                                                <span className="text-green-600 font-medium">
                                                                    {coupon.discount_value}% OFF
                                                                </span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <IndianRupee className="w-3 h-3 text-green-600" />
                                                                <span className="text-green-600 font-medium">
                                                                    {coupon.discount_value} OFF
                                                                </span>
                                                            </>
                                                        )}
                                                    </div>
                                                    {coupon.max_discount_amount && (
                                                        <p className="text-xs text-gray-400">
                                                            Max: ₹{coupon.max_discount_amount}
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    {coupon.min_order_amount > 0 ? `₹${coupon.min_order_amount}` : '-'}
                                                </TableCell>
                                                <TableCell>
                                                    {coupon.max_uses ? (
                                                        <span className={coupon.used_count >= coupon.max_uses ? 'text-red-500' : ''}>
                                                            {coupon.used_count} / {coupon.max_uses}
                                                        </span>
                                                    ) : (
                                                        <span className="text-gray-400">{coupon.used_count} / ∞</span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-1">
                                                        <Calendar className="w-3 h-3 text-gray-400" />
                                                        <span className="text-sm">
                                                            {formatDate(coupon.valid_until)}
                                                        </span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Switch
                                                        checked={coupon.is_active}
                                                        onCheckedChange={() => handleToggleActive(coupon)}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => handleEdit(coupon)}
                                                        >
                                                            <Pencil className="w-4 h-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="text-red-500 hover:text-red-700"
                                                            onClick={() => setDeleteConfirm(coupon)}
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </CardContent>
                    </Card>

                    {/* Add/Edit Dialog */}
                    <Dialog open={showDialog} onOpenChange={setShowDialog}>
                        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    <Tag className="w-5 h-5 text-purple-600" />
                                    {editingCoupon ? 'Edit Coupon' : 'Add New Coupon'}
                                </DialogTitle>
                            </DialogHeader>

                            <div className="space-y-4 py-4">
                                {/* Code & Name */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Code *</Label>
                                        <Input
                                            placeholder="e.g., SAVE10"
                                            value={formData.code}
                                            onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                                            className="font-mono uppercase"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Name *</Label>
                                        <Input
                                            placeholder="e.g., 10% Off Special"
                                            value={formData.name}
                                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        />
                                    </div>
                                </div>

                                {/* Description */}
                                <div className="space-y-2">
                                    <Label>Description</Label>
                                    <Input
                                        placeholder="Optional description"
                                        value={formData.description}
                                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                    />
                                </div>

                                {/* Discount Type & Value */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Discount Type *</Label>
                                        <Select
                                            value={formData.discount_type}
                                            onValueChange={(v: 'PERCENTAGE' | 'FIXED') => setFormData({ ...formData, discount_type: v })}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="PERCENTAGE">Percentage (%)</SelectItem>
                                                <SelectItem value="FIXED">Fixed Amount (₹)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Discount Value *</Label>
                                        <Input
                                            type="number"
                                            placeholder={formData.discount_type === 'PERCENTAGE' ? '10' : '100'}
                                            value={formData.discount_value}
                                            onChange={(e) => setFormData({ ...formData, discount_value: e.target.value })}
                                        />
                                    </div>
                                </div>

                                {/* Max Discount & Min Order */}
                                <div className="grid grid-cols-2 gap-4">
                                    {formData.discount_type === 'PERCENTAGE' && (
                                        <div className="space-y-2">
                                            <Label>Max Discount (₹)</Label>
                                            <Input
                                                type="number"
                                                placeholder="e.g., 200"
                                                value={formData.max_discount_amount}
                                                onChange={(e) => setFormData({ ...formData, max_discount_amount: e.target.value })}
                                            />
                                        </div>
                                    )}
                                    <div className="space-y-2">
                                        <Label>Min Order Amount (₹)</Label>
                                        <Input
                                            type="number"
                                            placeholder="e.g., 500"
                                            value={formData.min_order_amount}
                                            onChange={(e) => setFormData({ ...formData, min_order_amount: e.target.value })}
                                        />
                                    </div>
                                </div>

                                {/* Max Uses */}
                                <div className="space-y-2">
                                    <Label>Max Uses (leave empty for unlimited)</Label>
                                    <Input
                                        type="number"
                                        placeholder="e.g., 100"
                                        value={formData.max_uses}
                                        onChange={(e) => setFormData({ ...formData, max_uses: e.target.value })}
                                    />
                                </div>

                                {/* Validity Dates */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Valid From</Label>
                                        <Input
                                            type="date"
                                            value={formData.valid_from}
                                            onChange={(e) => setFormData({ ...formData, valid_from: e.target.value })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Valid Until</Label>
                                        <Input
                                            type="date"
                                            value={formData.valid_until}
                                            onChange={(e) => setFormData({ ...formData, valid_until: e.target.value })}
                                        />
                                    </div>
                                </div>

                                {/* Order Types */}
                                <div className="space-y-2">
                                    <Label>Applicable Order Types</Label>
                                    <div className="flex gap-2">
                                        {['DINE_IN', 'TAKEAWAY', 'DELIVERY'].map((type) => (
                                            <Badge
                                                key={type}
                                                variant={formData.applicable_order_types.includes(type) ? 'default' : 'outline'}
                                                className="cursor-pointer"
                                                onClick={() => toggleOrderType(type)}
                                            >
                                                {type.replace('_', ' ')}
                                            </Badge>
                                        ))}
                                    </div>
                                </div>

                                {/* Active Switch */}
                                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                                    <div>
                                        <Label>Active</Label>
                                        <p className="text-xs text-gray-500">Enable this coupon for use</p>
                                    </div>
                                    <Switch
                                        checked={formData.is_active}
                                        onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                                    />
                                </div>
                            </div>

                            <DialogFooter>
                                <Button variant="outline" onClick={() => setShowDialog(false)}>
                                    Cancel
                                </Button>
                                <Button onClick={handleSave} disabled={saving} className="bg-purple-600 hover:bg-purple-700">
                                    {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                                    {editingCoupon ? 'Update' : 'Create'}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>

                    {/* Delete Confirmation Dialog */}
                    <Dialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Delete Coupon</DialogTitle>
                            </DialogHeader>
                            <p>
                                Are you sure you want to delete the coupon <strong>{deleteConfirm?.code}</strong>?
                                This action cannot be undone.
                            </p>
                            <DialogFooter>
                                <Button variant="outline" onClick={() => setDeleteConfirm(null)}>
                                    Cancel
                                </Button>
                                <Button
                                    variant="destructive"
                                    onClick={handleDelete}
                                    disabled={deleting}
                                >
                                    {deleting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                                    Delete
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </>
        </POSPermissionGuard>
    );
};

export default POSCoupons;
