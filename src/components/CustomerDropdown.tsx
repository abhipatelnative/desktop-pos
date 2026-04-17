import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Search, User, Plus, X, Upload, FileText } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Customer {
  id: string;
  name: string;
  email?: string;
  contact?: string;
  whatsapp?: string;
  address?: string;
  id_proof_type?: string;
  id_proof_image_url?: string;
  gst_no?: string;
  company_name?: string;
}

interface CustomerDropdownProps {
  value: string;
  onChange: (customerId: string) => void;
  required?: boolean;
  className?: string;
  showCreateForm?: boolean;
  onCreateFormToggle?: (show: boolean) => void;
  newCustomerData?: {
    name: string;
    email: string;
    contact: string;
    whatsapp: string;
    address: string;
    id_proof_type: string;
    id_proof_image_url: string;
    gst_no: string;
    company_name: string;
  };
  onNewCustomerChange?: (data: any) => void;
}

const CustomerDropdown: React.FC<CustomerDropdownProps> = ({
  value,
  onChange,
  required = false,
  className = "",
  showCreateForm = false,
  onCreateFormToggle,
  newCustomerData,
  onNewCustomerChange,
}) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [filteredCustomers, setFilteredCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null
  );
  const [uploading, setUploading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchCustomers();
  }, []);

  useEffect(() => {
    if (value && customers.length > 0) {
      const customer = customers.find((c) => c.id === value);
      setSelectedCustomer(customer || null);
    } else {
      setSelectedCustomer(null);
    }
  }, [value, customers]);

  useEffect(() => {
    const filtered = customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        customer.contact?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        customer.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        customer.company_name?.toLowerCase().includes(searchTerm.toLowerCase())
    );
    setFilteredCustomers(filtered);
  }, [customers, searchTerm]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (!target.closest(".customer-dropdown")) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchCustomers = async () => {
    try {
      const { data, error } = await supabase
        .from("customers")
        .select(
          "id, name, email, contact, whatsapp, address, id_proof_type, id_proof_image_url, gst_no, company_name"
        )
        .order("name");

      if (error) throw error;
      setCustomers(data || []);
    } catch (error) {
      console.error("Error fetching customers:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCustomerSelect = (customer: Customer) => {
    setSelectedCustomer(customer);
    onChange(customer.id);
    setIsDropdownOpen(false);
    setSearchTerm("");
    onCreateFormToggle?.(false);
  };

  const handleCreateNew = () => {
    onCreateFormToggle?.(true);
    onChange("");
    setSelectedCustomer(null);
    setIsDropdownOpen(false);
    setSearchTerm("");
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setIsDropdownOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `customer-id-proofs/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("customer-documents")
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from("customer-documents")
        .getPublicUrl(filePath);

      onNewCustomerChange?.({
        ...newCustomerData,
        id_proof_image_url: data.publicUrl,
      });

      toast({
        title: "Success",
        description: "ID proof uploaded successfully",
      });
    } catch (error) {
      console.error("Error uploading image:", error);
      toast({
        title: "Error",
        description: "Failed to upload image",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleEditSelected = () => {
    if (selectedCustomer) {
      onNewCustomerChange?.({
        name: selectedCustomer.name || "",
        email: selectedCustomer.email || "",
        contact: selectedCustomer.contact || "",
        whatsapp: selectedCustomer.whatsapp || "",
        address: selectedCustomer.address || "",
        id_proof_type: selectedCustomer.id_proof_type || "",
        id_proof_image_url: selectedCustomer.id_proof_image_url || "",
        gst_no: selectedCustomer.gst_no || "",
        company_name: selectedCustomer.company_name || "",
        isEditing: true,
        id: selectedCustomer.id
      });
      onCreateFormToggle?.(true);
      setIsDropdownOpen(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative customer-dropdown">
        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <Input
            type="text"
            placeholder={
              loading
                ? "Loading customers..."
                : selectedCustomer
                  ? selectedCustomer.name
                  : "Search customers..."
            }
            value={searchTerm}
            onChange={handleSearchChange}
            onFocus={() => setIsDropdownOpen(true)}
            className={`pl-10 pr-10 h-12 ${className}`}
            disabled={loading}
            required={required && !selectedCustomer}
          />
          {selectedCustomer && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSelectedCustomer(null);
                onChange("");
                setSearchTerm("");
                onCreateFormToggle?.(false);
              }}
              className="absolute right-2 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>

        {/* Selected Customer Display */}
        {selectedCustomer && (
          <div className="mt-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-blue-600" />
              <div className="flex-1">
                <div className="font-medium text-gray-900">
                  {selectedCustomer.name}
                </div>
                <div className="text-sm text-gray-600 mt-0.5">
                  {selectedCustomer.contact && (
                    <span>{selectedCustomer.contact}</span>
                  )}
                  {selectedCustomer.contact && selectedCustomer.email && (
                    <span> • </span>
                  )}
                  {selectedCustomer.email && (
                    <span>{selectedCustomer.email}</span>
                  )}
                  {selectedCustomer.gst_no && (
                    <div className="text-xs text-blue-600 mt-1">
                      GST: {selectedCustomer.gst_no}
                    </div>
                  )}
                  {selectedCustomer.company_name && (
                    <div className="text-xs text-slate-600 mt-0.5 font-medium">
                      Company: {selectedCustomer.company_name}
                    </div>
                  )}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleEditSelected}
                className="ml-auto text-xs h-7 px-2 border-blue-200 hover:bg-blue-100 hover:text-blue-700 text-blue-600"
              >
                Edit Details
              </Button>
            </div>
          </div>
        )}

        {/* Dropdown */}
        {isDropdownOpen && !showCreateForm && (
          <Card className="absolute z-50 w-full mt-1 max-h-64 overflow-y-auto shadow-lg border border-gray-200">
            <CardContent className="p-0">
              {/* Create New Option */}
              <Button
                type="button"
                variant="ghost"
                onClick={handleCreateNew}
                className="w-full justify-start p-4 h-auto hover:bg-blue-50 border-b border-gray-100"
              >
                <Plus className="w-4 h-4 mr-2 text-blue-600" />
                <div className="text-left">
                  <div className="font-medium text-blue-600">
                    Create New Customer
                  </div>
                </div>
              </Button>

              {/* Customer List */}
              {filteredCustomers.length > 0 ? (
                filteredCustomers.map((customer) => (
                  <Button
                    key={customer.id}
                    type="button"
                    variant="ghost"
                    onClick={() => handleCustomerSelect(customer)}
                    className="w-full justify-start p-4 h-auto hover:bg-blue-50 border-b border-gray-100 last:border-b-0"
                  >
                    <User className="w-4 h-4 mr-2 text-blue-600" />
                    <div className="text-left flex-1">
                      <div className="font-medium text-gray-900">
                        {customer.name}
                      </div>
                      <div className="text-sm text-gray-600">
                        {customer.contact && <span>{customer.contact}</span>}
                        {customer.contact && customer.email && <span> • </span>}
                        {customer.email && <span>{customer.email}</span>}
                        {customer.gst_no && (
                          <div className="text-xs text-blue-600 mt-1">
                            GST: {customer.gst_no}
                          </div>
                        )}
                        {customer.company_name && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            Co: {customer.company_name}
                          </div>
                        )}
                      </div>
                    </div>
                  </Button>
                ))
              ) : (
                <div className="p-4 text-center text-gray-500">
                  {searchTerm ? "No customers found" : "No customers available"}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {showCreateForm && (
        <Card className="border border-blue-200 bg-blue-50">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-semibold text-lg text-gray-900 flex items-center gap-2">
                <Plus className="w-5 h-5 text-blue-600" />
                {(newCustomerData as any)?.isEditing ? "Edit" : "New"} Customer Details
              </h4>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onCreateFormToggle?.(false)}
                className="h-8 w-8 p-0"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2 lg:col-span-1">
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  Customer Name *
                </Label>
                <Input
                  value={newCustomerData?.name || ""}
                  onChange={(e) =>
                    onNewCustomerChange?.({
                      ...newCustomerData,
                      name: e.target.value,
                    })
                  }
                  className="h-12"
                  placeholder="Enter full name"
                  required
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  Customer Email
                </Label>
                <Input
                  type="email"
                  value={newCustomerData?.email || ""}
                  onChange={(e) =>
                    onNewCustomerChange?.({
                      ...newCustomerData,
                      email: e.target.value,
                    })
                  }
                  className="h-12"
                  placeholder="Enter email address"
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  Contact Number *
                </Label>
                <Input
                  value={newCustomerData?.contact || ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (/^\d*$/.test(value)) {
                      onNewCustomerChange?.({
                        ...newCustomerData,
                        contact: value,
                      });
                    }
                  }}
                  className="h-12"
                  placeholder="Enter phone number"
                  required
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  WhatsApp Number
                </Label>
                <Input
                  value={newCustomerData?.whatsapp || ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (/^\d*$/.test(value)) {
                      onNewCustomerChange?.({
                        ...newCustomerData,
                        whatsapp: value,
                      });
                    }
                  }}
                  className="h-12"
                  placeholder="Enter WhatsApp number"
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  GST Number
                </Label>
                <Input
                  value={newCustomerData?.gst_no || ""}
                  onChange={(e) => {
                    const value = e.target.value
                      .toUpperCase()
                      .replace(/[^0-9A-Z]/g, "")
                      .slice(0, 15);
                    onNewCustomerChange?.({
                      ...newCustomerData,
                      gst_no: value,
                    });
                  }}
                  className="h-12"
                  placeholder="Enter GST number (optional)"
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  Company Name
                </Label>
                <Input
                  value={newCustomerData?.company_name || ""}
                  onChange={(e) =>
                    onNewCustomerChange?.({
                      ...newCustomerData,
                      company_name: e.target.value,
                    })
                  }
                  className="h-12"
                  placeholder="Enter company name (optional)"
                />
              </div>
            </div>

            <div className="mt-4">
              <Label className="text-sm font-medium text-gray-700 mb-2 block">
                Address
              </Label>
              <Textarea
                value={newCustomerData?.address || ""}
                onChange={(e) =>
                  onNewCustomerChange?.({
                    ...newCustomerData,
                    address: e.target.value,
                  })
                }
                rows={3}
                className="resize-none"
                placeholder="Enter complete address"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  ID Proof Type
                </Label>
                <select
                  value={newCustomerData?.id_proof_type || ""}
                  onChange={(e) =>
                    onNewCustomerChange?.({
                      ...newCustomerData,
                      id_proof_type: e.target.value,
                    })
                  }
                  className="w-full h-12 px-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Select ID Proof Type</option>
                  <option value="aadhar_card">Aadhar Card</option>
                  <option value="passport">Passport</option>
                  <option value="pan_card">PAN Card</option>
                  <option value="driving_license">Driving License</option>
                  <option value="voter_id">Voter ID</option>
                </select>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  Upload ID Proof
                </Label>
                <div className="relative">
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="h-12"
                    disabled={uploading}
                  />
                  {uploading && (
                    <div className="mt-2 flex items-center gap-2 text-sm text-blue-600">
                      <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                      <span>Uploading...</span>
                    </div>
                  )}
                  {newCustomerData?.id_proof_image_url && !uploading && (
                    <div className="mt-2 flex items-center gap-2 text-sm text-blue-600">
                      <FileText className="w-4 h-4" />
                      <span>ID proof uploaded successfully</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default CustomerDropdown;

export const createCustomerInline = async (customerData: {
  name: string;
  email: string;
  contact: string;
  whatsapp: string;
  address: string;
  id_proof_type: string;
  id_proof_image_url: string;
  gst_no: string;
  company_name: string;
  isEditing?: boolean;
  id?: string;
}) => {
  const payload = {
    name: customerData.name,
    email: customerData.email || null,
    contact: customerData.contact || null,
    whatsapp: customerData.whatsapp || null,
    address: customerData.address || null,
    id_proof_type: customerData.id_proof_type || null,
    id_proof_image_url: customerData.id_proof_image_url || null,
    gst_no: customerData.gst_no || null,
    company_name: customerData.company_name || null,
  };

  if (customerData.isEditing && customerData.id) {
    const { data, error } = await supabase
      .from("customers")
      .update(payload)
      .eq("id", customerData.id)
      .select("id")
      .single();

    if (error) throw error;
    return data.id;
  } else {
    const { data, error } = await supabase
      .from("customers")
      .insert(payload)
      .select("id")
      .single();

    if (error) throw error;
    return data.id;
  }
};
