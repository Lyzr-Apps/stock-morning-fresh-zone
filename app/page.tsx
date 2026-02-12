'use client'

import { useState, useEffect, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import {
  listSchedules,
  getScheduleLogs,
  pauseSchedule,
  resumeSchedule,
  triggerScheduleNow,
  cronToHuman
} from '@/lib/scheduler'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { Loader2 } from 'lucide-react'
import {
  FiTrendingUp,
  FiTrendingDown,
  FiActivity,
  FiClock,
  FiMail,
  FiPlay,
  FiPause,
  FiRefreshCw,
  FiCheck,
  FiX,
  FiPlus,
  FiTrash2,
  FiBarChart2,
  FiCalendar,
  FiSettings
} from 'react-icons/fi'

// Theme variables
const THEME_VARS = {
  '--background': '220 15% 97%',
  '--foreground': '220 20% 15%',
  '--card': '0 0% 100%',
  '--card-foreground': '220 20% 15%',
  '--primary': '220 75% 50%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '220 12% 92%',
  '--secondary-foreground': '220 20% 20%',
  '--accent': '160 65% 40%',
  '--accent-foreground': '0 0% 100%',
  '--destructive': '0 70% 50%',
  '--destructive-foreground': '0 0% 100%',
  '--muted': '220 10% 90%',
  '--muted-foreground': '220 12% 50%',
  '--border': '220 15% 88%',
  '--input': '220 12% 82%',
  '--ring': '220 75% 50%',
  '--chart-1': '220 75% 50%',
  '--chart-2': '160 65% 40%',
  '--chart-3': '280 55% 55%',
  '--chart-4': '35 80% 50%',
  '--chart-5': '0 70% 50%'
} as React.CSSProperties

// Constants
const AGENT_ID = '698e4d09e9f9eb23aa323b3e'
const SCHEDULE_ID = '698e4d0febe6fd87d1dcc275'

// Types
interface PortfolioSummary {
  total_change: number
  top_gainer: string
  top_loser: string
  market_sentiment: string
}

interface StockAnalysis {
  ticker: string
  current_price: number
  change_percent: number
  volume: string
  analysis: string
  news: string
}

interface DigestResponse {
  portfolio_summary: PortfolioSummary
  stock_analyses: StockAnalysis[]
  recommendations: string[]
  digest_html: string
  email_sent: boolean
  sent_to: string
}

interface DigestHistory {
  timestamp: string
  data: DigestResponse
}

interface Schedule {
  id: string
  agent_id: string
  cron_expression: string
  message: string
  timezone: string
  is_active: boolean
  next_run_time?: string
  last_run_time?: string
}

interface ScheduleLog {
  id: string
  schedule_id: string
  status: string
  started_at: string
  completed_at?: string
  error_message?: string
}

// Markdown renderer
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

// Helper components
function StatCard({ title, value, icon: Icon, trend }: {
  title: string
  value: string | number
  icon: any
  trend?: 'up' | 'down' | 'neutral'
}) {
  return (
    <Card className="border" style={{ borderRadius: '0.125rem' }}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <p className="text-xs font-medium text-muted-foreground" style={{ lineHeight: '1.3' }}>{title}</p>
            <p className="text-2xl font-semibold mt-1" style={{ lineHeight: '1.3' }}>{value}</p>
          </div>
          <div className={`p-3 rounded ${
            trend === 'up' ? 'bg-accent/10 text-accent' :
            trend === 'down' ? 'bg-destructive/10 text-destructive' :
            'bg-primary/10 text-primary'
          }`} style={{ borderRadius: '0.125rem' }}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function CountdownTimer({ targetTime }: { targetTime: string }) {
  const [timeLeft, setTimeLeft] = useState('')

  useEffect(() => {
    const updateCountdown = () => {
      const target = new Date(targetTime).getTime()
      const now = new Date().getTime()
      const diff = target - now

      if (diff <= 0) {
        setTimeLeft('Running soon...')
        return
      }

      const hours = Math.floor(diff / (1000 * 60 * 60))
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
      const seconds = Math.floor((diff % (1000 * 60)) / 1000)

      setTimeLeft(`${hours}h ${minutes}m ${seconds}s`)
    }

    updateCountdown()
    const interval = setInterval(updateCountdown, 1000)
    return () => clearInterval(interval)
  }, [targetTime])

  return <span className="font-mono text-sm">{timeLeft}</span>
}

export default function Home() {
  // State
  const [activeTab, setActiveTab] = useState('dashboard')
  const [useSampleData, setUseSampleData] = useState(false)

  // Agent response state
  const [latestDigest, setLatestDigest] = useState<DigestResponse | null>(null)
  const [digestHistory, setDigestHistory] = useState<DigestHistory[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Schedule state
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [scheduleLogs, setScheduleLogs] = useState<ScheduleLog[]>([])
  const [scheduleLoading, setScheduleLoading] = useState(false)

  // Portfolio settings state
  const [tickers, setTickers] = useState<string[]>(['AAPL', 'GOOGL', 'MSFT'])
  const [newTicker, setNewTicker] = useState('')
  const [email, setEmail] = useState('user@example.com')
  const [tickerError, setTickerError] = useState('')

  // UI state
  const [expandedStock, setExpandedStock] = useState<string | null>(null)
  const [showDigestModal, setShowDigestModal] = useState(false)
  const [sortBy, setSortBy] = useState<'ticker' | 'price' | 'change'>('change')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')

  // Load schedule on mount
  useEffect(() => {
    loadScheduleData()
  }, [])

  // Sample data effect
  useEffect(() => {
    if (useSampleData) {
      setLatestDigest({
        portfolio_summary: {
          total_change: 2.45,
          top_gainer: 'AAPL',
          top_loser: 'MSFT',
          market_sentiment: 'Bullish momentum driven by tech sector strength and positive economic indicators'
        },
        stock_analyses: [
          {
            ticker: 'AAPL',
            current_price: 182.45,
            change_percent: 3.2,
            volume: '52.3M',
            analysis: 'Strong upward momentum with breakthrough above $180 resistance. RSI indicates continued buying pressure. Volume surge suggests institutional accumulation.',
            news: 'Apple announces new AI features for iPhone. Analysts raise price targets following strong quarterly guidance.'
          },
          {
            ticker: 'GOOGL',
            current_price: 142.18,
            change_percent: 1.8,
            volume: '28.7M',
            analysis: 'Consolidating near recent highs. Support holding at $140. MACD showing bullish crossover. Awaiting catalyst for next leg up.',
            news: 'Google Cloud revenue growth exceeds expectations. New AI model launch receives positive reception from developers.'
          },
          {
            ticker: 'MSFT',
            current_price: 378.92,
            change_percent: -0.6,
            volume: '18.4M',
            analysis: 'Minor pullback after extended rally. Key support at $375. Overall trend remains bullish. Good entry point for long-term holders.',
            news: 'Microsoft Azure gains market share. Partnership with OpenAI strengthens AI positioning in enterprise sector.'
          }
        ],
        recommendations: [
          'Consider adding to AAPL position on any pullback to $180 support level',
          'GOOGL showing strong technical setup - watch for breakout above $145',
          'MSFT pullback presents buying opportunity for long-term investors',
          'Monitor overall tech sector momentum - rotation into defensive sectors possible',
          'Set trailing stops on profitable positions to protect gains'
        ],
        digest_html: '<html><body><h1>Morning Digest</h1><p>Portfolio performing well...</p></body></html>',
        email_sent: true,
        sent_to: 'user@example.com'
      })

      setDigestHistory([
        {
          timestamp: new Date(Date.now() - 86400000).toISOString(),
          data: {
            portfolio_summary: {
              total_change: 1.2,
              top_gainer: 'GOOGL',
              top_loser: 'AAPL',
              market_sentiment: 'Mixed signals with sector rotation'
            },
            stock_analyses: [
              {
                ticker: 'AAPL',
                current_price: 176.82,
                change_percent: -0.5,
                volume: '45.2M',
                analysis: 'Slight consolidation after recent gains.',
                news: 'iPhone sales data shows steady demand.'
              },
              {
                ticker: 'GOOGL',
                current_price: 139.65,
                change_percent: 2.1,
                volume: '31.5M',
                analysis: 'Breaking through resistance levels.',
                news: 'Cloud division reports strong quarter.'
              },
              {
                ticker: 'MSFT',
                current_price: 381.18,
                change_percent: 0.8,
                volume: '20.1M',
                analysis: 'Steady uptrend continues.',
                news: 'Enterprise software demand remains robust.'
              }
            ],
            recommendations: [
              'Hold current positions',
              'Monitor for entry points on weakness'
            ],
            digest_html: '<html><body>Previous digest...</body></html>',
            email_sent: true,
            sent_to: 'user@example.com'
          }
        }
      ])
    } else {
      setLatestDigest(null)
      setDigestHistory([])
    }
  }, [useSampleData])

  // Load schedule and logs
  const loadScheduleData = async () => {
    setScheduleLoading(true)
    try {
      const schedulesResult = await listSchedules()
      if (schedulesResult?.schedules) {
        const targetSchedule = Array.isArray(schedulesResult.schedules)
          ? schedulesResult.schedules.find((s: any) => s.id === SCHEDULE_ID)
          : null
        if (targetSchedule) {
          setSchedule(targetSchedule)
        }
      }

      const logsResult = await getScheduleLogs(SCHEDULE_ID, { limit: 10 })
      if (logsResult?.logs && Array.isArray(logsResult.logs)) {
        setScheduleLogs(logsResult.logs)
      }
    } catch (err) {
      console.error('Failed to load schedule data:', err)
    } finally {
      setScheduleLoading(false)
    }
  }

  // Run analysis
  const runAnalysis = async () => {
    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const message = `Analyze my portfolio stocks and send the morning digest. Tickers: ${tickers.join(', ')}. Email: ${email}`
      const result = await callAIAgent(message, AGENT_ID)

      if (result.success && result.response?.result) {
        const digestData = result.response.result as DigestResponse
        setLatestDigest(digestData)

        // Add to history
        setDigestHistory(prev => [{
          timestamp: new Date().toISOString(),
          data: digestData
        }, ...prev])

        setSuccess(digestData.email_sent ? `Analysis complete! Email sent to ${digestData.sent_to}` : 'Analysis complete!')
      } else {
        setError('Failed to generate analysis. Please try again.')
      }
    } catch (err) {
      setError('Error running analysis. Please check your connection.')
    } finally {
      setLoading(false)
    }
  }

  // Schedule controls
  const handlePauseResume = async () => {
    if (!schedule) return

    setScheduleLoading(true)
    try {
      if (schedule.is_active) {
        await pauseSchedule(SCHEDULE_ID)
        setSuccess('Schedule paused successfully')
      } else {
        await resumeSchedule(SCHEDULE_ID)
        setSuccess('Schedule resumed successfully')
      }
      await loadScheduleData()
    } catch (err) {
      setError('Failed to update schedule status')
    } finally {
      setScheduleLoading(false)
    }
  }

  const handleRunNow = async () => {
    setScheduleLoading(true)
    setError('')
    setSuccess('')

    try {
      await triggerScheduleNow(SCHEDULE_ID)
      setSuccess('Schedule triggered successfully!')
      await loadScheduleData()
      setTimeout(() => runAnalysis(), 2000)
    } catch (err) {
      setError('Failed to trigger schedule')
    } finally {
      setScheduleLoading(false)
    }
  }

  // Ticker management
  const addTicker = () => {
    const ticker = newTicker.toUpperCase().trim()

    if (!ticker) {
      setTickerError('Please enter a ticker symbol')
      return
    }

    if (!/^[A-Z]{1,5}$/.test(ticker)) {
      setTickerError('Invalid ticker format (1-5 uppercase letters)')
      return
    }

    if (tickers.includes(ticker)) {
      setTickerError('Ticker already added')
      return
    }

    setTickers(prev => [...prev, ticker])
    setNewTicker('')
    setTickerError('')
  }

  const removeTicker = (ticker: string) => {
    setTickers(prev => prev.filter(t => t !== ticker))
  }

  // Sorting
  const sortedStocks = latestDigest?.stock_analyses ? [...latestDigest.stock_analyses].sort((a, b) => {
    let aVal: any, bVal: any

    if (sortBy === 'ticker') {
      aVal = a.ticker
      bVal = b.ticker
    } else if (sortBy === 'price') {
      aVal = a.current_price
      bVal = b.current_price
    } else {
      aVal = a.change_percent
      bVal = b.change_percent
    }

    if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1
    if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1
    return 0
  }) : []

  const handleSort = (column: 'ticker' | 'price' | 'change') => {
    if (sortBy === column) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(column)
      setSortDirection('desc')
    }
  }

  return (
    <div className="min-h-screen bg-background" style={THEME_VARS}>
      <div className="border-b border-border bg-card">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-semibold text-foreground" style={{ lineHeight: '1.3' }}>
                Stock Analysis Morning Digest
              </h1>
              <p className="text-sm text-muted-foreground mt-1" style={{ lineHeight: '1.3' }}>
                Automated portfolio analysis and daily market insights
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="sample-toggle" className="text-sm font-medium">Sample Data</Label>
              <button
                id="sample-toggle"
                onClick={() => setUseSampleData(!useSampleData)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  useSampleData ? 'bg-primary' : 'bg-input'
                }`}
                style={{ borderRadius: '0.125rem' }}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    useSampleData ? 'translate-x-6' : 'translate-x-1'
                  }`}
                  style={{ borderRadius: '0.125rem' }}
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6">
        {error && (
          <div className="mb-4 p-4 bg-destructive/10 border border-destructive text-destructive flex items-center gap-2" style={{ borderRadius: '0.125rem' }}>
            <FiX className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-4 p-4 bg-accent/10 border border-accent text-accent flex items-center gap-2" style={{ borderRadius: '0.125rem' }}>
            <FiCheck className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm">{success}</span>
          </div>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="border border-border bg-card" style={{ borderRadius: '0.125rem' }}>
            <TabsTrigger value="dashboard" className="text-sm" style={{ borderRadius: '0.125rem' }}>
              <FiBarChart2 className="w-4 h-4 mr-2" />
              Dashboard
            </TabsTrigger>
            <TabsTrigger value="history" className="text-sm" style={{ borderRadius: '0.125rem' }}>
              <FiCalendar className="w-4 h-4 mr-2" />
              Digest History
            </TabsTrigger>
            <TabsTrigger value="settings" className="text-sm" style={{ borderRadius: '0.125rem' }}>
              <FiSettings className="w-4 h-4 mr-2" />
              Settings
            </TabsTrigger>
          </TabsList>

          {/* Dashboard Tab */}
          <TabsContent value="dashboard" className="mt-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Main Content - 2 columns */}
              <div className="lg:col-span-2 space-y-6">
                {/* Quick Stats */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <StatCard
                    title="Portfolio Change"
                    value={latestDigest ? `${latestDigest.portfolio_summary.total_change > 0 ? '+' : ''}${latestDigest.portfolio_summary.total_change.toFixed(2)}%` : '--'}
                    icon={latestDigest && latestDigest.portfolio_summary.total_change > 0 ? FiTrendingUp : FiTrendingDown}
                    trend={latestDigest ? (latestDigest.portfolio_summary.total_change > 0 ? 'up' : 'down') : 'neutral'}
                  />
                  <StatCard
                    title="Stocks Tracked"
                    value={tickers.length}
                    icon={FiActivity}
                    trend="neutral"
                  />
                  <StatCard
                    title="Last Update"
                    value={latestDigest ? new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '--'}
                    icon={FiClock}
                    trend="neutral"
                  />
                </div>

                {/* Portfolio Summary */}
                {latestDigest && (
                  <Card className="border" style={{ borderRadius: '0.125rem' }}>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>Latest Digest Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="flex flex-wrap gap-3">
                          <Badge className="bg-accent text-accent-foreground border-0" style={{ borderRadius: '0.125rem' }}>
                            <FiTrendingUp className="w-3 h-3 mr-1" />
                            Top Gainer: {latestDigest.portfolio_summary.top_gainer}
                          </Badge>
                          <Badge className="bg-destructive text-destructive-foreground border-0" style={{ borderRadius: '0.125rem' }}>
                            <FiTrendingDown className="w-3 h-3 mr-1" />
                            Top Loser: {latestDigest.portfolio_summary.top_loser}
                          </Badge>
                          {latestDigest.email_sent && (
                            <Badge className="bg-primary text-primary-foreground border-0" style={{ borderRadius: '0.125rem' }}>
                              <FiMail className="w-3 h-3 mr-1" />
                              Email Sent
                            </Badge>
                          )}
                        </div>

                        <div>
                          <p className="text-xs font-medium text-muted-foreground mb-2" style={{ lineHeight: '1.3' }}>Market Sentiment</p>
                          <p className="text-sm text-foreground" style={{ lineHeight: '1.3' }}>
                            {latestDigest.portfolio_summary.market_sentiment}
                          </p>
                        </div>

                        <Button
                          onClick={() => setShowDigestModal(true)}
                          className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                          style={{ borderRadius: '0.125rem' }}
                        >
                          View Full Digest
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Portfolio Overview Table */}
                <Card className="border" style={{ borderRadius: '0.125rem' }}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>Portfolio Overview</CardTitle>
                    <CardDescription className="text-xs" style={{ lineHeight: '1.3' }}>
                      Click column headers to sort
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {!latestDigest && !useSampleData ? (
                      <div className="text-center py-12">
                        <FiActivity className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                        <p className="text-sm text-muted-foreground mb-4" style={{ lineHeight: '1.3' }}>
                          No analysis data yet. Run your first analysis to see stock performance.
                        </p>
                        <Button
                          onClick={runAnalysis}
                          disabled={loading || tickers.length === 0}
                          className="bg-primary text-primary-foreground hover:bg-primary/90"
                          style={{ borderRadius: '0.125rem' }}
                        >
                          {loading ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Analyzing...
                            </>
                          ) : (
                            <>
                              <FiRefreshCw className="w-4 h-4 mr-2" />
                              Run Analysis Now
                            </>
                          )}
                        </Button>
                      </div>
                    ) : (
                      <div className="border border-border" style={{ borderRadius: '0.125rem' }}>
                        <Table>
                          <TableHeader>
                            <TableRow className="border-b border-border">
                              <TableHead
                                className="cursor-pointer hover:bg-muted/50"
                                onClick={() => handleSort('ticker')}
                              >
                                <div className="flex items-center gap-1">
                                  <span className="text-xs font-medium">Ticker</span>
                                  {sortBy === 'ticker' && (
                                    <span className="text-xs">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                                  )}
                                </div>
                              </TableHead>
                              <TableHead
                                className="cursor-pointer hover:bg-muted/50"
                                onClick={() => handleSort('price')}
                              >
                                <div className="flex items-center gap-1">
                                  <span className="text-xs font-medium">Current Price</span>
                                  {sortBy === 'price' && (
                                    <span className="text-xs">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                                  )}
                                </div>
                              </TableHead>
                              <TableHead
                                className="cursor-pointer hover:bg-muted/50"
                                onClick={() => handleSort('change')}
                              >
                                <div className="flex items-center gap-1">
                                  <span className="text-xs font-medium">Change %</span>
                                  {sortBy === 'change' && (
                                    <span className="text-xs">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                                  )}
                                </div>
                              </TableHead>
                              <TableHead>
                                <span className="text-xs font-medium">Volume</span>
                              </TableHead>
                              <TableHead>
                                <span className="text-xs font-medium">Details</span>
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {Array.isArray(sortedStocks) && sortedStocks.map((stock) => (
                              <>
                                <TableRow key={stock.ticker} className="border-b border-border">
                                  <TableCell className="font-semibold text-sm">{stock.ticker}</TableCell>
                                  <TableCell className="text-sm">
                                    ${stock.current_price.toFixed(2)}
                                  </TableCell>
                                  <TableCell>
                                    <span className={`text-sm font-medium ${
                                      stock.change_percent > 0 ? 'text-accent' :
                                      stock.change_percent < 0 ? 'text-destructive' :
                                      'text-muted-foreground'
                                    }`}>
                                      {stock.change_percent > 0 ? '+' : ''}{stock.change_percent.toFixed(2)}%
                                    </span>
                                  </TableCell>
                                  <TableCell className="text-sm">{stock.volume}</TableCell>
                                  <TableCell>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setExpandedStock(expandedStock === stock.ticker ? null : stock.ticker)}
                                      className="text-xs"
                                      style={{ borderRadius: '0.125rem' }}
                                    >
                                      {expandedStock === stock.ticker ? 'Hide' : 'Show'}
                                    </Button>
                                  </TableCell>
                                </TableRow>
                                {expandedStock === stock.ticker && (
                                  <TableRow key={`${stock.ticker}-expanded`} className="border-b border-border bg-muted/30">
                                    <TableCell colSpan={5} className="p-4">
                                      <div className="space-y-3">
                                        <div>
                                          <p className="text-xs font-semibold text-foreground mb-2" style={{ lineHeight: '1.3' }}>
                                            Technical Analysis
                                          </p>
                                          <div className="text-sm text-muted-foreground">
                                            {renderMarkdown(stock.analysis)}
                                          </div>
                                        </div>
                                        <div>
                                          <p className="text-xs font-semibold text-foreground mb-2" style={{ lineHeight: '1.3' }}>
                                            Recent News
                                          </p>
                                          <div className="text-sm text-muted-foreground">
                                            {renderMarkdown(stock.news)}
                                          </div>
                                        </div>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                )}
                              </>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Recommendations */}
                {latestDigest && Array.isArray(latestDigest.recommendations) && latestDigest.recommendations.length > 0 && (
                  <Card className="border" style={{ borderRadius: '0.125rem' }}>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>
                        Recommendations
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {latestDigest.recommendations.map((rec, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-primary mt-1 flex-shrink-0">•</span>
                            <span className="text-sm text-foreground" style={{ lineHeight: '1.3' }}>{rec}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Sidebar - 1 column */}
              <div className="space-y-6">
                {/* Schedule Status */}
                <Card className="border" style={{ borderRadius: '0.125rem' }}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ lineHeight: '1.3' }}>
                      <FiClock className="w-5 h-5" />
                      Schedule Status
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {scheduleLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="w-6 h-6 animate-spin text-primary" />
                      </div>
                    ) : schedule ? (
                      <div className="space-y-4">
                        <div>
                          <p className="text-xs font-medium text-muted-foreground mb-1" style={{ lineHeight: '1.3' }}>Status</p>
                          <Badge
                            className={`${schedule.is_active ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'} border-0`}
                            style={{ borderRadius: '0.125rem' }}
                          >
                            {schedule.is_active ? 'Active' : 'Paused'}
                          </Badge>
                        </div>

                        <div>
                          <p className="text-xs font-medium text-muted-foreground mb-1" style={{ lineHeight: '1.3' }}>Schedule</p>
                          <p className="text-sm font-medium text-foreground" style={{ lineHeight: '1.3' }}>
                            {cronToHuman(schedule.cron_expression)}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1" style={{ lineHeight: '1.3' }}>
                            {schedule.timezone}
                          </p>
                        </div>

                        {schedule.next_run_time && schedule.is_active && (
                          <div>
                            <p className="text-xs font-medium text-muted-foreground mb-1" style={{ lineHeight: '1.3' }}>Next Run</p>
                            <p className="text-sm font-medium text-foreground" style={{ lineHeight: '1.3' }}>
                              <CountdownTimer targetTime={schedule.next_run_time} />
                            </p>
                            <p className="text-xs text-muted-foreground mt-1" style={{ lineHeight: '1.3' }}>
                              {new Date(schedule.next_run_time).toLocaleString()}
                            </p>
                          </div>
                        )}

                        {schedule.last_run_time && (
                          <div>
                            <p className="text-xs font-medium text-muted-foreground mb-1" style={{ lineHeight: '1.3' }}>Last Run</p>
                            <p className="text-xs text-muted-foreground" style={{ lineHeight: '1.3' }}>
                              {new Date(schedule.last_run_time).toLocaleString()}
                            </p>
                          </div>
                        )}

                        <div className="space-y-2 pt-2">
                          <Button
                            onClick={handlePauseResume}
                            disabled={scheduleLoading}
                            variant="outline"
                            className="w-full border border-border"
                            style={{ borderRadius: '0.125rem' }}
                          >
                            {schedule.is_active ? (
                              <>
                                <FiPause className="w-4 h-4 mr-2" />
                                Pause Schedule
                              </>
                            ) : (
                              <>
                                <FiPlay className="w-4 h-4 mr-2" />
                                Resume Schedule
                              </>
                            )}
                          </Button>

                          <Button
                            onClick={handleRunNow}
                            disabled={scheduleLoading || loading}
                            className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                            style={{ borderRadius: '0.125rem' }}
                          >
                            <FiRefreshCw className="w-4 h-4 mr-2" />
                            Run Now
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground text-center py-4" style={{ lineHeight: '1.3' }}>
                        No schedule configured
                      </p>
                    )}
                  </CardContent>
                </Card>

                {/* Recent Executions */}
                <Card className="border" style={{ borderRadius: '0.125rem' }}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>Recent Executions</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-64">
                      {Array.isArray(scheduleLogs) && scheduleLogs.length > 0 ? (
                        <div className="space-y-2">
                          {scheduleLogs.map((log) => (
                            <div
                              key={log.id}
                              className="p-3 border border-border bg-muted/30"
                              style={{ borderRadius: '0.125rem' }}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <Badge
                                  className={`${
                                    log.status === 'completed' ? 'bg-accent text-accent-foreground' :
                                    log.status === 'failed' ? 'bg-destructive text-destructive-foreground' :
                                    'bg-muted text-muted-foreground'
                                  } border-0 text-xs`}
                                  style={{ borderRadius: '0.125rem' }}
                                >
                                  {log.status}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                  {new Date(log.started_at).toLocaleDateString()}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground" style={{ lineHeight: '1.3' }}>
                                {new Date(log.started_at).toLocaleTimeString()}
                              </p>
                              {log.error_message && (
                                <p className="text-xs text-destructive mt-1" style={{ lineHeight: '1.3' }}>
                                  {log.error_message}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground text-center py-4" style={{ lineHeight: '1.3' }}>
                          No execution history yet
                        </p>
                      )}
                    </ScrollArea>
                  </CardContent>
                </Card>

                {/* Agent Info */}
                <Card className="border" style={{ borderRadius: '0.125rem' }}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>Agent Info</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex items-start gap-2">
                        <div className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${loading ? 'bg-primary animate-pulse' : 'bg-accent'}`} />
                        <div className="flex-1">
                          <p className="text-xs font-medium text-foreground" style={{ lineHeight: '1.3' }}>
                            Stock Analysis Agent
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5" style={{ lineHeight: '1.3' }}>
                            Market data & analysis
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* Digest History Tab */}
          <TabsContent value="history" className="mt-6">
            <Card className="border" style={{ borderRadius: '0.125rem' }}>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>Digest History</CardTitle>
                <CardDescription className="text-xs" style={{ lineHeight: '1.3' }}>
                  View past analysis reports
                </CardDescription>
              </CardHeader>
              <CardContent>
                {Array.isArray(digestHistory) && digestHistory.length > 0 ? (
                  <ScrollArea className="h-[600px]">
                    <div className="space-y-4">
                      {digestHistory.map((item, idx) => (
                        <Card key={idx} className="border" style={{ borderRadius: '0.125rem' }}>
                          <CardHeader className="pb-3">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base font-semibold" style={{ lineHeight: '1.3' }}>
                                {new Date(item.timestamp).toLocaleDateString('en-US', {
                                  weekday: 'long',
                                  year: 'numeric',
                                  month: 'long',
                                  day: 'numeric'
                                })}
                              </CardTitle>
                              <span className="text-xs text-muted-foreground">
                                {new Date(item.timestamp).toLocaleTimeString()}
                              </span>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <div className="space-y-3">
                              <div className="flex flex-wrap gap-2">
                                <Badge className="bg-primary/10 text-primary border-0 text-xs" style={{ borderRadius: '0.125rem' }}>
                                  {item.data.portfolio_summary.total_change > 0 ? '+' : ''}
                                  {item.data.portfolio_summary.total_change.toFixed(2)}%
                                </Badge>
                                <Badge className="bg-accent/10 text-accent border-0 text-xs" style={{ borderRadius: '0.125rem' }}>
                                  Top: {item.data.portfolio_summary.top_gainer}
                                </Badge>
                                <Badge className="bg-destructive/10 text-destructive border-0 text-xs" style={{ borderRadius: '0.125rem' }}>
                                  Bottom: {item.data.portfolio_summary.top_loser}
                                </Badge>
                              </div>

                              <p className="text-sm text-foreground" style={{ lineHeight: '1.3' }}>
                                {item.data.portfolio_summary.market_sentiment}
                              </p>

                              <div className="pt-2">
                                <p className="text-xs font-medium text-muted-foreground mb-2" style={{ lineHeight: '1.3' }}>
                                  Stock Performance
                                </p>
                                <div className="space-y-1">
                                  {Array.isArray(item.data.stock_analyses) && item.data.stock_analyses.map((stock) => (
                                    <div key={stock.ticker} className="flex items-center justify-between text-sm">
                                      <span className="font-medium">{stock.ticker}</span>
                                      <span className={`${
                                        stock.change_percent > 0 ? 'text-accent' :
                                        stock.change_percent < 0 ? 'text-destructive' :
                                        'text-muted-foreground'
                                      }`}>
                                        {stock.change_percent > 0 ? '+' : ''}{stock.change_percent.toFixed(2)}%
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </ScrollArea>
                ) : (
                  <div className="text-center py-12">
                    <FiCalendar className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-sm text-muted-foreground" style={{ lineHeight: '1.3' }}>
                      No digest history available
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings" className="mt-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Stock Configuration */}
              <Card className="border" style={{ borderRadius: '0.125rem' }}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>Stock Configuration</CardTitle>
                  <CardDescription className="text-xs" style={{ lineHeight: '1.3' }}>
                    Manage tracked stock tickers
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="ticker-input" className="text-sm font-medium">Add Ticker Symbol</Label>
                      <div className="flex gap-2 mt-2">
                        <Input
                          id="ticker-input"
                          value={newTicker}
                          onChange={(e) => setNewTicker(e.target.value.toUpperCase())}
                          onKeyPress={(e) => e.key === 'Enter' && addTicker()}
                          placeholder="e.g., AAPL"
                          className="flex-1 border-input"
                          style={{ borderRadius: '0.125rem' }}
                          maxLength={5}
                        />
                        <Button
                          onClick={addTicker}
                          className="bg-primary text-primary-foreground hover:bg-primary/90"
                          style={{ borderRadius: '0.125rem' }}
                        >
                          <FiPlus className="w-4 h-4" />
                        </Button>
                      </div>
                      {tickerError && (
                        <p className="text-xs text-destructive mt-1" style={{ lineHeight: '1.3' }}>{tickerError}</p>
                      )}
                    </div>

                    <div>
                      <Label className="text-sm font-medium">Current Tickers ({tickers.length})</Label>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {tickers.map((ticker) => (
                          <Badge
                            key={ticker}
                            className="bg-secondary text-secondary-foreground border-0 pr-1 text-sm"
                            style={{ borderRadius: '0.125rem' }}
                          >
                            {ticker}
                            <button
                              onClick={() => removeTicker(ticker)}
                              className="ml-2 hover:bg-destructive/20 rounded p-1"
                              style={{ borderRadius: '0.125rem' }}
                            >
                              <FiTrash2 className="w-3 h-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                      {tickers.length === 0 && (
                        <p className="text-xs text-muted-foreground mt-2" style={{ lineHeight: '1.3' }}>
                          Add at least one ticker to start tracking
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Email Settings */}
              <Card className="border" style={{ borderRadius: '0.125rem' }}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>Email Settings</CardTitle>
                  <CardDescription className="text-xs" style={{ lineHeight: '1.3' }}>
                    Configure digest delivery
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="email-input" className="text-sm font-medium">Recipient Email</Label>
                      <Input
                        id="email-input"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="user@example.com"
                        className="mt-2 border-input"
                        style={{ borderRadius: '0.125rem' }}
                      />
                    </div>

                    <Button
                      onClick={runAnalysis}
                      disabled={loading || !email || tickers.length === 0}
                      className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                      style={{ borderRadius: '0.125rem' }}
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Sending Test...
                        </>
                      ) : (
                        <>
                          <FiMail className="w-4 h-4 mr-2" />
                          Send Test Email
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Action Buttons */}
            <Card className="border mt-6" style={{ borderRadius: '0.125rem' }}>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>Actions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-3">
                  <Button
                    onClick={runAnalysis}
                    disabled={loading || tickers.length === 0}
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                    style={{ borderRadius: '0.125rem' }}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <FiRefreshCw className="w-4 h-4 mr-2" />
                        Run Analysis Now
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Full Digest Modal */}
      {showDigestModal && latestDigest && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="max-w-3xl w-full max-h-[80vh] border" style={{ borderRadius: '0.125rem' }}>
            <CardHeader className="pb-3 border-b border-border">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-semibold" style={{ lineHeight: '1.3' }}>Full Digest</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowDigestModal(false)}
                  style={{ borderRadius: '0.125rem' }}
                >
                  <FiX className="w-5 h-5" />
                </Button>
              </div>
            </CardHeader>
            <ScrollArea className="h-[60vh]">
              <CardContent className="pt-4">
                <div
                  className="prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{ __html: latestDigest.digest_html }}
                />
              </CardContent>
            </ScrollArea>
          </Card>
        </div>
      )}
    </div>
  )
}
