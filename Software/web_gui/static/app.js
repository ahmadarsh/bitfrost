(() => {
  const UART_PINS = {
    0: { tx: [0, 12, 16], rx: [1, 13, 17] },
    1: { tx: [4, 8], rx: [5, 9] },
  };

  const SPI_PINS = {
    0: { miso: [0, 4, 16], sck: [2, 6, 18], mosi: [3, 7, 19], defaultCs: 17 },
    1: { miso: [8, 12], sck: [10, 14], mosi: [11, 15], defaultCs: 13 },
  };

  const I2C_PINS = {
    0: { sda: [0, 4, 8, 12, 16, 20], scl: [1, 5, 9, 13, 17, 21] },
    1: { sda: [2, 6, 10, 14, 18, 26], scl: [3, 7, 11, 15, 19, 27] },
  };

  const VALID_CS_GPIOS = [
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    16, 17, 18, 19, 20, 21, 22, 26, 27, 28,
  ];

  // Raspberry Pi Pico 40-pin DIP pinout (Left: 1..20, Right: 40..21)
  const PICO_LEFT_PINS = [
    { pin: 1, name: "GP0", type: "gpio", gpio: 0, alt: "UART0 TX | I2C0 SDA | SPI0 RX" },
    { pin: 2, name: "GP1", type: "gpio", gpio: 1, alt: "UART0 RX | I2C0 SCL | SPI0 CSn" },
    { pin: 3, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 4, name: "GP2", type: "gpio", gpio: 2, alt: "I2C1 SDA | SPI0 SCK" },
    { pin: 5, name: "GP3", type: "gpio", gpio: 3, alt: "I2C1 SCL | SPI0 TX" },
    { pin: 6, name: "GP4", type: "gpio", gpio: 4, alt: "UART1 TX | I2C0 SDA | SPI0 RX" },
    { pin: 7, name: "GP5", type: "gpio", gpio: 5, alt: "UART1 RX | I2C0 SCL | SPI0 CSn" },
    { pin: 8, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 9, name: "GP6", type: "gpio", gpio: 6, alt: "I2C1 SDA | SPI0 SCK" },
    { pin: 10, name: "GP7", type: "gpio", gpio: 7, alt: "I2C1 SCL | SPI0 TX" },
    { pin: 11, name: "GP8", type: "gpio", gpio: 8, alt: "UART1 TX | I2C0 SDA | SPI1 RX" },
    { pin: 12, name: "GP9", type: "gpio", gpio: 9, alt: "UART1 RX | I2C0 SCL | SPI1 CSn" },
    { pin: 13, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 14, name: "GP10", type: "gpio", gpio: 10, alt: "I2C1 SDA | SPI1 SCK" },
    { pin: 15, name: "GP11", type: "gpio", gpio: 11, alt: "I2C1 SCL | SPI1 TX" },
    { pin: 16, name: "GP12", type: "gpio", gpio: 12, alt: "UART0 TX | I2C0 SDA | SPI1 RX" },
    { pin: 17, name: "GP13", type: "gpio", gpio: 13, alt: "UART0 RX | I2C0 SCL | SPI1 CSn" },
    { pin: 18, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 19, name: "GP14", type: "gpio", gpio: 14, alt: "I2C1 SDA | SPI1 SCK" },
    { pin: 20, name: "GP15", type: "gpio", gpio: 15, alt: "I2C1 SCL | SPI1 TX" },
  ];

  const PICO_RIGHT_PINS = [
    { pin: 40, name: "VBUS", type: "pwr", alt: "5V USB Power" },
    { pin: 39, name: "VSYS", type: "pwr", alt: "System Input (1.8-5.5V)" },
    { pin: 38, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 37, name: "3V3_EN", type: "special", alt: "3.3V Regulator Enable" },
    { pin: 36, name: "3V3(OUT)", type: "pwr", alt: "3.3V Regulated Output" },
    { pin: 35, name: "ADC_VREF", type: "special", alt: "ADC Reference Voltage" },
    { pin: 34, name: "GP28", type: "gpio", gpio: 28, alt: "ADC2 | SPI1 RX | I2C0 SDA" },
    { pin: 33, name: "AGND", type: "gnd", alt: "Analog Ground" },
    { pin: 32, name: "GP27", type: "gpio", gpio: 27, alt: "ADC1 | I2C1 SCL | SPI1 TX" },
    { pin: 31, name: "GP26", type: "gpio", gpio: 26, alt: "ADC0 | I2C1 SDA | SPI1 SCK" },
    { pin: 30, name: "RUN", type: "special", alt: "RP2040 Reset (Active Low)" },
    { pin: 29, name: "GP22", type: "gpio", gpio: 22, alt: "GPIO22" },
    { pin: 28, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 27, name: "GP21", type: "gpio", gpio: 21, alt: "I2C0 SCL" },
    { pin: 26, name: "GP20", type: "gpio", gpio: 20, alt: "I2C0 SDA" },
    { pin: 25, name: "GP19", type: "gpio", gpio: 19, alt: "SPI0 TX | I2C1 SCL" },
    { pin: 24, name: "GP18", type: "gpio", gpio: 18, alt: "SPI0 SCK | I2C1 SDA" },
    { pin: 23, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 22, name: "GP17", type: "gpio", gpio: 17, alt: "UART0 RX | SPI0 CSn | I2C0 SCL" },
    { pin: 21, name: "GP16", type: "gpio", gpio: 16, alt: "UART0 TX | SPI0 RX | I2C0 SDA" },
  ];

  const state = {
    connected: false,
    activeMode: "uart", // "uart" | "spi"
    rxEnabled: false,
    txMode: "ascii",
    rxView: "ascii",
    txBytes: 0,
    rxBytes: 0,
    rxRecords: [], // { tsMs, bytes: number[], err: {fe,pe,be,oe} }
    repeatTimer: null,
    spiOp: "wr",
    spiFmt: "hex",
    spiView: "hex",
    spiLogs: [],
    spiRepeatTimer: null,
    i2cOp: "wr",
    i2cFmt: "hex",
    i2cView: "hex",
    i2cLogs: [],
    i2cRepeatTimer: null,
    plotRunning: false,
    plotBusy: false,
    plotTimer: null,
    plotSamples: [], // { tsLabel, values: number[] }
    plotHiddenCh: new Set(),
    plotEvaluator: null,
    plotUartBuf: "",
  };

  // Elements
  const protocolTabBtns = document.querySelectorAll(".protocol-tabs .tab-btn[data-mode]");
  const uartConfigPanel = document.getElementById("uart-config-panel");
  const uartIoColumn = document.getElementById("uart-io-column");
  const spiConfigPanel = document.getElementById("spi-config-panel");
  const spiIoColumn = document.getElementById("spi-io-column");
  const i2cConfigPanel = document.getElementById("i2c-config-panel");
  const i2cIoColumn = document.getElementById("i2c-io-column");

  const portSelect = document.getElementById("port-select");
  const refreshPortsBtn = document.getElementById("refresh-ports-btn");
  const connectBtn = document.getElementById("connect-btn");
  const connLed = document.getElementById("conn-led");
  const connText = document.getElementById("conn-text");
  const fwVersionBadge = document.getElementById("fw-version-badge");
  const toastBanner = document.getElementById("toast-banner");

  const cfgForm = document.getElementById("uart-config-form");
  const cfgPort = document.getElementById("cfg-port");
  const cfgTx = document.getElementById("cfg-tx");
  const cfgRx = document.getElementById("cfg-rx");
  const cfgTxInv = document.getElementById("cfg-tx-inv");
  const cfgRxInv = document.getElementById("cfg-rx-inv");
  const cfgBaudPreset = document.getElementById("cfg-baud-preset");
  const cfgBaudCustom = document.getElementById("cfg-baud-custom");
  const cfgDataBits = document.getElementById("cfg-data-bits");
  const cfgParity = document.getElementById("cfg-parity");
  const cfgStopBits = document.getElementById("cfg-stop-bits");
  const applyCfgBtn = document.getElementById("apply-cfg-btn");
  const actualBaudBadge = document.getElementById("actual-baud-badge");
  const pinoutSummary = document.getElementById("pinout-summary");
  const picoPinoutBoard = document.getElementById("pico-pinout-board");
  const pinoutLegend = document.getElementById("pinout-legend");
  const pinoutFooter = document.getElementById("pinout-footer");

  // SPI Elements
  const spiConfigForm = document.getElementById("spi-config-form");
  const spiCfgPort = document.getElementById("spi-cfg-port");
  const spiCfgMiso = document.getElementById("spi-cfg-miso");
  const spiCfgMosi = document.getElementById("spi-cfg-mosi");
  const spiCfgSck = document.getElementById("spi-cfg-sck");
  const spiCfgCs = document.getElementById("spi-cfg-cs");
  const spiCfgMode = document.getElementById("spi-cfg-mode");
  const spiCfgCpol = document.getElementById("spi-cfg-cpol");
  const spiCfgCpha = document.getElementById("spi-cfg-cpha");
  const spiCfgBaudPreset = document.getElementById("spi-cfg-baud-preset");
  const spiCfgBaudCustom = document.getElementById("spi-cfg-baud-custom");
  const spiCfgCsPol = document.getElementById("spi-cfg-cs-pol");
  const applySpiCfgBtn = document.getElementById("apply-spi-cfg-btn");
  const spiActualBaudBadge = document.getElementById("spi-actual-baud-badge");
  const spiPinoutSummary = document.getElementById("spi-pinout-summary");

  const spiOpBtns = document.querySelectorAll("[data-spi-op]");
  const spiFmtBtns = document.querySelectorAll("[data-spi-fmt]");
  const spiTxRow = document.getElementById("spi-tx-row");
  const spiReadLenRow = document.getElementById("spi-read-len-row");
  const spiDummyRow = document.getElementById("spi-dummy-row");
  const spiTxInput = document.getElementById("spi-tx-input");
  const spiReadLenInput = document.getElementById("spi-read-len");
  const spiDummySelect = document.getElementById("spi-dummy-byte");
  const spiExecBtn = document.getElementById("spi-exec-btn");
  const spiHoldCsChk = document.getElementById("spi-hold-cs-chk");
  const spiReleaseCsBtn = document.getElementById("spi-release-cs-btn");
  const spiCsStateChip = document.getElementById("spi-cs-state-chip");
  const spiRepeatChk = document.getElementById("spi-repeat-chk");
  const spiRepeatMs = document.getElementById("spi-repeat-ms");
  const spiPresetSelect = document.getElementById("spi-preset-select");
  const spiTxCounter = document.getElementById("spi-tx-counter");
  const spiViewBtns = document.querySelectorAll("[data-spi-view]");
  const spiTsChk = document.getElementById("spi-ts-chk");
  const spiAutoScrollChk = document.getElementById("spi-autoscroll-chk");
  const spiClearBtn = document.getElementById("spi-clear-btn");
  const spiExportBtn = document.getElementById("spi-export-btn");
  const spiTerminal = document.getElementById("spi-terminal");

  // I2C Elements
  const i2cConfigForm = document.getElementById("i2c-config-form");
  const i2cCfgPort = document.getElementById("i2c-cfg-port");
  const i2cCfgSda = document.getElementById("i2c-cfg-sda");
  const i2cCfgScl = document.getElementById("i2c-cfg-scl");
  const i2cCfgBaudPreset = document.getElementById("i2c-cfg-baud-preset");
  const i2cCfgBaudCustom = document.getElementById("i2c-cfg-baud-custom");
  const i2cCfgPullups = document.getElementById("i2c-cfg-pullups");
  const applyI2cCfgBtn = document.getElementById("apply-i2c-cfg-btn");
  const i2cActualBaudBadge = document.getElementById("i2c-actual-baud-badge");
  const i2cPinoutSummary = document.getElementById("i2c-pinout-summary");

  const i2cScanBtn = document.getElementById("i2c-scan-btn");
  const i2cBusStatus = document.getElementById("i2c-bus-status");
  const i2cScanResults = document.getElementById("i2c-scan-results");
  const i2cOpBtns = document.querySelectorAll("[data-i2c-op]");
  const i2cFmtBtns = document.querySelectorAll("[data-i2c-fmt]");
  const i2cAddrInput = document.getElementById("i2c-addr-input");
  const i2cTxRow = document.getElementById("i2c-tx-row");
  const i2cTxInput = document.getElementById("i2c-tx-input");
  const i2cReadLenRow = document.getElementById("i2c-read-len-row");
  const i2cReadLenInput = document.getElementById("i2c-read-len");
  const i2cExecBtn = document.getElementById("i2c-exec-btn");
  const i2cNostopLabel = document.getElementById("i2c-nostop-label");
  const i2cNostopChk = document.getElementById("i2c-nostop-chk");
  const i2cRepeatChk = document.getElementById("i2c-repeat-chk");
  const i2cRepeatMs = document.getElementById("i2c-repeat-ms");
  const i2cPresetSelect = document.getElementById("i2c-preset-select");
  const i2cTxCounter = document.getElementById("i2c-tx-counter");
  const i2cViewBtns = document.querySelectorAll("[data-i2c-view]");
  const i2cTsChk = document.getElementById("i2c-ts-chk");
  const i2cAutoScrollChk = document.getElementById("i2c-autoscroll-chk");
  const i2cClearBtn = document.getElementById("i2c-clear-btn");
  const i2cExportBtn = document.getElementById("i2c-export-btn");
  const i2cTerminal = document.getElementById("i2c-terminal");

  // Plotter Elements
  const plotterPanel = document.getElementById("plotter-panel");
  const plotModeBadge = document.getElementById("plot-mode-badge");
  const plotSampleCount = document.getElementById("plot-sample-count");
  const plotToggleBtn = document.getElementById("plot-toggle-btn");
  const plotClearBtn = document.getElementById("plot-clear-btn");
  const plotExportBtn = document.getElementById("plot-export-btn");
  const plotRangeMode = document.getElementById("plot-range-mode");
  const plotScaleMode = document.getElementById("plot-scale-mode");
  const plotPopoutBtn = document.getElementById("plot-popout-btn");
  const plotFullscreenBtn = document.getElementById("plot-fullscreen-btn");
  const plotCollapseBtn = document.getElementById("plot-collapse-btn");
  const plotPreset = document.getElementById("plot-preset");
  const plotI2cAddrRow = document.getElementById("plot-i2c-addr-row");
  const plotI2cAddr = document.getElementById("plot-i2c-addr");
  const plotInitHexRow = document.getElementById("plot-init-hex-row");
  const plotInitHex = document.getElementById("plot-init-hex");
  const plotPollCmd = document.getElementById("plot-poll-cmd");
  const plotReadLenRow = document.getElementById("plot-read-len-row");
  const plotReadLen = document.getElementById("plot-read-len");
  const plotIntervalMs = document.getElementById("plot-interval-ms");
  const plotParser = document.getElementById("plot-parser");
  const plotWindow = document.getElementById("plot-window");
  const plotBinOpts = document.getElementById("plot-bin-opts");
  const plotType = document.getElementById("plot-type");
  const plotEndian = document.getElementById("plot-endian");
  const plotOffset = document.getElementById("plot-offset");
  const plotChannels = document.getElementById("plot-channels");
  const plotScale = document.getElementById("plot-scale");
  const plotExpr = document.getElementById("plot-expr");
  const plotUnits = document.getElementById("plot-units");
  const plotLegend = document.getElementById("plot-legend");
  const plotCanvas = document.getElementById("plot-canvas");

  const txModeBtns = document.querySelectorAll("[data-tx-mode]");
  const txLineEnding = document.getElementById("tx-line-ending");
  const txInput = document.getElementById("tx-input");
  const txSendBtn = document.getElementById("tx-send-btn");
  const txBreakBtn = document.getElementById("tx-break-btn");
  const txBreakMs = document.getElementById("tx-break-ms");
  const txRepeatChk = document.getElementById("tx-repeat-chk");
  const txRepeatMs = document.getElementById("tx-repeat-ms");
  const txClearLogBtn = document.getElementById("tx-clear-log-btn");
  const txCounter = document.getElementById("tx-counter");
  const txLog = document.getElementById("tx-log");

  const rxToggleBtn = document.getElementById("rx-toggle-btn");
  const rxBufSizeInput = document.getElementById("rx-buf-size");
  const rxBufSetBtn = document.getElementById("rx-buf-set-btn");
  const rxViewBtns = document.querySelectorAll("[data-rx-view]");
  const rxTsChk = document.getElementById("rx-ts-chk");
  const rxAutoScrollChk = document.getElementById("rx-autoscroll-chk");
  const rxFlushBtn = document.getElementById("rx-flush-btn");
  const rxClearBtn = document.getElementById("rx-clear-btn");
  const rxExportBtn = document.getElementById("rx-export-btn");
  const rxCounter = document.getElementById("rx-counter");
  const rxTerminal = document.getElementById("rx-terminal");

  let toastTimeout = null;
  function showToast(msg, type = "error") {
    toastBanner.textContent = msg;
    toastBanner.className = `toast ${type}`;
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toastBanner.className = "toast hidden";
    }, 4500);
  }

  async function apiJson(url, method = "GET", body = null) {
    const opts = { method, headers: {} };
    if (body !== null) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function populatePinSelects(portVal, selectedTx = null, selectedRx = null) {
    const pins = UART_PINS[portVal] || UART_PINS[1];
    cfgTx.innerHTML = "";
    pins.tx.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = String(p);
      opt.textContent = `GPIO${p}`;
      cfgTx.appendChild(opt);
    });

    cfgRx.innerHTML = "";
    pins.rx.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = String(p);
      opt.textContent = `GPIO${p}`;
      cfgRx.appendChild(opt);
    });

    if (selectedTx !== null && pins.tx.includes(Number(selectedTx))) {
      cfgTx.value = String(selectedTx);
    }
    if (selectedRx !== null && pins.rx.includes(Number(selectedRx))) {
      cfgRx.value = String(selectedRx);
    }
    updatePinoutHint();
  }

  function updatePinoutHint() {
    pinoutSummary.textContent = `UART${cfgPort.value}: TX = GPIO${cfgTx.value}, RX = GPIO${cfgRx.value}`;
    updatePinoutVisual();
  }

  function createPinChip(info, side) {
    const chip = document.createElement("div");
    chip.className = `pin-chip ${side} pin-${info.type}`;
    chip.title = `Pin ${info.pin} — ${info.name} (${info.alt})`;
    if (info.gpio !== undefined) {
      chip.dataset.gpio = String(info.gpio);
    }

    const nameSpan = document.createElement("span");
    nameSpan.textContent = info.name;
    chip.appendChild(nameSpan);

    const roleSpan = document.createElement("span");
    roleSpan.className = "pin-role";
    roleSpan.style.display = "none";
    chip.appendChild(roleSpan);

    if (info.gpio !== undefined) {
      chip.addEventListener("click", () => {
        if (state.activeMode === "spi") {
          const sPort = Number(spiCfgPort.value);
          const sValid = SPI_PINS[sPort];
          if (!sValid) return;
          if (sValid.miso.includes(info.gpio)) {
            spiCfgMiso.value = String(info.gpio);
            updateSpiPinoutHint();
          } else if (sValid.mosi.includes(info.gpio)) {
            spiCfgMosi.value = String(info.gpio);
            updateSpiPinoutHint();
          } else if (sValid.sck.includes(info.gpio)) {
            spiCfgSck.value = String(info.gpio);
            updateSpiPinoutHint();
          }
          return;
        }
        if (state.activeMode === "i2c") {
          const iPort = Number(i2cCfgPort.value);
          const iValid = I2C_PINS[iPort];
          if (!iValid) return;
          if (iValid.sda.includes(info.gpio)) {
            i2cCfgSda.value = String(info.gpio);
            updateI2cPinoutHint();
          } else if (iValid.scl.includes(info.gpio)) {
            i2cCfgScl.value = String(info.gpio);
            updateI2cPinoutHint();
          }
          return;
        }
        const portVal = Number(cfgPort.value);
        const valid = UART_PINS[portVal];
        if (!valid) return;
        if (valid.tx.includes(info.gpio)) {
          cfgTx.value = String(info.gpio);
          updatePinoutHint();
        } else if (valid.rx.includes(info.gpio)) {
          cfgRx.value = String(info.gpio);
          updatePinoutHint();
        }
      });
    }

    return chip;
  }

  function renderPicoPinout() {
    if (!picoPinoutBoard) return;
    picoPinoutBoard.innerHTML = "";

    const top = document.createElement("div");
    top.className = "pico-pcb-top";
    top.innerHTML = `<span class="pico-usb">USB</span><span class="pico-bootsel">BOOT</span>`;
    picoPinoutBoard.appendChild(top);

    for (let i = 0; i < PICO_LEFT_PINS.length; i++) {
      const leftInfo = PICO_LEFT_PINS[i];
      const rightInfo = PICO_RIGHT_PINS[i];

      const row = document.createElement("div");
      row.className = "pin-row";

      row.appendChild(createPinChip(leftInfo, "left"));

      const pcb = document.createElement("div");
      pcb.className = i === PICO_LEFT_PINS.length - 1 ? "pcb-slice pcb-bottom" : "pcb-slice";
      pcb.innerHTML =
        `<span class="pcb-pad"></span>` +
        `<span class="pcb-pin-num">${leftInfo.pin}</span>` +
        (i === 8 ? `<span class="pcb-silk">RP2040</span>` : "") +
        (i === 9 ? `<span class="pcb-silk">PICO</span>` : "") +
        `<span class="pcb-pin-num">${rightInfo.pin}</span>` +
        `<span class="pcb-pad"></span>`;
      row.appendChild(pcb);

      row.appendChild(createPinChip(rightInfo, "right"));
      picoPinoutBoard.appendChild(row);
    }

    updatePinoutVisual();
  }

  function updatePinoutLegend() {
    if (!pinoutLegend || !pinoutFooter) return;
    if (state.activeMode === "spi") {
      pinoutLegend.innerHTML =
        `<span class="legend-item"><i class="dot dot-tx"></i>MOSI</span>` +
        `<span class="legend-item"><i class="dot dot-rx"></i>MISO</span>` +
        `<span class="legend-item"><i class="dot dot-sck"></i>SCK</span>` +
        `<span class="legend-item"><i class="dot dot-cs"></i>CS</span>` +
        `<span class="legend-item"><i class="dot dot-uart"></i>SPI</span>` +
        `<span class="legend-item"><i class="dot dot-pwr"></i>PWR</span>` +
        `<span class="legend-item"><i class="dot dot-gnd"></i>GND</span>`;
      pinoutFooter.textContent = "Click any highlighted SPI pin to assign MISO / MOSI / SCK";
    } else if (state.activeMode === "i2c") {
      pinoutLegend.innerHTML =
        `<span class="legend-item"><i class="dot dot-tx"></i>SDA</span>` +
        `<span class="legend-item"><i class="dot dot-sck"></i>SCL</span>` +
        `<span class="legend-item"><i class="dot dot-uart"></i>I2C</span>` +
        `<span class="legend-item"><i class="dot dot-pwr"></i>PWR</span>` +
        `<span class="legend-item"><i class="dot dot-gnd"></i>GND</span>`;
      pinoutFooter.textContent = "Click any highlighted I2C pin to assign SDA / SCL";
    } else {
      pinoutLegend.innerHTML =
        `<span class="legend-item"><i class="dot dot-tx"></i>TX</span>` +
        `<span class="legend-item"><i class="dot dot-rx"></i>RX</span>` +
        `<span class="legend-item"><i class="dot dot-uart"></i>UART</span>` +
        `<span class="legend-item"><i class="dot dot-pwr"></i>PWR</span>` +
        `<span class="legend-item"><i class="dot dot-gnd"></i>GND</span>`;
      pinoutFooter.textContent = "Click any highlighted UART pin to assign TX / RX";
    }
  }

  function updatePinoutVisual() {
    if (!picoPinoutBoard) return;
    const chips = picoPinoutBoard.querySelectorAll(".pin-chip[data-gpio]");

    if (state.activeMode === "i2c") {
      const iPort = Number(i2cCfgPort.value);
      const activeSda = Number(i2cCfgSda.value);
      const activeScl = Number(i2cCfgScl.value);
      const valid = I2C_PINS[iPort] || { sda: [], scl: [] };

      chips.forEach((chip) => {
        const gpio = Number(chip.dataset.gpio);
        const roleSpan = chip.querySelector(".pin-role");

        chip.classList.remove("active-tx", "active-rx", "active-sck", "active-cs", "uart-avail");
        roleSpan.style.display = "none";
        roleSpan.textContent = "";

        if (gpio === activeSda) {
          chip.classList.add("active-tx");
          roleSpan.textContent = `I${iPort} SDA`;
          roleSpan.style.display = "inline-block";
        } else if (gpio === activeScl) {
          chip.classList.add("active-sck");
          roleSpan.textContent = `I${iPort} SCL`;
          roleSpan.style.display = "inline-block";
        } else if (valid.sda.includes(gpio)) {
          chip.classList.add("uart-avail");
          roleSpan.textContent = "SDA";
          roleSpan.style.display = "inline-block";
        } else if (valid.scl.includes(gpio)) {
          chip.classList.add("uart-avail");
          roleSpan.textContent = "SCL";
          roleSpan.style.display = "inline-block";
        }
      });
      return;
    }

    if (state.activeMode === "spi") {
      const sPort = Number(spiCfgPort.value);
      const activeMiso = Number(spiCfgMiso.value);
      const activeMosi = Number(spiCfgMosi.value);
      const activeSck = Number(spiCfgSck.value);
      const activeCs = Number(spiCfgCs.value);
      const valid = SPI_PINS[sPort] || { miso: [], sck: [], mosi: [] };

      chips.forEach((chip) => {
        const gpio = Number(chip.dataset.gpio);
        const roleSpan = chip.querySelector(".pin-role");

        chip.classList.remove("active-tx", "active-rx", "active-sck", "active-cs", "uart-avail");
        roleSpan.style.display = "none";
        roleSpan.textContent = "";

        if (gpio === activeMosi) {
          chip.classList.add("active-tx");
          roleSpan.textContent = `S${sPort} MOSI`;
          roleSpan.style.display = "inline-block";
        } else if (gpio === activeMiso) {
          chip.classList.add("active-rx");
          roleSpan.textContent = `S${sPort} MISO`;
          roleSpan.style.display = "inline-block";
        } else if (gpio === activeSck) {
          chip.classList.add("active-sck");
          roleSpan.textContent = `S${sPort} SCK`;
          roleSpan.style.display = "inline-block";
        } else if (gpio === activeCs) {
          chip.classList.add("active-cs");
          roleSpan.textContent = "CS";
          roleSpan.style.display = "inline-block";
        } else if (valid.mosi.includes(gpio)) {
          chip.classList.add("uart-avail");
          roleSpan.textContent = "MOSI";
          roleSpan.style.display = "inline-block";
        } else if (valid.miso.includes(gpio)) {
          chip.classList.add("uart-avail");
          roleSpan.textContent = "MISO";
          roleSpan.style.display = "inline-block";
        } else if (valid.sck.includes(gpio)) {
          chip.classList.add("uart-avail");
          roleSpan.textContent = "SCK";
          roleSpan.style.display = "inline-block";
        }
      });
      return;
    }

    const portVal = Number(cfgPort.value);
    const activeTx = Number(cfgTx.value);
    const activeRx = Number(cfgRx.value);
    const valid = UART_PINS[portVal] || { tx: [], rx: [] };

    chips.forEach((chip) => {
      const gpio = Number(chip.dataset.gpio);
      const roleSpan = chip.querySelector(".pin-role");

      chip.classList.remove("active-tx", "active-rx", "active-sck", "active-cs", "uart-avail");
      roleSpan.style.display = "none";
      roleSpan.textContent = "";

      if (gpio === activeTx) {
        chip.classList.add("active-tx");
        roleSpan.textContent = `U${portVal} TX`;
        roleSpan.style.display = "inline-block";
      } else if (gpio === activeRx) {
        chip.classList.add("active-rx");
        roleSpan.textContent = `U${portVal} RX`;
        roleSpan.style.display = "inline-block";
      } else if (valid.tx.includes(gpio)) {
        chip.classList.add("uart-avail");
        roleSpan.textContent = "TX";
        roleSpan.style.display = "inline-block";
      } else if (valid.rx.includes(gpio)) {
        chip.classList.add("uart-avail");
        roleSpan.textContent = "RX";
        roleSpan.style.display = "inline-block";
      }
    });
  }

  function applyUartConfigToUI(uart) {
    if (!uart) return;
    cfgPort.value = String(uart.port);
    populatePinSelects(uart.port, uart.tx, uart.rx);
    cfgTxInv.value = uart.tx_inv ? "1" : "0";
    cfgRxInv.value = uart.rx_inv ? "1" : "0";

    const baudStr = String(uart.baud);
    const hasPreset = Array.from(cfgBaudPreset.options).some((o) => o.value === baudStr);
    cfgBaudPreset.value = hasPreset ? baudStr : "custom";
    cfgBaudCustom.value = baudStr;

    cfgDataBits.value = String(uart.data_bits);
    cfgParity.value = String(uart.parity);
    cfgStopBits.value = String(uart.stop_bits);
    actualBaudBadge.textContent = `Actual: ${uart.actual_baud} bps`;
    if (uart.rx_buf_size !== undefined) {
      rxBufSizeInput.value = String(uart.rx_buf_size);
    }

    setRxEnabledUI(Boolean(uart.rx_en));
  }

  function setRxEnabledUI(enabled) {
    state.rxEnabled = enabled;
    rxToggleBtn.textContent = enabled ? "Stop Receive" : "Start Receive";
    rxToggleBtn.className = enabled ? "btn btn-danger" : "btn btn-success";
  }

  function appendRxSystemLine(text) {
    const now = new Date().toLocaleTimeString("en-GB", { hour12: false });
    const row = document.createElement("div");
    row.className = "rx-sys-line";
    row.textContent = `[${now}] ${text}`;
    rxTerminal.appendChild(row);
    if (rxAutoScrollChk.checked) {
      rxTerminal.scrollTop = rxTerminal.scrollHeight;
    }
  }

  function setConnectedUI(connected, port = null, fw = null) {
    const wasConnected = state.connected;
    state.connected = connected;
    connLed.className = `status-led ${connected ? "connected" : "disconnected"}`;
    connText.textContent = connected ? `Connected (${port})` : "Disconnected";
    connectBtn.textContent = connected ? "Disconnect" : "Connect";
    connectBtn.className = connected ? "btn btn-danger" : "btn btn-primary";

    if (connected && fw && (fw.fw || fw.ver)) {
      const fwName = fw.fw || "protocol_tester";
      const fwVer = fw.ver ? `v${fw.ver}` : "";
      fwVersionBadge.textContent = fwVer ? `${fwName} ${fwVer}` : fwName;
      fwVersionBadge.classList.remove("hidden");
    } else {
      fwVersionBadge.textContent = "";
      fwVersionBadge.classList.add("hidden");
    }

    applyCfgBtn.disabled = !connected;
    txSendBtn.disabled = !connected;
    txBreakBtn.disabled = !connected;
    txRepeatChk.disabled = !connected;
    rxToggleBtn.disabled = !connected;
    rxBufSetBtn.disabled = !connected;
    rxFlushBtn.disabled = !connected;

    applySpiCfgBtn.disabled = !connected;
    spiExecBtn.disabled = !connected;
    spiHoldCsChk.disabled = !connected;
    spiReleaseCsBtn.disabled = !connected;
    spiRepeatChk.disabled = !connected;

    applyI2cCfgBtn.disabled = !connected;
    i2cScanBtn.disabled = !connected;
    i2cExecBtn.disabled = !connected;
    i2cNostopChk.disabled = !connected;
    i2cRepeatChk.disabled = !connected;

    plotToggleBtn.disabled = !connected;

    if (connected && !wasConnected) {
      const fwName = fw?.fw || "unknown";
      const fwVer = fw?.ver ? ` v${fw.ver}` : "";
      const modes = Array.isArray(fw?.modes) && fw.modes.length ? fw.modes.join(", ") : "UART";
      appendRxSystemLine(`CONNECTED (${port}) — Firmware: ${fwName}${fwVer} (Modes: ${modes})`);
    }

    if (!connected) {
      stopRepeat();
      stopSpiRepeat();
      stopI2cRepeat();
      stopPlotter();
      setRxEnabledUI(false);
      actualBaudBadge.textContent = "Actual: --";
      spiActualBaudBadge.textContent = "Actual: --";
      i2cActualBaudBadge.textContent = "Actual: --";
      updateSpiCsChip(false);
    }
  }

  async function refreshPorts() {
    try {
      const data = await apiJson("/api/ports");
      const prev = portSelect.value;
      portSelect.innerHTML = "";
      if (!data.ports || data.ports.length === 0) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "No serial ports found";
        portSelect.appendChild(opt);
        return;
      }
      data.ports.forEach((p) => {
        const opt = document.createElement("option");
        opt.value = p.device;
        opt.textContent = p.is_pico
          ? `${p.device} — RP2040 (${p.description})`
          : `${p.device} — ${p.description}`;
        portSelect.appendChild(opt);
      });
      if (prev && data.ports.some((p) => p.device === prev)) {
        portSelect.value = prev;
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  async function toggleConnect() {
    if (state.connected) {
      try {
        await apiJson("/api/disconnect", "POST");
        setConnectedUI(false);
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const port = portSelect.value;
    if (!port) {
      showToast("Select a COM port first");
      return;
    }

    connectBtn.disabled = true;
    try {
      const status = await apiJson("/api/connect", "POST", { port });
      setConnectedUI(true, status.port, status.fw);
      applyUartConfigToUI(status.uart);
      if (status.spi) applySpiConfigToUI(status.spi);
      if (status.i2c) applyI2cConfigToUI(status.i2c);
      if (status.mode) switchProtocolTabUI(status.mode.toLowerCase(), false);
      const fwLabel = status.fw ? `${status.fw.fw || "protocol_tester"}${status.fw.ver ? " v" + status.fw.ver : ""}` : "";
      showToast(fwLabel ? `Connected to ${status.port} — ${fwLabel}` : `Connected to ${status.port}`, "info");
    } catch (err) {
      setConnectedUI(false);
      showToast(err.message);
    } finally {
      connectBtn.disabled = false;
    }
  }

  async function applySettings(e) {
    e.preventDefault();
    const payload = {
      port: Number(cfgPort.value),
      tx: Number(cfgTx.value),
      rx: Number(cfgRx.value),
      baud: Number(cfgBaudCustom.value),
      data_bits: Number(cfgDataBits.value),
      stop_bits: Number(cfgStopBits.value),
      parity: cfgParity.value,
      rx_en: state.rxEnabled ? 1 : 0,
      tx_inv: Number(cfgTxInv.value),
      rx_inv: Number(cfgRxInv.value),
    };
    try {
      const res = await apiJson("/api/uart/config", "POST", payload);
      applyUartConfigToUI(res.uart);
      showToast("UART settings applied", "info");
    } catch (err) {
      showToast(err.message);
    }
  }

  function appendTxLog(text) {
    const now = new Date().toLocaleTimeString("en-GB", { hour12: false });
    const line = document.createElement("div");
    line.textContent = `[${now}] ${text}`;
    txLog.appendChild(line);
    txLog.scrollTop = txLog.scrollHeight;
  }

  async function sendTx() {
    if (!state.connected) return;
    const raw = txInput.value;
    if (!raw && txLineEnding.value === "none") return;
    try {
      const res = await apiJson("/api/uart/tx", "POST", {
        mode: state.txMode,
        data: raw,
        line_ending: txLineEnding.value,
      });
      state.txBytes += res.len;
      txCounter.textContent = `${state.txBytes} bytes`;
      const hexSpaced = res.hex.match(/.{1,2}/g)?.join(" ") || res.hex;
      appendTxLog(
        state.txMode === "ascii"
          ? `TX (${res.len}B): ${JSON.stringify(raw)} [${hexSpaced}]`
          : `TX (${res.len}B): ${hexSpaced}`
      );
    } catch (err) {
      stopRepeat();
      showToast(err.message);
    }
  }

  function stopRepeat() {
    if (state.repeatTimer) {
      clearInterval(state.repeatTimer);
      state.repeatTimer = null;
    }
    txRepeatChk.checked = false;
  }

  function startRepeat() {
    stopRepeat();
    const interval = Math.max(50, Number(txRepeatMs.value) || 1000);
    txRepeatMs.value = String(interval);
    txRepeatChk.checked = true;
    sendTx();
    state.repeatTimer = setInterval(sendTx, interval);
  }

  function hexToBytes(hexStr) {
    const out = [];
    for (let i = 0; i < hexStr.length; i += 2) {
      out.push(parseInt(hexStr.slice(i, i + 2), 16));
    }
    return out;
  }

  function bytesToAscii(bytes) {
    return bytes
      .map((b) => {
        if (b === 0x0a) return "\n";
        if (b === 0x0d) return "";
        if (b === 0x09) return "\t";
        if (b >= 0x20 && b <= 0x7e) return String.fromCharCode(b);
        return ".";
      })
      .join("");
  }

  function bytesToHex(bytes) {
    return bytes.map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" ");
  }

  function renderRxRecord(rec) {
    const row = document.createElement("div");
    row.className = "rx-line";

    if (rxTsChk.checked) {
      const tsSpan = document.createElement("span");
      tsSpan.className = "rx-ts";
      tsSpan.textContent = `[${rec.tsLabel}]`;
      row.appendChild(tsSpan);
    }

    const err = rec.err || {};
    ["fe", "pe", "be", "oe"].forEach((k) => {
      if (err[k]) {
        const badge = document.createElement("span");
        badge.className = "err-badge";
        badge.textContent = k.toUpperCase();
        row.appendChild(badge);
      }
    });

    if (state.rxView === "ascii" || state.rxView === "both") {
      const asciiSpan = document.createElement("span");
      asciiSpan.className = "rx-data";
      asciiSpan.textContent = bytesToAscii(rec.bytes);
      row.appendChild(asciiSpan);
    }

    if (state.rxView === "hex" || state.rxView === "both") {
      const hexSpan = document.createElement("span");
      hexSpan.className = "rx-hex";
      hexSpan.textContent = state.rxView === "both" ? `| ${bytesToHex(rec.bytes)}` : bytesToHex(rec.bytes);
      row.appendChild(hexSpan);
    }

    rxTerminal.appendChild(row);
    if (rxAutoScrollChk.checked) {
      rxTerminal.scrollTop = rxTerminal.scrollHeight;
    }
  }

  function rerenderAllRx() {
    rxTerminal.innerHTML = "";
    state.rxRecords.forEach(renderRxRecord);
  }

  function handleRxEvent(evData) {
    if (!evData || !evData.hex) return;
    const bytes = hexToBytes(evData.hex);
    if (bytes.length === 0) return;

    const tsMs = (Number(evData.ts_us || 0) / 1000).toFixed(3);
    const rec = {
      tsLabel: `${tsMs} ms`,
      bytes,
      err: evData.err || {},
    };
    state.rxRecords.push(rec);
    if (state.rxRecords.length > 2000) {
      state.rxRecords.shift();
      rerenderAllRx();
    } else {
      renderRxRecord(rec);
    }

    state.rxBytes += bytes.length;
    rxCounter.textContent = `${state.rxBytes} bytes`;

    if (state.plotRunning && state.activeMode === "uart") {
      feedPlotterFromUartRx(bytes);
    }
  }

  function exportRxLog() {
    const lines = state.rxRecords.map((r) => {
      const errs = ["fe", "pe", "be", "oe"]
        .filter((k) => r.err && r.err[k])
        .map((k) => k.toUpperCase())
        .join(",");
      const errPart = errs ? ` [${errs}]` : "";
      return `[${r.tsLabel}]${errPart} HEX: ${bytesToHex(r.bytes)} | ASCII: ${bytesToAscii(r.bytes)}`;
    });
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `uart_rx_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function initSSE() {
    const es = new EventSource("/api/events");
    es.addEventListener("status", (e) => {
      const st = JSON.parse(e.data);
      setConnectedUI(Boolean(st.connected), st.port, st.fw);
      if (st.connected && st.uart) {
        applyUartConfigToUI(st.uart);
      }
      if (st.connected && st.spi) {
        applySpiConfigToUI(st.spi);
      }
      if (st.connected && st.i2c) {
        applyI2cConfigToUI(st.i2c);
      }
      if (st.connected && st.mode) {
        switchProtocolTabUI(st.mode.toLowerCase(), false);
      }
      if (st.error) {
        showToast(st.error);
      }
    });
    es.addEventListener("uart_rx", (e) => {
      handleRxEvent(JSON.parse(e.data));
    });
  }

  // Event listeners
  refreshPortsBtn.addEventListener("click", refreshPorts);
  connectBtn.addEventListener("click", toggleConnect);
  cfgForm.addEventListener("submit", applySettings);

  cfgPort.addEventListener("change", () => {
    populatePinSelects(Number(cfgPort.value));
  });
  cfgTx.addEventListener("change", updatePinoutHint);
  cfgRx.addEventListener("change", updatePinoutHint);

  cfgBaudPreset.addEventListener("change", () => {
    if (cfgBaudPreset.value !== "custom") {
      cfgBaudCustom.value = cfgBaudPreset.value;
    }
  });
  cfgBaudCustom.addEventListener("input", () => {
    const val = cfgBaudCustom.value;
    const match = Array.from(cfgBaudPreset.options).some((o) => o.value === val);
    cfgBaudPreset.value = match ? val : "custom";
  });

  txModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      txModeBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.txMode = btn.dataset.txMode;
      txLineEnding.disabled = state.txMode === "hex";
      txInput.placeholder =
        state.txMode === "ascii"
          ? "Type ASCII text to transmit (Enter to send)..."
          : "Type HEX bytes e.g. 48 65 6C 6C 6F (Enter to send)...";
    });
  });

  txSendBtn.addEventListener("click", sendTx);
  txInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      sendTx();
    }
  });

  txBreakBtn.addEventListener("click", async () => {
    const ms = Number(txBreakMs.value) || 10;
    try {
      await apiJson("/api/uart/break", "POST", { ms });
      appendTxLog(`BREAK (${ms} ms)`);
    } catch (err) {
      showToast(err.message);
    }
  });

  txRepeatChk.addEventListener("change", () => {
    if (txRepeatChk.checked) {
      startRepeat();
    } else {
      stopRepeat();
    }
  });

  txClearLogBtn.addEventListener("click", () => {
    txLog.innerHTML = "";
    state.txBytes = 0;
    txCounter.textContent = "0 bytes";
  });

  rxToggleBtn.addEventListener("click", async () => {
    const next = !state.rxEnabled;
    try {
      const res = await apiJson("/api/uart/rx", "POST", { enabled: next });
      setRxEnabledUI(Boolean(res.rx_en));
    } catch (err) {
      showToast(err.message);
    }
  });

  async function applyRxBufSize() {
    const size = Number(rxBufSizeInput.value);
    if (!Number.isInteger(size) || size < 1 || size > 512) {
      showToast("RX buffer size must be between 1 and 512 bytes");
      return;
    }
    try {
      const res = await apiJson("/api/uart/rxbuf", "POST", { size });
      rxBufSizeInput.value = String(res.rx_buf_size);
      showToast(`RX buffer size set to ${res.rx_buf_size} bytes`, "info");
    } catch (err) {
      showToast(err.message);
    }
  }

  rxBufSetBtn.addEventListener("click", applyRxBufSize);
  rxBufSizeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (state.connected) applyRxBufSize();
    }
  });

  rxViewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      rxViewBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.rxView = btn.dataset.rxView;
      rerenderAllRx();
    });
  });

  rxTsChk.addEventListener("change", rerenderAllRx);

  rxFlushBtn.addEventListener("click", async () => {
    try {
      await apiJson("/api/uart/flush", "POST");
      showToast("Hardware RX buffer flushed", "info");
    } catch (err) {
      showToast(err.message);
    }
  });

  rxClearBtn.addEventListener("click", () => {
    state.rxRecords = [];
    state.rxBytes = 0;
    rxCounter.textContent = "0 bytes";
    rxTerminal.innerHTML = "";
  });

  rxExportBtn.addEventListener("click", exportRxLog);

  // ---------------- SPI Master Logic ----------------
  function fillSelect(sel, values, prefix = "GPIO", selected = null) {
    sel.innerHTML = "";
    values.forEach((v) => {
      const opt = document.createElement("option");
      opt.value = String(v);
      opt.textContent = `${prefix}${v}`;
      sel.appendChild(opt);
    });
    if (selected !== null && values.includes(Number(selected))) {
      sel.value = String(selected);
    }
  }

  function populateSpiPinSelects(portVal, selMiso = null, selCs = null, selSck = null, selMosi = null) {
    const pins = SPI_PINS[portVal] || SPI_PINS[0];
    fillSelect(spiCfgMiso, pins.miso, "GPIO", selMiso ?? pins.miso[pins.miso.length - 1]);
    fillSelect(spiCfgMosi, pins.mosi, "GPIO", selMosi ?? pins.mosi[pins.mosi.length - 1]);
    fillSelect(spiCfgSck, pins.sck, "GPIO", selSck ?? pins.sck[pins.sck.length - 1]);
    fillSelect(spiCfgCs, VALID_CS_GPIOS, "GPIO", selCs ?? pins.defaultCs);
    updateSpiPinoutHint();
  }

  function updateSpiPinoutHint() {
    spiPinoutSummary.textContent =
      `SPI${spiCfgPort.value}: MISO=GP${spiCfgMiso.value}, CS=GP${spiCfgCs.value}, ` +
      `SCK=GP${spiCfgSck.value}, MOSI=GP${spiCfgMosi.value}`;
    if (state.activeMode === "spi") {
      updatePinoutVisual();
    }
  }

  function syncSpiModeFromCpolCpha() {
    const modeNum = (Number(spiCfgCpol.value) << 1) | Number(spiCfgCpha.value);
    spiCfgMode.value = String(modeNum);
  }

  function syncCpolCphaFromSpiMode() {
    const modeNum = Number(spiCfgMode.value);
    spiCfgCpol.value = String((modeNum >> 1) & 1);
    spiCfgCpha.value = String(modeNum & 1);
  }

  function updateSpiCsChip(held) {
    spiCsStateChip.textContent = held ? "CS: Held Active" : "CS: Idle";
    spiCsStateChip.style.color = held ? "#ffa657" : "#79c0ff";
  }

  function formatSpiHz(hz) {
    const n = Number(hz);
    if (!n) return "--";
    if (n >= 1000000) return `${(n / 1000000).toFixed(2).replace(/\.00$/, "")} MHz`;
    if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")} kHz`;
    return `${n} Hz`;
  }

  function applySpiConfigToUI(spi) {
    if (!spi) return;
    spiCfgPort.value = String(spi.port);
    populateSpiPinSelects(spi.port, spi.miso, spi.cs, spi.sck, spi.mosi);
    spiCfgCpol.value = String(spi.cpol);
    spiCfgCpha.value = String(spi.cpha);
    syncSpiModeFromCpolCpha();

    const baudStr = String(spi.baud);
    const hasPreset = Array.from(spiCfgBaudPreset.options).some((o) => o.value === baudStr);
    spiCfgBaudPreset.value = hasPreset ? baudStr : "custom";
    spiCfgBaudCustom.value = baudStr;

    spiCfgCsPol.value = spi.cs_act_high ? "1" : "0";
    spiActualBaudBadge.textContent = `Actual: ${formatSpiHz(spi.actual_baud)}`;
    updateSpiCsChip(Boolean(spi.cs_held));
  }

  function updateSpiOpFields() {
    const op = state.spiOp;
    const needsTx = op === "write" || op === "wr" || op === "xfer";
    const needsRead = op === "read" || op === "wr";
    spiTxRow.classList.toggle("hidden", !needsTx);
    spiReadLenRow.classList.toggle("hidden", !needsRead);
    spiDummyRow.classList.toggle("hidden", !needsRead);
  }

  function renderSpiLogEntry(entry) {
    const row = document.createElement("div");
    row.className = "spi-txn-line";

    if (spiTsChk.checked) {
      const ts = document.createElement("span");
      ts.className = "rx-ts";
      ts.textContent = `[${entry.tsLabel}]`;
      row.appendChild(ts);
    }

    const opBadge = document.createElement("span");
    opBadge.className = "spi-op-badge";
    opBadge.textContent = entry.opLabel;
    row.appendChild(opBadge);

    if (entry.txBytes.length > 0) {
      const mosi = document.createElement("span");
      mosi.className = "spi-mosi";
      mosi.textContent = formatSpiBytes("MOSI", entry.txBytes);
      row.appendChild(mosi);
    }

    if (entry.rxBytes.length > 0) {
      const miso = document.createElement("span");
      miso.className = "spi-miso";
      miso.textContent = formatSpiBytes("MISO", entry.rxBytes);
      row.appendChild(miso);
    }

    if (entry.csHeld) {
      const csBadge = document.createElement("span");
      csBadge.className = "err-badge";
      csBadge.textContent = "CS HELD";
      row.appendChild(csBadge);
    }

    spiTerminal.appendChild(row);
    if (spiAutoScrollChk.checked) {
      spiTerminal.scrollTop = spiTerminal.scrollHeight;
    }
  }

  function formatSpiBytes(label, bytes) {
    if (state.spiView === "ascii") {
      return `${label}(${bytes.length}B): ${bytesToAscii(bytes)}`;
    }
    if (state.spiView === "both") {
      return `${label}(${bytes.length}B): ${bytesToHex(bytes)} | ${bytesToAscii(bytes)}`;
    }
    return `${label}(${bytes.length}B): ${bytesToHex(bytes)}`;
  }

  function rerenderAllSpiLogs() {
    spiTerminal.innerHTML = "";
    state.spiLogs.forEach(renderSpiLogEntry);
  }

  async function executeSpiTransfer() {
    if (!state.connected) return;
    const payload = {
      op: state.spiOp,
      format: state.spiFmt,
      tx_data: spiTxInput.value,
      read_len: Number(spiReadLenInput.value) || 1,
      dummy: spiDummySelect.value,
      hold_cs: spiHoldCsChk.checked,
    };

    try {
      const res = await apiJson("/api/spi/transfer", "POST", payload);
      const txBytes = res.tx_hex ? hexToBytes(res.tx_hex) : [];
      const rxBytes = res.rx_hex ? hexToBytes(res.rx_hex) : [];
      const tsMs = (Number(res.ts_us || 0) / 1000).toFixed(3);
      const opMap = { write: "WRITE", read: "READ", wr: "W→R", xfer: "XFER" };

      const entry = {
        tsLabel: `${tsMs} ms`,
        opLabel: opMap[state.spiOp] || state.spiOp.toUpperCase(),
        txBytes,
        rxBytes,
        csHeld: Boolean(res.cs_held),
      };
      state.spiLogs.push(entry);
      if (state.spiLogs.length > 1000) {
        state.spiLogs.shift();
        rerenderAllSpiLogs();
      } else {
        renderSpiLogEntry(entry);
      }
      spiTxCounter.textContent = `${state.spiLogs.length} txns`;
      updateSpiCsChip(Boolean(res.cs_held));
    } catch (err) {
      stopSpiRepeat();
      showToast(err.message);
    }
  }

  function stopSpiRepeat() {
    if (state.spiRepeatTimer) {
      clearInterval(state.spiRepeatTimer);
      state.spiRepeatTimer = null;
    }
    spiRepeatChk.checked = false;
  }

  function startSpiRepeat() {
    stopSpiRepeat();
    const interval = Math.max(50, Number(spiRepeatMs.value) || 1000);
    spiRepeatMs.value = String(interval);
    spiRepeatChk.checked = true;
    executeSpiTransfer();
    state.spiRepeatTimer = setInterval(executeSpiTransfer, interval);
  }

  async function switchProtocolTabUI(targetMode, syncDevice = true) {
    if (targetMode !== "uart" && targetMode !== "spi" && targetMode !== "i2c") return;
    if (syncDevice && state.connected && state.activeMode !== targetMode) {
      try {
        const res = await apiJson("/api/mode", "POST", { mode: targetMode.toUpperCase() });
        if (res.uart) applyUartConfigToUI(res.uart);
        if (res.spi) applySpiConfigToUI(res.spi);
        if (res.i2c) applyI2cConfigToUI(res.i2c);
      } catch (err) {
        showToast(err.message);
        return;
      }
    }

    state.activeMode = targetMode;
    if (targetMode !== "uart") stopRepeat();
    if (targetMode !== "spi") stopSpiRepeat();
    if (targetMode !== "i2c") stopI2cRepeat();
    stopPlotter();

    protocolTabBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === targetMode);
    });

    uartConfigPanel.classList.toggle("hidden", targetMode !== "uart");
    uartIoColumn.classList.toggle("hidden", targetMode !== "uart");
    spiConfigPanel.classList.toggle("hidden", targetMode !== "spi");
    spiIoColumn.classList.toggle("hidden", targetMode !== "spi");
    i2cConfigPanel.classList.toggle("hidden", targetMode !== "i2c");
    i2cIoColumn.classList.toggle("hidden", targetMode !== "i2c");

    document.title = `RP2040 Protocol Tester — ${targetMode.toUpperCase()}`;
    updatePinoutLegend();
    updatePinoutVisual();
    syncPlotterModeUI();
  }

  protocolTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      switchProtocolTabUI(btn.dataset.mode, true);
    });
  });

  spiConfigForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      port: Number(spiCfgPort.value),
      miso: Number(spiCfgMiso.value),
      cs: Number(spiCfgCs.value),
      sck: Number(spiCfgSck.value),
      mosi: Number(spiCfgMosi.value),
      baud: Number(spiCfgBaudCustom.value),
      cpol: Number(spiCfgCpol.value),
      cpha: Number(spiCfgCpha.value),
      cs_act_high: Number(spiCfgCsPol.value),
    };
    try {
      const res = await apiJson("/api/spi/config", "POST", payload);
      applySpiConfigToUI(res.spi);
      showToast("SPI Master settings applied", "info");
    } catch (err) {
      showToast(err.message);
    }
  });

  spiCfgPort.addEventListener("change", () => {
    populateSpiPinSelects(Number(spiCfgPort.value));
  });
  [spiCfgMiso, spiCfgMosi, spiCfgSck, spiCfgCs].forEach((el) => {
    el.addEventListener("change", updateSpiPinoutHint);
  });

  spiCfgMode.addEventListener("change", syncCpolCphaFromSpiMode);
  spiCfgCpol.addEventListener("change", syncSpiModeFromCpolCpha);
  spiCfgCpha.addEventListener("change", syncSpiModeFromCpolCpha);

  spiCfgBaudPreset.addEventListener("change", () => {
    if (spiCfgBaudPreset.value !== "custom") {
      spiCfgBaudCustom.value = spiCfgBaudPreset.value;
    }
  });
  spiCfgBaudCustom.addEventListener("input", () => {
    const val = spiCfgBaudCustom.value;
    const match = Array.from(spiCfgBaudPreset.options).some((o) => o.value === val);
    spiCfgBaudPreset.value = match ? val : "custom";
  });

  spiOpBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      spiOpBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.spiOp = btn.dataset.spiOp;
      updateSpiOpFields();
    });
  });

  spiFmtBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      spiFmtBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.spiFmt = btn.dataset.spiFmt;
      spiTxInput.placeholder =
        state.spiFmt === "hex"
          ? "HEX bytes e.g. 9F or 03 00 00 00 (Enter to execute)..."
          : "ASCII text to clock out on MOSI (Enter to execute)...";
    });
  });

  spiPresetSelect.addEventListener("change", () => {
    const p = spiPresetSelect.value;
    if (!p) return;
    const presets = {
      jedec: { op: "wr", tx: "9F", len: 3 },
      rdsr: { op: "wr", tx: "05", len: 1 },
      wren: { op: "write", tx: "06", len: 1 },
      read4: { op: "wr", tx: "03 00 00 00", len: 16 },
    };
    const sel = presets[p];
    if (!sel) return;
    state.spiOp = sel.op;
    spiOpBtns.forEach((b) => b.classList.toggle("active", b.dataset.spiOp === sel.op));
    state.spiFmt = "hex";
    spiFmtBtns.forEach((b) => b.classList.toggle("active", b.dataset.spiFmt === "hex"));
    spiTxInput.value = sel.tx;
    spiReadLenInput.value = String(sel.len);
    updateSpiOpFields();
  });

  spiExecBtn.addEventListener("click", executeSpiTransfer);
  spiTxInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      executeSpiTransfer();
    }
  });

  spiReleaseCsBtn.addEventListener("click", async () => {
    try {
      const res = await apiJson("/api/spi/cs", "POST", { asserted: false });
      spiHoldCsChk.checked = false;
      updateSpiCsChip(Boolean(res.cs_held));
      showToast("SPI CS released", "info");
    } catch (err) {
      showToast(err.message);
    }
  });

  spiRepeatChk.addEventListener("change", () => {
    if (spiRepeatChk.checked) {
      startSpiRepeat();
    } else {
      stopSpiRepeat();
    }
  });

  spiViewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      spiViewBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.spiView = btn.dataset.spiView;
      rerenderAllSpiLogs();
    });
  });

  spiTsChk.addEventListener("change", rerenderAllSpiLogs);

  spiClearBtn.addEventListener("click", () => {
    state.spiLogs = [];
    spiTxCounter.textContent = "0 txns";
    spiTerminal.innerHTML = "";
  });

  spiExportBtn.addEventListener("click", () => {
    const lines = state.spiLogs.map((e) => {
      const mosi = e.txBytes.length ? `MOSI=${bytesToHex(e.txBytes)}` : "";
      const miso = e.rxBytes.length ? `MISO=${bytesToHex(e.rxBytes)}` : "";
      return `[${e.tsLabel}] ${e.opLabel} ${[mosi, miso].filter(Boolean).join(" ")}`;
    });
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `spi_log_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // ---------------- I2C Master & Scanner Logic ----------------
  function populateI2cPinSelects(portVal, selSda = null, selScl = null) {
    const pins = I2C_PINS[portVal] || I2C_PINS[0];
    fillSelect(i2cCfgSda, pins.sda, "GPIO", selSda ?? (portVal === 0 ? 8 : 2));
    fillSelect(i2cCfgScl, pins.scl, "GPIO", selScl ?? (portVal === 0 ? 9 : 3));
    updateI2cPinoutHint();
  }

  function updateI2cPinoutHint() {
    i2cPinoutSummary.textContent =
      `I2C${i2cCfgPort.value}: SDA=GP${i2cCfgSda.value}, SCL=GP${i2cCfgScl.value}`;
    if (state.activeMode === "i2c") {
      updatePinoutVisual();
    }
  }

  function applyI2cConfigToUI(i2c) {
    if (!i2c) return;
    i2cCfgPort.value = String(i2c.port);
    populateI2cPinSelects(i2c.port, i2c.sda, i2c.scl);

    const baudStr = String(i2c.baud);
    const hasPreset = Array.from(i2cCfgBaudPreset.options).some((o) => o.value === baudStr);
    i2cCfgBaudPreset.value = hasPreset ? baudStr : "custom";
    i2cCfgBaudCustom.value = baudStr;

    i2cCfgPullups.value = i2c.pullups ? "1" : "0";
    i2cActualBaudBadge.textContent = `Actual: ${formatSpiHz(i2c.actual_baud)}`;
  }

  function updateI2cOpFields() {
    const op = state.i2cOp;
    const needsTx = op === "write" || op === "wr";
    const needsRead = op === "read" || op === "wr";
    i2cTxRow.classList.toggle("hidden", !needsTx);
    i2cReadLenRow.classList.toggle("hidden", !needsRead);
    i2cNostopLabel.classList.toggle("hidden", op === "wr");
  }

  function formatI2cBytes(label, bytes) {
    if (state.i2cView === "ascii") {
      return `${label}(${bytes.length}B): ${bytesToAscii(bytes)}`;
    }
    if (state.i2cView === "both") {
      return `${label}(${bytes.length}B): ${bytesToHex(bytes)} | ${bytesToAscii(bytes)}`;
    }
    return `${label}(${bytes.length}B): ${bytesToHex(bytes)}`;
  }

  function renderI2cLogEntry(entry) {
    const row = document.createElement("div");
    row.className = "spi-txn-line";

    if (i2cTsChk.checked) {
      const ts = document.createElement("span");
      ts.className = "rx-ts";
      ts.textContent = `[${entry.tsLabel}]`;
      row.appendChild(ts);
    }

    const opBadge = document.createElement("span");
    opBadge.className = "spi-op-badge";
    opBadge.textContent = `${entry.opLabel} 0x${entry.addr}`;
    row.appendChild(opBadge);

    if (entry.txBytes.length > 0) {
      const txEl = document.createElement("span");
      txEl.className = "spi-mosi";
      txEl.textContent = formatI2cBytes("TX", entry.txBytes);
      row.appendChild(txEl);
    }

    if (entry.rxBytes.length > 0) {
      const rxEl = document.createElement("span");
      rxEl.className = "spi-miso";
      rxEl.textContent = formatI2cBytes("RX", entry.rxBytes);
      row.appendChild(rxEl);
    }

    i2cTerminal.appendChild(row);
    if (i2cAutoScrollChk.checked) {
      i2cTerminal.scrollTop = i2cTerminal.scrollHeight;
    }
  }

  function rerenderAllI2cLogs() {
    i2cTerminal.innerHTML = "";
    state.i2cLogs.forEach(renderI2cLogEntry);
  }

  async function scanI2cBus() {
    if (!state.connected) return;
    i2cScanBtn.disabled = true;
    i2cBusStatus.textContent = "Scanning...";
    try {
      const res = await apiJson("/api/i2c/scan", "POST");
      const addrs = res.addrs || [];
      const sdaOk = res.sda_idle ? "HIGH" : "LOW!";
      const sclOk = res.scl_idle ? "HIGH" : "LOW!";
      i2cBusStatus.textContent = `SDA:${sdaOk} SCL:${sclOk} | Found: ${addrs.length}`;
      i2cBusStatus.style.color = res.sda_idle && res.scl_idle ? "#7ee787" : "#ffa198";

      i2cScanResults.innerHTML = "";
      if (addrs.length === 0) {
        const msg = document.createElement("span");
        msg.className = "scan-placeholder";
        msg.textContent =
          res.sda_idle && res.scl_idle
            ? "No I2C devices responded (0x08–0x77). Check wiring & power."
            : "Bus line(s) stuck LOW — check SDA/SCL wiring and pull-up resistors.";
        i2cScanResults.appendChild(msg);
      } else {
        addrs.forEach((hexAddr) => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "scan-addr-chip";
          chip.textContent = `0x${hexAddr}`;
          chip.title = `Click to target 0x${hexAddr}`;
          chip.addEventListener("click", () => {
            i2cAddrInput.value = `0x${hexAddr}`;
            showToast(`Target I2C address set to 0x${hexAddr}`, "info");
          });
          i2cScanResults.appendChild(chip);
        });
        i2cAddrInput.value = `0x${addrs[0]}`;
      }
    } catch (err) {
      i2cBusStatus.textContent = "Scan error";
      showToast(err.message);
    } finally {
      i2cScanBtn.disabled = !state.connected;
    }
  }

  async function executeI2cTransfer() {
    if (!state.connected) return;
    const payload = {
      op: state.i2cOp,
      format: state.i2cFmt,
      addr: i2cAddrInput.value,
      tx_data: i2cTxInput.value,
      read_len: Number(i2cReadLenInput.value) || 1,
      nostop: i2cNostopChk.checked,
    };

    try {
      const res = await apiJson("/api/i2c/transfer", "POST", payload);
      const txBytes = res.tx_hex ? hexToBytes(res.tx_hex) : [];
      const rxBytes = res.rx_hex ? hexToBytes(res.rx_hex) : [];
      const tsMs = (Number(res.ts_us || 0) / 1000).toFixed(3);
      const opMap = { write: "W", read: "R", wr: "W→R" };

      const entry = {
        tsLabel: `${tsMs} ms`,
        opLabel: opMap[state.i2cOp] || state.i2cOp.toUpperCase(),
        addr: res.addr || "00",
        txBytes,
        rxBytes,
      };
      state.i2cLogs.push(entry);
      if (state.i2cLogs.length > 1000) {
        state.i2cLogs.shift();
        rerenderAllI2cLogs();
      } else {
        renderI2cLogEntry(entry);
      }
      i2cTxCounter.textContent = `${state.i2cLogs.length} txns`;
    } catch (err) {
      stopI2cRepeat();
      showToast(err.message);
    }
  }

  function stopI2cRepeat() {
    if (state.i2cRepeatTimer) {
      clearInterval(state.i2cRepeatTimer);
      state.i2cRepeatTimer = null;
    }
    i2cRepeatChk.checked = false;
  }

  function startI2cRepeat() {
    stopI2cRepeat();
    const interval = Math.max(50, Number(i2cRepeatMs.value) || 500);
    i2cRepeatMs.value = String(interval);
    i2cRepeatChk.checked = true;
    executeI2cTransfer();
    state.i2cRepeatTimer = setInterval(executeI2cTransfer, interval);
  }

  i2cConfigForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      port: Number(i2cCfgPort.value),
      sda: Number(i2cCfgSda.value),
      scl: Number(i2cCfgScl.value),
      baud: Number(i2cCfgBaudCustom.value),
      pullups: Number(i2cCfgPullups.value) === 1,
    };
    try {
      const res = await apiJson("/api/i2c/config", "POST", payload);
      applyI2cConfigToUI(res.i2c);
      showToast("I2C Master settings applied", "info");
    } catch (err) {
      showToast(err.message);
    }
  });

  i2cCfgPort.addEventListener("change", () => {
    populateI2cPinSelects(Number(i2cCfgPort.value));
  });
  [i2cCfgSda, i2cCfgScl].forEach((el) => {
    el.addEventListener("change", updateI2cPinoutHint);
  });

  i2cCfgBaudPreset.addEventListener("change", () => {
    if (i2cCfgBaudPreset.value !== "custom") {
      i2cCfgBaudCustom.value = i2cCfgBaudPreset.value;
    }
  });
  i2cCfgBaudCustom.addEventListener("input", () => {
    const val = i2cCfgBaudCustom.value;
    const match = Array.from(i2cCfgBaudPreset.options).some((o) => o.value === val);
    i2cCfgBaudPreset.value = match ? val : "custom";
  });

  i2cScanBtn.addEventListener("click", scanI2cBus);

  i2cOpBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      i2cOpBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.i2cOp = btn.dataset.i2cOp;
      updateI2cOpFields();
    });
  });

  i2cFmtBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      i2cFmtBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.i2cFmt = btn.dataset.i2cFmt;
      i2cTxInput.placeholder =
        state.i2cFmt === "hex"
          ? "HEX bytes e.g. 00 or 06 01 (Enter to execute)..."
          : "ASCII text to transmit over I2C (Enter to execute)...";
    });
  });

  i2cPresetSelect.addEventListener("change", () => {
    const p = i2cPresetSelect.value;
    if (!p) return;
    const presets = {
      icm_whoami: { op: "wr", tx: "00", len: 1 },
      icm_pwrmgmt: { op: "wr", tx: "06", len: 1 },
      icm_wake: { op: "write", tx: "06 01", len: 1 },
      icm_burst: { op: "wr", tx: "2D", len: 14 },
    };
    const sel = presets[p];
    if (!sel) return;
    state.i2cOp = sel.op;
    i2cOpBtns.forEach((b) => b.classList.toggle("active", b.dataset.i2cOp === sel.op));
    state.i2cFmt = "hex";
    i2cFmtBtns.forEach((b) => b.classList.toggle("active", b.dataset.i2cFmt === "hex"));
    i2cTxInput.value = sel.tx;
    i2cReadLenInput.value = String(sel.len);
    updateI2cOpFields();
  });

  i2cExecBtn.addEventListener("click", executeI2cTransfer);
  i2cTxInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      executeI2cTransfer();
    }
  });

  i2cRepeatChk.addEventListener("change", () => {
    if (i2cRepeatChk.checked) {
      startI2cRepeat();
    } else {
      stopI2cRepeat();
    }
  });

  i2cViewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      i2cViewBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.i2cView = btn.dataset.i2cView;
      rerenderAllI2cLogs();
    });
  });

  i2cTsChk.addEventListener("change", rerenderAllI2cLogs);

  i2cClearBtn.addEventListener("click", () => {
    state.i2cLogs = [];
    i2cTxCounter.textContent = "0 txns";
    i2cTerminal.innerHTML = "";
  });

  i2cExportBtn.addEventListener("click", () => {
    const lines = state.i2cLogs.map((e) => {
      const tx = e.txBytes.length ? `TX=${bytesToHex(e.txBytes)}` : "";
      const rx = e.rxBytes.length ? `RX=${bytesToHex(e.rxBytes)}` : "";
      return `[${e.tsLabel}] ${e.opLabel} 0x${e.addr} ${[tx, rx].filter(Boolean).join(" ")}`;
    });
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `i2c_log_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // ---------------- Live Data Plotter Logic ----------------
  const PLOT_COLORS = ["#58a6ff", "#3fb950", "#f0883e", "#bc8cff", "#f2cc60", "#ff7b72"];
  const plotBc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("rp2040_plotter") : null;

  function broadcastPlot(msg) {
    if (plotBc) {
      plotBc.postMessage(msg);
    }
  }

  if (plotBc) {
    plotBc.onmessage = (e) => {
      const msg = e.data || {};
      if (msg.type === "request_sync") {
        broadcastPlot({
          type: "sync",
          mode: state.activeMode,
          samples: state.plotSamples,
          windowSize: Math.min(1000, Math.max(20, Number(plotWindow.value) || 100)),
          rangeMode: plotRangeMode.value,
          scaleMode: plotScaleMode.value,
          units: getPlotUnits(),
        });
      } else if (msg.type === "clear_from_popout") {
        state.plotSamples = [];
        state.plotUartBuf = "";
        plotSampleCount.textContent = "0 samples";
        plotLegend.innerHTML = "";
        drawPlot();
      }
    };
  }

  function syncPlotterModeUI() {
    const mode = state.activeMode;
    plotModeBadge.textContent = mode.toUpperCase();
    plotI2cAddrRow.classList.toggle("hidden", mode !== "i2c");
    plotInitHexRow.classList.toggle("hidden", mode === "uart");
    plotReadLenRow.classList.toggle("hidden", mode === "uart");
    if (mode === "uart" && plotPreset.value === "custom") {
      plotParser.value = "ascii";
    } else if (mode !== "uart" && plotPreset.value === "custom" && plotParser.value === "ascii" && !plotPollCmd.value) {
      plotParser.value = "binary";
    }
    updatePlotParserUI();
    broadcastPlot({ type: "mode", mode });
    drawPlot();
  }

  function updatePlotParserUI() {
    plotBinOpts.classList.toggle("hidden", plotParser.value !== "binary");
  }

  function decodeBinaryFrame(bytes) {
    const type = plotType.value;
    const little = plotEndian.value === "little";
    const offset = Math.max(0, Number(plotOffset.value) || 0);
    const channels = Math.min(6, Math.max(1, Number(plotChannels.value) || 1));
    const scale = Number(plotScale.value) || 1;
    const strideMap = {
      uint8: 1, int8: 1,
      uint16: 2, int16: 2,
      uint24: 3, int24: 3,
      uint32: 4, int32: 4, float32: 4,
    };
    const stride = strideMap[type] || 2;
    const u8 = new Uint8Array(bytes);
    const dv = new DataView(u8.buffer);
    const out = [];

    for (let ch = 0; ch < channels; ch++) {
      const pos = offset + ch * stride;
      if (pos + stride > u8.length) break;
      let val = 0;
      if (type === "uint8") {
        val = dv.getUint8(pos);
      } else if (type === "int8") {
        val = dv.getInt8(pos);
      } else if (type === "uint16") {
        val = dv.getUint16(pos, little);
      } else if (type === "int16") {
        val = dv.getInt16(pos, little);
      } else if (type === "uint24" || type === "int24") {
        const b0 = u8[pos], b1 = u8[pos + 1], b2 = u8[pos + 2];
        let raw = little ? (b0 | (b1 << 8) | (b2 << 16)) : ((b0 << 16) | (b1 << 8) | b2);
        if (type === "int24" && (raw & 0x800000)) {
          raw -= 0x1000000;
        }
        val = raw;
      } else if (type === "uint32") {
        val = dv.getUint32(pos, little);
      } else if (type === "int32") {
        val = dv.getInt32(pos, little);
      } else if (type === "float32") {
        val = dv.getFloat32(pos, little);
      }
      if (Number.isFinite(val)) {
        out.push(val * scale);
      }
    }
    return out;
  }

  function decodeAsciiNumbers(text) {
    const matches = text.match(/-?\d+(?:\.\d+)?/g);
    if (!matches) return [];
    return matches.slice(0, 6).map(Number).filter(Number.isFinite);
  }

  function updatePlotCountLabel() {
    const total = state.plotSamples.length;
    if (plotRangeMode.value === "window") {
      const win = Math.min(1000, Math.max(20, Number(plotWindow.value) || 100));
      const shown = Math.min(total, win);
      plotSampleCount.textContent = total > win ? `${shown} / ${total} samples` : `${total} samples`;
    } else {
      plotSampleCount.textContent = `${total} samples (All)`;
    }
  }

  function getVisiblePlotSamples() {
    if (plotRangeMode.value === "all") {
      return state.plotSamples;
    }
    const win = Math.min(1000, Math.max(20, Number(plotWindow.value) || 100));
    return state.plotSamples.length > win ? state.plotSamples.slice(-win) : state.plotSamples;
  }

  function getPlotUnits() {
    return plotUnits.value
      .split(",")
      .map((u) => u.trim());
  }

  function splitTopLevelCommas(str) {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "(" || ch === "[") depth++;
      else if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
      else if (ch === "," && depth === 0) {
        parts.push(str.slice(start, i).trim());
        start = i + 1;
      }
    }
    parts.push(str.slice(start).trim());
    return parts.filter(Boolean);
  }

  function compilePlotExpressions(exprStr) {
    const trimmed = exprStr.trim();
    if (!trimmed) return null;
    const exprs = splitTopLevelCommas(trimmed);
    if (exprs.length === 0) return null;
    const fns = exprs.slice(0, 6).map((ex) => {
      return new Function(
        "ch0", "ch1", "ch2", "ch3", "ch4", "ch5", "b",
        "abs", "sqrt", "pow", "sin", "cos", "log", "min", "max", "round", "floor", "ceil", "PI",
        `"use strict"; return (${ex});`
      );
    });
    return (chVals, rawBytes) => {
      const c = [
        chVals[0] ?? 0, chVals[1] ?? 0, chVals[2] ?? 0,
        chVals[3] ?? 0, chVals[4] ?? 0, chVals[5] ?? 0,
      ];
      return fns.map((fn) => {
        const res = Number(fn(
          c[0], c[1], c[2], c[3], c[4], c[5], rawBytes || [],
          Math.abs, Math.sqrt, Math.pow, Math.sin, Math.cos, Math.log,
          Math.min, Math.max, Math.round, Math.floor, Math.ceil, Math.PI
        ));
        return Number.isFinite(res) ? res : 0;
      });
    };
  }

  function refreshPlotEvaluator(showErrors = true) {
    try {
      state.plotEvaluator = compilePlotExpressions(plotExpr.value);
      return true;
    } catch (err) {
      state.plotEvaluator = null;
      if (showErrors) {
        showToast(`Invalid math expression: ${err.message}`);
      }
      return false;
    }
  }

  function pushPlotSample(values, rawBytes = []) {
    let finalValues = values;
    if (state.plotEvaluator) {
      try {
        finalValues = state.plotEvaluator(values || [], rawBytes);
      } catch (err) {
        showToast(`Math eval error: ${err.message}`);
        stopPlotter();
        return;
      }
    }
    if (!finalValues || finalValues.length === 0) return;
    const win = Math.min(1000, Math.max(20, Number(plotWindow.value) || 100));
    const nowLabel = new Date().toLocaleTimeString("en-GB", { hour12: false, fractionalSecondDigits: 3 });
    const sample = { tsLabel: nowLabel, values: finalValues };
    const units = getPlotUnits();
    state.plotSamples.push(sample);
    if (state.plotSamples.length > 50000) {
      state.plotSamples.shift();
    }
    updatePlotCountLabel();
    renderPlotLegend(finalValues);
    drawPlot();
    broadcastPlot({ type: "sample", mode: state.activeMode, sample, windowSize: win, units });
  }

  function renderPlotLegend(latestValues) {
    plotLegend.innerHTML = "";
    if (!latestValues || latestValues.length === 0) return;
    const units = getPlotUnits();
    latestValues.forEach((v, idx) => {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "plot-ch-pill" + (state.plotHiddenCh.has(idx) ? " muted" : "");
      pill.title = "Click to show/hide channel";
      const color = PLOT_COLORS[idx % PLOT_COLORS.length];
      const formatted = Math.abs(v) >= 1000 || Number.isInteger(v) ? v.toFixed(0) : v.toFixed(3);
      const unitStr = units[idx] ? ` ${units[idx]}` : "";
      pill.innerHTML = `<i class="plot-ch-dot" style="background:${color}"></i>CH${idx}: ${formatted}${unitStr}`;
      pill.addEventListener("click", () => {
        if (state.plotHiddenCh.has(idx)) state.plotHiddenCh.delete(idx);
        else state.plotHiddenCh.add(idx);
        renderPlotLegend(latestValues);
        drawPlot();
      });
      plotLegend.appendChild(pill);
    });
  }

  function fmtPlotAxis(v) {
    if (Math.abs(v) >= 1000) return v.toFixed(0);
    if (Math.abs(v) >= 10) return v.toFixed(1);
    return v.toFixed(2);
  }

  function drawPlot() {
    if (!plotCanvas || plotterPanel.classList.contains("collapsed")) return;
    const dpr = window.devicePixelRatio || 1;
    const w = plotCanvas.clientWidth;
    const h = plotCanvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    if (plotCanvas.width !== Math.floor(w * dpr) || plotCanvas.height !== Math.floor(h * dpr)) {
      plotCanvas.width = Math.floor(w * dpr);
      plotCanvas.height = Math.floor(h * dpr);
    }
    const ctx = plotCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const visibleSamples = getVisiblePlotSamples();
    if (visibleSamples.length === 0) {
      ctx.fillStyle = "#8b949e";
      ctx.font = '12px "Segoe UI", sans-serif';
      ctx.fillText("Configure command & parser above, then click Start Plot", 16, h / 2);
      return;
    }

    let maxCh = 0;
    visibleSamples.forEach((s) => {
      maxCh = Math.max(maxCh, s.values.length);
    });
    const visibleChs = [];
    for (let ch = 0; ch < maxCh; ch++) {
      if (!state.plotHiddenCh.has(ch)) visibleChs.push(ch);
    }
    if (visibleChs.length === 0) {
      ctx.fillStyle = "#8b949e";
      ctx.font = '12px "Segoe UI", sans-serif';
      ctx.fillText("All channels hidden — click a CH pill above to show", 16, h / 2);
      return;
    }

    const n = visibleSamples.length;
    const padL = 62, padR = 12;
    const gw = Math.max(10, w - padL - padR);
    const xStep = n > 1 ? gw / (n - 1) : gw;
    const drawStride = Math.max(1, Math.floor(n / (gw * 2)));

    if (plotScaleMode.value === "stacked") {
      const laneGap = 6;
      const laneH = Math.max(24, (h - laneGap * (visibleChs.length + 1)) / visibleChs.length);
      visibleChs.forEach((ch, laneIdx) => {
        const top = laneGap + laneIdx * (laneH + laneGap);
        let minV = Infinity, maxV = -Infinity;
        for (let i = 0; i < n; i++) {
          const v = visibleSamples[i].values[ch];
          if (v === undefined) continue;
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
        if (!Number.isFinite(minV)) return;
        if (minV === maxV) {
          minV -= 1;
          maxV += 1;
        } else {
          const span = maxV - minV;
          minV -= span * 0.1;
          maxV += span * 0.1;
        }

        ctx.strokeStyle = "#1f2733";
        ctx.lineWidth = 1;
        ctx.strokeRect(padL, top, gw, laneH);
        ctx.beginPath();
        ctx.moveTo(padL, top + laneH / 2);
        ctx.lineTo(padL + gw, top + laneH / 2);
        ctx.stroke();

        const color = PLOT_COLORS[ch % PLOT_COLORS.length];
        ctx.fillStyle = color;
        ctx.font = '10px "Cascadia Code", Consolas, monospace';
        ctx.fillText(`CH${ch}`, 4, top + laneH / 2 + 3);
        ctx.fillStyle = "#8b949e";
        ctx.fillText(fmtPlotAxis(maxV), 4, top + 10);
        ctx.fillText(fmtPlotAxis(minV), 4, top + laneH - 2);

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < n; i += drawStride) {
          const v = visibleSamples[i].values[ch];
          if (v === undefined) continue;
          const x = padL + (n > 1 ? i * xStep : gw / 2);
          const y = top + laneH - ((v - minV) / (maxV - minV)) * laneH;
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      });
      return;
    }

    const padT = 12, padB = 16;
    const gh = Math.max(10, h - padT - padB);
    ctx.strokeStyle = "#1f2733";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (gh * i) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + gw, y);
      ctx.stroke();
    }

    let minV = Infinity, maxV = -Infinity;
    visibleSamples.forEach((s) => {
      visibleChs.forEach((ch) => {
        const v = s.values[ch];
        if (v === undefined) return;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      });
    });
    if (!Number.isFinite(minV) || !Number.isFinite(maxV)) return;
    if (minV === maxV) {
      minV -= 1;
      maxV += 1;
    } else {
      const span = maxV - minV;
      minV -= span * 0.08;
      maxV += span * 0.08;
    }

    ctx.fillStyle = "#8b949e";
    ctx.font = '10px "Cascadia Code", Consolas, monospace';
    ctx.fillText(fmtPlotAxis(maxV), 4, padT + 9);
    ctx.fillText(fmtPlotAxis((maxV + minV) / 2), 4, padT + gh / 2 + 3);
    ctx.fillText(fmtPlotAxis(minV), 4, padT + gh);

    visibleChs.forEach((ch) => {
      ctx.strokeStyle = PLOT_COLORS[ch % PLOT_COLORS.length];
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < n; i += drawStride) {
        const v = visibleSamples[i].values[ch];
        if (v === undefined) continue;
        const x = padL + (n > 1 ? i * xStep : gw / 2);
        const y = padT + gh - ((v - minV) / (maxV - minV)) * gh;
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    });
  }

  function feedPlotterFromUartRx(bytes) {
    if (plotParser.value === "binary") {
      const vals = decodeBinaryFrame(bytes);
      pushPlotSample(vals, bytes);
      return;
    }
    state.plotUartBuf += bytes.map((b) => (b === 13 ? "\n" : String.fromCharCode(b))).join("");
    const lines = state.plotUartBuf.split("\n");
    state.plotUartBuf = lines.pop() || "";
    lines.forEach((ln) => {
      const vals = decodeAsciiNumbers(ln);
      if (vals.length > 0 || state.plotEvaluator) pushPlotSample(vals, bytes);
    });
  }

  async function pollPlotOnce() {
    if (!state.plotRunning || !state.connected || state.plotBusy) return;
    state.plotBusy = true;
    try {
      const mode = state.activeMode;
      if (mode === "uart") {
        const cmd = plotPollCmd.value.trim();
        if (cmd) {
          await apiJson("/api/uart/tx", "POST", {
            mode: plotParser.value === "binary" ? "hex" : "ascii",
            data: cmd,
            line_ending: plotParser.value === "binary" ? "none" : "lf",
          });
        }
      } else if (mode === "spi") {
        const tx = plotPollCmd.value.trim();
        const readLen = Math.min(256, Math.max(1, Number(plotReadLen.value) || 1));
        const res = await apiJson("/api/spi/transfer", "POST", {
          op: tx ? "wr" : "read",
          format: "hex",
          tx_data: tx,
          read_len: readLen,
          dummy: "0x00",
          hold_cs: false,
        });
        if (res.rx_hex) {
          const bytes = hexToBytes(res.rx_hex);
          const vals = plotParser.value === "binary"
            ? decodeBinaryFrame(bytes)
            : decodeAsciiNumbers(bytesToAscii(bytes));
          pushPlotSample(vals, bytes);
        }
      } else if (mode === "i2c") {
        const tx = plotPollCmd.value.trim();
        const readLen = Math.min(256, Math.max(1, Number(plotReadLen.value) || 1));
        const res = await apiJson("/api/i2c/transfer", "POST", {
          op: tx ? "wr" : "read",
          format: "hex",
          addr: plotI2cAddr.value.trim(),
          tx_data: tx,
          read_len: readLen,
          nostop: false,
        });
        if (res.rx_hex) {
          const bytes = hexToBytes(res.rx_hex);
          const vals = plotParser.value === "binary"
            ? decodeBinaryFrame(bytes)
            : decodeAsciiNumbers(bytesToAscii(bytes));
          pushPlotSample(vals, bytes);
        }
      }
    } catch (err) {
      stopPlotter();
      showToast(`Plotter stopped: ${err.message}`);
    } finally {
      state.plotBusy = false;
    }
  }

  async function startPlotter() {
    if (!state.connected) return;
    if (!refreshPlotEvaluator(true)) return;
    stopPlotter();
    state.plotUartBuf = "";

    const mode = state.activeMode;
    try {
      if (mode === "uart" && !state.rxEnabled) {
        const rxRes = await apiJson("/api/uart/rx", "POST", { enabled: true });
        setRxEnabledUI(Boolean(rxRes.rx_en));
      } else if (mode === "spi" && plotInitHex.value.trim()) {
        await apiJson("/api/spi/transfer", "POST", {
          op: "write",
          format: "hex",
          tx_data: plotInitHex.value.trim(),
          hold_cs: false,
        });
      } else if (mode === "i2c" && plotInitHex.value.trim()) {
        await apiJson("/api/i2c/transfer", "POST", {
          op: "write",
          format: "hex",
          addr: plotI2cAddr.value.trim(),
          tx_data: plotInitHex.value.trim(),
          nostop: false,
        });
      }
    } catch (err) {
      showToast(`Plotter init failed: ${err.message}`);
      return;
    }

    state.plotRunning = true;
    plotToggleBtn.textContent = "Stop Plot";
    plotToggleBtn.className = "btn btn-danger";

    const interval = Math.max(50, Number(plotIntervalMs.value) || 100);
    plotIntervalMs.value = String(interval);

    if (mode !== "uart" || plotPollCmd.value.trim()) {
      pollPlotOnce();
      state.plotTimer = setInterval(pollPlotOnce, interval);
    }
  }

  function stopPlotter() {
    if (state.plotTimer) {
      clearInterval(state.plotTimer);
      state.plotTimer = null;
    }
    state.plotRunning = false;
    state.plotBusy = false;
    plotToggleBtn.textContent = "Start Plot";
    plotToggleBtn.className = "btn btn-success";
  }

  plotToggleBtn.addEventListener("click", () => {
    if (state.plotRunning) {
      stopPlotter();
    } else {
      startPlotter();
    }
  });

  plotClearBtn.addEventListener("click", () => {
    state.plotSamples = [];
    state.plotUartBuf = "";
    plotSampleCount.textContent = "0 samples";
    plotLegend.innerHTML = "";
    drawPlot();
    broadcastPlot({ type: "clear" });
  });

  plotRangeMode.addEventListener("change", () => {
    updatePlotCountLabel();
    drawPlot();
  });

  plotWindow.addEventListener("input", () => {
    updatePlotCountLabel();
    drawPlot();
  });

  plotScaleMode.addEventListener("change", drawPlot);

  plotPopoutBtn.addEventListener("click", () => {
    const win = window.open("/plotter", "rp2040_plotter_win", "width=1100,height=680");
    if (!win) {
      showToast("Pop-up blocked — allow pop-ups for 127.0.0.1:5000");
    }
  });

  function setPlotFullscreen(on) {
    plotterPanel.classList.toggle("fullscreen", on);
    if (on) {
      plotterPanel.classList.remove("collapsed");
      plotCollapseBtn.textContent = "Collapse";
    }
    plotFullscreenBtn.textContent = on ? "Exit Fullscreen" : "Fullscreen";
    drawPlot();
  }

  plotFullscreenBtn.addEventListener("click", () => {
    setPlotFullscreen(!plotterPanel.classList.contains("fullscreen"));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && plotterPanel.classList.contains("fullscreen")) {
      setPlotFullscreen(false);
    }
  });

  plotExportBtn.addEventListener("click", () => {
    if (state.plotSamples.length === 0) return;
    const maxCh = Math.max(...state.plotSamples.map((s) => s.values.length));
    const units = getPlotUnits();
    const header = [
      "timestamp",
      ...Array.from({ length: maxCh }, (_, i) => (units[i] ? `CH${i} (${units[i]})` : `CH${i}`)),
    ].join(",");
    const rows = state.plotSamples.map((s) => [s.tsLabel, ...s.values].join(","));
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `plot_${state.activeMode}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  plotExpr.addEventListener("change", () => refreshPlotEvaluator(true));
  plotUnits.addEventListener("input", () => {
    if (state.plotSamples.length > 0) {
      renderPlotLegend(state.plotSamples[state.plotSamples.length - 1].values);
    }
    broadcastPlot({ type: "units", units: getPlotUnits() });
  });

  plotCollapseBtn.addEventListener("click", () => {
    const collapsed = plotterPanel.classList.toggle("collapsed");
    plotCollapseBtn.textContent = collapsed ? "Expand" : "Collapse";
    if (!collapsed) drawPlot();
  });

  plotParser.addEventListener("change", updatePlotParserUI);

  plotPreset.addEventListener("change", () => {
    const p = plotPreset.value;
    if (p === "custom") return;
    const presets = {
      dps310_spi: { init: "08 07", poll: "80", len: 6, parser: "binary", type: "int24", endian: "big", off: 0, ch: 2, scale: 1, expr: "", units: "raw P, raw T" },
      dps310_i2c: { addr: "0x77", init: "08 07", poll: "00", len: 6, parser: "binary", type: "int24", endian: "big", off: 0, ch: 2, scale: 1, expr: "", units: "raw P, raw T" },
      icm_spi: { init: "06 01", poll: "AD", len: 6, parser: "binary", type: "int16", endian: "big", off: 0, ch: 3, scale: 1, expr: "ch0/16384, ch1/16384, ch2/16384", units: "g, g, g" },
      icm_i2c: { addr: "0x69", init: "06 01", poll: "2D", len: 6, parser: "binary", type: "int16", endian: "big", off: 0, ch: 3, scale: 1, expr: "ch0/16384, ch1/16384, ch2/16384", units: "g, g, g" },
      uart_ascii: { init: "", poll: "", len: 1, parser: "ascii", type: "int16", endian: "big", off: 0, ch: 2, scale: 1, expr: "", units: "" },
    };
    const cfg = presets[p];
    if (!cfg) return;
    if (cfg.addr) plotI2cAddr.value = cfg.addr;
    plotInitHex.value = cfg.init;
    plotPollCmd.value = cfg.poll;
    plotReadLen.value = String(cfg.len);
    plotParser.value = cfg.parser;
    plotType.value = cfg.type;
    plotEndian.value = cfg.endian;
    plotOffset.value = String(cfg.off);
    plotChannels.value = String(cfg.ch);
    plotScale.value = String(cfg.scale);
    plotExpr.value = cfg.expr || "";
    plotUnits.value = cfg.units || "";
    refreshPlotEvaluator(false);
    updatePlotParserUI();
  });

  window.addEventListener("resize", drawPlot);

  // Init
  renderPicoPinout();
  populatePinSelects(1, 4, 5);
  populateSpiPinSelects(0, 16, 17, 18, 19);
  populateI2cPinSelects(0, 8, 9);
  updateSpiOpFields();
  updateI2cOpFields();
  updatePinoutLegend();
  syncPlotterModeUI();
  refreshPorts();
  initSSE();
})();
