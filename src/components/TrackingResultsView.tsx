import React, { useEffect, useRef, useState } from 'react';
import { TrackingResult, TrackingStatus } from '../types/index.js';
import { renderBarcodeToCanvas, downloadBarcodePng, shareBarcode } from '../utils/barcode.js';
import { formatStatusWithLocation } from '../utils/locationFormatter.js';
import {
  CheckCircle2,
  Clock,
  Truck,
  RotateCcw,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  Download,
  Share2,
  RefreshCw,
  Info,
  ArrowLeft
} from 'lucide-react';

interface TrackingResultsViewProps {
  result: TrackingResult | null;
  isLoading: boolean;
  onRefresh: () => void;
  onRescan: () => void;
  onBack?: () => void;
}

export const TrackingResultsView: React.FC<TrackingResultsViewProps> = ({
  result,
  isLoading,
  onRefresh,
  onRescan,
  onBack
}) => {
  const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [sharedToast, setSharedToast] = useState<string | null>(null);

  // Render barcode whenever result.trackingId changes
  useEffect(() => {
    if (result?.trackingId && barcodeCanvasRef.current) {
      renderBarcodeToCanvas(barcodeCanvasRef.current, result.trackingId, {
        height: 70,
        width: 2,
        fontSize: 15,
        margin: 10,
        background: '#FFFFFF',
        lineColor: '#0F172A'
      });
    }
  }, [result?.trackingId]);

  const handleCopyId = async () => {
    if (!result?.trackingId) return;
    try {
      await navigator.clipboard.writeText(result.trackingId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {}
  };

  const handleDownloadBarcode = () => {
    if (barcodeCanvasRef.current && result?.trackingId) {
      downloadBarcodePng(barcodeCanvasRef.current, `barcode-${result.trackingId}`);
    }
  };

  const handleShareBarcode = async () => {
    if (barcodeCanvasRef.current && result?.trackingId) {
      const res = await shareBarcode(barcodeCanvasRef.current, result.trackingId);
      if (res.shared) {
        setSharedToast(res.method === 'web-share' ? 'Shared successfully!' : 'Tracking ID copied to clipboard!');
        setTimeout(() => setSharedToast(null), 2500);
      }
    }
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 space-y-6 animate-pulse min-w-0">
        <div className="h-8 w-40 bg-slate-800 rounded-lg"></div>
        {/* Loading skeleton for status */}
        <div className="p-8 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-4">
          <div className="h-6 w-32 bg-slate-800 rounded-full mx-auto"></div>
          <div className="h-12 w-72 max-w-full bg-slate-800 rounded-xl mx-auto"></div>
          <div className="h-4 w-48 max-w-full bg-slate-800 rounded mx-auto"></div>
        </div>
        {/* Skeleton for Barcode Card */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
          <div className="h-24 bg-slate-800 rounded-xl"></div>
        </div>
        {/* Skeleton for Timeline */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
          <div className="h-6 w-48 bg-slate-800 rounded"></div>
          <div className="space-y-3">
            <div className="h-14 bg-slate-800/60 rounded-xl"></div>
            <div className="h-14 bg-slate-800/60 rounded-xl"></div>
          </div>
        </div>
      </div>
    );
  }

  if (!result) return null;

  // Status visual styling map
  const getStatusConfig = (status: TrackingStatus, rawStatus?: string, timeline?: any[]) => {
    const latestAct = (rawStatus || timeline?.[0]?.activity || '').toUpperCase();
    if (
      (latestAct.includes('RECEIVED AT') || latestAct.includes('RECEIVER AT') || latestAct.includes('HUB') || latestAct.includes('FACILITY') || latestAct.includes('INWARDED')) &&
      !latestAct.includes('DELIVERED') &&
      !latestAct.includes('RECEIVED BY CUSTOMER') &&
      !latestAct.includes('RECEIVED BY CONSIGNEE')
    ) {
      return {
        color: 'text-cyan-400',
        bg: 'bg-cyan-950/40 border-cyan-500/40',
        pillBg: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
        icon: Clock,
        description: 'Package has reached transit sorting hub'
      };
    }

    switch (status) {
      case 'DELIVERED':
        return {
          color: 'text-emerald-400',
          bg: 'bg-emerald-950/40 border-emerald-500/40',
          pillBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
          icon: CheckCircle2,
          description: 'Package has been successfully handed over to the recipient'
        };
      case 'OUT FOR DELIVERY':
        return {
          color: 'text-amber-400',
          bg: 'bg-amber-950/40 border-amber-500/40 shadow-amber-500/10',
          pillBg: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
          icon: Truck,
          description: 'Shipment is out with the delivery executive for final delivery today'
        };
      case 'IN TRANSIT':
        return {
          color: 'text-cyan-400',
          bg: 'bg-cyan-950/40 border-cyan-500/40',
          pillBg: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
          icon: Clock,
          description: 'Package is moving through transit sorting hubs'
        };
      case 'SHIPPED':
        return {
          color: 'text-blue-400',
          bg: 'bg-blue-950/40 border-blue-500/40',
          pillBg: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
          icon: Truck,
          description: 'Package has been picked up and handed over to logistics partner'
        };
      case 'RTO INITIATED':
      case 'RTO IN TRANSIT':
      case 'RETURNED':
        return {
          color: 'text-rose-400',
          bg: 'bg-rose-950/40 border-rose-500/40',
          pillBg: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
          icon: RotateCcw,
          description: 'Shipment is being returned back to the merchant origin hub'
        };
      case 'DELIVERY ATTEMPTED':
        return {
          color: 'text-orange-400',
          bg: 'bg-orange-950/40 border-orange-500/40',
          pillBg: 'bg-orange-500/10 text-orange-400 border-orange-500/30',
          icon: AlertTriangle,
          description: 'Delivery was attempted but customer was unreachable or door was closed'
        };
      case 'CANCELLED':
        return {
          color: 'text-red-400',
          bg: 'bg-red-950/40 border-red-500/40',
          pillBg: 'bg-red-500/10 text-red-400 border-red-500/30',
          icon: XCircle,
          description: 'Order or shipment was cancelled'
        };
      case 'NOT FOUND':
      default:
        return {
          color: 'text-slate-300',
          bg: 'bg-slate-900/60 border-slate-700/60',
          pillBg: 'bg-slate-800 text-slate-300 border-slate-700',
          icon: Info,
          description: 'Package dispatch status is pending initial carrier scan'
        };
    }
  };

  const isErrorOrNotFound = !result.success || result.status === 'NOT FOUND' || result.status === 'UNKNOWN';

  if (isErrorOrNotFound) {
    return (
      <div className="w-full max-w-2xl mx-auto space-y-5 pb-8 min-w-0">
        {/* Navigation bar */}
        <div className="flex items-center justify-between">
          <button
            onClick={onBack || onRescan}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-900 border border-slate-800 hover:bg-slate-800 min-h-[44px] transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Scanner</span>
          </button>

          <button
            onClick={onRescan}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 active:bg-blue-700 min-h-[44px] transition-colors shadow-sm"
          >
            <span>Scan Another</span>
          </button>
        </div>

        {/* Clear Error Card */}
        <div className="p-6 sm:p-8 rounded-3xl bg-rose-950/30 border border-rose-500/40 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400 mx-auto flex items-center justify-center shadow-lg shadow-rose-950/50">
            <XCircle className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-mono font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
              <span>TRACKING ID: {result.trackingId}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
              Shipment Record Not Found
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
              {result.message || 'Ekart Logistics database par is tracking number ka koi active record nahi mila.'}
            </p>
          </div>

          {/* Diagnostic reasons box */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/80 text-left space-y-2.5 text-xs">
            <div className="flex items-center gap-2 text-rose-400 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Possible Reasons:</span>
            </div>
            <ul className="space-y-1.5 text-slate-300 text-[11px] list-disc list-inside leading-relaxed">
              <li>
                <strong>Pending Courier Handover:</strong> The merchant may have packed the item and printed the label, but Ekart courier has not performed the first pickup manifest scan yet.
              </li>
              <li>
                <strong>Incorrect Tracking ID:</strong> Please verify that the scanned code is an Ekart courier AWB (starts with FMPC, FMPP, FM, or OD).
              </li>
              <li>
                <strong>Product Packaging Barcode:</strong> The scanned code might belong to internal product retail packaging rather than the shipping label.
              </li>
            </ul>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={onRescan}
              className="flex-1 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-xs font-bold min-h-[46px] flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 transition-all"
            >
              <span>Scan Again With Camera</span>
            </button>
            <button
              onClick={onBack || onRescan}
              className="flex-1 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold min-h-[46px] flex items-center justify-center gap-2 border border-slate-700 transition-all"
            >
              <span>Enter ID Manually</span>
            </button>
          </div>

          {result.directTrackingUrl && (
            <div className="pt-2">
              <a
                href={result.directTrackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-slate-400 hover:text-cyan-400 underline transition-colors"
              >
                Verify on official Ekart Logistics portal ↗
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  const statusConfig = getStatusConfig(result.status, result.rawStatus, result.timeline);

  return (
    <div className="w-full max-w-4xl mx-auto space-y-4 sm:space-y-6 pb-6 min-w-0">
      {/* Top Navigation & Action Controls - Responsive Wrap on Mobile */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={onBack || onRescan}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white bg-slate-900/80 border border-slate-800 hover:bg-slate-800 min-h-[44px] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Back to Scanner</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-blue-400 hover:text-blue-300 bg-blue-950/50 border border-blue-800/60 hover:bg-blue-900/40 min-h-[44px] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Refresh</span>
          </button>
          <button
            onClick={onRescan}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 active:bg-blue-700 min-h-[44px] transition-colors shadow-sm"
          >
            <span>Scan Another</span>
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {sharedToast && (
        <div className="p-3 bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-xs rounded-xl flex items-center justify-between">
          <span className="truncate">{sharedToast}</span>
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
        </div>
      )}

      {/* SECTION 10: 1. PROMINENT LARGE SHIPMENT STATUS */}
      <div className={`p-4 sm:p-8 rounded-2xl sm:rounded-3xl border backdrop-blur-xl transition-all duration-300 ${statusConfig.bg}`}>
        <div className="flex flex-col items-center text-center space-y-2.5 sm:space-y-3">
          {/* 1. PROMINENT SHIPMENT STATUS WITH NATURAL CITY LOCATION (e.g. Received at Chamba Hub) */}
          <h2 className={`text-xl sm:text-2xl md:text-4xl lg:text-5xl font-extrabold tracking-tight break-words max-w-full leading-tight ${statusConfig.color}`}>
            {formatStatusWithLocation(
              result.status,
              result.currentLocation,
              result.destinationLocation,
              result.timeline,
              result.rawStatus
            )}
          </h2>

          {/* Current transit status description / checkpoint info */}
          <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
            {result.rawStatus || statusConfig.description}
          </p>

          {result.expectedDeliveryDate && (
            <div className="pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-900/80 border border-slate-700/80 text-slate-200">
                <Clock className="w-3.5 h-3.5 text-blue-400" />
                <span>Expected Delivery: <strong>{result.expectedDeliveryDate}</strong></span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* TRANSIT DETAILS & CHECKPOINTS TIMELINE */}
      {result.timeline && result.timeline.length > 0 && (
        <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-[#111827] border border-slate-800 shadow-xl space-y-4 min-w-0">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Truck className="w-4 h-4 text-cyan-400" />
              <span>Transit Details & Checkpoints</span>
            </span>
            <span className="text-[11px] text-cyan-400 font-medium">
              {result.timeline.length} Scans Recorded
            </span>
          </div>

          <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800">
            {result.timeline.map((event, index) => {
              const isFirst = index === 0;
              return (
                <div key={event.id || index} className="relative group min-w-0">
                  {/* Dot */}
                  <div
                    className={`absolute -left-6 top-1 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                      isFirst
                        ? 'bg-cyan-500 border-cyan-300 shadow-[0_0_10px_#06b6d4]'
                        : 'bg-slate-900 border-slate-700 group-hover:border-slate-500'
                    }`}
                  >
                    <div className={`w-1.5 h-1.5 rounded-full ${isFirst ? 'bg-white' : 'bg-slate-500'}`} />
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className={`text-xs sm:text-sm font-bold truncate ${isFirst ? 'text-white' : 'text-slate-300'}`}>
                        {event.activity}
                      </span>
                      <span className="text-[10px] sm:text-xs text-slate-500 font-mono shrink-0">
                        {event.timestamp}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-600" />
                      <span className="font-medium truncate text-cyan-300/90">{event.location}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Transit status notice if no external timeline events were found */}
      {(!result.timeline || result.timeline.length === 0) && (
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-slate-400 space-y-2">
          <div className="flex items-center gap-2 text-cyan-400 font-semibold">
            <Info className="w-4 h-4 shrink-0" />
            <span>Transit & Carrier Status Details</span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            {result.message || 'Logistics tracking record is initialized for this shipment. Real-time checkpoints appear here as parcel packages are scanned at origin and transit hubs.'}
          </p>
        </div>
      )}

      {/* SECTION 10: 3 & 4. TRACKING ID & GENERATED BARCODE */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Tracking ID Card */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[#111827] border border-slate-800/80 shadow-lg space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              3. Tracking Identifier
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-800/50">
              Code 128
            </span>
          </div>

          <div className="p-3 sm:p-3.5 rounded-xl bg-[#090D14] border border-slate-800 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
            <code className="text-sm sm:text-base md:text-lg font-mono font-bold text-white tracking-wider break-all select-all flex-1 min-w-0">
              {result.trackingId}
            </code>
            <button
              onClick={handleCopyId}
              className="p-2.5 sm:p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
              title="Copy Tracking ID"
              aria-label="Copy Tracking ID"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-400">
            <div>
              <span className="text-[11px] text-slate-400 block">Carrier Service:</span>
              <span className="text-slate-200 font-medium break-words">{result.carrier}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-400 block">Merchant / Seller:</span>
              <span className="text-slate-200 font-medium break-words">{result.merchantName || 'Flipkart Certified'}</span>
            </div>
          </div>
        </div>

        {/* Generated Barcode Card */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[#111827] border border-slate-800/80 shadow-lg flex flex-col justify-between space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              4. Generated Barcode
            </span>
            <span className="text-[10px] text-slate-400">Scannable</span>
          </div>

          {/* Barcode Canvas Display */}
          <div className="p-2 sm:p-3 rounded-xl bg-white flex items-center justify-center overflow-x-auto shadow-inner max-w-full">
            <canvas ref={barcodeCanvasRef} className="max-w-full h-auto object-contain block mx-auto" />
          </div>

          {/* Barcode Action Buttons - Min 44px touch targets */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadBarcode}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white min-h-[44px] transition-colors border border-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>Download PNG</span>
            </button>

            <button
              onClick={handleShareBarcode}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white min-h-[44px] transition-colors border border-slate-700 shrink-0"
              title="Share Barcode"
              aria-label="Share Barcode"
            >
              <Share2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </div>

    </div>
  );
};
