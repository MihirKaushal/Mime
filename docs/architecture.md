# Mime architecture

## Runtime contexts

### Service worker

`src/background/service-worker.ts` is the privileged coordinator. It:

- Creates and closes the offscreen document
- Maintains the explicit enabled/disabled state
- Registers the optional all-sites content script
- Routes recognized gestures
- Fetches weather data
- Captures the visible tab
- Mutes and unmutes tabs
- Opens Gemini and external calendars

The service worker is ephemeral. Runtime state is mirrored into
`chrome.storage.local` so it can be restored after worker suspension.

### Offscreen document

`src/offscreen/offscreen.ts` owns the webcam `MediaStream`. It has no visible
interface and uses only `chrome.runtime` messaging.

The offscreen document:

1. Requests the previously approved camera stream.
2. Starts a module worker.
3. Produces transferable `ImageBitmap` frames.
4. Keeps only one frame in flight to prevent an inference backlog.
5. Forwards gesture events and processing status.
6. Stops every media track when Mime is disabled.

### Vision worker

`src/offscreen/vision-worker.ts` loads the packaged MediaPipe runtime and two
models:

- Hand Landmarker with up to two hands
- Pose Landmarker Lite with one pose

Hand landmarks run on every accepted frame. Pose landmarks run every fifth
frame and are cached because ear and chin anchors change more slowly than hand
motion.

The current gesture engine uses deterministic geometry:

- Finger joint angles
- Distances normalized by palm size
- Two-hand proximity
- Hand-to-ear and hand-to-chin proximity
- Temporal dwell, cooldown, and release-to-rearm state

### Content script

`src/content/content.ts` creates one fixed host element and an open Shadow DOM.
All Mime page UI lives inside that root, avoiding CSS collisions with the host
website.

The content script owns presentation only. Privileged actions remain in the
service worker.

### Extension pages

- Onboarding: visible camera permission and optional host-access request
- Options: persistent preferences
- Side panel: runtime status and manual action tests

## Message flow

```text
Vision worker
  └─ GESTURE
      Offscreen document
        └─ GESTURE_DETECTED
            Service worker
              ├─ content message → Mime overlay
              ├─ tabs.captureVisibleTab()
              ├─ tabs.update({ muted })
              └─ tabs.create()
```

Messages carry a `target` field so each extension context can ignore messages
intended for a different context.

## Permissions

Required:

- `activeTab`: click-only fallback and screenshot access
- `offscreen`: hidden webcam context
- `scripting`: dynamic content-script registration and injection
- `sidePanel`: Mime control center
- `storage`: settings, notes, calendar entries, and runtime state

Optional:

- HTTP and HTTPS origins for automatic overlay injection across websites

Host-specific:

- Open-Meteo forecast API
- Open-Meteo geocoding API

No remote JavaScript or WASM is executed. MediaPipe executable assets are
packaged into the extension.
