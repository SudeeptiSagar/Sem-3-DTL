import { createContext, useContext } from 'react'
import { dateTime, eventKey, readKey, statuses, type DemoData, type LogEntry, type Session, type Status, type Ticket } from './data'

export type Workspace = {
  data: DemoData
  session: Session
  /** Name of the signed-in person, recorded against everything they change. */
  user: string
  save: (data: DemoData) => boolean
  notify: (message: string, error?: boolean) => void
  logout: () => void
}

export const WorkspaceContext = createContext<Workspace | null>(null)
export function useWorkspace() {
  const workspace = useContext(WorkspaceContext)
  if (!workspace) throw new Error('The FixTrack workspace is unavailable.')
  return workspace
}

export const go = (where: string) => { window.location.hash = where }
export const ticketUrl = (id: string) => `#/ticket/${id}`
export const pcUrl = (id: string) => `#/computer/${id}`
export const mapUrl = (id: string) => `#/lab-map/${id}`
export const statusCopy: Record<typeof statuses[number], string> = {
  Submitted: 'Report received',
  Assigned: 'Assistant assigned',
  Acknowledged: 'Report acknowledged',
  'In Progress': 'Work started',
  Resolved: 'Issue resolved',
}
export const eventTitle = (event: Ticket['events'][number]) => event.to ? `Assigned to ${event.to}` : statusCopy[event.status]

/** Students see their own reports, assistants the issues assigned to them, and teachers everything. */
export const visibleTickets = ({ tickets }: DemoData, session: Session) => session.role === 'teacher' ? tickets
  : tickets.filter(ticket => session.role === 'staff' ? ticket.assigned === session.assistant : ticket.student === session.student)

export type FeedItem = {
  key: string; at: string; by: string; type: Status | LogEntry['kind']
  title: string; detail: string; date: string; to: string; note: string; ticket?: string
}

function buildFeed(data: DemoData, session: Session): FeedItem[] {
  const tickets = visibleTickets(data, session)
  const updates = tickets.flatMap(ticket => ticket.events.map((event, index) => ({
    key: eventKey(ticket.id, index, event.at), at: event.at, by: event.by, type: event.status, title: eventTitle(event),
    detail: `${ticket.id} · ${ticket.pc}`, date: dateTime(event.at), to: ticketUrl(ticket.id), note: ticket.issue, ticket: ticket.id,
  })))
  const changes = session.role === 'student' ? [] : data.log.map((entry, index) => ({
    key: `log-${index}-${entry.at}`, at: entry.at, by: entry.by, type: entry.kind, title: entry.title,
    detail: entry.ticket ? `${entry.ticket} · ${entry.pc}` : entry.pc, date: dateTime(entry.at),
    to: entry.ticket ? ticketUrl(entry.ticket) : pcUrl(entry.pc), note: data.computers.find(pc => pc.id === entry.pc)?.lab ?? '', ticket: entry.ticket,
  })).filter(entry => session.role === 'teacher' || tickets.some(ticket => ticket.id === entry.ticket))
  // Reversing first puts the later of two simultaneous updates on top.
  return [...updates, ...changes].reverse().sort((a, b) => b.at.localeCompare(a.at))
}

export function useFeed() {
  const { data, session, user, save } = useWorkspace()
  const viewer = session.role === 'teacher' ? 'teacher' : session.role === 'staff' ? session.assistant : session.student
  const items = buildFeed(data, session)
  const read = new Set(data.read)
  const unread = data.settings.notifications ? items.filter(item => item.by !== user && !read.has(readKey(viewer, item.key))) : []
  const markRead = (seen: FeedItem[]) => save({ ...data, read: [...new Set([...data.read, ...seen.map(item => readKey(viewer, item.key))])] })
  return { items, unread, markRead }
}
