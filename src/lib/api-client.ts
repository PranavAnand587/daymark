export async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("You’re offline. Reconnect to continue.");
  const response = await fetch(url, {
    ...init,
    headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  if (response.status === 401) {
    window.dispatchEvent(new Event("daymark:unauthorized"));
    throw new Error("Your session has ended. Sign in again.");
  }
  const payload = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? `Request failed (${response.status}).`);
  return payload;
}
