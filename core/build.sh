#!/usr/bin/env bash
# Builds engine.wasm next to this file and the native library in out. Both hold the engine and the car. The
# module needs no imports.
#   ./build.sh            both
#   ./build.sh --native   the native library only, which needs just a C++ compiler
#   ./build.sh --check    out/car-check.wasm only, which imports exp, cos, acos and tanh from JavaScript's
#                         Math as "env", to compare the driving with the original bit for bit
# Needs clang++ with the wasm32 target, wasm-ld and wasm-opt (LLVM and Binaryen). They are looked for in CLANG,
# WASM_LD and WASM_OPT, then where Homebrew puts them, then on the PATH. Any clang gives the same sound, but the
# one of macOS 27 gives code that takes 3% more instructions than LLVM 23.
set -euo pipefail
cd "$(dirname "$0")"
build="$(cd .. && pwd)/out"
mkdir -p "$build"
fail() { echo "build.sh: $*" >&2; exit 1; }

# No fused multiply-adds and no fast maths: every build then gives the same samples.
flags=(-std=c++17 -O3 -ffp-contract=off -fno-math-errno -fno-exceptions -fno-rtti -Wall -Wextra)
mode="${1:-}"
[[ "$mode" == "" || "$mode" == --native || "$mode" == --check ]] || fail "unknown option '$mode'"
if [[ "$mode" != --check ]]; then
    native="${CXX:-c++}"
    command -v "$native" >/dev/null || fail "no C++ compiler: '$native' not found. Set CXX."
    [[ "$(uname)" == Darwin ]] && ending=dylib || ending=so
    "$native" "${flags[@]}" -shared -fPIC -fvisibility=hidden engine.cpp car.cpp -o "$build/libengine.$ending"
    echo "built $build/libengine.$ending"
    [[ "$mode" == --native ]] && exit 0
fi

brewed="$(brew --prefix 2>/dev/null || true)"
find_tool() { # name, override, Homebrew package
    local tool
    for tool in "$2" "${brewed:+$brewed/opt/$3/bin/$1}" "$(command -v "$1" || true)"; do
        [[ -n "$tool" && -x "$tool" ]] || continue
        if [[ "$1" == clang++ ]] && ! "$tool" --print-targets | grep -q wasm32; then continue; fi
        echo "$tool"
        return
    done
    fail "$1 not found${4:+ ($4)}. Install $3, or give its full path in $5."
}
clang="$(find_tool clang++ "${CLANG:-}" llvm "one that can make wasm32" CLANG)"
linker="$(find_tool wasm-ld "${WASM_LD:-}" lld "" WASM_LD)"
optimizer="$(find_tool wasm-opt "${WASM_OPT:-}" binaryen "" WASM_OPT)"

name=engine
result="$PWD/engine.wasm"
if [[ "$mode" == --check ]]; then
    name=car-check
    result="$build/car-check.wasm"
    flags+=(-DENGINE_JS_MATH)
fi
objects=()
for part in engine car; do
    objects+=("$build/$name-$part.o")
    "$clang" --target=wasm32 "${flags[@]}" -msimd128 -mbulk-memory -mnontrapping-fptoint -msign-ext \
        -fvisibility=hidden -ffreestanding -nostdlib -c "$part.cpp" -o "$build/$name-$part.o"
done
"$linker" "${objects[@]}" --no-entry --export-dynamic --export-memory --export=__heap_base --strip-all \
    -o "$build/$name-raw.wasm"
"$optimizer" "$build/$name-raw.wasm" --enable-simd --enable-bulk-memory --enable-mutable-globals \
    --enable-nontrapping-float-to-int --enable-sign-ext -O4 -o "$result"
echo "built $result, $(wc -c < "$result" | tr -d ' ') bytes"
