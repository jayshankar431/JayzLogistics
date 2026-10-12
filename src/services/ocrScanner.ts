/**
 * High-Accuracy Tesseract.js OCR Engine for Shipping Slips & Parcel Labels
 * Features adaptive image preprocessing, resolution upscaling, anti-false-positive filtering,
 * and multi-candidate tracking-ID extraction.
 */

import { createWorker, Worker, PSM } from 'tesseract.js';
import {
  createOffscreenCanvas,
  adaptiveThreshold,
  grayscaleAndContrastStretch,
  upscaleBilinear
} from './imagePreprocessor.js';

let ocrWorker: Worker | null = null;
let isInitializingWorker = false;

/**
 * Initializes and caches a singleton Tesseract worker with optimal parameters
 */
export async function getOcrWorker(): Promise<Worker> {
  if (ocrWorker) return ocrWorker;

  if (isInitializingWorker) {
    while (isInitializingWorker) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (ocrWorker) return ocrWorker;
  }

  isInitializingWorker = true;
  try {
    const worker = await createWorker('eng');
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO
    });
    ocrWorker = worker;
    return worker;
  } catch (err) {
    console.error('Failed to initialize Tesseract OCR worker:', err);
    throw err;
  } finally {
    isInitializingWorker = false;
  }
}

/**
 * Terminate cached worker on demand (for low-memory devices or cleanup)
 */
export async function terminateOcrWorker(): Promise<void> {
  if (ocrWorker) {
    try {
      await ocrWorker.terminate();
    } catch (_) {}
    ocrWorker = null;
  }
}

/**
 * Preprocesses an image or cropped canvas for optimal OCR accuracy.
 * Performs resolution normalization (upscaling small text regions),
 * followed by adaptive local thresholding.
 */
export function preprocessLabelCanvas(
  sourceImage: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement,
  cropRect?: { x: number; y: number; width: number; height: number }
): HTMLCanvasElement {
  const srcW = cropRect
    ? cropRect.width
    : sourceImage instanceof HTMLVideoElement
    ? sourceImage.videoWidth
    : sourceImage.width;
  const srcH = cropRect
    ? cropRect.height
    : sourceImage instanceof HTMLVideoElement
    ? sourceImage.videoHeight
    : sourceImage.height;

  let baseCanvas = createOffscreenCanvas(srcW, srcH);
  const baseCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
  if (!baseCtx) return baseCanvas;

  if (cropRect) {
    baseCtx.drawImage(
      sourceImage,
      cropRect.x,
      cropRect.y,
      cropRect.width,
      cropRect.height,
      0,
      0,
      srcW,
      srcH
    );
  } else {
    baseCtx.drawImage(sourceImage, 0, 0, srcW, srcH);
  }

  // 1. Resolution Normalization: If width is small (< 700px), upscale bilinearly so text height >= 32px
  if (srcW < 700 && srcW > 0) {
    const scaleFactor = Math.min(2.5, 900 / srcW);
    baseCanvas = upscaleBilinear(baseCanvas, scaleFactor);
  }

  const w = baseCanvas.width;
  const h = baseCanvas.height;
  const ctx = baseCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return baseCanvas;

  // 2. Grayscale & Contrast Stretching
  grayscaleAndContrastStretch(ctx, w, h);

  // 3. Adaptive Thresholding with gentle window for crisp thermal text edges
  adaptiveThreshold(ctx, w, h, 21, 6);

  return baseCanvas;
}

export interface OcrCandidate {
  id: string;
  type: string;
  confidence: number;
  rawMatch: string;
  sourceLine?: string;
}

// Words commonly printed on parcel labels that are NOT tracking identifiers
const EXCLUDED_LABEL_STOP_WORDS = new Set([
  'DELIVERY',
  'CUSTOMER',
  'ADDRESS',
  'SELLER',
  'RETURN',
  'PREPAID',
  'SURFACE',
  'STANDARD',
  'FLIPKART',
  'LOGISTICS',
  'EKART',
  'PRIVATE',
  'LIMITED',
  'INVOICE',
  'PACKAGE',
  'SHIPMENT',
  'CONSIGNMENT',
  'WEIGHT',
  'DIMENSION',
  'COLLECT',
  'DISPATCH',
  'PINCODE',
  'MOBILE',
  'CONTACT',
  'INDIA',
  'HUB',
  'FACILITY'
]);

/**
 * Smart identifier extraction with anti-false-positive filtering
 * Eliminates phone numbers, pincodes, dates, prices, and invoice totals.
 */
export function extractTrackingIdFromText(
  rawText: string,
  baseConfidence = 0.85
): OcrCandidate[] {
  if (!rawText || !rawText.trim()) return [];

  const candidates: OcrCandidate[] = [];
  const text = rawText.toUpperCase();
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  // Helper to test if a token is a phone number, pincode, or date
  const isFalsePositive = (str: string): boolean => {
    // 10-digit phone number (starts with 6, 7, 8, or 9 in India)
    if (/^[6-9]\d{9}$/.test(str)) return true;
    if (/^(?:\+?91)?[6-9]\d{9}$/.test(str)) return true;
    // 6-digit Indian Postal PIN code
    if (/^\d{6}$/.test(str)) return true;
    // Date formats (DD/MM/YYYY, DD-MM-YYYY)
    if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(str)) return true;
    // Monetary amount
    if (/^(?:RS|INR|₹)?\s*\d+(?:\.\d{2})?$/.test(str)) return true;
    // GSTIN format (15 characters)
    if (/^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(str)) return true;
    // Common word
    if (EXCLUDED_LABEL_STOP_WORDS.has(str)) return true;
    return false;
  };

  // Pattern 1: Ekart Courier AWB (Highest Specificity)
  // FMPC1234567890, FMPP1234567890, NAHC1234567890, FMDL1234567890, MPLK12345
  const ekartMatches = text.match(/\b(FMP[CP][A-Z0-9]{8,14}|NAHC[A-Z0-9]{8,14}|FM[A-Z]{2}[A-Z0-9]{6,14}|MPLK\d{6,14}|EKART[A-Z0-9]{6,16})\b/g) || [];
  for (const m of ekartMatches) {
    const clean = m.replace(/[^A-Z0-9]/g, '');
    if (!isFalsePositive(clean) && clean.length >= 10 && clean.length <= 20) {
      candidates.push({
        id: clean,
        type: 'EKART_AWB',
        confidence: Math.max(0.92, baseConfidence),
        rawMatch: m
      });
    }
  }

  // Pattern 2: Flipkart Customer Order ID
  // OD123456789012345678 (18-20 alphanumeric starting with OD)
  const orderMatches = text.match(/\b(OD\d{14,20})\b/g) || [];
  for (const m of orderMatches) {
    const clean = m.replace(/[^A-Z0-9]/g, '');
    if (!isFalsePositive(clean)) {
      candidates.push({
        id: clean,
        type: 'FLIPKART_ORDER_ID',
        confidence: Math.max(0.95, baseConfidence),
        rawMatch: m
      });
    }
  }

  // Pattern 3: National Post / Speed Post (e.g. EM123456789IN)
  const speedPostMatches = text.match(/\b([A-Z]{2}\d{9}IN)\b/g) || [];
  for (const m of speedPostMatches) {
    const clean = m.replace(/[^A-Z0-9]/g, '');
    candidates.push({
      id: clean,
      type: 'SPEED_POST_AWB',
      confidence: Math.max(0.92, baseConfidence),
      rawMatch: m
    });
  }

  // Pattern 4: Keyword-associated Tracking Identifiers
  // Looks for lines containing "TRACKING", "AWB", "WAYBILL", "ORDER NO", "PKG ID"
  for (const line of lines) {
    const kwMatch = line.match(/(?:TRACKING|AWB|WAYBILL|ORDER|ITEM|PKG|CONSIGNMENT|AIRWAY)[\s#:]+([A-Z0-9]{8,24})/i);
    if (kwMatch && kwMatch[1]) {
      const val = kwMatch[1].replace(/[^A-Z0-9]/g, '');
      if (!isFalsePositive(val) && val.length >= 8 && val.length <= 24) {
        candidates.push({
          id: val,
          type: 'LABEL_KEYWORD_AWB',
          confidence: Math.max(0.88, baseConfidence * 0.95),
          rawMatch: val,
          sourceLine: line
        });
      }
    }
  }

  // Deduplicate and retain highest confidence per ID
  const map = new Map<string, OcrCandidate>();
  for (const c of candidates) {
    const existing = map.get(c.id);
    if (!existing || existing.confidence < c.confidence) {
      map.set(c.id, c);
    }
  }

  // Sort candidates by confidence (highest first)
  return Array.from(map.values()).sort((a, b) => {
    // Verified Ekart AWB or Order ID prioritizes over generic keyword match
    const aPriority = a.type === 'EKART_AWB' || a.type === 'FLIPKART_ORDER_ID' ? 1 : 0;
    const bPriority = b.type === 'EKART_AWB' || b.type === 'FLIPKART_ORDER_ID' ? 1 : 0;
    if (aPriority !== bPriority) return bPriority - aPriority;
    return b.confidence - a.confidence;
  });
}

/**
 * Performs end-to-end OCR recognition on an image source with progress callbacks
 */
export async function recognizeTrackingIdFromImage(
  imageSource: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement,
  onProgress?: (progress: number, status: string) => void
): Promise<{ text: string; candidates: OcrCandidate[]; rawConfidence: number }> {
  const worker = await getOcrWorker();

  if (onProgress) onProgress(0.15, 'Enhancing image contrast & resolution...');
  const processedCanvas = preprocessLabelCanvas(imageSource);

  if (onProgress) onProgress(0.35, 'Analyzing shipping label typography...');
  const result = await worker.recognize(processedCanvas);

  if (onProgress) onProgress(0.85, 'Extracting courier tracking identifiers...');

  const text = result.data.text || '';
  const rawConfidence = (result.data.confidence || 0) / 100;

  const candidates = extractTrackingIdFromText(text, Math.max(0.7, rawConfidence));

  if (onProgress) onProgress(1.0, 'Identification complete');

  return { text, candidates, rawConfidence };
}
