import { useRef, useState, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { fetchHistory, fetchLatestGraph, fetchGrowthForecast } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';
import { smoothPath, niceTicks } from '../utils/chart';

const WORLD_HEIGHT = 2.8;
const DAY_PRESETS = [1, 7, 14, 30];

const SENSOR_LABELS = {
  soilMoisture: { label: 'Soil moisture', unit: '%' },
  temperature: { label: 'Temperature', unit: '°C' },
  light: { label: 'Light', unit: ' lux' },
  humidity: { label: 'Humidity', unit: '%' },
};

function FuturePlant({ graphData, heightFactor, widthFactor, newNodes, showRisk }) {
  const groupRef = useRef();

  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.15) * 0.03;
    }
  });

  const model = useMemo(() => {
    const nodes = Array.isArray(graphData?.nodes) ? graphData.nodes : [];
    const edges = Array.isArray(graphData?.edges) ? graphData.edges : [];
    if (nodes.length === 0) return { nodes: [], edges: [], tips: [] };

    const xs = nodes.map(n => Number(n.x) || 0);
    const ys = nodes.map(n => Number(n.y) || 0);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const centerX = (minX + maxX) / 2;
    const heightPx = Math.max(maxY - minY, 1);
    const sx = WORLD_HEIGHT / heightPx;

    const degree = {};
    const adjacency = {};
    edges.forEach(e => {
      if (!e?.from || !e?.to) return;
      degree[e.from] = (degree[e.from] || 0) + 1;
      degree[e.to] = (degree[e.to] || 0) + 1;
      (adjacency[e.from] = adjacency[e.from] || []).push(e.to);
      (adjacency[e.to] = adjacency[e.to] || []).push(e.from);
    });

    // Deterministic risk zone selection: weakest 20% of nodes (+ any below 0.7)
    const riskIds = new Set();
    if (showRisk) {
      const weakestCount = Math.max(1, Math.ceil(nodes.length * 0.2));
      [...nodes]
        .sort((a, b) => (Number(a.health) || 0) - (Number(b.health) || 0) || String(a.id).localeCompare(String(b.id)))
        .slice(0, weakestCount)
        .forEach(n => riskIds.add(n.id));
      nodes.forEach(n => { if ((Number(n.health) || 0) < 0.7) riskIds.add(n.id); });
    }

    const pos = {};
    const outNodes = nodes.map(n => {
      const x = Number(n.x) || 0;
      const y = Number(n.y) || 0;
      const z = Math.sin(x * 0.07 + y * 0.05) * 0.16;
      const p = new THREE.Vector3(
        (x - centerX) * sx * widthFactor,
        (maxY - y) * sx * heightFactor,
        z * widthFactor
      );
      pos[n.id] = p;
      const isLeaf = (degree[n.id] || 0) <= 1;
      const isRisk = riskIds.has(n.id);
      return {
        id: n.id,
        position: p.clone(),
        isLeaf,
        isRisk,
        color: isRisk ? '#fb7185' : '#9be15d',
        radius: isRisk ? 0.07 : 0.05,
      };
    });

    const outEdges = [];
    edges.forEach(e => {
      const from = pos[e.from];
      const to = pos[e.to];
      if (!from || !to) return;
      const dir = new THREE.Vector3().subVectors(to, from);
      const len = dir.length();
      if (len < 1e-4) return;
      const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      const weight = Number(e.weight) || 0;
      const endpointRisk = riskIds.has(e.from) || riskIds.has(e.to);
      let color = '#4f7d47';
      if (showRisk && (endpointRisk || weight < 0.3)) {
        color = weight < 0.3 ? '#fb7185' : '#fbbf24';
      }
      outEdges.push({ id: `${e.from}-${e.to}`, mid, quat, len, color, radius: 0.03 });
    });

    // Projected new growth: deterministic extensions from the healthiest leaf nodes
    const newTips = [];
    if (newNodes > 0) {
      const leaves = nodes
        .filter(n => (degree[n.id] || 0) <= 1)
        .sort((a, b) => (Number(b.health) || 0) - (Number(a.health) || 0) || String(a.id).localeCompare(String(b.id)));
      const growthLen = Math.max(0.22, Math.min(0.6, 0.25 + (heightFactor - 1) * 2.5));
      leaves.slice(0, newNodes).forEach((leaf) => {
        const base = pos[leaf.id];
        if (!base) return;
        const neighborId = (adjacency[leaf.id] || [])[0];
        const neighbor = neighborId ? pos[neighborId] : null;
        let dx = 0, dy = 0.6, dz = 0;
        if (neighbor) {
          dx = base.x - neighbor.x;
          dy = base.y - neighbor.y;
          dz = base.z - neighbor.z;
          const n = Math.hypot(dx, dy, dz) || 1;
          dx /= n; dy /= n; dz /= n;
        }
        const dir = new THREE.Vector3(dx, Math.max(0.15, dy) + 0.25, dz);
        dir.normalize();
        const tip = base.clone().addScaledVector(dir, growthLen);
        const segDir = new THREE.Vector3().subVectors(tip, base);
        const len = segDir.length();
        const mid = new THREE.Vector3().addVectors(base, tip).multiplyScalar(0.5);
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), segDir.clone().normalize());
        newTips.push({ id: `new-${leaf.id}`, base: base.clone(), tip, mid, quat, len: Math.max(len, 0.001) });
      });
    }

    return { nodes: outNodes, edges: outEdges, tips: newTips };
  }, [graphData, heightFactor, widthFactor, newNodes, showRisk]);

  return (
    <group ref={groupRef} position={[0, -1.5, 0]}>
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.75, 1.85, 64]} />
        <meshBasicMaterial color="#b6f04f" transparent opacity={0.16} />
      </mesh>
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.15, 48]} />
        <meshStandardMaterial color="#0a130e" roughness={1} />
      </mesh>

      {model.edges.map(edge => (
        <mesh key={edge.id} position={edge.mid} quaternion={edge.quat}>
          <cylinderGeometry args={[edge.radius * 0.8, edge.radius, edge.len, 6]} />
          <meshStandardMaterial
            color={edge.color}
            roughness={0.7}
            emissive={showRisk ? edge.color : '#000000'}
            emissiveIntensity={showRisk ? 0.14 : 0}
          />
        </mesh>
      ))}

      {model.nodes.map(node => (
        <group key={node.id} position={node.position}>
          <mesh>
            <sphereGeometry args={[node.isLeaf ? node.radius * 1.5 : node.radius, 12, 12]} />
            <meshStandardMaterial
              color={node.color}
              roughness={0.55}
              emissive={node.isRisk ? '#fb7185' : '#9be15d'}
              emissiveIntensity={node.isRisk ? 0.4 : 0.12}
            />
          </mesh>
          {node.isLeaf && !node.isRisk && (
            <mesh rotation={[0.6, 0.4, 0.3]}>
              <sphereGeometry args={[0.085, 10, 10]} />
              <meshStandardMaterial color="#5a9e4f" transparent opacity={0.85} />
            </mesh>
          )}
        </group>
      ))}

      {model.tips.map(tip => (
        <group key={tip.id}>
          <mesh position={tip.mid} quaternion={tip.quat}>
            <cylinderGeometry args={[0.018, 0.028, tip.len, 6]} />
            <meshStandardMaterial color="#b6f04f" roughness={0.55} emissive="#b6f04f" emissiveIntensity={0.4} />
          </mesh>
          <mesh position={tip.tip}>
            <sphereGeometry args={[0.06, 10, 10]} />
            <meshStandardMaterial color="#dcfb92" roughness={0.45} emissive="#b6f04f" emissiveIntensity={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export default function GrowthSimulator() {
  const [days, setDays] = useState(7);
  const [showRisk, setShowRisk] = useState(false);
  const [history, setHistory] = useState([]);
  const [graphData, setGraphData] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([
      fetchHistory(),
      fetchLatestGraph(),
    ]).then(([historyData, gData]) => {
      setHistory(Array.isArray(historyData) ? historyData : []);
      setGraphData(gData);
    }).catch(console.error);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setForecastLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      fetchGrowthForecast(days)
        .then(data => {
          if (cancelled) return;
          setForecast(data);
          setForecastLoading(false);
        })
        .catch(err => {
          if (cancelled) return;
          console.error(err);
          setError(err.message || 'Failed to compute growth forecast');
          setForecastLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [days]);

  const hasGraph = Array.isArray(graphData?.nodes) && graphData.nodes.length > 0;
  const heightFactor = forecast && forecast.current_height_cm > 0
    ? forecast.predicted_height_cm / forecast.current_height_cm
    : 1;
  const widthFactor = forecast && forecast.canopy_width_cm > 0
    ? (forecast.canopy_width_cm + forecast.canopy_expansion_cm) / forecast.canopy_width_cm
    : 1;

  const predictedPssi = forecast?.predicted_pssi ?? null;
  const stressRisk = forecast?.stress_risk ?? '—';
  const insights = Array.isArray(forecast?.insights) ? forecast.insights : [];
  const sensorScores = forecast?.sensor_scores && typeof forecast.sensor_scores === 'object' ? forecast.sensor_scores : {};
  const envSnapshot = forecast?.environment_snapshot && typeof forecast.environment_snapshot === 'object' ? forecast.environment_snapshot : {};
  const sensorKeys = Object.keys(sensorScores);

  const riskBadge = stressRisk === 'Low' ? 'badge-green' : stressRisk === 'Medium' ? 'badge-amber' : 'badge-red';
  const scoreTone = n => (n >= 0.8 ? '#b6f04f' : n >= 0.65 ? '#fbbf24' : '#fb7185');
  const pssiTone = predictedPssi == null ? 'var(--text-muted)' : predictedPssi >= 0.8 ? 'var(--green-light)' : predictedPssi >= 0.65 ? 'var(--amber-light)' : 'var(--red-light)';

  // Keep the growing plant framed as the forecast horizon extends
  const hf = heightFactor || 1;
  const wf = widthFactor || 1;
  const growthFit = Math.max(1, hf, wf);
  const camPos = [3.2 * growthFit, (1.8 + (hf - 1) * 1.8) * growthFit, 4.2 * growthFit];
  const camTarget = [0, (hf - 1) * 0.9, 0];

  return (
    <div>
      <PageHeader
        eyebrow="Analysis · Growth Forecast"
        title="Growth Simulator"
        subtitle="Forecasts projected from the latest skeleton graph, PSSI history and live sensor readings"
        actions={
          forecast && (
            <>
              <span className={`badge ${riskBadge}`}>{stressRisk} stress risk</span>
              <span className="badge badge-blue">Day +{forecast.days}</span>
            </>
          )
        }
      />

      {/* Simulation console */}
      <div className="glass-card sim-console">
        <div className="sim-day">
          <span className="sim-day-num">+{days}</span>
          <span className="sim-day-label">Days<br />ahead</span>
        </div>

        <div className="sim-slider">
          <input
            type="range" min={1} max={30} value={days}
            onChange={e => setDays(parseInt(e.target.value))}
            aria-label="Forecast horizon in days"
          />
          <div className="sim-ticks">
            {[1, 7, 14, 21, 30].map(d => <span key={d}>+{d}d</span>)}
          </div>
        </div>

        <div className="sim-side">
          <div className="sim-presets" role="group" aria-label="Horizon presets">
            {DAY_PRESETS.map(d => (
              <button
                key={d}
                className={`preset-btn ${days === d ? 'active' : ''}`}
                onClick={() => setDays(d)}
              >
                {d === 1 ? '1 day' : `${d} days`}
              </button>
            ))}
          </div>
          <label className="switch" title="Highlight the weakest nodes and branches">
            <input type="checkbox" checked={showRisk} onChange={() => setShowRisk(!showRisk)} />
            <span className="switch-track" />
            Risk zones
          </label>
        </div>
      </div>

      <div className="sim-grid">
        {/* Left: 3D structure + forecast chart */}
        <div className="sim-col">
          <div className="glass-card section-card">
            <div className="section-head">
              <h2>Predicted Structure</h2>
              <span className="badge badge-green">Day +{days}</span>
            </div>

            <div className="viewer-3d">
              {!hasGraph ? (
                <div className="viewer-empty">
                  No analyzed plant graph available. Upload an image in Live Monitor to simulate growth on your real plant.
                </div>
              ) : (
                <>
                  <Canvas camera={{ position: camPos, fov: 50 }} dpr={[1, 2]}>
                    <ambientLight intensity={0.6} />
                    <directionalLight position={[5, 5, 5]} intensity={1.0} color="#fff7e8" />
                    <pointLight position={[-2, 3, -2]} intensity={0.55} color="#b6f04f" />
                    <pointLight position={[3, 1.5, 3]} intensity={0.3} color="#2dd4bf" />
                    <FuturePlant
                      graphData={graphData}
                      heightFactor={heightFactor}
                      widthFactor={widthFactor}
                      newNodes={forecast?.new_nodes || 0}
                      showRisk={showRisk}
                    />
                    <OrbitControls enableDamping dampingFactor={0.05} target={camTarget} minDistance={2.2} maxDistance={12} />
                    <gridHelper args={[9, 9, '#1b2a21', '#101b15']} position={[0, -1.52, 0]} />
                  </Canvas>

                  <div className="viewer-topbar">
                    <span className="viewer-chip">
                      <span className="dot" />
                      {forecastLoading ? 'Updating projection…' : `Projected day +${days}`}
                    </span>
                    {forecast && (
                      <span className="viewer-chip">
                        Height <strong>{forecast.predicted_height_cm.toFixed(1)} cm</strong>
                        {' · '}
                        <strong style={{ color: 'var(--green-light)' }}>+{forecast.new_nodes} node{forecast.new_nodes === 1 ? '' : 's'}</strong>
                      </span>
                    )}
                  </div>

                  <div className="viewer-legend">
                    <div className="viewer-legend-item"><span className="dot" style={{ background: '#9be15d' }} /> Current structure</div>
                    <div className="viewer-legend-item"><span className="dot" style={{ background: '#dcfb92', boxShadow: '0 0 8px rgba(182,240,79,0.8)' }} /> Projected new growth</div>
                    {showRisk && <div className="viewer-legend-item"><span className="dot" style={{ background: '#fb7185' }} /> Risk zone (weakest 20%)</div>}
                  </div>
                  <div className="viewer-hint">Drag to orbit · scroll to zoom</div>
                </>
              )}
            </div>

            <p className="control-note">
              The 3D model is the real extracted skeleton graph scaled by the projected height and canopy change.
              New growth shoots are attached only to the healthiest leaf nodes, up to the projected node count.
            </p>
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>PSSI Forecast</h2>
              {forecast && (
                <span className="chart-stat">
                  {forecast.current_pssi.toFixed(2)} <span style={{ color: 'var(--text-muted)' }}>→</span>{' '}
                  <b style={{ color: pssiTone }}>{forecast.predicted_pssi.toFixed(2)}</b>
                </span>
              )}
            </div>
            {forecast && Array.isArray(forecast.forecast) && forecast.forecast.length > 0 ? (
              <PssiForecastChart points={forecast.forecast} />
            ) : (
              <div className="empty-state">{error ? error : 'Computing forecast from live data…'}</div>
            )}
            {forecast && (
              <p className="control-note">{forecast.method}</p>
            )}
          </div>
        </div>

        {/* Right: metrics, insights */}
        <div className="sim-col">
          <div className="glass-card section-card">
            <div className="section-head">
              <h2>Predicted Metrics</h2>
              <span className="badge badge-purple">Day +{days}</span>
            </div>

            {forecastLoading && !forecast ? (
              <div className="page-loading" style={{ padding: '1.5rem 0.25rem' }}>Computing forecast from live data…</div>
            ) : error && !forecast ? (
              <div className="empty-state" style={{ color: 'var(--red-light)' }}>{error}</div>
            ) : forecast && (
              <>
                <div className="metric-hero">
                  <div className="metric-hero-main">
                    <span className="metric-hero-label">Predicted PSSI</span>
                    <span className="metric-hero-value" style={{ color: pssiTone }}>{predictedPssi.toFixed(2)}</span>
                  </div>
                  <div className="metric-hero-side">
                    <span className={`badge ${riskBadge}`}>{stressRisk} stress risk</span>
                    <span className="metric-hero-now">
                      Now {forecast.current_pssi.toFixed(2)}
                      {' · '}
                      {forecast.pssi_slope_per_day >= 0 ? '+' : ''}
                      {(forecast.pssi_slope_per_day * 30).toFixed(2)} / 30d
                    </span>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.7rem' }}>
                  <div className="report-metric">
                    <label>Expected Height</label>
                    <span>
                      {forecast.predicted_height_cm.toFixed(1)} cm{' '}
                      <span style={{ fontSize: '0.74rem', color: 'var(--green-light)', fontWeight: 600 }}>
                        +{forecast.height_gain_cm.toFixed(1)}
                      </span>
                    </span>
                  </div>
                  <div className="report-metric">
                    <label>New Nodes</label>
                    <span style={{ color: forecast.new_nodes > 0 ? 'var(--green-light)' : 'var(--text-secondary)' }}>
                      +{forecast.new_nodes}
                    </span>
                  </div>
                  <div className="report-metric">
                    <label>Growth Rate</label>
                    <span>{forecast.growth_rate_cm_per_day.toFixed(2)} <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>cm/day</span></span>
                  </div>
                  <div className="report-metric">
                    <label>Canopy Expansion</label>
                    <span>+{forecast.canopy_expansion_cm.toFixed(1)} <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>cm</span></span>
                  </div>
                  <div className="report-metric">
                    <label>Avg Node Health</label>
                    <span>{(forecast.avg_node_health * 100).toFixed(1)}%</span>
                  </div>
                  <div className="report-metric">
                    <label>Environment Fit</label>
                    <span style={{ color: scoreTone(forecast.environment_suitability) }}>
                      {(forecast.environment_suitability * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>

                {sensorKeys.length > 0 && (
                  <div className="sensor-bars">
                    {sensorKeys.map(key => {
                      const meta = SENSOR_LABELS[key] || { label: key, unit: '' };
                      const score = Math.max(0, Math.min(1, Number(sensorScores[key]) || 0));
                      const raw = envSnapshot[key];
                      const tone = scoreTone(score);
                      return (
                        <div className="sensor-row" key={key}>
                          <div className="sensor-row-head">
                            <span>{meta.label}{raw != null ? ` · ${raw}${meta.unit}` : ''}</span>
                            <b style={{ color: tone }}>{(score * 100).toFixed(0)}%</b>
                          </div>
                          <div className="progress-bar">
                            <div
                              className="fill"
                              style={{
                                width: `${score * 100}%`,
                                background: `linear-gradient(90deg, ${tone}, ${tone}cc)`,
                                boxShadow: `0 0 12px ${tone}55`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="control-note">
                  Trend fitted over the last {forecast.readings_used} reading{forecast.readings_used === 1 ? '' : 's'} ·
                  {' '}{history.length} readings stored · {forecast.node_count} graph nodes ({forecast.leaf_count} leaves)
                </p>
              </>
            )}
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>Simulation Insights</h2>
              {insights.length > 0 && <span className="badge badge-blue">{insights.length} signals</span>}
            </div>
            {insights.length === 0 ? (
              <div className="empty-state">No insights available yet.</div>
            ) : (
              <div className="insight-list">
                {insights.map((insight, i) => (
                  <div key={i} className="insight-item" data-type={insight.type || 'info'}>
                    <span className="insight-icon">{insight.icon}</span>
                    <span>{insight.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PssiForecastChart({ points }) {
  if (!Array.isArray(points) || points.length === 0) return null;

  const width = 520;
  const height = 240;
  const pad = { l: 38, r: 18, t: 24, b: 30 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const baseY = pad.t + innerH;

  const values = points.map(p => Number(p.pssi) || 0);
  const lows = Math.min(...values, 0.65);
  const highs = Math.max(...values, 0.65);
  let minY = Math.max(0, Math.floor((lows - 0.06) * 20) / 20);
  let maxY = Math.min(1, Math.ceil((highs + 0.04) * 20) / 20);
  if (maxY - minY < 0.15) {
    minY = Math.max(0, minY - 0.04);
    maxY = Math.min(1, maxY + 0.04);
  }

  const maxDay = Math.max(1, points[points.length - 1].day);
  const coords = points.map((p, i) => {
    const x = pad.l + (p.day / maxDay) * innerW;
    const v = Math.max(minY, Math.min(maxY, Number(p.pssi) || 0));
    const y = pad.t + innerH - ((v - minY) / (maxY - minY)) * innerH;
    return { x, y, pssi: Number(p.pssi) || 0, day: p.day, i };
  });

  const linePath = smoothPath(coords, 0.18);
  const areaPath = coords.length > 1
    ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baseY} L ${coords[0].x.toFixed(2)} ${baseY} Z`
    : '';
  const ticks = niceTicks(minY, maxY, 4);
  const thresholdY = pad.t + innerH - ((0.65 - minY) / (maxY - minY)) * innerH;
  const showThreshold = thresholdY > pad.t + 2 && thresholdY < baseY - 2;

  const labelIdx = new Set([0, Math.round((points.length - 1) / 2), points.length - 1]);
  if (points.length <= 4) points.forEach((_, i) => labelIdx.add(i));

  const last = coords[coords.length - 1];
  const pillW = 46, pillH = 20;
  const pillX = Math.min(Math.max(last.x - pillW / 2, pad.l), width - pad.r - pillW);
  const pillY = last.y - 34 < 2 ? last.y + 12 : last.y - 34;

  const dotFill = v => (v >= 0.8 ? '#b6f04f' : v >= 0.65 ? '#fbbf24' : '#fb7185');

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="PSSI forecast chart">
        <defs>
          <linearGradient id="fcastArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(182,240,79,0.24)" />
            <stop offset="60%" stopColor="rgba(45,212,191,0.08)" />
            <stop offset="100%" stopColor="rgba(182,240,79,0)" />
          </linearGradient>
          <linearGradient id="fcastGrad" x1="0" y1="0" x2="1" y2="0">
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

        {showThreshold && (
          <g>
            <line x1={pad.l} y1={thresholdY} x2={width - pad.r} y2={thresholdY} stroke="rgba(251,191,36,0.4)" strokeDasharray="4 4" />
            <text x={width - pad.r} y={thresholdY - 5} textAnchor="end" fill="rgba(251,191,36,0.75)" fontSize="9" fontFamily="Inter, sans-serif">Mild stress threshold 0.65</text>
          </g>
        )}

        {areaPath && <path d={areaPath} fill="url(#fcastArea)" />}
        {coords.length > 1 && (
          <path d={linePath} fill="none" stroke="url(#fcastGrad)" strokeWidth="2.6" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 7px rgba(182,240,79,0.4))' }} />
        )}

        {coords.map(c => (
          <circle
            key={c.i}
            cx={c.x} cy={c.y}
            r={points.length > 16 ? 2 : 3}
            fill="#08120d"
            stroke={dotFill(c.pssi)}
            strokeWidth="1.6"
            opacity={points.length > 16 ? 0.75 : 0.95}
          />
        ))}

        {[...labelIdx].sort((a, b) => a - b).map(idx => {
          const c = coords[idx];
          if (!c) return null;
          return (
            <text key={idx} x={c.x} y={height - 8} textAnchor="middle" fill="rgba(255,255,255,0.42)" fontSize="9.5" fontFamily="Inter, sans-serif">
              {c.day === 0 ? 'Now' : `+${c.day}d`}
            </text>
          );
        })}

        <circle cx={last.x} cy={last.y} r="10" fill="rgba(182,240,79,0.16)" />
        <circle cx={last.x} cy={last.y} r="4.6" fill="#08120d" stroke={dotFill(last.pssi)} strokeWidth="2.4" />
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
