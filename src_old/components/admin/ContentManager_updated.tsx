import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { ImageUploadField } from './ImageUploadField';
import { IconDropdown } from '@/components/ui/icon-dropdown';
import {
  Plus,
  Edit,
  Trash2,
  Save,
  X,
  Image as ImageIcon,
  Star,
  MapPin,
  Upload,
  Users
} from 'lucide-react';



interface Property {
  id: string;
  name: string;
  description: string;
  image_url: string;
  location: string;
  price_per_night: number;
  rating: number;
  amenities: string[];
  property_type: string;
  capacity: string;
  size: string;
  features: string[];
  original_price: number;
  discount_percentage: number;
  available: boolean;
  is_featured: boolean;
  is_active: boolean;
}

interface SwipeCard {
  id: string;
  title: string;
  description: string;
  image_url: string;
  display_order: number;
  is_active: boolean;
}

interface EventShowcase {
  id: string;
  title: string;
  description: string;
  image_url: string;
  category: string;
  display_order: number;
  is_active: boolean;
}

interface CompanySetting {
  id: string;
  setting_key: string;
  setting_value: string;
  setting_type: string;
  category: string;
  description: string;
  is_active: boolean;
}

interface TeamMember {
  id: string;
  name: string;
  position: string;
  experience: string;
  specialty: string;
  bio: string;
  image_url: string;
  display_order: number;
  is_active: boolean;
}

interface Service {
  id: string;
  title: string;
  description: string;
  icon: string;
  display_order: number;
  is_active: boolean;
}

interface DiningExperience {
  id: string;
  title: string;
  description: string;
  icon: string;
  items: string[];
  display_order: number;
  is_active: boolean;
}

interface Menu {
  id: string;
  title: string;
  description: string;
  pdf_url: string;
  display_order: number;
  is_active: boolean;
}

interface AccommodationType {
  id: string;
  title: string;
  description: string;
  icon: string;
  features: string[];
  price: string;
  display_order: number;
  is_active: boolean;
}

interface EventPackage {
  id: string;
  title: string;
  description: string;
  capacity: string;
  features: string[];
  price: string;
  display_order: number;
  is_active: boolean;
}

interface Amenity {
  id: string;
  title: string;
  display_order: number;
  is_active: boolean;
}

interface OperatingHour {
  id: string;
  service_name: string;
  icon: string;
  schedule: Record<string, string>;
  display_order: number;
  is_active: boolean;
}

interface CelebrationEvent {
  id: string;
  title: string;
  description: string;
  image_url: string;
  category: string;
  display_order: number;
  is_active: boolean;
}

interface EventVenuePackage {
  id: string;
  title: string;
  description: string;
  icon: string;
  price: string;
  display_order: number;
  is_active: boolean;
}

interface GalleryImage {
  id: string;
  title: string;
  image_url: string;
  display_order: number;
  is_active: boolean;
}

interface FAQ {
  id: string;
  question: string;
  answer: string;
  display_order: number;
  is_active: boolean;
}

interface FeatureFlag {
  id: string;
  flag_key: string;
  flag_name: string;
  description: string;
  is_enabled: boolean;
  category: string;
}

interface ContactMessage {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  inquiry_type: string;
  preferred_date: string;
  message: string;
  status: string;
  created_at: string;
}

export const ContentManager: React.FC = () => {

  const [properties, setProperties] = useState<Property[]>([]);
  const [swipeCards, setSwipeCards] = useState<SwipeCard[]>([]);
  const [eventsShowcase, setEventsShowcase] = useState<EventShowcase[]>([]);
  const [companySettings, setCompanySettings] = useState<CompanySetting[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [diningExperiences, setDiningExperiences] = useState<DiningExperience[]>([]);
  const [menus, setMenus] = useState<Menu[]>([]);
  const [accommodationTypes, setAccommodationTypes] = useState<AccommodationType[]>([]);
  const [eventPackages, setEventPackages] = useState<EventPackage[]>([]);
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [operatingHours, setOperatingHours] = useState<OperatingHour[]>([]);
  const [celebrationEvents, setCelebrationEvents] = useState<CelebrationEvent[]>([]);
  const [eventVenuePackages, setEventVenuePackages] = useState<EventVenuePackage[]>([]);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlag[]>([]);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [editingType, setEditingType] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem('contentManagerActiveTab') || 'swipe-cards';
  });
  const { toast } = useToast();

  useEffect(() => {
    fetchAllContent();
  }, []);

  const fetchAllContent = async () => {
    try {
      const [propertiesData, swipeCardsData, eventsData, settingsData, teamData, servicesData, diningData, menusData, accommodationData, eventPackagesData, amenitiesData, operatingHoursData, celebrationEventsData, eventVenuePackagesData, galleryImagesData, contactMessagesData, faqsData, featureFlagsData] = await Promise.all([
        supabase.from('properties').select('*').order('created_at', { ascending: false }),
        supabase.from('swipe_cards').select('*').order('display_order'),
        supabase.from('events_showcase').select('*').order('display_order'),
        supabase.from('company_settings').select('*').order('category, setting_key'),
        supabase.from('team_members').select('*').order('display_order'),
        supabase.from('services').select('*').order('display_order'),
        supabase.from('dining_experiences').select('*').order('display_order'),
        supabase.from('menus').select('*').order('display_order'),
        supabase.from('accommodation_types').select('*').order('display_order'),
        supabase.from('event_packages').select('*').order('display_order'),
        supabase.from('amenities').select('*').order('display_order'),
        supabase.from('operating_hours').select('*').order('display_order'),
        supabase.from('celebration_events').select('*').order('display_order'),
        supabase.from('event_venue_packages').select('*').order('display_order'),
        supabase.from('gallery_images').select('*').order('display_order'),
        supabase.from('contact_messages').select('*').order('created_at', { ascending: false }),
        supabase.from('faqs').select('*').order('display_order'),
        supabase.from('feature_flags').select('*').order('category, flag_name')
      ]);

      console.log('Settings data:', settingsData);


      setProperties(propertiesData.data || []);
      setSwipeCards(swipeCardsData.data || []);
      setEventsShowcase(eventsData.data || []);
      setCompanySettings(settingsData.data || []);
      setTeamMembers(teamData.data || []);
      setServices(servicesData.data || []);
      setDiningExperiences(diningData.data || []);
      setMenus(menusData.data || []);
      setAccommodationTypes(accommodationData.data || []);
      setEventPackages(eventPackagesData.data || []);
      setAmenities(amenitiesData.data || []);
      setOperatingHours(operatingHoursData.data || []);
      setCelebrationEvents(celebrationEventsData.data || []);
      setEventVenuePackages(eventVenuePackagesData.data || []);
      setGalleryImages(galleryImagesData.data || []);
      setContactMessages(contactMessagesData.data || []);
      setFaqs(faqsData.data || []);
      setFeatureFlags(featureFlagsData.data || []);
    } catch (error) {
      console.error('Error fetching content:', error);
      toast({
        title: "Error",
        description: "Failed to fetch content",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (type: string, data: any) => {
    try {
      console.log('Saving:', type, data);

      // Clean data - remove undefined values and ensure proper types
      const cleanData = Object.fromEntries(
        Object.entries(data).filter(([_, v]) => v !== undefined && v !== '')
      );

      // Remove temporary text fields that don't exist in database
      delete cleanData.amenities_text;
      delete cleanData.features_text;

      // Ensure numeric fields are properly typed
      if (cleanData.price_per_night) {
        cleanData.price_per_night = parseFloat(cleanData.price_per_night);
      }
      if (cleanData.original_price) {
        cleanData.original_price = parseFloat(cleanData.original_price);
      }
      if (cleanData.rating) {
        cleanData.rating = parseFloat(cleanData.rating);
      }
      if (cleanData.discount_percentage) {
        cleanData.discount_percentage = parseInt(cleanData.discount_percentage);
      }
      if (cleanData.display_order) {
        cleanData.display_order = parseInt(cleanData.display_order);
      }

      let result;
      if (cleanData.id) {
        // Update existing item
        const { id, created_at, updated_at, ...updateData } = cleanData;
        result = await supabase
          .from(type as 'properties' | 'swipe_cards' | 'events_showcase' | 'team_members' | 'services' | 'dining_experiences' | 'menus' | 'accommodation_types' | 'event_packages' | 'amenities' | 'operating_hours' | 'celebration_events' | 'event_venue_packages' | 'gallery_images' | 'faqs' | 'feature_flags')
          .update(updateData)
          .eq('id', id)
          .select();
      } else {
        // Create new item
        const { id, created_at, updated_at, ...insertData } = cleanData;
        result = await supabase
          .from(type as 'properties' | 'swipe_cards' | 'events_showcase' | 'team_members' | 'services' | 'dining_experiences' | 'menus' | 'accommodation_types' | 'event_packages' | 'amenities' | 'operating_hours' | 'celebration_events' | 'event_venue_packages' | 'gallery_images' | 'faqs' | 'feature_flags')
          .insert([insertData])
          .select();
      }

      console.log('Save result:', result);

      if (result.error) throw result.error;

      toast({
        title: "Success",
        description: `Item saved successfully`,
      });

      await fetchAllContent();
      setEditingItem(null);
      setEditingType('');
    } catch (error) {
      console.error('Error saving:', error);
      toast({
        title: "Error",
        description: `Failed to save: ${error.message}`,
        variant: "destructive"
      });
    }
  };

  const handleDelete = async (type: string, id: string) => {
    if (!confirm('Are you sure you want to delete this item?')) {
      return;
    }

    try {
      console.log('Deleting:', type, id);
      const result = await supabase
        .from(type as 'properties' | 'swipe_cards' | 'events_showcase' | 'team_members' | 'services' | 'dining_experiences' | 'menus' | 'accommodation_types' | 'event_packages' | 'amenities' | 'operating_hours' | 'celebration_events' | 'event_venue_packages' | 'gallery_images' | 'faqs' | 'feature_flags')
        .delete()
        .eq('id', id);

      console.log('Delete result:', result);

      if (result.error) throw result.error;

      // Force refresh by updating state directly
      if (type === 'properties') {
        setProperties(prev => prev.filter(p => p.id !== id));

      } else if (type === 'swipe_cards') {
        setSwipeCards(prev => prev.filter(p => p.id !== id));
      } else if (type === 'events_showcase') {
        setEventsShowcase(prev => prev.filter(p => p.id !== id));
      } else if (type === 'team_members') {
        setTeamMembers(prev => prev.filter(p => p.id !== id));
      } else if (type === 'services') {
        setServices(prev => prev.filter(p => p.id !== id));
      } else if (type === 'dining_experiences') {
        setDiningExperiences(prev => prev.filter(p => p.id !== id));
      } else if (type === 'menus') {
        setMenus(prev => prev.filter(p => p.id !== id));
      } else if (type === 'accommodation_types') {
        setAccommodationTypes(prev => prev.filter(p => p.id !== id));
      } else if (type === 'event_packages') {
        setEventPackages(prev => prev.filter(p => p.id !== id));
      } else if (type === 'amenities') {
        setAmenities(prev => prev.filter(p => p.id !== id));
      } else if (type === 'operating_hours') {
        setOperatingHours(prev => prev.filter(p => p.id !== id));
      } else if (type === 'celebration_events') {
        setCelebrationEvents(prev => prev.filter(p => p.id !== id));
      } else if (type === 'event_venue_packages') {
        setEventVenuePackages(prev => prev.filter(p => p.id !== id));
      } else if (type === 'gallery_images') {
        setGalleryImages(prev => prev.filter(p => p.id !== id));
      } else if (type === 'faqs') {
        setFaqs(prev => prev.filter(p => p.id !== id));
      } else if (type === 'feature_flags') {
        setFeatureFlags(prev => prev.filter(p => p.id !== id));
      }

      toast({
        title: "Success",
        description: "Item deleted successfully",
      });

      fetchAllContent();
    } catch (error) {
      console.error('Error deleting:', error);
      toast({
        title: "Error",
        description: `Failed to delete: ${error.message}`,
        variant: "destructive"
      });
    }
  };

  const startEditing = (type: string, item?: any) => {
    setEditingType(type);
    if (item) {
      setEditingItem(item);
    } else {
      // Set default values based on type
      if (type === 'properties') {
        setEditingItem({
          name: '',
          description: '',
          image_url: '',
          location: '',
          property_type: 'hotel',
          capacity: '',
          size: '',
          price_per_night: 0,
          original_price: 0,
          discount_percentage: 0,
          rating: 4.5,
          amenities: [],
          features: [],
          available: true,
          is_featured: false,
          is_active: true
        });
      } else if (type === 'events_showcase') {
        setEditingItem({
          title: '',
          description: '',
          image_url: '',
          category: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'company_settings') {
        setEditingItem({
          setting_key: '',
          setting_value: '',
          setting_type: 'text',
          category: 'contact',
          description: '',
          is_active: true,
          is_deleted: false
        });
      } else if (type === 'team_members') {
        setEditingItem({
          name: '',
          position: '',
          experience: '',
          specialty: '',
          bio: '',
          image_url: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'services') {
        setEditingItem({
          title: '',
          description: '',
          icon: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'dining_experiences') {
        setEditingItem({
          title: '',
          description: '',
          icon: '',
          items: [],
          display_order: 0,
          is_active: true
        });
      } else if (type === 'menus') {
        setEditingItem({
          title: '',
          description: '',
          pdf_url: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'accommodation_types') {
        setEditingItem({
          title: '',
          description: '',
          icon: '',
          features: [],
          price: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'event_packages') {
        setEditingItem({
          title: '',
          description: '',
          capacity: '',
          features: [],
          price: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'amenities') {
        setEditingItem({
          title: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'operating_hours') {
        setEditingItem({
          service_name: '',
          icon: '',
          schedule: {},
          display_order: 0,
          is_active: true
        });
      } else if (type === 'celebration_events') {
        setEditingItem({
          title: '',
          description: '',
          image_url: '',
          category: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'event_venue_packages') {
        setEditingItem({
          title: '',
          description: '',
          icon: '',
          price: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'gallery_images') {
        setEditingItem({
          title: '',
          image_url: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'faqs') {
        setEditingItem({
          question: '',
          answer: '',
          display_order: 0,
          is_active: true
        });
      } else if (type === 'feature_flags') {
        setEditingItem({
          flag_key: '',
          flag_name: '',
          is_enabled: false,
          category: 'general'
        });
      } else {
        setEditingItem({
          title: '',
          description: '',
          image_url: '',
          display_order: 0,
          is_active: true
        });
      }
    }
  };

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `${editingType}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('images')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('images')
        .getPublicUrl(filePath);

      setEditingItem({
        ...editingItem,
        image_url: data.publicUrl
      });

      toast({
        title: "Success",
        description: "Image uploaded successfully",
      });
    } catch (error) {
      console.error('Error uploading image:', error);
      toast({
        title: "Error",
        description: "Failed to upload image",
        variant: "destructive"
      });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const triggerImageUpload = () => {
    const input = document.getElementById(`image-upload-input-${editingType}`) as HTMLInputElement;
    input?.click();
  };



  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#81928d] mx-auto"></div>
          <p className="text-slate-600">Loading content...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] rounded-2xl p-6 text-white">
        <h1 className="text-3xl font-bold font-serif mb-2">Content Management</h1>
        <p className="text-white/80">Manage website content including carousel, features, and properties</p>
      </div>

      <Tabs value={activeTab} onValueChange={(value) => {
        // Don't change tabs if a form is currently being edited
        if (editingItem) {
          return;
        }
        setActiveTab(value);
        localStorage.setItem('contentManagerActiveTab', value);
      }} className="space-y-6">
        {/* Modern Tab Navigation */}
        <div className="bg-white rounded-xl border border-slate-200 p-2">
          <div className="overflow-x-auto">
            <TabsList className="grid w-max min-w-full grid-cols-9 bg-slate-50 rounded-lg p-1">
              <TabsTrigger value="swipe-cards" className="whitespace-nowrap data-[state=active]:bg-white data-[state=active]:text-[#81928d] data-[state=active]:shadow-sm">Swipe Cards</TabsTrigger>
              <TabsTrigger value="events" className="whitespace-nowrap data-[state=active]:bg-white data-[state=active]:text-[#81928d] data-[state=active]:shadow-sm">Events Showcase</TabsTrigger>
              <TabsTrigger value="properties" className="whitespace-nowrap data-[state=active]:bg-white data-[state=active]:text-[#81928d] data-[state=active]:shadow-sm">Properties</TabsTrigger>
              <TabsTrigger value="team" className="whitespace-nowrap data-[state=active]:bg-white data-[state=active]:text-[#81928d] data-[state=active]:shadow-sm">Team Members</TabsTrigger>
              <TabsTrigger value="dining" className="whitespace-nowrap data-[state=active]:bg-white data-[state=active]:text-[#81928d] data-[state=active]:shadow-sm">Services</TabsTrigger>
              <TabsTrigger value="celebrations" className="whitespace-nowrap data-[state=active]:bg-white data-[state=active]:text-[#81928d] data-[state=active]:shadow-sm">Events & Venues</TabsTrigger>
              <TabsTrigger value="messages" className="whitespace-nowrap data-[state=active]:bg-white data-[state=active]:text-[#81928d] data-[state=active]:shadow-sm">Contact Messages</TabsTrigger>
              <TabsTrigger value="flags" className="whitespace-nowrap data-[state=active]:bg-white data-[state=active]:text-[#81928d] data-[state=active]:shadow-sm">Feature Flags</TabsTrigger>
              <TabsTrigger value="settings" className="whitespace-nowrap data-[state=active]:bg-white data-[state=active]:text-[#81928d] data-[state=active]:shadow-sm">Settings</TabsTrigger>
            </TabsList>
          </div>
        </div>

        <TabsContent value="dining" className="space-y-6">
          {/* Section Header */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-2xl font-semibold text-slate-900">Services</h2>
                <p className="text-slate-600 mt-1">Manage hotel services and dining experiences</p>
              </div>
            </div>
          </div>

          {/* What We Offer Services */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-xl font-semibold text-slate-900">What We Offer Services</h3>
                <p className="text-slate-600 mt-1">Main services displayed on the homepage</p>
              </div>
              <Button
                onClick={() => startEditing('services')}
                className="bg-[#81928d] hover:bg-[#6d7d78] text-white rounded-lg px-4 py-2 shadow-md hover:shadow-lg transition-all duration-200"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Service
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {services.map((service) => (
                <Card key={service.id} className="group hover:shadow-lg transition-all duration-300 border-slate-200 overflow-hidden">
                  <CardHeader className="pb-3 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="w-12 h-12 bg-[#81928d]/10 rounded-lg flex items-center justify-center">
                        <span className="text-[#81928d] text-lg">{service.icon}</span>
                      </div>
                      <Badge variant={service.is_active ? "default" : "secondary"} className="text-xs">
                        {service.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <CardTitle className="text-lg text-slate-900 mb-1">{service.title}</CardTitle>
                    <CardDescription className="text-slate-600 text-sm line-clamp-2">{service.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => startEditing('services', service)}
                        className="flex-1 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors text-xs"
                      >
                        <Edit className="h-3 w-3 mr-1" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDelete('services', service.id)}
                        className="hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors text-xs"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999]" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100vh' }}>
          <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>
                  {editingItem.id ? 'Edit' : 'Add'} {editingType.slice(0, -1)}
                </CardTitle>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingItem(null);
                    setEditingType('');
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Services Form */}
              {editingType === 'services' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="title" className="text-slate-700 font-medium">Service Title</Label>
                    <Input
                      id="title"
                      value={editingItem.title || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                      className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                      placeholder="Enter service title"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-700 font-medium">Service Icon</Label>
                    <IconDropdown
                      value={editingItem.icon || ''}
                      onChange={(value) => setEditingItem({ ...editingItem, icon: value })}
                      label="Select Service Icon"
                      iconSet="services"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description" className="text-slate-700 font-medium">Description</Label>
                    <Textarea
                      id="description"
                      value={editingItem.description || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                      className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] min-h-[100px]"
                      placeholder="Describe the service and what it offers to guests"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="display_order" className="text-slate-700 font-medium">Display Order</Label>
                    <Input
                      id="display_order"
                      type="number"
                      value={editingItem.display_order || 0}
                      onChange={(e) => setEditingItem({ ...editingItem, display_order: parseInt(e.target.value) || 0 })}
                      className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                      placeholder="0"
                    />
                  </div>
                </>
              )}

              {/* Active Status */}
              {editingType !== 'feature_flags' && editingType !== 'contact_messages' && (
                <div className="flex items-center space-x-3 p-4 bg-slate-50 rounded-lg">
                  <Switch
                    id="is_active"
                    checked={editingItem.is_active !== false}
                    onCheckedChange={(checked) => setEditingItem({ ...editingItem, is_active: checked })}
                  />
                  <Label htmlFor="is_active" className="text-slate-700 font-medium">Active Status</Label>
                  <span className="text-sm text-slate-500">
                    {editingItem.is_active ? 'This item will be visible on the website' : 'This item will be hidden from the website'}
                  </span>
                </div>
              )}

              <div className="flex gap-2 pt-4">
                <Button
                  onClick={() => handleSave(editingType, editingItem)}
                  className="flex-1"
                >
                  <Save className="h-4 w-4 mr-2" />
                  Save
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditingItem(null);
                    setEditingType('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default ContentManager;