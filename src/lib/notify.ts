/** Browsers only show the permission prompt from a tap, so the first Start asks. */
export function askToNotify() {
  if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
}

/** shortcut: only rings while Daymark is open somewhere; a closed app or locked phone needs web push. */
export async function notify(title: string, body: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options = { body, tag: "daymark-timer", icon: "/icons/daymark-192.png" };
  // Android only allows notifications through the service worker.
  const worker = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (worker) await worker.showNotification(title, options); else new Notification(title, options);
}
