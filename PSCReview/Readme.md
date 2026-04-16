## PSC Review

Time-domain review of the ArduPilot position controller's kinematic cascade (`AC_PosControl`). Each axis shows desired / target / actual traces for position, velocity, and acceleration from the logged `PSCN` / `PSCE` / `PSCD` messages — a 3×3 grid of rows {pos, vel, accel} × cols {N, E, D}. Columns for axes absent from the log (e.g. Down on a rover) show empty cells.

Unlike PIDReview, there is no per-PID P/I/D/FF view here: the `PSC_POSZ_`, `PSC_POSXY_`, and `PSC_VELZ_` controllers have no dedicated PID log; only their target/actual kinematic signals are logged. For the position controllers that *do* log full PID data (`PSC_D_ACC_` / `PSC_NE_VEL_`), use PIDReview instead.

## Running locally

Follow the one-time setup in the [top-level Readme](../Readme.md#development-setup) (clone with submodules, then run `python3 -m http.server --bind 127.0.0.1` from the repo root). Then open [http://127.0.0.1:8000/PSCReview/](http://127.0.0.1:8000/PSCReview/) and drag a `.bin` dataflash log onto the page. The log needs at least one of `PSCN` / `PSCE` / `PSCD`; `ATT`, `RATE`, and `POS` populate the flight-data overview plot.
