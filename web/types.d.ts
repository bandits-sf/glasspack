// Made by web/build.mjs from the C++ headers and web/types.d.ts.
export type EngineName = 'ENGINES'
export type Place = 'outside' | 'inside' | 'tunnel'
export type Part = 'exhaust' | 'intake' | 'block' | 'air'

/** Physical dimensions of an engine. */
export interface Dimensions {
  ENGINE: never
}
/** The car around the engine: weight, gears, limiter, crackle. */
export interface Driving {
  DRIVING: never
}
export interface Cylinder {
  CYLINDER: never
}
export interface CarRecord {
  id: string
  name: string
  engine: Dimensions
  cylinders: Cylinder[]
  driving: Driving
  /** Loudness of each part and peak torque by sample rate, unboosted: without the turbo or supercharger, if it has one. Leave it out for a new engine and it is measured. */
  levels?: Record<string, Record<'exhaust' | 'intake' | 'block' | 'air' | 'torque', number> & { unboosted?: number }>
}
/** A name, a whole record, or a base with any field changed: { base: 'v8', litres: 6.2 } */
export type Car = EngineName | CarRecord | ({ base?: EngineName; cylinders?: Cylinder[] } & Partial<Dimensions> & Partial<Driving>)

export interface State {
  rpm: number
  /** m/s */
  speed: number
  /** 0 is neutral */
  gear: number
  throttle: number
  brake: number
  /** Torque as a share of the engine's best. Negative while it brakes the car. */
  load: number
  /** False while the spark or fuel is cut. */
  firing: boolean
  running: 'off' | 'starting' | 'running'
  limiter: boolean
  /** On the second set of cams, for an engine that has one. */
  cam: boolean
  /** Crank angle, 0 to 720 degrees. Of a rotary the angle of the shaft, 0 to 1080. */
  angle: number
  /** Strongest exhaust burst since the last report, 0 to 1. */
  pop: number
  /** Pressure behind the throttle in bar, for a gauge. Below 0 is vacuum. Only a turbo or supercharger gets it well above. */
  boost: number
  automatic: boolean
  redline: number
}
export interface Engine {
  /** Connect this to your mixer, panner or context.destination. */
  readonly output: AudioWorkletNode
  /** Newest report, about 45 times a second. */
  state: State
  onstate: ((state: State) => void) | null
  start(): void
  stop(): void
  /** The library moves the car: clutch, gears, idle, limiter, weight. What you leave out stays as it was. */
  drive(input?: { throttle?: number; brake?: number; gear?: number | 'auto' }): void
  /** One gear up (1) or down (-1). Turns the automatic gearbox off. */
  shift(by: 1 | -1): void
  /** Your game moves the car. Call it every frame. speed in m/s, gear 0 for neutral. */
  follow(input: { rpm: number; throttle: number; speed?: number; gear?: number }): void
  /** Swaps in another engine with a short fade. It starts switched off. With keep, a running built-in car drives on with
   * the new engine at the same road speed. False if a later change overtook this one. */
  change(car: Car, options?: { seed?: number; keep?: boolean }): Promise<boolean>
  /** Where the listener is. */
  place: Place
  /** Which parts are heard. */
  parts: Part[]
  destroy(): void
}
/** The audio context must run at 44100 or 48000 Hz. */
export function createEngine(context: BaseAudioContext, car?: Car, options?: { seed?: number }): Promise<Engine>
/** Runs an engine silently and reports on it. loudness in dB, cost as a share of one processor core. */
export function check(car?: Car, rate?: 44100 | 48000): Promise<{ ok: boolean; loudness: { idle: number; pull: number; lift: number }; peak: number; topRpm: number; running: string; cost: number }>
export const cars: Record<EngineName, CarRecord>
export const fields: Record<'engine' | 'cylinder' | 'driving', { name: string; unit: string; low: number; high: number; note: string }[]>
