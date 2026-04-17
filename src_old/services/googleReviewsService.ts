// Google Reviews Service
// This service handles fetching reviews from Google Places API

export interface GoogleReview {
  author_name: string;
  author_url?: string;
  profile_photo_url?: string;
  rating: number;
  relative_time_description: string;
  text: string;
  time: number;
}

export interface GooglePlaceData {
  name: string;
  rating: number;
  user_ratings_total: number;
  reviews: GoogleReview[];
  place_id: string;
  formatted_address?: string;
  url?: string;
  photos?: string[];
}

class GoogleReviewsService {
  private readonly GOOGLE_PLACES_URL = 'https://maps.googleapis.com/maps/api/place';
  private readonly CORS_PROXY = 'https://api.allorigins.win/raw?url=';

  /**
   * Extract place ID from Google Maps URL
   */
  extractPlaceId(url: string): string | null {
    try {
      const urlObj = new URL(url);
      
      // Check for place_id in URL parameters
      const placeId = urlObj.searchParams.get('place_id');
      if (placeId) return placeId;
      
      // Check for ludocid parameter
      const ludocid = urlObj.searchParams.get('ludocid');
      if (ludocid) return ludocid;
      
      // Extract from different Google URL formats
      const pathname = urlObj.pathname;
      
      // Format: /maps/place/Name/@lat,lng,zoom/data=...
      if (pathname.includes('/maps/place/')) {
        const dataParam = urlObj.searchParams.get('data');
        if (dataParam) {
          // Try to extract place_id from data parameter
          const placeIdMatch = dataParam.match(/!1s([^!]+)/);
          if (placeIdMatch) return placeIdMatch[1];
        }
      }
      
      return null;
    } catch (error) {
      console.error('Error parsing Google Maps URL:', error);
      return null;
    }
  }

  /**
   * Search for a place by name and location
   */
  async searchPlace(query: string, location?: string): Promise<string | null> {
    try {
      // This would require a backend API call to Google Places API
      // For security reasons, API keys should not be exposed in frontend
      
      // Mock implementation - in production, call your backend API
      console.log('Searching for place:', query, location);
      
      // Return mock place ID for Meadow De Jalsa
      if (query.toLowerCase().includes('meadow') && query.toLowerCase().includes('jalsa')) {
        return 'ChIJN1t_tDeuEmsRUsoyG83frY4';
      }
      
      return null;
    } catch (error) {
      console.error('Error searching for place:', error);
      return null;
    }
  }

  /**
   * Fetch place details and reviews
   */
  async fetchPlaceDetails(placeId: string): Promise<GooglePlaceData | null> {
    try {
      // In production, this should call your backend API
      // Your backend would then call Google Places API with proper authentication
      
      // Mock data for demonstration
      const mockData: GooglePlaceData = {
        name: "Meadow De Jalsa",
        rating: 4.2,
        user_ratings_total: 156,
        place_id: placeId,
        formatted_address: "Bardoli, Surat, Gujarat 394601, India",
        url: "https://www.google.com/maps/place/Meadow+De+Jalsa",
        reviews: [
          {
            author_name: "Rajesh Patel",
            rating: 5,
            relative_time_description: "2 days ago",
            text: "Excellent hospitality and beautiful location. The staff was very courteous and the food was delicious. Perfect place for family gatherings and events. The garden area is well-maintained and provides a serene atmosphere.",
            time: Date.now() - 2 * 24 * 60 * 60 * 1000,
            profile_photo_url: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=face"
          },
          {
            author_name: "Priya Sharma",
            rating: 4,
            relative_time_description: "1 week ago",
            text: "Great venue for weddings and celebrations. The garden area is beautiful and well-maintained. Service could be improved but overall a good experience. The event coordination team was helpful throughout our function.",
            time: Date.now() - 7 * 24 * 60 * 60 * 1000,
            profile_photo_url: "https://images.unsplash.com/photo-1494790108755-2616b612b786?w=100&h=100&fit=crop&crop=face"
          },
          {
            author_name: "Amit Kumar",
            rating: 5,
            relative_time_description: "2 weeks ago",
            text: "Amazing place! We had our anniversary celebration here and it was perfect. The ambiance, food, and service - everything was top-notch. Highly recommend for special occasions.",
            time: Date.now() - 14 * 24 * 60 * 60 * 1000,
            profile_photo_url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=face"
          },
          {
            author_name: "Sneha Desai",
            rating: 4,
            relative_time_description: "3 weeks ago",
            text: "Beautiful venue with good facilities. The event management team was helpful and accommodating. Food quality was good and the presentation was excellent. Would recommend for special occasions.",
            time: Date.now() - 21 * 24 * 60 * 60 * 1000,
            profile_photo_url: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop&crop=face"
          },
          {
            author_name: "Vikram Singh",
            rating: 3,
            relative_time_description: "1 month ago",
            text: "Decent place for events. The location is good and easily accessible. The pricing is reasonable for the facilities provided. Staff is friendly and accommodating to special requests.",
            time: Date.now() - 30 * 24 * 60 * 60 * 1000,
            profile_photo_url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=face"
          },
          {
            author_name: "Meera Joshi",
            rating: 5,
            relative_time_description: "1 month ago",
            text: "Wonderful experience! The venue is perfect for intimate gatherings. The catering service was exceptional and the staff went above and beyond to make our event memorable.",
            time: Date.now() - 35 * 24 * 60 * 60 * 1000,
            profile_photo_url: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop&crop=face"
          }
        ]
      };

      // Simulate API delay
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      return mockData;
    } catch (error) {
      console.error('Error fetching place details:', error);
      return null;
    }
  }

  /**
   * Get reviews from Google Maps URL
   */
  async getReviewsFromUrl(googleMapsUrl: string): Promise<GooglePlaceData | null> {
    try {
      // First, try to extract place ID from URL
      let placeId = this.extractPlaceId(googleMapsUrl);
      
      if (!placeId) {
        // If no place ID found, try to search by business name
        // Extract business name from URL or search query
        const urlObj = new URL(googleMapsUrl);
        const searchQuery = urlObj.searchParams.get('q') || 'meadow de jalsa';
        placeId = await this.searchPlace(searchQuery);
      }
      
      if (!placeId) {
        throw new Error('Could not find place ID for the provided URL');
      }
      
      return await this.fetchPlaceDetails(placeId);
    } catch (error) {
      console.error('Error getting reviews from URL:', error);
      return null;
    }
  }

  /**
   * Format rating for display
   */
  formatRating(rating: number): string {
    return rating.toFixed(1);
  }

  /**
   * Get rating color based on value
   */
  getRatingColor(rating: number): string {
    if (rating >= 4.5) return 'text-green-600';
    if (rating >= 4.0) return 'text-yellow-600';
    if (rating >= 3.0) return 'text-orange-600';
    return 'text-red-600';
  }

  /**
   * Sort reviews by date (newest first)
   */
  sortReviewsByDate(reviews: GoogleReview[]): GoogleReview[] {
    return [...reviews].sort((a, b) => b.time - a.time);
  }

  /**
   * Filter reviews by minimum rating
   */
  filterReviewsByRating(reviews: GoogleReview[], minRating: number): GoogleReview[] {
    return reviews.filter(review => review.rating >= minRating);
  }
}

// Export singleton instance
export const googleReviewsService = new GoogleReviewsService();
export default googleReviewsService;