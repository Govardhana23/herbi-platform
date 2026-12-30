import { useState, useEffect } from 'react';
import { fetchPlants, fetchHistory } from '../utils/api';
import PageHeader from '../components/PageHeader';

const OBSERVATION_LOG = [
  { date: 'Mar 16', note: 'Routine monitoring. PSSI stable.', icon: '🔍' },
  { date: 'Mar 14', note: 'New leaf detected on left branch.', icon: '🌱' },
  { date: 'Mar 11', note: 'Mild stress detected. Watering adjusted.', icon: '⚠️' },
  { date: 'Mar 8', note: 'Monthly photo session completed.', icon: '📸' },
];

const PLANT_TAGS = ['Indoor Plant', 'Low Maintenance', 'Air Purifier', 'Tropical', 'Evergreen', 'Climbing Plant'];

export default function PlantPassport() {
  const [plants, setPlants] = useState([]);
  const [pssiHistory, setPssiHistory] = useState([]);
  const [selectedPlant, setSelectedPlant] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchPlants(),
      fetchHistory()
    ]).then(([plantsData, historyData]) => {
      setPlants(plantsData || []);
      setPssiHistory(historyData || []);
      if (plantsData && plantsData.length > 0) {
        setSelectedPlant(plantsData[0]);
      }
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div>
      <PageHeader eyebrow="Community · Identity" title="Plant Digital Passport" subtitle="Unique digital identity for long-term plant history tracking" />
      <div className="page-loading">Loading digital passport…</div>
    </div>
  );

  if (!plants || plants.length === 0 || !selectedPlant) {
    return (
      <div>
        <PageHeader eyebrow="Community · Identity" title="Plant Digital Passport" subtitle="Unique digital identity for long-term plant history tracking" />
        <div className="glass-card section-card empty-state" style={{ padding: '3rem 1.5rem' }}>
          <p><strong>No plants available in the database to generate a passport.</strong></p>
          <p>Register or analyze a plant to create its digital identity.</p>
        </div>
      </div>
    );
  }

  const recentHistory = Array.isArray(pssiHistory) ? pssiHistory.slice(-8) : [];
  const latestPssi = recentHistory.length ? Number(recentHistory[recentHistory.length - 1].pssi) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Community · Identity"
        title="Plant Digital Passport"
        subtitle="Unique digital identity for long-term plant history tracking"
        actions={
          <>
            <span className="badge badge-green">{plants.length} registered plants</span>
            <span className="badge badge-blue">{pssiHistory.length} readings stored</span>
          </>
        }
      />

      <div className="row-wrap" style={{ marginBottom: '1.5rem' }}>
        {plants.map(p => (
          <button
            key={p.id}
            className={`btn ${selectedPlant.id === p.id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSelectedPlant(p)}
            style={{ fontSize: '0.82rem' }}
          >
            <span>{p.img}</span> {p.name}
          </button>
        ))}
      </div>

      <div className="grid-2">
        <div className="passport-card">
          <div style={{ position: 'absolute', top: '1.4rem', right: '1.6rem', fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.18em', color: 'var(--green-light)', fontWeight: 700 }}>
            Herbi Digital Passport
          </div>

          <div className="passport-header">
            <div className="passport-avatar">{selectedPlant.img}</div>
            <div>
              <h2 style={{ fontSize: '1.45rem', fontWeight: 700 }}>{selectedPlant.name}</h2>
              <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.86rem', marginTop: '0.15rem' }}>{selectedPlant.species}</p>
              <div className="row-wrap" style={{ marginTop: '0.6rem' }}>
                <span className={`badge ${selectedPlant.stress === 'Healthy' ? 'badge-green' : selectedPlant.stress === 'Mild' ? 'badge-amber' : 'badge-red'}`}>
                  {selectedPlant.stress}
                </span>
                <span className="badge badge-blue">ID {selectedPlant.id}</span>
              </div>
            </div>
          </div>

          <div className="passport-fields">
            <div className="passport-field">
              <label>Plant ID</label>
              <span style={{ color: 'var(--green-light)' }}>{selectedPlant.id}</span>
            </div>
            <div className="passport-field">
              <label>Species</label>
              <span style={{ fontSize: '0.86rem' }}>{selectedPlant.species}</span>
            </div>
            <div className="passport-field">
              <label>Growth Age</label>
              <span>{selectedPlant.age} days</span>
            </div>
            <div className="passport-field">
              <label>Structural Health Score</label>
              <span style={{ color: selectedPlant.pssi > 0.7 ? 'var(--green-light)' : selectedPlant.pssi > 0.5 ? 'var(--amber-light)' : 'var(--red-light)' }}>
                {Number(selectedPlant.pssi).toFixed(2)}
              </span>
            </div>
            <div className="passport-field">
              <label>Owner</label>
              <span>{selectedPlant.owner}</span>
            </div>
            <div className="passport-field">
              <label>Location</label>
              <span style={{ fontSize: '0.86rem' }}>
                {Number(selectedPlant.location[0]).toFixed(2)}°N, {Number(selectedPlant.location[1]).toFixed(2)}°E
              </span>
            </div>
            <div className="passport-field">
              <label>Data Points</label>
              <span>{pssiHistory.length} <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>readings</span></span>
            </div>
            <div className="passport-field">
              <label>Latest PSSI Reading</label>
              <span style={{ color: latestPssi != null && latestPssi >= 0.8 ? 'var(--green-light)' : 'var(--amber-light)' }}>
                {latestPssi != null ? latestPssi.toFixed(2) : '—'}
              </span>
            </div>
          </div>

          <div style={{
            marginTop: '1.6rem',
            padding: '0.9rem 1rem',
            background: 'rgba(182,240,79,0.045)',
            borderRadius: 'var(--radius-md)',
            border: '1px dashed rgba(182,240,79,0.24)',
            textAlign: 'center',
          }}>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 3, height: 40 }}>
              {[10, 22, 14, 30, 8, 24, 16, 28, 12, 20, 32, 10, 18, 26, 12, 22, 8, 30, 14, 24].map((h, i) => (
                <span key={i} style={{ width: i % 4 === 0 ? 3 : 2, height: h, background: 'rgba(182,240,79,0.55)', borderRadius: 1 }} />
              ))}
            </div>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', marginTop: '0.6rem', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
              Passport code · {selectedPlant.id}
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>Health History</h2>
              <span className="badge badge-purple">Latest {recentHistory.length} reading{recentHistory.length === 1 ? '' : 's'}</span>
            </div>
            {recentHistory.length === 0 ? (
              <div className="empty-state">No PSSI readings recorded yet.</div>
            ) : (
              recentHistory.map((h, i) => {
                const v = Number(h.pssi) || 0;
                const bar = v > 0.8 ? 'linear-gradient(90deg, #84cc16, #d9fb8f)' : v > 0.7 ? 'linear-gradient(90deg, #f59e0b, #fde68a)' : 'linear-gradient(90deg, #f43f5e, #fda4af)';
                return (
                  <div key={i} className="history-row">
                    <span className="history-day">Day {h.day}</span>
                    <div className="progress-bar">
                      <div className="fill" style={{ width: `${v * 100}%`, background: bar, boxShadow: 'none' }} />
                    </div>
                    <span className="history-val" style={{ color: v > 0.8 ? 'var(--green-light)' : v > 0.7 ? 'var(--amber-light)' : 'var(--red-light)' }}>{v.toFixed(2)}</span>
                  </div>
                );
              })
            )}
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <h2>Tags &amp; Labels</h2>
            <div className="row-wrap">
              {PLANT_TAGS.map(tag => (
                <span key={tag} className="badge badge-blue">{tag}</span>
              ))}
            </div>
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <h2>Observation Log</h2>
            <div className="activity-list">
              {OBSERVATION_LOG.map((log, i) => (
                <div key={i} className="activity-item">
                  <span className="activity-icon">{log.icon}</span>
                  <div className="activity-body">
                    <div className="activity-title" style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>{log.note}</div>
                  </div>
                  <span className="activity-meta">{log.date}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
