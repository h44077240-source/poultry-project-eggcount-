/**
 * Dynamic API and Backend URL Resolver for GioTag Dashboard.
 * 
 * Works seamlessly across:
 * 1. Railway Cloud (https://poultry-project-eggcount-production.up.railway.app)
 * 2. Localhost (empty string -> Vite dev proxy forwards /api to 127.0.0.1:8000)
 * 3. Custom user-specified backend (LAN IP or domain)
 */

export type BackendChoice = 'railway' | 'localhost' | 'custom'

export const RAILWAY_BACKEND_URL = 'https://poultry-project-eggcount-production.up.railway.app'
export const LOCALHOST_BACKEND_URL = 'http://localhost:8000'

export function sanitizeBackendUrl(url: string | null | undefined): string {
  if (!url) return ''
  let clean = url.trim().replace(/\/+$/, '')
  if (!clean) return ''
  // Add protocol if missing and looks like a domain or ip
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
    if (clean.includes('localhost') || clean.startsWith('127.0.0.1') || clean.startsWith('192.168.') || clean.startsWith('10.')) {
      clean = `http://${clean}`
    } else {
      clean = `https://${clean}`
    }
  }
  // Strip common frontend route suffixes if user copied browser address bar
  clean = clean.replace(/\/(hen-comb-tracking|dashboard|devices|users|evidence|egg-counter|gis-map|ai-verification|blockchain|reports|audit-logs).*$/i, '')
  // Strip trailing API router paths so base is clean origin or root
  clean = clean.replace(/\/api\/tracker\/?$/i, '')
  clean = clean.replace(/\/api\/?$/i, '')
  return clean.replace(/\/+$/, '')
}

export function getSelectedBackendChoice(): BackendChoice {
  if (typeof window === 'undefined') return 'localhost'
  // When running directly on a Railway hosted origin, always default to same-origin Railway backend
  if (window.location.hostname.includes('railway.app')) {
    const saved = localStorage.getItem('giotag_backend_choice') as BackendChoice | null
    if (saved === 'custom') return 'custom'
    return 'railway'
  }

  const savedChoice = localStorage.getItem('giotag_backend_choice') as BackendChoice | null
  if (savedChoice && (savedChoice === 'railway' || savedChoice === 'localhost' || savedChoice === 'custom')) {
    return savedChoice
  }

  // Check if saved URL gives a clue
  const custom = localStorage.getItem('giotag_backend_url') || localStorage.getItem('API_URL')
  if (custom && custom.trim()) {
    if (custom.includes('railway.app')) return 'railway'
    if (custom === 'localhost' || custom.includes('localhost') || custom.includes('127.0.0.1')) return 'localhost'
    return 'custom'
  }

  return 'localhost'
}

export function saveBackendSelection(choice: BackendChoice, customUrl?: string): void {
  if (typeof window === 'undefined') return

  localStorage.setItem('giotag_backend_choice', choice)

  if (choice === 'railway') {
    localStorage.setItem('giotag_backend_url', RAILWAY_BACKEND_URL)
    localStorage.setItem('API_URL', RAILWAY_BACKEND_URL)
  } else if (choice === 'localhost') {
    localStorage.setItem('giotag_backend_url', 'localhost')
    localStorage.setItem('API_URL', 'localhost')
  } else if (choice === 'custom' && customUrl) {
    const clean = sanitizeBackendUrl(customUrl)
    localStorage.setItem('giotag_backend_url', clean)
    localStorage.setItem('API_URL', clean)
  }
}

export function getBackendDisplayName(): string {
  const choice = getSelectedBackendChoice()
  if (choice === 'railway') {
    return '☁️ Railway Cloud'
  }
  if (choice === 'localhost') {
    return '🏠 Localhost'
  }
  const custom = typeof window !== 'undefined' ? (localStorage.getItem('giotag_backend_url') || localStorage.getItem('API_URL')) : ''
  return custom && custom !== 'localhost' ? sanitizeBackendUrl(custom) : '⚙️ Custom Server'
}

export function getApiBaseUrl(): string {
  const choice = getSelectedBackendChoice()

  if (choice === 'railway') {
    if (typeof window !== 'undefined' && window.location.hostname.includes('railway.app')) {
      return window.location.origin
    }
    return RAILWAY_BACKEND_URL
  }

  if (choice === 'localhost') {
    return ''
  }

  // Custom choice
  if (typeof window !== 'undefined') {
    const custom = localStorage.getItem('giotag_backend_url') || localStorage.getItem('API_URL')
    if (custom && custom.trim() && custom !== 'localhost') {
      return sanitizeBackendUrl(custom)
    }
  }

  return ''
}

export function getTrackerBaseUrl(): string {
  const base = getApiBaseUrl()
  if (!base) {
    return '/api/tracker'
  }
  return `${base}/api/tracker`
}

export function setCustomBackendUrl(url: string | null): void {
  if (!url || url === 'localhost') {
    saveBackendSelection('localhost')
  } else if (url.includes('railway.app')) {
    saveBackendSelection('railway')
  } else {
    saveBackendSelection('custom', url)
  }
}
