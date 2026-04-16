## PID review

A FFT tool for reviewing flight logs and PID settings. A windowed FFT is applied to the logged PID data, the step response is extracted by estimating the transfer function between the target and actual. Log is split in to sections based on parameter changes.

## Running locally

Follow the one-time setup in the [top-level Readme](../Readme.md#development-setup) (clone with submodules, then run `python3 -m http.server --bind 127.0.0.1` from the repo root). Then open [http://127.0.0.1:8000/PIDReview/](http://127.0.0.1:8000/PIDReview/) and drag a `.bin` dataflash log onto the page. The log needs either `PIDR`/`PIDP`/`PIDY` (or `PIQ*`) or a `RATE` message; `ATT` and `POS` populate the flight-data overview plot.
