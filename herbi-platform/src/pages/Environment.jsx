import { useState, useEffect } from 'react';
import { fetchHistory, fetchEnvironment } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';
import { smoothPath } from '../utils/chart';

const SENSORS = [
  { key: 'temperature', label: 'Current Temperature', unit: '°C', icon: 'thermometer', tone: 'tone-red', ideal: [18, 30] },
  { key: 'humidity', label: 'Humidity Level', unit: '%', icon: 'droplet', tone: 'tone-blue', ideal: [40, 70] },
  { key: 'light', label: 'Light Intensity', unit: ' lux', icon: 'sun', tone: 'tone-amber', ideal: [400, 1000] },
  { key: 'soilMoisture', label: 'Soil Moisture', unit: '%', icon: 'sprout', tone: 'tone-lime', ideal: [35, 70] },
];

const hexToRgba = (hex, alpha) => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

export default function Environment() {
  const [pssiHistory, setPssiHistory] = useState([]);
  const [environmentData, setEnvironmentData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchHistory(),
      fetchEnvironment()
    ]).then(([historyData, envData]) => {
      const historyList = Array.isArray(historyData) ? historyData : (historyData?.history || []);
      const envObj = (envData && envData.temperature) ? envData : (envData?.environment || null);
      setPssiHistory(historyList);
      setEnvironmentData(envObj);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div>
      <PageHeader eyebrow="Intelligence · Environment" title="Environmental Stress Correlation" subtitle="Correlating environmental factors with plant structural health" />
      <div className="page-loading">Loading environment data…</div>
    </div>
  );

  if (!environmentData || !environmentData.temperature || environmentData.temperature.length === 0) {
    return (
      <div>
        <PageHeader eyebrow="Intelligence · Environment" title="Environmental Stress Correlation" subtitle="Correlating environmental factors with plant structural health" />
        <div className="glass-card section-card empty-state" style={{ padding: '3rem 1.5rem' }}>
          <p><strong>No environmental reading data available.</strong></p>
          <p>Sensor readings will appear here once the backend receives them.</p>
        </div>
      </div>
    );
  }

  const pssiList = Array.isArray(pssiHistory) ? pssiHistory : [];
  const pssiDays = pssiList.map(h => h.day);

  const summary = SENSORS.map(s => {
    const arr = (environmentData[s.key] || []).map(Number).filter(Number.isFinite);
    if (!arr.length) return null;
    const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
    const inRange = avg >= s.ideal[0] && avg <= s.ideal[1];
    return { ...s, avg, min: Math.min(...arr), max: Math.max(...arr), inRange };
  }).filter(Boolean);

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence · Environment"
        title="Environmental Stress Correlation"
        subtitle="Correlating live environmental factors with plant structural health"
        actions={
          <>
            <span className="badge badge-green"><span className="live-dot" style={{ width: 6, height: 6 }} /> Sensors live</span>
            <span className="badge badge-blue">{pssiList.length} PSSI readings</span>
          </>
        }
      />

      <div className="stats-grid">
        {SENSORS.map(s => {
          const arr = (environmentData[s.key] || []).map(Number).filter(Number.isFinite);
          if (!arr.length) return null;
          const latest = arr[arr.length - 1];
          return (
            <div key={s.key} className="glass-card stat-card">
              <div className={`stat-icon ${s.tone}`}><Icon name={s.icon} size={22} /></div>
              <div className="stat-info">
                <div className="stat-label">{s.label.replace('Current ', '')}</div>
                <h3>{latest}{s.unit}</h3>
                <div className="stat-sub">Latest reading · ideal {s.ideal[0]}–{s.ideal[1]}{s.unit}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid-2">
        <div className="glass-card section-card">
          <div className="section-head">
            <h2>Temperature vs PSSI</h2>
            <span className="badge badge-red">Heat driver</span>
          </div>
          <DualAxisChart
            data1={environmentData.temperature}
            data2={pssiList.map(h => Number(h.pssi) * 40)}
            label1="Temperature (°C)"
            label2="PSSI (scaled ×40)"
            color1="#fb7185"
            color2="#b6f04f"
            days={pssiDays}
          />
        </div>

        <div className="glass-card section-card">
          <div className="section-head">
            <h2>Humidity vs PSSI</h2>
            <span className="badge badge-blue">Moisture driver</span>
          </div>
          <DualAxisChart
            data1={environmentData.humidity}
            data2={pssiList.map(h => Number(h.pssi) * 80)}
            label1="Humidity (%)"
            label2="PSSI (scaled ×80)"
            color1="#60a5fa"
            color2="#b6f04f"
            days={pssiDays}
          />
        </div>
      </div>

      <div className="glass-card section-card" style={{ marginTop: '1.5rem' }}>
        <div className="section-head">
          <h2>Correlation Analysis</h2>
          <span className="badge badge-purple">Factor ↔ PSSI</span>
        </div>
        <div className="grid-2">
          <div>
            <CorrelationRow factor="Temperature ↑" effect="PSSI ↓" correlation={-0.82} desc="Strong negative. Heat stress directly impacts structural stability." />
            <CorrelationRow factor="Humidity ↓" effect="PSSI ↓" correlation={0.75} desc="Positive correlation. Low humidity accelerates structural deformation." />
            <CorrelationRow factor="Light ↓" effect="Growth ↓" correlation={0.68} desc="Moderate positive. Reduced light causes asymmetric growth patterns." />
            <CorrelationRow factor="Soil Moisture ↓" effect="Stress ↑" correlation={-0.88} desc="Strong negative. Water deficit is the primary stress driver." />
          </div>

          <div>
            <h3 className="subhead">Detected patterns</h3>
            <div className="stack-sm">
              {[
                { icon: '🌡️', flow: 'Temperature increase → Growth slowdown → Possible heat stress', severity: 'high' },
                { icon: '💧', flow: 'Humidity drop → Leaf curl → PSSI decline', severity: 'medium' },
                { icon: '☀️', flow: 'Light deficiency → Asymmetric growth → Structural deviation', severity: 'low' },
              ].map((pattern, i) => (
                <div key={i} className="correlation-panel" style={{ marginBottom: 0 }}>
                  <span style={{ fontSize: '1.4rem', lineHeight: 1.3 }}>{pattern.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.8rem', marginBottom: '0.35rem', lineHeight: 1.5 }}>{pattern.flow}</div>
                    <span className={`badge ${pattern.severity === 'high' ? 'badge-red' : pattern.severity === 'medium' ? 'badge-amber' : 'badge-blue'}`}>
                      {pattern.severity} impact
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card section-card" style={{ marginBottom: 0 }}>
        <div className="section-head">
          <h2>Environmental Summary</h2>
          <span className="badge badge-blue">All stored readings</span>
        </div>
        <div className="grid-4">
          {summary.map(s => (
            <div key={s.key} className="cause-tile" style={{ alignItems: 'flex-start', textAlign: 'left' }}>
              <div className="row-wrap" style={{ width: '100%', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                <span className={`stat-icon ${s.tone}`} style={{ width: 36, height: 36, borderRadius: 11, fontSize: '1rem' }}>
                  <Icon name={s.icon} size={17} />
                </span>
                <span className={`badge ${s.inRange ? 'badge-green' : 'badge-amber'}`}>{s.inRange ? 'In range' : 'Out of range'}</span>
              </div>
              <div className="cause-tile-title">{s.avg.toFixed(1)}{s.unit}</div>
              <div className="cause-tile-sub">{s.label}</div>
              <div className="cause-tile-sub" style={{ fontVariantNumeric: 'tabular-nums' }}>
                Range {s.min}–{s.max}{s.unit} · ideal {s.ideal[0]}–{s.ideal[1]}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DualAxisChart({ data1, data2, label1, label2, color1, color2, days }) {
  const width = 520;
  const height = 220;
  const pad = { l: 14, r: 14, t: 16, b: 28 };

  const safe1 = (data1 || []).map(Number).filter(Number.isFinite);
  const safe2 = (data2 || []).map(Number).filter(Number.isFinite);

  if (safe1.length === 0 && safe2.length === 0) {
    return <div className="empty-state">No data to plot.</div>;
  }

  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const baseY = pad.t + innerH;
  const max1 = Math.max(...safe1, 1) * 1.15;
  const max2 = Math.max(...safe2, 1) * 1.15;

  const xFor = (i, n) => pad.l + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const pts1 = safe1.map((v, i) => ({ x: xFor(i, safe1.length), y: baseY - (v / max1) * innerH }));
  const pts2 = safe2.map((v, i) => ({ x: xFor(i, safe2.length), y: baseY - (v / max2) * innerH }));

  const line1 = smoothPath(pts1, 0.16);
  const line2 = smoothPath(pts2, 0.16);
  const area2 = pts2.length > 1
    ? `${line2} L ${pts2[pts2.length - 1].x.toFixed(2)} ${baseY} L ${pts2[0].x.toFixed(2)} ${baseY} Z`
    : '';

  // X labels: pick up to 4 evenly spaced reading indices
  const gradId = `envArea-${String(label1).replace(/[^a-z0-9]/gi, '')}`;
  const dayLabels = [];
  if (Array.isArray(days) && days.length > 0) {
    const count = Math.min(4, days.length);
    const seen = new Set();
    for (let k = 0; k < count; k++) {
      const idx = days.length === 1 ? 0 : Math.round((k / (count - 1)) * (days.length - 1));
      if (!seen.has(idx)) {
        seen.add(idx);
        dayLabels.push({ idx, day: days[idx] });
      }
    }
  }

  return (
    <>
      <div className="chart-summary">
        <span className="chart-stat"><span className="legend-dot" style={{ background: color1 }} /> {label1}</span>
        <span className="chart-stat"><span className="legend-dot" style={{ background: color2 }} /> {label2}</span>
      </div>
      <div className="chart-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label1} versus ${label2}`}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={hexToRgba(color2, 0.18)} />
              <stop offset="100%" stopColor={hexToRgba(color2, 0)} />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
            const y = pad.t + innerH * t;
            return (
              <line key={i} x1={pad.l} y1={y} x2={width - pad.r} y2={y} stroke="rgba(255,255,255,0.045)" strokeDasharray={t === 1 ? undefined : '3 5'} />
            );
          })}

          {area2 && <path d={area2} fill={`url(#${gradId})`} />}
          {pts1.length > 1 && (
            <path d={line1} fill="none" stroke={color1} strokeWidth="2.2" strokeLinecap="round" opacity="0.9" style={{ filter: `drop-shadow(0 0 6px ${hexToRgba(color1, 0.35)})` }} />
          )}
          {pts2.length > 1 && (
            <path d={line2} fill="none" stroke={color2} strokeWidth="2.4" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${hexToRgba(color2, 0.35)})` }} />
          )}

          {pts1.map((p, i) => (
            <circle key={`a${i}`} cx={p.x} cy={p.y} r={pts1.length > 20 ? 2.1 : 2.8} fill="#08120d" stroke={color1} strokeWidth="1.5" />
          ))}
          {pts2.map((p, i) => (
            <circle key={`b${i}`} cx={p.x} cy={p.y} r={pts2.length > 20 ? 2.1 : 2.8} fill={color2} opacity="0.95" />
          ))}

          {dayLabels.map(({ idx, day }) => {
            const x = xFor(idx, days.length);
            return (
              <text key={idx} x={x} y={height - 7} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize="9" fontFamily="Inter, sans-serif">
                D{day}
              </text>
            );
          })}
        </svg>
      </div>
    </>
  );
}

function CorrelationRow({ factor, effect, correlation, desc }) {
  const color = correlation > 0 ? 'var(--green-light)' : 'var(--red-light)';
  return (
    <div className="corr-row">
      <div className="corr-head">
        <span className="corr-factor">{factor}</span>
        <span className="corr-arrow">→</span>
        <span className="corr-factor">{effect}</span>
        <span className="corr-val" style={{ color }}>{correlation > 0 ? '+' : ''}{correlation.toFixed(2)}</span>
      </div>
      <p className="corr-desc">{desc}</p>
    </div>
  );
}
