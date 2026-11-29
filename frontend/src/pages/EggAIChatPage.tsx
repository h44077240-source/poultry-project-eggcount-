import React, { useState, useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { aiApi } from '../services/api'
import {
  Send,
  Paperclip,
  X,
  Loader,
  Bot,
  User as UserIcon,
  Image as ImageIcon,
  Camera,
  History,
  Calendar,
  Trash2,
  Clock,
  RefreshCw,
  MessageSquare,
  Sparkles,
  Volume2,
  VolumeX,
  BarChart2,
  TrendingUp,
  Globe,
  Download,
  FileText,
} from 'lucide-react'
import { downloadReportAsText, downloadReportAsCsv, printReportAsPdf } from '../utils/reportExport'

// ─── Types ────────────────────────────────────────────────────────────────────

interface TrayTypes {
  green_plastic: number
  paper_cardboard: number
  other: number
  unknown: number
}

interface AnalysisData {
  success: boolean
  egg_count: number
  tray_count: number
  tray_types: TrayTypes
  confidence: 'high' | 'medium' | 'low'
  image_quality: 'good' | 'fair' | 'poor'
  notes: string
}

export interface ChartMetric {
  label: string
  value: number
  color: string
  unit?: string
}

export interface ChartBar {
  label: string
  value: number
  max: number
  color: string
}

export interface ChartData {
  chart_type: string
  title: string
  date?: string
  metrics?: ChartMetric[]
  bars?: ChartBar[]
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  imagePreview?: string   // blob URL for user messages
  analysis?: AnalysisData // structured result from assistant
  chart_data?: ChartData  // interactive graph data from assistant
  loading?: boolean
}

interface HistoryConversation {
  id: string
  created_at: string
  time: string
  user_name: string
  user_message: string
  assistant_reply: string
  has_image: boolean
  image_filename?: string
  structured_data?: string
}

interface DailyChatSummary {
  date: string
  formatted_date: string
  total_messages: number
  conversations: HistoryConversation[]
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const confidenceColor = (c: string) => {
  if (c === 'high') return '#10b981'
  if (c === 'medium') return '#f59e0b'
  return '#ef4444'
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const uid = () => Math.random().toString(36).slice(2)

/**
 * Format message cleanly without raw asterisks or markdown clutter.
 * Converts **bold text** to styled <strong> tags and renders bullets elegantly.
 */
function renderFormattedMessage(text: string, isUser = false) {
  if (!text) return null
  if (isUser) return text

  const lines = text.split('\n')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={idx} style={{ height: 6 }} />
        }

        const isBullet = trimmed.startsWith('•') || trimmed.startsWith('- ') || trimmed.startsWith('* ')
        const cleanContent = isBullet ? trimmed.replace(/^[•\-\*]\s*/, '') : trimmed

        // Parse **bold text** into strong tags without asterisks
        const parts = cleanContent.split(/(\*\*[^*]+\*\*)/g)
        const renderedParts = parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            const boldText = part.slice(2, -2).trim()
            return (
              <strong key={pIdx} style={{ color: 'var(--brand-400, #38bdf8)', fontWeight: 700 }}>
                {boldText}
              </strong>
            )
          }
          return part.replace(/\*{1,3}/g, '')
        })

        if (isBullet) {
          return (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                paddingLeft: 4,
                lineHeight: 1.5,
              }}
            >
              <span style={{ color: 'var(--brand-400, #38bdf8)', fontSize: '1rem', lineHeight: '1.4' }}>•</span>
              <span style={{ flex: 1 }}>{renderedParts}</span>
            </div>
          )
        }

        return (
          <div key={idx} style={{ lineHeight: 1.55 }}>
            {renderedParts}
          </div>
        )
      })}
    </div>
  )
}

/**
 * Interactive visual graph widget rendered inside assistant chat messages.
 * Displays KPI cards, glowing progress bars, and breakdown metrics.
 */
function InChatMessageGraph({ chart }: { chart: ChartData }) {
  if (!chart) return null

  return (
    <div
      className="in-chat-graph-card"
      style={{
        background: 'var(--bg-elevated, #1e293b)',
        border: '1px solid rgba(56, 189, 248, 0.28)',
        borderRadius: 14,
        padding: '14px 16px',
        width: '100%',
        maxWidth: 440,
        boxSizing: 'border-box',
        boxShadow: '0 6px 24px rgba(0,0,0,0.3)',
        marginTop: 8,
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: 'linear-gradient(135deg, rgba(56,189,248,0.25), rgba(99,102,241,0.25))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <BarChart2 size={16} color="var(--brand-400, #38bdf8)" />
          </div>
          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {chart.title}
          </span>
        </div>
        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: 800,
            color: 'var(--brand-400, #38bdf8)',
            background: 'rgba(56,189,248,0.12)',
            padding: '2px 8px',
            borderRadius: 12,
            border: '1px solid rgba(56,189,248,0.25)',
            letterSpacing: '0.5px',
          }}
        >
          LIVE GRAPH
        </span>
      </div>

      {/* KPI Metric Pill Cards */}
      {chart.metrics && chart.metrics.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.min(chart.metrics.length, 3)}, 1fr)`,
            gap: 8,
            marginBottom: 14,
          }}
        >
          {chart.metrics.map((m, idx) => (
            <div
              key={idx}
              style={{
                background: 'rgba(0,0,0,0.3)',
                border: `1px solid ${m.color}35`,
                borderRadius: 10,
                padding: '8px 10px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '0.66rem', color: 'var(--text-muted, #94a3b8)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 2 }}>
                {m.label}
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: m.color, lineHeight: 1.1 }}>
                {typeof m.value === 'number' ? m.value.toLocaleString() : m.value}
              </div>
              {m.unit && (
                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted, #94a3b8)', fontWeight: 500, marginTop: 2 }}>
                  {m.unit}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Interactive Visual Progress Bars */}
      {chart.bars && chart.bars.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {chart.bars.map((b, bIdx) => {
            const pct = Math.min(100, Math.max(6, Math.round((b.value / (b.max || 1)) * 100)))
            return (
              <div key={bIdx}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: 4, fontWeight: 600 }}>
                  <span style={{ color: 'var(--text-secondary, #cbd5e1)' }}>{b.label}</span>
                  <span style={{ color: b.color, fontWeight: 700 }}>{b.value.toLocaleString()}</span>
                </div>
                <div
                  style={{
                    height: 8,
                    width: '100%',
                    background: 'rgba(255,255,255,0.08)',
                    borderRadius: 6,
                    overflow: 'hidden',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${b.color}88, ${b.color})`,
                      borderRadius: 6,
                      boxShadow: `0 0 10px ${b.color}66`,
                      transition: 'width 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/**
 * Clean text for natural speech synthesis.
 * Strips emojis, markdown, and transforms text into warm, natural spoken sentences.
 */
function cleanTextForSpeech(text: string): string {
  if (!text) return ''
  return text
    // Replace bullet points with a conversational period pause
    .replace(/[•\-\*]\s+/g, '. ')
    // Expand common farm dates & abbreviations for fluent speech
    .replace(/\bapprox\b/gi, 'approximately')
    .replace(/\bvs\b/gi, 'versus')
    .replace(/\b(\d+)\s*nov\b/gi, '$1 November')
    .replace(/\b(\d+)\s*dec\b/gi, '$1 December')
    // Remove markdown symbols completely
    .replace(/[*_#`~]/g, '')
    // Remove all emojis
    .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/gu, '')
    // Convert parentheticals to natural conversational pauses
    .replace(/\(([^)]+)\)/g, ', $1,')
    // Clean up multiple spaces and double punctuations
    .replace(/\s+/g, ' ')
    .replace(/,\s*,/g, ',')
    .replace(/\.\s*\./g, '.')
    .replace(/\s*([.,?!])\s*/g, '$1 ')
    .trim()
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function EggAIChatPage() {
  const { t, i18n } = useTranslation()
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: uid(),
      role: 'assistant',
      text:
        "👋 Hello there! I am your friendly KR Poultry Farm AI partner, here to assist you with all our farm intelligence.\n\nFeel free to ask me anything in plain English:\n• \"What is today's verified egg and tray count?\"\n• \"How many hens are tracked today?\"\n• \"Were any suspicious evidence files uploaded?\"\n• \"Show me yesterday's egg inventory report\"\n\nYou can also upload or capture egg tray photos anytime, and I will count them live for you! How can I help you today? 🥚📦📊",
    },
  ])

  // The currently attached image — persists across messages in the same session
  const [attachedFile, setAttachedFile] = useState<File | null>(null)
  const [attachedPreview, setAttachedPreview] = useState<string | null>(null)
  // The last image sent — re-used for follow-up questions
  const [sessionImageFile, setSessionImageFile] = useState<File | null>(null)

  const [inputText, setInputText] = useState('')
  const [sending, setSending] = useState(false)

  // Chat History Drawer State
  const [showHistory, setShowHistory] = useState(false)
  const [dailyHistory, setDailyHistory] = useState<DailyChatSummary[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  // Voice Text-to-Speech (TTS) State
  const [autoVoice, setAutoVoice] = useState<boolean>(() => {
    const saved = localStorage.getItem('egg_ai_auto_voice')
    return saved !== null ? saved === 'true' : true // Enabled by default
  })

  // Voice Persona: 'cute' | 'friendly' | 'calm'
  const [voiceTone, setVoiceTone] = useState<'cute' | 'friendly' | 'calm'>(() => {
    return (localStorage.getItem('egg_ai_voice_tone') as any) || 'cute'
  })

  // Language Mode: 'auto' for Dynamic Detection | 'en' for English | 'tanglish' for Tanglish
  const [chatLanguage, setChatLanguage] = useState<'auto' | 'en' | 'tanglish'>(() => {
    return (localStorage.getItem('egg_ai_lang') as any) || 'auto'
  })

  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([])

  // Load and cache high-quality browser voices dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return

    const populateVoices = () => {
      const v = window.speechSynthesis.getVoices()
      if (v && v.length > 0) {
        setAvailableVoices(v)
      }
    }

    populateVoices()
    window.speechSynthesis.onvoiceschanged = populateVoices

    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = null
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
    setSpeakingId(null)
  }

  const speakText = (rawText: string, msgId?: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      return
    }

    // Cancel any current audio speech
    window.speechSynthesis.cancel()

    const clean = cleanTextForSpeech(rawText)
    if (!clean) return

    setSpeakingId(msgId || 'active')

    const utterance = new SpeechSynthesisUtterance(clean)
    utterance.lang = 'en-US'

    // Configure cute vs friendly vs calm speech profile
    if (voiceTone === 'cute') {
      utterance.pitch = 1.25 // Sweet, cute, animated, cheerful higher pitch!
      utterance.rate = 1.02 // Lively, playful, sweet conversational speed
    } else if (voiceTone === 'friendly') {
      utterance.pitch = 1.08 // Warm, friendly conversational
      utterance.rate = 1.0
    } else {
      utterance.pitch = 1.0 // Calm professional
      utterance.rate = 0.95
    }

    // Priority for sweet, cute, natural neural female voices:
    const voicePool = availableVoices.length > 0 ? availableVoices : window.speechSynthesis.getVoices()
    const englishVoices = voicePool.filter((v) => v.lang.startsWith('en'))

    const cuteVoice =
      englishVoices.find((v) => /Jenny|Aria/i.test(v.name)) ||
      englishVoices.find((v) => /Google UK English Female|Google US English/i.test(v.name)) ||
      englishVoices.find((v) => /Samantha|Victoria|Zira/i.test(v.name)) ||
      englishVoices.find((v) => /Natural|Neural/i.test(v.name)) ||
      englishVoices.find((v) => /female/i.test(v.name)) ||
      englishVoices.find((v) => !/David|Desktop/i.test(v.name)) ||
      englishVoices[0] ||
      voicePool[0]

    if (cuteVoice) {
      utterance.voice = cuteVoice
    }

    utterance.onend = () => {
      setSpeakingId(null)
    }

    utterance.onerror = () => {
      setSpeakingId(null)
    }

    window.speechSynthesis.speak(utterance)
  }

  // Cancel speech when leaving or unmounting
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Fetch daily chat history from database
  const fetchChatHistory = async () => {
    try {
      setLoadingHistory(true)
      const res = await aiApi.getChatHistoryDaily()
      if (Array.isArray(res.data)) {
        setDailyHistory(res.data)
      }
    } catch (err) {
      console.error('Error fetching chat history:', err)
    } finally {
      setLoadingHistory(false)
    }
  }

  useEffect(() => {
    fetchChatHistory()
  }, [])

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAttachedFile(file)
    setAttachedPreview(URL.createObjectURL(file))
    // Reset the input so the same file can be re-selected
    e.target.value = ''
  }

  const removeAttachment = () => {
    setAttachedFile(null)
    setAttachedPreview(null)
  }

  const clearSession = () => {
    setSessionImageFile(null)
    setAttachedFile(null)
    setAttachedPreview(null)
    setMessages([
      {
        id: uid(),
        role: 'assistant',
        text: '🔄 Session cleared. Upload a new image or ask a question to start fresh.',
      },
    ])
  }

  const handleDeleteHistoryItem = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    try {
      await aiApi.deleteChatHistory(id)
      setDailyHistory((prev) =>
        prev
          .map((d) => ({
            ...d,
            conversations: d.conversations.filter((c) => c.id !== id),
            total_messages: d.conversations.filter((c) => c.id !== id).length,
          }))
          .filter((d) => d.total_messages > 0)
      )
    } catch (err) {
      console.error('Failed to delete history item:', err)
    }
  }

  const handleClearAllHistory = async () => {
    if (!window.confirm('Are you sure you want to clear all saved chat history?')) return
    try {
      await aiApi.clearChatHistory()
      setDailyHistory([])
    } catch (err) {
      console.error('Failed to clear chat history:', err)
    }
  }

  const handleLoadConversation = (conv: HistoryConversation) => {
    let structuredAnalysis: any = undefined
    let chartData: any = undefined
    if (conv.structured_data) {
      try {
        const parsed = JSON.parse(conv.structured_data)
        if (parsed.chart_data) {
          chartData = parsed.chart_data
        }
        if (parsed.analysis) {
          structuredAnalysis = parsed.analysis
        } else if (parsed.egg_count !== undefined) {
          structuredAnalysis = parsed
        }
      } catch {}
    }

    setMessages((prev) => [
      ...prev,
      {
        id: uid(),
        role: 'user',
        text: conv.user_message,
      },
      {
        id: uid(),
        role: 'assistant',
        text: conv.assistant_reply,
        analysis: structuredAnalysis,
        chart_data: chartData,
      },
    ])
    setShowHistory(false)
  }

  const sendCustomPrompt = async (textToSend: string) => {
    const text = textToSend.trim()
    if (!text && !attachedFile) return

    // Determine which image to use: newly attached > session image > none
    const imageToSend = attachedFile || sessionImageFile

    // Build user message
    const userMsg: ChatMessage = {
      id: uid(),
      role: 'user',
      text: text || '(image attached)',
      imagePreview: attachedPreview || undefined,
    }

    // Placeholder for assistant reply
    const loadingMsg: ChatMessage = {
      id: uid(),
      role: 'assistant',
      text: '',
      loading: true,
    }

    setMessages((prev) => [...prev, userMsg, loadingMsg])
    setInputText('')
    setSending(true)

    // Save image to session state
    if (attachedFile) {
      setSessionImageFile(attachedFile)
    }
    setAttachedFile(null)
    setAttachedPreview(null)

    try {
      const formData = new FormData()
      formData.append('message', text || 'Please analyze this image.')
      formData.append('language', chatLanguage)
      if (imageToSend) {
        formData.append('image', imageToSend)
      }

      const response = await aiApi.chatAnalyze(formData)
      const { reply, analysis, chart_data } = response.data

      setMessages((prev) =>
        prev.map((m) =>
          m.id === loadingMsg.id
            ? { ...m, text: reply, analysis: analysis || undefined, chart_data: chart_data || undefined, loading: false }
            : m
        )
      )

      // Auto-narrate reply in voice if autoVoice is enabled
      if (autoVoice && reply) {
        speakText(reply, loadingMsg.id)
      }

      // Refresh chat history in background so today's history is up to date
      fetchChatHistory()
    } catch (err: any) {
      const detail =
        err.response?.data?.detail ||
        'Unable to process your request. Please try again.'

      setMessages((prev) =>
        prev.map((m) =>
          m.id === loadingMsg.id
            ? {
                ...m,
                text: `❌ ${detail}`,
                loading: false,
              }
            : m
        )
      )
    } finally {
      setSending(false)
    }
  }

  const handleSend = () => {
    sendCustomPrompt(inputText)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="ai-vision-chat-layout">
      {/* ─── Header ──────────────────────────────────────────────────── */}
      <header className="page-header ai-chat-header" style={{ flexShrink: 0 }}>
        {/* Top bar: Bot Icon, Title, Status, and Right Actions (History & Clear) */}
        <div className="ai-chat-header-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="page-icon-wrapper" style={{ background: 'var(--brand-500)', width: 34, height: 34 }}>
              <Bot size={18} color="white" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <h1 className="page-title" style={{ fontSize: '1.05rem', margin: 0 }}>
                  {t('aiVisionChat.title', 'AI Vision Chat')}
                </h1>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px #10b981' }} />
              </div>
              <p className="page-subtitle ai-chat-subtitle" style={{ fontSize: '0.74rem', margin: 0 }}>
                {t('aiVisionChat.subtitle', 'Daily egg counts, hen flock tracking, suspicious evidence & date-wise reports')}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {/* History Button */}
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setShowHistory(true)
                fetchChatHistory()
              }}
              title="View saved day-by-day chat history"
              style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600, padding: '5px 9px' }}
            >
              <History size={14} color="var(--brand-400, #38bdf8)" />
              <span className="desktop-only">{t('aiVisionChat.chatHistory', 'History')}</span>
              {dailyHistory.length > 0 && (
                <span
                  style={{
                    background: 'var(--brand-500)',
                    color: 'white',
                    borderRadius: 10,
                    padding: '0 5px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                  }}
                >
                  {dailyHistory.reduce((acc, d) => acc + d.total_messages, 0)}
                </span>
              )}
            </button>

            {/* Clear Screen Button */}
            <button
              className="btn btn-secondary btn-sm"
              onClick={clearSession}
              title="Clear current screen messages"
              style={{ padding: '5px 9px' }}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        {/* Controls Pill Bar: Language, Voice Tone, Voice ON/OFF, and Image Status */}
        <div className="ai-chat-controls-bar">
          {/* Language Switcher Pill: Auto / English / Tanglish */}
          <div
            style={{
              display: 'flex',
              background: 'var(--bg-elevated, #1e293b)',
              borderRadius: 20,
              padding: 2,
              border: '1px solid var(--border-subtle, rgba(255,255,255,0.12))',
              gap: 2,
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setChatLanguage('auto')
                localStorage.setItem('egg_ai_lang', 'auto')
              }}
              style={{
                padding: '3px 8px',
                borderRadius: 14,
                border: 'none',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: chatLanguage === 'auto' ? 'var(--brand-500, #38bdf8)' : 'transparent',
                color: chatLanguage === 'auto' ? '#fff' : 'var(--text-muted, #94a3b8)',
                transition: 'all 0.2s',
              }}
              title="Automatically identify English or Tanglish"
            >
              🌐 Auto
            </button>
            <button
              type="button"
              onClick={() => {
                setChatLanguage('en')
                localStorage.setItem('egg_ai_lang', 'en')
              }}
              style={{
                padding: '3px 8px',
                borderRadius: 14,
                border: 'none',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: chatLanguage === 'en' ? 'var(--brand-500, #38bdf8)' : 'transparent',
                color: chatLanguage === 'en' ? '#fff' : 'var(--text-muted, #94a3b8)',
                transition: 'all 0.2s',
              }}
              title="Speak & reply in English"
            >
              🇬🇧 English
            </button>
            <button
              type="button"
              onClick={() => {
                setChatLanguage('tanglish')
                localStorage.setItem('egg_ai_lang', 'tanglish')
              }}
              style={{
                padding: '3px 8px',
                borderRadius: 14,
                border: 'none',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: chatLanguage === 'tanglish' ? 'var(--brand-500, #38bdf8)' : 'transparent',
                color: chatLanguage === 'tanglish' ? '#fff' : 'var(--text-muted, #94a3b8)',
                transition: 'all 0.2s',
              }}
              title="Speak & reply in pure Tamil (in English script)"
            >
              🇮🇳 Tanglish
            </button>
          </div>

          {/* Cute Voice Persona Selector */}
          <div
            style={{
              display: 'flex',
              background: 'var(--bg-elevated, #1e293b)',
              borderRadius: 20,
              padding: 2,
              border: '1px solid var(--border-subtle, rgba(255,255,255,0.12))',
              gap: 2,
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setVoiceTone('cute')
                localStorage.setItem('egg_ai_voice_tone', 'cute')
              }}
              style={{
                padding: '3px 8px',
                borderRadius: 14,
                border: 'none',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: voiceTone === 'cute' ? 'linear-gradient(135deg, #ec4899, #d946ef)' : 'transparent',
                color: voiceTone === 'cute' ? '#fff' : 'var(--text-muted, #94a3b8)',
                transition: 'all 0.2s',
              }}
              title="Sweet, cute cheerful voice"
            >
              🌸 Cute
            </button>
            <button
              type="button"
              onClick={() => {
                setVoiceTone('friendly')
                localStorage.setItem('egg_ai_voice_tone', 'friendly')
              }}
              style={{
                padding: '3px 8px',
                borderRadius: 14,
                border: 'none',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: voiceTone === 'friendly' ? 'var(--brand-500, #38bdf8)' : 'transparent',
                color: voiceTone === 'friendly' ? '#fff' : 'var(--text-muted, #94a3b8)',
                transition: 'all 0.2s',
              }}
              title="Warm, friendly natural voice"
            >
              🌟 Friendly
            </button>
          </div>

          {/* Voice Auto-Narrate Toggle */}
          <button
            type="button"
            className={`btn btn-sm ${autoVoice ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              const next = !autoVoice
              setAutoVoice(next)
              localStorage.setItem('egg_ai_auto_voice', String(next))
              if (!next) stopSpeaking()
            }}
            title={autoVoice ? 'Voice narration is ON (Click to Mute)' : 'Voice narration is OFF (Click to Unmute)'}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontWeight: 600,
              fontSize: '0.72rem',
              padding: '3px 8px',
              borderRadius: 14,
              flexShrink: 0,
              background: autoVoice ? 'linear-gradient(135deg, #10b981, #059669)' : undefined,
              borderColor: autoVoice ? '#10b981' : undefined,
              color: autoVoice ? '#fff' : undefined,
            }}
          >
            {autoVoice ? <Volume2 size={13} /> : <VolumeX size={13} />}
            <span>{autoVoice ? 'Voice: ON' : 'Voice: OFF'}</span>
          </button>

          {sessionImageFile && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                padding: '3px 8px',
                background: 'rgba(59,130,246,0.12)',
                borderRadius: 14,
                fontSize: '0.72rem',
                color: 'var(--brand-400)',
                border: '1px solid rgba(59,130,246,0.25)',
                flexShrink: 0,
              }}
            >
              <ImageIcon size={12} />
              <span>Image loaded</span>
            </div>
          )}
        </div>
      </header>

      {/* ─── Chat Messages ───────────────────────────────────────────── */}
      <div
        className="ai-chat-messages-container"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px 0 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
              flexDirection: msg.role === 'user' ? 'row-reverse' : 'row',
            }}
          >
            {/* Avatar */}
            <div
              className="chat-avatar"
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background:
                  msg.role === 'assistant'
                    ? 'linear-gradient(135deg, var(--brand-500), var(--brand-700))'
                    : 'var(--bg-elevated)',
                border: msg.role === 'user' ? '1px solid var(--border-subtle)' : 'none',
              }}
            >
              {msg.role === 'assistant' ? (
                <Bot size={18} color="white" />
              ) : (
                <UserIcon size={18} color="var(--text-secondary)" />
              )}
            </div>

            {/* Bubble */}
            <div
              className="chat-bubble-container"
              style={{
                maxWidth: '78%',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
              }}
            >
              {/* User image attachment preview */}
              {msg.imagePreview && (
                <img
                  src={msg.imagePreview}
                  alt="Attached"
                  style={{
                    maxWidth: 200,
                    maxHeight: 160,
                    objectFit: 'cover',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              )}

              {/* Message text bubble */}
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius:
                    msg.role === 'user'
                      ? '16px 16px 4px 16px'
                      : '16px 16px 16px 4px',
                  background:
                    msg.role === 'user'
                      ? 'var(--brand-500)'
                      : 'var(--bg-elevated)',
                  color: msg.role === 'user' ? '#fff' : 'var(--text-primary)',
                  border:
                    msg.role === 'assistant'
                      ? '1px solid var(--border-subtle)'
                      : 'none',
                  fontSize: '0.9rem',
                  lineHeight: 1.6,
                  wordBreak: 'break-word',
                  minWidth: 60,
                }}
              >
                {msg.loading ? (
                  <span
                    style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)' }}
                  >
                    <Loader size={14} className="spinner" />
                    Analyzing…
                  </span>
                ) : (
                  renderFormattedMessage(msg.text, msg.role === 'user')
                )}
              </div>

              {/* Voice action & Report Download toolbar (assistant only) */}
              {msg.role === 'assistant' && !msg.loading && msg.text && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: -2 }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (speakingId === msg.id) {
                        stopSpeaking()
                      } else {
                        speakText(msg.text, msg.id)
                      }
                    }}
                    title={speakingId === msg.id ? 'Stop speaking' : 'Listen to this reply aloud'}
                    style={{
                      background: speakingId === msg.id ? 'rgba(239,68,68,0.15)' : 'rgba(255,255,255,0.06)',
                      border: speakingId === msg.id ? '1px solid #ef4444' : '1px solid var(--border-subtle)',
                      borderRadius: 14,
                      padding: '3px 10px',
                      fontSize: '0.74rem',
                      color: speakingId === msg.id ? '#ef4444' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      fontWeight: 600,
                      transition: 'all 0.2s',
                    }}
                  >
                    {speakingId === msg.id ? (
                      <>
                        <VolumeX size={13} color="#ef4444" />
                        <span>Stop Voice</span>
                      </>
                    ) : (
                      <>
                        <Volume2 size={13} color="var(--brand-400, #38bdf8)" />
                        <span>Listen Voice</span>
                      </>
                    )}
                  </button>

                  {/* Report Download Toolbar */}
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 14,
                      padding: '2px 6px',
                      gap: 4,
                    }}
                  >
                    <span
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 3,
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: 'var(--text-muted, #94a3b8)',
                        marginRight: 2,
                      }}
                    >
                      <Download size={12} color="var(--brand-400, #38bdf8)" />
                      <span>Download:</span>
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        printReportAsPdf({
                          title: msg.chart_data?.title || 'KR Farm Intelligence Report',
                          text: msg.text,
                          chartData: msg.chart_data,
                        })
                      }
                      title="Print or Save as PDF"
                      style={{
                        background: 'rgba(56,189,248,0.12)',
                        border: '1px solid rgba(56,189,248,0.3)',
                        borderRadius: 10,
                        padding: '2px 7px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        color: '#38bdf8',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}
                    >
                      📄 PDF
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadReportAsCsv({
                          title: msg.chart_data?.title || 'KR Farm Intelligence Report',
                          text: msg.text,
                          chartData: msg.chart_data,
                        })
                      }
                      title="Download Spreadsheet CSV"
                      style={{
                        background: 'rgba(16,185,129,0.12)',
                        border: '1px solid rgba(16,185,129,0.3)',
                        borderRadius: 10,
                        padding: '2px 7px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        color: '#10b981',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}
                    >
                      📊 CSV
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadReportAsText({
                          title: msg.chart_data?.title || 'KR Farm Intelligence Report',
                          text: msg.text,
                          chartData: msg.chart_data,
                        })
                      }
                      title="Download Formatted Text"
                      style={{
                        background: 'rgba(148,163,184,0.12)',
                        border: '1px solid rgba(148,163,184,0.3)',
                        borderRadius: 10,
                        padding: '2px 7px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        color: '#cbd5e1',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}
                    >
                      📝 TXT
                    </button>
                  </div>
                </div>
              )}

              {/* Interactive Visual In-Chat Graph (assistant only) */}
              {msg.chart_data && !msg.loading && (
                <InChatMessageGraph chart={msg.chart_data} />
              )}

              {/* Structured analysis panel (assistant only) */}
              {msg.analysis && !msg.loading && (
                <div
                  className="in-chat-analysis-card"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 12,
                    padding: 14,
                    width: '100%',
                    maxWidth: 340,
                    boxSizing: 'border-box',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                      marginBottom: 10,
                    }}
                  >
                    AI Analysis Result
                  </div>

                  {/* Egg count / Tray count stat cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                    <div
                      style={{
                        background: 'rgba(59,130,246,0.1)',
                        border: '1px solid rgba(59,130,246,0.2)',
                        borderRadius: 8,
                        padding: '8px 12px',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: '0.7rem', color: 'var(--brand-400)', fontWeight: 600, marginBottom: 2 }}>
                        EGGS
                      </div>
                      <div style={{ fontSize: '1.6rem', fontWeight: 'bold', color: 'var(--text-primary)', lineHeight: 1 }}>
                        {msg.analysis.egg_count}
                      </div>
                    </div>

                    <div
                      style={{
                        background: 'rgba(16,185,129,0.1)',
                        border: '1px solid rgba(16,185,129,0.2)',
                        borderRadius: 8,
                        padding: '8px 12px',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 600, marginBottom: 2 }}>
                        TRAYS
                      </div>
                      <div style={{ fontSize: '1.6rem', fontWeight: 'bold', color: 'var(--text-primary)', lineHeight: 1 }}>
                        {msg.analysis.tray_count}
                      </div>
                    </div>
                  </div>

                  {/* Tray types */}
                  {msg.analysis.tray_count > 0 && (
                    <div style={{ marginBottom: 8 }}>
                      {[
                        { label: '🟢 Green Plastic', key: 'green_plastic' },
                        { label: '📦 Paper/Cardboard', key: 'paper_cardboard' },
                        { label: '🔵 Other', key: 'other' },
                        { label: '❓ Unknown', key: 'unknown' },
                      ].map(({ label, key }) => {
                        const count = msg.analysis!.tray_types[key as keyof TrayTypes]
                        if (count === 0) return null
                        return (
                          <div
                            key={key}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: '0.8rem',
                              padding: '3px 0',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <span>{label}</span>
                            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{count}</span>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Confidence badge */}
                  <span
                    style={{
                      background: `${confidenceColor(msg.analysis.confidence)}20`,
                      color: confidenceColor(msg.analysis.confidence),
                      border: `1px solid ${confidenceColor(msg.analysis.confidence)}40`,
                      borderRadius: 5,
                      padding: '3px 8px',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                    }}
                  >
                    Confidence: {cap(msg.analysis.confidence)}
                  </span>

                  {/* Notes */}
                  {msg.analysis.notes && (
                    <div
                      style={{
                        marginTop: 8,
                        fontSize: '0.78rem',
                        color: 'var(--text-muted)',
                        lineHeight: 1.5,
                        borderLeft: '2px solid var(--brand-500)',
                        paddingLeft: 8,
                      }}
                    >
                      {msg.analysis.notes}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* ─── Input area ──────────────────────────────────────────────── */}
      <div
        className="ai-chat-input-area"
        style={{
          flexShrink: 0,
          borderTop: '1px solid var(--border-subtle)',
          paddingTop: 14,
        }}
      >
        {/* Quick prompt suggestions */}
        <div
          className="ai-chat-suggestions"
          style={{
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 10,
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          {((chatLanguage === 'tanglish' || chatLanguage === 'auto')
            ? [
                { label: '🥚 Inraiya Muttai Ennikkai', query: "Inraiya thedhiyil total egg and tray count evolo?" },
                { label: '🐔 Inraiya Kozhi Kankaanipu', query: "Inraiya live hen tracking count evolo?" },
                { label: '⚠️ Sandhega Aavanangal', query: "Suspicious evidence yaru upload panna?" },
                { label: '📊 Pannai Muzhu Arikkai', query: "Pannaiyin muzhu vivara report arikkai sollunga" },
                { label: '📅 27 Nov Arikkai', query: "27 Nov thedhiyil egg count evolo?" },
              ]
            : [
                { label: '🥚 Today Egg Count', query: "What is today's total egg and tray count?" },
                { label: '🐔 Today Hen Count', query: "What is today's hen tracking count?" },
                { label: '⚠️ Suspicious Evidence', query: "Who uploaded suspicious evidence images and what was flagged?" },
                { label: '📊 All Reports Summary', query: "Give me a complete farm report summary" },
                { label: '📅 27 Nov Report', query: "What was the egg and hen count on 27 Nov?" },
              ]
          ).map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={sending}
              onClick={() => sendCustomPrompt(chip.query)}
              style={{
                whiteSpace: 'nowrap',
                padding: '6px 14px',
                borderRadius: 20,
                border: '1px solid var(--border-subtle, rgba(255,255,255,0.15))',
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s',
                flexShrink: 0,
              }}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Attachment preview bar */}
        {attachedPreview && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '6px 12px',
              background: 'var(--bg-elevated)',
              borderRadius: 8,
              marginBottom: 8,
              border: '1px solid var(--border-subtle)',
              width: 'fit-content',
            }}
          >
            <img
              src={attachedPreview}
              alt="Preview"
              style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 4 }}
            />
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              {attachedFile?.name}
            </span>
            <button
              type="button"
              onClick={removeAttachment}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                padding: 2,
              }}
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Textbox + action buttons */}
        <div className="ai-chat-input-bar">
          {/* File attach button */}
          <button
            type="button"
            className="btn btn-secondary chat-attach-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending}
            title="Attach an image from files"
          >
            <Paperclip size={18} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/jpg"
            onChange={handleAttach}
            style={{ display: 'none' }}
          />

          {/* Camera capture button (mobile) */}
          <button
            type="button"
            className="btn btn-secondary chat-attach-btn"
            onClick={() => cameraInputRef.current?.click()}
            disabled={sending}
            title="Take a photo with camera"
          >
            <Camera size={18} />
          </button>
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleAttach}
            style={{ display: 'none' }}
          />

          {/* Text input */}
          <textarea
            ref={textareaRef}
            id="chat-message-input"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              sessionImageFile || attachedFile
                ? (i18n.language?.startsWith('ta') ? 'படத்தைப் பற்றி கேளுங்கள்… (Enter)' : 'Ask about the image… (Enter to send)')
                : t('aiVisionChat.inputPlaceholder', 'Ask anything about eggs, hens, reports, or attach an image…')
            }
            disabled={sending}
            rows={1}
            className="chat-textarea"
          />

          {/* Send button */}
          <button
            id="chat-send-button"
            className="btn btn-primary chat-send-btn"
            onClick={handleSend}
            disabled={sending || (!inputText.trim() && !attachedFile)}
            title="Send message"
          >
            {sending ? <Loader size={16} className="spinner" /> : <Send size={16} />}
          </button>
        </div>
      </div>

      {/* ─── Chat History Drawer (Day-by-Day Saved Queries) ───────────── */}
      {showHistory && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 999,
            display: 'flex',
            justifyContent: 'flex-end',
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(3px)',
          }}
          onClick={() => setShowHistory(false)}
        >
          <div
            style={{
              width: 'min(500px, 94vw)',
              height: '100%',
              background: 'var(--bg-surface, #0f172a)',
              borderLeft: '1px solid var(--border-subtle, rgba(255,255,255,0.1))',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '-8px 0 32px rgba(0,0,0,0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div
              style={{
                padding: '18px 20px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-elevated, #1e293b)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <History size={20} color="var(--brand-400, #38bdf8)" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    AI Chat History
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Saved questions & reports day-by-day
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  onClick={fetchChatHistory}
                  disabled={loadingHistory}
                  title="Refresh history"
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-secondary)',
                    padding: 6,
                    borderRadius: 6,
                  }}
                >
                  <RefreshCw size={16} className={loadingHistory ? 'spinner' : ''} />
                </button>
                {dailyHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllHistory}
                    title="Clear all chat history"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: '#ef4444',
                      padding: 6,
                      borderRadius: 6,
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowHistory(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-primary)',
                    padding: 6,
                    borderRadius: 6,
                  }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Drawer Body: Day-by-Day List */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
              {dailyHistory.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-muted)' }}>
                  <MessageSquare size={44} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                  <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
                    No Saved History Yet
                  </div>
                  <div style={{ fontSize: '0.85rem' }}>
                    Ask questions or request farm counts in the chat, and your queries will be automatically saved here grouped by date!
                  </div>
                </div>
              ) : (
                dailyHistory.map((day) => (
                  <div
                    key={day.date}
                    style={{
                      background: 'var(--bg-elevated, #1e293b)',
                      borderRadius: 12,
                      border: '1px solid var(--border-subtle)',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Day Date Header */}
                    <div
                      style={{
                        padding: '10px 14px',
                        background: 'rgba(59,130,246,0.08)',
                        borderBottom: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', fontWeight: 700, color: 'var(--brand-400)' }}>
                        <Calendar size={14} />
                        <span>{day.formatted_date}</span>
                      </div>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          background: 'rgba(255,255,255,0.1)',
                          padding: '2px 8px',
                          borderRadius: 10,
                          color: 'var(--text-secondary)',
                          fontWeight: 600,
                        }}
                      >
                        {day.total_messages} query(ies)
                      </span>
                    </div>

                    {/* Conversations under this day */}
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {day.conversations.map((conv) => (
                        <div
                          key={conv.id}
                          style={{
                            padding: '12px 14px',
                            borderBottom: '1px solid var(--border-subtle)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                          }}
                        >
                          {/* Top row: Time + Delete */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              <Clock size={12} />
                              <span>{conv.time}</span>
                              {conv.has_image && (
                                <span
                                  style={{
                                    background: 'rgba(59,130,246,0.15)',
                                    color: 'var(--brand-400)',
                                    borderRadius: 4,
                                    padding: '1px 5px',
                                    fontSize: '0.68rem',
                                  }}
                                >
                                  📷 Image
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={(e) => handleDeleteHistoryItem(conv.id, e)}
                              title="Delete this query from history"
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                color: 'var(--text-muted)',
                                padding: 2,
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>

                          {/* Question */}
                          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', gap: 6 }}>
                            <span style={{ color: 'var(--brand-400)' }}>Q:</span>
                            <span>{conv.user_message}</span>
                          </div>

                          {/* Answer Snippet */}
                          <div
                            style={{
                              fontSize: '0.8rem',
                              color: 'var(--text-secondary)',
                              background: 'var(--bg-surface, #0f172a)',
                              padding: '8px 10px',
                              borderRadius: 8,
                              maxHeight: 140,
                              overflowY: 'auto',
                              lineHeight: 1.5,
                            }}
                          >
                            {renderFormattedMessage(conv.assistant_reply)}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            {/* Load into Chat action */}
                            <button
                              type="button"
                              onClick={() => handleLoadConversation(conv)}
                              style={{
                                alignSelf: 'flex-start',
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                color: 'var(--brand-400)',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                padding: '2px 0',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                            >
                              <Sparkles size={12} />
                              Load into chat view
                            </button>

                            {/* Listen Voice action */}
                            <button
                              type="button"
                              onClick={() => {
                                if (speakingId === conv.id) {
                                  stopSpeaking()
                                } else {
                                  speakText(conv.assistant_reply, conv.id)
                                }
                              }}
                              style={{
                                alignSelf: 'flex-start',
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                color: speakingId === conv.id ? '#ef4444' : 'var(--text-secondary)',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                padding: '2px 0',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                            >
                              {speakingId === conv.id ? <VolumeX size={12} /> : <Volume2 size={12} />}
                              <span>{speakingId === conv.id ? 'Stop Voice' : 'Listen Voice'}</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
