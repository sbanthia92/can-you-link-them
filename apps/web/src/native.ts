/**
 * The native layer of the iPhone and Android apps (Capacitor). On the website every function
 * here does nothing or falls back to the browser, so the game code stays the same.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Preferences } from "@capacitor/preferences";
import { Share } from "@capacitor/share";
import type { WidgetData } from "./widget";

/** The iPhone app's own Swift plugin (ios/App/App/FslNativePlugin.swift): iCloud sync and the widget. */
interface FslNative {
  cloudGetAll(): Promise<{ values: Record<string, string> }>;
  cloudSet(o: { key: string; value: string | null }): Promise<void>;
  setWidget(o: { json: string }): Promise<void>;
}
const Native = registerPlugin<FslNative>("FslNative");

export const SITE = "https://fiveasidelink.com/";

export const isApp = (): boolean => Capacitor.isNativePlatform();
const isIphone = (): boolean => Capacitor.getPlatform() === "ios";

/** Where a player's saved data is kept, besides the device itself. */
export type Backup = "icloud" | "google" | null;
/** iPhone: synced with iCloud. Android: the phone's own backup (res/xml/data_extraction_rules.xml). */
export const backup = (): Backup => (!isApp() ? null : isIphone() ? "icloud" : "google");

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

const RESULTS = "fsl:results";
const GAME = /^cylt:game:(\d+)$/;
/** iCloud keeps only the last few games, to stay well under its 1,024-key limit. */
const CLOUD_GAMES = 7;

const parse = (s: string | undefined): unknown => {
  try {
    return s === undefined ? undefined : JSON.parse(s);
  } catch {
    return undefined;
  }
};
const isObj = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);

/**
 * Joins this phone's saved data with what iCloud has (from another device, or
 * a phone the app was deleted from). Results are combined; for a game, a
 * finished one beats one still being played; anything else this phone has wins.
 */
export function mergeSaved(
  local: Record<string, string>,
  cloud: Record<string, string>,
): Record<string, string> {
  const out = { ...local };
  for (const [k, v] of Object.entries(cloud)) {
    if (!SAVED.test(k)) continue;
    if (k === RESULTS) {
      const a = parse(local[k]);
      const b = parse(v);
      if (isObj(b)) out[k] = JSON.stringify({ ...b, ...(isObj(a) ? a : {}) });
    } else if (GAME.test(k) && local[k] !== undefined) {
      const a = parse(local[k]);
      const b = parse(v);
      if (isObj(a) && isObj(b) && a.status === "playing" && b.status !== "playing") out[k] = v;
    } else if (local[k] === undefined) out[k] = v;
  }
  return out;
}

/** Game keys too old to keep in iCloud (all but the newest few). */
export function oldGameKeys(keys: string[], keep = CLOUD_GAMES): string[] {
  const games = keys
    .map((k) => [k, GAME.exec(k)?.[1]] as const)
    .filter((x): x is readonly [string, string] => x[1] !== undefined)
    .sort((a, b) => Number(b[1]) - Number(a[1]));
  return games.slice(keep).map(([k]) => k);
}

/** On the web: the browser's storage. In the app: native storage, synced with iCloud on iPhone. */
export async function openStore(): Promise<SyncStore> {
  if (!isApp()) return localStorage;
  const { keys } = await Preferences.keys();
  const local: Record<string, string> = {};
  await Promise.all(
    keys
      .filter((k) => SAVED.test(k))
      .map(async (k) => {
        const { value } = await Preferences.get({ key: k });
        if (value !== null) local[k] = value;
      }),
  );
  const cloud = isIphone()
    ? await Native.cloudGetAll().then(
        (r) => r.values ?? {},
        () => null,
      )
    : null;
  const initial = cloud ? mergeSaved(local, cloud) : local;
  if (cloud) {
    for (const [k, v] of Object.entries(initial)) {
      if (local[k] !== v) void Preferences.set({ key: k, value: v });
      if (cloud[k] !== v && (!GAME.test(k) || !oldGameKeys(Object.keys(initial)).includes(k)))
        void Native.cloudSet({ key: k, value: v }).catch(() => {});
    }
    for (const k of oldGameKeys(Object.keys(cloud)))
      void Native.cloudSet({ key: k, value: null }).catch(() => {});
  }
  return memoryStore(initial, (key, value) => {
    void (value === null ? Preferences.remove({ key }) : Preferences.set({ key, value }));
    if (cloud) void Native.cloudSet({ key, value }).catch(() => {});
  });
}

/** iPhone app only: hands the Home Screen widget its streak and last 7 days. */
export async function updateWidget(data: WidgetData): Promise<void> {
  if (!isIphone()) return;
  await Native.setWidget({ json: JSON.stringify(data) }).catch(() => {});
}

/** The phone's share sheet in the app; null on the web (the caller falls back). */
export async function nativeShare(text: string): Promise<"shared" | "failed" | null> {
  if (!isApp()) return null;
  try {
    await Share.share({ text });
    return "shared";
  } catch {
    return "failed";
  }
}

/**
 * A short buzz when a submit is checked: success for a win, error for a broken link, and a
 * light tick each time the referee decides on a pair.
 */
export function buzz(kind: "won" | "wrong" | "tick"): void {
  if (!isApp()) return;
  if (kind === "tick") {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    return;
  }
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

/**
 * App only: turn the 9 AM reminder on or off. It is set day by day for the
 * next two weeks (refreshed each time the app opens), skipping today once
 * today's puzzle is done. Returns whether it is on.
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
  if (!on) return false;
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== "granted") return false;
  await LocalNotifications.schedule({
    notifications: reminderTimes(now, playedToday).map((at, i) => ({
      id: REMINDER_IDS[i]!,
      title: "Today's puzzle is ready ⚽",
      body: "Can you link them? Tap to play.",
      schedule: { at, allowWhileIdle: true },
    })),
  });
  return true;
}
