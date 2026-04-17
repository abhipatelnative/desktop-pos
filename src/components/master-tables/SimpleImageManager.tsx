import React, { useState } from 'react';
import { Plus, X, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { ImageUploadField } from '../admin/ImageUploadField';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface SimpleImageManagerProps {
  images: string[];
  onImagesChange: (images: string[]) => void;
  multiple?: boolean;
}

const SimpleImageManager: React.FC<SimpleImageManagerProps> = ({
  images,
  onImagesChange,
  multiple = true
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const { toast } = useToast();

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      const uploadPromises = Array.from(files).map(async (file) => {
        const fileExt = file.name.split('.').pop();
        const fileName = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
        const filePath = `master-tables/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('images')
          .upload(filePath, file);

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
          .from('images')
          .getPublicUrl(filePath);

        return data.publicUrl;
      });

      const uploadedUrls = await Promise.all(uploadPromises);

      if (multiple) {
        // Add all uploaded images to the array
        onImagesChange([...images, ...uploadedUrls]);
        setShowAddForm(false);
      } else {
        onImagesChange([uploadedUrls[0]]);
      }

      toast({
        title: "Success",
        description: `${uploadedUrls.length} image(s) uploaded successfully`,
      });
    } catch (error) {
      console.error('Error uploading images:', error);
      toast({
        title: "Error",
        description: "Failed to upload images",
        variant: "destructive"
      });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const addImage = () => {
    if (!newImageUrl.trim()) return;
    onImagesChange([...images, newImageUrl.trim()]);
    setNewImageUrl('');
    setShowAddForm(false);
  };

  const removeImage = (index: number) => {
    onImagesChange(images.filter((_, i) => i !== index));
  };

  const setAsMainImage = (index: number) => {
    if (index === 0) return; // Already main image
    const newImages = [...images];
    const [selectedImage] = newImages.splice(index, 1);
    newImages.unshift(selectedImage);
    onImagesChange(newImages);
  };

  if (!multiple) {
    return (
      <div className="space-y-4">
        <Label className="text-base font-medium">Image</Label>
        <div className="flex gap-4">
          <div className="flex-1">
            <ImageUploadField
              value={images[0] || ''}
              onChange={(value) => onImagesChange([value])}
              onFileUpload={handleImageUpload}
              uploading={uploading}
              placeholder="Enter image URL or upload image"
            />
          </div>
          {images[0] && (
            <img
              src={images[0]}
              alt="Preview"
              className="w-16 h-16 object-cover rounded"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/placeholder.svg';
              }}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <Label className="text-base font-medium">Images ({images.length})</Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowAddForm(true)}
          disabled={showAddForm}
        >
          <Plus className="h-4 w-4 mr-2" />
          Add Image
        </Button>
      </div>

      {/* Existing Images */}
      {images.length > 0 && (
        <div className="grid gap-3">
          {images.map((imageUrl, index) => (
            <Card key={index} className="p-3">
              <div className="flex items-center gap-3">
                <img
                  src={imageUrl}
                  alt={`Image ${index + 1}`}
                  className="w-12 h-12 object-cover rounded"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/placeholder.svg';
                  }}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate max-w-[200px]" title={imageUrl}>{imageUrl}</p>
                  {index === 0 && (
                    <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                      <Star className="h-3 w-3 fill-current" />
                      Main Image
                    </span>
                  )}
                </div>
                <div className="flex gap-1">
                  {index !== 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setAsMainImage(index)}
                      className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                      title="Set as main image"
                    >
                      <Star className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeImage(index)}
                    className="text-red-500 hover:text-red-700 hover:bg-red-50"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add New Image Form */}
      {showAddForm && (
        <Card className="p-4 border-dashed border-emerald-300 bg-emerald-50/50">
          <div className="space-y-4">
            <div>
              <Label htmlFor="image_url">Add New Image</Label>
              <ImageUploadField
                value={newImageUrl}
                onChange={setNewImageUrl}
                onFileUpload={handleImageUpload}
                uploading={uploading}
                multiple={true}
                placeholder="Enter image URL or select multiple image files"
              />
            </div>
            <div className="flex justify-end space-x-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowAddForm(false);
                  setNewImageUrl('');
                }}
              >
                Cancel
              </Button>
              <Button 
                type="button" 
                onClick={addImage}
                disabled={!newImageUrl.trim()}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Add Image
              </Button>
            </div>
          </div>
        </Card>
      )}

      {images.length === 0 && !showAddForm && (
        <div className="text-center py-8 text-slate-500">
          <p className="text-sm">No images added yet. Click "Add Image" to get started.</p>
        </div>
      )}
    </div>
  );
};

export default SimpleImageManager;