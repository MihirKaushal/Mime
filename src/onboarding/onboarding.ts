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

let currentStep = 1;
let cameraGranted = false;
let sitesGranted = false;
let weatherLocation: WeatherLocation | null = null;

const stepCount = requiredElement<HTMLElement>("step-count");
const progressBar = requiredElement<HTMLElement>("progress-bar");
const cameraStatus = requiredElement<HTMLElement>("camera-status");
const sitesStatus = requiredElement<HTMLElement>("sites-status");
const permissionError = requiredElement<HTMLElement>("permission-error");
const permissionsNext =
  requiredElement<HTMLButtonElement>("permissions-next");
const locationResult = requiredElement<HTMLElement>("location-result");
const locationError = requiredElement<HTMLElement>("location-error");

document.querySelectorAll<HTMLButtonElement>("[data-next]").forEach((button) => {
  button.addEventListener("click", () => showStep(currentStep + 1));
});

document.querySelectorAll<HTMLButtonElement>("[data-back]").forEach((button) => {
  button.addEventListener("click", () => showStep(currentStep - 1));
});

requiredElement<HTMLButtonElement>("grant-camera").addEventListener(
  "click",
  requestCamera
);
requiredElement<HTMLButtonElement>("grant-sites").addEventListener(
  "click",
  requestSiteAccess
);
requiredElement<HTMLButtonElement>("find-location").addEventListener(
  "click",
  searchLocation
);
requiredElement<HTMLInputElement>("location-query").addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void searchLocation();
    }
  }
);
requiredElement<HTMLButtonElement>("finish-setup").addEventListener(
  "click",
  finishSetup
);
requiredElement<HTMLButtonElement>("open-settings").addEventListener(
  "click",
  () => void chrome.runtime.openOptionsPage()
);
requiredElement<HTMLButtonElement>("close-onboarding").addEventListener(
  "click",
  () => void chrome.tabs.create({ url: "https://www.google.com/" })
);

void initialize();

async function initialize(): Promise<void> {
  const settings = await getSettings();
  weatherLocation = settings.weatherLocation;
  requiredElement<HTMLSelectElement>("clock-format").value =
    settings.clockFormat;
  requiredElement<HTMLSelectElement>("time-view").value =
    settings.defaultTimeView;
  requiredElement<HTMLInputElement>("timer-minutes").value = String(
    settings.timerMinutes
  );
  requiredElement<HTMLSelectElement>("calendar-target").value =
    settings.calendarTarget;

  if (weatherLocation) {
    locationResult.textContent = weatherLocation.label;
  }

  sitesGranted = await chrome.permissions.contains({
    origins: ALL_SITE_ORIGINS
  });
  updatePermissionUi();
}

async function requestCamera(): Promise<void> {
  permissionError.textContent = "";
  const button = requiredElement<HTMLButtonElement>("grant-camera");
  button.disabled = true;
  button.textContent = "Requesting…";

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user" }
    });
    stream.getTracks().forEach((track) => track.stop());
    cameraGranted = true;
  } catch (error) {
    permissionError.textContent =
      error instanceof Error
        ? error.message
        : "Chrome did not grant camera access.";
  } finally {
    button.disabled = false;
    button.textContent = cameraGranted ? "Camera ready" : "Allow camera";
    updatePermissionUi();
  }
}

async function requestSiteAccess(): Promise<void> {
  permissionError.textContent = "";
  try {
    sitesGranted = await chrome.permissions.request({
      origins: ALL_SITE_ORIGINS
    });
    await chrome.runtime.sendMessage({
      target: "service-worker",
      type: "SITE_ACCESS_UPDATED"
    } satisfies RuntimeMessage);
  } catch (error) {
    permissionError.textContent =
      error instanceof Error
        ? error.message
        : "Website access could not be requested.";
  }
  updatePermissionUi();
}

function updatePermissionUi(): void {
  cameraStatus.textContent = cameraGranted ? "Camera ready" : "Not granted";
  cameraStatus.dataset.tone = cameraGranted ? "success" : "warning";
  sitesStatus.textContent = sitesGranted
    ? "Allowed on websites"
    : "Optional";
  sitesStatus.dataset.tone = sitesGranted ? "success" : "warning";
  requiredElement<HTMLButtonElement>("grant-sites").textContent = sitesGranted
    ? "Websites allowed"
    : "Allow websites";
  requiredElement<HTMLButtonElement>("grant-sites").disabled = sitesGranted;
  permissionsNext.disabled = !cameraGranted;
}

async function searchLocation(): Promise<void> {
  const query =
    requiredElement<HTMLInputElement>("location-query").value.trim();
  if (!query) {
    locationError.textContent = "Enter a city or postal code.";
    return;
  }

  const button = requiredElement<HTMLButtonElement>("find-location");
  locationError.textContent = "";
  button.disabled = true;
  button.textContent = "Finding…";

  try {
    weatherLocation = await findLocation(query);
    locationResult.textContent = weatherLocation.label;
  } catch (error) {
    locationError.textContent =
      error instanceof Error ? error.message : "Location search failed.";
  } finally {
    button.disabled = false;
    button.textContent = "Find";
  }
}

async function finishSetup(): Promise<void> {
  const finishButton =
    requiredElement<HTMLButtonElement>("finish-setup");
  finishButton.disabled = true;
  finishButton.textContent = "Saving…";

  try {
    await saveSettings({
      onboardingComplete: true,
      clockFormat: requiredElement<HTMLSelectElement>("clock-format")
        .value as ClockFormat,
      defaultTimeView: requiredElement<HTMLSelectElement>("time-view")
        .value as TimeView,
      timerMinutes: clamp(
        Number(
          requiredElement<HTMLInputElement>("timer-minutes").value
        ),
        1,
        180
      ),
      calendarTarget: requiredElement<HTMLSelectElement>("calendar-target")
        .value as CalendarTarget,
      weatherLocation,
      allSitesEnabled: sitesGranted
    });

    await chrome.runtime.sendMessage({
      target: "service-worker",
      type: "SITE_ACCESS_UPDATED"
    } satisfies RuntimeMessage);
    showStep(4);
  } catch (error) {
    locationError.textContent =
      error instanceof Error ? error.message : "Settings could not be saved.";
  } finally {
    finishButton.disabled = false;
    finishButton.textContent = "Finish setup";
  }
}

function showStep(step: number): void {
  currentStep = clamp(step, 1, 4);
  document.querySelectorAll<HTMLElement>(".step").forEach((element) => {
    element.classList.toggle(
      "is-active",
      Number(element.dataset.step) === currentStep
    );
  });
  stepCount.textContent = `Step ${currentStep} of 4`;
  progressBar.style.width = `${currentStep * 25}%`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function requiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing onboarding element: ${id}`);
  }
  return element as T;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}
