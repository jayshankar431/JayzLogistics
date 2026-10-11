import React, { useState, useEffect } from 'react';
import {
  Download,
  Smartphone,
  Share2,
  MoreVertical,
  X,
  CheckCircle2,
  Sparkles,
  ArrowRight
} from 'lucide-react';

interface InstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  deferredInstallPrompt: any;
  onTriggerInstall: () => void;
}

export const InstallModal: React.FC<InstallModalProps> = ({
  isOpen,
  onClose,
  deferredInstallPrompt,
  onTriggerInstall
}) => {
  const [platform, setPlatform] = useState<'android' | 'ios' | 'other'>('android');
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
      if (isIos) {
        setPlatform('ios');
      } else {
        setPlatform('android');
      }

      if (
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as any).standalone === true
      ) {
        setIsStandalone(true);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full sm:max-w-md bg-[#111827] border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 space-y-5 animate-in slide-in-from-bottom duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-400 p-0.5 shadow-md shadow-blue-500/25 flex items-center justify-center shrink-0">
              <div className="w-full h-full bg-[#090D14] rounded-[14px] flex items-center justify-center">
                <Smartphone className="w-5 h-5 text-cyan-400" />
              </div>
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">
                Install FlipTrack App
              </h3>
              <p className="text-xs text-slate-400">
                React Native style standalone web app
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Standalone status if already installed */}
        {isStandalone ? (
          <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>App is already installed and running in full-screen standalone mode!</span>
          </div>
        ) : (
          <>
            {/* Direct 1-Click Install Button if browser prompt is ready */}
            {deferredInstallPrompt ? (
              <div className="p-4 rounded-2xl bg-blue-950/40 border border-blue-500/30 space-y-3">
                <div className="flex items-center gap-2 text-cyan-400 text-xs font-semibold">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>1-Click Native App Installation Ready</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Install FlipTrack directly to your phone's home screen with camera access and zero lag.
                </p>
                <button
                  onClick={() => {
                    onTriggerInstall();
                    onClose();
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25 transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Install App Now</span>
                  <ArrowRight className="w-4 h-4 ml-auto" />
                </button>
              </div>
            ) : null}

            {/* Platform Selector */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
              <button
                onClick={() => setPlatform('android')}
                className={`py-2 rounded-lg font-semibold transition-all ${
                  platform === 'android'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Android / Chrome
              </button>
              <button
                onClick={() => setPlatform('ios')}
                className={`py-2 rounded-lg font-semibold transition-all ${
                  platform === 'ios'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                iPhone / Safari
              </button>
            </div>

            {/* Step-by-Step Instructions */}
            <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs space-y-3">
              {platform === 'android' ? (
                <div className="space-y-2.5">
                  <p className="font-semibold text-white flex items-center gap-1.5">
                    <MoreVertical className="w-4 h-4 text-cyan-400" />
                    <span>How to Install on Android:</span>
                  </p>
                  <ol className="space-y-2 text-slate-300 list-decimal list-inside leading-relaxed text-[11px]">
                    <li>
                      Browser ke top-right corner me <strong>3 dots (⋮)</strong> menu par tap karein.
                    </li>
                    <li>
                      List me se <strong>"Install app"</strong> ya <strong>"Add to Home screen"</strong> select karein.
                    </li>
                    <li>
                      Prompt aane par <strong>"Install"</strong> dabayein. App aapke phone me install ho jayegi!
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="font-semibold text-white flex items-center gap-1.5">
                    <Share2 className="w-4 h-4 text-cyan-400" />
                    <span>How to Install on iPhone / iPad:</span>
                  </p>
                  <ol className="space-y-2 text-slate-300 list-decimal list-inside leading-relaxed text-[11px]">
                    <li>
                      Safari browser ke bottom bar me <strong>Share button (⎋)</strong> par tap karein.
                    </li>
                    <li>
                      Menu me neeche scroll karke <strong>"Add to Home Screen" (+)</strong> select karein.
                    </li>
                    <li>
                      Top-right corner me <strong>"Add"</strong> dabayein. App home screen par aa jayegi!
                    </li>
                  </ol>
                </div>
              )}
            </div>
          </>
        )}

        {/* Footer Close */}
        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
};
