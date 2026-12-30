import { useState, useEffect } from 'react';
import { getConnectionStatus, onConnectionChange, checkHealth } from '../utils/api';

export default function ConnectionStatus() {
  const [status, setStatus] = useState(getConnectionStatus());
  const [modelInfo, setModelInfo] = useState(null);

  useEffect(() => {
    const unsub = onConnectionChange(setStatus);
    // Periodic health check
    const interval = setInterval(() => checkHealth(), 30000);
    return () => { unsub(); clearInterval(interval); };
  }, []);

  const colors = {
    connected: '#10b981',
    disconnected: '#ef4444',
    error: '#f59e0b',
    checking: '#6b7280',
  };

  const labels = {
    connected: 'Live',
    disconnected: 'Offline',
    error: 'Error',
    checking: 'Checking...',
  };

  return (
    <div className="connection-status" data-status={status}>
      <span className="status-dot" style={{ background: colors[status] }} />
      <span className="status-label">{labels[status]}</span>
    </div>
  );
}
