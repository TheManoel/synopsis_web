/** Asks once for the browser's permission to notify (from a click: browsers require a gesture). */
export function askNotifyPermission() {
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission()
}
