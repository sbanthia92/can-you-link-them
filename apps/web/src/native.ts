/**
 * The iPhone app's native layer (Capacitor). On the website every function
 * here does nothing or falls back to the browser, so the game code stays the same.
 */
import { Capacitor } from "@capacitor/core";
import { Haptics, NotificationType } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Preferences } from "@capacitor/preferences";
import { Share } from "@capacitor/share";

export const SITE = "https://fiveasidelink.com/";

export const isApp = (): boolean => Capacitor.isNativePlatform();

/** Keys the game saves (progress, results, settings). */
const SAVED = /^(fsl:|cylt:)/;

export type SyncStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * A store that reads instantly from memory and writes through to the app's
 * native storage, which iOS doesn't clear the way it can clear a web view's.
 * `load` fills it once at start-up.
 */
export function memoryStore(
  initial: Record<string, string>,
  write: (key: string, value: string | null) => void,
): SyncStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, String(v));
      write(k, String(v));
    },
    removeItem: (k) => {
      data.delete(k);
      write(k, null);
    },
  };
}

/** The game's store: localStorage on the web, native Preferences in the app. */
export async function openStore(): Promise<SyncStore> {
  if (!isApp()) return localStorage;
  const { keys } = await Preferences.keys();
  const initial: Record<string, string> = {};
  await Promise.all(
    keys
      .filter((k) => SAVED.test(k))
      .map(async (k) => {
        const { value } = await Preferences.get({ key: k });
        if (value !== null) initial[k] = value;
      }),
  );
  return memoryStore(initial, (key, value) => {
    void (value === null ? Preferences.remove({ key }) : Preferences.set({ key, value }));
  });
}

/** The iPhone share sheet in the app; null on the web (the caller falls back). */
export async function nativeShare(text: string): Promise<"shared" | "failed" | null> {
  if (!isApp()) return null;
  try {
    await Share.share({ text });
    return "shared";
  } catch {
    return "failed";
  }
}

/** A short buzz when a submit is checked: success for a win, error for a broken link. */
export function buzz(kind: "won" | "wrong"): void {
  if (!isApp()) return;
  void Haptics.notification({
    type: kind === "won" ? NotificationType.Success : NotificationType.Error,
  }).catch(() => {});
}

const REMINDER_ID = 1;

/** Turns the daily reminder on (asking permission) or off. Returns whether it's on. */
export async function setReminder(on: boolean, hour = 9, minute = 0): Promise<boolean> {
  if (!isApp()) return false;
  await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] }).catch(() => {});
  if (!on) return false;
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== "granted") return false;
  await LocalNotifications.schedule({
    notifications: [
      {
        id: REMINDER_ID,
        title: "Five-a-Side Link",
        body: "Today's puzzle is ready. Can you link them?",
        schedule: { on: { hour, minute }, allowWhileIdle: true },
      },
    ],
  });
  return true;
}
