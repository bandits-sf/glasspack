// Cylinders, valves and pipes, integrated at twice the output rate. For each block: begin(), then frame() for each
// output frame, then end().
#pragma once
#include "pipes.h"
#include "spec.h"
#include "charger.h"
namespace {
constexpr float outside = 300, manifold = 312; // K
constexpr float mixtureHeat = 2.7e6f;          // J per kg of stoichiometric petrol mixture that burns
constexpr int Turn = 2048;                     // table steps in 720 degrees
constexpr float Hiss = .12f;                   // plate hiss through the plenum wall, against the block at full load
constexpr float RotorHiss = .035f;             // the same for a rotary, which has no ticking valves to cover it
constexpr float Pocket = 8e-4f;                // kg of exhaust near the ports of a rotary, which may come back
constexpr float SlotOpens = 300;               // deg, of the slot of a race port
constexpr float SmotherLimit = .43f;           // share of burnt gas from which a rotary misses at idle

// Gas that moves together. fuel is the heat its mixture could still give.
struct Parcel {
    float mass, fresh, fuel, heat; // heat: mass times temperature
    void give(Parcel &to, float dm) {
        float share = mass > 1e-9f ? clamp(dm / mass, 0, 1) : 0;
        to.mass += mass * share, to.fresh += fresh * share, to.fuel += fuel * share, to.heat += heat * share;
        mass -= mass * share, fresh -= fresh * share, fuel -= fuel * share, heat -= heat * share;
    }
};
// Also a chamber of a rotor. A rotor carries three of them past one exhaust and one intake port. So its three share one
// header and one runner, with all that goes on in there. The first of them has these, and the others leave theirs unused.
struct Cylinder {
    Parcel gas, runnerGas; // runnerGas: what was pushed back into the intake port
    float p, volume, at, residual, high, peak; // high: peak pressure so far, bar
    float spark, length, energy, burn, done, scatter; // this cycle's burn
    float gamma, lose;                                // refreshed every 16 steps
    float slow, tap;                                  // block drive
    float ease, easeIn, last, lastIn;                 // kg/s per Pa into collector and plenum, last flows
    float out, in;                                    // what it adds to the waves into header and runner, for a rotor
    float late, kept;                                 // degrees of spark delay, mass when the exhaust opens
    float eddy, flap;                                 // unrest of a jet that runs back through the exhaust valve
    float feed;                                       // share of fuel this cycle's intake gets
    int drops;                                        // firings dropped by cut()
    int bank, cam;                                    // side of the exhaust, set of cams: 0 or 1
    bool burning, skip;
    Pipe<HotLine<512>> header;
    Pipe<FixedLine<512>> runner;
};
constexpr int Taps = 12; // half of the nonzero side taps of the half-band filter
struct Halver {
    float data[128];
    void put(int now, float x) { data[now & 63] = data[(now & 63) + 64] = x; }
    float get(int now, const float *tap) const {
        const float *x = data + (now & 63) + 64; // newest
        float y = .5f * x[-(2 * Taps - 1)];
        for (int i = 0; i < Taps; i++)
            y += tap[i] * (x[-(2 * Taps - 2 - 2 * i)] + x[-(2 * Taps + 2 * i)]);
        return y;
    }
};

// Everything starts from zeros. Call shape(), then start() or measure().
struct Source {
    // Readings.
    float torque, peak, phase, probe[25]; // probe: see engine_probe

    // Set by shape(), start() and rest(), then constant.
    float rate, dt, f[FieldCount], row[MaxCylinders][RowCount], tap[Taps];
    float volumes[Turn + 1], exhaustArea[2][Turn + 1], intakeArea[2][Turn + 1]; // volume over swept volume, m2, m2
    float timing[2][4]; // of each set of cams: exhaust opens, closes, intake opens, closes
    float swept, piston, boreM, headArea, plateArea, overValve;
    float pipeArea[7]; // header, secondary, mid, chamber A, chamber B, tail, cross pipe
    float keep[6], drag[5], runnerFlow, headerDrag, runnerDrag, exitDrag, crossDrag, turnDrag, felting[2], sharp;
    float gain[4];
    int count, chambers; // cylinders or rotors, and what burns in them
    bool rotor;
    float pace; // degrees of a cycle of 720 per degree of the crank

    // Moves with the engine.
    Cylinder cyl[MaxCylinders];
    Pipe<HotLine<1024>> second[2], mid[2], link[2], tail[2];
    Pipe<HotLine<512>> boxA[2], boxB[2];
    Pipe<FixedLine<512>> duct, snorkel;
    Halver out[7];
    Charger blower;
    bool charged, turbine; // it has a charger of any kind, and one in the exhaust
    float flueT[2], flueGlide[2]; // temperature that the pipes have now, and its change per step
    Ring rings[5];
    Noise noise;
    int now, frames, trapped, dropped;
    bool started, camOn;
    float speed, slope, plate, plateGoal, camLoad, fuelOn, sparkOn, cutShare, cutFuel, owedCut;
    float above; // 0 at idle, 1 from twice that speed
    float sum, cross, plenum, airbox, mouth, wall, wallLow; // wall: hiss through the wall of the plenum
    float sharpNoise, sharpLow, loudest;
    float tip[2], jet[2], jetLow[2], gust[2], net[2], swing[2], slosh[2], turned[2], eddy[2], felt[2][2];
    float gasT[2], wallT[2], tipT[2], portT[2], thin[2], outMass[2], outHeat[2];
    struct Blast { float age, wait, burn, peak, fine, soft, low, high; } blast[8]; // seconds, peak against a full pull. Free at peak 0.
    Ring body, hum;
    float breath, freshNear[2], fuelNear[2]; // of a rotary: burnt share of the last charges, what a kg of the gas near the ports holds
    float hush; // how far a bang covers the engine, 0..1
    float calm; // s until the next may go off
    float armed; // s that mixture in the pipe may still go off outside, see begin()
    float rich[2], bang[2], bangLeft[2], bangRate[2];
    double tally[6]; // J: fuel burnt, work, out through valves, in through valves, walls. Then kg trapped.
    float part[6];   // the same within this block

    static float enthalpy(float t) { return R * t * (3.96f + .00024f * t); } // for the energy check only
    float bell() { return noise() + noise() + noise(); } // close to normal, deviation 1

    // Everything that follows from the spec alone.
    void shape(float r, const float *spec) {
        rate = r * 2;
        dt = 1 / rate;
        count = int(spec[1]);
        for (int i = 0; i < FieldCount; i++)
            f[i] = spec[2 + i];
        for (int i = 0; i < count * RowCount; i++)
            row[i / RowCount][i % RowCount] = spec[2 + FieldCount + i];
        // A chamber of a rotor goes through its four strokes in three turns of the shaft, not two. So it is a cylinder that
        // runs at two thirds of the speed. All angles in here are those of a cycle of 720 degrees.
        rotor = f[rotary] >= .5f, chambers = rotor ? Faces * count : count, pace = rotor ? 2 / 3.f : 1;
        swept = f[litres] * .001f / count;
        boreM = expo(loge(swept * 4 / pi * f[boreStroke]) / 3);
        piston = boreM / f[boreStroke] / 30; // mean piston speed per rpm
        headArea = pi * boreM * boreM * .6f;
        if (rotor) {
            // A rotor of radius r sweeps 3 sqrt(3) x eccentricity x r x width. The usual shape is 7 times as large as it is
            // eccentric and 1.31 times as large as it is wide. Its chamber is long and flat, so it loses much heat, and the gas
            // is dragged along with the tips.
            const float r = expo(loge(swept * 7 * 1.31f / 5.196f) / 3), width = r / 1.31f;
            headArea = 2 * 1.732f * r * width, boreM = 2 * width, piston = 2 * pi * r / 180;
            f[valveHit] = 0; // there are none
        }
        tables();
        pipeArea[0] = bore(f[headerMm]), pipeArea[1] = bore(f[secondaryMm]), pipeArea[2] = bore(f[midMm]);
        pipeArea[3] = pipeArea[2] * f[boxARatio], pipeArea[4] = pipeArea[2] * f[boxBRatio], pipeArea[5] = bore(f[tailMm]);
        pipeArea[6] = bore(f[crossMm]);
        overValve = rotor ? 0 : 1 / (f[evCount] * .68f * pi * f[evMm] * f[evMm] * 1e-6f); // opening to lift over diameter
        plateArea = .8f * bore(f[throttleMm]);
        // Gas cools along the pipe by a fixed share per diameter of length.
        float far = 0;
        const float metres[] = {.5f, .5f * (f[secondaryAM] + f[secondaryBM]), f[midM], f[boxAM], f[linkM], f[boxBM] + f[tailM]};
        const float wide[] = {f[headerMm], f[secondaryMm], f[midMm], f[midMm], f[midMm], f[tailMm]};
        for (int i = 0; i < 6; i++) {
            keep[i] = expo(-.012f * (far + .5f * metres[i] / (wide[i] * .001f)));
            far += metres[i] / (wide[i] * .001f);
        }
        // Dump loss of a sudden widening, half a head for a sudden narrowing, per flow squared. The
        // perforated tube through the chambers guides the jet across, which saves more than half of it.
        for (int i = 0; i < 5; i++) {
            const int from[] = {1, 2, 3, 2, 4}, to[] = {2, 3, 2, 4, 5};
            float a = pipeArea[from[i]], b = pipeArea[to[i]], small = a < b ? a : b;
            float k = a < b ? (1 - a / b) * (1 - a / b) : .5f * (1 - b / a);
            // Wall friction of the pipe on the narrow side, .02 heads per bore of length.
            const float rub[] = {0, metres[1] / wide[1] + metres[2] / wide[2], 0, metres[4] / wide[4], 0};
            drag[i] = (.4f * k + 20 * rub[i]) * R * 700 / (2 * P0 * small * small);
        }
        felting[0] = clamp(2 * pi * 1500 / (f[boxALoss] + .05f) * dt, 0, 1);
        felting[1] = clamp(2 * pi * 1500 / (f[boxBLoss] + .05f) * dt, 0, 1);
        // In, out and two bends of the cross pipe: two and a half heads.
        crossDrag = 2.5f * R * 800 / (2 * P0 * pipeArea[6] * pipeArea[6] + 1e-9f);
        // Gas that turns round in a merge into the other side's pipe loses about one head.
        turnDrag = R * 800 / (2 * P0 * pipeArea[1] * pipeArea[1]);
        // The jet leaving the tip keeps its speed: one head, plus friction of the tail pipe.
        exitDrag = (1 + 20 * f[tailM] / f[tailMm]) * R * 650 / (2 * P0 * pipeArea[5] * pipeArea[5]);
        headerDrag = R * 900 / (2 * P0 * pipeArea[0] * pipeArea[0]);
        tuneHum();
        charged = f[charger] >= .5f, turbine = charged && f[charger] < 1.5f;
        if (charged) blower.setup(dt, f);
        runnerDrag = R * manifold / (2 * P0 * bore(f[runnerMm]) * bore(f[runnerMm]));
        sharp = .87f / P0 * f[steepening];
        for (int i = 0; i < Taps; i++) { // windowed sinc, half band
            float x = 2 * i + 1, w = pi * x / (2 * Taps + 1);
            tap[i] = ((i & 1) ? -1 : 1) / (pi * x) * (.42f + .5f * sine(pi / 2 - w) + .08f * sine(pi / 2 - absolute(2 * w)));
        }
    }
    void start(unsigned seed, const float *levels) {
        for (int i = 0; i < 4; i++) gain[i] = levels[i];
        peak = levels[4];
        rest();
        noise.seed = seed * 2654435761u ^ 0x5bd1e995u;
        if (!noise.seed) noise.seed = 1;
    }
    void tables() {
        float crank = .5f, rod = f[rodRatio]; // lengths over stroke
        float dead = 1 / (f[compression] - 1);
        const float sets[2][4] = {{f[evoDeg], f[evcDeg], f[ivoDeg], f[ivcDeg]}, {f[evo2Deg], f[evc2Deg], f[ivo2Deg], f[ivc2Deg]}};
        for (int k = 0; k < 8; k++) timing[k / 4][k % 4] = sets[k / 4][k % 4];
        float ex = f[evCount] * .68f, in = f[ivCount] * .68f;
        for (int i = 0; i <= Turn; i++) {
            float deg = i * 720.f / Turn, a = (deg >= 360 ? deg - 360 : deg) * pi / 180 - pi;
            float c = -sine(pi / 2 - absolute(a)), s = sine(a) * crank;
            volumes[i] = dead + crank + rod - (crank * c + root(rod * rod - s * s));
            if (rotor) {
                // The volume follows a plain cosine. The tip that opens the exhaust port for one chamber shuts it for the one
                // before, 240 degrees ahead, so the time that both are open is the time it takes to cross the port.
                volumes[i] = dead + .5f - crank * c;
                for (int k = 0; k < 2; k++) {
                    exhaustArea[k][i] = ex * sweep(deg, timing[k][0], timing[k][1], timing[k][1] - timing[k][0] - 720 / Faces, f[evMm]);
                    // A race port has a slot at the rim that opens in the middle of the exhaust stroke, 90 degrees of the shaft
                    // before its end. There a tip hands it from one chamber straight to the next.
                    const float cross = timing[k][3] - timing[k][2] - 720 / Faces, slot = f[bridge] * sweep(deg, SlotOpens, 555, 15, f[ivMm]);
                    intakeArea[k][i] = in * (slot + (1 - f[bridge]) * sweep(deg, timing[k][2], timing[k][3], cross > 35 ? cross : 35, f[ivMm]));
                }
                continue;
            }
            for (int k = 0; k < 2; k++) {
                exhaustArea[k][i] = ex * lift(deg, timing[k][0], timing[k][1], f[evMm], f[k ? evLift2Mm : evLiftMm]);
                intakeArea[k][i] = in * lift(deg, timing[k][2], timing[k][3], f[ivMm], f[k ? ivLift2Mm : ivLiftMm]);
            }
        }
    }
    // Port in the housing, uncovered by the edge of a rotor within some degrees and covered again by the next edge.
    static float sweep(float deg, float from, float to, float within, float mm) {
        const float x = clamp((deg - from < to - deg ? deg - from : to - deg) / clamp(within, 15, 60), 0, 1);
        return bore(mm) * x * root(x) * (2.5f - 1.5f * x);
    }
    static float lift(float deg, float from, float to, float mm, float most) {
        float x = 2 * (deg - from) / (to - from) - 1;
        if (x <= -1 || x >= 1) return 0;
        float open = (1 - x * x) * (1 - x * x) * most * pi * mm * 1e-6f, full = .85f * bore(mm);
        return open < full ? open : full;
    }
    // An engine at rest, filled with air, in lukewarm pipes.
    void rest() {
        for (int i = 0; i < 2; i++) gasT[i] = 850, wallT[i] = 700;
        for (int i = 0; i < chambers; i++) {
            auto &c = cyl[i];
            c.bank = int(row[i % count][side]);
            c.at = 720 - row[i % count][angle] * pace - i / count * (720 / Faces);
            if (c.at >= 720) c.at -= 720;
            if (c.at < 0) c.at += 720;
            c.volume = swept * read(volumes, c.at);
            c.p = P0;
            c.gas.mass = P0 * c.volume / (R * outside);
            c.gamma = 1.32f;
            c.length = 60, c.spark = 700, c.feed = 1;
            if (i >= count) continue;
            c.runner.tune(row[i][runnerM], sound(manifold), bore(f[runnerMm]), rate);
            c.runner.wear(2 * f[wallLoss] * row[i][runnerM] * .3f, .06f);
            c.header.wear(clamp(f[wallLoss] * row[i][headerM], 0, .9f), .06f);
        }
        runnerFlow = cyl[0].runner.flow;
        for (int b = 0; b < 2; b++) {
            second[b].wear(clamp(f[wallLoss] * f[b ? secondaryBM : secondaryAM], 0, .9f), .06f);
            mid[b].wear(clamp(f[wallLoss] * f[midM], 0, .9f), .06f);
            link[b].wear(clamp(f[wallLoss] * f[linkM], 0, .9f), .06f);
            tail[b].wear(clamp(f[wallLoss] * f[tailM], 0, .9f), .06f);
            boxA[b].wear(f[boxALoss], .02f);
            boxB[b].wear(f[boxBLoss], .02f);
        }
        hose(.25f);
        snorkel.tune(f[snorkelM], sound(outside), bore(f[snorkelMm]), rate);
        snorkel.wear(charged ? .6f : .05f, .06f); // treble does not ring in the soft hose of a charger
        const float hz[] = {f[blockHz], f[blockHz] * 1.62f, f[blockHz] * 2.31f, f[coverHz], f[coverHz] * 1.57f};
        const float q[] = {9, 11, 12, 7, 8};
        for (int i = 0; i < 5; i++) {
            const float x = pi * clamp(hz[i], 100, 15000) / rate;
            rings[i].set(sine(x) / sine(pi / 2 - x), q[i]);
        }
        for (int b = 0; b < 2; b++) flueT[b] = .6f * gasT[b] + .4f * wallT[b];
        warm();
    }
    // The flexible duct soaks up treble. That filter also delays the wave, so the pipe is cut shorter by as
    // much and keeps its low note.
    void hose(float loss) {
        duct.wear(loss, .06f);
        const float late = loss * (1 / duct.dark - 1) * dt * sound(manifold);
        duct.tune(f[ductM] - late, sound(manifold), bore(f[ductMm]), rate);
    }
    // Sound speeds follow the gas temperature, block by block.
    void warm() {
        for (int b = 0; b < 2; b++) {
            float hot = flueT[b], c[6];
            for (int i = 0; i < 6; i++) c[i] = sound(outside + (hot - outside) * keep[i]);
            for (int i = 0; i < count; i++)
                if (cyl[i].bank == b) cyl[i].header.tune(row[i][headerM], c[0], pipeArea[0], rate);
            second[b].tune(f[b ? secondaryBM : secondaryAM], c[1], pipeArea[1], rate);
            mid[b].tune(f[midM], c[2], pipeArea[2], rate);
            boxA[b].tune(f[boxAM], c[3], pipeArea[3], rate);
            link[b].tune(f[linkM], c[4], pipeArea[2], rate);
            boxB[b].tune(f[boxBM], c[4], pipeArea[4], rate);
            tail[b].tune(f[tailM], c[5], pipeArea[5], rate);
            tipT[b] = outside + (hot - outside) * keep[5];
            portT[b] = outside + (hot - outside) * keep[0];
        }
    }
    static float read(const float *t, float deg) {
        float x = deg * (Turn / 720.f);
        int i = int(x);
        return t[i] + (x - i) * (t[i + 1] - t[i]);
    }

    void begin(float rpm, float throttle, float spark, float fuel, int n) {
        if (!started) speed = rpm, plate = camLoad = throttle, started = true;
        slope = (rpm - speed) / (2 * n);
        for (int i = 16; i < 21; i++) probe[i] = 0; // largest value of each signal in this block
        plateGoal = throttle;
        // Oil pressure locks the rockers to the second set. It takes speed and an open throttle, and it lets go a
        // little lower, or some tenths of a second after the pedal comes up.
        camLoad += (throttle - camLoad) * clamp(n / (rate * .5f) / .15f, 0, 1);
        if (f[camRpm] > 0) camOn = camOn ? rpm > f[camRpm] - 150 && camLoad > .1f : rpm > f[camRpm] && camLoad > .25f;
        sparkOn = spark, fuelOn = fuel;
        above = clamp(1.25f * (rpm / f[idleRpm] - 1.2f), 0, 1);
        // Backfire is for fuel sent through unburnt on purpose, by a cut or without a spark. An idle that misses stays small.
        if (above > 0 && ((cutShare > 0 && cutFuel > 0) || (spark < .5f && fuel > 0))) armed = .5f;
        else if (armed > 0) armed -= n / (rate * .5f);
        frames = 2 * n;
        sum = 0;
        for (int b = 0; b < 2; b++) {
            // Passing gas sets the temperature within a tenth of a second. Gas that stays takes on the
            // temperature of the metal. The metal takes seconds, between the gas inside and the air outside.
            const float step = n / (rate * .5f);
            gasT[b] += (wallT[b] - gasT[b]) * step / .15f;
            if (outMass[b] > 1e-9f) {
                float t = outHeat[b] / outMass[b], full = swept * chambers;
                float k = clamp(outMass[b] / full, 0, 1);
                gasT[b] += (t - gasT[b]) * k * .5f;
                wallT[b] += (gasT[b] - wallT[b]) * root(k / step * .02f) * step * .28f;
            }
            wallT[b] -= (wallT[b] - outside) * step * .12f;
            outMass[b] = outHeat[b] = 0;
            // A charger presses so much gas through the exhaust that the steps from block to block are heard when it cools
            // fast: a ping of 1500 Hz at each shift. With one, the pipes glide to the new temperature in advance().
            const float hot = .6f * gasT[b] + .4f * wallT[b];
            if (charged) flueGlide[b] = (hot - flueT[b]) / frames;
            else flueT[b] = hot;
        }
        if (!charged) warm();
    }
    void frame(Signals &s) {
        for (int i = 0; i < 2; i++) advance();
        s.exhaust[0] = gain[0] * out[0].get(now - 1, tap);
        s.exhaust[1] = f[join] == 2 ? s.exhaust[0] : gain[0] * out[1].get(now - 1, tap);
        s.intake = gain[1] * out[2].get(now - 1, tap);
        s.block = gain[2] * out[3].get(now - 1, tap);
        s.air = gain[3] * out[4].get(now - 1, tap);
        s.boost = charged ? out[5].get(now - 1, tap) : 0;
        s.valve = charged ? out[6].get(now - 1, tap) : 0;
        const float all[] = {s.exhaust[0], s.exhaust[1], s.intake, s.block, s.air};
        for (int i = 0; i < 5; i++)
            if (absolute(all[i]) > probe[16 + i]) probe[16 + i] = absolute(all[i]);
    }
    void end() {
        float mean = f[frictionBar] + f[frictionSpeed] * piston * speed;
        torque = sum / frames - mean * 1e5f * swept * chambers / (4 * pi) * clamp(speed / 60, 0, 1) * pace;
        for (int i = 0; i < 6; i++) tally[i] += part[i], part[i] = 0;
        probe[0] = cyl[0].p, probe[1] = P0 + plenum, probe[2] = cyl[0].peak;
        for (int i = 0; i < 6; i++) probe[3 + i] = float(tally[i]);
        probe[9] = gasT[0], probe[10] = wallT[0], probe[11] = rich[0] + rich[1], probe[12] = cyl[0].residual;
        probe[14] = gust[0], probe[15] = plate;
        probe[13] = float(trapped);
        probe[22] = blower.spin, probe[23] = blower.pressure, probe[24] = blower.drag;
    }
    float secondCams() const {
        int n = 0;
        for (int i = 0; i < chambers; i++) n += cyl[i].cam;
        return float(n) / chambers;
    }
    float takeBurst() {
        float x = loudest;
        loudest = 0;
        return x > 1 ? 1 : x;
    }

    // Drop this share of the firings, 0..1. Decided for each cylinder just before its intake.
    void cut(float share, float fuel) {
        cutShare = share, cutFuel = fuel;
        if (share <= 0) owedCut = 0;
    }
    void choose(Cylinder &c) {
        c.skip = false, c.feed = 1, c.burning = false;
        if (cutShare <= 0) return;
        // Cylinders that have been dropped less than the rest go first, with a little chance in it.
        owedCut += cutShare;
        float lag = clamp(float(dropped) / chambers - c.drops, -2, 2);
        if (cutShare < 1 && owedCut + .3f * lag + .25f * noise() < .5f) return;
        owedCut -= 1;
        c.skip = true, c.feed = cutFuel;
        c.drops++, dropped++;
    }

    // Everything about the coming burn is decided when the intake valve shuts.
    void prepare(Cylinder &c) {
        float dense = clamp(c.gas.mass / (1.177f * swept), .05f, charged ? 4 : 1.5f);
        float burnt = clamp(1 - c.gas.fresh / c.gas.mass, 0, 1);
        part[5] += c.gas.fresh, trapped++;
        c.residual = burnt;
        // Thin or diluted charge burns slowly and never twice the same.
        float rough = .01f * f[variation] * (1 + 45 * burnt * burnt + 1.5f * (1 - clamp(dense, 0, 1)));
        // So does one that is lit late.
        c.late = sparkOn > .5f ? 120 * (1 - sparkOn) : 0;
        rough += .001f * c.late;
        c.scatter = .25f * c.scatter + .97f * bell();
        float quick = expo(-rough * (.8f * c.scatter + .8f * bell()));
        c.length = f[burnDeg] * expo(.25f * loge(clamp(speed, 200, 15000) / 3000)) * (1 + 1.6f * burnt) *
                   expo(-.3f * loge(dense));
        c.spark = 720 + f[burnMidDeg] - .5175f * c.length + 25 * rough * noise();
        c.length = clamp(c.length * quick, 15, 200);
        c.spark = clamp(c.spark, timing[c.cam][3] + 5, 730);
        // A late spark burns into a growing volume: cooler, thinner and so slower.
        c.spark += c.late, c.length *= 1 + .008f * c.late;
        if (c.spark >= 720) c.spark -= 720; // past the top the angle has started again
        // Fresh and burnt gas are never fully mixed, so the spark meets more or less of it than the average.
        float plug = burnt + .5f * bell() * burnt * (1 - burnt);
        // Overlapping ports push exhaust into the manifold of a rotary, so all its chambers breathe much the same mixture, and
        // its two plugs light all of a charge or nothing. What is breathed in now gets to the exhaust two turns later. So with
        // race ports the engine overshoots at idle: it fires for some turns, smothers itself, misses until it has cleared, and
        // fires again, about once in six turns. That is the brap. Faster, the charge is stirred more and stands more burnt gas.
        if (rotor) {
            breath += (burnt - breath) / (1 + .1f * chambers);
            plug = .5f + 10 * (.35f * burnt + .65f * breath + .1f * bell() * burnt * (1 - burnt) - SmotherLimit - .4f * above);
        }
        // Too much burnt gas or too slow a flame: part of the charge is missed, then all of it.
        float weak = clamp((plug - .5f) * 3, 0, 1) + clamp((c.length - 120) * .012f, 0, 1);
        c.energy = c.gas.fuel * clamp((.97f - weak) * (1 + rough * c.scatter), 0, .99f);
    }
    // Mixture that burns where it leaves the tailpipe goes off as a small explosion in three stages. The pressure jumps in a
    // tenth of a millisecond. For some milliseconds the gas burns in torn shreds, as loud as it can get: that is the crack.
    // The push also sets off the exhaust behind it, where muffler and tailpipe hum like a bottle: that is the boom. There is
    // little in between. A larger explosion burns longer, by the cube root of its heat.
    void explode(float size, float wait) {
        Blast *free = blast;
        for (auto &x : blast) if (x.peak == 0) { free = &x; break; }
        const float reach = expo(loge(size) / 3);
        *free = {0, wait, f[afterfireMs] * .001f * reach * (1 + .3f * noise()), f[afterfire] * reach * reach, 0, 0, 0, 0};
    }
    float explosions() {
        const float bright = clamp(2 * pi * f[afterfireHz] * dt, 0, .9f), dull = 2 * pi * 270 * dt;
        float crack = 0, push = 0;
        for (auto &x : blast) {
            if (x.peak == 0 || (x.wait -= dt) > 0) continue;
            x.age += dt;
            const float u = x.age / x.burn, burning = 1 / (1 + u * u * u * u), front = x.age / .00034f;
            x.fine += (noise() - x.fine) * bright, x.soft += (x.fine - x.soft) * bright, x.low += (x.soft - x.low) * dull;
            float torn = (x.soft - x.low) * 19 * burning;
            torn /= 1 + absolute(torn); // it cannot get louder than the gas can leave
            x.high += (torn - x.high) * clamp(bright * 1.5f, 0, .9f);
            crack += x.peak * (2.4f * x.high + (front < 12 ? .9f * (1 - front) * expo(-front) : 0));
            push += x.peak * burning;
            if (x.age > .1f) x.peak = 0;
        }
        const float loud = clamp(.36f * absolute(crack), 0, 1);
        hush = loud > hush ? loud : hush * (1 - dt / .06f);
        return crack + (4 + 4 * f[afterfireRing]) * body.tick(push) + 1.6f * f[afterfireRing] * hum.tick(push);
    }
    void tuneHum() {
        // The hot gas carries sound at about 560 m/s. Muffler volume and tailpipe hum like a bottle: a larger muffler or a
        // longer, thinner tailpipe is deeper. The whole length from collector to tip has a note too, with half a wave in it.
        // Packing takes the strength out of both, so an open exhaust rings on.
        const float volume = pipeArea[2] * (f[boxARatio] * f[boxAM] + f[boxBRatio] * f[boxBM]);
        const float bottle = 560 / (2 * pi) * root(pipeArea[5] / (volume * (f[tailM] + .0006f * f[tailMm])));
        const float pipe = 560 / (2 * (f[midM] + f[boxAM] + f[linkM] + f[boxBM] + f[tailM]));
        const float open = 1 - .5f * (f[boxALoss] + f[boxBLoss]), rings = (.4f + 1.2f * open) * (.6f + .4f * f[afterfireRing]);
        body.set(tangent(pi * clamp(bottle, 35, 220) / rate), 1.8f * rings);
        hum.set(tangent(pi * clamp(pipe, 35, 220) / rate), 4.7f * rings);
    }
    void light(int b, bool flame) {
        // Mixture in the pipe lights on hot metal, or when the next flame gas reaches it.
        float full = mixtureHeat * 1.177f * swept, hot = clamp((wallT[b] - 520) / 250, 0, 1);
        if (f[afterfire] > 0 && armed > 0) {
            if (calm > 0 || rich[b] < .12f * full || .5f + .5f * noise() > 1.5f * hot) return;
            const float size = clamp(rich[b] / full * (.55f + .45f * noise()), .03f, 1);
            rich[b] = 0;
            explode(size, 0);
            float wait = 0; // pockets of mixture that the first one lights
            for (int i = 0; i < 2; i++)
                if (.5f + .5f * noise() < .4f) wait += .02f + .012f * noise(), explode(size * (.35f + .25f * noise()), wait);
            calm = (.015f + .09f * (.5f + .5f * noise()) * (.4f + size)) / clamp(.1f + .9f * f[afterfire], 0, 1); // a small setting is rarer too
            if (size > loudest) loudest = size;
            return;
        }
        if (rich[b] < .1f * full || .5f + .5f * noise() > hot * (flame ? .45f : .16f)) return;
        // Cold walls and burnt gas stop part of it, and a pipe holds no more than about a third of a charge.
        // The flame needs a dozen milliseconds to run through it, as turbulent flames do at ten or twenty m/s.
        float share = .5f + .35f * noise(), heat = clamp(rich[b] * share, 0, .3f * full);
        rich[b] -= heat;
        float seconds = .014f + .006f * noise();
        bang[b] = bangLeft[b] = heat;
        bangRate[b] = 1 / (seconds * rate);
        float size = heat / (.3f * full);
        if (size > loudest) loudest = size;
    }
    void advance() {
        const float turn = speed * 6 * dt * pace;
        speed += slope;
        plate += (plateGoal - plate) * .002f;
        now++;
        if (charged && now % 4 == 0) { // too fast to hear
            for (int b = 0; b < 2; b++) flueT[b] += 4 * flueGlide[b];
            warm();
        }
        float push[2] = {0, 0}, admit[2] = {1 / second[0].flow, 1 / second[1].flow};
        float suck = 0, ports = 0, force[3] = {0, 0, 0}, moment = 0;
        for (int i = 0; i < chambers; i++) cylinder(cyl[i], i, turn, push, admit, suck, ports, force, moment);
        moment *= pace;
        sum += moment;
        phase += turn;
        if (phase >= 720) phase -= 720;
        // The valve jet breaks up across the port: .2 speed / bore, about 1 kHz, and broad above.
        float n = noise();
        sharpLow += (n - sharpLow) * .065f;
        sharpNoise = n - sharpLow;
        exhaust(push, admit);
        intake(suck, ports);
        if (charged) sum -= blower.drag, blower.pull(moment);
        const float ring = rings[0].tick(force[0]) + .8f * rings[1].tick(force[1]) + .7f * rings[2].tick(force[2]) +
                           .5f * rings[3].tick(force[1] + .4f * force[2]) + .4f * rings[4].tick(force[0] - force[2]);
        // The gain comes back out, so the hiss is as loud against every engine.
        out[3].put(now, ring + (wall - wallLow) / gain[2]);
    }

    // What the other two chambers of a rotor add to the wave in a port that they share. Each has to feel the gas of the
    // others: when one opens, its pressure drives burnt gas back into the one that is about to shut.
    float beside(int index, float Cylinder::*wave) const {
        float sum = 0;
        if (rotor)
            for (int i = index % count; i < chambers; i += count)
                if (i != index) sum += cyl[i].*wave;
        return sum;
    }
    void cylinder(Cylinder &c, int index, float turn, float *push, float *admit, float &suck, float &ports,
                  float *force, float &moment) {
        const int b = c.bank;
        Cylinder &own = cyl[rotor ? index % count : index]; // has the pipes
        const bool first = index < count, final = index >= chambers - count; // of those that share them
        const float before = c.at;
        float at = before + turn;
        // Table row for this angle, shared by volume and both valves.
        // At the top of the compression stroke both valves of a cylinder are shut in either set.
        if (at >= 720) c.cam = camOn;
        const float *exhausts = exhaustArea[c.cam], *intakes = intakeArea[c.cam], *when = timing[c.cam];
        float wrapped = at >= 720 ? at - 720 : at, x = wrapped * (Turn / 720.f);
        int i = int(x);
        x -= i;
        float swing = volumes[i + 1] - volumes[i], volume = swept * (volumes[i] + x * swing);
        float shut = exhausts[i] + x * (exhausts[i + 1] - exhausts[i]);
        float open = intakes[i] + x * (intakes[i + 1] - intakes[i]);
        const float asks = rotor && f[bridge] > 0 && when[2] > SlotOpens ? SlotOpens : when[2]; // where its intake begins
        if (before < asks && at >= asks) choose(c);
        if (before < when[3] && at >= when[3]) {
            prepare(c);
            c.tap += f[valveHit] * speed * .00055f;
        }
        if (before < when[1] && at >= when[1]) c.tap += f[valveHit] * speed * .0005f;
        // Second test: a spark just past the top, in the step that wraps the angle.
        if ((before < c.spark && at >= c.spark) || at >= c.spark + 720) {
            c.burning = sparkOn > .5f && !c.skip && c.energy > 0;
            c.burn = c.done = 0;
            c.spark = 1e9f; // one spark per charge
        }
        if (before < when[0] && at >= when[0]) {
            c.peak = c.high, c.high = 0;
            // A flame still travelling now goes out, and what is left can burn in the pipe. After a late spark
            // the gas is hot enough to burn on while it leaves.
            bool flame = c.done > .5f;
            c.kept = c.gas.mass;
            if (c.late <= 0) c.burning = false, c.done = 0;
            light(b, flame);
        }
        c.at = wrapped;

        // Piston. Solved for the mean pressure of the step.
        float half = .5f * c.gamma * (volume - c.volume), middle = .5f * (volume + c.volume), old = c.p;
        c.p *= (middle - half) / (middle + half);
        part[1] += .5f * (old + c.p) * (volume - c.volume);
        c.volume = volume;
        const float lift = c.gamma - 1, over = 1 / volume;
        if (c.burning) {
            c.burn += turn / c.length;
            float y = c.burn, done = y >= 1 ? 1 : 1 - expo(-5 * y * y * y);
            float heat = c.energy * (done - c.done);
            if (c.at > when[0] && c.at < 360) heat *= clamp(c.gas.mass / c.kept, 0, 1);
            if (heat > c.gas.fuel) heat = c.gas.fuel;
            c.done = done;
            c.p += lift * heat * over;
            part[0] += heat;
            float left = done >= 1 ? 0 : 1 - heat / (c.energy * (1 - done) + heat + 1e-9f);
            c.gas.fuel -= heat;
            if (c.gas.fuel < 0) c.gas.fuel = 0;
            c.gas.fresh *= left;
            if (y >= 1) c.burning = false;
        }
        float t = c.p * volume / (c.gas.mass * R);
        if (((now + index) & 15) == 0) {
            // Fit for the specific heats of burnt gas, and the common correlation for heat loss.
            c.gamma = clamp(1.338f - 6e-5f * t + 1e-8f * t * t, 1.22f, 1.34f);
            // Gas speed: piston, plus the stir of the burn.
            float wind = 2.28f * piston * speed + .3f;
            if (c.burning || (c.at < 130 && c.done > 0)) wind += .0017f * swept * c.p / (c.gas.mass * R);
            float h = 3.26f * expo(-.2f * loge(boreM) + .8f * loge(c.p * .001f * wind) - .55f * loge(t));
            c.lose = h * (headArea + 4 * volume / boreM) * dt;
        }
        float loss = c.lose * (t - 450);
        c.p -= lift * loss * over;
        part[4] += loss;
        float leak = (c.p - P0) / c.p * 1.5f * dt; // past the rings
        c.p *= 1 - leak * c.gamma;
        c.gas.mass *= 1 - leak;

        // Exhaust valve and header.
        auto &h = own.header;
        if (first) h.read(now, sharp);
        const float met = 2 * h.b + beside(index, &Cylinder::out);
        float q = 0, z = h.flow, wave = h.b;
        c.out = 0;
        // The gas in the pipe is pushed by the volume that comes in. A given mass of hot gas pushes harder
        // than cold air from a cylinder that did not fire.
        if (shut > 0 && c.p > P0 + met) z *= clamp(t / portT[b], .3f, 3);
        const float fill = c.gamma * R * dt * over;
        if (shut > 0) {
            float pipe = P0 + met, pipeT = gasT[b];
            if (pipe < .25f * P0) pipe = .25f * P0;
            float way = shut;
            if (pipe > c.p) {
                // With the throttle shut the pipe blows back into a half-empty cylinder. The port is shaped for the
                // way out: running back, the jet lets go of the valve once the lift passes a tenth of its diameter,
                // and flaps. Only eddies as wide as the port change the whole flow, and they turn over a few hundred
                // times a second. About 18% deep, and never the same twice. Below that lift it clings and is steady.
                c.eddy += (noise() - c.eddy) * .02f;
                c.flap += (c.eddy - c.flap) * .02f;
                way *= clamp(1 + 4.5f * (1 - slosh[b]) * clamp((shut * overValve - .08f) / .06f, 0, 1) * c.flap, .3f, 1.7f);
            }
            q = orifice(c.p, t, pipe, pipeT, way, z, fill * (c.p > pipe ? t : pipeT));
            float dm = q * dt, from = q > 0 ? t : pipeT;
            c.p -= fill * from * q;
            const float drop = c.p - pipe - z * q;
            if (q > 0) {
                Parcel gone = {0, 0, 0, 0};
                c.gas.give(gone, dm);
                // The few percent that every burn leaves are too thin to light. A missed charge is not.
                if (gone.fuel > .3f * mixtureHeat * gone.mass) rich[b] += gone.fuel;
                if (rotor && gone.mass > 0) {
                    const float mix = clamp(gone.mass / Pocket, 0, 1);
                    freshNear[b] += (gone.fresh / gone.mass - freshNear[b]) * mix;
                    fuelNear[b] += (gone.fuel / gone.mass - fuelNear[b]) * mix;
                }
                outMass[b] += dm, outHeat[b] += dm * t;
                part[2] += dm * enthalpy(t);
            } else {
                c.gas.mass -= dm;
                part[2] += dm * enthalpy(pipeT);
                // Much of the exhaust of a rotor comes back. After a burn it smothers the next ones. After a miss it is mixture
                // that has not burnt, which lets them light. That fuel is no longer in the pipe.
                if (rotor) {
                    const float fuel = -dm * fuelNear[b], left = rich[b] - fuel;
                    c.gas.fresh -= dm * freshNear[b], c.gas.fuel += fuel;
                    rich[b] = left > trace ? left : trace;
                }
            }
            // A jet that runs back breaks up inside the cylinder, so little of its noise reaches the pipe.
            float grit = f[valveNoise] * (q > 0 ? 1 : 1 - .85f * above);
            const float still = pipe - P0 - h.b;
            wave = still + z * q + grit * sharpNoise * drop * clamp(3 * shut / pipeArea[0], 0, 1);
            c.out = wave - still;
        }
        if (final) {
            h.forth.put(now, rotor ? h.b + c.out + beside(index, &Cylinder::out) : wave);
            // One velocity head is lost in the bends and where the header meets the collector.
            own.ease = 1 / (h.flow + headerDrag * absolute(own.last));
            push[b] += 2 * h.a * own.ease;
            admit[b] += own.ease;
        }

        // Intake valve and runner.
        auto &r = own.runner;
        auto &back = own.runnerGas;
        if (first) r.read(now);
        float into = 0, bounce = r.b;
        c.in = 0;
        if (open > 0) {
            t = c.p * volume / (c.gas.mass * R);
            bool returning = back.mass > 1e-8f;
            float fromT = returning ? back.heat / back.mass : manifold + 8;
            // Pressure waves are linear here. Behind a shut plate at high speed they would swing below
            // vacuum and drain the cylinder to nothing. Real gas thins out and stops flowing first.
            float least = .4f * (P0 + plenum), port = P0 + (2 * r.b + beside(index, &Cylinder::in));
            if (port < least) port = least;
            bounce = port - P0 - r.b;
            into = -orifice(c.p, t, port, fromT, open, runnerFlow, fill * (c.p > port ? t : fromT));
            c.in = -runnerFlow * into;
            float dm = into * dt;
            c.p += fill * (into > 0 ? fromT : t) * into;
            part[3] += dm * enthalpy(into > 0 ? fromT : t);
            if (into <= 0) {
                c.gas.heat = c.gas.mass * t;
                c.gas.give(back, -dm);
            } else {
                if (returning) {
                    if (dm > back.mass) dm = back.mass;
                    back.give(c.gas, dm);
                    dm = into * dt - dm;
                }
                const float share = row[index % count][charge];
                c.gas.mass += dm, c.gas.fresh += dm * share;
                c.gas.fuel += dm * share * mixtureHeat * fuelOn * c.feed;
            }
        }
        if (final) {
            // forth runs to the plenum
            r.forth.put(now, rotor ? r.b + c.in + beside(index, &Cylinder::in) : bounce - runnerFlow * into);
            own.easeIn = 1 / (runnerFlow + runnerDrag * absolute(own.lastIn));
            suck += 2 * r.a * own.easeIn;
            ports += own.easeIn;
        }

        // Torque from the slope of the volume, valid at rest as well.
        moment += (c.p - P0) * swept * swing * (Turn / (4 * pi));
        // The block feels what is new in the cylinder pressure, and the taps of the valves.
        float bar = c.p * 1e-5f;
        if (bar > c.high) c.high = bar;
        c.slow += (bar - c.slow) * .012f;
        float hit = bar - c.slow + c.tap, along = row[index % count][place];
        c.tap -= c.tap * .06f;
        force[0] += hit * along, force[1] += hit * (2 * along * along - 1), force[2] += hit;
    }

    // Wave into the pipe behind the join, from the pressure p at the join. A turbine stands in between.
    float enter(int b, float p, float resist) {
        if (!turbine) return p - mid[b].b;
        const float q = (p - 2 * mid[b].b + blower.ease(b)) / (mid[b].flow + resist);
        blower.push(b, q, p, portT[b]);
        return mid[b].b + mid[b].flow * q;
    }
    void exhaust(const float *push, const float *admit) {
        const bool merge = f[join] == 2;
        float node[2], heavy[2], own[2], resist[2] = {0, 0}, ease[2] = {0, 0};
        for (int b = 0; b < 2; b++) {
            second[b].read(now, sharp);
            if (!merge || b == 0) mid[b].read(now, sharp);
            // All headers of one side, the pipe behind them, and any fire in it.
            float fire = 0;
            if (bangLeft[b] > 0) {
                float done = 1 - bangLeft[b] / bang[b];
                float burn = bang[b] * bangRate[b] * 6 * (done + .02f) * (1.02f - done);
                if (burn > bangLeft[b]) burn = bangLeft[b];
                bangLeft[b] -= burn;
                if (bangLeft[b] < .01f * bang[b]) bangLeft[b] = 0;
                fire = .33f * burn * rate / (second[b].flow * second[b].flow * pipeArea[1] * pipeArea[1]);
            }
            float p = (push[b] + 2 * second[b].b / second[b].flow + fire) / admit[b];
            for (int i = 0; i < count; i++)
                if (cyl[i].bank == b) {
                    auto &c = cyl[i];
                    c.last = (2 * c.header.a - p) * c.ease;
                    c.header.back.put(now, c.header.a - c.header.flow * c.last);
                }
            // Where the headers meet, eddies shake the gas by a few percent of its velocity head.
            eddy[b] += (noise() - eddy[b]) * .065f;
            float leaving = (p - 2 * second[b].b) / second[b].flow;
            // They need gas that passes through. With the throttle shut and no burns it only swings to and fro, as
            // strongly as at full load but with a tenth of it or less moving on. Then there is little hiss. Idle is
            // left as it was, by choice.
            net[b] += (leaving - net[b]) * .0003f, swing[b] += (absolute(leaving) - swing[b]) * .0003f;
            slosh[b] = above * (1 - clamp(4 * absolute(net[b]) / (swing[b] + 1e-6f), 0, 1));
            second[b].forth.put(now, p - second[b].b + 4 * (1 + (f[meetNoise] - 1) * above) * (1 - slosh[b]) * f[valveNoise] * eddy[b] * headerDrag * leaving * absolute(leaving));
            rich[b] -= (rich[b] - trace) * clamp(leaving, 0, 1) * dt * 250;
            // Gas swinging from one side into the other has to turn round in the merge. Without that loss it rings,
            // and the wave steepens into a buzz.
            heavy[b] = 1 / (second[b].flow + (merge && turned[b] < 0 ? slosh[b] * turnDrag * -turned[b] : 0));
            node[b] = 2 * second[b].a * heavy[b];
            own[b] = heavy[b];
            if (turbine) resist[b] = blower.resist(b, portT[b]), ease[b] = blower.ease(b);
            if (!merge || b == 0) node[b] += (2 * mid[b].b - ease[b]) / (mid[b].flow + resist[b]), heavy[b] += 1 / (mid[b].flow + resist[b]);
        }
        if (merge) {
            float p = (node[0] + node[1]) / (heavy[0] + heavy[1]);
            for (int b = 0; b < 2; b++) {
                turned[b] = (2 * second[b].a - p) * own[b];
                second[b].back.put(now, second[b].a - second[b].flow * turned[b]);
            }
            mid[0].forth.put(now, enter(0, p, resist[0]));
        } else {
            float pa = node[0] / heavy[0], pb = node[1] / heavy[1];
            if (f[join] == 1) { // the gas in the cross pipe has mass: slow swings pass, fast ones do not
                float h = dt * pipeArea[6] / .2f;
                cross = (cross + h * (pa - pb)) / (1 + h * (1 / heavy[0] + 1 / heavy[1] + crossDrag * absolute(cross)));
                pa -= cross / heavy[0], pb += cross / heavy[1];
            }
            second[0].back.put(now, pa - second[0].a), mid[0].forth.put(now, enter(0, pa, resist[0]));
            second[1].back.put(now, pb - second[1].a), mid[1].forth.put(now, enter(1, pb, resist[1]));
        }
        float air = 0, boom = 0;
        if (f[afterfire] > 0) calm -= dt, boom = explosions() / gain[0];
        for (int b = 0; b < (merge ? 1 : 2); b++) {
            boxA[b].read(now); // waves spread out in a chamber and do not steepen
            link[b].read(now, sharp);
            boxB[b].read(now);
            tail[b].read(now, sharp);
            // Packing takes more the higher the note.
            boxA[b].a = felt[b][0] += (boxA[b].a - felt[b][0]) * felting[0];
            boxB[b].a = felt[b][1] += (boxB[b].a - felt[b][1]) * felting[1];
            step(mid[b], boxA[b], now, drag[1], .8f * f[boxALoss]);
            step(boxA[b], link[b], now, drag[2], .8f * f[boxALoss]);
            step(link[b], boxB[b], now, drag[3], .8f * f[boxBLoss]);
            step(boxB[b], tail[b], now, drag[4], .8f * f[boxBLoss]);
            // Open end. Lows turn round with opposite sign, highs leave. The corner is c / radius.
            float wave = tail[b].a, c = tail[b].flow * pipeArea[5];
            tip[b] += (wave - tip[b]) * clamp(c / (f[tailMm] * .0005f) * dt, 0, .9f);
            const float z = tail[b].flow, leaves = 4 * tip[b] / (z + root(z * z + 8 * exitDrag * absolute(tip[b])));
            tail[b].back.put(now, tip[b] - z * leaves);
            // The air outside feels the volume that comes out, not its mass. Hot gas is thin, so the same wave
            // moves more of it: that is why a firing engine is louder than one that only pumps.
            thin[b] += (tipT[b] * (1 / 650.f) - thin[b]) * .002f;
            out[b].put(now, (wave - tip[b]) * thin[b] * (1 - .53f * hush) + boom);
            // Jet: noise around .2 speed / bore, growing with the square of the speed, as eddies at the
            // end of a pipe do while the pipe is narrow against the wavelength. The eddies need
            // about ten bores of travel to build up, so the jet follows a smoothed speed.
            float jetSpeed = leaves * R * 650 * thin[b] / (P0 * pipeArea[5]);
            gust[b] += (absolute(jetSpeed) - gust[b]) * .012f;
            float u = clamp(gust[b], 0, 160) * .01f, k = clamp(u * 100 * 2.5f / (f[tailMm] * .001f) * dt, 0, .9f);
            jet[b] += (u * u * noise() - jet[b]) * k;
            jetLow[b] += (jet[b] - jetLow[b]) * k * .4f;
            air += jet[b] - jetLow[b];
        }
        out[4].put(now, air);
    }

    void intake(float suck, float ports) {
        // Plenum: runners on one side, the plate on the other. The pressure of this step is solved
        // together with every flow that depends on it.
        const float k = dt * 1.4f * R * manifold / (f[plenumL] * .001f), stiff = 1 / (1 + k * ports);
        duct.read(now);
        snorkel.read(now);
        float still = (plenum + k * suck) * stiff;
        // Open area of a plate that turns through 80 degrees.
        float x = plate * 1.396f, area = plateArea * (1 - sine(pi / 2 - x)) * 1.21f + f[bypassMm2] * 1e-6f;
        float q = orifice(P0 + still, manifold, P0 + 2 * duct.b, manifold, area, duct.flow, k * stiff);
        plenum = still - k * stiff * q;
        float drop = plenum - 2 * duct.b - duct.flow * q;
        // Jet past the plate. It breaks up on the plenum side, and no sound gets back through a gap where the
        // air itself moves at the speed of sound. So it is heard in puffs, as each stroke lets the plenum fill.
        float rush = absolute(drop) / (.5f * P0);
        float slack = clamp(((P0 + plenum) / (P0 + 2 * duct.b) - .53f) / .47f, 0, 1);
        float hiss = noise(), whistle = .06f * hiss * absolute(drop) * clamp(rush, 0, 1) * slack * clamp(area / bore(f[ductMm]), 0, 1);
        duct.forth.put(now, duct.b + duct.flow * q + whistle);
        // The thin wall of the plenum lets the same jet out into the engine bay, past every pipe, so this hiss has
        // no pitch. It is full while the jet is at the speed of sound, fades as the plenum fills and is gone with the
        // plate open. That it does not grow with the gap is a choice: it must not swamp the engine at light load.
        wall += ((rotor ? RotorHiss : Hiss) * hiss * clamp(2 * rush * rush, 0, 1) - wall) * .22f; // to 4 kHz
        wallLow += (wall - wallLow) * .065f;                                // from 1 kHz
        for (int i = 0; i < count; i++) {
            auto &c = cyl[i];
            c.lastIn = (2 * c.runner.a - plenum) * c.easeIn;
            c.runner.back.put(now, c.runner.a - runnerFlow * c.lastIn);
        }
        if (charged) {
            // The inlet pipe leads straight from the wheel to an open filter, without an airbox. Wheel and filter each soak
            // up part of a wave, or the pipe would ring like a flute.
            duct.back.put(now, blower.breathe(speed, plenum, duct.a, duct.flow) - duct.a);
            snorkel.forth.put(now, .7f * snorkel.b + snorkel.flow * blower.voice);
        } else {
            const float kb = dt * 1.4f * R * outside / (f[airboxL] * .001f);
            airbox = (airbox + kb * 2 * (duct.a / duct.flow + snorkel.b / snorkel.flow)) /
                     (1 + kb * (1 / duct.flow + 1 / snorkel.flow));
            duct.back.put(now, airbox - duct.a);
            snorkel.forth.put(now, airbox - snorkel.b);
        }
        mouth += (snorkel.a - mouth) * clamp(347 / (f[snorkelMm] * .0005f) * dt, 0, .9f);
        snorkel.back.put(now, charged ? -.8f * mouth : -mouth);
        if (charged) {
            // The valve of a Roots charger leads back to the inlet, so it is heard from there.
            const float vented = blower.vented();
            const bool apart = blower.kind != Roots;
            out[5].put(now, 65 * (snorkel.a - mouth) / (snorkel.flow * blower.scale) + (apart ? 0 : vented));
            out[6].put(now, apart ? vented : 0);
        } else out[2].put(now, snorkel.a - mouth);
    }

    // Runs the engine warm at full throttle once to find its peak torque and the size of each signal.
    // Several speeds, since a single one may sit on a resonance of the pipes.
    void measure(float *levels) {
        for (auto &g : gain) g = 1;
        noise.seed = 1234567;
        rest();
        hose(.05f); // a nearly rigid duct, or the loss would turn up all that it does not take
        if (charged) blower.warm(); // spinning up would take longer than the whole measurement
        const float at[] = {.7f, .56f, .84f};
        double power[4] = {0, 0, 0, 0};
        int total = 0;
        float best = 0;
        for (int i = 0; i < 2; i++) gasT[i] = 1300, wallT[i] = 1000;
        for (int k = 0; k < 3; k++) {
            int settle = int((k ? .1f : .3f) * rate / 2), listen = int((k ? .1f : .2f) * rate / 2), n = 0;
            double turning = 0;
            for (int i = 0; i < settle + listen; i++) {
                if (i % 32 == 0) begin(at[k] * f[redlineRpm], 1, 1, 1, 32);
                Signals s;
                frame(s);
                if (i >= settle) {
                    total++;
                    power[0] += .5f * (s.exhaust[0] * s.exhaust[0] + s.exhaust[1] * s.exhaust[1]);
                    power[1] += s.intake * s.intake, power[2] += s.block * s.block, power[3] += s.air * s.air;
                }
                if (i % 32 == 31) {
                    end();
                    if (i >= settle) turning += torque, n++;
                }
            }
            if (n && turning / n > best) best = float(turning / n);
        }
        for (int j = 0; j < 4; j++) levels[j] = 1 / (root(float(power[j] / total)) + 1e-9f);
        levels[3] *= f[tipNoise];
        levels[4] = best;
    }
};
} // namespace
