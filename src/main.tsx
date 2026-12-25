import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bell, ChartNoAxesColumnIncreasing, ChevronDown, CircleAlert, ClipboardList, Clock3, Command, Headset,
  House, ListChecks, LogOut, Menu, Monitor, Moon, Plus, RefreshCcw, Search, Settings2, Sun, Wrench, X, type LucideIcon,
} from 'lucide-react'
import '@fontsource-variable/manrope'
import './styles.css'
import { Analytics } from './analytics'
import { Login } from './auth'
import { Notifications, StaffDashboard, StudentDashboard } from './dashboard'
import { currentStudentId, load, loadDemo, storeKey, studentById, type DemoData, type Session } from './data'
import { TicketDetail } from './detail'
import { ComputerDetail, Inventory } from './inventory'
import { Report } from './report'
import { Settings } from './settings'
import { Complaints } from './tickets'
import { Avatar, Brand, Empty, IconButton, Modal, Toast } from './ui'
import { activity, go, pcUrl, ticketUrl, useWorkspace, WorkspaceContext } from './workspace'

type NavItem = { label: string; path: string; icon: LucideIcon }
const home: NavItem = { label: 'Overview', path: 'overview', icon: House }
const studentNav: NavItem[] = [
  home, { label: 'Report an issue', path: 'report', icon: Plus }, { label: 'My complaints', path: 'complaints', icon: ClipboardList },
  { label: 'Notifications', path: 'notifications', icon: Bell },
]
const staffNav: NavItem[] = [
  home, { label: 'All complaints', path: 'complaints', icon: ClipboardList }, { label: 'Pending issues', path: 'pending', icon: Clock3 },
  { label: 'In progress', path: 'in-progress', icon: Wrench }, { label: 'Resolved', path: 'resolved', icon: ListChecks },
  { label: 'Computer inventory', path: 'inventory', icon: Monitor }, { label: 'Analytics', path: 'analytics', icon: ChartNoAxesColumnIncreasing },
  { label: 'Settings', path: 'settings', icon: Settings2 },
]
const sessionKey = 'fixtrack-session-v1'
const getRoute = () => window.location.hash.replace(/^#\/?/, '') || 'overview'
const presets = { pending: 'Pending', 'in-progress': 'In Progress', resolved: 'Resolved' } as Record<string, string>
function decode(value: string) {
  try { return decodeURIComponent(value) }
  catch { return '' }
}

function SearchDialog({ nav, close }: { nav: NavItem[]; close: () => void }) {
  const [query, setQuery] = useState('')
  const { data, session } = useWorkspace()
  const q = query.trim().toLowerCase()
  const matches = (...fields: string[]) => fields.some(field => field.toLowerCase().includes(q))
  const pages = nav.filter(item => matches(item.label))
  const tickets = q ? data.tickets.filter(ticket => (session.role === 'staff' || ticket.student === session.student) && matches(ticket.id, ticket.pc, ticket.issue)).slice(0, 6) : []
  const computers = q && session.role === 'staff' ? data.computers.filter(pc => matches(pc.id, pc.name, pc.lab)).slice(0, 4) : []
  return <Modal title="Search workspace" close={close}>
    <label className="search-field global-search"><Search size={20} /><input autoFocus aria-label="Search workspace" placeholder="Search pages, complaint IDs, or computers…" value={query} onChange={event => setQuery(event.target.value)} /></label>
    <div className="search-results">
      {pages.length > 0 && <><h3>Pages</h3>{pages.map(({ label, path, icon: Icon }) => <a href={`#/${path}`} key={path} onClick={close}><Icon size={18} /> {label}</a>)}</>}
      {tickets.length > 0 && <><h3>Complaints</h3>{tickets.map(ticket => <a href={ticketUrl(ticket.id)} key={ticket.id} onClick={close}><ClipboardList size={17} /><strong>{ticket.id}</strong><span>{ticket.issue}</span></a>)}</>}
      {computers.length > 0 && <><h3>Computers</h3>{computers.map(pc => <a href={pcUrl(pc.id)} key={pc.id} onClick={close}><Monitor size={17} /><strong>{pc.id}</strong><span>{pc.lab}</span></a>)}</>}
      {!pages.length && !tickets.length && !computers.length && <Empty title="No matches" description="Try a different search." />}
    </div>
  </Modal>
}

function Shell({ route, children }: { route: string; children: ReactNode }) {
  const { data, save, session, changeRole, logout } = useWorkspace()
  const [search, setSearch] = useState(false)
  const [sidebar, setSidebar] = useState(false)
  const profile = useRef<HTMLDetailsElement>(null)
  const admin = session.role === 'staff'
  const nav = admin ? staffNav : studentNav
  const name = admin ? data.settings.admin : studentById(session.student).name
  const station = admin ? 'Lab assistant' : 'Student'
  const here = route.split('/')[0]
  const page = nav.find(item => item.path === here)?.label ?? (here === 'ticket' ? 'Complaint details' : here === 'computer' ? 'Computer details' : 'Page unavailable')
  const unread = !admin && data.settings.notifications ? activity(data.tickets.filter(ticket => ticket.student === session.student)).filter(event => !data.read.includes(event.key)).length : 0
  const otherRole = admin ? 'Student' : 'Lab assistant'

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

  const navigation = (items: NavItem[]) => items.map(({ label, path, icon: Icon }) => <a key={path}
    className={`nav-item ${path === here ? 'active' : ''}`} aria-current={path === here ? 'page' : undefined}
    href={`#/${path}`} onClick={() => setSidebar(false)}><Icon size={19} /><span>{label}</span>{path === 'notifications' && unread > 0 && <small>{unread}</small>}</a>)

  return <div className="workspace">
    <a href="#main-content" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to main content</a>
    {sidebar && <button className="sidebar-overlay" aria-label="Close navigation" onClick={() => setSidebar(false)} />}
    <aside className={`sidebar ${sidebar ? 'open' : ''}`} id="side-navigation">
      <div className="sidebar-brand"><a href="#/overview" aria-label="FixTrack overview" onClick={() => setSidebar(false)}><Brand /></a><IconButton icon={X} label="Close menu" className="close-nav" onClick={() => setSidebar(false)} /></div>
      <div className="workspace-id"><span className="workspace-icon">{admin ? <Headset size={17} /> : <Monitor size={17} />}</span><span><strong>{admin ? 'Lab operations' : 'Student portal'}</strong><small title={data.settings.lab}>{data.settings.lab}</small></span></div>
      <nav aria-label="Primary navigation">
        <span className="nav-label">Workspace</span>{navigation(admin ? staffNav.slice(0, 5) : studentNav)}
        {admin && <><span className="nav-label second">Lab management</span>{navigation(staffNav.slice(5))}</>}
      </nav>
      <div className="sidebar-bottom">
        <button type="button" className="sidebar-switch" onClick={() => { changeRole(); setSidebar(false) }}><RefreshCcw size={17} /><span>Switch to {otherRole.toLowerCase()}</span></button>
        <div className="sidebar-account"><Avatar name={name} /><span><strong>{name}</strong><small>{station}</small></span><span title="Demo workspace" className="account-led" /></div>
      </div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <div className="breadcrumbs"><button className="icon-button mobile-menu" type="button" aria-expanded={sidebar} aria-controls="side-navigation" aria-label="Open navigation" onClick={() => setSidebar(!sidebar)}><Menu size={21} /></button><span className="breadcrumb-root">Workspace</span><span className="breadcrumb-divider">/</span><strong>{page}</strong></div>
        <div className="topbar-actions">
          <button className="search-launch" type="button" onClick={() => setSearch(true)} aria-label="Search workspace"><Search size={17} /><span>Search anything…</span><kbd><Command size={12} /> K</kbd></button>
          {!admin && <a className="icon-button bell-link" href="#/notifications" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} title="Notifications"><Bell size={19} />{unread > 0 && <i />}</a>}
          <span className="topbar-separator" />
          <details className="profile-menu" ref={profile}>
            <summary aria-label="Account menu"><Avatar name={name} size="small" /><ChevronDown size={15} className="profile-chevron" /></summary>
            <div className="profile-popover">
              <div className="profile-heading"><strong>{name}</strong><span>{station} · Demo workspace</span></div>
              <button type="button" onClick={() => { if (profile.current) profile.current.open = false; changeRole() }}><RefreshCcw size={17} /> Switch to {otherRole.toLowerCase()}</button>
              <button type="button" onClick={() => save({ ...data, settings: { ...data.settings, theme: data.settings.theme === 'light' ? 'dark' : 'light' } })}>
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
    {search && <SearchDialog nav={nav} close={() => setSearch(false)} />}
  </div>
}

function ActivePage({ route }: { route: string }) {
  const { data, session, save } = useWorkspace()
  const [page, parameter = ''] = route.split('/')
  const admin = session.role === 'staff'
  const id = decode(parameter)
  useEffect(() => {
    if (page !== 'ticket' || admin) return
    const ticket = data.tickets.find(item => item.id === id && item.student === session.student)
    if (!ticket) return
    const unread = activity([ticket]).map(event => event.key).filter(key => !data.read.includes(key))
    if (unread.length) save({ ...data, read: [...data.read, ...unread] })
  }, [page, admin, data, id, save, session.student])

  if (page === 'overview' || page === 'login') return admin ? <StaffDashboard /> : <StudentDashboard />
  if (page === 'complaints' || (admin && Object.hasOwn(presets, page))) return <Complaints preset={admin ? (presets[page] || '') : id} />
  if (page === 'report' && !admin) return <Report scanInitially={id === 'scan'} />
  if (page === 'notifications' && !admin) return <Notifications />
  if (page === 'settings' && admin) return <Settings />
  if (page === 'analytics' && admin) return <Analytics />
  if (page === 'inventory' && admin) return <Inventory reportedOnly={id === 'reported'} />
  if (page === 'ticket') {
    const ticket = data.tickets.find(item => item.id === id && (admin || session.student === item.student))
    if (ticket) return <TicketDetail ticket={ticket} />
  }
  if (page === 'computer' && admin) {
    const pc = data.computers.find(item => item.id === id)
    if (pc) return <ComputerDetail pc={pc} />
  }
  return <section className="panel"><Empty title="This page isn’t available" description="The link may belong to another demo role or an older workspace." action={<a className="button primary" href="#/overview">Back to overview</a>} /></section>
}

function App() {
  const [data, setData] = useState(loadDemo)
  const [session, setSession] = useState(() => {
    const saved = load<Session | null>(sessionKey, () => null)
    return saved && { ...saved, student: currentStudentId(saved.student) }
  })
  const [route, setRoute] = useState(getRoute)
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null)

  useEffect(() => {
    function hash() { setRoute(getRoute()); window.scrollTo(0, 0) }
    function sync(event: StorageEvent) { if (event.key === storeKey) setData(loadDemo()) }
    window.addEventListener('hashchange', hash)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener('hashchange', hash); window.removeEventListener('storage', sync) }
  }, [])
  useEffect(() => { document.documentElement.dataset.theme = data.settings.theme }, [data.settings.theme])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 5200)
    return () => window.clearTimeout(timer)
  }, [toast])

  function signIn(next: Session) {
    setSession(next)
    try { localStorage.setItem(sessionKey, JSON.stringify(next)) }
    catch { setToast({ message: 'This browser couldn’t save your demo session.', error: true }) }
    go('#/overview')
  }
  function logout() {
    setSession(null)
    try { localStorage.removeItem(sessionKey) }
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
      data, session, save, notify: (message, error = false) => setToast({ message, error }), logout,
      changeRole: () => { signIn({ ...session, role: session.role === 'staff' ? 'student' : 'staff' }); window.scrollTo(0, 0) },
    }}><Shell key={session.role} route={route}><ActivePage route={route} /></Shell></WorkspaceContext.Provider> : <Login signIn={signIn} />}
    {toast && <Toast {...toast} close={() => setToast(null)} />}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
