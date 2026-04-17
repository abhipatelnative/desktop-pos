import React, { useState, useEffect, useCallback } from "react";
import {
    Plus, Edit, Trash2, Search, FileText,
    StickyNote, Loader2, Sparkles
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import NotesMasterForm from "./components/NotesMasterForm";
import { getNotes, deleteNote, Note } from "@/services/posApi";

const NotesMaster = () => {
    const [notes, setNotes] = useState<Note[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingNote, setEditingNote] = useState<Note | null>(null);
    const { toast } = useToast();
    const [restaurantId, setRestaurantId] = useState<string | null>(null);

    const fetchNotes = useCallback(async (restId: string) => {
        try {
            setLoading(true);
            const response = await getNotes(restId);
            if (response.success && response.data) {
                setNotes(response.data);
            } else {
                throw new Error(response.error || "Failed to fetch notes");
            }
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to fetch notes",
                variant: "destructive",
            });
            setNotes([]);
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        const storedRestaurant = localStorage.getItem("pos_current_restaurant");
        if (storedRestaurant) {
            const restaurantData = JSON.parse(storedRestaurant);
            setRestaurantId(restaurantData.id);
            fetchNotes(restaurantData.id);
        }
    }, [fetchNotes]);

    const handleDelete = async (id: string) => {
        if (!confirm("Are you sure you want to delete this note?")) return;

        try {
            const response = await deleteNote(id);
            if (!response.success) throw new Error(response.error);

            toast({
                title: "Success",
                description: "Note deleted successfully",
            });
            if (restaurantId) fetchNotes(restaurantId);
        } catch (error: unknown) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete note",
                variant: "destructive",
            });
        }
    };

    const filteredNotes = notes
        .filter(note => note.content.toLowerCase().includes(searchTerm.toLowerCase()))
        .sort((a, b) => {
            const orderA = a.display_order ?? 0;
            const orderB = b.display_order ?? 0;
            if (orderA !== orderB) return orderA - orderB;
            return (a.content || "").localeCompare(b.content || "");
        });

    if (loading) {
        return (
            <>
                <div className="flex items-center justify-center h-[80vh]">
                    <Loader2 className="w-12 h-12 animate-spin text-red-500" />
                </div>
            </>
        );
    }

    return (
        <>
            <div className="relative p-6  mx-auto space-y-8 min-h-[90vh]">

                {/* Header Section */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <h1
                            className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3"
                            style={{ fontFamily: "'Cormorant Garamond', serif" }}
                        >
                            <div className="p-2 bg-red-100 rounded-lg">
                                <StickyNote className="w-6 h-6 text-red-600" />
                            </div>
                            Notes <span className="text-red-600">Master</span>
                        </h1>
                        <p className="text-slate-500 font-medium">Manage predefined kitchen instructions and order notes</p>
                    </div>

                    <Button
                        onClick={() => { setEditingNote(null); setShowForm(true); }}
                        className="bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-500/20 rounded-xl"
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        Create Note
                    </Button>
                </div>

                {/* Search Bar */}
                <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border border-slate-200 p-4 rounded-2xl shadow-sm">
                    <div className="relative">
                        <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                            type="text"
                            placeholder="Search notes (e.g. 'No Spicy', 'Extra Sauce')..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-11 h-11 bg-slate-50 border-slate-200 focus:bg-white focus:border-red-500 rounded-xl transition-all"
                        />
                    </div>
                </div>

                {/* Notes Grid */}
                {filteredNotes.length === 0 ? (
                    <Card className="border-dashed border-2 border-slate-200 bg-slate-50/50">
                        <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                                <Sparkles className="w-8 h-8 text-slate-300" />
                            </div>
                            <h3 className="text-lg font-semibold text-slate-700 mb-2">No Notes Found</h3>
                            <p className="text-slate-500 max-w-sm mb-6">
                                Add predefined notes to speed up order taking. Examples: "Less Oil", "Spicy", "Pack Separately".
                            </p>
                            <Button variant="outline" onClick={() => setShowForm(true)}>
                                Add First Note
                            </Button>
                        </CardContent>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                        {filteredNotes.map((note) => (
                            <Card
                                key={note.id}
                                className="group relative bg-white border-slate-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 overflow-hidden"
                            >
                                {/* Active Indicator Bar */}
                                <div className={`absolute top-0 left-0 w-1 h-full transition-colors ${note.is_active ? 'bg-red-500' : 'bg-slate-300'}`} />

                                <CardContent className="p-5 pl-7 flex flex-col h-full">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="p-2 bg-slate-50 rounded-lg group-hover:bg-red-50 transition-colors">
                                            <FileText className="h-5 w-5 text-slate-400 group-hover:text-red-500" />
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-200">
                                                Order: {note.display_order ?? 0}
                                            </Badge>
                                            <Badge
                                                variant="outline"
                                                className={note.is_active
                                                    ? "bg-green-50 text-green-700 border-green-200"
                                                    : "bg-slate-50 text-slate-500 border-slate-200"
                                                }
                                            >
                                                {note.is_active ? "Active" : "Inactive"}
                                            </Badge>
                                        </div>
                                    </div>

                                    <h3 className="text-lg font-semibold text-slate-800 mb-2 line-clamp-2">
                                        {note.content}
                                    </h3>

                                    <div className="mt-auto pt-6 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 transform translate-y-2 group-hover:translate-y-0">
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => {
                                                setEditingNote(note);
                                                setShowForm(true);
                                            }}
                                            className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700"
                                        >
                                            <Edit className="h-3.5 w-3.5 mr-1.5" /> Edit
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleDelete(note.id)}
                                            className="flex-1 border-red-100 text-red-600 hover:bg-red-50 hover:border-red-200"
                                        >
                                            <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}

                {/* Edit/Create Dialog */}
                {showForm && (
                    <Dialog
                        open={showForm}
                        onOpenChange={(open) => {
                            if (!open) {
                                setShowForm(false);
                                setEditingNote(null);
                            }
                        }}
                    >
                        <DialogContent className="max-w-md bg-white border-0 shadow-2xl p-0 overflow-hidden">
                            <DialogHeader className="p-6 bg-slate-50 border-b border-slate-100">
                                <DialogTitle className="text-xl font-bold text-slate-900 flex items-center gap-2">
                                    {editingNote ? <Edit className="w-5 h-5 text-red-500" /> : <Plus className="w-5 h-5 text-red-500" />}
                                    {editingNote ? 'Edit Note' : 'Add New Note'}
                                </DialogTitle>
                            </DialogHeader>
                            <div className="p-6">
                                <NotesMasterForm
                                    note={editingNote}
                                    restaurantId={restaurantId || ""}
                                    onClose={() => {
                                        setShowForm(false);
                                        setEditingNote(null);
                                    }}
                                    onSuccess={() => {
                                        if (restaurantId) fetchNotes(restaurantId);
                                        setShowForm(false);
                                        setEditingNote(null);
                                    }}
                                />
                            </div>
                        </DialogContent>
                    </Dialog>
                )}
            </div>
        </>
    );
};

export default NotesMaster;