// A car around the engine in engine.h: pedals, clutch, gearbox, idle control, rev limiter and starting. The gas in
// the cylinders turns the crank, so the sound and the driving come from the same torque.
//
//   levels:  engine_measure() in engine.h, once per spec and rate. Store the result.
//   car:     car_create(memory, rate, seed, spec, count, levels, data, dataCount), then car_start(car)
//   sound:   car_pedals(car, throttle, brake) when they move, car_render(car, out, ...) for each block
//
// The caller owns all memory: car_size() bytes per car with its engine, aligned to 16. Old contents do not matter, and
// there is nothing to destroy. Cars share nothing that is written, so each may run on its own thread. Calls for one
// car must not overlap.
//
// The car moves in steps of 32 samples, whatever the block size, so any division into blocks gives the same samples.
// A command takes effect at the next step: at most 31 samples later than the next sample rendered.
#pragma once
#include "engine.h"
#ifdef __cplusplus
extern "C" {
#endif
typedef struct Car Car;

// Data: version, then the fields below in order, as doubles.
// Each entry: name, unit, lowest, highest, what it does. Tools read these lists as text.
#define CAR_VERSION 1
// clang-format off
#define CAR_FIELDS(F) \
F(topSpeed, "m/s", 10, 150, "Road speed at the redline in the highest gear. With the ratios it sets the speed of every gear.") \
F(pull, "m/s2", 1, 30, "Acceleration in first gear at peak torque. It sets the weight of the car.") \
F(crankInertia, "kg m2", .02, 5, "Crank, flywheel and clutch cover. Lighter revs up and drops faster.") \
F(lowIdleAir, "share", 0, .5, "Extra idle air per unit of speed below idle, for a race engine that is slow to climb after a start.") \
F(limiterShare, "0..1", 0, 1, "Share of the firings dropped while the limiter cuts. Fewer keeps more of the firing note.") \
F(limiterSpark, "0..1", .5, 1, "Spark while it cuts: 1 is on time, 0.5 is 60 degrees late.") \
F(limiterThrottle, "0..1", 0, .7, "Smallest throttle opening it settles at. More air flutters harder and is louder.") \
F(crackleThrottle, "0..1", 0, 1, "Crackle on lift-off after a hard pull: throttle left open.") \
F(crackleShare, "0..1", 0, 1, "Share of the firings sent out unburnt while it crackles.") \
F(crackleSpark, "0..1", .5, 1, "Spark of the firings that do burn, scaled as limiterSpark.") \
F(crackleSeconds, "s", 0, 10, "Longest time it lasts. 0 for a car that does not crackle.") \
F(gears, "count", 1, 8, "Forward gears.") \
F(gear1, "ratio", 0, 20, "Turns of the engine side per turn of the wheel side. Each gear is lower than the one before.") \
F(gear2, "ratio", 0, 20, "Second gear. 0 for a gear the car does not have, here and below.") \
F(gear3, "ratio", 0, 20, "Third gear.") \
F(gear4, "ratio", 0, 20, "Fourth gear.") \
F(gear5, "ratio", 0, 20, "Fifth gear.") \
F(gear6, "ratio", 0, 20, "Sixth gear.") \
F(gear7, "ratio", 0, 20, "Seventh gear.") \
F(gear8, "ratio", 0, 20, "Eighth gear.")
// Name, unit, what it is.
#define CAR_STATES(S) \
S(rpm, "rpm", "Crank speed.") \
S(speed, "m/s", "Road speed.") \
S(gear, "count", "Gear, 0 is neutral.") \
S(throttle, "0..1", "Pedal as the car feels it, a little behind the goal.") \
S(brake, "0..1", "The same for the brake.") \
S(load, "share", "Torque of the last cycle over the peak, for a picture. About 0.1 at idle, negative when the engine brakes.") \
S(firing, "0 or 1", "0 while the spark or the limiter cuts.") \
S(running, "0..2", "0 off, 1 starting, 2 running.") \
S(limiter, "0 or 1", "1 while the rev limiter cuts.") \
S(torque, "share", "Torque through the clutch over the engine's peak torque.") \
S(clutch, "0..1", "How far the clutch is closed, 0 while it slips.") \
S(fuel, "0..1", "Fuel the cylinders get. While the limiter cuts, what the dropped firings get.") \
S(cam, "0 or 1", "1 on the second set of cams.") \
S(angle, "deg", "Crank angle, 0..720. Of a rotary that of the shaft, 0..1080.") \
S(pop, "0..1", "Strongest exhaust burst since the last car_state or engine_burst.")
// clang-format on
#define CAR_INDEX(name, unit, note) CAR_##name,
enum { CAR_STATES(CAR_INDEX) CAR_STATE_COUNT }; // car_state(car)[CAR_rpm] and so on
#undef CAR_INDEX

ENGINE_API int car_size(void);
// The first five as for engine_create. dataCount: number of doubles in data. seed changes the chance in the driving as
// well as in the engine. The car stands still in neutral, engine off, automatic gearbox on. Returns 0 for bad input.
ENGINE_API Car *car_create(void *memory, float rate, unsigned seed, const float *spec, int count, const float *levels,
                           const double *data, int dataCount);
// Ignition on. The crank already turns and the engine catches within a second. The first part of a turn is run unheard.
// To keep every block short, that is spread over the next blocks. Returns the frames until the start takes effect, a
// multiple of 128, or 0 if the ignition was on. Until then the car is heard as if the call had not come, a block of 128
// frames takes about 3 times as long as at idle, and other commands wait. car_engine is ahead of the sound meanwhile.
// car_stop in that time ends the start as soon as it takes effect, and another car_start takes the stop back. A car that
// stalls starts itself again in the same way.
ENGINE_API int car_start(Car *);
ENGINE_API int car_stop(Car *);                                // ignition off. It also lets go of the throttle.
// Takes over a car that is already moving, right after car_create: warm, running and in this gear. Out of gear it turns at
// rpm. In gear the road speed sets the crank speed, and it takes the first gear from this one up that stays below the
// redline.
ENGINE_API int car_roll(Car *, float rpm, float speed, int gear);
ENGINE_API int car_pedals(Car *, float throttle, float brake); // where the feet go, 0..1. Holds until the next call.
// by: +1 or -1. Returns 1 if the change began, 0 if one is under way, there is no such gear, the engine is not running
// or a lower gear would take it past the redline. Turn the automatic off first, or it may change back.
ENGINE_API int car_shift(Car *, int by);
ENGINE_API int car_automatic(Car *, int on);
ENGINE_API int car_place(Car *, int place, int mask); // as engine_place
// out: frames x channels floats, interleaved, 1 or 2 channels. Returns 0 and leaves out alone for a bad argument.
ENGINE_API int car_render(Car *, float *out, int frames, int channels);
ENGINE_API const float *car_state(Car *); // CAR_STATES in order, as of the last step. Valid until the next call.
ENGINE_API Engine *car_engine(Car *);     // for the readings in engine.h. The car does the rest.
#ifdef __cplusplus
}
#endif
