import { copyFile, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const wasmSource = resolve(
  projectRoot,
  "node_modules/@mediapipe/tasks-vision/wasm"
);
const wasmDestination = resolve(projectRoot, "public/mediapipe/wasm");
const modelDestination = resolve(projectRoot, "public/models");

const models = [
  {
    filename: "hand_landmarker.task",
    url: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
  },
  {
    filename: "pose_landmarker_lite.task",
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"
  }
];

async function copyWasmFiles() {
  await mkdir(wasmDestination, { recursive: true });
  const entries = await readdir(wasmSource, { withFileTypes: true });

  await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        copyFile(
          resolve(wasmSource, entry.name),
          resolve(wasmDestination, entry.name)
        )
      )
  );
}

async function fileExists(path) {
  try {
    const info = await stat(path);
    return info.size > 0;
  } catch {
    return false;
  }
}

async function downloadModel({ filename, url }) {
  const destination = resolve(modelDestination, filename);
  if (await fileExists(destination)) {
    return;
  }

  console.log(`Downloading ${basename(destination)}...`);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Unable to download ${url}: ${response.status}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  await writeFile(destination, buffer);
}

await mkdir(modelDestination, { recursive: true });
await copyWasmFiles();
await Promise.all(models.map(downloadModel));
console.log("MediaPipe runtime and local models are ready.");
