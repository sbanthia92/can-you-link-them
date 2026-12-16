/* global process, Buffer, fetch, console */
/**
 * Sends the daily "Today's puzzle is ready" push to phones where it is 9 AM
 * and the puzzle isn't done yet. Run every hour by .github/workflows/push.yml.
 *
 * Env: APNS_KEY_P8, APNS_KEY_ID, APPLE_TEAM_ID (Apple), PUSH_SECRET (our Worker).
 * Apple needs HTTP/2, which Cloudflare Workers can't send, so this runs in Actions.
 */
import { connect } from "node:http2";
import { createPrivateKey, sign } from "node:crypto";

const API = process.env.PUSH_API ?? "https://fiveasidelink.com/api/push/";
const TOPIC = "com.fiveasidelink.app";
const { APNS_KEY_P8, APNS_KEY_ID, APPLE_TEAM_ID, PUSH_SECRET } = process.env;
for (const [k, v] of Object.entries({ APNS_KEY_P8, APNS_KEY_ID, APPLE_TEAM_ID, PUSH_SECRET }))
  if (!v) throw new Error(`Missing ${k}`);

const b64url = (b) => Buffer.from(b).toString("base64url");

/** Apple's provider token: a JWT signed with the .p8 key (ES256). */
function appleJwt(keyP8, keyId, teamId, now = Date.now()) {
  const head = b64url(JSON.stringify({ alg: "ES256", kid: keyId }));
  const claims = b64url(JSON.stringify({ iss: teamId, iat: Math.floor(now / 1000) }));
  const sig = sign("sha256", Buffer.from(`${head}.${claims}`), {
    key: createPrivateKey(keyP8),
    dsaEncoding: "ieee-p1363",
  });
  return `${head}.${claims}.${b64url(sig)}`;
}

const auth = { authorization: `Bearer ${PUSH_SECRET}` };
const due = await fetch(API + "due", { headers: auth });
if (!due.ok) throw new Error(`due: HTTP ${due.status}`);
const { tokens } = await due.json();
console.log(`${tokens.length} phones due`);
if (tokens.length === 0) process.exit(0);

const jwt = appleJwt(APNS_KEY_P8, APNS_KEY_ID, APPLE_TEAM_ID);
const payload = JSON.stringify({
  aps: {
    alert: { title: "Five-a-Side Link", body: "Today's puzzle is ready. Can you link them?" },
    sound: "default",
  },
});
const client = connect("https://api.push.apple.com");
const send = (token) =>
  new Promise((resolve) => {
    const req = client.request({
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${jwt}`,
      "apns-topic": TOPIC,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(Math.floor(Date.now() / 1000) + 6 * 3600),
      "content-type": "application/json",
    });
    let status = 0;
    let body = "";
    req.on("response", (h) => (status = Number(h[":status"])));
    req.on("data", (d) => (body += d));
    req.on("end", () => resolve({ token, status, body }));
    req.on("error", (e) => resolve({ token, status: 0, body: String(e) }));
    req.end(payload);
  });

const results = [];
for (let i = 0; i < tokens.length; i += 50)
  results.push(...(await Promise.all(tokens.slice(i, i + 50).map(send))));
client.close();

const sent = results.filter((r) => r.status === 200).map((r) => r.token);
// 410 = the app was removed; 400 BadDeviceToken = a token from another environment
const bad = results
  .filter((r) => r.status === 410 || (r.status === 400 && /BadDeviceToken/.test(r.body)))
  .map((r) => r.token);
for (const r of results.filter((r) => r.status !== 200))
  console.log(`failed ${r.token.slice(0, 8)}…: ${r.status} ${r.body}`);
const done = await fetch(API + "sent", {
  method: "POST",
  headers: { ...auth, "content-type": "application/json" },
  body: JSON.stringify({ sent, bad }),
});
console.log(`sent ${sent.length}, removed ${bad.length}, marked: HTTP ${done.status}`);
