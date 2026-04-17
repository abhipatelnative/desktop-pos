import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import {
  Search,
  HelpCircle,
  BookOpen,
  Users,
  Home,
  Calendar,
  BarChart3,
  Mail,
  Globe,
  Database,
  Settings,
  User,
  Building,
  MapPin,
  Receipt,
  Phone,
  MessageCircle,
  Plus,
  Edit,
  Trash2,
  Eye,
  Download,
  Filter,
  RefreshCw,
  Save,
  X,
  Check,
  AlertCircle,
  Info,
  CalendarCheck,
  AlertTriangle,
} from "lucide-react";

const HelpDesk = () => {
  const [searchTerm, setSearchTerm] = useState("");

  const moduleGuides = [
    {
      id: "dashboard",
      title: "Dashboard",
      icon: <BarChart3 className="w-5 h-5" />,
      category: "Overview",
      description: "Main dashboard with analytics and overview",
      sections: [
        {
          title: "Getting Started",
          content: "The Dashboard is your central command center. It displays key metrics, recent activities, and quick access to important functions.",
          steps: [
            "Upon login, you'll see the main dashboard with various widgets",
            "Review key metrics like total bookings, revenue, and occupancy rates",
            "Use the date filter to view data for specific time periods",
            "Click on any metric card to drill down into detailed reports"
          ]
        },
        {
          title: "Understanding Widgets",
          content: "Each widget provides specific information about your business performance.",
          buttons: [
            { icon: <RefreshCw className="w-4 h-4" />, name: "Refresh", description: "Updates all dashboard data in real-time" },
            { icon: <Filter className="w-4 h-4" />, name: "Filter", description: "Filter data by date range, property, or other criteria" },
            { icon: <Download className="w-4 h-4" />, name: "Export", description: "Download dashboard data as PDF or Excel" }
          ]
        }
      ]
    },
    {
      id: "lead-management",
      title: "Lead Management",
      icon: <Users className="w-5 h-5" />,
      category: "Leads",
      description: "Manage leads generated from website property inquiries",
      sections: [
        {
          title: "Understanding Lead Generation Flow",
          content: "Leads are automatically created when visitors use the 'Book Now' button on your website Properties page. This creates a seamless inquiry-to-booking workflow.",
          steps: [
            "Customer visits your website Properties page (/properties)",
            "Customer clicks 'Book Now' button on any property card",
            "Lead modal opens with property pre-selected",
            "Customer fills in contact details and requirements",
            "Lead is automatically created in admin panel",
            "You receive notification of new lead inquiry"
          ]
        },
        {
          title: "Accessing Lead Management",
          content: "Navigate to the Lead Management section to view and manage all property inquiries.",
          steps: [
            "Go to sidebar → Property Management → Leads",
            "View all leads in chronological order (newest first)",
            "See lead status: New, Contacted, Qualified, Converted, Lost",
            "Use filters to find leads by status, property, or date range"
          ]
        },
        {
          title: "Lead Information Display",
          content: "Each lead shows comprehensive information for effective follow-up.",
          steps: [
            "Customer contact details (name, phone, email)",
            "Property of interest and inquiry details",
            "Lead source (always 'Website' for property inquiries)",
            "Date and time of inquiry",
            "Current status and any notes added",
            "Follow-up history and communication log"
          ]
        },
        {
          title: "Managing Individual Leads",
          content: "Take action on leads to convert inquiries into bookings.",
          buttons: [
            { icon: <Eye className="w-4 h-4" />, name: "View Details", description: "Open complete lead information and history" },
            { icon: <Phone className="w-4 h-4" />, name: "Call Lead", description: "Quick dial the customer's phone number" },
            { icon: <Mail className="w-4 h-4" />, name: "Email Lead", description: "Send email to the customer" },
            { icon: <Edit className="w-4 h-4" />, name: "Update Status", description: "Change lead status (New → Contacted → Qualified → Converted)" },
            { icon: <Plus className="w-4 h-4" />, name: "Add Notes", description: "Record conversation details and follow-up actions" },
            { icon: <Calendar className="w-4 h-4" />, name: "Create Booking", description: "Convert qualified lead directly to property booking" }
          ]
        },
        {
          title: "Lead Status Management",
          content: "Track lead progress through your sales pipeline with status updates.",
          steps: [
            "New: Fresh inquiry from website (automatic status)",
            "Contacted: You've reached out to the customer",
            "Qualified: Customer shows genuine interest and budget",
            "Converted: Lead successfully turned into booking",
            "Lost: Customer not interested or went elsewhere",
            "Update status as you progress through follow-up"
          ]
        },
        {
          title: "Converting Leads to Bookings",
          content: "Transform qualified leads into confirmed property bookings.",
          steps: [
            "Open the qualified lead details",
            "Click 'Create Booking' or 'Convert to Booking'",
            "Customer information auto-fills in booking form",
            "Select specific dates and room preferences",
            "Add any special requirements or packages",
            "Confirm booking and send confirmation to customer",
            "Lead status automatically updates to 'Converted'",
            "New booking appears in Property Bookings section"
          ]
        },
        {
          title: "Lead Follow-up Best Practices",
          content: "Maximize conversion rates with systematic lead management.",
          steps: [
            "Respond to new leads within 1 hour for best results",
            "Always add notes after each customer interaction",
            "Set follow-up reminders for pending leads",
            "Use email templates for consistent communication",
            "Track conversion rates by property type",
            "Review lost leads to improve your process"
          ]
        },
        {
          title: "Website → Lead Creation (Properties page)",
          content: "How a visitor creates a lead from your public Properties page and how it appears in admin.",
          steps: [
            "Visitor opens your website Properties page (/properties)",
            "On a property card the visitor clicks 'Book Now'",
            "An inquiry form/modal opens with the property pre-selected",
            "Visitor enters name, email, phone/WhatsApp, purpose, and desired check-in/check-out",
            "On submit, a lead is saved with status 'new', source 'Website', and the selected property list",
            "The lead becomes visible instantly under Admin → Leads Management (newest first)"
          ]
        },
        {
          title: "Leads page controls and filters",
          content: "Use the header stats and dropdown filters to quickly segment incoming inquiries.",
          buttons: [
            { icon: <Search className="w-4 h-4" />, name: "Search", description: "Search by name, email, or phone" },
            { icon: <Filter className="w-4 h-4" />, name: "Contact Method", description: "All, Phone, Email, WhatsApp" },
            { icon: <Filter className="w-4 h-4" />, name: "Status Filter", description: "All, New, Converted, Cancelled, Today, This Week" }
          ],
          steps: [
            "Click a stats card to apply quick filters: All, New, Converted, Closed, Today, This Week",
            "Use the 'All Contact Methods' dropdown to focus on call/email/WhatsApp leads",
            "Combine search + filters to narrow down to actionable leads",
            "Pagination shows 12 leads per page; use the controls at the bottom to navigate"
          ]
        },
        {
          title: "From Lead to Booking (validation included)",
          content: "Create bookings from a lead while automatically checking for conflicts on the selected property and date.",
          buttons: [
            { icon: <CalendarCheck className="w-4 h-4" />, name: "Create Booking", description: "Validates availability and opens the booking form pre-filled from the lead" },
            { icon: <AlertTriangle className="w-4 h-4" />, name: "Conflict Check", description: "Warns if the property is already booked for the requested date/time" }
          ],
          steps: [
            "Open a lead and click 'Create Booking'",
            "System validates each requested property against existing bookings",
            "If overlaps are detected, a warning is shown so you can adjust dates or choose a different property",
            "Continue to booking; guest details auto-fill from the lead",
            "Confirm the booking. The booking will carry the property name and can be associated to the lead"
          ]
        },
        {
          title: "Statuses, actions, and permissions",
          content: "Understand what each action does on the Leads page and who can perform it.",
          buttons: [
            { icon: <Phone className="w-4 h-4" />, name: "Call", description: "Dial the lead's phone number" },
            { icon: <Mail className="w-4 h-4" />, name: "Email", description: "Compose an email to the lead" },
            { icon: <MessageCircle className="w-4 h-4" />, name: "WhatsApp", description: "Open chat with the provided WhatsApp number" },
            { icon: <X className="w-4 h-4" />, name: "Close Lead", description: "Mark as closed/cancelled when not proceeding" }
          ],
          steps: [
            "Status 'new' is assigned to all website leads by default",
            "When bookings are confirmed for the lead's requested properties, update status to 'converted'",
            "Use 'closed' if the inquiry is cancelled or not moving forward",
            "Permissions: Users must have Lead_management → view to see, and Lead_management → edit to create bookings or change status"
          ]
        },
        {
          title: "Troubleshooting",
          content: "Common issues and how to fix them quickly.",
          steps: [
            "No new leads showing: ensure website form submits correctly and the lead table is not filtered",
            "Can't create booking: resolve any conflict warnings, then try different dates/property",
            "Status not updated: ensure you have edit permission or update it manually after booking",
            "Duplicate leads: merge by following up once and closing duplicates with a note"
          ]
        }
      ]
    },
    {
      id: "property-bookings",
      title: "Property Bookings",
      icon: <Home className="w-5 h-5" />,
      category: "Bookings",
      description: "Manage property reservations and bookings",
      sections: [
        {
          title: "Viewing Bookings",
          content: "The Property Bookings page displays all your property reservations in a comprehensive list.",
          steps: [
            "Navigate to Property Bookings from the sidebar",
            "View all bookings in a sortable table format",
            "Use filters to find specific bookings by date, status, or guest name",
            "Click on any booking row to view detailed information"
          ]
        },
        {
          title: "Creating New Bookings",
          content: "Add new property reservations through the booking form.",
          steps: [
            "Click the 'Create Booking' button (+ icon)",
            "Fill in guest information (name, contact, email)",
            "Select property and room type",
            "Choose check-in and check-out dates",
            "Add any special requests or notes",
            "Review pricing and confirm booking"
          ],
          buttons: [
            { icon: <Plus className="w-4 h-4" />, name: "Create Booking", description: "Opens the new booking form" },
            { icon: <Save className="w-4 h-4" />, name: "Save", description: "Saves the booking information" },
            { icon: <X className="w-4 h-4" />, name: "Cancel", description: "Cancels the booking creation process" }
          ]
        },
        {
          title: "Managing Existing Bookings",
          content: "Edit, update, or cancel existing bookings as needed.",
          buttons: [
            { icon: <Eye className="w-4 h-4" />, name: "View", description: "Opens detailed booking information" },
            { icon: <Edit className="w-4 h-4" />, name: "Edit", description: "Modify booking details like dates or guest info" },
            { icon: <Receipt className="w-4 h-4" />, name: "Invoice", description: "Generate or view booking invoice" },
            { icon: <Trash2 className="w-4 h-4" />, name: "Cancel", description: "Cancel the booking (requires confirmation)" },
            { icon: <Phone className="w-4 h-4" />, name: "Call Guest", description: "Quick dial guest phone number" },
            { icon: <Mail className="w-4 h-4" />, name: "Email Guest", description: "Send email to guest" }
          ]
        }
      ]
    },
    {
      id: "room-bookings",
      title: "Room Bookings",
      icon: <MapPin className="w-5 h-5" />,
      category: "Bookings",
      description: "Manage individual room reservations",
      sections: [
        {
          title: "Room Booking Overview",
          content: "Manage individual room reservations with detailed tracking and status management.",
          steps: [
            "Access Room Bookings from the Property Management section",
            "View all room reservations in chronological order",
            "Monitor booking status (confirmed, pending, cancelled)",
            "Track payment status for each booking"
          ]
        },
        {
          title: "Booking Actions",
          content: "Perform various actions on room bookings based on their current status.",
          buttons: [
            { icon: <Receipt className="w-4 h-4" />, name: "Invoice", description: "Create invoice for unpaid bookings" },
            { icon: <Check className="w-4 h-4" />, name: "Payment", description: "Process payment for pending invoices" },
            { icon: <Download className="w-4 h-4" />, name: "Download", description: "Download booking invoice as PDF" },
            { icon: <Phone className="w-4 h-4" />, name: "Call", description: "Quick call to guest phone number" },
            { icon: <Mail className="w-4 h-4" />, name: "Email", description: "Send email to guest" },
            { icon: <Edit className="w-4 h-4" />, name: "Edit Status", description: "Update booking status or details" }
          ]
        },
        {
          title: "Payment Processing",
          content: "Handle payments and billing for room bookings.",
          steps: [
            "Click 'Invoice' button for bookings without billing",
            "Fill in billing details and additional charges",
            "For pending payments, click 'Payment' button",
            "Enter payment amount and method",
            "System automatically updates payment status"
          ]
        }
      ]
    },
    {
      id: "customers",
      title: "Customer Management",
      icon: <Users className="w-5 h-5" />,
      category: "Customers",
      description: "Manage customer information and relationships",
      sections: [
        {
          title: "Customer Database",
          content: "Maintain comprehensive customer records with contact information and booking history.",
          steps: [
            "Navigate to Customers from the sidebar",
            "Browse all registered customers in the system",
            "Use search to find specific customers quickly",
            "Click on customer name to view detailed profile"
          ]
        },
        {
          title: "Adding New Customers",
          content: "Register new customers with complete information.",
          steps: [
            "Click 'Add Customer' button",
            "Fill in personal details (name, contact, email)",
            "Add address and identification information",
            "Upload ID proof documents if required",
            "Save customer information"
          ],
          buttons: [
            { icon: <Plus className="w-4 h-4" />, name: "Add Customer", description: "Create new customer record" },
            { icon: <Save className="w-4 h-4" />, name: "Save", description: "Save customer information" },
            { icon: <X className="w-4 h-4" />, name: "Cancel", description: "Cancel customer creation" }
          ]
        },
        {
          title: "Customer Management Actions",
          content: "Manage existing customer records and relationships.",
          buttons: [
            { icon: <Eye className="w-4 h-4" />, name: "View Profile", description: "View complete customer profile and history" },
            { icon: <Edit className="w-4 h-4" />, name: "Edit", description: "Modify customer information" },
            { icon: <Phone className="w-4 h-4" />, name: "Call", description: "Quick dial customer phone" },
            { icon: <Mail className="w-4 h-4" />, name: "Email", description: "Send email to customer" },
            { icon: <Calendar className="w-4 h-4" />, name: "Book", description: "Create new booking for this customer" }
          ]
        }
      ]
    },
    {
      id: "reports",
      title: "Reports & Analytics",
      icon: <BarChart3 className="w-5 h-5" />,
      category: "Analytics",
      description: "Generate comprehensive business reports",
      sections: [
        {
          title: "Report Generation",
          content: "Create detailed reports for business analysis and decision making.",
          steps: [
            "Go to Reports & Analytics section",
            "Select report type (booking, revenue, occupancy)",
            "Choose date range for the report",
            "Apply filters for specific properties or categories",
            "Click 'Generate Report' to create the report",
            "Export report in PDF or Excel format"
          ]
        },
        {
          title: "Available Reports",
          content: "Various report types available for different business needs.",
          buttons: [
            { icon: <BarChart3 className="w-4 h-4" />, name: "Revenue Report", description: "Detailed income analysis by period" },
            { icon: <Calendar className="w-4 h-4" />, name: "Booking Report", description: "Booking statistics and trends" },
            { icon: <Users className="w-4 h-4" />, name: "Customer Report", description: "Customer demographics and behavior" },
            { icon: <Download className="w-4 h-4" />, name: "Export", description: "Download report in various formats" },
            { icon: <RefreshCw className="w-4 h-4" />, name: "Refresh", description: "Update report with latest data" }
          ]
        }
      ]
    },
    {
      id: "master-data",
      title: "Master Data Management",
      icon: <Database className="w-5 h-5" />,
      category: "Configuration",
      description: "Manage properties, rooms, and system configuration",
      sections: [
        {
          title: "Properties Management",
          content: "Configure your properties with detailed information and settings.",
          steps: [
            "Navigate to Properties & Room Data → Properties",
            "View all configured properties",
            "Click 'Add Property' to create new property",
            "Fill in property details (name, address, amenities)",
            "Set pricing and availability rules",
            "Upload property images"
          ],
          buttons: [
            { icon: <Plus className="w-4 h-4" />, name: "Add Property", description: "Create new property record" },
            { icon: <Edit className="w-4 h-4" />, name: "Edit", description: "Modify property information" },
            { icon: <Eye className="w-4 h-4" />, name: "View", description: "View property details" },
            { icon: <Trash2 className="w-4 h-4" />, name: "Delete", description: "Remove property (requires confirmation)" }
          ]
        },
        {
          title: "Room Types Configuration",
          content: "Define different room categories with specific features and pricing.",
          steps: [
            "Go to Room Types under Properties & Room Data",
            "View existing room type definitions",
            "Create new room types with specific amenities",
            "Set base pricing for each room type",
            "Define capacity and features"
          ]
        },
        {
          title: "Amenities Management",
          content: "Manage available amenities for properties and rooms.",
          buttons: [
            { icon: <Plus className="w-4 h-4" />, name: "Add Amenity", description: "Create new amenity option" },
            { icon: <Edit className="w-4 h-4" />, name: "Edit", description: "Modify amenity details" },
            { icon: <Trash2 className="w-4 h-4" />, name: "Delete", description: "Remove amenity option" }
          ]
        }
      ]
    },
    {
      id: "user-management",
      title: "User Management",
      icon: <User className="w-5 h-5" />,
      category: "Administration",
      description: "Manage system users and permissions",
      sections: [
        {
          title: "User Administration",
          content: "Create and manage user accounts with appropriate access levels.",
          steps: [
            "Navigate to Users section",
            "View all system users and their roles",
            "Click 'Add User' to create new account",
            "Assign appropriate role (Admin, Manager, Receptionist)",
            "Set user permissions and access levels"
          ],
          buttons: [
            { icon: <Plus className="w-4 h-4" />, name: "Add User", description: "Create new user account" },
            { icon: <Edit className="w-4 h-4" />, name: "Edit", description: "Modify user information and permissions" },
            { icon: <Eye className="w-4 h-4" />, name: "View", description: "View user profile and activity" },
            { icon: <Settings className="w-4 h-4" />, name: "Permissions", description: "Manage user access permissions" }
          ]
        },
        {
          title: "Role Management",
          content: "Define roles with specific permission sets.",
          steps: [
            "Go to Properties & Room Data → Roles",
            "Create custom roles for different job functions",
            "Assign specific permissions to each role",
            "Apply roles to users as needed"
          ]
        }
      ]
    },
    {
      id: "website-management",
      title: "Website Management",
      icon: <Globe className="w-5 h-5" />,
      category: "Content",
      description: "Manage website content and appearance",
      sections: [
        {
          title: "Content Management",
          content: "Update website content, images, and information.",
          steps: [
            "Access Website Management from sidebar",
            "Edit homepage content and descriptions",
            "Update service offerings and amenities",
            "Manage photo gallery and property images",
            "Configure contact information and policies"
          ],
          buttons: [
            { icon: <Edit className="w-4 h-4" />, name: "Edit Content", description: "Modify website text and information" },
            { icon: <Plus className="w-4 h-4" />, name: "Add Image", description: "Upload new images to gallery" },
            { icon: <Save className="w-4 h-4" />, name: "Save Changes", description: "Apply changes to live website" },
            { icon: <Eye className="w-4 h-4" />, name: "Preview", description: "Preview changes before publishing" }
          ]
        }
      ]
    },
    {
      id: "company-settings",
      title: "Company Settings",
      icon: <Settings className="w-5 h-5" />,
      category: "Configuration",
      description: "Configure company information and system settings",
      sections: [
        {
          title: "Company Configuration",
          content: "Set up your company information and business settings.",
          steps: [
            "Navigate to Company Settings",
            "Update company name and logo",
            "Configure contact information",
            "Configure email settings for notifications"
          ],
          buttons: [
            { icon: <Save className="w-4 h-4" />, name: "Save Settings", description: "Apply configuration changes" },
            { icon: <RefreshCw className="w-4 h-4" />, name: "Reset", description: "Reset to default settings" },
            // { icon: <Download className="0w-4 h-4" />, name: "Backup", description: "Download configuration backup" }
          ]
        }
      ]
    }
  ];

  const filteredModules = moduleGuides.filter(module =>
    module.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    module.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
    module.sections.some(section => 
      section.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      section.content.toLowerCase().includes(searchTerm.toLowerCase())
    )
  );

  return (
    <div className="mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-r from-[#81928d] to-[#6d7d78] rounded-lg">
            <HelpCircle className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Help Desk</h1>
            <p className="text-gray-600">Complete step-by-step guides for all admin panel modules</p>
          </div>
        </div>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="p-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
            <Input
              placeholder="Search modules, features, or specific functions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </CardContent>
      </Card>

      {/* Module Guides */}
      <div className="space-y-6">
        {filteredModules.map((module) => (
          <Card key={module.id} className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#81928d]/10 rounded-lg">
                  {module.icon}
                </div>
                <div className="flex-1">
                  <CardTitle className="text-xl">{module.title}</CardTitle>
                  <p className="text-sm text-gray-600 mt-1">{module.description}</p>
                </div>
                <Badge variant="outline">{module.category}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {module.sections.map((section, sectionIndex) => (
                <div key={sectionIndex} className="border-l-4 border-[#81928d]/20 pl-4">
                  <h3 className="text-lg font-semibold text-gray-900 mb-3">{section.title}</h3>
                  <p className="text-gray-700 mb-4">{section.content}</p>
                  
                  {section.steps && (
                    <div className="mb-4">
                      <h4 className="font-medium text-gray-900 mb-2 flex items-center gap-2">
                        <BookOpen className="w-4 h-4" />
                        Step-by-Step Guide:
                      </h4>
                      <ol className="space-y-2">
                        {section.steps.map((step, stepIndex) => (
                          <li key={stepIndex} className="flex items-start gap-3">
                            <div className="w-6 h-6 bg-[#81928d] text-white rounded-full flex items-center justify-center text-sm font-medium flex-shrink-0 mt-0.5">
                              {stepIndex + 1}
                            </div>
                            <span className="text-gray-700">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {section.buttons && (
                    <div>
                      <h4 className="font-medium text-gray-900 mb-3 flex items-center gap-2">
                        <Settings className="w-4 h-4" />
                        Button Functions:
                      </h4>
                      <div className="grid md:grid-cols-2 gap-3">
                        {section.buttons.map((button, buttonIndex) => (
                          <div key={buttonIndex} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                            <div className="p-1.5 bg-[#81928d]/10 rounded">
                              {button.icon}
                            </div>
                            <div className="flex-1">
                              <h5 className="font-medium text-gray-900">{button.name}</h5>
                              <p className="text-sm text-gray-600">{button.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Quick Tips */}
      <Card className="bg-gradient-to-r from-[#81928d]/5 to-[#6d7d78]/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="w-5 h-5" />
            Quick Tips
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h4 className="font-medium">General Navigation</h4>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• Use the sidebar to navigate between modules</li>
                <li>• Search functionality is available in most sections</li>
                <li>• Click on any item to view detailed information</li>
              </ul>
            </div>
            <div className="space-y-2">
              <h4 className="font-medium">Data Management</h4>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• Always save changes before navigating away</li>
                <li>• Use filters to find specific records quickly</li>
                <li>• Export data for backup and analysis</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default HelpDesk;