import { useState, useEffect, useCallback } from 'react'
import { supabase } from './supabase.js'
import Login from './Login.jsx'
import Home from './modules/Home.jsx'
import JobSearch from './modules/JobSearch.jsx'
import DeepWork from './modules/DeepWork.jsx'
import MorningStart from './modules/MorningStart.jsx'
import FoodLog from './modules/FoodLog.jsx'
import Money from './modules/Money.jsx'
import Wins from './modules/Wins.jsx'
import ReachOut from './modules/ReachOut.jsx'
import ReadingTracker from './modules/ReadingTracker.jsx'
import SeventyFiveHard from './modules/SeventyFiveHard.jsx'

const PRIMARY = '#5C7A6B'
const BG = '#E8F0EC'

const TAB_IDS = ['home', 'morning', 'jobs', 'deepwork', 'food', 'money', 'wins', 'reachout', 'reading', '75hard']
const TAB_LABELS = {
  home: 'Home', morning: 'Morning', jobs: 'Job Search', deepwork: 'Deep Work',
  food: 'Food', money: 'Money', wins: 'Wins', reachout: 'Reach Out',
  reading: 'Reading', '75hard': '75 Hard',
}

function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('home')
  const [reachOutBadge, setReachOutBadge] = useState(0)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  const handleAttentionCount = useCallback((n) => setReachOutBadge(n), [])

  if (loading) return null
  if (!session) return <Login />

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', background: BG, minHeight: '100vh' }}>
      {/* Tab bar — horizontally scrollable on mobile */}
      <div style={{
        overflowX: 'auto', WebkitOverflowScrolling: 'touch',
        padding: '12px 16px 0',
        background: BG,
        position: 'sticky', top: 0, zIndex: 10,
        scrollbarWidth: 'none',
      }}>
        <div style={{ display: 'flex', gap: 4, width: 'max-content', margin: '0 auto' }}>
          {TAB_IDS.map(id => {
            const badge = id === 'reachout' && reachOutBadge > 0
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                style={{
                  position: 'relative',
                  background: activeTab === id ? PRIMARY : 'transparent',
                  color: activeTab === id ? '#fff' : PRIMARY,
                  border: `1.5px solid ${PRIMARY}`,
                  borderRadius: 20,
                  padding: '7px 16px',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'background 0.15s, color 0.15s',
                  fontFamily: 'inherit',
                  whiteSpace: 'nowrap',
                }}
              >
                {TAB_LABELS[id]}
                {badge && (
                  <span style={{
                    position: 'absolute', top: -4, right: -4,
                    background: '#E8A820', color: '#fff',
                    borderRadius: '50%', width: 16, height: 16,
                    fontSize: 10, fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    lineHeight: 1,
                  }}>{reachOutBadge}</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {activeTab === 'home'     && <Home session={session} onNavigate={setActiveTab} />}
      {activeTab === 'morning'  && <MorningStart session={session} />}
      {activeTab === 'jobs'     && <JobSearch session={session} />}
      {activeTab === 'deepwork' && <DeepWork session={session} />}
      {activeTab === 'food'     && <FoodLog session={session} />}
      {activeTab === 'money'    && <Money session={session} />}
      {activeTab === 'wins'     && <Wins session={session} />}
      {activeTab === 'reachout' && <ReachOut session={session} onAttentionCount={handleAttentionCount} />}
      {activeTab === 'reading'  && <ReadingTracker session={session} />}
      {activeTab === '75hard'   && <SeventyFiveHard session={session} />}
    </div>
  )
}

export default App
