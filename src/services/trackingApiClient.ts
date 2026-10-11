import { TrackingResult } from '../types/index.js';
import { updateHistoryItemStatus } from '../utils/storage.js';

export async function fetchTrackingInfo(trackingId: string): Promise<TrackingResult> {
  const cleanId = encodeURIComponent(trackingId.trim().toUpperCase());

  try {
    // Try path parameter first, then query parameter if 404 (for maximum host compatibility)
    let response = await fetch(`/api/track/${cleanId}`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json'
      }
    });

    if (response.status === 404) {
      response = await fetch(`/api/track?id=${cleanId}`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        }
      });
    }

    if (!response.ok) {
      const errorJson = await response.json().catch(() => ({}));
      return {
        success: false,
        trackingId,
        carrier: 'Ekart Logistics / Flipkart',
        status: 'UNKNOWN',
        expectedDeliveryDate: null,
        currentLocation: null,
        lastUpdated: new Date().toISOString(),
        timeline: [],
        directTrackingUrl: 'https://ekartlogistics.com/',
        message: errorJson.message || `Carrier service returned status ${response.status}`,
        isVerifiedSource: false
      };
    }

    const data = (await response.json()) as TrackingResult;

    // Update history with the result status
    if (data.status) {
      updateHistoryItemStatus(trackingId, data.status);
    }

    return data;
  } catch (error: any) {
    console.error('Fetch tracking failed:', error);
    return {
      success: false,
      trackingId,
      carrier: 'Ekart Logistics / Flipkart',
      status: 'UNKNOWN',
      expectedDeliveryDate: null,
      currentLocation: null,
      lastUpdated: new Date().toISOString(),
      timeline: [],
      directTrackingUrl: 'https://ekartlogistics.com/',
      message: error.name === 'AbortError' ? 'Tracking request timed out.' : 'Network connection failure while querying tracking service. Please verify your connection and retry.',
      isVerifiedSource: false
    };
  }
}
