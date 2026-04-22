import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabase.js'
import { todayEST, lastNDaysEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'

function calcStreak(rows) {
  if (!rows.length) return 0
  const dates = [...new Set(rows.map(r => r.date))].sort().reverse()
  let streak = 0
  let cursor = todayEST()
  for (const dateStr of dates) {
    if (dateStr === cursor) {
      streak++
      const d = new Date(cursor + 'T12:00:00')
      d.setDate(d.getDate() - 1)
      cursor = d.toLocaleDateString('en-CA')
    } else if (dateStr < cursor) {
      break
    }
  }
  return streak
}

function SessionRow({ session: s, onToggle }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'flex-start',
      gap: 12,
      padding: '14px 0',
      borderBottom: '1px solid #f0f0f0',
    }}>
      <button
        onClick={() => onToggle(s)}
        style={{
          flexShrink: 0,
          marginTop: 2,
          width: 22,
          height: 22,
          borderRadius: '50%',
          border: `2px solid ${s.completed ? PRIMARY : '#c8d8d1'}`,
          background: s.completed ? PRIMARY : 'transparent',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          transition: 'background 0.15s, border-color 0.15s',
        }}
        aria-label={s.completed ? 'Mark incomplete' : 'Mark complete'}
      >
        {s.completed && (
          <svg width="11" height="9" viewBox="0 0 11 9" fill="none">
            <path d="M1 4L4 7.5L10 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <span style={{
        fontSize: 15,
        color: s.completed ? '#aaa' : '#333',
        textDecoration: s.completed ? 'line-through' : 'none',
        lineHeight: 1.4,
        flex: 1,
      }}>
        {s.intention}
      </span>
    </div>
  )
}

function AddForm({ onSave }) {
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!text.trim()) return
    setSaving(true)
    await onSave(text.trim())
    setText('')
    setSaving(false)
  }

  return (
    <div style={{ paddingTop: 14 }}>
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSave() } }}
        placeholder="What do you want to focus on?"
        rows={2}
        autoFocus
        style={{
          width: '100%',
          border: '1.5px solid #d4e4da',
          borderRadius: 10,
          padding: '10px 12px',
          fontSize: 14,
          fontFamily: 'inherit',
          resize: 'none',
          outline: 'none',
          boxSizing: 'border-box',
          color: '#333',
          background: BG,
          marginBottom: 10,
        }}
      />
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onClick={handleSave}
          disabled={saving || !text.trim()}
          style={{
            background: PRIMARY,
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '10px 20px',
            fontSize: 14,
            fontWeight: 500,
            cursor: saving || !text.trim() ? 'not-allowed' : 'pointer',
            opacity: saving || !text.trim() ? 0.5 : 1,
            fontFamily: 'inherit',
          }}
        >
          Save
        </button>
        <button
          onClick={() => onSave(null)}
          style={{
            background: 'none',
            color: '#aaa',
            border: '1px solid #e0e0e0',
            borderRadius: 10,
            padding: '10px 16px',
            fontSize: 14,
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

function formatHistoryDate(dateStr) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/New_York',
  })
}

export default function DeepWork({ session }) {
  const [todaySessions, setTodaySessions] = useState(undefined)
  const [allRows, setAllRows] = useState([])
  const [historyRows, setHistoryRows] = useState([])
  const [showAddForm, setShowAddForm] = useState(false)

  const today = todayEST()

  const fetchData = useCallback(async () => {
    const since14 = lastNDaysEST(14)[0]

    // Two queries: all-time for streak, last 14 days for history display
    const [allRes, historyRes] = await Promise.all([
      supabase
        .from('deep_work')
        .select('id, date, intention, completed')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('deep_work')
        .select('id, date, intention, completed')
        .eq('user_id', session.user.id)
        .gte('date', since14)
        .order('date', { ascending: false })
        .order('created_at', { ascending: true }),
    ])

    const rows = allRes.data || []
    setAllRows(rows)
    setTodaySessions(rows.filter(r => r.date === today))
    setHistoryRows(historyRes.data || [])
  }, [session.user.id, today])

  useEffect(() => { fetchData() }, [fetchData])

  // Show add form automatically if no sessions yet today
  useEffect(() => {
    if (Array.isArray(todaySessions) && todaySessions.length === 0) {
      setShowAddForm(true)
    }
  }, [todaySessions])

  const handleAdd = async (text) => {
    if (!text) { setShowAddForm(false); return }
    const { data } = await supabase
      .from('deep_work')
      .insert({ user_id: session.user.id, date: today, intention: text })
      .select()
      .single()
    setTodaySessions(prev => [...prev, data])
    setAllRows(prev => [...prev, data])
    setHistoryRows(prev => {
      const exists = prev.some(r => r.id === data.id)
      return exists ? prev : [...prev, data]
    })
    setShowAddForm(false)
  }

  const handleToggle = async (s) => {
    const { data } = await supabase
      .from('deep_work')
      .update({ completed: !s.completed })
      .eq('id', s.id)
      .select()
      .single()
    setTodaySessions(prev => prev.map(r => r.id === data.id ? data : r))
    setAllRows(prev => prev.map(r => r.id === data.id ? data : r))
    setHistoryRows(prev => prev.map(r => r.id === data.id ? data : r))
  }

  // Group history by date, excluding today (shown separately above)
  const historyByDate = historyRows
    .filter(r => r.date !== today)
    .reduce((acc, r) => {
      if (!acc[r.date]) acc[r.date] = []
      acc[r.date].push(r)
      return acc
    }, {})
  const historyDates = Object.keys(historyByDate).sort().reverse()

  const streak = calcStreak(allRows)
  const loading = todaySessions === undefined

  const card = {
    background: '#fff',
    borderRadius: 16,
    padding: '20px 20px',
    marginBottom: 12,
    boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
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
        <h2 style={{ color: PRIMARY, margin: '0 0 24px', fontSize: 20, fontWeight: 600, letterSpacing: '-0.3px' }}>
          Deep Work
        </h2>

        {/* Sessions card */}
        <div style={card}>
          <div style={{ color: '#888', fontSize: 12, marginBottom: 4 }}>Today</div>

          {loading && <div style={{ color: '#aaa', fontSize: 14, padding: '14px 0' }}>Loading…</div>}

          {!loading && todaySessions.length === 0 && !showAddForm && (
            <div style={{ color: '#bbb', fontSize: 14, padding: '14px 0' }}>No sessions yet.</div>
          )}

          {!loading && todaySessions.map((s, i) => (
            <SessionRow
              key={s.id}
              session={s}
              onToggle={handleToggle}
              style={i === todaySessions.length - 1 && !showAddForm ? { borderBottom: 'none' } : {}}
            />
          ))}

          {showAddForm
            ? <AddForm onSave={handleAdd} />
            : !loading && (
              <button
                onClick={() => setShowAddForm(true)}
                style={{
                  marginTop: todaySessions.length > 0 ? 14 : 4,
                  background: 'none',
                  border: `1.5px dashed #c8d8d1`,
                  borderRadius: 10,
                  width: '100%',
                  padding: '10px',
                  color: PRIMARY,
                  fontSize: 14,
                  fontWeight: 500,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                + Add session
              </button>
            )
          }
        </div>

        {/* Streak */}
        {!loading && (
          <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ fontSize: 36, fontWeight: 700, color: PRIMARY, lineHeight: 1, minWidth: 48 }}>
              {streak}
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500, color: '#555' }}>day streak</div>
              <div style={{ fontSize: 12, color: '#aaa', marginTop: 2 }}>
                {streak === 0 ? 'Log a session to start one' : streak === 1 ? 'Keep it going tomorrow' : 'Consistency compounds'}
              </div>
            </div>
          </div>
        )}

        {/* History */}
        {!loading && historyDates.length > 0 && (
          <div style={card}>
            <div style={{ color: '#888', fontSize: 12, marginBottom: 12, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Last 14 days
            </div>
            {historyDates.map((date, di) => (
              <div
                key={date}
                style={{
                  paddingBottom: 12,
                  marginBottom: di < historyDates.length - 1 ? 12 : 0,
                  borderBottom: di < historyDates.length - 1 ? '1px solid #f0f0f0' : 'none',
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: '#888', marginBottom: 6 }}>
                  {formatHistoryDate(date)}
                </div>
                {historyByDate[date].map(s => (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 4 }}>
                    <span style={{
                      flexShrink: 0,
                      marginTop: 2,
                      fontSize: 13,
                      color: s.completed ? PRIMARY : '#ddd',
                      lineHeight: 1,
                    }}>
                      {s.completed ? '✓' : '✕'}
                    </span>
                    <span style={{
                      fontSize: 14,
                      color: s.completed ? '#444' : '#bbb',
                      lineHeight: 1.4,
                      textDecoration: s.completed ? 'none' : 'line-through',
                    }}>
                      {s.intention}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
