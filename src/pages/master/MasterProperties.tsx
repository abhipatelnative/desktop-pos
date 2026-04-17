import React, { useState, useEffect } from "react";
import { Plus, Edit, Trash2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import MasterPropertiesForm, { MasterProperty } from "@/components/master-tables/MasterPropertiesForm";
import { PermissionGuard } from "@/components/PermissionGuard";

const MasterProperties = () => {
  return (
    <PermissionGuard module="Properties" action="view">
      <MasterPropertiesContent />
    </PermissionGuard>
  );
};

const MasterPropertiesContent = () => {
  const [properties, setProperties] = useState<MasterProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingProperty, setEditingProperty] = useState<MasterProperty | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetchProperties();
  }, []);

  const fetchProperties = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("master_properties")
        .select("*")
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setProperties(data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch master properties",
        variant: "destructive",
      });
      setProperties([]);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (property: MasterProperty) => {
    if (!window.confirm(`Are you sure you want to delete ${property.name}?`)) return;

    try {
      const { error } = await supabase
        .from("master_properties")
        .update({ is_deleted: true })
        .eq("id", property.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Master Property deleted successfully",
      });
      fetchProperties();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete property",
        variant: "destructive",
      });
    }
  };

  const filteredProperties = properties.filter((prop) =>
    prop.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    prop.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="mx-auto">
      {/* Page Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30 mb-6">
        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex-1">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
                Master <span className="text-[#81928d]">Properties</span>
              </h1>
              <p className="text-slate-300 text-sm sm:text-base">
                Manage property groups, central GST rules, and payment integrations.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <PermissionGuard module="Properties" action="add" fallback={null}>
                <Button
                  onClick={() => setShowForm(true)}
                  className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg rounded-xl font-medium"
                >
                  <Plus className="w-4 h-4" />
                  Master Group
                </Button>
              </PermissionGuard>
            </div>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="bg-white rounded-2xl border border-[#81928d]/20 p-5 shadow-sm ring-1 ring-[#81928d]/10 mb-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#81928d]" />
          <Input
            type="text"
            placeholder="Search by group name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-11 h-11 rounded-xl border-[#81928d]/30 focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d]"
          />
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-6">
        {loading ? (
          <div className="col-span-full p-12 text-center text-slate-500">Loading master properties...</div>
        ) : filteredProperties.length === 0 ? (
          <div className="col-span-full p-12 text-center text-slate-500">
            No master properties found. Click "Master Group" to create one.
          </div>
        ) : (
          filteredProperties.map((property) => (
            <div key={property.id} className="group">
              <Card className="group hover:shadow-xl transition-all duration-300 border-slate-200 overflow-hidden bg-white h-full flex flex-col">
                <CardContent className="p-5 flex-1 flex flex-col relative">
                  <div className="absolute top-4 right-4 flex gap-2">
                    <Badge variant={property.is_active ? "default" : "secondary"} className={property.is_active ? "bg-green-100 text-green-800" : ""}>
                      {property.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <div className="mb-4 pt-2">
                    <CardTitle className="text-xl text-slate-900 mb-1">
                      {property.name}
                    </CardTitle>
                    <div className="text-sm font-semibold text-[#81928d]">{property.code}</div>
                  </div>

                  <div className="space-y-3 mb-6 flex-1">
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                      <div className="text-xs text-slate-500 mb-1">GST Configuration</div>
                      <div className="text-sm">
                        {property.gst_rules?.length ? `${property.gst_rules.length} Dynamic Slab(s)` : 'No slabs defined'}
                      </div>
                    </div>
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                      <div className="text-xs text-slate-500 mb-1">Invoice Format</div>
                      <div className="flex gap-2 items-center">
                        <span className="text-sm font-mono font-semibold text-[#1e2a23]">
                          {property.invoice_prefix || 'INV'}-{'#'.repeat(property.invoice_num_digits || 4)}
                        </span>
                        <span className="text-xs text-slate-400">Counter: {property.invoice_counter ?? 0}</span>
                      </div>
                    </div>
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                      <div className="text-xs text-slate-500 mb-1">Razorpay Status</div>
                      <div className="flex gap-2 items-center">
                        <span className="text-sm font-medium">{property.razorpay_key_id ? 'Configured' : 'Missing'}</span>
                        {property.razorpay_key_id && (
                          <Badge variant="outline" className={property.is_razorpay_live ? "border-green-500 text-green-700" : "border-amber-500 text-amber-700"}>
                            {property.is_razorpay_live ? 'LIVE' : 'TEST'}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                      <div className="text-xs text-slate-500 mb-1">Website & Booking</div>
                      <div className="flex gap-2 items-center flex-wrap">
                        <Badge variant="outline" className={property.to_display_on_website ? "border-green-500 text-green-700" : "border-slate-400 text-slate-500"}>
                          {property.to_display_on_website ? 'On Website' : 'Hidden'}
                        </Badge>
                        <Badge variant="outline" className={property.is_online_booking_available ? "border-blue-500 text-blue-700" : "border-slate-400 text-slate-500"}>
                          {property.is_online_booking_available ? 'Online Booking' : 'Inquiry Only'}
                        </Badge>
                        <Badge variant="outline" className={property.is_gst_inclusive ? "border-emerald-500 text-emerald-700" : "border-slate-400 text-slate-500"}>
                          {property.is_gst_inclusive ? 'GST Inclusive' : 'GST Exclusive'}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 mt-auto">
                    <PermissionGuard module="Properties" action="edit" fallback={null}>
                      <Button variant="outline" size="sm" onClick={() => { setEditingProperty(property); setShowForm(true); }} className="flex-1 hover:bg-amber-500 hover:text-white">
                        <Edit className="h-4 w-4 mr-1" /> Edit
                      </Button>
                    </PermissionGuard>
                    <PermissionGuard module="Properties" action="delete" fallback={null}>
                      <Button variant="outline" size="sm" onClick={() => handleDelete(property)} className="hover:bg-red-500 hover:text-white hover:border-red-500">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </PermissionGuard>
                  </div>
                </CardContent>
              </Card>
            </div>
          ))
        )}
      </div>

      {showForm && (
        <Dialog open={showForm} onOpenChange={(open) => { if (!open) { setShowForm(false); setEditingProperty(null); } }}>
          <DialogContent
            className="max-w-4xl max-h-[95vh] bg-white p-0 flex flex-col [&>button]:hidden"
            onPointerDownOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => e.preventDefault()}
          >
            <div className="flex h-full min-h-0">
              <div className="flex-1 flex flex-col min-h-0">
                {/* Fixed Header */}
                <div className="flex-shrink-0 p-6 border-b border-slate-200">
                  <DialogHeader>
                    <div className="flex justify-between items-center">
                      <DialogTitle className="text-2xl font-semibold text-slate-900">
                        {editingProperty ? 'Edit Master Property' : 'Add New Master Property'}
                      </DialogTitle>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => { setShowForm(false); setEditingProperty(null); }}
                        className="h-8 w-8 p-0 hover:bg-slate-100"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </DialogHeader>
                </div>

                {/* Scrollable Form Content */}
                <div className="flex-1 overflow-y-auto p-6 scrollbar-hide">
                  <MasterPropertiesForm
                    property={editingProperty}
                    onClose={() => { setShowForm(false); setEditingProperty(null); }}
                    onSuccess={() => { fetchProperties(); setShowForm(false); setEditingProperty(null); }}
                  />
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default MasterProperties;
