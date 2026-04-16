// A js tool for plotting ArduPilot position controller kinematic cascade
// Reads PSCN / PSCE / PSCD log messages (desired / target / actual position, velocity, acceleration).

var DataflashParser
const import_done = import('../modules/JsDataflashParser/parser.js').then((mod) => { DataflashParser = mod.default });

const US2S = 1 / 1000000
function TimeUS_to_seconds(TimeUS) {
    return array_scale(TimeUS, US2S)
}

// Row / column metadata for the 3x3 grid
// Rows: position, velocity, acceleration
// Cols: North, East, Down
const row_meta = [
    { quantity: "Position",     unit: "m",    d: "DP", t: "TP", a: "P" },
    { quantity: "Velocity",     unit: "m/s",  d: "DV", t: "TV", a: "V" },
    { quantity: "Acceleration", unit: "m/s²", d: "DA", t: "TA", a: "A" },
]
const col_meta = [
    { axis: "N", msg: "PSCN" },
    { axis: "E", msg: "PSCE" },
    { axis: "D", msg: "PSCD" },
]

// Column-major index for subplots: subplot = r*3 + c + 1 (1-based, row-major)

// In-memory log data, keyed by column axis ("N"/"E"/"D")
// Each has { time: [...], rows: [ {desired, target, actual}, {...}, {...} ] } matching row_meta order
var psc_data = {}

// Plot state
var flight_data = {}
var psc_grid = {}
var start_time = null
var end_time = null

// Reset tool state for a new log
function reset() {
    document.title = "ArduPilot PSC Review"
    psc_data = {}
    start_time = null
    end_time = null
    document.getElementById("axes_present").textContent = "—"

    for (let i = 0; i < flight_data.data.length; i++) {
        flight_data.data[i].x = []
        flight_data.data[i].y = []
    }
    for (let i = 0; i < psc_grid.data.length; i++) {
        psc_grid.data[i].x = []
        psc_grid.data[i].y = []
    }
}

// Flight data overview plot — same layout as PIDReview for consistency
function setup_flight_data_plot() {
    const flight_data_plot = ["Roll", "Pitch", "Yaw", "Throttle", "Altitude"]
    const flight_data_unit = ["deg",  "deg",   "deg", "",         "m"]
    flight_data.data = []
    for (let i = 0; i < flight_data_plot.length; i++) {
        let axi = "y" + (i == 0 ? "" : (i+1))
        flight_data.data.push({
            mode: "lines",
            name: flight_data_plot[i],
            meta: flight_data_plot[i],
            yaxis: axi,
            hovertemplate: "<extra></extra>%{meta}<br>%{x:.2f} s<br>%{y:.2f} " + flight_data_unit[i]
        })
    }

    flight_data.layout = {
        xaxis: { title: { text: "Time (s)" },
                 domain: [0.13, 0.93],
                 type: "linear",
                 zeroline: false,
                 showline: true,
                 mirror: true,
                 rangeslider: {} },
        showlegend: false,
        margin: { b: 50, l: 50, r: 50, t: 20 },
    }

    const flight_data_axis_pos = [0, 0.06, 0.12, 0.94, 1]
    for (let i = 0; i < flight_data_plot.length; i++) {
        const axi = "yaxis" + (i == 0 ? "" : (i+1))
        const side = i < 3 ? "left" : "right"
        flight_data.layout[axi] = {
            title: { text: flight_data_plot[i] },
            zeroline: false,
            showline: true,
            mirror: true,
            side: side,
            position: flight_data_axis_pos[i],
            color: plot_default_color(i)
        }
        if (i > 0) {
            flight_data.layout[axi].overlaying = "y"
        }
    }

    const plot = document.getElementById("FlightData")
    Plotly.purge(plot)
    Plotly.newPlot(plot, flight_data.data, flight_data.layout, {displaylogo: false})

    // Sync time range inputs when user zooms the flight data
    plot.on("plotly_relayout", function(data) {
        function range_update(range) {
            document.getElementById("TimeStart").value = Math.floor(range[0])
            document.getElementById("TimeEnd").value   = Math.ceil(range[1])
            redraw()
        }
        if (data["xaxis.range"] !== undefined) {
            range_update(data["xaxis.range"])
            return
        }
        const range_keys = ["xaxis.range[0]", "xaxis.range[1]"]
        if ((data[range_keys[0]] !== undefined) && (data[range_keys[1]] !== undefined)) {
            range_update([data[range_keys[0]], data[range_keys[1]]])
        }
    })
}

// 3x3 PSC grid — rows (pos/vel/accel) x columns (N/E/D)
function setup_psc_grid() {

    // Explicit domains (leave room for axis titles + column headers)
    const col_domain = [[0.03, 0.33], [0.37, 0.65], [0.69, 0.99]]
    const row_domain = [[0.70, 0.98], [0.37, 0.65], [0.04, 0.32]]  // top row = position, bottom = accel

    const line_styles = [
        { suffix: "d", label: "Desired", dash: "dash",  width: 1 },
        { suffix: "t", label: "Target",  dash: "dot",   width: 1 },
        { suffix: "a", label: "Actual",  dash: "solid", width: 2 },
    ]

    psc_grid.data = []
    psc_grid.layout = {
        margin: { b: 40, l: 10, r: 10, t: 30 },
        showlegend: true,
        legend: { orientation: "h", x: 0.5, xanchor: "center", y: 1.05, yanchor: "bottom" },
        annotations: []
    }

    for (let r = 0; r < row_meta.length; r++) {
        for (let c = 0; c < col_meta.length; c++) {
            const subplot = r * 3 + c + 1
            const xref = "x" + subplot
            const yref = "y" + subplot

            for (const ls of line_styles) {
                psc_grid.data.push({
                    mode: "lines",
                    name: ls.label,
                    meta: `${row_meta[r].quantity} ${col_meta[c].axis} ${ls.label}`,
                    x: [],
                    y: [],
                    xaxis: xref,
                    yaxis: yref,
                    line: { dash: ls.dash, width: ls.width },
                    legendgroup: ls.label,
                    showlegend: (subplot === 1),
                    hovertemplate: `<extra></extra>%{meta}<br>%{x:.2f} s<br>%{y:.3f} ${row_meta[r].unit}`
                })
            }

            const xkey = "xaxis" + (subplot === 1 ? "" : subplot)
            const ykey = "yaxis" + (subplot === 1 ? "" : subplot)

            psc_grid.layout[xkey] = {
                domain: col_domain[c],
                anchor: "y" + subplot,
                zeroline: false,
                showline: true,
                mirror: true,
                title: r === 2 ? { text: "Time (s)" } : undefined,
                matches: subplot === 1 ? undefined : "x",
            }
            psc_grid.layout[ykey] = {
                domain: row_domain[r],
                anchor: "x" + subplot,
                zeroline: false,
                showline: true,
                mirror: true,
                title: c === 0 ? { text: `${row_meta[r].quantity} (${row_meta[r].unit})` } : undefined,
            }
        }
    }

    // Column headers above each column (N / E / D)
    for (let c = 0; c < col_meta.length; c++) {
        const subplot = c + 1   // top-row subplot index for this column
        psc_grid.layout.annotations.push({
            text: `<b>${col_meta[c].axis}</b>`,
            xref: `x${subplot} domain`,
            yref: `y${subplot} domain`,
            x: 0.5,
            y: 1.08,
            xanchor: "center",
            yanchor: "bottom",
            showarrow: false,
            font: { size: 14 },
        })
    }

    const plot = document.getElementById("PSCGrid")
    Plotly.purge(plot)
    Plotly.newPlot(plot, psc_grid.data, psc_grid.layout, {displaylogo: false})
}

// Populate FlightData from ATT / RATE / POS if available
function populate_flight_data(log) {
    if ("ATT" in log.messageTypes) {
        const ATT_time = TimeUS_to_seconds(log.get("ATT", "TimeUS"))
        flight_data.data[0].x = ATT_time
        flight_data.data[0].y = log.get("ATT", "Roll")
        flight_data.data[1].x = ATT_time
        flight_data.data[1].y = log.get("ATT", "Pitch")
        flight_data.data[2].x = ATT_time
        flight_data.data[2].y = log.get("ATT", "Yaw")
    }
    if ("RATE" in log.messageTypes) {
        flight_data.data[3].x = TimeUS_to_seconds(log.get("RATE", "TimeUS"))
        flight_data.data[3].y = log.get("RATE", "AOut")
    }
    if ("POS" in log.messageTypes) {
        flight_data.data[4].x = TimeUS_to_seconds(log.get("POS", "TimeUS"))
        flight_data.data[4].y = log.get("POS", "RelHomeAlt")
    }
    Plotly.redraw("FlightData")
}

// Pull PSCN/PSCE/PSCD from the log into psc_data. Missing messages are skipped.
function load_psc_messages(log) {

    const axes_present = []

    for (const col of col_meta) {
        if (!(col.msg in log.messageTypes)) {
            continue
        }
        const m = log.get(col.msg)
        const t = TimeUS_to_seconds(m.TimeUS)

        const rows = []
        for (const row of row_meta) {
            rows.push({
                desired: Array.from(m[row.d + col.axis]),
                target:  Array.from(m[row.t + col.axis]),
                actual:  Array.from(m[row.a + col.axis]),
            })
        }

        psc_data[col.axis] = { time: t, rows: rows }
        axes_present.push(col.axis)

        // Track overall time range
        if (t.length > 0) {
            const t0 = t[0]
            const t1 = t[t.length - 1]
            if (start_time == null || t0 < start_time) start_time = t0
            if (end_time   == null || t1 > end_time)   end_time   = t1
        }
    }

    document.getElementById("axes_present").textContent = axes_present.length > 0 ? axes_present.join(" ") : "none"
}

// Push data into the PSC grid traces. Line styles: desired/target/actual.
function populate_psc_grid() {
    for (let r = 0; r < row_meta.length; r++) {
        for (let c = 0; c < col_meta.length; c++) {
            const subplot = r * 3 + c + 1
            const base_trace = (subplot - 1) * 3   // 3 line styles per subplot

            const axis_data = psc_data[col_meta[c].axis]
            if (axis_data == null) {
                // No data for this column — leave traces empty
                psc_grid.data[base_trace + 0].x = []
                psc_grid.data[base_trace + 0].y = []
                psc_grid.data[base_trace + 1].x = []
                psc_grid.data[base_trace + 1].y = []
                psc_grid.data[base_trace + 2].x = []
                psc_grid.data[base_trace + 2].y = []
                continue
            }

            const row_vals = axis_data.rows[r]
            psc_grid.data[base_trace + 0].x = axis_data.time
            psc_grid.data[base_trace + 0].y = row_vals.desired
            psc_grid.data[base_trace + 1].x = axis_data.time
            psc_grid.data[base_trace + 1].y = row_vals.target
            psc_grid.data[base_trace + 2].x = axis_data.time
            psc_grid.data[base_trace + 2].y = row_vals.actual
        }
    }
    Plotly.redraw("PSCGrid")
}

// Called when TimeStart/TimeEnd inputs change, or flight data is zoomed
function time_range_changed() {
    redraw()
}

function redraw() {
    const t_start = parseFloat(document.getElementById("TimeStart").value)
    const t_end   = parseFloat(document.getElementById("TimeEnd").value)
    if (isNaN(t_start) || isNaN(t_end) || t_end <= t_start) return

    // matches: 'x' links all x-axes to x1, so setting xaxis.range is enough
    Plotly.relayout("PSCGrid", {
        "xaxis.autorange": false,
        "xaxis.range": [t_start, t_end],
    })
}

// Main entry point for a loaded log file
var open_in_update = null
async function load(log_file) {
    await import_done

    reset()
    const log = new DataflashParser()
    log.processData(log_file, [])

    if (open_in_update != null) {
        open_in_update(log)
    }

    populate_flight_data(log)
    load_psc_messages(log)
    populate_psc_grid()

    const have_any = Object.keys(psc_data).length > 0
    if (!have_any) {
        alert("No PSCN / PSCE / PSCD log messages found")
        return
    }

    // Time-range inputs
    const t0 = Math.floor(start_time)
    const t1 = Math.ceil(end_time)
    const start_input = document.getElementById("TimeStart")
    start_input.min = t0
    start_input.max = t1
    start_input.value = t0
    const end_input = document.getElementById("TimeEnd")
    end_input.min = t0
    end_input.max = t1
    end_input.value = t1

    redraw()
}

// File input onchange
function readFile(e) {
    const file = e.files[0]
    if (file == null) return
    const reader = new FileReader()
    reader.onload = function(ev) {
        loading_call(() => load(ev.target.result))
    }
    reader.readAsArrayBuffer(file)
}

// Page bootstrap
function setup() {
    setup_flight_data_plot()
    setup_psc_grid()

    open_in_update = setup_open_in("OpenIn", "fileItem", load, () => import_done)

    // Tooltips
    tippy("[data-tippy-content]")
}
window.addEventListener("load", setup)
