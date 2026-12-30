import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { fetchLatestGraph } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';

export default function GraphAnalysis() {
  const canvasRef = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [graphData, setGraphData] = useState({ nodes: [], edges: [], pssi: 0 });
  const [loading, setLoading] = useState(true);
  const [pssiAnimated, setPssiAnimated] = useState(0);

  const loadGraph = () => {
    fetchLatestGraph()
      .then(data => {
        if (data && data.nodes) setGraphData(data);
        setLoading(false);
      })
      .catch(err => {
        console.error("Failed to load graph", err);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadGraph();
    const interval = setInterval(loadGraph, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!loading && graphData.pssi) {
      const timer = setTimeout(() => setPssiAnimated(graphData.pssi), 300);
      return () => clearTimeout(timer);
    }
  }, [loading, graphData.pssi]);

  useEffect(() => {
    if (loading || !graphData.nodes.length) return;
    drawGraph(canvasRef.current, selectedNode, graphData);
  }, [selectedNode, loading, graphData]);

  if (loading) return (
    <div>
      <PageHeader eyebrow="Analysis · Skeleton Graph" title="Structural Graph Analysis" subtitle="Live mathematical extraction of plant structure and health metrics" />
      <div className="page-loading">Loading live graph data…</div>
    </div>
  );

  const nodes = Array.isArray(graphData.nodes) ? graphData.nodes : [];
  const edges = Array.isArray(graphData.edges) ? graphData.edges : [];
  const hasGraph = nodes.length > 0;

  const circumference = 2 * Math.PI * 54;
  const strokeDashoffset = circumference - pssiAnimated * circumference;
  const displayPSSI = graphData.pssi > 0 ? graphData.pssi.toFixed(2) : '0.00';
  const pssiColor = graphData.pssi > 0.8 ? 'var(--green-light)' : graphData.pssi > 0.6 ? 'var(--amber-light)' : 'var(--red-light)';

  const selected = selectedNode ? (nodes.find(n => n.id === selectedNode.id) || selectedNode) : null;
  const selectedBranches = selected ? edges.filter(e => e.from === selected.id || e.to === selected.id).length : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Analysis · Skeleton Graph"
        title="Structural Graph Analysis"
        subtitle="Live mathematical extraction of plant structure and health metrics"
        actions={hasGraph && (
          <>
            <span className="badge badge-green">{nodes.length} nodes</span>
            <span className="badge badge-blue">{edges.length} branches</span>
            <span className="badge badge-purple">PSSI {displayPSSI}</span>
          </>
        )}
      />

      <div className="grid-2">
        <div className="glass-card section-card" style={{ display: 'flex', flexDirection: 'column', marginBottom: 0 }}>
          <div className="section-head">
            <h2>Graph Visualization</h2>
            <span className="badge badge-blue">Click a node to inspect</span>
          </div>

          <div className="graph-container" style={{ flex: 1, minHeight: '420px' }}>
            {!hasGraph ? (
              <div className="empty-state" style={{ border: 'none', background: 'transparent' }}>
                <strong>No graph data available.</strong><br />
                Process an image in Live Monitor to extract the skeleton graph.
              </div>
            ) : (
              <>
                <div className="canvas-overlay" style={{ pointerEvents: 'none' }}>
                  <span className="overlay-chip"><span className="dot" /> Graph synced</span>
                  <span className="overlay-chip"><strong>{nodes.length}</strong> nodes · <strong>{edges.length}</strong> edges</span>
                </div>
                <canvas
                  ref={canvasRef}
                  width={600}
                  height={450}
                  onClick={(e) => handleCanvasClick(e, canvasRef.current, setSelectedNode, graphData)}
                  style={{ maxWidth: '100%', height: 'auto' }}
                />
              </>
            )}
          </div>

          <div className="graph-legend">
            <div className="legend-item"><span className="legend-dot" style={{ background: '#b6f04f', boxShadow: '0 0 8px rgba(182,240,79,0.6)' }} /> Healthy ≥ 0.80</div>
            <div className="legend-item"><span className="legend-dot" style={{ background: '#fbbf24', boxShadow: '0 0 8px rgba(251,191,36,0.6)' }} /> Moderate stress</div>
            <div className="legend-item"><span className="legend-dot" style={{ background: '#fb7185', boxShadow: '0 0 8px rgba(251,113,133,0.6)' }} /> Critical stress</div>
            <div className="legend-item" style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>Branch width = integrity</div>
          </div>
        </div>

        <div className="stack">
          <div className="glass-card section-card" style={{ marginBottom: 0, display: 'flex', gap: '1.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="gauge-container">
              <div className="gauge-ring">
                <svg className="gauge-svg" viewBox="0 0 120 120" style={{ fill: 'none', strokeWidth: 10 }}>
                  <circle className="gauge-bg bg" cx="60" cy="60" r="54" />
                  <motion.circle
                    className="gauge-fill fill"
                    cx="60" cy="60" r="54"
                    strokeDasharray={circumference}
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset }}
                    transition={{ duration: 1.5, ease: "easeOut" }}
                    style={{
                      stroke: graphData.pssi > 0.8 ? 'var(--green-primary)' : graphData.pssi > 0.6 ? 'var(--amber-primary)' : 'var(--red-primary)',
                      filter: 'drop-shadow(0 0 8px rgba(182,240,79,0.35))',
                    }}
                  />
                </svg>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1, color: pssiColor }}>{displayPSSI}</span>
                  <span className="gauge-label" style={{ marginTop: '0.25rem' }}>PSSI SCORE</span>
                </div>
              </div>
            </div>
            <div style={{ flex: 1, minWidth: '200px' }}>
              <h2 style={{ marginBottom: '0.5rem' }}>PSSI Status</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', lineHeight: 1.65, marginBottom: '0.8rem' }}>
                The Plant Structural Stability Index is calculated in real time by the NetworkX analysis pipeline from
                average branch edge weights and node health.
              </p>
              <div className="row-wrap">
                <span className={`badge ${graphData.pssi > 0.8 ? 'badge-green' : 'badge-amber'}`}>
                  {graphData.pssi > 0.8 ? 'Optimal structure' : graphData.pssi > 0.6 ? 'Sub-optimal structure' : 'Critical structure'}
                </span>
                <span className="badge badge-blue">Live data</span>
              </div>
            </div>
          </div>

          <div className="glass-card section-card" style={{ flex: 1, marginBottom: 0 }}>
            <div className="section-head">
              <h2>Node Inspector</h2>
              {selected && (
                <span className={`badge ${selected.health > 0.8 ? 'badge-green' : selected.health > 0.5 ? 'badge-amber' : 'badge-red'}`}>
                  {selected.health > 0.8 ? 'Healthy' : selected.health > 0.5 ? 'Stressed' : 'Critical'}
                </span>
              )}
            </div>

            {selected ? (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="node-details">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.9rem' }}>
                  <span style={{
                    width: 34, height: 34, borderRadius: 11, display: 'grid', placeItems: 'center',
                    background: 'rgba(182,240,79,0.1)', border: '1px solid rgba(182,240,79,0.18)', color: 'var(--green-light)',
                  }}>
                    <Icon name="network" size={17} />
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>{selected.label}</h3>
                </div>

                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">Node ID</span>
                    <span className="detail-value">{selected.id}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Local Health</span>
                    <span className="detail-value">{(selected.health * 100).toFixed(1)}%</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Coordinates</span>
                    <span className="detail-value">({Number(selected.x).toFixed(0)}, {Number(selected.y).toFixed(0)})</span>
                  </div>
                </div>

                <div className="breakdown-row" style={{ marginTop: '1rem', marginBottom: 0 }}>
                  <div className="breakdown-head">
                    <span>Node health</span>
                    <span>{selectedBranches} branch{selectedBranches === 1 ? '' : 'es'} connected</span>
                  </div>
                  <div className="progress-bar">
                    <div
                      className="fill"
                      style={{
                        width: `${Math.max(0, Math.min(100, selected.health * 100))}%`,
                        background: selected.health > 0.8 ? 'linear-gradient(90deg, #9fe23f, #d9fb8f)' : selected.health > 0.5 ? 'linear-gradient(90deg, #f59e0b, #fde68a)' : 'linear-gradient(90deg, #f43f5e, #fda4af)',
                      }}
                    />
                  </div>
                </div>
              </motion.div>
            ) : (
              <div className="empty-state" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', padding: '1.75rem 1rem' }}>
                <Icon name="mapPin" size={22} />
                <span>Click any node on the graph to inspect its health and location.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const GRAPH_PAD_X = 56;
const GRAPH_PAD_Y = 38;

function computeTransform(nodes, w, h) {
  const xs = nodes.map(n => Number(n.x) || 0);
  const ys = nodes.map(n => Number(n.y) || 0);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const availW = w - GRAPH_PAD_X * 2;
  const availH = h - GRAPH_PAD_Y * 2;
  const scale = Math.min(availW / spanX, availH / spanY);
  const offX = GRAPH_PAD_X + (availW - spanX * scale) / 2 - minX * scale;
  const offY = GRAPH_PAD_Y + (availH - spanY * scale) / 2 - minY * scale;
  return { scale, offX, offY };
}

function projectNode(node, tf) {
  return {
    x: (Number(node.x) || 0) * tf.scale + tf.offX,
    y: (Number(node.y) || 0) * tf.scale + tf.offY,
  };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawGraph(canvas, selectedNode, data) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  if (!data.nodes || data.nodes.length === 0) return;

  // Subtle dot grid
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let gx = 30; gx < w; gx += 30) {
    for (let gy = 30; gy < h; gy += 30) {
      ctx.beginPath();
      ctx.arc(gx, gy, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const nodeMap = new Map(data.nodes.map(n => [n.id, n]));
  const tf = computeTransform(data.nodes, w, h);

  // Draw Edges
  (data.edges || []).forEach(edge => {
    const from = nodeMap.get(edge.from);
    const to = nodeMap.get(edge.to);
    if (!from || !to) return;

    const pFrom = projectNode(from, tf);
    const pTo = projectNode(to, tf);
    const weight = Math.max(0, Math.min(1, Number(edge.weight) || 0));
    const isStressedLine = weight < 0.6;

    ctx.beginPath();
    ctx.moveTo(pFrom.x, pFrom.y);
    ctx.lineTo(pTo.x, pTo.y);
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.2 + 2.4 * weight;
    ctx.strokeStyle = isStressedLine ? 'rgba(251,113,133,0.45)' : 'rgba(182,240,79,0.28)';
    ctx.shadowBlur = 8;
    ctx.shadowColor = isStressedLine ? 'rgba(251,113,133,0.5)' : 'rgba(182,240,79,0.35)';
    ctx.stroke();
  });
  ctx.shadowBlur = 0;

  // Draw Nodes
  data.nodes.forEach(node => {
    const isSelected = selectedNode && selectedNode.id === node.id;
    const health = Number(node.health) || 0;
    const color = health > 0.8 ? '#b6f04f' : health > 0.5 ? '#fbbf24' : '#fb7185';
    const r = isSelected ? 9.5 : 6;
    const { x: px, y: py } = projectNode(node, tf);

    if (isSelected) {
      ctx.beginPath();
      ctx.arc(px, py, r + 12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(182,240,79,0.16)';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowBlur = isSelected ? 18 : 10;
    ctx.shadowColor = color;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Inner core
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1.6, r * 0.32), 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? '#0a1409' : 'rgba(6,12,9,0.65)';
    ctx.fill();

    if (isSelected) {
      ctx.beginPath();
      ctx.arc(px, py, r + 3, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();
    }

    // Draw labels for root or selected
    if (node.id === '1' || isSelected) {
      ctx.font = '600 11px Inter, sans-serif';
      const label = node.label || node.id;
      const tw = ctx.measureText(label).width;
      const pw = tw + 16;
      const ph = 22;
      let lx = px + 14;
      let ly = py - ph - 8;
      if (lx + pw > w - 8) lx = px - pw - 14;
      if (ly < 8) ly = py + 14;

      roundRectPath(ctx, lx, ly, pw, ph, 11);
      ctx.fillStyle = isSelected ? 'rgba(10,22,14,0.94)' : 'rgba(6,12,9,0.85)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = isSelected ? 'rgba(182,240,79,0.65)' : 'rgba(255,255,255,0.14)';
      ctx.stroke();

      ctx.fillStyle = isSelected ? '#dcfb92' : 'rgba(241,246,238,0.9)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + 8, ly + ph / 2 + 0.5);
      ctx.textBaseline = 'alphabetic';
    }
  });
}

function handleCanvasClick(e, canvas, setSelectedNode, data) {
  if (!canvas || !data.nodes.length) return;

  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  const x = (e.clientX - rect.left) * scaleX;
  const y = (e.clientY - rect.top) * scaleY;
  const tf = computeTransform(data.nodes, canvas.width, canvas.height);

  let clicked = null;
  // Find clicked node (15px hit radius)
  for (const node of data.nodes) {
    const p = projectNode(node, tf);
    const dist = Math.sqrt(Math.pow(p.x - x, 2) + Math.pow(p.y - y, 2));
    if (dist < 15) {
      clicked = node;
      break;
    }
  }

  if (clicked) setSelectedNode(clicked);
}
