import { useState, useEffect } from 'react';
import { fetchPlants, fetchCare } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';

const RISK_ZONES = [
  { node: 'C4 (Right Sub-2)', risk: 'High', detail: 'Branch angle deviation: 23%' },
  { node: 'D5 (Leaf Node 5)', risk: 'High', detail: 'Growth stagnation detected' },
  { node: 'D6 (Leaf Node 6)', risk: 'Medium', detail: 'Downstream stress propagation' },
];

const PREDICTIONS = [
  { prediction: 'PSSI expected to improve to 0.82 with intervention', trend: '↑' },
  { prediction: 'New branch growth at Node B1 junction', trend: '↑' },
  { prediction: 'Stress at C4 may spread to B2 without treatment', trend: '↓' },
  { prediction: 'Estimated height increase: 2.3 cm', trend: '↑' },
];

const CAUSES = [
  { cause: 'Water Imbalance', confidence: '87%', icon: '💧' },
  { cause: 'Light Deficiency', confidence: '62%', icon: '☀️' },
  { cause: 'Nutrient Gap', confidence: '45%', icon: '🧪' },
];

export default function HealthReport() {
  const [plant, setPlant] = useState(null);
  const [careRecommendations, setCareRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchPlants(),
      fetchCare()
    ]).then(([plantsData, careData]) => {
      const plantsList = Array.isArray(plantsData) ? plantsData : (plantsData?.plants || []);
      const careList = Array.isArray(careData) ? careData : (careData?.care_recommendations || []);
      setPlant(plantsList.length > 0 ? plantsList[0] : null);
      setCareRecommendations(careList);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div>
      <PageHeader eyebrow="Intelligence · Health Report" title="Plant Health Report" subtitle="Comprehensive structural health analysis and risk assessment" />
      <div className="page-loading">Loading health report…</div>
    </div>
  );

  if (!plant) {
    return (
      <div>
        <PageHeader eyebrow="Intelligence · Health Report" title="Plant Health Report" subtitle="Comprehensive structural health analysis and risk assessment" />
        <div className="glass-card section-card empty-state" style={{ padding: '3rem 1.5rem' }}>
          <p><strong>No plants analyzed yet.</strong></p>
          <p>Upload an image in Live Monitor to generate a health report.</p>
        </div>
      </div>
    );
  }

  const now = new Date();
  const generatedDate = now.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const reportId = `HR-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence · Health Report"
        title="Plant Health Report"
        subtitle="Comprehensive structural health analysis and risk assessment"
        actions={
          <>
            <span className="badge badge-blue">ID: {plant.id}</span>
            <span className="badge badge-green">Age: {plant.age} days</span>
          </>
        }
      />

      <div className="glass-card section-card">
        <div className="report-header">
          <div className="report-avatar">{plant.img}</div>
          <div>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 700 }}>{plant.name}</h2>
            <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem' }}>{plant.species}</p>
          </div>
          <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
            <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.14em', fontWeight: 600 }}>Report generated</div>
            <div style={{ fontSize: '0.9rem', fontWeight: 600, marginTop: '0.15rem' }}>{generatedDate}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>Report #{reportId}</div>
          </div>
        </div>

        <div className="report-grid">
          <div className="report-metric">
            <label>PSSI Score</label>
            <span style={{ color: plant.pssi > 0.7 ? 'var(--green-light)' : 'var(--amber-light)' }}>{plant.pssi.toFixed(2)}</span>
          </div>
          <div className="report-metric">
            <label>Stress Level</label>
            <span className={`badge ${plant.stress === 'Healthy' ? 'badge-green' : 'badge-amber'}`}>{plant.stress}</span>
          </div>
          <div className="report-metric">
            <label>Growth Deviation</label>
            <span>12.6%</span>
          </div>
          <div className="report-metric">
            <label>Branch Count</label>
            <span>14 branches</span>
          </div>
          <div className="report-metric">
            <label>Node Density</label>
            <span>0.82 <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>nodes/cm</span></span>
          </div>
          <div className="report-metric">
            <label>Symmetry Index</label>
            <span>0.78</span>
          </div>
        </div>

        <div className="grid-2" style={{ marginTop: '1.25rem' }}>
          <div>
            <h3 className="subhead">Structural risk zones</h3>
            <div className="stack-sm">
              {RISK_ZONES.map((zone, i) => (
                <div key={i} className="risk-row" data-risk={zone.risk}>
                  <span className={`badge ${zone.risk === 'High' ? 'badge-red' : 'badge-amber'}`}>{zone.risk}</span>
                  <div>
                    <div className="risk-row-title">{zone.node}</div>
                    <div className="risk-row-sub">{zone.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="subhead">Predicted changes (14 days)</h3>
            <div className="stack-sm">
              {PREDICTIONS.map((pred, i) => (
                <div key={i} className="mini-card">
                  <span className="pred-trend" style={{ color: pred.trend === '↑' ? 'var(--green-light)' : 'var(--red-light)' }}>{pred.trend}</span>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{pred.prediction}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ marginTop: '1.5rem' }}>
          <h3 className="subhead">Possible causes of stress</h3>
          <div className="grid-3">
            {CAUSES.map((c, i) => (
              <div key={i} className="cause-tile">
                <div className="cause-tile-icon">{c.icon}</div>
                <div className="cause-tile-title">{c.cause}</div>
                <div className="cause-tile-sub">Confidence: {c.confidence}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="glass-card section-card" style={{ marginBottom: 0 }}>
        <div className="section-head">
          <h2>Smart Care Recommendations</h2>
          {careRecommendations.length > 0 && (
            <span className="badge badge-green">{careRecommendations.length} actions</span>
          )}
        </div>
        {careRecommendations.length === 0 ? (
          <div className="empty-state">No care recommendations available yet.</div>
        ) : (
          careRecommendations.map((rec, i) => (
            <div key={i} className={`rec-card urgency-${rec.urgency}`}>
              <div className="rec-icon">{rec.icon}</div>
              <div>
                <h4>{rec.title}</h4>
                <p>{rec.desc}</p>
                <span className={`badge ${rec.urgency === 'high' ? 'badge-red' : rec.urgency === 'medium' ? 'badge-amber' : 'badge-blue'}`} style={{ marginTop: '0.45rem' }}>
                  {rec.urgency} priority
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
