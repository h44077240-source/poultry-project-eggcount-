import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { evidenceApi } from '../services/api'
import type { Evidence, EvidenceStatus, PaginatedResponse } from '../types'
import {
  formatDateTime, formatBytes, evidenceStatusBadgeClass,
  aiStatusBadgeClass, truncateHash
} from '../utils/helpers'
import { Search, Eye, Trash2, Filter, RefreshCw, Upload } from 'lucide-react'
import UploadEvidenceModal from '../components/UploadEvidenceModal'
import { useAuth } from '../hooks/useAuth'
import toast from 'react-hot-toast'

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'All Statuses' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'SUSPICIOUS', label: 'Suspicious' },
  { value: 'REVIEW_REQUIRED', label: 'Review Required' },
  { value: 'PENDING_SYNC', label: 'Pending Sync' },
  { value: 'UPLOADED', label: 'Uploaded' },
  { value: 'REJECTED', label: 'Rejected' },
]

export default function EvidencePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isRestrictedRole = user?.role === 'FIELD_OFFICER' || user?.role === 'VIEWER'
  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'DEPT_ADMIN'

  const [data, setData] = useState<PaginatedResponse<Evidence> | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [showUploadModal, setShowUploadModal] = useState(false)

  const fetchData = useCallback(() => {
    setLoading(true)
    evidenceApi.list({
      page, page_size: 15,
      ...(search && { search }),
      ...(status && { status }),
    }).then(r => setData(r.data))
      .catch(() => toast.error('Failed to load evidence'))
      .finally(() => setLoading(false))
  }, [page, search, status])

  useEffect(() => { fetchData() }, [fetchData])

  const handleDelete = async (id: string, num: string) => {
    if (!confirm(`Delete evidence ${num}? This cannot be undone.`)) return
    try {
      await evidenceApi.delete(id)
      toast.success(`Evidence ${num} deleted`)
      fetchData()
    } catch {
      toast.error('Delete failed')
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('evidence.title', 'Evidence Records')}</h1>
          <p className="page-subtitle">{data?.total ?? 0} {t('common.total', 'total records')}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-primary btn-sm" onClick={() => setShowUploadModal(true)}>
            <Upload size={14} /> {t('evidence.uploadBtn', 'Upload Evidence')}
          </button>
          <button className="btn btn-secondary btn-sm" onClick={fetchData}>
            <RefreshCw size={14} /> {t('common.refresh', 'Refresh')}
          </button>
        </div>
      </div>

      <div className="filters-bar">
        <div className="search-input-wrapper">
          <Search size={14} />
          <input
            className="form-input search-input"
            placeholder={t('evidence.searchPlaceholder', 'Search by evidence number...')}
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
          />
        </div>
        {!isRestrictedRole && (
          <select className="form-select evidence-status-select"
            value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
            {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.value === '' ? t('evidence.allStatuses', o.label) : o.label}</option>)}
          </select>
        )}
      </div>

      {/* Desktop Table View */}
      <div className="card desktop-only-table" style={{ padding:0 }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>{t('evidence.evidenceId', 'Evidence #')}</th>
                {!isRestrictedRole && <th>{t('evidence.status', 'Status')}</th>}
                <th>Officer</th>
                <th>{t('evidence.created', 'Captured')}</th>
                <th>Size</th>
                <th>Hash</th>
                {!isRestrictedRole && <th>{t('evidence.aiVerification', 'AI')}</th>}
                <th>{t('evidence.actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={isRestrictedRole ? 6 : 8} style={{ textAlign:'center', padding:40, color:'var(--text-muted)' }}>
                  <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}>
                    <div className="spinner" /> Loading...
                  </div>
                </td></tr>
              ) : !data?.items.length ? (
                <tr><td colSpan={isRestrictedRole ? 6 : 8} style={{ textAlign:'center', padding:40, color:'var(--text-muted)' }}>
                  No evidence found
                </td></tr>
              ) : data.items.map(ev => (
                <tr key={ev.id}>
                  <td>
                    <span style={{ fontWeight:600, color:'var(--text-primary)', fontSize:'0.85rem' }}>
                      {ev.evidence_number}
                    </span>
                  </td>
                  {!isRestrictedRole && <td><span className={evidenceStatusBadgeClass(ev.status)}>{ev.status.replace('_', ' ')}</span></td>}
                  <td style={{ color:'var(--text-primary)', fontSize:'0.85rem' }}>{ev.user?.full_name ?? '—'}</td>
                  <td style={{ fontSize:'0.8rem' }}>{formatDateTime(ev.created_at)}</td>
                  <td style={{ fontSize:'0.8rem' }}>{formatBytes(ev.image_size_bytes)}</td>
                  <td>
                    <span className="hash-display">{truncateHash(ev.image_sha256_hash)}</span>
                  </td>
                  {!isRestrictedRole && <td>
                    {ev.ai_verification ? (
                      <span className={aiStatusBadgeClass(ev.ai_verification.status)}>
                        {ev.ai_verification.status}
                      </span>
                    ) : '—'}
                  </td>}
                  <td>
                    <div style={{ display:'flex', gap:6 }}>
                      <button className="btn btn-secondary btn-sm"
                        onClick={() => navigate(`/evidence/${ev.id}`)} title="View">
                        <Eye size={14} />
                      </button>
                      {!isRestrictedRole && (
                        <button className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(ev.id, ev.evidence_number)} title="Delete">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card List View */}
      <div className="mobile-card-list">
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
            <div className="spinner" style={{ margin: '0 auto 10px', width: 24, height: 24 }} />
            Loading evidence records...
          </div>
        ) : !data?.items.length ? (
          <div className="card" style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
            No evidence records found.
          </div>
        ) : (
          data.items.map(ev => (
            <div key={ev.id} className="card" style={{ padding: '16px 14px', borderRadius: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text-primary)' }}>
                  {ev.evidence_number}
                </span>
                {!isRestrictedRole && (
                  <span className={evidenceStatusBadgeClass(ev.status)} style={{ fontSize: '0.72rem', padding: '3px 8px' }}>
                    {ev.status.replace('_', ' ')}
                  </span>
                )}
              </div>

              <div style={{ background: 'var(--bg-elevated)', borderRadius: 10, padding: '10px 12px', fontSize: '0.76rem', marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Officer:</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{ev.user?.full_name ?? '—'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Captured:</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{formatDateTime(ev.created_at)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Size:</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{formatBytes(ev.image_size_bytes)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Hash:</span>
                  <span className="hash-display" style={{ fontSize: '0.7rem' }}>{truncateHash(ev.image_sha256_hash, 16)}</span>
                </div>
                {ev.ai_verification && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, borderTop: '1px solid var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>AI Verification:</span>
                    <span className={aiStatusBadgeClass(ev.ai_verification.status)} style={{ fontSize: '0.7rem' }}>
                      {ev.ai_verification.status}
                    </span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ flex: 1, justifyContent: 'center', padding: '8px 12px', fontWeight: 600 }}
                  onClick={() => navigate(`/evidence/${ev.id}`)}
                >
                  <Eye size={14} /> View Details
                </button>
                {!isRestrictedRole && (
                  <button
                    className="btn btn-danger btn-sm"
                    style={{ padding: '8px 12px' }}
                    onClick={() => handleDelete(ev.id, ev.evidence_number)}
                    title="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {data && data.pages > 1 && (
        <div className="card" style={{ padding: 0, marginTop: 12 }}>
          <div className="pagination" style={{ padding:'12px 16px', justifyContent:'space-between' }}>
            <span className="pagination-info">
              Page {page} of {data.pages} ({data.total} total)
            </span>
            <div style={{ display:'flex', gap:6 }}>
              <button className="page-btn" onClick={() => setPage(p => Math.max(1, p-1))} disabled={page === 1}>‹</button>
              {Array.from({ length: Math.min(5, data.pages) }, (_, i) => {
                const p = page <= 3 ? i+1 : page - 2 + i
                if (p < 1 || p > data.pages) return null
                return <button key={p} className={`page-btn${p === page ? ' active' : ''}`} onClick={() => setPage(p)}>{p}</button>
              })}
              <button className="page-btn" onClick={() => setPage(p => Math.min(data.pages, p+1))} disabled={page === data.pages}>›</button>
            </div>
          </div>
        </div>
      )}
      {showUploadModal && (
        <UploadEvidenceModal
          onClose={() => setShowUploadModal(false)}
          onSuccess={() => {
            setShowUploadModal(false)
            fetchData()
          }}
        />
      )}
    </div>
  )
}
