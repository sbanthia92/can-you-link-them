/**
 * The iPhone app's native layer (Capacitor). On the website every function
 * here does nothing or falls back to the browser, so the game code stays the same.
 */
import { Capacitor } from "@capacitor/core";
import { Haptics, NotificationType } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Preferences } from "@capacitor/preferences";
import { PushNotifications } from "@capacitor/push-notifications";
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
/** Reminder ids: one notification per day, so today's can be dropped once played. */
const REMINDER_IDS = Array.from({ length: 14 }, (_, i) => 100 + i);

/**
 * The next reminder times, one a day at hour:minute local time, for `days`
 * days. Today is left out if it has been played or the time has passed.
 */
export function reminderTimes(
  now: Date,
  playedToday: boolean,
  days = REMINDER_IDS.length,
  hour = 9,
  minute = 0,
): Date[] {
  const out: Date[] = [];
  for (let i = 0; out.length < days; i++) {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, minute);
    if (i === 0 && (playedToday || t <= now)) continue;
    out.push(t);
  }
  return out;
}

/** Where the app tells the server about its push reminder. */
export const PUSH_API = `${SITE}api/push/`;
const PUSH_TOKEN = "fsl:push-token";

/** Today's local date as YYYY-MM-DD. */
const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** What the app sends when it registers: token, minutes ahead of UTC, last played day. */
export function registration(token: string, now: Date, playedToday: boolean) {
  return { token, offset: -now.getTimezoneOffset(), played: playedToday ? localDay(now) : null };
}

/** Ask iOS for this phone's push token (resolves null if it fails or takes too long). */
async function pushToken(): Promise<string | null> {
  const perm = await PushNotifications.requestPermissions();
  if (perm.receive !== "granted") return null;
  return new Promise((resolve) => {
    const done = (t: string | null) => {
      clearTimeout(timer);
      void PushNotifications.removeAllListeners();
      resolve(t);
    };
    const timer = setTimeout(() => done(null), 15_000);
    void PushNotifications.addListener("registration", (t) => done(t.value));
    void PushNotifications.addListener("registrationError", () => done(null));
    void PushNotifications.register();
  });
}

async function postPush(path: string, body: unknown): Promise<boolean> {
  try {
    const r = await fetch(PUSH_API + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** The on-phone 9 AM reminder, used only if push can't be set up. */
async function localReminder(playedToday: boolean, now: Date): Promise<boolean> {
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== "granted") return false;
  await LocalNotifications.schedule({
    notifications: reminderTimes(now, playedToday).map((at, i) => ({
      id: REMINDER_IDS[i]!,
      title: "Five-a-Side Link",
      body: "Today's puzzle is ready. Can you link them?",
      schedule: { at, allowWhileIdle: true },
    })),
  });
  return true;
}

/**
 * App only: turn the 9 AM reminder on or off. It is a push from our server,
 * sent only on days the puzzle isn't done yet; the app re-registers each time
 * it opens or a puzzle ends, so the server knows the last day played. If push
 * can't be set up, it falls back to a reminder scheduled on the phone.
 * Returns whether it is on.
 */
export async function setReminder(
  on: boolean,
  playedToday = false,
  now = new Date(),
): Promise<boolean> {
  if (!isApp()) return false;
  await LocalNotifications.cancel({
    notifications: [REMINDER_ID, ...REMINDER_IDS].map((id) => ({ id })),
  }).catch(() => {});
  const saved = (await Preferences.get({ key: PUSH_TOKEN }).catch(() => null))?.value ?? null;
  if (!on) {
    if (saved) {
      await postPush("remove", { token: saved });
      await Preferences.remove({ key: PUSH_TOKEN }).catch(() => {});
    }
    await PushNotifications.unregister().catch(() => {});
    return false;
  }
  const token = await pushToken().catch(() => null);
  if (token && (await postPush("register", registration(token, now, playedToday)))) {
    if (token !== saved) await Preferences.set({ key: PUSH_TOKEN, value: token });
    return true;
  }
  return localReminder(playedToday, now);
}
