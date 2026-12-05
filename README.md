<div align="center">

<img src="Software/rust_gui/assets/bitfrost_logo.jpg" alt="BITFROST Logo" width="128" style="border-radius: 24px;" />

# BITFROST

**RP2040 USB Protocol Tester & Live Data Plotter (UART / SPI / I2C)**  
*Built in Rust (`tao` + `wry` WebView2 + `serialport`) & Raspberry Pi Pico C++ SDK*

[![Firmware](https://img.shields.io/badge/RP2040_Firmware-v0.3-38bdf8?style=flat-square)](#release-downloads)
[![Desktop App](https://img.shields.io/badge/Windows_x64-bitfrost.exe-34d399?style=flat-square)](#release-downloads)
[![Protocols](https://img.shields.io/badge/Protocols-UART_%7C_SPI_%7C_I2C-fbbf24?style=flat-square)](#features)

</div>

---

## Release Downloads (`Release/`)

Ready-to-run binaries are included directly in the [`Release/`](Release) folder:

| File | Target | Notes |
| :--- | :--- | :--- |
| [`Release/bitfrost.exe`](Release/bitfrost.exe) | Windows 10/11 (x64) | Standalone native desktop app (`WebView2` runtime) |
| [`Release/WebView2Loader.dll`](Release/WebView2Loader.dll) | Windows 10/11 (x64) | Must remain in the same folder as `bitfrost.exe` |
| [`Release/BITFROST_RP2040_v0.3.uf2`](Release/BITFROST_RP2040_v0.3.uf2) | Raspberry Pi Pico (RP2040) | Hold **BOOTSEL**, plug in USB, drag & drop onto `RPI-RP2` |

---

## Screenshots

### Main Workspace (SPI Master + Live DPS310 Pressure & Temperature Plotter)
![BITFROST Main UI](docs/screenshots/bitfrost_main_ui.jpg)

### Detached Pop-Out Live Plotter Window
![BITFROST Pop-Out Plotter](docs/screenshots/bitfrost_popout_plotter.jpg)

---

## Features

- **Multi-Protocol Master Engine (RP2040 USB CDC JSON, Firmware `v0.3`)**
  - **UART**: Configurable UART0/UART1 pins, custom baud (`300..3,000,000`), 5/6/7/8 data bits, parity (`N/E/O`), 1/2 stop bits, TX/RX signal inversion, hardware Break pulse, configurable RX idle-framing buffer (`1..512` bytes), FE/PE/BE/OE error flags, auto-repeat TX.
  - **SPI Master**: Configurable SPI0/SPI1 pins + arbitrary GPIO Chip Select, SPI Mode `0..3` (`CPOL`/`CPHA`), `10 kHz..25 MHz` clock, CS polarity (Active Low/High), `Write`, `Read`, continuous `Write → Read`, full-duplex `Transfer`, Hold/Release CS, and hardware `SPI DIAG` pad inspection.
  - **I2C Master + Bus Scanner**: Configurable I2C0/I2C1 pins, `10 kHz..1 MHz` clock, internal RP2040 pull-ups toggle, timeout-safe `0x08–0x77` bus scanner with clickable device chips, and `Write` / `Read` / repeated-START `Write → Read`.
- **Nordic Glass Studio Desktop UI (`Software/rust_gui`)**
  - Frosted glass layout with minimal pane gaps, glowing area-filled waveforms, 50% ultra-subtle plot grid, and smooth transitions.
  - **Temporary Right Pinout Drawer**: Interactive 40-pin Raspberry Pi Pico diagram (`Pinout ▸`) with live protocol role badges and click-to-assign.
- **Live Data Plotter** ([`BITFROST_PLOTTER_MANUAL.md`](BITFROST_PLOTTER_MANUAL.md))
  - **View Modes**: `Waveform`, `Histogram` (with live `μ` mean & `σ` std-dev), and side-by-side `Wave + Hist` with configurable `Bins` (`5..100`).
  - **Range & Scaling**: `Sampled (Window)` vs `All (Totalize)` (up to 50,000 samples) and `Per-Ch Auto` (stacked lanes) vs `Shared Auto`.
  - **Frame Decoding & Math**: Binary frame unpacker (`uint8`–`int32`, `int24`, `float32`, Big/Little-Endian, offset, channels, scale), ASCII number extraction, real-time **Math Expressions** (`ch0..ch5`, `b[]`, `sqrt`, `pow`, etc.), custom **Units**, native **Pop Out** window, **Fullscreen**, and **Export CSV**.

---

## Repository Structure

```text
bitfrost/
├── Firmware/                  # RP2040 C/C++ Pico SDK firmware (v0.3)
│   ├── CMakeLists.txt
│   ├── pico_sdk_import.cmake
│   ├── PROTOCOL_TESTER.cpp
│   ├── uart_controller.{h,cpp}
│   ├── spi_controller.{h,cpp}
│   └── i2c_controller.{h,cpp}
├── Software/
│   ├── rust_gui/              # BITFROST Native Desktop App (Rust + tao/wry + serialport)
│   │   ├── Cargo.toml
│   │   ├── assets/bitfrost_logo.jpg
│   │   ├── src/               # main.rs, protocol.rs, serial_worker.rs
│   │   └── ui/                # index.html, plotter.html, style.css, app.js
│   └── web_gui/               # Optional Python Flask browser UI fallback
│       ├── app.py
│       ├── serial_manager.py
│       └── ...
├── Release/                   # Ready-to-flash UF2 & Windows x64 executable
│   ├── BITFROST_RP2040_v0.3.uf2
│   ├── bitfrost.exe
│   └── WebView2Loader.dll
├── docs/screenshots/          # App & live plotter screenshots
├── BITFROST_PLOTTER_MANUAL.md # Detailed guide, math syntax & sensor recipes
└── README.md
```

---

## Default RP2040 Pin Mapping

Pins are **reconfigurable at runtime** in the GUI or by clicking the 40-pin Pico diagram.

| Mode | Peripheral | Default GPIO Pins |
| :--- | :--- | :--- |
| **UART** | `UART1` | `TX = GP4`, `RX = GP5` *(supports UART0/UART1 alternate pinouts)* |
| **SPI** | `SPI0` | `MISO = GP16`, `CS = GP17`, `SCK = GP18`, `MOSI = GP19` |
| **I2C** | `I2C0` | `SDA = GP8`, `SCL = GP9` |

---

## Build from Source

### 1. RP2040 Firmware (`Firmware/`)
Requires the Raspberry Pi Pico SDK (`2.x`), CMake, Ninja, and ARM GCC toolchain:
```powershell
cd Firmware
cmake -G Ninja -B build
ninja -C build
# Flash over USB (or drag build\PROTOCOL_TESTER.uf2 onto RPI-RP2)
picotool load build\PROTOCOL_TESTER.uf2 -fx
```

### 2. BITFROST Native Desktop App (`Software/rust_gui/`)
Requires Rust (`cargo` / `rustc`) on Windows 10/11 (with WebView2 runtime):
```powershell
cd Software\rust_gui
cargo test
cargo build --release
```
Copy `target\release\bitfrost.exe` alongside `WebView2Loader.dll` (from `target\release\build\webview2-com-sys-*\out\x64\WebView2Loader.dll`).

### 3. Optional Python Web GUI (`Software/web_gui/`)
```powershell
cd Software\web_gui
pip install -r requirements.txt
python app.py
# Open http://127.0.0.1:5000
```

---

## USB CDC Command Protocol (`115200` USB CDC, Newline-Terminated)

| Command | Description |
| :--- | :--- |
| `PING` / `STATUS` | Returns firmware version (`0.3`), supported modes, and active configs |
| `MODE <UART\|SPI\|I2C>` | Safely deinitializes previous peripheral and activates target mode |
| `UART CFG <port> <tx> <rx> <baud> <bits> <stop> <parity> <rx_en> <tx_inv> <rx_inv>` | Reconfigures UART hardware & pins |
| `UART TX <hex>` / `UART RX <0\|1>` / `UART RXBUF <1..512>` / `UART BREAK <ms>` | UART TX/RX streaming & line control |
| `SPI CFG <port> <miso> <cs> <sck> <mosi> <baud> <cpol> <cpha> <cs_high>` | Reconfigures SPI master |
| `SPI WRITE\|READ\|WR\|XFER\|CS\|DIAG ...` | SPI transactions, CS hold/release, and pad diagnostics |
| `I2C CFG <port> <sda> <scl> <baud> <pullups>` | Reconfigures I2C master |
| `I2C SCAN` / `I2C WRITE\|READ\|WR ...` | Bus address scan (`0x08..0x77`) and transfers |

---

For sensor setup recipes (such as **Adafruit DPS310** pressure/temperature compensation & **Histogram** noise analysis), see **[`BITFROST_PLOTTER_MANUAL.md`](BITFROST_PLOTTER_MANUAL.md)**.

**Cooked by Arsh Ahmad**
