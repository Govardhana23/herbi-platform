import { useState } from 'react';
import Icon from './icons';

export default function DetectionPanel({ detections = [], annotatedImage = null, isLoading = false }) {
  const [showImage, setShowImage] = useState(true);

  if (!detections.length && !isLoading) {
    return (
      <div className="detection-panel empty">
        <div className="detection-empty-icon"><Icon name="scan" size={22} /></div>
        <p><strong>No detections yet.</strong><br /><span>Upload an image to start.</span></p>
      </div>
    );
  }

  const avgConf = detections.length
    ? (detections.reduce((s, d) => s + d.confidence, 0) / detections.length)
    : 0;

  // Group by class
  const classCounts = {};
  detections.forEach(d => { classCounts[d.class] = (classCounts[d.class] || 0) + 1; });

  return (
    <div className="detection-panel">
      {isLoading && (
        <div className="detection-loading">
          <div className="spinner" />
          <span>Analyzing image...</span>
        </div>
      )}

      {annotatedImage && showImage && (
        <div className="detection-image-container">
          <img src={annotatedImage} alt="Detection result" className="detection-image" />
        </div>
      )}

      <div className="detection-summary">
        <div className="detection-stat">
          <span className="stat-value">{detections.length}</span>
          <span className="stat-label">Objects</span>
        </div>
        <div className="detection-stat">
          <span className="stat-value">{(avgConf * 100).toFixed(0)}%</span>
          <span className="stat-label">Avg Confidence</span>
        </div>
        <div className="detection-stat">
          <span className="stat-value">{Object.keys(classCounts).length}</span>
          <span className="stat-label">Classes</span>
        </div>
      </div>

      <div className="detection-list">
        {detections.map((d, i) => (
          <div key={i} className="detection-item">
            <div className="detection-item-header">
              <span className="detection-class">{d.class}</span>
              <span className="detection-conf">{(d.confidence * 100).toFixed(1)}%</span>
            </div>
            <div className="confidence-bar">
              <div
                className="confidence-fill"
                style={{
                  width: `${d.confidence * 100}%`,
                  background: d.confidence > 0.7 ? 'var(--green-primary)' : d.confidence > 0.4 ? 'var(--amber, #f59e0b)' : 'var(--red, #ef4444)'
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
