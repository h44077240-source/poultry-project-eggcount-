import { useState, useEffect, useRef } from 'react'
import { gisApi } from '../services/api'
import type { GISMarker, EvidenceStatus } from '../types'
import { evidenceStatusBadgeClass, markerColor, makeMarkerIcon, formatDateTime, formatPercent } from '../utils/helpers'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'

// We load Leaflet from window (CDN in index.html)
declare const L: any

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'SUSPICIOUS', label: 'Suspicious' },
  { value: 'REVIEW_REQUIRED', label: 'Review Required' },
  { value: 'PENDING_SYNC', label: 'Pending' },
]

// Tile layer definitions
const TILE_LAYERS = {
  satellite: {
    url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    attribution: '© Google',
    label: 'Satellite',
  },
  street: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors',
    label: 'Street',
  },
}

export default function GISMapPage() {
  const navigate = useNavigate()
  const mapRef = useRef<any>(null)
  const tileLayerRef = useRef<any>(null)
  const mapDivRef = useRef<HTMLDivElement>(null)
  const [markers, setMarkers] = useState<GISMarker[]>([])
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<GISMarker | null>(null)
  const [mapMode, setMapMode] = useState<'satellite' | 'street'>('satellite')

  // Initialize Leaflet map with satellite as default
  useEffect(() => {
    if (!mapDivRef.current || mapRef.current) return
    if (typeof L === 'undefined') {
      console.error('Leaflet not loaded')
      return
    }

    const map = L.map(mapDivRef.current, { zoomControl: true }).setView([11.0890, 78.1220], 10)

    // Default satellite tile layer
    const satLayer = L.tileLayer(TILE_LAYERS.satellite.url, {
      attribution: TILE_LAYERS.satellite.attribution,
      maxZoom: 19,
    }).addTo(map)

    tileLayerRef.current = satLayer
    mapRef.current = map

    return () => {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
        tileLayerRef.current = null
      }
    }
  }, [])

  // Switch tile layer when mapMode changes
  useEffect(() => {
    if (!mapRef.current || typeof L === 'undefined') return
    if (tileLayerRef.current) {
      mapRef.current.removeLayer(tileLayerRef.current)
    }
    const layerDef = TILE_LAYERS[mapMode]
    const newLayer = L.tileLayer(layerDef.url, {
      attribution: layerDef.attribution,
      maxZoom: 19,
    }).addTo(mapRef.current)
    tileLayerRef.current = newLayer
  }, [mapMode])

  // Load and render markers
  useEffect(() => {
    gisApi.evidence(statusFilter ? { status: statusFilter } : {})
      .then(r => {
        setMarkers(r.data)
        renderMarkers(r.data)
      })
      .catch(() => toast.error('Failed to load map data'))
      .finally(() => setLoading(false))
  }, [statusFilter])

  const renderMarkers = (data: GISMarker[]) => {
    if (!mapRef.current || typeof L === 'undefined') return

    mapRef.current.eachLayer((layer: any) => {
      if (layer._giotag_marker) mapRef.current.removeLayer(layer)
    })

    data.forEach(marker => {
      const color = markerColor(marker.status)
      const svgIcon = L.divIcon({
        html: makeMarkerIcon(color),
        className: '',
        iconSize: [28, 36],
        iconAnchor: [14, 36],
        popupAnchor: [0, -36],
      })

      const lmarker = L.marker([marker.latitude, marker.longitude], { icon: svgIcon })
      lmarker._giotag_marker = true
      lmarker.addTo(mapRef.current)
      lmarker.on('click', () => setSelected(marker))

      const popupContent = `
        <div class="evidence-popup">
          <h4 style="color: var(--brand-600); margin-bottom: 4px;">${marker.evidence_number}</h4>
          <p>📷 <strong>Source:</strong> ${marker.officer_name}</p>
          <p>📅 <strong>Time:</strong> ${new Date(marker.capture_timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true })}</p>
          <p>📍 <strong>GPS:</strong> ${marker.latitude.toFixed(5)}, ${marker.longitude.toFixed(5)}</p>
          <p>🩺 <strong>Status:</strong> <span style="color: ${color}; font-weight: bold;">${marker.status.replace('_', ' ')}</span></p>
          ${marker.ai_confidence != null ? '<p>🧠 <strong>AI Confidence:</strong> ' + (marker.ai_confidence * 100).toFixed(0) + '%</p>' : ''}
        </div>
      `
      lmarker.bindPopup(popupContent)
    })
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">GIS Evidence Map</h1>
          <p className="page-subtitle">{markers.length} evidence records plotted</p>
        </div>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap', alignItems:'center' }}>
          {STATUS_FILTERS.map(f => (
            <button key={f.value}
              className={"btn btn-sm " + (statusFilter === f.value ? 'btn-primary' : 'btn-secondary')}
              onClick={() => setStatusFilter(f.value)}
            >{f.label}</button>
          ))}
        </div>
      </div>

      <div className="responsive-grid-map">
        <div>
          {/* Layer Toggle */}
          <div className="gis-map-toolbar" style={{ display:'flex', gap:8, marginBottom:8 }}>
            <button
              className={"btn btn-sm " + (mapMode === 'satellite' ? 'btn-primary' : 'btn-secondary')}
              onClick={() => setMapMode('satellite')}
            >🛰️ Satellite</button>
            <button
              className={"btn btn-sm " + (mapMode === 'street' ? 'btn-primary' : 'btn-secondary')}
              onClick={() => setMapMode('street')}
            >🗺️ Street</button>
          </div>

          <div style={{ position:'relative' }}>
            <div
              ref={mapDivRef}
              className="gis-map-canvas"
              style={{
                height: 580,
                borderRadius: 'var(--radius-lg)',
                overflow: 'hidden',
                border: '1px solid var(--border-subtle)',
              }}
            />
            {loading && (
              <div style={{ position:'absolute', top:'50%', left:'50%', transform:'translate(-50%,-50%)', zIndex:999 }}>
                <div className="spinner" />
              </div>
            )}
          </div>

          <div className="card" style={{ marginTop:12, padding:'12px 16px' }}>
            <div style={{ display:'flex', gap:20, flexWrap:'wrap' }}>
              {[
                { label:'Verified',       color:'#10b981' },
                { label:'Suspicious',     color:'#ef4444' },
                { label:'Review Required',color:'#f59e0b' },
                { label:'Pending/Other',  color:'#6366f1' },
              ].map(l => (
                <div key={l.label} style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <div style={{ width:12, height:12, borderRadius:'50%', background:l.color }} />
                  <span style={{ fontSize:'0.75rem', color:'var(--text-secondary)' }}>{l.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div>
          {selected ? (
            <div className="card">
              <div className="card-header">
                <h3 className="card-title" style={{ fontSize:'0.85rem' }}>Selected Evidence</h3>
                <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>✕</button>
              </div>
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                <span style={{ fontSize:'1rem', fontWeight:700, color:'var(--text-primary)' }}>
                  {selected.evidence_number}
                </span>
                <span className={evidenceStatusBadgeClass(selected.status)}>
                  {selected.status.replace('_', ' ')}
                </span>
                <div className="detail-item">
                  <span className="detail-label">Officer</span>
                  <span className="detail-value">{selected.officer_name}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Captured</span>
                  <span className="detail-value" style={{ fontSize:'0.8rem' }}>{formatDateTime(selected.capture_timestamp)}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">GPS</span>
                  <span className="detail-value" style={{ fontSize:'0.8rem' }}>
                    {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}
                  </span>
                </div>
                {selected.ai_confidence != null && (
                  <div className="detail-item">
                    <span className="detail-label">AI Confidence</span>
                    <span className="detail-value">{formatPercent(selected.ai_confidence)}</span>
                  </div>
                )}
                {selected.blockchain_status && (
                  <div className="detail-item">
                    <span className="detail-label">Blockchain</span>
                    <span className="detail-value">{selected.blockchain_status.replace('_', ' ')}</span>
                  </div>
                )}
                <button className="btn btn-primary btn-sm"
                  onClick={() => navigate("/evidence/" + selected.evidence_id)}>
                  View Full Details →
                </button>
              </div>
            </div>
          ) : (
            <div className="card" style={{ textAlign:'center', padding:40 }}>
              <div style={{ fontSize:32, marginBottom:8 }}>🛰️</div>
              <p style={{ color:'var(--text-muted)', fontSize:'0.85rem' }}>
                Click a marker on the map to see evidence details
              </p>
            </div>
          )}

          <div className="card" style={{ marginTop:12 }}>
            <h4 className="card-title" style={{ marginBottom:12, fontSize:'0.85rem' }}>Evidence Summary</h4>
            {[
              { label:'Total Plotted', value: markers.length },
              { label:'Verified', value: markers.filter(m => m.status === 'VERIFIED').length, color:'#10b981' },
              { label:'Suspicious', value: markers.filter(m => m.status === 'SUSPICIOUS').length, color:'#ef4444' },
              { label:'Review Required', value: markers.filter(m => m.status === 'REVIEW_REQUIRED').length, color:'#f59e0b' },
            ].map(s => (
              <div key={s.label} style={{ display:'flex', justifyContent:'space-between', padding:'6px 0', borderBottom:'1px solid var(--border-subtle)' }}>
                <span style={{ fontSize:'0.8rem', color:'var(--text-secondary)' }}>{s.label}</span>
                <span style={{ fontSize:'0.8rem', fontWeight:700, color: s.color || 'var(--text-primary)' }}>{s.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
