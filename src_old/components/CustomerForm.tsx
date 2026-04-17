import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { User, Upload, FileText, X } from "lucide-react";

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

interface CustomerFormProps {
  isOpen: boolean;
  onClose: () => void;
  customer?: Customer | null;
}

const CustomerForm: React.FC<CustomerFormProps> = ({
  isOpen,
  onClose,
  customer,
}) => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    contact: "",
    whatsapp: "",
    address: "",
    id_proof_type: "",
    id_proof_image_url: "",
    gst_no: "",
    company_name: "",
  });
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  useEffect(() => {
    if (customer) {
      setFormData({
        name: customer.name || "",
        email: customer.email || "",
        contact: customer.contact || "",
        whatsapp: customer.whatsapp || "",
        address: customer.address || "",
        id_proof_type: customer.id_proof_type || "",
        id_proof_image_url: customer.id_proof_image_url || "",
        gst_no: customer.gst_no || "",
        company_name: customer.company_name || "",
      });
    } else {
      setFormData({
        name: "",
        email: "",
        contact: "",
        whatsapp: "",
        address: "",
        id_proof_type: "",
        id_proof_image_url: "",
        gst_no: "",
        company_name: "",
      });
    }
    setSelectedFile(null);
  }, [customer, isOpen]);

  const uploadFile = async (file: File): Promise<string> => {
    const fileExt = file.name.split(".").pop();
    const fileName = `${Date.now()}-${Math.random()
      .toString(36)
      .substring(2)}.${fileExt}`;
    const filePath = `customer-documents/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("customer-documents")
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from("customer-documents")
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      let imageUrl = formData.id_proof_image_url;

      // Upload new file if selected
      if (selectedFile) {
        setUploading(true);
        imageUrl = await uploadFile(selectedFile);
        setUploading(false);
      }

      const customerData = {
        name: formData.name,
        email: formData.email || null,
        contact: formData.contact || null,
        whatsapp: formData.whatsapp || null,
        address: formData.address || null,
        id_proof_type: formData.id_proof_type || null,
        id_proof_image_url: imageUrl || null,
        gst_no: formData.gst_no || null,
        company_name: formData.company_name || null,
      };

      if (customer) {
        // Update existing customer
        const { error } = await supabase
          .from("customers")
          .update(customerData)
          .eq("id", customer.id);

        if (error) throw error;
      } else {
        // Create new customer
        const { error } = await supabase.from("customers").insert(customerData);

        if (error) throw error;
      }

      onClose();
    } catch (error) {
      console.error("Error saving customer:", error);
    } finally {
      setLoading(false);
      setUploading(false);
    }
  };

  const formatGST = (value: string): string => {
    return value
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, "")
      .slice(0, 15);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;

    // Only allow numbers for contact and whatsapp fields
    if (
      (name === "contact" || name === "whatsapp") &&
      value &&
      !/^\d*$/.test(value)
    ) {
      return; // Don't update if non-numeric
    }

    // Format GST number
    if (name === "gst_no") {
      setFormData((prev) => ({
        ...prev,
        [name]: formatGST(value),
      }));
      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/jpg",
        "image/webp",
      ];
      if (!allowedTypes.includes(file.type)) {
        alert("Please select a valid image file (JPEG, PNG, JPG, WEBP)");
        return;
      }

      // Validate file size (50MB limit)
      if (file.size > 52428800) {
        alert("File size must be less than 50MB");
        return;
      }

      setSelectedFile(file);
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    setFormData((prev) => ({ ...prev, id_proof_image_url: "" }));
  };

  const handleProofTypeChange = (value: string) => {
    setFormData((prev) => ({ ...prev, id_proof_type: value }));
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <User className="w-5 h-5" />
            {customer ? "Edit Customer" : "Add New Customer"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Name *</Label>
            <Input
              id="name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <Label htmlFor="company_name">Company Name</Label>
            <Input
              id="company_name"
              name="company_name"
              value={formData.company_name}
              onChange={handleChange}
              placeholder="Enter company name (optional)"
            />
          </div>

          <div>
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              value={formData.email}
              onChange={handleChange}
            />
          </div>

          <div>
            <Label htmlFor="contact">Contact</Label>
            <Input
              id="contact"
              name="contact"
              value={formData.contact}
              onChange={handleChange}
            />
          </div>

          <div>
            <Label htmlFor="whatsapp">WhatsApp</Label>
            <Input
              id="whatsapp"
              name="whatsapp"
              value={formData.whatsapp}
              onChange={handleChange}
            />
          </div>

          <div>
            <Label htmlFor="address">Address</Label>
            <Textarea
              id="address"
              name="address"
              value={formData.address}
              onChange={handleChange}
              rows={3}
            />
          </div>

          <div>
            <Label htmlFor="gst_no">GST Number</Label>
            <Input
              id="gst_no"
              name="gst_no"
              value={formData.gst_no}
              onChange={handleChange}
              placeholder="Enter GST number (optional)"
            />
          </div>

          <div>
            <Label htmlFor="id_proof_type">ID Proof Type</Label>
            <Select
              value={formData.id_proof_type}
              onValueChange={handleProofTypeChange}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select ID proof type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="aadhar_card">Aadhar Card</SelectItem>
                <SelectItem value="passport">Passport</SelectItem>
                <SelectItem value="pan_card">PAN Card</SelectItem>
                <SelectItem value="driving_license">Driving License</SelectItem>
                <SelectItem value="voter_id">Voter ID</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="id_proof_image">ID Proof Image</Label>
            <div className="space-y-2">
              {formData.id_proof_image_url && !selectedFile && (
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded border">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span className="text-sm text-gray-700">
                    Current image uploaded
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={removeFile}
                    className="ml-auto p-1 h-auto"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              )}

              {selectedFile && (
                <div className="flex items-center gap-2 p-2 bg-blue-50 rounded border">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span className="text-sm text-gray-700">
                    {selectedFile.name}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={removeFile}
                    className="ml-auto p-1 h-auto"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <Input
                  id="id_proof_image"
                  type="file"
                  accept="image/jpeg,image/png,image/jpg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    document.getElementById("id_proof_image")?.click()
                  }
                  className="flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  {formData.id_proof_image_url || selectedFile
                    ? "Change Image"
                    : "Upload Image"}
                </Button>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || uploading}>
              {uploading
                ? "Uploading..."
                : loading
                  ? "Saving..."
                  : customer
                    ? "Update"
                    : "Create"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default CustomerForm;
