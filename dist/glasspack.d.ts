// Made by web/build.mjs from the C++ headers and web/types.d.ts.
export type EngineName = 'boxer-4-aircooled' | 'boxer-4-even' | 'boxer-4' | 'flat-6-aircooled' | 'flat-6-race' | 'flat-6' | 'inline-4-cam' | 'inline-4-rally' | 'inline-4' | 'inline-6-classic' | 'inline-6-race' | 'inline-6' | 'rotary-2-race' | 'rotary-2' | 'rotary-4-race' | 'v10-highrev' | 'v10-sport' | 'v10-truck' | 'v12-classic' | 'v12-race' | 'v12' | 'v6-oddfire' | 'v6-sport' | 'v6' | 'v8-flat-race' | 'v8-flat-tourer' | 'v8-flat' | 'v8-race' | 'v8-truck' | 'v8'
export type Place = 'outside' | 'inside' | 'tunnel'
export type Part = 'exhaust' | 'intake' | 'block' | 'air'

/** Physical dimensions of an engine. */
export interface Dimensions {
  /** Swept volume. More gas per firing: deeper and stronger pulses, more torque. 0.2 to 12 L. */
  litres: number
  /** Bore over stroke. Wide bores leave room for valves and lower piston speed. 0.7 to 1.6 ratio. */
  boreStroke: number
  /** Rod length over stroke. Slightly changes how gas is pushed out near top centre. 1.3 to 2.4 ratio. */
  rodRatio: number
  /** Compression ratio. Higher gives more torque, cooler exhaust and a harder knock. 7 to 15 ratio. */
  compression: number
  /** Warm idle speed. 300 to 2000 rpm. */
  idleRpm: number
  /** Highest normal speed. 2000 to 12000 rpm. */
  redlineRpm: number
  /** Exhaust valve diameter, each. Larger valves release the blowdown faster: brighter crack. 15 to 60 mm. */
  evMm: number
  /** Exhaust valves per cylinder. 1 to 3 count. */
  evCount: number
  /** Exhaust valve lift. Sets how fast the port opens. 4 to 18 mm. */
  evLiftMm: number
  /** Exhaust opens, degrees after firing top centre. Earlier is louder and sharper. 90 to 180 deg. */
  evoDeg: number
  /** Exhaust closes. Later overlaps the intake: lumpier idle, stronger pipe tuning. 340 to 430 deg. */
  evcDeg: number
  /** Intake valve diameter, each. Larger breathes better at high rpm. 15 to 65 mm. */
  ivMm: number
  /** Intake valves per cylinder. 1 to 3 count. */
  ivCount: number
  /** Intake valve lift. Sets the strength of the intake pulse. 4 to 18 mm. */
  ivLiftMm: number
  /** Intake opens. Earlier lets burnt gas into the runner: rougher idle. 290 to 400 deg. */
  ivoDeg: number
  /** Intake closes. Later moves the torque and the intake note up the rev range. 540 to 660 deg. */
  ivcDeg: number
  /** Burn length at 3000 rpm and full load. Shorter is harder and louder in the block. 20 to 90 deg. */
  burnDeg: number
  /** Crank angle where half the fuel has burnt. Later is hotter and louder at the tip. 2 to 40 deg. */
  burnMidDeg: number
  /** Spread of burn strength at full load. It grows at light load. More is rougher. 0 to 12 percent. */
  variation: number
  /** Header pipe bore. Narrow pipes give larger waves and more rasp. 20 to 70 mm. */
  headerMm: number
  /** Pipe from the first collector to the join, side A. Sets a low resonance. 0.05 to 3 m. */
  secondaryAM: number
  /** Same for side B. A different length gives an uneven, off-beat rumble. 0.05 to 3 m. */
  secondaryBM: number
  /** Bore of that pipe. The step from header to pipe sets how much wave returns. 25 to 100 mm. */
  secondaryMm: number
  /** How the two sides meet. A cross pipe evens out the beat, a merge combines it. 0 to 2 0 none, 1 cross pipe, 2 merge. */
  join: number
  /** Cross pipe bore. Larger mixes the sides more: smoother and higher. 0 to 100 mm. */
  crossMm: number
  /** Pipe from the join to the first muffler chamber. 0.1 to 4 m. */
  midM: number
  /** Bore of that pipe. 25 to 110 mm. */
  midMm: number
  /** First chamber area over pipe area. Larger reflects more: quieter. 1 to 20 ratio. */
  boxARatio: number
  /** First chamber length. Sound between its half waves is held back. 0.05 to 1 m. */
  boxAM: number
  /** Share of high sound absorbed per pass by the packing. More is duller. 0 to 0.95 0..1. */
  boxALoss: number
  /** Pipe between the chambers. 0.05 to 3 m. */
  linkM: number
  /** Second chamber area over pipe area. 1 to 20 ratio. */
  boxBRatio: number
  /** Second chamber length. 0.05 to 1 m. */
  boxBM: number
  /** Share of high sound absorbed per pass in the second chamber. 0 to 0.95 0..1. */
  boxBLoss: number
  /** Tail pipe length. Sets the last resonance, the boom. 0.05 to 3 m. */
  tailM: number
  /** Tail pipe bore. Wider radiates more treble and pushes slower air. 25 to 130 mm. */
  tailMm: number
  /** High sound lost per metre of pipe. More is darker with less ringing. 0 to 1 1/m. */
  wallLoss: number
  /** Speed-up of strong waves, 1 is the gas law. Gives rasp that grows with load. 0 to 2 ratio. */
  steepening: number
  /** Turbulence at the exhaust valve as a share of the pressure drop, and where headers meet. Gritty edge on each pulse, breath at idle. 0 to 2 ratio. */
  valveNoise: number
  /** Share of that turbulence left where headers meet, from about twice idle speed up. Less hiss and a clearer note on a pull. 0 to 2 ratio. */
  meetNoise: number
  /** Level of the jet noise at the tip, 1 is as loud as space.h expects. Hiss that comes in puffs. 0 to 4 ratio. */
  tipNoise: number
  /** Intake runner bore. 20 to 70 mm. */
  runnerMm: number
  /** Plenum volume. Small volumes pass more of each cylinder's pulse. 0.2 to 20 L. */
  plenumL: number
  /** Throttle bore, or one bore of the same area. Limits air at high rpm. 25 to 150 mm. */
  throttleMm: number
  /** Air leak past the closed throttle. Sets idle charge and overrun sound. 0 to 400 mm2. */
  bypassMm2: number
  /** Pipe from throttle to airbox. 0.05 to 1.5 m. */
  ductM: number
  /** Bore of that pipe. 30 to 160 mm. */
  ductMm: number
  /** Airbox volume. Larger gives a deeper, quieter induction note. A turbo or supercharger has an open filter instead. 0.5 to 30 L. */
  airboxL: number
  /** Inlet pipe of the airbox. With the box volume it sets the induction roar. With a turbo or supercharger it leads there, and longer gives the rush a deeper note. 0.05 to 1.5 m. */
  snorkelM: number
  /** Bore of the inlet pipe. Wider is louder and higher. 30 to 200 mm. */
  snorkelMm: number
  /** Friction at low speed as mean pressure. Sets the charge needed to idle. 0.1 to 2 bar. */
  frictionBar: number
  /** Growth of friction with piston speed. 0 to 0.2 bar per m/s. */
  frictionSpeed: number
  /** First bending resonance of the block. 200 to 2500 Hz. */
  blockHz: number
  /** Resonance of covers and sump. 800 to 8000 Hz. */
  coverHz: number
  /** Loudness of valves landing on their seats. Tick at idle, clatter at speed. 0 to 3 ratio. */
  valveHit: number
  /** Speed where a second set of cams takes over under load, 0 for one set only. The note hardens there. 0 to 12000 rpm. */
  camRpm: number
  /** Second set: exhaust opens. 90 to 180 deg. */
  evo2Deg: number
  /** Second set: exhaust closes. 340 to 430 deg. */
  evc2Deg: number
  /** Second set: intake opens. 290 to 400 deg. */
  ivo2Deg: number
  /** Second set: intake closes. Later fills better at high revs only. 540 to 660 deg. */
  ivc2Deg: number
  /** Second set: exhaust valve lift. 4 to 18 mm. */
  evLift2Mm: number
  /** Second set: intake valve lift. More lift is a louder intake. 4 to 18 mm. */
  ivLift2Mm: number
  /** Outside microphones: 0 side by side behind the right corner, 1 one behind each tailpipe. Wider lets the two sides beat. 0 to 1 0..1. */
  micSpread: number
  /** Backfire when the driver lets go of the gas at high revs. 0 is none, 1 plenty. Less is quieter and rarer. Needs a crackle, see car.h. 0 to 2 ratio. */
  afterfire: number
  /** How long a large explosion burns. Longer is a tear, shorter a snap. 1.5 to 12 ms. */
  afterfireMs: number
  /** Brightness of the crack. 500 to 3000 Hz. */
  afterfireHz: number
  /** How strongly the exhaust hums after each explosion. Its mufflers and pipes set the note and how long it lasts. 0 to 2 ratio. */
  afterfireRing: number
  /** 0 is none. 1 is a turbo: it comes in late, whistles and softens the exhaust. 2 is a centrifugal supercharger: it whistles with the revs and pulls hardest at the top. 3 is a Roots supercharger: it whines and pulls from low revs. 0 to 3 kind. */
  charger: number
  /** Boost of the turbo or supercharger at full load, for a centrifugal one at the redline. More is stronger, and louder when it lets go. A small wheel or small rotors may not reach it. 0.1 to 2.5 bar. */
  boostBar: number
  /** Diameter of the turbo wheel, or of the wheel or rotors of a supercharger. Larger sings lower. A larger turbo is slower to spin up and flutters more easily. 30 to 120 mm. */
  wheelMm: number
  /** Volume of the pipes and cooler between turbo or supercharger and throttle. Larger flutters slower and builds boost later. 1 to 40 L. */
  chargeL: number
  /** Blowoff valve bore. It lets the turbo pressure out when the throttle shuts. Small ones flutter first, 0 is no valve and flutters most. A Roots supercharger has a valve of its own instead. 0 to 80 mm. */
  reliefMm: number
  /** Where the turbo's blowoff valve leads: 0 back into the intake, quieter, 1 into the open. Not for a Roots supercharger. 0 to 1 0..1. */
  reliefVent: number
  /** Loudness of the whistle of a turbo, or the whine of a supercharger. 0 to 3 ratio. */
  whistle: number
  /** Loudness of the air in a turbo or supercharger: rush, blowoff and flutter. 0 to 3 ratio. */
  boostNoise: number
  /** Rotary engine. Each row below is then a rotor, up to 4, and litres counts one chamber of each. Valves are ports without lift or tick. Give their angles and those of the burn as two thirds of the turn of the shaft. 0 to 1 0 no, 1 yes. */
  rotary: number
  /** Race port of a rotary: this share of the intake is a slot that opens 90 degrees of the shaft before exhaust top. The idle misses and goes brap. 0 to 1 share. */
  bridge: number
}
/** The car around the engine: weight, gears, limiter, crackle. */
export interface Driving {
  /** Road speed at the redline in the highest gear. With the ratios it sets the speed of every gear. 10 to 150 m/s. */
  topSpeed: number
  /** Acceleration in first gear at peak torque. It sets the weight of the car. 1 to 30 m/s2. */
  pull: number
  /** Crank, flywheel and clutch cover. Lighter revs up and drops faster. 0.02 to 5 kg m2. */
  crankInertia: number
  /** Extra idle air per unit of speed below idle, for a race engine that is slow to climb after a start. 0 to 0.5 share. */
  lowIdleAir: number
  /** Share of the firings dropped while the limiter cuts. Fewer keeps more of the firing note. 0 to 1 0..1. */
  limiterShare: number
  /** Spark while it cuts: 1 is on time, 0.5 is 60 degrees late. 0.5 to 1 0..1. */
  limiterSpark: number
  /** Smallest throttle opening it settles at. More air flutters harder and is louder. 0 to 0.7 0..1. */
  limiterThrottle: number
  /** Crackle on lift-off after a hard pull: throttle left open. 0 to 1 0..1. */
  crackleThrottle: number
  /** Share of the firings sent out unburnt while it crackles. 0 to 1 0..1. */
  crackleShare: number
  /** Spark of the firings that do burn, scaled as limiterSpark. 0.5 to 1 0..1. */
  crackleSpark: number
  /** Longest time it lasts. 0 for a car that does not crackle. 0 to 10 s. */
  crackleSeconds: number
  /** Forward gears. 1 to 8 count. */
  gears: number
  /** Turns of the engine side per turn of the wheel side. Each gear is lower than the one before. 0 to 20 ratio. */
  gear1: number
  /** Second gear. 0 for a gear the car does not have, here and below. 0 to 20 ratio. */
  gear2: number
  /** Third gear. 0 to 20 ratio. */
  gear3: number
  /** Fourth gear. 0 to 20 ratio. */
  gear4: number
  /** Fifth gear. 0 to 20 ratio. */
  gear5: number
  /** Sixth gear. 0 to 20 ratio. */
  gear6: number
  /** Seventh gear. 0 to 20 ratio. */
  gear7: number
  /** Eighth gear. 0 to 20 ratio. */
  gear8: number
}
export interface Cylinder {
  /** Firing angle. The spacing sets the beat. A rotor fires once a turn, so 0 and 180 for two. 0 to 719.9 deg. */
  angle: number
  /** Which collector the header joins. 0 to 1 0 A, 1 B. */
  side: number
  /** Header length. Unequal lengths split the pulses apart. 0.1 to 2 m. */
  headerM: number
  /** Intake runner length. Sets the intake tuning speed. 0.08 to 1 m. */
  runnerM: number
  /** Share of charge this cylinder gets. Spread adds slow, half-order roughness. 0.8 to 1.2 ratio. */
  charge: number
  /** Position along the block. Decides which block resonances it rings. -1 to 1 -1..1. */
  place: number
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
