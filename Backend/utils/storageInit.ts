import { supabase } from '../config/database';

/**
 * Ensures that the required storage buckets exist in Supabase.
 * This prevents 'Bucket not found' errors during file uploads.
 */
export const initializeStorage = async () => {
    try {
        console.log('📦 Checking storage buckets...');

        // Buckets to ensure exist
        const requiredBuckets = [
            {
                name: 'images',
                public: true,
                allowedMimeTypes: ['image/*']
            },
            {
                name: 'imports',
                public: true,
                allowedMimeTypes: ['text/csv', 'application/zip', 'application/x-zip-compressed']
            }
        ];

        const { data: buckets, error: listError } = await supabase.storage.listBuckets();

        if (listError) {
            console.error('⚠️ Failed to list storage buckets:', listError.message);
            return;
        }

        for (const bucketInfo of requiredBuckets) {
            const bucket = buckets?.find(b => b.name === bucketInfo.name);

            if (!bucket) {
                console.log(`🚀 Creating "${bucketInfo.name}" bucket...`);
                const { error: createError } = await supabase.storage.createBucket(bucketInfo.name, {
                    public: bucketInfo.public,
                    allowedMimeTypes: bucketInfo.allowedMimeTypes,
                    fileSizeLimit: 52428800 // 50MB (increased for big ZIPs)
                });

                if (createError) {
                    console.error(`❌ Failed to create "${bucketInfo.name}" bucket:`, createError.message);
                } else {
                    console.log(`✅ "${bucketInfo.name}" bucket created successfully`);
                }
            } else {
                console.log(`✅ "${bucketInfo.name}" bucket already exists`);
            }
        }

    } catch (error: any) {
        console.error('❌ Storage Initialization Error:', error.message);
    }
};
