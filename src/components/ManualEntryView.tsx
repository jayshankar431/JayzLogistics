import React, { useState } from 'react';
import { validateTrackingId } from '../server/trackingService.js';
import {
  Keyboard,
  ClipboardPaste,
  ArrowRight,
  CheckCircle,
  AlertCircle,
  Info,
  Barcode
} from 'lucide-react';

interface ManualEntryViewProps {
  onTrack: (trackingId: string, format?: string) => void;
}

export const ManualEntryView: React.FC<ManualEntryViewProps> = ({ onTrack }) => {
  const [inputValue, setInputValue] = useState('');
  const [touched, setTouched] = useState(false);

  const validation = validateTrackingId(inputValue);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setInputValue(text.trim().toUpperCase());
        setTouched(true);
      }
    } catch (_) {}
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (validation.valid && validation.normalizedId) {
      onTrack(validation.normalizedId, 'MANUAL');
    }
  };

  const handleExampleSelect = (sampleId: string) => {
    setInputValue(sampleId);
    setTouched(true);
  };

  const sampleFormats = [
    { label: 'Ekart Standard AWB', id: 'FMPC1234567890', desc: 'Standard Flipkart shipment code' },
    { label: 'Ekart Prepaid Express', id: 'FMPP9876543210', desc: 'Prepaid express parcel ID' },
    { label: 'Flipkart Order ID', id: 'OD123456789012345000', desc: 'Direct Flipkart order reference' },
    { label: 'Ekart Logistics AWB', id: 'MPLK8765432109', desc: 'National logistics waybill' }
  ];

  return (
    <div className="w-full max-w-2xl mx-auto space-y-6 min-w-0">
      <div className="p-4 sm:p-8 rounded-3xl bg-[#111827] border border-slate-800 shadow-xl space-y-6 min-w-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
            <Keyboard className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold text-white truncate">
              Manual Parcel Identifier Entry
            </h2>
            <p className="text-xs text-slate-400 truncate">
              Type or paste your Flipkart Order ID or Ekart Tracking Number
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
              Tracking / Order ID
            </label>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value.toUpperCase());
                    setTouched(true);
                  }}
                  placeholder="e.g. FMPC1234567890 or OD1234567890..."
                  className="w-full px-4 py-3 rounded-2xl bg-[#090D14] border border-slate-700/80 text-white font-mono font-semibold text-sm sm:text-base focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-600 min-h-[48px]"
                />
              </div>

              <button
                type="button"
                onClick={handlePaste}
                className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shrink-0 min-h-[48px] border border-slate-700"
                title="Paste from clipboard"
              >
                <ClipboardPaste className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Paste ID</span>
              </button>
            </div>

            {/* Validation Indicator */}
            {touched && inputValue.length > 0 && (
              <div className="flex items-center gap-2 pt-1 text-xs">
                {validation.valid ? (
                  <div className="flex items-center gap-1.5 text-emerald-400 min-w-0">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    <span className="font-medium break-words">
                      Valid identifier ({validation.type.replace(/_/g, ' ')})
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-rose-400 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="break-words">{validation.reason || 'Invalid format'}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={!validation.valid || !validation.normalizedId}
            className="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white font-bold text-sm shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 min-h-[48px] transition-all"
          >
            <Barcode className="w-4 h-4 shrink-0" />
            <span>Track Parcel</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </form>

        {/* Format Hints / Quick Example Chips */}
        <div className="pt-4 border-t border-slate-800 space-y-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="font-semibold uppercase tracking-wider text-[11px]">
              Common Logistics Identifier Formats:
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {sampleFormats.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => handleExampleSelect(fmt.id)}
                className="p-3 rounded-xl bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 hover:border-slate-700 text-left transition-colors group min-w-0"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200 group-hover:text-blue-400 transition-colors truncate">
                    {fmt.label}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono shrink-0 ml-1">Select</span>
                </div>
                <div className="text-[11px] font-mono text-cyan-400/90 font-medium break-all">
                  {fmt.id}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {fmt.desc}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
