# Gesture tuning and future training

## Start with calibration, not model training

Mime's initial gestures are defined by landmarks and geometry. Before adding a
learned classifier:

1. Confirm each browser action using the side-panel test buttons.
2. Add a temporary diagnostic overlay that draws the 21 hand landmarks.
3. Log normalized geometric features rather than raw camera frames.
4. Test each gesture across users, lighting, camera positions, and hand sizes.
5. Measure false positives and missed activations.

Only move to model training when deterministic rules cannot achieve acceptable
results.

## Current gesture definitions

### Wrist clock

- Two hands visible
- Pointing hand has index extended and middle/ring/pinky curled
- Pointing index tip is close to the other hand's wrist
- Distance is divided by the target hand's palm length

Likely tuning variables:

- Wrist proximity threshold
- Whether the target palm must face the camera
- Minimum separation between the two wrists

### Weather point

- Index extended
- Middle, ring, and pinky curled
- Index direction is substantially more vertical than horizontal
- Index points toward the top of the image

Likely tuning variables:

- Vertical-to-horizontal ratio
- Finger joint-angle threshold
- Conflict handling with wrist pointing

### Finger frame

- Two hands visible
- Index and thumb extended on both hands
- Remaining fingers curled
- Upper and lower fingertip pairs are sufficiently separated

Likely tuning variables:

- Thumb-index corner angle
- Relative hand orientation
- Rectangle aspect ratio
- Minimum on-screen frame size

### Notes pinch

- Thumb tip and index tip distance is below a palm-normalized threshold

The first version opens notes after a held pinch. The drawing version should
introduce separate states:

```text
idle → pinch-start → drawing → pinch-release → idle
```

Use an exponential moving average or One Euro filter on the index fingertip
before drawing canvas strokes.

### C-shape calendar

- Thumb and index tips are separated, not pinched
- Index and middle fingers are partially curved
- Ring finger is curved

This is the weakest initial heuristic. Collect samples early and consider:

- Palm orientation normalization
- All fingertip polar coordinates around the palm center
- A small classifier trained on normalized static-landmark features

### Ear mute

- Pose landmarks provide left and right ear anchors
- Open-palm center is close to either ear

The hand should be beside the ear rather than literally behind it; head
occlusion can cause the hand detector to lose landmarks.

### Thinking pose

- Pose mouth landmarks estimate a chin anchor
- Thumb and index form a pinch
- Pinch midpoint is close to the chin anchor

For higher accuracy, replace the estimated chin with Face Landmarker's face
contour after measuring the Pose Lite baseline.

## Temporal state

Every gesture should have:

- A minimum dwell duration
- A minimum confidence
- Release-to-rearm behavior
- A per-gesture cooldown
- A priority relative to conflicting gestures

Current priority:

```text
thinking → ear mute → wrist → frame → point up → pinch → C-shape
```

Face-relative gestures are evaluated first so a chin pinch does not also open
notes.

## Suggested dataset if training becomes necessary

Store normalized landmarks, not videos:

```json
{
  "label": "C_SHAPE",
  "userSession": "anonymous-session-id",
  "timestamp": 0,
  "hands": [
    {
      "handedness": "Right",
      "landmarks": [{ "x": 0, "y": 0, "z": 0 }]
    }
  ],
  "poseAnchors": {
    "leftEar": { "x": 0, "y": 0, "z": 0 },
    "rightEar": { "x": 0, "y": 0, "z": 0 }
  }
}
```

Normalize each hand by:

1. Translating the wrist to the origin.
2. Scaling by palm length.
3. Optionally rotating the wrist-to-middle-MCP vector to a common axis.
4. Mirroring left hands into a shared handedness representation.

Collect both positive samples and confusing negatives. Split by participant,
not random frames, so test data measures generalization to unseen people.

For static poses, start with logistic regression, a small multilayer perceptron,
or gradient-boosted trees. For motion gestures, use short landmark sequences and
only consider a temporal model after a rule-based state machine baseline.
