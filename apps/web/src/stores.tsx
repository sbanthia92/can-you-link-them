/** Links to the phone apps, on the website only. */
import { Icon } from "./icons";

export const APP_STORE = "https://apps.apple.com/app/five-a-side-link/id6847486384";
/** Set to https://play.google.com/store/apps/details?id=com.fiveasidelink.app once it's live. */
export const GOOGLE_PLAY: string | null = null;

export interface StoreLink {
  label: string;
  /** As in "Free on ...". */
  store: string;
  href: string;
}

/**
 * The stores worth showing on this device: its own on a phone, every one on a computer.
 * A store with no link yet is left out.
 */
export function storeLinks(device: string, googlePlay = GOOGLE_PLAY): StoreLink[] {
  const android = /Android/i.test(device);
  const apple = /iPhone|iPad|iPod/i.test(device);
  const links: StoreLink[] = [];
  if (!android)
    links.push({ label: "Get the iPhone app", store: "the App Store", href: APP_STORE });
  if (!apple && googlePlay)
    links.push({ label: "Get the Android app", store: "Google Play", href: googlePlay });
  return links;
}

export function StoreLinks({ links = storeLinks(navigator.userAgent) }: { links?: StoreLink[] }) {
  if (links.length === 0) return null;
  return (
    <div className="stores">
      {links.map(({ label, store, href }) => (
        <a key={href} href={href} target="_blank" rel="noreferrer">
          <img src="./icons/icon-192.png" alt="" width={44} height={44} />
          <span>
            <b>{label}</b>
            <span className="small">Free on {store}</span>
          </span>
          <Icon name="next" size={20} />
        </a>
      ))}
    </div>
  );
}
