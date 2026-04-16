# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

ArduPilot Web Tools — a collection of **client-side, browser-only** tools for ArduPilot log and parameter review. Every tool runs entirely in the browser; no data is ever uploaded to a server. Hosted at https://firmware.ardupilot.org/Tools/WebTools. There is no build system, bundler, package manager, or test framework — HTML files load JS via `<script>` tags directly from disk.

## Development commands

Host the repo locally (required — cannot be opened as `file://` because of module/CORS restrictions):

```
python3 -m http.server --bind 127.0.0.1
```

Then open http://127.0.0.1:8000/. Edits take effect on reload; no rebuild needed. VSCode `launch.json` also provides Chrome/Edge debug configs (Python-hosted or LiveServer).

**Submodules are required.** `modules/` holds third-party libraries as git submodules (plotly.js, fft.js, luxon, matrix, tabulator, tippyjs, floating-ui, JsDataflashParser, pyAircraftIden, ardupilot). If a tool fails to load, the first thing to check is:

```
git submodule update --init --recursive
```

## Architecture

### One tool per directory
Each top-level folder (e.g. `FilterReview/`, `MAGFit/`, `PIDReview/`, `HardwareReport/`, `FilterTool/`, `LogFinder/`, `KinematicTool/`, `SysID/`, `TelemetryDashboard/`, `DFULoader/`, `AILogAnalyzer/`, etc.) is a self-contained tool with its own `index.html` plus tool-specific `.js` files. `index.html` at repo root is the main landing page; `Dev/index.html` lists work-in-progress / developer tools. Adding a new tool means: create a directory with `index.html`, then link it from `index.html` or `Dev/index.html`.

### Shared code lives in `Libraries/`
Tool HTML files pull in shared helpers via relative `<script src="../Libraries/…">` tags. The important ones:
- `LogHelpers.js` — firmware version / board detection from log `VER`/`MSG` messages.
- `OpenIn.js` — renders the "Open In" button that hands a loaded log off to another tool. Each tool registers an `enable_*` predicate based on which message types it needs (e.g. FilterReview needs `GYR`/`ISBD`, MAGFit needs `MAG`, HardwareReport needs `PARM`, PIDReview needs `RATE`/`PIDR`/…).
- `DecodeDevID.js`, `ParameterMetadata.js`, `Param_Helpers.js`, `Array_Math.js`, `Plotly_helpers.js`, `LoadingOverlay.js`, `FileSaver.js`, `fft.js`.

When touching these, remember every tool transitively depends on them — grep across tool directories before changing signatures.

### Third-party modules under `modules/`
Submodules live here so the site works offline. Some libraries (luxon, matrix, tippyjs, floating-ui) need a build step their repo doesn't ship, so a prebuilt copy is committed to `modules/build/<name>/`. HTML script tags should point at either the submodule's `dist/` or `modules/build/<name>/`, depending on the library. `pyAircraftIden` is shipped as a `.whl` in `modules/build/` and loaded via Pyodide by the SysID / AnalyticTune tools.

Log parsing is delegated to the `JsDataflashParser` submodule — tools call its API to get a parsed log object with `messageTypes`, `get("MSGNAME")`, etc.

### Tool-internal patterns
- **FilterReview** has a `tracking/` subdirectory implementing a polymorphic "tracker" hierarchy (`BaseClass.js` → `Static.js`/`Throttle.js`/`RPM.js`/`ESC.js`/`FFT.js`/`Logged.js`) — each represents a notch-filter tracking source.
- **TelemetryDashboard** is the most complex tool: its own `MAVLink/` parser, a `Widgets/` system where each widget extends `Base_Class.js`, plus `SandBoxWidgets/` and a `WidgetEdit.js` editor. Attempts to auto-connect to a MAVLink WebSocket at `ws://127.0.0.1:56781` (MissionPlanner or a PyMAVLink forwarder). Read-only — does not send MAVLink commands.
- **HardwareReport/board_types.txt** and each tool's `params.json` are data files loaded at runtime — not generated, edited by hand.

### Cross-tool log handoff
The "Open In" pattern in `Libraries/OpenIn.js` is how tools share state: the current log is stashed in the browser (sessionStorage), a new tab opens the target tool, and the target reads it back. Preserve this contract when editing — if you break the storage key or the `enable_*` predicates, every tool's handoff button breaks.

## Conventions

- Plain JS (no modules, no TypeScript, no transpilation). Files are loaded as script tags in dependency order from each tool's `index.html`.
- No linter or test suite is configured. Verify changes by loading the affected tool in a browser and exercising it with a real log file.
- The repo is served as static files in production, so any relative path that works locally via `python3 -m http.server` works in production — keep paths relative.
