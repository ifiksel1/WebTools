## Rover Review

Log review for ArduPilot Rover. Same time-domain / frequency-domain / step-response machinery as [PIDReview](../PIDReview/Readme.md), but wired to rover-specific controllers instead of copter's attitude stack, plus a 2×3 kinematic panel for `PSCN` / `PSCE` at the bottom.

### Controllers covered

| Radio | Log msg | Param prefix          | Purpose                                | Vehicle type     |
|-------|---------|-----------------------|----------------------------------------|------------------|
| PIDS  | `PIDS`  | `ATC_STR_RAT_`        | Steering rate                          | All rover        |
| PIDW  | `PIDW`  | `WRC_RATE_`, `WRC_2_RATE_` | Wheel rate                        | Skid-steer / wheel-encoder rover |
| PIDA  | `PIDA`  | `ATC_SPEED_`          | Throttle-speed                         | All rover        |
| PIDR  | `PIDR`  | `ATC_SAIL_`           | Sail heel                              | Sailboat         |
| PIDP  | `PIDP`  | `ATC_BAL_`            | Pitch→throttle (balance bot)           | Balance bot      |

Each controller gets the full treatment: FFT, step-response estimate, spectrogram, and parameter-change batch splitting. Units on the Time-domain y-axis update per-selected controller (deg/s for rate loops, m/s for speed, rad/s for wheel rate).

### Kinematic panel

`AR_PosControl` reuses `AC_PosControl::Write_PSCN/PSCE` but is 2D only (no `PSCD`), so the bottom grid is N and E axes only, rows {position, velocity, acceleration}, cols {N, E}. Same desired / target / actual line styles as [PSCReview](../PSCReview/Readme.md).

### Not this tool

- Copter / plane / quadplane PID review — use [PIDReview](../PIDReview/).
- Copter's full N/E/D kinematic cascade (including the vertical axis) — use [PSCReview](../PSCReview/).

## Running locally

Follow the one-time setup in the [top-level Readme](../Readme.md#development-setup) (clone with submodules, then run `python3 -m http.server --bind 127.0.0.1` from the repo root). Then open [http://127.0.0.1:8000/RoverReview/](http://127.0.0.1:8000/RoverReview/) and drag a rover `.bin` dataflash log onto the page. The log needs at least one of `PIDS`/`PIDA`/`PIDW`/`PIDR`/`PIDP`; `PSCN`/`PSCE` populate the kinematic panel; `ATT`/`GPS`/`POS` populate the flight-data overview.
