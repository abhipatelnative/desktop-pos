import React, { useState, useEffect } from "react";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Users, Search, Plus, Loader2, Save, Trash2, Edit, Check, X, Eye, EyeOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { getPOSUsers, createPOSUser, updatePOSUser, searchUsers, createSystemUser, updateSystemUser, POSUser } from "@/services/posApi";

const POSUsers = () => {
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [users, setUsers] = useState<POSUser[]>([]);
    const [loading, setLoading] = useState(false);

    // Dialog State
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<POSUser | null>(null);

    // Form State
    const [formData, setFormData] = useState({
        user_id: "",
        pos_role: "WAITER",
        pin_code: "",
        can_access_reports: false,
        can_modify_orders: false,
        can_apply_discounts: false,
        can_void_items: false,
        can_settle_bills: true,
        can_view_all_orders: false,
        can_delete_without_pass: false,
        can_move_table: false,
        can_receive_discount_otp: false,
        max_discount_percentage: 0,
        max_discount_amount: 0,
        is_active: true
    });

    // Edit User Email/Password State
    const [editUserEmail, setEditUserEmail] = useState("");
    const [editUserPassword, setEditUserPassword] = useState("");
    const [showEditPassword, setShowEditPassword] = useState(false);

    // New User Creation State
    const [isCreatingNewUser, setIsCreatingNewUser] = useState(false);
    const [newUserForm, setNewUserForm] = useState({
        first_name: "",
        last_name: "",
        email: "",
        password: "",
        phone: ""
    });

    // User Search State
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [searching, setSearching] = useState(false);
    const [selectedSystemUser, setSelectedSystemUser] = useState<any>(null);

    useEffect(() => {
        // Get restaurant ID from localStorage
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (storedRestaurant) {
            try {
                const restaurant = JSON.parse(storedRestaurant);
                setRestaurantId(restaurant.id);
            } catch (e) {
                console.error("Error parsing restaurant data", e);
            }
        }
    }, []);

    useEffect(() => {
        if (restaurantId) {
            fetchUsers();
        }
    }, [restaurantId]);

    const fetchUsers = async () => {
        if (!restaurantId) return;
        setLoading(true);
        const response = await getPOSUsers(restaurantId);
        if (response.success && response.data) {
            setUsers(response.data);
        } else {
            toast({
                title: "Error",
                description: response.error || "Failed to fetch users",
                variant: "destructive",
            });
        }
        setLoading(false);
    };

    const handleSearchUsers = async () => {
        if (!searchQuery.trim()) return;
        setSearching(true);
        const response = await searchUsers(searchQuery);
        if (response.success && response.data) {
            setSearchResults(response.data);
        } else {
            // If empty or error
            setSearchResults([]);
        }
        setSearching(false);
    };

    const handleSystemUserSelect = (user: any) => {
        setSelectedSystemUser(user);
        setFormData({ ...formData, user_id: user.id });
        setSearchResults([]);
        setSearchQuery("");
    };

    const resetForm = () => {
        setEditingUser(null);
        setSelectedSystemUser(null);
        setFormData({
            user_id: "",
            pos_role: "WAITER",
            pin_code: "",
            can_access_reports: false,
            can_modify_orders: false,
            can_apply_discounts: false,
            can_void_items: false,
            can_settle_bills: true,
            can_view_all_orders: false,
            can_delete_without_pass: false,
            can_move_table: false,
            can_receive_discount_otp: false,
            max_discount_percentage: 0,
            max_discount_amount: 0,
            is_active: true
        });
        setSearchQuery("");
        setSearchResults([]);
        setIsCreatingNewUser(false);
        setNewUserForm({
            first_name: "",
            last_name: "",
            email: "",
            password: "",
            phone: ""
        });
        setEditUserEmail("");
        setEditUserPassword("");
        setShowEditPassword(false);
    };

    const handleOpenDialog = (user?: POSUser) => {
        resetForm();
        if (user) {
            setEditingUser(user);
            setFormData({
                user_id: user.user_id,
                pos_role: user.pos_role,
                pin_code: user.pin || "",
                can_access_reports: user.can_access_reports || false,
                can_modify_orders: user.can_modify_orders || false,
                can_apply_discounts: user.can_apply_discounts || false,
                can_void_items: user.can_void_items || false,
                can_settle_bills: user.can_settle_bills || false,
                can_view_all_orders: user.can_view_all_orders || false,
                can_delete_without_pass: user.can_delete_without_pass || false,
                can_move_table: user.can_move_table || false,
                can_receive_discount_otp: user.can_receive_discount_otp || false,
                max_discount_percentage: user.max_discount_percentage || 0,
                max_discount_amount: user.max_discount_amount || 0,
                is_active: user.is_active
            });
            setSelectedSystemUser(user.users);
            // Set email for editing
            setEditUserEmail(user.users?.email || "");
        }
        setDialogOpen(true);
    };

    const handleSubmit = async () => {
        if (!restaurantId) return;

        if (!formData.user_id && !editingUser && !isCreatingNewUser) {
            toast({
                title: "Error",
                description: "Please select a user or create a new one",
                variant: "destructive"
            });
            return;
        }

        // Handle POS User creation/update
        const dataToSave = {
            ...formData,
            max_discount_percentage: Number(formData.max_discount_percentage),
            max_discount_amount: Number(formData.max_discount_amount)
        };

        if (isCreatingNewUser) {
            // Validate new user form
            if (!newUserForm.first_name || !newUserForm.last_name || !newUserForm.email || !newUserForm.password) {
                toast({
                    title: "Error",
                    description: "Please fill all required fields for new user",
                    variant: "destructive"
                });
                return;
            }

            // Create System User First
            const userResponse = await createSystemUser(newUserForm);

            if (!userResponse.success || !userResponse.data) {
                toast({
                    title: "Error",
                    description: userResponse.error || "Failed to create user",
                    variant: "destructive"
                });
                return;
            }

            // Use the new user ID
            dataToSave.user_id = userResponse.data.id;
        }

        let response;
        if (editingUser) {
            // Update system user email/password if changed
            const systemUserUpdates: any = {};
            if (editUserEmail && editUserEmail !== editingUser.users?.email) {
                systemUserUpdates.email = editUserEmail;
            }
            if (editUserPassword) {
                systemUserUpdates.password = editUserPassword;
            }

            if (Object.keys(systemUserUpdates).length > 0 && editingUser.user_id) {
                const sysResponse = await updateSystemUser(editingUser.user_id, systemUserUpdates);
                if (!sysResponse.success) {
                    toast({
                        title: "Error",
                        description: sysResponse.error || "Failed to update user email/password",
                        variant: "destructive"
                    });
                    return;
                }
            }

            response = await updatePOSUser(editingUser.id, dataToSave);
        } else {
            response = await createPOSUser(restaurantId, dataToSave);
        }

        if (response.success) {
            toast({
                title: "Success",
                description: `User ${editingUser ? 'updated' : 'added'} successfully`,
            });
            setDialogOpen(false);
            fetchUsers();
        } else {
            toast({
                title: "Error",
                description: response.error || "Operation failed",
                variant: "destructive"
            });
        }
    };

    const handleFormChange = (field: string, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const roleColors: Record<string, string> = {
        POS_ADMIN: "bg-purple-100 text-purple-800",
        MANAGER: "bg-blue-100 text-blue-800",
        CAPTAIN: "bg-indigo-100 text-indigo-800",
        CASHIER: "bg-green-100 text-green-800",
        WAITER: "bg-yellow-100 text-yellow-800",
        CHEF: "bg-orange-100 text-orange-800"
    };

    return (
        <POSPermissionGuard module="pos_users">
            <>
                <div className="p-6 space-y-6">
                    <div className="flex justify-between items-center">
                        <div>
                            <h1 className="text-2xl font-bold tracking-tight text-slate-900">POS Users</h1>
                            <p className="text-slate-500">Manage user access and permissions for this restaurant</p>
                        </div>
                        <Button onClick={() => handleOpenDialog()} className="bg-red-600 hover:bg-red-700">
                            <Plus className="w-4 h-4 mr-2" />
                            Add User
                        </Button>
                    </div>

                    <Card>
                        <CardHeader>
                            <CardTitle>Staff List</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {loading ? (
                                <div className="flex justify-center p-8">
                                    <Loader2 className="h-8 w-8 animate-spin text-red-600" />
                                </div>
                            ) : users.length === 0 ? (
                                <div className="text-center p-8 text-slate-500">
                                    No users found. Add your first staff member.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Name</TableHead>
                                                <TableHead>Role</TableHead>
                                                <TableHead>PIN</TableHead>
                                                <TableHead>Status</TableHead>
                                                <TableHead>Permissions</TableHead>
                                                <TableHead className="text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {users.map((user) => (
                                                <TableRow key={user.id}>
                                                    <TableCell>
                                                        <div className="font-medium">
                                                            {user.users?.first_name} {user.users?.last_name}
                                                        </div>
                                                        <div className="text-xs text-slate-500">{user.users?.email}</div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className={roleColors[user.pos_role] || "bg-slate-100"}>
                                                            {user.pos_role}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell>
                                                        <span className="font-mono bg-slate-100 px-2 py-1 rounded text-xs">
                                                            {user.pin || "****"}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={user.is_active ? "default" : "secondary"} className={user.is_active ? "bg-green-500" : ""}>
                                                            {user.is_active ? "Active" : "Inactive"}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="max-w-[200px]">
                                                        <div className="flex flex-wrap gap-1">
                                                            {user.can_settle_bills && <Badge variant="outline" className="text-[10px]">Bills</Badge>}
                                                            {user.can_modify_orders && <Badge variant="outline" className="text-[10px]">Modify</Badge>}
                                                            {user.can_void_items && <Badge variant="outline" className="text-[10px]">Void</Badge>}
                                                            {user.can_access_reports && <Badge variant="outline" className="text-[10px]">Reports</Badge>}
                                                            {user.can_delete_without_pass && <Badge variant="outline" className="text-[10px]">No Pass</Badge>}
                                                            {user.can_move_table && <Badge variant="outline" className="text-[10px]">Move</Badge>}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button variant="ghost" size="sm" onClick={() => handleOpenDialog(user)}>
                                                            <Edit className="h-4 w-4 text-slate-500" />
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Add/Edit User Dialog */}
                    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                            <DialogHeader>
                                <DialogTitle>{editingUser ? "Edit User" : "Add New User"}</DialogTitle>
                            </DialogHeader>

                            <div className="space-y-6 py-4">
                                {/* User Selection or Creation */}
                                {!editingUser && (
                                    <div className="space-y-4 border-b pb-4">
                                        <div className="flex justify-between items-center mb-4">
                                            <Label className="text-base">{isCreatingNewUser ? "Create New User" : "Select Existing User"}</Label>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setIsCreatingNewUser(!isCreatingNewUser)}
                                                className="text-red-600 hover:text-red-700"
                                            >
                                                {isCreatingNewUser ? "Search Existing User" : "Create New User Instead"}
                                            </Button>
                                        </div>

                                        {isCreatingNewUser ? (
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-2">
                                                    <Label>First Name <span className="text-red-500">*</span></Label>
                                                    <Input
                                                        value={newUserForm.first_name}
                                                        onChange={(e) => setNewUserForm({ ...newUserForm, first_name: e.target.value })}
                                                        placeholder="John"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>Last Name <span className="text-red-500">*</span></Label>
                                                    <Input
                                                        value={newUserForm.last_name}
                                                        onChange={(e) => setNewUserForm({ ...newUserForm, last_name: e.target.value })}
                                                        placeholder="Doe"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>Email <span className="text-red-500">*</span></Label>
                                                    <Input
                                                        type="email"
                                                        value={newUserForm.email}
                                                        onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                                                        placeholder="john@example.com"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>Password <span className="text-red-500">*</span></Label>
                                                    <Input
                                                        type="password"
                                                        value={newUserForm.password}
                                                        onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                                                        placeholder="******"
                                                    />
                                                </div>
                                                <div className="space-y-2 col-span-2">
                                                    <Label>Phone</Label>
                                                    <Input
                                                        value={newUserForm.phone}
                                                        onChange={(e) => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                                                        placeholder="+1234567890"
                                                    />
                                                </div>
                                            </div>
                                        ) : (
                                            // Existing User Search UI
                                            !selectedSystemUser ? (
                                                <div className="space-y-2">
                                                    <div className="flex gap-2">
                                                        <Input
                                                            placeholder="Search by name or email..."
                                                            value={searchQuery}
                                                            onChange={(e) => setSearchQuery(e.target.value)}
                                                            onKeyDown={(e) => e.key === 'Enter' && handleSearchUsers()}
                                                        />
                                                        <Button onClick={handleSearchUsers} disabled={searching}>
                                                            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                                                        </Button>
                                                    </div>
                                                    {searchResults.length > 0 && (
                                                        <div className="border rounded-md mt-2 max-h-40 overflow-y-auto bg-slate-50">
                                                            {searchResults.map(u => (
                                                                <div
                                                                    key={u.id}
                                                                    className="p-2 hover:bg-red-50 cursor-pointer flex justify-between items-center"
                                                                    onClick={() => handleSystemUserSelect(u)}
                                                                >
                                                                    <div>
                                                                        <div className="font-medium text-sm">{u.first_name} {u.last_name}</div>
                                                                        <div className="text-xs text-slate-500">{u.email}</div>
                                                                    </div>
                                                                    <Check className="h-4 w-4 text-red-500 opacity-0 hover:opacity-100" />
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-100">
                                                    <div>
                                                        <div className="font-semibold text-red-900">{selectedSystemUser.first_name} {selectedSystemUser.last_name}</div>
                                                        <div className="text-sm text-red-700">{selectedSystemUser.email}</div>
                                                    </div>
                                                    <Button variant="ghost" size="sm" onClick={() => setSelectedSystemUser(null)}>
                                                        <X className="h-4 w-4 text-red-500" />
                                                    </Button>
                                                </div>
                                            )
                                        )}
                                    </div>
                                )}

                                {/* Show editable info if editing */}
                                {editingUser && (
                                    <div className="space-y-4 border-b pb-4">
                                        <div className="p-3 bg-slate-50 rounded-lg border">
                                            <div className="font-semibold">{editingUser.users?.first_name} {editingUser.users?.last_name}</div>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label>Email</Label>
                                                <Input
                                                    type="email"
                                                    value={editUserEmail}
                                                    onChange={(e) => setEditUserEmail(e.target.value)}
                                                    placeholder="user@example.com"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Password</Label>
                                                <p className="text-xs text-slate-500">Leave empty to keep current password</p>
                                                <div className="relative">
                                                    <Input
                                                        type={showEditPassword ? "text" : "password"}
                                                        value={editUserPassword}
                                                        onChange={(e) => setEditUserPassword(e.target.value)}
                                                        placeholder="Enter new password (optional)"
                                                    />
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        className="absolute right-2 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                                                        onClick={() => setShowEditPassword(!showEditPassword)}
                                                    >
                                                        {showEditPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                    </Button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Role</Label>
                                        <Select value={formData.pos_role} onValueChange={(val) => handleFormChange("pos_role", val)}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="POS_ADMIN">POS Admin</SelectItem>
                                                <SelectItem value="MANAGER">Manager</SelectItem>
                                                <SelectItem value="CAPTAIN">Captain</SelectItem>
                                                <SelectItem value="CASHIER">Cashier</SelectItem>
                                                <SelectItem value="WAITER">Waiter</SelectItem>
                                                <SelectItem value="CHEF">Chef</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="space-y-2">
                                        <Label>PIN Code</Label>
                                        <Input
                                            value={formData.pin_code}
                                            onChange={(e) => handleFormChange("pin_code", e.target.value)}
                                            placeholder="4-digit PIN"
                                            maxLength={6}
                                        />
                                    </div>
                                </div>

                                {/* Permissions */}
                                <div className="space-y-3 border-t pt-4">
                                    <Label className="text-base font-semibold">Permissions</Label>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="flex items-center justify-between border p-3 rounded-lg">
                                            <Label className="cursor-pointer" htmlFor="can_settle_bills">Settle Bills</Label>
                                            <Switch
                                                id="can_settle_bills"
                                                checked={formData.can_settle_bills}
                                                onCheckedChange={(c) => handleFormChange("can_settle_bills", c)}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between border p-3 rounded-lg">
                                            <Label className="cursor-pointer" htmlFor="can_modify_orders">Modify Orders</Label>
                                            <Switch
                                                id="can_modify_orders"
                                                checked={formData.can_modify_orders}
                                                onCheckedChange={(c) => handleFormChange("can_modify_orders", c)}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between border p-3 rounded-lg">
                                            <Label className="cursor-pointer" htmlFor="can_void_items">Void Items</Label>
                                            <Switch
                                                id="can_void_items"
                                                checked={formData.can_void_items}
                                                onCheckedChange={(c) => handleFormChange("can_void_items", c)}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between border p-3 rounded-lg">
                                            <Label className="cursor-pointer" htmlFor="can_access_reports">Access Reports</Label>
                                            <Switch
                                                id="can_access_reports"
                                                checked={formData.can_access_reports}
                                                onCheckedChange={(c) => handleFormChange("can_access_reports", c)}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between border p-3 rounded-lg">
                                            <Label className="cursor-pointer" htmlFor="can_apply_discounts">Apply Discounts</Label>
                                            <Switch
                                                id="can_apply_discounts"
                                                checked={formData.can_apply_discounts}
                                                onCheckedChange={(c) => handleFormChange("can_apply_discounts", c)}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between border p-3 rounded-lg">
                                            <Label className="cursor-pointer" htmlFor="can_view_all_orders">View All Orders</Label>
                                            <Switch
                                                id="can_view_all_orders"
                                                checked={formData.can_view_all_orders}
                                                onCheckedChange={(c) => handleFormChange("can_view_all_orders", c)}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between border p-3 rounded-lg">
                                            <Label className="cursor-pointer" htmlFor="can_delete_without_pass">Delete Without Password</Label>
                                            <Switch
                                                id="can_delete_without_pass"
                                                checked={formData.can_delete_without_pass}
                                                onCheckedChange={(c) => handleFormChange("can_delete_without_pass", c)}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between border p-3 rounded-lg">
                                            <Label className="cursor-pointer" htmlFor="can_move_table">Move Table</Label>
                                            <Switch
                                                id="can_move_table"
                                                checked={formData.can_move_table}
                                                onCheckedChange={(c) => handleFormChange("can_move_table", c)}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between border p-3 rounded-lg">
                                            <Label className="cursor-pointer" htmlFor="is_active">User Status (Active)</Label>
                                            <Switch
                                                id="is_active"
                                                checked={formData.is_active}
                                                onCheckedChange={(c) => handleFormChange("is_active", c)}
                                            />
                                        </div>
                                        {/* Receive Discount OTP - Only for Admin/Manager */}
                                        {(formData.pos_role === "POS_ADMIN" || formData.pos_role === "MANAGER") && (
                                            <div className="flex items-center justify-between border border-purple-200 bg-purple-50 p-3 rounded-lg">
                                                <div>
                                                    <Label className="cursor-pointer" htmlFor="can_receive_discount_otp">Receive Discount OTP</Label>
                                                    <p className="text-xs text-slate-500">Receive OTP emails for discount approval</p>
                                                </div>
                                                <Switch
                                                    id="can_receive_discount_otp"
                                                    checked={formData.can_receive_discount_otp}
                                                    onCheckedChange={(c) => handleFormChange("can_receive_discount_otp", c)}
                                                />
                                            </div>
                                        )}
                                    </div>

                                    {formData.can_apply_discounts && (
                                        <div className="grid grid-cols-2 gap-4 mt-4 bg-slate-50 p-4 rounded-lg">
                                            <div className="space-y-2">
                                                <Label>Max Discount %</Label>
                                                <Input
                                                    type="number"
                                                    value={formData.max_discount_percentage}
                                                    onChange={(e) => handleFormChange("max_discount_percentage", e.target.value)}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Max Discount Amount</Label>
                                                <Input
                                                    type="number"
                                                    value={formData.max_discount_amount}
                                                    onChange={(e) => handleFormChange("max_discount_amount", e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <DialogFooter>
                                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                                <Button onClick={handleSubmit} className="bg-red-600 hover:bg-red-700">
                                    {editingUser ? "Save Changes" : "Create User"}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </>
        </POSPermissionGuard>
    );
};

export default POSUsers;
