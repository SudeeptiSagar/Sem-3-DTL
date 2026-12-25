import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, Eye, EyeOff, GraduationCap, Headset, LockKeyhole, Presentation, type LucideIcon } from 'lucide-react'
import { assistants, conditionOf, demoPasswords, institution, labs, loadDemo, seatsPerSide, students, teacherEmail, type Role, type Session } from './data'
import { useLabScene } from './lab3d/use-scene'
import { Brand, IconButton } from './ui'

const roles: { role: Role; label: string; hint: string; icon: LucideIcon; login: string; promise: string }[] = [
  { role: 'student', label: 'Student', hint: 'Report and track', icon: GraduationCap, login: students[0].id, promise: 'Spot a dead computer, report it in under a minute, and find one that works.' },
  { role: 'staff', label: 'Lab assistant', hint: 'Fix assigned issues', icon: Headset, login: assistants[0].email, promise: 'Reports find you automatically. See exactly which desk needs you, and what is wrong with it.' },
  { role: 'teacher', label: 'Teacher', hint: 'Oversee every lab', icon: Presentation, login: teacherEmail, promise: 'See every lab at a glance, and hear about every problem and every fix.' },
]

/** The real room behind the sign-in form. Choosing a role moves you to where that person stands. */
function LoginRoom({ role }: { role: Role }) {
  const host = useRef<HTMLDivElement>(null)
  // Phones keep the still image, which loads faster.
  const [roomy] = useState(() => window.matchMedia('(min-width: 901px)').matches)
  const { scene } = useLabScene(host, roomy, {}, true)
  useEffect(() => {
    const { computers, tickets } = loadDemo()
    scene?.setRoom(labs[0], computers.slice(0, seatsPerSide * 2).map(pc => ({ id: pc.id, condition: conditionOf(pc, tickets), heat: 0 })))
  }, [scene])
  useEffect(() => { scene?.view(role, 2.4) }, [scene, role])
  return <div className="login-room" ref={host} aria-hidden="true" />
}

export function Login({ signIn }: { signIn: (session: Session) => void }) {
  const [role, setRole] = useState<Role>('student')
  const [identifier, setIdentifier] = useState(students[0].id)
  const [password, setPassword] = useState(demoPasswords.student)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')

  function choose(next: Role, login = roles.find(item => item.role === next)!.login) {
    setRole(next)
    setIdentifier(login)
    setPassword(demoPasswords[next])
    setError('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const login = identifier.trim().toLowerCase()
    if (!login || !password.trim()) {
      setError('Enter a demo ID and password to continue.')
      return
    }
    const student = students.find(item => [item.id.toLowerCase(), item.email].includes(login))
    const assistant = assistants.find(item => item.email === login)
    const known = role === 'student' ? student : role === 'staff' ? assistant : login === teacherEmail
    if (!known || password !== demoPasswords[role]) {
      setError(`That ID and password don’t match a ${roles.find(item => item.role === role)!.label.toLowerCase()} account.`)
      return
    }
    signIn({ role, student: role === 'student' && student ? student.id : '', assistant: role === 'staff' && assistant ? assistant.name : '' })
  }

  return <main className="login">
    <section className="login-visual" aria-label="FixTrack computer lab maintenance">
      <LoginRoom role={role} />
      <Brand />
      <div className="login-visual-copy">
        <h1>Keep the lab<br /><em>in motion.</em></h1>
        <p key={role}>{roles.find(item => item.role === role)!.promise}</p>
      </div>
    </section>
    <section className="login-main">
      <div className="login-top"><Brand /><span className="demo-pill"><span /> Demo workspace</span></div>
      <div className="login-form">
        <span className="auth-icon"><LockKeyhole size={23} /></span>
        <h2>Welcome to FixTrack.</h2>
        <p>Select a role to explore the lab workspace.</p>
        <div className="role-picker" aria-label="Demo role">
          {roles.map(({ role: value, label, hint, icon: Icon }) => <button key={value} type="button" aria-pressed={role === value} onClick={() => choose(value)}>
            <span className="role-icon"><Icon size={21} /></span><span><strong>{label}</strong><small>{hint}</small></span></button>)}
        </div>
        <form onSubmit={submit}>
          {role === 'staff' && <div className="account-picker" role="group" aria-label="Assistant accounts">{assistants.map(({ name, email }) =>
            <button key={email} type="button" aria-pressed={identifier === email} onClick={() => choose('staff', email)}>{name}</button>)}</div>}
          <label>{role === 'student' ? 'Email or USN' : 'Email'}<input required value={identifier} onChange={event => { setIdentifier(event.target.value); setError('') }} autoComplete="off" spellCheck={false} /></label>
          <label>Demo password<span className="password-field"><input required type={visible ? 'text' : 'password'} value={password} onChange={event => { setPassword(event.target.value); setError('') }} autoComplete="off" /><IconButton icon={visible ? EyeOff : Eye} label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)} /></span></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button primary login-submit">Enter demo workspace <ArrowUpRight size={19} /></button>
        </form>
        <p className="login-note"><LockKeyhole size={14} /> Each role has its own demo login, prefilled for you.</p>
      </div>
      <p className="login-footer">FixTrack <span>·</span> {institution}</p>
    </section>
  </main>
}
