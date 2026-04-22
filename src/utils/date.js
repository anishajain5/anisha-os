const TZ = 'America/New_York'

// Returns today's date in EST/EDT as a YYYY-MM-DD string.
export function todayEST() {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ })
}

// Returns the last N days ending today (inclusive) as YYYY-MM-DD strings in EST.
export function lastNDaysEST(n) {
  const days = []
  const now = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    days.push(d.toLocaleDateString('en-CA', { timeZone: TZ }))
  }
  return days
}

// Returns the short weekday label (e.g. "Mon") for a YYYY-MM-DD string, in EST.
export function weekdayLabelEST(dateStr) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', timeZone: TZ })
}
