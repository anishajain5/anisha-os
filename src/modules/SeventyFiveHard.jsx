import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabase.js'
import { todayEST, lastNDaysEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'
const TOTAL_DAYS = 75

// ── task config ───────────────────────────────────────────────────────────────

const TASKS = [
  { key: 'workout1',       emoji: '💪', label: 'Workout 1',            hasOutdoor: true  },
  { key: 'workout2',       emoji: '🌿', label: 'Workout 2',            hasOutdoor: true  },
  { key: 'diet',           emoji: '🥗', label: 'Follow diet / no cheat meals', hasOutdoor: false },
  { key: 'no_alcohol',     emoji: '🚫', label: 'No alcohol',           hasOutdoor: false },
  { key: 'water',          emoji: '💧', label: 'Drink 1 gallon of water', hasOutdoor: false },
  { key: 'reading',        emoji: '📖', label: 'Read 10 pages nonfiction', hasOutdoor: false },
  { key: 'progress_photo', emoji: '📸', label: 'Take progress photo',  hasOutdoor: false },
]

function isDayComplete(entry) {
  if (!entry) return false
  const allChecked = TASKS.every(t => entry[t.key])
  const outdoorMet = entry.workout1_outdoor || entry.workout2_outdoor
  return allChecked && outdoorMet
}

// ── helpers ───────────────────────────────────────────────────────────────────

function daysBetween(a, b) {
  return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000)
}

function calcStreak(startDate, entriesByDate, today) {
  if (!startDate) return 0
  const dayNum = daysBetween(startDate, today) + 1
  if (dayNum < 1) return 0
  // Walk backwards from yesterday — today is in progress so doesn't break streak
  let streak = 0
  for (let i = 0; i < dayNum - 1; i++) {
    const d = new Date(startDate + 'T12:00:00')
    d.setDate(d.getDate() + i)
    const ds = d.toLocaleDateString('en-CA')
    if (isDayComplete(entriesByDate[ds])) {
      streak++
    } else {
      streak = 0 // any missed day resets
    }
  }
  // Count today if complete
  if (isDayComplete(entriesByDate[today])) streak++
  return streak
}

function calcDayNumber(startDate, today) {
  if (!startDate) return 0
  return Math.max(1, daysBetween(startDate, today) + 1)
}

function formatDate(dateStr) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// ── CircularProgress ──────────────────────────────────────────────────────────

function CircularProgress({ value, max, label }) {
  const r = 40
  const circ = 2 * Math.PI * r
  const pct = Math.min(1, value / max)
  const dash = pct * circ

  return (
    <div style={{ position: 'relative', width: 100, height: 100, flexShrink: 0 }}>
      <svg width="100" height="100" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="#E8F0EC" strokeWidth="8" />
        <circle
          cx="50" cy="50" r={r} fill="none"
          stroke={PRIMARY} strokeWidth="8"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 0.4s ease' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        gap: 0,
      }}>
        <span style={{ fontSize: 22, fontWeight: 700, color: PRIMARY, lineHeight: 1 }}>{value}</span>
        <span style={{ fontSize: 10, color: '#aaa', lineHeight: 1.4 }}>{label}</span>
      </div>
    </div>
  )
}

// ── DayDetailDrawer ───────────────────────────────────────────────────────────

function DayDetailDrawer({ date, entry, dayNum, onClose }) {
  const complete = isDayComplete(entry)
  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 100, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
      onClick={onClose}
    >
      <div
        style={{ background: '#fff', borderRadius: '20px 20px 0 0', padding: '24px 20px 32px', width: '100%', maxWidth: 480, maxHeight: '80vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#333' }}>
              {dayNum ? `Day ${dayNum}` : formatDate(date)}
            </div>
            <div style={{ fontSize: 12, color: '#aaa' }}>{formatDate(date)}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, color: '#bbb', cursor: 'pointer', padding: 0 }}>×</button>
        </div>

        {!entry
          ? <div style={{ color: '#ccc', fontSize: 14, textAlign: 'center', padding: '16px 0' }}>No entry for this day.</div>
          : TASKS.map(t => {
              const checked = entry[t.key]
              const outdoor = t.hasOutdoor ? entry[`${t.key}_outdoor`] : null
              return (
                <div key={t.key} style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0',
                  borderBottom: '1px solid #f5f5f5',
                }}>
                  <span style={{ fontSize: 13, flexShrink: 0 }}>{t.emoji}</span>
                  <span style={{ flex: 1, fontSize: 14, color: checked ? '#333' : '#ccc', textDecoration: checked ? 'none' : 'line-through' }}>
                    {t.label}
                  </span>
                  {outdoor && <span style={{ fontSize: 11, color: PRIMARY, fontWeight: 500 }}>outdoors</span>}
                  <span style={{ fontSize: 16, color: checked ? PRIMARY : '#ddd' }}>{checked ? '✓' : '○'}</span>
                </div>
              )
            })
        }
        {entry && (
          <div style={{ marginTop: 14, textAlign: 'center', fontSize: 13, color: complete ? PRIMARY : '#aaa', fontWeight: 500 }}>
            {complete ? 'Day complete ✓' : 'Incomplete'}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function SeventyFiveHard({ session }) {
  const [settings, setSettings] = useState(undefined)   // {start_date} or null
  const [entries, setEntries] = useState(undefined)     // array
  const [todayEntry, setTodayEntry] = useState(undefined)
  const [creating, setCreating] = useState(false)
  const [drawerDay, setDrawerDay] = useState(null)      // {date, entry, dayNum}
  const [startError, setStartError] = useState(null)
  const [starting, setStarting] = useState(false)

  const today = todayEST()

  const fetch = useCallback(async () => {
    const [settingsRes, entriesRes] = await Promise.all([
      supabase.from('seventyfive_settings').select('start_date').eq('user_id', session.user.id).maybeSingle(),
      supabase.from('seventyfive_log').select('*').eq('user_id', session.user.id),
    ])
    const s = settingsRes.data ?? null
    const e = entriesRes.data || []
    setSettings(s)
    setEntries(e)
    setTodayEntry(e.find(r => r.date === today) ?? null)
  }, [session.user.id, today])

  useEffect(() => { fetch() }, [fetch])

  const handleStart = async () => {
    setStartError(null)
    setStarting(true)
    try {
      // 1. Save start date to seventyfive_settings
      const { data: settingsData, error: settingsError } = await supabase
        .from('seventyfive_settings')
        .upsert({ user_id: session.user.id, start_date: today }, { onConflict: 'user_id' })
        .select().single()

      if (settingsError || !settingsData) {
        const msg = settingsError?.message || settingsError?.code || 'unknown error'
        console.error('[75Hard] settings upsert failed:', settingsError)
        setStartError(`Could not save start date: ${msg}`)
        setStarting(false)
        return
      }

      // 2. Insert Day 1 log entry
      const { data: logData, error: logError } = await supabase
        .from('seventyfive_log')
        .insert({
          user_id: session.user.id, date: today,
          workout1: false, workout1_outdoor: false,
          workout2: false, workout2_outdoor: false,
          diet: false, no_alcohol: false, water: false,
          reading: false, progress_photo: false,
        })
        .select().single()

      if (logError || !logData) {
        console.error('[75Hard] log insert failed:', logError)
        // Non-fatal — checklist will be created on first toggle
      }

      // 3. Mirror into user_settings (non-fatal if column missing)
      try {
        const { error: usError } = await supabase
          .from('user_settings')
          .upsert(
            { user_id: session.user.id, seventy_five_hard_start_date: today },
            { onConflict: 'user_id' }
          )
        if (usError) console.error('[75Hard] user_settings upsert failed:', usError)
      } catch (e) {
        console.error('[75Hard] user_settings exception:', e)
      }

      // 4. Update state immediately
      setSettings(settingsData)
      if (logData) {
        setTodayEntry(logData)
        setEntries(prev => [...(prev || []), logData])
      }
    } catch (e) {
      console.error('[75Hard] unexpected error:', e)
      setStartError(`Unexpected error: ${e?.message || String(e)}`)
    }
    setStarting(false)
  }

  const ensureEntry = async () => {
    if (todayEntry) return todayEntry
    if (creating) return null
    setCreating(true)
    const { data } = await supabase
      .from('seventyfive_log')
      .insert({
        user_id: session.user.id, date: today,
        workout1: false, workout1_outdoor: false,
        workout2: false, workout2_outdoor: false,
        diet: false, no_alcohol: false, water: false,
        reading: false, progress_photo: false,
      })
      .select().single()
    setCreating(false)
    setTodayEntry(data)
    setEntries(prev => [...(prev || []), data])
    return data
  }

  const handleToggle = async (key) => {
    let current = todayEntry
    if (!current) {
      current = await ensureEntry()
      if (!current) return
    }
    const newVal = !current[key]
    const { data } = await supabase
      .from('seventyfive_log')
      .update({ [key]: newVal })
      .eq('id', current.id)
      .select().single()
    setTodayEntry(data)
    setEntries(prev => prev.map(r => r.id === data.id ? data : r))
  }

  const loading = settings === undefined || entries === undefined

  if (loading) {
    return (
      <div style={pageStyle}>
        <div style={{ color: '#aaa', fontSize: 14 }}>Loading…</div>
      </div>
    )
  }

  const startDate = settings?.start_date ?? null
  const entriesByDate = Object.fromEntries((entries || []).map(e => [e.date, e]))
  const streak = calcStreak(startDate, entriesByDate, today)
  const dayNumber = calcDayNumber(startDate, today)
  const allDone = isDayComplete(todayEntry)

  // Did user miss yesterday?
  const yesterday = (() => {
    const d = new Date(today + 'T12:00:00')
    d.setDate(d.getDate() - 1)
    return d.toLocaleDateString('en-CA')
  })()
  const missedYesterday = startDate && startDate <= yesterday && !isDayComplete(entriesByDate[yesterday])

  // History grid — 75 days from start or last 75 days
  const gridDays = (() => {
    if (!startDate) return lastNDaysEST(TOTAL_DAYS)
    const days = []
    for (let i = 0; i < TOTAL_DAYS; i++) {
      const d = new Date(startDate + 'T12:00:00')
      d.setDate(d.getDate() + i)
      days.push(d.toLocaleDateString('en-CA'))
    }
    return days
  })()

  const card = {
    background: '#fff', borderRadius: 16, padding: '18px 20px',
    marginBottom: 12, boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
  }

  return (
    <div style={pageStyle}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <h2 style={{ color: PRIMARY, margin: '0 0 24px', fontSize: 20, fontWeight: 600, letterSpacing: '-0.3px' }}>
          75 Hard
        </h2>

        {/* ── 1. Progress Header ── */}
        {!startDate
          ? (
            <div style={{ ...card, textAlign: 'center', padding: '32px 24px' }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>💪</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: '#333', marginBottom: 8 }}>Ready to start?</div>
              <div style={{ fontSize: 14, color: '#888', marginBottom: 24, lineHeight: 1.5 }}>
                75 days. 6 tasks. No excuses.<br />Complete every task every day.
              </div>
              <button
                onClick={handleStart}
                disabled={starting}
                style={{
                  background: PRIMARY, color: '#fff', border: 'none', borderRadius: 12,
                  padding: '14px 32px', fontSize: 15, fontWeight: 600,
                  cursor: starting ? 'not-allowed' : 'pointer',
                  fontFamily: 'inherit', opacity: starting ? 0.6 : 1,
                }}
              >
                {starting ? 'Starting…' : 'Start 75 Hard'}
              </button>
              {startError && (
                <div style={{ marginTop: 14, fontSize: 13, color: '#C0392B', background: '#fdecea', borderRadius: 10, padding: '10px 14px', textAlign: 'left' }}>
                  {startError}
                </div>
              )}
            </div>
          ) : (
            <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 20 }}>
              <CircularProgress value={Math.min(streak, TOTAL_DAYS)} max={TOTAL_DAYS} label={`of ${TOTAL_DAYS}`} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 28, fontWeight: 700, color: PRIMARY, lineHeight: 1 }}>
                  Day {Math.min(dayNumber, TOTAL_DAYS)}
                </div>
                <div style={{ fontSize: 13, color: '#888', marginTop: 4 }}>
                  {streak > 0 ? `${streak}-day streak` : 'Start your streak today'}
                </div>
                {missedYesterday && (
                  <div style={{ fontSize: 12, color: '#B08030', marginTop: 8, lineHeight: 1.4 }}>
                    Yesterday was incomplete. Keep going — today is a fresh start.
                  </div>
                )}
                {allDone && (
                  <div style={{ fontSize: 12, color: PRIMARY, fontWeight: 600, marginTop: 8 }}>
                    Day {dayNumber} complete! Keep going! 🎉
                  </div>
                )}
                <button
                  onClick={handleStart}
                  style={{ background: 'none', border: 'none', color: '#ccc', fontSize: 11, cursor: 'pointer', padding: 0, marginTop: 10, fontFamily: 'inherit' }}
                >
                  Restart from today
                </button>
              </div>
            </div>
          )
        }

        {/* ── 2. Today's Checklist ── */}
        {startDate && (
          <div style={card}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#888', marginBottom: 14, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Today
            </div>
            {TASKS.map((task, i) => {
              const checked = todayEntry?.[task.key] ?? false
              const outdoorKey = `${task.key}_outdoor`
              const outdoorChecked = todayEntry?.[outdoorKey] ?? false

              return (
                <div key={task.key} style={{
                  borderBottom: i < TASKS.length - 1 ? '1px solid #f5f5f5' : 'none',
                  paddingBottom: 12, marginBottom: 12,
                }}>
                  <button
                    onClick={() => handleToggle(task.key)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 14,
                      width: '100%', background: 'none', border: 'none',
                      padding: 0, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
                    }}
                  >
                    <span style={{
                      width: 26, height: 26, borderRadius: 8, flexShrink: 0,
                      border: `2px solid ${checked ? PRIMARY : '#c8d8d1'}`,
                      background: checked ? PRIMARY : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'background 0.15s, border-color 0.15s',
                    }}>
                      {checked && (
                        <svg width="12" height="9" viewBox="0 0 12 9" fill="none">
                          <path d="M1.5 4.5L4.5 7.5L10.5 1.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <span style={{ fontSize: 18, lineHeight: 1 }}>{task.emoji}</span>
                    <span style={{
                      fontSize: 15, color: checked ? '#aaa' : '#333',
                      textDecoration: checked ? 'line-through' : 'none',
                    }}>
                      {task.label}
                    </span>
                  </button>

                  {task.hasOutdoor && checked && (
                    <button
                      onClick={() => handleToggle(outdoorKey)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        background: 'none', border: 'none', padding: '6px 0 0 40px',
                        cursor: 'pointer', fontFamily: 'inherit',
                      }}
                    >
                      <span style={{
                        width: 16, height: 16, borderRadius: 4, flexShrink: 0,
                        border: `2px solid ${outdoorChecked ? PRIMARY : '#c8d8d1'}`,
                        background: outdoorChecked ? PRIMARY : 'transparent',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'background 0.15s',
                      }}>
                        {outdoorChecked && (
                          <svg width="9" height="7" viewBox="0 0 9 7" fill="none">
                            <path d="M1 3.5L3.5 6L8 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                      <span style={{ fontSize: 12, color: outdoorChecked ? PRIMARY : '#aaa' }}>Was it outdoors?</span>
                    </button>
                  )}
                </div>
              )
            })}

            {/* Outdoor requirement notice */}
            {todayEntry && TASKS.filter(t => t.hasOutdoor).every(t => todayEntry[t.key]) &&
              !todayEntry.workout1_outdoor && !todayEntry.workout2_outdoor && (
              <div style={{ fontSize: 12, color: '#B08030', padding: '6px 0 2px', lineHeight: 1.4 }}>
                At least one workout must be outdoors to complete the day.
              </div>
            )}
          </div>
        )}

        {/* ── 3. History Grid ── */}
        {startDate && (
          <div style={card}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#888', marginBottom: 14, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              75 Days
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {gridDays.map((d, i) => {
                const entry = entriesByDate[d]
                const complete = isDayComplete(entry)
                const hasEntry = !!entry
                const isToday = d === today
                const isFuture = d > today
                const dayNum = i + 1

                return (
                  <button
                    key={d}
                    onClick={() => !isFuture && setDrawerDay({ date: d, entry: entry ?? null, dayNum })}
                    title={`Day ${dayNum} — ${d}`}
                    style={{
                      width: 28, height: 28, borderRadius: '50%',
                      border: isToday ? `2px solid ${PRIMARY}` : `2px solid ${complete ? PRIMARY : isFuture ? '#e8e8e8' : hasEntry ? '#c8d8d1' : '#e8e8e8'}`,
                      background: complete ? PRIMARY : 'transparent',
                      cursor: isFuture ? 'default' : 'pointer',
                      padding: 0, flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'background 0.15s',
                    }}
                  >
                    {!complete && !isFuture && hasEntry && (
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#c8d8d1' }} />
                    )}
                    {complete && (
                      <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                        <path d="M1 3.5L3.5 6.5L9 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>
                )
              })}
            </div>
            <div style={{ display: 'flex', gap: 16, marginTop: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#888' }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: PRIMARY }} />
                Complete
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#888' }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', border: '2px solid #c8d8d1' }} />
                Incomplete
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#888' }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', border: '2px solid #e8e8e8' }} />
                Not started
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Day detail drawer */}
      {drawerDay && (
        <DayDetailDrawer
          date={drawerDay.date}
          entry={drawerDay.entry}
          dayNum={drawerDay.dayNum}
          onClose={() => setDrawerDay(null)}
        />
      )}
    </div>
  )
}

const pageStyle = {
  minHeight: '100vh', background: BG,
  display: 'flex', flexDirection: 'column', alignItems: 'center',
  padding: '40px 16px', fontFamily: 'system-ui, sans-serif',
}
