/**
 * Axios API client with JWT interceptor and auth refresh.
 */
import axios from 'axios'
import { getApiBaseUrl } from '../utils/apiUrl'

// Dynamically resolved: localhost uses empty string (Vite proxy to 127.0.0.1:8000),
// Render cloud uses inferred or configured backend URL.
const API_URL = getApiBaseUrl()

export const api = axios.create({
  baseURL: API_URL,
  timeout: 600000,  // 10 minutes default — enough for video analysis
  headers: { 'Content-Type': 'application/json' },
  withCredentials: false,  // use token-based auth (Bearer), not cookies
})

// ─── Request interceptor: attach JWT & dynamic baseURL ────────────────────────
api.interceptors.request.use((config) => {
  const currentBase = getApiBaseUrl()
  if (currentBase) {
    config.baseURL = currentBase
  }
  const token = localStorage.getItem('access_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type']
  }
  return config
})

// ─── Response interceptor: handle 401 / refresh ──────────────────────────────
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true
      const refreshToken = localStorage.getItem('refresh_token')
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_URL}/api/auth/refresh`, { refresh_token: refreshToken })
          const { access_token, refresh_token } = res.data
          localStorage.setItem('access_token', access_token)
          localStorage.setItem('refresh_token', refresh_token)
          original.headers.Authorization = `Bearer ${access_token}`
          return api(original)
        } catch {
          localStorage.clear()
          window.location.href = '/login'
        }
      } else {
        localStorage.clear()
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

// ─── Auth endpoints ───────────────────────────────────────────────────────────
export const authApi = {
  login: (identifier: string, password: string) =>
    api.post('/api/auth/login', {
      email: identifier.trim(),
      username: identifier.trim(),
      password
    }),
  register: (data: Record<string, unknown>) =>
    api.post('/api/auth/register', data),
  me: () => api.get('/api/auth/me', { timeout: 5000 }),
  logout: () => api.post('/api/auth/logout'),
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export const dashboardApi = {
  stats: () => api.get('/api/dashboard/statistics'),
  trend: (days = 30) => api.get(`/api/dashboard/evidence-trend?days=${days}`),
  statusDist: () => api.get('/api/dashboard/status-distribution'),
  deptStats: () => api.get('/api/dashboard/department-stats'),
  dailyHenSummary: () => api.get('/api/dashboard/daily-hen-summary'),
  dailyEggSummary: () => api.get('/api/dashboard/daily-egg-summary'),
  poultryOverview: () => api.get('/api/dashboard/poultry-overview'),
}

// ─── Evidence ─────────────────────────────────────────────────────────────────
export const evidenceApi = {
  list: (params?: Record<string, unknown>) => api.get('/api/evidence', { params }),
  get: (id: string) => api.get(`/api/evidence/${id}`),
  update: (id: string, data: Record<string, unknown>) => api.put(`/api/evidence/${id}`, data),
  delete: (id: string) => api.delete(`/api/evidence/${id}`),
  upload: (formData: FormData) =>
    api.post('/api/evidence', formData),
}

// ─── Users ────────────────────────────────────────────────────────────────────
export const usersApi = {
  list: (params?: Record<string, unknown>) => api.get('/api/users', { params }),
  get: (id: string) => api.get(`/api/users/${id}`),
  create: (data: Record<string, unknown>) => api.post('/api/users', data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/api/users/${id}`, data),
  delete: (id: string) => api.delete(`/api/users/${id}`),
}

// ─── Devices ──────────────────────────────────────────────────────────────────
export const devicesApi = {
  list: (params?: Record<string, unknown>) => api.get('/api/devices', { params }),
  updateStatus: (id: string, status: string) => api.put(`/api/devices/${id}/status`, { status }),
}

// ─── GIS ──────────────────────────────────────────────────────────────────────
export const gisApi = {
  evidence: (params?: Record<string, unknown>) => api.get('/api/gis/evidence', { params }),
}

// ─── AI ───────────────────────────────────────────────────────────────────────
export const aiApi = {
  verify: (evidenceId: string) => api.post(`/api/ai/verify/${evidenceId}`),
  result: (evidenceId: string) => api.get(`/api/ai/result/${evidenceId}`),
  countTrays: (formData: FormData) => api.post('/api/ai/count-trays', formData),
  /** Live high-speed frame detection for mobile fullscreen camera scanner */
  liveEggDetect: (formData: FormData) => api.post('/api/ai/live-egg-detect', formData),
  /** Dual OpenAI/Gemini Vision: POST /api/ai/analyze-dual-egg-images */
  analyzeDualEggImage: (formData: FormData) => api.post('/api/ai/analyze-dual-egg-images', formData),
  /** OpenAI Vision: POST /api/ai/analyze-egg-image */
  analyzeEggImage: (formData: FormData) => api.post('/api/ai/analyze-egg-image', formData),
  /** OpenAI Chat: POST /api/ai/chat-analyze */
  chatAnalyze: (formData: FormData) => api.post('/api/ai/chat-analyze', formData),
  /** Thermal Analyze: POST /api/ai/thermal-analyze (image) */
  thermalAnalyze: (formData: FormData) =>
    api.post('/api/ai/thermal-analyze', formData, { timeout: 120000 }),  // 120s for image
  /** Thermal Analyze Video: POST /api/ai/thermal-analyze (video) — returns video_id for streaming */
  thermalAnalyzeVideo: (formData: FormData) =>
    api.post('/api/ai/thermal-analyze', formData, {
      timeout: 60000,  // just uploading the file — should be fast
    }),
  /** Egg Count Session History & Daily Logs */
  getEggSessions: (limit = 50) => api.get(`/api/ai/egg-sessions?limit=${limit}`),
  createEggSession: (data: any) => api.post('/api/ai/egg-sessions', data),
  uploadEggStampedImage: (sessionId: string, formData: FormData) =>
    api.post(`/api/ai/egg-sessions/${sessionId}/stamped-image`, formData),
  deleteEggSession: (id: string) => api.delete(`/api/ai/egg-sessions/${id}`),
  clearEggSessions: () => api.delete('/api/ai/egg-sessions'),
  getEggDailySummary: () => api.get('/api/ai/egg-sessions/daily-summary'),
  /** AI Vision Chat History (Day-by-Day Saved Logs) */
  getChatHistory: (limit = 100) => api.get(`/api/ai/chat-history?limit=${limit}`),
  getChatHistoryDaily: () => api.get('/api/ai/chat-history/daily-summary'),
  deleteChatHistory: (id: string) => api.delete(`/api/ai/chat-history/${id}`),
  clearChatHistory: () => api.delete('/api/ai/chat-history'),
}

// ─── Blockchain ───────────────────────────────────────────────────────────────
export const blockchainApi = {
  register: (evidenceId: string) => api.post(`/api/blockchain/register/${evidenceId}`),
  verify: (evidenceId: string) => api.get(`/api/blockchain/verify/${evidenceId}`),
}

// ─── Audit ────────────────────────────────────────────────────────────────────
export const auditApi = {
  list: (params?: Record<string, unknown>) => api.get('/api/audit-logs', { params }),
}

// ─── Reports ──────────────────────────────────────────────────────────────────
export const reportsApi = {
  evidence: (params?: Record<string, unknown>) => api.get('/api/reports/evidence', { params }),
  suspicious: () => api.get('/api/reports/suspicious'),
  activity: (days = 30) => api.get(`/api/reports/activity?days=${days}`),
}

// ─── Tracker ──────────────────────────────────────────────────────────────────
export const trackerApi = {
  upload: (formData: FormData) => api.post('/api/tracker/upload', formData, { timeout: 60000 }),
  result: (jobId: string) => api.get(`/api/tracker/result/${jobId}`),
}
