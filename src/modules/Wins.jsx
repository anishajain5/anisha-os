import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabase.js'
import { todayEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'

// Returns the most recent Monday (YYYY-MM-DD) relative to a date string
function getMondayOf(dateStr) {
  const d = new Date(dateStr + 'T12:00:00')
  const day = d.getDay() // 0=Sun
  const diff = day === 0 ? 6 : day - 1
  d.setDate(d.getDate() - diff)
  return d.toLocaleDateString('en-CA')
}

// ── shared styles ─────────────────────────────────────────────────────────────

const cardStyle = {
  background: '#fff', borderRadius: 16, padding: '18px 20px',
  marginBottom: 12, boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
}

const inputStyle = {
  flex: 1, border: '1.5px solid #d4e4da', borderRadius: 10,
  padding: '10px 12px', fontSize: 14, fontFamily: 'inherit',
  outline: 'none', color: '#333', background: BG, minWidth: 0,
}

const addBtnStyle = {
  background: PRIMARY, color: '#fff', border: 'none', borderRadius: 10,
  padding: '10px 16px', fontSize: 14, fontWeight: 500, cursor: 'pointer',
  fontFamily: 'inherit', flexShrink: 0,
}

// ── AddRow ────────────────────────────────────────────────────────────────────

function AddRow({ placeholder, onAdd }) {
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)

  const handleAdd = async () => {
    if (!text.trim()) return
    setSaving(true)
    await onAdd(text.trim())
    setText('')
    setSaving(false)
  }

  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <input
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') handleAdd() }}
        placeholder={placeholder}
        style={inputStyle}
      />
      <button
        onClick={handleAdd}
        disabled={saving || !text.trim()}
        style={{ ...addBtnStyle, opacity: saving || !text.trim() ? 0.4 : 1 }}
      >
        Add
      </button>
    </div>
  )
}

// ── EntryList ─────────────────────────────────────────────────────────────────

function EntryList({ entries, icon, onDelete, readOnly = false }) {
  if (!entries.length) return null
  return (
    <div style={{ marginTop: 12 }}>
      {entries.map(e => (
        <div key={e.id} style={{
          display: 'flex', alignItems: 'flex-start', gap: 10,
          padding: '8px 0', borderBottom: '1px solid #f5f5f5',
        }}>
          <span style={{ fontSize: 15, flexShrink: 0, marginTop: 1 }}>{icon}</span>
          <span style={{ flex: 1, fontSize: 14, color: '#333', lineHeight: 1.45 }}>{e.content}</span>
          {!readOnly && (
            <button
              onClick={() => onDelete(e.id)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ccc', fontSize: 18, padding: '0 2px', lineHeight: 1, flexShrink: 0 }}
              aria-label="Delete"
            >×</button>
          )}
        </div>
      ))}
    </div>
  )
}

// ── DailyView ─────────────────────────────────────────────────────────────────

function DailyView({ session }) {
  const [entries, setEntries] = useState(undefined)
  const [error, setError] = useState(null)
  const today = todayEST()

  const fetchEntries = useCallback(async () => {
    const { data } = await supabase
      .from('reflections')
      .select('id, content, type, date')
      .eq('user_id', session.user.id)
      .eq('date', today)
      .order('created_at', { ascending: true })
    setEntries(data || [])
  }, [session.user.id, today])

  useEffect(() => { fetchEntries() }, [fetchEntries])

  const handleAdd = async (type, content) => {
    setError(null)
    const { data, error: err } = await supabase
      .from('reflections')
      .insert({ user_id: session.user.id, date: today, type, content })
      .select()
      .single()
    if (err || !data) {
      setError(`Failed to save: ${err?.message || err?.code || 'unknown error'}`)
      return
    }
    setEntries(prev => [...prev, data])
  }

  const handleDelete = async (id) => {
    await supabase.from('reflections').delete().eq('id', id)
    setEntries(prev => prev.filter(e => e.id !== id))
  }

  if (entries === undefined) {
    return <div style={{ color: '#aaa', fontSize: 14, padding: '12px 0' }}>Loading…</div>
  }

  const wins = entries.filter(e => e.type === 'win')
  const improves = entries.filter(e => e.type === 'improve')

  return (
    <>
      {error && (
        <div style={{ color: '#C0392B', fontSize: 13, marginBottom: 10, padding: '10px 14px', background: '#fdecea', borderRadius: 10 }}>
          {error}
        </div>
      )}
      {/* Wins */}
      <div style={cardStyle}>
        <div style={{ fontSize: 13, fontWeight: 600, color: PRIMARY, marginBottom: 12 }}>
          Today's Wins
        </div>
        <AddRow placeholder="Something you did well today…" onAdd={c => handleAdd('win', c)} />
        <EntryList entries={wins} icon="🏆" onDelete={handleDelete} />
        {wins.length === 0 && (
          <div style={{ fontSize: 13, color: '#ccc', marginTop: 10 }}>No wins logged yet — you've got this.</div>
        )}
      </div>

      {/* Improvements */}
      <div style={cardStyle}>
        <div style={{ fontSize: 13, fontWeight: 600, color: PRIMARY, marginBottom: 12 }}>
          Things to do better
        </div>
        <AddRow placeholder="Something to improve on…" onAdd={c => handleAdd('improve', c)} />
        <EntryList entries={improves} icon="💡" onDelete={handleDelete} />
        {improves.length === 0 && (
          <div style={{ fontSize: 13, color: '#ccc', marginTop: 10 }}>Nothing yet. Awareness is the first step.</div>
        )}
      </div>
    </>
  )
}

// ── WeeklyView ────────────────────────────────────────────────────────────────

function WeeklyView({ session }) {
  const [weekEntries, setWeekEntries] = useState(undefined)
  const [pastReflections, setPastReflections] = useState([])
  const [reflectionText, setReflectionText] = useState('')
  const [savedReflection, setSavedReflection] = useState(undefined)
  const [saving, setSaving] = useState(false)

  const today = todayEST()
  const weekStart = getMondayOf(today)

  const fetch = useCallback(async () => {
    const [entriesRes, reflectionsRes] = await Promise.all([
      supabase
        .from('reflections')
        .select('id, content, type, date')
        .eq('user_id', session.user.id)
        .gte('date', weekStart)
        .lte('date', today)
        .order('date', { ascending: true }),
      supabase
        .from('weekly_reflections')
        .select('id, week_start_date, reflection')
        .eq('user_id', session.user.id)
        .order('week_start_date', { ascending: false })
        .limit(5),
    ])
    setWeekEntries(entriesRes.data || [])
    const allReflections = reflectionsRes.data || []
    const thisWeek = allReflections.find(r => r.week_start_date === weekStart)
    setSavedReflection(thisWeek ?? null)
    if (thisWeek) setReflectionText(thisWeek.reflection)
    setPastReflections(allReflections.filter(r => r.week_start_date !== weekStart))
  }, [session.user.id, weekStart, today])

  useEffect(() => { fetch() }, [fetch])

  const handleSaveReflection = async () => {
    if (!reflectionText.trim()) return
    setSaving(true)
    const { data } = await supabase
      .from('weekly_reflections')
      .upsert(
        { user_id: session.user.id, week_start_date: weekStart, reflection: reflectionText.trim() },
        { onConflict: 'user_id,week_start_date' }
      )
      .select()
      .single()
    setSavedReflection(data)
    setSaving(false)
  }

  if (weekEntries === undefined) {
    return <div style={{ color: '#aaa', fontSize: 14, padding: '12px 0' }}>Loading…</div>
  }

  const wins = weekEntries.filter(e => e.type === 'win')
  const improves = weekEntries.filter(e => e.type === 'improve')

  const weekLabel = (() => {
    const start = new Date(weekStart + 'T12:00:00')
    return start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' – today'
  })()

  return (
    <>
      {/* Week wins */}
      <div style={cardStyle}>
        <div style={{ fontSize: 13, fontWeight: 600, color: PRIMARY, marginBottom: 4 }}>Wins this week</div>
        <div style={{ fontSize: 11, color: '#aaa', marginBottom: 10 }}>{weekLabel}</div>
        {wins.length > 0
          ? <EntryList entries={wins} icon="🏆" readOnly />
          : <div style={{ fontSize: 13, color: '#ccc' }}>No wins logged yet this week.</div>
        }
      </div>

      {/* Week improvements */}
      <div style={cardStyle}>
        <div style={{ fontSize: 13, fontWeight: 600, color: PRIMARY, marginBottom: 4 }}>To do better</div>
        <div style={{ fontSize: 11, color: '#aaa', marginBottom: 10 }}>{weekLabel}</div>
        {improves.length > 0
          ? <EntryList entries={improves} icon="💡" readOnly />
          : <div style={{ fontSize: 13, color: '#ccc' }}>Nothing logged yet.</div>
        }
      </div>

      {/* Weekly reflection input */}
      <div style={cardStyle}>
        <div style={{ fontSize: 13, fontWeight: 600, color: PRIMARY, marginBottom: 12 }}>
          How was this week overall?
        </div>
        <textarea
          value={reflectionText}
          onChange={e => setReflectionText(e.target.value)}
          placeholder="Reflect on the week — what happened, how you felt, what you want to carry forward…"
          rows={4}
          style={{
            width: '100%', border: '1.5px solid #d4e4da', borderRadius: 10,
            padding: '10px 12px', fontSize: 14, fontFamily: 'inherit',
            resize: 'none', outline: 'none', boxSizing: 'border-box',
            color: '#333', background: BG, marginBottom: 12,
          }}
        />
        <button
          onClick={handleSaveReflection}
          disabled={saving || !reflectionText.trim()}
          style={{
            ...addBtnStyle,
            width: '100%',
            opacity: saving || !reflectionText.trim() ? 0.4 : 1,
            padding: '12px',
          }}
        >
          {savedReflection ? 'Update reflection' : 'Save reflection'}
        </button>
        {savedReflection && (
          <div style={{ fontSize: 12, color: '#aaa', marginTop: 8, textAlign: 'center' }}>
            Saved ✓
          </div>
        )}
      </div>

      {/* Past reflections */}
      {pastReflections.length > 0 && (
        <div style={cardStyle}>
          <div style={{ fontSize: 13, fontWeight: 600, color: PRIMARY, marginBottom: 12 }}>Past weeks</div>
          {pastReflections.slice(0, 4).map((r, i) => {
            const label = new Date(r.week_start_date + 'T12:00:00')
              .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
            return (
              <div key={r.id} style={{
                paddingBottom: 12, marginBottom: 12,
                borderBottom: i < Math.min(pastReflections.length, 4) - 1 ? '1px solid #f0f0f0' : 'none',
              }}>
                <div style={{ fontSize: 11, color: '#aaa', marginBottom: 4 }}>Week of {label}</div>
                <div style={{ fontSize: 14, color: '#444', lineHeight: 1.5 }}>{r.reflection}</div>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function Wins({ session }) {
  const [view, setView] = useState('daily')

  return (
    <div style={{
      minHeight: '100vh', background: BG,
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      padding: '40px 16px', fontFamily: 'system-ui, sans-serif',
    }}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h2 style={{ color: PRIMARY, margin: 0, fontSize: 20, fontWeight: 600, letterSpacing: '-0.3px' }}>
            Wins + Reflections
          </h2>
          <div style={{ display: 'flex', gap: 4 }}>
            {['daily', 'weekly'].map(v => (
              <button
                key={v}
                onClick={() => setView(v)}
                style={{
                  background: view === v ? PRIMARY : 'transparent',
                  color: view === v ? '#fff' : PRIMARY,
                  border: `1.5px solid ${PRIMARY}`,
                  borderRadius: 20, padding: '5px 14px',
                  fontSize: 12, fontWeight: 500, cursor: 'pointer',
                  fontFamily: 'inherit', transition: 'background 0.12s, color 0.12s',
                  textTransform: 'capitalize',
                }}
              >{v}</button>
            ))}
          </div>
        </div>

        {view === 'daily'
          ? <DailyView session={session} />
          : <WeeklyView session={session} />
        }
      </div>
    </div>
  )
}
