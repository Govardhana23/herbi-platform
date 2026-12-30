import { useState, useEffect } from 'react';
import { fetchUsers, fetchBadges } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';

const POINT_RULES = [
  { action: 'Upload plant observation', points: '+10', desc: 'Upload a new plant image for monitoring' },
  { action: 'Daily monitoring check-in', points: '+5', desc: 'Check your plant dashboard daily' },
  { action: 'Detect plant stress early', points: '+25', desc: 'AI confirms early stress detection from your alert' },
  { action: 'Maintain healthy plant (7 days)', points: '+50', desc: 'Keep PSSI above 0.8 for a full week' },
  { action: 'Help community member', points: '+15', desc: 'Answer a plant care question in the community' },
  { action: 'Streak bonus (7 days)', points: '+30', desc: 'Log in and monitor plants for 7 consecutive days' },
  { action: 'Share health report', points: '+20', desc: 'Share a plant health report with the community' },
];

export default function Gamification() {
  const [users, setUsers] = useState([]);
  const [badges, setBadges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('leaderboard');

  useEffect(() => {
    Promise.all([
      fetchUsers(),
      fetchBadges()
    ]).then(([usersData, badgesData]) => {
      setUsers(usersData || []);
      setBadges(badgesData || []);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div>
      <PageHeader eyebrow="Community · Rewards" title="Plant Care Rewards" subtitle="Gamification system to encourage plant monitoring and community engagement" />
      <div className="page-loading">Loading gamification rewards…</div>
    </div>
  );

  const usersToRender = Array.isArray(users) ? users : [];
  const badgeList = Array.isArray(badges) ? badges : [];
  const sortedUsers = [...usersToRender].sort((a, b) => b.score - a.score);
  const currentUser = sortedUsers.length > 0 ? sortedUsers[0] : { name: 'You', score: 0, rank: '-', plants: 0, streak: 0 };
  const earnedCount = badgeList.filter(b => b.earned).length;

  return (
    <div>
      <PageHeader
        eyebrow="Community · Rewards"
        title="Plant Care Rewards"
        subtitle="Gamification system to encourage plant monitoring and community engagement"
        actions={
          <>
            <span className="badge badge-green">{currentUser.name}</span>
            <span className="badge badge-purple">{earnedCount} of {badgeList.length} badges earned</span>
          </>
        }
      />

      <div className="stats-grid">
        <div className="glass-card stat-card">
          <div className="stat-icon tone-amber"><Icon name="star" size={22} /></div>
          <div className="stat-info">
            <div className="stat-label">Your Total Score</div>
            <h3>{currentUser.score}</h3>
            <div className="stat-sub">Top of the leaderboard</div>
          </div>
        </div>
        <div className="glass-card stat-card">
          <div className="stat-icon tone-lime"><Icon name="trophy" size={22} /></div>
          <div className="stat-info">
            <div className="stat-label">Global Rank</div>
            <h3>#{currentUser.rank}</h3>
            <div className="stat-sub">Across {sortedUsers.length} members</div>
          </div>
        </div>
        <div className="glass-card stat-card">
          <div className="stat-icon tone-purple"><Icon name="award" size={22} /></div>
          <div className="stat-info">
            <div className="stat-label">Badges Earned</div>
            <h3>{earnedCount}<span style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-muted)' }}> / {badgeList.length}</span></h3>
            <div className="stat-sub">Achievements unlocked</div>
          </div>
        </div>
        <div className="glass-card stat-card">
          <div className="stat-icon tone-red"><Icon name="flame" size={22} /></div>
          <div className="stat-info">
            <div className="stat-label">Day Streak</div>
            <h3>{currentUser.streak}</h3>
            <div className="stat-sub">Consecutive monitoring days</div>
          </div>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab ${activeTab === 'leaderboard' ? 'active' : ''}`} onClick={() => setActiveTab('leaderboard')}>
          <Icon name="trophy" size={14} /> Leaderboard
        </button>
        <button className={`tab ${activeTab === 'badges' ? 'active' : ''}`} onClick={() => setActiveTab('badges')}>
          <Icon name="award" size={14} /> Badges
        </button>
        <button className={`tab ${activeTab === 'points' ? 'active' : ''}`} onClick={() => setActiveTab('points')}>
          <Icon name="star" size={14} /> Points System
        </button>
      </div>

      {activeTab === 'leaderboard' && (
        <div className="glass-card section-card" style={{ marginBottom: 0 }}>
          <div className="section-head">
            <h2>Global Leaderboard</h2>
            <span className="badge badge-green">Live standings</span>
          </div>
          {sortedUsers.length > 0 ? (
            <div className="stack-sm">
              {sortedUsers.map((u, i) => (
                <div key={u.rank ?? i} className="leaderboard-row">
                  <div className="leaderboard-rank">{i < 3 ? u.badge : `#${u.rank ?? i + 1}`}</div>
                  <div className="leaderboard-info">
                    <h4>{u.name}</h4>
                    <p>@{u.username} · {u.plants} plants · {u.streak}-day streak</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="leaderboard-score">{u.score}</div>
                    <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>points</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">No leaderboard data yet.</div>
          )}
        </div>
      )}

      {activeTab === 'badges' && (
        <div className="glass-card section-card" style={{ marginBottom: 0 }}>
          <div className="section-head">
            <h2>Badge Collection</h2>
            <span className="badge badge-purple">{earnedCount} earned · {badgeList.length - earnedCount} in progress</span>
          </div>
          {badgeList.length === 0 ? (
            <div className="empty-state">No badges configured yet.</div>
          ) : (
            <div className="grid-3">
              {badgeList.map(b => (
                <div key={b.name} className={`glass-card badge-card ${b.earned ? 'earned' : 'locked'}`}>
                  <div className="badge-icon">{b.icon}</div>
                  <h4>{b.name}</h4>
                  <p>{b.desc}</p>
                  {b.earned ? (
                    <span className="badge badge-green" style={{ marginTop: '0.25rem' }}><Icon name="check" size={11} /> Earned</span>
                  ) : (
                    <div style={{ width: '100%', marginTop: '0.25rem' }}>
                      <div className="progress-bar">
                        <div className="fill" style={{ width: `${b.progress}%` }} />
                      </div>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.35rem' }}>{b.progress}% complete</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'points' && (
        <div className="glass-card section-card" style={{ marginBottom: 0 }}>
          <div className="section-head">
            <h2>How to Earn Points</h2>
            <span className="badge badge-blue">{POINT_RULES.length} actions</span>
          </div>
          <div className="stack-sm">
            {POINT_RULES.map((item, i) => (
              <div key={i} className="points-row">
                <div className="points-row-main">
                  <div className="points-row-title">{item.action}</div>
                  <div className="points-row-desc">{item.desc}</div>
                </div>
                <span className="points-val">{item.points}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
