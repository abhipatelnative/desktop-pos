import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Crown,
  Building2,
  PartyPopper,
  Sparkles,
  Heart,
  Users,
  Calendar,
  Gift,
  Music,
  Camera,
  Utensils,
  Cake,
  Star,
  Flower,
  ChevronDown,
  Wifi,
  Car,
  Dumbbell,
  Waves,
  Coffee,
  Bed,
  Bath,
  Tv,
  AirVent,
  Shield,
  Phone,
  MapPin,
  Clock,
  Zap,
  Home,
  TreePine,
  Mountain,
  Sunrise,
  Wine,
  ChefHat,
  UtensilsCrossed,
} from "lucide-react";

const eventVenueIcons = [
  { name: "Crown", icon: Crown, label: "Wedding/Royal" },
  { name: "Building2", icon: Building2, label: "Corporate" },
  { name: "PartyPopper", icon: PartyPopper, label: "Birthday/Party" },
  { name: "Sparkles", icon: Sparkles, label: "Celebration" },
  { name: "Heart", icon: Heart, label: "Romance/Love" },
  { name: "Users", icon: Users, label: "Group Events" },
  { name: "Calendar", icon: Calendar, label: "Scheduled Events" },
  { name: "Gift", icon: Gift, label: "Special Occasions" },
  { name: "Music", icon: Music, label: "Entertainment" },
  { name: "Camera", icon: Camera, label: "Photography" },
  { name: "Utensils", icon: Utensils, label: "Dining" },
  { name: "Cake", icon: Cake, label: "Dessert/Celebration" },
  { name: "Star", icon: Star, label: "Premium/VIP" },
  { name: "Flower", icon: Flower, label: "Decoration/Floral" },
];

const serviceIcons = [
  { name: "Wifi", icon: Wifi, label: "WiFi/Internet" },
  { name: "Car", icon: Car, label: "Parking/Transport" },
  { name: "Dumbbell", icon: Dumbbell, label: "Fitness/Gym" },
  { name: "Waves", icon: Waves, label: "Swimming Pool" },
  { name: "Utensils", icon: Utensils, label: "Restaurant/Dining" },
  { name: "Coffee", icon: Coffee, label: "Cafe/Coffee Shop" },
  { name: "Shield", icon: Shield, label: "Security" },
  { name: "Phone", icon: Phone, label: "Room Service" },
  { name: "MapPin", icon: MapPin, label: "Concierge/Tours" },
  { name: "Clock", icon: Clock, label: "24/7 Service" },
  { name: "Zap", icon: Zap, label: "Power/Electricity" },
  { name: "Users", icon: Users, label: "Reception/Front Desk" },
];

const diningIcons = [
  { name: "Utensils", icon: Utensils, label: "Fine Dining" },
  { name: "Coffee", icon: Coffee, label: "Cafe/Coffee" },
  { name: "Wine", icon: Wine, label: "Bar/Lounge" },
  { name: "ChefHat", icon: ChefHat, label: "Chef Special" },
  { name: "UtensilsCrossed", icon: UtensilsCrossed, label: "Buffet" },
  { name: "Cake", icon: Cake, label: "Bakery/Desserts" },
  { name: "Sunrise", icon: Sunrise, label: "Breakfast" },
  { name: "Star", icon: Star, label: "Premium Dining" },
];

const accommodationIcons = [
  { name: "Bed", icon: Bed, label: "Standard Room" },
  { name: "Crown", icon: Crown, label: "Suite/Luxury" },
  { name: "Home", icon: Home, label: "Villa/House" },
  { name: "TreePine", icon: TreePine, label: "Garden View" },
  { name: "Mountain", icon: Mountain, label: "Mountain View" },
  { name: "Waves", icon: Waves, label: "Pool/Water View" },
  { name: "Bath", icon: Bath, label: "Spa/Jacuzzi" },
  { name: "Tv", icon: Tv, label: "Entertainment" },
  { name: "AirVent", icon: AirVent, label: "Air Conditioning" },
  { name: "Wifi", icon: Wifi, label: "WiFi Enabled" },
];

const iconSets = {
  event_venue: eventVenueIcons,
  services: serviceIcons,
  dining_experiences: diningIcons,
  accommodation_types: accommodationIcons,
};

interface IconDropdownProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  iconSet?: keyof typeof iconSets;
}

export const IconDropdown: React.FC<IconDropdownProps> = ({
  value,
  onChange,
  label = "Icon",
  iconSet = "event_venue",
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const icons = iconSets[iconSet];
  const selectedIcon = icons.find((icon) => icon.name === value);
  const SelectedIconComponent = selectedIcon?.icon;

  return (
    <div>
      <Label htmlFor="icon">{label}</Label>
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="w-full justify-between"
            type="button"
          >
            <div className="flex items-center gap-2">
              {SelectedIconComponent && (
                <SelectedIconComponent className="h-4 w-4" />
              )}
              <span>{selectedIcon?.label || "Select an icon"}</span>
            </div>
            <ChevronDown className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56 max-h-64 overflow-y-auto z-[10000]">
          {icons.map((iconItem) => {
            const IconComponent = iconItem.icon;
            return (
              <DropdownMenuItem
                key={iconItem.name}
                onClick={() => {
                  onChange(iconItem.name);
                  setIsOpen(false);
                }}
                className="flex items-center gap-2 cursor-pointer"
              >
                <IconComponent className="h-4 w-4" />
                <span>{iconItem.label}</span>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
