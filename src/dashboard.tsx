import { Activity, Bell, CalendarDays, Check, CircleAlert, ClipboardList, Flag, Footprints, Headset, ListChecks, Monitor, Plus, ScanLine, StickyNote, Wrench, type LucideIcon } from 'lucide-react'
import { Distribution, Ranking, Trend } from './analytics'
import { conditionOf, isOpen, studentById } from './data'
import { RepairBoard, RepairFlow, Workload } from './board'
import { LabMap } from './labmap'
import { TicketTable } from './tickets'
import { Badge, Empty, PageHead, PanelHead } from './ui'
import { ticketUrl, useFeed, useWorkspace, visibleTickets, type FeedItem } from './workspace'

const eventIcons: Record<FeedItem['type'], LucideIcon> = {
  Submitted: Plus, Assigned: Headset, Acknowledged: ListChecks, 'In Progress': Wrench, Resolved: Check,
  priority: Flag, note: StickyNote, computer: Monitor,
}
const eventTones: Record<FeedItem['type'], string> = {
  Submitted: 'amber', Assigned: 'purple', Acknowledged: 'amber', 'In Progress': 'blue', Resolved: 'green',
  priority: 'red', note: 'gray', computer: 'blue',
}

export function ActivityList({ limit = 4, all = false }: { limit?: number; all?: boolean }) {
  const { items, unread } = useFeed()
  const unreadKeys = new Set(unread.map(item => item.key))
  return items.length ? <div className={`activity-list ${all ? 'all-events' : ''}`}>{items.slice(0, all ? undefined : limit).map(item => {
    const Icon = eventIcons[item.type]
    return <a href={item.to} className="activity-row" key={item.key}>
      <span className={`event-icon ${eventTones[item.type]}`}><Icon size={16} /></span>
      <span className="activity-text"><strong>{item.title}</strong><span>{item.detail}</span>{all && <small>{[item.note, item.by].filter(Boolean).join(' · ')}</small>}</span>
      <span className="activity-date">{item.date}{unreadKeys.has(item.key) && <i title="Unread" />}</span>
    </a>
  })}</div> : <Empty title="No updates yet" description="Status updates will appear when a complaint is submitted or changed." />
}

const feedCopy = {
  student: 'Status updates about your lab reports.', staff: 'Updates on the issues assigned to you.',
  teacher: 'Every report, assignment, repair, note and workstation change across the labs.',
}

export function Notifications() {
  const { session } = useWorkspace()
  const { unread, markRead } = useFeed()
  return <>
    <PageHead title="Notifications" description={`${unread.length ? `${unread.length} unread. ` : ''}${feedCopy[session.role]}`}
      actions={unread.length > 0 && <button className="button outline" onClick={() => markRead(unread)}><Check size={16} /> Mark all read</button>} />
    <section className="panel"><ActivityList all /></section>
  </>
}

function LatestUpdates({ limit }: { limit?: number }) {
  const { unread } = useFeed()
  return <section className="panel"><PanelHead title="Notifications" description={unread.length ? `${unread.length} unread` : 'You’re up to date'}
    actions={<a className="icon-button" href="#/notifications" aria-label="All notifications" title="All notifications"><Bell size={17} /></a>} /><ActivityList limit={limit} /></section>
}

export function StudentDashboard() {
  const { data, session } = useWorkspace()
  const student = studentById(session.student)
  const tickets = visibleTickets(data, session)
  const latest = tickets.find(isOpen)
  const today = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full' }).format(new Date())
  return <>
    <PageHead title={`Welcome back, ${student.name.split(' ')[0]}.`} description={`${student.name} · ${student.id}`}
      actions={<span className="date-chip"><CalendarDays size={16} /> {today}</span>} />
    <section className="dashboard-hero">
      <div className="hero-content">
        <h2>Get back to<br /><em>your lab work.</em></h2>
        <p>Something off with your workstation? Log an issue and track the fix from here.</p>
        <div className="hero-actions">
          <a className="button primary" href="#/report"><Plus size={19} /> Report an issue</a>
          <a className="button glass" href="#/report/scan"><ScanLine size={18} /> Scan QR</a>
          <a className="button glass" href="#/lab-map/find"><Footprints size={18} /> Find a working system</a>
        </div>
      </div>
      {latest && <a className="featured-report" href={ticketUrl(latest.id)} aria-label={`Open latest report ${latest.id}`}>
        <div className="featured-top"><span><Activity size={14} /> Latest open report</span></div>
        <strong>{latest.issue}</strong>
        <div className="featured-meta"><span className="mono">{latest.id}</span><Badge value={latest.status} /></div>
      </a>}
    </section>
    <RepairFlow tickets={tickets} title="reports from you" />
    <div className="dashboard-grid">
      <section className="panel">
        <PanelHead title="Recent complaints" description="The latest reports you’ve submitted" actions={<a className="button outline compact" href="#/complaints">View all</a>} />
        <TicketTable tickets={tickets.slice(0, 5)} />
      </section>
      <aside className="dashboard-rail">
        <LatestUpdates />
        <section className="panel support-panel"><span className="stat-icon green"><ScanLine size={19} /></span><div><h3>Find your computer ID</h3><p>Look for the label on the monitor or tower. It starts with LAB-PC.</p><a className="text-link" href="#/report/scan">Try the QR scanner</a></div></section>
      </aside>
    </div>
  </>
}

export function AssistantDashboard() {
  const { data, session, user } = useWorkspace()
  const tickets = visibleTickets(data, session)
  const open = tickets.filter(isOpen).length
  return <>
    <PageHead title={open ? `${open} ${open === 1 ? 'repair' : 'repairs'} for you, ${user.split(' ')[0]}.` : `All clear, ${user.split(' ')[0]}.`}
      description={open ? 'Drag a card to move it along, or find the system on the map below.' : 'New reports are assigned to you automatically.'} />
    <RepairBoard />
    <LabMap />
    <div className="two-grid"><LatestUpdates limit={6} /><RepairFlow tickets={tickets} title="issues assigned to you" /></div>
  </>
}

export function TeacherDashboard() {
  const { data } = useWorkspace()
  const tickets = data.tickets
  const urgent = tickets.filter(ticket => ticket.priority === 'Urgent' && isOpen(ticket))
  const down = data.computers.filter(pc => conditionOf(pc, tickets) !== 'Working').length
  const affected = new Set(tickets.filter(isOpen).map(ticket => ticket.pc)).size
  return <>
    <PageHead title={down ? `${data.computers.length - down} of ${data.computers.length} systems are working.` : 'Every system is working.'}
      description={urgent.length ? `${urgent.length} urgent ${urgent.length === 1 ? 'issue needs' : 'issues need'} attention, and ${affected} ${affected === 1 ? 'computer has' : 'computers have'} open complaints.` : 'There are no urgent issues right now.'}
      actions={<a className="button primary" href="#/complaints"><ClipboardList size={17} /> Manage complaints</a>} />
    <LabMap />
    <div className="two-grid"><LatestUpdates limit={5} /><Workload /></div>
    <RepairFlow tickets={tickets} title="reports across all labs" />
    <div className="two-grid chart-grid"><Trend tickets={tickets} /><Distribution tickets={tickets} /></div>
    <section className="panel">
      <PanelHead title="Recent complaints" description="Latest reports across all labs" actions={<a className="button outline compact" href="#/complaints">View all</a>} />
      <TicketTable tickets={tickets.slice(0, 5)} variant="staff" />
    </section>
    <div className="two-grid"><Distribution tickets={tickets} by="status" /><Ranking tickets={tickets} machines /></div>
      <section className="panel">
        <PanelHead title="Urgent issues" description="Unresolved reports with urgent priority" />
        {urgent.length ? <div className="activity-list">{urgent.map(ticket => <a className="activity-row" key={ticket.id} href={ticketUrl(ticket.id)}>
          <span className="event-icon red"><CircleAlert size={17} /></span><span className="activity-text"><strong>{ticket.issue}</strong><span>{ticket.id} · {ticket.pc} · {ticket.assigned}</span></span></a>)}</div>
          : <Empty title="No urgent issues" description="New urgent issues will appear here." />}
      </section>
  </>
}
