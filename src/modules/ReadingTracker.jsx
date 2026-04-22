import { useState, useEffect, useCallback } from 'react'
import { BarChart, Bar, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../supabase.js'
import { todayEST, lastNDaysEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'
const GOAL = 18
const GOAL_YEAR = 2026

// ── helpers ───────────────────────────────────────────────────────────────────

function booksOnPaceTarget() {
  const now = new Date()
  const start = new Date(`${GOAL_YEAR}-01-01T00:00:00`)
  const end = new Date(`${GOAL_YEAR}-12-31T23:59:59`)
  const elapsed = Math.max(0, now - start)
  const total = end - start
  return (elapsed / total) * GOAL
}

function paceLabel(finished) {
  const target = booksOnPaceTarget()
  const diff = Math.floor(target - finished)
  if (diff <= 0) return { text: 'On track 🎯', behind: false }
  return { text: `${diff} book${diff !== 1 ? 's' : ''} behind pace`, behind: true }
}

function buildSparkline(logs, bookId) {
  const days = lastNDaysEST(14)
  const map = {}
  logs.filter(l => l.book_id === bookId).forEach(l => {
    map[l.date] = (map[l.date] || 0) + l.pages
  })
  return days.map(d => ({ date: d, pages: map[d] || 0 }))
}

function totalPagesRead(logs, bookId) {
  return logs.filter(l => l.book_id === bookId).reduce((s, l) => s + l.pages, 0)
}

// ── shared styles ─────────────────────────────────────────────────────────────

const card = {
  background: '#fff', borderRadius: 16, padding: '18px 20px',
  marginBottom: 12, boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
}

const inputStyle = {
  border: '1.5px solid #d4e4da', borderRadius: 10,
  padding: '9px 12px', fontSize: 14, fontFamily: 'inherit',
  outline: 'none', color: '#333', background: BG, boxSizing: 'border-box',
}

const btnPrimary = {
  background: PRIMARY, color: '#fff', border: 'none', borderRadius: 10,
  padding: '9px 16px', fontSize: 13, fontWeight: 500, cursor: 'pointer',
  fontFamily: 'inherit', flexShrink: 0,
}

const btnGhost = {
  background: 'none', color: '#aaa', border: '1px solid #e0e0e0',
  borderRadius: 10, padding: '8px 14px', fontSize: 13,
  cursor: 'pointer', fontFamily: 'inherit',
}

// ── Stars ─────────────────────────────────────────────────────────────────────

function Stars({ rating, onRate, readOnly = false }) {
  return (
    <div style={{ display: 'flex', gap: 3 }}>
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          onClick={() => !readOnly && onRate?.(n)}
          style={{
            background: 'none', border: 'none', padding: 0,
            cursor: readOnly ? 'default' : 'pointer',
            fontSize: readOnly ? 14 : 20,
            lineHeight: 1,
            filter: n <= (rating || 0) ? 'none' : 'grayscale(1) opacity(0.25)',
          }}
          aria-label={`${n} star${n !== 1 ? 's' : ''}`}
        >⭐</button>
      ))}
    </div>
  )
}

// ── RateModal ─────────────────────────────────────────────────────────────────

function RateModal({ book, onSave, onSkip }) {
  const [rating, setRating] = useState(0)
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)',
      zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 24,
    }}>
      <div style={{ background: '#fff', borderRadius: 20, padding: '28px 24px', width: '100%', maxWidth: 360, textAlign: 'center' }}>
        <div style={{ fontSize: 18, fontWeight: 600, color: '#333', marginBottom: 6 }}>You finished it! 🎉</div>
        <div style={{ fontSize: 14, color: '#888', marginBottom: 20 }}>{book.title}</div>
        <Stars rating={rating} onRate={setRating} />
        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
          <button onClick={onSkip} style={{ ...btnGhost, flex: 1 }}>Skip</button>
          <button
            onClick={() => onSave(rating || null)}
            style={{ ...btnPrimary, flex: 1, opacity: 1 }}
          >Save</button>
        </div>
      </div>
    </div>
  )
}

// ── AddBookForm ───────────────────────────────────────────────────────────────

function AddBookForm({ onSave, onCancel }) {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!title.trim()) return
    setSaving(true)
    await onSave(title.trim(), author.trim() || null)
    setSaving(false)
  }

  return (
    <div style={{ ...card, border: '1.5px solid #d4e4da' }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: PRIMARY, marginBottom: 12 }}>Add a book</div>
      <input
        autoFocus value={title} onChange={e => setTitle(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && handleSave()}
        placeholder="Title" style={{ ...inputStyle, width: '100%', display: 'block', marginBottom: 8 }}
      />
      <input
        value={author} onChange={e => setAuthor(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && handleSave()}
        placeholder="Author (optional)" style={{ ...inputStyle, width: '100%', display: 'block', marginBottom: 14 }}
      />
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={handleSave} disabled={saving || !title.trim()}
          style={{ ...btnPrimary, opacity: !title.trim() ? 0.4 : 1, padding: '10px 20px' }}>
          Start reading
        </button>
        <button onClick={onCancel} style={btnGhost}>Cancel</button>
      </div>
    </div>
  )
}

// ── BookCard (currently reading) ──────────────────────────────────────────────

function BookCard({ book, logs, onLogPages, onFinish }) {
  const [pages, setPages] = useState('')
  const [saving, setSaving] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [logError, setLogError] = useState(null)

  const sparkData = buildSparkline(logs, book.id)
  const total = totalPagesRead(logs, book.id)
  const today = todayEST()
  const todayPages = logs.filter(l => l.book_id === book.id && l.date === today).reduce((s, l) => s + l.pages, 0)

  const handleLog = async () => {
    const n = parseInt(pages)
    if (!n || n <= 0) return
    setSaving(true)
    setLogError(null)
    const err = await onLogPages(book.id, n)
    if (err) {
      setLogError(err)
    } else {
      setPages('')
    }
    setSaving(false)
  }

  const handleFinish = async () => {
    setFinishing(true)
    await onFinish(book)
    setFinishing(false)
  }

  return (
    <div style={card}>
      {/* Title + author */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: '#333', lineHeight: 1.3 }}>{book.title}</div>
        {book.author && <div style={{ fontSize: 13, color: '#888', marginTop: 2 }}>{book.author}</div>}
        <div style={{ fontSize: 12, color: PRIMARY, marginTop: 4 }}>
          {total} pages read{todayPages > 0 ? ` · ${todayPages}p today` : ''}
        </div>
      </div>

      {/* Sparkline */}
      <ResponsiveContainer width="100%" height={90}>
        <BarChart data={sparkData} barCategoryGap="15%" margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
          <XAxis
            dataKey="date"
            tick={{ fontSize: 10, fill: '#bbb' }}
            tickLine={false}
            axisLine={false}
            tickFormatter={d => {
              const [, , day] = d.split('-')
              return String(parseInt(day))
            }}
            interval={1}
          />
          <YAxis
            tick={{ fontSize: 10, fill: '#bbb' }}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
            width={36}
          />
          <Bar dataKey="pages" radius={[3, 3, 0, 0]}>
            {sparkData.map((d, i) => (
              <Cell key={i} fill={d.date === today ? PRIMARY : '#B2C9BE'} />
            ))}
          </Bar>
          <Tooltip
            cursor={false}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null
              return (
                <div style={{ background: '#fff', border: `1px solid ${PRIMARY}`, borderRadius: 6, padding: '4px 8px', fontSize: 11 }}>
                  <div style={{ color: '#888' }}>{label}</div>
                  <div style={{ color: PRIMARY, fontWeight: 600 }}>{payload[0].value}p</div>
                </div>
              )
            }}
          />
        </BarChart>
      </ResponsiveContainer>

      {/* Log pages */}
      <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center' }}>
        <input
          type="number" min="1" placeholder="Pages today"
          value={pages} onChange={e => setPages(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleLog()}
          style={{ ...inputStyle, flex: 1 }}
        />
        <button onClick={handleLog} disabled={saving || !pages}
          style={{ ...btnPrimary, opacity: !pages ? 0.4 : 1 }}>
          Log
        </button>
      </div>
      {logError && (
        <div style={{ fontSize: 12, color: '#C0392B', background: '#fdecea', borderRadius: 8, padding: '7px 10px', marginTop: 8 }}>
          {logError}
        </div>
      )}

      {/* Finish */}
      <button onClick={handleFinish} disabled={finishing}
        style={{ ...btnGhost, width: '100%', marginTop: 10, textAlign: 'center' }}>
        Mark as finished
      </button>
    </div>
  )
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function ReadingTracker({ session }) {
  const [books, setBooks] = useState(undefined)
  const [logs, setLogs] = useState(undefined)
  const [showAddForm, setShowAddForm] = useState(false)
  const [ratingBook, setRatingBook] = useState(null)

  const fetch = useCallback(async () => {
    const [booksRes, logsRes] = await Promise.all([
      supabase.from('books').select('id, title, author, status, start_date, finish_date, rating')
        .eq('user_id', session.user.id).order('start_date', { ascending: false }),
      supabase.from('reading_log').select('id, book_id, date, pages')
        .eq('user_id', session.user.id),
    ])
    setBooks(booksRes.data || [])
    setLogs(logsRes.data || [])
  }, [session.user.id])

  useEffect(() => { fetch() }, [fetch])

  const handleAddBook = async (title, author) => {
    const { data } = await supabase.from('books')
      .insert({ user_id: session.user.id, title, author, status: 'reading', start_date: todayEST() })
      .select().single()
    setBooks(prev => [data, ...prev])
    setShowAddForm(false)
  }

  const handleLogPages = async (bookId, pages) => {
    const { data, error } = await supabase.from('reading_log')
      .insert({ user_id: session.user.id, book_id: bookId, date: todayEST(), pages })
      .select().single()
    if (error || !data) {
      return `Failed to log pages: ${error?.message || 'unknown error'}`
    }
    setLogs(prev => [...prev, data])
    return null
  }

  const handleFinishBook = async (book) => {
    // Optimistically update status, then prompt for rating
    const updated = { ...book, status: 'finished', finish_date: todayEST() }
    setBooks(prev => prev.map(b => b.id === book.id ? updated : b))
    setRatingBook(updated)
  }

  const handleSaveRating = async (rating) => {
    const book = ratingBook
    const { data } = await supabase.from('books')
      .update({ status: 'finished', finish_date: book.finish_date, rating })
      .eq('id', book.id).select().single()
    setBooks(prev => prev.map(b => b.id === book.id ? data : b))
    setRatingBook(null)
  }

  const loading = books === undefined || logs === undefined

  if (loading) {
    return (
      <div style={pageStyle}>
        <div style={{ color: '#aaa', fontSize: 14 }}>Loading…</div>
      </div>
    )
  }

  const reading = books.filter(b => b.status === 'reading')
  const finished = books.filter(b => b.status === 'finished')
    .sort((a, b) => (b.finish_date || '').localeCompare(a.finish_date || ''))

  const finishedThisYear = finished.filter(b => b.finish_date?.startsWith(String(GOAL_YEAR))).length
  const pct = Math.min(100, (finishedThisYear / GOAL) * 100)
  const pace = paceLabel(finishedThisYear)

  return (
    <div style={pageStyle}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <h2 style={{ color: PRIMARY, margin: '0 0 24px', fontSize: 20, fontWeight: 600, letterSpacing: '-0.3px' }}>
          Reading
        </h2>

        {/* ── 1. Yearly Goal ── */}
        <div style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#444' }}>{GOAL_YEAR} Goal</span>
            <span style={{ fontSize: 22, fontWeight: 700, color: PRIMARY }}>
              {finishedThisYear}
              <span style={{ fontSize: 14, fontWeight: 400, color: '#aaa' }}> / {GOAL}</span>
            </span>
          </div>
          <div style={{ height: 8, background: '#e8f0ec', borderRadius: 4, overflow: 'hidden', marginBottom: 8 }}>
            <div style={{ height: '100%', width: `${pct}%`, background: PRIMARY, borderRadius: 4, transition: 'width 0.3s' }} />
          </div>
          <div style={{ fontSize: 12, color: pace.behind ? '#B08030' : PRIMARY, fontWeight: 500 }}>
            {pace.text}
          </div>
        </div>

        {/* ── 2. Currently Reading ── */}
        <div style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#888', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Currently reading
            </div>
            {!showAddForm && (
              <button onClick={() => setShowAddForm(true)} style={{ ...btnPrimary, padding: '6px 14px', fontSize: 12 }}>
                + Add book
              </button>
            )}
          </div>

          {showAddForm && <AddBookForm onSave={handleAddBook} onCancel={() => setShowAddForm(false)} />}

          {reading.length === 0 && !showAddForm && (
            <div style={{ ...card, color: '#ccc', fontSize: 14, textAlign: 'center' }}>
              No books in progress. Add one to get started.
            </div>
          )}

          {reading.map(book => (
            <BookCard
              key={book.id}
              book={book}
              logs={logs}
              onLogPages={handleLogPages}
              onFinish={handleFinishBook}
            />
          ))}
        </div>

        {/* ── 3. Finished Books ── */}
        {finished.length > 0 && (
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#888', textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: 10 }}>
              Finished
            </div>
            {finished.map(book => (
              <div key={book.id} style={{ ...card, marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, color: '#333', lineHeight: 1.3 }}>{book.title}</div>
                    {book.author && <div style={{ fontSize: 13, color: '#888', marginTop: 2 }}>{book.author}</div>}
                    {book.finish_date && (
                      <div style={{ fontSize: 12, color: '#aaa', marginTop: 4 }}>
                        Finished {new Date(book.finish_date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </div>
                    )}
                  </div>
                  {book.rating && <Stars rating={book.rating} readOnly />}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Rating modal */}
      {ratingBook && (
        <RateModal
          book={ratingBook}
          onSave={handleSaveRating}
          onSkip={() => handleSaveRating(null)}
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
