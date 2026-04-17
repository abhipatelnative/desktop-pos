import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Plus, Trash2, AlertTriangle } from 'lucide-react';

export interface GstRule {
  min_price: number;
  max_price: number | null;
  percentage: number;
}

export interface MasterProperty {
  id?: string;
  name: string;
  code: string;
  description?: string;
  email?: string;
  phone?: string;
  address_line1?: string;
  city?: string;
  state?: string;
  country: string;
  pincode?: string;
  gst_number?: string;
  gst_rules: GstRule[];
  razorpay_key_id?: string;
  razorpay_key_secret?: string;
  razorpay_webhook_secret?: string;
  is_razorpay_live: boolean;
  is_active: boolean;
  to_display_on_website: boolean;
  is_online_booking_available: boolean;
  is_gst_inclusive: boolean;
  // Invoice settings
  invoice_prefix: string;
  invoice_counter: number;
  invoice_start_from: number | null;
  invoice_num_digits: number;
  invoice_prefix_history: string[];
  // Bank details
  bank_name?: string;
  bank_account_holder_name?: string;
  bank_account_number?: string;
  bank_ifsc_code?: string;
  bank_branch?: string;
}

interface MasterPropertiesFormProps {
  property?: MasterProperty | null;
  onClose: () => void;
  onSuccess: () => void;
}

const MasterPropertiesForm: React.FC<MasterPropertiesFormProps> = ({ property, onClose, onSuccess }) => {
  const [formData, setFormData] = useState<MasterProperty>({
    name: '',
    code: '',
    description: '',
    email: '',
    phone: '',
    address_line1: '',
    city: '',
    state: '',
    country: 'India',
    pincode: '',
    gst_number: '',
    gst_rules: [],
    razorpay_key_id: '',
    razorpay_key_secret: '',
    razorpay_webhook_secret: '',
    is_razorpay_live: false,
    is_active: true,
    to_display_on_website: true,
    is_online_booking_available: false,
    is_gst_inclusive: false,
    // Invoice defaults
    invoice_prefix: 'INV',
    invoice_counter: 0,
    invoice_start_from: null,
    invoice_num_digits: 4,
    invoice_prefix_history: [],
    // Bank details
    bank_name: '',
    bank_account_holder_name: '',
    bank_account_number: '',
    bank_ifsc_code: '',
    bank_branch: '',
  });

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [invoiceWarning, setInvoiceWarning] = useState<string | null>(null);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const { toast } = useToast();

  // Live preview of next invoice number
  const invoicePreview = useMemo(() => {
    const num = formData.invoice_start_from ?? (formData.invoice_counter + 1);
    const padded = String(num).padStart(formData.invoice_num_digits, '0');
    return `${formData.invoice_prefix}${padded}`;
  }, [formData.invoice_prefix, formData.invoice_counter, formData.invoice_start_from, formData.invoice_num_digits]);

  useEffect(() => {
    if (property) {
      setFormData(property);
    }
  }, [property]);

  const handleAddGstRule = () => {
    let newMinPrice = 0;
    if (formData.gst_rules.length > 0) {
      const lastRule = formData.gst_rules[formData.gst_rules.length - 1];
      if (lastRule.max_price === null) {
        toast({
          title: 'Error',
          description: 'Cannot add a new rule after an open-ended (max infinity) rule.',
          variant: 'destructive',
        });
        return;
      }
      newMinPrice = lastRule.max_price + 1;
    }

    setFormData({
      ...formData,
      gst_rules: [
        ...formData.gst_rules,
        { min_price: newMinPrice, max_price: null, percentage: 0 }
      ]
    });
  };

  const handleRemoveGstRule = (index: number) => {
    const newRules = [...formData.gst_rules];
    newRules.splice(index, 1);
    setFormData({ ...formData, gst_rules: newRules });
  };

  const updateGstRule = (index: number, field: keyof GstRule, value: any) => {
    const newRules = [...formData.gst_rules];
    newRules[index] = { ...newRules[index], [field]: value };
    setFormData({ ...formData, gst_rules: newRules });
  };

  const validateGstRules = (): boolean => {
    const rules = formData.gst_rules;
    if (rules.length === 0) return true;

    // Check ascending MIN price
    for (let i = 1; i < rules.length; i++) {
      if (rules[i].min_price <= rules[i - 1].min_price) {
        toast({ title: 'Validation Error', description: 'GST Rule min prices must be in ascending order.', variant: 'destructive' });
        return false;
      }
      if (rules[i - 1].max_price !== null && rules[i].min_price !== rules[i - 1].max_price! + 1) {
        toast({ title: 'Validation Error', description: `Gap/Overlap detected. Rule ${i + 1} min price must be exactly 1 greater than previous max price.`, variant: 'destructive' });
        return false;
      }
    }

    // Check Max price null
    for (let i = 0; i < rules.length - 1; i++) {
      if (rules[i].max_price === null) {
        toast({ title: 'Validation Error', description: 'Only the last GST rule can have an infinite (null) max price.', variant: 'destructive' });
        return false;
      }
    }

    return true;
  };

  const validateField = (field: 'email' | 'phone' | 'pincode', value: string) => {
    let error = '';
    if (field === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      error = 'Please enter a valid email address.';
    }
    if (field === 'phone' && value) {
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

    if (!formData.name || !formData.code) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in required fields (Name and Code)',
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

    // Pincode validation — Indian standard: exactly 6 digits, first digit non-zero
    if (formData.pincode && !/^[1-9]\d{5}$/.test(formData.pincode)) {
      newErrors.pincode = 'Enter a valid 6-digit Indian pincode (e.g. 395001).';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      // Optional: still show a generic toast so the user knows submission failed
      toast({
        title: 'Validation Error',
        description: 'Please fix the errors in the form before submitting.',
        variant: 'destructive',
      });
      return;
    }

    // Clear previous errors if successful validation
    setErrors({});

    if (!validateGstRules()) {
      return;
    }

    setLoading(true);
    setInvoiceWarning(null);
    setInvoiceError(null);

    // Validate invoice settings via RPC if start_from or prefix changed
    if (property?.id && (formData.invoice_start_from !== null || formData.invoice_prefix !== (property?.invoice_prefix || 'INV'))) {
      try {
        const { data: validation, error: rpcError } = await (supabase.rpc as any)(
          'validate_invoice_settings',
          {
            p_master_id: property.id,
            p_prefix: formData.invoice_prefix,
            p_start_from: formData.invoice_start_from,
          }
        );

        if (rpcError) throw rpcError;

        if (validation && !validation.valid) {
          setInvoiceError(validation.message);
          setLoading(false);
          toast({
            title: 'Invoice Conflict',
            description: validation.message,
            variant: 'destructive',
          });
          return;
        }

        if (validation?.warning) {
          setInvoiceWarning(validation.warning);
        }
      } catch (rpcErr: any) {
        console.error('Invoice validation RPC error:', rpcErr);
        // Continue — DB constraint is the final safety net
      }
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const submitData = {
        ...formData,
        created_by: user?.id,
        updated_by: user?.id,
      };

      if (property?.id) {
        const { error } = await supabase
          .from('master_properties')
          .update(submitData)
          .eq('id', property.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('master_properties')
          .insert([submitData]);
        if (error) throw error;
      }

      toast({
        title: 'Success',
        description: `Master Property ${property?.id ? 'updated' : 'created'} successfully`,
      });
      onSuccess();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to save master property',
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="name" className="text-sm font-medium text-slate-700">Group/Master Name *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="code" className="text-sm font-medium text-slate-700">Code *</Label>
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
            value={formData.description || ''}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            rows={3}
            className="mt-1"
          />
        </div>
      </div>

      {/* Contact & Address */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Corporate Contact & Address
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="email" className="text-sm font-medium text-slate-700">Corporate Email</Label>
            <Input
              id="email"
              type="text"
              autoComplete="new-password"
              name="master_email_data_field"
              placeholder="e.g. info@example.com"
              value={formData.email || ''}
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
            <Label htmlFor="phone" className="text-sm font-medium text-slate-700">Corporate Phone</Label>
            <Input
              id="phone"
              placeholder="e.g. 9876543210 or +91 9876543210"
              value={formData.phone || ''}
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
        </div>
        <div>
          <Label htmlFor="address_line1" className="text-sm font-medium text-slate-700">Address</Label>
          <Input
            id="address_line1"
            value={formData.address_line1 || ''}
            onChange={(e) => setFormData({ ...formData, address_line1: e.target.value })}
            className="mt-1"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="city" className="text-sm font-medium text-slate-700">City</Label>
            <Input
              id="city"
              value={formData.city || ''}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="state" className="text-sm font-medium text-slate-700">State</Label>
            <Input
              id="state"
              value={formData.state || ''}
              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="pincode" className="text-sm font-medium text-slate-700">Pincode</Label>
            <Input
              id="pincode"
              placeholder="e.g. 395001"
              maxLength={6}
              value={formData.pincode || ''}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, '');
                setFormData({ ...formData, pincode: value });
                if (errors.pincode) setErrors({ ...errors, pincode: '' });
              }}
              onBlur={(e) => validateField('pincode', e.target.value)}
              className={`mt-1 ${errors.pincode ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
            />
            {errors.pincode && <p className="text-sm text-red-500 mt-1">{errors.pincode}</p>}
          </div>
        </div>
      </div>

      {/* Compliance & Payment Settings */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Payment & GST Configuration
        </h3>

        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mt-2">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label htmlFor="is_gst_inclusive" className="text-sm font-bold text-emerald-950 flex items-center gap-2">
                GST Inclusive Pricing
                {/* <span className="text-[10px] bg-emerald-200 text-emerald-800 px-1.5 py-0.5 rounded-full uppercase tracking-wider">New</span> */}
              </Label>
              <p className="text-xs text-emerald-800/70 leading-relaxed max-w-md">
                When enabled, property prices already include GST.
              </p>
            </div>
            <Switch
              id="is_gst_inclusive"
              checked={formData.is_gst_inclusive}
              onCheckedChange={(checked) => setFormData({ ...formData, is_gst_inclusive: checked })}
              className="data-[state=checked]:bg-emerald-600"
            />
          </div>
        </div>

        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium text-slate-700">Dynamic GST Rules</Label>
            <Button type="button" variant="outline" size="sm" onClick={handleAddGstRule}>
              <Plus className="h-4 w-4 mr-1" /> Add Rule
            </Button>
          </div>
          {formData.gst_rules.map((rule, idx) => (
            <div key={idx} className="flex gap-4 items-end bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div className="flex-1">
                <Label className="text-xs text-slate-500 uppercase tracking-wide">Min Price (₹)</Label>
                <Input type="number" min="0" value={rule.min_price} onChange={e => updateGstRule(idx, 'min_price', parseInt(e.target.value) || 0)} required className="mt-1" />
              </div>
              <div className="flex-1">
                <Label className="text-xs text-slate-500 uppercase tracking-wide">Max Price (₹) - Leave empty for infinity</Label>
                <Input type="number" min="1" value={rule.max_price === null ? '' : rule.max_price} onChange={e => updateGstRule(idx, 'max_price', e.target.value === '' ? null : parseInt(e.target.value))} className="mt-1" />
              </div>
              <div className="flex-1">
                <Label className="text-xs text-slate-500 uppercase tracking-wide">GST %</Label>
                <Input type="number" min="0" max="100" value={rule.percentage} onChange={e => updateGstRule(idx, 'percentage', parseInt(e.target.value) || 0)} required className="mt-1" />
              </div>
              <Button type="button" variant="ghost" className="text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => handleRemoveGstRule(idx)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-100">
          <div>
            <Label htmlFor="gst_number" className="text-sm font-medium text-slate-700">Central GST Number</Label>
            <Input
              id="gst_number"
              value={formData.gst_number || ''}
              onChange={(e) => setFormData({ ...formData, gst_number: e.target.value })}
              className="mt-1"
            />
          </div>
        </div>

        <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between">
            <Label className="font-semibold text-slate-800">Razorpay Integration</Label>
            <div className="flex items-center space-x-2">
              <Switch
                id="is_razorpay_live"
                checked={formData.is_razorpay_live}
                onCheckedChange={(checked) => setFormData({ ...formData, is_razorpay_live: checked })}
              />
              <Label htmlFor="is_razorpay_live" className={formData.is_razorpay_live ? "text-green-600 font-bold text-xs" : "text-amber-600 font-bold text-xs"}>
                {formData.is_razorpay_live ? 'LIVE MODE' : 'TEST MODE'}
              </Label>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="razorpay_key_id" className="text-xs text-slate-500 uppercase tracking-wide">Key ID</Label>
              <Input
                id="razorpay_key_id"
                placeholder="rzp_test_xxxxxx"
                value={formData.razorpay_key_id || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData({
                    ...formData,
                    razorpay_key_id: val,
                    is_online_booking_available: val && formData.razorpay_key_secret ? formData.is_online_booking_available : false
                  });
                }}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="razorpay_key_secret" className="text-xs text-slate-500 uppercase tracking-wide">Key Secret</Label>
              <Input
                id="razorpay_key_secret"
                type="password"
                placeholder="••••••••••••••••"
                value={formData.razorpay_key_secret || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData({
                    ...formData,
                    razorpay_key_secret: val,
                    is_online_booking_available: val && formData.razorpay_key_id ? formData.is_online_booking_available : false
                  });
                }}
                className="mt-1"
              />
            </div>
          </div>
        </div>


      </div>

      {/* Invoice Settings */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Invoice Settings
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="invoice_prefix" className="text-sm font-medium text-slate-700">Invoice Prefix *</Label>
            <Input
              id="invoice_prefix"
              value={formData.invoice_prefix}
              onChange={(e) => {
                const val = e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 10);
                setFormData({ ...formData, invoice_prefix: val });
                setInvoiceError(null);
                setInvoiceWarning(null);
              }}
              placeholder="e.g. INV, MNB, TAX"
              maxLength={10}
              className="mt-1 uppercase"
            />
            <p className="text-xs text-slate-400 mt-1">Letters only, e.g. INV, MNB</p>
          </div>
          <div>
            <Label htmlFor="invoice_num_digits" className="text-sm font-medium text-slate-700">Number of Digits</Label>
            <select
              id="invoice_num_digits"
              value={formData.invoice_num_digits}
              onChange={(e) => setFormData({ ...formData, invoice_num_digits: parseInt(e.target.value) })}
              className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {[3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>{n} digits (e.g. {'0'.repeat(n - 1)}1)</option>
              ))}
            </select>
          </div>
          <div>
            <Label className="text-sm font-medium text-slate-700">Current Counter</Label>
            <div className="mt-1 flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-600 font-mono">
              {formData.invoice_counter}
            </div>
            <p className="text-xs text-slate-400 mt-1">Read-only — last used number</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="invoice_start_from" className="text-sm font-medium text-slate-700">
              Start From (optional)
            </Label>
            <Input
              id="invoice_start_from"
              type="number"
              min={1}
              value={formData.invoice_start_from ?? ''}
              onChange={(e) => {
                const val = e.target.value === '' ? null : parseInt(e.target.value);
                setFormData({ ...formData, invoice_start_from: val });
                setInvoiceError(null);
                setInvoiceWarning(null);
              }}
              placeholder="Leave empty to continue from current counter"
              className="mt-1"
            />
            <p className="text-xs text-slate-400 mt-1">Set to override the next invoice number</p>
          </div>
          <div>
            <Label className="text-sm font-medium text-slate-700">Next Invoice Preview</Label>
            <div className="mt-1 flex h-10 items-center rounded-md border-2 border-dashed border-[#81928d]/40 bg-[#81928d]/5 px-3 text-sm font-mono font-bold text-[#1e2a23]">
              {invoicePreview}
            </div>
            <p className="text-xs text-slate-400 mt-1">Preview of the next invoice number</p>
          </div>
        </div>

        {/* Invoice validation messages */}
        {invoiceError && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200">
            <AlertTriangle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-red-800">Invoice Conflict</p>
              <p className="text-sm text-red-600 mt-0.5">{invoiceError}</p>
            </div>
          </div>
        )}
        {invoiceWarning && !invoiceError && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
            <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-800">Prefix Warning</p>
              <p className="text-sm text-amber-600 mt-0.5">{invoiceWarning}</p>
            </div>
          </div>
        )}
      </div>

      {/* Website & Booking Settings */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Website & Booking Settings
        </h3>

        <div className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
          {/* Toggle 1: Display on Website */}
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="to_display_on_website" className="text-sm font-medium text-slate-800">
                Display on Website
              </Label>
              <p className="text-xs text-slate-500">
                When enabled, all properties under this group will appear on the public properties page.
              </p>
            </div>
            <Switch
              id="to_display_on_website"
              checked={formData.to_display_on_website}
              onCheckedChange={(checked) => {
                setFormData({
                  ...formData,
                  to_display_on_website: checked,
                  // Auto-disable online booking when website display is turned off or keys are missing
                  is_online_booking_available: (checked && formData.razorpay_key_id && formData.razorpay_key_secret) ? formData.is_online_booking_available : false,
                });
              }}
            />
          </div>

          {/* Divider */}
          <div className="border-t border-slate-200" />

          {/* Toggle 2: Online Booking Available */}
            <div className={`flex items-center justify-between ${(!formData.to_display_on_website || !formData.razorpay_key_id || !formData.razorpay_key_secret) ? 'opacity-50' : ''}`}>
            <div className="space-y-0.5">
              <Label htmlFor="is_online_booking_available" className="text-sm font-medium text-slate-800">
                Online Booking Available
              </Label>
              <p className="text-xs text-slate-500">
                {!formData.to_display_on_website
                  ? 'Enable "Display on Website" first to allow online booking.'
                  : (!formData.razorpay_key_id || !formData.razorpay_key_secret)
                  ? 'Add Razorpay Key ID and Secret first to enable online booking.'
                  : 'When enabled, "Book Now" will start the online booking flow. When disabled, an inquiry form will be shown.'}
              </p>
            </div>
            <Switch
              id="is_online_booking_available"
              checked={formData.is_online_booking_available}
              disabled={!formData.to_display_on_website || !formData.razorpay_key_id || !formData.razorpay_key_secret}
              onCheckedChange={(checked) => setFormData({ ...formData, is_online_booking_available: checked })}
            />
          </div>
        </div>
      </div>

      {/* Bank Details */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Bank Details
        </h3>
        <p className="text-xs text-slate-500">These details will appear in the Bank Details section of invoice PDFs generated for this property group.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="bank_name" className="text-sm font-medium text-slate-700">Bank Name</Label>
            <Input
              id="bank_name"
              value={formData.bank_name || ''}
              onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
              placeholder="e.g. IndusInd Bank"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="bank_account_holder_name" className="text-sm font-medium text-slate-700">Account Holder Name</Label>
            <Input
              id="bank_account_holder_name"
              value={formData.bank_account_holder_name || ''}
              onChange={(e) => setFormData({ ...formData, bank_account_holder_name: e.target.value })}
              placeholder="e.g. Meadow De Jalsa"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="bank_account_number" className="text-sm font-medium text-slate-700">Account Number</Label>
            <Input
              id="bank_account_number"
              value={formData.bank_account_number || ''}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, '');
                setFormData({ ...formData, bank_account_number: val });
              }}
              placeholder="e.g. 259998511543"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="bank_ifsc_code" className="text-sm font-medium text-slate-700">IFSC Code</Label>
            <Input
              id="bank_ifsc_code"
              value={formData.bank_ifsc_code || ''}
              onChange={(e) => {
                const val = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 11);
                setFormData({ ...formData, bank_ifsc_code: val });
              }}
              placeholder="e.g. INDB0000094"
              maxLength={11}
              className="mt-1"
            />
            {formData.bank_ifsc_code && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(formData.bank_ifsc_code) && (
              <p className="text-xs text-red-500 mt-1">Invalid IFSC format. Expected: ABCD0123456</p>
            )}
          </div>
          <div>
            <Label htmlFor="bank_branch" className="text-sm font-medium text-slate-700">Branch Name</Label>
            <Input
              id="bank_branch"
              value={formData.bank_branch || ''}
              onChange={(e) => setFormData({ ...formData, bank_branch: e.target.value })}
              placeholder="e.g. Bardoli"
              className="mt-1"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <div className="flex items-center space-x-2">
          <Switch
            id="is_active"
            checked={formData.is_active}
            onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
          />
          <Label htmlFor="is_active" className="text-sm font-medium text-slate-700">Active Group</Label>
        </div>
        <div className="flex space-x-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading} className="bg-[#81928d] hover:bg-[#6d7d78] text-white">
            {loading ? "Saving..." : property?.id ? "Update" : "Create"}
          </Button>
        </div>
      </div>
    </form>
  );
};

export default MasterPropertiesForm;
