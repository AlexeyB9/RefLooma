import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowRight, ArrowUpRight, Bookmark, BookOpen, CircleCheck } from 'lucide-react'
import { api } from './api.js'

const examples = {
  answer: ['Чем EXPLAIN ANALYZE отличается от EXPLAIN?', 'Как запустить сборку перед отладкой в VS Code?'],
  diagnostic: ['PostgreSQL отвечает Connection refused. Что проверить?', 'VS Code не находит задачу preLaunchTask. Что проверить?'],
}

function scopeLabel(product, version) {
  return version === 'Актуальная справка' ? product : product + ' · ' + version
}

function AnswerText({ content, count, active, onCitation }) {
  const parts = content.replace(/^#{1,4} +/gm, '').split(/(\[\d+\]|\*\*[^*\n]+\*\*)/g)
  return <div className="answer-text">
    {parts.map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
      const citation = /^\[(\d+)\]$/.exec(part)
      if (citation && Number(citation[1]) <= count && Number(citation[1]) > 0) {
        const number = Number(citation[1])
        return <button key={index} type="button" className="citation" aria-label={'Показать источник ' + number}
          aria-pressed={active === number - 1} onClick={() => onCitation(number - 1)}>{number}</button>
      }
      return <span key={index}>{part}</span>
    })}
  </div>
}

export function Assistant({ workspace, setWorkspace, cloud, user }) {
  const { question, scope, mode, result } = workspace
  const [corpus, setCorpus] = useState([])
  const [selected, setSelected] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(null)
  const [saving, setSaving] = useState(false)
  const controller = useRef(null)
  const textarea = useRef(null)
  const evidence = useRef(null)
  const sources = result?.sources ?? []
  const source = sources[selected]
  const scopes = [...new Set(corpus.map(item => JSON.stringify([item.product, item.version])))]

  useEffect(() => {
    const attempt = new AbortController()
    api('/documents', { signal: attempt.signal }).then(setCorpus).catch(() => {})
    return () => {
      attempt.abort()
      controller.current?.abort()
    }
  }, [])

  function update(patch) {
    setWorkspace(current => ({ ...current, ...patch }))
  }

  async function ask(event) {
    event.preventDefault()
    if (busy || question.trim().length < 4) return
    const [product, version] = scope ? JSON.parse(scope) : ['', '']
    const request = new AbortController()
    controller.current = request
    setError('')
    setSaved(null)
    setBusy(true)
    try {
      const reply = await api('/ask', {
        method: 'POST', body: { question, product, version, mode }, signal: request.signal,
      })
      setSelected(0)
      update({ result: reply })
    } catch (issue) {
      if (!request.signal.aborted) setError(issue.message)
    } finally {
      if (!request.signal.aborted) setBusy(false)
    }
  }

  function chooseSource(index, scroll) {
    setSelected(index)
    if (scroll && window.matchMedia('(max-width: 860px)').matches) {
      evidence.current?.scrollIntoView({ block: 'start' })
    }
  }

  async function save() {
    if (saving || !result || !user) return
    setSaving(true)
    setError('')
    try {
      const { question: query, answer, sources: citations, mode: answerMode } = result
      const { error: issue } = await cloud.from('svod_saved_answers')
        .insert({ question: query, answer, sources: citations, mode: answerMode })
      if (issue) throw issue
      setSaved(result)
    } catch {
      setError('Не удалось сохранить ответ в журнале. Проверьте соединение и повторите попытку.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <h1>Вопрос к документации</h1>
        <p>Спросите о PostgreSQL или VS Code. Источники ответа можно открыть рядом.</p>
      </div>
      <div className="workbench">
        <div className="workbench-main">
          <form className="composer" onSubmit={ask} aria-busy={busy}>
            <div className="composer-top">
              <div className="mode-toggle" role="group" aria-label="Режим запроса">
                <button type="button" aria-pressed={mode === 'answer'} onClick={() => update({ mode: 'answer' })}>Вопрос</button>
                <button type="button" aria-pressed={mode === 'diagnostic'} onClick={() => update({ mode: 'diagnostic' })}>Разбор ошибки</button>
              </div>
              <select aria-label="Документация для поиска" value={scope} onChange={event => update({ scope: event.target.value })}>
                <option value="">Вся документация</option>
                {scopes.map(key => <option key={key} value={key}>{scopeLabel(...JSON.parse(key))}</option>)}
              </select>
            </div>
            <label htmlFor="question" className="sr-only">Вопрос по документации</label>
            <textarea id="question" ref={textarea} minLength={4} maxLength={1500} required
              value={question} onChange={event => update({ question: event.target.value })}
              onKeyDown={event => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                  event.preventDefault()
                  event.currentTarget.form.requestSubmit()
                }
              }}
              placeholder={mode === 'diagnostic' ? 'Вставьте сообщение об ошибке и укажите продукт…' : 'Например, когда PostgreSQL выбирает индекс?'} />
            <div className="composer-bottom">
              <span className="muted shortcut">Ctrl + Enter</span>
              <button className="button primary" type="submit" disabled={busy || question.trim().length < 4}>
                {busy ? 'Ищем и готовим ответ…' : 'Задать вопрос'}<ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          </form>
          {!result && !busy && <div className="examples">
            <span>Попробуйте</span>
            {examples[mode].map(example => <button key={example} type="button" onClick={() => {
              update({ question: example })
              textarea.current?.focus()
            }}>{example}<ArrowUpRight size={15} aria-hidden="true" /></button>)}
          </div>}
          {error && <p className="error" role="alert">{error}</p>}
          {busy && <p className="run-status" role="status"><span className="pulse" />Ищем подходящие фрагменты…</p>}
          {!busy && result && <article className="answer" aria-labelledby="answer-title">
            <div className="answer-heading">
              <h2 id="answer-title">{result.status === 'excerpts' ? 'Фрагменты из базы' : 'Ответ'}</h2>
              {result.status !== 'insufficient' && <span>{sources.length} {sources.length === 1 ? 'источник' : 'источника'}</span>}
            </div>
            <p className="question-copy">{result.question}</p>
            <AnswerText content={result.answer} count={sources.length} active={selected} onCitation={index => chooseSource(index, true)} />
            {result.status !== 'insufficient' && <div className="answer-actions">
              {user ? <button className="button secondary" type="button" disabled={saving || saved === result} onClick={save}>
                {saved === result ? <CircleCheck size={17} /> : <Bookmark size={17} />}
                {saved === result ? 'Сохранено в журнале' : saving ? 'Сохраняем…' : 'Сохранить в журнал'}
              </button> : cloud && <Link className="button secondary" to="/login" state={{ returnTo: '/' }}><Bookmark size={17} />Войти и сохранить</Link>}
            </div>}
          </article>}
        </div>
        <aside className="source-panel" ref={evidence} aria-labelledby="evidence-title">
          <div className="source-header"><BookOpen size={19} aria-hidden="true" /><h2 id="evidence-title">Источники</h2></div>
          {source ? <>
            <ol className="source-list">
              {sources.map((item, index) => <li key={item.document_id}>
                <button type="button" aria-pressed={index === selected} onClick={() => chooseSource(index, false)}>
                  <span className="source-number">{String(index + 1).padStart(2, '0')}</span>
                  <span><strong>{item.title}</strong><small>{scopeLabel(item.product, item.version)}</small></span>
                  <ArrowDownRight size={16} aria-hidden="true" />
                </button>
              </li>)}
            </ol>
            <div key={source.document_id} className="source-excerpt" aria-live="polite">
              <h3>Фрагмент {selected + 1}</h3>
              <p>{source.excerpt}</p>
              <div className="excerpt-links">
                <a href={source.url} target="_blank" rel="noreferrer">Первоисточник <ArrowUpRight size={14} /></a>
                <Link to={'/documents/' + source.document_id}>В корпусе <ArrowRight size={14} /></Link>
              </div>
            </div>
          </> : <div className="source-empty">
            <p>{result ? 'Подходящие фрагменты пока не найдены.' : 'Здесь появятся фрагменты, использованные для ответа.'}</p>
            <Link to="/documents">Открыть корпус <ArrowRight size={15} /></Link>
          </div>}
        </aside>
      </div>
    </>
  )
}
