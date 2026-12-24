# Transformers.js 4.3.2, for /try/

Copied unchanged from the npm packages, so /try/ loads no script from another site:

| File | From | License |
|---|---|---|
| transformers.min.js | @huggingface/transformers@4.3.2, dist/ | Apache-2.0 (LICENSE-transformers.txt) |
| ort-wasm-simd-threaded.mjs, ort-wasm-simd-threaded.wasm | onnxruntime-web@1.31.0-dev.20260914-8d85527a0 (the version Transformers.js 4.3.2 depends on), dist/ | MIT (LICENSE-onnxruntime-web.txt) |

The plain (CPU) ONNX Runtime build is used: the WebGPU builds are over Cloudflare Pages' 25 MiB file limit.

SHA-256:
    8b5a3171f8876bab2b1820a7d65eb87628e3d30bb5ea85b9dd398e76eb34decb  transformers.min.js
    c57ca56328877353a575e51bbca6f18450027d6c9bf2307a2cb2c41363b4de9f  ort-wasm-simd-threaded.mjs
    06ba057753da3847e4c24f02d91ab133455b0817c69a44993a9a53a2146df9e3  ort-wasm-simd-threaded.wasm

To update: npm pack both packages, copy the same three files into a new folder named after the version, and change VENDOR in
public/assets/try.js and the hashes in test/try.test.js.
