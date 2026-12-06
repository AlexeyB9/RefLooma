import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowRight, BookOpen } from 'lucide-react'

const featuredIds = ['pg-explain', 'code-launch', 'pg-connection', 'code-settings']
const plural = new Intl.PluralRules('ru')
const documentForms = { one: 'документ', few: 'документа', many: 'документов' }
const fragmentForms = { one: 'фрагмент', few: 'фрагмента', many: 'фрагментов' }

function counted(count, forms) {
  return count + ' ' + forms[plural.select(count)]
}

export function scopeLabel(product, version) {
  return version === 'Актуальная справка' ? product : product + ' · ' + version
}

export function collectScopes(documents) {
  const scopes = new Map()
  for (const { product, version, fragment_count } of documents) {
    const key = JSON.stringify([product, version])
    const scope = scopes.get(key) ?? { key, product, version, count: 0, fragments: 0 }
    scope.count += 1
    scope.fragments += fragment_count
    scopes.set(key, scope)
  }
  return [...scopes.values()]
}

export function CorpusGuide({ scopes, loading, error }) {
  const count = scopes.reduce((sum, scope) => sum + scope.count, 0)
  const fragments = scopes.reduce((sum, scope) => sum + scope.fragments, 0)

  return <aside className="corpus-guide" aria-labelledby="corpus-title">
    <div className="corpus-guide-heading">
      <BookOpen size={19} aria-hidden="true" />
      <h2 id="corpus-title">Корпус поиска</h2>
    </div>
    {loading ? <p className="corpus-summary" role="status">Загружаем документы…</p> : count > 0 ? <>
      <p className="corpus-summary">{counted(count, documentForms)} · {counted(fragments, fragmentForms)}</p>
      <ul className="corpus-scopes">
        {scopes.slice(0, 4).map(scope => <li key={scope.key}>
          <Link to={'/documents?' + new URLSearchParams({ product: scope.product, version: scope.version })}>
            <span className="scope-node" aria-hidden="true" />
            <span><strong>{scopeLabel(scope.product, scope.version)}</strong><small>{counted(scope.count, documentForms)}</small></span>
            <ArrowDownRight size={17} aria-hidden="true" />
          </Link>
        </li>)}
      </ul>
      {scopes.length > 4 && <Link className="guide-link" to="/documents">Все документы <ArrowRight size={16} aria-hidden="true" /></Link>}
    </> : <>
      <p className="corpus-summary">{error ? 'Корпус временно недоступен.' : 'Добавьте документы, по которым будет искать помощник.'}</p>
      <Link className="guide-link" to="/documents">Открыть документы <ArrowRight size={16} aria-hidden="true" /></Link>
    </>}
  </aside>
}

export function ReadingShelf({ documents }) {
  const byId = new Map(documents.map(item => [item.id, item]))
  const featured = featuredIds.map(id => byId.get(id)).filter(Boolean)
  const rest = documents.filter(item => !featuredIds.includes(item.id))
  const items = [...featured, ...rest].slice(0, 4)
  if (!items.length) return null

  return <section className="reading-shelf" aria-labelledby="reading-title">
    <div className="reading-heading">
      <h2 id="reading-title">Из документации</h2>
      <Link to="/documents">Весь корпус <ArrowRight size={17} aria-hidden="true" /></Link>
    </div>
    <ul className="reading-list">
      {items.map(item => <li key={item.id}>
        <Link to={'/documents/' + item.id}>
          <span>
            <strong>{item.title}</strong>
            <small>{scopeLabel(item.product, item.version)} · {counted(item.fragment_count, fragmentForms)}</small>
          </span>
          <ArrowDownRight size={18} aria-hidden="true" />
        </Link>
      </li>)}
    </ul>
  </section>
}
