import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabase.js'
import { todayEST, lastNDaysEST, weekdayLabelEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'

const ITEMS = [
  { key: 'walk',       emoji: '🚶', label: 'Morning walk/run' },
  { key: 'coffee',     emoji: '☕', label: 'Coffee' },
  { key: 'breakfast',  emoji: '🍳', label: 'Breakfast' },
  { key: 'work_start', emoji: '💻', label: 'Start work on time' },
]

function formatTime(isoString) {
  if (!isoString) return ''
  // Supabase returns timestamptz without a timezone indicator; treat bare strings as UTC
  const utc = /Z$|[+-]\d{2}:?\d{2}$/.test(isoString) ? isoString : isoString + 'Z'
  return new Date(utc).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  })
}

export default function MorningStart({ session }) {
  const [entry, setEntry] = useState(undefined)
  const [history, setHistory] = useState([])
  const [creating, setCreating] = useState(false)

  const today = todayEST()

  const fetchData = useCallback(async () => {
    const sevenDaysAgo = lastNDaysEST(7)[0]
    const { data } = await supabase
      .from('morning_checklist')
      .select('id, date, walk, coffee, breakfast, work_start, completed_at')
      .eq('user_id', session.user.id)
      .gte('date', sevenDaysAgo)
      .order('date', { ascending: false })

    const rows = data || []
    setHistory(rows)
    setEntry(rows.find(r => r.date === today) ?? null)
  }, [session.user.id, today])

  useEffect(() => { fetchData() }, [fetchData])

  const ensureEntry = async () => {
    if (entry || creating) return entry
    setCreating(true)
    const { data } = await supabase
      .from('morning_checklist')
      .insert({ user_id: session.user.id, date: today })
      .select()
      .single()
    setCreating(false)
    return data
  }

  const handleToggle = async (key) => {
    let current = entry
    if (!current) {
      current = await ensureEntry()
      if (!current) return
    }

    const newVal = !current[key]
    const updates = { [key]: newVal }

    const updated = { ...current, ...updates }
    const allDone = ITEMS.every(item => updated[item.key])
    if (allDone && !current.completed_at) {
      updates.completed_at = new Date().toISOString()
    } else if (!allDone && current.completed_at) {
      updates.completed_at = null
    }

    const { data } = await supabase
      .from('morning_checklist')
      .update(updates)
      .eq('id', current.id)
      .select()
      .single()

    setEntry(data)
    setHistory(prev => {
      const exists = prev.some(r => r.id === data.id)
      return exists ? prev.map(r => r.id === data.id ? data : r) : [data, ...prev]
    })
  }

  const allDone = entry && ITEMS.every(item => entry[item.key])
  const days = lastNDaysEST(7)

  const completedByDate = {}
  history.forEach(r => {
    completedByDate[r.date] = ITEMS.every(item => r[item.key])
  })

  const loading = entry === undefined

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
        <h2 style={{ color: PRIMARY, margin: '0 0 24px', fontSize: 20, fontWeight: 600, letterSpacing: '-0.3px' }}>
          Morning Start
        </h2>

        {/* Checklist card */}
        <div style={{
          background: '#fff',
          borderRadius: 16,
          padding: '8px 20px',
          marginBottom: 12,
          boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
        }}>
          {loading
            ? <div style={{ color: '#aaa', fontSize: 14, padding: '16px 0' }}>Loading…</div>
            : ITEMS.map((item, i) => {
                const checked = entry?.[item.key] ?? false
                return (
                  <button
                    key={item.key}
                    onClick={() => handleToggle(item.key)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      borderBottom: i < ITEMS.length - 1 ? '1px solid #f0f0f0' : 'none',
                      padding: '18px 0',
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontFamily: 'inherit',
                    }}
                  >
                    {/* Checkbox */}
                    <span style={{
                      width: 26,
                      height: 26,
                      borderRadius: 8,
                      border: `2px solid ${checked ? PRIMARY : '#c8d8d1'}`,
                      background: checked ? PRIMARY : 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      transition: 'background 0.15s, border-color 0.15s',
                    }}>
                      {checked && (
                        <svg width="13" height="10" viewBox="0 0 13 10" fill="none">
                          <path d="M1.5 5L5 8.5L11.5 1.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    {/* Emoji */}
                    <span style={{ fontSize: 22, lineHeight: 1 }}>{item.emoji}</span>
                    {/* Label */}
                    <span style={{
                      fontSize: 16,
                      color: checked ? '#aaa' : '#333',
                      textDecoration: checked ? 'line-through' : 'none',
                      fontWeight: 400,
                      transition: 'color 0.15s',
                    }}>
                      {item.label}
                    </span>
                  </button>
                )
              })
          }
        </div>

        {/* Completion message */}
        {allDone && (
          <div style={{
            background: PRIMARY,
            borderRadius: 14,
            padding: '16px 20px',
            marginBottom: 12,
            color: '#fff',
            fontSize: 15,
            fontWeight: 500,
            textAlign: 'center',
            lineHeight: 1.4,
          }}>
            Morning done! You started at {formatTime(entry.completed_at)} ✓
          </div>
        )}

        {/* 7-day history */}
        {!loading && (
          <div style={{
            background: '#fff',
            borderRadius: 16,
            padding: '16px 20px',
            boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
          }}>
            <div style={{ color: '#888', fontSize: 12, marginBottom: 12 }}>Last 7 days</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {days.map(d => {
                const hasEntry = d in completedByDate
                const done = completedByDate[d] === true
                const isToday = d === today
                return (
                  <div key={d} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                    <div style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: done ? PRIMARY : 'transparent',
                      border: `2px solid ${done ? PRIMARY : hasEntry ? '#c8d8d1' : '#e8e8e8'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxSizing: 'border-box',
                    }}>
                      {done && (
                        <svg width="11" height="9" viewBox="0 0 11 9" fill="none">
                          <path d="M1 4L4 7.5L10 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </div>
                    <span style={{
                      fontSize: 10,
                      color: isToday ? PRIMARY : '#bbb',
                      fontWeight: isToday ? 600 : 400,
                    }}>
                      {weekdayLabelEST(d).slice(0, 1)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
