import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../supabase.js'
import { todayEST, lastNDaysEST, weekdayLabelEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'
const PROTEIN_GOAL = 100

const MEALS = [
  { key: 'breakfast', emoji: '🍳', label: 'Breakfast' },
  { key: 'lunch',     emoji: '🥗', label: 'Lunch' },
  { key: 'dinner',    emoji: '🍽️', label: 'Dinner' },
  { key: 'snacks',    emoji: '🍎', label: 'Snacks' },
]

// ── Meals ─────────────────────────────────────────────────────────────────────

function MealsSection({ session }) {
  const [entry, setEntry] = useState(undefined)
  const [history, setHistory] = useState([])
  const [creating, setCreating] = useState(false)
  const today = todayEST()

  const fetchData = useCallback(async () => {
    const since = lastNDaysEST(7)[0]
    const { data } = await supabase
      .from('meal_log')
      .select('id, date, breakfast, lunch, dinner, snacks, breakfast_healthy, lunch_healthy, dinner_healthy, snacks_healthy')
      .eq('user_id', session.user.id)
      .gte('date', since)
      .order('date', { ascending: false })
    const rows = data || []
    setHistory(rows)
    setEntry(rows.find(r => r.date === today) ?? null)
  }, [session.user.id, today])

  useEffect(() => { fetchData() }, [fetchData])

  const ensureEntry = async () => {
    if (entry) return entry
    if (creating) return null
    setCreating(true)
    const { data } = await supabase
      .from('meal_log')
      .insert({ user_id: session.user.id, date: today })
      .select()
      .single()
    setCreating(false)
    return data
  }

  const handleUpdate = async (updates) => {
    let current = entry
    if (!current) {
      current = await ensureEntry()
      if (!current) return
    }
    const { data } = await supabase
      .from('meal_log')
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

  const handleToggleMeal = (key) => {
    const newVal = !(entry?.[key] ?? false)
    // When unchecking a meal, also reset its healthy flag to default true
    handleUpdate(newVal ? { [key]: true } : { [key]: false, [`${key}_healthy`]: true })
  }

  const days = lastNDaysEST(7)
  const historyByDate = {}
  history.forEach(r => { historyByDate[r.date] = r })

  // 80:20 score across this week
  const { totalMeals, healthyMeals } = days.reduce((acc, d) => {
    const row = historyByDate[d]
    if (!row) return acc
    MEALS.forEach(m => {
      if (row[m.key]) {
        acc.totalMeals++
        if (row[`${m.key}_healthy`] !== false) acc.healthyMeals++
      }
    })
    return acc
  }, { totalMeals: 0, healthyMeals: 0 })

  const healthyPct = totalMeals > 0 ? Math.round((healthyMeals / totalMeals) * 100) : null
  const barColor = healthyPct === null ? '#c8d8d1'
    : healthyPct >= 80 ? PRIMARY
    : healthyPct >= 60 ? '#E8A820'
    : '#C0392B'

  const loading = entry === undefined

  return (
    <section>
      <h3 style={{ color: PRIMARY, fontSize: 15, fontWeight: 600, margin: '0 0 12px' }}>Meals</h3>

      <div style={card}>
        {loading
          ? <div style={{ color: '#aaa', fontSize: 14, padding: '12px 0' }}>Loading…</div>
          : MEALS.map((meal, i) => {
              const checked = entry?.[meal.key] ?? false
              const healthy = entry?.[`${meal.key}_healthy`] ?? true
              const isLast = i === MEALS.length - 1
              return (
                <div
                  key={meal.key}
                  style={{ borderBottom: !isLast || checked ? '1px solid #f0f0f0' : 'none' }}
                >
                  <button
                    onClick={() => handleToggleMeal(meal.key)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 14,
                      width: '100%', background: 'none', border: 'none',
                      padding: '14px 0', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
                    }}
                  >
                    <span style={{
                      width: 24, height: 24, borderRadius: 7, flexShrink: 0,
                      border: `2px solid ${checked ? PRIMARY : '#c8d8d1'}`,
                      background: checked ? PRIMARY : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'background 0.15s, border-color 0.15s',
                    }}>
                      {checked && <svg width="12" height="9" viewBox="0 0 12 9" fill="none">
                        <path d="M1.5 4.5L4.5 7.5L10.5 1.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>}
                    </span>
                    <span style={{ fontSize: 20 }}>{meal.emoji}</span>
                    <span style={{ fontSize: 15, color: checked ? '#555' : '#333' }}>
                      {meal.label}
                    </span>
                  </button>

                  {checked && (
                    <div style={{ display: 'flex', gap: 6, paddingBottom: 10, paddingLeft: 38 }}>
                      <button
                        onClick={() => handleUpdate({ [`${meal.key}_healthy`]: true })}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          background: healthy ? PRIMARY : 'transparent',
                          border: `1.5px solid ${healthy ? PRIMARY : '#c8d8d1'}`,
                          borderRadius: 20, padding: '4px 12px',
                          fontSize: 12, fontWeight: 500, cursor: 'pointer',
                          color: healthy ? '#fff' : '#aaa',
                          fontFamily: 'inherit', transition: 'all 0.12s',
                        }}
                      >
                        ✅ Healthy
                      </button>
                      <button
                        onClick={() => handleUpdate({ [`${meal.key}_healthy`]: false })}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          background: !healthy ? '#E8A820' : 'transparent',
                          border: `1.5px solid ${!healthy ? '#E8A820' : '#c8d8d1'}`,
                          borderRadius: 20, padding: '4px 12px',
                          fontSize: 12, fontWeight: 500, cursor: 'pointer',
                          color: !healthy ? '#fff' : '#aaa',
                          fontFamily: 'inherit', transition: 'all 0.12s',
                        }}
                      >
                        🍕 Unhealthy
                      </button>
                    </div>
                  )}
                </div>
              )
            })
        }
      </div>

      {/* 80:20 score */}
      {!loading && (
        <div style={{ ...card, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>This week: 80/20</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: barColor }}>
              {healthyPct !== null ? `${healthyPct}% healthy` : '—'}
            </div>
          </div>
          <div style={{ height: 7, background: '#e8f0ec', borderRadius: 4, overflow: 'hidden', marginBottom: 6 }}>
            <div style={{
              height: '100%',
              width: `${healthyPct ?? 0}%`,
              background: barColor,
              borderRadius: 4,
              transition: 'width 0.3s, background 0.3s',
            }} />
          </div>
          <div style={{ fontSize: 11, color: '#aaa' }}>
            {healthyPct === null
              ? 'Log meals to see your score'
              : `${healthyMeals} of ${totalMeals} meals healthy · goal 80%`}
          </div>
        </div>
      )}

      {/* Weekly summary */}
      {!loading && (
        <div style={{ ...card, marginBottom: 0 }}>
          <div style={{ color: '#888', fontSize: 12, marginBottom: 12 }}>This week</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {days.map(d => {
              const row = historyByDate[d]
              const count = row ? MEALS.filter(m => row[m.key]).length : null
              const isToday = d === today
              const label = weekdayLabelEST(d).slice(0, 3)
              return (
                <div key={d} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <div style={{
                    fontSize: 12, fontWeight: 500,
                    color: count === 4 ? PRIMARY : count !== null ? '#888' : '#ccc',
                  }}>
                    {count !== null ? `${count}/4` : '–'}
                  </div>
                  <div style={{
                    fontSize: 10,
                    color: isToday ? PRIMARY : '#bbb',
                    fontWeight: isToday ? 600 : 400,
                  }}>{label}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

// ── Protein ───────────────────────────────────────────────────────────────────

function ProteinSection({ session }) {
  const [entries, setEntries] = useState(undefined)
  const [library, setLibrary] = useState([])
  const [foodName, setFoodName] = useState('')
  const [grams, setGrams] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [saving, setSaving] = useState(false)
  const inputRef = useRef(null)
  const today = todayEST()

  const fetchData = useCallback(async () => {
    const [logRes, libRes] = await Promise.all([
      supabase
        .from('protein_log')
        .select('id, food_name, grams')
        .eq('user_id', session.user.id)
        .eq('date', today)
        .order('created_at', { ascending: true }),
      supabase
        .from('food_library')
        .select('food_name, default_grams')
        .eq('user_id', session.user.id)
        .order('food_name'),
    ])
    setEntries(logRes.data || [])
    setLibrary(libRes.data || [])
  }, [session.user.id, today])

  useEffect(() => { fetchData() }, [fetchData])

  const handleFoodInput = (val) => {
    setFoodName(val)
    if (val.trim().length < 1) { setSuggestions([]); return }
    const matches = library.filter(f => f.food_name.toLowerCase().includes(val.toLowerCase()))
    setSuggestions(matches.slice(0, 6))
  }

  const selectSuggestion = (item) => {
    setFoodName(item.food_name)
    setGrams(String(item.default_grams))
    setSuggestions([])
    inputRef.current?.focus()
  }

  const handleSave = async () => {
    const name = foodName.trim()
    const g = parseInt(grams)
    if (!name || !g || g <= 0) return
    setSaving(true)

    const inLibrary = library.some(f => f.food_name.toLowerCase() === name.toLowerCase())
    const ops = [
      supabase.from('protein_log').insert({ user_id: session.user.id, date: today, food_name: name, grams: g }).select().single(),
    ]
    if (!inLibrary) {
      ops.push(supabase.from('food_library').insert({ user_id: session.user.id, food_name: name, default_grams: g }))
    }
    const [{ data: newEntry }] = await Promise.all(ops)
    if (newEntry) setEntries(prev => [...(prev || []), newEntry])
    if (!inLibrary) setLibrary(prev => [...prev, { food_name: name, default_grams: g }].sort((a, b) => a.food_name.localeCompare(b.food_name)))
    setFoodName('')
    setGrams('')
    setSuggestions([])
    setSaving(false)
  }

  const handleDelete = async (id) => {
    await supabase.from('protein_log').delete().eq('id', id)
    setEntries(prev => prev.filter(e => e.id !== id))
  }

  const total = (entries || []).reduce((sum, e) => sum + e.grams, 0)
  const pct = Math.min(100, Math.round((total / PROTEIN_GOAL) * 100))
  const loading = entries === undefined

  return (
    <section style={{ marginTop: 28 }}>
      <h3 style={{ color: PRIMARY, fontSize: 15, fontWeight: 600, margin: '0 0 12px' }}>Protein</h3>

      {/* Progress */}
      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
          <span style={{ fontSize: 28, fontWeight: 700, color: PRIMARY }}>{total}g</span>
          <span style={{ fontSize: 13, color: '#aaa' }}>goal: {PROTEIN_GOAL}g</span>
        </div>
        <div style={{ height: 8, background: '#e8f0ec', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{
            height: '100%', width: `${pct}%`,
            background: pct >= 100 ? PRIMARY : '#8db5a5',
            borderRadius: 4, transition: 'width 0.3s',
          }} />
        </div>
        <div style={{ fontSize: 12, color: '#aaa', marginTop: 6 }}>
          {pct >= 100 ? 'Goal reached!' : `${PROTEIN_GOAL - total}g to go`}
        </div>
      </div>

      {/* Add form */}
      <div style={{ ...card, position: 'relative' }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: suggestions.length ? 0 : undefined }}>
          <div style={{ flex: 1, position: 'relative' }}>
            <input
              ref={inputRef}
              value={foodName}
              onChange={e => handleFoodInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSave() }}
              placeholder="Food name"
              style={inputStyle}
            />
            {suggestions.length > 0 && (
              <div style={{
                position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20,
                background: '#fff', border: '1px solid #d4e4da', borderRadius: 10,
                boxShadow: '0 4px 12px rgba(0,0,0,0.08)', marginTop: 2, overflow: 'hidden',
              }}>
                {suggestions.map(s => (
                  <button
                    key={s.food_name}
                    onMouseDown={() => selectSuggestion(s)}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      width: '100%', padding: '10px 14px', background: 'none', border: 'none',
                      borderBottom: '1px solid #f0f0f0', cursor: 'pointer', textAlign: 'left',
                      fontFamily: 'inherit', fontSize: 14,
                    }}
                  >
                    <span style={{ color: '#333' }}>{s.food_name}</span>
                    <span style={{ color: '#aaa', fontSize: 12 }}>{s.default_grams}g</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <input
            value={grams}
            onChange={e => setGrams(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleSave() }}
            placeholder="g"
            type="number"
            min="1"
            style={{ ...inputStyle, width: 64, textAlign: 'center' }}
          />
          <button
            onClick={handleSave}
            disabled={saving || !foodName.trim() || !grams}
            style={{
              background: PRIMARY, color: '#fff', border: 'none', borderRadius: 10,
              padding: '0 16px', fontSize: 20, fontWeight: 300, cursor: 'pointer',
              opacity: saving || !foodName.trim() || !grams ? 0.4 : 1,
              fontFamily: 'inherit', flexShrink: 0,
            }}
          >+</button>
        </div>
      </div>

      {/* Today's entries */}
      {!loading && entries.length > 0 && (
        <div style={card}>
          {entries.map((e, i) => (
            <div key={e.id} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '11px 0',
              borderBottom: i < entries.length - 1 ? '1px solid #f0f0f0' : 'none',
            }}>
              <span style={{ fontSize: 14, color: '#333' }}>{e.food_name}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: PRIMARY }}>{e.grams}g</span>
                <button
                  onClick={() => handleDelete(e.id)}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: '#ccc', fontSize: 16, padding: '0 2px', lineHeight: 1,
                  }}
                  aria-label="Delete"
                >×</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

// ── Shared styles ─────────────────────────────────────────────────────────────

const card = {
  background: '#fff',
  borderRadius: 16,
  padding: '16px 20px',
  marginBottom: 12,
  boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
}

const inputStyle = {
  width: '100%',
  border: '1.5px solid #d4e4da',
  borderRadius: 10,
  padding: '10px 12px',
  fontSize: 14,
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
  color: '#333',
  background: BG,
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function FoodLog({ session }) {
  return (
    <div style={{
      minHeight: '100vh', background: BG,
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      padding: '40px 16px', fontFamily: 'system-ui, sans-serif',
    }}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <h2 style={{ color: PRIMARY, margin: '0 0 24px', fontSize: 20, fontWeight: 600, letterSpacing: '-0.3px' }}>
          Food Log
        </h2>
        <MealsSection session={session} />
        <ProteinSection session={session} />
      </div>
    </div>
  )
}
