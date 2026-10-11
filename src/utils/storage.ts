import { AppSettings, ScanHistoryItem, TrackingStatus } from '../types/index.js';

const SETTINGS_KEY = 'fliptrack_settings_v1';
const HISTORY_KEY = 'fliptrack_history_v1';
const ACTIVE_SESSION_KEY = 'fliptrack_session_active_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  soundEnabled: true,
  vibrationEnabled: true,
  autoTrackOnScan: true,
  preferredCamera: 'environment',
  continuousScan: false,
  barcodeFormat: 'CODE128'
};

export function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (e) {
    console.error('Failed to load settings:', e);
  }
  return DEFAULT_SETTINGS;
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {
    console.error('Failed to save settings:', e);
  }
}

export function loadHistory(): ScanHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Failed to load history:', e);
  }
  return [];
}

export function saveHistoryItem(item: {
  trackingId: string;
  format?: string;
  lastStatus?: TrackingStatus;
}): ScanHistoryItem[] {
  const current = loadHistory();
  const normalized = item.trackingId.trim().toUpperCase();

  // Deduplicate: remove existing entry with same trackingId so new one moves to top
  const filtered = current.filter((h) => h.trackingId !== normalized);

  const newItem: ScanHistoryItem = {
    id: `scan-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    trackingId: normalized,
    format: item.format || 'CODE_128',
    timestamp: Date.now(),
    lastStatus: item.lastStatus || 'PENDING',
    lastUpdated: new Date().toISOString()
  };

  const updated = [newItem, ...filtered].slice(0, 100); // keep max 100 items

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to save history item:', e);
    }
  }

  return updated;
}

export function updateHistoryItemStatus(trackingId: string, status: TrackingStatus): void {
  const current = loadHistory();
  const normalized = trackingId.trim().toUpperCase();
  const updated = current.map((item) => {
    if (item.trackingId === normalized) {
      return { ...item, lastStatus: status, lastUpdated: new Date().toISOString() };
    }
    return item;
  });

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to update history item:', e);
    }
  }
}

export function deleteHistoryItem(id: string): ScanHistoryItem[] {
  const current = loadHistory();
  const updated = current.filter((item) => item.id !== id);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to delete history item:', e);
    }
  }
  return updated;
}

export function clearAllHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch (e) {
    console.error('Failed to clear history:', e);
  }
}

export function saveActiveSession(trackingId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (trackingId) {
      sessionStorage.setItem(ACTIVE_SESSION_KEY, trackingId);
    } else {
      sessionStorage.removeItem(ACTIVE_SESSION_KEY);
    }
  } catch (e) {
    console.error('Failed to save active session:', e);
  }
}

export function getActiveSession(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(ACTIVE_SESSION_KEY);
  } catch (e) {
    return null;
  }
}
