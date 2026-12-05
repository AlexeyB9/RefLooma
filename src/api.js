export async function api(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch('/api' + path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    signal,
  })
  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof data?.detail === 'string' ? data.detail
      : response.status === 422 ? 'Проверьте значения полей и попробуйте снова.'
        : 'Сервер не смог выполнить запрос. Попробуйте ещё раз.'
    throw new Error(message)
  }
  return data
}
