import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import SimpleImageManager from './SimpleImageManager';

interface Property {
  id?: string;
  master_property_id?: string;
  name: string;
  code: string;
  description?: string;
  type: string;
  category: string;
  star_rating?: number;
  email?: string;
  phone?: string;
  alternate_phone?: string;
  address_line1: string;
  address_line2?: string;
  landmark?: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  currency: string;
  fiscal_year_start?: string;
  check_in_time: string;
  check_out_time: string;
  late_check_out_until?: string;
  original_price?: number;
  discount?: number;
  final_price?: number;
  is_active: boolean;
}

interface PropertiesFormProps {
  property?: Property | null;
  onClose: () => void;
  onSuccess: () => void;
  onFormChange?: () => void;
}

const PropertiesForm: React.FC<PropertiesFormProps> = ({ property, onClose, onSuccess, onFormChange }) => {
  const [formData, setFormData] = useState<Property>({
    name: '',
    code: '',
    description: '',
    type: 'HOTEL',
    category: 'STANDARD',
    star_rating: 3,
    email: '',
    phone: '',
    alternate_phone: '',
    address_line1: '',
    address_line2: '',
    landmark: '',
    city: '',
    state: '',
    country: 'India',
    pincode: '',
    currency: 'INR',
    fiscal_year_start: '2024-04-01',
    check_in_time: '14:00',
    check_out_time: '12:00',
    late_check_out_until: '14:00',
    original_price: 0,
    discount: 0,
    final_price: 0,
    is_active: true,
  });
  const [images, setImages] = useState<any[]>([]);
  const [masterProperties, setMasterProperties] = useState<any[]>([]);
  const [masterPropertiesLoaded, setMasterPropertiesLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const propertyImageTypes = [
    { value: 'EXTERIOR', label: 'Exterior' },
    { value: 'INTERIOR', label: 'Interior' },
    { value: 'LOBBY', label: 'Lobby' },
    { value: 'RESTAURANT', label: 'Restaurant' },
    { value: 'POOL', label: 'Pool' },
    { value: 'SPA', label: 'Spa' },
    { value: 'GARDEN', label: 'Garden' },
    { value: 'ROOM', label: 'Room' },
    { value: 'AMENITY', label: 'Amenity' },
    { value: 'OTHER', label: 'Other' }
  ];

  useEffect(() => {
    fetchMasterProperties();
    if (property) {
      setFormData({
        ...property,
        fiscal_year_start: property.fiscal_year_start?.split('T')[0] || '2024-04-01',
      });
      fetchPropertyImages(property.id!);
    }
  }, [property]);

  const fetchMasterProperties = async () => {
    try {
      const { data, error } = await supabase
        .from('master_properties')
        .select('id, name')
        .eq('is_active', true)
        .eq('is_deleted', false);
      if (error) throw error;
      setMasterProperties(data || []);
    } catch(err) {
      console.error("Failed to fetch master properties", err);
    } finally {
      setMasterPropertiesLoaded(true);
    }
  };

  const fetchPropertyImages = async (propertyId: string) => {
    try {
      const { data, error } = await supabase
        .from('properties_admin')
        .select('images')
        .eq('id', propertyId)
        .single();

      if (error) throw error;
      setImages(data?.images || []);
    } catch (error) {
      console.error('Error fetching property images:', error);
    }
  };

  const validateField = (field: 'email' | 'phone' | 'alternate_phone' | 'pincode', value: string) => {
    let error = '';
    if (field === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      error = 'Please enter a valid email address.';
    }
    if ((field === 'phone' || field === 'alternate_phone') && value) {
      const normalized = value.replace(/[\s\-()]/g, '');
      if (!/^(\+91|91|0)?[6-9]\d{9}$/.test(normalized)) {
        error = 'Enter a valid Indian phone number (10 digits starting with 6-9).';
      }
    }
    if (field === 'pincode' && value && !/^[1-9]\d{5}$/.test(value)) {
      error = 'Enter a valid 6-digit Indian pincode (e.g. 395001).';
    }
    setErrors(prev => ({ ...prev, [field]: error }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate required fields
    if (!formData.name || !formData.code || !formData.address_line1 || !formData.city || !formData.state || !formData.country || !formData.pincode) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in all required fields (*) marked with asterisk.',
        variant: 'destructive',
      });
      return;
    }

    const newErrors: Record<string, string> = {};

    // Email validation
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address.';
    }

    // Phone validation — Indian standard: 10 digits starting with 6-9, optional +91 or 0 prefix
    if (formData.phone) {
      const normalizedPhone = formData.phone.replace(/[\s\-()]/g, '');
      if (!/^(\+91|91|0)?[6-9]\d{9}$/.test(normalizedPhone)) {
        newErrors.phone = 'Enter a valid Indian phone number (10 digits starting with 6-9, e.g. 9876543210 or +91 9876543210).';
      }
    }

    // Alternate phone validation (optional — only validate format if provided)
    if (formData.alternate_phone) {
      const normalizedAlt = formData.alternate_phone.replace(/[\s\-()]/g, '');
      if (!/^(\+91|91|0)?[6-9]\d{9}$/.test(normalizedAlt)) {
        newErrors.alternate_phone = 'Enter a valid Indian phone number (10 digits starting with 6-9).';
      }
    }

    // Pincode validation — Indian standard: exactly 6 digits, first digit non-zero
    if (formData.pincode && !/^[1-9]\d{5}$/.test(formData.pincode)) {
      newErrors.pincode = 'Enter a valid 6-digit Indian pincode (e.g. 395001).';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast({
        title: 'Validation Error',
        description: 'Please fix the errors in the form before submitting.',
        variant: 'destructive',
      });
      return;
    }

    // Clear previous errors if successful validation
    setErrors({});
    
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      const submitData = {
        ...formData,
        master_property_id: formData.master_property_id || null, // Prevent empty string UUID errors
        images: images,
        created_by: user?.id,
        updated_by: user?.id,
      };

      if (property?.id) {
        const { error } = await supabase
          .from('properties_admin')
          .update(submitData)
          .eq('id', property.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('properties_admin')
          .insert([submitData]);
        if (error) throw error;
      }

      toast({
        title: 'Success',
        description: `Property ${property?.id ? 'updated' : 'created'} successfully`,
      });
      onSuccess();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to save property',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Basic Information */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Basic Information
        </h3>

        <div className="mb-4">
           <Label htmlFor="master_property_id" className="text-sm font-medium text-slate-700">Master Group</Label>
           {masterPropertiesLoaded ? (
           <Select
              value={formData.master_property_id || "none"}
              onValueChange={(value) => setFormData({ ...formData, master_property_id: value === "none" ? undefined : value })}
           >
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select Master Group (Optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None (Independent)</SelectItem>
                {masterProperties.map(mp => (
                  <SelectItem key={mp.id} value={mp.id}>{mp.name}</SelectItem>
                ))}
              </SelectContent>
           </Select>
           ) : (
             <div className="mt-1 h-10 rounded-md border border-input bg-background px-3 py-2 text-sm text-muted-foreground">Loading...</div>
           )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="name" className="text-sm font-medium text-slate-700">Property Name *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="code" className="text-sm font-medium text-slate-700">Property Code *</Label>
            <Input
              id="code"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              required
              className="mt-1"
            />
          </div>
        </div>
        
        <div>
          <Label htmlFor="description" className="text-sm font-medium text-slate-700">Description</Label>
          <Textarea
            id="description"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            rows={3}
            className="mt-1"
          />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="type" className="text-sm font-medium text-slate-700">Property Type *</Label>
            <Select value={formData.type} onValueChange={(value) => setFormData({ ...formData, type: value })}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="HOTEL">Hotel</SelectItem>
                <SelectItem value="RESORT">Resort</SelectItem>
                <SelectItem value="VILLA">Villa</SelectItem>
                <SelectItem value="APARTMENT">Apartment</SelectItem>
                <SelectItem value="HOSTEL">Hostel</SelectItem>
                <SelectItem value="BED_AND_BREAKFAST">Bed & Breakfast</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="category" className="text-sm font-medium text-slate-700">Category *</Label>
            <Select value={formData.category} onValueChange={(value) => setFormData({ ...formData, category: value })}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BUDGET">Budget</SelectItem>
                <SelectItem value="STANDARD">Standard</SelectItem>
                <SelectItem value="DELUXE">Deluxe</SelectItem>
                <SelectItem value="LUXURY">Luxury</SelectItem>
                <SelectItem value="SUPER_LUXURY">Super Luxury</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="star_rating" className="text-sm font-medium text-slate-700">Star Rating</Label>
            <Select value={formData.star_rating?.toString()} onValueChange={(value) => setFormData({ ...formData, star_rating: parseInt(value) })}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4, 5, 6, 7].map(rating => (
                  <SelectItem key={rating} value={rating.toString()}>{rating} Star</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Contact Information */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Contact Information
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="email" className="text-sm font-medium text-slate-700">Email</Label>
            <Input
              id="email"
              type="text"
              autoComplete="new-password"
              name="property_email_data"
              placeholder="e.g. info@example.com"
              value={formData.email}
              onChange={(e) => {
                setFormData({ ...formData, email: e.target.value });
                if (errors.email) setErrors({ ...errors, email: '' });
              }}
              onBlur={(e) => validateField('email', e.target.value)}
              className={`mt-1 ${errors.email ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
            />
            {errors.email && <p className="text-sm text-red-500 mt-1">{errors.email}</p>}
          </div>
          <div>
            <Label htmlFor="phone" className="text-sm font-medium text-slate-700">Phone</Label>
            <Input
              id="phone"
              placeholder="e.g. 9876543210 or +91 9876543210"
              value={formData.phone}
              onChange={(e) => {
                const value = e.target.value.replace(/[^\d+\s\-()]/g, '');
                setFormData({ ...formData, phone: value });
                if (errors.phone) setErrors({ ...errors, phone: '' });
              }}
              onBlur={(e) => validateField('phone', e.target.value)}
              className={`mt-1 ${errors.phone ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
            />
            {errors.phone && <p className="text-sm text-red-500 mt-1">{errors.phone}</p>}
          </div>
          <div>
            <Label htmlFor="alternate_phone" className="text-sm font-medium text-slate-700">Alternate Phone</Label>
            <Input
              id="alternate_phone"
              placeholder="e.g. 9876543210 or +91 9876543210"
              value={formData.alternate_phone}
              onChange={(e) => {
                const value = e.target.value.replace(/[^\d+\s\-()]/g, '');
                setFormData({ ...formData, alternate_phone: value });
                if (errors.alternate_phone) setErrors({ ...errors, alternate_phone: '' });
              }}
              onBlur={(e) => validateField('alternate_phone', e.target.value)}
              className={`mt-1 ${errors.alternate_phone ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
            />
            {errors.alternate_phone && <p className="text-sm text-red-500 mt-1">{errors.alternate_phone}</p>}
          </div>
        </div>
      </div>

      {/* Address Information */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Address Information
        </h3>
        
        <div>
          <Label htmlFor="address_line1" className="text-sm font-medium text-slate-700">Address Line 1 *</Label>
          <Input
            id="address_line1"
            value={formData.address_line1}
            onChange={(e) => setFormData({ ...formData, address_line1: e.target.value })}
            required
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="address_line2" className="text-sm font-medium text-slate-700">Address Line 2</Label>
          <Input
            id="address_line2"
            value={formData.address_line2}
            onChange={(e) => setFormData({ ...formData, address_line2: e.target.value })}
            className="mt-1"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="landmark" className="text-sm font-medium text-slate-700">Landmark</Label>
            <Input
              id="landmark"
              value={formData.landmark}
              onChange={(e) => setFormData({ ...formData, landmark: e.target.value })}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="pincode" className="text-sm font-medium text-slate-700">Pincode *</Label>
            <Input
              id="pincode"
              placeholder="e.g. 395001"
              maxLength={6}
              value={formData.pincode}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, '');
                setFormData({ ...formData, pincode: value });
                if (errors.pincode) setErrors({ ...errors, pincode: '' });
              }}
              onBlur={(e) => validateField('pincode', e.target.value)}
              required
              className={`mt-1 ${errors.pincode ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
            />
            {errors.pincode && <p className="text-sm text-red-500 mt-1">{errors.pincode}</p>}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="city" className="text-sm font-medium text-slate-700">City *</Label>
            <Input
              id="city"
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="state" className="text-sm font-medium text-slate-700">State *</Label>
            <Input
              id="state"
              value={formData.state}
              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="country" className="text-sm font-medium text-slate-700">Country *</Label>
            <Input
              id="country"
              value={formData.country}
              onChange={(e) => setFormData({ ...formData, country: e.target.value })}
              required
              className="mt-1"
            />
          </div>
        </div>
      </div>

      {/* Pricing Information */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Pricing Information
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="original_price" className="text-sm font-medium text-slate-700">Original Price</Label>
            <Input
              id="original_price"
              type="number"
              step="0.01"
              min="0"
              value={formData.original_price || ''}
              onChange={(e) => {
                const originalPrice = parseFloat(e.target.value) || 0;
                const discount = formData.discount || 0;
                const finalPrice = originalPrice - (originalPrice * discount / 100);
                setFormData({ 
                  ...formData, 
                  original_price: originalPrice,
                  final_price: finalPrice
                });
              }}
              placeholder="0.00"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="discount" className="text-sm font-medium text-slate-700">Discount (%)</Label>
            <Input
              id="discount"
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={formData.discount || ''}
              onChange={(e) => {
                const discount = parseFloat(e.target.value) || 0;
                const originalPrice = formData.original_price || 0;
                const finalPrice = originalPrice - (originalPrice * discount / 100);
                setFormData({ 
                  ...formData, 
                  discount: discount,
                  final_price: finalPrice
                });
              }}
              placeholder="0.00"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="final_price" className="text-sm font-medium text-slate-700">Final Price</Label>
            <Input
              id="final_price"
              type="number"
              step="0.01"
              min="0"
              value={formData.final_price || ''}
              onChange={(e) => setFormData({ ...formData, final_price: parseFloat(e.target.value) || 0 })}
              placeholder="0.00"
              className="bg-gray-50 mt-1"
              readOnly
            />
          </div>
        </div>
      </div>

      {/* Settings */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Settings
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="currency" className="text-sm font-medium text-slate-700">Currency</Label>
            <Input
              id="currency"
              value={formData.currency}
              onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="fiscal_year_start" className="text-sm font-medium text-slate-700">Fiscal Year Start</Label>
            <Input
              id="fiscal_year_start"
              type="date"
              value={formData.fiscal_year_start}
              onChange={(e) => setFormData({ ...formData, fiscal_year_start: e.target.value })}
              className="mt-1"
            />
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="check_in_time" className="text-sm font-medium text-slate-700">Check-in Time *</Label>
            <Input
              id="check_in_time"
              type="time"
              value={formData.check_in_time}
              onChange={(e) => setFormData({ ...formData, check_in_time: e.target.value })}
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="check_out_time" className="text-sm font-medium text-slate-700">Check-out Time *</Label>
            <Input
              id="check_out_time"
              type="time"
              value={formData.check_out_time}
              onChange={(e) => setFormData({ ...formData, check_out_time: e.target.value })}
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="late_check_out_until" className="text-sm font-medium text-slate-700">Late Check-out Until</Label>
            <Input
              id="late_check_out_until"
              type="time"
              value={formData.late_check_out_until}
              onChange={(e) => setFormData({ ...formData, late_check_out_until: e.target.value })}
              className="mt-1"
            />
          </div>
        </div>
        
        <div className="flex items-center space-x-2 pt-2">
          <Switch
            id="is_active"
            checked={formData.is_active}
            onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
          />
          <Label htmlFor="is_active" className="text-sm font-medium text-slate-700">Active Property</Label>
        </div>
      </div>

      {/* Images Section */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Property Images
        </h3>
        
        <SimpleImageManager
          images={images}
          onImagesChange={setImages}
          multiple={true}
        />
      </div>

      <div className="flex justify-end space-x-2 pt-6 border-t border-slate-200">
        <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? "Saving..." : property?.id ? "Update" : "Create"}
        </Button>
      </div>
    </form>
  );
};

export default PropertiesForm;