// The four functions the driving needs in double precision. Own versions, so that every build drives alike. Their error
// is below 1e-15. With ENGINE_JS_MATH they come from JavaScript's Math instead, to compare with the original.
#pragma once
namespace {
namespace precise {
#ifdef ENGINE_JS_MATH
#define ENGINE_FROM_JS(name) \
    extern "C" __attribute__((import_module("env"), import_name(#name))) double js_##name(double); \
    inline double name(double x) { return js_##name(x); }
ENGINE_FROM_JS(exp)
ENGINE_FROM_JS(cos)
ENGINE_FROM_JS(acos)
ENGINE_FROM_JS(tanh)
#undef ENGINE_FROM_JS
#else
inline double exp(double x) { // -700..700
    constexpr double high = 0x1.62e42feep-1, low = 0x1.a39ef35793c76p-33; // log 2 in two parts, the first exact times n
    const int n = int(x * 1.4426950408889634 + (x < 0 ? -.5 : .5));
    const double u = (x - n * high) - n * low; // within half of log 2
    double y = 1;
    for (int i = 14; i > 0; i--) y = 1 + y * u / i;
    union {
        long long i;
        double f;
    } power;
    power.i = (n + 1023LL) << 52;
    return y * power.f;
}
// Power series to x^24. For cosine and sine of 0..pi/2.
inline double series(double x, double term, int first) {
    double sum = 0, terms[12];
    for (int i = 0; i < 12; i++) {
        terms[i] = term;
        term *= -x * x / ((first + 2 * i) * (first + 2 * i + 1));
    }
    for (int i = 11; i >= 0; i--) sum += terms[i]; // smallest first
    return sum;
}
inline double cos(double x) { return series(x, 1, 1); }
inline double sin(double x) { return series(x, x, 2); }
inline double acos(double x) { // 0..1
    // sin(half the angle) is well placed over the whole range, the cosine itself is not near 1. Newton's method.
    const double half = __builtin_sqrt((1 - x) / 2);
    double y = half;
    for (int i = 0; i < 5; i++) y -= (sin(y) - half) / cos(y);
    return 2 * y;
}
inline double tanh(double x) { return x > 20 ? 1 : 1 - 2 / (exp(2 * x) + 1); } // 0 and up
#endif
} // namespace precise
} // namespace
