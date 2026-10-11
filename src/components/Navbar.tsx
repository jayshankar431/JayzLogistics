import React from 'react';
import { AppTab } from '../types/index.js';
import {
  Scan,
  Keyboard,
  History,
  Barcode as BarcodeIcon,
  Settings,
  Volume2,
  VolumeX,
  Download,
  Package
} from 'lucide-react';

interface NavbarProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onGoHome: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  deferredInstallPrompt: any;
  onInstallApp: () => void;
  historyCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  onGoHome,
  soundEnabled,
  onToggleSound,
  deferredInstallPrompt,
  onInstallApp,
  historyCount
}) => {
  const navItems: {
    id: AppTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'scanner', label: 'Scan & Track', shortLabel: 'Scan', icon: Scan },
    { id: 'manual', label: 'Manual Entry', shortLabel: 'Manual', icon: Keyboard },
    { id: 'history', label: 'Scan History', shortLabel: 'History', icon: History, badge: historyCount },
    { id: 'barcode', label: 'Generated Barcode', shortLabel: 'Barcode', icon: BarcodeIcon },
    { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings }
  ];

  return (
    <>
      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-800/80 bg-[#090D14]/95 backdrop-blur-xl pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2 min-w-0">
            {/* Brand Heading - Responsive & shrink-safe - Tap anywhere on header brand to go to home screen */}
            <div 
              onClick={onGoHome}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onGoHome();
                }
              }}
              title="Home screen par jaayein / Go to Home"
              className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 cursor-pointer group select-none active:opacity-80 transition-opacity"
            >
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 p-0.5 shadow-md shadow-blue-500/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <div className="w-full h-full bg-[#111827] rounded-[10px] flex items-center justify-center">
                  <Package className="w-4 h-4 sm:w-5 sm:h-5 text-blue-400 group-hover:text-cyan-300 transition-colors" />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h1 className="text-xs sm:text-base md:text-lg font-bold tracking-tight text-white truncate group-hover:text-blue-400 transition-colors">
                    Flipkart Order Tracking
                  </h1>
                </div>
                <p className="text-[10px] sm:text-[11px] text-slate-400 hidden sm:block truncate">
                  Barcode Scanner & Real-Time Shipment Interface
                </p>
              </div>
            </div>

            {/* Desktop Nav Tabs (Hidden on mobile) */}
            <nav className="hidden lg:flex items-center space-x-1 shrink-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    className={`relative flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 min-h-[40px] ${
                      isActive
                        ? 'bg-blue-600/15 text-blue-400 border border-blue-500/30 shadow-sm shadow-blue-500/10'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-blue-400' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right Action Icons (Install App & Sound Toggle) */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {deferredInstallPrompt && (
                <button
                  onClick={onInstallApp}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/20 transition-colors min-h-[36px]"
                  title="Install App"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install</span>
                </button>
              )}

              {/* Sound Toggle - Minimum 44px touch target on mobile */}
              <button
                onClick={onToggleSound}
                aria-label={soundEnabled ? 'Mute scanner audio' : 'Unmute scanner audio'}
                className={`p-2.5 sm:p-2 rounded-xl border transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center ${
                  soundEnabled
                    ? 'bg-slate-800/80 border-slate-700/80 text-blue-400 hover:bg-slate-800'
                    : 'bg-slate-900/80 border-slate-800/80 text-slate-500 hover:bg-slate-800/60'
                }`}
                title={soundEnabled ? 'Sound is ON' : 'Sound is OFF'}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation Bar (Thumb-friendly & safe-area compliant) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-[#090D14]/95 backdrop-blur-2xl border-t border-slate-800/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.6)]"
      >
        <div className="grid grid-cols-5 h-16 max-w-md mx-auto px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 sm:gap-1 w-full h-full min-h-[56px] relative px-0.5 transition-colors ${
                  isActive ? 'text-blue-400 font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'text-blue-400 scale-110' : 'text-slate-400'} transition-transform`} />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 px-1 min-w-[14px] h-[14px] rounded-full text-[9px] font-mono bg-blue-600 text-white flex items-center justify-center font-bold">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[9px] sm:text-[10px] tracking-tight leading-tight truncate max-w-full px-0.5">
                  {item.shortLabel}
                </span>
                {isActive && (
                  <div className="absolute top-0 inset-x-1 sm:inset-x-2 h-0.5 bg-blue-500 rounded-full shadow-[0_0_8px_#3b82f6]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
