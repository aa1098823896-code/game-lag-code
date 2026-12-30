/** Game Lag Code · 游戏卡顿反馈口令 | v1. Time values are milliseconds unless specified. */
export as namespace GameLagCode;
export as namespace FrameSlip;
export const version: string;
export type Timing =
  | "input"
  | "logic"
  | "background"
  | "draw"
  | "load"
  | "ui"
  | "fx"
  | "physics"
  | "audio"
  | "io"
  | "script"
  | "gc";
export type Supplement =
  | "startupMs"
  | "loadMs"
  | "inputToSubmitMs"
  | "gpuMs"
  | "displayMs"
  | "processCpuPct"
  | "systemCpuPct"
  | "memoryMiB"
  | "systemHeat"
  | "networkRttMs"
  | "packetLossPct"
  | "audioUnderruns"
  | "qualityDrop"
  | "scalePct"
  | "contextLoss"
  | "queueMs";
export type Costs = Partial<Record<Timing, number>>;
export type Labels = Readonly<Record<number, string>>;
export interface Entry {
  readonly game: string;
  readonly version: string;
  readonly channel: string;
  readonly artifact: string;
  readonly demo?: boolean;
  readonly scenes: Labels;
  readonly actions: Labels;
  readonly profiles: Labels;
  /** [scene, action]. At most 32 entries. */
  readonly routes: ReadonlyArray<readonly number[]>;
  /** [scene, action, profile, rate index]. The second incident can use indices 0–15. */
  readonly presets?: ReadonlyArray<readonly number[]>;
}
export type Book = Readonly<Record<number, Entry>>;
export interface GameEntry {
  readonly scenes: Readonly<Record<number, number>>;
  readonly actions: Readonly<Record<number, number>>;
  readonly profiles: Readonly<Record<number, number>>;
  readonly routes: Entry["routes"];
  readonly presets?: Entry["presets"];
}
export type GameBook = Readonly<Record<number, GameEntry>>;
export interface Context {
  scene?: number;
  action?: number;
  profile?: number;
  /** Actual target in frames/second. Use 0 for unknown. */
  hz?: number;
  menu?: boolean;
  lost?: boolean;
  thermal?: number;
  pressure?: boolean;
}
export interface Options {
  release: number;
  os?: number;
  ram?: number;
  book?: Book | GameBook;
  strict?: boolean;
  hz?: number;
  capacity?: number;
  historyMs?: number;
  /** Keep severe highlights during this play session, enabled by default. */
  sessionHighlights?: boolean;
  /** Replay the latest suffix of an independently maintained session. */
  sessionSource?: SessionTracker;
  document?: object | null;
  debugFrames?: boolean;
  onError?: (error: Error) => void;
}
interface PointBase {
  scene: number;
  profile: number;
  /** Protocol index, not a raw frame rate. See rate(hz). */
  rate: number;
}
export interface Baseline extends PointBase {
  kind: "base";
  fps: number;
  seconds?: number;
}
export interface Hitch extends PointBase {
  kind: "hitch";
  action: number;
  part: number;
  cost: number;
  gap: number;
  hits: number;
  /** Seconds of active gameplay since this interval ended. */
  age: number;
}
export interface Slow extends PointBase {
  kind: "slow";
  action: number;
  part: number;
  cost: number;
  fps: number;
  /** Seconds. */ span: number;
  /** Percentage, 0–100. */ share: number;
}
export type Point = Baseline | Hitch | Slow;
export type DecodedHitch = Omit<Hitch, "scene" | "action" | "age"> & {
  scene: number | null;
  action: number | null;
  age: number | null;
  preset?: number;
  route?: number;
  compact?: true;
  recent?: true;
};
interface Header {
  release: number;
  os: number;
  ram: number;
}
export interface Summary extends Header {
  points: readonly Point[];
}
export interface Decoded extends Header {
  format: 1;
  type: 0 | 1 | 2 | 3;
  code: string;
  known: boolean;
  points: (Baseline | DecodedHitch | Slow)[];
}
export interface Scan {
  rows: (Decoded & { copies: number })[];
  repeat: number;
  errors: { at: number; message: string }[];
}
export interface Observation {
  field: Supplement;
  value: number;
  receivedAgoMs: number;
  index: number | null;
}
export interface FrameContext extends Required<Omit<Context, "hz">> {
  rate: number;
}
export interface Details {
  before: number[];
  after: number[];
  at: number;
}
export type LocalHitch = Hitch &
  FrameContext & { index: number; score: number; local: Details; costs: number[]; overlap?: boolean };
export type LocalSlow = Slow &
  FrameContext & {
    index: number;
    start: number;
    end: number;
    slowN: number;
    frames: number;
    age: number;
    score: number;
    excessPerSecond: number;
    peak: number;
    peakIndex: number;
    means: number[];
    local: Details;
    overlap?: boolean;
  };
export type Scene = FrameContext & { frames: number; span: number; slow: number; peak: number };
interface HighlightLocation {
  sequence: number;
  archived: boolean;
  age: number;
  score: number;
  index: null;
  local: null;
  overlap?: boolean;
}
export type SessionHitch = FrameContext & HighlightLocation & Hitch & { costs: number[] };
export type SessionSlow = FrameContext &
  HighlightLocation &
  Slow & {
    frames: number;
    slowN: number;
    peak: number;
    /** Gap above which a peak in this run is treated as a separate hitch. */
    isolateMs: number;
    means: number[];
  };
export interface SessionReport {
  frames: number;
  activeMs: number;
  spikes: SessionHitch[];
  runs: SessionSlow[];
}
export interface SessionTracker {
  readonly bytes: number;
  readonly sequence: number;
  readonly activeMs: number;
  interval(ms: number, context?: Context, costs?: Costs): void;
  pause(): void;
  reset(): void;
}
export interface LocalReport {
  session: SessionReport | null;
  bytes: number;
  historyMs: number;
  clipped: boolean;
  frames: number;
  ms: number;
  fps: number;
  known: number;
  slowCount: number;
  segments: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  maxAt: FrameContext;
  slowest: (FrameContext & { frames: number; age: number }) | null;
  independent: number;
  scenes: Scene[];
  selected: (
    | (Baseline & Scene)
    | LocalHitch
    | LocalSlow
    | ((SessionHitch | SessionSlow) & { archived: true })
  )[];
  runs: LocalSlow[];
  spikes: LocalHitch[];
  observations: Observation[];
  browserFrames?: { start: number; ms: number; blocking: number; scriptMs: number; layoutMs: number }[];
}
export interface Snapshot {
  code: string;
  raw: Summary;
  local: LocalReport;
}
export interface ManualField {
  hidden: boolean;
  value: string;
  readOnly: boolean;
  focus?: () => void;
  select?: () => void;
  setSelectionRange?: (start: number, end: number) => void;
}
export interface CopyOptions {
  field?: ManualField;
  writeText?: (code: string) => void | Promise<void>;
}
export interface CopyResult {
  copied: boolean;
  code: string;
}
export interface Monitor {
  readonly bytes: number;
  readonly sequence: number;
  readonly status: "ok" | "incomplete";
  begin(nowMs: number, context?: Context): void;
  cost(field: Timing | number, ms: number): void;
  input(action: number, ms: number): void;
  interval(ms: number, context?: Context, costs?: Costs): void;
  pause(activeUntilMs?: number): void;
  observe(field: Supplement, value: number, completedFrame?: number): boolean;
  snapshot(): Snapshot;
  code(): string;
  copy(options?: CopyOptions): Promise<CopyResult>;
  reset(): void;
  dispose(): void;
}
export function create(options: Options): Monitor;
export function createSession(options: Pick<Options, "release" | "book" | "hz" | "strict">): SessionTracker;
export function encode(summary: Summary, book?: Book | GameBook, options?: { full?: boolean }): string;
export function decode(code: string, book?: Book): Decoded;
export function scan(text: string, book?: Book): Scan;
export function validateBook<T extends Book>(book: T): T;
export function catalogEntry(book: Book | undefined, id: number): Entry | null;
export function copyCode(code: string, options?: CopyOptions): Promise<CopyResult>;
export function memoryGroup(gb?: number): number;
export function rate(hz: number): number;
export function bound(table: readonly number[], value: number): number | null;
export const fields: readonly Timing[];
export const extras: Readonly<Record<Supplement, number>>;
export const osNames: readonly string[], ramNames: readonly string[], phases: readonly string[];
export const hz: readonly number[],
  ages: readonly number[],
  spans: readonly number[],
  shares: readonly number[],
  gaps: readonly number[],
  costs: readonly number[],
  baseline: readonly number[];
