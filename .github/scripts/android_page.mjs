/* global fetch, WebSocket, console, process, setTimeout */
// Prints the words and labels on the page the test app is showing, read over
// Chrome DevTools (forwarded to port 9333 by android_screenshots.sh).
const script = `document.body.innerText + "\\n" +
  [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).join("\\n")`;
const [page] = await (await fetch("http://localhost:9333/json")).json();
const ws = new WebSocket(page.webSocketDebuggerUrl);
ws.onopen = () =>
  ws.send(
    JSON.stringify({
      id: 1,
      method: "Runtime.evaluate",
      params: { expression: script, returnByValue: true },
    }),
  );
ws.onmessage = (m) => {
  const reply = JSON.parse(m.data);
  if (reply.id !== 1) return;
  console.log(reply.result.result.value);
  process.exit(0);
};
setTimeout(() => process.exit(1), 5000);
