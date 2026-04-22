import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabase.js'
import { todayEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'
const WEEKLY_FOOD = 15
const WEEKLY_LIFESTYLE = 15

const MORNING_KEYS = ['walk', 'coffee', 'breakfast', 'work_start']
const MEAL_KEYS = ['breakfast', 'lunch', 'dinner', 'snacks']
const S75_KEYS = ['workout1', 'workout2', 'diet', 'no_alcohol', 'water', 'reading', 'progress_photo']

function getHourEST() {
  return parseInt(
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/New_York' }).format(new Date()),
    10
  )
}

function normalizeTS(ts) {
  if (!ts) return ts
  return /Z$|[+-]\d{2}:?\d{2}$/.test(ts) ? ts : ts + 'Z'
}

function mondaysAfter(startDateStr) {
  const today = todayEST()
  const start = new Date(startDateStr + 'T12:00:00')
  const dow = start.getDay()
  const daysToNext = dow === 0 ? 1 : (8 - dow) % 7 || 7
  const firstMonday = new Date(start)
  firstMonday.setDate(start.getDate() + daysToNext)
  let count = 0
  const cur = new Date(firstMonday)
  const todayD = new Date(today + 'T12:00:00')
  while (cur <= todayD) { count++; cur.setDate(cur.getDate() + 7) }
  return count
}

function budgetRemaining(weeklyRate, spentArr, startDateStr) {
  if (!startDateStr) return null
  const total = weeklyRate * (1 + mondaysAfter(startDateStr))
  return total - spentArr.reduce((s, x) => s + Number(x), 0)
}

function daysBetween(a, b) {
  return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000)
}

export default function Home({ session, onNavigate }) {
  const [summary, setSummary] = useState(null)
  const today = todayEST()
  const hour = getHourEST()

  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const motivation = hour < 12 ? 'Start before you\'re ready.' : hour < 17 ? 'The day is still yours.' : 'Rest is part of the work.'
  const dateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/New_York',
  })

  const uid = session.user.id

  const fetchAll = useCallback(async () => {
    const [
      jobsRes, deepWorkRes, morningRes, mealRes, proteinRes,
      reflectionsRes, s75Res, s75SettingsRes, booksRes,
      contactsRes, contactLogsRes, spendingRes, moneySettingsRes,
    ] = await Promise.all([
      supabase.from('job_applications').select('id').eq('user_id', uid).eq('date', today),
      supabase.from('deep_work').select('id, completed').eq('user_id', uid).eq('date', today),
      supabase.from('morning_checklist').select('walk, coffee, breakfast, work_start').eq('user_id', uid).eq('date', today).maybeSingle(),
      supabase.from('meal_log').select('breakfast, lunch, dinner, snacks').eq('user_id', uid).eq('date', today).maybeSingle(),
      supabase.from('protein_log').select('grams').eq('user_id', uid).eq('date', today),
      supabase.from('reflections').select('id').eq('user_id', uid).eq('date', today).eq('type', 'win'),
      supabase.from('seventyfive_log').select('workout1, workout2, diet, no_alcohol, water, reading, progress_photo').eq('user_id', uid).eq('date', today).maybeSingle(),
      supabase.from('seventyfive_settings').select('start_date').eq('user_id', uid).maybeSingle(),
      supabase.from('books').select('id').eq('user_id', uid).eq('status', 'reading'),
      supabase.from('contacts').select('id').eq('user_id', uid),
      supabase.from('contact_log').select('contact_id, date').eq('user_id', uid).order('date', { ascending: false }),
      supabase.from('spending_log').select('amount, category').eq('user_id', uid),
      supabase.from('money_settings').select('created_at').eq('user_id', uid).maybeSingle(),
    ])

    const morningEntry = morningRes.data
    const morningDone = morningEntry ? MORNING_KEYS.filter(k => morningEntry[k]).length : 0

    const deepSessions = deepWorkRes.data || []
    const deepTotal = deepSessions.length
    const deepDone = deepSessions.filter(s => s.completed).length

    const mealEntry = mealRes.data
    const mealsDone = mealEntry ? MEAL_KEYS.filter(k => mealEntry[k]).length : 0
    const proteinGrams = (proteinRes.data || []).reduce((s, r) => s + Number(r.grams), 0)

    const winsCount = (reflectionsRes.data || []).length

    const s75Entry = s75Res.data
    const s75Done = s75Entry ? S75_KEYS.filter(k => s75Entry[k]).length : 0
    const s75Start = s75SettingsRes.data?.start_date ?? null
    const s75Day = s75Start ? Math.max(1, daysBetween(s75Start, today) + 1) : 0

    const booksCount = (booksRes.data || []).length

    const contacts = contactsRes.data || []
    const contactLogs = contactLogsRes.data || []
    const lastByContact = {}
    for (const l of contactLogs) {
      if (!lastByContact[l.contact_id] || l.date > lastByContact[l.contact_id]) {
        lastByContact[l.contact_id] = l.date
      }
    }
    const nudgeCount = contacts.filter(c => {
      const last = lastByContact[c.id]
      return !last || daysBetween(last, today) >= 30
    }).length

    const moneySettingsData = moneySettingsRes.data
    const budgetStart = moneySettingsData
      ? new Date(normalizeTS(moneySettingsData.created_at)).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
      : null
    const spends = spendingRes.data || []
    const foodRemaining = budgetRemaining(WEEKLY_FOOD, spends.filter(s => s.category === 'Food').map(s => s.amount), budgetStart)
    const lifestyleRemaining = budgetRemaining(WEEKLY_LIFESTYLE, spends.filter(s => s.category === 'Lifestyle').map(s => s.amount), budgetStart)

    setSummary({
      morningDone, deepTotal, deepDone, mealsDone, proteinGrams,
      winsCount, s75Done, s75Day, s75Started: !!s75Start,
      booksCount, nudgeCount, foodRemaining, lifestyleRemaining,
      jobsToday: (jobsRes.data || []).length,
    })
  }, [uid, today])

  useEffect(() => { fetchAll() }, [fetchAll])

  const handleSignOut = () => supabase.auth.signOut()

  const cards = summary ? [
    {
      tab: 'morning', emoji: '🌅', label: 'Morning',
      stat: summary.morningDone === 4 ? 'All done ✓' : `${summary.morningDone}/4 done`,
      done: summary.morningDone === 4,
    },
    {
      tab: 'jobs', emoji: '💼', label: 'Job Search',
      stat: `${summary.jobsToday} application${summary.jobsToday !== 1 ? 's' : ''} today`,
    },
    {
      tab: 'deepwork', emoji: '🧠', label: 'Deep Work',
      stat: summary.deepTotal === 0 ? 'Nothing set yet' : `${summary.deepDone}/${summary.deepTotal} done`,
    },
    {
      tab: 'food', emoji: '🍽️', label: 'Food',
      stat: `${summary.mealsDone}/4 meals · ${summary.proteinGrams}g protein`,
    },
    {
      tab: 'money', emoji: '💰', label: 'Money',
      stat: summary.foodRemaining === null
        ? 'No budget set'
        : `$${Math.max(0, summary.foodRemaining).toFixed(0)} food · $${Math.max(0, summary.lifestyleRemaining).toFixed(0)} lifestyle`,
    },
    {
      tab: 'wins', emoji: '🏆', label: 'Wins',
      stat: `${summary.winsCount} win${summary.winsCount !== 1 ? 's' : ''} today`,
    },
    {
      tab: 'reachout', emoji: '📞', label: 'Reach Out',
      stat: summary.nudgeCount === 0 ? 'All caught up 🌱' : `${summary.nudgeCount} need${summary.nudgeCount === 1 ? 's' : ''} a nudge`,
      badge: summary.nudgeCount > 0,
    },
    {
      tab: 'reading', emoji: '📚', label: 'Reading',
      stat: `${summary.booksCount} book${summary.booksCount !== 1 ? 's' : ''} in progress`,
    },
    {
      tab: '75hard', emoji: '💪', label: '75 Hard',
      stat: !summary.s75Started ? 'Not started' : `Day ${summary.s75Day} · ${summary.s75Done}/7 done`,
    },
  ] : []

  return (
    <div style={{ minHeight: '100vh', background: BG, fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: 480, margin: '0 auto', padding: '40px 16px 40px' }}>

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
          <div>
            <div style={{ fontSize: 23, fontWeight: 700, color: PRIMARY, lineHeight: 1.2 }}>
              {greeting}, Anisha
            </div>
            <div style={{ fontSize: 13, color: '#aaa', marginTop: 5 }}>{dateLabel}</div>
          </div>
          <button
            onClick={handleSignOut}
            style={{
              background: 'none', border: '1px solid #c8d8d1', borderRadius: 10,
              padding: '6px 12px', fontSize: 12, color: '#999',
              cursor: 'pointer', fontFamily: 'inherit', marginTop: 2,
            }}
          >
            Sign out
          </button>
        </div>

        {/* Cards */}
        {summary === null
          ? <div style={{ color: '#aaa', fontSize: 14, textAlign: 'center', padding: '48px 0' }}>Loading…</div>
          : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 32 }}>
              {cards.map(c => (
                <button
                  key={c.tab}
                  onClick={() => onNavigate(c.tab)}
                  style={{
                    background: '#fff',
                    borderRadius: 16,
                    padding: '16px 14px',
                    boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
                    border: c.done ? `1.5px solid ${PRIMARY}` : '1.5px solid transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontFamily: 'inherit',
                    position: 'relative',
                    minHeight: 90,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'box-shadow 0.15s',
                  }}
                >
                  {c.badge && (
                    <div style={{
                      position: 'absolute', top: 12, right: 12,
                      width: 8, height: 8, borderRadius: '50%', background: '#C0392B',
                    }} />
                  )}
                  <div style={{ fontSize: 22, lineHeight: 1 }}>{c.emoji}</div>
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: '#bbb', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: 3 }}>
                      {c.label}
                    </div>
                    <div style={{
                      fontSize: 12, lineHeight: 1.4,
                      color: c.done ? PRIMARY : '#555',
                      fontWeight: c.done ? 600 : 400,
                    }}>
                      {c.stat}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )
        }

        {/* Motivational line */}
        <div style={{ textAlign: 'center', fontSize: 13, color: '#bbb', fontStyle: 'italic' }}>
          {motivation}
        </div>
      </div>
    </div>
  )
}
