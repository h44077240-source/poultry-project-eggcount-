import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import krLogo from '../kr-logo.png'
import { getInitials } from '../utils/helpers'
import { useTranslation } from 'react-i18next'
import {
  LayoutDashboard, Map, Image, Users, Cpu, Blocks,
  ClipboardList, BarChart2, Settings, Smartphone, LogOut, CheckSquare, MessageCircle, Globe, Layers
} from 'lucide-react'

const navItems = [
  { group: 'Main', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/map', label: 'GIS Map', icon: Map, hideFromRestricted: true },
    { to: '/evidence', label: 'Evidence', icon: Image },
  ]},
  { group: 'Management', items: [
    { to: '/users', label: 'Users', icon: Users, adminOnly: true },
    { to: '/devices', label: 'Devices', icon: Smartphone, adminOnly: true },
    { to: '/egg-ai-chat', label: 'AI Vision Chat', icon: MessageCircle },
  ]},
  { group: 'Verification', items: [
    { to: '/ai-verification', label: 'AI Verification', icon: Cpu, hideFromRestricted: true },
    { to: '/egg-counter', label: 'Egg Counter', icon: CheckSquare },
    { to: '/hen-comb-tracking', label: 'Hen Comb Tracking', icon: Layers },
    { to: '/blockchain', label: 'Blockchain', icon: Blocks, hideFromRestricted: true },
  ]},
  { group: 'Records', items: [
    { to: '/audit-logs', label: 'Audit Logs', icon: ClipboardList, adminOnly: true },
    { to: '/reports', label: 'Reports', icon: BarChart2, adminOnly: true },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]},
]

export default function Sidebar({ isOpen, onClose }: { isOpen?: boolean, onClose?: () => void }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'ta' : 'en'
    i18n.changeLanguage(newLang)
  }

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'DEPT_ADMIN'
  const isRestrictedRole = user?.role === 'FIELD_OFFICER' || user?.role === 'VIEWER'

  return (
    <>
      <div 
        className={`sidebar-overlay ${isOpen ? 'open' : ''}`} 
        onClick={onClose}
      />
      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        <div className="sidebar-logo">
          <div className="sidebar-logo-mark">
            <img src={krLogo} alt="KR Group Logo" style={{ height: '40px', width: 'auto', objectFit: 'contain' }} />
            <div className="sidebar-logo-text" style={{ marginLeft: '10px' }}>
              <span className="sidebar-logo-name">KR Group</span>
              <span className="sidebar-logo-sub">POULTRY</span>
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map(group => {
            const filteredItems = group.items.filter(item => {
              if ((item as any).adminOnly && !isAdmin) return false
              if ((item as any).hideFromRestricted && isRestrictedRole) return false
              return true
            })
            if (filteredItems.length === 0) return null
            return (
              <div key={group.group}>
                <div className="sidebar-section-label">{t(`sidebar.groups.${group.group}`, group.group)}</div>
                {filteredItems.map(item => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onClose}
                    className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                  >
                    <item.icon size={16} className="nav-icon" />
                    {t(`sidebar.items.${item.label}`, item.label)}
                  </NavLink>
                ))}
              </div>
            )
          })}
        </nav>

        <div className="sidebar-user">
          <div className="sidebar-user-info">
            <div className="avatar">{user ? getInitials(user.full_name) : '?'}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="user-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.full_name}
              </div>
              <div className="user-role">{user?.role?.replace('_', ' ')}</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={toggleLanguage} title="Toggle Language" style={{ marginRight: 4 }}>
              <Globe size={15} /> {t('sidebar.language')}
            </button>
          </div>
          {/* Full-width prominent Mobile Logout Button */}
          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={handleLogout}
            title="Logout / வெளியேறு"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              marginTop: 10,
              padding: '9px 14px',
              borderRadius: 10,
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#ef4444',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <LogOut size={16} />
            <span>{t('sidebar.logout', 'Log Out')}</span>
          </button>
        </div>
      </aside>
    </>
  )
}

