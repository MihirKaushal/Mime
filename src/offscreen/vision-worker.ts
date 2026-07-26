/// <reference lib="webworker" />

import {
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
  type NormalizedLandmark
} from "@mediapipe/tasks-vision";
import type { GestureEventPayload, GestureId } from "../shared/types";

interface InitMessage {
  type: "INIT";
  wasmRoot: string;
  handModelUrl: string;
  poseModelUrl: string;
  holdMs: number;
  cooldownMs: number;
}

interface FrameMessage {
  type: "FRAME";
  frame: ImageBitmap;
  timestamp: number;
}

type IncomingMessage = InitMessage | FrameMessage;

interface Candidate {
  gesture: GestureId;
  confidence: number;
}

const workerScope = self as DedicatedWorkerGlobalScope;

let handLandmarker: HandLandmarker | null = null;
let poseLandmarker: PoseLandmarker | null = null;
let cachedPose: NormalizedLandmark[] | null = null;
let frameCount = 0;
let holdMs = 700;
let cooldownMs = 2500;
let candidateGesture: GestureId | null = null;
let candidateStartedAt = 0;
let latchedGesture: GestureId | null = null;
const lastEmittedAt = new Map<GestureId, number>();

workerScope.addEventListener(
  "message",
  (event: MessageEvent<IncomingMessage>) => {
    if (event.data.type === "INIT") {
      void initialize(event.data);
    } else {
      processFrame(event.data);
    }
  }
);

async function initialize(message: InitMessage): Promise<void> {
  try {
    holdMs = message.holdMs;
    cooldownMs = message.cooldownMs;
    const vision = await FilesetResolver.forVisionTasks(message.wasmRoot);

    [handLandmarker, poseLandmarker] = await Promise.all([
      HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: message.handModelUrl,
          delegate: "CPU"
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5
      }),
      PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: message.poseModelUrl,
          delegate: "CPU"
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5
      })
    ]);

    workerScope.postMessage({ type: "READY" });
  } catch (error) {
    postError(error);
  }
}

function processFrame(message: FrameMessage): void {
  if (!handLandmarker || !poseLandmarker) {
    message.frame.close();
    workerScope.postMessage({ type: "FRAME_DONE" });
    return;
  }

  try {
    const hands = handLandmarker.detectForVideo(
      message.frame,
      message.timestamp
    );

    frameCount += 1;
    if (frameCount % 5 === 1) {
      const pose = poseLandmarker.detectForVideo(
        message.frame,
        message.timestamp
      );
      cachedPose = pose.landmarks[0] ?? null;
    }

    const candidate = classifyGesture(hands.landmarks, cachedPose);
    updateGestureState(candidate, message.timestamp);
  } catch (error) {
    postError(error);
  } finally {
    message.frame.close();
    workerScope.postMessage({ type: "FRAME_DONE" });
  }
}

function classifyGesture(
  hands: NormalizedLandmark[][],
  pose: NormalizedLandmark[] | null
): Candidate | null {
  if (hands.length === 0) {
    return null;
  }

  const thinking = detectThinkingPose(hands, pose);
  if (thinking) return thinking;

  const earMute = detectEarMute(hands, pose);
  if (earMute) return earMute;

  const wristClock = detectWristPoint(hands);
  if (wristClock) return wristClock;

  const fingerFrame = detectFingerFrame(hands);
  if (fingerFrame) return fingerFrame;

  const pointUp = hands.some(isPointingUp);
  if (pointUp) {
    return { gesture: "POINT_UP", confidence: 0.84 };
  }

  const airWrite = hands.some(isPinching);
  if (airWrite) {
    return { gesture: "AIR_WRITE", confidence: 0.78 };
  }

  const cShape = hands.some(isCShape);
  if (cShape) {
    return { gesture: "C_SHAPE", confidence: 0.68 };
  }

  return null;
}

function detectWristPoint(
  hands: NormalizedLandmark[][]
): Candidate | null {
  if (hands.length < 2) {
    return null;
  }

  for (let pointingIndex = 0; pointingIndex < 2; pointingIndex += 1) {
    const pointingHand = hands[pointingIndex];
    const targetHand = hands[1 - pointingIndex];
    if (!pointingHand || !targetHand || !isIndexPoint(pointingHand)) {
      continue;
    }

    const proximity =
      distance(pointingHand[8], targetHand[0]) / handScale(targetHand);
    if (proximity < 0.42) {
      return {
        gesture: "WRIST_CLOCK",
        confidence: clamp(1 - proximity, 0.68, 0.96)
      };
    }
  }

  return null;
}

function detectFingerFrame(
  hands: NormalizedLandmark[][]
): Candidate | null {
  if (hands.length < 2 || !hands[0] || !hands[1]) {
    return null;
  }

  const bothMakeCorners = hands.every((hand) => {
    const extended = fingerStates(hand);
    const thumbIndexGap = distance(hand[4], hand[8]) / handScale(hand);
    return (
      extended.index &&
      extended.thumb &&
      !extended.middle &&
      !extended.ring &&
      !extended.pinky &&
      thumbIndexGap > 0.9
    );
  });

  if (!bothMakeCorners) {
    return null;
  }

  const width = distance(hands[0][8], hands[1][8]);
  const lowerWidth = distance(hands[0][4], hands[1][4]);
  const averageScale = (handScale(hands[0]) + handScale(hands[1])) / 2;

  if (width / averageScale > 1.5 && lowerWidth / averageScale > 1.2) {
    return { gesture: "FINGER_FRAME", confidence: 0.76 };
  }

  return null;
}

function detectThinkingPose(
  hands: NormalizedLandmark[][],
  pose: NormalizedLandmark[] | null
): Candidate | null {
  if (!pose || !pose[7] || !pose[8] || !pose[9] || !pose[10]) {
    return null;
  }
  if (
    (pose[7].visibility ?? 0) < 0.4 ||
    (pose[8].visibility ?? 0) < 0.4 ||
    (pose[9].visibility ?? 0) < 0.4 ||
    (pose[10].visibility ?? 0) < 0.4
  ) {
    return null;
  }

  const faceScale = distance(pose[7], pose[8]);
  if (faceScale < 0.02) {
    return null;
  }

  const mouth = midpoint(pose[9], pose[10]);
  const chin = { x: mouth.x, y: mouth.y + faceScale * 0.4, z: mouth.z };

  for (const hand of hands) {
    if (!isPinching(hand)) {
      continue;
    }

    const thumbTip = hand[4];
    const indexTip = hand[8];
    if (!thumbTip || !indexTip) {
      continue;
    }
    const pinchCenter = midpoint(thumbTip, indexTip);
    const proximity = distance(pinchCenter, chin) / faceScale;
    if (proximity < 0.62) {
      return {
        gesture: "THINKING",
        confidence: clamp(1 - proximity * 0.45, 0.7, 0.94)
      };
    }
  }

  return null;
}

function detectEarMute(
  hands: NormalizedLandmark[][],
  pose: NormalizedLandmark[] | null
): Candidate | null {
  if (!pose || !pose[7] || !pose[8]) {
    return null;
  }
  if (
    (pose[7].visibility ?? 0) < 0.4 ||
    (pose[8].visibility ?? 0) < 0.4
  ) {
    return null;
  }

  const faceScale = distance(pose[7], pose[8]);
  if (faceScale < 0.02) {
    return null;
  }

  for (const hand of hands) {
    if (!isOpenPalm(hand)) {
      continue;
    }

    const palm = palmCenter(hand);
    const proximity = Math.min(
      distance(palm, pose[7]),
      distance(palm, pose[8])
    ) / faceScale;

    if (proximity < 0.8) {
      return {
        gesture: "EAR_MUTE",
        confidence: clamp(1 - proximity * 0.35, 0.68, 0.9)
      };
    }
  }

  return null;
}

function isPointingUp(hand: NormalizedLandmark[]): boolean {
  const states = fingerStates(hand);
  const tip = hand[8];
  const pip = hand[6];
  const mcp = hand[5];
  if (!tip || !pip || !mcp) {
    return false;
  }

  const verticalTravel = pip.y - tip.y;
  const horizontalTravel = Math.abs(pip.x - tip.x);
  return (
    states.index &&
    !states.middle &&
    !states.ring &&
    !states.pinky &&
    verticalTravel > handScale(hand) * 0.45 &&
    verticalTravel > horizontalTravel * 1.4
  );
}

function isIndexPoint(hand: NormalizedLandmark[]): boolean {
  const states = fingerStates(hand);
  return (
    states.index &&
    !states.middle &&
    !states.ring &&
    !states.pinky
  );
}

function isPinching(hand: NormalizedLandmark[]): boolean {
  return distance(hand[4], hand[8]) / handScale(hand) < 0.3;
}

function isOpenPalm(hand: NormalizedLandmark[]): boolean {
  const states = fingerStates(hand);
  return (
    states.index &&
    states.middle &&
    states.ring &&
    states.pinky
  );
}

function isCShape(hand: NormalizedLandmark[]): boolean {
  const states = fingerStates(hand);
  const gap = distance(hand[4], hand[8]) / handScale(hand);
  const indexCurve = jointAngle(hand[5], hand[6], hand[8]);
  const middleCurve = jointAngle(hand[9], hand[10], hand[12]);
  const ringCurve = jointAngle(hand[13], hand[14], hand[16]);

  return (
    !states.index &&
    !states.middle &&
    gap > 0.55 &&
    gap < 1.35 &&
    indexCurve > 85 &&
    indexCurve < 155 &&
    middleCurve > 85 &&
    middleCurve < 155 &&
    ringCurve > 75 &&
    ringCurve < 155
  );
}

function fingerStates(hand: NormalizedLandmark[]) {
  return {
    thumb:
      jointAngle(hand[2], hand[3], hand[4]) > 145 &&
      distance(hand[4], hand[0]) > distance(hand[3], hand[0]) * 1.05,
    index: fingerExtended(hand, 5, 6, 8),
    middle: fingerExtended(hand, 9, 10, 12),
    ring: fingerExtended(hand, 13, 14, 16),
    pinky: fingerExtended(hand, 17, 18, 20)
  };
}

function fingerExtended(
  hand: NormalizedLandmark[],
  mcpIndex: number,
  pipIndex: number,
  tipIndex: number
): boolean {
  return (
    jointAngle(hand[mcpIndex], hand[pipIndex], hand[tipIndex]) > 150 &&
    distance(hand[tipIndex], hand[0]) >
      distance(hand[pipIndex], hand[0]) * 1.08
  );
}

function updateGestureState(
  candidate: Candidate | null,
  timestamp: number
): void {
  if (!candidate) {
    candidateGesture = null;
    latchedGesture = null;
    candidateStartedAt = 0;
    return;
  }

  if (candidate.gesture !== candidateGesture) {
    candidateGesture = candidate.gesture;
    candidateStartedAt = timestamp;
    if (latchedGesture !== candidate.gesture) {
      latchedGesture = null;
    }
    return;
  }

  if (
    timestamp - candidateStartedAt < holdMs ||
    latchedGesture === candidate.gesture
  ) {
    return;
  }

  const lastEmission = lastEmittedAt.get(candidate.gesture) ?? 0;
  if (timestamp - lastEmission < cooldownMs) {
    return;
  }

  latchedGesture = candidate.gesture;
  lastEmittedAt.set(candidate.gesture, timestamp);

  const payload: GestureEventPayload = {
    gesture: candidate.gesture,
    confidence: candidate.confidence,
    timestamp: Date.now()
  };
  workerScope.postMessage({ type: "GESTURE", payload });
}

function handScale(hand: NormalizedLandmark[]): number {
  return Math.max(distance(hand[0], hand[9]), 0.01);
}

function palmCenter(hand: NormalizedLandmark[]): NormalizedLandmark {
  const points = [hand[0], hand[5], hand[9], hand[13], hand[17]].filter(
    (point): point is NormalizedLandmark => Boolean(point)
  );

  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    z: points.reduce((sum, point) => sum + point.z, 0) / points.length,
    visibility: 1
  };
}

function midpoint(
  first: NormalizedLandmark,
  second: NormalizedLandmark
): NormalizedLandmark {
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
    z: (first.z + second.z) / 2,
    visibility: 1
  };
}

function distance(
  first: Pick<NormalizedLandmark, "x" | "y"> | undefined,
  second: Pick<NormalizedLandmark, "x" | "y"> | undefined
): number {
  if (!first || !second) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function jointAngle(
  first: NormalizedLandmark | undefined,
  middle: NormalizedLandmark | undefined,
  last: NormalizedLandmark | undefined
): number {
  if (!first || !middle || !last) {
    return 0;
  }

  const firstVector = {
    x: first.x - middle.x,
    y: first.y - middle.y
  };
  const secondVector = {
    x: last.x - middle.x,
    y: last.y - middle.y
  };
  const denominator =
    Math.hypot(firstVector.x, firstVector.y) *
    Math.hypot(secondVector.x, secondVector.y);

  if (denominator === 0) {
    return 0;
  }

  const cosine = clamp(
    (firstVector.x * secondVector.x +
      firstVector.y * secondVector.y) /
      denominator,
    -1,
    1
  );
  return (Math.acos(cosine) * 180) / Math.PI;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

function postError(error: unknown): void {
  workerScope.postMessage({
    type: "ERROR",
    error:
      error instanceof Error ? error.message : "MediaPipe processing failed."
  });
}
