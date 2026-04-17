import { supabase } from "@/integrations/supabase/client";

/**
 * Debug Supabase configuration and storage setup
 */
export const debugSupabaseConfig = async () => {
  console.group('🔍 Supabase Configuration Debug');
  
  try {
    // Check Supabase client configuration
    console.log('Supabase URL:', supabase.supabaseUrl);
    console.log('Supabase Key:', supabase.supabaseKey ? '✓ Present' : '✗ Missing');
    
    // Test storage bucket access
    console.log('\n📁 Testing Storage Bucket Access:');
    
    try {
      const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
      
      if (bucketsError) {
        console.error('❌ Error listing buckets:', bucketsError);
      } else {
        console.log('✅ Available buckets:', buckets?.map(b => b.name) || []);
        
        // Check if 'images' bucket exists
        const imagesBucket = buckets?.find(b => b.name === 'images');
        if (imagesBucket) {
          console.log('✅ Images bucket found:', imagesBucket);
          
          // Test public URL generation
          const testUrl = supabase.storage.from('images').getPublicUrl('test.jpg');
          console.log('🔗 Test public URL format:', testUrl.data.publicUrl);
        } else {
          console.warn('⚠️ Images bucket not found');
        }
      }
    } catch (storageError) {
      console.error('❌ Storage access error:', storageError);
    }
    
    // Test database connection
    console.log('\n🗄️ Testing Database Connection:');
    
    try {
      const { data, error } = await supabase
        .from('customers')
        .select('id, name, id_proof_image_url')
        .limit(1);
        
      if (error) {
        console.error('❌ Database query error:', error);
      } else {
        console.log('✅ Database connection successful');
        if (data && data.length > 0) {
          console.log('📋 Sample customer data:', data[0]);
        }
      }
    } catch (dbError) {
      console.error('❌ Database connection error:', dbError);
    }
    
  } catch (error) {
    console.error('❌ General error:', error);
  }
  
  console.groupEnd();
};

/**
 * Test image URL accessibility
 */
export const testImageUrls = async (urls: string[]) => {
  console.group('🖼️ Image URL Accessibility Test');
  
  for (const url of urls) {
    if (!url) continue;
    
    try {
      const response = await fetch(url, { method: 'HEAD' });
      const contentType = response.headers.get('content-type');
      
      console.log(`${response.ok ? '✅' : '❌'} ${url}`, {
        status: response.status,
        contentType,
        isImage: contentType?.startsWith('image/')
      });
    } catch (error) {
      console.log(`❌ ${url}`, { error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }
  
  console.groupEnd();
};