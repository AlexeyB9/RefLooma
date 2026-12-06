import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDownRight, ArrowLeft, ArrowUpRight, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { api } from './api.js'

function useResource(path) {
  const [state, setState] = useState({ path: null })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api(path, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ path, data })
    }).catch(error => {
      if (!controller.signal.aborted) setState({ path, error: error.message })
    })
    return () => controller.abort()
  }, [path, attempt])
  return {
    ...(state.path === path ? state : {}),
    retry() {
      setState({ path: null })
      setAttempt(n => n + 1)
    },
  }
}

function Pending({ resource, loading }) {
  if (!resource.error) return <p className="muted" role="status">{loading}</p>
  return <div className="load-error">
    <p className="error" role="alert">{resource.error}</p>
    <button className="button secondary" type="button" onClick={resource.retry}>Повторить</button>
  </div>
}

export function Library() {
  const resource = useResource('/documents')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useSearchParams()
  const documents = resource.data ?? []
  const products = [...new Set(documents.map(item => item.product))]
  const scope = filters.get('product') ?? ''
  const product = products.includes(scope) ? scope : ''
  const versions = [...new Set(documents.filter(item => item.product === product).map(item => item.version))]
  const requestedVersion = filters.get('version') ?? ''
  const version = versions.includes(requestedVersion) ? requestedVersion : ''
  const parts = query.toLocaleLowerCase('ru').trim().split(/\s+/)
  const items = documents.filter(item =>
    (!product || product === item.product) && (!version || version === item.version) && parts.every(word =>
      (item.title + ' ' + item.tags + ' ' + item.product).toLocaleLowerCase('ru').includes(word)))

  function filterBy(nextProduct, nextVersion = '') {
    const next = new URLSearchParams()
    if (nextProduct) next.set('product', nextProduct)
    if (nextVersion) next.set('version', nextVersion)
    setFilters(next, { replace: true })
  }

  return <>
    <div className="page-heading heading-with-action">
      <div><h1>Документы</h1><p>Локальный корпус, по которому RefLooma подбирает источники.</p></div>
      <Link to="/documents/new" className="button primary"><Plus size={17} />Добавить документ</Link>
    </div>
    {!resource.data ? <Pending resource={resource} loading="Загружаем корпус…" /> : <>
      <div className="library-toolbar">
        <label className="search-field"><Search size={17} aria-hidden="true" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Название или термин" aria-label="Поиск по документам" />
        </label>
        <select value={product} onChange={event => filterBy(event.target.value)} aria-label="Продукт в списке документов">
          <option value="">Все продукты</option>
          {products.map(product => <option key={product}>{product}</option>)}
        </select>
        {(version || versions.length > 1) && <select value={version}
          onChange={event => filterBy(product, event.target.value)} aria-label="Версия в списке документов">
          <option value="">Все версии</option>
          {versions.map(item => <option key={item}>{item}</option>)}
        </select>}
        <span className="muted" role="status">Найдено {items.length} из {documents.length}</span>
      </div>
      {!items.length ? <p className="list-empty">{resource.data.length ? 'По этому запросу ничего не найдено.' : 'Корпус пока пуст. Добавьте первый документ.'}</p> :
        <ul className="library-list" aria-label="Документы корпуса">
          {items.map(item => <li key={item.id}>
            <Link to={'/documents/' + item.id}>
              <span className="doc-title">{item.title}</span>
              <span className="doc-product">{item.product} <small>{item.version}</small></span>
              <span className="doc-count">{item.fragment_count} фр.</span>
              <ArrowDownRight size={17} aria-hidden="true" />
            </Link>
          </li>)}
        </ul>}
    </>}
  </>
}

export function DocumentDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const resource = useResource('/documents/' + id)
  const [confirm, setConfirm] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const item = resource.data

  async function remove() {
    setPending(true)
    setError('')
    try {
      await api('/documents/' + id, { method: 'DELETE' })
      navigate('/documents', { replace: true })
    } catch (issue) {
      setError(issue.message)
      setPending(false)
    }
  }

  return <section className="reader">
    <Link className="back" to="/documents"><ArrowLeft size={17} />Все документы</Link>
    {!item ? <Pending resource={resource} loading="Открываем документ…" /> : <>
      <div className="page-heading">
        <h1>{item.title}</h1>
        <p>{item.product} · {item.version}</p>
      </div>
      <div className="reader-body">{item.body.split(/\n\s*\n/).map((part, index) => <p key={index}>{part}</p>)}</div>
      <div className="reader-actions">
        <a className="button secondary" href={item.url} target="_blank" rel="noreferrer">Первоисточник <ArrowUpRight size={16} /></a>
        <Link className="button secondary" to={'/documents/' + id + '/edit'}><Pencil size={16} />Редактировать</Link>
        {!confirm && <button className="button quiet" type="button" onClick={() => setConfirm(true)}>
          <Trash2 size={16} />Удалить
        </button>}
      </div>
      {confirm && <div className="confirmation">
        <h2>Удалить документ из корпуса?</h2>
        <p>Его фрагменты исчезнут из поиска.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="reader-actions">
          <button type="button" className="button secondary" disabled={pending} onClick={() => setConfirm(false)}>Отмена</button>
          <button type="button" className="button danger" disabled={pending} onClick={remove}>Удалить документ</button>
        </div>
      </div>}
    </>}
  </section>
}

const initial = { title: '', product: '', version: '', url: '', tags: '', body: '' }

function Editor({ item }) {
  const [draft, setDraft] = useState(() => Object.fromEntries(
    Object.keys(initial).map(key => [key, item?.[key] ?? initial[key]])))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  function field(key) {
    return {
      value: draft[key],
      onChange: event => setDraft(current => ({ ...current, [key]: event.target.value })),
    }
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const saved = await api('/documents' + (item ? '/' + item.id : ''), {
        method: item ? 'PUT' : 'POST',
        body: draft,
      })
      navigate('/documents/' + saved.id, { replace: true })
    } catch (issue) {
      setError(issue.message)
      setSaving(false)
    }
  }

  return <form className="document-form" onSubmit={save} aria-busy={saving}>
    <label>Название<input required minLength={2} maxLength={160} {...field('title')} /></label>
    <div className="form-pair">
      <label>Продукт<input required maxLength={60} placeholder="PostgreSQL" {...field('product')} /></label>
      <label>Версия<input required maxLength={50} placeholder="18" {...field('version')} /></label>
    </div>
    <label>Ссылка на источник<input type="url" required placeholder="https://…" {...field('url')} /></label>
    <label>Ключевые слова <small>необязательно</small><input maxLength={280} {...field('tags')} /></label>
    <label>Текст документа<textarea rows={8} required minLength={30} maxLength={18000} {...field('body')} /></label>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="reader-actions">
      <button className="button primary" type="submit" disabled={saving}>{saving ? 'Сохраняем и индексируем…' : 'Сохранить документ'}</button>
      <Link className="button quiet" to={item ? '/documents/' + item.id : '/documents'}>Отмена</Link>
    </div>
  </form>
}

export function DocumentForm({ edit = false }) {
  const { id } = useParams()
  const resource = useResource(edit ? '/documents/' + id : null)
  return <section>
    <Link className="back" to={edit ? '/documents/' + id : '/documents'}><ArrowLeft size={17} />{edit ? 'К документу' : 'Все документы'}</Link>
    <div className="page-heading">
      <h1>{edit ? 'Редактировать документ' : 'Добавить документ'}</h1>
      <p>После сохранения RefLooma разделит текст на фрагменты и обновит поиск.</p>
    </div>
    {edit && !resource.data ? <Pending resource={resource} loading="Загружаем документ…" /> : <Editor key={id ?? 'new'} item={resource.data} />}
  </section>
}
