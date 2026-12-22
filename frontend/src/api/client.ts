/** On a bad connection a request can hang for minutes. After this many milliseconds it has failed. */
const TIMEOUT = 15_000

export class ApiError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`The API answered with ${status}`)
    this.status = status
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const timeout = AbortSignal.timeout(TIMEOUT)
  const response = await fetch(`/api/v1${path}`, {
    ...options,
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  if (!response.ok) throw new ApiError(response.status)
  return response.json()
}
