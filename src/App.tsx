/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { AppTab, AppSettings, ScanHistoryItem, TrackingResult } from './types/index.js';
import {
  loadSettings,
  saveSettings,
  loadHistory,
  saveHistoryItem,
  deleteHistoryItem,
  clearAllHistory,
  saveActiveSession,
  getActiveSession
} from './utils/storage.js';
import { playSuccessSound, playErrorSound, triggerHaptic } from './utils/sound.js';
import { fetchTrackingInfo } from './services/trackingApiClient.js';
import { Navbar } from './components/Navbar.js';
import { ScannerView } from './components/ScannerView.js';
import { ManualEntryView } from './components/ManualEntryView.js';
import { HistoryView } from './components/HistoryView.js';
import { BarcodeView } from './components/BarcodeView.js';
import { SettingsView } from './components/SettingsView.js';
import { TrackingResultsView } from './components/TrackingResultsView.js';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('scanner');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [history, setHistory] = useState<ScanHistoryItem[]>(loadHistory);

  // Active tracking state
  const [activeTrackingResult, setActiveTrackingResult] = useState<TrackingResult | null>(null);
  const [isTrackingLoading, setIsTrackingLoading] = useState(false);
  const [selectedBarcodeId, setSelectedBarcodeId] = useState<string>('');
  const [cameraTrigger, setCameraTrigger] = useState(0);

  // PWA Install prompt state
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);

  // Register service worker and listen for PWA install prompt
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch((err) => {
          console.debug('ServiceWorker registration error:', err);
        });
      });
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  // Primary Initiate Tracking Action
  const handleInitiateTracking = useCallback(
    async (rawId: string, format = 'CODE_128') => {
      const id = rawId.trim().toUpperCase();
      if (!id) return;

      setSelectedBarcodeId(id);
      saveActiveSession(id);

      // Save into history
      const updatedHistory = saveHistoryItem({
        trackingId: id,
        format,
        lastStatus: 'PENDING'
      });
      setHistory(updatedHistory);

      setIsTrackingLoading(true);
      setActiveTrackingResult(null);

      // Trigger audio & haptic feedback
      playSuccessSound(settings.soundEnabled);
      triggerHaptic(settings.vibrationEnabled, 40);

      try {
        const result = await fetchTrackingInfo(id);
        setActiveTrackingResult(result);

        if (!result.success || result.status === 'NOT FOUND' || result.status === 'UNKNOWN') {
          playErrorSound(settings.soundEnabled);
        }

        // Refresh local history list to reflect latest status
        setHistory(loadHistory());
      } catch (err) {
        console.error('Tracking query error:', err);
        playErrorSound(settings.soundEnabled);
      } finally {
        setIsTrackingLoading(false);
      }
    },
    [settings.soundEnabled, settings.vibrationEnabled]
  );

  // Session restoration on initial load
  useEffect(() => {
    const savedId = getActiveSession();
    if (savedId) {
      handleInitiateTracking(savedId, 'SESSION_RESTORE');
    }
  }, [handleInitiateTracking]);

  // Update settings helper
  const handleUpdateSettings = (newSettings: Partial<AppSettings>) => {
    const updated = { ...settings, ...newSettings };
    setSettings(updated);
    saveSettings(updated);
  };

  // Toggle sound
  const handleToggleSound = () => {
    handleUpdateSettings({ soundEnabled: !settings.soundEnabled });
  };

  // Trigger PWA install prompt
  const handleInstallApp = async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredInstallPrompt(null);
    }
  };

  // Handle re-track from History
  const handleSelectHistoryItem = (item: ScanHistoryItem) => {
    setActiveTab('scanner');
    handleInitiateTracking(item.trackingId, item.format);
  };

  // Delete history item
  const handleDeleteHistoryItem = (id: string) => {
    const updated = deleteHistoryItem(id);
    setHistory(updated);
  };

  // Clear all history
  const handleClearAllHistory = () => {
    clearAllHistory();
    setHistory([]);
    setActiveTrackingResult(null);
    saveActiveSession(null);
  };

  // Clear all data (history + reset settings)
  const handleClearAllData = () => {
    clearAllHistory();
    setHistory([]);
    setActiveTrackingResult(null);
    saveActiveSession(null);
    localStorage.clear();
    sessionStorage.clear();
    setSettings(loadSettings());
  };

  // Reset to scanner view / go home
  const handleResetScanner = (autoStartCamera = false) => {
    setActiveTrackingResult(null);
    saveActiveSession(null);
    setActiveTab('scanner');
    if (autoStartCamera) {
      setCameraTrigger((prev) => prev + 1);
    }
  };

  const handleGoHome = () => {
    handleResetScanner(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#090D14] text-[#F3F4F6] selection:bg-blue-600 selection:text-white relative overflow-x-hidden w-full max-w-full">
      {/* Background ambient lighting effects */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -right-40 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl" />
      </div>

      {/* Main Navigation Header - Header tap takes user back to Home screen */}
      <Navbar
        activeTab={activeTab}
        onTabChange={(tab) => {
          if (tab === 'scanner') {
            handleResetScanner(true);
          } else {
            setActiveTab(tab);
          }
        }}
        onGoHome={handleGoHome}
        soundEnabled={settings.soundEnabled}
        onToggleSound={handleToggleSound}
        deferredInstallPrompt={deferredInstallPrompt}
        onInstallApp={handleInstallApp}
        historyCount={history.length}
      />

      {/* Main Content Viewport - pb-24 ensures space above mobile bottom navigation bar */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6 pb-28 lg:pb-8 z-10 min-w-0">
        {/* If on Scanner tab and we have an active or loading tracking result, render the prominent Results View */}
        {activeTab === 'scanner' && (activeTrackingResult || isTrackingLoading) ? (
          <TrackingResultsView
            result={activeTrackingResult}
            isLoading={isTrackingLoading}
            onRefresh={() => {
              if (activeTrackingResult?.trackingId) {
                handleInitiateTracking(activeTrackingResult.trackingId);
              }
            }}
            onRescan={() => handleResetScanner(true)}
            onBack={() => handleResetScanner(false)}
          />
        ) : activeTab === 'scanner' ? (
          <ScannerView
            onScanComplete={(id, format) => handleInitiateTracking(id, format)}
            onPlaySuccess={() => {
              playSuccessSound(settings.soundEnabled);
              triggerHaptic(settings.vibrationEnabled, 50);
            }}
            onPlayError={() => {
              playErrorSound(settings.soundEnabled);
              triggerHaptic(settings.vibrationEnabled, [50, 50, 50]);
            }}
            preferredCamera={settings.preferredCamera}
            autoTrackOnScan={settings.autoTrackOnScan}
            soundEnabled={settings.soundEnabled}
            onToggleSound={handleToggleSound}
            startCameraTrigger={cameraTrigger}
          />
        ) : null}

        {/* Tab 2: Manual Entry View */}
        {activeTab === 'manual' && (
          <ManualEntryView
            onTrack={(id, format) => {
              setActiveTab('scanner');
              handleInitiateTracking(id, format);
            }}
          />
        )}

        {/* Tab 3: Scan History View */}
        {activeTab === 'history' && (
          <HistoryView
            history={history}
            onSelectHistoryItem={handleSelectHistoryItem}
            onDeleteItem={handleDeleteHistoryItem}
            onClearAll={handleClearAllHistory}
          />
        )}

        {/* Tab 4: Generated Barcode View */}
        {activeTab === 'barcode' && (
          <BarcodeView
            initialId={activeTrackingResult?.trackingId || selectedBarcodeId}
            onTrackId={(id) => {
              setActiveTab('scanner');
              handleInitiateTracking(id, 'CODE_128');
            }}
          />
        )}

        {/* Tab 5: Settings View */}
        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onClearAllData={handleClearAllData}
          />
        )}
      </main>
    </div>
  );
}
