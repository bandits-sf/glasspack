// What presses air into the engine. There are three kinds.
//
// Turbo: exhaust gas turns a turbine, which turns a compressor wheel on the same shaft.
//
//   inlet pipe -> compressor -> charge pipe -> duct -> throttle -> plenum
//                     |              '-> relief valve -> horn
//                   shaft
//                     |
//      mufflers <- turbine <- collector       one of these for each exhaust that leaves the engine
//
// Centrifugal: the same wheel, turned by a belt. No turbine and no lag, but boost only comes with revs, by their square.
// Roots: two rotors with four lobes each, turned by a belt. They carry a fixed volume of air each turn, so boost is there
// from low revs. A valve lets the air round them when the throttle is shut. Both belts take their work from the crank.
//
// Lag, boost, blowoff and flutter are not played on cue. They follow from the speed of the shaft and the air in the pipe.
// What is heard is air that wheel and valve tear up, at the rate and strength of the flow at that moment. It goes out
// through the inlet pipe and the horn.
#pragma once
#include "pipes.h"
#include "spec.h"
namespace {
// Turbulence is smooth to the ear: many small eddies at once, never single ones. Both of these have a mean square of 1.
struct Eddies { // of all sizes up to a largest one, which passes at hz
    float a, b;
    float tick(Noise &noise, float hz, float dt) {
        const float k = clamp(2 * pi * hz * dt, .003f, .7f);
        a += (noise() - a) * k, b += (a - b) * k;
        return 3.5f * b / root(k);
    }
};
struct Swirl { // carried round by the wheel, so they pass at turns of a phase, more or less by width in Hz
    Eddies in, side;
    float phase;
    float tick(Noise &noise, float turns, float width, float dt) {
        phase += turns;
        if (phase >= 1) phase -= 1;
        const float x = 2 * phase - 1, y = x < .5f ? x + .5f : x - 1.5f; // a quarter turn apart
        return in.tick(noise, width, dt) * sine(pi * x) + side.tick(noise, width, dt) * sine(pi * y);
    }
};
enum Kind { NoCharger, Turbo, Centrifugal, Roots };
struct Charger {
    // Fixed.
    Kind kind;
    float ratio, displacement, leak; // turns of the rotors for one of the crank, m3 per turn, gap around them in m2
    float redline;                   // rpm
    float dt, target; // target: boost the wastegate holds, Pa
    float design;     // rad/s at which the compressor makes that boost
    float work;       // J per kg of air at that speed
    float best;       // kg/s through all compressors at that speed, where the pressure is highest
    float scale;      // the same for a charger that fits the engine. Sound is measured by it, whatever size is chosen
    float column;     // area over length of the air that has to turn round, m
    float stiff;      // Pa per kg in the charge pipe
    float throat, valve; // turbine and relief valve, m2
    float tip, inducer;  // speed of the blade tips at design speed, m/s, and area of all inlets, m2
    float eye, seat;     // half the diameter of a wheel, about the size of its inlet, and bore of the relief valve, m
    float maze, share;   // Pa per kg/s that a turbine holds back of the pulses, kg/s through one compressor at best
    float inertia;       // kg m2, all shafts
    float hiss, tone, vent;

    // Moving.
    float spin;             // share of the design speed
    float flow, pressure;   // through the compressor in kg/s, in the charge pipe in Pa above ambient
    float gate, lift, blow; // wastegate over turbine area, relief valve 0..1, flow through it
    float last[2], back[2]; // through each turbine in kg/s, pressure before it
    float steady[2], hold[2]; // the same flow without its pulses, and what holds those back now, Pa per kg/s
    float power;            // from the turbines in this step, W
    float turn, beat, tooth; // of the shaft, of its blades or lobes and of the gears between the rotors, 0..1
    float drag;             // of the belt on the crank, N m
    float mean, size, jerk; // of the crank torque in N m, how much it swings, and that swing as the belt passes it on, -1..1
    float slip, shed;       // air that runs back around the blades
    float kick;             // pressure of the exhaust on the wheel now, against its mean
    float voice;            // air that the wheel pushes back into the inlet pipe, as heard, kg/s
    Eddies churn, spray;    // at the wheel, in the valve
    Swirl gap, tips;        // through the gap around the wheel, off the tips of the blades
    Pipe<FixedLine<64>> horn; // outlet of the relief valve
    float lip, force;       // pressure at its mouth, and how hard the valve blows, 0..1
    int now;
    Noise noise; // its own, so an engine without a charger draws the same numbers as before

    void setup(float step, const float *f) {
        kind = Kind(int(f[charger] + .5f));
        dt = step, target = f[boostBar] * 1e5f, redline = f[redlineRpm];
        // Exhausts that stay apart have a turbo each. A belt turns only one charger, so that is as large as both together.
        const bool two = f[join] != 2;
        const float wheels = two && kind == Turbo ? 2 : 1, mm = f[wheelMm] * (two && kind != Turbo ? 1.4142f : 1);
        const float d = mm * .001f, face = bore(mm);
        // Tip speed for the pressure ratio, at 75% efficiency and with air that leaves at 85% of the tip speed.
        tip = root(472900 * (expo(.2857f * loge(1 + target / P0)) - 1));
        design = 2 * tip / d, work = .85f * tip * tip;
        best = wheels * .07f * face * tip;
        inducer = wheels * .5f * face, eye = .5f * d, seat = f[reliefMm] * .001f;
        column = inducer / 1.2f; // the pipes on both sides hold it, so it turns round smoothly
        stiff = 1.4f * R * 330 / (f[chargeL] * .001f);
        const float draws = f[rotary] >= .5f ? .88f : .5f; // share of the litres that a turn takes in
        const float fill = draws * f[litres] * .001f * .95f * (1 + target / P0) * 300 / 312; // m3 per turn. K, outside and in the cylinders
        scale = .262f * fill * redline / 60 * P0 / (R * 300);
        // The housing of a turbine fits the gas of the engine, so a large wheel does not get a larger one than that. Above
        // .8 bar it has to be tighter, and above 1.4 more so, or the gas would not press hard enough on the wheel to hold the
        // boost. That of a small wheel is tight already.
        const float tight = target > .8e5f ? (P0 + .8e5f) / (P0 + target) : 1;
        const float fit = 1.05f * scale / (wheels * .07f * tip) * tight * (tight < .762f ? tight : .762f);
        throat = .2f * (face < fit ? face : fit);
        // The ports of a rotary overlap. Against an exhaust that is all but stopped it would breathe that in and never fire.
        if (f[rotary] >= .5f && throat < .2f * .45f * fit) throat = .2f * .45f * fit;
        valve = .7f * bore(f[reliefMm]);
        share = best / wheels, maze = target / share;
        inertia = wheels * 51 * d * d * d * d * d; // 60 mm across weighs in at 4e-5
        tone = f[whistle], hiss = f[boostNoise], vent = f[reliefVent];
        if (kind == Roots) {
            // Geared to fill the engine at full boost, with an eighth more for what leaks back. Rotors stay below 20000 rpm.
            displacement = 3.4f * d * d * d, leak = .008f * face;
            ratio = clamp(1.12f * fill / displacement, .1f, 20000 / redline);
            design = ratio * redline * pi / 30;
            scale = best = displacement * ratio * redline / 60 * P0 / (R * 300) / 2.4f; // so that both kinds have the same scale
            // The valve around the rotors is part of the charger, and it leads back to the inlet.
            valve = .3f * face, seat = .6f * d, vent = 0;
        }
        if (kind == Centrifugal) valve *= 2.5f; // a belt does not let go, so it needs a wider one
        horn.tune(.09f, sound(300), bore((kind == Roots ? 1000 * seat : f[reliefMm]) + 1), 1 / dt);
        horn.wear(.1f, .06f);
        noise.seed = 0x1f123bb5u;
    }
    void warm() { spin = 1, pressure = target; } // at full boost

    // Turbine and wastegate side by side, as a resistance in Pa per kg/s. t: gas temperature.
    float jet(int b, float t) const {
        const float area = throat * (1 + gate);
        return R * t / (2 * (P0 + back[b]) * area * area) * absolute(last[b]);
    }
    // The housing breaks up pulses as well, and a wheel that turns faster than the gas throws them back. Without that the
    // exhaust would be louder off the gas than on it. Steady gas passes, so ease() gives back what this takes from it, Pa.
    float resist(int b, float t) const { return hold[b] + jet(b, t); }
    float ease(int b) const { return hold[b] * steady[b]; }
    // q went through, from pressure p. Only the jet onto the wheel turns it.
    void push(int b, float q, float p, float t) {
        power += .7f * q * q / (1 + gate) * R * t * jet(b, t) / (P0 + back[b]);
        last[b] += .5f * (q - last[b]), steady[b] += (q - steady[b]) * dt / .03f;
        hold[b] = maze * (1 + 4 * spin * spin * clamp(1 - steady[b] / share, 0, 1));
        back[b] += (clamp(p, -.5f * P0, 8 * P0) - back[b]) * .0005f;
        if (b == 0) kick = clamp((p + 5000) / (absolute(back[b]) + 5000), 0, 3);
    }
    // Torque of the crank in this step, N m. Every stroke jerks the belt.
    void pull(float torque) {
        mean += (torque - mean) * dt / .05f, size += (absolute(torque - mean) - size) * dt / .05f;
        jerk += (clamp((torque - mean) / (2 * size + 1), -1, 1) - jerk) * .05f;
    }
    // Shaft and air through a wheel, for one step. rpm: of the crank. Returns the flow as a share of the best.
    float wheel(float rpm) {
        // Shaft. In the wrong gear for its speed a turbine wastes most of the gas, so a slow one gains speed slowly.
        // A wheel in stall stirs the same air over and over, which costs it more than it delivers.
        const float w = flow / best, stall = clamp((spin - w) / (spin + .05f), 0, 2);
        const float air = work * spin * spin * (absolute(flow) + .5f * best * stall), rub = 300 * spin * spin * spin;
        if (kind == Turbo) {
            spin += (power - air - rub) / (inertia * design * design * (spin + .1f)) * dt;
            spin = clamp(spin, 0, 1.8f), power = 0;
        } else {
            spin = clamp(1.1f * rpm / redline, 0, 1.8f); // a little fast, for what the pipes cost at full flow
            drag = (air + rub) / (.8f * pi / 30 * (rpm + 60)); // a fifth is lost in gears and belt
        }

        // Pressure a compressor makes. Best at one flow, 70% of that when it stalls. Backwards it only resists.
        //
        //   rise  .--''--.
        //     __-'        '-.      Left of the top less flow means less pressure. Then the air in the pipe is
        //   \/|              '.    stronger than the wheel and runs back through it, until the pipe has emptied
        //     0     flow           enough for the wheel to win again. That beat is the flutter.
        const float s = spin, u = s > 1e-4f ? w / s : 2, over = w - s;
        // Pipes and valve of a centrifugal charger are wide, so there the wheel chokes first.
        const float choke = kind == Centrifugal && over > 2 ? .4f * (over - 2) * (over - 2) : 0;
        // Slow blades do not throw the air hard enough for it to turn round. A turbo falls through that range at once, but a
        // belt brings a wheel down slowly, so there the flutter weakens and ends at some 60% of the redline.
        const float dip = kind == Centrifugal ? .3f * clamp((s - .62f) / .35f, 0, 1) : .3f;
        float rise = w < 0 ? (1 - dip) * s * s + .2f * w * w : u < 1 ? s * s * (1 - dip + dip * u * u * (3 - 2 * u)) : s * s - .05f * over * over;
        // A wheel far too small for its engine would starve it. By choice it costs no more than .12 bar, so any size runs.
        rise = 1.1f * target * (rise - choke);
        if (rise < -12000) rise = -12000;
        flow += column * (rise - pressure) * dt;
        return w;
    }
    // The same for a pair of rotors.
    float rotors(float rpm) {
        spin = rpm / redline;
        const float back = pressure > 0 ? orifice(P0 + pressure, 330, P0, 330, leak, 0, 0) : 0;
        flow += (displacement * ratio * rpm / 60 * P0 / (R * 300) - back - flow) * dt / .003f;
        drag = 2 * spin + displacement * ratio / (2 * pi) * clamp(pressure, 0, 4 * P0) / .65f;
        return flow / best;
    }
    // One step. plenum: behind the throttle, wave and z: arriving through the duct and its resistance. Returns the pressure
    // at the end of the duct.
    float breathe(float rpm, float plenum, float wave, float z) {
        const float w = kind == Roots ? rotors(rpm) : wheel(rpm);

        // Relief valve: held shut by a spring and the pressure behind the throttle, so it opens when that one shuts.
        // That of a Roots charger opens sooner, and when the boost is far too high.
        float open = clamp((pressure - plenum - (kind == Roots ? 40000 : 60000)) / 30000, 0, 1);
        if (kind == Roots && pressure > 1.2f * target) open = 1;
        lift += (open + trace - lift) * dt / (open > lift ? (kind == Turbo ? .006f : kind == Centrifugal ? .02f : .05f) : .04f);
        const float k = dt * stiff;
        blow = pressure > 0 && valve > 0 ? orifice(P0 + pressure, 330, P0, 330, valve * lift, 0, k) : 0;
        pressure = (pressure + k * (flow - blow + 2 * wave / z)) / (1 + k / z);
        // The valve of a Roots charger also lets air in, past rotors that are too small to feed the engine. It opens sooner
        // at low revs, or such an engine would hardly start.
        if (kind == Roots) {
            const float least = -12000 * clamp(2 * spin, 0, 1);
            if (pressure < least) pressure = least;
        }

        // Wastegate. It holds the boost, and lets go as well when the exhaust backs up behind a turbine that is too small.
        const float full = back[0] > back[1] ? back[0] : back[1];
        gate += (trace + 1.5f * clamp((pressure / target - .92f) / .16f, 0, 1) + 10 * clamp((full - 2.5f * target - 1e5f) / 1e5f, 0, 1) - gate) * dt / .04f;
        if (kind == Roots) howl(w);
        else murmur(w);
        return pressure;
    }
    // The rotors as the inlet pipe feels them. They do not press the air together. Each chamber opens to the full pressure
    // behind them, which rushes in: a dull knock, eight times a turn, that runs together into the whine. So it follows the
    // revs in pitch and the boost in strength, and nearly goes when the valve opens. The gears that keep the rotors apart
    // add a thin high note that is there at any load.
    void howl(float w) {
        const float shaft = design * spin / (2 * pi), hz = 8 * shaft, full = clamp(pressure / target, 0, 1.5f);
        const float rush = churn.tick(noise, 700 + 1800 * spin, dt);
        // The belt is not stiff. Each stroke of the engine tugs at the pitch and leans on the strength.
        const float tug = 1 + .15f * churn.b + .02f * jerk;
        turn += shaft * dt * tug, beat += hz * dt * tug, tooth += 46 * shaft * dt * tug;
        turn -= int(turn), beat -= int(beat), tooth -= int(tooth);

        const float a = pi * (2 * beat - 1), lag = a + .6f * sine(a); // steep where it opens, slower after
        const float knock = expo(1.6f * sine(pi / 2 - absolute(lag))) - 1.75f;
        const float uneven = (1 + .2f * sine(pi * (2 * turn - 1))) * (1 + 3 * churn.b) * (1 + .5f * jerk);
        const float top = 46 * shaft / 4000, gears = sine(pi * (2 * tooth - 1)) / (1 + top * top);
        voice = hiss * best * .02f * spin * absolute(w) * rush + tone * best * (.05f * (.05f + full) * spin * uneven * knock + .02f * spin * gears);
    }
    // The air at the wheel as the inlet pipe feels it. Levels, bands and the shape of a beat follow recordings of real cars.
    void murmur(float w) {
        const float shaft = design * spin / (2 * pi), blades = 6 * shaft;

        // Blades meet the air at the right angle at one flow only. With less it slips back around them, in two bands: about
        // half as often as the blades pass, and a little more often. Each time the flow turns round both swell and fade
        // in some 25 ms, and that is the "tss-tss-tss" of a flutter. In good flow there is only a rush, pushed by each firing.
        const float past = absolute(flow) / (1.2f * inducer);
        const float rush = churn.tick(noise, .4f * (past + .3f * tip * spin) / eye, dt);
        const float low = gap.tick(noise, .45f * blades * dt, 450, dt), high = tips.tick(noise, 1.2f * blades * dt, 1800, dt);
        const float back = clamp(-w, 0, 1.5f);
        slip += (1.2f * back * back * spin + trace - slip) * dt / .005f, shed += (slip - shed) * dt / .005f; // eddies take a moment to form
        const float push = spin * absolute(w) * (.5f + .5f * kick);
        // The rush is that of the air the engine takes, whatever the size of the wheel.
        const float torn = (kind == Turbo ? .02f : .012f) * best / scale * push * rush + shed * (.06f * rush + .15f * low + .15f * high);

        // The whistle: one note where the blades pass and a little of the shaft itself below. It wavers with the air, and
        // the ear likes it better the lower it is, so it fades towards the top.
        turn += shaft * dt * (1 + .15f * churn.b);
        if (turn >= 1) turn -= 1;
        beat += blades * dt * (1 + .15f * churn.b);
        if (beat >= 1) beat -= 1;
        const float top = blades / 6000, uneven = 1 + .25f * sine(pi * (2 * turn - 1));
        float sing = sine(pi * (2 * beat - 1)) * uneven / (1 + top * top) + .04f * sine(pi * (2 * turn - 1));
        if (kind == Centrifugal) { // it has short blades between the long ones, which are heard an octave up
            const float twice = 2 * beat - int(2 * beat);
            sing += .8f * sine(pi * (2 * twice - 1)) / (1 + 4 * top * top);
            sing *= 2.5f * spin, kick = 1 + 1.5f * jerk; // the belt turns it at idle too, where it is quiet
        }
        const float loud = .04f * spin * clamp(.2f + w, 0, 1.2f) * (1 + 4 * churn.b) * (.7f + .3f * kick);

        voice = hiss * (scale * torn - .1f * flow) + tone * scale * loud * sing;
    }
    // Air that leaves the horn of the relief valve, on the scale of Signals. The higher the pressure, the finer the eddies:
    // it starts as a hiss and ends as a sigh.
    float vented() {
        if (valve <= 0) return 0;
        now++;
        horn.read(now);
        const float speed = root(1.7f * clamp(pressure, 0, 57000));
        const float torn = spray.tick(noise, .2f * speed / (.25f * seat * lift + .003f), dt);
        horn.forth.put(now, .4f * horn.b + horn.flow * (.2f + .8f * vent) * hiss * blow * (.1f + .3f * torn));
        lip += (horn.a - lip) * clamp(sound(300) / (.09f * .3f) * dt, 0, .9f);
        horn.back.put(now, -.5f * lip);
        const float heard = 7 * (horn.a - lip) / (horn.flow * scale);
        if (kind == Turbo) return heard;
        // A belt keeps the charger blowing until the revs have fallen. Once the pressure is gone that is a quiet wind.
        const float left = clamp(pressure / 60000, .3f, 1);
        force += (left * left - force) * dt / .12f;
        return force * heard;
    }
};
} // namespace
