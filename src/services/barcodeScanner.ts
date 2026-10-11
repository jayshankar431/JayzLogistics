import { BrowserMultiFormatReader } from '@zxing/browser';

export interface ScanResult {
  text: string;
  format: string;
  source: 'barcode' | 'ocr';
}

/**
 * Decode a barcode from an Image element or Canvas
 */
export async function decodeBarcodeFromImage(
  imageSource: HTMLImageElement | HTMLCanvasElement
): Promise<ScanResult | null> {
  // 1. Try Native BarcodeDetector if available
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const detector = new (window as any).BarcodeDetector({
        formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'qr_code', 'data_matrix']
      });
      const barcodes = await detector.detect(imageSource);
      if (barcodes && barcodes.length > 0) {
        const primary = barcodes[0];
        return {
          text: primary.rawValue.trim().toUpperCase(),
          format: primary.format || 'code_128',
          source: 'barcode'
        };
      }
    } catch (e) {
      console.debug('Native BarcodeDetector pass failed, falling back to ZXing:', e);
    }
  }

  // 2. ZXing BrowserMultiFormatReader
  try {
    const reader = new BrowserMultiFormatReader();
    let result: any = null;
    if (imageSource instanceof HTMLImageElement) {
      result = await reader.decodeFromImageElement(imageSource);
    } else {
      result = await reader.decodeFromCanvas(imageSource);
    }
    if (result && result.getText()) {
      return {
        text: result.getText().trim().toUpperCase(),
        format: result.getBarcodeFormat() ? String(result.getBarcodeFormat()) : 'CODE_128',
        source: 'barcode'
      };
    }
  } catch (err) {
    // Barcode not found in image
  }

  return null;
}

/**
 * Mobile-Optimized Live Camera Controller
 * Supports multi-tier constraint fallbacks, mobile webview autoplay policies, and safe track lifecycle.
 */
export class LiveCameraController {
  private videoElement: HTMLVideoElement | null = null;
  private mediaStream: MediaStream | null = null;
  private reader: BrowserMultiFormatReader | null = null;
  private isScanning = false;
  private torchEnabled = false;
  private currentRequestId = 0;
  private animationFrameId: number | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private nativeDetector: any = null;

  constructor() {
    this.reader = new BrowserMultiFormatReader();
    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        this.nativeDetector = new (window as any).BarcodeDetector({
          formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'qr_code']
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

  async startCamera(
    videoElement: HTMLVideoElement,
    facingMode: 'environment' | 'user' = 'environment',
    onScan: (result: ScanResult) => void,
    onError?: (error: Error) => void
  ): Promise<boolean> {
    // CRITICAL: Stop any existing streams BEFORE generating the new requestId,
    // so this.stop() does not invalidate the new requestId.
    this.stop(false);
    const requestId = ++this.currentRequestId;
    this.videoElement = videoElement;

    // Verify browser supports mediaDevices API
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

    // Set mobile-essential video attributes BEFORE attaching stream
    videoElement.playsInline = true;
    videoElement.autoplay = true;
    videoElement.muted = true;
    videoElement.setAttribute('playsinline', 'true');
    videoElement.setAttribute('webkit-playsinline', 'true');
    videoElement.setAttribute('autoplay', 'true');
    videoElement.setAttribute('muted', 'true');

    // Multi-tier constraint fallbacks for broad mobile hardware compatibility
    const constraintTiers: MediaStreamConstraints[] = [
      // Tier 1: Ideal rear-camera with HD dimensions & continuous focus (Android Chrome)
      {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          // @ts-ignore
          advanced: [{ focusMode: 'continuous' }]
        },
        audio: false
      },
      // Tier 2: Rear camera with standard HD dimensions
      {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      },
      // Tier 3: Ideal facingMode without strict resolution (best for iOS Safari / narrow aspect sensors)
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
      // Tier 5: Universal video fallback
      {
        video: true,
        audio: false
      }
    ];

    let stream: MediaStream | null = null;
    let lastError: Error | null = null;

    for (const constraints of constraintTiers) {
      if (this.currentRequestId !== requestId) {
        return false;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (stream) break;
      } catch (err: any) {
        lastError = err;
        // If user actively denied permissions, don't keep trying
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

    // Discard stream if canceled while resolving
    if (this.currentRequestId !== requestId) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (_) {}
      });
      return false;
    }

    this.mediaStream = stream;
    videoElement.srcObject = stream;

    // Start playback immediately on mobile to comply with user activation policies
    try {
      const playPromise = videoElement.play();
      if (playPromise !== undefined) {
        await playPromise;
      }
    } catch (playErr: any) {
      if (this.currentRequestId !== requestId) {
        return false;
      }
      if (playErr.name === 'AbortError' || playErr.message?.includes('interrupted')) {
        return false;
      }
      console.warn('Video play() issue:', playErr);
      if (onError) {
        onError(playErr);
      }
      return false;
    }

    // Wait for video dimensions to become non-zero (max 1000ms)
    if (videoElement.videoWidth === 0 || videoElement.videoHeight === 0) {
      await new Promise<void>((resolve) => {
        let finished = false;
        const done = () => {
          if (!finished) {
            finished = true;
            videoElement.removeEventListener('loadeddata', done);
            videoElement.removeEventListener('canplay', done);
            videoElement.removeEventListener('timeupdate', done);
            resolve();
          }
        };
        videoElement.addEventListener('loadeddata', done, { once: true });
        videoElement.addEventListener('canplay', done, { once: true });
        videoElement.addEventListener('timeupdate', done, { once: true });
        setTimeout(done, 1000);
      });
    }

    if (this.currentRequestId !== requestId) {
      return false;
    }

    this.isScanning = true;
    this.startDecodingLoop(onScan, onError);
    return true;
  }

  private startDecodingLoop(
    onScan: (result: ScanResult) => void,
    _onError?: (error: Error) => void
  ) {
    let lastScanTime = 0;
    const scanInterval = 150;

    if (!this.offscreenCanvas) {
      this.offscreenCanvas = document.createElement('canvas');
    }
    const canvas = this.offscreenCanvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const tick = async () => {
      if (!this.isScanning || !this.videoElement) return;

      const now = performance.now();
      const hasValidDimensions =
        this.videoElement.videoWidth > 0 && this.videoElement.videoHeight > 0;
      const isReady = this.videoElement.readyState >= 2;

      if (now - lastScanTime > scanInterval && hasValidDimensions && isReady) {
        lastScanTime = now;

        // 1. Try native BarcodeDetector first (extremely fast on Android Chrome)
        if (this.nativeDetector) {
          try {
            const barcodes = await this.nativeDetector.detect(this.videoElement);
            if (barcodes && barcodes.length > 0) {
              const code = barcodes[0];
              const text = code.rawValue?.trim().toUpperCase();
              if (text && text.length >= 4) {
                onScan({
                  text,
                  format: code.format || 'code_128',
                  source: 'barcode'
                });
                return;
              }
            }
          } catch (_) {
            // Fallback to ZXing
          }
        }

        // 2. ZXing fallback (universal support across iOS Safari & all browsers)
        try {
          if (this.reader && this.videoElement && ctx) {
            const vw = this.videoElement.videoWidth;
            const vh = this.videoElement.videoHeight;
            // Scale to sensible scanning resolution for mobile performance
            const targetWidth = Math.min(vw, 800);
            const targetHeight = Math.round((vh / vw) * targetWidth);

            canvas.width = targetWidth;
            canvas.height = targetHeight;
            ctx.drawImage(this.videoElement, 0, 0, targetWidth, targetHeight);

            const result = await this.reader.decodeFromCanvas(canvas);
            if (result && result.getText()) {
              const text = result.getText().trim().toUpperCase();
              if (text && text.length >= 4) {
                onScan({
                  text,
                  format: result.getBarcodeFormat()
                    ? String(result.getBarcodeFormat())
                    : 'CODE_128',
                  source: 'barcode'
                });
                return;
              }
            }
          }
        } catch (_) {
          // Expected on frames without a recognizable barcode
        }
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
    } catch (err) {
      console.warn('Torch toggle not supported on this device:', err);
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
