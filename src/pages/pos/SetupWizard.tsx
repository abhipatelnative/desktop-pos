import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Loader2, UtensilsCrossed, CheckCircle2, ArrowRight, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { getRestaurantById } from "@/services/posApi";
import { supabase } from "@/integrations/supabase/client";

const SetupWizard = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [restaurant, setRestaurant] = useState<any>(null);
    const [currentStep, setCurrentStep] = useState(1);
    const [completedSteps, setCompletedSteps] = useState<number[]>([]);

    const steps = [
        { id: 1, title: "Kitchen Departments", description: "Set up kitchen departments" },
        { id: 2, title: "Printers", description: "Configure printers" },
        { id: 3, title: "Menu Categories", description: "Create menu categories" },
        { id: 4, title: "Menu Items", description: "Add menu items" },
        { id: 5, title: "Areas & Sections", description: "Set up dining areas" },
        { id: 6, title: "Complete Setup", description: "Review and finish" },
    ];

    useEffect(() => {
        if (id) {
            fetchRestaurant();
        }
    }, [id]);

    const fetchRestaurant = async () => {
        try {
            setLoading(true);
            const response = await getRestaurantById(id!);

            if (!response.success || !response.data) {
                throw new Error(response.error || "Restaurant not found");
            }

            setRestaurant(response.data);
        } catch (error: any) {
            console.error("Error fetching restaurant:", error);
            toast({
                title: "Error",
                description: error.message || "Failed to load restaurant",
                variant: "destructive",
            });
            navigate("/pos/restaurants");
        } finally {
            setLoading(false);
        }
    };

    const handleStepComplete = async (stepId: number) => {
        setCompletedSteps([...completedSteps, stepId]);

        if (stepId === steps.length) {
            // Mark setup as complete
            try {
                const { error } = await supabase
                    .from('restaurants')
                    .update({ is_setup_complete: true })
                    .eq('id', id);

                if (error) throw error;

                toast({
                    title: "Setup Complete!",
                    description: "Restaurant setup has been completed successfully",
                });

                navigate("/pos/tables/view");
            } catch (error: any) {
                toast({
                    title: "Error",
                    description: "Failed to complete setup",
                    variant: "destructive",
                });
            }
        } else {
            setCurrentStep(stepId + 1);
        }
    };

    const handleSkip = () => {
        if (currentStep < steps.length) {
            setCurrentStep(currentStep + 1);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-red-50 flex items-center justify-center">
                <div className="text-center">
                    <Loader2 className="w-12 h-12 text-orange-500 animate-spin mx-auto mb-4" />
                    <p className="text-slate-600">Loading restaurant setup...</p>
                </div>
            </div>
        );
    }

    if (!restaurant) {
        return null;
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-red-50 p-4 md:p-8">
            <div className="max-w-6xl mx-auto">
                {/* Header */}
                <div className="mb-8">
                    <div className="flex items-center gap-4 mb-4">
                        <div className="p-3 bg-gradient-to-br from-orange-500 to-red-500 rounded-2xl shadow-lg">
                            <UtensilsCrossed className="w-8 h-8 text-white" />
                        </div>
                        <div>
                            <h1
                                className="text-2xl md:text-3xl font-bold text-slate-800"
                                style={{ fontFamily: "'Cormorant Garamond', serif" }}
                            >
                                Restaurant <span className="text-orange-500">Setup</span>
                            </h1>
                            <p className="text-slate-600">{restaurant.name}</p>
                        </div>
                    </div>

                    {/* Progress Steps */}
                    <div className="flex items-center justify-between mb-8">
                        {steps.map((step, index) => (
                            <React.Fragment key={step.id}>
                                <div className="flex flex-col items-center flex-1">
                                    <div
                                        className={`w-12 h-12 rounded-full flex items-center justify-center font-semibold transition-all ${completedSteps.includes(step.id)
                                                ? "bg-green-500 text-white"
                                                : currentStep === step.id
                                                    ? "bg-orange-500 text-white ring-4 ring-orange-200"
                                                    : "bg-slate-200 text-slate-600"
                                            }`}
                                    >
                                        {completedSteps.includes(step.id) ? (
                                            <CheckCircle2 className="w-6 h-6" />
                                        ) : (
                                            step.id
                                        )}
                                    </div>
                                    <div className="mt-2 text-center">
                                        <p className={`text-xs font-medium ${currentStep === step.id ? "text-orange-600" : "text-slate-600"
                                            }`}>
                                            {step.title}
                                        </p>
                                    </div>
                                </div>
                                {index < steps.length - 1 && (
                                    <div
                                        className={`flex-1 h-1 mx-2 ${completedSteps.includes(step.id) ? "bg-green-500" : "bg-slate-200"
                                            }`}
                                    />
                                )}
                            </React.Fragment>
                        ))}
                    </div>
                </div>

                {/* Current Step Content */}
                <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
                    <CardHeader>
                        <CardTitle className="text-xl">
                            Step {currentStep}: {steps[currentStep - 1].title}
                        </CardTitle>
                        <p className="text-slate-600">{steps[currentStep - 1].description}</p>
                    </CardHeader>
                    <CardContent>
                        <div className="py-12 text-center">
                                <div className="inline-flex p-6 bg-orange-100 rounded-2xl mb-6">
                                    <UtensilsCrossed className="w-16 h-16 text-orange-500" />
                                </div>
                                <h3 className="text-xl font-semibold text-slate-800 mb-2">
                                    {steps[currentStep - 1].title}
                                </h3>
                                <p className="text-slate-600 max-w-md mx-auto mb-8">
                                    This step will be implemented soon. You can skip it for now and complete it later.
                                </p>

                                <div className="flex gap-4 justify-center">
                                    <Button
                                        variant="outline"
                                        onClick={handleSkip}
                                        className="px-6"
                                    >
                                        Skip for Now
                                    </Button>
                                    <Button
                                        onClick={() => handleStepComplete(currentStep)}
                                        className="px-6 bg-orange-500 hover:bg-orange-600"
                                    >
                                        Mark as Complete
                                        <ArrowRight className="w-4 h-4 ml-2" />
                                    </Button>
                                </div>
                            </div>
                    </CardContent>
                </Card>

                {/* Navigation */}
                <div className="flex justify-between mt-6">
                    <Button
                        variant="outline"
                        onClick={() => {
                            if (currentStep > 1) {
                                setCurrentStep(currentStep - 1);
                            } else {
                                navigate("/pos/restaurants");
                            }
                        }}
                        disabled={currentStep === 1}
                    >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        {currentStep === 1 ? "Back to Restaurants" : "Previous"}
                    </Button>

                    <Button
                        onClick={() => navigate("/pos/restaurants")}
                        variant="outline"
                        className="border-slate-200"
                    >
                        Cancel Setup
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default SetupWizard;

