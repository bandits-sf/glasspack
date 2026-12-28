// Lesser-known facts for each engine. Numbers come from the engine's own dimensions in ../cars.
// when: start, idle, pull, high (near redline), lift, or any. open is the first fact on the page.
// compare: what each group of three shares and how its cars differ. Its rows are computed here from the dimensions.
// ../check/facts.mjs checks every claim that depends on a dimension.
import { groups, specs } from './cars.js'
const HOT = 600 // rough speed of a pressure wave in hot exhaust, m/s
const whole = (x, step = 1) => (Math.round(x / step) * step).toLocaleString('en-US')
const one = (x) => x.toFixed(1)
const turn = (rpm) => rpm * 6 // degrees per second
export const gaps = (s, side) => {
  const a = s.cylinders.filter((c) => c.side === side).map((c) => c.angle).sort((x, y) => x - y)
  return a.map((v, i) => ((a[i + 1] ?? a[0] + 720) - v))
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
// Peak piston acceleration at top dead centre, in g.
export const piston = (s) => {
  const bore = (s.litres / 1000 / s.cylinders.length * 4 / Math.PI * s.boreStroke) ** (1 / 3), stroke = bore / s.boreStroke
  return stroke / 2 * (s.redlineRpm * Math.PI / 30) ** 2 * (1 + 1 / (2 * s.rodRatio)) / 9.81
}
// Mean piston speed at redline, m/s, and stroke, m.
export const strokeOf = (s) => (s.litres / 1000 / s.cylinders.length * 4 / Math.PI / s.boreStroke ** 2) ** (1 / 3)
export const pace = (s) => 2 * strokeOf(s) * s.redlineRpm / 60
export const headers = (s) => s.cylinders.map((c) => c.headerM)
export const spread = (s) => Math.max(...headers(s)) - Math.min(...headers(s))
export const sideGap = (s) => Math.abs(s.secondaryBM - s.secondaryAM)
export const overlap = (s) => s.evcDeg - s.ivoDeg
// Volume of both muffler chambers of one pipe, litres.
export const muffler = (s) => Math.PI / 4 * s.midMm ** 2 * (s.boxARatio * s.boxAM + s.boxBRatio * s.boxBM) / 1000
// Metres from an average exhaust valve to the tip.
export const path = (s) => mean(headers(s)) + (s.secondaryAM + s.secondaryBM) / 2 + s.midM + s.boxAM + s.linkM + s.boxBM + s.tailM
// Cylinder numbers in firing order, counted from the front, for engines with one row.
export const order = (s) => { const at = s.cylinders.map((c) => c.place), line = [...at].sort((a, b) => a - b); return at.map((p) => line.indexOf(p) + 1) }
const cm = (m) => Math.round(m * 100)
// Crank degrees between one firing and the next, in order.
export const steps = (s) => s.cylinders.map((c, i, a) => (a[i + 1]?.angle ?? 720) - c.angle)
// The second set of cams, or null for an engine without a cam switch.
export const second = (s) => (s.camRpm > 0 ? { rpm: s.camRpm, overlap: s.evc2Deg - s.ivo2Deg, open: s.ivc2Deg - s.ivo2Deg, lift: s.ivLift2Mm } : null)
// Crank degrees after the top at which the piston is halfway down.
export const halfway = (s) => {
  const rod = 2 * s.rodRatio, down = (a) => 1 - Math.cos(a) + rod - Math.sqrt(rod * rod - Math.sin(a) ** 2)
  let a = 0
  while (down(a) < 1) a += .001
  return a * 180 / Math.PI
}
// Total length of the intake valve edges of a cylinder, mm.
export const edge = (s) => Math.PI * s.ivMm * s.ivCount
// Note rate at which the first muffler chamber holds back the most, Hz: a quarter wave fits inside it.
export const chamber = (s) => HOT / 4 / s.boxAM
// Rotaries. Turns of the shaft, not of the rotor, which takes three for one of its own.
export const pulses = (s) => s.cylinders.length // each rotor fires once a turn
export const chamberSize = (s) => s.litres / s.cylinders.length
// Mean speed of a rotor tip along its housing at redline, m/s. Radius from the swept volume, for the shape in core/source.h.
export const tipSpeed = (s) => 2 * Math.PI * (chamberSize(s) / 1000 * 7 * 1.31 / 5.196) ** (1 / 3) * s.redlineRpm / 180
// Degrees of the shaft for which a chamber shares the exhaust port with the one behind it.
export const portShare = (s) => (s.evcDeg - s.evoDeg - 240) * 1.5
const range = (s) => `${cm(Math.min(...headers(s)))} to ${cm(Math.max(...headers(s)))} cm`
const open = (s) => s.evcDeg - s.evoDeg
const lag = (s) => Math.abs(s.secondaryBM - s.secondaryAM) / HOT

const own = {
  v8: (s) => [
    ['idle', `The uneven firing pattern of each side takes two crank turns to repeat, about ${whole(s.idleRpm / 120)} times a second at idle. That is slow enough to hear as a beat instead of a note.`],
    ['pull', `Two cylinders on each side fire just 90 degrees apart, but an exhaust valve here stays open for ${whole(open(s))}. The second pulse pushes back into a cylinder that is still emptying.`],
    ['high', 'A cross-plane crank needs heavy counterweights. Without them, the pistons would rock the engine end to end once every turn.'],
    ['any', 'Cross the pipes so each collector gets evenly spaced pulses from both sides, and the burble mostly disappears. The crank has not changed, only the plumbing.'],
  ],
  'v10-sport': (s) => [
    ['idle', `Each side of a V10 is a complete five-cylinder engine, with a pulse every ${gaps(s, 0)[0]} degrees. You are hearing two of them take turns.`],
    ['pull', 'At the same revs, a V10 plays a major third above a V8. Ten pulses against eight is 5 to 4, the pure version of that musical interval.'],
    ['high', `At redline this engine fires ${whole(s.redlineRpm / 12)} times a second, close to the F an octave and a half above middle C. A single cylinder manages only ${whole(s.redlineRpm / 120)}.`],
    ['any', 'Ten even pulses need 72 degrees between banks. Many V10s use 90 instead, and split each shared crankpin by 18 degrees to win the even spacing back.'],
  ],
  'v10-highrev': (s) => {
    const trip = 2 * mean(s.cylinders.map((c) => c.headerM)) / HOT, burn = s.burnDeg / turn(s.redlineRpm)
    return [
      ['idle', 'Five cylinders in a row never quite balance. Each side of a V10 tries to rock end to end, which is why some V10s carry a balance shaft.'],
      ['pull', `A pressure wave runs down each header and back in about ${(trip * 1000).toFixed(1)} milliseconds. The crank turns ${whole(trip * turn(s.idleRpm))} degrees in that time at idle and ${whole(trip * turn(s.redlineRpm))} at redline, so a pipe can only be tuned for part of the rev range.`],
      ['high', `At redline each piston stops and reverses at about ${whole(piston(s), 100)} g. For that instant, a 400 gram piston pulls on its rod like ${(piston(s) * 0.4 / 1000).toFixed(1)} tonnes.`],
      ['any', `Each burn lasts about ${(burn * 1000).toFixed(0)} millisecond at redline. High revs only work because faster intake air stirs the flame, so it burns quicker as the engine speeds up.`],
    ]
  },
  'inline-6': (s) => [
    ['idle', 'The six pistons move as three matched pairs, mirrored about the middle. Their shaking and their rocking both cancel, with no balance shafts.'],
    ['pull', `Front and rear cylinders use separate pipes, so pulses in each arrive ${gaps(s, 0)[0]} degrees apart. An exhaust valve here is open for ${whole(open(s))}, so they barely overlap. Three per pipe is a natural fit.`],
    ['high', 'The weak point of a straight six is twist. Its long crank winds up and springs back with each firing, so a tuned damper on the nose soaks up the ringing.'],
    ['any', 'At the same revs, a straight six plays a perfect fourth below a V8. Six pulses against eight is 3 to 4, a pure musical interval.'],
  ],
  'boxer-4': (s) => [
    ['idle', `This engine fires every ${720 / s.cylinders.length} degrees, as evenly as an ordinary inline four. The rumble comes from the pipes. One pair is ${Math.abs(s.secondaryBM - s.secondaryAM).toFixed(2)} metres longer, so its pulses arrive late.`],
    ['pull', `Pulses through the long pipe arrive about ${(lag(s) * 1000).toFixed(1)} milliseconds late. That is ${whole(lag(s) * turn(s.idleRpm))} degrees of crank at idle and ${whole(lag(s) * turn(s.redlineRpm))} at redline, so the off-beat grows as you rev.`],
    ['high', 'An inline four shakes up and down twice per turn, because its pistons move faster in the top half of the stroke. In a boxer, each piston has an opposite that cancels it.'],
    ['any', 'Opposite pistons in a boxer move out together and in together, but they never fire together. The second one fires a full turn later.'],
  ],
  'v8-truck': (s) => [
    ['idle', `The intake and exhaust valves are open together for only ${whole(overlap(s))} degrees. Little burnt gas can slip back in, and that is how an engine like this can idle steadily at ${s.idleRpm} rpm.`],
    ['pull', `A pulse needs about ${whole(path(s) / HOT * 1000)} milliseconds to reach the end of this exhaust. At 2,000 rpm, the next cylinder has already fired before you hear the last one.`],
    ['high', `The force needed to keep a valve on its cam grows with the square of the revs. At ${whole(s.redlineRpm)} rpm it is ${whole((s.redlineRpm / specs['v8-race'].redlineRpm) ** 2 * 100)}% of what the same valve and cam would need at ${whole(specs['v8-race'].redlineRpm)}.`],
    ['any', `The first muffler chamber has about ${one(s.boxARatio)} times the area of its pipe. That step alone sends back about ${whole((s.boxARatio - 1) / (s.boxARatio + 1) * 100)}% of the pressure of a low sound wave. Much of muffling is echo.`],
  ],
  'v8-race': (s) => [
    ['idle', `Both valves are open together for ${whole(overlap(s))} degrees. At idle, the low pressure in the intake draws exhaust back in, and the diluted charge burns a little differently each time.`],
    ['pull', `The intake valve closes ${whole(s.ivcDeg - 540)} degrees after the piston has started back up. At high revs the moving air keeps packing itself in. At low revs, some of it is pushed back out.`],
    ['high', `The exhaust valve opens ${whole(180 - s.evoDeg)} degrees before the piston reaches the bottom. That gives away some push, but the gas leaves by itself, so the piston has less to shove out on the way up.`],
    ['any', 'No pipe joins the two sides, so each tailpipe carries only its own four cylinders. The uneven rhythm of each side reaches the open air unmixed.'],
  ],
  'v10-truck': (s) => [
    ['idle', `At idle each cylinder fires only ${(s.idleRpm / 120).toFixed(1)} times a second. One weak cylinder is heard as a slow throb, while all ten together blend into a low note.`],
    ['pull', `Each cylinder pushes for about ${whole(s.evoDeg)} degrees before the exhaust opens, and the next cylinder fires after ${720 / s.cylinders.length}. The pushes always overlap. In a four they come 180 degrees apart, with gaps between.`],
    ['high', `The high-rev V10 spins ${whole((specs['v10-highrev'].redlineRpm / s.redlineRpm - 1) * 100)}% faster than this one, but its pistons average only ${whole((pace(specs['v10-highrev']) / pace(s) - 1) * 100)}% more speed. Each stroke here is ${whole((strokeOf(s) - strokeOf(specs['v10-highrev'])) * 1000)} mm longer.`],
    ['any', `Each cylinder here holds ${(s.litres / s.cylinders.length).toFixed(2)} litres. Double every dimension of a cylinder and it holds eight times the gas with four times the wall, so less of the gas sits next to cooler metal.`],
  ],
  'inline-6-classic': (s) => [
    ['idle', `Each of the two pipes carries only ${(s.idleRpm / 40).toFixed(1)} pulses a second at idle. Below about 20 a second, the ear hears separate beats. Both pipes together make ${whole(s.idleRpm / 20)}, which starts to be a note.`],
    ['pull', `The piston travels ${whole(strokeOf(s) * 1000)} mm in a bore only ${whole(strokeOf(s) * s.boreStroke * 1000)} mm wide. A narrow bore gives the flame less distance to cross, so the burn can finish sooner.`],
    ['high', `At ${whole(s.redlineRpm)} rpm these pistons average ${whole(pace(s))} metres a second. The race six has a shorter stroke and reaches that speed only at ${whole(pace(s) * 30 / strokeOf(specs['inline-6-race']), 100)} rpm.`],
    ['any', `The firing order is ${order(s).join('-')}. No two neighbours fire in a row, and the shots alternate between the front and rear halves of the crank.`],
  ],
  'inline-6-race': (s) => [
    ['idle', `Both valves are open together for ${whole(overlap(s))} degrees. That lasts ${(overlap(s) / turn(s.idleRpm) * 1000).toFixed(1)} milliseconds at idle but only ${(overlap(s) / turn(s.redlineRpm) * 1000).toFixed(1)} at redline, so exhaust has far less time to leak back when revving.`],
    ['pull', `A pulse that reaches the end of a header sends suction back up it. Here that takes about ${(2 * mean(headers(s)) / HOT * 1000).toFixed(1)} milliseconds. If the exhaust valve is still open, it helps pull out the last of the gas.`],
    ['high', `A blink takes at least a tenth of a second. At redline, every cylinder completes ${whole(Math.floor(s.redlineRpm / 1200 + 1e-9))} full cycles of intake, squeeze, burn and exhaust in that time.`],
    ['any', `Each half of this engine sends a pulse every ${gaps(s, 0)[0]} degrees. Where the two pipes merge, the gap halves to ${720 / s.cylinders.length}, and the main note goes up exactly one octave.`],
    ['lift', 'The crackle after a hard pull is put there on purpose. The engine computer lets a little fuel through and lights it late or not at all, so some of it burns in the hot exhaust.'],
  ],
  'boxer-4-aircooled': (s) => [
    ['idle', 'A water-cooled engine wraps its cylinders in a jacket of water that also muffles them. Air-cooled cylinders have only fins, so more of the noise inside gets out.'],
    ['pull', `All the exhaust leaves through a ${whole(s.tailMm)} mm tailpipe. The sound power of a jet of gas climbs with about the eighth power of its speed, so gas moving 10% faster makes more than twice the hiss.`],
    ['high', 'The cooling fan on an engine like this is usually driven by the crank. A fan at double the speed moves twice the air but needs eight times the power, so cooling gets costly near redline.'],
    ['any', `With a compression ratio of ${s.compression}, an ideal engine turns ${whole((1 - s.compression ** -0.4) * 100)}% of its heat into work. At ${specs['boxer-4-even'].compression} it would be ${whole((1 - specs['boxer-4-even'].compression ** -0.4) * 100)}%. Real engines manage far less, but the gap points the same way.`],
  ],
  'boxer-4-even': (s) => [
    ['idle', `Both sides reach the join through ${cm(s.secondaryAM)} cm of pipe, so the pulses arrive ${720 / s.cylinders.length} degrees apart. That is the same timing as an ordinary inline four.`],
    ['pull', `Two cylinders that share a header junction fire 180 degrees apart, but each exhaust valve is open for ${whole(open(s))}. For ${whole(open(s) - 180)} degrees both are open, and one pushes against the other.`],
    ['high', 'Opposite pistons in a boxer are not quite in line, because each has its own crankpin. Their forces cancel, but the small offset still twists the engine from side to side.'],
    ['any', 'At the same revs, a four plays exactly one octave below a V8. It fires half as often, and halving the rate of a sound lowers it by an octave.'],
  ],
  'inline-4': (s) => [
    ['idle', 'All four pistons stop at the same moment, twice in every turn, and are all near full speed in between. That tugs the crank back and forth even when no fuel burns.'],
    ['pull', `A cylinder fires every 180 degrees, but each one stops pushing after about ${whole(s.evoDeg)}, when its exhaust opens. For the other ${whole(180 - s.evoDeg)}, nothing pushes and the flywheel carries the engine along.`],
    ['high', `When a piston is halfway down, the crank has turned only ${whole(halfway(s))} degrees, not 90. The upper half of each stroke is quicker than the lower half, and that makes a four shake twice per turn.`],
    ['any', `The firing order is ${order(s).join('-')}. Cylinders 1 and 4 rise together, and so do 2 and 3. Each time a pair reaches the top, one is about to burn and the other is swapping exhaust for fresh air.`],
  ],
  'inline-4-cam': (s) => {
    const two = second(s)
    return [
      ['idle', two ? `Two sets of cams let one engine have two characters. The first set keeps both valves open together for ${whole(overlap(s))} degrees, for a steady idle. The second set makes that ${whole(two.overlap)}.`
        : `Both valves are open together for only ${whole(overlap(s))} degrees. That keeps the idle steady, but it limits how well an engine breathes at high revs.`],
      ['pull', two ? `Under load at about ${whole(two.rpm)} rpm, oil pressure slides small pins that lock the valve gear to a second set of cams. The intake valves then open ${one(two.lift)} mm, up from ${one(s.ivLiftMm)}.`
        : 'Some engines carry two sets of cams. At a set speed, oil pressure slides small pins that lock the valve gear to the second set, which opens the valves further and for longer.'],
      ['high', `At redline, an intake valve is open for only ${one((two?.open ?? s.ivcDeg - s.ivoDeg) / turn(s.redlineRpm) * 1000)} milliseconds. In that time, ${whole(s.litres / s.cylinders.length * 1000, 10)} millilitres of air has to start moving, fill the cylinder and stop.`],
      ['any', `Revs can stand in for size. At its redline, this ${one(s.litres)} litre engine can swallow as much air as a ${one(s.litres * s.redlineRpm / specs['inline-4'].redlineRpm)} litre engine at ${whole(specs['inline-4'].redlineRpm)} rpm.`],
    ]
  },
  'inline-4-rally': (s) => [
    ['idle', `This engine idles at ${whole(s.idleRpm)} rpm, against ${whole(specs['inline-4'].idleRpm)} for the everyday four. Its valves are open together for ${whole(overlap(s))} degrees, and turning faster leaves exhaust less time to leak back.`],
    ['pull', `The headers pair cylinder 1 with 4, and 2 with 3. The pulses in each pair are ${gaps(s, 0)[0]} degrees apart, so neither cylinder blows into the other while it empties.`],
    ['high', `Air enters around the edge of a valve. One ${whole(s.ivMm)} mm intake valve has ${whole(edge(s))} mm of edge. The two smaller ones in each cylinder of the everyday four add up to ${whole(edge(specs['inline-4']))} mm.`],
    ['any', `The shake of an inline four grows with the square of its revs. With the same pistons and stroke, ${whole(s.redlineRpm)} rpm shakes ${whole(((s.redlineRpm / specs['inline-4'].redlineRpm) ** 2 - 1) * 100)}% harder than ${whole(specs['inline-4'].redlineRpm)}.`],
  ],
  v6: (s) => [
    ['idle', 'A V6 is two rows of three, and a row of three always tries to rock end to end. Many V6s carry a balance shaft to calm it. A straight six needs none.'],
    ['pull', `Pulses on each side come ${gaps(s, 0)[0]} degrees apart, and each exhaust valve is open for ${whole(open(s))}. One cylinder has just finished when the next begins, so three can share a short manifold.`],
    ['high', `At redline, a pulse takes about ${one(path(s) / HOT * 1000)} milliseconds to reach the end of this exhaust. By then the engine has fired about ${whole(path(s) / HOT * s.redlineRpm / 20)} more times.`],
    ['any', 'To fire evenly, a V6 with 60 degrees between its rows cannot share crankpins the way a V8 does. The two pins of each facing pair sit 60 degrees apart on the crank.'],
  ],
  'v6-sport': (s) => [
    ['idle', `Alone, each side would play an octave below the whole engine. The cross pipe lets each side borrow the pulses of the other, which fall exactly halfway between its own.`],
    ['pull', `The lowest string of a guitar vibrates about 82 times a second. A six fires that often at about ${whole(82.4 * 20, 50)} rpm, so a pull to redline starts below the guitar and climbs ${one(Math.log2(s.redlineRpm / 20 / 82.4))} octaves above that string.`],
    ['high', `Half the fuel has burnt by about ${whole(s.burnMidDeg)} degrees after the top of the stroke. To manage that, the spark has to come well before the top, while the piston is still squeezing.`],
    ['any', `Sound travels at about ${HOT} metres a second in hot exhaust, against 340 in cool air. The same pipe therefore plays a much higher note hot than cold, so an exhaust changes its tune as it warms up.`],
  ],
  'v6-oddfire': (s) => [
    ['idle', `This engine waits ${steps(s)[0]} degrees, then ${steps(s)[1]}, then ${steps(s)[0]} again. The pattern repeats ${one(s.idleRpm / 40)} times a second at idle, slow enough to feel as a gallop.`],
    ['pull', `Each side on its own is perfectly even, with a pulse every ${gaps(s, 0)[0]} degrees. The limp appears only where the two sides meet, because one side is not halfway between the pulses of the other.`],
    ['high', `At redline, the short gap lasts ${one(steps(s)[0] / turn(s.redlineRpm) * 1000)} milliseconds and the long one ${one(steps(s)[1] / turn(s.redlineRpm) * 1000)}. That is too quick to hear as a rhythm, so it becomes an extra note, an octave below the main one.`],
    ['any', 'Cut two cylinders off a 90 degree V8, keep the shared crankpins, and you get this limp. The later cure was to split each crankpin and offset the halves by 30 degrees.'],
  ],
  'flat-6': (s) => [
    ['idle', `A flat six and a straight six both fire every ${steps(s)[0]} degrees, so at the same revs they play the same note. What differs is the pipes, the intake and the block around them.`],
    ['pull', `Each side gets a pulse every ${gaps(s, 0)[0]} degrees, perfectly even. A boxer four cannot do that. Each of its sides gets two pulses in a row, and then a long wait.`],
    ['high', `At redline, an exhaust valve has ${one(open(s) / turn(s.redlineRpm) * 1000)} milliseconds to open, let the cylinder empty and close again. It does that ${whole(s.redlineRpm / 120)} times a second.`],
    ['any', 'In a boxer, facing pistons have separate crankpins half a turn apart, so they move in opposite directions. Some flat twelves share the pin instead, and are really V engines opened out to 180 degrees.'],
  ],
  'flat-6-aircooled': (s) => [
    ['idle', 'A car standing still has no wind to cool it, so an air-cooled engine carries its own. The cooling fan keeps blowing at idle, and it adds its own noise.'],
    ['pull', 'The packing in a muffler soaks up high sounds far better than low ones. This muffler has little of it, so more of the edge on each pulse survives.'],
    ['high', `The pistons travel only ${whole(strokeOf(s) * 1000)} mm, in bores ${whole(strokeOf(s) * s.boreStroke * 1000)} mm wide. Even at ${whole(s.redlineRpm)} rpm they average just ${whole(pace(s))} metres a second.`],
    ['any', 'Warmed by one degree, a litre of water takes up over 3,000 times as much heat as a litre of air. That is why air cooling needs so many fins and so much wind.'],
  ],
  'flat-6-race': (s) => [
    ['idle', `Its valves are open together for ${whole(overlap(s))} degrees, against ${whole(overlap(specs['flat-6']))} in the sport flat six. The lumpy idle is not a fault. It is the price of breathing well at ${whole(s.redlineRpm)} rpm.`],
    ['pull', `The longest and shortest headers differ by ${cm(spread(s))} cm. A pulse covers that in ${(spread(s) / HOT * 1000).toFixed(2)} milliseconds, so even at redline the pulses stay within ${whole(Math.ceil(spread(s) / HOT * turn(s.redlineRpm)))} degrees of perfect timing.`],
    ['high', `At redline this engine fires ${whole(s.redlineRpm / 20)} times a second. That is close to 440, the A that orchestras tune to.`],
    ['any', `This engine squeezes its charge to a ${whole(s.compression)}th of its volume. Squeezing also heats it, so on paper the pressure rises about ${whole(s.compression ** 1.3)} times before the spark, not ${whole(s.compression)}.`],
  ],
  'v8-flat': (s) => [
    ['idle', `Each side of this V8 fires every ${gaps(s, 0)[0]} degrees, as evenly as an inline four. A cross-plane V8 has just as many pulses, but each side gets them at gaps from ${Math.min(...gaps(specs.v8, 0))} to ${Math.max(...gaps(specs.v8, 0))}.`],
    ['pull', 'The two sides take turns without fail: left, right, left, right. A cross-plane V8 fires the same side twice running.'],
    ['high', 'A flat crank needs less counterweight, so it is lighter and picks up revs quickly. The price is a sideways shake twice per turn, because the shakes of its two fours add up.'],
    ['any', 'Flat cranks came first. V8s moved to the cross-plane crank in the 1920s because it cured the shake, and gained their uneven beat as a side effect.'],
  ],
  'v8-flat-tourer': (s) => [
    ['idle', `At idle, each side sends ${one(s.idleRpm / 30)} pulses a second down its pipe. That is close to the point where the ear stops hearing separate beats and starts to hear a note.`],
    ['pull', `One side has ${cm(sideGap(s))} cm more pipe, so its pulses arrive ${(lag(s) * 1000).toFixed(1)} milliseconds late. That is ${whole(lag(s) * turn(s.idleRpm))} degrees of crank at idle but ${whole(lag(s) * turn(s.redlineRpm))} at redline, so an even engine grows uneven as it revs.`],
    ['high', `At redline this engine can pump up to ${whole(s.litres * s.redlineRpm / 120)} litres of air a second. That would empty a room of 30 cubic metres in about ${whole(30000 / (s.litres * s.redlineRpm / 120), 10)} seconds.`],
    ['any', `A muffler chamber works best when a quarter of a sound wave fits inside. The first one here is ${cm(s.boxAM)} cm long, which suits about ${whole(chamber(s), 10)} pulses a second, the firing rate at ${whole(chamber(s) * 15, 100)} rpm.`],
  ],
  'v8-flat-race': (s) => [
    ['idle', `Its intake and exhaust valves are open together for ${whole(overlap(s))} of every 720 degrees, about ${whole(overlap(s) / 7.2)}% of the time. That suits high revs and makes for a rough idle, even at ${whole(s.idleRpm)} rpm.`],
    ['pull', 'The two pipes never meet, so each one carries a complete four-cylinder engine. Each plays an octave below the note that the whole engine makes.'],
    ['high', `At redline every piston stops ${whole(s.redlineRpm / 30)} times a second. Between two stops it reaches about ${whole(pace(s) * Math.PI / 2 * Math.sqrt(1 + (1 / (2 * s.rodRatio)) ** 2) * 3.6, 10)} km/h, within ${whole(strokeOf(s) * 1000)} mm.`],
    ['any', `The bore is ${whole(strokeOf(s) * s.boreStroke * 1000)} mm and the stroke only ${whole(strokeOf(s) * 1000)}. The width makes room for large valves, and the short stroke keeps piston speed in check at ${whole(s.redlineRpm)} rpm.`],
  ],
  v12: (s) => [
    ['idle', `At idle this engine fires ${whole(s.idleRpm / 10)} times a second. A four-cylinder engine would have to turn at ${whole(s.idleRpm * 3)} rpm to fire as often.`],
    ['pull', `A cylinder fires every ${steps(s)[0]} degrees and pushes for about ${whole(s.evoDeg)}. At least ${whole(Math.floor(s.evoDeg / steps(s)[0]))} cylinders are always pushing the crank, and there is never a gap.`],
    ['high', 'At the same revs, a V12 plays a perfect fifth above a V8. Twelve pulses against eight is 3 to 2, the purest musical interval after the octave.'],
    ['any', `Each cylinder holds ${(s.litres / 12).toFixed(2)} litres, and so does each one in the everyday four, at ${(specs['inline-4'].litres / 4).toFixed(2)}. Each pulse is of ordinary size. There are just three times as many.`],
  ],
  'v12-classic': (s) => [
    ['idle', `Its two pipes never meet, and each carries a complete straight six, with a pulse every ${gaps(s, 0)[0]} degrees. At idle that is ${one(s.idleRpm / 20)} pulses a second in each.`],
    ['pull', `Many small cylinders leave room for more valve. The twelve intake valves here have ${whole(edge(s) * 12 / 10)} cm of edge to breathe through, against ${whole(edge(specs.v8) * 8 / 10)} in the coupe V8, which is a much larger engine.`],
    ['high', `At ${whole(s.redlineRpm)} rpm these pistons average ${whole(pace(s))} metres a second, slower than those of the coupe V8 at ${whole(specs.v8.redlineRpm)}. The stroke is just ${whole(strokeOf(s) * 1000)} mm.`],
    ['any', `Twelve cylinders at redline need ${whole(s.redlineRpm / 10)} sparks a second. Some old V12s shared the job between two distributors, one for each six, and the two had to be kept in step.`],
  ],
  'v12-race': (s) => [
    ['idle', `Even at idle this engine fires ${whole(s.idleRpm / 10)} times a second. That is close to the D below middle C, a note that many engines reach only when working hard.`],
    ['pull', `A pulse leaves this short exhaust in about ${whole(path(s) / HOT * 1000)} milliseconds. In the old pickup V8 it takes about ${whole(path(specs['v8-truck']) / HOT * 1000)}.`],
    ['high', `At redline it fires ${whole(s.redlineRpm / 10)} times a second. Hearing is sharpest between about 2,000 and 5,000, and the next few overtones of this note land right there.`],
    ['any', `Each cylinder holds ${whole(s.litres / 12 * 1000, 10)} millilitres, less than a 330 millilitre drinks can. At redline, each one still fires ${whole(s.redlineRpm / 120)} times a second.`],
  ],
}
Object.assign(own, {
  'rotary-2': (s) => [
    ['idle', 'A rotary has no valves to click. Its ports are plain openings that the rotor covers and uncovers as it sweeps past, so at idle you hear little but the exhaust.'],
    ['pull', `Each side of a rotor fires once in three turns of the shaft, and a rotor has three sides. So every rotor fires once a turn, and these ${s.cylinders.length} together fire as often as an inline four.`],
    ['high', `At ${whole(s.redlineRpm)} rpm on the dial, the rotors themselves turn only ${whole(s.redlineRpm / 3)} times a minute. The shaft turns three times as fast as the rotors on it.`],
    ['any', `The rotor tip that opens the exhaust port for one chamber closes it for the chamber ahead. For ${whole(portShare(s))} degrees both share the port, and the fresh burn pushes exhaust into its neighbour.`],
  ],
  'rotary-2-race': (s) => [
    ['idle', 'Race ports let exhaust back in at idle. The engine fires for a few turns, smothers itself, misses until it has cleared, and fires again. That is the brap, about once in every seven turns.'],
    ['pull', 'A slot next to each intake port opens 90 degrees of the shaft before the exhaust stroke ends. It costs pull at low revs and pays it back near the redline.'],
    ['high', `At redline, the tips of the rotors slide along their housings at about ${whole(tipSpeed(s))} metres a second. Thin seals in the tips keep the burning gas in its chamber.`],
    ['any', 'Pistons stop and turn back twice in every turn of the crank. Nothing in a rotary does that, so counterweights can cancel nearly all of its shake.'],
  ],
  'rotary-4-race': (s) => [
    ['idle', `Four rotors fire four times a turn, so even this idle of about ${whole(s.idleRpm)} rpm makes ${whole(s.idleRpm * pulses(s) / 60)} pulses a second. The brap rides on top of that, about five times a second.`],
    ['pull', `Its rotors fire every ${360 / pulses(s)} degrees, exactly as often as the cylinders of a V8. At the same revs, both play the same note.`],
    ['high', `At redline it fires ${whole(s.redlineRpm * pulses(s) / 60)} times a second. The A that orchestras tune to is 440.`],
    ['any', `Each chamber holds ${chamberSize(s).toFixed(2)} litres, the same as in the street rotary. There are just twice as many.`],
  ],
})
const shared = [
  ['open', 'A glasspack is a muffler with a straight, perforated tube wrapped in glass fibre. The fibre soaks up high notes and lets deep ones through. The mufflers here have packing too, which is how this project got its name: Glasspack.'],
  ['start', 'When you press start, the engine computer usually has to work out where the crank is. It watches for a gap in a toothed ring before it sends the first spark.'],
  ['start', 'Cranking is far from steady. In one test, a big V8 swung between about 85 and 225 rpm as each compression fought the starter.'],
  ['idle', 'At idle, air squeezes past the nearly closed throttle at about the speed of sound. Lowering the pressure behind it further would not pull in any more.'],
  ['pull', 'When an exhaust valve first opens at full throttle, gas leaves at the speed of sound. Much of the bang is over before the piston starts pushing.'],
  ['high', 'Some rev limiters light the spark late before they skip it. The burn pushes the piston less and leaves more heat in the exhaust.'],
  ['lift', 'Lift off and the pulses can run backwards. With so little air trapped inside, a cylinder is below outside pressure when its exhaust valve opens, so gas rushes in first.'],
]
export const facts = (id, spec) => [...(own[id]?.(spec) ?? []), ...shared.filter((f) => !spec?.rotary || !/valve|piston|cylinder/.test(f[1]))]

const row = (label, unit, get, show = (x) => whole(x)) => (cars) => ({ label, unit, values: cars.map((c) => Math.round(get(c) * 100) / 100), text: cars.map((c) => show(get(c))) })
const size = row('Engine size', 'litres', (s) => s.litres, one)
const redline = row('Highest revs', 'rpm', (s) => s.redlineRpm)
const valves = row('Valves per cylinder', '', (s) => s.evCount + s.ivCount)
const both = (cars) => {
  const plain = row('Intake and exhaust valves open together', 'degrees', overlap)(cars)
  return { ...plain, text: plain.text.map((t, i) => (second(cars[i]) ? `${t}, then ${whole(second(cars[i]).overlap)}` : t)) }
}
const header = row('Average header pipe', 'cm', (s) => mean(headers(s)) * 100)
const uneven = row('Longest minus shortest header', 'cm', (s) => spread(s) * 100)
const sides = row('Length difference between the two sides', 'cm', (s) => sideGap(s) * 100)
const box = row('Muffler volume per pipe', 'litres', muffler, one)
const shape = row('Piston width compared with its travel', 'ratio', (s) => s.boreStroke, (x) => x.toFixed(2))
const tail = row('Tailpipe width', 'mm', (s) => s.tailMm)
const gap = row('Crank turn between firings', 'degrees', (s) => Math.min(...steps(s)), (x) => whole(x))
const firing = (cars) => ({ ...gap(cars), text: cars.map((s) => [...new Set(steps(s))].join(' and ')) })
const oneSide = row('Crank turn between pulses on one side', 'degrees', (s) => gaps(s, 0)[0])
const each = row('Size of one cylinder', 'litres', (s) => s.litres / s.cylinders.length, (x) => x.toFixed(2))
const rotors = row('Rotors', '', pulses)
const between = row('Shaft turn between firings', 'degrees', (s) => 360 / pulses(s))
const top = row('Pulses a second at redline', '', (s) => s.redlineRpm * pulses(s) / 60)
const table = {
  rotary: [size, redline, rotors, between, top, box],
  'inline-4': [size, redline, valves, both, header, box],
  v6: [size, redline, firing, both, sides, box],
  'flat-6': [size, redline, firing, valves, both, box],
  'v8-flat': [size, redline, oneSide, both, sides, box],
  v12: [size, redline, firing, each, both, box],
  v8: [size, redline, valves, both, sides, box],
  v10: [size, redline, valves, uneven, sides, box],
  'inline-6': [size, redline, shape, both, uneven, box],
  'boxer-4': [size, redline, valves, sides, tail, box],
}
const S = specs
const words = {
  rotary: {
    shared: [
      'A rotor fires once in every turn of the shaft, so each one adds as many pulses as two cylinders.',
      'None of them has valves. The rotors open and close the ports as they turn.',
      `Every chamber of all three holds ${chamberSize(S['rotary-2']).toFixed(2)} litres.`,
    ],
    cars: {
      'rotary-2': { tag: 'Street ports, packed mufflers', heard: 'The softest of the three, with the steadiest idle.',
        why: `Its intake opens ${whole((S['rotary-2'].ivoDeg - 360) * 1.5)} degrees after the exhaust stroke has ended, so little burnt gas gets back in.` },
      'rotary-2-race': { tag: 'Race ports', heard: 'A deep brap at idle, then a hard, rough buzz.',
        why: 'A slot in each intake port opens early and lets exhaust in, which smothers the engine again and again at idle.' },
      'rotary-4-race': { tag: 'Four rotors, highest revs', heard: 'The highest note of the three, with a quicker brap at idle.',
        why: `Twice as many rotors fire twice as often, and it revs to ${whole(S['rotary-4-race'].redlineRpm)} rpm.` },
    },
  },
  'inline-4': {
    shared: [
      `All three fire every ${steps(S['inline-4'])[0]} degrees, in the order ${order(S['inline-4']).join('-')}.`,
      `Cylinders 1 and 4 share a pipe, and so do 2 and 3, so the pulses in each pipe are ${gaps(S['inline-4'], 0)[0]} degrees apart.`,
      'All three shake up and down twice per turn, which no choice of pipes can change.',
    ],
    cars: {
      'inline-4': { tag: 'One long, quiet pipe', heard: 'The darkest of the three at idle and in the middle revs.',
        why: `Its mufflers hold ${one(muffler(S['inline-4']))} litres, the most of the three, at the end of ${one(path(S['inline-4']))} metres of exhaust.` },
      'inline-4-cam': second(S['inline-4-cam'])
        ? { tag: 'Two sets of cams', heard: `At full throttle it turns louder and harder when the second set of cams takes over at about ${whole(second(S['inline-4-cam']).rpm)} rpm.`,
          why: `The time that both valves are open together jumps from ${whole(overlap(S['inline-4-cam']))} to ${whole(second(S['inline-4-cam']).overlap)} degrees, and the intake valves open ${one(second(S['inline-4-cam']).lift)} mm instead of ${one(S['inline-4-cam'].ivLiftMm)}.` }
        : { tag: 'Small engine, high revs', heard: 'An even note that climbs higher than the other two.',
          why: `It revs to ${whole(S['inline-4-cam'].redlineRpm)} rpm, and its headers are within ${cm(spread(S['inline-4-cam']))} cm of each other.` },
      'inline-4-rally': { tag: 'Big valves, light mufflers', heard: 'The sharpest and roughest of the three at idle, and still sharp at low revs.',
        why: `Its mufflers hold only ${one(muffler(S['inline-4-rally']))} litres, and its valves are open together for ${whole(overlap(S['inline-4-rally']))} degrees.` },
    },
  },
  v6: {
    shared: [
      `On each side of all three, the pulses come an even ${gaps(S.v6, 0)[0]} degrees apart.`,
      `Two of them fire every ${steps(S.v6)[0]} degrees, like a straight six. The odd-fire engine keeps the crankpins of a V8, so its two sides do not interleave evenly.`,
      'Each side is a row of three, which tries to rock end to end.',
    ],
    cars: {
      v6: { tag: 'Quiet, one long pipe', heard: 'The softest and steadiest idle of the three.',
        why: `Its mufflers hold ${one(muffler(S.v6))} litres and sit in ${one(path(S.v6))} metres of exhaust.` },
      'v6-sport': { tag: 'Equal pipes, cross pipe', heard: 'The steadiest of the three when it pulls from low revs.',
        why: `Both sides have the same length of pipe, and the headers are within ${cm(spread(S['v6-sport']))} cm of each other.` },
      'v6-oddfire': { tag: 'Uneven firing', heard: 'An uneven idle, the least regular of the three.',
        why: `It fires at gaps of ${steps(S['v6-oddfire']).slice(0, 2).join(' and ')} degrees, and one side also has ${cm(sideGap(S['v6-oddfire']))} cm more pipe.` },
    },
  },
  'flat-6': {
    shared: [
      `All three fire every ${steps(S['flat-6'])[0]} degrees, the same as a straight six.`,
      `The two sides take turns, so each gets an even pulse every ${gaps(S['flat-6'], 0)[0]} degrees. That is why a flat six has no boxer-four rumble.`,
      'In all three, both sides have equal pipes.',
    ],
    cars: {
      'flat-6': { tag: 'Equal pipes, full mufflers', heard: 'The darkest of the three when it pulls from low revs, with a steady pulse.',
        why: `Its mufflers hold ${one(muffler(S['flat-6']))} litres with proper packing, and both sides are the same length.` },
      'flat-6-aircooled': { tag: 'Two valves, thin packing', heard: 'Far more hiss and treble than the other two once it is above idle.',
        why: `Its muffler is large but absorbs only ${whole(S['flat-6-aircooled'].boxALoss * 100)}% of the high sound on each pass, against ${whole(S['flat-6'].boxALoss * 100)}% in the sport car, and its pipes are short.` },
      'flat-6-race': { tag: 'Long overlap, high revs', heard: 'A rougher idle than the other two, but it steadies at low revs.',
        why: `Intake and exhaust valves are open together for ${whole(overlap(S['flat-6-race']))} degrees, which upsets the burn at idle.` },
    },
  },
  'v8-flat': {
    shared: [
      `All three fire every ${steps(S['v8-flat'])[0]} degrees, exactly like a cross-plane V8. Only the shape of the crank is different.`,
      `The flat crank makes the sides take turns, so each side gets an even pulse every ${gaps(S['v8-flat'], 0)[0]} degrees. On a cross-plane V8 those gaps run from ${Math.min(...gaps(S.v8, 0))} to ${Math.max(...gaps(S.v8, 0))}.`,
      'Each side is in effect an inline four, so the engine also shakes twice per turn.',
    ],
    cars: {
      'v8-flat': { tag: 'Equal sides, cross pipe', heard: 'The steadiest idle of the three.',
        why: 'Both sides have the same length of pipe, and the cross pipe blends their pulses.' },
      'v8-flat-tourer': { tag: 'Long pipes, full mufflers', heard: 'The deepest idle of the three.',
        why: `Its mufflers hold ${whole(muffler(S['v8-flat-tourer']))} litres, against ${one(muffler(S['v8-flat']))} per pipe in the sport car, and sit in ${one(path(S['v8-flat-tourer']))} metres of exhaust.` },
      'v8-flat-race': { tag: 'Open pipes, highest revs', heard: 'By far the roughest idle of the three, and the sharpest.',
        why: `Its mufflers hold just ${one(muffler(S['v8-flat-race']))} litres per pipe, and the two pipes never meet.` },
    },
  },
  v12: {
    shared: [
      `All three fire every ${steps(S.v12)[0]} degrees, the shortest gap of any layout here.`,
      `Each side is a complete straight six, with an even pulse every ${gaps(S.v12, 0)[0]} degrees and the same natural balance.`,
      'At the same revs, all three play an octave above a six.',
    ],
    cars: {
      v12: { tag: 'Large, quiet mufflers', heard: 'The darkest and steadiest idle of the three.',
        why: `Its mufflers hold ${one(muffler(S.v12))} litres per pipe, and a cross pipe blends the two sides.` },
      'v12-classic': { tag: 'Two separate sixes', heard: 'The strongest undertone of the three at idle and low revs.',
        why: 'Its two pipes never meet, so the slower pulse of each six is not blended into the faster pulse of the whole engine.' },
      'v12-race': { tag: 'Tiny cylinders, highest revs', heard: `The highest note of all the cars here, up to ${whole(S['v12-race'].redlineRpm / 10)} pulses a second.`,
        why: `Each cylinder holds only ${(S['v12-race'].litres / 12).toFixed(2)} litres with a ${whole(strokeOf(S['v12-race']) * 1000)} mm stroke, so it can rev to ${whole(S['v12-race'].redlineRpm)} rpm.` },
    },
  },
  v8: {
    shared: [
      `All three fire every ${720 / S.v8.cylinders.length} degrees, but each side of the engine fires unevenly, at gaps of ${[...gaps(S.v8, 0)].sort((a, b) => a - b).join(', ').replace(/, (\d+)$/, ' and $1')} degrees.`,
      'That unevenness comes from the cross-plane crank. How much of it you hear depends on the pipes.',
    ],
    cars: {
      v8: { tag: 'Cross pipe, uneven headers', heard: 'An even idle, then a beat under the main note above about 3,000 rpm.',
        why: `Headers from ${range(S.v8)} spread the pulses, and the cross pipe mixes the two sides without merging them.` },
      'v8-truck': { tag: 'Slow and well muffled', heard: 'The steadiest of the three from the middle revs up.',
        why: `All eight cylinders share one long pipe and ${whole(muffler(S['v8-truck']))} litres of muffler, the most of the three, so the pulses mix before they get out.` },
      'v8-race': { tag: 'Separate, nearly open pipes', heard: 'A rougher and sharper idle than the other two.',
        why: `The two sides never meet, and the mufflers hold only ${one(muffler(S['v8-race']))} litres per pipe, against ${one(muffler(S.v8))} in the coupe, so little of each pulse is smoothed away.` },
    },
  },
  v10: {
    shared: [
      `All three fire every ${720 / S['v10-sport'].cylinders.length} degrees, and each side alone is even too, with a pulse every ${gaps(S['v10-sport'], 0)[0]} degrees.`,
      'Ten pulses in every two turns put the main note above that of a V8 at the same revs.',
    ],
    cars: {
      'v10-sport': { tag: 'Sides mixed only a little', heard: 'A rougher idle than the high-rev car, with more of an undertone.',
        why: `The cross pipe between its two sides is only ${whole(S['v10-sport'].crossMm)} mm wide, against ${whole(S['v10-highrev'].crossMm)} mm, and the pipes that lead to it are twice as long.` },
      'v10-highrev': { tag: 'Short, equal headers', heard: 'By far the steadiest idle of the three.',
        why: `Its headers are within ${cm(spread(S['v10-highrev']))} cm of each other and lead through short pipes to a wide cross pipe, which mixes the pulses of both sides.` },
      'v10-truck': { tag: 'Big, slow, long pipes', heard: 'A deeper idle, and an uneven throb when it pulls from low revs.',
        why: `Its ${S['v10-truck'].litres} litres idle at ${S['v10-truck'].idleRpm} rpm, and one side reaches the merge through ${cm(sideGap(S['v10-truck']))} cm more pipe.` },
    },
  },
  'inline-6': {
    shared: [
      `All three fire every ${720 / S['inline-6'].cylinders.length} degrees, taking turns between the front three cylinders and the rear three.`,
      `Each group of three shares a pipe, with an even ${gaps(S['inline-6'], 0)[0]} degrees between its pulses.`,
      'The pistons balance each other, so none of the three needs a balance shaft.',
    ],
    cars: {
      'inline-6': { tag: 'Unequal pipes, late merge', heard: 'Smooth at low revs, with a flutter under the note from the middle revs up.',
        why: `One group of three has ${cm(sideGap(S['inline-6']))} cm more pipe before the merge, and that delay covers more crank angle as the revs rise.` },
      'inline-6-classic': { tag: 'Long stroke, two pipes', heard: 'Less treble near the top of its range than the other two.',
        why: `Its long stroke keeps the redline down at ${whole(S['inline-6-classic'].redlineRpm)} rpm, so its pulses never come as fast as those of the other two.` },
      'inline-6-race': { tag: 'Equal headers, one pipe', heard: 'The steadiest of the three at full throttle in the middle revs.',
        why: `All six headers are within ${cm(spread(S['inline-6-race']))} cm of each other and both halves are the same length, so the pulses merge evenly.` },
    },
  },
  'boxer-4': {
    shared: [
      `All three fire every ${720 / S['boxer-4'].cylinders.length} degrees, two in a row from one side and then two from the other.`,
      'Opposite pistons move apart and together, so most of their shaking cancels.',
      'The engine itself fires evenly. Any off-beat rumble comes from the pipes.',
    ],
    cars: {
      'boxer-4': { tag: 'One side arrives late', heard: 'An off-beat rumble, the strongest of the three.',
        why: `One side has ${cm(sideGap(S['boxer-4']))} cm more pipe, so two of every four pulses arrive late.` },
      'boxer-4-aircooled': { tag: 'Small engine, thin tailpipe', heard: 'Far more hiss and treble than the other two.',
        why: `Its gas leaves through a ${whole(S['boxer-4-aircooled'].tailMm)} mm tailpipe, after short pipes and lightly packed mufflers of ${one(muffler(S['boxer-4-aircooled']))} litres.` },
      'boxer-4-even': { tag: 'Equal pipes, even pulses', heard: 'A steady pulse where the street boxer has its off-beat rumble.',
        why: `Both sides have ${cm(S['boxer-4-even'].secondaryAM)} cm of pipe and all four headers are the same length, so no pulse arrives late.` },
    },
  },
}
export const compare = Object.fromEntries(groups.map((g) => [g.id, { ...words[g.id], rows: (table[g.id] ?? []).map((r) => r(g.cars.map((id) => specs[id]))) }]))
