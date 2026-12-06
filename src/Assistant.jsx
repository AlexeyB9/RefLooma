import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowRight, ArrowUpLeft, ArrowUpRight, Bookmark, BookOpen, CircleCheck } from 'lucide-react'
import { AnswerText } from './AnswerText.jsx'
import { collectScopes, CorpusGuide, ReadingShelf, scopeLabel } from './CorpusGuide.jsx'
import { api } from './api.js'

const examples = {
  answer: [
    { document: 'pg-explain', question: 'Чем EXPLAIN ANALYZE отличается от EXPLAIN?' },
    { document: 'code-launch', question: 'Как запустить сборку перед отладкой в VS Code?' },
  ],
  diagnostic: [
    { document: 'pg-connection', question: 'PostgreSQL отвечает Connection refused. Что проверить?' },
    { document: 'code-launch', question: 'VS Code не находит задачу preLaunchTask. Что проверить?' },
  ],
}

export function Assistant({ workspace, setWorkspace, cloud, user }) {
  const { question, scope, mode, result } = workspace
  const [corpus, setCorpus] = useState(null)
  const [corpusError, setCorpusError] = useState(false)
  const [selected, setSelected] = useState(0)
  const [trace, setTrace] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(null)
  const [saving, setSaving] = useState(false)
  const controller = useRef(null)
  const textarea = useRef(null)
  const excerpt = useRef(null)
  const sources = result?.sources ?? []
  const source = sources[selected]
  const documents = corpus ?? []
  const scopes = collectScopes(documents)
  const pendingScope = !corpus && scope ? JSON.parse(scope) : null
  const activeScope = pendingScope || scopes.some(item => item.key === scope) ? scope : ''
  const suggestions = examples[mode].filter(example => documents.some(item => item.id === example.document))

  useEffect(() => {
    const attempt = new AbortController()
    api('/documents', { signal: attempt.signal }).then(setCorpus).catch(() => {
      if (!attempt.signal.aborted) setCorpusError(true)
    })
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
    const [product, version] = activeScope ? JSON.parse(activeScope) : ['', '']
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
      setTrace(0)
      update({ result: reply })
    } catch (issue) {
      if (!request.signal.aborted) setError(issue.message)
    } finally {
      if (!request.signal.aborted) setBusy(false)
    }
  }

  function chooseSource(index, scroll) {
    setSelected(index)
    setTrace(value => value + 1)
    if (scroll && window.matchMedia('(max-width: 860px)').matches) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      requestAnimationFrame(() => excerpt.current?.scrollIntoView({
        block: 'start', behavior: reduceMotion ? 'instant' : 'smooth',
      }))
    }
  }

  function chooseExample(example) {
    const document = documents.find(item => item.id === example.document)
    update({ question: example.question, scope: JSON.stringify([document.product, document.version]) })
    textarea.current?.focus()
  }

  async function save() {
    if (saving || !result || !user) return
    setSaving(true)
    setError('')
    try {
      const { question: query, answer, sources: citations, mode: answerMode } = result
      const { error: issue } = await cloud.from('saved_answers')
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
      <section className="workbench" aria-labelledby="assistant-title">
        <div className="workbench-main">
          <div className="page-heading assistant-intro">
            <h1 id="assistant-title">Вопрос к документации</h1>
            <p>Спросите о настройке инструмента или вставьте сообщение об ошибке. RefLooma подберёт фрагменты справки и укажет источники в ответе.</p>
          </div>
          <form className="composer" onSubmit={ask} aria-busy={busy}>
            <div className="composer-top">
              <div className="mode-toggle" role="group" aria-label="Режим запроса">
                <button type="button" aria-pressed={mode === 'answer'} onClick={() => update({ mode: 'answer' })}>Вопрос</button>
                <button type="button" aria-pressed={mode === 'diagnostic'} onClick={() => update({ mode: 'diagnostic' })}>Разбор ошибки</button>
              </div>
              <select aria-label="Документация для поиска" value={activeScope} onChange={event => update({ scope: event.target.value })}>
                <option value="">Вся документация</option>
                {pendingScope && <option value={scope}>{scopeLabel(...pendingScope)}</option>}
                {scopes.map(({ key, product, version }) => <option key={key} value={key}>{scopeLabel(product, version)}</option>)}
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
          {error && <p className="error" role="alert">{error}</p>}
          {!busy && result && <article className="answer" aria-labelledby="answer-title">
            <div className="answer-heading">
              <h2 id="answer-title">{result.status === 'excerpts' ? 'Фрагменты из базы' : 'Ответ'}</h2>
              {result.status !== 'insufficient' && <span>{sources.length} {sources.length === 1 ? 'источник' : 'источника'}</span>}
            </div>
            <p className="question-copy">{result.question}</p>
            <AnswerText content={result.answer} sourceCount={sources.length} renderCitation={number =>
              <button type="button" className="citation" aria-label={'Показать источник ' + number}
                aria-pressed={selected === number - 1} onClick={() => chooseSource(number - 1, true)}>{number}</button>
            } />
            {result.status !== 'insufficient' && <div className="answer-actions">
              {user ? <button className="button secondary" type="button" disabled={saving || saved === result} onClick={save}>
                {saved === result ? <CircleCheck size={17} /> : <Bookmark size={17} />}
                {saved === result ? 'Сохранено в журнале' : saving ? 'Сохраняем…' : 'Сохранить в журнал'}
              </button> : cloud && <Link className="button secondary" to="/login" state={{ returnTo: '/' }}><Bookmark size={17} />Войти и сохранить</Link>}
            </div>}
          </article>}
        </div>
        {result || busy ? <aside className="source-panel" aria-labelledby="evidence-title">
          <div className="source-header"><BookOpen size={19} aria-hidden="true" />
            <h2 id="evidence-title">{busy ? 'Поиск по корпусу' : 'Источники'}</h2>
          </div>
          {busy ? <div className="source-empty" role="status">
            <span className="search-thread" aria-hidden="true"><i /><i /><i /></span>
            <p>Подбираем фрагменты и готовим ответ.</p>
          </div> : source ? <>
              <ol className="source-list">
                {sources.map((item, index) => <li key={item.document_id}>
                  <button type="button" aria-pressed={index === selected} onClick={() => chooseSource(index, false)}>
                    <span className="source-number">{index + 1}</span>
                    <span><strong>{item.title}</strong><small>{scopeLabel(item.product, item.version)}</small></span>
                    <ArrowDownRight size={16} aria-hidden="true" />
                  </button>
                </li>)}
              </ol>
              <div ref={excerpt} className="source-excerpt" aria-live="polite">
                <span key={source.document_id + ':' + trace} className="source-thread" aria-hidden="true" />
                <h3>Фрагмент {selected + 1}</h3>
                <p>{source.excerpt}</p>
                <div className="excerpt-links">
                  <a href={source.url} target="_blank" rel="noreferrer">Первоисточник <ArrowUpRight size={14} aria-hidden="true" /></a>
                  <Link to={'/documents/' + source.document_id}>В корпусе <ArrowRight size={14} aria-hidden="true" /></Link>
                </div>
              </div>
            </> : <div className="source-empty">
              <p>Подходящие фрагменты пока не найдены.</p>
              <Link to="/documents">Открыть корпус <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>}
        </aside> : <div className="workbench-rail">
          <CorpusGuide scopes={scopes} loading={!corpus && !corpusError} error={corpusError} />
          {suggestions.length > 0 && <section className="examples" aria-labelledby="example-title">
            <h2 id="example-title">{mode === 'diagnostic' ? 'Примеры ошибок' : 'Примеры вопросов'}</h2>
            <ul className="example-list">
              {suggestions.map(example => <li key={example.document}>
                <button type="button" onClick={() => chooseExample(example)}>
                  <ArrowUpLeft size={17} aria-hidden="true" />{example.question}
                </button>
              </li>)}
            </ul>
          </section>}
        </div>}
      </section>
      {!busy && !result && <ReadingShelf documents={documents} />}
    </>
  )
}
