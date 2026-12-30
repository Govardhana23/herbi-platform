import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchLatestCamera, processImage, detectObjects } from '../utils/api';
import DetectionPanel from '../components/DetectionPanel';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function LiveMonitor() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [pipelineStage, setPipelineStage] = useState(null); // 'segment' | 'detect' | 'done' | 'error'
  const [results, setResults] = useState(null);
  const [detections, setDetections] = useState([]);
  const [annotatedImage, setAnnotatedImage] = useState(null);
  const [cameraFeed, setCameraFeed] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  // Camera feed polling
  useEffect(() => {
    const fetchCamera = async () => {
      try {
        const data = await fetchLatestCamera();
        if (data && !data.error) setCameraFeed(data);
      } catch {}
    };
    fetchCamera();
    const interval = setInterval(fetchCamera, 5000);
    return () => clearInterval(interval);
  }, []);

  // File handling
  const handleFile = useCallback((f) => {
    if (!f) return;
    setFile(f);
    setResults(null);
    setDetections([]);
    setAnnotatedImage(null);
    setPipelineStage(null);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target.result);
    reader.readAsDataURL(f);
  }, []);

  const clearFile = useCallback(() => {
    setFile(null);
    setPreview(null);
    setResults(null);
    setDetections([]);
    setAnnotatedImage(null);
    setPipelineStage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith('image/')) handleFile(f);
  }, [handleFile]);

  const handleProcess = async () => {
    if (!file) return;
    setProcessing(true);
    setResults(null);
    setDetections([]);
    setAnnotatedImage(null);

    try {
      // Stage 1: Upload + Segment
      setPipelineStage('segment');
      const processResult = await processImage(file);
      setResults(processResult);

      // Stage 2: Detect
      setPipelineStage('detect');
      const detectResult = await detectObjects(file);
      setDetections(detectResult.detections || []);
      if (detectResult.annotated_image) setAnnotatedImage(detectResult.annotated_image);

      // Done
      setPipelineStage('done');
    } catch (err) {
      console.error(err);
      setPipelineStage('error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Overview · Capture & Analysis"
        title="Live Plant Monitor"
        subtitle="Upload a plant image and run the full segmentation, skeleton, detection and species-identification pipeline"
        actions={
          <>
            <span className="badge badge-green"><Icon name="scan" size={12} /> Pipeline ready</span>
            {cameraFeed?.timestamp && (
              <span className="page-meta">Camera updated {new Date(cameraFeed.timestamp * 1000).toLocaleTimeString()}</span>
            )}
          </>
        }
      />

      <div className="grid-2">
        <div className="stack">
          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>Upload Image</h2>
              <span className="badge badge-blue">JPG · PNG · max 5 MB</span>
            </div>
            <div
              className={`upload-zone ${dragOver ? 'dragover' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
            >
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => handleFile(e.target.files[0])}
              />
              <div className="upload-zone-icon"><Icon name="image" size={28} /></div>
              <div className="upload-zone-text">Click or drag an image here</div>
              <div className="upload-zone-hint">High-resolution, evenly lit plant photos work best</div>
            </div>

            {preview && (
              <div className="upload-preview">
                <img src={preview} alt="Selected plant" />
                <div className="upload-preview-info">
                  <div className="upload-preview-name">{file?.name || 'Selected image'}</div>
                  <div className="upload-preview-size">{formatBytes(file?.size)} · ready to analyze</div>
                </div>
                <button className="btn btn-primary" onClick={handleProcess} disabled={processing}>
                  {processing ? <span className="spinner" /> : <Icon name="play" size={13} />}
                  {processing ? 'Processing…' : 'Run Pipeline'}
                </button>
                <button className="btn btn-secondary" onClick={clearFile} disabled={processing} title="Clear image" aria-label="Clear image">
                  <Icon name="trash" size={14} />
                </button>
              </div>
            )}
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <h2>Processing Pipeline</h2>
            <div className="pipeline-stages">
              <div className={`pipeline-stage ${pipelineStage ? 'complete' : ''}`}>
                <Icon name="image" size={13} /><span>Upload</span>
              </div>
              <span className="pipeline-arrow">→</span>
              <div className={`pipeline-stage ${pipelineStage === 'segment' ? 'active' : pipelineStage && pipelineStage !== 'error' ? 'complete' : ''}`}>
                <Icon name="layers" size={13} /><span>Segment</span>
              </div>
              <span className="pipeline-arrow">→</span>
              <div className={`pipeline-stage ${pipelineStage === 'detect' ? 'active' : pipelineStage === 'done' ? 'complete' : ''}`}>
                <Icon name="scan" size={13} /><span>Detect</span>
              </div>
              <span className="pipeline-arrow">→</span>
              <div className={`pipeline-stage ${pipelineStage === 'done' ? 'complete' : pipelineStage === 'error' ? 'error' : ''}`}>
                <Icon name="flask" size={13} /><span>Classify</span>
              </div>
            </div>

            {pipelineStage === 'error' && (
              <div className="callout" style={{ marginTop: '1rem', background: 'rgba(251,113,133,0.06)', borderColor: 'rgba(251,113,133,0.18)' }}>
                <span className="callout-icon">⚠️</span>
                <span>An error occurred during processing. Check that the backend is running and try another image.</span>
              </div>
            )}
            {pipelineStage === 'done' && results && (
              <p className="control-note" style={{ borderTop: 'none', paddingTop: 0, marginTop: '0.9rem' }}>
                Pipeline finished · segmentation, skeletonization, detection and species classification all completed.
              </p>
            )}
          </div>

          <DetectionPanel detections={detections} annotatedImage={annotatedImage} isLoading={processing && pipelineStage === 'detect'} />
        </div>

        <div className="stack">
          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>Analysis Results</h2>
              <span className="badge badge-purple">Segmentation · Skeleton</span>
            </div>

            <div className="stack-sm" style={{ gap: '0.75rem' }}>
              <div className="media-frame">
                <span className="media-frame-label">Segmented plant</span>
                {results?.segmented ? (
                  <img src={results.segmented} alt="Segmented plant" />
                ) : (
                  <div className="media-frame-empty">
                    <Icon name="layers" size={26} />
                    <span>Segmentation output appears here</span>
                  </div>
                )}
              </div>
              <div className="media-frame">
                <span className="media-frame-label">Skeleton graph</span>
                {results?.skeleton ? (
                  <img src={results.skeleton} alt="Plant skeleton" style={{ filter: 'drop-shadow(0 0 6px rgba(182,240,79,0.35))' }} />
                ) : (
                  <div className="media-frame-empty">
                    <Icon name="graph" size={26} />
                    <span>Skeleton output appears here</span>
                  </div>
                )}
              </div>
            </div>

            {results?.species && (
              <div className="species-card">
                <div className="species-card-top">
                  <div className="species-card-icon"><Icon name="leaf" size={19} /></div>
                  <div style={{ minWidth: 0 }}>
                    <div className="species-card-label">Plant species identification</div>
                    <div className="species-card-name">{results.species}</div>
                  </div>
                  {results.pssi !== undefined && (
                    <div className="species-card-pssi">
                      <b style={{ color: results.pssi > 0.7 ? 'var(--green-light)' : 'var(--amber-light)' }}>
                        {results.pssi.toFixed(3)}
                      </b>
                      <small>PSSI score</small>
                    </div>
                  )}
                </div>
                <div className="row-wrap" style={{ paddingTop: '0.6rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <span className="badge badge-green"><Icon name="leaf" size={11} /> Species ID active</span>
                  <span className="badge badge-blue"><Icon name="scan" size={11} /> {detections.length} object{detections.length !== 1 ? 's' : ''} detected</span>
                </div>
              </div>
            )}
          </div>

          <div className="glass-card section-card" style={{ marginBottom: 0 }}>
            <div className="section-head">
              <h2>Live Camera Feed</h2>
              <span className="live-pulse" style={{ color: 'var(--green-light)', fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.12em' }}>LIVE</span>
            </div>
            <div className="media-frame tall">
              {cameraFeed?.original ? (
                <img src={cameraFeed.original} alt="Live camera feed" />
              ) : (
                <div className="media-frame-empty">
                  <Icon name="camera" size={28} />
                  <span>Waiting for camera data…</span>
                </div>
              )}
            </div>
            <p className="control-note">The camera feed refreshes automatically every 5 seconds.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
