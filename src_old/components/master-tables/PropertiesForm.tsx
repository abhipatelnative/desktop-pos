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
  const [loading, setLoading] = useState(false);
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
    if (property) {
      setFormData({
        ...property,
        fiscal_year_start: property.fiscal_year_start?.split('T')[0] || '2024-04-01',
      });
      fetchPropertyImages(property.id!);
    }
  }, [property]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate required fields
    if (!formData.name || !formData.code || !formData.address_line1 || !formData.city || !formData.state || !formData.country || !formData.pincode) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in all required fields',
        variant: 'destructive',
      });
      return;
    }
    
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      const submitData = {
        ...formData,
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
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-lg sm:text-xl">Basic Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name">Property Name *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="code">Property Code *</Label>
              <Input
                id="code"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                required
              />
            </div>
          </div>
          
          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
            />
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="type">Property Type *</Label>
              <Select value={formData.type} onValueChange={(value) => setFormData({ ...formData, type: value })}>
                <SelectTrigger>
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
              <Label htmlFor="category">Category *</Label>
              <Select value={formData.category} onValueChange={(value) => setFormData({ ...formData, category: value })}>
                <SelectTrigger>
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
              <Label htmlFor="star_rating">Star Rating</Label>
              <Select value={formData.star_rating?.toString()} onValueChange={(value) => setFormData({ ...formData, star_rating: parseInt(value) })}>
                <SelectTrigger>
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
        </CardContent>
      </Card>

      {/* Contact Information */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-lg sm:text-xl">Contact Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="alternate_phone">Alternate Phone</Label>
              <Input
                id="alternate_phone"
                value={formData.alternate_phone}
                onChange={(e) => setFormData({ ...formData, alternate_phone: e.target.value })}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Address Information */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-lg sm:text-xl">Address Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div>
            <Label htmlFor="address_line1">Address Line 1 *</Label>
            <Input
              id="address_line1"
              value={formData.address_line1}
              onChange={(e) => setFormData({ ...formData, address_line1: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="address_line2">Address Line 2</Label>
            <Input
              id="address_line2"
              value={formData.address_line2}
              onChange={(e) => setFormData({ ...formData, address_line2: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="landmark">Landmark</Label>
              <Input
                id="landmark"
                value={formData.landmark}
                onChange={(e) => setFormData({ ...formData, landmark: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="pincode">Pincode *</Label>
              <Input
                id="pincode"
                value={formData.pincode}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '');
                  setFormData({ ...formData, pincode: value });
                }}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="city">City *</Label>
              <Input
                id="city"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="state">State *</Label>
              <Input
                id="state"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="country">Country *</Label>
              <Input
                id="country"
                value={formData.country}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                required
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Pricing Information */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-lg sm:text-xl">Pricing Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="original_price">Original Price</Label>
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
              />
            </div>
            <div>
              <Label htmlFor="discount">Discount (%)</Label>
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
              />
            </div>
            <div>
              <Label htmlFor="final_price">Final Price</Label>
              <Input
                id="final_price"
                type="number"
                step="0.01"
                min="0"
                value={formData.final_price || ''}
                onChange={(e) => setFormData({ ...formData, final_price: parseFloat(e.target.value) || 0 })}
                placeholder="0.00"
                className="bg-gray-50"
                readOnly
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Settings */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-lg sm:text-xl">Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="currency">Currency</Label>
              <Input
                id="currency"
                value={formData.currency}
                onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="fiscal_year_start">Fiscal Year Start</Label>
              <Input
                id="fiscal_year_start"
                type="date"
                value={formData.fiscal_year_start}
                onChange={(e) => setFormData({ ...formData, fiscal_year_start: e.target.value })}
              />
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="check_in_time">Check-in Time *</Label>
              <Input
                id="check_in_time"
                type="time"
                value={formData.check_in_time}
                onChange={(e) => setFormData({ ...formData, check_in_time: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="check_out_time">Check-out Time *</Label>
              <Input
                id="check_out_time"
                type="time"
                value={formData.check_out_time}
                onChange={(e) => setFormData({ ...formData, check_out_time: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="late_check_out_until">Late Check-out Until</Label>
              <Input
                id="late_check_out_until"
                type="time"
                value={formData.late_check_out_until}
                onChange={(e) => setFormData({ ...formData, late_check_out_until: e.target.value })}
              />
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <Switch
              id="is_active"
              checked={formData.is_active}
              onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
            />
            <Label htmlFor="is_active">Active</Label>
          </div>
        </CardContent>
      </Card>

      {/* Images Section */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-lg sm:text-xl">Property Images</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <SimpleImageManager
            images={images}
            onImagesChange={setImages}
            multiple={true}
          />
        </CardContent>
      </Card>

      <div className="flex justify-end space-x-2">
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