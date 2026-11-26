// @castwright/runtime-web 游戏侧客户端（纯 JS，浏览器和 Node ≥ 22 通用，零依赖）。
// 用法：
//   const cw = new CastwrightClient({
//     project: "darkrock", engine: "web", runtimeVersion: "0.1.0",
//     onPatch(files) { /* 应用改动；返回错误字符串数组或不返回 */ },
//     onReload(scope) {}, onCast({ abilityId, target }) {},
//     onStatus(s) { /* "connecting" | "open" | "closed" */ },
//   });
//   cw.connect();  cw.telemetry([{ t, abilityId, kind: "dmg", value: 50 }]);

export const PROTOCOL_VERSION = 1;
export const DEFAULT_URL = "ws://127.0.0.1:47615";

let seq = 0;
const newId = () => `c${Date.now().toString(36)}${(++seq).toString(36)}`;

export class CastwrightClient {
  /**
   * @param {{
   *   url?: string, project: string, engine?: string, engineVersion?: string, runtimeVersion?: string,
   *   capabilities?: string[], reconnectMs?: number,
   *   onPatch?: (files: {path: string, json: any}[]) => (string[] | void | Promise<string[] | void>),
   *   onReload?: (scope: any) => (string[] | void | Promise<string[] | void>),
   *   onCast?: (body: {abilityId: string, target: string}) => (string[] | void | Promise<string[] | void>),
   *   onStatus?: (s: "connecting" | "open" | "closed") => void,
   *   WebSocketImpl?: any,
   * }} opts
   */
  constructor(opts) {
    this.opts = { url: DEFAULT_URL, engine: "web", runtimeVersion: "0.1.0", capabilities: ["patch", "reload", "cast", "telemetry"], reconnectMs: 1000, ...opts };
    this.ws = null;
    this.stopped = false;
  }

  connect() {
    this.stopped = false;
    const WS = this.opts.WebSocketImpl ?? globalThis.WebSocket;
    this.opts.onStatus?.("connecting");
    const ws = new WS(this.opts.url);
    this.ws = ws;
    ws.onopen = () => {
      this.opts.onStatus?.("open");
      const { engine, engineVersion, project, runtimeVersion, capabilities } = this.opts;
      this.#send("hello", { engine, ...(engineVersion ? { engineVersion } : {}), project, runtimeVersion, capabilities });
    };
    ws.onmessage = ev => this.#onMessage(typeof ev.data === "string" ? ev.data : String(ev.data));
    ws.onclose = () => {
      this.opts.onStatus?.("closed");
      if (!this.stopped) setTimeout(() => this.connect(), this.opts.reconnectMs);
    };
    ws.onerror = () => {};
    return this;
  }

  close() {
    this.stopped = true;
    this.ws?.close();
  }

  /** @param {{t:number, abilityId:string, kind:"hit"|"dmg"|"cue", value?:number, cue?:string}[]} events */
  telemetry(events) {
    this.#send("telemetry", { events });
  }

  #send(type, body, id = newId()) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ v: PROTOCOL_VERSION, type, id, body }));
  }

  async #onMessage(raw) {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || m.v !== PROTOCOL_VERSION) {
      if (m && m.id) this.#send("ack", { id: m.id, ok: false, errors: [`协议版本不支持：${m?.v}`] });
      return;
    }
    const handler = { patch: this.opts.onPatch && (b => this.opts.onPatch(b.files)), reload: this.opts.onReload && (b => this.opts.onReload(b.scope)), cast: this.opts.onCast }[m.type];
    if (m.type === "ping") return this.#send("pong", {});
    if (!["patch", "reload", "cast"].includes(m.type)) return;
    if (!handler) return this.#send("ack", { id: m.id, ok: false, errors: [`游戏未实现 ${m.type}`] });
    try {
      const errors = (await handler(m.body)) || [];
      this.#send("ack", { id: m.id, ok: errors.length === 0, ...(errors.length ? { errors } : {}) });
    } catch (e) {
      this.#send("ack", { id: m.id, ok: false, errors: [String(e && e.message ? e.message : e)] });
    }
  }
}
