import { useState, useEffect } from 'react';
import { fetchPlants, fetchUsers } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';

const RECENT_ACTIVITY = [
  { user: 'Govardhan', action: 'uploaded observation for Money Plant', time: '5 min ago', icon: '📸' },
  { user: 'Priya', action: 'detected mild stress on Peace Lily', time: '12 min ago', icon: '🔍' },
  { user: 'Arjun', action: 'achieved 10-day monitoring streak', time: '1 hr ago', icon: '🔥' },
];

export default function Community() {
  const [plants, setPlants] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchPlants(),
      fetchUsers()
    ]).then(([plantsData, usersData]) => {
      setPlants(plantsData || []);
      setUsers(usersData || []);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div>
      <PageHeader eyebrow="Community · Network" title="Community Monitoring Network" subtitle="Global plant health statistics and community rankings" />
      <div className="page-loading">Loading community network…</div>
    </div>
  );

  const communityList = Array.isArray(users) ? users : [];
  const plantList = Array.isArray(plants) ? plants : [];
  const healthyPlants = plantList.filter(p => p.stress === 'Healthy');
  const stressedPlants = plantList.filter(p => p.stress !== 'Healthy');

  const pssiValues = plantList.map(p => Number(p.pssi)).filter(Number.isFinite);
  const avgPssi = pssiValues.length ? pssiValues.reduce((a, b) => a + b, 0) / pssiValues.length : 0;
  const healthyShare = plantList.length ? (healthyPlants.length / plantList.length) * 100 : 0;
  const alertShare = plantList.length ? (stressedPlants.length / plantList.length) * 100 : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Community · Network"
        title="Community Monitoring Network"
        subtitle="Global plant health statistics and community rankings"
        actions={
          <>
            <span className="badge badge-green">{healthyPlants.length} healthy plants</span>
            <span className="badge badge-amber">{stressedPlants.length} need attention</span>
          </>
        }
      />

      <div className="stats-grid">
        <div className="glass-card stat-card">
          <div className="stat-icon tone-blue"><Icon name="users" size={22} /></div>
          <div className="stat-info">
            <div className="stat-label">Active Members</div>
            <h3>{communityList.length}</h3>
            <div className="stat-sub">Monitoring plants together</div>
          </div>
        </div>
        <div className="glass-card stat-card">
          <div className="stat-icon tone-lime"><Icon name="sprout" size={22} /></div>
          <div className="stat-info">
            <div className="stat-label">Plants Monitored</div>
            <h3>{plantList.length}</h3>
            <div className="stat-sub">{healthyPlants.length} healthy · {stressedPlants.length} stressed</div>
          </div>
        </div>
        <div className="glass-card stat-card">
          <div className="stat-icon tone-purple"><Icon name="trendUp" size={22} /></div>
          <div className="stat-info">
            <div className="stat-label">Avg PSSI</div>
            <h3 style={{ color: avgPssi >= 0.8 ? 'var(--green-light)' : avgPssi >= 0.65 ? 'var(--amber-light)' : 'var(--red-light)' }}>
              {avgPssi.toFixed(2)}
            </h3>
            <div className="stat-sub">Across registered plants</div>
          </div>
        </div>
        <div className="glass-card stat-card">
          <div className="stat-icon tone-red"><Icon name="alert" size={22} /></div>
          <div className="stat-info">
            <div className="stat-label">Community Alerts</div>
            <h3>{stressedPlants.length}</h3>
            <div className="stat-sub">Plants flagged for attention</div>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="glass-card section-card">
          <div className="section-head">
            <h2>Healthiest Plants</h2>
            <span className="badge badge-green">{healthyPlants.length}</span>
          </div>
          {healthyPlants.length > 0 ? (
            <div className="grid-2">
              {healthyPlants.map(p => (
                <div key={p.id} className="glass-card plant-profile-card">
                  <div className="plant-emoji">{p.img}</div>
                  <h3>{p.name}</h3>
                  <div className="species">{p.species}</div>
                  <span className="badge badge-green">PSSI {Number(p.pssi).toFixed(2)}</span>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Owner: {p.owner}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">No healthy plants to display.</div>
          )}
        </div>

        <div className="glass-card section-card">
          <div className="section-head">
            <h2>Plants Needing Attention</h2>
            <span className="badge badge-amber">{stressedPlants.length}</span>
          </div>
          {stressedPlants.length > 0 ? (
            <div className="grid-2">
              {stressedPlants.map(p => (
                <div key={p.id} className="glass-card plant-profile-card">
                  <div className="plant-emoji">{p.img}</div>
                  <h3>{p.name}</h3>
                  <div className="species">{p.species}</div>
                  <span className={`badge ${p.pssi < 0.5 ? 'badge-red' : 'badge-amber'}`}>PSSI {Number(p.pssi).toFixed(2)}</span>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Owner: {p.owner}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">No stressed plants to display.</div>
          )}
        </div>
      </div>

      <div className="glass-card section-card" style={{ marginTop: '1.5rem' }}>
        <div className="section-head">
          <h2>Community Growth Statistics</h2>
          <span className="badge badge-purple">Live plant data</span>
        </div>
        <div className="grid-3">
          <StatBar label="Avg PSSI" display={avgPssi.toFixed(2)} value={avgPssi} max={1} color="linear-gradient(90deg, #84cc16, #d9fb8f)" />
          <StatBar label="Healthy share" display={`${healthyShare.toFixed(0)}%`} value={healthyShare} max={100} color="linear-gradient(90deg, #2dd4bf, #5eead4)" />
          <StatBar label="Needs attention" display={`${alertShare.toFixed(0)}%`} value={alertShare} max={100} color="linear-gradient(90deg, #f59e0b, #fde68a)" />
        </div>
      </div>

      <div className="glass-card section-card" style={{ marginBottom: 0 }}>
        <div className="section-head">
          <h2>Recent Community Activity</h2>
          <span className="live-pulse" style={{ color: 'var(--green-light)', fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.12em' }}>LIVE</span>
        </div>
        <div className="activity-list">
          {RECENT_ACTIVITY.map((activity, i) => (
            <div key={i} className="activity-item">
              <span className="activity-icon">{activity.icon}</span>
              <div className="activity-body">
                <div className="activity-title">
                  <strong>{activity.user}</strong>{' '}
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>{activity.action}</span>
                </div>
              </div>
              <span className="activity-meta">{activity.time}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatBar({ label, value, max, color, display }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="breakdown-head">
        <span>{label}</span>
        <span>{display != null ? display : value}</span>
      </div>
      <div className="progress-bar" style={{ height: '8px' }}>
        <div className="fill" style={{ width: `${pct}%`, background: color, boxShadow: 'none' }} />
      </div>
    </div>
  );
}
