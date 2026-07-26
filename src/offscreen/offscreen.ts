import type { RuntimeMessage } from "../shared/messages";
import type { GestureEventPayload } from "../shared/types";

interface WorkerReadyMessage {
  type: "READY";
}

interface WorkerFrameDoneMessage {
  type: "FRAME_DONE";
}

interface WorkerGestureMessage {
  type: "GESTURE";
  payload: GestureEventPayload;
}

interface WorkerErrorMessage {
  type: "ERROR";
  error: string;
}

type VisionWorkerMessage =
  | WorkerReadyMessage
  | WorkerFrameDoneMessage
  | WorkerGestureMessage
  | WorkerErrorMessage;

const video = requireElement<HTMLVideoElement>("#mime-camera");

let mediaStream: MediaStream | null = null;
let visionWorker: Worker | null = null;
let running = false;
let frameInFlight = false;
let modelReady = false;
let callbackId: number | null = null;
let lastFrameAt = 0;

chrome.runtime.onMessage.addListener((message: RuntimeMessage) => {
  if (message.target !== "offscreen") {
    return;
  }

  if (message.type === "START_CAPTURE") {
    void startCapture(message.holdMs, message.cooldownMs);
  } else if (message.type === "STOP_CAPTURE") {
    stopCapture();
  }
});

async function startCapture(
  holdMs = 700,
  cooldownMs = 2500
): Promise<void> {
  if (running) {
    return;
  }

  running = true;
  await sendStatus(false, false);

  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 24, max: 30 }
      }
    });

    video.srcObject = mediaStream;
    await video.play();

    visionWorker = new Worker(
      chrome.runtime.getURL("vision-worker.js"),
      { type: "module", name: "mime-vision-worker" }
    );
    visionWorker.addEventListener("message", onWorkerMessage);
    visionWorker.addEventListener("error", (event) => {
      void sendStatus(true, false, event.message);
    });

    visionWorker.postMessage({
      type: "INIT",
      wasmRoot: chrome.runtime.getURL("mediapipe/wasm"),
      handModelUrl: chrome.runtime.getURL("models/hand_landmarker.task"),
      poseModelUrl: chrome.runtime.getURL(
        "models/pose_landmarker_lite.task"
      ),
      holdMs,
      cooldownMs
    });

    await sendStatus(true, false);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to start the camera.";
    stopCapture();
    await sendStatus(false, false, message);
  }
}

function onWorkerMessage(
  event: MessageEvent<VisionWorkerMessage>
): void {
  const message = event.data;

  if (message.type === "READY") {
    modelReady = true;
    void sendStatus(true, true);
    scheduleFrame();
  } else if (message.type === "FRAME_DONE") {
    frameInFlight = false;
  } else if (message.type === "GESTURE") {
    void chrome.runtime.sendMessage({
      target: "service-worker",
      type: "GESTURE_DETECTED",
      payload: message.payload
    } satisfies RuntimeMessage);
  } else if (message.type === "ERROR") {
    frameInFlight = false;
    void sendStatus(true, modelReady, message.error);
  }
}

function scheduleFrame(): void {
  if (!running || !modelReady) {
    return;
  }

  if ("requestVideoFrameCallback" in video) {
    callbackId = video.requestVideoFrameCallback(() => {
      void processFrame();
    });
  } else {
    window.setTimeout(() => {
      void processFrame();
    }, 45);
  }
}

async function processFrame(): Promise<void> {
  if (!running || !visionWorker || video.readyState < 2) {
    scheduleFrame();
    return;
  }

  const now = performance.now();
  if (frameInFlight || now - lastFrameAt < 40) {
    scheduleFrame();
    return;
  }

  frameInFlight = true;
  lastFrameAt = now;

  try {
    const frame = await createImageBitmap(video);
    visionWorker.postMessage(
      {
        type: "FRAME",
        frame,
        timestamp: now
      },
      [frame]
    );
  } catch (error) {
    frameInFlight = false;
    const message =
      error instanceof Error ? error.message : "Unable to process video frame.";
    await sendStatus(true, modelReady, message);
  } finally {
    scheduleFrame();
  }
}

function stopCapture(): void {
  running = false;
  frameInFlight = false;
  modelReady = false;

  if (
    callbackId !== null &&
    "cancelVideoFrameCallback" in video
  ) {
    video.cancelVideoFrameCallback(callbackId);
  }
  callbackId = null;

  visionWorker?.terminate();
  visionWorker = null;

  mediaStream?.getTracks().forEach((track) => track.stop());
  mediaStream = null;
  video.srcObject = null;

  void sendStatus(false, false);
}

async function sendStatus(
  cameraActive: boolean,
  ready: boolean,
  error?: string
): Promise<void> {
  await chrome.runtime.sendMessage({
    target: "service-worker",
    type: "OFFSCREEN_STATUS",
    cameraActive,
    modelReady: ready,
    ...(error ? { error } : {})
  } satisfies RuntimeMessage);
}

window.addEventListener("pagehide", stopCapture);

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Mime offscreen element was not found: ${selector}`);
  }
  return element;
}
