# Manual Chrome test checklist

Use the unpacked `dist` directory, not the Vite development URL.

## Installation

- [ ] `npm run build` completes without an error.
- [ ] Chrome loads `dist` without a manifest warning.
- [ ] The onboarding tab opens on first install.
- [ ] All extension icons render.

## Onboarding and permissions

- [ ] Camera permission prompt appears after clicking **Allow camera**.
- [ ] The webcam indicator turns off immediately after permission is granted.
- [ ] Optional website permission can be granted.
- [ ] City search returns the expected location.
- [ ] Clock and calendar preferences persist after reopening settings.

If camera access fails on macOS, check:

`System Settings → Privacy & Security → Camera → Google Chrome`

## Runtime lifecycle

- [ ] Clicking Mime on a normal webpage displays an **ON** badge.
- [ ] Chrome shows its camera-use indicator while Mime is on.
- [ ] The side panel reports **Recognition active** after both models load.
- [ ] Clicking Mime again removes the badge and camera-use indicator.
- [ ] Closing and reopening Chrome does not silently restart the camera.

## Manual browser actions

Open the Mime side panel and test every action:

- [ ] Time card opens and clock format is correct.
- [ ] Timer starts, pauses, resets, and completes.
- [ ] Stopwatch starts, pauses, and resets.
- [ ] Weather card shows the selected city.
- [ ] Screenshot preview matches the visible viewport.
- [ ] Screenshot download link saves a PNG after the user clicks it.
- [ ] Notes create, edit, autosave, and delete.
- [ ] Mime calendar entries persist.
- [ ] Google or Outlook Calendar opens when configured.
- [ ] Ear action toggles current-tab mute.
- [ ] Thinking action opens one Gemini tab.

## Gesture smoke test

Use even front lighting and keep the upper body visible:

- [ ] Point upward triggers weather once, then requires release.
- [ ] Point at the opposite wrist triggers time.
- [ ] Two L-shaped hands trigger one screenshot.
- [ ] A held pinch opens notes but does not open Gemini away from the chin.
- [ ] C-shape opens the configured calendar target.
- [ ] Open palm beside an ear toggles mute once.
- [ ] Pinch beside the chin opens one Gemini tab.

Record failures as one of:

- Landmark not detected
- Wrong gesture selected
- Correct gesture but action failed
- Gesture repeated without release
- Gesture activated accidentally

That classification determines whether to adjust MediaPipe confidence, geometric
thresholds, temporal state, or Chrome permissions.
