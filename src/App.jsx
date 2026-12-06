import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { ArrowUpRight, BookOpen, Bookmark, LogOut, MessageSquare, Moon, Sun, UserRound } from 'lucide-react'
import { Assistant } from './Assistant.jsx'
import { DocumentDetail, DocumentForm, Library } from './Documents.jsx'
import { Account, Journal } from './Journal.jsx'

const navigation = [
  { to: '/', label: 'Помощник', icon: MessageSquare },
  { to: '/documents', label: 'Документы', icon: BookOpen },
  { to: '/journal', label: 'Журнал', icon: Bookmark },
]

export default function App({ cloud }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'light')
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(!cloud)
  const [action, setAction] = useState('')
  const [workspace, setWorkspace] = useState({ question: '', scope: '', mode: 'answer', result: null })
  const mainRef = useRef(null)
  const { pathname } = useLocation()
  const isDark = theme === 'dark'

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    const background = getComputedStyle(root).getPropertyValue('--paper').trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background)
  }, [theme])

  useEffect(() => {
    if (!cloud) return
    const { data: { subscription } } = cloud.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setAuthReady(true)
    })
    return () => subscription.unsubscribe()
  }, [cloud])

  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname])

  function toggleTheme() {
    const next = isDark ? 'light' : 'dark'
    setTheme(next)
    try {
      localStorage.setItem('reflooma-theme', next)
    } catch { /* The theme still applies for this page. */ }
  }

  async function signOut() {
    setAction('pending')
    try {
      const { error } = await cloud.auth.signOut({ scope: 'local' })
      if (error) throw error
      setAction('')
    } catch {
      setAction('Не удалось выйти. Повторите попытку.')
    }
  }

  return (
    <>
      <a href="#main" className="skip">Перейти к содержимому</a>
      <header className="topbar">
        <div className="shell topbar-inner">
          <Link className="wordmark" to="/" aria-label="RefLooma — на главную">
            <span className="brand-mark" aria-hidden="true" />RefLooma
          </Link>
          <nav aria-label="Разделы RefLooma">
            {navigation.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end={to === '/'}>
                <Icon size={16} aria-hidden="true" /><span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="topbar-actions">
            <button type="button" className="icon-button theme-toggle" aria-label="Тёмная тема"
              aria-pressed={isDark} title={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'} onClick={toggleTheme}>
              {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
            <div className="account">
              {!authReady ? <span className="muted" role="status">Проверяем вход…</span> : user ? (
                <>
                  <span title={user.email}>{user.email}</span>
                  <button className="icon-button" type="button" onClick={signOut} disabled={action === 'pending'} aria-label="Выйти">
                    <LogOut size={17} aria-hidden="true" />
                  </button>
                </>
              ) : <Link to="/login" state={{ returnTo: pathname }}><UserRound size={16} aria-hidden="true" />Войти</Link>}
              {action && action !== 'pending' && <p className="error" role="alert">{action}</p>}
            </div>
          </div>
        </div>
      </header>
      <main className="shell main" id="main" ref={mainRef} tabIndex={-1}>
        <Routes>
          <Route index element={<Assistant {...{ workspace, setWorkspace, cloud, user }} />} />
          <Route path="/documents" element={<Library />} />
          <Route path="/documents/new" element={<DocumentForm key="new" />} />
          <Route path="/documents/:id/edit" element={<DocumentForm key="edit" edit />} />
          <Route path="/documents/:id" element={<DocumentDetail />} />
          <Route path="/journal" element={<Journal {...{ cloud, user, authReady }} />} />
          <Route path="/login" element={<Account key="login" {...{ cloud, user, authReady }} />} />
          <Route path="/register" element={<Account key="register" register {...{ cloud, user, authReady }} />} />
          <Route path="*" element={<><h1>Страница не найдена</h1><Link to="/">К помощнику</Link></>} />
        </Routes>
      </main>
      <footer className="app-footer">
        <div className="shell footer-inner">
          <div className="footer-identity">
            <Link to="/" className="footer-brand">RefLooma</Link>
            <p>Помощник по технической документации</p>
          </div>
          <nav aria-label="Разделы в подвале">
            <Link to="/documents">Документы</Link>
            <Link to="/journal">Журнал</Link>
          </nav>
          <nav aria-label="Ресурсы проекта">
            <a href="/api/docs" target="_blank" rel="noreferrer">Документация API <ArrowUpRight size={14} aria-hidden="true" /></a>
            <a href="https://github.com/AlexeyB9/RefLooma" target="_blank" rel="noreferrer">Код на GitHub <ArrowUpRight size={14} aria-hidden="true" /></a>
          </nav>
        </div>
      </footer>
    </>
  )
}
