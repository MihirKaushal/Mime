import type { RuntimeMessage } from "../shared/messages";
import type {
  CalendarTarget,
  ClockFormat,
  TimeView,
  WeatherLocation
} from "../shared/types";
import { findLocation } from "../shared/location";
import { getSettings, saveSettings } from "../shared/settings";

const ALL_SITE_ORIGINS = ["http://*/*", "https://*/*"];
let weatherLocation: WeatherLocation | null = null;
let allSitesEnabled = false;

const form = requiredElement<HTMLFormElement>("settings-form");
const locationResult = requiredElement<HTMLElement>("location-result");
const saveStatus = requiredElement<HTMLElement>("save-status");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void save();
});
requiredElement<HTMLButtonElement>("find-location").addEventListener(
  "click",
  searchLocation
);
requiredElement<HTMLButtonElement>("toggle-site-access").addEventListener(
  "click",
  toggleSiteAccess
);

void initialize();

async function initialize(): Promise<void> {
  const settings = await getSettings();
  weatherLocation = settings.weatherLocation;
  setValue("clock-format", settings.clockFormat);
  setValue("time-view", settings.defaultTimeView);
  setValue("timer-minutes", String(settings.timerMinutes));
  setValue("calendar-target", settings.calendarTarget);
  setValue("hold-ms", String(settings.gestureHoldMs));
  setValue("cooldown-ms", String(settings.gestureCooldownMs));
  locationResult.textContent =
    weatherLocation?.label ?? "No city selected";

  allSitesEnabled = await chrome.permissions.contains({
    origins: ALL_SITE_ORIGINS
  });
  renderSiteAccess();
}

async function searchLocation(): Promise<void> {
  const query =
    requiredElement<HTMLInputElement>("location-query").value.trim();
  if (!query) {
    locationResult.textContent = "Enter a city or postal code.";
    return;
  }

  const button = requiredElement<HTMLButtonElement>("find-location");
  button.disabled = true;
  button.textContent = "Finding…";

  try {
    weatherLocation = await findLocation(query);
    locationResult.textContent = weatherLocation.label;
  } catch (error) {
    locationResult.textContent =
      error instanceof Error ? error.message : "Location search failed.";
  } finally {
    button.disabled = false;
    button.textContent = "Find";
  }
}

async function toggleSiteAccess(): Promise<void> {
  if (allSitesEnabled) {
    allSitesEnabled = !(
      await chrome.permissions.remove({ origins: ALL_SITE_ORIGINS })
    );
  } else {
    allSitesEnabled = await chrome.permissions.request({
      origins: ALL_SITE_ORIGINS
    });
  }

  await chrome.runtime.sendMessage({
    target: "service-worker",
    type: "SITE_ACCESS_UPDATED"
  } satisfies RuntimeMessage);
  renderSiteAccess();
}

function renderSiteAccess(): void {
  const status = requiredElement<HTMLElement>("site-access-status");
  status.textContent = allSitesEnabled
    ? "Allowed on all websites"
    : "Only when clicked";
  status.dataset.tone = allSitesEnabled ? "success" : "warning";
  requiredElement<HTMLButtonElement>("toggle-site-access").textContent =
    allSitesEnabled ? "Use click-only access" : "Allow all websites";
}

async function save(): Promise<void> {
  saveStatus.textContent = "Saving…";
  try {
    await saveSettings({
      clockFormat: valueOf("clock-format") as ClockFormat,
      defaultTimeView: valueOf("time-view") as TimeView,
      timerMinutes: clamp(Number(valueOf("timer-minutes")), 1, 180),
      calendarTarget: valueOf("calendar-target") as CalendarTarget,
      weatherLocation,
      gestureHoldMs: Number(valueOf("hold-ms")),
      gestureCooldownMs: Number(valueOf("cooldown-ms")),
      allSitesEnabled
    });
    saveStatus.textContent = "Settings saved";
    window.setTimeout(() => {
      saveStatus.textContent = "";
    }, 2200);
  } catch (error) {
    saveStatus.style.color = "#ff919d";
    saveStatus.textContent =
      error instanceof Error ? error.message : "Settings could not be saved.";
  }
}

function setValue(id: string, value: string): void {
  const element = requiredElement<HTMLInputElement | HTMLSelectElement>(id);
  element.value = value;
}

function valueOf(id: string): string {
  return requiredElement<HTMLInputElement | HTMLSelectElement>(id).value;
}

function requiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing settings element: ${id}`);
  return element as T;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}
