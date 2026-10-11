import React, { useState, useRef, useEffect } from 'react';
import {
  renderBarcodeToCanvas,
  renderBarcodeToSvg,
  downloadBarcodePng,
  downloadBarcodeSvg,
  shareBarcode
} from '../utils/barcode.js';
import {
  Barcode as BarcodeIcon,
  Download,
  Share2,
  Copy,
  Check,
  Printer,
  Sliders,
  ArrowRight
} from 'lucide-react';

interface BarcodeViewProps {
  initialId?: string;
  onTrackId: (id: string) => void;
}

export const BarcodeView: React.FC<BarcodeViewProps> = ({ initialId = '', onTrackId }) => {
  const [barcodeValue, setBarcodeValue] = useState(initialId || '');
  const [barcodeHeight, setBarcodeHeight] = useState(80);
  const [barWidth, setBarWidth] = useState(2);
  const [showText, setShowText] = useState(true);
  const [copied, setCopied] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Sync initialId if it changes
  useEffect(() => {
    if (initialId) {
      setBarcodeValue(initialId);
    }
  }, [initialId]);

  // Re-render barcode on canvas and SVG when parameters change
  useEffect(() => {
    if (!barcodeValue.trim()) return;

    if (canvasRef.current) {
      renderBarcodeToCanvas(canvasRef.current, barcodeValue.trim(), {
        format: 'CODE128',
        width: barWidth,
        height: barcodeHeight,
        displayValue: showText,
        fontSize: 16,
        margin: 12,
        background: '#FFFFFF',
        lineColor: '#090D14'
      });
    }

    if (svgRef.current) {
      renderBarcodeToSvg(svgRef.current, barcodeValue.trim(), {
        format: 'CODE128',
        width: barWidth,
        height: barcodeHeight,
        displayValue: showText,
        fontSize: 16,
        margin: 12,
        background: '#FFFFFF',
        lineColor: '#090D14'
      });
    }
  }, [barcodeValue, barcodeHeight, barWidth, showText]);

  const handleCopy = async () => {
    if (!barcodeValue.trim()) return;
    try {
      await navigator.clipboard.writeText(barcodeValue.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {}
  };

  const handleDownloadPng = () => {
    if (canvasRef.current && barcodeValue.trim()) {
      downloadBarcodePng(canvasRef.current, `barcode-${barcodeValue.trim()}`);
    }
  };

  const handleDownloadSvg = () => {
    if (svgRef.current && barcodeValue.trim()) {
      downloadBarcodeSvg(svgRef.current, `barcode-${barcodeValue.trim()}`);
    }
  };

  const handleShare = async () => {
    if (canvasRef.current && barcodeValue.trim()) {
      const res = await shareBarcode(canvasRef.current, barcodeValue.trim());
      if (res.shared) {
        setShareToast(res.method === 'web-share' ? 'Shared successfully!' : 'ID copied to clipboard!');
        setTimeout(() => setShareToast(null), 2500);
      }
    }
  };

  const handlePrint = () => {
    if (barcodeValue.trim()) {
      window.print();
    }
  };

  const hasValue = Boolean(barcodeValue.trim());

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6 min-w-0">
      <div className="p-4 sm:p-8 rounded-3xl bg-[#111827] border border-slate-800 shadow-xl space-y-6 min-w-0">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
              <BarcodeIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-bold text-white truncate">
                Code 128 Barcode Generator
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Generate, export, and scan standard logistics barcodes
              </p>
            </div>
          </div>

          <button
            onClick={() => onTrackId(barcodeValue.trim())}
            disabled={!hasValue}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white text-xs font-bold transition-colors shadow-md shadow-blue-500/20 min-h-[44px]"
          >
            <span>Track This ID</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Value Input */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Barcode Content (Tracking / Parcel Identifier)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={barcodeValue}
              onChange={(e) => setBarcodeValue(e.target.value.toUpperCase())}
              placeholder="Scan or enter parcel tracking ID..."
              className="flex-1 px-4 py-3 rounded-xl bg-[#090D14] border border-slate-700 text-white font-mono font-bold text-sm sm:text-base focus:outline-none focus:border-blue-500 min-h-[48px]"
            />
            <button
              onClick={handleCopy}
              disabled={!hasValue}
              className="p-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 transition-colors shrink-0 min-h-[48px] min-w-[48px] flex items-center justify-center"
              title="Copy ID"
              aria-label="Copy ID"
            >
              {copied ? <Check className="w-5 h-5 text-emerald-400" /> : <Copy className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Display Barcode Stage */}
        <div className="p-4 sm:p-6 rounded-2xl bg-[#090D14] border border-slate-800 flex flex-col items-center justify-center space-y-4 min-w-0">
          {hasValue ? (
            <>
              <div className="p-3 sm:p-4 rounded-xl bg-white shadow-xl max-w-full overflow-x-auto flex items-center justify-center w-full">
                <canvas ref={canvasRef} className="max-w-full h-auto object-contain block mx-auto" />
                {/* Hidden SVG element for vector export */}
                <svg ref={svgRef} className="hidden" />
              </div>
              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                High-contrast Code 128 format ready for laser and optical barcode scanners
              </p>
            </>
          ) : (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">No Barcode Loaded</p>
              <p className="text-xs text-slate-500 max-w-sm">
                Scan a parcel with the camera scanner or enter an Ekart / Flipkart ID above to preview and export as Code 128 barcode.
              </p>
            </div>
          )}
        </div>

        {/* Toast Feedback */}
        {shareToast && (
          <div className="p-3 bg-emerald-950/80 border border-emerald-500/30 text-emerald-300 text-xs rounded-xl flex items-center justify-between">
            <span className="truncate">{shareToast}</span>
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          </div>
        )}

        {/* Export and Sharing Actions - Fully responsive grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            onClick={handleDownloadPng}
            disabled={!hasValue}
            className="flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white transition-colors border border-slate-700 min-h-[44px]"
          >
            <Download className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="truncate">PNG File</span>
          </button>

          <button
            onClick={handleDownloadSvg}
            disabled={!hasValue}
            className="flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white transition-colors border border-slate-700 min-h-[44px]"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">SVG Vector</span>
          </button>

          <button
            onClick={handleShare}
            disabled={!hasValue}
            className="flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white transition-colors border border-slate-700 min-h-[44px]"
          >
            <Share2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">Share</span>
          </button>

          <button
            onClick={handlePrint}
            disabled={!hasValue}
            className="flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white transition-colors border border-slate-700 min-h-[44px]"
          >
            <Printer className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <span className="truncate">Print</span>
          </button>
        </div>

        {/* Formatting Sliders */}
        <div className="pt-4 border-t border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            <Sliders className="w-3.5 h-3.5 text-blue-400" />
            <span>Barcode Customization Options</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <div className="flex justify-between text-slate-400">
                <span>Height:</span>
                <span className="font-mono text-white">{barcodeHeight}px</span>
              </div>
              <input
                type="range"
                min="40"
                max="140"
                value={barcodeHeight}
                onChange={(e) => setBarcodeHeight(Number(e.target.value))}
                className="w-full accent-blue-500 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-slate-400">
                <span>Bar Width:</span>
                <span className="font-mono text-white">{barWidth}px</span>
              </div>
              <input
                type="range"
                min="1"
                max="4"
                value={barWidth}
                onChange={(e) => setBarWidth(Number(e.target.value))}
                className="w-full accent-blue-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between sm:justify-start sm:gap-3 pt-2">
              <span className="text-slate-400">Show Text Label:</span>
              <button
                type="button"
                onClick={() => setShowText(!showText)}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 relative shrink-0 ${
                  showText ? 'bg-blue-600' : 'bg-slate-700'
                }`}
                aria-label="Toggle Text Label"
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    showText ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
