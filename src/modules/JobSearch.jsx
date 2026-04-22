import { useState, useEffect, useCallback } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { supabase } from '../supabase.js'
import { todayEST, lastNDaysEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'
const BAR_DIM = '#B2C9BE'

function buildLast30Days(rows) {
  const days = lastNDaysEST(30).map(date => ({ date, count: 0 }))
  const map = {}
  rows.forEach(r => { map[r.date] = (map[r.date] || 0) + 1 })
  return days.map(d => ({ ...d, count: map[d.date] || 0 }))
}

function getWeekStart() {
  const today = todayEST()
  const d = new Date(today + 'T12:00:00')
  d.setDate(d.getDate() - d.getDay())
  return d.toLocaleDateString('en-CA')
}

function getMonthStart() {
  const today = todayEST()
  return today.slice(0, 8) + '01'
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: '#fff', border: `1px solid ${PRIMARY}`, borderRadius: 6, padding: '6px 10px', fontSize: 12 }}>
      <div style={{ color: '#666' }}>{label}</div>
      <div style={{ color: PRIMARY, fontWeight: 600 }}>{payload[0].value} app{payload[0].value !== 1 ? 's' : ''}</div>
    </div>
  )
}

export default function JobSearch({ session }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [logging, setLogging] = useState(false)

  const fetchRows = useCallback(async () => {
    const { data } = await supabase
      .from('job_applications')
      .select('id, date')
      .eq('user_id', session.user.id)
      .order('date', { ascending: false })
    setRows(data || [])
    setLoading(false)
  }, [session.user.id])

  useEffect(() => { fetchRows() }, [fetchRows])

  const logApplication = async () => {
    setLogging(true)
    await supabase.from('job_applications').insert({ user_id: session.user.id, date: todayEST() })
    await fetchRows()
    setLogging(false)
  }

  const today = todayEST()
  const weekStart = getWeekStart()
  const monthStart = getMonthStart()

  const todayCount = rows.filter(r => r.date === today).length
  const weekCount = rows.filter(r => r.date >= weekStart).length
  const monthCount = rows.filter(r => r.date >= monthStart).length

  const chartData = buildLast30Days(rows)
  const maxCount = Math.max(...chartData.map(d => d.count), 1)

  const shortLabel = (dateStr) => {
    const [, m, dd] = dateStr.split('-')
    return `${parseInt(m)}/${parseInt(dd)}`
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: BG,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      padding: '40px 16px',
      fontFamily: 'system-ui, sans-serif',
    }}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <h2 style={{ color: PRIMARY, margin: '0 0 32px', fontSize: 20, fontWeight: 600, letterSpacing: '-0.3px' }}>
          Job Applications
        </h2>

        {/* Today count */}
        <div style={{
          background: '#fff',
          borderRadius: 16,
          padding: '32px 24px 24px',
          marginBottom: 16,
          textAlign: 'center',
          boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
        }}>
          {loading ? (
            <div style={{ color: '#aaa', fontSize: 14 }}>Loading…</div>
          ) : (
            <>
              <div style={{ fontSize: 72, fontWeight: 700, color: PRIMARY, lineHeight: 1 }}>
                {todayCount}
              </div>
              <div style={{ color: '#888', fontSize: 14, marginTop: 8 }}>applications today</div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 32, marginTop: 20 }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 600, color: PRIMARY }}>{weekCount}</div>
                  <div style={{ color: '#aaa', fontSize: 12 }}>this week</div>
                </div>
                <div style={{ width: 1, background: '#eee' }} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 600, color: PRIMARY }}>{monthCount}</div>
                  <div style={{ color: '#aaa', fontSize: 12 }}>this month</div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Log button */}
        <button
          onClick={logApplication}
          disabled={logging}
          style={{
            width: '100%',
            padding: '18px',
            fontSize: 32,
            fontWeight: 300,
            background: PRIMARY,
            color: '#fff',
            border: 'none',
            borderRadius: 16,
            cursor: logging ? 'not-allowed' : 'pointer',
            opacity: logging ? 0.7 : 1,
            marginBottom: 16,
            transition: 'opacity 0.15s, transform 0.1s',
            lineHeight: 1,
          }}
          onMouseDown={e => e.currentTarget.style.transform = 'scale(0.97)'}
          onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
          onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
        >
          +
        </button>

        {/* Bar chart */}
        <div style={{
          background: '#fff',
          borderRadius: 16,
          padding: '20px 16px 12px',
          boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
        }}>
          <div style={{ color: '#888', fontSize: 12, marginBottom: 12 }}>Last 30 days</div>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={chartData} barCategoryGap="20%">
              <XAxis
                dataKey="date"
                tickFormatter={shortLabel}
                interval={6}
                tick={{ fontSize: 10, fill: '#aaa' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10, fill: '#aaa' }}
                axisLine={false}
                tickLine={false}
                width={20}
                domain={[0, maxCount + 1]}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: BG }} />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {chartData.map((entry, i) => (
                  <Cell
                    key={i}
                    fill={entry.date === today ? PRIMARY : BAR_DIM}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Sign out */}
        <button
          onClick={() => supabase.auth.signOut()}
          style={{
            marginTop: 24,
            background: 'none',
            border: 'none',
            color: '#aaa',
            fontSize: 13,
            cursor: 'pointer',
            padding: 0,
          }}
        >
          Sign out
        </button>
      </div>
    </div>
  )
}
