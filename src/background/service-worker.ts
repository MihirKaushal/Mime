import type {
  GestureId,
  MimeRuntimeState,
  WeatherResult
} from "../shared/types";
import type {
  RuntimeMessage,
  RuntimeResponse
} from "../shared/messages";
import { getSettings, saveSettings } from "../shared/settings";

const OFFSCREEN_PATH = "offscreen/index.html";
const CONTENT_SCRIPT_ID = "mime-all-sites";
const ALL_SITE_ORIGINS = ["http://*/*", "https://*/*"];

const initialState: MimeRuntimeState = {
  enabled: false,
  cameraActive: false,
  modelReady: false,
  currentGesture: null,
  error: null
};

let state: MimeRuntimeState = { ...initialState };
let creatingOffscreenDocument: Promise<void> | null = null;
const stateReady = hydrateState();

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await stateReady;
  await chrome.storage.local.set({ mimeRuntimeState: initialState });
  state = { ...initialState };
  await updateActionBadge();
  await syncContentScriptRegistration();

  if (reason === chrome.runtime.OnInstalledReason.INSTALL) {
    await chrome.tabs.create({
      url: chrome.runtime.getURL("onboarding/index.html")
    });
  }
});

chrome.runtime.onStartup.addListener(async () => {
  await stateReady;
  state = { ...initialState };
  await chrome.storage.local.set({ mimeRuntimeState: state });
  await updateActionBadge();
  await syncContentScriptRegistration();
});

chrome.action.onClicked.addListener(async (tab) => {
  await stateReady;
  const settings = await getSettings();

  if (!settings.onboardingComplete) {
    await chrome.tabs.create({
      url: chrome.runtime.getURL("onboarding/index.html")
    });
    return;
  }

  if (state.enabled) {
    await disableMime();
    return;
  }

  await enableMime(tab);
});

chrome.runtime.onMessage.addListener(
  (
    rawMessage: RuntimeMessage,
    _sender,
    sendResponse: (response: RuntimeResponse) => void
  ) => {
    if (rawMessage.target !== "service-worker") {
      return false;
    }

    void handleMessage(rawMessage)
      .then((response) => sendResponse(response))
      .catch((error: unknown) => {
        const message =
          error instanceof Error ? error.message : "Unexpected Mime error.";
        void setState({ error: message });
        sendResponse({ ok: false, error: message, state });
      });

    return true;
  }
);

async function handleMessage(
  message: RuntimeMessage
): Promise<RuntimeResponse> {
  await stateReady;

  switch (message.type) {
    case "ENABLE_MIME": {
      const tab = await getActiveTab();
      await enableMime(tab);
      return { ok: true, state };
    }

    case "DISABLE_MIME":
      await disableMime();
      return { ok: true, state };

    case "GET_STATE":
      return { ok: true, state };

    case "SITE_ACCESS_UPDATED":
      await syncContentScriptRegistration();
      return { ok: true, state };

    case "SIMULATE_GESTURE":
      await routeGesture(message.gesture);
      return { ok: true, state };

    case "GESTURE_DETECTED":
      await setState({ currentGesture: message.payload.gesture });
      await routeGesture(message.payload.gesture);
      return { ok: true, state };

    case "OFFSCREEN_STATUS":
      await setState({
        cameraActive: message.cameraActive,
        modelReady: message.modelReady,
        error: message.error ?? null
      });
      return { ok: true, state };

    default:
      return { ok: false, error: "Unsupported Mime message." };
  }
}

async function enableMime(tab?: chrome.tabs.Tab): Promise<void> {
  await syncContentScriptRegistration();

  if (tab?.id) {
    try {
      await ensureContentScript(tab.id);
    } catch {
      // Chrome internal and extension pages do not allow content injection.
    }
  }

  await ensureOffscreenDocument();
  await setState({ enabled: true, error: null });

  await chrome.runtime.sendMessage({
    target: "offscreen",
    type: "START_CAPTURE",
    holdMs: (await getSettings()).gestureHoldMs,
    cooldownMs: (await getSettings()).gestureCooldownMs
  } satisfies RuntimeMessage);
}

async function disableMime(): Promise<void> {
  try {
    await chrome.runtime.sendMessage({
      target: "offscreen",
      type: "STOP_CAPTURE"
    } satisfies RuntimeMessage);
  } catch {
    // The offscreen document may already be gone.
  }

  if (await hasOffscreenDocument()) {
    await chrome.offscreen.closeDocument();
  }

  await setState({
    enabled: false,
    cameraActive: false,
    modelReady: false,
    currentGesture: null,
    error: null
  });
}

async function hasOffscreenDocument(): Promise<boolean> {
  const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_PATH);
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [offscreenUrl]
  });
  return contexts.length > 0;
}

async function ensureOffscreenDocument(): Promise<void> {
  if (await hasOffscreenDocument()) {
    return;
  }

  if (creatingOffscreenDocument) {
    await creatingOffscreenDocument;
    return;
  }

  creatingOffscreenDocument = chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [
      chrome.offscreen.Reason.USER_MEDIA,
      chrome.offscreen.Reason.WORKERS
    ],
    justification:
      "Mime processes the webcam locally and runs MediaPipe in a worker."
  });

  try {
    await creatingOffscreenDocument;
  } finally {
    creatingOffscreenDocument = null;
  }
}

async function syncContentScriptRegistration(): Promise<void> {
  const hasAllSites = await chrome.permissions.contains({
    origins: ALL_SITE_ORIGINS
  });
  await saveSettings({ allSitesEnabled: hasAllSites });

  const registrations = await chrome.scripting.getRegisteredContentScripts({
    ids: [CONTENT_SCRIPT_ID]
  });
  const registered = registrations.length > 0;

  if (hasAllSites && !registered) {
    await chrome.scripting.registerContentScripts([
      {
        id: CONTENT_SCRIPT_ID,
        matches: ALL_SITE_ORIGINS,
        js: ["content.js"],
        runAt: "document_idle",
        persistAcrossSessions: true
      }
    ]);
  } else if (!hasAllSites && registered) {
    await chrome.scripting.unregisterContentScripts({
      ids: [CONTENT_SCRIPT_ID]
    });
  }
}

async function ensureContentScript(tabId: number): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, {
      target: "content",
      type: "PING"
    } satisfies RuntimeMessage);
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"]
    });
  }
}

async function routeGesture(gesture: GestureId): Promise<void> {
  const settings = await getSettings();

  switch (gesture) {
    case "WRIST_CLOCK":
      await sendToActiveTab({ target: "content", type: "OPEN_TIME" });
      break;

    case "POINT_UP":
      if (!settings.weatherLocation) {
        await showToast("Choose a weather location in Mime settings first.");
        return;
      }
      await sendToActiveTab({
        target: "content",
        type: "SHOW_WEATHER",
        payload: await fetchWeather()
      });
      break;

    case "FINGER_FRAME":
      await captureScreenshot();
      break;

    case "AIR_WRITE":
      await sendToActiveTab({ target: "content", type: "OPEN_NOTES" });
      break;

    case "C_SHAPE":
      if (settings.calendarTarget === "google") {
        await chrome.tabs.create({
          url: "https://calendar.google.com/calendar/u/0/r"
        });
      } else if (settings.calendarTarget === "outlook") {
        await chrome.tabs.create({
          url: "https://outlook.live.com/calendar/0/view/month"
        });
      } else {
        await sendToActiveTab({
          target: "content",
          type: "OPEN_CALENDAR"
        });
      }
      break;

    case "EAR_MUTE":
      await toggleActiveTabMute();
      break;

    case "THINKING":
      await chrome.tabs.create({ url: "https://gemini.google.com/app" });
      break;
  }
}

async function fetchWeather(): Promise<WeatherResult> {
  const settings = await getSettings();
  const location = settings.weatherLocation;
  if (!location) {
    throw new Error("Weather location is not configured.");
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(location.latitude));
  url.searchParams.set("longitude", String(location.longitude));
  url.searchParams.set(
    "current",
    [
      "temperature_2m",
      "apparent_temperature",
      "weather_code",
      "wind_speed_10m",
      "is_day"
    ].join(",")
  );
  url.searchParams.set("temperature_unit", "fahrenheit");
  url.searchParams.set("wind_speed_unit", "mph");
  url.searchParams.set("timezone", "auto");

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Weather service returned ${response.status}.`);
  }

  const data = (await response.json()) as {
    current: {
      temperature_2m: number;
      apparent_temperature: number;
      weather_code: number;
      wind_speed_10m: number;
      is_day: number;
    };
  };

  return {
    location: location.label,
    temperature: data.current.temperature_2m,
    apparentTemperature: data.current.apparent_temperature,
    weatherCode: data.current.weather_code,
    windSpeed: data.current.wind_speed_10m,
    isDay: data.current.is_day === 1,
    fetchedAt: Date.now()
  };
}

async function captureScreenshot(): Promise<void> {
  const tab = await getActiveTab();
  if (!tab?.id || tab.windowId === undefined) {
    throw new Error("No active tab is available to capture.");
  }

  await ensureContentScript(tab.id);
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: "png"
  });

  await chrome.tabs.sendMessage(tab.id, {
    target: "content",
    type: "SHOW_SCREENSHOT",
    dataUrl
  } satisfies RuntimeMessage);
}

async function toggleActiveTabMute(): Promise<void> {
  const tab = await getActiveTab();
  if (!tab?.id) {
    throw new Error("No active tab is available.");
  }

  const muted = !(tab.mutedInfo?.muted ?? false);
  await chrome.tabs.update(tab.id, { muted });
  await showToast(muted ? "Current tab muted." : "Current tab unmuted.");
}

async function showToast(message: string): Promise<void> {
  await sendToActiveTab({
    target: "content",
    type: "SHOW_TOAST",
    message
  });
}

async function sendToActiveTab(
  message: Extract<RuntimeMessage, { target: "content" }>
): Promise<void> {
  const tab = await getActiveTab();
  if (!tab?.id) {
    throw new Error("No active tab is available.");
  }

  await ensureContentScript(tab.id);
  await chrome.tabs.sendMessage(tab.id, message);
}

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true
  });
  return tab;
}

async function setState(
  update: Partial<MimeRuntimeState>
): Promise<void> {
  state = { ...state, ...update };
  await chrome.storage.local.set({ mimeRuntimeState: state });
  await updateActionBadge();

  try {
    await chrome.runtime.sendMessage({
      target: "extension",
      type: "STATE_CHANGED",
      state
    } satisfies RuntimeMessage);
  } catch {
    // No extension UI is currently listening.
  }
}

async function updateActionBadge(): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({
    color: state.error ? "#d84959" : "#6f52e5"
  });
  await chrome.action.setBadgeText({
    text: state.enabled ? (state.error ? "!" : "ON") : ""
  });
}

async function hydrateState(): Promise<void> {
  const { mimeRuntimeState } = await chrome.storage.local.get(
    "mimeRuntimeState"
  );
  state = {
    ...initialState,
    ...(mimeRuntimeState as Partial<MimeRuntimeState> | undefined)
  };
}
