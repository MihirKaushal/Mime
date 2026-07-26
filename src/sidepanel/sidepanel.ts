import type {
  RuntimeMessage,
  RuntimeResponse
} from "../shared/messages";
import type {
  GestureId,
  MimeRuntimeState
} from "../shared/types";

const runtimeStatus = requiredElement<HTMLElement>("runtime-status");
const statusHeading = requiredElement<HTMLElement>("status-heading");
const statusCopy = requiredElement<HTMLElement>("status-copy");
const toggleButton = requiredElement<HTMLButtonElement>("toggle-mime");
const diagnosticCard =
  requiredElement<HTMLElement>("diagnostic-card");
const diagnosticError = requiredElement<HTMLElement>("diagnostic-error");

let currentState: MimeRuntimeState | null = null;

toggleButton.addEventListener("click", () => {
  void setMimeEnabled(!(currentState?.enabled ?? false));
});
requiredElement<HTMLButtonElement>("open-settings").addEventListener(
  "click",
  () => void chrome.runtime.openOptionsPage()
);
requiredElement<HTMLElement>("gesture-grid")
  .querySelectorAll<HTMLButtonElement>("[data-gesture]")
  .forEach((button) => {
    button.addEventListener("click", () => {
      const gesture = button.dataset.gesture as GestureId;
      void simulateGesture(gesture);
    });
  });

chrome.runtime.onMessage.addListener((message: RuntimeMessage) => {
  if (
    message.target === "extension" &&
    message.type === "STATE_CHANGED"
  ) {
    renderState(message.state);
  }
});

void loadState();

async function loadState(): Promise<void> {
  const response = (await chrome.runtime.sendMessage({
    target: "service-worker",
    type: "GET_STATE"
  } satisfies RuntimeMessage)) as RuntimeResponse;

  if (response.state) {
    renderState(response.state);
  }
}

async function setMimeEnabled(enabled: boolean): Promise<void> {
  toggleButton.disabled = true;
  const response = (await chrome.runtime.sendMessage({
    target: "service-worker",
    type: enabled ? "ENABLE_MIME" : "DISABLE_MIME"
  } satisfies RuntimeMessage)) as RuntimeResponse;

  if (response.state) {
    renderState(response.state);
  }
  toggleButton.disabled = false;
}

async function simulateGesture(gesture: GestureId): Promise<void> {
  const response = (await chrome.runtime.sendMessage({
    target: "service-worker",
    type: "SIMULATE_GESTURE",
    gesture
  } satisfies RuntimeMessage)) as RuntimeResponse;

  if (!response.ok && response.error) {
    diagnosticCard.hidden = false;
    diagnosticError.textContent = response.error;
  }
}

function renderState(state: MimeRuntimeState): void {
  currentState = state;
  const ready = state.enabled && state.cameraActive && state.modelReady;

  runtimeStatus.textContent = state.error
    ? "Mime needs attention"
    : ready
      ? "Recognition active"
      : state.enabled
        ? "Starting camera"
        : "Mime is off";
  runtimeStatus.dataset.tone = state.error
    ? "danger"
    : ready
      ? "success"
      : state.enabled
        ? "warning"
        : "";
  statusHeading.textContent = ready
    ? "Watching for gestures."
    : state.enabled
      ? "Loading local models…"
      : "Ready when you are.";
  statusCopy.textContent = ready
    ? "Hold a gesture steadily, then release before using it again."
    : state.enabled
      ? "MediaPipe is preparing the hand and pose landmarkers."
      : "Start Mime to turn on local camera processing.";
  toggleButton.textContent = state.enabled ? "Stop Mime" : "Start Mime";
  toggleButton.className = state.enabled
    ? "danger-button"
    : "primary-button";

  diagnosticCard.hidden = !state.error;
  diagnosticError.textContent = state.error ?? "";
}

function requiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing side-panel element: ${id}`);
  return element as T;
}
