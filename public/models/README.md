# Models served from openorbia.com, for /try/

| Folder | From | Commit | License |
|---|---|---|---|
| Xenova/all-MiniLM-L6-v2 | https://huggingface.co/Xenova/all-MiniLM-L6-v2 (config.json, tokenizer.json, tokenizer_config.json, onnx/model_quantized.onnx) | 751bff37182d3f1213fa05d7196b954e230abad9 | Apache-2.0 |

Copied unchanged from that commit; the ONNX file's SHA-256 (afdb6f1a…bdb1) matches Hugging Face's own X-Linked-ETag, and
test/try.test.js checks every file's hash. ONNX is a data format: it holds weights and a graph, not code that can run.
Whisper (Xenova/whisper-tiny.en, commit 79fb389fc764e7c395bd330e9531d9d32ada7049) is not here: its decoder is over Cloudflare
Pages' 25 MiB file limit, so browsers fetch it from Hugging Face at that pinned commit.
