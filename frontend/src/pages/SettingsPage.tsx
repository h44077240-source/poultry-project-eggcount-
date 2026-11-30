import { useState, useEffect } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { Settings, Shield, Database, Cpu, Blocks, Globe, Sun, Moon, UserCheck } from 'lucide-react'

export default function SettingsPage() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('theme') || 'dark'
  })

  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.classList.add('light')
    } else {
      document.documentElement.classList.remove('light')
    }
    localStorage.setItem('theme', theme)
  }, [theme])

  const handleLanguageChange = (lng: string) => {
    i18n.changeLanguage(lng)
  }

  return (
    <div className="settings-container">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">{t('sidebar.items.settings', 'Settings')}</h1>
          <p className="page-subtitle">{t('settings.subtitle', 'System configuration, display preferences and account overview')}</p>
        </div>
      </div>

      {/* Account & Session Card */}
      <div className="settings-card">
        <div className="settings-card-header">
          <h3 className="settings-card-title">
            <UserCheck size={18} color="var(--brand-400)" />
            {t('settings.currentSession', 'Active Session & Profile')}
          </h3>
          <span style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 700, background: 'rgba(16, 185, 129, 0.12)', padding: '3px 8px', borderRadius: 12 }}>
            ● Active
          </span>
        </div>
        <div className="settings-session-grid">
          <div className="settings-session-box">
            <span className="settings-session-label">{t('settings.fullName', 'Full Name')}</span>
            <span className="settings-session-val">{user?.full_name || 'Administrator'}</span>
          </div>
          <div className="settings-session-box">
            <span className="settings-session-label">{t('settings.username', 'Username')}</span>
            <span className="settings-session-val" style={{ color: 'var(--brand-400)' }}>
              {user?.username ? `@${user.username}` : '@admin'}
            </span>
          </div>
          <div className="settings-session-box">
            <span className="settings-session-label">{t('settings.role', 'Access Role')}</span>
            <span className="settings-session-val" style={{ color: '#f59e0b' }}>
              {user?.role?.replace('_', ' ') || 'SUPER ADMIN'}
            </span>
          </div>
          <div className="settings-session-box">
            <span className="settings-session-label">{t('settings.email', 'Email Address')}</span>
            <span className="settings-session-val" style={{ fontSize: '0.84rem' }}>
              {user?.email || 'admin@giotag.gov'}
            </span>
          </div>
        </div>
      </div>

      {/* Preferences & Display Card */}
      <div className="settings-card">
        <div className="settings-card-header">
          <h3 className="settings-card-title">
            <Globe size={18} color="#3b82f6" />
            {t('settings.preferences', 'Display & Language Preferences')}
          </h3>
        </div>
        <div className="settings-list">
          <div className="settings-row">
            <div>
              <div className="settings-key">{t('settings.appLanguage', 'Platform Language')}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {t('settings.langDesc', 'Select your preferred interface language')}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: i18n.language === 'en' ? '2px solid var(--brand-500)' : '1px solid var(--border-subtle)',
                  background: i18n.language === 'en' ? 'rgba(56, 189, 248, 0.16)' : 'var(--bg-elevated)',
                  color: i18n.language === 'en' ? 'var(--brand-400)' : 'var(--text-secondary)',
                  transition: 'all 0.2s ease',
                }}
              >
                🇬🇧 English
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('ta')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: i18n.language?.startsWith('ta') ? '2px solid #f59e0b' : '1px solid var(--border-subtle)',
                  background: i18n.language?.startsWith('ta') ? 'rgba(245, 158, 11, 0.16)' : 'var(--bg-elevated)',
                  color: i18n.language?.startsWith('ta') ? '#f59e0b' : 'var(--text-secondary)',
                  transition: 'all 0.2s ease',
                }}
              >
                🇮🇳 தமிழ்
              </button>
            </div>
          </div>

          <div className="settings-row">
            <div>
              <div className="settings-key">{t('settings.themeMode', 'Theme Mode')}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {theme === 'dark' ? 'Dark theme (Default)' : 'Light theme'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 14px',
                borderRadius: 8,
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                transition: 'all 0.2s ease',
              }}
            >
              {theme === 'dark' ? (
                <>
                  <Sun size={15} color="#f59e0b" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon size={15} color="#6366f1" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* System Technical Configurations Grid */}
      <div className="settings-grid">
        {/* Security Config */}
        <div className="settings-card">
          <div className="settings-card-header">
            <h3 className="settings-card-title">
              <Shield size={16} color="#10b981" />
              Security Config
            </h3>
          </div>
          <div className="settings-list">
            {[
              { key: 'Authentication', val: 'JWT (RS256)' },
              { key: 'Password Hashing', val: 'bcrypt' },
              { key: 'Dual Identifier Login', val: 'Username or Gmail' },
              { key: 'Auto Credential Mail', val: 'Active (User + Admin)' },
              { key: 'Access Token TTL', val: '30 minutes' },
              { key: 'Refresh Token TTL', val: '7 days' },
              { key: 'CORS Security', val: 'Configured per ENV' },
            ].map(item => (
              <div key={item.key} className="settings-row">
                <span className="settings-key">{item.key}</span>
                <span className="settings-val">{item.val}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Storage Config */}
        <div className="settings-card">
          <div className="settings-card-header">
            <h3 className="settings-card-title">
              <Database size={16} color="#3b82f6" />
              Storage Config
            </h3>
          </div>
          <div className="settings-list">
            {[
              { key: 'Storage Backend', val: 'Local / Supabase' },
              { key: 'Max File Size', val: '15 MB' },
              { key: 'Allowed Formats', val: 'JPEG, PNG, WebP' },
              { key: 'Hash Algorithm', val: 'SHA-256' },
              { key: 'Encryption', val: 'AES-256 (at-rest)' },
            ].map(item => (
              <div key={item.key} className="settings-row">
                <span className="settings-key">{item.key}</span>
                <span className="settings-val">{item.val}</span>
              </div>
            ))}
          </div>
        </div>

        {/* AI Configuration */}
        <div className="settings-card">
          <div className="settings-card-header">
            <h3 className="settings-card-title">
              <Cpu size={16} color="#8b5cf6" />
              AI Configuration
            </h3>
          </div>
          <div className="settings-list">
            {[
              { key: 'AI Model', val: 'OpenCV ELA + Noise' },
              { key: 'Model Version', val: 'opencv-v1.0' },
              { key: 'Egg Detection AI', val: 'YOLOv8 + Tray Analytics' },
              { key: 'Hen Comb Tracking', val: 'ByteTrack Multi-Object' },
              { key: 'ELA Threshold', val: '0.35 (suspicious)' },
              { key: 'Noise Threshold', val: '0.45 (suspicious)' },
            ].map(item => (
              <div key={item.key} className="settings-row">
                <span className="settings-key">{item.key}</span>
                <span className="settings-val">{item.val}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Blockchain Config */}
        <div className="settings-card">
          <div className="settings-card-header">
            <h3 className="settings-card-title">
              <Blocks size={16} color="#f59e0b" />
              Blockchain Config
            </h3>
          </div>
          <div className="settings-list">
            {[
              { key: 'Mode', val: 'Local Test Ledger' },
              { key: 'Hash Algorithm', val: 'SHA-256' },
              { key: 'Chain Type', val: 'Append-only Merkle' },
              { key: 'Image on Chain', val: 'NEVER (hash only)' },
              { key: 'Configurable via', val: 'BLOCKCHAIN_MODE env' },
            ].map(item => (
              <div key={item.key} className="settings-row">
                <span className="settings-key">{item.key}</span>
                <span
                  className="settings-val"
                  style={{ color: item.val === 'NEVER (hash only)' ? '#10b981' : 'var(--text-primary)' }}
                >
                  {item.val}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
