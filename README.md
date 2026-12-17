# TIDALFORM Living Shoreline — WebXR Quest 3

Static WebXR hand-navigation integration for the supplied `Living_Shoreline_Tidal_Habitat_Rev13.html` scene.

## Scale and coordinate treatment

This build follows the clarified requirement: **real-world 1:1 navigation**, not a 1:70 miniature. The 1:70 figure in the initial brief is superseded by the clarification that a 1.70 m person should be represented at full size.

The source model defines `REAL = 0.759` because its horizontal coordinates are Web-Mercator metres and are corrected by `cos(40.7°)`. The existing `setXRMode(true)` applies that geographic correction to the model world. This is not a 1:70 scale factor. XR head pose is left to Three.js/WebXR and is never manually multiplied or clamped; the user's physical head height and rotation remain native.

## Files

- `index.html` — original Rev13 scene plus WebXR controls and the XR frame hook.
- `js/webxr.js` — WebXR session, Quest native joint sampling, desktop MediaPipe webcam path, world locomotion.
- `js/gestures.js` — shared normalized pinch and hysteresis engine.
- `tests/gesture-tests.html` — browser tests for the shared gesture engine.

The original Rev13 scene data and simulation code remain embedded in `index.html`.

## GitHub Pages

1. Create a GitHub repository.
2. Upload the **contents** of this folder (not the ZIP file) to the repository root.
3. In Settings → Pages, publish from the `main` branch and `/ (root)`.
4. Open the published HTTPS URL.

No backend, build command, or local server is required for GitHub Pages. The MediaPipe model and WASM are loaded from pinned CDN URLs.

## Quest 3

1. Open the HTTPS GitHub Pages URL in Meta Quest Browser.
2. Allow WebXR and hand tracking if prompted; enable hand tracking in Quest settings.
3. Press **ENTER VR**.
4. On the first XR frame, the full Manhattan scene is aligned to the direction you are facing and the East River living-shoreline focus is placed a few metres in front of you.
5. Use either controller thumbstick to walk and turn (left stick Y/X). Hand tracking remains available: pinch thumb + index to walk forward; thumb + pinky to rotate right; thumb + ring to rotate left. Release all pinches to stop.
6. Walk around the mapped Lower Manhattan context and inspect the continuous East River habitat at full 1:1 scale.
7. End the VR session from the Quest browser/system UI to return to desktop view.

The application requests `immersive-vr` with optional `hand-tracking` and `local-floor`, and falls back to `local` reference space if `local-floor` is unavailable.

## Desktop

Press **START CAMERA** and grant webcam permission. MediaPipe Hand Landmarker runs in VIDEO mode and tracks up to two hands. The webcam preview shows landmark points. Press **STOP CAMERA** to release the webcam.

## Gesture logic

Distances are normalized by palm size. The gesture engine uses press threshold `0.34` and release threshold `0.46` (hysteresis), with deterministic priority WALK → RIGHT → LEFT. If no hand is tracked, the state becomes STOP. Movement uses frame delta time.

## Validation status / limitations

- The project files are static and intended for GitHub Pages.
- JavaScript syntax and gesture unit tests can be run in a modern browser.
- **This package has not been physically tested on a Meta Quest 3 headset.** WebXR hand-joint availability depends on browser/device permissions and support.
- The original Rev13 scene is large and computationally demanding; Quest performance depends on device/browser GPU memory and scene load.
- Desktop webcam and MediaPipe require a secure context (HTTPS or localhost).
