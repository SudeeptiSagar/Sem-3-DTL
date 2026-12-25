export const statuses = ['Submitted', 'Assigned', 'Acknowledged', 'In Progress', 'Resolved'] as const
export const priorities = ['Low', 'Medium', 'High', 'Urgent'] as const
export const conditions = ['Working', 'Under Maintenance', 'Not working'] as const
export const issueOptions = {
  Hardware: ['Computer not starting', 'Monitor issue', 'System hanging', 'Other'],
  Software: ['Software issue', 'System hanging', 'Other'],
  Network: ['Internet issue', 'Other'],
  Peripheral: ['Keyboard not working', 'Mouse not working', 'Other'],
  Other: ['Other'],
} as const
export type Status = typeof statuses[number]
export type Priority = typeof priorities[number]
export type Condition = typeof conditions[number]
export type Category = keyof typeof issueOptions
export type Role = 'student' | 'staff' | 'teacher'
/** `student` is a USN and `assistant` a staff name; each is empty for the other roles. */
export type Session = { role: Role; student: string; assistant: string }
/** `to` names the assistant on an assignment. `during` is the status a reassignment left unchanged. */
export type StatusEvent = { status: Status; at: string; by: string; to?: string; during?: Status }
/** Staff changes that are not status updates. Students never see these. */
export type LogEntry = { kind: 'priority' | 'note' | 'computer'; at: string; by: string; title: string; pc: string; ticket?: string }
export type Ticket = {
  id: string
  student: string
  pc: string
  category: Category
  issue: string
  description: string
  priority: Priority
  status: Status
  assigned: string
  created: string
  events: StatusEvent[]
  notes: { at: string; text: string; by: string }[]
  resolution: string
  attachment?: { name: string; url: string }
}
export type Computer = {
  id: string
  name: string
  lab: string
  seat: string
  condition: Condition
  service: { at: string; text: string }[]
}
export type DemoData = {
  tickets: Ticket[]
  computers: Computer[]
  log: LogEntry[]
  settings: { teacher: string; lab: string; theme: 'light' | 'dark'; notifications: boolean }
  read: string[]
}

export const categories = Object.keys(issueOptions) as Category[]
export const institution = 'RV College of Engineering'
export const teacherEmail = 'teacher@rvce.demo'
export const demoPasswords: Record<Role, string> = { student: 'student-demo', staff: 'assistant-demo', teacher: 'teacher-demo' }
export const labs = ['AIML Lab 1', 'AIML Lab 2', 'CSE Lab 1']
export const seatsPerSide = 25
export const seatsPerRow = 5
const emailFor = (name: string) => `${name.toLowerCase().replace(' ', '.')}@rvce.demo`
export const students = [
  'Aarav Sharma', 'Diya Patel', 'Ishaan Rao', 'Ananya Mehta', 'Kabir Verma', 'Meera Nair',
  'Riya Singh', 'Arjun Das', 'Sana Khan', 'Vihaan Iyer', 'Tara Joshi', 'Neel Gupta',
].map((name, i) => ({ name, id: `1RV25CI${187 + i}`, email: emailFor(name) }))
export const staff = ['Nisha Patel', 'Rahul Menon', 'Priya Desai']
export const assistants = staff.map((name, i) => ({ name, email: emailFor(name), lab: labs[i] }))
export const autoAssigner = 'Auto-assign'
export const studentById = (id: string) => students.find(student => student.id === id) ?? students[0]
export const time = () => new Date().toISOString()
/** Formatters are slow to create and are used for every row, so each one is made once and shared. */
const formatter = (locale: string, options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Kolkata', ...options })
  return (date: string) => format.format(new Date(date))
}
const shortDate = formatter('en-IN', { day: 'numeric', month: 'short' })
const fullDate = formatter('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
export const dateLabel = (date: string, year = false) => (year ? fullDate : shortDate)(date)
export const dateTime = formatter('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
export const dayKey = formatter('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })
export const statusGroup = (status: Status) => status === 'In Progress' ? 'In Progress' : status === 'Resolved' ? 'Resolved' : 'Pending'
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
export const ticketCounts = (tickets: Ticket[]) => ({
  total: tickets.length,
  pending: tickets.filter(ticket => statusGroup(ticket.status) === 'Pending').length,
  active: tickets.filter(ticket => ticket.status === 'In Progress').length,
  resolved: tickets.filter(ticket => ticket.status === 'Resolved').length,
})
export const isOpen = (ticket: Ticket) => ticket.status !== 'Resolved'

/** Picks the assistant with the fewest open issues. The lab's own assistant wins a tie. */
export function autoAssign(tickets: Ticket[], lab: string) {
  const load = (name: string) => tickets.filter(ticket => ticket.assigned === name && isOpen(ticket)).length
  return [...assistants].sort((a, b) => load(a.name) - load(b.name) || Number(b.lab === lab) - Number(a.lab === lab))[0].name
}

/** An open complaint decides the live condition. Without one, the condition staff last recorded applies. */
export function conditionOf(pc: Computer, tickets: Ticket[]): Condition {
  const open = tickets.filter(ticket => ticket.pc === pc.id && isOpen(ticket))
  if (!open.length) return pc.condition
  return open.some(ticket => ticket.status === 'In Progress') ? 'Under Maintenance' : 'Not working'
}
/** The condition a system was in at an earlier moment, rebuilt from its complaint history. */
export function conditionAt(pc: Computer, tickets: Ticket[], at: number): Condition {
  return conditionOf(pc, tickets.filter(ticket => ticket.pc === pc.id && Date.parse(ticket.created) <= at).map(ticket => {
    const event = ticket.events.findLast(item => Date.parse(item.at) <= at)
    return { ...ticket, status: event?.during ?? event?.status ?? 'Submitted' }
  }))
}

type TicketChange = Partial<Pick<Ticket, 'status' | 'assigned' | 'priority' | 'resolution'>>
/** Applies a staff change to a complaint, with its history, log entries and effect on the computer. */
export function changeTicket(data: DemoData, ticket: Ticket, change: TicketChange, by: string): DemoData {
  const at = time()
  const next = { ...ticket, ...change }
  const events = [...ticket.events]
  const reassigned = next.assigned !== ticket.assigned
  if (reassigned) events.push({ status: 'Assigned', at, by, to: next.assigned, during: next.status })
  if (next.status !== ticket.status && !(reassigned && next.status === 'Assigned')) {
    events.push({ status: next.status, at, by, ...(next.status === 'Assigned' ? { to: next.assigned } : {}) })
  }
  const tickets = data.tickets.map(item => item.id === ticket.id ? { ...next, events } : item)
  // Fixing the last open issue on a workstation puts it back in service.
  const repaired = next.status === 'Resolved' && isOpen(ticket) && !tickets.some(item => item.pc === ticket.pc && isOpen(item))
  return {
    ...data, tickets,
    computers: repaired ? data.computers.map(pc => pc.id === ticket.pc ? { ...pc, condition: 'Working' } : pc) : data.computers,
    log: next.priority === ticket.priority ? data.log
      : [...data.log, { kind: 'priority', at, by, title: `Priority changed to ${next.priority}`, pc: ticket.pc, ticket: ticket.id }],
  }
}
export const eventKey = (id: string, index: number, at: string) => `${id}-${index}-${at}`
export const readKey = (viewer: string, key: string) => `${viewer}|${key}`

const examples: [Category, string, string, string][] = [
  ['Peripheral', 'Keyboard not working', 'Several keys stop responding during the programming practical, even after reconnecting the keyboard.', 'Replaced the wired keyboard and verified every key.'],
  ['Network', 'Internet issue', 'The workstation connects to Ethernet but loses access to the course portal after a few minutes.', 'Reseated the network cable and tested a stable connection.'],
  ['Hardware', 'Monitor issue', 'The monitor flickers and briefly goes black while the computer is still running.', 'Replaced the display cable and monitored the screen for 20 minutes.'],
  ['Software', 'Software issue', 'VS Code closes when the Python extension loads. It happens consistently after sign-in.', 'Repaired the Python extension and ran a test script.'],
  ['Hardware', 'Computer not starting', 'The system does not respond when I press the power button. The adjacent workstation starts normally.', 'Replaced the faulty power lead and confirmed a successful start.'],
  ['Hardware', 'System hanging', 'The desktop freezes while compiling the lab assignment and needs a restart.', 'Ran diagnostics, cleared temporary files, and verified a complete build.'],
  ['Peripheral', 'Mouse not working', 'The pointer moves intermittently and the mouse disconnects when the cable moves.', 'Replaced the mouse and tested navigation and clicks.'],
  ['Software', 'Software issue', 'The database client opens but cannot load the local database used in the lab exercise.', 'Restored the classroom database and verified access.'],
  ['Other', 'Other', 'The workstation ID label is peeling off and is difficult to read from the seat.', 'Replaced and checked the workstation ID label.'],
]
const sampleCases = [
  [0, 7, 0, 1, 2, 0], [0, 3, 1, 3, 2, 1], [5, 1, 4, 1, 3, 2], [0, 7, 2, 4, 1, 4],
  [2, 12, 3, 3, 2, 5], [4, 4, 5, 2, 3, 6], [0, 2, 3, 4, 1, 8], [3, 8, 6, 4, 0, 10],
  [0, 1, 4, 1, 2, 11], [0, 9, 8, 4, 0, 13], [7, 3, 1, 4, 1, 17], [9, 13, 7, 4, 2, 24],
  [1, 10, 0, 4, 1, 29], [8, 3, 1, 4, 2, 35], [6, 11, 2, 4, 2, 41], [0, 2, 6, 4, 1, 47],
  [11, 17, 8, 4, 0, 54], [10, 6, 5, 3, 2, 65], [2, 14, 3, 4, 1, 70], [5, 16, 7, 4, 1, 77],
  [1, 7, 0, 4, 0, 88], [3, 15, 5, 4, 2, 95], [4, 9, 3, 4, 2, 101], [8, 1, 4, 4, 3, 111],
  [6, 5, 1, 4, 1, 121], [7, 18, 6, 4, 1, 142],
]

export function seed(): DemoData {
  const anchor = new Date()
  anchor.setHours(9, 15, 0, 0)
  if (anchor.getTime() >= Date.now()) anchor.setDate(anchor.getDate() - 1)
  const when = (days: number, hours = 0) => new Date(anchor.getTime() - days * 86400000 + hours * 3600000).toISOString()
  const seats = seatsPerSide * 2
  const computers: Computer[] = Array.from({ length: labs.length * seats }, (_, i) => {
    const lab = Math.floor(i / seats)
    const place = i % seats % seatsPerSide
    return {
      id: `LAB-PC-${String(i + 1).padStart(3, '0')}`,
      name: ['Dell OptiPlex 7010', 'HP ProDesk 400 G7', 'Lenovo ThinkCentre M70s'][lab],
      lab: labs[lab],
      seat: `${i % seats < seatsPerSide ? 'Left' : 'Right'} side · Row ${Math.floor(place / seatsPerRow) + 1} · Seat ${place % seatsPerRow + 1}`,
      condition: [22, 88, 131].includes(i + 1) ? 'Not working' : [41, 119].includes(i + 1) ? 'Under Maintenance' : 'Working',
      service: [
        { at: when(10 + i % 18), text: 'Ran hardware diagnostics and installed routine system updates.' },
        { at: when(62 + i % 18), text: i % 2 ? 'Cleaned peripherals and checked USB connections.' : 'Cleaned vents and verified network connectivity.' },
      ],
    }
  })
  // The sample cases number six workstations per lab. Spread them across the 50 seats.
  const samplePc = (pc: number) => computers[Math.floor((pc - 1) / 6) * seats + [2, 8, 16, 27, 35, 44][(pc - 1) % 6]].id
  const tickets: Ticket[] = sampleCases.map(([studentIndex, pc, example, stage, priority, days], i) => {
    const [category, issue, description, resolution] = examples[example]
    const student = students[studentIndex]
    const assigned = staff[i % staff.length]
    return {
      id: `FT-${1026 - i}`, student: student.id, pc: samplePc(pc), category, issue, description,
      priority: priorities[priority], status: statuses[stage], assigned, created: when(days),
      events: statuses.slice(0, stage + 1).map((status, step) => ({
        status, at: when(days, Math.max(0, step - 1) * (1 + i % 4)), by: [student.name, autoAssigner][step] ?? assigned,
        ...(status === 'Assigned' ? { to: assigned } : {}),
      })),
      notes: [], resolution: stage === 4 ? resolution : '',
    }
  })
  const readBy = (viewer: string, seen: Ticket[], unread: number) => seen
    .flatMap(ticket => ticket.events.map((event, index) => ({ at: event.at, key: eventKey(ticket.id, index, event.at) })))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(unread).map(event => readKey(viewer, event.key))
  const read = [
    ...students.flatMap(student => readBy(student.id, tickets.filter(ticket => ticket.student === student.id), 3)),
    ...staff.flatMap(name => readBy(name, tickets.filter(ticket => ticket.assigned === name), 2)),
    ...readBy('teacher', tickets, 4),
  ]
  return { tickets, computers, log: [], settings: { teacher: 'Dr. Kavita Rao', lab: institution, theme: 'light', notifications: true }, read }
}

// v2: 50 seats per lab and separate teacher and assistant accounts. Older saved demos are not compatible.
export const storeKey = 'fixtrack-demo-v2'
export function load<T>(key: string, fallback: () => T, storage: 'localStorage' | 'sessionStorage' = 'localStorage'): T {
  try {
    const value = window[storage].getItem(key)
    if (value) return JSON.parse(value) as T
  } catch {
    // The workspace can still open if storage is unavailable.
  }
  return fallback()
}

export const loadDemo = () => load(storeKey, seed)
