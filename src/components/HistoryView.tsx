import React, { useState } from 'react';
import { ScanHistoryItem } from '../types/index.js';
import {
  History,
  Trash2,
  Search,
  Copy,
  Check,
  Barcode,
  Clock,
  ArrowRight,
  AlertTriangle
} from 'lucide-react';

interface HistoryViewProps {
  history: ScanHistoryItem[];
  onSelectHistoryItem: (item: ScanHistoryItem) => void;
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onSelectHistoryItem,
  onDeleteItem,
  onClearAll
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredHistory = history.filter((item) =>
    item.trackingId.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (item.lastStatus && item.lastStatus.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleCopy = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (_) {}
  };

  const getStatusBadge = (status?: string) => {
    if (!status) return null;
    const clean = status.toUpperCase();

    if (clean.includes('DELIVERED')) {
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    }
    if (clean.includes('OUT FOR DELIVERY')) {
      return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    }
    if (clean.includes('TRANSIT') || clean.includes('SHIPPED')) {
      return 'bg-blue-500/10 text-blue-400 border-blue-500/30';
    }
    if (clean.includes('RTO') || clean.includes('RETURN')) {
      return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    }
    return 'bg-slate-800 text-slate-300 border-slate-700';
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 min-w-0">
      <div className="p-4 sm:p-6 rounded-3xl bg-[#111827] border border-slate-800 shadow-xl space-y-6 min-w-0">
        {/* Header & Clear Actions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-bold text-white truncate">
                Scan & Tracking History
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {history.length} {history.length === 1 ? 'record' : 'records'} saved locally
              </p>
            </div>
          </div>

          {history.length > 0 && (
            <button
              onClick={() => setShowClearConfirm(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 bg-rose-950/30 border border-rose-800/40 hover:bg-rose-900/30 transition-colors min-h-[44px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear History</span>
            </button>
          )}
        </div>

        {/* Search input */}
        {history.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by tracking number or status..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#090D14] border border-slate-700 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 min-h-[44px]"
            />
          </div>
        )}

        {/* History List */}
        {history.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-slate-800/60 mx-auto flex items-center justify-center text-slate-400">
              <Barcode className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-bold text-white">No parcel scans yet</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
              Scan a barcode or enter an ID manually to keep a log of your tracked shipments here.
            </p>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No history records match "{searchQuery}"
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredHistory.map((item) => (
              <div
                key={item.id}
                onClick={() => onSelectHistoryItem(item)}
                className="p-3.5 sm:p-4 rounded-2xl bg-slate-900/70 hover:bg-slate-800/70 border border-slate-800 hover:border-blue-500/30 cursor-pointer transition-all flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 group min-w-0"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-slate-800 text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Barcode className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs sm:text-sm text-white group-hover:text-blue-400 transition-colors break-all">
                        {item.trackingId}
                      </span>
                      <button
                        onClick={(e) => handleCopy(item.trackingId, e)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 transition-colors shrink-0 min-h-[36px] min-w-[36px] flex items-center justify-center"
                        title="Copy Tracking ID"
                        aria-label="Copy Tracking ID"
                      >
                        {copiedId === item.trackingId ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] text-slate-400 mt-0.5">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{new Date(item.timestamp).toLocaleDateString()}</span>
                      <span>•</span>
                      <span className="font-mono">{item.format || 'CODE_128'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-between sm:justify-end border-t border-slate-800/60 sm:border-0 pt-2 sm:pt-0 shrink-0">
                  {item.lastStatus && (
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold border uppercase shrink-0 truncate max-w-[140px] ${getStatusBadge(
                        item.lastStatus
                      )}`}
                    >
                      {item.lastStatus}
                    </span>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteItem(item.id);
                      }}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                      title="Delete Record"
                      aria-label="Delete Record"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <div className="p-2 text-slate-400 group-hover:text-blue-400 transition-colors hidden sm:block">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Clear History Confirmation Modal - Safe mobile dialog */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="p-5 sm:p-6 rounded-3xl bg-[#111827] border border-slate-700 max-w-sm w-[92%] space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-400 border border-rose-500/20 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-white">Clear All History?</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                This will permanently delete all {history.length} saved tracking logs from your browser.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors min-h-[44px]"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onClearAll();
                  setShowClearConfirm(false);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors shadow-lg shadow-rose-600/20 min-h-[44px]"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
