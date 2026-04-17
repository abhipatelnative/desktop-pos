import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { ImageUploadField } from "./ImageUploadField";
import SimpleImageManager from "../master-tables/SimpleImageManager";
import { IconDropdown } from "@/components/ui/icon-dropdown";
import GoogleReviews from "./GoogleReviews";
import { motion } from "framer-motion";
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
  Users,
  Wifi,
  Car,
  Dumbbell,
  Waves,
  Utensils,
  Coffee,
  Shield,
  Phone,
  Clock,
  Zap,
  Wine,
  ChefHat,
  UtensilsCrossed,
  Cake,
  Sunrise,
  Crown,
  Building2,
  PartyPopper,
  Sparkles,
  Heart,
  Calendar,
  Gift,
  Music,
  Camera,
  Flower,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Settings,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { PermissionGuard } from "@/components/PermissionGuard";
import { usePermissions } from "@/hooks/usePermissions";
interface Property {
  id: string;
  name: string;
  description: string;
  image_url: string;
  images?: string[];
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

// Helper function to render service icons
const renderServiceIcon = (iconName: string) => {
  const iconMap: { [key: string]: React.ComponentType<any> } = {
    Wifi: Wifi,
    Car: Car,
    Dumbbell: Dumbbell,
    Waves: Waves,
    Utensils: Utensils,
    Coffee: Coffee,
    Shield: Shield,
    Phone: Phone,
    MapPin: MapPin,
    Clock: Clock,
    Zap: Zap,
    Users: Users,
    PartyPopper: PartyPopper,
    Sparkles: Sparkles,
    Cake: Cake,
    Crown: Crown,
    Building2: Building2,
    Heart: Heart,
    Calendar: Calendar,
    Gift: Gift,
    Music: Music,
    Camera: Camera,
    Flower: Flower,
  };

  const IconComponent = iconMap[iconName];
  return IconComponent ? <IconComponent className="h-6 w-6" /> : null;
};

// Helper function to render dining experience icons
const renderDiningIcon = (iconName: string) => {
  const iconMap: { [key: string]: React.ComponentType<any> } = {
    Utensils,
    Coffee,
    Wine,
    ChefHat,
    UtensilsCrossed,
    Cake,
    Sunrise,
    Star,
  };

  const IconComponent = iconMap[iconName];
  return IconComponent ? <IconComponent className="h-5 w-5" /> : null;
};

// Helper function to render event package icons
const renderEventPackageIcon = (iconName: string) => {
  const iconMap: { [key: string]: React.ComponentType<any> } = {
    Crown: Crown,
    Building2: Building2,
    PartyPopper: PartyPopper,
    Sparkles: Sparkles,
    Heart: Heart,
    Users: Users,
    Calendar: Calendar,
    Gift: Gift,
    Music: Music,
    Camera: Camera,
    Utensils: Utensils,
    Cake: Cake,
    Star: Star,
    Flower: Flower,
  };

  const IconComponent = iconMap[iconName];
  if (IconComponent) {
    return <IconComponent className="h-6 w-6" />;
  }

  // Fallback: if icon not found, return null instead of showing text
  console.warn(`Icon "${iconName}" not found in event package icon map`);
  return null;
};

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
  icon: string;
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

const ContentManagerComponent: React.FC = () => {
  const [properties, setProperties] = useState<Property[]>([]);
  const [swipeCards, setSwipeCards] = useState<SwipeCard[]>([]);
  const [eventsShowcase, setEventsShowcase] = useState<EventShowcase[]>([]);
  const [companySettings, setCompanySettings] = useState<CompanySetting[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [diningExperiences, setDiningExperiences] = useState<
    DiningExperience[]
  >([]);
  const [menus, setMenus] = useState<Menu[]>([]);
  const [accommodationTypes, setAccommodationTypes] = useState<
    AccommodationType[]
  >([]);
  const [eventPackages, setEventPackages] = useState<EventPackage[]>([]);
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [operatingHours, setOperatingHours] = useState<OperatingHour[]>([]);
  const [celebrationEvents, setCelebrationEvents] = useState<
    CelebrationEvent[]
  >([]);
  const [eventVenuePackages, setEventVenuePackages] = useState<
    EventVenuePackage[]
  >([]);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlag[]>([]);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [editingType, setEditingType] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState<{
    [key: string]: number;
  }>({});
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem("contentManagerActiveTab") || "swipe-cards";
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{
    type: string;
    id: string;
    name?: string;
  } | null>(null);
  const { toast } = useToast();
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  useEffect(() => {
    fetchAllContent();
  }, []);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024);
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    const checkScroll = () => {
      if (scrollRef.current) {
        const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
        setCanScrollLeft(scrollLeft > 0);
        setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
      }
    };

    checkScroll();
    const scrollElement = scrollRef.current;
    if (scrollElement) {
      scrollElement.addEventListener("scroll", checkScroll);
      return () => scrollElement.removeEventListener("scroll", checkScroll);
    }
  }, [activeTab]);

  const scroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const scrollAmount = 200;
      scrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  const fetchAllContent = async () => {
    try {
      const [
        propertiesData,
        swipeCardsData,
        eventsData,
        settingsData,
        teamData,
        servicesData,
        diningData,
        menusData,
        accommodationData,
        eventPackagesData,
        amenitiesData,
        operatingHoursData,
        celebrationEventsData,
        eventVenuePackagesData,
        galleryImagesData,
        contactMessagesData,
        faqsData,
        featureFlagsData,
      ] = await Promise.all([
        supabase
          .from("properties")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("swipe_cards").select("*").order("display_order"),
        supabase.from("events_showcase").select("*").order("display_order"),
        supabase
          .from("company_settings")
          .select("*")
          .order("category, setting_key"),
        supabase.from("team_members").select("*").order("display_order"),
        supabase.from("services").select("*").order("display_order"),
        supabase.from("dining_experiences").select("*").order("display_order"),
        supabase.from("menus").select("*").order("display_order"),
        supabase.from("accommodation_types").select("*").order("display_order"),
        supabase.from("event_packages").select("*").order("display_order"),
        supabase.from("amenities").select("*").order("display_order"),
        supabase.from("operating_hours").select("*").order("display_order"),
        supabase.from("celebration_events").select("*").order("display_order"),
        supabase
          .from("event_venue_packages")
          .select("*")
          .order("display_order"),
        supabase.from("gallery_images").select("*").order("display_order"),
        supabase
          .from("contact_messages")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("faqs").select("*").order("display_order"),
        supabase.from("feature_flags").select("*").order("category, flag_name"),
      ]);

      console.log("Settings data:", settingsData);

      setProperties(propertiesData.data || []);

      // Initialize image indices for properties
      const indices: { [key: string]: number } = {};
      propertiesData.data?.forEach((property) => {
        indices[property.id] = 0;
      });
      setCurrentImageIndex(indices);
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
      console.error("Error fetching content:", error);
      toast({
        title: "Error",
        description: "Failed to fetch content",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (type: string, data: any) => {
    try {
      console.log("Saving:", type, data);

      // Validate required fields
      if (type === "team_members") {
        if (!data.name?.trim()) {
          toast({
            title: "Validation Error",
            description: "Full Name is required",
            variant: "destructive",
          });
          return;
        }
        if (data.name.trim().length < 2) {
          toast({
            title: "Validation Error",
            description: "Full Name must be at least 2 characters long",
            variant: "destructive",
          });
          return;
        }
        if (!/^[a-zA-Z\s.'-]+$/.test(data.name.trim())) {
          toast({
            title: "Validation Error",
            description:
              "Full Name can only contain letters, spaces, periods, hyphens, and apostrophes",
            variant: "destructive",
          });
          return;
        }
        if (!data.position?.trim()) {
          toast({
            title: "Validation Error",
            description: "Position is required",
            variant: "destructive",
          });
          return;
        }
      } else if (type === "swipe_cards" || type === "events_showcase") {
        if (!data.title?.trim()) {
          toast({
            title: "Validation Error",
            description: "Title is required",
            variant: "destructive",
          });
          return;
        }
      } else if (type === "properties") {
        if (!data.name?.trim()) {
          toast({
            title: "Validation Error",
            description: "Property name is required",
            variant: "destructive",
          });
          return;
        }
      } else if (type === "services" || type === "dining_experiences") {
        if (!data.title?.trim()) {
          toast({
            title: "Validation Error",
            description: "Title is required",
            variant: "destructive",
          });
          return;
        }
      }

      // Clean data - remove undefined values but allow empty strings for updates
      const cleanData = Object.fromEntries(
        Object.entries(data).filter(([_, v]) => v !== undefined)
      );

      // Remove temporary text fields that don't exist in database
      delete cleanData.amenities_text;
      delete cleanData.features_text;

      // Ensure images array is properly handled for properties
      if (type === "properties") {
        if (cleanData.images && cleanData.images.length > 0) {
          // Keep both images array and image_url for backward compatibility
          cleanData.image_url =
            cleanData.images[0] || cleanData.image_url || "";
        } else if (cleanData.image_url && !cleanData.images) {
          // If only image_url exists, create images array
          cleanData.images = [cleanData.image_url];
        }
      }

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
          .from(
            type as
              | "properties"
              | "swipe_cards"
              | "events_showcase"
              | "team_members"
              | "services"
              | "dining_experiences"
              | "menus"
              | "accommodation_types"
              | "event_packages"
              | "amenities"
              | "operating_hours"
              | "celebration_events"
              | "event_venue_packages"
              | "gallery_images"
              | "faqs"
              | "feature_flags"
          )
          .update(updateData)
          .eq("id", id)
          .select();
      } else {
        // Create new item
        const { id, created_at, updated_at, ...insertData } = cleanData;
        result = await supabase
          .from(
            type as
              | "properties"
              | "swipe_cards"
              | "events_showcase"
              | "team_members"
              | "services"
              | "dining_experiences"
              | "menus"
              | "accommodation_types"
              | "event_packages"
              | "amenities"
              | "operating_hours"
              | "celebration_events"
              | "event_venue_packages"
              | "gallery_images"
              | "faqs"
              | "feature_flags"
          )
          .insert([insertData])
          .select();
      }

      console.log("Save result:", result);

      if (result.error) throw result.error;

      toast({
        title: "Success",
        description: `Item saved successfully`,
      });

      await fetchAllContent();
      setEditingItem(null);
      setEditingType("");
    } catch (error) {
      console.error("Error saving:", error);
      toast({
        title: "Error",
        description: `Failed to save: ${error.message}`,
        variant: "destructive",
      });
    }
  };

  const handleDeleteClick = (type: string, id: string, name?: string) => {
    setItemToDelete({ type, id, name });
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;

    const { type, id } = itemToDelete;

    try {
      console.log("Deleting:", type, id);
      const result = await supabase
        .from(
          type as
            | "properties"
            | "swipe_cards"
            | "events_showcase"
            | "team_members"
            | "services"
            | "dining_experiences"
            | "menus"
            | "accommodation_types"
            | "event_packages"
            | "amenities"
            | "operating_hours"
            | "celebration_events"
            | "event_venue_packages"
            | "gallery_images"
            | "faqs"
            | "feature_flags"
        )
        .delete()
        .eq("id", id);

      console.log("Delete result:", result);

      if (result.error) throw result.error;

      // Force refresh by updating state directly
      if (type === "properties") {
        setProperties((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "swipe_cards") {
        setSwipeCards((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "events_showcase") {
        setEventsShowcase((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "team_members") {
        setTeamMembers((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "services") {
        setServices((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "dining_experiences") {
        setDiningExperiences((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "menus") {
        setMenus((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "accommodation_types") {
        setAccommodationTypes((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "event_packages") {
        setEventPackages((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "amenities") {
        setAmenities((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "operating_hours") {
        setOperatingHours((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "celebration_events") {
        setCelebrationEvents((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "event_venue_packages") {
        setEventVenuePackages((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "gallery_images") {
        setGalleryImages((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "faqs") {
        setFaqs((prev) => prev.filter((p) => p.id !== id));
      } else if (type === "feature_flags") {
        setFeatureFlags((prev) => prev.filter((p) => p.id !== id));
      }

      setDeleteDialogOpen(false);
      setItemToDelete(null);

      toast({
        title: "Success",
        description: "Item deleted successfully",
      });

      fetchAllContent();
    } catch (error) {
      console.error("Error deleting:", error);
      toast({
        title: "Error",
        description: `Failed to delete: ${error.message}`,
        variant: "destructive",
      });
    }
  };

  const nextImage = (propertyId: string, images: string[]) => {
    setCurrentImageIndex((prev) => ({
      ...prev,
      [propertyId]: (prev[propertyId] + 1) % images.length,
    }));
  };

  const prevImage = (propertyId: string, images: string[]) => {
    setCurrentImageIndex((prev) => ({
      ...prev,
      [propertyId]:
        prev[propertyId] === 0 ? images.length - 1 : prev[propertyId] - 1,
    }));
  };

  const startEditing = (type: string, item?: any) => {
    setEditingType(type);
    if (item) {
      // Handle properties with images array
      if (type === "properties" && item) {
        const processedItem = {
          ...item,
          images: item.images || (item.image_url ? [item.image_url] : []),
        };
        setEditingItem(processedItem);
      } else {
        setEditingItem(item);
      }
    } else {
      // Set default values based on type
      if (type === "properties") {
        setEditingItem({
          name: "",
          description: "",
          image_url: "",
          images: [],
          location: "",
          property_type: "hotel",
          capacity: "",
          size: "",
          price_per_night: 0,
          original_price: 0,
          discount_percentage: 0,
          rating: 4.5,
          amenities: [],
          features: [],
          available: true,
          is_featured: false,
          is_active: true,
        });
      } else if (type === "events_showcase") {
        setEditingItem({
          title: "",
          description: "",
          image_url: "",
          category: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "company_settings") {
        setEditingItem({
          setting_key: "",
          setting_value: "",
          setting_type: "text",
          category: "contact",
          description: "",
          is_active: true,
          is_deleted: false,
        });
      } else if (type === "team_members") {
        setEditingItem({
          name: "",
          position: "",
          experience: "",
          specialty: "",
          bio: "",
          image_url: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "services") {
        setEditingItem({
          title: "",
          description: "",
          icon: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "dining_experiences") {
        setEditingItem({
          title: "",
          description: "",
          icon: "",
          items: [],
          display_order: 0,
          is_active: true,
        });
      } else if (type === "menus") {
        setEditingItem({
          title: "",
          description: "",
          pdf_url: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "accommodation_types") {
        setEditingItem({
          title: "",
          description: "",
          icon: "",
          features: [],
          price: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "event_packages") {
        setEditingItem({
          title: "",
          description: "",
          capacity: "",
          features: [],
          price: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "amenities") {
        setEditingItem({
          title: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "operating_hours") {
        setEditingItem({
          service_name: "",
          icon: "",
          schedule: {},
          display_order: 0,
          is_active: true,
        });
      } else if (type === "celebration_events") {
        setEditingItem({
          title: "",
          description: "",
          image_url: "",
          category: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "event_venue_packages") {
        setEditingItem({
          title: "",
          description: "",
          icon: "",
          price: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "gallery_images") {
        setEditingItem({
          title: "",
          image_url: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "faqs") {
        setEditingItem({
          question: "",
          answer: "",
          display_order: 0,
          is_active: true,
        });
      } else if (type === "feature_flags") {
        setEditingItem({
          flag_key: "",
          flag_name: "",
          is_enabled: false,
          category: "general",
        });
      } else {
        setEditingItem({
          title: "",
          description: "",
          image_url: "",
          display_order: 0,
          is_active: true,
        });
      }
    }
  };

  const handleImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `${editingType}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("images")
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("images").getPublicUrl(filePath);

      // Handle properties with multiple images
      if (editingType === "properties") {
        const currentImages = editingItem.images || [];
        const newImages = [data.publicUrl, ...currentImages];
        setEditingItem({
          ...editingItem,
          image_url: data.publicUrl,
          images: newImages,
        });
      } else {
        setEditingItem({
          ...editingItem,
          image_url: data.publicUrl,
        });
      }

      toast({
        title: "Success",
        description: "Image uploaded successfully",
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
      event.target.value = "";
    }
  };

  const triggerImageUpload = () => {
    const input = document.getElementById(
      `image-upload-input-${editingType}`
    ) as HTMLInputElement;
    if (input) {
      input.click();
    } else {
      console.warn(`Image upload input not found for type: ${editingType}`);
    }
  };

  if (loading || permissionsLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#81928d] mx-auto"></div>
          <p className="text-slate-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Don't render PermissionGuard until permissions are loaded
  if (permissionsLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#81928d] mx-auto"></div>
          <p className="text-slate-600">Loading permissions...</p>
        </div>
      </div>
    );
  }

  return (
    <PermissionGuard module="content_manage" action="view">
      <div className="mx-auto px-2 sm:px-4 lg:px-6 space-y-6">
        {/* Elegant Page Header */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30">
          {/* Decorative gradients */}
          <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
          <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-emerald-500/10 rounded-full blur-3xl" />

          <div className="relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex-1">
                <h1
                  className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Content <span className="text-[#81928d]">Management</span>
                </h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  Manage website content including carousel, features, and
                  properties
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                  <div className="flex items-center gap-2 text-white">
                    <Settings className="w-5 h-5 text-[#81928d]" />
                    <span className="text-sm text-slate-300">Manager</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="bg-white rounded-2xl border border-[#81928d]/20 p-2 sm:p-4 shadow-sm ring-1 ring-[#81928d]/10">
          <div className="relative">
            {/* Left scroll button - only show on mobile/tablet */}
            {isMobile && canScrollLeft && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute left-0 top-1/2 -translate-y-1/2 z-10 h-8 w-8 p-0 bg-white/80 backdrop-blur-sm shadow-md hover:bg-[#81928d]/10 rounded-lg"
                onClick={() => scroll("left")}
              >
                <ChevronLeft className="h-4 w-4 text-[#81928d]" />
              </Button>
            )}

            {/* Right scroll button - only show on mobile/tablet */}
            {isMobile && canScrollRight && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute right-0 top-1/2 -translate-y-1/2 z-10 h-8 w-8 p-0 bg-white/80 backdrop-blur-sm shadow-md hover:bg-[#81928d]/10 rounded-lg"
                onClick={() => scroll("right")}
              >
                <ChevronRight className="h-4 w-4 text-[#81928d]" />
              </Button>
            )}

            {/* Scrollable tabs container */}
            <div
              ref={scrollRef}
              className="overflow-x-auto scrollbar-hide -mx-2 sm:mx-0"
            >
              <Tabs
                value={activeTab}
                onValueChange={(value) => {
                  if (editingItem) return;
                  setActiveTab(value);
                  localStorage.setItem("contentManagerActiveTab", value);
                }}
              >
                <TabsList
                  className={`
                  ${
                    isMobile
                      ? "flex w-max bg-[#81928d]/5 rounded-lg p-1 gap-0.5 sm:gap-1"
                      : "grid w-max min-w-full grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-9 bg-[#81928d]/5 rounded-lg p-1 gap-0.5 sm:gap-1"
                  }
                `}
                >
                  <TabsTrigger
                    value="swipe-cards"
                    className="text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d]"
                  >
                    <span className="hidden md:inline">Swipe Cards</span>
                    <span className="md:hidden">Cards</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="events"
                    className="text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d]"
                  >
                    <span className="hidden md:inline">Events Showcase</span>
                    <span className="md:hidden">Events</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="properties"
                    className="text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d]"
                  >
                    <span className="hidden xs:inline">Properties</span>
                    <span className="xs:hidden">Props</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="team"
                    className="text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d]"
                  >
                    <span className="hidden md:inline">Team Members</span>
                    <span className="md:hidden">Team</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="dining"
                    className="text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d]"
                  >
                    <span className="hidden xs:inline">Services</span>
                    <span className="xs:hidden">Svc</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="celebrations"
                    className="text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d]"
                  >
                    <span className="hidden md:inline">Events & Venues</span>
                    <span className="md:hidden">Venues</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="flags"
                    className="text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d]"
                  >
                    <span className="hidden md:inline">Feature Flags</span>
                    <span className="md:hidden">Flags</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="faqs"
                    className="text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d]"
                  >
                    FAQs
                  </TabsTrigger>
                  <TabsTrigger
                    value="settings"
                    className="text-[10px] xs:text-xs sm:text-sm px-2 sm:px-3 whitespace-nowrap flex-shrink-0 data-[state=active]:bg-[#81928d] data-[state=active]:text-white data-[state=inactive]:text-slate-600 data-[state=inactive]:hover:bg-[#81928d]/10 data-[state=inactive]:hover:text-[#81928d]"
                  >
                    <span className="hidden xs:inline">Settings</span>
                    <span className="xs:hidden">Set</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            if (editingItem) return;
            setActiveTab(value);
            localStorage.setItem("contentManagerActiveTab", value);
          }}
        >
          <TabsContent
            value="swipe-cards"
            className="space-y-4 sm:space-y-6 mt-4 sm:mt-6"
          >
            {/* Section Header */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <h2
                    className="text-lg sm:text-xl lg:text-2xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Swipe Cards
                  </h2>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm lg:text-base">
                    Manage homepage carousel cards
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("swipe_cards")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Swipe Card</span>
                      <span className="xs:hidden">Add Card</span>
                    </Button>
                  </motion.div>
                )}
              </div>
            </div>

            {/* Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 lg:gap-6">
              {swipeCards.map((card) => (
                <Card
                  key={card.id}
                  className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] overflow-hidden bg-white h-full hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1 rounded-2xl"
                >
                  <div className="relative aspect-video bg-slate-100 overflow-hidden">
                    <img
                      src={card.image_url}
                      alt={card.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-2 right-2">
                      <Badge
                        variant={card.is_active ? "default" : "secondary"}
                        className={`text-xs font-medium bg-white/90 backdrop-blur-sm ${
                          card.is_active
                            ? "text-green-800 border-green-200"
                            : "text-slate-600 border-slate-200"
                        }`}
                      >
                        {card.is_active ? "✓ Active" : "✕ Inactive"}
                      </Badge>
                    </div>
                  </div>
                  <CardContent className="p-4 flex-1 flex flex-col">
                    <div className="flex-1">
                      <CardTitle className="text-lg text-slate-900 mb-2 line-clamp-1">
                        {card.title}
                      </CardTitle>
                      <CardDescription className="text-slate-600 line-clamp-2 mb-3">
                        {card.description}
                      </CardDescription>
                    </div>
                    <div className="flex gap-2 mt-auto">
                      {hasPermission("content_manage", "edit") && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => startEditing("swipe_cards", card)}
                          className="flex-1 hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                        >
                          <Edit className="h-4 w-4 mr-1" />
                          Edit
                        </Button>
                      )}
                      {hasPermission("content_manage", "delete") && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            handleDeleteClick(
                              "swipe_cards",
                              card.id,
                              card.title
                            )
                          }
                          className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent
            value="events"
            className="space-y-4 sm:space-y-6 mt-4 sm:mt-6"
          >
            {/* Section Header */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <h2
                    className="text-lg sm:text-xl lg:text-2xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Events Showcase
                  </h2>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm lg:text-base">
                    Manage featured events and celebrations
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("events_showcase")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Event</span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
            </div>

            {/* Events Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 lg:gap-6">
              {eventsShowcase.map((event) => (
                <Card
                  key={event.id}
                  className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] overflow-hidden bg-white h-full hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1 rounded-2xl"
                >
                  <div className="relative aspect-video bg-slate-100 overflow-hidden">
                    <img
                      src={event.image_url}
                      alt={event.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-2 right-2">
                      <Badge
                        variant={event.is_active ? "default" : "secondary"}
                        className={`text-xs font-medium bg-white/90 backdrop-blur-sm ${
                          event.is_active
                            ? "text-green-800 border-green-200"
                            : "text-slate-600 border-slate-200"
                        }`}
                      >
                        {event.is_active ? "✓ Active" : "✕ Inactive"}
                      </Badge>
                    </div>
                  </div>
                  <CardContent className="p-4 flex-1 flex flex-col">
                    <div className="flex-1">
                      <CardTitle className="text-lg text-slate-900 mb-2 line-clamp-1">
                        {event.title}
                      </CardTitle>
                      <div className="mb-3 flex flex-wrap gap-1">
                        {event.category.split(",").map((cat, catIndex) => (
                          <Badge
                            key={catIndex}
                            variant="outline"
                            className="text-xs bg-[#81928d]/10 text-[#81928d] border-[#81928d]/20"
                          >
                            {cat.trim()}
                          </Badge>
                        ))}
                      </div>
                      <CardDescription className="text-slate-600 line-clamp-2">
                        {event.description}
                      </CardDescription>
                    </div>
                    <div className="flex gap-2 mt-auto">
                      {hasPermission("content_manage", "edit") && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => startEditing("events_showcase", event)}
                          className="flex-1 hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                        >
                          <Edit className="h-4 w-4 mr-1" />
                          Edit
                        </Button>
                      )}
                      {hasPermission("content_manage", "delete") && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            handleDeleteClick(
                              "events_showcase",
                              event.id,
                              event.title
                            )
                          }
                          className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent
            value="properties"
            className="space-y-4 sm:space-y-6 mt-4 sm:mt-6"
          >
            {/* Section Header */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <h2
                    className="text-lg sm:text-xl lg:text-2xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Properties
                  </h2>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm lg:text-base">
                    Manage accommodation properties and rooms
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("properties")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Property</span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
            </div>

            {/* Properties Grid - Same as Properties Master */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 lg:gap-6">
              {properties.map((property, index) => {
                const images =
                  property.images && property.images.length > 0
                    ? property.images
                    : property.image_url
                    ? [property.image_url]
                    : [
                        "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=400&auto=format&fit=crop",
                      ];
                const currentIndex = currentImageIndex[property.id] || 0;

                return (
                  <Card
                    key={property.id}
                    className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] overflow-hidden bg-white h-full hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1 rounded-2xl"
                  >
                    {/* Image Section */}
                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                      <img
                        src={images[currentIndex]}
                        alt={property.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />

                      {/* Image Navigation */}
                      {images.length > 1 && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-1 h-8 w-8"
                            onClick={(e) => {
                              e.stopPropagation();
                              prevImage(property.id, images);
                            }}
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-1 h-8 w-8"
                            onClick={(e) => {
                              e.stopPropagation();
                              nextImage(property.id, images);
                            }}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Button>

                          {/* Image Indicators */}
                          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                            {images.map((_, idx) => (
                              <div
                                key={idx}
                                className={`w-2 h-2 rounded-full transition-colors ${
                                  idx === currentIndex
                                    ? "bg-white"
                                    : "bg-white/50"
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}

                      {/* Status Badge */}
                      <div className="absolute top-2 right-2">
                        <Badge
                          variant={property.is_active ? "default" : "secondary"}
                          className={`text-xs font-medium bg-white/90 backdrop-blur-sm ${
                            property.is_active
                              ? "text-green-800 border-green-200"
                              : "text-slate-600 border-slate-200"
                          }`}
                        >
                          {property.is_active ? "✓ Active" : "✕ Inactive"}
                        </Badge>
                      </div>

                      {/* Image Count Badge */}
                      {images.length > 1 && (
                        <div className="absolute top-2 left-2">
                          <div className="flex items-center space-x-1 bg-[#81928d]/90 rounded-full px-2 py-1">
                            <ImageIcon className="h-3 w-3 text-white" />
                            <span className="text-xs font-medium text-white">
                              {images.length}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Content Section */}
                    <CardContent className="p-4 flex-1 flex flex-col">
                      <div className="flex-1">
                        <CardTitle className="text-lg text-slate-900 mb-2 line-clamp-1">
                          {property.name}
                        </CardTitle>
                        {property.description && (
                          <p className="text-slate-500 text-sm line-clamp-2 mb-3">
                            {property.description}
                          </p>
                        )}

                        {/* Property Details */}
                        <div className="grid grid-cols-2 gap-2 mb-4">
                          <div className="bg-slate-50 rounded-lg p-2">
                            <span className="text-xs text-slate-500 block">
                              Type
                            </span>
                            <span className="text-sm font-medium text-slate-900">
                              {property.property_type || "Hotel"}
                            </span>
                          </div>
                          <div className="bg-slate-50 rounded-lg p-2">
                            <span className="text-xs text-slate-500 block">
                              Rating
                            </span>
                            <span className="text-sm font-medium text-slate-900 flex items-center gap-1">
                              {property.rating || 4.5}{" "}
                              <span className="text-amber-400">⭐</span>
                            </span>
                          </div>
                          <div className="bg-slate-50 rounded-lg p-2 col-span-2">
                            <span className="text-xs text-slate-500 block">
                              Location
                            </span>
                            <span className="text-sm font-medium text-slate-900">
                              {property.location}
                            </span>
                          </div>
                          {property.price_per_night && (
                            <div className="bg-slate-50 rounded-lg p-2 col-span-2">
                              <span className="text-xs text-slate-500 block">
                                Price
                              </span>
                              <span className="text-sm font-medium text-[#81928d]">
                                ₹{property.price_per_night}/night
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex gap-2 mt-auto">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => startEditing("properties", property)}
                            className="flex-1 hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                          >
                            <Edit className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              handleDeleteClick(
                                "properties",
                                property.id,
                                property.name
                              )
                            }
                            className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent
            value="team"
            className="space-y-4 sm:space-y-6 mt-4 sm:mt-6"
          >
            {/* Section Header */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <h2
                    className="text-lg sm:text-xl lg:text-2xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Team Members
                  </h2>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm lg:text-base">
                    Manage your hotel staff and team members
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("team_members")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Team Member</span>
                      <span className="xs:hidden">Add Member</span>
                    </Button>
                  </motion.div>
                )}
              </div>
            </div>

            {/* Team Members Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
              {teamMembers.map((member) => (
                <Card
                  key={member.id}
                  className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] overflow-hidden hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1 rounded-2xl"
                >
                  <CardHeader className="pb-3">
                    <div className="aspect-square bg-slate-100 rounded-lg relative overflow-hidden">
                      <img
                        src={
                          member.image_url ||
                          "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?q=80&w=400&auto=format&fit=crop"
                        }
                        alt={member.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute top-2 right-2">
                        <Badge
                          variant={member.is_active ? "default" : "secondary"}
                          className="bg-white/90 text-slate-700"
                        >
                          {member.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <CardTitle className="text-lg text-slate-900 mb-2">
                        {member.name}
                      </CardTitle>
                      <div className="mb-3">
                        <Badge
                          variant="outline"
                          className="text-xs bg-[#81928d]/10 text-[#81928d] border-[#81928d]/20"
                        >
                          {member.position}
                        </Badge>
                      </div>
                      <div className="space-y-2 text-sm text-slate-600 mb-4">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Experience:</span>
                          <span>{member.experience}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Specialty:</span>
                          <span className="text-right">{member.specialty}</span>
                        </div>
                        {member.bio && (
                          <p className="text-xs text-slate-500 mt-2 line-clamp-2">
                            {member.bio}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {hasPermission("content_manage", "edit") && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => startEditing("team_members", member)}
                          className="flex-1 hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                        >
                          <Edit className="h-4 w-4 mr-1" />
                          Edit
                        </Button>
                      )}
                      {hasPermission("content_manage", "delete") && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleDeleteClick(
                              "team_members",
                              member.id,
                              member.name
                            )
                          }
                          className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent
            value="dining"
            className="space-y-4 sm:space-y-6 mt-4 sm:mt-6"
          >
            {/* Section Header */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <h2
                    className="text-lg sm:text-xl lg:text-2xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Services
                  </h2>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm lg:text-base">
                    Manage hotel services and dining experiences
                  </p>
                </div>
              </div>
            </div>

            {/* What We Offer Services */}
            <div className="bg-white rounded-lg sm:rounded-xl border border-slate-200 p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3 className="text-base sm:text-lg lg:text-xl font-semibold text-slate-900 truncate">
                    What We Offer Services
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Main services displayed on the homepage
                  </p>
                </div>
                <Button
                  onClick={() => startEditing("services")}
                  className="bg-[#81928d] hover:bg-[#6d7d78] text-white rounded-lg px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-200 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0"
                >
                  <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                  <span className="hidden xs:inline">Add Service</span>
                  <span className="xs:hidden">Add</span>
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {services.map((service) => (
                  <Card
                    key={service.id}
                    className="group hover:shadow-lg transition-all duration-300 border-slate-200 overflow-hidden"
                  >
                    <CardHeader className="pb-3 p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-12 h-12 bg-[#81928d]/10 rounded-lg flex items-center justify-center">
                          {service.icon && (
                            <span className="text-[#81928d]">
                              {renderServiceIcon(service.icon)}
                            </span>
                          )}
                        </div>
                        <Badge
                          variant={service.is_active ? "default" : "secondary"}
                          className="text-xs"
                        >
                          {service.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <CardTitle className="text-lg text-slate-900 mb-1">
                        {service.title}
                      </CardTitle>
                      <CardDescription className="text-slate-600 text-sm line-clamp-2">
                        {service.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <div className="flex gap-2">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startEditing("services", service)}
                            className="flex-1 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors text-xs"
                          >
                            <Edit className="h-3 w-3 mr-1" />
                            Edit
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleDeleteClick(
                                "services",
                                service.id,
                                service.title
                              )
                            }
                            className="hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors text-xs"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* Dining Experiences */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3
                    className="text-base sm:text-lg lg:text-xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Dining Experiences
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Detailed dining options and experiences
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("dining_experiences")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Experience</span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {diningExperiences.map((experience) => (
                  <Card
                    key={experience.id}
                    className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] overflow-hidden bg-white h-full hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1 rounded-2xl"
                  >
                    <CardHeader className="pb-3 p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-[#81928d]/10 rounded-lg flex items-center justify-center">
                          <span className="text-[#81928d]">
                            {renderDiningIcon(experience.icon)}
                          </span>
                        </div>
                        <Badge
                          variant={
                            experience.is_active ? "default" : "secondary"
                          }
                          className="text-xs"
                        >
                          {experience.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <CardTitle className="text-sm text-slate-900 mb-1">
                        {experience.title}
                      </CardTitle>
                      <CardDescription className="text-slate-600 text-xs line-clamp-2">
                        {experience.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <div className="text-xs text-slate-500 mb-3">
                        {experience.items?.length || 0} items included
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            startEditing("dining_experiences", experience)
                          }
                          className="flex-1 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors text-xs px-2 py-1 h-7"
                        >
                          <Edit className="h-3 w-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleDeleteClick(
                              "dining_experiences",
                              experience.id,
                              experience.title
                            )
                          }
                          className="hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors text-xs px-2 py-1 h-7"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* Menu PDFs */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3
                    className="text-base sm:text-lg lg:text-xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Menu PDFs
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Restaurant menus and dining information
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("menus")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Menu</span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {menus.map((menu) => (
                  <div
                    key={menu.id}
                    className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] p-4 rounded-2xl bg-white hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <div className="font-medium text-sm">{menu.title}</div>
                        <div className="text-xs text-slate-500">
                          {menu.description}
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startEditing("menus", menu)}
                            className="hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                          >
                            <Edit className="h-3 w-3" />
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleDeleteClick("menus", menu.id, menu.title)
                            }
                            className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-slate-700 mb-2">
                      <a
                        href={menu.pdf_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      >
                        View PDF
                      </a>
                    </div>
                    <Badge
                      variant={menu.is_active ? "default" : "secondary"}
                      className="mt-2"
                    >
                      {menu.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            {/* Accommodation Types */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3
                    className="text-base sm:text-lg lg:text-xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Accommodation Types
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Different types of rooms and accommodations
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("accommodation_types")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">
                        Add Accommodation
                      </span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {accommodationTypes.map((accommodation) => (
                  <div
                    key={accommodation.id}
                    className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] p-4 rounded-2xl bg-white hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-[#81928d]/10 rounded-lg flex items-center justify-center">
                          <span className="text-[#81928d]">
                            {renderServiceIcon(accommodation.icon) || (
                              <span className="text-xs font-medium">
                                {accommodation.icon}
                              </span>
                            )}
                          </span>
                        </div>
                        <div>
                          <div className="font-medium text-sm">
                            {accommodation.title}
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              startEditing("accommodation_types", accommodation)
                            }
                            className="hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                          >
                            <Edit className="h-3 w-3" />
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleDeleteClick(
                                "accommodation_types",
                                accommodation.id,
                                accommodation.title
                              )
                            }
                            className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-slate-700 mb-2">
                      {accommodation.description}
                    </div>
                    <div className="text-xs text-slate-600 mb-2">
                      {accommodation.features?.length || 0} features
                    </div>
                    <div className="text-xs font-medium text-emerald-900">
                      {accommodation.price}
                    </div>
                    <Badge
                      variant={
                        accommodation.is_active ? "default" : "secondary"
                      }
                      className="mt-2"
                    >
                      {accommodation.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            {/* Event Packages */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3
                    className="text-base sm:text-lg lg:text-xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Event Packages
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Special packages for events and celebrations
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("event_packages")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">
                        Add Event Package
                      </span>
                      <span className="xs:hidden">Add Package</span>
                    </Button>
                  </motion.div>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {eventPackages.map((eventPkg) => (
                  <div
                    key={eventPkg.id}
                    className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] p-4 rounded-2xl bg-white hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-[#81928d]/10 rounded-lg flex items-center justify-center">
                          <span className="text-[#81928d]">
                            {renderEventPackageIcon(eventPkg.icon) || (
                              <span className="text-xs font-medium">
                                {eventPkg.icon}
                              </span>
                            )}
                          </span>
                        </div>
                        <div>
                          <div className="font-medium text-sm">
                            {eventPkg.title}
                          </div>
                          <div className="text-xs text-slate-500">
                            {eventPkg.capacity}
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              startEditing("event_packages", eventPkg)
                            }
                            className="hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                          >
                            <Edit className="h-3 w-3" />
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleDeleteClick(
                                "event_packages",
                                eventPkg.id,
                                eventPkg.title
                              )
                            }
                            className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-slate-700 mb-2">
                      {eventPkg.description}
                    </div>
                    <div className="text-xs text-slate-600 mb-2">
                      {eventPkg.features?.length || 0} features
                    </div>
                    <div className="text-xs font-medium text-emerald-900">
                      {eventPkg.price}
                    </div>
                    <Badge
                      variant={eventPkg.is_active ? "default" : "secondary"}
                      className="mt-2"
                    >
                      {eventPkg.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            {/* Amenities */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3
                    className="text-base sm:text-lg lg:text-xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Premium Amenities
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Hotel amenities and facilities
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("amenities")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Amenity</span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {amenities.map((amenity) => (
                  <div
                    key={amenity.id}
                    className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] p-4 rounded-2xl bg-white hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex-1">
                        <div className="text-sm text-slate-700">
                          {amenity.title}
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startEditing("amenities", amenity)}
                            className="hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                          >
                            <Edit className="h-3 w-3" />
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleDeleteClick(
                                "amenities",
                                amenity.id,
                                amenity.title
                              )
                            }
                            className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <Badge
                      variant={amenity.is_active ? "default" : "secondary"}
                      className="mt-2"
                    >
                      {amenity.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent
            value="celebrations"
            className="space-y-4 sm:space-y-6 mt-4 sm:mt-6"
          >
            {/* Section Header */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
             <div className="flex-1 min-w-0">
                  <h2
                    className="text-lg sm:text-xl lg:text-2xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Events & Venues
                  </h2>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm lg:text-base">
                    Manage celebration events and venue packages
                  </p>
                </div>
            </div>

            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3
                    className="text-base sm:text-lg lg:text-xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Celebrate With Us Events
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Featured celebration events and occasions
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("celebration_events")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Event</span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
                {celebrationEvents.map((event) => (
                  <Card
                    key={event.id}
                    className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] overflow-hidden bg-white h-full hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1 rounded-2xl"
                  >
                    <CardHeader className="pb-3">
                      <div className="aspect-video bg-slate-100 rounded-lg relative overflow-hidden">
                        <img
                          src={event.image_url}
                          alt={event.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute top-2 right-2">
                          <Badge
                            variant={event.is_active ? "default" : "secondary"}
                            className="bg-white/90 text-slate-700"
                          >
                            {event.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <CardTitle className="text-lg text-slate-900 mb-2">
                          {event.title}
                        </CardTitle>
                        <div className="mb-3 flex flex-wrap gap-1">
                          {event.category.split(",").map((cat, catIndex) => (
                            <Badge
                              key={catIndex}
                              variant="outline"
                              className="text-xs bg-[#81928d]/10 text-[#81928d] border-[#81928d]/20"
                            >
                              {cat.trim()}
                            </Badge>
                          ))}
                        </div>
                        <CardDescription className="text-slate-600 line-clamp-2">
                          {event.description}
                        </CardDescription>
                      </div>
                      <div className="flex gap-2">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              startEditing("celebration_events", event)
                            }
                            className="flex-1 hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 border-[#81928d]/30 rounded-lg"
                          >
                            <Edit className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleDeleteClick(
                                "celebration_events",
                                event.id,
                                event.title
                              )
                            }
                            className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 border-red-300 rounded-lg"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3
                    className="text-base sm:text-lg lg:text-xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Event Packages
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Venue packages for different event types
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("event_venue_packages")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Package</span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {eventVenuePackages.map((pkg) => (
                  <Card
                    key={pkg.id}
                    className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] overflow-hidden bg-white h-full hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1 rounded-2xl"
                  >
                    <CardHeader className="pb-3 p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-12 h-12 bg-[#81928d]/10 rounded-lg flex items-center justify-center">
                          <span className="text-[#81928d]">
                            {renderEventPackageIcon(pkg.icon) || (
                              <span className="text-xs font-medium">
                                {pkg.icon}
                              </span>
                            )}
                          </span>
                        </div>

                        <Badge
                          variant={pkg.is_active ? "default" : "secondary"}
                          className="text-xs"
                        >
                          {pkg.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <CardTitle className="text-lg text-slate-900 mb-1">
                        {pkg.title}
                      </CardTitle>
                      <CardDescription className="text-slate-600 text-sm line-clamp-2">
                        {pkg.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <div className="text-sm font-medium text-emerald-900 mb-3">
                        {pkg.price}
                      </div>
                      <div className="flex gap-2">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              startEditing("event_venue_packages", pkg)
                            }
                            className="flex-1 hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 text-xs border-[#81928d]/30 rounded-lg"
                          >
                            <Edit className="h-3 w-3 mr-1" />
                            Edit
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleDeleteClick(
                                "event_venue_packages",
                                pkg.id,
                                pkg.title
                              )
                            }
                            className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 text-xs border-red-300 rounded-lg"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* Gallery Images */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3
                    className="text-base sm:text-lg lg:text-xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Gallery Images
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Hotel gallery and showcase images
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("gallery_images")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Image</span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                {galleryImages.map((image) => (
                  <div key={image.id} className="relative group">
                    <img
                      src={image.image_url}
                      alt={image.title}
                      className="w-full aspect-[4/3] object-cover rounded-2xl ring-1 ring-[#81928d]/20 group-hover:ring-[#81928d] transition-all duration-300 group-hover:shadow-lg"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition rounded-2xl flex items-center justify-center gap-1">
                      {hasPermission("content_manage", "edit") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-white hover:bg-white/20"
                          onClick={() => startEditing("gallery_images", image)}
                        >
                          <Edit className="h-3 w-3" />
                        </Button>
                      )}
                      {hasPermission("content_manage", "delete") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-white hover:bg-white/20"
                          onClick={() =>
                            handleDeleteClick(
                              "gallery_images",
                              image.id,
                              image.title
                            )
                          }
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-600 truncate">
                      {image.title}
                    </div>
                    <Badge
                      variant={image.is_active ? "default" : "secondary"}
                      className="mt-1"
                    >
                      {image.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent
            value="flags"
            className="space-y-4 sm:space-y-6 mt-4 sm:mt-6"
          >
            {/* Section Header */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <h2
                    className="text-lg sm:text-xl lg:text-2xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Feature Flags
                  </h2>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm lg:text-base">
                    Control application features and functionality
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    {/* <Button
                      onClick={() => startEditing("feature_flags")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add Feature Flag</span>
                      <span className="xs:hidden">Add Flag</span>
                    </Button> */}
                  </motion.div>
                )}
              </div>
            </div>

            <div className="space-y-6">
              {["properties", "bookings", "events", "pages", "general"].map(
                (category) => {
                  const categoryFlags = featureFlags.filter(
                    (f) => f.category === category
                  );
                  if (categoryFlags.length === 0) return null;

                  return (
                    <Card
                      key={category}
                      className="hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1 rounded-2xl"
                    >
                      <CardHeader>
                        <CardTitle
                          className="capitalize font-bold"
                          style={{ fontFamily: "'Cormorant Garamond', serif" }}
                        >
                          {category} Features
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {categoryFlags.map((flag) => (
                            <div
                              key={flag.id}
                              className="flex items-center justify-between p-4 rounded-xl border border-[#81928d]/20 hover:border-[#81928d] hover:shadow-lg transition-all duration-300 bg-white"
                            >
                              <div className="flex-1">
                                <div className="flex items-center gap-3">
                                  <Switch
                                    checked={flag.is_enabled}
                                    onCheckedChange={(checked) => {
                                      handleSave("feature_flags", {
                                        ...flag,
                                        is_enabled: checked,
                                      });
                                    }}
                                  />
                                  <div>
                                    <div className="font-medium text-sm">
                                      {flag.flag_name}
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      {flag.flag_key}
                                    </div>
                                    {flag.description && (
                                      <div className="text-xs text-slate-600 mt-1">
                                        {flag.description}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex gap-1">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    startEditing("feature_flags", flag)
                                  }
                                >
                                  {/* <Edit className="h-3 w-3" /> */}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    handleDeleteClick(
                                      "feature_flags",
                                      flag.id,
                                      flag.flag_name
                                    )
                                  }
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  );
                }
              )}
            </div>
          </TabsContent>

          <TabsContent
            value="faqs"
            className="space-y-4 sm:space-y-6 mt-4 sm:mt-6"
          >
            {/* Section Header */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <h2
                    className="text-lg sm:text-xl lg:text-2xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Frequently Asked Questions
                  </h2>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm lg:text-base">
                    Common questions and answers for customers
                  </p>
                </div>
                {hasPermission("content_manage", "add") && (
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Button
                      onClick={() => startEditing("faqs")}
                      className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white rounded-xl px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0 font-medium"
                    >
                      <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                      <span className="hidden xs:inline">Add FAQ</span>
                      <span className="xs:hidden">Add</span>
                    </Button>
                  </motion.div>
                )}
              </div>
            </div>

            {/* FAQs Grid */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
                {faqs.map((faq) => (
                  <Card
                    key={faq.id}
                    className="group hover:shadow-xl transition-all duration-300 border-[#81928d]/20 hover:border-[#81928d] hover:ring-2 hover:ring-[#81928d]/20 hover:-translate-y-1 rounded-2xl"
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between mb-2">
                        <CardTitle className="text-base text-slate-900 line-clamp-2 flex-1 mr-2">
                          {faq.question}
                        </CardTitle>
                        <Badge
                          variant={faq.is_active ? "default" : "secondary"}
                          className="text-xs"
                        >
                          {faq.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <CardDescription className="text-slate-600 text-sm line-clamp-3">
                        {faq.answer}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="flex gap-2">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startEditing("faqs", faq)}
                            className="flex-1 hover:bg-gradient-to-r hover:from-[#81928d] hover:to-[#6d7d78] hover:text-white hover:border-[#81928d] transition-all duration-300 text-xs border-[#81928d]/30 rounded-lg"
                          >
                            <Edit className="h-3 w-3 mr-1" />
                            Edit
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleDeleteClick("faqs", faq.id, faq.question)
                            }
                            className="hover:bg-gradient-to-r hover:from-red-500 hover:to-red-600 hover:text-white hover:border-red-500 transition-all duration-300 text-xs border-red-300 rounded-lg"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </TabsContent>

          {/* <TabsContent value="reviews" className="space-y-6">
          <GoogleReviews />
        </TabsContent> */}

          <TabsContent
            value="settings"
            className="space-y-4 sm:space-y-6 mt-4 sm:mt-6"
          >
            {/* Section Header */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/20 p-4 sm:p-6 shadow-sm ring-1 ring-[#81928d]/10">
             <div className="flex-1 min-w-0">
                  <h2
                    className="text-lg sm:text-xl lg:text-2xl font-bold text-[#1e2a23] truncate"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Settings
                  </h2>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm lg:text-base">
                    Manage application settings and configurations
                  </p>
                </div>
            </div>

            <div className="bg-white rounded-lg sm:rounded-xl border border-slate-200 p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3 className="text-base sm:text-lg lg:text-xl font-semibold text-slate-900 truncate">
                    What We Offer Services
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Main services displayed on the homepage
                  </p>
                </div>
                <Button
                  onClick={() => startEditing("services")}
                  className="bg-[#81928d] hover:bg-[#6d7d78] text-white rounded-lg px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-200 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0"
                >
                  <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                  <span className="hidden xs:inline">Add Service</span>
                  <span className="xs:hidden">Add</span>
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {services.map((service) => (
                  <Card
                    key={service.id}
                    className="group hover:shadow-lg transition-all duration-300 border-slate-200"
                  >
                    <CardHeader className="pb-3 p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-[#81928d]/10 rounded-lg flex items-center justify-center">
                          <span className="text-[#81928d]">
                            {renderServiceIcon(service.icon) || (
                              <span className="text-xs font-medium">
                                {service.icon}
                              </span>
                            )}
                          </span>
                        </div>

                        <Badge
                          variant={service.is_active ? "default" : "secondary"}
                          className="text-xs"
                        >
                          {service.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <CardTitle className="text-sm text-slate-900 mb-1">
                        {service.title}
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-600 line-clamp-2">
                        {service.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <div className="flex gap-2">
                        {hasPermission("content_manage", "edit") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startEditing("services", service)}
                            className="flex-1 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors text-xs"
                          >
                            <Edit className="h-3 w-3 mr-1" />
                            Edit
                          </Button>
                        )}
                        {hasPermission("content_manage", "delete") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleDeleteClick(
                                "services",
                                service.id,
                                service.title
                              )
                            }
                            className="hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors text-xs"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-lg sm:rounded-xl border border-slate-200 p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3 className="text-base sm:text-lg lg:text-xl font-semibold text-slate-900 truncate">
                    Operating Hours
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Service hours and schedules
                  </p>
                </div>
                <Button
                  onClick={() => startEditing("operating_hours")}
                  className="bg-[#81928d] hover:bg-[#6d7d78] text-white rounded-lg px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-200 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0"
                >
                  <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                  <span className="hidden sm:inline">Add Operating Hours</span>
                  <span className="sm:hidden">Add Hours</span>
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {operatingHours.map((hours) => (
                  <Card
                    key={hours.id}
                    className="group hover:shadow-lg transition-all duration-300 border-slate-200"
                  >
                    <CardHeader className="pb-3 p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-[#81928d]/10 rounded-lg flex items-center justify-center">
                          <span className="text-[#81928d]">
                            {renderServiceIcon(hours.icon) || (
                              <span className="text-xs font-medium">
                                {hours.icon}
                              </span>
                            )}
                          </span>
                        </div>

                        <Badge
                          variant={hours.is_active ? "default" : "secondary"}
                          className="text-xs"
                        >
                          {hours.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <CardTitle className="text-sm text-slate-900 mb-1">
                        {hours.service_name}
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-600">
                        {Object.keys(hours.schedule || {}).length} schedule
                        items
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => startEditing("operating_hours", hours)}
                          className="flex-1 hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors text-xs"
                        >
                          <Edit className="h-3 w-3 mr-1" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleDeleteClick(
                              "operating_hours",
                              hours.id,
                              hours.service_name
                            )
                          }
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

            <div className="bg-white rounded-lg sm:rounded-xl border border-slate-200 p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <h3 className="text-base sm:text-lg lg:text-xl font-semibold text-slate-900 truncate">
                    Company Settings
                  </h3>
                  <p className="text-slate-600 mt-1 text-xs sm:text-sm">
                    Basic company information and configurations
                  </p>
                </div>
                <Button
                  onClick={() => startEditing("company_settings")}
                  className="bg-[#81928d] hover:bg-[#6d7d78] text-white rounded-lg px-3 sm:px-4 py-2 shadow-md hover:shadow-lg transition-all duration-200 w-full sm:w-auto text-sm sm:text-base whitespace-nowrap flex-shrink-0"
                >
                  <Plus className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                  <span className="hidden xs:inline">Add Setting</span>
                  <span className="xs:hidden">Add</span>
                </Button>
              </div>

              <div className="space-y-4 sm:space-y-6">
                {["contact", "social", "company", "seo"].map((category) => {
                  const categorySettings = companySettings.filter(
                    (s) =>
                      s.category === category &&
                      s.setting_key !== "phone_secondary"
                  );
                  if (categorySettings.length === 0) return null;

                  return (
                    <div
                      key={category}
                      className="border border-slate-200 rounded-lg p-3 sm:p-4"
                    >
                      <h4 className="text-sm sm:text-base lg:text-lg font-medium text-slate-900 capitalize mb-3 sm:mb-4">
                        {category} Settings
                      </h4>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
                        {categorySettings.map((setting) => (
                          <Card
                            key={setting.id}
                            className="group hover:shadow-md transition-all duration-300 border-slate-200"
                          >
                            <CardHeader className="pb-3 p-4">
                              <div className="flex justify-between items-start mb-2">
                                <div className="flex-1">
                                  <CardTitle className="text-sm text-slate-900 mb-1">
                                    {setting.setting_key.replace(/_/g, " ")}
                                  </CardTitle>
                                  <CardDescription className="text-xs text-slate-500">
                                    {setting.description}
                                  </CardDescription>
                                </div>
                                <div className="flex gap-1">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      startEditing("company_settings", setting)
                                    }
                                  >
                                    <Edit className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      handleDeleteClick(
                                        "company_settings",
                                        setting.id,
                                        setting.setting_key
                                      )
                                    }
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                              <div className="text-sm text-slate-700 truncate bg-slate-50 p-2 rounded">
                                {setting.setting_value}
                              </div>
                            </CardHeader>
                          </Card>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {/* Edit Modal */}
        {editingItem && (
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-2 sm:p-4"
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: "100vw",
              height: "100vh",
            }}
          >
            <Card className="w-full max-w-[calc(100vw-1rem)] sm:max-w-md lg:max-w-lg xl:max-w-2xl max-h-[calc(100vh-1rem)] sm:max-h-[90vh] overflow-y-auto">
              <CardHeader className="p-3 sm:p-4 lg:p-6 sticky top-0 bg-white z-10 border-b">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base sm:text-lg lg:text-xl truncate">
                    {editingItem.id ? "Edit" : "Add"} {editingType.slice(0, -1)}
                  </CardTitle>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingItem(null);
                      setEditingType("");
                    }}
                    className="flex-shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 sm:space-y-4 p-3 sm:p-4 lg:p-6">
                {/* Swipe Cards Form */}
                {editingType === "swipe_cards" && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                      <div className="space-y-1.5 sm:space-y-2">
                        <Label
                          htmlFor="title"
                          className="text-slate-700 font-medium text-xs sm:text-sm"
                        >
                          Card Title
                        </Label>
                        <Input
                          id="title"
                          value={editingItem.title || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              title: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] text-sm sm:text-base"
                          placeholder="Enter an engaging title for the card"
                        />
                      </div>
                      <div className="space-y-1.5 sm:space-y-2">
                        <Label
                          htmlFor="display_order"
                          className="text-slate-700 font-medium text-xs sm:text-sm"
                        >
                          Display Order
                        </Label>
                        <Input
                          id="display_order"
                          type="number"
                          value={editingItem.display_order || 0}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              display_order: parseInt(e.target.value) || 0,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] text-sm sm:text-base"
                          placeholder="0"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="description"
                        className="text-slate-700 font-medium"
                      >
                        Description
                      </Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] min-h-[100px]"
                        placeholder="Write a compelling description that will attract visitors"
                      />
                    </div>

                    {/* Image Upload Section */}
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">
                        Card Image
                      </Label>
                      <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-[#81928d] transition-colors">
                        {editingItem.image_url ? (
                          <div className="space-y-4">
                            <img
                              src={editingItem.image_url}
                              alt="Preview"
                              className="w-full h-48 object-cover rounded-lg"
                            />
                            <div className="flex gap-2 justify-center">
                              {/* <Button
                                type="button"
                                onClick={triggerImageUpload}
                                variant="outline"
                                className="hover:bg-[#81928d] hover:text-white"
                              >
                                <Upload className="h-4 w-4 mr-2" />
                                Change Image
                              </Button> */}
                              <Button
                                type="button"
                                onClick={() =>
                                  setEditingItem({
                                    ...editingItem,
                                    image_url: "",
                                  })
                                }
                                variant="outline"
                                className="hover:bg-red-500 hover:text-white"
                              >
                                Remove
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <ImageIcon className="h-12 w-12 text-slate-400 mx-auto" />
                            <div>
                              <p className="text-slate-600 mb-2">
                                Upload a high-quality image for the carousel
                              </p>
                              <p className="text-sm text-slate-500 mb-4">
                                Recommended: 1920x1080px or 16:9 aspect ratio
                              </p>
                              <Button
                                type="button"
                                onClick={triggerImageUpload}
                                disabled={uploading}
                                className="bg-[#81928d] hover:bg-[#6d7d78]"
                              >
                                {uploading ? "Uploading..." : "Choose Image"}
                              </Button>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleImageUpload}
                                disabled={uploading}
                                className="hidden"
                                id={`image-upload-input-${editingType}`}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* Events Showcase Form */}
                {editingType === "events_showcase" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="title"
                          className="text-slate-700 font-medium"
                        >
                          Event Title
                        </Label>
                        <Input
                          id="title"
                          value={editingItem.title || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              title: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="Enter event title"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label
                          htmlFor="category"
                          className="text-slate-700 font-medium"
                        >
                          Category
                        </Label>
                        <Input
                          id="category"
                          value={editingItem.category || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              category: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="e.g., Wedding, Corporate, Birthday"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="description"
                        className="text-slate-700 font-medium"
                      >
                        Description
                      </Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] min-h-[100px]"
                        placeholder="Describe the event details"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="display_order"
                        className="text-slate-700 font-medium"
                      >
                        Display Order
                      </Label>
                      <Input
                        id="display_order"
                        type="number"
                        value={editingItem.display_order || 0}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            display_order: parseInt(e.target.value) || 0,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                      />
                    </div>

                    {/* Image Upload */}
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">
                        Event Image
                      </Label>
                      <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-[#81928d] transition-colors">
                        {editingItem.image_url ? (
                          <div className="space-y-4">
                            <img
                              src={editingItem.image_url}
                              alt="Preview"
                              className="w-full h-48 object-cover rounded-lg"
                            />
                            <div className="flex gap-2 justify-center">
                              {/* <Button
                                type="button"
                                onClick={triggerImageUpload}
                                variant="outline"
                                className="hover:bg-[#81928d] hover:text-white"
                              >
                                <Upload className="h-4 w-4 mr-2" />
                                Change Image
                              </Button> */}
                              <Button
                                type="button"
                                onClick={() =>
                                  setEditingItem({
                                    ...editingItem,
                                    image_url: "",
                                  })
                                }
                                variant="outline"
                                className="hover:bg-red-500 hover:text-white"
                              >
                                Remove
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <ImageIcon className="h-12 w-12 text-slate-400 mx-auto" />
                            <div>
                              <p className="text-slate-600 mb-2">
                                Upload an image for the event
                              </p>
                              <Button
                                type="button"
                                onClick={triggerImageUpload}
                                disabled={uploading}
                                className="bg-[#81928d] hover:bg-[#6d7d78]"
                              >
                                {uploading ? "Uploading..." : "Choose Image"}
                              </Button>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleImageUpload}
                                disabled={uploading}
                                className="hidden"
                                id={`image-upload-input-${editingType}`}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* Properties Form */}
                {editingType === "properties" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="name"
                          className="text-slate-700 font-medium"
                        >
                          Property Name
                        </Label>
                        <Input
                          id="name"
                          value={editingItem.name || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              name: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="Enter property name"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label
                          htmlFor="location"
                          className="text-slate-700 font-medium"
                        >
                          Location
                        </Label>
                        <Input
                          id="location"
                          value={editingItem.location || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              location: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="Enter location"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="description"
                        className="text-slate-700 font-medium"
                      >
                        Description
                      </Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] min-h-[100px]"
                        placeholder="Describe the property features and amenities"
                      />
                    </div>

                    {/* Multiple Images Section */}
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">
                        Property Images
                      </Label>
                      <div className="bg-slate-50 rounded-lg p-4">
                        <p className="text-sm text-slate-600 mb-4">
                          Upload multiple images to showcase your property. The
                          first image will be used as the main display image.
                        </p>
                        <SimpleImageManager
                          images={
                            editingItem.images ||
                            (editingItem.image_url
                              ? [editingItem.image_url]
                              : [])
                          }
                          onImagesChange={(images) => {
                            setEditingItem({
                              ...editingItem,
                              images: images,
                              image_url: images[0] || "",
                            });
                          }}
                          multiple={true}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="property_type"
                          className="text-slate-700 font-medium"
                        >
                          Property Type
                        </Label>
                        <Input
                          id="property_type"
                          value={editingItem.property_type || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              property_type: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="e.g., Hotel, Resort, Villa"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label
                          htmlFor="capacity"
                          className="text-slate-700 font-medium"
                        >
                          Capacity
                        </Label>
                        <Input
                          id="capacity"
                          value={editingItem.capacity || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              capacity: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="e.g., 2-4 guests"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="size"
                          className="text-slate-700 font-medium"
                        >
                          Size
                        </Label>
                        <Input
                          id="size"
                          value={editingItem.size || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              size: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="e.g., 500 sq ft"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label
                          htmlFor="rating"
                          className="text-slate-700 font-medium"
                        >
                          Rating
                        </Label>
                        <Input
                          id="rating"
                          type="number"
                          step="0.1"
                          min="1"
                          max="5"
                          value={editingItem.rating || 4.5}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              rating: parseFloat(e.target.value) || 4.5,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="4.5"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="price_per_night"
                          className="text-slate-700 font-medium"
                        >
                          Price per Night (₹)
                        </Label>
                        <Input
                          id="price_per_night"
                          type="number"
                          value={editingItem.price_per_night || 0}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              price_per_night: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="5000"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label
                          htmlFor="original_price"
                          className="text-slate-700 font-medium"
                        >
                          Original Price (₹)
                        </Label>
                        <Input
                          id="original_price"
                          type="number"
                          value={editingItem.original_price || 0}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              original_price: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="6000"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="discount_percentage"
                        className="text-slate-700 font-medium"
                      >
                        Discount Percentage (%)
                      </Label>
                      <Input
                        id="discount_percentage"
                        type="number"
                        min="0"
                        max="100"
                        value={editingItem.discount_percentage || 0}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            discount_percentage: parseInt(e.target.value) || 0,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="15"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="amenities"
                        className="text-slate-700 font-medium"
                      >
                        Amenities
                      </Label>
                      <Textarea
                        id="amenities"
                        value={
                          editingItem.amenities_text ||
                          (editingItem.amenities
                            ? editingItem.amenities.join(", ")
                            : "")
                        }
                        onChange={(e) => {
                          const value = e.target.value;
                          setEditingItem({
                            ...editingItem,
                            amenities_text: value,
                            amenities: value
                              ? value
                                  .split(",")
                                  .map((item) => item.trim())
                                  .filter((item) => item.length > 0)
                              : [],
                          });
                        }}
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="WiFi, AC, TV, Mini Bar, Room Service (comma-separated)"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="features"
                        className="text-slate-700 font-medium"
                      >
                        Special Features
                      </Label>
                      <Textarea
                        id="features"
                        value={
                          editingItem.features_text ||
                          (editingItem.features
                            ? editingItem.features.join(", ")
                            : "")
                        }
                        onChange={(e) => {
                          const value = e.target.value;
                          setEditingItem({
                            ...editingItem,
                            features_text: value,
                            features: value
                              ? value
                                  .split(",")
                                  .map((item) => item.trim())
                                  .filter((item) => item.length > 0)
                              : [],
                          });
                        }}
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="Balcony, Garden View, Jacuzzi, Private Pool (comma-separated)"
                      />
                    </div>

                    {/* Property Status Switches */}
                    <div className="space-y-4">
                      <div className="flex items-center space-x-3 p-4 bg-slate-50 rounded-lg">
                        <Switch
                          id="available"
                          checked={editingItem.available !== false}
                          onCheckedChange={(checked) =>
                            setEditingItem({
                              ...editingItem,
                              available: checked,
                            })
                          }
                        />
                        <Label
                          htmlFor="available"
                          className="text-slate-700 font-medium"
                        >
                          Available for Booking
                        </Label>
                        <span className="text-sm text-slate-500">
                          {editingItem.available
                            ? "Property is available for bookings"
                            : "Property is not available for bookings"}
                        </span>
                      </div>

                      <div className="flex items-center space-x-3 p-4 bg-slate-50 rounded-lg">
                        <Switch
                          id="is_featured"
                          checked={editingItem.is_featured || false}
                          onCheckedChange={(checked) =>
                            setEditingItem({
                              ...editingItem,
                              is_featured: checked,
                            })
                          }
                        />
                        <Label
                          htmlFor="is_featured"
                          className="text-slate-700 font-medium"
                        >
                          Featured Property
                        </Label>
                        <span className="text-sm text-slate-500">
                          Featured properties appear prominently on the homepage
                        </span>
                      </div>
                    </div>
                  </>
                )}

                {/* Team Members Form */}
                {editingType === "team_members" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="name"
                          className="text-slate-700 font-medium"
                        >
                          Full Name <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          id="name"
                          value={editingItem.name || ""}
                          onChange={(e) => {
                            const value = e.target.value;
                            setEditingItem({
                              ...editingItem,
                              name: value,
                            });
                          }}
                          className={`rounded-lg focus:border-[#81928d] focus:ring-[#81928d] ${
                            editingItem.name &&
                            editingItem.name.trim().length > 0 &&
                            editingItem.name.trim().length < 2
                              ? "border-red-300 focus:border-red-500 focus:ring-red-500"
                              : editingItem.name &&
                                !/^[a-zA-Z\s.'-]*$/.test(editingItem.name)
                              ? "border-red-300 focus:border-red-500 focus:ring-red-500"
                              : "border-slate-300"
                          }`}
                          placeholder="Enter full name"
                          required
                        />
                        {editingItem.name &&
                          editingItem.name.trim().length > 0 &&
                          editingItem.name.trim().length < 2 && (
                            <p className="text-xs text-red-600">
                              Name must be at least 2 characters long
                            </p>
                          )}
                        {editingItem.name &&
                          !/^[a-zA-Z\s.'-]*$/.test(editingItem.name) && (
                            <p className="text-xs text-red-600">
                              Only letters, spaces, periods, hyphens, and
                              apostrophes are allowed
                            </p>
                          )}
                        <p className="text-xs text-slate-500">
                          Enter the team member's full name
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label
                          htmlFor="position"
                          className="text-slate-700 font-medium"
                        >
                          Position
                        </Label>
                        <Input
                          id="position"
                          value={editingItem.position || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              position: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="e.g., Manager, Chef, Receptionist"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="experience"
                          className="text-slate-700 font-medium"
                        >
                          Experience
                        </Label>
                        <Input
                          id="experience"
                          value={editingItem.experience || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              experience: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="e.g., 5+ years"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label
                          htmlFor="specialty"
                          className="text-slate-700 font-medium"
                        >
                          Specialty
                        </Label>
                        <Input
                          id="specialty"
                          value={editingItem.specialty || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              specialty: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="e.g., Customer Service, Culinary Arts"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="bio"
                        className="text-slate-700 font-medium"
                      >
                        Biography
                      </Label>
                      <Textarea
                        id="bio"
                        value={editingItem.bio || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            bio: e.target.value,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] min-h-[100px]"
                        placeholder="Write a brief biography about the team member's background and achievements"
                      />
                    </div>

                    {/* Image Upload Section */}
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">
                        Profile Photo
                      </Label>
                      <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-[#81928d] transition-colors">
                        {editingItem.image_url ? (
                          <div className="space-y-4">
                            <img
                              src={editingItem.image_url}
                              alt="Preview"
                              className="w-32 h-32 object-cover rounded-full mx-auto"
                            />
                            <div className="flex gap-2 justify-center">
                              {/* <Button
                                type="button"
                                onClick={triggerImageUpload}
                                variant="outline"
                                className="hover:bg-[#81928d] hover:text-white"
                              >
                                <Upload className="h-4 w-4 mr-2" />
                                Change Photo
                              </Button> */}
                              <Button
                                type="button"
                                onClick={() =>
                                  setEditingItem({
                                    ...editingItem,
                                    image_url: "",
                                  })
                                }
                                variant="outline"
                                className="hover:bg-red-500 hover:text-white"
                              >
                                Remove
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <div className="w-24 h-24 bg-slate-200 rounded-full mx-auto flex items-center justify-center">
                              <Users className="h-12 w-12 text-slate-400" />
                            </div>
                            <div>
                              <p className="text-slate-600 mb-2">
                                Upload a professional profile photo
                              </p>
                              <p className="text-sm text-slate-500 mb-4">
                                Recommended: Square image, 400x400px minimum
                              </p>
                              <Button
                                type="button"
                                onClick={triggerImageUpload}
                                disabled={uploading}
                                className="bg-[#81928d] hover:bg-[#6d7d78]"
                              >
                                {uploading ? "Uploading..." : "Choose Photo"}
                              </Button>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleImageUpload}
                                disabled={uploading}
                                className="hidden"
                                id={`image-upload-input-${editingType}`}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="display_order"
                        className="text-slate-700 font-medium"
                      >
                        Display Order
                      </Label>
                      <Input
                        id="display_order"
                        type="number"
                        value={editingItem.display_order || 0}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            display_order: parseInt(e.target.value) || 0,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="0"
                      />
                    </div>
                  </>
                )}

                {/* Services Form */}
                {editingType === "services" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="title"
                          className="text-slate-700 font-medium"
                        >
                          Service Title
                        </Label>
                        <Input
                          id="title"
                          value={editingItem.title || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              title: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="Enter service title"
                        />
                      </div>
                      <div className="space-y-2">
                        <IconDropdown
                          value={editingItem.icon || ""}
                          onChange={(value) =>
                            setEditingItem({ ...editingItem, icon: value })
                          }
                          label="Icon"
                          iconSet="services"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="description"
                        className="text-slate-700 font-medium"
                      >
                        Description
                      </Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] min-h-[100px]"
                        placeholder="Describe the service and what it offers to guests"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="display_order"
                        className="text-slate-700 font-medium"
                      >
                        Display Order
                      </Label>
                      <Input
                        id="display_order"
                        type="number"
                        value={editingItem.display_order || 0}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            display_order: parseInt(e.target.value) || 0,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="0"
                      />
                    </div>
                  </>
                )}

                {/* Dining Experiences Form */}
                {editingType === "dining_experiences" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="title"
                          className="text-slate-700 font-medium"
                        >
                          Experience Title
                        </Label>
                        <Input
                          id="title"
                          value={editingItem.title || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              title: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="Enter dining experience name"
                        />
                      </div>
                      <div className="space-y-2">
                        <IconDropdown
                          value={editingItem.icon || ""}
                          onChange={(value) =>
                            setEditingItem({ ...editingItem, icon: value })
                          }
                          label="Icon"
                          iconSet="dining_experiences"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="description"
                        className="text-slate-700 font-medium"
                      >
                        Description
                      </Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] min-h-[100px]"
                        placeholder="Describe the dining experience and atmosphere"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="items"
                        className="text-slate-700 font-medium"
                      >
                        Menu Items / Features
                      </Label>
                      <Textarea
                        id="items"
                        value={
                          editingItem.itemsText ||
                          (editingItem.items
                            ? editingItem.items.join(", ")
                            : "")
                        }
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            itemsText: e.target.value,
                          })
                        }
                        onBlur={(e) =>
                          setEditingItem({
                            ...editingItem,
                            items: e.target.value
                              .split(",")
                              .map((item) => item.trim())
                              .filter((item) => item.length > 0),
                            itemsText: undefined,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="Continental Breakfast, Local Cuisine, Fresh Seafood (comma-separated)"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="display_order"
                        className="text-slate-700 font-medium"
                      >
                        Display Order
                      </Label>
                      <Input
                        id="display_order"
                        type="number"
                        value={editingItem.display_order || 0}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            display_order: parseInt(e.target.value) || 0,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="0"
                      />
                    </div>
                  </>
                )}

                {/* Event Venue Packages Form */}
                {editingType === "event_venue_packages" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="title"
                          className="text-slate-700 font-medium"
                        >
                          Package Title
                        </Label>
                        <Input
                          id="title"
                          value={editingItem.title || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              title: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="Enter package name"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label
                          htmlFor="price"
                          className="text-slate-700 font-medium"
                        >
                          Price
                        </Label>
                        <Input
                          id="price"
                          value={editingItem.price || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              price: e.target.value,
                            })
                          }
                          className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                          placeholder="e.g., ₹50,000 onwards"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="description"
                        className="text-slate-700 font-medium"
                      >
                        Description
                      </Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d] min-h-[100px]"
                        placeholder="Describe what's included in this package"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Icon</Label>
                      <IconDropdown
                        value={editingItem.icon || ""}
                        onChange={(value) =>
                          setEditingItem({ ...editingItem, icon: value })
                        }
                        label="Select Icon"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="display_order"
                        className="text-slate-700 font-medium"
                      >
                        Display Order
                      </Label>
                      <Input
                        id="display_order"
                        type="number"
                        value={editingItem.display_order || 0}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            display_order: parseInt(e.target.value) || 0,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="0"
                      />
                    </div>
                  </>
                )}

                {/* Other content types */}
                {editingType === "menus" && (
                  <>
                    <div>
                      <Label htmlFor="title">Title</Label>
                      <Input
                        id="title"
                        value={editingItem.title || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            title: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-4">
                      <div>
                        <Label className="text-slate-700 font-medium">
                          Upload PDF
                        </Label>
                        <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-[#81928d] transition-colors">
                          {editingItem.pdf_url ? (
                            <div className="space-y-4">
                              <Upload className="h-8 w-8 text-[#81928d] mx-auto" />
                              <p className="text-sm font-medium text-slate-700">
                                PDF Ready
                              </p>
                              <div className="flex gap-2 justify-center">
                                <Button
                                  type="button"
                                  onClick={() => {
                                    const input = document.getElementById(
                                      "pdf-upload-input"
                                    ) as HTMLInputElement;
                                    input?.click();
                                  }}
                                  variant="outline"
                                  size="sm"
                                >
                                  <Upload className="h-4 w-4 mr-2" />
                                  Change PDF
                                </Button>
                                <Button
                                  type="button"
                                  onClick={() =>
                                    setEditingItem({
                                      ...editingItem,
                                      pdf_url: "",
                                    })
                                  }
                                  variant="outline"
                                  size="sm"
                                >
                                  Remove
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <Upload className="h-12 w-12 text-slate-400 mx-auto" />
                              <div>
                                <p className="text-slate-600 mb-2">
                                  Upload PDF file
                                </p>
                                <Button
                                  type="button"
                                  onClick={() => {
                                    const input = document.getElementById(
                                      "pdf-upload-input"
                                    ) as HTMLInputElement;
                                    input?.click();
                                  }}
                                  disabled={uploading}
                                  className="bg-[#81928d] hover:bg-[#6d7d78]"
                                >
                                  {uploading ? "Processing..." : "Choose PDF"}
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                        <input
                          type="file"
                          accept=".pdf"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;

                            if (file.type !== "application/pdf") {
                              toast({
                                title: "Error",
                                description: "Please select a PDF file",
                                variant: "destructive",
                              });
                              return;
                            }

                            setUploading(true);
                            try {
                              const reader = new FileReader();
                              reader.onload = () => {
                                const base64 = reader.result as string;
                                setEditingItem({
                                  ...editingItem,
                                  pdf_url: base64,
                                });
                                toast({
                                  title: "Success",
                                  description: "PDF uploaded successfully",
                                });
                                setUploading(false);
                              };
                              reader.onerror = () => {
                                toast({
                                  title: "Error",
                                  description: "Failed to read PDF file",
                                  variant: "destructive",
                                });
                                setUploading(false);
                              };
                              reader.readAsDataURL(file);
                            } catch (error) {
                              console.error("Error processing PDF:", error);
                              toast({
                                title: "Error",
                                description: "Failed to process PDF",
                                variant: "destructive",
                              });
                              setUploading(false);
                            }
                            e.target.value = "";
                          }}
                          className="hidden"
                          id="pdf-upload-input"
                        />
                      </div>
                      <div>
                        <Label
                          htmlFor="pdf_url_manual"
                          className="text-sm text-slate-600"
                        >
                          Or enter PDF URL:
                        </Label>
                        <Input
                          id="pdf_url_manual"
                          value={
                            editingItem.pdf_url?.startsWith("data:")
                              ? ""
                              : editingItem.pdf_url || ""
                          }
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              pdf_url: e.target.value,
                            })
                          }
                          placeholder="https://example.com/menu.pdf"
                          className="mt-1"
                        />
                      </div>
                      {editingItem.pdf_url && (
                        <div className="mt-2">
                          <a
                            href={editingItem.pdf_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline text-sm"
                          >
                            View PDF
                          </a>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {editingType === "accommodation_types" && (
                  <>
                    <div>
                      <Label htmlFor="title">Title</Label>
                      <Input
                        id="title"
                        value={editingItem.title || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            title: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <IconDropdown
                          value={editingItem.icon || ""}
                          onChange={(value) =>
                            setEditingItem({ ...editingItem, icon: value })
                          }
                          label="Icon"
                        />
                      </div>
                      <div>
                        <Label htmlFor="price">Price</Label>
                        <Input
                          id="price"
                          value={editingItem.price || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              price: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="features">
                        Features (comma-separated)
                      </Label>
                      <Textarea
                        id="features"
                        value={
                          editingItem.featuresText ||
                          (editingItem.features
                            ? editingItem.features.join(", ")
                            : "")
                        }
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            featuresText: e.target.value,
                          })
                        }
                        onBlur={(e) =>
                          setEditingItem({
                            ...editingItem,
                            features: e.target.value
                              .split(",")
                              .map((item) => item.trim())
                              .filter((item) => item.length > 0),
                            featuresText: undefined,
                          })
                        }
                        placeholder="Free WiFi, Air Conditioning, Room Service (comma-separated)"
                      />
                    </div>
                  </>
                )}

                {editingType === "event_packages" && (
                  <>
                    <div>
                      <Label htmlFor="title">Title</Label>
                      <Input
                        id="title"
                        value={editingItem.title || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            title: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor="capacity">Capacity</Label>
                        <Input
                          id="capacity"
                          value={editingItem.capacity || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              capacity: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="price">Price</Label>
                        <Input
                          id="price"
                          value={editingItem.price || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              price: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="features">
                        Features (comma-separated)
                      </Label>
                      <Textarea
                        id="features"
                        value={
                          editingItem.featuresText ||
                          (editingItem.features
                            ? editingItem.features.join(", ")
                            : "")
                        }
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            featuresText: e.target.value,
                          })
                        }
                        onBlur={(e) =>
                          setEditingItem({
                            ...editingItem,
                            features: e.target.value
                              .split(",")
                              .map((item) => item.trim())
                              .filter((item) => item.length > 0),
                            featuresText: undefined,
                          })
                        }
                        placeholder="Audio Visual Equipment, Catering Service, Decoration (comma-separated)"
                      />
                    </div>
                  </>
                )}

                {editingType === "amenities" && (
                  <div>
                    <Label htmlFor="title">Title</Label>
                    <Input
                      id="title"
                      value={editingItem.title || ""}
                      onChange={(e) =>
                        setEditingItem({
                          ...editingItem,
                          title: e.target.value,
                        })
                      }
                    />
                  </div>
                )}

                {editingType === "operating_hours" && (
                  <>
                    <div className="space-y-2">
                      <Label
                        htmlFor="service_name"
                        className="text-slate-700 font-medium"
                      >
                        Service Name
                      </Label>
                      <Input
                        id="service_name"
                        value={editingItem.service_name || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            service_name: e.target.value,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="e.g., Restaurant, Pool, Spa"
                      />
                    </div>
                    <div className="space-y-2">
                      <IconDropdown
                        value={editingItem.icon || ""}
                        onChange={(value) =>
                          setEditingItem({ ...editingItem, icon: value })
                        }
                        label="Icon"
                      />
                    </div>
                    <div className="space-y-4">
                      <Label className="text-slate-700 font-medium">
                        Operating Schedule
                      </Label>
                      <div className="bg-slate-50 rounded-lg p-4 space-y-3">
                        {Object.entries(editingItem.schedule || {}).map(
                          ([key, value], index) => (
                            <div
                              key={index}
                              className="flex gap-2 items-center"
                            >
                              <div className="flex-1">
                                <Input
                                  placeholder="Day/Time (e.g., Monday, Breakfast)"
                                  value={key}
                                  onChange={(e) => {
                                    const newSchedule = {
                                      ...editingItem.schedule,
                                    };
                                    delete newSchedule[key];
                                    newSchedule[e.target.value] = value;
                                    setEditingItem({
                                      ...editingItem,
                                      schedule: newSchedule,
                                    });
                                  }}
                                  className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                                />
                              </div>
                              <div className="flex-1">
                                <Input
                                  placeholder="Hours (e.g., 9:00 AM - 10:00 PM)"
                                  value={value as string}
                                  onChange={(e) => {
                                    setEditingItem({
                                      ...editingItem,
                                      schedule: {
                                        ...editingItem.schedule,
                                        [key]: e.target.value,
                                      },
                                    });
                                  }}
                                  className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                                />
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  const newSchedule = {
                                    ...editingItem.schedule,
                                  };
                                  delete newSchedule[key];
                                  setEditingItem({
                                    ...editingItem,
                                    schedule: newSchedule,
                                  });
                                }}
                                className="hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          )
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const newKey = `New Item ${
                              Object.keys(editingItem.schedule || {}).length + 1
                            }`;
                            setEditingItem({
                              ...editingItem,
                              schedule: {
                                ...editingItem.schedule,
                                [newKey]: "",
                              },
                            });
                          }}
                          className="w-full hover:bg-[#81928d] hover:text-white hover:border-[#81928d] transition-colors"
                        >
                          <Plus className="h-4 w-4 mr-2" />
                          Add Schedule Item
                        </Button>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label
                        htmlFor="display_order"
                        className="text-slate-700 font-medium"
                      >
                        Display Order
                      </Label>
                      <Input
                        id="display_order"
                        type="number"
                        value={editingItem.display_order || 0}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            display_order: parseInt(e.target.value) || 0,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="0"
                      />
                    </div>
                  </>
                )}

                {editingType === "celebration_events" && (
                  <>
                    <div>
                      <Label htmlFor="title">Title</Label>
                      <Input
                        id="title"
                        value={editingItem.title || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            title: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="image_url">Image URL</Label>
                      <ImageUploadField
                        value={editingItem.image_url || ""}
                        onChange={(value) =>
                          setEditingItem({ ...editingItem, image_url: value })
                        }
                        onFileUpload={handleImageUpload}
                        uploading={uploading}
                      />
                    </div>
                    <div>
                      <Label htmlFor="category">Category</Label>
                      <Input
                        id="category"
                        placeholder="e.g. Wedding, Birthday, Corporate (comma-separated for multiple)"
                        value={editingItem.category || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            category: e.target.value,
                          })
                        }
                      />
                    </div>
                  </>
                )}

                {editingType === "gallery_images" && (
                  <>
                    <div>
                      <Label htmlFor="title">Title</Label>
                      <Input
                        id="title"
                        value={editingItem.title || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            title: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="image_url">Image URL</Label>
                      <ImageUploadField
                        value={editingItem.image_url || ""}
                        onChange={(value) =>
                          setEditingItem({ ...editingItem, image_url: value })
                        }
                        onFileUpload={handleImageUpload}
                        uploading={uploading}
                      />
                    </div>
                  </>
                )}

                {editingType === "faqs" && (
                  <>
                    <div>
                      <Label htmlFor="question">Question</Label>
                      <Input
                        id="question"
                        value={editingItem.question || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            question: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="answer">Answer</Label>
                      <Textarea
                        id="answer"
                        value={editingItem.answer || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            answer: e.target.value,
                          })
                        }
                        required
                      />
                    </div>
                  </>
                )}

                {editingType === "feature_flags" && (
                  <>
                    <div>
                      <Label htmlFor="flag_key">Flag Key</Label>
                      <Input
                        id="flag_key"
                        value={editingItem.flag_key || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            flag_key: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="flag_name">Flag Name</Label>
                      <Input
                        id="flag_name"
                        value={editingItem.flag_name || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            flag_name: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="category">Category</Label>
                      <Input
                        id="category"
                        value={editingItem.category || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            category: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        id="is_enabled"
                        checked={editingItem.is_enabled || false}
                        onCheckedChange={(checked) =>
                          setEditingItem({
                            ...editingItem,
                            is_enabled: checked,
                          })
                        }
                      />
                      <Label htmlFor="is_enabled">Enabled</Label>
                    </div>
                  </>
                )}

                {editingType === "company_settings" && (
                  <>
                    <div>
                      <Label htmlFor="setting_key">Setting Key</Label>
                      <Input
                        id="setting_key"
                        value={editingItem.setting_key || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            setting_key: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="setting_value">Setting Value</Label>
                      <Input
                        id="setting_value"
                        value={editingItem.setting_value || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            setting_value: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor="setting_type">Type</Label>
                        <Input
                          id="setting_type"
                          value={editingItem.setting_type || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              setting_type: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="category">Category</Label>
                        <Input
                          id="category"
                          value={editingItem.category || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              category: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                      />
                    </div>
                  </>
                )}

                {/* Display Order */}
                {editingType !== "feature_flags" &&
                  editingType !== "company_settings" &&
                  editingType !== "contact_messages" &&
                  editingType !== "properties" &&
                  editingType !== "team_members" &&
                  editingType !== "services" &&
                  editingType !== "dining_experiences" &&
                  editingType !== "event_venue_packages" &&
                  editingType !== "swipe_cards" &&
                  editingType !== "events_showcase" &&
                  editingType !== "operating_hours" && (
                    <div className="space-y-2">
                      <Label
                        htmlFor="display_order"
                        className="text-slate-700 font-medium"
                      >
                        Display Order
                      </Label>
                      <Input
                        id="display_order"
                        type="number"
                        value={editingItem.display_order || 0}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            display_order: parseInt(e.target.value) || 0,
                          })
                        }
                        className="rounded-lg border-slate-300 focus:border-[#81928d] focus:ring-[#81928d]"
                        placeholder="0"
                      />
                    </div>
                  )}

                {/* Active Status */}
                {editingType !== "feature_flags" &&
                  editingType !== "contact_messages" && (
                    <div className="flex items-center space-x-3 p-4 bg-slate-50 rounded-lg">
                      <Switch
                        id="is_active"
                        checked={editingItem.is_active !== false}
                        onCheckedChange={(checked) =>
                          setEditingItem({ ...editingItem, is_active: checked })
                        }
                      />
                      <Label
                        htmlFor="is_active"
                        className="text-slate-700 font-medium"
                      >
                        Active Status
                      </Label>
                      <span className="text-sm text-slate-500">
                        {editingItem.is_active
                          ? "This item will be visible on the website"
                          : "This item will be hidden from the website"}
                      </span>
                    </div>
                  )}

                <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 pt-3 sm:pt-4 sticky bottom-0 bg-white border-t -mx-3 sm:-mx-4 lg:-mx-6 px-3 sm:px-4 lg:px-6 py-3 sm:py-4">
                  <Button
                    onClick={() => handleSave(editingType, editingItem)}
                    className="flex-1 text-sm sm:text-base"
                  >
                    <Save className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                    Save
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEditingItem(null);
                      setEditingType("");
                    }}
                    className="flex-1 sm:flex-none sm:min-w-[100px] text-sm sm:text-base"
                  >
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Delete Confirmation Dialog */}
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="w-[calc(100vw-2rem)] sm:w-[95vw] max-w-md bg-white p-4 sm:p-6">
            <DialogHeader className="text-center">
              <div className="mx-auto w-10 h-10 sm:w-12 sm:h-12 bg-red-100 rounded-full flex items-center justify-center mb-3 sm:mb-4">
                <AlertTriangle className="h-5 w-5 sm:h-6 sm:w-6 text-red-600" />
              </div>
              <DialogTitle className="text-base sm:text-lg font-semibold text-slate-900">
                Delete Item
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm text-slate-600 mt-2">
                Are you sure you want to delete{" "}
                <span className="font-medium text-slate-900 break-words">
                  {itemToDelete?.name || "this item"}
                </span>
                ? This action cannot be undone.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3 mt-4 sm:mt-6">
              <Button
                variant="outline"
                onClick={() => {
                  setDeleteDialogOpen(false);
                  setItemToDelete(null);
                }}
                className="flex-1 text-sm sm:text-base"
              >
                Cancel
              </Button>
              <Button
                onClick={handleDelete}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white text-sm sm:text-base"
              >
                <Trash2 className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                Delete Item
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </PermissionGuard>
  );
};

export const ContentManager = React.memo(ContentManagerComponent);
export default ContentManager;
