import type { MimeSettings } from "./types";

export const DEFAULT_SETTINGS: MimeSettings = {
  onboardingComplete: false,
  clockFormat: "12h",
  defaultTimeView: "clock",
  timerMinutes: 5,
  weatherLocation: null,
  calendarTarget: "mime",
  screenshotPreview: true,
  allSitesEnabled: false,
  gestureHoldMs: 700,
  gestureCooldownMs: 2500,
  diagnosticsEnabled: false
};

export async function getSettings(): Promise<MimeSettings> {
  const { mimeSettings } = await chrome.storage.sync.get("mimeSettings");
  return {
    ...DEFAULT_SETTINGS,
    ...(mimeSettings as Partial<MimeSettings> | undefined)
  };
}

export async function saveSettings(
  settings: Partial<MimeSettings>
): Promise<MimeSettings> {
  const current = await getSettings();
  const next = { ...current, ...settings };
  await chrome.storage.sync.set({ mimeSettings: next });
  return next;
}
