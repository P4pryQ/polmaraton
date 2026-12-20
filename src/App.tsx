import { useEffect, useState, type ReactNode } from 'react'
import { cx } from './components/ui'
import { useStore } from './lib/store'
import { EMPTY_FILTERS, TrainingsView, type Filters } from './views/Trainings'
import { TodayView } from './views/Today'
import { store } from './lib/store'
import { WeeksView } from './views/Weeks'
import { SummaryView } from './views/Summary'
import { ShoesView } from './views/Shoes'
import { MoreView, SYNC_DOT, SYNC_LABEL, type MorePage } from './views/More'

type Tab = 'dzis' | 'treningi' | 'tygodnie' | 'podsumowanie' | 'buty' | 'wiecej'

const TITLES: Record<Tab, string> = {
  dzis: 'Dziś',
  treningi: 'Treningi',
  tygodnie: 'Tygodnie',
  podsumowanie: 'Podsumowanie',
  buty: 'Buty',
  wiecej: 'Więcej',
}

function readHash(): { tab: Tab; more: MorePage } {
  const [t, m] = location.hash.replace('#', '').split('/')
  const tab = (Object.keys(TITLES) as Tab[]).includes(t as Tab) ? (t as Tab) : 'dzis'
  return { tab, more: (m as MorePage) || 'menu' }
}

export default function App() {
  const [{ tab, more }, setNav] = useState(readHash)
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const { sync, toast } = useStore()

  useEffect(() => {
    const h = `#${tab}${tab === 'wiecej' && more !== 'menu' ? '/' + more : ''}`
    if (location.hash !== h) history.replaceState(null, '', h)
  }, [tab, more])
  useEffect(() => {
    const on = () => setNav(readHash())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const go = (t: Tab, m: MorePage = 'menu') => {
    setNav({ tab: t, more: m })
    window.scrollTo(0, 0)
  }

  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-slate-950/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="flex h-[52px] items-center gap-3 px-4">
          <h1 className="text-lg font-extrabold tracking-tight">{TITLES[tab]}</h1>
          <button onClick={() => go('wiecej', 'dane')} className="ml-auto flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 ring-1 ring-white/10">
            <span className={cx('h-2 w-2 rounded-full', SYNC_DOT[sync.status])} />
            {SYNC_LABEL[sync.status]}
          </button>
        </div>
      </header>

      <main className="px-4 pb-[calc(env(safe-area-inset-bottom)+96px)]">
        {tab === 'dzis' && <TodayView />}
        {tab === 'treningi' && <TrainingsView filters={filters} setFilters={setFilters} />}
        {tab === 'tygodnie' && <WeeksView onOpenWeek={(w) => { setFilters({ ...EMPTY_FILTERS, week: String(w) }); go('treningi') }} />}
        {tab === 'podsumowanie' && <SummaryView />}
        {tab === 'buty' && <ShoesView />}
        {tab === 'wiecej' && <MoreView page={more} setPage={(p) => go('wiecej', p)} />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/5 bg-slate-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-xl grid-cols-6">
          <NavBtn active={tab === 'dzis'} onClick={() => go('dzis')} label="Dziś" icon={<IconToday />} />
          <NavBtn active={tab === 'treningi'} onClick={() => go('treningi')} label="Treningi" icon={<IconRun />} />
          <NavBtn active={tab === 'tygodnie'} onClick={() => go('tygodnie')} label="Tygodnie" icon={<IconCal />} />
          <NavBtn active={tab === 'podsumowanie'} onClick={() => go('podsumowanie')} label="Podsum." icon={<IconChart />} />
          <NavBtn active={tab === 'buty'} onClick={() => go('buty')} label="Buty" icon={<IconShoe />} />
          <NavBtn active={tab === 'wiecej'} onClick={() => go('wiecej')} label="Więcej" icon={<IconMore />} />
        </div>
      </nav>

      {toast && (
        <div key={toast.id} className="fixed inset-x-0 z-50 flex justify-center px-4 bottom-[calc(env(safe-area-inset-bottom)+74px)] animate-[slideup_.2s_ease-out]">
          <div className="flex w-full max-w-md items-center gap-3 rounded-2xl bg-slate-100 py-2.5 pl-4 pr-2 text-sm font-semibold text-slate-900 shadow-2xl">
            <span className="flex-1">{toast.text}</span>
            {toast.undo && (
              <button className="rounded-xl px-3 py-1.5 font-bold text-orange-600 hover:bg-orange-100" onClick={() => { toast.undo!(); store.hideToast() }}>Cofnij</button>
            )}
            <button aria-label="Zamknij" className="rounded-xl px-2 py-1.5 text-slate-500" onClick={store.hideToast}>✕</button>
          </div>
        </div>
      )}
    </div>
  )
}

function NavBtn({ active, onClick, label, icon }: { active: boolean; onClick: () => void; label: string; icon: ReactNode }) {
  return (
    <button onClick={onClick} className={cx('flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold', active ? 'text-orange-400' : 'text-slate-500')}>
      <span className="h-6 w-6">{icon}</span>
      {label}
    </button>
  )
}

const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">{d}</svg>
)
const IconToday = () => svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>)
const IconRun = () => svg(<><circle cx="14" cy="4.5" r="2" /><path d="M7 21l3-6 3 2v5M10 15l1.5-6L8 10.5 6 13M11.5 9l3 3 3.5.5" /></>)
const IconCal = () => svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M7 14h3M7 17h6" /></>)
const IconChart = () => svg(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>)
const IconShoe = () => svg(<><path d="M3 16c0-3 1-7 2-9l3 2c1 .7 2 .5 3-.5l1-1c2 3 5 4 8 5 1.3.4 2 1.4 2 2.5V17H3z" /><path d="M3 20h18" /></>)
const IconMore = () => svg(<><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></>)
