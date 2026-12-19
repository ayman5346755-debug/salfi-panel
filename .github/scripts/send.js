const TOKEN = process.env.ACCESS_TOKEN;
const TITLE = process.env.TITLE || 'سلفي';
const BODY = process.env.BODY || '';
const TOPIC = (process.env.TOPIC || '').trim();
const PROJECT = 'salfi-store';
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

async function devices() {
  const out = [];
  let pageToken = '';
  do {
    const url = `${FS}/devices?pageSize=300${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
    if (!r.ok) { console.log('devices read failed', r.status, await r.text()); break; }
    const j = await r.json();
    for (const d of j.documents || []) {
      const f = d.fields || {};
      const t = f.token && f.token.stringValue;
      if (t) out.push({ id: d.name.split('/').pop(), token: t });
    }
    pageToken = j.nextPageToken || '';
  } while (pageToken);
  return out;
}

async function send(target) {
  const msg = { notification: { title: TITLE, body: BODY }, data: { title: TITLE, body: BODY } };
  if (target.topic) msg.topic = target.topic; else msg.token = target.token;
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: msg })
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, err: j.error && j.error.status };
}

async function drop(id) {
  await fetch(`${FS}/devices/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${TOKEN}` } });
}

const targets = [];
if (TOPIC) targets.push({ topic: '/topics/' + TOPIC });
else targets.push(...(await devices()));

let ok = 0, bad = 0;
for (const t of targets) {
  const res = await send(t);
  if (res.ok) ok++;
  else {
    bad++;
    console.log('failed', t.id || t.topic, res.status, res.err);
    if (res.err === 'NOT_FOUND' && t.id) await drop(t.id);
  }
}
console.log(JSON.stringify({ targets: targets.length, ok, bad }));
if (targets.length === 0) { console.log('no devices registered'); process.exit(0); }
if (ok === 0 && bad > 0) { console.log('FCM_SEND_FAILED all targets'); process.exit(1); }
