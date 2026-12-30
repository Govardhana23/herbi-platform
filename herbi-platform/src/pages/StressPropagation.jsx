import { useState, useEffect, useRef } from 'react';
import { fetchLatestGraph, fetchStress } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';

export default function StressPropagation() {
  const canvasRef = useRef(null);
  const [step, setStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [graphNodes, setGraphNodes] = useState([]);
  const [graphEdges, setGraphEdges] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([
      fetchLatestGraph(),
      fetchStress(),
    ]).then(([graphData, stressAnalysis]) => {
      setGraphNodes(graphData?.nodes || []);
      setGraphEdges(graphData?.edges || []);
      setAnalysis(stressAnalysis || null);
      setStep(0);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setError(err.message || 'Failed to load stress propagation analysis');
      setLoading(false);
    });
  }, []);

  const steps = Array.isArray(analysis?.stress_propagation) ? analysis.stress_propagation : [];

  useEffect(() => {
    let interval;
    if (isPlaying && steps.length > 1) {
      interval = setInterval(() => {
        setStep(s => {
          if (s >= steps.length - 1) { setIsPlaying(false); return s; }
          return s + 1;
        });
      }, 1700);
    }
    return () => clearInterval(interval);
  }, [isPlaying, steps.length]);

  useEffect(() => {
    if (graphNodes.length > 0 && steps.length > 0) {
      drawStressGraph(canvasRef.current, step, graphNodes, graphEdges, steps);
    }
  }, [step, graphNodes, graphEdges, steps]);

  if (loading) return <div className="page-loading">Loading stress propagation model…</div>;

  if (error) {
    return (
      <div>
        <PageHeader eyebrow="Analysis · Stress Simulation" title="Structural Stress Propagation" subtitle="Hop-by-hop stress spread computed from the live plant skeleton graph and sensor readings" />
        <div className="glass-card section-card empty-state" style={{ padding: '3rem' }}>
          <p style={{ color: 'var(--red-light)' }}>Could not compute stress propagation: {error}</p>
        </div>
      </div>
    );
  }

  if (graphNodes.length === 0 || steps.length === 0) {
    return (
      <div>
        <PageHeader eyebrow="Analysis · Stress Simulation" title="Structural Stress Propagation" subtitle="Hop-by-hop stress spread computed from the live plant skeleton graph and sensor readings" />
        <div className="glass-card section-card empty-state" style={{ padding: '3rem' }}>
          <p>{analysis?.message || 'No stress propagation data available to simulate. Upload a plant image to begin.'}</p>
        </div>
      </div>
    );
  }

  const currentStep = steps[step] || { affected: [], newly_affected: [], source: null, intensity: 0, hop: 0 };
  const sourceNode = graphNodes.find(n => n.id === currentStep.source);
  const affected = currentStep.affected || [];
  const newlyAffected = currentStep.newly_affected || [];
  const previouslyAffected = step > 0 ? (steps[step - 1]?.affected || []) : [];
  const diagnosis = analysis?.diagnosis || {};
  const causes = Array.isArray(diagnosis.causes) ? diagnosis.causes : [];
  const hops = steps.length - 1;

  return (
    <div>
      <PageHeader
        eyebrow="Analysis · Stress Simulation"
        title="Structural Stress Propagation"
        subtitle="Hop-by-hop stress spread computed from the live plant skeleton graph and sensor readings"
        actions={
          <>
            <span className="badge badge-red">Source · {analysis.source}</span>
            <span className="badge badge-purple">{hops} hop{hops === 1 ? '' : 's'}</span>
            <span className="badge badge-blue">{analysis.total_nodes} nodes</span>
          </>
        }
      />

      <div className="stress-layout">
        <div className="glass-card section-card" style={{ marginBottom: 0 }}>
          <div className="section-head">
            <h2>Stress Flow Visualization</h2>
            <span className="badge badge-amber">Intensity {(currentStep.intensity * 100).toFixed(0)}%</span>
          </div>

          <div className="canvas-wrap">
            <div className="canvas-container" style={{ aspectRatio: '4 / 3' }}>
              <canvas ref={canvasRef} width={600} height={450} />
            </div>
            <div className="canvas-overlay">
              <span className="overlay-chip">
                <span className="dot" style={{ background: '#fb7185', boxShadow: '0 0 8px rgba(251,113,133,0.85)' }} />
                Step <strong>{step}</strong> of {hops}
              </span>
              <span className="overlay-chip">
                <span className="dot" />
                {step === 0 ? 'Origin node' : `+${newlyAffected.length} new node${newlyAffected.length === 1 ? '' : 's'}`}
              </span>
            </div>
          </div>

          <div className="graph-legend">
            <div className="legend-item"><span className="legend-dot" style={{ background: '#fb7185', boxShadow: '0 0 8px rgba(251,113,133,0.7)' }} /> Origin</div>
            <div className="legend-item"><span className="legend-dot" style={{ background: '#fbbf24', boxShadow: '0 0 8px rgba(251,191,36,0.7)' }} /> Newly affected</div>
            <div className="legend-item"><span className="legend-dot" style={{ background: '#f87171' }} /> Already affected</div>
            <div className="legend-item"><span className="legend-dot" style={{ background: '#0b1a12', boxShadow: 'inset 0 0 0 2px #b6f04f' }} /> Healthy</div>
            <div className="legend-item" style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>Branch width = integrity</div>
          </div>

          <div className="controls-row">
            <button className="btn btn-primary" onClick={() => { setStep(0); setIsPlaying(true); }} disabled={steps.length < 2}>
              <Icon name="play" size={13} /> Play Animation
            </button>
            <button className="btn btn-secondary" onClick={() => setIsPlaying(false)}>
              <Icon name="pause" size={13} /> Pause
            </button>
            <button className="btn btn-secondary" onClick={() => { setStep(0); setIsPlaying(false); }}>
              <Icon name="reset" size={13} /> Reset
            </button>
          </div>

          <div className="slider-block">
            <input
              type="range"
              min={0}
              max={steps.length - 1}
              value={step}
              onChange={(e) => { setStep(parseInt(e.target.value)); setIsPlaying(false); }}
              style={{ width: '100%' }}
              aria-label="Propagation step"
            />
            <div className="slider-labels">
              <span>Step 0 · Origin</span>
              <span>Step {hops} · Full spread</span>
            </div>
          </div>

          <div className="hop-pills">
            {steps.map((s) => (
              <button
                key={s.step}
                className={`hop-pill ${s.step === step ? 'active' : ''} ${s.step === 0 ? 'source' : ''}`}
                onClick={() => { setStep(s.step); setIsPlaying(false); }}
                title={`Step ${s.step} · intensity ${(s.intensity * 100).toFixed(0)}%`}
              >
                {s.step === 0 ? 'Origin' : `Step ${s.step}`}
              </button>
            ))}
          </div>

          <p className="control-note">{analysis?.method}</p>
        </div>

        <div>
          <div className="glass-card section-card">
            <div className="section-head">
              <h2>Propagation Status</h2>
              <span className="badge badge-purple">Step {step}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
              <div className="report-metric">
                <label>Stress Source</label>
                <span style={{ color: 'var(--red-light)' }}>
                  {sourceNode ? sourceNode.label : currentStep.source}
                </span>
              </div>
              <div className="report-metric">
                <label>Intensity</label>
                <span style={{ color: 'var(--amber-light)' }}>{(currentStep.intensity * 100).toFixed(0)}%</span>
              </div>
              <div className="report-metric">
                <label>Affected Nodes</label>
                <span>{affected.length}<span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.82rem' }}> / {analysis?.total_nodes || graphNodes.length}</span></span>
              </div>
              <div className="report-metric">
                <label>New This Hop</label>
                <span style={{ color: currentStep.hop === 0 ? 'var(--red-light)' : 'var(--amber-light)' }}>
                  {currentStep.hop === 0 ? 'Origin' : `+${newlyAffected.length} node${newlyAffected.length === 1 ? '' : 's'}`}
                </span>
              </div>
            </div>

            <div className="intensity-meter">
              <span>Spread intensity</span>
              <div className="progress-bar">
                <div
                  className="fill"
                  style={{
                    width: `${Math.round((currentStep.intensity || 0) * 100)}%`,
                    background: 'linear-gradient(90deg, #fb7185, #fbbf24)',
                    boxShadow: '0 0 12px rgba(251,191,36,0.45)',
                    transition: 'width 0.6s ease',
                  }}
                />
              </div>
              <b>{(currentStep.intensity * 100).toFixed(0)}%</b>
            </div>

            <p className="rec-note" style={{ marginTop: '0.9rem' }}>
              {diagnosis.summary}
              {analysis?.unreachable_nodes > 0 && (
                <span style={{ color: 'var(--text-muted)' }}>
                  {' '}The remaining {analysis.unreachable_nodes} node(s) are not reachable from this origin in the current skeleton graph.
                </span>
              )}
            </p>
          </div>

          <div className="glass-card section-card">
            <div className="section-head">
              <h2>Affected Node Chain</h2>
              <span className="badge badge-red">{affected.length} affected</span>
            </div>

            <div className="chain-group">
              <div className="chain-label">Origin</div>
              <div className="chain-pills">
                {[currentStep.source].filter(Boolean).map(nodeId => {
                  const node = graphNodes.find(n => n.id === nodeId);
                  return (
                    <span key={nodeId} className="badge badge-red" title={node ? `Health ${Number(node.health).toFixed(2)}` : ''}>
                      <span className="legend-dot" style={{ width: 7, height: 7, background: '#fb7185' }} />
                      {node ? `${node.label} · ${nodeId}` : nodeId}
                    </span>
                  );
                })}
              </div>
            </div>

            {currentStep.hop > 0 && newlyAffected.length > 0 && (
              <div className="chain-group">
                <div className="chain-label">New this hop</div>
                <div className="chain-pills">
                  {newlyAffected.map(nodeId => {
                    const node = graphNodes.find(n => n.id === nodeId);
                    return (
                      <span key={nodeId} className="badge badge-amber" title={node ? `Health ${Number(node.health).toFixed(2)}` : ''}>
                        <span className="legend-dot" style={{ width: 7, height: 7, background: '#fbbf24' }} />
                        {node ? `${node.label} · ${nodeId}` : nodeId}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {previouslyAffected.length > 0 && (
              <div className="chain-group">
                <div className="chain-label">Previously affected</div>
                <div className="chain-pills">
                  {previouslyAffected.map(nodeId => {
                    const node = graphNodes.find(n => n.id === nodeId);
                    return (
                      <span key={nodeId} className="badge badge-red" style={{ opacity: 0.72 }} title={node ? `Health ${Number(node.health).toFixed(2)}` : ''}>
                        {node ? `${node.label} · ${nodeId}` : nodeId}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <p className="control-note">
              Propagation starts at the least healthy node and advances one skeleton hop per step. Weaker branches
              (lower structural integrity weight) transmit stress more readily, so intensity decays slower across them.
            </p>
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>Diagnosis</h2>
              {diagnosis.confidence != null && (
                <span className="badge badge-blue">Confidence {(diagnosis.confidence * 100).toFixed(0)}%</span>
              )}
            </div>
            <div className="cause-list">
              {causes.map((cause, i) => (
                <div key={i} className="cause-item" data-severity={cause.severity}>
                  <span className="cause-icon">{cause.icon}</span>
                  <div>
                    <div className="cause-title">
                      {cause.cause}
                      {cause.severity && (
                        <span className={`badge ${cause.severity === 'high' ? 'badge-red' : cause.severity === 'medium' ? 'badge-amber' : 'badge-green'}`} style={{ padding: '0.08rem 0.45rem', fontSize: '0.62rem' }}>
                          {cause.severity}
                        </span>
                      )}
                    </div>
                    <div className="cause-detail">{cause.detail}</div>
                  </div>
                </div>
              ))}
            </div>
            <p className="rec-note">
              <strong>Recommendation:</strong> Address the leading cause above and monitor {sourceNode?.label || currentStep.source} closely.
              Latest PSSI is <strong>{analysis?.pssi != null ? Number(analysis.pssi).toFixed(2) : 'N/A'}</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawStressGraph(canvas, step, graphNodes, graphEdges, stressPropagation) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Subtle dot grid
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let gx = 30; gx < W; gx += 30) {
    for (let gy = 30; gy < H; gy += 30) {
      ctx.beginPath();
      ctx.arc(gx, gy, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Keep every node inside the canvas with a margin (graph coords are 600x450)
  const px = (node) => 36 + (Number(node.x) || 0) * ((W - 72) / 600);
  const py = (node) => 46 + (Number(node.y) || 0) * ((H - 92) / 450);

  const nodeMap = new Map(graphNodes.map(n => [n.id, n]));
  const current = stressPropagation[step] || {};
  const affected = new Set(current.affected || []);
  const newlyAffected = new Set(current.newly_affected || []);
  const hop = current.hop || 0;

  // Edges
  graphEdges.forEach(edge => {
    const from = nodeMap.get(edge.from);
    const to = nodeMap.get(edge.to);
    if (!from || !to) return;

    const x1 = px(from), y1 = py(from), x2 = px(to), y2 = py(to);
    const bothAffected = affected.has(edge.from) && affected.has(edge.to);
    const isFrontier = bothAffected && (newlyAffected.has(edge.from) || newlyAffected.has(edge.to));
    const weight = Math.max(0, Math.min(1, Number(edge.weight) || 0.5));

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineCap = 'round';

    if (bothAffected) {
      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      if (isFrontier) {
        grad.addColorStop(0, 'rgba(251,113,133,0.85)');
        grad.addColorStop(1, 'rgba(251,191,36,0.92)');
      } else {
        grad.addColorStop(0, 'rgba(251,113,133,0.7)');
        grad.addColorStop(1, 'rgba(248,113,113,0.5)');
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6 + 2.6 * weight;
      ctx.shadowColor = isFrontier ? 'rgba(251,191,36,0.6)' : 'rgba(251,113,133,0.5)';
      ctx.shadowBlur = 10;
    } else {
      ctx.strokeStyle = `rgba(182,240,79,${0.1 + 0.17 * weight})`;
      ctx.lineWidth = 1 + 1.2 * weight;
      ctx.shadowBlur = 0;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  });

  // Nodes
  graphNodes.forEach(node => {
    const x = px(node);
    const y = py(node);
    const isSource = node.id === current.source;
    const isAffected = affected.has(node.id);
    const isNew = newlyAffected.has(node.id) && hop > 0;
    const health = Math.max(0, Math.min(1, Number(node.health) || 0.8));
    const r = isSource ? 12 : isNew ? 9.5 : isAffected ? 8.5 : 6.5;

    if (isAffected) {
      ctx.beginPath();
      ctx.arc(x, y, r + (isSource ? 16 : isNew ? 11 : 7), 0, Math.PI * 2);
      ctx.fillStyle = isSource ? 'rgba(251,113,133,0.22)' : isNew ? 'rgba(251,191,36,0.2)' : 'rgba(251,113,133,0.1)';
      ctx.fill();
    }
    if (isSource) {
      ctx.beginPath();
      ctx.arc(x, y, r + 21, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251,113,133,0.32)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.shadowBlur = 14;
    if (isSource) {
      ctx.fillStyle = '#fb7185';
      ctx.shadowColor = 'rgba(251,113,133,0.85)';
    } else if (isNew) {
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = 'rgba(251,191,36,0.85)';
    } else if (isAffected) {
      ctx.fillStyle = '#f87171';
      ctx.shadowColor = 'rgba(248,113,113,0.6)';
    } else {
      ctx.fillStyle = '#0b1a12';
      ctx.shadowColor = 'rgba(182,240,79,0.55)';
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    if (isSource) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffe4e6';
      ctx.stroke();
    } else if (isNew) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff7ed';
      ctx.stroke();
    } else if (isAffected) {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,228,230,0.6)';
      ctx.stroke();
    } else {
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(182,240,79,${0.45 + 0.5 * health})`;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(182,240,79,${0.5 + 0.5 * health})`;
      ctx.fill();
    }

    if (isSource || isNew) {
      drawLabelPill(ctx, x, y, r, node.label || node.id, isSource, W);
    }
  });
}

function drawLabelPill(ctx, x, y, r, text, isSource, canvasWidth) {
  ctx.font = '600 10.5px Inter, sans-serif';
  const tw = ctx.measureText(text).width;
  const w = tw + 14;
  const h = 20;
  let lx = x - w / 2;
  let ly = y - r - 30;
  if (lx < 8) lx = 8;
  if (lx + w > canvasWidth - 8) lx = canvasWidth - 8 - w;
  if (ly < 8) ly = y + r + 11;

  roundRect(ctx, lx, ly, w, h, 10);
  ctx.fillStyle = isSource ? 'rgba(56,10,18,0.92)' : 'rgba(46,31,6,0.92)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = isSource ? 'rgba(251,113,133,0.55)' : 'rgba(251,191,36,0.55)';
  ctx.stroke();

  ctx.fillStyle = isSource ? '#fecdd3' : '#fde68a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, lx + 7, ly + h / 2 + 0.5);
  ctx.textBaseline = 'alphabetic';
}
