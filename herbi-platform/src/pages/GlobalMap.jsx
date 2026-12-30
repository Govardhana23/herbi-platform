import { useState, useEffect, useRef } from 'react';
import { fetchPlants } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';

const STRESS_COLORS = {
  Healthy: '#b6f04f',
  Mild: '#fbbf24',
  Moderate: '#fb923c',
  Severe: '#fb7185',
};

const stressColor = (stress) => STRESS_COLORS[stress] || '#60a5fa';

export default function GlobalMap() {
  const [plants, setPlants] = useState([]);
  const [loading, setLoading] = useState(true);
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const [filter, setFilter] = useState('all');
  const [selectedPlant, setSelectedPlant] = useState(null);

  // Fetch plants from backend
  useEffect(() => {
    fetchPlants()
      .then(data => {
        setPlants(data || []);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  // Compute filtered plants (used by map useEffect below)
  const filteredPlants = filter === 'all' ? (plants || []) :
    filter === 'healthy' ? (plants || []).filter(p => p.stress === 'Healthy') :
    filter === 'mild' ? (plants || []).filter(p => p.stress === 'Mild') :
    (plants || []).filter(p => p.stress === 'Moderate' || p.stress === 'Severe');

  // Load Leaflet map — MUST be above all early returns (React Rules of Hooks)
  useEffect(() => {
    if (loading || !plants || plants.length === 0) return;

    let cancelled = false;
    async function loadMap() {
      const L = await import('leaflet');
      await import('leaflet/dist/leaflet.css');

      if (cancelled || !mapRef.current) return;
      if (mapInstance.current) {
        mapInstance.current.remove();
      }

      const map = L.map(mapRef.current, {
        center: [20.5937, 78.9629],
        zoom: 5,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
        attribution: '&copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
        maxZoom: 16,
      }).addTo(map);

      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 16,
        pane: 'overlayPane',
      }).addTo(map);

      filteredPlants.forEach(plant => {
        const color = stressColor(plant.stress);

        const icon = L.divIcon({
          className: 'custom-marker',
          html: `<div style="width:16px;height:16px;border-radius:50%;background:${color};border:2px solid rgba(255,255,255,0.55);box-shadow:0 0 12px ${color}90;cursor:pointer;"></div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });

        const marker = L.marker(plant.location, { icon }).addTo(map);
        marker.bindPopup(`
          <div style="font-family:Inter,sans-serif;padding:4px;min-width:160px;">
            <strong>${plant.img} ${plant.name}</strong><br/>
            <em style="font-size:0.8em;color:#8fa397;">${plant.species}</em><br/>
            <span style="font-size:0.85em;">PSSI: <strong>${Number(plant.pssi).toFixed(2)}</strong></span><br/>
            <span style="font-size:0.85em;">Status: <strong style="color:${color}">${plant.stress}</strong></span><br/>
            <span style="font-size:0.8em;color:#8fa397;">Owner: ${plant.owner}</span>
          </div>
        `);

        marker.on('click', () => setSelectedPlant(plant));
      });

      mapInstance.current = map;

      setTimeout(() => map.invalidateSize(), 100);
    }
    loadMap();
    return () => {
      cancelled = true;
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, [filter, loading, plants]);

  // Early returns AFTER all hooks
  if (loading) return (
    <div>
      <PageHeader eyebrow="Community · Map" title="Global Plant Health Map" subtitle="Geographic visualization of plant health status across locations" />
      <div className="page-loading">Loading global map…</div>
    </div>
  );

  if (!plants || plants.length === 0) {
    return (
      <div>
        <PageHeader eyebrow="Community · Map" title="Global Plant Health Map" subtitle="Geographic visualization of plant health status across locations" />
        <div className="glass-card section-card empty-state" style={{ padding: '3rem 1.5rem' }}>
          <p><strong>No plant location data available yet.</strong></p>
          <p>Deploy plants to start monitoring them on the map.</p>
        </div>
      </div>
    );
  }

  const statsGlobal = {
    healthy: plants.filter(p => p.stress === 'Healthy').length,
    mild: plants.filter(p => p.stress === 'Mild').length,
    moderate: plants.filter(p => p.stress === 'Moderate').length,
    severe: plants.filter(p => p.stress === 'Severe').length,
  };
  const total = plants.length;

  const distribution = [
    { label: 'Healthy', count: statsGlobal.healthy, color: 'linear-gradient(90deg, #84cc16, #d9fb8f)' },
    { label: 'Mild stress', count: statsGlobal.mild, color: 'linear-gradient(90deg, #f59e0b, #fde68a)' },
    { label: 'Moderate stress', count: statsGlobal.moderate, color: 'linear-gradient(90deg, #f97316, #fdba74)' },
    { label: 'Severe stress', count: statsGlobal.severe, color: 'linear-gradient(90deg, #f43f5e, #fda4af)' },
  ];

  const filters = [
    { key: 'all', label: 'All plants', count: total },
    { key: 'healthy', label: 'Healthy', count: statsGlobal.healthy },
    { key: 'mild', label: 'Mild', count: statsGlobal.mild },
    { key: 'stressed', label: 'Stressed', count: statsGlobal.moderate + statsGlobal.severe },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Community · Map"
        title="Global Plant Health Map"
        subtitle="Geographic visualization of plant health status across locations"
        actions={
          <>
            <span className="badge badge-blue"><Icon name="mapPin" size={11} /> {total} plants mapped</span>
            <span className="badge badge-green">{statsGlobal.healthy} healthy</span>
            {(statsGlobal.moderate + statsGlobal.severe) > 0 && (
              <span className="badge badge-red">{statsGlobal.moderate + statsGlobal.severe} stressed</span>
            )}
          </>
        }
      />

      <div className="row-wrap" style={{ marginBottom: '1.25rem' }}>
        <div className="segmented" role="group" aria-label="Filter plants by health status">
          {filters.map(f => (
            <button
              key={f.key}
              className={filter === f.key ? 'active' : ''}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              <span style={{ opacity: 0.65, fontVariantNumeric: 'tabular-nums' }}>{f.count}</span>
            </button>
          ))}
        </div>
        <span className="page-meta" style={{ marginLeft: 'auto' }}>
          {filteredPlants.length} of {total} plants shown · scroll zoom disabled
        </span>
      </div>

      <div className="map-layout">
        <div className="glass-card section-card" style={{ marginBottom: 0 }}>
          <div className="section-head">
            <h2>Plant Health Map</h2>
            <span className="badge badge-green"><span className="live-dot" style={{ width: 6, height: 6 }} /> Live positions</span>
          </div>
          <div className="map-container" ref={mapRef} style={{ height: '560px' }} />
        </div>

        <div className="stack">
          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>Health Distribution</h2>
              <span className="badge badge-purple">{total} plants</span>
            </div>
            {distribution.map(d => (
              <div key={d.label} className="breakdown-row">
                <div className="breakdown-head">
                  <span>{d.label}</span>
                  <span>{d.count} / {total}</span>
                </div>
                <div className="progress-bar">
                  <div
                    className="fill"
                    style={{
                      width: `${total ? (d.count / total) * 100 : 0}%`,
                      background: d.color,
                      boxShadow: 'none',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>Selected Plant</h2>
              {selectedPlant && (
                <span className={`badge ${selectedPlant.stress === 'Healthy' ? 'badge-green' : selectedPlant.stress === 'Mild' ? 'badge-amber' : 'badge-red'}`}>
                  {selectedPlant.stress}
                </span>
              )}
            </div>
            {selectedPlant ? (
              <div className="animate-in">
                <div className="species-banner">
                  <div className="species-banner-icon"><span style={{ fontSize: '1.2rem' }}>{selectedPlant.img}</span></div>
                  <div style={{ minWidth: 0 }}>
                    <div className="species-banner-label">Plant</div>
                    <div className="species-banner-name" style={{ fontStyle: 'normal' }}>{selectedPlant.name}</div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.7rem' }}>
                  <div className="report-metric">
                    <label>PSSI Score</label>
                    <span style={{ color: stressColor(selectedPlant.stress) }}>{Number(selectedPlant.pssi).toFixed(2)}</span>
                  </div>
                  <div className="report-metric">
                    <label>Owner</label>
                    <span style={{ fontSize: '0.94rem' }}>{selectedPlant.owner}</span>
                  </div>
                  <div className="report-metric" style={{ gridColumn: '1 / -1' }}>
                    <label>Species</label>
                    <span style={{ fontSize: '0.9rem', fontStyle: 'italic' }}>{selectedPlant.species}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="empty-state" style={{ padding: '1.5rem 1rem' }}>
                Click any marker on the map to inspect a plant.
              </div>
            )}
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <h2>Map Legend</h2>
            <div className="stack-sm">
              {[
                { color: STRESS_COLORS.Healthy, label: 'Healthy (PSSI > 0.75)' },
                { color: STRESS_COLORS.Mild, label: 'Mild stress (PSSI 0.50 – 0.75)' },
                { color: STRESS_COLORS.Moderate, label: 'Moderate stress (PSSI 0.35 – 0.50)' },
                { color: STRESS_COLORS.Severe, label: 'Severe stress (PSSI < 0.35)' },
              ].map(item => (
                <div key={item.label} className="legend-item">
                  <span className="legend-dot" style={{ background: item.color, boxShadow: `0 0 8px ${item.color}80` }} />
                  {item.label}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
