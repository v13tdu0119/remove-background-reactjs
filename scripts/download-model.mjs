import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODEL_URL =
  'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_fp16.onnx';
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'models');
const OUT_FILE = join(OUT_DIR, 'modnet.onnx');

console.log('Downloading Xenova/modnet (quantized)...');
console.log(MODEL_URL);

const response = await fetch(MODEL_URL);
if (!response.ok) {
  console.error(`Failed: HTTP ${response.status}`);
  process.exit(1);
}

const buffer = Buffer.from(await response.arrayBuffer());
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT_FILE, buffer);

console.log(`Saved ${(buffer.length / 1024 / 1024).toFixed(1)} MB → public/models/modnet.onnx`);
