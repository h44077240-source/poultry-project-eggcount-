import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import krLogo from '../kr-logo.png'
import toast from 'react-hot-toast'
import { Eye, EyeOff, Lock, Mail, Map, Shield, Zap, Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function LoginPage() {
  const { login, isAuthenticated, loading } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('admin@giotag.gov')
  const [password, setPassword] = useState('Admin@123!')
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const { t, i18n } = useTranslation()

  if (!loading && isAuthenticated) return <Navigate to="/" replace />

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      await login(email, password)
      toast.success('Welcome back!')
      navigate('/')
    } catch (err: any) {
      if (err?.response?.status === 429) {
        const retryAfter = err?.response?.headers?.['retry-after'] || '30'
        const msg = `Rate limit: Too many requests from your network. Please wait ${retryAfter} seconds and try again.`
        setError(msg)
        toast.error(msg)
      } else if (!err?.response) {
        const msg = 'Network error or server busy. Please check your connection and retry.'
        setError(msg)
        toast.error(msg)
      } else {
        const msg = err?.response?.data?.detail || 'Login failed. Check your credentials.'
        setError(msg)
        toast.error(msg)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const quickLogin = async (preset: { email: string; password: string }) => {
    if (submitting) return
    setEmail(preset.email)
    setPassword(preset.password)
    setError('')
    setSubmitting(true)
    try {
      await login(preset.email, preset.password)
      toast.success('Welcome back!')
      navigate('/')
    } catch (err: any) {
      if (err?.response?.status === 429) {
        const retryAfter = err?.response?.headers?.['retry-after'] || '30'
        const msg = `Rate limit: Too many requests from your network. Please wait ${retryAfter} seconds and try again.`
        setError(msg)
        toast.error(msg)
      } else if (!err?.response) {
        const msg = 'Network error or server busy. Please check your connection and retry.'
        setError(msg)
        toast.error(msg)
      } else {
        const msg = err?.response?.data?.detail || 'Login failed. Check your credentials.'
        setError(msg)
        toast.error(msg)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const demoAccounts = [
    { label: '⚡ Super Admin', email: 'admin@giotag.gov', password: 'Admin@123!' },
    { label: 'Dept Admin', email: 'deptadmin@giotag.gov', password: 'DeptAdmin@123!' },
    { label: 'Field Officer', email: 'officer1@giotag.gov', password: 'Officer@123!' },
    { label: 'Viewer', email: 'viewer@giotag.gov', password: 'Viewer@123!' },
  ]

  return (
    <div className="auth-page">
      {/* Left side: Premium Illustration / Branding */}
      <div className="auth-illustration">
        <div className="auth-shapes">
          <div className="shape shape-1"></div>
          <div className="shape shape-2"></div>
          <div className="shape shape-3"></div>
        </div>
        <div className="auth-illustration-content">
          <div className="auth-brand-badge">
            <img src={krLogo} alt="KR Group Logo" style={{ height: '32px', width: 'auto', objectFit: 'contain', marginRight: '8px' }} />
            <span>KR Group POULTRY</span>
          </div>
          <h1 className="auth-hero-title">
            {t('login.heroTitle')}
          </h1>
          <p className="auth-hero-subtitle">
            {t('login.heroSubtitle')}
          </p>
          
          <div className="auth-features">
            <div className="feature-item">
              <div className="feature-icon"><Map /></div>
              <div>
                <h4>{t('login.eggCountFeat')}</h4>
                <p>{t('login.eggCountFeatSub')}</p>
              </div>
            </div>
            <div className="feature-item">
              <div className="feature-icon"><Zap /></div>
              <div>
                <h4>{t('login.analyticsFeat')}</h4>
                <p>{t('login.analyticsFeatSub')}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right side: Login Form */}
      <div className="auth-content">
        {/* Mobile-Only Brand Header with Official Logo */}
        <div className="auth-mobile-brand">
          <div className="auth-mobile-logo-circle">
            <img src={krLogo} alt="KR Group Logo" className="auth-mobile-logo-img" />
          </div>
          <div className="auth-mobile-brand-meta">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <h1 className="auth-mobile-company">KR Group</h1>
              <span className="auth-mobile-badge-pill">POULTRY</span>
            </div>
            <span className="auth-mobile-sub">AI Vision & Automated Inspection</span>
          </div>
        </div>

        <div className="auth-card">
          {/* Top-Right Language Toggle Switcher */}
          <div className="auth-card-topbar">
            <div className="auth-card-brand-tag desktop-only">
              <Shield size={14} color="#6366f1" />
              <span>KR Group Portal</span>
            </div>
            <button
              type="button"
              className="auth-lang-btn"
              onClick={() => {
                const nextLang = i18n.language?.startsWith('ta') ? 'en' : 'ta'
                i18n.changeLanguage(nextLang)
              }}
              title="Switch Language / மொழி மாற்றவும்"
            >
              <Globe size={14} />
              <span>{i18n.language?.startsWith('ta') ? '🇮🇳 தமிழ்' : '🇬🇧 English'}</span>
            </button>
          </div>

          <div className="auth-header">
            <h2>{t('login.welcome')}</h2>
            <p>{t('login.subtitle')}</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {error && <div className="error-box slide-down">{error}</div>}

            <div className="form-group">
              <label className="form-label">{t('login.emailLabel')}</label>
              <div className="input-with-icon">
                <Mail className="input-icon" size={18} />
                <input
                  className="form-input glass-input"
                  type="text"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="admin@giotag.gov or admin"
                  autoComplete="username"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">{t('login.passwordLabel')}</label>
              <div className="input-with-icon">
                <Lock className="input-icon" size={18} />
                <input
                  className="form-input glass-input"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPass(!showPass)}
                >
                  {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-lg auth-submit-btn" disabled={submitting}>
              {submitting ? <><div className="spinner" style={{width:18,height:18}} /> {t('login.authenticating')}</> : t('login.signInBtn')}
            </button>
          </form>

          {/* Demo accounts section */}
          <div className="demo-section">
            <div className="demo-divider">
              <span>{t('login.demoAccounts')}</span>
            </div>
            <div className="demo-grid">
              {demoAccounts.map(acc => (
                <button
                  key={acc.email}
                  type="button"
                  className="btn btn-secondary btn-sm demo-btn"
                  onClick={() => quickLogin(acc)}
                  disabled={submitting}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Footer Note */}
          <div className="auth-footer-note">
            <span>🔒 256-bit Encrypted • KR Group Poultry Intelligence</span>
          </div>

        </div>
      </div>
    </div>
  )
}
