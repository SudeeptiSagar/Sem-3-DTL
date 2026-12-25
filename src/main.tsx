import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import {
  Bell, ChartNoAxesColumnIncreasing, ChevronDown, ClipboardList, Clock3, Command, Headset,
  House, ListChecks, LogOut, Map as MapIcon, Menu, Monitor, Moon, Plus, Presentation, Search, Settings2, Sun, Wrench, X, type LucideIcon,
} from 'lucide-react'
import '@fontsource-variable/manrope'
import './styles.css'
import { Analytics } from './analytics'
import { Login } from './auth'
import { AssistantDashboard, Notifications, StudentDashboard, TeacherDashboard } from './dashboard'
import { load, loadDemo, storeKey, studentById, time, type DemoData, type Session } from './data'
import { TicketDetail } from './detail'
import { ComputerDetail, Inventory } from './inventory'
import { LabMapPage } from './labmap'
import { Palette } from './palette'
import { Report } from './report'
import { Settings } from './settings'
import { Complaints } from './tickets'
import { Avatar, Brand, Empty, IconButton, Toast } from './ui'
import { go, useFeed, useWorkspace, WorkspaceContext } from './workspace'

type NavItem = { label: string; path: string; icon: LucideIcon }
const home: NavItem = { label: 'Overview', path: 'overview', icon: House }
const labMap: NavItem = { label: 'Live lab map', path: 'lab-map', icon: MapIcon }
const notifications: NavItem = { label: 'Notifications', path: 'notifications', icon: Bell }
const queues: NavItem[] = [
  { label: 'Pending issues', path: 'pending', icon: Clock3 }, { label: 'In progress', path: 'in-progress', icon: Wrench },
  { label: 'Resolved', path: 'resolved', icon: ListChecks },
]
const inventory: NavItem = { label: 'Computer inventory', path: 'inventory', icon: Monitor }
/** Each role's sidebar: daily work first, then lab management. */
const navigationFor: Record<Session['role'], { title: string; station: string; icon: LucideIcon; work: NavItem[]; manage: NavItem[] }> = {
  student: {
    title: 'Student portal', station: 'Student', icon: Monitor,
    work: [home, { label: 'Report an issue', path: 'report', icon: Plus }, { label: 'My complaints', path: 'complaints', icon: ClipboardList }, labMap, notifications],
    manage: [],
  },
  staff: {
    title: 'Lab operations', station: 'Lab assistant', icon: Headset,
    work: [home, notifications, { label: 'Assigned to me', path: 'complaints', icon: ClipboardList }, ...queues],
    manage: [labMap, inventory],
  },
  teacher: {
    title: 'Teacher dashboard', station: 'Teacher', icon: Presentation,
    work: [home, notifications, { label: 'All complaints', path: 'complaints', icon: ClipboardList }, ...queues],
    manage: [labMap, inventory, { label: 'Analytics', path: 'analytics', icon: ChartNoAxesColumnIncreasing }, { label: 'Settings', path: 'settings', icon: Settings2 }],
  },
}
const sessionKey = 'fixtrack-session-v2'
const getRoute = () => window.location.hash.replace(/^#\/?/, '') || 'overview'
const presets = { pending: 'Pending', 'in-progress': 'In Progress', resolved: 'Resolved' } as Record<string, string>
function decode(value: string) {
  try { return decodeURIComponent(value) }
  catch { return '' }
}

const mac = /mac|iphone|ipad/i.test(navigator.userAgent)

function Shell({ route, children }: { route: string; children: ReactNode }) {
  const { data, save, session, user: name, notify, logout } = useWorkspace()
  const { items, unread } = useFeed()
  const [search, setSearch] = useState(false)
  const [sidebar, setSidebar] = useState(false)
  const profile = useRef<HTMLDetailsElement>(null)
  const { title, station, icon: RoleIcon, work, manage } = navigationFor[session.role]
  const nav = [...work, ...manage]
  const alertedAt = useRef(time())
  const here = route.split('/')[0]
  const page = nav.find(item => item.path === here)?.label ?? (here === 'ticket' ? 'Complaint details' : here === 'computer' ? 'Computer details' : 'Page unavailable')

  // Changes saved in another tab arrive through storage. Announce the ones this person hasn't seen.
  useEffect(() => {
    const fresh = unread.filter(item => item.at > alertedAt.current)
    if (!fresh.length) return
    alertedAt.current = items[0].at
    const first = fresh[fresh.length - 1]
    notify(`${first.title} · ${first.detail}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}`)
  }, [items, unread, notify])
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); setSearch(true)
      }
      if (event.key === 'Escape') {
        setSidebar(false)
        if (profile.current) profile.current.open = false
      }
    }
    function outside(event: PointerEvent) {
      if (profile.current && !profile.current.contains(event.target as Node)) profile.current.open = false
    }
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', outside)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', outside) }
  }, [])

  /** The new theme spreads out from wherever you switched it. */
  function switchTheme(from?: { clientX: number; clientY: number }) {
    const apply = () => save({ ...data, settings: { ...data.settings, theme: data.settings.theme === 'light' ? 'dark' : 'light' } })
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return }
    document.documentElement.style.setProperty('--from-x', `${from?.clientX || window.innerWidth / 2}px`)
    document.documentElement.style.setProperty('--from-y', `${from?.clientY || 0}px`)
    document.startViewTransition(() => { flushSync(apply) })
  }

  const navigation = (items: NavItem[]) => items.map(({ label, path, icon: Icon }) => <a key={path}
    className={`nav-item ${path === here ? 'active' : ''}`} aria-current={path === here ? 'page' : undefined}
    href={`#/${path}`} onClick={() => setSidebar(false)}><Icon size={19} /><span>{label}</span>{path === 'notifications' && unread.length > 0 && <small>{unread.length}</small>}</a>)

  return <div className="workspace">
    <a href="#main-content" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to main content</a>
    {sidebar && <button className="sidebar-overlay" aria-label="Close navigation" onClick={() => setSidebar(false)} />}
    <aside className={`sidebar ${sidebar ? 'open' : ''}`} id="side-navigation">
      <div className="sidebar-brand"><a href="#/overview" aria-label="FixTrack overview" onClick={() => setSidebar(false)}><Brand /></a><IconButton icon={X} label="Close menu" className="close-nav" onClick={() => setSidebar(false)} /></div>
      <div className="workspace-id"><span className="workspace-icon"><RoleIcon size={17} /></span><span><strong>{title}</strong><small title={data.settings.lab}>{data.settings.lab}</small></span></div>
      <nav aria-label="Primary navigation">
        <span className="nav-label">Workspace</span>{navigation(work)}
        {manage.length > 0 && <><span className="nav-label second">Lab management</span>{navigation(manage)}</>}
      </nav>
      <div className="sidebar-bottom">
        <button type="button" className="sidebar-switch" onClick={logout}><LogOut size={17} /><span>Sign out</span></button>
        <div className="sidebar-account"><Avatar name={name} /><span><strong>{name}</strong><small>{station}</small></span><span title="Demo workspace" className="account-led" /></div>
      </div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <div className="breadcrumbs"><button className="icon-button mobile-menu" type="button" aria-expanded={sidebar} aria-controls="side-navigation" aria-label="Open navigation" onClick={() => setSidebar(!sidebar)}><Menu size={21} /></button><span className="breadcrumb-root">Workspace</span><span className="breadcrumb-divider">/</span><strong>{page}</strong></div>
        <div className="topbar-actions">
          <button className="search-launch" type="button" onClick={() => setSearch(true)} aria-label="Search workspace"><Search size={17} /><span>Go anywhere…</span><kbd>{mac ? <Command size={12} /> : 'Ctrl'} K</kbd></button>
          <a className="icon-button bell-link" href="#/notifications" aria-label={unread.length ? `Notifications, ${unread.length} unread` : 'Notifications'} title="Notifications"><Bell size={19} />{unread.length > 0 && <i />}</a>
          <span className="topbar-separator" />
          <details className="profile-menu" ref={profile}>
            <summary aria-label="Account menu"><Avatar name={name} size="small" /><ChevronDown size={15} className="profile-chevron" /></summary>
            <div className="profile-popover">
              <div className="profile-heading"><strong>{name}</strong><span>{station} · Demo workspace</span></div>
              <button type="button" onClick={switchTheme}>
                {data.settings.theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}{data.settings.theme === 'light' ? 'Dark mode' : 'Light mode'}
              </button>
              <button type="button" onClick={logout}><LogOut size={17} /> Sign out</button>
            </div>
          </details>
        </div>
      </header>
      <main className="main-content" id="main-content" tabIndex={-1}><div className="page-content" key={route}>{children}</div></main>
      <footer className="app-footer"><span>FixTrack</span><span>{data.settings.lab} · Demo workspace</span></footer>
    </div>
    {search && <Palette pages={nav} switchTheme={switchTheme} close={() => setSearch(false)} />}
  </div>
}

function ActivePage({ route }: { route: string }) {
  const { data, session } = useWorkspace()
  const { unread, markRead } = useFeed()
  const [page, parameter = ''] = route.split('/')
  const { role } = session
  const teacher = role === 'teacher'
  const admin = role !== 'student'
  const id = decode(parameter)
  const opened = page === 'ticket' ? unread.filter(item => item.ticket === id) : []
  const openedKeys = opened.map(item => item.key).join()
  // Opening a complaint reads its updates.
  useEffect(() => { if (openedKeys) markRead(opened) }, [openedKeys])

  if (page === 'overview' || page === 'login') return teacher ? <TeacherDashboard /> : admin ? <AssistantDashboard /> : <StudentDashboard />
  if (page === 'complaints' || (admin && Object.hasOwn(presets, page))) return <Complaints preset={admin ? (presets[page] || '') : id} />
  if (page === 'report' && !admin) return <Report scanInitially={id === 'scan'} initialPc={id} />
  if (page === 'notifications') return <Notifications />
  if (page === 'lab-map') return <LabMapPage key={id} focus={id} />
  if (page === 'settings' && teacher) return <Settings />
  if (page === 'analytics' && teacher) return <Analytics />
  if (page === 'inventory' && admin) return <Inventory reportedOnly={id === 'reported'} />
  if (page === 'ticket') {
    const ticket = data.tickets.find(item => item.id === id && (admin || session.student === item.student))
    if (ticket) return <TicketDetail ticket={ticket} />
  }
  if (page === 'computer' && admin) {
    const pc = data.computers.find(item => item.id === id)
    if (pc) return <ComputerDetail key={pc.id} pc={pc} />
  }
  return <section className="panel"><Empty title="This page isn’t available" description="The link may belong to another account or an older workspace." action={<a className="button primary" href="#/overview">Back to overview</a>} /></section>
}

function App() {
  const [data, setData] = useState(loadDemo)
  // Kept per tab, so a student, an assistant and a teacher can be signed in side by side.
  const [session, setSession] = useState(() => load<Session | null>(sessionKey, () => null, 'sessionStorage'))
  const [route, setRoute] = useState(getRoute)
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null)

  useEffect(() => {
    function hash() { setRoute(getRoute()); window.scrollTo(0, 0) }
    function sync(event: StorageEvent) { if (event.key === storeKey) setData(loadDemo()) }
    window.addEventListener('hashchange', hash)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener('hashchange', hash); window.removeEventListener('storage', sync) }
  }, [])
  useLayoutEffect(() => { document.documentElement.dataset.theme = data.settings.theme }, [data.settings.theme])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 5200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const notify = useCallback((message: string, error = false) => setToast({ message, error }), [])

  function signIn(next: Session) {
    setSession(next)
    try { sessionStorage.setItem(sessionKey, JSON.stringify(next)) }
    catch { setToast({ message: 'This browser couldn’t save your demo session.', error: true }) }
    go('#/overview')
  }
  function logout() {
    setSession(null)
    try { sessionStorage.removeItem(sessionKey) }
    catch { setToast({ message: 'This browser couldn’t clear the stored session.', error: true }) }
    go('#/login')
    window.scrollTo(0, 0)
  }

  function save(next: DemoData) {
    try {
      localStorage.setItem(storeKey, JSON.stringify(next))
      setData(next)
      return true
    } catch {
      setToast({ message: 'Couldn’t save changes in this browser. Free some storage or remove the image and try again.', error: true })
      return false
    }
  }

  return <>
    {session ? <WorkspaceContext.Provider value={{
      data, session, save, logout, notify,
      user: session.role === 'teacher' ? data.settings.teacher : session.role === 'staff' ? session.assistant : studentById(session.student).name,
    }}><Shell key={session.role} route={route}><ActivePage route={route} /></Shell></WorkspaceContext.Provider> : <Login signIn={signIn} />}
    {toast && <Toast {...toast} close={() => setToast(null)} />}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
