import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { createNote, updateNote, Note } from "@/services/posApi";

interface NotesMasterFormProps {
    note?: Note | null;
    restaurantId: string;
    onClose: () => void;
    onSuccess: () => void;
}

const NotesMasterForm: React.FC<NotesMasterFormProps> = ({
    note,
    restaurantId,
    onClose,
    onSuccess,
}) => {
    const [formData, setFormData] = useState<{ content: string; display_order: number; is_active: boolean }>({
        content: "",
        display_order: 0,
        is_active: true,
    });
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    useEffect(() => {
        if (note) {
            setFormData({
                content: note.content,
                display_order: note.display_order ?? 0,
                is_active: note.is_active,
            });
        }
    }, [note]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            if (note?.id) {
                const response = await updateNote(note.id, formData);
                if (!response.success) throw new Error(response.error);

                toast({
                    title: "Success",
                    description: "Note updated successfully",
                });
            } else {
                const response = await createNote(restaurantId, formData);
                if (!response.success) throw new Error(response.error);

                toast({
                    title: "Success",
                    description: "Note created successfully",
                });
            }
            onSuccess();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to save note",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-4">
                <div>
                    <Label htmlFor="content" className="text-sm font-medium text-slate-700">
                        Note Content *
                    </Label>
                    <Input
                        id="content"
                        value={formData.content}
                        onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                        placeholder="e.g. Less Spicy, No Sugar"
                        required
                        className="mt-1"
                    />
                </div>

                <div>
                    <Label htmlFor="display_order" className="text-sm font-medium text-slate-700">
                        Display Order
                    </Label>
                    <Input
                        id="display_order"
                        type="number"
                        min={0}
                        value={formData.display_order}
                        onChange={(e) =>
                            setFormData({
                                ...formData,
                                display_order: Number.isNaN(Number(e.target.value)) ? 0 : Number(e.target.value),
                            })
                        }
                        placeholder="0"
                        className="mt-1"
                    />
                </div>

                <div className="flex items-center space-x-2">
                    <Switch
                        id="is_active"
                        checked={formData.is_active}
                        onCheckedChange={(checked) =>
                            setFormData({ ...formData, is_active: checked })
                        }
                    />
                    <Label
                        htmlFor="is_active"
                        className="text-sm font-medium text-slate-700"
                    >
                        Active
                    </Label>
                </div>
            </div>

            <div className="flex justify-end space-x-2 pt-6 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={onClose}>
                    Cancel
                </Button>
                <Button
                    type="submit"
                    disabled={loading}
                    className="bg-[#81928d] hover:bg-[#6d7d78] text-white"
                >
                    {loading ? "Saving..." : note?.id ? "Update" : "Create"}
                </Button>
            </div>
        </form>
    );
};

export default NotesMasterForm;
