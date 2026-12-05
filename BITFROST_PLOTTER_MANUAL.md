# BITFROST — Live Data Plotter User Manual

**Tool:** BITFROST (RP2040 USB Protocol Utility — UART / SPI / I2C)  
**Executable:** `rust_gui\target\release\bitfrost.exe` (keep `WebView2Loader.dll` in the same folder)

---

## 1. Quick Start (60 Seconds)

1. **Close other serial apps** (such as any older test window or terminal) so `COM6` (RP2040) is free.
2. Launch **`bitfrost.exe`**.
3. In the top bar:
   - Select your RP2040 port (`★ COM6 (RP2040 USB Serial)`).
   - Click **Connect** (status chip turns green: `COM6 • v0.3`).
   - Pick your active protocol: **UART**, **SPI**, or **I2C**.
4. Configure pins/speed on the left panel and click **Apply ... Settings** *(optional: click **Pinout ▸** in the top-right to open the floating 40-pin Raspberry Pi Pico diagram and click pins to assign)*.
5. In the **LIVE DATA PLOTTER** panel at the bottom:
   - Choose a **Preset** (or fill **Init HEX**, **Poll Cmd**, **Read B**, **Parser**, **Math**, and **Units**).
   - Click **Start Plot**.

---

## 2. Plotter Toolbar & View Controls

| Control | Options / Action | What It Does |
| :--- | :--- | :--- |
| **Range Mode** | `Sampled (Window)` / `All (Totalize)` | **Sampled** plots only the most recent *N* samples (`Window`, default `100`, up to `2000`). **All (Totalize)** plots every sample captured since **Clear** (up to 50,000 buffered samples). |
| **Scale Mode** | `Per-Ch Auto` / `Shared Auto` | **Per-Ch Auto** stacks each channel in its own lane with independent Y-axis auto-scaling (recommended when mixing values like `913 hPa` and `26 °C`). **Shared Auto** overlays all active channels on a single Y-axis. |
| **View Mode** | `Waveform` / `Histogram` / `Wave + Hist` | **Waveform** shows time-series line plots with soft gradient area fill. **Histogram** shows value distribution + live mean (`μ`) and standard deviation (`σ`). **Wave + Hist** splits the canvas side-by-side (`~68%` Waveform / `~32%` Histogram). |
| **Bins** *(shown in Histogram / Wave + Hist)* | `5` .. `100` (default `25`) | Sets the number of histogram buckets computed across the visible sample range (`[min .. max]`). |
| **Cfg** | Toggle button | Hides or shows the 3 configuration rows above the plot so you can maximize graph height while streaming. |
| **Start Plot / Stop Plot** | Button | Sends `Init HEX` once (SPI/I2C) or enables UART RX if needed, then begins polling at `Interval (ms)`. |
| **Clear** | Button | Clears all stored samples and resets the sample counter without stopping the loop. |
| **Export CSV** | Button | Opens a native Windows Save dialog and exports all buffered samples (`timestamp, CH0 (<unit>), CH1 (<unit>), ...`) to `.csv`. |
| **Pop Out** | Button | Opens a separate native **BITFROST — Live Plotter** window synced live with the main window (ideal for a second monitor). |
| **Fullscreen** | Button (`Esc` to exit) | Expands the plotter over the full window workspace. |
| **Collapse / Expand** | Button | Minimizes the plotter to a single bar when you only need the protocol terminal. |
| **`CH0` .. `CH5` Pills** | Clickable badges above plot | Displays each channel's live value + unit. Click any pill to mute/hide or unhide that channel trace and histogram. |

> **Tip:** Move your mouse horizontally across the Waveform canvas to place a vertical crosshair cursor for visual alignment.

---

## 3. Configuration & Frame Parser Reference

Click **Cfg** if the configuration rows are hidden.

### Row 1 — Acquisition & Framing
- **Preset**: One-click templates (`Custom`, `DPS310 Pressure+Temp (SPI)`, `DPS310 Pressure+Temp (I2C)`, `ICM-20948 Accel (SPI)`, `ICM-20948 Accel (I2C)`, `UART ASCII CSV`).
- **Addr** *(I2C mode only)*: 7-bit target device address in hex (e.g. `0x77` or `0x69`). Clicking a discovered address chip in **Scan Bus** updates this automatically.
- **Init HEX** *(SPI & I2C only)*: Optional one-shot hex bytes written once when clicking **Start Plot** (e.g., wake up a sensor or enable continuous measurement).
- **Poll Cmd**:
  - **SPI / I2C**: Hex bytes sent before reading back `Read B` bytes (uses `Write → Read`). Leave blank to issue a pure `Read`.
  - **UART**: Optional command sent every `Interval (ms)`. Leave blank if your UART device streams lines automatically (passive RX listening).
- **Read B** *(SPI & I2C only)*: Number of bytes (`1..256`) to read on each poll.
- **Interval (ms)**: Polling period (`20..10000 ms`, default `100 ms`). Wait time between polls respects serial turnaround (`plotBusy` guard prevents overlapping transfers).
- **Parser**:
  - `Binary Frame`: Unpacks fixed-width raw binary bytes according to Row 2.
  - `ASCII Numbers`: Extracts up to 6 signed/decimal numbers from text (e.g., `"24.51, 913.02"` or `"T=25.4 P=1013.2"`). In UART mode, frames split on `\r` or `\n`.
- **Window**: Number of recent samples shown when Range Mode is `Sampled (Window)` (`20..2000`).

### Row 2 — Binary Frame Options *(when Parser = `Binary Frame`)*
- **Type**: Sample integer/float format per channel:
  - `uint8` / `int8` (1 byte)
  - `uint16` / `int16` (2 bytes)
  - `uint24` / `int24` (3 bytes, signed 24-bit two's complement — used by DPS310)
  - `uint32` / `int32` (4 bytes)
  - `float32` (4-byte IEEE-754 float)
- **Endian**: `Big-Endian` (MSB first, typical for SPI/I2C sensors) or `Little-Endian` (LSB first).
- **Offset B**: Byte offset to skip at the start of the returned frame before unpacking `CH0`.
- **Channels**: How many consecutive channels (`1..6`) to unpack starting at `Offset B`.
- **Scale**: Constant multiplier applied to every decoded channel before Math Expression evaluation (leave at `1` if you write scaling in **Math**).

---

## 4. Math Expressions & Units

### Math (`ch0..ch5, b[]`)
Enter **comma-separated expressions** — one expression per output channel (up to 6). Leaving **Math** blank plots the parsed `ch0..ch5` directly.

Available variables & functions:
- `ch0`, `ch1`, `ch2`, `ch3`, `ch4`, `ch5` — decoded channel values from the parser (after `Scale`)
- `b[0]`, `b[1]`, `b[2]`, ... — raw unsigned byte values (`0..255`) from the received frame
- Supported math helpers: `abs(x)`, `sqrt(x)`, `pow(a, b)`, `sin(x)`, `cos(x)`, `log(x)`, `min(a, b)`, `max(a, b)`, `round(x)`, `floor(x)`, `ceil(x)`, `PI`

**Examples:**
- 3-axis accelerometer (`int16` ±2g = `16384 LSB/g`):
  ```
  ch0/16384, ch1/16384, ch2/16384
  ```
- Combine 2 raw bytes `[high, low]` into scaled millivolts + derived power:
  ```
  (b[0]*256 + b[1]) * 1.25, ((b[0]*256 + b[1]) * 1.25) * ch1
  ```
- Compute vector magnitude on a 4th trace while keeping X/Y/Z:
  ```
  ch0, ch1, ch2, sqrt(ch0*ch0 + ch1*ch1 + ch2*ch2)
  ```

### Units
Comma-separated unit labels matching your channels/expressions:
```
hPa, °C
```
These labels appear on the live `CH` pills, in Histogram `μ` readouts, and inside **Export CSV** column headers (`CH0 (hPa)`, `CH1 (°C)`).

---

## 5. Sensor Recipes

### Recipe A: Adafruit DPS310 Pressure + Temperature (SPI)
1. **Left SPI Master Panel:** `SPI0`, `MISO=GP16`, `CS=GP17`, `SCK=GP18`, `MOSI=GP19`, **Mode 3 (`CPOL=1, CPHA=1`)**, `1 MHz`, `Active Low` → click **Apply SPI Settings**.
2. **One-time temperature source setup** *(in SPI Command panel above plotter)*:
   - Set Op = `Write`, MOSI = **`07 80`**, click **Execute** *(selects external calibrated MEMS temp sensor in `TMP_CFG`)*.
   - Optional check: Op = `W→R`, MOSI = **`87`**, Read B = **`2`** → should return `80 F7` (or `80 07`).
3. **Plotter Settings:**
   - **Preset:** `DPS310 Pressure+Temp (SPI)`
   - **Init HEX:** `08 07` *(continuous P + T)*
   - **Poll Cmd:** `80` | **Read B:** `6` | **Interval:** `100 ms`
   - **Parser:** `Binary Frame` | **Type:** `int24` | **Endian:** `Big-Endian` | **Channels:** `2`
   - **Math** *(using coefficients read from `90`, R18 on your chip)*:
     ```
     (c00 + (ch0/kP)*(c10 + (ch0/kP)*(c20 + (ch0/kP)*c30)) + (ch1/kT)*c01 + (ch1/kT)*(ch0/kP)*(c11 + (ch0/kP)*c21)) / 100, (c0*0.5) + c1*(ch1/kT)
     ```
   - **Units:** `hPa, °C`
4. Click **Start Plot**. Switch View Mode to **`Wave + Hist`** to see live noise distribution (`σ`) alongside the waveform!

### Recipe B: UART CSV Telemetry (Arduino / MCU Serial Stream)
Suppose an MCU prints `24.8, 61.2, 1012.5\r\n` at `115200` baud:
1. Connect in **UART** mode (`Apply UART Settings`).
2. **Plotter Settings:** **Preset** = `UART ASCII CSV`, **Poll Cmd** = *(blank)*, **Units** = `°C, %RH, hPa`.
3. Click **Start Plot** (BITFROST automatically enables UART RX and plots every incoming line).

### Recipe C: I2C Sensor Polling (e.g. DPS310 at `0x77` or ICM-20948 at `0x69`)
1. In **I2C** mode, click **Scan Bus (0x08–0x77)** and click the found address chip (fills `Addr` automatically).
2. Pick `DPS310 Pressure+Temp (I2C)` or `ICM-20948 Accel (I2C)` in **Preset**, enter **Units**, and click **Start Plot**.

---

## 6. Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| **`Failed to open COMx`** | Another app/browser GUI is still connected to the port | Close/Disconnect the other app, click **Refresh**, then **Connect**. |
| **SPI reads all `FF` or `00`** | Wrong SPI Mode (`CPOL/CPHA`), loose CS wire, or `VIN` on `5V` instead of `3V3(OUT)` | Run **SPI Pin Diagnostics**, verify `3V3(OUT)`, and try Mode `0` or Mode `3`. |
| **DPS310 temperature shows negative (e.g. `-2 °C`)** | `TMP_CFG` (`0x07`) is still `0x00` (internal ASIC temp sensor) | Send single SPI Write **`07 80`** first, then set **Init HEX** to `08 07`. |
| **Plotter stops with `Math error`** | Syntax typo in **Math** expression | Check parentheses/commas; verify variables are lowercase `ch0..ch5` or `b[i]`. |
| **Plots look cramped vertically** | Too many config rows open | Click **Cfg** in the plotter header to hide config rows, or use **Pop Out** / **Fullscreen**. |
| **Can't see full run history** | Range mode is on `Sampled (Window)` | Switch `Sampled (Window)` → **`All (Totalize)`**. |

---
*BITFROST — Cooked by Arsh Ahmad*
