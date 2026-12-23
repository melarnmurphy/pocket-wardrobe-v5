/**
 * Reminders are offered after the first wear is logged, once per browser, whatever the
 * answer. These helpers hold that rule so it can be tested without the form around it.
 */

const PROMPTED_FLAG = "gw.notificationPermissionPrompted";

/**
 * True only when it is appropriate to show the notification-permission
 * dialog: the user has not already been asked (in this browser, ever,
 * regardless of how they answered), the Notification API exists, and the
 * browser has not already resolved the permission one way or the other.
 */
export function shouldPromptForNotificationPermission(): boolean {
  if (typeof window === "undefined") return false;

  try {
    if (window.localStorage.getItem(PROMPTED_FLAG) === "1") return false;
  } catch {
    // Treat an inaccessible localStorage (e.g. Safari with site data blocked)
    // as "flag not set", because the safer default is to show the dialog.
  }

  if (typeof window.Notification === "undefined") return false;
  if (window.Notification.permission !== "default") return false;

  return true;
}

/**
 * Records that the user has been asked, so the dialog never appears again
 * in this browser. It is called on both "turn on" and "not now", unlike the
 * photo-library permission dialog, which only records an allow.
 */
export function markNotificationPermissionPrompted(): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(PROMPTED_FLAG, "1");
  } catch {
    // Best-effort persistence only; a thrown write just means the dialog
    // may show again next session, which is safe.
  }
}
