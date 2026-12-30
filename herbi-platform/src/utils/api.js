/**
 * Herbi Platform — Centralized API Client
 * All backend communication flows through here for consistent error handling
 * and connection status tracking.
 */

const ENV_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
// Production builds served by the backend use same-origin; local dev targets :8000.
const API_BASE = ENV_API_BASE || (import.meta.env.DEV ? 'http://localhost:8000' : window.location.origin);

// ─── Connection Status Tracking ───────────────────────────────────────
let _connectionStatus = 'checking'; // 'connected' | 'disconnected' | 'error' | 'checking'
const _statusListeners = new Set();

function _setStatus(status) {
  if (_connectionStatus !== status) {
    _connectionStatus = status;
    _statusListeners.forEach(cb => cb(status));
  }
}

export function getConnectionStatus() {
  return _connectionStatus;
}

export function onConnectionChange(callback) {
  _statusListeners.add(callback);
  return () => _statusListeners.delete(callback);
}

// ─── Core Fetch Wrapper ───────────────────────────────────────────────
async function apiFetch(endpoint, options = {}) {
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      signal: options.signal || AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `HTTP ${res.status}`);
    }
    _setStatus('connected');
    return await res.json();
  } catch (err) {
    if (err.name === 'AbortError' || err.name === 'TimeoutError') {
      _setStatus('disconnected');
    } else {
      _setStatus('error');
    }
    throw err;
  }
}

// ─── Health Check (auto-runs on import) ───────────────────────────────
export async function checkHealth() {
  try {
    const data = await apiFetch('/api/health');
    _setStatus('connected');
    return data;
  } catch {
    try {
      await apiFetch('/');
      _setStatus('connected');
      return { status: 'ok' };
    } catch {
      _setStatus('disconnected');
      return null;
    }
  }
}

// Auto-check on load
checkHealth();

// ─── Data Fetching ────────────────────────────────────────────────────

export async function fetchPlants() {
  const data = await apiFetch('/api/plants');
  return data.plants || [];
}

export async function fetchHistory() {
  const data = await apiFetch('/api/plants/history');
  return data.history || [];
}

export async function fetchTimeline() {
  const data = await apiFetch('/api/plants/timeline');
  return data.timeline || [];
}

export async function fetchEnvironment() {
  const data = await apiFetch('/api/environment');
  return data.environment || null;
}

export async function fetchStress() {
  // Full analysis payload: { stress_propagation, source, diagnosis, ... }
  return await apiFetch('/api/analysis/stress');
}

export async function fetchGrowthForecast(days = 7) {
  return await apiFetch(`/api/analysis/growth?days=${encodeURIComponent(days)}`);
}

export async function fetchCare() {
  const data = await apiFetch('/api/plants/care');
  return data.care_recommendations || [];
}

export async function fetchUsers() {
  const data = await apiFetch('/api/community/users');
  return data.users || [];
}

export async function fetchBadges() {
  const data = await apiFetch('/api/gamification/badges');
  return data.badges || [];
}

export async function fetchLatestGraph() {
  return await apiFetch('/api/plants/graph/latest');
}

export async function fetchLatestCamera() {
  return await apiFetch('/api/plants/camera/latest');
}

export async function fetchModelInfo() {
  return await apiFetch('/api/model/info');
}

// ─── Actions ──────────────────────────────────────────────────────────

export async function processImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  return await apiFetch('/api/process-image', {
    method: 'POST',
    body: formData,
    signal: AbortSignal.timeout(30000),
  });
}

export async function detectObjects(file) {
  const formData = new FormData();
  formData.append('file', file);
  return await apiFetch('/api/detect', {
    method: 'POST',
    body: formData,
    signal: AbortSignal.timeout(30000),
  });
}

export async function sendChat(message, history = []) {
  return await apiFetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history }),
    signal: AbortSignal.timeout(45000),
  });
}

export { API_BASE };
