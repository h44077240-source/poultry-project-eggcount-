import React, { useState, useEffect } from 'react'
import { Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Sidebar from '../components/Sidebar'
import MobileBottomNav from '../components/MobileBottomNav'
import { Menu, LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import krLogo from '../kr-logo.png'

export default function DashboardLayout() {
  const { isAuthenticated, loading, logout, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const isChatPage = location.pathname.startsWith('/egg-ai-chat')
  const { t } = useTranslation()
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('theme') || 'dark'
  })
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  const handleLogout = async () => {
    try {
      await logout()
    } catch {}
    navigate('/login')
  }

  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.classList.add('light')
    } else {
      document.documentElement.classList.remove('light')
    }
    localStorage.setItem('theme', theme)
  }, [theme])

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', minHeight:'100vh', gap:12 }}>
      <div className="spinner" />
      <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Loading GioTag...</span>
    </div>
  )

  if (!isAuthenticated) return <Navigate to="/login" replace />

  return (
    <div className="layout">
      <Sidebar isOpen={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />
      <div className="main-content">
        <header className="topbar">
          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
            <button
              className="mobile-menu-btn"
              onClick={() => setIsMobileMenuOpen(true)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                padding: 4,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              aria-label="Open Menu"
            >
              <Menu size={22} />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <img
                src={krLogo}
                alt="KR Group Logo"
                style={{
                  height: '24px',
                  width: 'auto',
                  objectFit: 'contain',
                  borderRadius: '4px'
                }}
              />
              <span className="brand-mobile-title" style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                KR Poultry
              </span>
            </div>
            <span className="topbar-title desktop-only" style={{ fontSize:'0.8rem', color:'var(--text-muted)' }}>
              {t('nav.securePlatform')}
            </span>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap: 10 }}>
            {/* 1-Click Logout Button (Prominent on Mobile & Desktop) */}
            <button
              onClick={handleLogout}
              className="topbar-logout-btn"
              title={t('sidebar.logout', 'Logout / வெளியேறு')}
              aria-label="Logout"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 11px',
                borderRadius: 20,
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#ef4444',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              <LogOut size={14} />
              <span className="desktop-only">{t('sidebar.logout', 'Logout')}</span>
            </button>

            <div className="desktop-only" style={{ display:'flex', alignItems:'center', gap:8 }}>
              <div style={{
                width:8, height:8, borderRadius:'50%',
                background:'#10b981',
                boxShadow:'0 0 6px rgba(16,185,129,0.6)'
              }} />
              <span style={{ fontSize:'0.75rem', color:'var(--text-muted)' }}>{t('nav.systemOnline')}</span>
            </div>
          </div>
        </header>
        <div className={`page-content fade-in ${isChatPage ? 'page-content-chat' : ''}`}>
          <Outlet />
        </div>
        <MobileBottomNav onOpenMenu={() => setIsMobileMenuOpen(true)} />
      </div>
    </div>
  )
}
