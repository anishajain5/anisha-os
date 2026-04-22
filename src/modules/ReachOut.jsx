import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabase.js'
import { todayEST } from '../utils/date.js'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'
const DAYS_THRESHOLD = 30

function daysSince(dateStr) {
  if (!dateStr) return Infinity
  const diff = new Date(todayEST() + 'T12:00:00') - new Date(dateStr + 'T12:00:00')
  return Math.floor(diff / (1000 * 60 * 60 * 24))
}

function formatDate(dateStr) {
  if (!dateStr) return '—'
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function buildLastByContact(logs) {
  const map = {}
  for (const l of logs) {
    if (!map[l.contact_id] || l.date > map[l.contact_id]) map[l.contact_id] = l.date
  }
  return map
}

// ── AddContactForm ────────────────────────────────────────────────────────────

function AddContactForm({ onSave, onCancel }) {
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!name.trim()) return
    setSaving(true)
    await onSave(name.trim(), notes.trim() || null)
    setSaving(false)
  }

  return (
    <div style={{
      background: '#fff', borderRadius: 14, padding: '16px 18px',
      marginBottom: 12, boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
      border: '1.5px solid #d4e4da',
    }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: PRIMARY, marginBottom: 12 }}>New contact</div>
      <input
        autoFocus
        value={name}
        onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') handleSave() }}
        placeholder="Name"
        style={{
          width: '100%', border: '1.5px solid #d4e4da', borderRadius: 10,
          padding: '9px 12px', fontSize: 14, fontFamily: 'inherit',
          outline: 'none', color: '#333', background: BG,
          boxSizing: 'border-box', marginBottom: 8,
        }}
      />
      <input
        value={notes}
        onChange={e => setNotes(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') handleSave() }}
        placeholder="Notes (optional)"
        style={{
          width: '100%', border: '1.5px solid #d4e4da', borderRadius: 10,
          padding: '9px 12px', fontSize: 14, fontFamily: 'inherit',
          outline: 'none', color: '#333', background: BG,
          boxSizing: 'border-box', marginBottom: 12,
        }}
      />
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onClick={handleSave}
          disabled={saving || !name.trim()}
          style={{
            background: PRIMARY, color: '#fff', border: 'none', borderRadius: 10,
            padding: '9px 20px', fontSize: 13, fontWeight: 500, cursor: 'pointer',
            fontFamily: 'inherit', opacity: !name.trim() ? 0.4 : 1,
          }}
        >Save</button>
        <button
          onClick={onCancel}
          style={{
            background: 'none', color: '#aaa', border: '1px solid #e0e0e0',
            borderRadius: 10, padding: '8px 14px', fontSize: 13,
            cursor: 'pointer', fontFamily: 'inherit',
          }}
        >Cancel</button>
      </div>
    </div>
  )
}

// ── ContactTable ──────────────────────────────────────────────────────────────

function ContactTable({ contacts, lastByContact, allLogs, loggingId, onLog, onDelete }) {
  const [expandedId, setExpandedId] = useState(null)

  const toggleExpand = (id) => setExpandedId(prev => prev === id ? null : id)

  return (
    <div style={{
      background: '#fff', borderRadius: 14,
      boxShadow: '0 1px 4px rgba(92,122,107,0.08)',
      overflow: 'hidden',
    }}>
      {/* Header row */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr minmax(60px,auto) minmax(80px,auto)',
        padding: '10px 16px',
        borderBottom: '1.5px solid #f0f0f0',
        background: '#fafafa',
      }}>
        {['Name', 'Last Contacted', 'Days', 'Action'].map(h => (
          <div key={h} style={{ fontSize: 11, fontWeight: 600, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
            {h}
          </div>
        ))}
      </div>

      {contacts.length === 0 && (
        <div style={{ padding: '24px 16px', fontSize: 14, color: '#ccc', textAlign: 'center' }}>
          No contacts yet.
        </div>
      )}

      {contacts.map((c, i) => {
        const lastDate = lastByContact[c.id]
        const days = daysSince(lastDate)
        const overdue = days >= DAYS_THRESHOLD
        const isLast = i === contacts.length - 1
        const isExpanded = expandedId === c.id
        const contactLogs = allLogs
          .filter(l => l.contact_id === c.id)
          .sort((a, b) => b.date.localeCompare(a.date))

        return (
          <div key={c.id}>
            {/* Main row */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr minmax(60px,auto) minmax(80px,auto)',
              alignItems: 'center',
              padding: '12px 16px',
              borderBottom: isLast && !isExpanded ? 'none' : '1px solid #f5f5f5',
              background: overdue ? '#FDF6EC' : '#fff',
              transition: 'background 0.15s',
            }}>
              {/* Name + notes */}
              <div>
                <button
                  onClick={() => toggleExpand(c.id)}
                  style={{
                    background: 'none', border: 'none', padding: 0,
                    cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 500, color: '#333' }}>
                    {c.name}
                  </span>
                  <span style={{ fontSize: 11, color: isExpanded ? PRIMARY : '#bbb', marginLeft: 5 }}>
                    {isExpanded ? '▲' : '▼'}
                  </span>
                </button>
                {c.notes && (
                  <div style={{ fontSize: 11, color: '#aaa', marginTop: 1, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {c.notes}
                  </div>
                )}
              </div>

              {/* Last contacted */}
              <div style={{ fontSize: 13, color: overdue ? '#B08030' : '#666' }}>
                {formatDate(lastDate)}
              </div>

              {/* Days since */}
              <div style={{
                fontSize: 13, fontWeight: 500,
                color: days === Infinity ? '#ccc' : overdue ? '#C0392B' : '#888',
              }}>
                {days === Infinity ? '—' : `${days}d`}
              </div>

              {/* Action */}
              <button
                onClick={() => onLog(c.id)}
                disabled={loggingId === c.id}
                style={{
                  background: PRIMARY, color: '#fff', border: 'none',
                  borderRadius: 8, padding: '6px 10px',
                  fontSize: 12, fontWeight: 500, cursor: 'pointer',
                  fontFamily: 'inherit', opacity: loggingId === c.id ? 0.5 : 1,
                  whiteSpace: 'nowrap',
                }}
              >
                Log chat
              </button>
            </div>

            {/* Expanded history */}
            {isExpanded && (
              <div style={{
                padding: '10px 16px 14px',
                background: overdue ? '#FDF6EC' : '#fafafa',
                borderBottom: isLast ? 'none' : '1px solid #f5f5f5',
              }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: 8 }}>
                  Conversation history
                </div>
                {contactLogs.length === 0
                  ? <div style={{ fontSize: 13, color: '#ccc' }}>No conversations logged yet.</div>
                  : contactLogs.map((l, li) => (
                    <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '5px 0' }}>
                      <div style={{
                        width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
                        background: li === 0 ? PRIMARY : '#c8d8d1',
                      }} />
                      <span style={{ fontSize: 13, color: '#555' }}>{formatDate(l.date)}</span>
                      {li === 0 && <span style={{ fontSize: 11, color: PRIMARY, fontWeight: 500 }}>most recent</span>}
                    </div>
                  ))
                }
                <button
                  onClick={() => onDelete(c.id)}
                  style={{
                    marginTop: 12, background: 'none', border: 'none',
                    color: '#ccc', fontSize: 12, cursor: 'pointer',
                    fontFamily: 'inherit', padding: 0,
                  }}
                >
                  Remove contact
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function ReachOut({ session, onAttentionCount }) {
  const [contacts, setContacts] = useState(undefined)
  const [logs, setLogs] = useState(undefined)
  const [loggingId, setLoggingId] = useState(null)
  const [showAddForm, setShowAddForm] = useState(false)

  const fetchData = useCallback(async () => {
    const [contactsRes, logsRes] = await Promise.all([
      supabase.from('contacts').select('id, name, notes').eq('user_id', session.user.id).order('name'),
      supabase.from('contact_log').select('id, contact_id, date').eq('user_id', session.user.id).order('date', { ascending: false }),
    ])
    setContacts(contactsRes.data || [])
    setLogs(logsRes.data || [])
  }, [session.user.id])

  useEffect(() => { fetchData() }, [fetchData])

  useEffect(() => {
    if (!contacts || !logs) return
    const lastByContact = buildLastByContact(logs)
    const count = contacts.filter(c => daysSince(lastByContact[c.id]) >= DAYS_THRESHOLD).length
    onAttentionCount?.(count)
  }, [contacts, logs, onAttentionCount])

  const handleAddContact = async (name, notes) => {
    const { data } = await supabase
      .from('contacts')
      .insert({ user_id: session.user.id, name, notes })
      .select()
      .single()
    setContacts(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)))
    setShowAddForm(false)
  }

  const handleDeleteContact = async (id) => {
    await supabase.from('contacts').delete().eq('id', id)
    await supabase.from('contact_log').delete().eq('contact_id', id)
    setContacts(prev => prev.filter(c => c.id !== id))
    setLogs(prev => prev.filter(l => l.contact_id !== id))
  }

  const handleLog = async (contactId) => {
    setLoggingId(contactId)
    const { data } = await supabase
      .from('contact_log')
      .insert({ user_id: session.user.id, contact_id: contactId, date: todayEST() })
      .select()
      .single()
    if (data) setLogs(prev => [data, ...prev])
    setLoggingId(null)
  }

  const loading = contacts === undefined || logs === undefined

  if (loading) {
    return (
      <div style={pageStyle}>
        <div style={{ color: '#aaa', fontSize: 14 }}>Loading…</div>
      </div>
    )
  }

  const lastByContact = buildLastByContact(logs)

  return (
    <div style={pageStyle}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h2 style={{ color: PRIMARY, margin: 0, fontSize: 20, fontWeight: 600, letterSpacing: '-0.3px' }}>
            Reach Out
          </h2>
          {!showAddForm && (
            <button
              onClick={() => setShowAddForm(true)}
              style={{
                background: PRIMARY, color: '#fff', border: 'none',
                borderRadius: 10, padding: '8px 16px', fontSize: 13,
                fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit',
              }}
            >
              + Add contact
            </button>
          )}
        </div>

        {showAddForm && (
          <AddContactForm onSave={handleAddContact} onCancel={() => setShowAddForm(false)} />
        )}

        <ContactTable
          contacts={contacts}
          lastByContact={lastByContact}
          allLogs={logs}
          loggingId={loggingId}
          onLog={handleLog}
          onDelete={handleDeleteContact}
        />
      </div>
    </div>
  )
}

const pageStyle = {
  minHeight: '100vh', background: BG,
  display: 'flex', flexDirection: 'column', alignItems: 'center',
  padding: '40px 16px', fontFamily: 'system-ui, sans-serif',
}
