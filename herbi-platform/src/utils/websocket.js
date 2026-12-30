/**
 * Herbi Platform — WebSocket Live Connection Manager
 * Handles real-time streaming with auto-reconnect and exponential backoff.
 */

import { API_BASE } from './api';

const WS_URL = `${API_BASE.replace(/^http/i, 'ws')}/ws/live`;

/**
 * Create a managed WebSocket connection to the Herbi backend.
 * @param {Object} options
 * @param {Function} options.onMessage - Called with parsed JSON data on each message
 * @param {Function} options.onStatusChange - Called with 'connected' | 'disconnected' | 'reconnecting' | 'error'
 * @returns {{ send: Function, close: Function, getStatus: Function }}
 */
export function createLiveSocket({ onMessage, onStatusChange } = {}) {
  let ws = null;
  let reconnectTimer = null;
  let retryCount = 0;
  let intentionallyClosed = false;

  const MAX_RETRIES = 15;
  const BASE_DELAY = 1000;
  const MAX_DELAY = 30000;

  function connect() {
    if (intentionallyClosed) return;

    try {
      ws = new WebSocket(WS_URL);

      ws.onopen = () => {
        retryCount = 0;
        onStatusChange?.('connected');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          onMessage?.(data);
        } catch (e) {
          console.warn('[Herbi WS] Failed to parse message:', e);
        }
      };

      ws.onclose = (event) => {
        if (!intentionallyClosed) {
          onStatusChange?.('disconnected');
          scheduleReconnect();
        }
      };

      ws.onerror = (err) => {
        console.warn('[Herbi WS] Connection error');
        onStatusChange?.('error');
      };
    } catch (e) {
      console.warn('[Herbi WS] Failed to create socket:', e);
      onStatusChange?.('error');
      scheduleReconnect();
    }
  }

  function scheduleReconnect() {
    if (intentionallyClosed || retryCount >= MAX_RETRIES) {
      if (retryCount >= MAX_RETRIES) {
        console.warn('[Herbi WS] Max retries reached, giving up');
        onStatusChange?.('error');
      }
      return;
    }

    const delay = Math.min(BASE_DELAY * Math.pow(2, retryCount), MAX_DELAY);
    retryCount++;
    onStatusChange?.('reconnecting');
    reconnectTimer = setTimeout(connect, delay);
  }

  function send(data) {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(typeof data === 'string' ? data : JSON.stringify(data));
      return true;
    }
    return false;
  }

  function close() {
    intentionallyClosed = true;
    clearTimeout(reconnectTimer);
    if (ws) {
      ws.close();
      ws = null;
    }
    onStatusChange?.('disconnected');
  }

  function getStatus() {
    if (intentionallyClosed) return 'disconnected';
    if (!ws) return 'disconnected';
    switch (ws.readyState) {
      case WebSocket.CONNECTING: return 'reconnecting';
      case WebSocket.OPEN: return 'connected';
      case WebSocket.CLOSING: return 'disconnected';
      case WebSocket.CLOSED: return 'disconnected';
      default: return 'disconnected';
    }
  }

  // Start the connection
  connect();

  return { send, close, getStatus };
}
