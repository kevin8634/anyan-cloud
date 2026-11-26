// Castwright 最小 mock（开发期自检用；仓库里没有 Castwright CLI 时代替 `cw export` / `cw serve`）。不是编辑器，只实现游戏接入要用到的那一小块：
//   node arena/cw_mock_serve.mjs export <项目目录> <输出目录> [--locale zh]   → <输出目录>/bundle.json（规格 §3.1：format/formatVersion、abilities(+displayName)、timelines、strings、
//                                                                                vfx{runtime, modules, programs, hitFeel{presets, abilities}, beats{abilities}}）
//   node arena/cw_mock_serve.mjs serve <项目目录> [--port 47615] [--http 47616]  → ws://127.0.0.1:47615（协议 v1：hello / patch / ack / reload / ping·pong）
//                                                                                http://127.0.0.1:47616/bundle.json?locale=zh（对 Origin null / localhost 开放跨源）、PUT /api/file（写文件并推 patch）
// 只监听 127.0.0.1，零依赖（WebSocket 帧手写）。预设表：测试数据不用预设名，presets 给空表；用到未知预设名时 feel 只含片段里写了的字段（与游戏读取层同一规则）。
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, watch } from 'fs';
import { join, resolve } from 'path';
import { createServer } from 'http';
import { createHash } from 'crypto';

const readJson = p => JSON.parse(readFileSync(p, 'utf8'));
const list = (dir, sub) => (existsSync(join(dir, sub)) ? readdirSync(join(dir, sub)).filter(f => f.endsWith('.json')).sort().map(f => readJson(join(dir, sub, f))) : []);

/** hitFeel 合并（与 src/core/SkillFeel.ts mergeFeel 同规则的精简版：预设 ← 片段 params；内置缺省全关） */
const DEF = () => ({ preset: null, trigger: 'always', target: -1, intensity: 1, hitStop: { attacker: 0, victim: 0, speed: 0.03, curve: 'hold', bloom: 0.08 },
  shake: { preset: 'none', amp: 0, freq: 1, decay: 5, dur: 0, dir: 'random', falloffNear: 10, falloffFar: 30 }, flash: { color: '#ffffff', strength: 0, dur: 0 },
  knockback: { distance: 0, height: 0, dur: 0, curve: 'easeOut' }, reaction: 'none', slowmo: { scale: 1, dur: 0, ease: 0, when: 'always' },
  blur: { radial: 0, chroma: 0, dur: 0 }, rumble: { strong: 0, weak: 0, dur: 0 }, sound: '' });
const SHAKE = { none: [0, 0], light: [0.12, 0.25], mid: [0.17, 0.28], heavy: [0.32, 0.45] };
function merge(base, p) {
  const f = JSON.parse(JSON.stringify(base));
  for (const [k, v] of Object.entries(p ?? {})) {
    if (k === 'beat') continue;
    if (v && typeof v === 'object' && f[k] && typeof f[k] === 'object') {
      Object.assign(f[k], v);
      if (k === 'shake' && v.preset && SHAKE[v.preset]) { if (v.amp === undefined) f.shake.amp = SHAKE[v.preset][0]; if (v.dur === undefined) f.shake.dur = SHAKE[v.preset][1]; }
    } else if (k in f) f[k] = v;
  }
  return f;
}
const BEAT = b => (b && typeof b.at === 'number' ? { at: b.at, judge: b.judge === true, align: b.align ?? 'snap', maxStretch: b.maxStretch ?? 0.15, tolerance: b.tolerance ?? 'normal' } : null);

export function exportBundle(dir, locale = 'zh') {
  const project = readJson(join(dir, 'castwright.json'));
  const timelines = list(dir, 'timelines');
  const strings = {};
  for (const s of list(dir, 'strings')) strings[s.locale] = s.entries;
  const tl = new Map(timelines.map(t => [t.id, t]));
  const presets = {};
  const abilities = list(dir, 'abilities').map(a => {
    const name = a.name ?? `ability.${a.id}.name`;
    return { ...a, ...(locale ? { displayName: strings[locale]?.[name] ?? a.id, description: strings[locale]?.[`ability.${a.id}.desc`] ?? '' } : {}) };
  });
  const programs = {}, hfa = {}, beats = {}, modules = new Set();
  for (const t of timelines) for (const tr of t.tracks) for (const c of tr.clips) if (c.module && c.module !== 'hitFeel') modules.add(c.module);
  for (const a of abilities) {
    const id = (a.timeline ?? '').replace(/^timeline\./, '');
    const t = tl.get(id); if (!t) continue;
    programs[a.id] = id;
    const hits = t.tracks.filter(tr => tr.kind === 'hit').flatMap(tr => tr.clips).filter(c => c.module === 'hitFeel').sort((x, y) => x.start - y.start);
    hfa[a.id] = hits.map((c, i) => {
      const base = c.params?.preset && presets[c.params.preset] ? merge(DEF(), presets[c.params.preset]) : DEF();
      const seg = { segment: i, time: c.start, dur: c.dur ?? 0, ...(c.ref ? { ref: c.ref } : {}), feel: merge(base, c.params) };
      const b = BEAT(c.params?.beat); if (b) seg.beat = b;
      return seg;
    });
    const marks = [];
    for (const tr of t.tracks) tr.clips.forEach((c, i) => { const b = BEAT(c.params?.beat); if (b) marks.push({ track: tr.kind, clip: i, ...b }); });
    if (marks.length) beats[a.id] = marks.sort((x, y) => x.at - y.at);
  }
  return { format: 'castwright.bundle', formatVersion: 1, project, ...(locale ? { locale } : {}), abilities, effects: [], modifiers: [], timelines, cues: [], units: [], tuning: [], strings,
    vfx: { runtime: 'vfx-three', runtimeVersion: '0.1.0', modules: [...modules].sort(), programs, hitFeel: { presets, abilities: hfa }, beats: { abilities: beats } } };
}

// ---------------------------------------------------------------- 最小 WebSocket（RFC 6455 文本帧）
function wsAccept(req, socket, onMsg) {
  const key = req.headers['sec-websocket-key'];
  socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}`, '', ''].join('\r\n'));
  let buf = Buffer.alloc(0);
  const c = {
    send(obj) { const p = Buffer.from(JSON.stringify(obj)); const h = p.length < 126 ? Buffer.from([0x81, p.length]) : p.length < 65536 ? Buffer.from([0x81, 126, p.length >> 8, p.length & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(p.length), 2); return b; })(); if (!socket.destroyed) socket.write(Buffer.concat([h, p])); },
    closed: false,
  };
  socket.on('data', d => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const op = buf[0] & 15; let len = buf[1] & 127, o = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); o = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); o = 10; }
      const masked = buf[1] & 128; const mk = masked ? buf.subarray(o, o + 4) : null; if (masked) o += 4;
      if (buf.length < o + len) return;
      const p = Buffer.from(buf.subarray(o, o + len)); if (mk) for (let i = 0; i < p.length; i++) p[i] ^= mk[i & 3];
      buf = buf.subarray(o + len);
      if (op === 8) { c.closed = true; socket.end(); return; }
      if (op === 9) { socket.write(Buffer.from([0x8a, 0])); continue; }
      if (op === 1) { try { onMsg(JSON.parse(p.toString('utf8')), c); } catch { /* 坏消息忽略 */ } }
    }
  });
  socket.on('close', () => { c.closed = true; });
  socket.on('error', () => { c.closed = true; });
  return c;
}

export function serve(dir, { port = 47615, http = 47616, log = console.log } = {}) {
  dir = resolve(dir);
  const clients = new Set();
  const acks = [];
  let seq = 0;
  const msg = (type, body) => ({ v: 1, type, id: `s${Date.now().toString(36)}${(++seq).toString(36)}`, body });
  const push = (files) => { const m = msg('patch', { files }); for (const c of clients) c.send(m); log(`patch → ${clients.size} 个游戏：${files.map(f => f.path).join(', ')}`); return m.id; };
  const onMsg = (m, c) => {
    if (m?.v !== 1) return;
    if (m.type === 'hello') { log(`hello ${JSON.stringify(m.body)}`); }
    else if (m.type === 'ack') { acks.push({ at: Date.now(), ...m.body }); log(`ack ${JSON.stringify(m.body)}`); }
    else if (m.type === 'ping') c.send(msg('pong', {}));
  };
  const wss = createServer((_, res) => { res.writeHead(426); res.end(); });
  wss.on('upgrade', (req, socket) => { const c = wsAccept(req, socket, onMsg); clients.add(c); socket.on('close', () => clients.delete(c)); });
  const hb = setInterval(() => { for (const c of clients) c.send(msg('ping', {})); }, 2000);
  const cors = (req, res) => { const o = req.headers.origin; if (!o || o === 'null' || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) res.setHeader('Access-Control-Allow-Origin', o || '*'); };
  const hs = createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/bundle.json' && req.method === 'GET') { cors(req, res); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(exportBundle(dir, u.searchParams.get('locale') ?? 'zh'))); return; }
    if (u.pathname === '/api/file' && req.method === 'PUT') {   // 编辑器同款接口：{ path, json } → 写文件 → 推 patch（不开放跨源）
      let b = ''; req.on('data', d => { b += d; }); req.on('end', () => {
        try { const { path, json } = JSON.parse(b); if (!/^(abilities|timelines|strings)\/[a-z0-9_]+\.json$/.test(path)) throw new Error('path'); writeFileSync(join(dir, path), JSON.stringify(json, null, 2) + '\n'); quiet.add(path); const id = push([{ path, json }]); res.end(JSON.stringify({ ok: true, id })); }
        catch (e) { res.writeHead(400); res.end(String(e)); }
      });
      return;
    }
    if (u.pathname === '/api/acks') { res.end(JSON.stringify(acks)); return; }
    res.writeHead(404); res.end();
  });
  // 手改项目文件也推（60 ms 去抖；PUT 已推过的跳过一次）
  const quiet = new Set(), pend = new Map();
  const watchers = ['abilities', 'timelines', 'strings'].filter(s => existsSync(join(dir, s))).map(s => watch(join(dir, s), (_, f) => {
    if (!f?.endsWith('.json')) return; const path = `${s}/${f}`;
    clearTimeout(pend.get(path)); pend.set(path, setTimeout(() => { if (quiet.delete(path)) return; try { push([{ path, json: readJson(join(dir, path)) }]); } catch { /* 写到一半 */ } }, 60));
  }));
  wss.listen(port, '127.0.0.1'); hs.listen(http, '127.0.0.1');
  log(`mock serve ${dir}  ws://127.0.0.1:${port}  http://127.0.0.1:${http}/bundle.json`);
  return { push, acks, clients, close() { clearInterval(hb); watchers.forEach(w => w.close()); for (const c of clients) c.send({ v: 1, type: 'bye', id: 'x', body: {} }); wss.close(); hs.close(); wss.closeAllConnections?.(); hs.closeAllConnections?.(); } };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const [cmd, dir, out] = process.argv.slice(2);
  const opt = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  if (cmd === 'export' && dir && out) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'bundle.json'), JSON.stringify(exportBundle(dir, opt('--locale') ?? 'zh'), null, 2)); console.log(join(out, 'bundle.json')); }
  else if (cmd === 'serve' && dir) serve(dir, { port: +(opt('--port') ?? 47615), http: +(opt('--http') ?? 47616) });
  else { console.log('用法：node arena/cw_mock_serve.mjs export <项目> <输出目录> | serve <项目> [--port 47615] [--http 47616]'); process.exit(1); }
}
