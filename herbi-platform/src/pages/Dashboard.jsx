import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchPlants,
  fetchHistory,
  fetchTimeline,
  fetchLatestGraph,
  fetchUsers,
  fetchEnvironment,
} from '../utils/api';
import ConnectionStatus from '../components/ConnectionStatus';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';
import { smoothPath, niceTicks } from '../utils/chart';

const asArray = (value, fallback = []) => (Array.isArray(value) ? value : (value?.data && Array.isArray(value.data) ? value.data : fallback));

function healthStatus(health) {
  if (health >= 0.8) return 'Healthy';
  if (health >= 0.65) return 'Mild';
  if (health >= 0.5) return 'Moderate';
  return 'Severe';
}

const QUICK_ACTIONS = [
  { to: '/monitor', icon: 'camera', tone: 'lime', title: 'Live Monitor', desc: 'Upload an image and run the analysis pipeline' },
  { to: '/graph', icon: 'graph', tone: 'teal', title: 'Graph Analysis', desc: 'Inspect nodes and branch integrity on the skeleton graph' },
  { to: '/stress', icon: 'bolt', tone: 'amber', title: 'Stress Propagation', desc: 'Watch stress spread hop-by-hop from the weakest node' },
  { to: '/twin', icon: 'sprout', tone: 'purple', title: 'Digital Twin', desc: 'Orbit a 3D reconstruction built from the live graph' },
  { to: '/simulator', icon: 'sparkles', tone: 'blue', title: 'Growth Simulator', desc: 'Forecast PSSI and growth for the days ahead' },
  { to: '/assistant', icon: 'bot', tone: 'red', title: 'AI Assistant', desc: 'Ask questions grounded in live plant context' },
];

export default function Dashboard() {
  const [plants, setPlants] = useState([]);
  const [pssiHistory, setPssiHistory] = useState([]);
  const [healthTimeline, setHealthTimeline] = useState([]);
  const [graphData, setGraphData] = useState(null);
  const [users, setUsers] = useState([]);
  const [environment, setEnvironment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadData = async () => {
    const results = await Promise.allSettled([
      fetchPlants(),
      fetchHistory(),
      fetchTimeline(),
      fetchLatestGraph(),
      fetchUsers(),
      fetchEnvironment(),
    ]);
    const pick = (i, fallback) => (results[i].status === 'fulfilled' && results[i].value != null ? results[i].value : fallback);

    setPlants(asArray(pick(0, [])));
    setPssiHistory(asArray(pick(1, [])));
    setHealthTimeline(asArray(pick(2, [])));
    setGraphData(pick(3, null));
    setUsers(asArray(pick(4, [])));
    setEnvironment(pick(5, null));
    setLastUpdated(new Date());
    setLoading(false);
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 15000);
    return () => clearInterval(interval);
  }, []);

  if (loading) return <div className="page-loading">Loading live platform data…</div>;

  // ── Live values derived from the actual analyzed graph + sensor data ──
  const nodes = asArray(graphData?.nodes);
  const edges = asArray(graphData?.edges);
  const hasGraph = nodes.length > 0;

  const latestHistory = pssiHistory.length ? pssiHistory[pssiHistory.length - 1] : null;
  const prevHistory = pssiHistory.length > 1 ? pssiHistory[pssiHistory.length - 2] : null;
  const currentPssi = hasGraph && typeof graphData?.pssi === 'number'
    ? graphData.pssi
    : (latestHistory ? Number(latestHistory.pssi) : null);
  const pssiDelta = latestHistory && prevHistory ? Number(latestHistory.pssi) - Number(prevHistory.pssi) : null;

  const healths = nodes.map(n => Number(n.health) || 0);
  const avgNodeHealth = healths.length ? healths.reduce((a, b) => a + b, 0) / healths.length : null;
  const healthyNodes = healths.filter(h => h >= 0.8).length;
  const mildNodes = healths.filter(h => h >= 0.65 && h < 0.8).length;
  const criticalNodes = healths.filter(h => h < 0.65).length;
  const stressedNodes = healths.filter(h => h < 0.8).length;

  const weakestNode = nodes.length
    ? nodes.reduce((min, n) => (Number(n.health) < Number(min.health) ? n : min), nodes[0])
    : null;

  const degree = {};
  edges.forEach(e => {
    if (!e?.from || !e?.to) return;
    degree[e.from] = (degree[e.from] || 0) + 1;
    degree[e.to] = (degree[e.to] || 0) + 1;
  });
  const leafNodes = nodes.filter(n => (degree[n.id] || 0) <= 1).length;

  const env = environment && typeof environment === 'object' ? environment : null;
  const latestEnv = {};
  if (env) {
    Object.entries(env).forEach(([key, values]) => {
      if (Array.isArray(values) && values.length) latestEnv[key] = values[values.length - 1];
    });
  }

  const analyzedAt = graphData?.timestamp ? new Date(graphData.timestamp * 1000) : null;
  const recentReadings = pssiHistory.slice(-30);
  const recentActivity = [...healthTimeline].slice(-5).reverse();
  const avgHealthStatus = avgNodeHealth != null ? healthStatus(avgNodeHealth) : null;

  const pssiColor = currentPssi == null ? 'var(--text-muted)' : currentPssi >= 0.8 ? 'var(--green-light)' : currentPssi >= 0.65 ? 'var(--amber-light)' : 'var(--red-light)';

  return (
    <div>
      <PageHeader
        eyebrow="Live Overview"
        title="Plant Intelligence Dashboard"
        subtitle="Real-time structural health monitoring across your plant ecosystem"
        actions={
          <>
            <ConnectionStatus />
            {lastUpdated && (
              <span className="page-meta">Refreshed {lastUpdated.toLocaleTimeString()}</span>
            )}
          </>
        }
      />

      <div className="stats-grid">
        <div className="glass-card stat-card">
          <div className="stat-icon tone-lime"><Icon name="network" size={23} /></div>
          <div className="stat-info">
            <div className="stat-label">Graph Nodes</div>
            <h3>{hasGraph ? nodes.length : '—'}</h3>
            <div className="stat-sub">
              {hasGraph ? `${edges.length} branches · ${leafNodes} leaf nodes` : 'No analyzed graph yet'}
            </div>
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon tone-teal"><Icon name="activity" size={23} /></div>
          <div className="stat-info">
            <div className="stat-label">Live PSSI</div>
            <h3 style={{ color: pssiColor }}>{currentPssi != null ? currentPssi.toFixed(2) : '—'}</h3>
            <div className="stat-sub">
              Structural stability index
              {pssiDelta != null && Math.abs(pssiDelta) >= 0.005 && (
                <span className={`badge ${pssiDelta > 0 ? 'badge-green' : 'badge-red'}`} style={{ padding: '0.08rem 0.45rem', fontSize: '0.64rem' }}>
                  {pssiDelta > 0 ? '▲' : '▼'} {Math.abs(pssiDelta).toFixed(2)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className={`stat-icon ${hasGraph && stressedNodes > 0 ? 'tone-amber' : 'tone-lime'}`}><Icon name="alert" size={23} /></div>
          <div className="stat-info">
            <div className="stat-label">Stressed Nodes</div>
            <h3>{hasGraph ? stressedNodes : '—'}<span style={{ fontSize: '0.95rem', fontWeight: 500, color: 'var(--text-muted)' }}>{hasGraph ? ` / ${nodes.length}` : ''}</span></h3>
            <div className="stat-sub">
              {hasGraph && weakestNode ? `Weakest: ${weakestNode.id} (${(Number(weakestNode.health) * 100).toFixed(0)}%)` : 'Node health below 0.80'}
            </div>
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon tone-purple"><Icon name="users" size={23} /></div>
          <div className="stat-info">
            <div className="stat-label">Community</div>
            <h3>{users.length || '—'}</h3>
            <div className="stat-sub">Members monitoring plants</div>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="glass-card section-card">
          <div className="section-head">
            <h2>Live Plant Analysis</h2>
            {hasGraph && graphData?.species && (
              <span className="badge badge-blue" style={{ fontWeight: 500, whiteSpace: 'normal', textAlign: 'left' }}>{graphData.species}</span>
            )}
          </div>

          {!hasGraph ? (
            <div className="empty-state">
              <strong>No analyzed plant graph yet.</strong><br />
              Upload an image on the Live Monitor page to generate live data.
            </div>
          ) : (
            <>
              <div className="analysis-layout">
                <PssiRing value={currentPssi} />
                <div className="analysis-metrics">
                  <div className="mini-row">
                    <span className="mini-row-label"><span className="dot" style={{ background: 'var(--green-primary)' }} />Avg Node Health</span>
                    <span className="mini-row-value">{(avgNodeHealth * 100).toFixed(0)}%</span>
                  </div>
                  <div className="mini-row">
                    <span className="mini-row-label"><span className="dot" style={{ background: 'var(--teal-primary)' }} />Branches</span>
                    <span className="mini-row-value">{edges.length}</span>
                  </div>
                  <div className="mini-row">
                    <span className="mini-row-label"><span className="dot" style={{ background: 'var(--blue-primary)' }} />Leaf Nodes</span>
                    <span className="mini-row-value">{leafNodes}</span>
                  </div>
                </div>
              </div>

              <div className="dist-block">
                <div className="dist-head">
                  <span>Node health distribution</span>
                  <span><strong>{healthyNodes}</strong> healthy · {mildNodes} mild · {criticalNodes} critical</span>
                </div>
                <div className="dist-bar">
                  {healthyNodes > 0 && <span style={{ width: `${(healthyNodes / nodes.length) * 100}%`, background: 'linear-gradient(90deg, #9fe23f, #d9fb8f)' }} />}
                  {mildNodes > 0 && <span style={{ width: `${(mildNodes / nodes.length) * 100}%`, background: 'linear-gradient(90deg, #f59e0b, #fde68a)' }} />}
                  {criticalNodes > 0 && <span style={{ width: `${(criticalNodes / nodes.length) * 100}%`, background: 'linear-gradient(90deg, #f43f5e, #fda4af)' }} />}
                </div>
                <div className="dist-legend">
                  <span className="dist-legend-item"><span className="dot" style={{ background: 'var(--green-primary)' }} />Healthy ≥ 0.80</span>
                  <span className="dist-legend-item"><span className="dot" style={{ background: 'var(--amber-primary)' }} />Mild 0.65 – 0.79</span>
                  <span className="dist-legend-item"><span className="dot" style={{ background: 'var(--red-primary)' }} />Critical &lt; 0.65</span>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '1.1rem' }}>
                {weakestNode && (
                  <span className="badge badge-amber">
                    Weakest node: {weakestNode.id} · {(Number(weakestNode.health) * 100).toFixed(0)}% health
                  </span>
                )}
                {avgHealthStatus && (
                  <span className={`badge ${avgHealthStatus === 'Healthy' ? 'badge-green' : avgHealthStatus === 'Mild' ? 'badge-amber' : 'badge-red'}`}>
                    {avgHealthStatus} structure
                  </span>
                )}
                {analyzedAt && !isNaN(analyzedAt) && (
                  <span className="badge badge-blue">Analyzed {analyzedAt.toLocaleString()}</span>
                )}
              </div>

              {(latestEnv.temperature != null || latestEnv.humidity != null || latestEnv.light != null || latestEnv.soilMoisture != null) && (
                <div className="env-chips">
                  {latestEnv.temperature != null && <span className="env-chip"><span>🌡️</span>{latestEnv.temperature}°C <small>Temp</small></span>}
                  {latestEnv.humidity != null && <span className="env-chip"><span>💧</span>{latestEnv.humidity}% <small>RH</small></span>}
                  {latestEnv.light != null && <span className="env-chip"><span>☀️</span>{latestEnv.light} <small>lux</small></span>}
                  {latestEnv.soilMoisture != null && <span className="env-chip"><span>🌱</span>{latestEnv.soilMoisture}% <small>Soil</small></span>}
                </div>
              )}
            </>
          )}
        </div>

        <div className="glass-card section-card trend-card">
          <div className="section-head">
            <h2>PSSI Trend</h2>
            <span className="badge badge-purple">Last {recentReadings.length} reading{recentReadings.length === 1 ? '' : 's'}</span>
          </div>
          <PssiTrendChart data={recentReadings} />
        </div>
      </div>

      <div className="dash-lower">
        <div>
          <div className="section-title-row">
            <h2 className="block-title">Explore the platform</h2>
            <span className="block-sub">Jump into a workspace</span>
          </div>
          <div className="quick-grid">
            {QUICK_ACTIONS.map(action => (
              <Link key={action.to} to={action.to} className="glass-card quick-action">
                <div className={`quick-icon tone-${action.tone}`}><Icon name={action.icon} size={19} /></div>
                <div className="quick-body">
                  <h3>{action.title}</h3>
                  <p>{action.desc}</p>
                </div>
                <span className="quick-arrow"><Icon name="arrow" size={15} /></span>
              </Link>
            ))}
          </div>
        </div>

        <div className="glass-card section-card" style={{ marginBottom: 0 }}>
          <div className="section-head">
            <h2>Recent Activity</h2>
            {healthTimeline.length > 0 && <span className="badge badge-green">Live history</span>}
          </div>
          {recentActivity.length === 0 ? (
            <div className="empty-state">No reading history yet. Process an image to start recording activity.</div>
          ) : (
            <div className="activity-list">
              {recentActivity.map((event, i) => {
                const status = event.status || 'Healthy';
                const tone = status === 'Healthy' ? '' : status === 'Mild' ? 'tone-amber' : 'tone-red';
                const iconName = status === 'Healthy' ? 'trendUp' : status === 'Mild' ? 'activity' : 'alert';
                const badgeClass = status === 'Healthy' ? 'badge-green' : status === 'Mild' ? 'badge-amber' : 'badge-red';
                return (
                  <div key={`${event.day}-${i}`} className="activity-item">
                    <div className={`activity-icon ${tone}`}><Icon name={iconName} size={16} /></div>
                    <div className="activity-body">
                      <div className="activity-title">{event.event}</div>
                      <div className="activity-sub">
                        {event.pssi != null ? `PSSI ${Number(event.pssi).toFixed(2)}` : 'PSSI n/a'}
                      </div>
                    </div>
                    <span className={`badge ${badgeClass}`}>Day {event.day}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="page-footnote">
        {plants.length > 0 && `${plants.length} plants registered in the monitoring database · `}
        Live metrics computed from the latest analyzed graph and sensor readings.
      </div>
    </div>
  );
}

function PssiRing({ value }) {
  const r = 62;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, Number(value) || 0));
  const color = v >= 0.8 ? '#b6f04f' : v >= 0.65 ? '#fbbf24' : '#fb7185';
  return (
    <div className="pssi-dial">
      <svg viewBox="0 0 150 150">
        <defs>
          <linearGradient id="dialGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={v >= 0.65 ? '#e6ffb0' : '#fecdd3'} />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>
        <circle cx="75" cy="75" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="10" />
        <circle
          cx="75" cy="75" r={r} fill="none"
          stroke="url(#dialGrad)" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.22,1,.36,1)', filter: `drop-shadow(0 0 8px ${color}66)` }}
        />
      </svg>
      <div className="pssi-dial-center">
        <span className="pssi-dial-value" style={{ color: v >= 0.8 ? 'var(--green-light)' : v >= 0.65 ? 'var(--amber-light)' : 'var(--red-light)' }}>
          {v.toFixed(2)}
        </span>
        <span className="pssi-dial-label">PSSI Score</span>
      </div>
    </div>
  );
}

function PssiTrendChart({ data }) {
  if (!data || !Array.isArray(data) || data.length === 0) {
    return (
      <div className="empty-state" style={{ marginTop: '0.5rem' }}>
        No historical data available. Take a reading to generate a chart.
      </div>
    );
  }

  const width = 520;
  const height = 236;
  const pad = { l: 36, r: 14, t: 22, b: 28 };
  const values = data.map(d => Number(d.pssi) || 0);
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const peak = Math.max(...values);
  const low = Math.min(...values);

  let minY = Math.max(0, Math.floor((low - 0.06) * 20) / 20);
  let maxY = Math.min(1, Math.ceil((peak + 0.04) * 20) / 20);
  if (maxY - minY < 0.15) {
    minY = Math.max(0, minY - 0.05);
    maxY = Math.min(1, maxY + 0.05);
  }
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const baseY = pad.t + innerH;

  const points = data.map((d, i) => {
    const x = data.length === 1 ? pad.l + innerW / 2 : pad.l + (i / (data.length - 1)) * innerW;
    const v = Number(d.pssi) || 0;
    const y = pad.t + innerH - ((v - minY) / (maxY - minY)) * innerH;
    return { x, y, pssi: v, day: d.day };
  });

  const linePath = smoothPath(points, 0.18);
  const areaPath = data.length > 1
    ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${baseY} L ${points[0].x.toFixed(2)} ${baseY} Z`
    : '';
  const ticks = niceTicks(minY, maxY, 4);

  // Pick readable x labels (first, ~thirds, last)
  const labelIdx = new Set([0, Math.round((data.length - 1) / 3), Math.round((2 * (data.length - 1)) / 3), data.length - 1]);
  if (data.length < 4) data.forEach((_, i) => labelIdx.add(i));

  const last = points[points.length - 1];
  const first = points[0];
  const delta = last.pssi - first.pssi;
  const pillW = 44, pillH = 20;
  const pillX = Math.min(Math.max(last.x - pillW / 2, pad.l), width - pad.r - pillW);
  const pillY = last.y - 32 < 2 ? last.y + 12 : last.y - 32;
  const thresholds = [
    { v: 0.8, label: 'Healthy 0.80', color: 'rgba(182,240,79,0.75)', stroke: 'rgba(182,240,79,0.3)' },
    { v: 0.65, label: 'Mild 0.65', color: 'rgba(251,191,36,0.75)', stroke: 'rgba(251,191,36,0.28)' },
  ].filter(t => t.v > minY + 0.01 && t.v < maxY - 0.01);

  return (
    <>
      <div className="chart-summary">
        <span className="chart-stat">Avg <b>{avg.toFixed(2)}</b></span>
        <span className="chart-stat">Peak <b style={{ color: 'var(--green-light)' }}>{peak.toFixed(2)}</b></span>
        <span className="chart-stat">Low <b style={{ color: 'var(--red-light)' }}>{low.toFixed(2)}</b></span>
        <span className="chart-stat">Readings <b>{data.length}</b></span>
      </div>
      <div className="trend-body">
      <div className="chart-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="PSSI trend chart">
          <defs>
            <linearGradient id="pssiArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(182,240,79,0.26)" />
              <stop offset="100%" stopColor="rgba(182,240,79,0)" />
            </linearGradient>
            <linearGradient id="pssiLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#5eead4" />
              <stop offset="55%" stopColor="#b6f04f" />
              <stop offset="100%" stopColor="#dcfb92" />
            </linearGradient>
          </defs>

          {ticks.map((t, i) => {
            const y = pad.t + innerH - ((t - minY) / (maxY - minY)) * innerH;
            return (
              <g key={i}>
                <line x1={pad.l} y1={y} x2={width - pad.r} y2={y} stroke="rgba(255,255,255,0.05)" strokeDasharray={i === 0 ? undefined : '3 5'} />
                <text x={pad.l - 8} y={y + 3} textAnchor="end" fill="rgba(255,255,255,0.36)" fontSize="9" fontFamily="Inter, sans-serif">{t.toFixed(2)}</text>
              </g>
            );
          })}

          {thresholds.map(t => {
            const y = pad.t + innerH - ((t.v - minY) / (maxY - minY)) * innerH;
            return (
              <g key={t.label}>
                <line x1={pad.l} y1={y} x2={width - pad.r} y2={y} stroke={t.stroke} strokeDasharray="4 4" />
                <text x={pad.l + 4} y={y - 4} textAnchor="start" fill={t.color} fontSize="8" fontFamily="Inter, sans-serif">{t.label}</text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#pssiArea)" />}
          {data.length > 1 && (
            <path d={linePath} fill="none" stroke="url(#pssiLine)" strokeWidth="2.6" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 7px rgba(182,240,79,0.4))' }} />
          )}

          {points.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r="2.4" fill="#08120d" stroke="rgba(182,240,79,0.75)" strokeWidth="1.4" opacity={data.length > 40 ? 0.5 : 0.95} />
          ))}

          {labelIdx.size > 0 && [...labelIdx].sort((a, b) => a - b).map(idx => {
            const p = points[idx];
            if (!p) return null;
            return (
              <text key={idx} x={p.x} y={height - 8} textAnchor="middle" fill="rgba(255,255,255,0.42)" fontSize="9.5" fontFamily="Inter, sans-serif">D{p.day}</text>
            );
          })}

          {/* End-point highlight + value pill */}
          <circle cx={last.x} cy={last.y} r="10" fill="rgba(182,240,79,0.16)" />
          <circle cx={last.x} cy={last.y} r="4.6" fill="#08120d" stroke="#dcfb92" strokeWidth="2.4" />
          <g>
            <rect x={pillX} y={pillY} width={pillW} height={pillH} rx={10} fill="rgba(8,18,13,0.92)" stroke="rgba(182,240,79,0.4)" />
            <text x={pillX + pillW / 2} y={pillY + 13.5} textAnchor="middle" fill="#dcfb92" fontSize="10.5" fontWeight="700" fontFamily="Sora, Inter, sans-serif">{last.pssi.toFixed(2)}</text>
          </g>
        </svg>
      </div>
      </div>
      <div className="trend-footer">
        <div className="trend-tile">
          <span>First reading</span>
          <b>D{first.day} · {first.pssi.toFixed(2)}</b>
        </div>
        <div className="trend-tile">
          <span>Latest reading</span>
          <b style={{ color: last.pssi >= 0.8 ? 'var(--green-light)' : last.pssi >= 0.65 ? 'var(--amber-light)' : 'var(--red-light)' }}>
            D{last.day} · {last.pssi.toFixed(2)}
          </b>
        </div>
        <div className="trend-tile">
          <span>Net change</span>
          <b style={{ color: delta >= 0 ? 'var(--green-light)' : 'var(--red-light)' }}>
            {delta >= 0 ? '+' : ''}{delta.toFixed(2)}
          </b>
        </div>
      </div>
      <p className="trend-note">Computed from the last {data.length} processed PSSI reading{data.length === 1 ? '' : 's'}.</p>
    </>
  );
}
