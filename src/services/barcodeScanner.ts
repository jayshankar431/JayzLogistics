import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export interface ScanResult {
  text: string;
  format: string;
  source: 'barcode' | 'ocr';
}

/**
 * Creates ZXing decoder hints explicitly configured with QR code & 1D barcode formats.
 */
function createZXingHints(): Map<DecodeHintType, any> {
  const hints = new Map<DecodeHintType, any>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.ITF,
    BarcodeFormat.DATA_MATRIX,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODABAR
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return hints;
}

/**
 * Decode a barcode or QR code from an Image element or Canvas
 */
export async function decodeBarcodeFromImage(
  imageSource: HTMLImageElement | HTMLCanvasElement
): Promise<ScanResult | null> {
  // 1. Try Native BarcodeDetector if available (hardware accelerated)
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const detector = new (window as any).BarcodeDetector({
        formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'data_matrix', 'upc_a', 'upc_e']
      });
      const barcodes = await detector.detect(imageSource);
      if (barcodes && barcodes.length > 0) {
        const primary = barcodes[0];
        const isQr = primary.format === 'qr_code' || primary.format === 'QR_CODE';
        return {
          text: primary.rawValue.trim().toUpperCase(),
          format: isQr ? 'QR_CODE' : (primary.format || 'code_128'),
          source: 'barcode'
        };
      }
    } catch (e) {
      console.debug('Native BarcodeDetector pass failed, falling back to ZXing:', e);
    }
  }

  // 2. ZXing BrowserMultiFormatReader with explicit QR & Barcode hints
  try {
    const hints = createZXingHints();
    const reader = new BrowserMultiFormatReader(hints);
    let result: any = null;
    if (imageSource instanceof HTMLImageElement) {
      result = await reader.decodeFromImageElement(imageSource);
    } else {
      result = await reader.decodeFromCanvas(imageSource);
    }
    if (result && result.getText()) {
      const formatStr = result.getBarcodeFormat() ? String(result.getBarcodeFormat()) : 'CODE_128';
      const isQr = formatStr.includes('QR') || formatStr === '11'; // BarcodeFormat.QR_CODE is enum index 11
      return {
        text: result.getText().trim().toUpperCase(),
        format: isQr ? 'QR_CODE' : formatStr,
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
 * Supports multi-tier constraint fallbacks, black-screen prevention, Android autoplay policies, and safe track lifecycle.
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
  private blackScreenTimer: any = null;

  constructor() {
    const hints = createZXingHints();
    this.reader = new BrowserMultiFormatReader(hints);

    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        this.nativeDetector = new (window as any).BarcodeDetector({
          formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'data_matrix', 'upc_a', 'upc_e']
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
    videoElement.defaultMuted = true;
    videoElement.setAttribute('playsinline', 'true');
    videoElement.setAttribute('webkit-playsinline', 'true');
    videoElement.setAttribute('autoplay', 'true');
    videoElement.setAttribute('muted', 'true');

    // Multi-tier constraint fallbacks for broad mobile hardware compatibility.
    // Avoid hardware-locking advanced properties that crash Camera2 HAL or cause blank sensor feeds.
    const constraintTiers: MediaStreamConstraints[] = [
      // Tier 1: Ideal rear-camera with HD dimensions
      {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      },
      // Tier 2: Rear camera with standard VGA dimensions (extremely reliable on low-end Android)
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

    // Listen to video tracks for mute/unmute events (common reason for black screen on Android)
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onunmute = () => {
        if (this.currentRequestId === requestId && this.videoElement) {
          this.videoElement.play().catch(() => {});
        }
      };
    }

    // Attach stream to video element
    try {
      videoElement.srcObject = stream;
    } catch (_) {
      (videoElement as any).src = window.URL.createObjectURL(stream as any);
    }

    // Force mobile video playback and resume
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
        } else {
          console.warn('Camera play warning:', err);
        }
      }
    };

    await forcePlayback();

    // Monitor for actual visible frame rendering (avoids premature black screen)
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

      // Fallback timeout in case timeupdate event is slow on Android WebView
      setTimeout(onReady, 800);
    });

    if (this.currentRequestId !== requestId) {
      return false;
    }

    // Start Black Screen Watchdog:
    // If the video element remains with 0 dimensions or paused after 2 seconds, force-retry play()
    this.blackScreenTimer = setTimeout(() => {
      if (this.currentRequestId === requestId && this.videoElement) {
        if (this.videoElement.videoWidth === 0 || this.videoElement.paused) {
          console.warn('Black screen detected by watchdog, reviving camera feed...');
          this.wakeOrRetryPlayback();
        }
      }
    }, 2000);

    this.isScanning = true;
    this.startDecodingLoop(onScan, onError);
    return true;
  }

  /**
   * Explicitly attempts to re-play and wake up a frozen or black video element
   */
  async wakeOrRetryPlayback(): Promise<boolean> {
    if (!this.videoElement || !this.mediaStream) return false;
    try {
      this.videoElement.muted = true;
      this.videoElement.playsInline = true;
      if (this.videoElement.paused) {
        await this.videoElement.play();
      }
      return this.isVideoRendering();
    } catch (e) {
      console.debug('Failed to wake camera playback:', e);
      return false;
    }
  }

  private startDecodingLoop(
    onScan: (result: ScanResult) => void,
    _onError?: (error: Error) => void
  ) {
    let lastScanTime = 0;
    const scanInterval = 120; // 120ms interval for snappy QR & barcode detection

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
      const isReady = this.videoElement.readyState >= 2 && !this.videoElement.paused;

      if (now - lastScanTime > scanInterval && hasValidDimensions && isReady) {
        lastScanTime = now;

        // 1. Try native BarcodeDetector first (extremely fast on Android Chrome for QR & 1D)
        if (this.nativeDetector) {
          try {
            const barcodes = await this.nativeDetector.detect(this.videoElement);
            if (barcodes && barcodes.length > 0) {
              const code = barcodes[0];
              const text = code.rawValue?.trim().toUpperCase();
              if (text && text.length >= 4) {
                const isQr = code.format === 'qr_code' || code.format === 'QR_CODE';
                onScan({
                  text,
                  format: isQr ? 'QR_CODE' : (code.format || 'code_128'),
                  source: 'barcode'
                });
                return;
              }
            }
          } catch (_) {
            // Fallback to ZXing
          }
        }

        // 2. ZXing fallback (universal support across iOS Safari & Android browsers)
        try {
          if (this.reader && this.videoElement && ctx) {
            const vw = this.videoElement.videoWidth;
            const vh = this.videoElement.videoHeight;
            // Sensible scaling for mobile CPU performance
            const targetWidth = Math.min(vw, 800);
            const targetHeight = Math.round((vh / vw) * targetWidth);

            canvas.width = targetWidth;
            canvas.height = targetHeight;
            ctx.drawImage(this.videoElement, 0, 0, targetWidth, targetHeight);

            const result = await this.reader.decodeFromCanvas(canvas);
            if (result && result.getText()) {
              const text = result.getText().trim().toUpperCase();
              if (text && text.length >= 4) {
                const formatStr = result.getBarcodeFormat()
                  ? String(result.getBarcodeFormat())
                  : 'CODE_128';
                const isQr = formatStr.includes('QR') || formatStr === '11';
                onScan({
                  text,
                  format: isQr ? 'QR_CODE' : formatStr,
                  source: 'barcode'
                });
                return;
              }
            }
          }
        } catch (_) {
          // Expected on frames without a recognizable code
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
