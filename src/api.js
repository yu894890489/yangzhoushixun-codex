export async function api(path, { method = 'GET', body } = {}) {
  const form = body instanceof FormData
  const response = await fetch('/api' + path, {
    method,
    headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || result === null) {
    const error = new Error(result?.error || '服务暂时不可用，请稍后重试。')
    error.status = response.status
    throw error
  }
  return result
}

export function localDate(value) {
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai' }).format(new Date(value))
}
