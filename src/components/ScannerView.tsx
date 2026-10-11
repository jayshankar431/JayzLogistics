import React, { useEffect, useRef, useState, useCallback } from 'react';
import { LiveCameraController, decodeBarcodeFromImage, ScanResult } from '../services/barcodeScanner.js';
import { recognizeTrackingIdFromImage, OcrCandidate } from '../services/ocrScanner.js';
import { validateTrackingId } from '../server/trackingService.js';
import {
  Camera,
  Upload,
  FileText,
  Flashlight,
  SwitchCamera,
  AlertCircle,
  CheckCircle,
  Scan,
  RefreshCw,
  ArrowRight,
  Pause,
  Play,
  Image as ImageIcon,
  QrCode
} from 'lucide-react';

interface ScannerViewProps {
  onScanComplete: (trackingId: string, format?: string) => void;
  onPlaySuccess: () => void;
  onPlayError: () => void;
  preferredCamera: 'environment' | 'user';
  autoTrackOnScan: boolean;
}

type ScanMode = 'camera-barcode' | 'camera-ocr' | 'gallery-upload';

export const ScannerView: React.FC<ScannerViewProps> = ({
  onScanComplete,
  onPlaySuccess,
  onPlayError,
  preferredCamera,
  autoTrackOnScan
}) => {
  const [scanMode, setScanMode] = useState<ScanMode>('camera-barcode');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(preferredCamera);
  const [cameraActive, setCameraActive] = useState(false);
  const [isVideoRendering, setIsVideoRendering] = useState(false);
  const [blackScreenWarning, setBlackScreenWarning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [cameraError, setCameraError] = useState<{ type: string; message: string; instruction: string } | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);

  // Candidate detected in camera
  const [detectedCandidate, setDetectedCandidate] = useState<{
    id: string;
    format: string;
    source: 'barcode' | 'ocr';
  } | null>(null);

  // OCR state
  const [isOcrProcessing, setIsOcrProcessing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<{ progress: number; status: string }>({
    progress: 0,
    status: ''
  });
  const [_ocrCandidates, setOcrCandidates] = useState<OcrCandidate[]>([]);

  // Gallery Upload state
  const [uploadedImagePreview, setUploadedImagePreview] = useState<string | null>(null);
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [uploadCandidateId, setUploadCandidateId] = useState<string>('');
  const [uploadDetectionSource, setUploadDetectionSource] = useState<'barcode' | 'ocr' | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraControllerRef = useRef<LiveCameraController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef(true);
  const lastScannedRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });

  // Initialize camera controller
  useEffect(() => {
    isMountedRef.current = true;
    cameraControllerRef.current = new LiveCameraController();

    return () => {
      isMountedRef.current = false;
      cameraControllerRef.current?.stop();
    };
  }, []);

  // Diagnostic helper for camera error codes
  const mapCameraError = (err: Error) => {
    const name = err.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        type: 'PERMISSION_DENIED',
        message: 'Camera Permission Denied',
        instruction: 'Please allow camera permission in your browser settings (tap the lock or page settings icon in the address bar).'
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        type: 'NO_CAMERA',
        message: 'No Camera Detected',
        instruction: 'No video capture hardware was found on this device. You can upload a photo of the parcel instead.'
      };
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return {
        type: 'HARDWARE_BUSY',
        message: 'Camera Already in Use',
        instruction: 'Another application or browser tab might be using your camera. Please close other camera apps and retry.'
      };
    }
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      return {
        type: 'OVERCONSTRAINED',
        message: 'Camera Lens Constraint Error',
        instruction: 'The requested lens configuration is unavailable on this device. Retrying with default settings...'
      };
    }
    if (name === 'NotSupportedError' || (typeof window !== 'undefined' && !window.isSecureContext)) {
      return {
        type: 'INSECURE_CONTEXT',
        message: 'HTTPS Security Required',
        instruction: 'Mobile browser camera access is restricted to secure HTTPS connections or localhost.'
      };
    }
    return {
      type: 'GENERAL_ERROR',
      message: 'Camera Unavailable',
      instruction: err.message || 'Unable to open camera stream on this device. You can upload a photo of the parcel instead.'
    };
  };

  // Handler for valid scan candidate
  const handleValidScanDetected = useCallback((id: string, format: string, source: 'barcode' | 'ocr') => {
    const now = Date.now();
    // Debounce duplicate scans within 2 seconds
    if (lastScannedRef.current.id === id && now - lastScannedRef.current.time < 2000) {
      return;
    }

    const validation = validateTrackingId(id);
    if (!validation.valid && id.length < 5) return;

    lastScannedRef.current = { id: validation.normalizedId, time: now };
    onPlaySuccess();
    setDetectedCandidate({ id: validation.normalizedId, format, source });

    if (autoTrackOnScan) {
      onScanComplete(validation.normalizedId, format);
    }
  }, [autoTrackOnScan, onPlaySuccess, onScanComplete]);

  // Start live camera
  const startCamera = useCallback(async () => {
    if (!videoRef.current || !cameraControllerRef.current) return;
    setCameraError(null);
    setDetectedCandidate(null);
    setIsInitializing(true);
    setIsVideoRendering(false);
    setBlackScreenWarning(false);

    try {
      const success = await cameraControllerRef.current.startCamera(
        videoRef.current,
        facingMode,
        (result: ScanResult) => {
          if (!isMountedRef.current) return;
          handleValidScanDetected(result.text, result.format, 'barcode');
        },
        (err: Error) => {
          if (!isMountedRef.current) return;
          if (err.name === 'AbortError' || err.message?.includes('interrupted')) {
            return;
          }
          setCameraError(mapCameraError(err));
          setCameraActive(false);
          setIsVideoRendering(false);
        },
        () => {
          if (isMountedRef.current) {
            setIsVideoRendering(true);
            setBlackScreenWarning(false);
          }
        }
      );

      if (isMountedRef.current) {
        if (success) {
          setCameraActive(true);
          setTorchAvailable(cameraControllerRef.current.isTorchAvailable());
          // Watchdog timer: if video element is still not rendering frames after 2.5s, trigger warning and attempt wake
          setTimeout(() => {
            if (isMountedRef.current && cameraControllerRef.current) {
              if (!cameraControllerRef.current.isVideoRendering()) {
                setBlackScreenWarning(true);
                cameraControllerRef.current.wakeOrRetryPlayback().then((rendered) => {
                  if (rendered && isMountedRef.current) {
                    setIsVideoRendering(true);
                    setBlackScreenWarning(false);
                  }
                });
              } else {
                setIsVideoRendering(true);
                setBlackScreenWarning(false);
              }
            }
          }, 2500);
        } else {
          setCameraActive(false);
          setIsVideoRendering(false);
        }
      }
    } finally {
      if (isMountedRef.current) {
        setIsInitializing(false);
      }
    }
  }, [facingMode, handleValidScanDetected]);

  // Stop camera
  const stopCamera = useCallback(() => {
    cameraControllerRef.current?.stop();
    setCameraActive(false);
    setIsVideoRendering(false);
    setBlackScreenWarning(false);
    setTorchOn(false);
    setIsInitializing(false);
  }, []);

  // Wakes up stalled video stream or restarts camera cleanly to fix black screen
  const handleRestartOrWakeCamera = useCallback(async () => {
    setBlackScreenWarning(false);
    if (cameraControllerRef.current) {
      const woken = await cameraControllerRef.current.wakeOrRetryPlayback();
      if (woken) {
        setIsVideoRendering(true);
        return;
      }
    }
    // Perform clean cycle restart
    stopCamera();
    setTimeout(() => {
      if (isMountedRef.current) {
        startCamera();
      }
    }, 150);
  }, [startCamera, stopCamera]);

  // Check for camera permission or support and start if possible
  useEffect(() => {
    const checkPermissionAndStart = async () => {
      // Feature detection for MediaDevices
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return;
      }

      try {
        // Safari and some other mobile browsers don't support "camera" query
        if ((navigator as any).permissions && (navigator as any).permissions.query) {
          const result = await (navigator as any).permissions.query({ name: 'camera' });
          if (result.state === 'granted' && isMountedRef.current && scanMode !== 'gallery-upload') {
            startCamera();
          }
          // Listen for permission changes if supported
          result.onchange = () => {
            if (result.state === 'granted' && isMountedRef.current && scanMode !== 'gallery-upload') {
              startCamera();
            }
          };
        }
      } catch (err) {
        // Permissions API error, ignore and let manual start handle it
      }
    };

    checkPermissionAndStart();
  }, [startCamera, scanMode]);

  // Cleanup camera stream when switching to gallery upload tab
  useEffect(() => {
    if (scanMode === 'gallery-upload') {
      stopCamera();
    }
  }, [scanMode, stopCamera]);

  // When facing mode toggles, restart camera if currently active
  useEffect(() => {
    if (cameraActive) {
      startCamera();
    }
  }, [facingMode]);

  // Toggle Torch
  const handleToggleTorch = async () => {
    if (cameraControllerRef.current) {
      const active = await cameraControllerRef.current.toggleTorch();
      setTorchOn(active);
    }
  };

  // Flip Camera
  const handleFlipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
  };

  // Capture Snapshot for OCR
  const handleCaptureSnapshotOcr = async () => {
    if (!videoRef.current || isOcrProcessing) return;

    try {
      setIsOcrProcessing(true);
      setOcrProgress({ progress: 0.1, status: 'Capturing label snapshot...' });

      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const { candidates } = await recognizeTrackingIdFromImage(canvas, (progress, status) => {
        setOcrProgress({ progress, status });
      });

      setOcrCandidates(candidates);

      if (candidates.length > 0) {
        const topCandidate = candidates[0];
        handleValidScanDetected(topCandidate.id, 'OCR_LABEL', 'ocr');
      } else {
        onPlayError();
      }
    } catch (err: any) {
      console.error('OCR processing error:', err);
      onPlayError();
    } finally {
      setIsOcrProcessing(false);
    }
  };

  // Handle File / Gallery Image Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUrl = event.target?.result as string;
      setUploadedImagePreview(dataUrl);
      setIsProcessingUpload(true);
      setUploadDetectionSource(null);
      setUploadCandidateId('');

      const img = new Image();
      img.onload = async () => {
        try {
          // Pass 1: Attempt Barcode decoding from image
          const barcodeResult = await decodeBarcodeFromImage(img);
          if (barcodeResult) {
            setUploadCandidateId(barcodeResult.text);
            setUploadDetectionSource('barcode');
            onPlaySuccess();
            setIsProcessingUpload(false);
            return;
          }

          // Pass 2: Fallback to OCR text recognition
          const { candidates } = await recognizeTrackingIdFromImage(img);
          if (candidates.length > 0) {
            setUploadCandidateId(candidates[0].id);
            setUploadDetectionSource('ocr');
            onPlaySuccess();
          } else {
            onPlayError();
          }
        } catch (err) {
          console.error('Gallery image scan error:', err);
          onPlayError();
        } finally {
          setIsProcessingUpload(false);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-4 sm:space-y-6 min-w-0">
      {/* Scanning Mode Navigation Tabs - Fully responsive on 320px+ with zero overflow */}
      <div className="grid grid-cols-3 p-1 rounded-2xl bg-slate-900/90 border border-slate-800/80 w-full max-w-md mx-auto gap-1">
        <button
          onClick={() => setScanMode('camera-barcode')}
          className={`flex items-center justify-center gap-1 sm:gap-1.5 py-2.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold min-h-[44px] transition-all truncate ${
            scanMode === 'camera-barcode'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-bold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
          title="Scan QR Code or Barcode with camera"
        >
          <QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-cyan-300" />
          <span className="truncate">QR / Barcode</span>
        </button>

        <button
          onClick={() => setScanMode('camera-ocr')}
          className={`flex items-center justify-center gap-1 sm:gap-1.5 py-2.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold min-h-[44px] transition-all truncate ${
            scanMode === 'camera-ocr'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-bold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="truncate">OCR Label</span>
        </button>

        <button
          onClick={() => setScanMode('gallery-upload')}
          className={`flex items-center justify-center gap-1 sm:gap-1.5 py-2.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold min-h-[44px] transition-all truncate ${
            scanMode === 'gallery-upload'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-bold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="truncate">Upload</span>
        </button>
      </div>

      {/* CAMERA VIEWER (Barcode & OCR Mode) */}
      {(scanMode === 'camera-barcode' || scanMode === 'camera-ocr') && (
        <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl min-h-[380px] sm:min-h-[460px] h-[390px] sm:h-[480px] w-full flex items-center justify-center">
          {/* Video Stream Element */}
          <video
            ref={videoRef}
            className={`absolute inset-0 w-full h-full object-cover z-0 transition-opacity duration-300 ${
              cameraActive && isVideoRendering ? 'opacity-100' : 'opacity-0'
            }`}
            autoPlay
            playsInline
            muted
            onPlaying={() => {
              setIsVideoRendering(true);
              setBlackScreenWarning(false);
            }}
            onLoadedData={() => {
              if (videoRef.current && videoRef.current.videoWidth > 0) {
                setIsVideoRendering(true);
                setBlackScreenWarning(false);
              }
            }}
            onTimeUpdate={() => {
              if (videoRef.current && videoRef.current.videoWidth > 0 && !isVideoRendering) {
                setIsVideoRendering(true);
                setBlackScreenWarning(false);
              }
            }}
          />

          {/* SENSOR WARMING & BLACK SCREEN PREVENTION OVERLAY */}
          {cameraActive && !isVideoRendering && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 bg-slate-950/95 text-center space-y-3 pointer-events-auto">
              <div className="w-12 h-12 rounded-2xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center animate-pulse shadow-lg shadow-blue-500/10">
                <Camera className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-xs">
                <p className="text-sm font-bold text-white">Starting Camera Sensor...</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {blackScreenWarning
                    ? 'Camera display delayed by browser. Tap button below to wake video feed.'
                    : 'Connecting live camera feed for QR & parcel barcode scanning.'}
                </p>
              </div>
              {blackScreenWarning ? (
                <button
                  onClick={handleRestartOrWakeCamera}
                  className="mt-1 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-xs font-bold shadow-lg shadow-blue-500/30 flex items-center gap-2 min-h-[44px] transition-all"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Wake / Reload Camera (Kamera Restart Karein)</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs text-cyan-400 pt-1">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading frames...</span>
                </div>
              )}
            </div>
          )}

          {/* ACTIVE CAMERA VIEW: Target Framing & Controls */}
          {cameraActive && (
            <>
              {/* Viewfinder Target Framing & Laser Scanning Beam */}
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-4 sm:p-6 z-10">
                <div className="relative w-full max-w-[260px] sm:max-w-md aspect-[16/9] border border-blue-500/30 rounded-2xl">
                  {/* Corner brackets */}
                  <div className="absolute -top-1 -left-1 w-5 sm:w-6 h-5 sm:h-6 border-t-2 border-l-2 border-blue-400 rounded-tl-lg" />
                  <div className="absolute -top-1 -right-1 w-5 sm:w-6 h-5 sm:h-6 border-t-2 border-r-2 border-blue-400 rounded-tr-lg" />
                  <div className="absolute -bottom-1 -left-1 w-5 sm:w-6 h-5 sm:h-6 border-b-2 border-l-2 border-blue-400 rounded-bl-lg" />
                  <div className="absolute -bottom-1 -right-1 w-5 sm:w-6 h-5 sm:h-6 border-b-2 border-r-2 border-blue-400 rounded-br-lg" />

                  {/* Animated Laser Scanning Sweep */}
                  <div className="absolute inset-x-2 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_#06b6d4] animate-[scanLaser_2.2s_ease-in-out_infinite]" />
                </div>

                {/* Status Guidance Pill below frame */}
                <div className="mt-3 text-center pointer-events-auto max-w-[90%]">
                  <span className="inline-block px-3 py-1 rounded-full text-[10px] sm:text-xs font-medium bg-[#090D14]/90 backdrop-blur-md text-cyan-300 border border-cyan-500/30 truncate max-w-full">
                    {scanMode === 'camera-barcode'
                      ? 'Align QR code or parcel barcode inside box'
                      : 'Position shipping label in frame'}
                  </span>
                </div>
              </div>

              {/* Camera Controls Overlay (Top Right) */}
              <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-2 z-20">
                {torchAvailable && (
                  <button
                    onClick={handleToggleTorch}
                    className={`p-2.5 sm:p-3 rounded-xl backdrop-blur-md border min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors ${
                      torchOn
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                        : 'bg-black/60 border-white/10 text-white hover:bg-black/80'
                    }`}
                    title={torchOn ? 'Turn Flashlight Off' : 'Turn Flashlight On'}
                    aria-label="Toggle Flashlight"
                  >
                    <Flashlight className="w-4 h-4" />
                  </button>
                )}

                {/* Wake / Reload Camera Button */}
                <button
                  onClick={handleRestartOrWakeCamera}
                  className="p-2.5 sm:p-3 rounded-xl bg-black/60 border border-white/10 text-white hover:bg-black/80 backdrop-blur-md min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors"
                  title="Reload Camera (Fix Black Screen)"
                  aria-label="Reload Camera"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>

                <button
                  onClick={handleFlipCamera}
                  className="p-2.5 sm:p-3 rounded-xl bg-black/60 border border-white/10 text-white hover:bg-black/80 backdrop-blur-md min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors"
                  title="Switch Camera (Front/Back)"
                  aria-label="Switch Camera"
                >
                  <SwitchCamera className="w-4 h-4" />
                </button>

                <button
                  onClick={stopCamera}
                  className="p-2.5 sm:p-3 rounded-xl bg-black/60 border border-white/10 text-slate-300 hover:text-white hover:bg-black/80 backdrop-blur-md min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors"
                  title="Pause Camera"
                  aria-label="Pause Camera"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>

              {/* OCR Snapshot Trigger Bar (When in OCR mode) */}
              {scanMode === 'camera-ocr' && (
                <div className="absolute bottom-3 inset-x-3 sm:bottom-4 sm:inset-x-4 flex flex-col items-center gap-2 z-20">
                  <button
                    onClick={handleCaptureSnapshotOcr}
                    disabled={isOcrProcessing}
                    className="w-full max-w-xs py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 min-h-[48px] transition-all disabled:opacity-50"
                  >
                    {isOcrProcessing ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                        <span className="truncate">{ocrProgress.status || 'Scanning label text...'}</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>Capture & Read Label OCR</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          )}

          {/* INACTIVE CAMERA / USER-TRIGGERED START STATE */}
          {!cameraActive && !cameraError && (
            <div className="p-6 text-center space-y-4 max-w-sm mx-auto z-10 w-full">
              <div className="w-16 h-16 rounded-2xl bg-blue-600/10 text-blue-400 border border-blue-500/20 mx-auto flex items-center justify-center shadow-lg shadow-blue-500/10">
                <Camera className="w-8 h-8" />
              </div>

              <div className="space-y-1 px-2">
                <h3 className="text-base sm:text-lg font-bold text-white">
                  {scanMode === 'camera-barcode' ? 'Scan QR Code or Barcode' : 'Read Shipping Label OCR'}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Tap below to connect your mobile camera and scan Flipkart / Ekart logistics QR codes & barcodes live.
                </p>
              </div>

              <button
                onClick={startCamera}
                disabled={isInitializing}
                className="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 min-h-[48px] transition-all disabled:opacity-50"
              >
                {isInitializing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Connecting Camera...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    <span>Open Camera Scanner</span>
                  </>
                )}
              </button>

              <div className="pt-1">
                <button
                  onClick={() => setScanMode('gallery-upload')}
                  className="text-xs text-slate-400 hover:text-cyan-400 flex items-center justify-center gap-1.5 mx-auto transition-colors p-2"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Or upload a parcel photo from gallery</span>
                </button>
              </div>
            </div>
          )}

          {/* Camera Permission or Initialization Error Card */}
          {cameraError && (
            <div className="absolute inset-0 bg-[#090D14]/95 backdrop-blur-md p-6 flex flex-col items-center justify-center text-center space-y-3 z-30 overflow-y-auto">
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 shrink-0">
                <AlertCircle className="w-7 h-7" />
              </div>

              <h4 className="text-sm sm:text-base font-bold text-white">
                {cameraError.message}
              </h4>

              <p className="text-xs text-slate-300 max-w-sm leading-relaxed">
                {cameraError.instruction}
              </p>

              <div className="flex flex-col sm:flex-row gap-2 w-full max-w-xs pt-2">
                <button
                  onClick={startCamera}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-xs font-semibold min-h-[44px] flex items-center justify-center transition-colors shadow-sm"
                >
                  Retry Camera Access
                </button>

                <button
                  onClick={() => setScanMode('gallery-upload')}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold min-h-[44px] flex items-center justify-center transition-colors border border-slate-700"
                >
                  Upload Photo Instead
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* GALLERY IMAGE UPLOAD VIEW */}
      {scanMode === 'gallery-upload' && (
        <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-[#111827] border border-slate-800 space-y-4 sm:space-y-6 min-w-0">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/*"
            className="hidden"
          />

          {!uploadedImagePreview ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-700 hover:border-blue-500/60 rounded-2xl p-6 sm:p-12 text-center cursor-pointer transition-all duration-200 bg-slate-900/40 hover:bg-slate-900/70 group"
            >
              <div className="w-14 sm:w-16 h-14 sm:h-16 rounded-2xl bg-blue-600/10 text-blue-400 border border-blue-500/20 mx-auto flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <Upload className="w-6 sm:w-8 h-6 sm:h-8" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white mb-1">
                Upload Parcel Photo, QR Code or Label
              </h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto mb-4 leading-relaxed">
                Select an image containing a QR code, barcode, or printed Flipkart/Ekart shipping label.
              </p>
              <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white min-h-[44px] transition-colors shadow-sm">
                Browse Files
              </span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 max-h-72 flex items-center justify-center p-2">
                <img
                  src={uploadedImagePreview}
                  alt="Uploaded parcel preview"
                  className="max-h-64 w-auto object-contain rounded-lg"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute top-3 right-3 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#090D14]/85 text-slate-300 hover:text-white border border-slate-700/80 backdrop-blur-md min-h-[36px] transition-colors"
                >
                  Change Image
                </button>
              </div>

              {isProcessingUpload && (
                <div className="p-3.5 rounded-xl bg-blue-950/30 border border-blue-800/40 text-blue-300 text-xs flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
                  <span className="truncate">Scanning image for QR codes, barcodes & OCR parcel label text...</span>
                </div>
              )}

              {/* Detected Candidate Card */}
              {uploadCandidateId && (
                <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle className="w-4 h-4 shrink-0" />
                      <span>
                        Detected via {uploadDetectionSource === 'barcode' ? 'QR / Barcode Scan' : 'Label OCR'}
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Ready to track
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={uploadCandidateId}
                      onChange={(e) => setUploadCandidateId(e.target.value.toUpperCase())}
                      className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono font-bold text-sm min-h-[44px] focus:outline-none focus:border-blue-500"
                    />
                    <button
                      onClick={() => onScanComplete(uploadCandidateId, uploadDetectionSource === 'barcode' ? 'CODE_128' : 'OCR_LABEL')}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold min-h-[44px] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <span>Track Now</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {!isProcessingUpload && !uploadCandidateId && (
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300 space-y-2">
                  <div className="flex items-center gap-2 text-amber-400 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>No barcode or high-confidence label ID automatically identified</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    You can try re-uploading a clearer photo with better lighting, or enter the ID manually.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* POPUP CARD FOR DETECTED CAMERA CANDIDATE - Responsive on mobile */}
      {detectedCandidate && (
        <div className="p-3.5 sm:p-5 rounded-2xl bg-gradient-to-r from-blue-950/80 via-slate-900 to-slate-900 border border-blue-500/40 shadow-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 animate-in fade-in slide-in-from-bottom-2 duration-200 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0">
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[11px] font-semibold text-blue-400 uppercase tracking-wider block">
                {detectedCandidate.source === 'ocr'
                  ? 'Label OCR Extracted'
                  : /qr/i.test(detectedCandidate.format)
                  ? 'QR Code Decoded'
                  : 'Barcode Decoded'}
              </span>
              <span className="text-sm sm:text-base md:text-lg font-mono font-bold text-white tracking-wide break-all block">
                {detectedCandidate.id}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              onClick={() => onScanComplete(detectedCandidate.id, detectedCandidate.format)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-xs font-bold min-h-[44px] transition-colors shadow-md shadow-blue-500/20"
            >
              <span>Track Parcel</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setDetectedCandidate(null)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-medium min-h-[44px] transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
