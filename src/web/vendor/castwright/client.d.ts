export declare const PROTOCOL_VERSION: 1;
export declare const DEFAULT_URL: string;
type Errs = string[] | void | Promise<string[] | void>;
export interface ClientOptions {
  url?: string;
  project: string;
  engine?: string;
  engineVersion?: string;
  runtimeVersion?: string;
  capabilities?: string[];
  reconnectMs?: number;
  onPatch?: (files: { path: string; json: any }[]) => Errs;
  onReload?: (scope: "all" | { kind: "ability"; id: string }) => Errs;
  onCast?: (body: { abilityId: string; target: "dummy" | "aim" }) => Errs;
  onStatus?: (s: "connecting" | "open" | "closed") => void;
  WebSocketImpl?: unknown;
}
export declare class CastwrightClient {
  constructor(opts: ClientOptions);
  connect(): this;
  close(): void;
  telemetry(events: { t: number; abilityId: string; kind: "hit" | "dmg" | "cue"; value?: number; cue?: string }[]): void;
}
