import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Bookmark, Trash2 } from 'lucide-react'
import { AnswerText } from './AnswerText.jsx'

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' })
const authMessages = {
  invalid_credentials: 'Проверьте почту и пароль.',
  email_not_confirmed: 'Подтвердите почту по ссылке из письма.',
  weak_password: 'Выберите более надёжный пароль.',
  email_address_not_authorized: 'Регистрация по этому адресу недоступна. Используйте почту участника проекта.',
  over_email_send_rate_limit: 'Слишком много запросов на письмо. Попробуйте позже.',
}

export function Account({ cloud, user, authReady, register = false }) {
  const { state } = useLocation()
  const returnTo = state?.returnTo === '/' ? '/' : '/journal'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (busy || !cloud) return
    setBusy(true)
    setFeedback('')
    try {
      const credentials = { email: email.trim(), password }
      const { data, error } = register
        ? await cloud.auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin + '/login' } })
        : await cloud.auth.signInWithPassword(credentials)
      if (error) {
        setFeedback(authMessages[error.code] ?? 'Не удалось завершить вход. Проверьте данные и повторите попытку.')
      } else if (register && !data.session) {
        setPassword('')
        setConfirmed(true)
      }
    } catch {
      setFeedback('Сервис входа временно недоступен. Попробуйте снова.')
    } finally {
      setBusy(false)
    }
  }

  if (user) return <Navigate to={returnTo} replace />
  return <section className="account-page">
    <div className="page-heading">
      <h1>{register ? 'Создать аккаунт' : 'Вход в RefLooma'}</h1>
      <p>Сохраняйте ответы и возвращайтесь к исходным фрагментам с другого устройства.</p>
    </div>
    <form className="account-form" onSubmit={submit} aria-busy={busy}>
      {!cloud && <p className="error" role="alert">Облачный журнал пока не подключён.</p>}
      {confirmed ? <p role="status">Подтвердите адрес по ссылке из письма, затем войдите.</p> : <>
        <label>Электронная почта<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>
        <label>Пароль<input type="password" autoComplete={register ? 'new-password' : 'current-password'}
          minLength={register ? 8 : undefined} required value={password} onChange={event => setPassword(event.target.value)} /></label>
        {register && <p className="muted">Не менее 8 символов.</p>}
        {feedback && <p className="error" role="alert">{feedback}</p>}
        <button className="button primary" type="submit" disabled={busy || !cloud || !authReady}>
          {busy ? 'Проверяем…' : register ? 'Зарегистрироваться' : 'Войти'}<ArrowRight size={17} />
        </button>
      </>}
      <p className="account-switch">{register ? 'Уже есть аккаунт?' : 'Первый раз здесь?'}{' '}
        <Link to={register ? '/login' : '/register'} state={{ returnTo }}>{register ? 'Войти' : 'Создать аккаунт'}</Link>
      </p>
    </form>
  </section>
}

export function Journal({ cloud, user, authReady }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [deleting, setDeleting] = useState('')
  const [pending, setPending] = useState(false)
  const uid = user?.id

  useEffect(() => {
    if (!cloud || !uid) return
    const controller = new AbortController()
    cloud.from('saved_answers').select('id,question,answer,sources,created_at')
      .order('created_at', { ascending: false }).abortSignal(controller.signal).then(({ data, error: issue }) => {
        if (controller.signal.aborted) return
        if (issue) setError('Не удалось открыть журнал. Повторите загрузку.')
        else setList({ uid, data })
      })
    return () => controller.abort()
  }, [cloud, uid, attempt])

  async function remove(id) {
    setPending(true)
    setError('')
    try {
      const { error: issue } = await cloud.from('saved_answers').delete().eq('id', id)
      if (issue) throw issue
      setList(current => current?.uid === uid
        ? { uid, data: current.data.filter(item => item.id !== id) }
        : current)
      setDeleting('')
    } catch {
      setError('Не удалось удалить ответ. Повторите попытку.')
    } finally {
      setPending(false)
    }
  }

  const items = list?.uid === uid ? list?.data : null
  return <>
    <div className="page-heading"><h1>Журнал</h1><p>Ответы, которые вы сохранили вместе с источниками.</p></div>
    {!authReady ? <p role="status">Проверяем вход…</p> : !user ? <div className="journal-empty">
      <Bookmark size={24} aria-hidden="true" />
      <p>{cloud ? 'Войдите, чтобы открыть личный журнал.' : 'Облачный журнал пока не подключён.'}</p>
      {cloud && <Link className="button primary" to="/login" state={{ returnTo: '/journal' }}>Войти <ArrowRight size={17} /></Link>}
    </div> : <>
      {error && <div className="load-error"><p className="error" role="alert">{error}</p>
        {!items && <button className="button secondary" type="button" onClick={() => { setError(''); setAttempt(n => n + 1) }}>Повторить</button>}
      </div>}
      {!items && !error && <p role="status">Загружаем журнал…</p>}
      {items?.length === 0 && <div className="journal-empty">
        <Bookmark size={24} aria-hidden="true" /><p>Сохраните первый ответ в помощнике.</p>
        <Link className="button secondary" to="/">К помощнику <ArrowRight size={16} /></Link>
      </div>}
      {items?.length > 0 && <ul className="journal-list" aria-label="Сохранённые ответы">
        {items.map(item => <li key={item.id}>
          <details>
            <summary><strong>{item.question}</strong><time dateTime={item.created_at}>{dateFormat.format(new Date(item.created_at))}</time></summary>
            <AnswerText content={item.answer} sourceCount={item.sources.length} renderCitation={number =>
              <a className="citation" href={`#saved-source-${item.id}-${number}`}
                aria-label={'Показать источник ' + number}>{number}</a>
            } />
            <ol className="journal-sources" aria-label="Источники ответа">{item.sources.map((source, index) => <li
              key={index} id={`saved-source-${item.id}-${index + 1}`}>
              <h3>{typeof source?.title === 'string' ? source.title : 'Источник ' + (index + 1)}</h3>
              {typeof source?.excerpt === 'string' && <p>{source.excerpt}</p>}
              {typeof source?.url === 'string' && /^https?:\/\//i.test(source.url) &&
                <a href={source.url} target="_blank" rel="noreferrer">Первоисточник <ArrowUpRight size={14} aria-hidden="true" /></a>}
            </li>)}</ol>
            {deleting === item.id ? <div className="reader-actions">
              <button className="button secondary" type="button" disabled={pending} onClick={() => setDeleting('')}>Отмена</button>
              <button className="button danger" type="button" disabled={pending} onClick={() => remove(item.id)}>Удалить ответ</button>
            </div> : <button className="button quiet" type="button" onClick={() => setDeleting(item.id)}><Trash2 size={16} />Удалить из журнала</button>}
          </details>
        </li>)}
      </ul>}
    </>}
  </>
}
