/**
 * Advanced Multi-Stage Barcode & QR Code Scanning Engine
 * High accuracy detection across QR, Code 128, Code 39, Code 93, EAN-13, EAN-8,
 * UPC-A, UPC-E, ITF, Codabar, Data Matrix, PDF417, and Aztec formats.
 */

import {
  MultiFormatReader,
  BarcodeFormat,
  DecodeHintType,
  RGBLuminanceSource,
  InvertedLuminanceSource,
  BinaryBitmap,
  HybridBinarizer,
  GlobalHistogramBinarizer,
  Result,
  ResultPoint
} from '@zxing/library';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { DecodedBarcode, ScanResult, BoundingBox, Point } from '../types/index.js';
export type { DecodedBarcode, ScanResult, BoundingBox, Point };
import {
  normalizeBarcodeFormatName,
  calculateBarcodeConfidence
} from './barcodeValidator.js';
import {
  createOffscreenCanvas,
  adaptiveThreshold,
  sharpenKernel,
  rotateCanvas,
  cropRegion
} from './imagePreprocessor.js';
import { validateTrackingId } from '../server/trackingService.js';

// All supported barcode and 2D matrix formats configured explicitly
export const SUPPORTED_BARCODE_FORMATS: BarcodeFormat[] = [
  BarcodeFormat.QR_CODE,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.CODE_93,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.ITF,
  BarcodeFormat.CODABAR,
  BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.PDF_417,
  BarcodeFormat.AZTEC
];

/**
 * Creates explicit ZXing decoder hints with all universal barcode and QR formats enabled
 */
export function createUniversalZXingHints(): Map<DecodeHintType, any> {
  const hints = new Map<DecodeHintType, any>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_BARCODE_FORMATS);
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.CHARACTER_SET, 'UTF-8');
  hints.set(DecodeHintType.ASSUME_CODE_39_CHECK_DIGIT, false);
  hints.set(DecodeHintType.ENABLE_CODE_39_EXTENDED_MODE, true);
  return hints;
}

/**
 * Converts ZXing ResultPoints into normalized BoundingBox and Point array
 */
function extractBoundingBoxFromResultPoints(
  points: ResultPoint[] | undefined,
  canvasWidth: number,
  canvasHeight: number
): { boundingBox: BoundingBox | null; cornerPoints: Point[] | null } {
  if (!points || points.length === 0) {
    return { boundingBox: null, cornerPoints: null };
  }

  let minX = canvasWidth;
  let minY = canvasHeight;
  let maxX = 0;
  let maxY = 0;

  const cornerPoints: Point[] = points.map((pt) => {
    const x = Math.max(0, Math.min(canvasWidth, pt.getX()));
    const y = Math.max(0, Math.min(canvasHeight, pt.getY()));
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    return { x: Math.round(x), y: Math.round(y) };
  });

  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);

  return {
    boundingBox: {
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.round(width),
      height: Math.round(height)
    },
    cornerPoints
  };
}

/**
 * Transforms a decoded result into a standardized DecodedBarcode structure
 */
function buildDecodedBarcode(
  rawText: string,
  rawFormat: string | number,
  points?: ResultPoint[],
  canvasWidth = 1000,
  canvasHeight = 1000
): DecodedBarcode {
  const trimmed = rawText.trim();
  const format = normalizeBarcodeFormatName(rawFormat);
  const confidenceData = calculateBarcodeConfidence(format, trimmed);
  const validation = validateTrackingId(trimmed);

  const { boundingBox, cornerPoints } = extractBoundingBoxFromResultPoints(
    points,
    canvasWidth,
    canvasHeight
  );

  return {
    rawValue: trimmed,
    normalizedId: validation.normalizedId || trimmed.toUpperCase(),
    format,
    confidence: confidenceData.confidence,
    checksumValid: confidenceData.checksumValid,
    boundingBox,
    cornerPoints,
    timestamp: Date.now(),
    source: 'barcode',
    extractedType: validation.type,
    rawPayload: trimmed
  };
}

/**
 * Attempts low-level ZXing decoding on an RGBA canvas using multiple binarization strategies
 */
function decodeFromCanvasWithZXing(
  canvas: HTMLCanvasElement,
  reader: MultiFormatReader
): { result: Result | null; pass: string } {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { result: null, pass: 'none' };

  const width = canvas.width;
  const height = canvas.height;
  if (width <= 0 || height <= 0) return { result: null, pass: 'none' };

  const imgData = ctx.getImageData(0, 0, width, height);
  const luminanceSource = new RGBLuminanceSource(imgData.data, width, height);

  // Strategy 1: HybridBinarizer (best for high-frequency QR and clean 1D barcodes)
  try {
    const bitmap = new BinaryBitmap(new HybridBinarizer(luminanceSource));
    const res = reader.decode(bitmap);
    if (res && res.getText()) {
      return { result: res, pass: 'hybrid' };
    }
  } catch (_) {
    // Continue to next strategy
  }

  // Strategy 2: GlobalHistogramBinarizer (recovers codes with uneven glare, shadows, or plastic flyer reflections)
  try {
    const bitmap = new BinaryBitmap(new GlobalHistogramBinarizer(luminanceSource));
    const res = reader.decode(bitmap);
    if (res && res.getText()) {
      return { result: res, pass: 'global-histogram' };
    }
  } catch (_) {
    // Continue to next strategy
  }

  // Strategy 3: InvertedLuminanceSource (decodes inverted white-on-black barcodes and dark mode QR codes)
  try {
    const invertedSource = new InvertedLuminanceSource(luminanceSource);
    const bitmap = new BinaryBitmap(new HybridBinarizer(invertedSource));
    const res = reader.decode(bitmap);
    if (res && res.getText()) {
      return { result: res, pass: 'inverted' };
    }
  } catch (_) {
    // Continue to next strategy
  }

  return { result: null, pass: 'failed' };
}

/**
 * Universal Multi-Stage Barcode Decoder for static images or canvas elements.
 * Runs hardware-accelerated Native BarcodeDetector, followed by multi-pass ZXing
 * (Hybrid, GlobalHistogram, Inverted, Rotated 90°/270°, and Adaptive Thresholding).
 */
export async function decodeBarcodeFromImage(
  imageSource: HTMLImageElement | HTMLCanvasElement
): Promise<ScanResult | null> {
  const candidates: DecodedBarcode[] = [];
  const candidateKeys = new Set<string>();

  const addCandidate = (c: DecodedBarcode) => {
    const key = `${c.format}:${c.rawValue}`;
    if (!candidateKeys.has(key)) {
      candidateKeys.add(key);
      candidates.push(c);
    }
  };

  // 1. Pass 1: Hardware-Accelerated Native BarcodeDetector (Chromium / Android)
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      let supportedFormats = [
        'qr_code',
        'code_128',
        'code_39',
        'code_93',
        'ean_13',
        'ean_8',
        'itf',
        'codabar',
        'data_matrix',
        'pdf417',
        'upc_a',
        'upc_e',
        'aztec'
      ];
      if (typeof (window as any).BarcodeDetector.getSupportedFormats === 'function') {
        const available = await (window as any).BarcodeDetector.getSupportedFormats();
        if (Array.isArray(available) && available.length > 0) {
          supportedFormats = available;
        }
      }

      const detector = new (window as any).BarcodeDetector({ formats: supportedFormats });
      const barcodes = await detector.detect(imageSource);

      if (barcodes && barcodes.length > 0) {
        for (const code of barcodes) {
          const raw = code.rawValue ? code.rawValue.trim() : '';
          if (!raw) continue;

          let cornerPoints: Point[] | null = null;
          let boundingBox: BoundingBox | null = null;

          if (code.cornerPoints && Array.isArray(code.cornerPoints)) {
            cornerPoints = code.cornerPoints.map((pt: any) => ({
              x: Math.round(pt.x),
              y: Math.round(pt.y)
            }));
          }
          if (code.boundingBox) {
            boundingBox = {
              x: Math.round(code.boundingBox.x || 0),
              y: Math.round(code.boundingBox.y || 0),
              width: Math.round(code.boundingBox.width || 0),
              height: Math.round(code.boundingBox.height || 0)
            };
          }

          const format = normalizeBarcodeFormatName(code.format || 'code_128');
          const confidenceData = calculateBarcodeConfidence(format, raw);
          const validation = validateTrackingId(raw);

          addCandidate({
            rawValue: raw,
            normalizedId: validation.normalizedId || raw.toUpperCase(),
            format,
            confidence: confidenceData.confidence,
            checksumValid: confidenceData.checksumValid,
            boundingBox,
            cornerPoints,
            timestamp: Date.now(),
            source: 'barcode',
            extractedType: validation.type,
            rawPayload: raw
          });
        }
      }
    } catch (e) {
      console.debug('Native BarcodeDetector pass failed, progressing to multi-pass ZXing:', e);
    }
  }

  // Prepare standard working canvas for ZXing passes
  const srcW = imageSource instanceof HTMLImageElement ? imageSource.naturalWidth || imageSource.width : imageSource.width;
  const srcH = imageSource instanceof HTMLImageElement ? imageSource.naturalHeight || imageSource.height : imageSource.height;

  const baseCanvas = createOffscreenCanvas(srcW, srcH);
  const baseCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
  if (baseCtx) {
    baseCtx.drawImage(imageSource, 0, 0, srcW, srcH);
  }

  const reader = new MultiFormatReader();
  reader.setHints(createUniversalZXingHints());

  // Pass 2, 3, 4: Multi-strategy ZXing on base canvas (Hybrid, GlobalHistogram, Inverted)
  const baseDecoded = decodeFromCanvasWithZXing(baseCanvas, reader);
  if (baseDecoded.result) {
    addCandidate(
      buildDecodedBarcode(
        baseDecoded.result.getText(),
        baseDecoded.result.getBarcodeFormat(),
        baseDecoded.result.getResultPoints(),
        srcW,
        srcH
      )
    );
  }

  // Pass 5: 90° and 270° Rotation Passes (recovers vertical barcodes on package sides)
  if (candidates.length === 0) {
    const rot90 = rotateCanvas(baseCanvas, 90);
    const rot90Decoded = decodeFromCanvasWithZXing(rot90, reader);
    if (rot90Decoded.result) {
      addCandidate(
        buildDecodedBarcode(
          rot90Decoded.result.getText(),
          rot90Decoded.result.getBarcodeFormat(),
          undefined,
          rot90.width,
          rot90.height
        )
      );
    } else {
      const rot270 = rotateCanvas(baseCanvas, 270);
      const rot270Decoded = decodeFromCanvasWithZXing(rot270, reader);
      if (rot270Decoded.result) {
        addCandidate(
          buildDecodedBarcode(
            rot270Decoded.result.getText(),
            rot270Decoded.result.getBarcodeFormat(),
            undefined,
            rot270.width,
            rot270.height
          )
        );
      }
    }
  }

  // Pass 6: Adaptive Thresholding & Sharpening (for faded thermal paper & low contrast labels)
  if (candidates.length === 0 && baseCtx) {
    const filterCanvas = createOffscreenCanvas(srcW, srcH);
    const filterCtx = filterCanvas.getContext('2d', { willReadFrequently: true });
    if (filterCtx) {
      filterCtx.drawImage(baseCanvas, 0, 0);
      // Apply integral-image adaptive thresholding
      adaptiveThreshold(filterCtx, srcW, srcH, 25, 6);

      const filterDecoded = decodeFromCanvasWithZXing(filterCanvas, reader);
      if (filterDecoded.result) {
        addCandidate(
          buildDecodedBarcode(
            filterDecoded.result.getText(),
            filterDecoded.result.getBarcodeFormat(),
            filterDecoded.result.getResultPoints(),
            srcW,
            srcH
          )
        );
      } else {
        // Try sharpening kernel
        filterCtx.drawImage(baseCanvas, 0, 0);
        sharpenKernel(filterCtx, srcW, srcH);
        const sharpDecoded = decodeFromCanvasWithZXing(filterCanvas, reader);
        if (sharpDecoded.result) {
          addCandidate(
            buildDecodedBarcode(
              sharpDecoded.result.getText(),
              sharpDecoded.result.getBarcodeFormat(),
              sharpDecoded.result.getResultPoints(),
              srcW,
              srcH
            )
          );
        }
      }
    }
  }

  // Pass 7: Multi-Region of Interest (Upper, Middle, Lower crops for dense parcel labels)
  if (candidates.length === 0 && srcH > 400) {
    const regions = [
      { y: 0, h: Math.round(srcH * 0.5) }, // Top half
      { y: Math.round(srcH * 0.25), h: Math.round(srcH * 0.5) }, // Middle
      { y: Math.round(srcH * 0.5), h: Math.round(srcH * 0.5) } // Bottom half
    ];

    for (const region of regions) {
      const cropped = cropRegion(baseCanvas, 0, region.y, srcW, region.h);
      const cropDecoded = decodeFromCanvasWithZXing(cropped, reader);
      if (cropDecoded.result) {
        addCandidate(
          buildDecodedBarcode(
            cropDecoded.result.getText(),
            cropDecoded.result.getBarcodeFormat(),
            undefined,
            srcW,
            region.h
          )
        );
        break;
      }
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  // Rank candidates: prioritize verified courier AWBs (FMPC, FMPP, OD) and codes with valid checksums
  candidates.sort((a, b) => {
    const aIsCourier = /^(FMP|OD|FM|NAHC|MPLK)/i.test(a.normalizedId);
    const bIsCourier = /^(FMP|OD|FM|NAHC|MPLK)/i.test(b.normalizedId);
    if (aIsCourier && !bIsCourier) return -1;
    if (!aIsCourier && bIsCourier) return 1;

    // Checksum verified has higher precedence
    if (a.checksumValid && !b.checksumValid) return -1;
    if (!a.checksumValid && b.checksumValid) return 1;

    // Higher confidence wins
    return b.confidence - a.confidence;
  });

  const primary = candidates[0];

  return {
    text: primary.normalizedId || primary.rawValue,
    format: primary.format,
    source: 'barcode',
    confidence: primary.confidence,
    boundingBox: primary.boundingBox,
    cornerPoints: primary.cornerPoints,
    timestamp: primary.timestamp,
    allCandidates: candidates
  };
}

/**
 * Production-Grade Mobile Camera Controller
 * Features multi-tier constraint fallbacks, hardware/software zoom, safe track lifecycle,
 * tap-to-focus, black-screen recovery, and multi-pass decoding cadence.
 */
export class LiveCameraController {
  private videoElement: HTMLVideoElement | null = null;
  private mediaStream: MediaStream | null = null;
  private reader: MultiFormatReader | null = null;
  private isScanning = false;
  private torchEnabled = false;
  private currentRequestId = 0;
  private animationFrameId: number | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private nativeDetector: any = null;
  private blackScreenTimer: any = null;
  private currentZoom = 1.0;

  constructor() {
    this.reader = new MultiFormatReader();
    this.reader.setHints(createUniversalZXingHints());

    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        this.nativeDetector = new (window as any).BarcodeDetector({
          formats: [
            'qr_code',
            'code_128',
            'code_39',
            'code_93',
            'ean_13',
            'ean_8',
            'itf',
            'codabar',
            'data_matrix',
            'pdf417',
            'upc_a',
            'upc_e',
            'aztec'
          ]
        });
      } catch (_) {
        try {
          this.nativeDetector = new (window as any).BarcodeDetector();
        } catch (_) {
          this.nativeDetector = null;
        }
      }
    }
  }

  /**
   * Checks whether the video element is actively rendering visible frames (not stuck on black screen)
   */
  isVideoRendering(): boolean {
    if (!this.videoElement) return false;
    return (
      !this.videoElement.paused &&
      this.videoElement.readyState >= 2 &&
      this.videoElement.videoWidth > 0 &&
      this.videoElement.videoHeight > 0
    );
  }

  async startCamera(
    videoElement: HTMLVideoElement,
    facingMode: 'environment' | 'user' = 'environment',
    onScan: (result: ScanResult) => void,
    onError?: (error: Error) => void,
    onReadyToRender?: () => void
  ): Promise<boolean> {
    this.stop(false);
    const requestId = ++this.currentRequestId;
    this.videoElement = videoElement;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      const unsupportedErr = new Error(
        'Camera access is not supported by this browser or connection is not secure (HTTPS required).'
      );
      unsupportedErr.name = 'NotSupportedError';
      if (onError) onError(unsupportedErr);
      return false;
    }

    videoElement.playsInline = true;
    videoElement.autoplay = true;
    videoElement.muted = true;
    videoElement.defaultMuted = true;
    videoElement.setAttribute('playsinline', 'true');
    videoElement.setAttribute('webkit-playsinline', 'true');
    videoElement.setAttribute('autoplay', 'true');
    videoElement.setAttribute('muted', 'true');

    // Multi-tier constraint fallbacks prioritizing rear camera
    const constraintTiers: MediaStreamConstraints[] = [
      // Tier 1: Ideal rear-camera with 1080p / 720p HD dimensions
      {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 }
        },
        audio: false
      },
      // Tier 2: Standard VGA (extremely stable on budget Android hardware)
      {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      },
      // Tier 3: Ideal facingMode without strict resolution
      {
        video: {
          facingMode: { ideal: facingMode }
        },
        audio: false
      },
      // Tier 4: Direct facingMode string
      {
        video: {
          facingMode: facingMode
        },
        audio: false
      },
      // Tier 5: Universal fallback
      {
        video: true,
        audio: false
      }
    ];

    let stream: MediaStream | null = null;
    let lastError: Error | null = null;

    for (const constraints of constraintTiers) {
      if (this.currentRequestId !== requestId) return false;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (stream) break;
      } catch (err: any) {
        lastError = err;
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          break;
        }
      }
    }

    if (!stream) {
      if (this.currentRequestId === requestId && onError && lastError) {
        onError(lastError);
      }
      return false;
    }

    if (this.currentRequestId !== requestId) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (_) {}
      });
      return false;
    }

    this.mediaStream = stream;

    // Listen to onunmute to revive stalled frames on Android
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onunmute = () => {
        if (this.currentRequestId === requestId && this.videoElement) {
          this.videoElement.play().catch(() => {});
        }
      };
    }

    try {
      videoElement.srcObject = stream;
    } catch (_) {
      (videoElement as any).src = window.URL.createObjectURL(stream as any);
    }

    const forcePlayback = async () => {
      try {
        await videoElement.play();
      } catch (err: any) {
        if (err.name === 'AbortError' || err.message?.includes('interrupted')) {
          setTimeout(() => {
            if (this.currentRequestId === requestId && videoElement.srcObject) {
              videoElement.play().catch(() => {});
            }
          }, 150);
        }
      }
    };

    await forcePlayback();

    // Await ready state and positive dimensions before signaling ready
    await new Promise<void>((resolve) => {
      if (videoElement.readyState >= 2 && videoElement.videoWidth > 0) {
        if (onReadyToRender) onReadyToRender();
        return resolve();
      }

      let resolved = false;
      const onReady = () => {
        if (!resolved) {
          resolved = true;
          cleanup();
          if (onReadyToRender) onReadyToRender();
          resolve();
        }
      };

      const cleanup = () => {
        videoElement.removeEventListener('loadeddata', onReady);
        videoElement.removeEventListener('canplay', onReady);
        videoElement.removeEventListener('playing', onReady);
        videoElement.removeEventListener('timeupdate', onReady);
      };

      videoElement.addEventListener('loadeddata', onReady, { once: true });
      videoElement.addEventListener('canplay', onReady, { once: true });
      videoElement.addEventListener('playing', onReady, { once: true });
      videoElement.addEventListener('timeupdate', onReady, { once: true });

      setTimeout(onReady, 800);
    });

    if (this.currentRequestId !== requestId) return false;

    // Watchdog timer: revive stalled playback after 2s if paused or 0 dimensions
    this.blackScreenTimer = setTimeout(() => {
      if (this.currentRequestId === requestId && this.videoElement) {
        if (this.videoElement.videoWidth === 0 || this.videoElement.paused) {
          this.wakeOrRetryPlayback();
        }
      }
    }, 2000);

    this.isScanning = true;
    this.startDecodingLoop(onScan, onError);
    return true;
  }

  async wakeOrRetryPlayback(): Promise<boolean> {
    if (!this.videoElement || !this.mediaStream) return false;
    try {
      this.videoElement.muted = true;
      this.videoElement.playsInline = true;
      if (this.videoElement.paused) {
        await this.videoElement.play();
      }
      return this.isVideoRendering();
    } catch (_) {
      return false;
    }
  }

  getZoomCapabilities(): { min: number; max: number; step: number } | null {
    if (!this.mediaStream) return null;
    const track = this.mediaStream.getVideoTracks()[0];
    if (!track || !track.getCapabilities) return null;
    const caps = track.getCapabilities() as any;
    if (caps.zoom) {
      return {
        min: caps.zoom.min || 1,
        max: caps.zoom.max || 3,
        step: caps.zoom.step || 0.1
      };
    }
    return null;
  }

  getCurrentZoom(): number {
    return this.currentZoom;
  }

  async setZoom(level: number): Promise<boolean> {
    this.currentZoom = level;
    if (!this.mediaStream) return false;
    const track = this.mediaStream.getVideoTracks()[0];
    if (!track) return false;
    try {
      const caps = (track.getCapabilities ? track.getCapabilities() : {}) as any;
      if (caps.zoom) {
        const clamped = Math.max(caps.zoom.min || 1, Math.min(caps.zoom.max || 3, level));
        await (track as any).applyConstraints({
          advanced: [{ zoom: clamped }]
        });
        return true;
      }
    } catch (_) {}
    return false;
  }

  async triggerFocus(): Promise<boolean> {
    if (!this.mediaStream) return false;
    const track = this.mediaStream.getVideoTracks()[0];
    if (!track) return false;
    try {
      await (track as any).applyConstraints({
        advanced: [{ focusMode: 'continuous' }]
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Optimized real-time decoding cadence (~85ms).
   * Alternates between Center-Crop ROI (dense codes) and Full-Frame (wide angle).
   */
  private startDecodingLoop(
    onScan: (result: ScanResult) => void,
    _onError?: (error: Error) => void
  ) {
    let lastScanTime = 0;
    const scanInterval = 85;
    let tickCount = 0;

    if (!this.offscreenCanvas) {
      this.offscreenCanvas = createOffscreenCanvas(640, 480);
    }
    const canvas = this.offscreenCanvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const tick = async () => {
      if (!this.isScanning || !this.videoElement) return;

      const now = performance.now();
      const hasValidDimensions =
        this.videoElement.videoWidth > 0 && this.videoElement.videoHeight > 0;
      const isReady = this.videoElement.readyState >= 2 && !this.videoElement.paused;

      if (now - lastScanTime > scanInterval && hasValidDimensions && isReady) {
        lastScanTime = now;
        tickCount++;

        // 1. Native BarcodeDetector on full frame (hardware accelerated, lowest latency)
        if (this.nativeDetector) {
          try {
            const barcodes = await this.nativeDetector.detect(this.videoElement);
            if (barcodes && barcodes.length > 0) {
              const code = barcodes[0];
              const text = code.rawValue?.trim();
              if (text && text.length >= 4) {
                const format = normalizeBarcodeFormatName(code.format || 'code_128');
                const confidenceData = calculateBarcodeConfidence(format, text);
                const validation = validateTrackingId(text);

                onScan({
                  text: validation.normalizedId || text.toUpperCase(),
                  format,
                  source: 'barcode',
                  confidence: confidenceData.confidence,
                  timestamp: Date.now()
                });
                return;
              }
            }
          } catch (_) {}
        }

        // 2. High-Precision ZXing Multi-Format Pipeline with Alternating Cadence
        try {
          if (this.reader && this.videoElement && ctx) {
            const vw = this.videoElement.videoWidth;
            const vh = this.videoElement.videoHeight;

            // Alternate between Center Crop ROI (odd ticks) and Full Frame (even ticks)
            const isCenterCropPass = tickCount % 2 !== 0;

            if (isCenterCropPass) {
              // Center Region of Interest (70% width, 65% height)
              const cropW = Math.round(vw * 0.70);
              const cropH = Math.round(vh * 0.65);
              const cropX = Math.round((vw - cropW) / 2);
              const cropY = Math.round((vh - cropH) / 2);

              canvas.width = cropW;
              canvas.height = cropH;

              // Periodic contrast enhancement for plastic flyer reflection
              if (tickCount % 4 === 1) {
                ctx.filter = 'contrast(1.25) brightness(1.05)';
              } else {
                ctx.filter = 'none';
              }

              ctx.drawImage(this.videoElement, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
            } else {
              // Full frame scaled
              const targetWidth = Math.min(vw, 840);
              const targetHeight = Math.round((vh / vw) * targetWidth);
              canvas.width = targetWidth;
              canvas.height = targetHeight;
              ctx.filter = 'none';
              ctx.drawImage(this.videoElement, 0, 0, targetWidth, targetHeight);
            }

            const decoded = decodeFromCanvasWithZXing(canvas, this.reader);
            if (decoded.result && decoded.result.getText()) {
              const text = decoded.result.getText().trim();
              if (text && text.length >= 4) {
                const format = normalizeBarcodeFormatName(decoded.result.getBarcodeFormat());
                const confidenceData = calculateBarcodeConfidence(format, text);
                const validation = validateTrackingId(text);

                const { boundingBox, cornerPoints } = extractBoundingBoxFromResultPoints(
                  decoded.result.getResultPoints(),
                  canvas.width,
                  canvas.height
                );

                onScan({
                  text: validation.normalizedId || text.toUpperCase(),
                  format,
                  source: 'barcode',
                  confidence: confidenceData.confidence,
                  boundingBox,
                  cornerPoints,
                  timestamp: Date.now()
                });
                return;
              }
            }
          }
        } catch (_) {}
      }

      if (this.isScanning) {
        this.animationFrameId = requestAnimationFrame(tick);
      }
    };

    this.animationFrameId = requestAnimationFrame(tick);
  }

  async toggleTorch(): Promise<boolean> {
    if (!this.mediaStream) return false;
    const track = this.mediaStream.getVideoTracks()[0];
    if (!track) return false;

    try {
      const capabilities = (track.getCapabilities ? track.getCapabilities() : {}) as any;
      if (!capabilities.torch) return false;

      this.torchEnabled = !this.torchEnabled;
      await (track as any).applyConstraints({
        advanced: [{ torch: this.torchEnabled }]
      });
      return this.torchEnabled;
    } catch (_) {
      return false;
    }
  }

  isTorchAvailable(): boolean {
    if (!this.mediaStream) return false;
    const track = this.mediaStream.getVideoTracks()[0];
    if (!track || !track.getCapabilities) return false;
    const caps = track.getCapabilities() as any;
    return !!caps.torch;
  }

  stop(clearVideoRef = true): void {
    this.currentRequestId++;
    this.isScanning = false;

    if (this.blackScreenTimer) {
      clearTimeout(this.blackScreenTimer);
      this.blackScreenTimer = null;
    }

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (_) {}
      });
      this.mediaStream = null;
    }

    if (this.videoElement) {
      try {
        this.videoElement.pause();
        this.videoElement.srcObject = null;
      } catch (_) {}
      if (clearVideoRef) {
        this.videoElement = null;
      }
    }

    this.torchEnabled = false;
  }
}
