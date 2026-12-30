import { NavLink } from 'react-router-dom';
import ConnectionStatus from './ConnectionStatus';
import Icon from './icons';

const navItems = [
  { section: 'Overview', items: [
    { to: '/', icon: 'dashboard', label: 'Dashboard' },
    { to: '/monitor', icon: 'camera', label: 'Live Monitor' },
  ]},
  { section: 'Analysis', items: [
    { to: '/graph', icon: 'graph', label: 'Graph Analysis' },
    { to: '/stress', icon: 'bolt', label: 'Stress Propagation' },
    { to: '/twin', icon: 'sprout', label: 'Digital Twin 3D' },
    { to: '/simulator', icon: 'sparkles', label: 'Growth Simulator' },
  ]},
  { section: 'Intelligence', items: [
    { to: '/assistant', icon: 'bot', label: 'AI Assistant' },
    { to: '/report', icon: 'clipboard', label: 'Health Report' },
    { to: '/timeline', icon: 'calendar', label: 'Health Timeline' },
    { to: '/environment', icon: 'thermometer', label: 'Environment' },
  ]},
  { section: 'Community', items: [
    { to: '/community', icon: 'users', label: 'Community' },
    { to: '/gamification', icon: 'trophy', label: 'Gamification' },
    { to: '/map', icon: 'globe', label: 'Global Map' },
    { to: '/passport', icon: 'idcard', label: 'Plant Passport' },
  ]},
];

export default function Sidebar({ collapsed, onToggle }) {
  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-brand">
        <div className="logo">
          <Icon name="leaf" size={22} strokeWidth={1.9} />
        </div>
        <div className="brand-text">
          <h2>Herbi</h2>
          <span>Plant Intelligence</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        {navItems.map((section) => (
          <div className="nav-section" key={section.section}>
            <div className="nav-section-title">{section.section}</div>
            {section.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                title={item.label}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <span className="nav-icon"><Icon name={item.icon} size={18} /></span>
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <ConnectionStatus />
        <button
          className="sidebar-toggle-btn"
          onClick={onToggle}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={16} />
        </button>
      </div>
    </aside>
  );
}
