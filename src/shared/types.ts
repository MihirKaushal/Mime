export type ClockFormat = "12h" | "24h";
export type TimeView = "clock" | "timer" | "stopwatch";
export type CalendarTarget = "mime" | "google" | "outlook";

export type GestureId =
  | "WRIST_CLOCK"
  | "POINT_UP"
  | "FINGER_FRAME"
  | "AIR_WRITE"
  | "C_SHAPE"
  | "EAR_MUTE"
  | "THINKING";

export interface WeatherLocation {
  label: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface MimeSettings {
  onboardingComplete: boolean;
  clockFormat: ClockFormat;
  defaultTimeView: TimeView;
  timerMinutes: number;
  weatherLocation: WeatherLocation | null;
  calendarTarget: CalendarTarget;
  screenshotPreview: boolean;
  allSitesEnabled: boolean;
  gestureHoldMs: number;
  gestureCooldownMs: number;
  diagnosticsEnabled: boolean;
}

export interface StoredNote {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
}

export interface CalendarEntry {
  id: string;
  date: string;
  title: string;
  notes: string;
  updatedAt: number;
}

export interface GestureEventPayload {
  gesture: GestureId;
  confidence: number;
  timestamp: number;
}

export interface WeatherResult {
  location: string;
  temperature: number;
  apparentTemperature: number;
  weatherCode: number;
  windSpeed: number;
  isDay: boolean;
  fetchedAt: number;
}

export interface MimeRuntimeState {
  enabled: boolean;
  cameraActive: boolean;
  modelReady: boolean;
  currentGesture: GestureId | null;
  error: string | null;
}
