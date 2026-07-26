import type {
  GestureEventPayload,
  GestureId,
  MimeRuntimeState,
  WeatherResult
} from "./types";

export type RuntimeMessage =
  | { target: "service-worker"; type: "ENABLE_MIME" }
  | { target: "service-worker"; type: "DISABLE_MIME" }
  | { target: "service-worker"; type: "GET_STATE" }
  | {
      target: "service-worker";
      type: "SIMULATE_GESTURE";
      gesture: GestureId;
    }
  | { target: "service-worker"; type: "SITE_ACCESS_UPDATED" }
  | {
      target: "service-worker";
      type: "OFFSCREEN_STATUS";
      cameraActive: boolean;
      modelReady: boolean;
      error?: string;
    }
  | {
      target: "service-worker";
      type: "GESTURE_DETECTED";
      payload: GestureEventPayload;
    }
  | {
      target: "offscreen";
      type: "START_CAPTURE";
      holdMs?: number;
      cooldownMs?: number;
    }
  | { target: "offscreen"; type: "STOP_CAPTURE" }
  | { target: "content"; type: "PING" }
  | { target: "content"; type: "OPEN_TIME" }
  | { target: "content"; type: "OPEN_NOTES" }
  | { target: "content"; type: "OPEN_CALENDAR" }
  | {
      target: "content";
      type: "SHOW_WEATHER";
      payload: WeatherResult;
    }
  | {
      target: "content";
      type: "SHOW_SCREENSHOT";
      dataUrl: string;
    }
  | {
      target: "content";
      type: "SHOW_TOAST";
      message: string;
    }
  | {
      target: "extension";
      type: "STATE_CHANGED";
      state: MimeRuntimeState;
    };

export interface RuntimeResponse {
  ok: boolean;
  state?: MimeRuntimeState;
  error?: string;
}
