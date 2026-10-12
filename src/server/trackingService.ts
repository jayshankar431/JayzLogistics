import { TrackingResult, TrackingStatus, TrackingEvent } from '../types/index.js';

/**
 * Validates tracking number and identifies identifier type.
 * Also intelligently extracts tracking numbers from QR code payloads (URLs, JSON, pipe-delimited data).
 */
export function validateTrackingId(rawId: string): {
  valid: boolean;
  normalizedId: string;
  type: string;
  reason?: string;
} {
  if (!rawId || typeof rawId !== 'string') {
    return { valid: false, normalizedId: '', type: 'UNKNOWN', reason: 'Tracking ID is required' };
  }

  let candidate = rawId.trim();

  // 1. Try to find Flipkart / Ekart specific identifier directly within QR payload
  const ekartMatch = candidate.match(/\b(FMPC\d{8,14}|FMPP\d{8,14}|NAHC\d{8,14}|FM[A-Z]{2}\d{6,14}|OD\d{14,20}|MPLK\d+|EKART[A-Z0-9]+)\b/i);
  if (ekartMatch) {
    candidate = ekartMatch[1];
  } else if (candidate.startsWith('http://') || candidate.startsWith('https://')) {
    // 2. If payload is a URL, extract from URL path or search query parameters
    try {
      const parsedUrl = new URL(candidate);
      const paramKeys = ['id', 'tracking_id', 'trackingId', 'order_id', 'orderId', 'awb', 'track', 'shipment_id'];
      for (const key of paramKeys) {
        const val = parsedUrl.searchParams.get(key);
        if (val && val.trim().length >= 5) {
          candidate = val.trim();
          break;
        }
      }

      if (candidate.startsWith('http')) {
        const segments = parsedUrl.pathname.split('/').filter(Boolean);
        for (const seg of segments.reverse()) {
          const cleanSeg = seg.toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (cleanSeg.length >= 8 && cleanSeg.length <= 32) {
            candidate = cleanSeg;
            break;
          }
        }
      }
    } catch (_) {
      // Ignore URL parsing errors
    }
  } else if (candidate.startsWith('{') && candidate.endsWith('}')) {
    // 3. If payload is JSON format (often encoded in commercial QR codes)
    try {
      const parsed = JSON.parse(candidate);
      const possibleKeys = ['trackingId', 'tracking_id', 'awb', 'id', 'orderId', 'order_id', 'shipmentId'];
      for (const k of possibleKeys) {
        if (parsed[k] && typeof parsed[k] === 'string') {
          candidate = parsed[k].trim();
          break;
        }
      }
    } catch (_) {}
  } else if (candidate.includes('|')) {
    // 4. Pipe-delimited barcode formats (e.g. FMPC1234567890|PINCODE|HUB)
    const parts = candidate.split('|').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0 && parts[0].length >= 5) {
      candidate = parts[0];
    }
  }

  const normalized = candidate.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (normalized.length < 5) {
    return { valid: false, normalizedId: normalized, type: 'UNKNOWN', reason: 'Tracking ID is too short (minimum 5 characters)' };
  }

  if (normalized.length > 32) {
    return { valid: false, normalizedId: normalized, type: 'UNKNOWN', reason: 'Tracking ID is too long (maximum 32 characters)' };
  }

  // Flipkart & Ekart Logistics Identifier Patterns
  if (/^FMPC\d{8,14}$/i.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'EKART_STANDARD_AWB' };
  }
  if (/^FMPP\d{8,14}$/i.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'EKART_PREPAID_AWB' };
  }
  if (/^NAHC\d{8,14}$/i.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'EKART_NAHC_AWB' };
  }
  if (/^FM[A-Z]{2}\d{6,14}$/i.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'EKART_EXPRESS_AWB' };
  }
  if (/^OD\d{14,20}$/i.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'FLIPKART_ORDER_ID' };
  }
  if (/^MPLK\d+$/i.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'EKART_MPLK_AWB' };
  }
  if (/^EKART[A-Z0-9]+$/i.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'EKART_NAMED_AWB' };
  }
  if (/^[A-Z]{2}\d{9}IN$/i.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'SPEED_POST_AWB' };
  }
  if (/^1\d{11,13}$/.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'DELHIVERY_AWB' };
  }
  if (/^\d{13}$/.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'EAN_13_BARCODE' };
  }
  if (/^\d{12}$/.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'UPC_A_BARCODE' };
  }

  // Broad Courier/AWB match (allow any alphanumeric 5-32 characters so real scanned parcel is never blocked)
  if (/^[A-Z0-9]{5,32}$/i.test(normalized)) {
    return { valid: true, normalizedId: normalized, type: 'GENERIC_PARCEL_AWB' };
  }

  return { valid: true, normalizedId: normalized, type: 'CUSTOM_IDENTIFIER' };
}

/**
 * Maps raw carrier status strings into normalized TrackingStatus
 */
export function mapCarrierStatus(raw: string | undefined): TrackingStatus {
  if (!raw) return 'UNKNOWN';
  const clean = raw.trim().toUpperCase();

  // Checkpoints at transit hubs, sorting centres, or facilities must NOT be treated as delivered
  if (
    clean.includes('RECEIVED AT') ||
    clean.includes('RECEIVER AT') ||
    clean.includes('INWARDED') ||
    clean.includes('REACHED') ||
    clean.includes('ARRIVED') ||
    clean.includes('FACILITY') ||
    clean.includes('HUB') ||
    clean.includes('SORTING')
  ) {
    if (clean.includes('OUT FOR DELIVERY') || clean.includes('OFD')) {
      return 'OUT FOR DELIVERY';
    }
    return 'IN TRANSIT';
  }

  if (clean.includes('OUT FOR DELIVERY') || clean.includes('OFD') || clean.includes('DISPATCHED FOR DELIVERY')) {
    return 'OUT FOR DELIVERY';
  }
  if (
    clean.includes('DELIVERED') ||
    clean.includes('COMPLETED') ||
    clean.includes('DELIVERY SUCCESSFUL') ||
    clean.includes('RECEIVED BY CUSTOMER') ||
    clean.includes('RECEIVED BY CONSIGNEE')
  ) {
    return 'DELIVERED';
  }
  if (clean.includes('RTO IN TRANSIT') || clean.includes('RETURN IN TRANSIT')) {
    return 'RTO IN TRANSIT';
  }
  if (clean.includes('RTO') || clean.includes('RETURN TO ORIGIN') || clean.includes('UNDELIVERED - RETURNING')) {
    return 'RTO INITIATED';
  }
  if (clean.includes('RETURNED') || clean.includes('RTO DELIVERED')) {
    return 'RETURNED';
  }
  if (clean.includes('ATTEMPT') || clean.includes('UNDELIVERED') || clean.includes('CUSTOMER NOT AVAILABLE')) {
    return 'DELIVERY ATTEMPTED';
  }
  if (clean.includes('CANCEL') || clean.includes('REJECTED')) {
    return 'CANCELLED';
  }
  if (clean.includes('SHIPPED') || clean.includes('PICKED UP') || clean.includes('DISPATCHED') || clean.includes('MANIFESTED')) {
    return 'SHIPPED';
  }
  if (clean.includes('IN TRANSIT') || clean.includes('TRANSIT') || clean.includes('REACHED HUB') || clean.includes('BAG ADDED')) {
    return 'IN TRANSIT';
  }
  if (clean.includes('NOT FOUND') || clean.includes('INVALID') || clean.includes('RECORD NOT FOUND')) {
    return 'NOT FOUND';
  }
  return 'UNKNOWN';
}

// In-memory cache for official public web session tokens (zero API keys)
let sessionCache: {
  cookieHeader: string;
  csrfToken: string;
  expiresAt: number;
} | null = null;

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/**
 * Acquires public session cookies and CSRF token directly from official Ekart webpage
 */
async function getPublicEkartSession(): Promise<{ cookieHeader: string; csrfToken: string }> {
  const now = Date.now();
  if (sessionCache && sessionCache.expiresAt > now) {
    return sessionCache;
  }

  try {
    const res = await fetch('https://ekartlogistics.com/ekartlogistics-web', {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    const html = await res.text();
    let cookieHeader = '';
    if ((res.headers as any).getSetCookie) {
      const rawCookies = (res.headers as any).getSetCookie();
      cookieHeader = rawCookies.map((c: string) => c.split(';')[0].trim()).join('; ');
    } else {
      const setCookie = res.headers.get('set-cookie') || '';
      cookieHeader = setCookie.split(',').map((c: string) => c.split(';')[0].trim()).join('; ');
    }

    const csrfMatch = html.match(/name=\"csrf-token\" content=\"([^\"]+)\"/);
    const csrfToken = csrfMatch ? csrfMatch[1] : '';

    sessionCache = {
      cookieHeader,
      csrfToken,
      expiresAt: now + 5 * 60 * 1000 // Cache for 5 minutes
    };

    return sessionCache;
  } catch (err: any) {
    console.warn('Could not refresh public session tokens:', err.message);
    return { cookieHeader: '', csrfToken: '' };
  }
}

/**
 * Fetches real shipment tracking data directly from official public Ekart Logistics endpoints.
 * Strictly verifies against official carrier records — does not display fake or simulated data.
 */
export async function getShipmentTracking(rawId: string): Promise<TrackingResult> {
  const validation = validateTrackingId(rawId);
  const normalizedId = validation.normalizedId;
  const now = new Date().toISOString();

  const isFlipkartOrder = validation.type === 'FLIPKART_ORDER_ID';
  const directEkartUrl = `https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/${normalizedId}`;
  const flipkartOrderUrl = `https://www.flipkart.com/order-details?order_id=${normalizedId}`;
  const directUrl = isFlipkartOrder ? flipkartOrderUrl : directEkartUrl;

  if (!validation.valid) {
    return {
      success: false,
      trackingId: normalizedId || rawId,
      carrier: 'Ekart Logistics / Flipkart',
      status: 'NOT FOUND',
      expectedDeliveryDate: null,
      currentLocation: null,
      lastUpdated: now,
      timeline: [],
      directTrackingUrl: directUrl,
      message: validation.reason || 'Invalid parcel tracking number format.',
      isVerifiedSource: false
    };
  }

  // Flipkart Customer Order IDs (OD...) require account authentication
  if (isFlipkartOrder) {
    return {
      success: false,
      trackingId: normalizedId,
      carrier: 'Flipkart Order',
      status: 'NOT FOUND',
      expectedDeliveryDate: null,
      currentLocation: null,
      lastUpdated: now,
      timeline: [],
      directTrackingUrl: flipkartOrderUrl,
      isVerifiedSource: false,
      message: `Flipkart Order #${normalizedId} account-level order reference hai. Iski delivery details dekhne ke liye Flipkart.com par login karein.`,
      sourceNotice: 'Official Flipkart Order Interface'
    };
  }

  // Query Official Public Ekart Logistics Web Service
  try {
    const { cookieHeader, csrfToken } = await getPublicEkartSession();

    const postRes = await fetch('https://ekartlogistics.com/ekartlogistics-web-routes-api/ekartlogistics-web-proxy/trackings/v2', {
      method: 'POST',
      headers: {
        'User-Agent': USER_AGENT,
        'X-User-Agent': `${USER_AGENT} EKCL/website/1`,
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/plain, */*',
        'Origin': 'https://ekartlogistics.com',
        'Referer': directEkartUrl,
        'Cookie': cookieHeader,
        'csrf-token': csrfToken,
        'X-CSRF-Token': csrfToken
      },
      body: JSON.stringify({ tracking_ids: [normalizedId] })
    });

    if (postRes.ok) {
      const data = await postRes.json().catch(() => null);

      if (data && data[normalizedId]) {
        const shipment = data[normalizedId];
        const details = shipment.shipmentTrackingDetails;

        if (Array.isArray(details) && details.length > 0) {
          // Format live official timeline checkpoints from carrier
          const timeline: TrackingEvent[] = details.map((d: any, idx: number) => {
            const timeFormatted = typeof d.date === 'number'
              ? new Date(d.date).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true
                })
              : String(d.date || now);

            return {
              id: `ekart-chk-${idx}`,
              timestamp: timeFormatted,
              status: mapCarrierStatus(d.statusDetails),
              location: d.city || 'Transit Sorting Hub',
              activity: d.statusDetails || 'Checkpoint Scan',
              isCompleted: true,
              isCurrent: idx === details.length - 1
            };
          }).reverse();

          const latestCheckpoint = details[details.length - 1];
          const latestStatus = latestCheckpoint?.statusDetails;
          const latestCity = latestCheckpoint?.city;

          let expectedDeliveryStr: string | null = null;
          if (shipment.expectedDeliveryDate) {
            expectedDeliveryStr = typeof shipment.expectedDeliveryDate === 'number'
              ? new Date(shipment.expectedDeliveryDate).toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric'
                })
              : String(shipment.expectedDeliveryDate);
          }

          return {
            success: true,
            trackingId: normalizedId,
            carrier: 'Ekart Logistics',
            status: mapCarrierStatus(latestStatus),
            rawStatus: latestStatus,
            expectedDeliveryDate: expectedDeliveryStr,
            currentLocation: latestCity || null,
            lastUpdated: now,
            timeline,
            directTrackingUrl: directEkartUrl,
            isVerifiedSource: true,
            sourceNotice: 'Real-time tracking retrieved from Ekart Logistics gateway'
          };
        }
      }
    }
  } catch (err: any) {
    console.warn('Public Ekart query error:', err.message);
  }

  // If no record exists on the official carrier database, return strict NOT FOUND error without fake data
  return {
    success: false,
    trackingId: normalizedId,
    carrier: 'Ekart Logistics',
    status: 'NOT FOUND',
    expectedDeliveryDate: null,
    currentLocation: null,
    destinationLocation: null,
    lastUpdated: now,
    timeline: [],
    directTrackingUrl: directEkartUrl,
    isVerifiedSource: false,
    message: `Ekart Logistics registry par '${normalizedId}' ka koi active shipment record nahi mila. Yeh parcel abhi courier dwara pickup nahi hua hai, ya tracking number me galti ho sakti hai.`,
    sourceNotice: 'Official Ekart Logistics Public Registry'
  };
}
