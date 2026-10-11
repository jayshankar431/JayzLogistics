/**
 * Utility to format and resolve Indian carrier/hub codes (e.g. LUHLUH, BLR, DEL, BOM)
 * into clean, natural human-readable city names like 'Ludhiana', 'Bengaluru', 'Delhi'.
 */

// Well-known Indian city airport & logistics hub codes
const KNOWN_HUB_CODES: Record<string, string> = {
  // Major Punjab & North Hubs
  LUH: 'Ludhiana',
  LUHLUH: 'Ludhiana',
  LDH: 'Ludhiana',
  AMR: 'Amritsar',
  ATQ: 'Amritsar',
  JAL: 'Jalandhar',
  IXC: 'Chandigarh',
  CHD: 'Chandigarh',
  MOH: 'Mohali',
  PAT: 'Patiala',
  BTI: 'Bathinda',

  // Major Metros & Capital Hubs
  DEL: 'Delhi',
  NDLS: 'New Delhi',
  BOM: 'Mumbai',
  BLR: 'Bengaluru',
  MAA: 'Chennai',
  CCU: 'Kolkata',
  HYD: 'Hyderabad',
  PNQ: 'Pune',
  AMD: 'Ahmedabad',

  // Northern & Central Hubs
  JAI: 'Jaipur',
  LKO: 'Lucknow',
  KNP: 'Kanpur',
  AGR: 'Agra',
  VNS: 'Varanasi',
  ALL: 'Prayagraj',
  PRYJ: 'Prayagraj',
  MRT: 'Meerut',
  GZB: 'Ghaziabad',
  NOI: 'Noida',
  GGN: 'Gurugram',
  FBD: 'Faridabad',
  BHO: 'Bhopal',
  IDR: 'Indore',
  GWL: 'Gwalior',
  JBP: 'Jabalpur',
  PATNA: 'Patna',
  RNC: 'Ranchi',
  BBI: 'Bhubaneswar',
  CTK: 'Cuttack',

  // Western & Southern Hubs
  SUR: 'Surat',
  BDQ: 'Vadodara',
  RAJ: 'Rajkot',
  NAG: 'Nagpur',
  NSK: 'Nashik',
  AUR: 'Chhatrapati Sambhajinagar',
  COK: 'Kochi',
  TRV: 'Thiruvananthapuram',
  CCJ: 'Kozhikode',
  CJB: 'Coimbatore',
  IXM: 'Madurai',
  TRZ: 'Tiruchirappalli',
  VGA: 'Vijayawada',
  VTZ: 'Visakhapatnam',
  TIR: 'Tirupati',
  GOI: 'Goa',
  GAU: 'Guwahati',

  // Chamba & Himachal/Uttarakhand Hubs
  CHAMBA: 'Chamba',
  CHAMBAHUB: 'Chamba Hub',
  CHAMBA_HUB: 'Chamba Hub',
  CBA: 'Chamba'
};

/**
 * Normalizes raw location strings or hub codes into clean human-readable city names
 */
export function formatLocationName(rawLocation: string | null | undefined): string | null {
  if (!rawLocation) return null;

  let trimmed = rawLocation.trim();
  if (!trimmed) return null;

  // Remove common courier noise prefixes/suffixes
  trimmed = trimmed
    .replace(/\b(hub|sorting center|sorting centre|sort center|sort centre|facility|warehouse|dc|mother hub|mh|delivery center|fsc|lsc|in transit|arrival|dispatch)\b/gi, '')
    .replace(/[-_/,]+/g, ' ')
    .trim();

  if (!trimmed) return null;

  // Check exact code match in hub code map
  const upperCode = trimmed.toUpperCase().replace(/\s+/g, '');
  if (KNOWN_HUB_CODES[upperCode]) {
    return KNOWN_HUB_CODES[upperCode];
  }

  // Check repeated 3-letter codes like LUHLUH -> LUH -> Ludhiana
  if (upperCode.length === 6 && upperCode.slice(0, 3) === upperCode.slice(3, 6)) {
    const half = upperCode.slice(0, 3);
    if (KNOWN_HUB_CODES[half]) {
      return KNOWN_HUB_CODES[half];
    }
  }

  // Check if any word is a known hub code
  const words = trimmed.split(/\s+/);
  for (const w of words) {
    const upW = w.toUpperCase();
    if (KNOWN_HUB_CODES[upW]) {
      return KNOWN_HUB_CODES[upW];
    }
    if (upW.length === 6 && upW.slice(0, 3) === upW.slice(3, 6) && KNOWN_HUB_CODES[upW.slice(0, 3)]) {
      return KNOWN_HUB_CODES[upW.slice(0, 3)];
    }
  }

  // If the location is already a normal word like "Ludhiana" or "Mumbai Hub",
  // capitalize nicely (Title Case)
  return trimmed
    .split(/\s+/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Normalizes hub names like CHAMBA_HUB, chambahub, DEL_HUB into clean names like 'Chamba Hub', 'Delhi Hub'
 */
export function formatHubLocation(raw: string | null | undefined): string {
  if (!raw) return 'Sorting Hub';
  let trimmed = raw.trim().replace(/[_\-/]+/g, ' ');

  // Match against known hub codes
  const upper = trimmed.toUpperCase().replace(/\s+/g, '');
  if (KNOWN_HUB_CODES[upper]) {
    const val = KNOWN_HUB_CODES[upper];
    return val.toLowerCase().endsWith('hub') ? val : `${val} Hub`;
  }

  // Handle chambahub or CHAMBA_HUB
  if (/^chamba/i.test(trimmed)) {
    return 'Chamba Hub';
  }

  // Separate concatenated hub e.g. "delhihub" -> "Delhi Hub"
  trimmed = trimmed.replace(/([a-zA-Z]+)hub$/i, '$1 Hub');

  if (/hub$/i.test(trimmed)) {
    const prefix = trimmed.replace(/\s*hub$/i, '').trim();
    const cleanPrefix = formatLocationName(prefix) || prefix;
    return `${cleanPrefix} Hub`;
  }

  const clean = formatLocationName(trimmed);
  return clean ? `${clean} Hub` : trimmed;
}

/**
 * Formats status headline with clear human location and real-time checkpoint milestone:
 * e.g. "Received at Chamba Hub" or "Out for Delivery in Chamba" instead of a misleading generic status
 */
export function formatStatusWithLocation(
  status: string,
  currentLocation: string | null | undefined,
  destinationLocation?: string | null | undefined,
  timeline?: Array<{ location?: string; activity?: string }>,
  rawStatus?: string
): string {
  // 1. Check if the latest checkpoint activity or rawStatus provides a specific milestone
  const latestActivity = rawStatus || (Array.isArray(timeline) && timeline.length > 0 ? timeline[0]?.activity : null);

  if (latestActivity) {
    const cleanAct = latestActivity.trim().replace(/_+/g, ' ');

    // Match "Received at <Hub>" / "Receiver at <Hub>" / "Arrived at <Hub>" / "Inwarded at <Hub>" / "Reached <Hub>"
    const receivedMatch = cleanAct.match(/^(?:shipment\s+)?(?:item\s+)?(received\s+at|receiver\s+at|inwarded\s+at|arrived\s+at|reached)\s+(.+)$/i);
    if (receivedMatch) {
      const verb = 'Received at';
      const hubTarget = receivedMatch[2].trim();
      const cleanHub = formatHubLocation(hubTarget);
      return `${verb} ${cleanHub}`;
    }

    // Match "Out for Delivery"
    if (/out\s+for\s+delivery/i.test(cleanAct)) {
      const targetLoc = formatLocationName(currentLocation || destinationLocation);
      return targetLoc ? `Out for Delivery in ${targetLoc}` : 'Out for Delivery';
    }

    // Match "Dispatched to <Location>" or "Forwarded to <Location>"
    const dispatchedMatch = cleanAct.match(/^(?:shipment\s+)?(dispatched\s+to|forwarded\s+to|in\s+transit\s+to)\s+(.+)$/i);
    if (dispatchedMatch) {
      const verb = 'Dispatched to';
      const target = dispatchedMatch[2].trim();
      const cleanTarget = formatLocationName(target) || target;
      return `${verb} ${cleanTarget}`;
    }

    // Match genuine "Delivered"
    if (/^delivered\b/i.test(cleanAct) || /delivered\s+to\s+customer/i.test(cleanAct)) {
      const targetLoc = formatLocationName(destinationLocation || currentLocation);
      return targetLoc ? `Delivered at ${targetLoc}` : 'Delivered';
    }
  }

  // 2. Standard status mapping with resolved clean city
  const normalizedStatus = (status || '').toUpperCase().trim();
  let rawLoc = destinationLocation || currentLocation;

  // Search timeline events or activity descriptions if location is missing or generic
  if (!rawLoc || rawLoc.toLowerCase().includes('transit') || rawLoc.toLowerCase().includes('hub')) {
    if (Array.isArray(timeline) && timeline.length > 0) {
      for (const event of timeline) {
        if (event.location && !event.location.toLowerCase().includes('transit sorting hub')) {
          const parsed = formatLocationName(event.location);
          if (parsed) {
            rawLoc = event.location;
            break;
          }
        }
        if (event.activity) {
          const parsedActivity = formatLocationName(event.activity);
          if (parsedActivity) {
            rawLoc = event.activity;
            break;
          }
        }
      }
    }
  }

  const cleanCity = formatLocationName(rawLoc);

  if (!cleanCity) {
    return status;
  }

  if (normalizedStatus === 'SHIPPED') {
    return `Shipped to ${cleanCity}`;
  }

  if (normalizedStatus === 'IN TRANSIT') {
    return `In Transit to ${cleanCity}`;
  }

  if (normalizedStatus === 'OUT FOR DELIVERY') {
    return `Out for Delivery in ${cleanCity}`;
  }

  if (normalizedStatus === 'DELIVERED') {
    return `Delivered at ${cleanCity}`;
  }

  if (normalizedStatus === 'DELIVERY ATTEMPTED') {
    return `Delivery Attempted in ${cleanCity}`;
  }

  if (normalizedStatus === 'RTO IN TRANSIT' || normalizedStatus === 'RTO INITIATED') {
    return `Returning to ${cleanCity}`;
  }

  return `${status} to ${cleanCity}`;
}
