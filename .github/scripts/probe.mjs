const [t] = await (await fetch("http://localhost:9333/json")).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
ws.onopen = () =>
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: process.argv[2], returnByValue: true } }));
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id === 1) console.log("PROBE", JSON.stringify(d.result.result?.value ?? d.result)), process.exit(0);
};
setTimeout(() => process.exit(1), 8000);
