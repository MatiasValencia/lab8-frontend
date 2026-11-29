export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'https://laboratorio6.onrender.com'
).replace(/\/+$/, '')

async function sendApiRequest(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init.headers,
    },
  })

  if (!response.ok) {
    const body = await response.text()
    const details = body.trim().startsWith('<') ? '' : body.slice(0, 300)
    throw new Error(
      details
        ? `La API respondió con estado ${response.status}: ${details}`
        : `La API respondió con estado ${response.status}`,
    )
  }

  return response
}

export async function requestJson<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await sendApiRequest(path, init)
  return response.json() as Promise<T>
}

export async function requestApi(
  path: string,
  init?: RequestInit,
): Promise<void> {
  await sendApiRequest(path, init)
}
