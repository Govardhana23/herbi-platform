import { useState, useEffect } from 'react';
import { fetchTimeline } from '../utils/api';
import PageHeader from '../components/PageHeader';
import { smoothPath, niceTicks } from '../utils/chart';

const statusTone = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'healthy') return 'green';
  if (s === 'mild') return 'amber';
  return 'red';
};

const statusLabel = (pssi) => (pssi > 0.8 ? 'Normal range' : pssi > 0.65 ? 'Below threshold' : 'Critical range');

export default function HealthTimeline() {
  const [healthTimeline, setHealthTimeline] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTimeline()
      .then(data => {
        setHealthTimeline(data || []);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  if (loading) return (
    <div>
      <PageHeader eyebrow="Intelligence · History" title="Plant Health Timeline" subtitle="Chronological visualization of plant health evolution" />
      <div className="page-loading">Loading timeline…</div>
    </div>
  );

  if (!healthTimeline || healthTimeline.length === 0) {
    return (
      <div>
        <PageHeader eyebrow="Intelligence · History" title="Plant Health Timeline" subtitle="Chronological visualization of plant health evolution" />
        <div className="glass-card section-card empty-state" style={{ padding: '3rem 1.5rem' }}>
          <p><strong>No historical timeline data available yet.</strong></p>
          <p>Analyzed readings will appear here as they are recorded.</p>
        </div>
      </div>
    );
  }

  const pssiValues = healthTimeline.map(h => Number(h.pssi) || 0);
  const maxPssi = Math.max(...pssiValues);
  const minPssi = Math.min(...pssiValues);
  const avgPssi = pssiValues.reduce((s, v) => s + v, 0) / pssiValues.length;
  const latest = healthTimeline[healthTimeline.length - 1];
  const days = healthTimeline.map(h => Number(h.day) || 0);
  const firstDay = Math.min(...days);
  const lastDay = Math.max(...days);
  const stressEvents = healthTimeline.filter(h => h.status !== 'Healthy').length;

  const lowest = healthTimeline.reduce((min, h) => (Number(h.pssi) < Number(min.pssi) ? h : min), healthTimeline[0]);
  const highest = healthTimeline.reduce((max, h) => (Number(h.pssi) > Number(max.pssi) ? h : max), healthTimeline[0]);

  const keyEvents = [
    { icon: '📍', label: 'Latest reading', day: latest.day, tone: 'badge-blue' },
    { icon: '✅', label: 'Peak structural health', day: highest.day, tone: 'badge-green' },
    { icon: '⚠️', label: 'Lowest PSSI reading', day: lowest.day, tone: 'badge-amber' },
    { icon: '🌱', label: 'Monitoring started', day: healthTimeline[0].day, tone: 'badge-purple' },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence · History"
        title="Plant Health Timeline"
        subtitle="Chronological visualization of plant health evolution"
        actions={
          <>
            <span className="badge badge-green">{healthTimeline.length} events</span>
            <span className="badge badge-purple">{lastDay - firstDay + 1} day span</span>
          </>
        }
      />

      <div className="grid-2">
        <div className="glass-card section-card" style={{ marginBottom: 0 }}>
          <div className="section-head">
            <h2>Health Evolution</h2>
            <span className="badge badge-blue">Money Plant · P101</span>
          </div>
          <div className="timeline">
            {healthTimeline.map((event, i) => {
              const tone = statusTone(event.status);
              const pssi = Number(event.pssi) || 0;
              return (
                <div key={i} className="timeline-item animate-in" style={{ animationDelay: `${i * 0.06}s` }}>
                  <div className={`timeline-dot ${String(event.status || 'Healthy').toLowerCase()}`} />
                  <div className="timeline-content">
                    <h4>Day {event.day} — {event.status}</h4>
                    <p>{event.event}</p>
                    <div className="timeline-meta">
                      <span className={`badge badge-${tone}`}>PSSI {pssi.toFixed(2)}</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {statusLabel(pssi)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="stack">
          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>PSSI Over Time</h2>
              <span className="badge badge-green">Min {minPssi.toFixed(2)} · Max {maxPssi.toFixed(2)}</span>
            </div>
            <TimelineSvg data={healthTimeline} />
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <h2>Summary Statistics</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.7rem' }}>
              <div className="report-metric">
                <label>Observation Period</label>
                <span>{lastDay - firstDay + 1} days</span>
              </div>
              <div className="report-metric">
                <label>Max PSSI</label>
                <span style={{ color: 'var(--green-light)' }}>{maxPssi.toFixed(2)}</span>
              </div>
              <div className="report-metric">
                <label>Min PSSI</label>
                <span style={{ color: 'var(--red-light)' }}>{minPssi.toFixed(2)}</span>
              </div>
              <div className="report-metric">
                <label>Avg PSSI</label>
                <span>{avgPssi.toFixed(2)}</span>
              </div>
              <div className="report-metric">
                <label>Stress Events</label>
                <span>{stressEvents} event{stressEvents === 1 ? '' : 's'}</span>
              </div>
              <div className="report-metric">
                <label>Latest PSSI</label>
                <span style={{ color: Number(latest.pssi) >= 0.8 ? 'var(--green-light)' : Number(latest.pssi) >= 0.65 ? 'var(--amber-light)' : 'var(--red-light)' }}>
                  {Number(latest.pssi).toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <h2>Key Events</h2>
            <div className="stack-sm">
              {keyEvents.map((e, i) => (
                <div key={i} className="mini-card">
                  <span className="mini-card-icon">{e.icon}</span>
                  <span className="mini-card-body" style={{ fontSize: '0.82rem' }}>{e.label}</span>
                  <span className={`badge ${e.tone}`}>Day {e.day}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TimelineSvg({ data }) {
  const width = 520;
  const height = 250;
  const pad = { l: 38, r: 18, t: 24, b: 30 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const baseY = pad.t + innerH;

  const vals = data.map(d => Number(d.pssi) || 0);
  let minY = Math.max(0, Math.floor((Math.min(...vals, 0.65) - 0.06) * 20) / 20);
  let maxY = Math.min(1, Math.ceil((Math.max(...vals, 0.8) + 0.04) * 20) / 20);
  if (maxY - minY < 0.15) {
    minY = Math.max(0, minY - 0.04);
    maxY = Math.min(1, maxY + 0.04);
  }
  const days = data.map(d => Number(d.day) || 0);
  const minDay = Math.min(...days);
  const daySpan = Math.max(1, Math.max(...days) - minDay);

  const toY = v => pad.t + innerH - ((v - minY) / (maxY - minY)) * innerH;
  const points = data.map((d, i) => ({
    x: pad.l + ((days[i] - minDay) / daySpan) * innerW,
    y: toY(Number(d.pssi) || 0),
    pssi: Number(d.pssi) || 0,
    day: d.day,
  }));

  const linePath = smoothPath(points, 0.18);
  const areaPath = points.length > 1
    ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${baseY} L ${points[0].x.toFixed(2)} ${baseY} Z`
    : '';
  const ticks = niceTicks(minY, maxY, 4);
  const yHealthy = toY(0.8);
  const yMild = toY(0.65);

  const labelIdx = new Set([0, Math.round((data.length - 1) / 2), data.length - 1]);
  if (data.length <= 4) data.forEach((_, i) => labelIdx.add(i));

  const last = points[points.length - 1];
  const pillW = 46, pillH = 20;
  const pillX = Math.min(Math.max(last.x - pillW / 2, pad.l), width - pad.r - pillW);
  const pillY = last.y - 34 < 2 ? last.y + 12 : last.y - 34;

  const dotFill = p => (p.status === 'Healthy' ? '#b6f04f' : p.status === 'Mild' ? '#fbbf24' : '#fb7185');

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="PSSI over time chart">
        <defs>
          <linearGradient id="tlGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(182,240,79,0.22)" />
            <stop offset="70%" stopColor="rgba(45,212,191,0.05)" />
            <stop offset="100%" stopColor="rgba(182,240,79,0)" />
          </linearGradient>
          <linearGradient id="tlLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#5eead4" />
            <stop offset="100%" stopColor="#b6f04f" />
          </linearGradient>
        </defs>

        {ticks.map((t, i) => {
          const y = toY(t);
          return (
            <g key={i}>
              <line x1={pad.l} y1={y} x2={width - pad.r} y2={y} stroke="rgba(255,255,255,0.05)" strokeDasharray={i === 0 ? undefined : '3 5'} />
              <text x={pad.l - 8} y={y + 3} textAnchor="end" fill="rgba(255,255,255,0.36)" fontSize="9" fontFamily="Inter, sans-serif">{t.toFixed(2)}</text>
            </g>
          );
        })}

        {/* Thresholds */}
        <line x1={pad.l} y1={yHealthy} x2={width - pad.r} y2={yHealthy} stroke="rgba(182,240,79,0.28)" strokeDasharray="4 4" />
        <text x={pad.l + 4} y={yHealthy - 5} textAnchor="start" fill="rgba(182,240,79,0.7)" fontSize="8.5" fontFamily="Inter, sans-serif">Healthy 0.80</text>
        <line x1={pad.l} y1={yMild} x2={width - pad.r} y2={yMild} stroke="rgba(251,191,36,0.28)" strokeDasharray="4 4" />
        <text x={pad.l + 4} y={yMild - 5} textAnchor="start" fill="rgba(251,191,36,0.7)" fontSize="8.5" fontFamily="Inter, sans-serif">Mild 0.65</text>

        {areaPath && <path d={areaPath} fill="url(#tlGrad)" />}
        {points.length > 1 && (
          <path d={linePath} fill="none" stroke="url(#tlLine)" strokeWidth="2.6" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 7px rgba(182,240,79,0.35))' }} />
        )}

        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="3.4" fill="#08120d" stroke={dotFill(data[i])} strokeWidth="2" />
        ))}

        {[...labelIdx].sort((a, b) => a - b).map(idx => {
          const p = points[idx];
          if (!p) return null;
          return (
            <text key={idx} x={p.x} y={height - 8} textAnchor="middle" fill="rgba(255,255,255,0.42)" fontSize="9.5" fontFamily="Inter, sans-serif">
              D{p.day}
            </text>
          );
        })}

        <circle cx={last.x} cy={last.y} r="10" fill="rgba(182,240,79,0.16)" />
        <circle cx={last.x} cy={last.y} r="4.6" fill="#08120d" stroke="#dcfb92" strokeWidth="2.4" />
        <g>
          <rect x={pillX} y={pillY} width={pillW} height={pillH} rx={10} fill="rgba(8,18,13,0.92)" stroke="rgba(182,240,79,0.4)" />
          <text x={pillX + pillW / 2} y={pillY + 13.5} textAnchor="middle" fill="#dcfb92" fontSize="10.5" fontWeight="700" fontFamily="Sora, Inter, sans-serif">
            {last.pssi.toFixed(2)}
          </text>
        </g>
      </svg>
    </div>
  );
}
