import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabase.js'
import { todayEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'
const RED = '#C0392B'
const WEEKLY_FOOD = 15
const WEEKLY_LIFESTYLE = 15
const SAVINGS_GOAL = 20000
const GOAL_DATE = new Date('2026-12-31T23:59:59-05:00')

const CATEGORIES = ['Food', 'Lifestyle', 'Other']
const CARDS = ['Discover Credit', 'Chase Credit', 'Chase Debit']

// ── budget helpers ─────────────────────────────────────────────────────────────

// Supabase may return timestamptz without a timezone indicator; treat as UTC.
function normalizeTS(ts) {
  if (!ts) return ts
  return /Z$|[+-]\d{2}:?\d{2}$/.test(ts) ? ts : ts + 'Z'
}

function toESTDate(isoString) {
  return new Date(normalizeTS(isoString))
    .toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
}

// Count Mondays strictly after startDate up to and including today (EST).
function mondaysAfter(startDateStr) {
  const today = todayEST()
  const start = new Date(startDateStr + 'T12:00:00')
  // Find first Monday strictly after startDate
  const dow = start.getDay() // 0=Sun, 1=Mon
  const daysToNext = dow === 0 ? 1 : (8 - dow) % 7 || 7
  const firstMonday = new Date(start)
  firstMonday.setDate(start.getDate() + daysToNext)

  let count = 0
  const cur = new Date(firstMonday)
  const todayD = new Date(today + 'T12:00:00')
  while (cur <= todayD) {
    count++
    cur.setDate(cur.getDate() + 7)
  }
  return count
}

// Total budget accumulated from startDate to today.
function totalBudget(weeklyRate, startDateStr) {
  return weeklyRate * (1 + mondaysAfter(startDateStr))
}

// Available = total accumulated − all spending in category (all-time from startDate).
function budgetAvailable(weeklyRate, spent, startDateStr) {
  return totalBudget(weeklyRate, startDateStr) - spent
}

// ── other helpers ──────────────────────────────────────────────────────────────

function fmt(n) {
  const abs = '$' + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return n < 0 ? '-' + abs : abs
}

function monthStart() {
  return todayEST().slice(0, 8) + '01'
}

function monthsUntilGoal() {
  const now = new Date()
  return Math.max(
    (GOAL_DATE.getFullYear() - now.getFullYear()) * 12 +
    (GOAL_DATE.getMonth() - now.getMonth()), 1
  )
}

function incomeThisMonth(biweeklySalary) {
  return Number(biweeklySalary) * (26 / 12)
}

// ── sub-components ────────────────────────────────────────────────────────────

function BudgetBar({ label, available, weeklyRate, startDateStr }) {
  const negative = available < 0
  const color = negative ? RED : PRIMARY
  const pct = negative ? 100 : Math.min(100, (available / (weeklyRate * 4)) * 100)
  const weeks = 1 + mondaysAfter(startDateStr)

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 5 }}>
        <span style={{ fontSize: 14, fontWeight: 500, color: '#444' }}>{label}</span>
        <span style={{ fontSize: 16, fontWeight: 700, color }}>
          {fmt(available)}
          <span style={{ fontSize: 11, fontWeight: 400, color: '#aaa', marginLeft: 4 }}>available</span>
        </span>
      </div>
      <div style={{ height: 7, background: '#e8f0ec', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 4, transition: 'width 0.3s' }} />
      </div>
      <div style={{ fontSize: 11, color: '#aaa', marginTop: 4 }}>
        ${weeklyRate}/week · {weeks} week{weeks !== 1 ? 's' : ''} accumulated · tops up every Monday
      </div>
    </div>
  )
}

function SettingsForm({ existing, onSave, onCancel }) {
  const [salary, setSalary] = useState(existing?.biweekly_salary?.toString() ?? '')
  const [savings, setSavings] = useState(existing?.current_savings?.toString() ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const handleSave = async () => {
    const s = parseFloat(salary), sv = parseFloat(savings)
    if (isNaN(s) || isNaN(sv)) return
    setSaving(true)
    await onSave(s, sv)
    setSaved(true)
    setSaving(false)
  }

  return (
    <div style={card}>
      <div style={{ color: '#555', fontSize: 14, fontWeight: 500, marginBottom: 14 }}>
        {existing ? 'Settings' : 'Set up Big Picture'}
      </div>
      <label style={labelStyle}>Biweekly salary (after tax)</label>
      <input type="number" min="0" placeholder="e.g. 2400"
        value={salary} onChange={e => { setSalary(e.target.value); setSaved(false) }}
        style={{ ...inputStyle, marginBottom: 10 }}
      />
      <label style={labelStyle}>Current savings</label>
      <input type="number" min="0" placeholder="e.g. 5000"
        value={savings} onChange={e => { setSavings(e.target.value); setSaved(false) }}
        style={{ ...inputStyle, marginBottom: 14 }}
      />
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <button
          onClick={handleSave} disabled={saving || !salary || !savings}
          style={{ ...btnPrimary, opacity: !salary || !savings ? 0.4 : 1 }}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        {onCancel && (
          <button onClick={onCancel} style={{ background: 'none', border: 'none', color: '#aaa', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>
            Cancel
          </button>
        )}
        {saved && <span style={{ fontSize: 12, color: PRIMARY }}>Saved ✓</span>}
      </div>
    </div>
  )
}

// ── main component ────────────────────────────────────────────────────────────

export default function Money({ session }) {
  const [spends, setSpends] = useState(undefined)
  const [settings, setSettings] = useState(undefined)
  const [editingSettings, setEditingSettings] = useState(false)

  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('Food')
  const [cardType, setCardType] = useState('Discover Credit')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const fetchData = useCallback(async () => {
    const [spendRes, settingsRes] = await Promise.all([
      supabase
        .from('spending_log')
        .select('id, date, amount, category, card_type, note, created_at')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('money_settings')
        .select('biweekly_salary, current_savings, created_at')
        .eq('user_id', session.user.id)
        .maybeSingle(),
    ])
    setSpends(spendRes.data || [])
    setSettings(settingsRes.data ?? null)
  }, [session.user.id])

  useEffect(() => { fetchData() }, [fetchData])

  const handleSaveSettings = async (salary, savings) => {
    await supabase
      .from('money_settings')
      .upsert(
        { user_id: session.user.id, biweekly_salary: salary, current_savings: savings },
        { onConflict: 'user_id' }
      )
    await fetchData()
    setEditingSettings(false)
  }

  const handleLogSpend = async () => {
    const amt = parseFloat(amount)
    if (!amt || amt <= 0) return
    setSaving(true)
    const { data } = await supabase
      .from('spending_log')
      .insert({ user_id: session.user.id, date: todayEST(), amount: amt, category, card_type: cardType, note: note.trim() || null })
      .select().single()
    setSpends(prev => [data, ...prev])
    setAmount('')
    setNote('')
    setSaving(false)
  }

  const handleDelete = async (id) => {
    await supabase.from('spending_log').delete().eq('id', id)
    setSpends(prev => prev.filter(s => s.id !== id))
  }

  if (spends === undefined || settings === undefined) {
    return <div style={pageStyle}><div style={{ color: '#aaa', fontSize: 14 }}>Loading…</div></div>
  }

  // Budget start date = date settings were first created (= "first opened app"),
  // falling back to today if settings don't exist yet.
  const budgetStart = settings?.created_at
    ? toESTDate(settings.created_at)
    : todayEST()

  // All-time spending by category (budget is cumulative from start)
  const foodSpent      = spends.filter(s => s.category === 'Food').reduce((sum, s) => sum + Number(s.amount), 0)
  const lifestyleSpent = spends.filter(s => s.category === 'Lifestyle').reduce((sum, s) => sum + Number(s.amount), 0)
  const foodAvail      = budgetAvailable(WEEKLY_FOOD, foodSpent, budgetStart)
  const lifestyleAvail = budgetAvailable(WEEKLY_LIFESTYLE, lifestyleSpent, budgetStart)

  // This-month spending for Big Picture
  const mStart = monthStart()
  const thisMonth = spends.filter(s => s.date >= mStart)
  const totalSpent = thisMonth.reduce((sum, s) => sum + Number(s.amount), 0)

  // Per-card totals this month
  const cardTotals = CARDS.map(c => ({
    card: c,
    total: thisMonth.filter(s => s.card_type === c).reduce((sum, s) => sum + Number(s.amount), 0),
  })).filter(c => c.total > 0)

  // Big picture
  const monthlyIncome  = settings ? incomeThisMonth(settings.biweekly_salary) : 0
  const savedThisMonth = monthlyIncome - totalSpent
  const currentSavings = settings ? Number(settings.current_savings) + Math.max(savedThisMonth, 0) : 0
  const remaining      = Math.max(SAVINGS_GOAL - currentSavings, 0)
  const months         = monthsUntilGoal()
  const neededPerMonth = remaining > 0 ? remaining / months : 0
  const savingsPct     = Math.min(100, (currentSavings / SAVINGS_GOAL) * 100)

  // Summary figures
  const discoverBill = thisMonth
    .filter(s => s.card_type === 'Discover Credit')
    .reduce((sum, s) => sum + Number(s.amount), 0)
  const chaseBill = thisMonth
    .filter(s => s.card_type === 'Chase Credit')
    .reduce((sum, s) => sum + Number(s.amount), 0)

  return (
    <div style={pageStyle}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h2 style={{ color: PRIMARY, margin: 0, fontSize: 20, fontWeight: 600, letterSpacing: '-0.3px' }}>
            Money
          </h2>
          <button
            onClick={() => setEditingSettings(e => !e)}
            style={{
              background: editingSettings ? PRIMARY : 'none',
              color: editingSettings ? '#fff' : '#aaa',
              border: '1px solid #c8d8d1',
              borderRadius: 10, padding: '6px 12px',
              fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            ⚙ Settings
          </button>
        </div>

        {editingSettings && (
          <SettingsForm
            existing={settings}
            onSave={handleSaveSettings}
            onCancel={() => setEditingSettings(false)}
          />
        )}

        {/* ── 0. Summary ── */}
        {settings && (
          <div style={card}>
            <div style={sectionLabel}>Summary</div>

            {/* Savings goal progress */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 5 }}>
                <span style={{ fontSize: 13, color: '#555', fontWeight: 500 }}>Savings goal</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: PRIMARY }}>
                  {fmt(currentSavings)}{' '}
                  <span style={{ color: '#aaa', fontWeight: 400, fontSize: 12 }}>/ {fmt(SAVINGS_GOAL)}</span>
                </span>
              </div>
              <div style={{ height: 7, background: '#e8f0ec', borderRadius: 4, overflow: 'hidden', marginBottom: 4 }}>
                <div style={{ height: '100%', width: `${savingsPct}%`, background: PRIMARY, borderRadius: 4, transition: 'width 0.3s' }} />
              </div>
              <div style={{ fontSize: 11, color: '#aaa' }}>
                {remaining > 0
                  ? `${fmt(remaining)} to go · ${fmt(neededPerMonth)}/mo needed`
                  : 'Goal reached! 🎉'}
              </div>
            </div>

            <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 12 }}>
              <Row label="Last salary (biweekly)"  value={fmt(Number(settings.biweekly_salary))} />
              <Row label="Spent this month"        value={fmt(totalSpent)} />
              <Row label="Discover Credit bill"    value={discoverBill > 0 ? fmt(discoverBill) : '—'} />
              <Row label="Chase Credit bill"       value={chaseBill > 0 ? fmt(chaseBill) : '—'} />
            </div>
          </div>
        )}

        {/* ── 1. Fun Budget ── */}
        <div style={card}>
          <div style={sectionLabel}>Fun Budget</div>
          <BudgetBar label="Food" available={foodAvail} weeklyRate={WEEKLY_FOOD} startDateStr={budgetStart} />
          <BudgetBar label="Lifestyle" available={lifestyleAvail} weeklyRate={WEEKLY_LIFESTYLE} startDateStr={budgetStart} />
        </div>

        {/* ── 2. Log a Spend ── */}
        <div style={card}>
          <div style={sectionLabel}>Log a Spend</div>

          <label style={labelStyle}>Amount</label>
          <input type="number" min="0" step="0.01" placeholder="0.00"
            value={amount} onChange={e => setAmount(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleLogSpend()}
            style={{ ...inputStyle, marginBottom: 12 }}
          />

          <label style={labelStyle}>Category</label>
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {CATEGORIES.map(c => (
              <button key={c} onClick={() => setCategory(c)} style={{
                ...pillBtn,
                background: category === c ? PRIMARY : 'transparent',
                color: category === c ? '#fff' : PRIMARY,
              }}>{c}</button>
            ))}
          </div>

          <label style={labelStyle}>Card</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {CARDS.map(c => (
              <button key={c} onClick={() => setCardType(c)} style={{
                ...pillBtn,
                background: cardType === c ? PRIMARY : 'transparent',
                color: cardType === c ? '#fff' : PRIMARY,
              }}>{c}</button>
            ))}
          </div>

          <label style={labelStyle}>Note (optional)</label>
          <input type="text" placeholder="e.g. Chipotle"
            value={note} onChange={e => setNote(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleLogSpend()}
            style={{ ...inputStyle, marginBottom: 14 }}
          />

          <button onClick={handleLogSpend}
            disabled={saving || !amount || parseFloat(amount) <= 0}
            style={{ ...btnPrimary, width: '100%', opacity: saving || !amount ? 0.4 : 1 }}
          >
            Save
          </button>
        </div>

        {/* ── 3. Spending Log ── */}
        {spends.length > 0 && (
          <div style={card}>
            <div style={sectionLabel}>Spending Log</div>
            {spends.map((s, i) => (
              <div key={s.id} style={{
                display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
                padding: '11px 0', borderBottom: i < spends.length - 1 ? '1px solid #f0f0f0' : 'none', gap: 8,
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 15, fontWeight: 600, color: PRIMARY }}>{fmt(s.amount)}</span>
                    <span style={{ fontSize: 11, color: '#fff', background: PRIMARY, borderRadius: 10, padding: '1px 7px' }}>{s.category}</span>
                    <span style={{ fontSize: 11, color: '#666', background: '#f0f0f0', borderRadius: 10, padding: '1px 7px' }}>{s.card_type}</span>
                  </div>
                  {s.note && <div style={{ fontSize: 12, color: '#888', marginTop: 3 }}>{s.note}</div>}
                  <div style={{ fontSize: 11, color: '#bbb', marginTop: 2 }}>{s.date}</div>
                </div>
                <button onClick={() => handleDelete(s.id)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ccc', fontSize: 18, padding: '0 2px', lineHeight: 1, flexShrink: 0 }}
                  aria-label="Delete"
                >×</button>
              </div>
            ))}
          </div>
        )}

      </div>
    </div>
  )
}

function Row({ label, value, valueColor = '#444', bold = false }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
      <span style={{ fontSize: 13, color: '#888' }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: bold ? 700 : 600, color: valueColor }}>{value}</span>
    </div>
  )
}

// ── shared styles ─────────────────────────────────────────────────────────────

const pageStyle = {
  minHeight: '100vh', background: BG,
  display: 'flex', flexDirection: 'column', alignItems: 'center',
  padding: '40px 16px', fontFamily: 'system-ui, sans-serif',
}

const card = {
  background: '#fff', borderRadius: 16, padding: '18px 20px',
  marginBottom: 12, boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
}

const sectionLabel = {
  color: '#888', fontSize: 12, marginBottom: 14,
  fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.5px',
}

const inputStyle = {
  width: '100%', border: '1.5px solid #d4e4da', borderRadius: 10,
  padding: '10px 12px', fontSize: 14, fontFamily: 'inherit',
  outline: 'none', boxSizing: 'border-box', color: '#333', background: BG, display: 'block',
}

const labelStyle = {
  display: 'block', fontSize: 12, color: '#888', marginBottom: 5, fontWeight: 500,
}

const btnPrimary = {
  background: PRIMARY, color: '#fff', border: 'none', borderRadius: 12,
  padding: '12px 20px', fontSize: 14, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit',
}

const pillBtn = {
  border: `1.5px solid ${PRIMARY}`, borderRadius: 20, padding: '6px 14px',
  fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit',
  transition: 'background 0.12s, color 0.12s',
}
