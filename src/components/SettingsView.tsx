import React from 'react';
import { AppSettings } from '../types/index.js';
import { playSuccessSound } from '../utils/sound.js';
import {
  Settings as SettingsIcon,
  Volume2,
  Vibrate,
  Zap,
  Camera,
  Trash2,
  Server,
  CheckCircle
} from 'lucide-react';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onClearAllData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onClearAllData
}) => {
  const handleTestSound = () => {
    playSuccessSound(true);
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6 min-w-0">
      <div className="p-4 sm:p-8 rounded-3xl bg-[#111827] border border-slate-800 shadow-xl space-y-6 sm:space-y-8 min-w-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
            <SettingsIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold text-white truncate">
              Application Preferences & Config
            </h2>
            <p className="text-xs text-slate-400 truncate">
              Customize scanner behavior, sensory feedback, and tracking
            </p>
          </div>
        </div>

        {/* Audio and Haptics Settings */}
        <div className="space-y-3 sm:space-y-4">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Scanner Feedback
          </h3>

          <div className="divide-y divide-slate-800 rounded-2xl bg-[#090D14] border border-slate-800/80">
            {/* Sound Toggle - Responsive flex layout */}
            <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                <Volume2 className="w-5 h-5 text-blue-400 shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-white">Audio Chime on Scan</div>
                  <div className="text-xs text-slate-400 leading-relaxed">
                    Play synthesized affirmative tone when a parcel barcode is detected
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 self-end sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={handleTestSound}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 min-h-[36px] transition-colors"
                >
                  Test Beep
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                  className={`w-11 h-6 rounded-full transition-colors p-0.5 relative shrink-0 ${
                    settings.soundEnabled ? 'bg-blue-600' : 'bg-slate-700'
                  }`}
                  aria-label="Toggle Sound"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      settings.soundEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Vibration Toggle */}
            <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                <Vibrate className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-white">Haptic Vibration</div>
                  <div className="text-xs text-slate-400 leading-relaxed">
                    Vibrate phone gently on barcode detection (mobile devices)
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onUpdateSettings({ vibrationEnabled: !settings.vibrationEnabled })}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 relative shrink-0 self-end sm:self-auto ${
                  settings.vibrationEnabled ? 'bg-blue-600' : 'bg-slate-700'
                }`}
                aria-label="Toggle Vibration"
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.vibrationEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Auto Track Toggle */}
            <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                <Zap className="w-5 h-5 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-white">Auto-Track After Valid Scan</div>
                  <div className="text-xs text-slate-400 leading-relaxed">
                    Instantly load shipment timeline without requiring a second tap
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onUpdateSettings({ autoTrackOnScan: !settings.autoTrackOnScan })}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 relative shrink-0 self-end sm:self-auto ${
                  settings.autoTrackOnScan ? 'bg-blue-600' : 'bg-slate-700'
                }`}
                aria-label="Toggle Auto-Track"
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.autoTrackOnScan ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Camera Preferences - Responsive flex layout */}
        <div className="space-y-3 sm:space-y-4">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Hardware Camera Configuration
          </h3>

          <div className="p-3.5 sm:p-4 rounded-2xl bg-[#090D14] border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              <Camera className="w-5 h-5 text-blue-400 shrink-0 mt-0.5 sm:mt-0" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-white">Default Camera Lens</div>
                <div className="text-xs text-slate-400 leading-relaxed">
                  Select which camera starts automatically when opening scanner
                </div>
              </div>
            </div>

            <select
              value={settings.preferredCamera}
              onChange={(e) =>
                onUpdateSettings({ preferredCamera: e.target.value as 'environment' | 'user' })
              }
              className="w-full sm:w-auto px-3 py-2 rounded-xl bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold focus:outline-none focus:border-blue-500 min-h-[40px]"
            >
              <option value="environment">Back / Rear Camera</option>
              <option value="user">Front / Selfie Camera</option>
            </select>
          </div>
        </div>

        {/* Real Backend Verification Information - Zero API Keys */}
        <div className="p-4 sm:p-5 rounded-2xl bg-blue-950/20 border border-blue-800/30 space-y-2.5 sm:space-y-3 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-400 uppercase tracking-wider">
            <Server className="w-4 h-4 shrink-0" />
            <span className="truncate">Official Carrier Tracking Source — Zero API Keys</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed break-words">
            The application executes server-side queries via <code>/api/track/:id</code> directly against official public Ekart Logistics web endpoints. All barcode scanning, OCR text recognition, Code 128 rendering, and exports operate 100% locally in your browser with zero external API keys or paid subscriptions.
          </p>
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="break-words">Zero API keys • Direct official public courier endpoints • Zero fabricated data</span>
          </div>
        </div>

        {/* Clear Data & Reset */}
        <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white">Reset Local App Data</div>
            <div className="text-xs text-slate-400 leading-relaxed">
              Clear all saved history, preferences, and cached session keys
            </div>
          </div>

          <button
            onClick={onClearAllData}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 bg-rose-950/30 border border-rose-800/50 hover:bg-rose-900/30 min-h-[44px] transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear App Data</span>
          </button>
        </div>
      </div>
    </div>
  );
};
