import { useRef, useState, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { fetchLatestGraph } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';

const PX_PER_CM = 10.0; // calibration of the 600x450 analysis frame
const WORLD_HEIGHT = 3.2;

function nodeColor(health, stressView) {
  if (stressView) {
    if (health >= 0.8) return '#b6f04f';
    if (health >= 0.65) return '#fbbf24';
    return '#fb7185';
  }
  if (health >= 0.8) return '#9be15d';
  if (health >= 0.65) return '#c9d86a';
  return '#d9a441';
}

function edgeColor(weight, stressView) {
  if (!stressView) return '#4d7a45';
  if (weight < 0.3) return '#fb7185';
  if (weight < 0.55) return '#fbbf24';
  return '#b6f04f';
}

/**
 * 3D reconstruction of the actual extracted plant skeleton graph.
 * Node positions come from the analyzed image; Y is height, X is canopy
 * spread and Z is a small deterministic depth offset derived from position.
 */
function GraphPlant({ graphData, scale, stressView }) {
  const groupRef = useRef();

  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.2) * 0.05;
    }
  });

  const model = useMemo(() => {
    const nodes = Array.isArray(graphData?.nodes) ? graphData.nodes : [];
    const edges = Array.isArray(graphData?.edges) ? graphData.edges : [];
    if (nodes.length === 0) return { nodes: [], edges: [], heightPx: 0, widthPx: 0 };

    const xs = nodes.map(n => Number(n.x) || 0);
    const ys = nodes.map(n => Number(n.y) || 0);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const centerX = (minX + maxX) / 2;
    const heightPx = Math.max(maxY - minY, 1);
    const widthPx = Math.max(maxX - minX, 1);
    const sx = WORLD_HEIGHT / heightPx;

    const degree = {};
    edges.forEach(e => {
      degree[e.from] = (degree[e.from] || 0) + 1;
      degree[e.to] = (degree[e.to] || 0) + 1;
    });

    const pos = {};
    const outNodes = nodes.map(n => {
      const x = Number(n.x) || 0;
      const y = Number(n.y) || 0;
      const z = Math.sin(x * 0.07 + y * 0.05) * 0.18;
      const p = new THREE.Vector3(
        (x - centerX) * sx * scale,
        (maxY - y) * sx * scale,
        z * scale
      );
      pos[n.id] = p;
      return {
        id: n.id,
        position: p,
        health: Number(n.health) || 0,
        isLeaf: (degree[n.id] || 0) <= 1,
        radius: (degree[n.id] || 0) > 2 ? 0.075 : 0.055,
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
      outEdges.push({
        id: `${e.from}-${e.to}`,
        mid,
        quat,
        len,
        weight: Number(e.weight) || 0,
        radius: 0.02 + 0.035 * Math.max(0, Math.min(1, Number(e.weight) || 0)),
      });
    });

    return { nodes: outNodes, edges: outEdges, heightPx, widthPx };
  }, [graphData, scale]);

  return (
    <group ref={groupRef} position={[0, -1.6, 0]}>
      {/* Soft ground rings */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.9, 2.0, 64]} />
        <meshBasicMaterial color="#b6f04f" transparent opacity={0.16} />
      </mesh>
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.3, 48]} />
        <meshStandardMaterial color="#0a130e" roughness={1} />
      </mesh>

      {model.edges.map(edge => (
        <mesh key={edge.id} position={edge.mid} quaternion={edge.quat}>
          <cylinderGeometry args={[edge.radius * 0.8, edge.radius, edge.len, 8]} />
          <meshStandardMaterial
            color={edgeColor(edge.weight, stressView)}
            roughness={0.65}
            metalness={0.08}
            emissive={stressView ? edgeColor(edge.weight, true) : '#000000'}
            emissiveIntensity={stressView ? 0.18 : 0}
          />
        </mesh>
      ))}

      {model.nodes.map(node => (
        <group key={node.id} position={node.position}>
          <mesh>
            <sphereGeometry args={[node.isLeaf ? node.radius * 1.5 : node.radius, 14, 14]} />
            <meshStandardMaterial
              color={nodeColor(node.health, stressView)}
              roughness={0.45}
              metalness={0.05}
              emissive={nodeColor(node.health, stressView)}
              emissiveIntensity={node.isLeaf ? 0.28 : 0.14}
            />
          </mesh>
          {node.isLeaf && (
            <mesh rotation={[0.6, 0.4, 0.3]}>
              <sphereGeometry args={[0.09, 10, 10]} />
              <meshStandardMaterial
                color={stressView ? nodeColor(node.health, true) : '#4f9d45'}
                roughness={0.6}
                transparent
                opacity={0.85}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

export default function DigitalTwin() {
  const [modelScale, setModelScale] = useState(100);
  const [stressView, setStressView] = useState(false);
  const [graphData, setGraphData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLatestGraph()
      .then(data => {
        setGraphData(data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const nodes = useMemo(() => (Array.isArray(graphData?.nodes) ? graphData.nodes : []), [graphData]);
  const edges = useMemo(() => (Array.isArray(graphData?.edges) ? graphData.edges : []), [graphData]);
  const hasGraph = nodes.length > 0;

  const stats = useMemo(() => {
    if (!hasGraph) return null;
    const xs = nodes.map(n => Number(n.x) || 0);
    const ys = nodes.map(n => Number(n.y) || 0);
    const heightCm = (Math.max(...ys) - Math.min(...ys)) / PX_PER_CM;
    const canopyCm = (Math.max(...xs) - Math.min(...xs)) / PX_PER_CM;
    const healths = nodes.map(n => Number(n.health) || 0);
    const avgHealth = healths.reduce((a, b) => a + b, 0) / healths.length;
    const degree = {};
    edges.forEach(e => {
      degree[e.from] = (degree[e.from] || 0) + 1;
      degree[e.to] = (degree[e.to] || 0) + 1;
    });
    const leafCount = nodes.filter(n => (degree[n.id] || 0) <= 1).length;
    const healthy = healths.filter(h => h >= 0.8).length;
    const mild = healths.filter(h => h >= 0.65 && h < 0.8).length;
    const critical = healths.filter(h => h < 0.65).length;
    const weakest = nodes.reduce((min, n) => (Number(n.health) < Number(min.health) ? n : min), nodes[0]);
    const avgEdge = edges.length
      ? edges.reduce((s, e) => s + (Number(e.weight) || 0), 0) / edges.length
      : 0;
    return { heightCm, canopyCm, avgHealth, leafCount, healthy, mild, critical, weakest, avgEdge };
  }, [hasGraph, nodes, edges]);

  const analyzedAt = graphData?.timestamp ? new Date(graphData.timestamp * 1000) : null;
  const healthStatus = stats ? (stats.avgHealth >= 0.8 ? 'Healthy' : stats.avgHealth >= 0.65 ? 'Mild' : 'Critical') : null;

  return (
    <div>
      <PageHeader
        eyebrow="Analysis · 3D Reconstruction"
        title="Digital Twin 3D"
        subtitle="A live 3D reconstruction built directly from your plant's extracted skeleton graph"
        actions={hasGraph && (
          <>
            <span className="badge badge-green">Graph synced</span>
            <span className="badge badge-blue">{nodes.length} nodes · {edges.length} branches</span>
          </>
        )}
      />

      <div className="twin-layout">
        <div className="glass-card section-card" style={{ marginBottom: 0 }}>
          <div className="section-head">
            <h2>Live 3D Twin</h2>
            {healthStatus && (
              <span className={`badge ${healthStatus === 'Healthy' ? 'badge-green' : healthStatus === 'Mild' ? 'badge-amber' : 'badge-red'}`}>
                {healthStatus} structure
              </span>
            )}
          </div>

          <div className="viewer-3d">
            {!hasGraph ? (
              <div className="viewer-empty">
                {loading ? 'Loading live plant graph…' : 'No analyzed plant graph yet. Upload an image in Live Monitor to build the 3D model.'}
              </div>
            ) : (
              <>
                <Canvas camera={{ position: [3.2, 1.8, 4.2], fov: 50 }} dpr={[1, 2]}>
                  <ambientLight intensity={0.6} />
                  <directionalLight position={[5, 6, 5]} intensity={1.05} color="#fff7e8" />
                  <pointLight position={[-3, 3, -3]} intensity={0.55} color="#b6f04f" />
                  <pointLight position={[3, 1.5, 3]} intensity={0.35} color="#2dd4bf" />
                  <GraphPlant graphData={graphData} scale={modelScale / 100} stressView={stressView} />
                  <OrbitControls enableDamping dampingFactor={0.06} target={[0, 0, 0]} minDistance={2.2} maxDistance={11} />
                  <gridHelper args={[12, 12, '#1b2a21', '#101b15']} position={[0, -1.62, 0]} />
                </Canvas>

                <div className="viewer-topbar">
                  <span className="viewer-chip"><span className="dot" /> Reconstructed from live skeleton</span>
                  <span className="viewer-chip"><strong>{graphData?.species || 'Unknown species'}</strong></span>
                </div>

                <div className="viewer-legend">
                  <div className="viewer-legend-item"><span className="dot" style={{ background: stressView ? '#b6f04f' : '#9be15d' }} /> Healthy ≥ 0.80</div>
                  <div className="viewer-legend-item"><span className="dot" style={{ background: stressView ? '#fbbf24' : '#c9d86a' }} /> Mild 0.65 – 0.79</div>
                  <div className="viewer-legend-item"><span className="dot" style={{ background: stressView ? '#fb7185' : '#d9a441' }} /> Critical &lt; 0.65</div>
                </div>
                <div className="viewer-hint">Drag to orbit · scroll to zoom</div>
              </>
            )}
          </div>

          {hasGraph && (
            <>
              <div className="control-row">
                <span className="control-label">View mode</span>
                <div className="segmented">
                  <button className={!stressView ? 'active' : ''} onClick={() => setStressView(false)}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#9be15d', display: 'inline-block' }} /> Natural
                  </button>
                  <button className={stressView ? 'active' : ''} onClick={() => setStressView(true)}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#fb7185', display: 'inline-block' }} /> Stress
                  </button>
                </div>
                <button className="btn btn-secondary" onClick={() => setModelScale(100)} style={{ marginLeft: 'auto', padding: '0.45rem 0.9rem', fontSize: '0.76rem' }}>
                  <Icon name="reset" size={13} /> Reset view
                </button>
              </div>
              <div className="control-row">
                <span className="control-label">Model scale</span>
                <input
                  type="range" min={20} max={100} value={modelScale}
                  onChange={e => setModelScale(parseInt(e.target.value))}
                  aria-label="Model scale"
                />
                <span className="control-value">{modelScale}%</span>
              </div>
              <p className="control-note">
                Every cylinder is an edge of the extracted skeleton graph and every sphere is a graph node (junction or endpoint).
                Coordinates and proportions come straight from the analyzed image — toggle <strong>Stress</strong> to colour nodes
                and branches by measured health and integrity.
              </p>
            </>
          )}
        </div>

        <div>
          <div className="glass-card section-card">
            <h2>Plant Status</h2>
            {!hasGraph ? (
              <div className="empty-state">No analysis data available yet.</div>
            ) : (
              <>
                <div className="species-banner">
                  <div className="species-banner-icon"><Icon name="leaf" size={18} /></div>
                  <div>
                    <div className="species-banner-label">Identified species</div>
                    <div className="species-banner-name">{graphData?.species || 'Unknown'}</div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
                  <div className="report-metric">
                    <label>PSSI Score</label>
                    <span style={{ color: graphData.pssi > 0.8 ? 'var(--green-light)' : graphData.pssi > 0.65 ? 'var(--amber-light)' : 'var(--red-light)' }}>
                      {typeof graphData.pssi === 'number' ? graphData.pssi.toFixed(2) : 'N/A'}
                    </span>
                  </div>
                  <div className="report-metric">
                    <label>Avg Node Health</label>
                    <span>{(stats.avgHealth * 100).toFixed(1)}%</span>
                  </div>
                  <div className="report-metric">
                    <label>Graph Nodes</label>
                    <span>{nodes.length}</span>
                  </div>
                  <div className="report-metric">
                    <label>Branches</label>
                    <span>{edges.length}</span>
                  </div>
                  <div className="report-metric">
                    <label>Leaf Nodes</label>
                    <span>{stats.leafCount}</span>
                  </div>
                  <div className="report-metric">
                    <label>Avg Branch Integrity</label>
                    <span>{(stats.avgEdge * 100).toFixed(0)}%</span>
                  </div>
                  <div className="report-metric">
                    <label>Est. Height</label>
                    <span>{stats.heightCm.toFixed(1)} <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>cm</span></span>
                  </div>
                  <div className="report-metric">
                    <label>Est. Canopy Width</label>
                    <span>{stats.canopyCm.toFixed(1)} <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>cm</span></span>
                  </div>
                  <div className="report-metric" style={{ gridColumn: '1 / -1' }}>
                    <label>Last Analyzed</label>
                    <span style={{ fontSize: '0.92rem' }}>
                      {analyzedAt && !isNaN(analyzedAt) ? analyzedAt.toLocaleString() : 'Unknown'}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          {hasGraph && stats && (
            <div className="glass-card section-card">
              <div className="section-head">
                <h2>Structural Health Breakdown</h2>
                <span className="badge badge-blue">{nodes.length} nodes</span>
              </div>
              {[
                { label: 'Healthy nodes (≥ 0.80)', count: stats.healthy, color: 'linear-gradient(90deg, #9fe23f, #d9fb8f)' },
                { label: 'Mild stress (0.65 – 0.79)', count: stats.mild, color: 'linear-gradient(90deg, #f59e0b, #fde68a)' },
                { label: 'Critical (< 0.65)', count: stats.critical, color: 'linear-gradient(90deg, #f43f5e, #fda4af)' },
              ].map((row, i) => (
                <div key={i} className="breakdown-row">
                  <div className="breakdown-head">
                    <span>{row.label}</span>
                    <span>{row.count} / {nodes.length}</span>
                  </div>
                  <div className="progress-bar">
                    <div className="fill" style={{ width: `${nodes.length ? (row.count / nodes.length) * 100 : 0}%`, background: row.color, boxShadow: 'none' }} />
                  </div>
                </div>
              ))}
              <div className="callout">
                <span className="callout-icon">⚠️</span>
                <span>
                  Weakest node is <strong>{stats.weakest.id}</strong> ({stats.weakest.label}) at{' '}
                  <strong>{(Number(stats.weakest.health) * 100).toFixed(0)}%</strong> health.
                </span>
              </div>
            </div>
          )}

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <h2>Reconstruction Pipeline</h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              The twin is projected from the <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>live skeleton graph</strong> extracted
              from the latest uploaded image. Height and canopy width are estimates from the 2D skeleton bounding box
              (10 px = 1 cm calibration), not multi-view capture.
            </p>
            <div className="pipeline-steps">
              {[
                { icon: 'image', label: 'Image' },
                { icon: 'scan', label: 'Skeleton' },
                { icon: 'graph', label: 'Graph' },
                { icon: 'sprout', label: '3D Twin' },
              ].map((s) => (
                <div key={s.label} className="pipeline-step">
                  <div className="pipeline-step-icon"><Icon name={s.icon} size={16} /></div>
                  <div className="pipeline-step-name">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
