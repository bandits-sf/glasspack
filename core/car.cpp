#include "car.h"
#include "precise.h"
#include "spec.h"

namespace {
constexpr int Step = 32; // samples between two looks at the car
constexpr double Rpm = 30 / 3.141592653589793; // rpm in a rad/s

// Clutch, shafts and tyres.
constexpr double Stiffness = 76;      // peak torque in first gear winds shafts and tyre walls by 35 degrees at the wheel
constexpr double Slip = .04;          // of the tyres at that torque, for a stiffness near 25 times the axle load
constexpr double Damping = .08;       // damping ratio of shafts, clutch springs and gears
constexpr double Capacity = 1.4;      // of the clutch, over peak torque
constexpr double Rolling = .12;       // m/s2 lost to tyres and bearings
constexpr double Braking = 10;        // m/s2 of the full brake
constexpr double Blip = .15;          // s for the throttle to open fully in a downshift

// Rev limiter, in shares of its speed.
constexpr double LimitBand = .011;    // it lets go this far below
constexpr double RichChance = .02;    // that a flutter leaves its dropped firings their fuel, which may pop
constexpr double FirstOpening = .5;   // of the throttle, before it has found the one that just holds the speed
constexpr double NearSpark = .85;     // between two cuts

// Starting and idling.
constexpr double TurningRpm = 250, TurningShare = .35; // crank speed at the start, or this share of idle if that is more
constexpr double LeadDegrees = 230;   // run unheard, so that a fresh charge is about to burn
constexpr double StartWork = 3.2;     // engine steps done per step while a start is prepared. More is sooner but dearer.
constexpr int LongestStart = 188;     // steps: LeadDegrees at 48 kHz for the slowest car, with the pipes still ringing
constexpr double ColdSeconds = 1.2, ColdFuel = .6; // the first charges burn only in part, for this long
constexpr double Overrun = .3;        // s off the pedal before the fuel stops
constexpr double IdleAir = .001;      // first guess, as a share of the throttle's area
constexpr double IdleNeed = .0063;    // mm2 per litre and rpm of idle that it takes at least, with the leak past the plate
constexpr double AirNow = .002, AirPerSecond = .0015, AirTrend = .0015; // per unit of speed error, and of its trend
constexpr double AirHeld = 2.5;       // times idle air, for a moment after coasting has emptied the manifold
constexpr double PlateTurn = 1.396;   // rad from shut to open, 80 degrees

// The starter motor as the crank feels it. Its armature turns about 57 times per crank turn, so its small inertia counts
// 57 squared times over.
constexpr double Armature = .45;      // kg m2
constexpr double FreeSpeed = 50;      // rad/s at the crank, for the scale of its back voltage
constexpr double ColdOil = 35;        // N m per litre at 200 rpm

inline double clamp(double x, double low, double high) { return x < low ? low : x > high ? high : x; }
inline double larger(double a, double b) { return b > a ? b : a; }
inline double smaller(double a, double b) { return b < a ? b : a; }
inline double size(double x) { return __builtin_fabs(x); }
inline double smooth(double x) { return x = clamp(x, 0, 1), x * x * (3 - 2 * x); } // 0..1 with soft ends
inline float soften(float x) { // exact to 0.95, then bends towards 1
    const double a = size(x);
    if (a < .95) return x;
    const double y = .95 + .05 * precise::tanh((a - .95) / .05);
    return float(x < 0 ? -y : y);
}

struct Chance { // 0..1
    unsigned seed;
    double operator()() {
        seed = seed * 1664525u + 1013904223u;
        return (seed >> 8) / 16777216.;
    }
};

#define CAR_NAME(name, unit, low, high, note) name,
#define CAR_LOW(name, unit, low, high, note) double(low),
#define CAR_HIGH(name, unit, low, high, note) double(high),
enum CarField { CAR_FIELDS(CAR_NAME) CarFieldCount };
constexpr double carLow[] = {CAR_FIELDS(CAR_LOW)}, carHigh[] = {CAR_FIELDS(CAR_HIGH)};
#undef CAR_NAME
#undef CAR_LOW
#undef CAR_HIGH

bool validCar(const double *data, int count) {
    if (!data || count != 1 + CarFieldCount || data[0] != CAR_VERSION) return false;
    const double *f = data + 1;
    if (!within(f, carLow, carHigh, CarFieldCount) || f[gears] != int(f[gears])) return false;
    for (int i = 0; i < int(f[gears]); i++)
        if (!(f[gear1 + i] > 0) || (i && f[gear1 + i] >= f[gear1 + i - 1])) return false;
    return true;
}

struct Starter {
    double motor, current;  // rad/s at the crank, share of the stall current
    double push;            // torque on the crank, N m
    double engaged;         // s it has kept pushing an engine that runs by itself
    double turned;          // degrees since the start
    double volts, oil;      // small differences from one start to the next
    bool on, left;          // left: it has let go of this engine
};
} // namespace

struct alignas(16) Car {
    enum Ignition { Off, Starting, Running };

    // Fixed.
    Engine *engine;
    double f[CarFieldCount], litres, idle, redline, peak, dt; // peak torque, N m. dt: s per step
    double weight;                                            // kg
    int cylinders, cycle, top; // chambers that fire in a cycle, its length in degrees, highest gear

    // Driver and gearbox.
    Ignition ignition;
    struct {
        double throttle, brake; // where the feet go
        int place, mask;
        bool automatic;
    } asked, given; // by the last commands, and what the car follows. They differ only while a start is prepared.
    double throttle, brake;
    int gear;
    double wait; // s until the automatic may change again
    struct {
        bool active, up, lit; // lit: the spark is back
        int to;
        double t, grab, blip; // s since it began, s when the clutch began to close, throttle of the blip
    } shift;
    double ask;            // throttle wanted by driver and gearbox
    bool open, cut, launch; // clutch down, spark off for the change, held for a launch
    double rise;           // s for the clutch to close

    // Crank, clutch and car.
    double rpm, mean, last, trend; // mean: over 0.05 s. trend: of the mean in idle speeds per second
    double grip, clutch, wind, torque; // clutch pedal, the same or 0 while slipping, twist of the shaft in rad, share of peak
    double speed;
    double load, pulling; // for the picture

    // Engine control.
    double lit, lift, dead; // s since the first burn, off the pedal, and far below idle
    double rest, valve, hang, plate; // idle air: learned, now, share still held after coasting. Throttle plate, 0..1
    double spark, late, feed, fuel, dropped, dropFuel, unburnt; // as in engine_render and engine_cut. late: spark wanted
    bool firing, limiter;
    double near, hunt, lid;  // limiter: how recently it cut, opening it is finding, throttle it allows
    double hold, sinceBeat;  // launch limiter, degrees
    double glow, group;      // crackle: heat of the exhaust 0..1, s left in this group of bangs
    bool lively;             // fuel is coming in this group
    bool explosive;          // it burns outside, see afterfire in engine.h
    bool charged;            // it has a turbo or a supercharger
    int burns, slot;         // of the first turns, to choose which cylinders miss
    bool miss;
    Chance chance, startChance;
    Starter starter;

    // A start being prepared, see prepare(). Zero steps when there is none.
    int startSteps, waited, made; // how long it takes, steps handed out, steps of the time before it made in advance
    double work, led;             // engine steps that may be done now, degrees of the lead-in done
    bool ignited, stopping;          // the ignition is on in advance, and is to go off again at once

    // Sound.
    struct Moment {
        float sound[2 * Step], state[CAR_STATE_COUNT];
    } moment, before[LongestStart]; // the present step, and those until the start
    int used;                       // frames of moment already handed out
    double tail, airing;            // s the pipes still ring after the crank stops, fade
    float pop;                      // strongest burst that the reader has not seen
    float state[CAR_STATE_COUNT];

    double ratio(int g) const { return g ? f[gear1 + g - 1] : 0; }
    // Crank rpm in a gear, per m/s of road speed.
    double per(int g) const { return ((redline / f[topSpeed]) * ratio(g)) / ratio(top); }

    // Ignition. A start needs some hundred engine steps that nobody hears. Doing them at once would hold up the sound, so
    // it takes effect startSteps later and is prepared until then. Returns the steps left, 0 if the ignition was on.
    int start() {
        if (startSteps && stopping) return stopping = false, startSteps - waited;
        if (startSteps || ignition != Off) return 0;
        // A crank that still turns loses up to half its speed until then. The lead-in slows down against compression, the
        // more so the more cylinders it meets. This is a little more than each of our cars needs.
        const double fromRpm = larger(larger(rpm / 2, TurningRpm), TurningShare * idle);
        const double lead = LeadDegrees / (fromRpm * 6 * dt) * smaller(1 + .1 * cylinders, 1.85);
        // An engine that can still be heard costs one step in each until then.
        const double steps = lead / (tail > 0 ? StartWork - 1 : StartWork);
        startSteps = int(smaller(4 * (int(steps / 4) + 1), LongestStart)); // in 128 frames, the block of a browser
        waited = made = 0, work = led = 0, ignited = stopping = false;
        given = asked;
        return startSteps;
    }
    void roll(double at, double fast, int in) {
        speed = larger(0, fast), gear = int(clamp(in, 0, top));
        while (gear && gear < top && speed * per(gear) > redline * .97) gear++;
        const bool closed = gear && speed * per(gear) >= idle; // below that the driver is still on the clutch
        rpm = clamp(closed ? speed * per(gear) : at, idle, redline);
        mean = last = rpm, lit = 3, grip = clutch = closed ? 1 : 0, hang = 1, tail = .6, glow = .5;
        ignition = Running, starter = {}, starter.left = true;
    }
    void stop() {
        if (startSteps) stopping = true;
        else ignition = Off;
        asked.throttle = 0;
    }
    void ignite() {
        // What each start draws from the sequence of chance is that of the original, so that the same seed gives the same
        // first burns. skip() stands for draws whose use has gone: timing and sound of the starter motor.
        auto skip = [this](int n) { while (n--) startChance(); };
        const bool turning = rpm > 60;
        skip(turning ? 1 : 2);
        starter = {};
        starter.volts = .95 + .1 * startChance();
        starter.oil = .92 + .16 * startChance();
        skip(turning ? 11 : 13);
        ignition = Starting;
        lit = 0;
        // The crank already turns, with the starter motor pushing.
        rpm = larger(larger(rpm, TurningRpm), TurningShare * idle);
        starter.motor = rpm / Rpm, starter.current = .8, starter.on = true;
        mean = last = rpm, trend = 0;
        ignited = true;
    }
    // One step of a start. First the car as it would have been until then, ignition off, kept in before[]. Then the
    // lead-in. An engine that turns too slowly gets a shorter one, never a longer wait or a dearer step.
    void prepare() {
        for (work += StartWork; work >= 1;) {
            if (made < startSteps) {
                Moment &m = before[made++];
                if (step(m)) work -= 1; // a silent engine costs nothing
                read(m.state);
            } else if (!ignited) ignite();
            else if (led < LeadDegrees) {
                float unheard[2 * Step];
                drive();
                engine_render(engine, unheard, Step, 2, float(rpm), float(plate), float(spark), float(feed));
                led += rpm * 6 * dt;
                work -= 1;
            } else break;
        }
        moment = before[waited++];
        pop = moment.state[CAR_pop] > pop ? moment.state[CAR_pop] : pop;
    }
    // Torque of the starter motor on the crank less that of cold oil, N m. w: crank speed, rad/s.
    double crank(double w) {
        auto &m = starter;
        m.turned += rpm * 6 * dt;
        if (!m.on && !m.left) m.on = true;
        if (!lit) lit = dt, burns = 0;
        // Series motor: current, and so torque, falls as the back voltage rises with speed.
        const double stall = 1.2 * (120 + 50 * litres), inertia = .05 + .022 * litres + Armature;
        m.current += ((m.on ? m.volts / (1 + larger(0, m.motor) / FreeSpeed) : 0) - m.current) * dt / (dt + .012);
        // The one-way clutch only pushes. An engine that outruns the motor leaves it behind.
        m.push = m.on ? larger(0, 55 * (m.motor - w)) : 0;
        m.motor += (dt * (stall * (m.current * m.current) - m.push - .05 * stall * clamp(m.motor, 0, 1))) / inertia;
        // The motor lets go once the engine gains speed by itself, and comes back if it dies.
        if (m.on && lit > .06 && mean > .62 * idle && rpm > mean && (m.engaged += dt) > .07)
            m.on = false, m.push = 0, m.left = true;
        if (!m.on && m.left && mean < .4 * idle) m.left = false, m.engaged = 0;
        if (!m.on && m.left && mean > .8 * idle) ignition = Running;
        return m.push - (ColdOil * m.oil * litres * smaller(w, 30)) / 21 / (1 + m.turned / 2000);
    }
    // First burns are uneven: some cylinders miss until the walls and the mixture settle.
    bool missed(bool starting) {
        const int now = int(double(engine_angle(engine)) * cylinders / cycle);
        if (now != slot) {
            slot = now;
            miss = starting && lit > 0 && burns < cylinders && burns++ > 0 && startChance() > .55 + .4 * burns / cylinders;
        }
        return miss;
    }

    // Gearbox.
    bool change(int by) {
        const int to = int(clamp(gear + by, 0, top));
        if (shift.active || to == gear || ignition != Running) return false;
        if (by < 0 && to && speed * per(to) > redline * .98) return false;
        shift = {};
        shift.active = true, shift.up = by > 0 && gear > 0, shift.to = to;
        return true;
    }
    void changing() {
        const bool on = ignition != Off;
        ask = on ? throttle : 0;
        open = false, cut = !on, rise = .12;
        if (shift.active) {
            auto &s = shift;
            s.t += dt;
            if (s.t > (s.up ? .05 : .09)) gear = s.to;
            const double target = clamp(speed * per(s.to), idle, redline);
            // Up: the spark stays off until the clutch has pulled the crank down to the new gear.
            // Down: a blip lifts the crank first. It ends a little short, so the clutch finishes the job.
            if (!s.grab) {
                open = true;
                const bool match = s.up || !s.to || speed < 2 || rpm > target * .96;
                // Snapped open, the air that rushes into the empty plenum booms. The throttle opens less at low speed,
                // where a small gap already fills the cylinders.
                if (!match && on) {
                    const double most = clamp((1.2 * rpm) / redline, .12, .85);
                    s.blip = smaller(s.blip + dt / Blip, clamp((9 * (target - rpm)) / redline, smaller(.25, most), most));
                    ask = larger(ask, s.blip);
                }
                if (gear == s.to && ((match && s.t > (s.up ? .065 : .11)) || s.t > .6)) s.grab = s.t;
            }
            rise = s.up ? .05 : .09;
            if (s.up && !s.lit) {
                cut = true;
                s.lit = s.grab > 0 && (rpm < target * 1.06 || s.t > .32);
            }
            if (s.grab && s.t > s.grab + rise && (!s.up || s.lit)) s.active = false, wait = .35;
        } else if (given.automatic && on) {
            wait -= dt;
            if (wait >= 0) return;
            if (!gear) {
                if (throttle > .03 && brake < .05) change(1);
            } else if (clutch > .9 && throttle > .02 && rpm > redline * (.36 + .6 * throttle))
                change(1);
            else if (gear > 1 && speed * per(gear - 1) < redline * larger(.2 + .45 * throttle, .55 * brake))
                change(-1);
        }
    }

    // Rev limiter. The throttle closes part of the way near the limit and hunts for the opening that just holds it. Over
    // the limit the spark comes late and some firings are dropped until the speed has fallen.
    void limit() {
        const double x = rpm / (redline * .99);
        if (ignition != Running) limiter = false;
        else if (x > 1) {
            if (!limiter) dropFuel = chance() < RichChance ? 1 : 0;
            limiter = true;
        } else if (x < 1 - LimitBand) limiter = false;
        if (limiter) near = 1;
        else if (x < .95) near = shift.active && shift.up ? 0 : larger(0, near - dt / .2);
        if (!near) hunt = FirstOpening;
        else if (x > .95) hunt = clamp(hunt + (limiter ? -.35 : .35) * dt, f[limiterThrottle], .7);
        const double goal = 1 - (1 - hunt) * larger(near, clamp((x - .98) / .02, 0, 1));
        lid += ((goal - lid) * dt) / .02;
        dropped = limiter ? clamp(f[limiterShare] + (x - 1) * 15, 0, 1) : 0;
        // A late burn turns the crank less and leaves its pressure to the exhaust, so the firing note stays.
        late = limiter ? f[limiterSpark] : 1 - (1 - NearSpark) * near;
    }
    // Throttle and brake together, standing in first gear, hold the engine at a speed to move off with. The spark is cut
    // for at least two cycles, and decided at each firing.
    void holdLaunch() {
        const double most = idle + .45 * (redline - idle), turn = rpm * 6 * dt, beat = double(cycle) / cylinders;
        lid = late = 1, dropped = 0;
        hold -= turn;
        if ((sinceBeat += turn) <= beat) return;
        sinceBeat -= beat;
        chance(); // unused, but the original draws here
        if (!limiter && rpm > most) limiter = true, hold = 2 * cycle;
        // A large supercharger can stop the crank within those two cycles, so there the spark comes back sooner.
        else if (rpm < most * (hold < 0 ? .98 : charged ? .85 : 0)) limiter = false;
    }
    // Lift-off after a hard pull. Fuel comes in short uneven puffs, and the effect fades as the exhaust cools. Returns the
    // throttle left open, 0 when there is nothing to do.
    double crackle() {
        const double most = f[crackleSeconds], x = mean / redline;
        if (!most) return 0;
        // The exhaust is hot enough after about a second of hard pulling, and cools once the pedal is up.
        glow = clamp(glow + (ask > .6 && x > .45 ? dt : ask < .02 ? -dt / most : 0), 0, 1);
        if (!(lift > .06 && lift < most && glow > .1 && x > .36)) return 0;
        if ((group -= dt) < 0) {
            const double c = chance();
            lively = !lively;
            // Explosions at the tailpipe have pauses of their own, so mixture comes for longer.
            if (explosive) group = lively ? .06 + .16 * c : .03 + .2 * c * (1.6 - glow);
            else group = lively ? .02 + .06 * c : .05 + .28 * c * (2 - glow);
        }
        late = f[crackleSpark];
        if (lively) dropped = f[crackleShare];
        dropFuel = lively;
        return f[crackleThrottle] * smaller(1, 2 * glow);
    }

    // Idle air, as the share of the throttle's area that is open. A learned resting place, moved by speed error and its
    // trend. A lighter crank needs smaller moves, a smaller throttle larger ones. Its size follows litres times redline.
    void idling(bool on) {
        const double off = 1 + .25 * precise::exp(-lit / .5) - mean / idle;
        const double gain = (f[crankInertia] * 118000) / (litres * redline);
        trend += (((mean - last) / dt / idle - trend) * dt) / .03;
        last = mean;
        if (lit > .7 && ask < .02 && size(off) < .3 && !grip) rest = clamp(rest + AirPerSecond * gain * off * dt, 0, .02);
        // Coasting leaves the manifold empty. Extra air held for a moment keeps the engine from dying below idle.
        hang = grip > 0 ? 1 : hang * (1 - dt / .4);
        double need = rest;
        // The motor turns a nearly shut engine, which empties the manifold and keeps the flare down.
        if (ignition == Starting && lit < .25) need = 0;
        else if (on)
            need = clamp(rest + gain * (AirNow * off - AirTrend * trend * (1 - grip) + f[lowIdleAir] * larger(0, off - .15)),
                         AirHeld * hang * rest, .04);
        valve += ((need - valve) * dt) / .03;
    }
    // Plate position that adds the idle air to the pedal's.
    double opening(double pedal) const {
        return clamp(precise::acos(clamp(precise::cos(PlateTurn * pedal) - valve, .1736, 1)) / PlateTurn, 0, 1);
    }

    // Clutch pedal: closes with engine speed when moving off, and after each gear change.
    void press() {
        const double wheel = speed * per(gear);
        double goal = 0;
        if (gear && !open && !launch) {
            const double bite = idle * 1.5 + .27 * redline * ask;
            if (wheel > idle * 1.25) goal = 1;
            else if (ask >= .02 || wheel >= idle * 1.1) goal = smooth((rpm - idle * .95) / (bite - idle * .95));
        }
        // A light shift is made with a lighter clutch, so the jolt follows the pedal.
        if (shift.active && shift.up) goal *= .3 + .7 * ask;
        grip += clamp(goal - grip, -dt / .02, dt / rise);
        // The driver puts the clutch down before the engine stalls, looking 20 ms ahead, or 150 ms under braking.
        const double drop = larger(0, (torque * peak * Rpm) / f[crankInertia]) * .02;
        const double ahead = (speed - 1.5 * brake) * per(gear);
        if (rpm - drop < idle * .75 || (brake > .05 && ask < .02 && ahead < idle * 1.2)) grip = larger(0, grip - dt / .01);
    }
    // Clutch, shaft and tyre between the crank and the car. The shaft twists by the speed difference while the clutch
    // holds. Above its capacity the clutch slips and passes that much. Returns the torque it takes from the crank, N m.
    double shaft(double w) {
        const double low = gear ? per(gear) / per(1) : 1, reach = per(gear ? gear : 1) / Rpm; // rad/s per m/s
        const double k = (Stiffness * peak * Rpm) / redline / (low * low), body = weight / (reach * reach);
        const double inertia = f[crankInertia];
        const double damp = 2 * Damping * __builtin_sqrt((k * inertia * body) / (inertia + body));
        const double rate = w - (gear ? speed * reach : 0) * (1 + Slip * low * torque);
        const double most = Capacity * grip * peak, want = k * wind + damp * rate, held = clamp(want, -most, most);
        clutch = size(want) <= most ? grip : 0;
        wind += (clutch ? rate : (held - k * wind) / damp) * dt;
        torque = held / peak;
        return held;
    }

    // One step. The engine's burns make the torque, so everything here is in N m, rad/s, kg and kg m2.
    void drive() {
        throttle += clamp(given.throttle - throttle, -dt / .06, dt / .09);
        brake += clamp(given.brake - brake, -dt / .06, dt / .12);
        const bool starting = ignition == Starting, on = ignition == Running || (starting && lit > 0);
        changing();
        launch = gear == 1 && !shift.active && brake > .4 && ask > .6 && speed < 1;
        if (launch) holdLaunch();
        else limit();
        const double w = rpm / Rpm, read = engine_torque(engine);
        const double made = read - read == 0 ? read : 0; // a broken engine must not take the car with it
        mean += ((rpm - mean) * dt) / .05;
        lit += on ? dt : 0;

        // Cut the fuel after a moment off the pedal and bring it back above idle.
        const bool coasting = ignition == Running && lit > 2 && ask < .02 && !shift.active;
        lift = coasting && mean > idle * (lift > Overrun ? 1.5 : 1.9) ? lift + dt : 0;
        const double leak = crackle();
        fuel = on && (leak ? lively : lift < Overrun);
        const bool dark = !on || (limiter && launch) || (cut && shift.active && mean > idle * 1.6) || missed(starting);
        spark = dark ? 0 : late;
        firing = !limiter && spark;
        const double warm = smaller(1, lit / ColdSeconds);
        feed = fuel ? ColdFuel + (1 - ColdFuel) * warm : 0;
        if (limiter && dropped) fuel = dropFuel;
        unburnt = dropFuel;
        // A flare after the start is held back by dropping firings.
        if (warm < 1 && ask < .02 && mean > idle * 1.3) dropped = clamp((mean / idle - 1.3) * 2, 0, .7), unburnt = 0;

        idling(on);
        dead = ignition == Running && rpm < idle * .25 ? dead + dt : 0;
        if (dead > .3) ignition = Off, start(); // stalled. The rest of this step and the next ones run it down.
        // With a charger the throttle shuts for an upshift, as when a driver lifts. That is what sets off the blowoff valve.
        const bool lifted = charged && shift.active && shift.up && !shift.lit;
        plate = opening(ignition == Off || lifted ? 0 : smaller(larger(ask, leak), lid));

        double push = 0;
        if (starting) grip = 0, push = crank(w);
        else press();
        const double held = shaft(w), next = (w + ((made + push - held) * dt) / f[crankInertia]) * Rpm;
        // Static friction holds a crank that has almost stopped.
        rpm = next < (starting || grip ? 0 : 15) ? 0 : smaller(next, redline * 1.05);
        // Air drag leaves 70% of the pull in the highest gear at top speed.
        const double drag = (f[pull] * per(top) * .7) / per(1) / (f[topSpeed] * f[topSpeed]);
        const double thrust = gear ? (held * per(gear)) / Rpm / weight : 0;
        speed = larger(0, speed + (thrust - drag * (speed * speed) - Rolling - Braking * brake) * dt);
        // The picture gets torque averaged over about one cycle, with idle a little above zero.
        pulling += ((made / peak - pulling) * dt) / (dt + 60 / (rpm + 300));
        if (!on) load = 0;
        else if (firing) load = clamp(pulling * (pulling < 0 ? 1.5 : .89) + (pulling < -.07 ? 0 : .11), -.35, 1);
    }
    // One step with its sound and state. Returns whether the engine ran. It runs on for a moment after the crank stops, so
    // the pipes ring out.
    bool step(Moment &m) {
        drive();
        tail = ignition != Off || rpm > 0 ? .6 : tail - dt;
        const bool heard = tail > 0;
        if (heard) {
            engine_place(engine, given.place, given.mask);
            engine_road(engine, float(speed), gear, float(clamp(torque, -1, 1)));
            engine_cut(engine, float(dropped), float(unburnt));
            engine_render(engine, m.sound, Step, 2, float(rpm), float(plate), float(spark), float(feed));
            for (int i = 0; i < Step; i++) {
                airing += .002 * ((tail <= .2 ? 0 : 1) - airing);
                for (int side = 0; side < 2; side++) m.sound[2 * i + side] = soften(float(m.sound[2 * i + side] * airing));
            }
        } else {
            airing = 0;
            for (float &x : m.sound) x = 0;
        }
        return heard;
    }
    void next() {
        used = 0;
        if (startSteps && waited == startSteps) {
            startSteps = 0;
            if (stopping) ignition = Off;
        }
        if (startSteps) return prepare();
        given = asked;
        step(moment);
    }
    void read(float *to) {
        const double now[] = {rpm, speed, double(gear), throttle, brake, load, double(firing), double(ignition), double(limiter),
                              torque, clutch, fuel, double(engine_cam(engine) > .5f), engine_angle(engine), engine_burst(engine)};
        static_assert(sizeof now / sizeof *now == CAR_STATE_COUNT, "one value for each state");
        for (int i = 0; i < CAR_STATE_COUNT; i++) to[i] = float(now[i]);
    }
};

extern "C" {
int car_size(void) { return int(sizeof(Car)) + engine_size(); }
Car *car_create(void *memory, float rate, unsigned seed, const float *spec, int count, const float *levels,
                const double *data, int dataCount) {
    if (!memory || !validCar(data, dataCount) || !levels || !(levels[4] > 0)) return nullptr;
    auto c = static_cast<Car *>(memory);
    Engine *engine = engine_create(c + 1, rate, seed, spec, count, levels); // checks the rest
    if (!engine) return nullptr;
    *c = {};
    c->engine = engine;
    for (int i = 0; i < CarFieldCount; i++) c->f[i] = data[1 + i];
    const float *s = spec + 2;
    // A rotary takes in its litres in one turn, like a piston engine of twice the size.
    c->litres = s[litres] * (s[rotary] >= .5f ? 2 : 1), c->idle = s[idleRpm], c->redline = s[redlineRpm];
    const bool rotor = s[rotary] >= .5f;
    c->cylinders = int(spec[1]) * (rotor ? Faces : 1), c->cycle = rotor ? 1080 : 720;
    c->explosive = s[afterfire] > 0, c->charged = s[charger] >= .5f;
    c->peak = levels[4], c->dt = Step / double(rate), c->top = int(c->f[gears]);
    // The car weighs what gives the first-gear pull asked for, less 17% for friction. A charger adds torque, not weight,
    // so it is weighed without one. An engine that hardly runs like that counts for a part of what it makes with it.
    const double plain = larger(levels[5], levels[4] / (1 + 2 * s[boostBar]));
    c->weight = (plain * c->per(1)) / Rpm / c->f[pull] / .83;
    c->asked.mask = ENGINE_ALL, c->asked.automatic = c->firing = true, c->used = Step;
    c->clutch = c->lid = c->spark = c->feed = 1, c->hunt = FirstOpening, c->slot = -1;
    // An engine that is large for its throttle would get too little to run at all, and so never learn how much it needs.
    // Race ports take in exhaust at idle, and need more air to run in spite of it.
    const double bore = .76 * s[throttleMm] * s[throttleMm]; // mm2 at full opening, as in core/source.h
    const double need = IdleNeed * (rotor ? 1 + 9 * smaller(s[bridge], .1) : 1) * c->litres * c->idle;
    c->rest = c->valve = c->plate = clamp((need - s[bypassMm2]) / bore, IdleAir, .02);
    // Engines do not share one sequence of chance. The numbers make seed 2749 that of the original.
    c->chance.seed = 1 + (seed - 2749) * 2654435761u;
    c->startChance.seed = c->chance.seed + unsigned(c->redline) + 7 * c->cylinders;
    return c;
}
int car_start(Car *c) { return c ? c->start() * Step : 0; }
int car_roll(Car *c, float rpm, float speed, int gear) {
    if (!c || c->startSteps || !(rpm >= 0 && rpm <= 20000) || !(speed >= 0 && speed < 200)) return 0;
    c->roll(rpm, speed, gear);
    return 1;
}
int car_stop(Car *c) {
    if (!c) return 0;
    c->stop();
    return 1;
}
int car_pedals(Car *c, float throttle, float brake) {
    if (!c || !(throttle >= 0 && throttle <= 1) || !(brake >= 0 && brake <= 1)) return 0;
    c->asked.throttle = throttle, c->asked.brake = brake;
    return 1;
}
int car_shift(Car *c, int by) { return c && !c->startSteps && (by == 1 || by == -1) && c->change(by); }
int car_automatic(Car *c, int on) {
    if (!c) return 0;
    c->asked.automatic = on;
    return 1;
}
int car_place(Car *c, int place, int mask) {
    if (!c || place < ENGINE_OUTSIDE || place > ENGINE_TUNNEL || mask < 0 || mask > ENGINE_ALL) return 0;
    c->asked.place = place, c->asked.mask = mask;
    return 1;
}
int car_render(Car *c, float *out, int frames, int channels) {
    if (!c || !out || frames < 1 || channels < 1 || channels > 2) return 0;
    while (frames--) {
        if (c->used == Step) c->next();
        const float *x = c->moment.sound + 2 * c->used++;
        if (channels == 2) *out++ = x[0], *out++ = x[1];
        else *out++ = .5f * (x[0] + x[1]);
    }
    return 1;
}
const float *car_state(Car *c) {
    // While a start is prepared the car itself is ahead of the sound.
    const bool ahead = c->startSteps && c->waited;
    if (ahead) for (int i = 0; i < CAR_STATE_COUNT; i++) c->state[i] = c->moment.state[i];
    else c->read(c->state);
    if (c->startSteps) c->state[CAR_running] = c->stopping ? 0 : 1;
    if (ahead || c->pop > c->state[CAR_pop]) c->state[CAR_pop] = c->pop;
    c->pop = 0;
    return c->state;
}
Engine *car_engine(Car *c) { return c->engine; }
}
