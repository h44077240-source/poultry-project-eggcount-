import React from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, Layers, CheckSquare, Image, Menu } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface MobileBottomNavProps {
  onOpenMenu: () => void
}

export default function MobileBottomNav({ onOpenMenu }: MobileBottomNavProps) {
  const location = useLocation()
  const { t } = useTranslation()

  const navItems = [
    { to: '/', label: t('nav.dashboard', 'Dashboard'), icon: LayoutDashboard },
    { to: '/hen-comb-tracking', label: t('nav.hens', 'Hens'), icon: Layers },
    { to: '/egg-counter', label: t('nav.eggs', 'Eggs'), icon: CheckSquare },
    { to: '/evidence', label: t('nav.evidence', 'Evidence'), icon: Image },
  ]

  return (
    <nav className="mobile-bottom-nav">
      {navItems.map((item) => {
        const isActive = location.pathname === item.to
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive: navActive }) =>
              `mobile-nav-item ${navActive || isActive ? 'active' : ''}`
            }
          >
            <div className="mobile-nav-icon-wrapper">
              <item.icon size={20} />
            </div>
            <span className="mobile-nav-label">{item.label}</span>
          </NavLink>
        )
      })}

      {/* 5th item: More Menu Drawer */}
      <button
        type="button"
        onClick={onOpenMenu}
        className="mobile-nav-item mobile-nav-btn"
        aria-label={t('nav.menu', 'Menu')}
      >
        <div className="mobile-nav-icon-wrapper">
          <Menu size={20} />
        </div>
        <span className="mobile-nav-label">{t('nav.menu', 'Menu')}</span>
      </button>
    </nav>
  )
}
