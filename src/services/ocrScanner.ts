import { createWorker, Worker } from 'tesseract.js';

let ocrWorker: Worker | null = null;
let isInitializingWorker = false;

/**
 * Initializes and caches a singleton Tesseract worker
 */
export async function getOcrWorker(): Promise<Worker> {
  if (ocrWorker) return ocrWorker;

  if (isInitializingWorker) {
    // Wait for ongoing initialization
    while (isInitializingWorker) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (ocrWorker) return ocrWorker;
  }

  isInitializingWorker = true;
  try {
    const worker = await createWorker('eng');
    ocrWorker = worker;
    return worker;
  } finally {
    isInitializingWorker = false;
  }
}

/**
 * Preprocesses an image or canvas for high-contrast OCR
 * Binarizes thermal shipping labels and sharpens printed tracking IDs
 */
export function preprocessLabelCanvas(
  sourceImage: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement,
  cropRect?: { x: number; y: number; width: number; height: number }
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const width = cropRect ? cropRect.width : (sourceImage instanceof HTMLVideoElement ? sourceImage.videoWidth : sourceImage.width);
  const height = cropRect ? cropRect.height : (sourceImage instanceof HTMLVideoElement ? sourceImage.videoHeight : sourceImage.height);

  canvas.width = Math.max(width, 100);
  canvas.height = Math.max(height, 100);

  if (cropRect) {
    ctx.drawImage(
      sourceImage,
      cropRect.x, cropRect.y, cropRect.width, cropRect.height,
      0, 0, width, height
    );
  } else {
    ctx.drawImage(sourceImage, 0, 0, width, height);
  }

  // Pixel-level contrast stretching & binarization
  try {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    // Convert to grayscale & compute average luminance
    let totalLuminance = 0;
    for (let i = 0; i < data.length; i += 4) {
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
      totalLuminance += gray;
    }

    const threshold = (totalLuminance / (data.length / 4)) * 0.92;

    // Apply high-contrast thresholding
    for (let i = 0; i < data.length; i += 4) {
      const val = data[i] < threshold ? 0 : 255;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
    }

    ctx.putImageData(imgData, 0, 0);
  } catch (e) {
    console.debug('Canvas image processing fallback:', e);
  }

  return canvas;
}

export interface OcrCandidate {
  id: string;
  type: string;
  confidence: number;
  rawMatch: string;
}

/**
 * Extracts and filters shipping identifier candidates from OCR text
 */
export function extractTrackingIdFromText(rawText: string): OcrCandidate[] {
  if (!rawText) return [];

  const candidates: OcrCandidate[] = [];
  const text = rawText.toUpperCase();

  // Pattern 1: Direct Ekart AWB (FMPC... or FMPP... or FMxx...)
  const ekartMatches = text.match(/\b(FMP[CP][A-Z0-9]{8,14})\b/g) || [];
  for (const m of ekartMatches) {
    const clean = m.replace(/[^A-Z0-9]/g, '');
    if (clean.length >= 10 && clean.length <= 18) {
      candidates.push({
        id: clean,
        type: 'EKART_AWB',
        confidence: 0.95,
        rawMatch: m
      });
    }
  }

  // Pattern 2: Flipkart Order ID (OD followed by 16-18 digits)
  const orderMatches = text.match(/\b(OD\d{14,20})\b/g) || [];
  for (const m of orderMatches) {
    const clean = m.replace(/[^A-Z0-9]/g, '');
    candidates.push({
      id: clean,
      type: 'FLIPKART_ORDER_ID',
      confidence: 0.98,
      rawMatch: m
    });
  }

  // Pattern 3: Look for label keywords like "TRACKING", "AWB", "WAYBILL", "ORDER NO"
  const lines = text.split('\n');
  for (const line of lines) {
    const keywordMatch = line.match(/(?:TRACKING|AWB|WAYBILL|ORDER|ITEM|PKG)[\s#:]+([A-Z0-9]{8,24})/i);
    if (keywordMatch && keywordMatch[1]) {
      const val = keywordMatch[1].replace(/[^A-Z0-9]/g, '');
      // Avoid phone numbers (10 digits starting with 6, 7, 8, 9) and pincodes (6 digits)
      const isPhone = /^[6-9]\d{9}$/.test(val);
      const isPin = /^\d{6}$/.test(val);
      if (!isPhone && !isPin && val.length >= 8) {
        candidates.push({
          id: val,
          type: 'LABEL_KEYWORD_AWB',
          confidence: 0.88,
          rawMatch: line.trim()
        });
      }
    }
  }

  // Deduplicate candidates by ID
  const uniqueMap = new Map<string, OcrCandidate>();
  for (const c of candidates) {
    if (!uniqueMap.has(c.id) || uniqueMap.get(c.id)!.confidence < c.confidence) {
      uniqueMap.set(c.id, c);
    }
  }

  return Array.from(uniqueMap.values()).sort((a, b) => b.confidence - a.confidence);
}

/**
 * Perform OCR on an image source and return candidate tracking numbers
 */
export async function recognizeTrackingIdFromImage(
  imageSource: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement,
  onProgress?: (progress: number, status: string) => void
): Promise<{ text: string; candidates: OcrCandidate[] }> {
  const worker = await getOcrWorker();

  // Preprocess into high-contrast black/white canvas
  const processedCanvas = preprocessLabelCanvas(imageSource);

  if (onProgress) onProgress(0.2, 'Processing image...');

  const result = await worker.recognize(processedCanvas);

  if (onProgress) onProgress(0.9, 'Extracting identifiers...');

  const text = result.data.text || '';
  const candidates = extractTrackingIdFromText(text);

  if (onProgress) onProgress(1.0, 'Complete');

  return { text, candidates };
}
