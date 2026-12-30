import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import LiveMonitor from './pages/LiveMonitor';
import GraphAnalysis from './pages/GraphAnalysis';
import StressPropagation from './pages/StressPropagation';
import DigitalTwin from './pages/DigitalTwin';
import AIAssistant from './pages/AIAssistant';
import Community from './pages/Community';
import Gamification from './pages/Gamification';
import GlobalMap from './pages/GlobalMap';
import HealthReport from './pages/HealthReport';
import PlantPassport from './pages/PlantPassport';
import HealthTimeline from './pages/HealthTimeline';
import Environment from './pages/Environment';
import GrowthSimulator from './pages/GrowthSimulator';
import './App.css';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function App() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <BrowserRouter>
      <ScrollToTop />
      <div className="app-layout">
        <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} />
        <main className={`main-content ${sidebarCollapsed ? 'collapsed' : ''}`}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/monitor" element={<LiveMonitor />} />
            <Route path="/graph" element={<GraphAnalysis />} />
            <Route path="/stress" element={<StressPropagation />} />
            <Route path="/twin" element={<DigitalTwin />} />
            <Route path="/assistant" element={<AIAssistant />} />
            <Route path="/community" element={<Community />} />
            <Route path="/gamification" element={<Gamification />} />
            <Route path="/map" element={<GlobalMap />} />
            <Route path="/report" element={<HealthReport />} />
            <Route path="/passport" element={<PlantPassport />} />
            <Route path="/timeline" element={<HealthTimeline />} />
            <Route path="/environment" element={<Environment />} />
            <Route path="/simulator" element={<GrowthSimulator />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
