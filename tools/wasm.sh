#!/bin/sh
# Rebuilds assets/gen.wasm. Only needed after editing gen/gen.c.  pip install ziglang
python3 -m ziglang cc -target wasm32-wasi -mexec-model=reactor -O3 -ffast-math -fno-math-errno -msimd128 gen/gen.c -o assets/gen.wasm -s
