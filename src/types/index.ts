/**
 * Types for Flipkart Order Tracking & Barcode Scanner
 */

export type TrackingStatus =
  | 'OUT FOR DELIVERY'
  | 'IN TRANSIT'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'RTO INITIATED'
  | 'RTO IN TRANSIT'
  | 'RETURNED'
  | 'CANCELLED'
  | 'DELIVERY ATTEMPTED'
  | 'PENDING'
  | 'NOT FOUND'
  | 'UNKNOWN';

export interface TrackingEvent {
  id?: string;
  timestamp: string;
  status: string;
  location: string;
  activity: string;
  isCompleted?: boolean;
  isCurrent?: boolean;
}

export interface TrackingResult {
  success: boolean;
  trackingId: string;
  carrier: string;
  status: TrackingStatus;
  rawStatus?: string;
  expectedDeliveryDate: string | null;
  currentLocation: string | null;
  originLocation?: string | null;
  destinationLocation?: string | null;
  lastUpdated: string;
  timeline: TrackingEvent[];
  merchantName?: string;
  directTrackingUrl: string;
  message?: string;
  error?: string;
  isVerifiedSource: boolean;
  sourceNotice?: string;
}

export interface ScanHistoryItem {
  id: string;
  trackingId: string;
  format: string; // 'CODE_128' | 'OCR_LABEL' | 'MANUAL' | 'GALLERY'
  timestamp: number;
  lastStatus?: TrackingStatus;
  lastUpdated?: string;
}

export interface AppSettings {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  autoTrackOnScan: boolean;
  preferredCamera: 'environment' | 'user';
  continuousScan: boolean;
  barcodeFormat: 'CODE128' | 'CODE39' | 'EAN13';
}

export type AppTab = 'scanner' | 'manual' | 'history' | 'barcode' | 'settings';

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface DecodedBarcode {
  rawValue: string;
  normalizedId: string;
  format: string;
  confidence: number;
  boundingBox?: BoundingBox | null;
  cornerPoints?: Point[] | null;
  timestamp: number;
  source: 'barcode' | 'ocr';
  extractedType?: string;
  rawPayload?: string;
  checksumValid?: boolean;
}

export interface ScanResult {
  text: string;
  format: string;
  source: 'barcode' | 'ocr';
  confidence?: number;
  boundingBox?: BoundingBox | null;
  cornerPoints?: Point[] | null;
  timestamp?: number;
  allCandidates?: DecodedBarcode[];
}
