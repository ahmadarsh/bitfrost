(() => {
  const sendIpc = (obj) => {
    if (window.ipc) {
      window.ipc.postMessage(JSON.stringify(obj));
    }
  };

  const UART_PINS = { 0: { tx: [0, 12, 16], rx: [1, 13, 17] }, 1: { tx: [4, 8], rx: [5, 9] } };
  const SPI_PINS = { 0: { miso: [0, 4, 16], sck: [2, 6, 18], mosi: [3, 7, 19] }, 1: { miso: [8, 12], sck: [10, 14], mosi: [11, 15] } };
  const I2C_PINS = { 0: { sda: [0, 4, 8, 12, 16, 20], scl: [1, 5, 9, 13, 17, 21] }, 1: { sda: [2, 6, 10, 14, 18, 26], scl: [3, 7, 11, 15, 19, 27] } };
  const VALID_CS_GPIOS = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,26,27,28];

  const PICO_LEFT = [
    { pin: 1, name: "GP0", type: "gpio", gpio: 0, alt: "UART0 TX | I2C0 SDA | SPI0 MISO" },
    { pin: 2, name: "GP1", type: "gpio", gpio: 1, alt: "UART0 RX | I2C0 SCL | SPI0 CSn" },
    { pin: 3, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 4, name: "GP2", type: "gpio", gpio: 2, alt: "I2C1 SDA | SPI0 SCK" },
    { pin: 5, name: "GP3", type: "gpio", gpio: 3, alt: "I2C1 SCL | SPI0 MOSI" },
    { pin: 6, name: "GP4", type: "gpio", gpio: 4, alt: "UART1 TX | I2C0 SDA | SPI0 MISO" },
    { pin: 7, name: "GP5", type: "gpio", gpio: 5, alt: "UART1 RX | I2C0 SCL | SPI0 CSn" },
    { pin: 8, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 9, name: "GP6", type: "gpio", gpio: 6, alt: "I2C1 SDA | SPI0 SCK" },
    { pin: 10, name: "GP7", type: "gpio", gpio: 7, alt: "I2C1 SCL | SPI0 MOSI" },
    { pin: 11, name: "GP8", type: "gpio", gpio: 8, alt: "UART1 TX | I2C0 SDA | SPI1 MISO" },
    { pin: 12, name: "GP9", type: "gpio", gpio: 9, alt: "UART1 RX | I2C0 SCL | SPI1 CSn" },
    { pin: 13, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 14, name: "GP10", type: "gpio", gpio: 10, alt: "I2C1 SDA | SPI1 SCK" },
    { pin: 15, name: "GP11", type: "gpio", gpio: 11, alt: "I2C1 SCL | SPI1 MOSI" },
    { pin: 16, name: "GP12", type: "gpio", gpio: 12, alt: "UART0 TX | I2C0 SDA | SPI1 MISO" },
    { pin: 17, name: "GP13", type: "gpio", gpio: 13, alt: "UART0 RX | I2C0 SCL | SPI1 CSn" },
    { pin: 18, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 19, name: "GP14", type: "gpio", gpio: 14, alt: "I2C1 SDA | SPI1 SCK" },
    { pin: 20, name: "GP15", type: "gpio", gpio: 15, alt: "I2C1 SCL | SPI1 MOSI" },
  ];
  const PICO_RIGHT = [
    { pin: 40, name: "VBUS", type: "pwr", alt: "5V USB Power" },
    { pin: 39, name: "VSYS", type: "pwr", alt: "System Input" },
    { pin: 38, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 37, name: "3V3_EN", type: "special", alt: "3.3V Regulator Enable" },
    { pin: 36, name: "3V3(OUT)", type: "pwr", alt: "3.3V Regulated Output" },
    { pin: 35, name: "ADC_VREF", type: "special", alt: "ADC VREF" },
    { pin: 34, name: "GP28", type: "gpio", gpio: 28, alt: "ADC2 | GPIO28" },
    { pin: 33, name: "AGND", type: "gnd", alt: "Analog Ground" },
    { pin: 32, name: "GP27", type: "gpio", gpio: 27, alt: "ADC1 | I2C1 SCL" },
    { pin: 31, name: "GP26", type: "gpio", gpio: 26, alt: "ADC0 | I2C1 SDA" },
    { pin: 30, name: "RUN", type: "special", alt: "RP2040 Reset" },
    { pin: 29, name: "GP22", type: "gpio", gpio: 22, alt: "GPIO22" },
    { pin: 28, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 27, name: "GP21", type: "gpio", gpio: 21, alt: "I2C0 SCL" },
    { pin: 26, name: "GP20", type: "gpio", gpio: 20, alt: "I2C0 SDA" },
    { pin: 25, name: "GP19", type: "gpio", gpio: 19, alt: "SPI0 MOSI | I2C1 SCL" },
    { pin: 24, name: "GP18", type: "gpio", gpio: 18, alt: "SPI0 SCK | I2C1 SDA" },
    { pin: 23, name: "GND", type: "gnd", alt: "Ground" },
    { pin: 22, name: "GP17", type: "gpio", gpio: 17, alt: "UART0 RX | SPI0 CSn | I2C0 SCL" },
    { pin: 21, name: "GP16", type: "gpio", gpio: 16, alt: "UART0 TX | SPI0 MISO | I2C0 SDA" },
  ];

  const COLORS = ["#38bdf8", "#34d399", "#fbbf24", "#a78bfa", "#facc15", "#fb7185"];
  const FILLS = [
    ["rgba(56,189,248,0.28)", "rgba(56,189,248,0.01)"],
    ["rgba(52,211,153,0.28)", "rgba(52,211,153,0.01)"],
    ["rgba(251,191,36,0.28)", "rgba(251,191,36,0.01)"],
    ["rgba(167,139,250,0.28)", "rgba(167,139,250,0.01)"],
    ["rgba(250,204,21,0.28)", "rgba(250,204,21,0.01)"],
    ["rgba(251,113,133,0.28)", "rgba(251,113,133,0.01)"],
  ];

  const state = {
    connected: false,
    mode: "uart",
    rxEn: false,
    uartTxFmt: "ascii",
    uartView: "ascii",
    uartTxBytes: 0,
    uartRxBytes: 0,
    uartLogs: [],
    uartRepeat: null,
    spiOp: "wr",
    spiFmt: "hex",
    spiView: "hex",
    spiLogs: [],
    spiRepeat: null,
    i2cOp: "wr",
    i2cFmt: "hex",
    i2cView: "hex",
    i2cLogs: [],
    i2cRepeat: null,
    plotRunning: false,
    plotBusy: false,
    plotTimer: null,
    plotSamples: [],
    plotHidden: new Set(),
    plotEval: null,
    plotUartBuf: "",
    hoverX: null,
  };

  const $ = (id) => document.getElementById(id);

  // Toast
  let toastTimer = null;
  function showToast(msg, isError = false) {
    const el = $("toast-msg");
    el.textContent = msg;
    el.className = "toast-msg " + (isError ? "error" : "info");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = "toast-msg"; }, 5000);
  }

  // Helpers
  function hexToBytes(hex) {
    const clean = (hex || "").replace(/[^0-9a-fA-F]/g, "");
    const out = [];
    for (let i = 0; i + 1 < clean.length; i += 2) out.push(parseInt(clean.slice(i, i + 2), 16));
    return out;
  }
  function bytesToHex(arr) { return arr.map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" "); }
  function bytesToAscii(arr) {
    return arr.map((b) => b === 13 ? "\\r" : b === 10 ? "\\n" : b === 9 ? "\\t" : (b >= 32 && b <= 126) ? String.fromCharCode(b) : ".").join("");
  }
  function wireSeg(containerId, cb) {
    const el = $(containerId);
    el.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        el.querySelectorAll("button").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        cb(b.dataset.val);
      });
    });
  }

  // Pin Selectors
  function fillSelect(sel, vals, current) {
    sel.innerHTML = "";
    vals.forEach((v) => {
      const opt = document.createElement("option");
      opt.value = String(v);
      opt.textContent = `GP${v}`;
      sel.appendChild(opt);
    });
    if (vals.includes(Number(current))) sel.value = String(current);
  }
  function syncUartPins(tx, rx) {
    const p = Number($("uart-port").value);
    fillSelect($("uart-tx"), UART_PINS[p].tx, tx);
    fillSelect($("uart-rx"), UART_PINS[p].rx, rx);
    $("uart-pin-hint").textContent = `UART${p}: TX=GP${$("uart-tx").value}, RX=GP${$("uart-rx").value}`;
    renderPinout();
  }
  function syncSpiPins(miso, cs, sck, mosi) {
    const p = Number($("spi-port").value);
    fillSelect($("spi-miso"), SPI_PINS[p].miso, miso);
    fillSelect($("spi-mosi"), SPI_PINS[p].mosi, mosi);
    fillSelect($("spi-sck"), SPI_PINS[p].sck, sck);
    fillSelect($("spi-cs"), VALID_CS_GPIOS, cs);
    $("spi-pin-hint").textContent = `SPI${p}: MISO=GP${$("spi-miso").value} CS=GP${$("spi-cs").value} SCK=GP${$("spi-sck").value} MOSI=GP${$("spi-mosi").value}`;
    renderPinout();
  }
  function syncI2cPins(sda, scl) {
    const p = Number($("i2c-port").value);
    fillSelect($("i2c-sda"), I2C_PINS[p].sda, sda);
    fillSelect($("i2c-scl"), I2C_PINS[p].scl, scl);
    $("i2c-pin-hint").textContent = `I2C${p}: SDA=GP${$("i2c-sda").value} SCL=GP${$("i2c-scl").value}`;
    renderPinout();
  }

  // Temporary Pinout Overlay Drawer
  function togglePinout(force) {
    const drawer = $("pinout-drawer");
    const open = force !== undefined ? force : drawer.classList.contains("closed");
    drawer.classList.toggle("closed", !open);
    $("pinout-toggle-btn").classList.toggle("active", open);
    $("pinout-toggle-btn").textContent = open ? "Pinout ▾" : "Pinout ▸";
  }
  $("pinout-toggle-btn").addEventListener("click", () => togglePinout());
  $("pinout-close-btn").addEventListener("click", () => togglePinout(false));

  function activePinRole(gpio) {
    if (state.mode === "uart") {
      if (gpio === Number($("uart-tx").value)) return ["TX", "#38bdf8"];
      if (gpio === Number($("uart-rx").value)) return ["RX", "#34d399"];
    } else if (state.mode === "spi") {
      if (gpio === Number($("spi-miso").value)) return ["MISO", "#34d399"];
      if (gpio === Number($("spi-mosi").value)) return ["MOSI", "#38bdf8"];
      if (gpio === Number($("spi-sck").value)) return ["SCK", "#fbbf24"];
      if (gpio === Number($("spi-cs").value)) return ["CS", "#a78bfa"];
    } else {
      if (gpio === Number($("i2c-sda").value)) return ["SDA", "#34d399"];
      if (gpio === Number($("i2c-scl").value)) return ["SCL", "#fbbf24"];
    }
    return null;
  }

  function assignGpioOnClick(gpio) {
    if (state.mode === "uart") {
      const p = Number($("uart-port").value);
      if (UART_PINS[p].tx.includes(gpio)) { $("uart-tx").value = String(gpio); syncUartPins(gpio, $("uart-rx").value); }
      else if (UART_PINS[p].rx.includes(gpio)) { $("uart-rx").value = String(gpio); syncUartPins($("uart-tx").value, gpio); }
    } else if (state.mode === "spi") {
      const p = Number($("spi-port").value);
      if (SPI_PINS[p].miso.includes(gpio)) { $("spi-miso").value = String(gpio); syncSpiPins(gpio, $("spi-cs").value, $("spi-sck").value, $("spi-mosi").value); }
      else if (SPI_PINS[p].mosi.includes(gpio)) { $("spi-mosi").value = String(gpio); syncSpiPins($("spi-miso").value, $("spi-cs").value, $("spi-sck").value, gpio); }
      else if (SPI_PINS[p].sck.includes(gpio)) { $("spi-sck").value = String(gpio); syncSpiPins($("spi-miso").value, $("spi-cs").value, gpio, $("spi-mosi").value); }
      else if (VALID_CS_GPIOS.includes(gpio)) { $("spi-cs").value = String(gpio); syncSpiPins($("spi-miso").value, gpio, $("spi-sck").value, $("spi-mosi").value); }
    } else {
      const p = Number($("i2c-port").value);
      if (I2C_PINS[p].sda.includes(gpio)) { $("i2c-sda").value = String(gpio); syncI2cPins(gpio, $("i2c-scl").value); }
      else if (I2C_PINS[p].scl.includes(gpio)) { $("i2c-scl").value = String(gpio); syncI2cPins($("i2c-sda").value, gpio); }
    }
  }

  function renderPinout() {
    const board = $("pico-pinout-board");
    board.innerHTML = "";
    const leftCol = document.createElement("div"); leftCol.className = "pico-col";
    const rightCol = document.createElement("div"); rightCol.className = "pico-col";
    const pcb = document.createElement("div"); pcb.className = "pico-pcb";
    pcb.innerHTML = `<div class="pico-usb"></div><div class="pico-die">RP2040</div><div style="font-size:8px;color:#34d399">PICO</div>`;

    const buildChip = (info, isLeft) => {
      const el = document.createElement("div");
      el.className = `pin-chip ${info.type}`;
      el.title = `Pin ${info.pin} — ${info.name} (${info.alt})`;
      const role = info.gpio !== undefined ? activePinRole(info.gpio) : null;
      if (role) {
        el.classList.add("active-role");
        el.style.borderColor = role[1];
        const tag = `<span class="pin-role-tag" style="background:${role[1]}33;color:${role[1]}">${role[0]}</span>`;
        el.innerHTML = isLeft ? `<span>${info.name}</span>${tag}` : `${tag}<span>${info.name}</span>`;
      } else {
        el.innerHTML = `<span>${info.name}</span>`;
      }
      if (info.gpio !== undefined) el.addEventListener("click", () => assignGpioOnClick(info.gpio));
      return el;
    };

    PICO_LEFT.forEach((p) => leftCol.appendChild(buildChip(p, true)));
    PICO_RIGHT.forEach((p) => rightCol.appendChild(buildChip(p, false)));
    board.append(leftCol, pcb, rightCol);
  }

  // Mode Switch
  function switchModeUI(mode, sendCmd) {
    const modeChanged = state.mode !== mode;
    state.mode = mode;
    document.querySelectorAll(".mode-pill").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    ["uart", "spi", "i2c"].forEach((m) => {
      const cfgPane = $(`${m}-cfg-pane`);
      const ioPane = $(`${m}-io-pane`);
      const show = m === mode;
      cfgPane.classList.toggle("hidden", !show);
      ioPane.classList.toggle("hidden", !show);
      if (show && modeChanged) {
        cfgPane.classList.remove("pane-anim");
        ioPane.classList.remove("pane-anim");
        void ioPane.offsetWidth;
        cfgPane.classList.add("pane-anim");
        ioPane.classList.add("pane-anim");
      }
    });
    $("plot-mode-badge").textContent = mode.toUpperCase();
    $("plot-mode-badge").className = "badge " + (mode === "spi" ? "amber" : mode === "i2c" ? "emerald" : "");
    $("plot-i2c-addr-wrap").classList.toggle("hidden", mode !== "i2c");
    $("plot-init-wrap").classList.toggle("hidden", mode === "uart");
    $("plot-rlen-wrap").classList.toggle("hidden", mode === "uart");
    if (mode === "uart" && $("plot-preset").value === "custom") $("plot-parser").value = "ascii";
    else if (mode !== "uart" && $("plot-preset").value === "custom") $("plot-parser").value = "binary";
    updatePlotParserUI();
    renderPinout();
    sendPopout({ type: "mode", mode });
    drawAllPlots();
    if (sendCmd && state.connected) {
      stopPlotter();
      sendIpc({ action: "set_mode", mode: mode.toUpperCase() });
    }
  }
  document.querySelectorAll(".mode-pill").forEach((b) => b.addEventListener("click", () => switchModeUI(b.dataset.mode, true)));

  // Connected Enablement
  function setConnectedUI(conn, port, fw) {
    state.connected = conn;
    $("connect-btn").textContent = conn ? "Disconnect" : "Connect";
    $("connect-btn").className = "btn btn-pill " + (conn ? "btn-danger" : "btn-emerald");
    $("status-chip").className = "status-chip " + (conn ? "ok" : "");
    $("status-text").textContent = conn ? `${port} • v${(fw && fw.ver) || ""}` : "Disconnected";

    [
      "uart-apply-btn", "uart-send-btn", "uart-break-btn", "uart-rx-toggle", "uart-rxbuf-btn", "uart-flush-btn", "uart-repeat-chk",
      "spi-apply-btn", "spi-diag-btn", "spi-exec-btn", "spi-hold-cs", "spi-rel-cs-btn", "spi-repeat-chk",
      "i2c-apply-btn", "i2c-scan-btn", "i2c-exec-btn", "i2c-nostop", "i2c-repeat-chk",
      "plot-toggle-btn"
    ].forEach((id) => { $(id).disabled = !conn; });

    if (!conn) {
      stopPlotter();
      clearInterval(state.uartRepeat); state.uartRepeat = null; $("uart-repeat-chk").checked = false;
      clearInterval(state.spiRepeat); state.spiRepeat = null; $("spi-repeat-chk").checked = false;
      clearInterval(state.i2cRepeat); state.i2cRepeat = null; $("i2c-repeat-chk").checked = false;
    }
  }

  $("refresh-ports-btn").addEventListener("click", () => sendIpc({ action: "refresh_ports" }));
  $("connect-btn").addEventListener("click", () => {
    if (state.connected) sendIpc({ action: "disconnect" });
    else if ($("port-select").value) sendIpc({ action: "connect", port: $("port-select").value });
  });

  // UART handlers
  $("uart-port").addEventListener("change", () => syncUartPins());
  $("uart-tx").addEventListener("change", () => syncUartPins($("uart-tx").value, $("uart-rx").value));
  $("uart-rx").addEventListener("change", () => syncUartPins($("uart-tx").value, $("uart-rx").value));
  $("uart-baud-preset").addEventListener("change", () => { $("uart-baud").value = $("uart-baud-preset").value; });
  $("uart-apply-btn").addEventListener("click", () => {
    sendIpc({
      action: "uart_cfg",
      cfg: {
        port: Number($("uart-port").value), tx: Number($("uart-tx").value), rx: Number($("uart-rx").value),
        baud: Number($("uart-baud").value), data_bits: Number($("uart-bits").value), stop_bits: Number($("uart-stop").value),
        parity: $("uart-parity").value, rx_en: state.rxEn ? 1 : 0,
        tx_inv: $("uart-tx-inv").checked ? 1 : 0, rx_inv: $("uart-rx-inv").checked ? 1 : 0,
      }
    });
  });

  wireSeg("uart-tx-fmt", (v) => { state.uartTxFmt = v; });
  wireSeg("uart-view-fmt", (v) => { state.uartView = v; renderUartLogs(); });
  const sendUartTx = () => {
    sendIpc({ action: "uart_tx", mode: state.uartTxFmt, data: $("uart-tx-input").value, line_ending: state.uartTxFmt === "ascii" ? $("uart-le").value : "none", is_plot: false });
  };
  $("uart-send-btn").addEventListener("click", sendUartTx);
  $("uart-tx-input").addEventListener("keydown", (e) => { if (e.key === "Enter") sendUartTx(); });
  $("uart-break-btn").addEventListener("click", () => sendIpc({ action: "uart_break", ms: Number($("uart-break-ms").value) || 10 }));
  $("uart-rx-toggle").addEventListener("click", () => sendIpc({ action: "uart_rx", enabled: !state.rxEn }));
  $("uart-rxbuf-btn").addEventListener("click", () => sendIpc({ action: "uart_rxbuf", size: Number($("uart-rxbuf-val").value) || 64 }));
  $("uart-flush-btn").addEventListener("click", () => sendIpc({ action: "uart_flush" }));
  $("uart-clear-btn").addEventListener("click", () => { state.uartLogs = []; state.uartRxBytes = 0; state.uartTxBytes = 0; $("uart-tx-count").textContent = "0 B"; $("uart-rx-count").textContent = "0 B"; renderUartLogs(); });
  $("uart-export-btn").addEventListener("click", () => {
    const txt = state.uartLogs.map((r) => `[${r.ts}] ${r.dir}: ${bytesToHex(r.bytes)} | ${bytesToAscii(r.bytes)}`).join("\n");
    sendIpc({ action: "save_file", filename: "bitfrost_uart.txt", content: txt });
  });
  $("uart-repeat-chk").addEventListener("change", () => {
    clearInterval(state.uartRepeat);
    if ($("uart-repeat-chk").checked && state.connected) {
      sendUartTx();
      state.uartRepeat = setInterval(sendUartTx, Math.max(50, Number($("uart-repeat-ms").value) || 1000));
    }
  });

  function renderUartLogs() {
    const term = $("uart-terminal");
    const tsOn = $("uart-ts-chk").checked;
    term.innerHTML = "";
    state.uartLogs.forEach((r) => {
      const div = document.createElement("div");
      div.className = "log-line " + (r.dir === "TX" ? "log-tx" : "log-rx");
      const body = state.uartView === "ascii" ? bytesToAscii(r.bytes) : state.uartView === "hex" ? bytesToHex(r.bytes) : `${bytesToHex(r.bytes)}  |  ${bytesToAscii(r.bytes)}`;
      div.textContent = (tsOn ? `[${r.ts}] ` : "") + `${r.dir}> ${body}`;
      term.appendChild(div);
    });
    if ($("uart-scroll-chk").checked) term.scrollTop = term.scrollHeight;
  }

  // SPI handlers
  $("spi-port").addEventListener("change", () => syncSpiPins());
  ["spi-miso", "spi-mosi", "spi-sck", "spi-cs"].forEach((id) => $(id).addEventListener("change", () => syncSpiPins($("spi-miso").value, $("spi-cs").value, $("spi-sck").value, $("spi-mosi").value)));
  $("spi-baud-preset").addEventListener("change", () => { $("spi-baud").value = $("spi-baud-preset").value; });
  $("spi-apply-btn").addEventListener("click", () => {
    const m = Number($("spi-mode").value);
    sendIpc({
      action: "spi_cfg",
      cfg: {
        port: Number($("spi-port").value), miso: Number($("spi-miso").value), cs: Number($("spi-cs").value),
        sck: Number($("spi-sck").value), mosi: Number($("spi-mosi").value), baud: Number($("spi-baud").value),
        cpol: (m >> 1) & 1, cpha: m & 1, cs_act_high: Number($("spi-cs-pol").value),
      }
    });
  });
  $("spi-diag-btn").addEventListener("click", () => sendIpc({ action: "spi_diag" }));
  wireSeg("spi-op-seg", (v) => { state.spiOp = v; });
  wireSeg("spi-fmt-seg", (v) => { state.spiFmt = v; });
  wireSeg("spi-view-fmt", (v) => { state.spiView = v; renderSpiLogs(); });
  const execSpi = () => {
    sendIpc({
      action: "spi_transfer", op: state.spiOp, format: state.spiFmt, tx_data: $("spi-tx-input").value,
      read_len: Number($("spi-read-len").value) || 1, dummy: $("spi-dummy").value, hold_cs: $("spi-hold-cs").checked, is_plot: false,
    });
  };
  $("spi-exec-btn").addEventListener("click", execSpi);
  $("spi-tx-input").addEventListener("keydown", (e) => { if (e.key === "Enter") execSpi(); });
  $("spi-rel-cs-btn").addEventListener("click", () => { $("spi-hold-cs").checked = false; sendIpc({ action: "spi_cs", asserted: false }); });
  $("spi-clear-btn").addEventListener("click", () => { state.spiLogs = []; $("spi-txn-count").textContent = "0 txns"; renderSpiLogs(); });
  $("spi-export-btn").addEventListener("click", () => {
    const txt = state.spiLogs.map((l) => `[${l.ts}] ${l.cmd} | MOSI: ${bytesToHex(l.tx)} | MISO: ${bytesToHex(l.rx)}`).join("\n");
    sendIpc({ action: "save_file", filename: "bitfrost_spi.txt", content: txt });
  });
  $("spi-preset").addEventListener("change", () => {
    const p = $("spi-preset").value;
    if (p === "dps_id") { $("spi-tx-input").value = "8D"; $("spi-read-len").value = "1"; }
    else if (p === "dps_cal") { $("spi-tx-input").value = "90"; $("spi-read-len").value = "18"; }
    else if (p === "jedec") { $("spi-tx-input").value = "9F"; $("spi-read-len").value = "3"; }
  });
  $("spi-repeat-chk").addEventListener("change", () => {
    clearInterval(state.spiRepeat);
    if ($("spi-repeat-chk").checked && state.connected) {
      execSpi();
      state.spiRepeat = setInterval(execSpi, Math.max(50, Number($("spi-repeat-ms").value) || 1000));
    }
  });

  function renderSpiLogs() {
    const term = $("spi-terminal");
    const tsOn = $("spi-ts-chk").checked;
    term.innerHTML = "";
    state.spiLogs.forEach((l) => {
      const div = document.createElement("div");
      div.className = "log-line log-spi";
      const fmt = (b) => state.spiView === "ascii" ? bytesToAscii(b) : state.spiView === "hex" ? bytesToHex(b) : `${bytesToHex(b)} (${bytesToAscii(b)})`;
      div.innerHTML = `${tsOn ? `<span class="log-ts">[${l.ts}]</span> ` : ""}<span style="color:#fbbf24">${l.cmd}</span>  <span style="color:#38bdf8">MOSI(${l.tx.length}B): ${fmt(l.tx)}</span>  <span style="color:#34d399">MISO(${l.rx.length}B): ${fmt(l.rx)}</span>`;
      term.appendChild(div);
    });
    if ($("spi-scroll-chk").checked) term.scrollTop = term.scrollHeight;
  }

  // I2C handlers
  $("i2c-port").addEventListener("change", () => syncI2cPins());
  ["i2c-sda", "i2c-scl"].forEach((id) => $(id).addEventListener("change", () => syncI2cPins($("i2c-sda").value, $("i2c-scl").value)));
  $("i2c-baud-preset").addEventListener("change", () => { $("i2c-baud").value = $("i2c-baud-preset").value; });
  $("i2c-apply-btn").addEventListener("click", () => {
    sendIpc({
      action: "i2c_cfg",
      cfg: { port: Number($("i2c-port").value), sda: Number($("i2c-sda").value), scl: Number($("i2c-scl").value), baud: Number($("i2c-baud").value), pullups: $("i2c-pullups").checked ? 1 : 0 }
    });
  });
  $("i2c-scan-btn").addEventListener("click", () => sendIpc({ action: "i2c_scan" }));
  wireSeg("i2c-op-seg", (v) => { state.i2cOp = v; });
  wireSeg("i2c-fmt-seg", (v) => { state.i2cFmt = v; });
  wireSeg("i2c-view-fmt", (v) => { state.i2cView = v; renderI2cLogs(); });
  const execI2c = () => {
    sendIpc({
      action: "i2c_transfer", op: state.i2cOp, format: state.i2cFmt, addr: $("i2c-addr").value,
      tx_data: $("i2c-tx-input").value, read_len: Number($("i2c-read-len").value) || 1, nostop: $("i2c-nostop").checked, is_plot: false,
    });
  };
  $("i2c-exec-btn").addEventListener("click", execI2c);
  $("i2c-tx-input").addEventListener("keydown", (e) => { if (e.key === "Enter") execI2c(); });
  $("i2c-clear-btn").addEventListener("click", () => { state.i2cLogs = []; $("i2c-txn-count").textContent = "0 txns"; renderI2cLogs(); });
  $("i2c-export-btn").addEventListener("click", () => {
    const txt = state.i2cLogs.map((l) => `[${l.ts}] ${l.cmd} [0x${l.addr}] | TX: ${bytesToHex(l.tx)} | RX: ${bytesToHex(l.rx)}`).join("\n");
    sendIpc({ action: "save_file", filename: "bitfrost_i2c.txt", content: txt });
  });
  $("i2c-repeat-chk").addEventListener("change", () => {
    clearInterval(state.i2cRepeat);
    if ($("i2c-repeat-chk").checked && state.connected) {
      execI2c();
      state.i2cRepeat = setInterval(execI2c, Math.max(50, Number($("i2c-repeat-ms").value) || 500));
    }
  });

  function renderI2cLogs() {
    const term = $("i2c-terminal");
    const tsOn = $("i2c-ts-chk").checked;
    term.innerHTML = "";
    state.i2cLogs.forEach((l) => {
      const div = document.createElement("div");
      div.className = "log-line";
      const fmt = (b) => state.i2cView === "ascii" ? bytesToAscii(b) : state.i2cView === "hex" ? bytesToHex(b) : `${bytesToHex(b)} (${bytesToAscii(b)})`;
      div.innerHTML = `${tsOn ? `<span class="log-ts">[${l.ts}]</span> ` : ""}<span style="color:#34d399">${l.cmd} [0x${l.addr}]</span>  <span style="color:#38bdf8">TX: ${fmt(l.tx)}</span>  <span style="color:#fbbf24">RX: ${fmt(l.rx)}</span>`;
      term.appendChild(div);
    });
    if ($("i2c-scroll-chk").checked) term.scrollTop = term.scrollHeight;
  }

  // ---------------- Live Data Plotter + Histogram (Nordic Glass, 50% softer grid) ----------------
  function sendPopout(payload) { sendIpc({ action: "popout_msg", payload }); }

  function updatePlotParserUI() {
    $("plot-bin-row").classList.toggle("hidden", $("plot-parser").value !== "binary");
  }
  $("plot-parser").addEventListener("change", updatePlotParserUI);

  function updatePlotViewKindUI() {
    const k = $("plot-view-kind").value;
    $("plot-bins-wrap").classList.toggle("hidden", k === "wave");
    $("plot-wave-wrap").classList.toggle("hidden", k === "hist");
    $("plot-hist-wrap").classList.toggle("hidden", k === "wave");
    drawAllPlots();
    sendPopout({ type: "settings", viewKind: k, bins: Number($("plot-bins").value) || 25 });
  }
  $("plot-view-kind").addEventListener("change", updatePlotViewKindUI);
  $("plot-bins").addEventListener("input", () => {
    drawAllPlots();
    sendPopout({ type: "settings", viewKind: $("plot-view-kind").value, bins: Number($("plot-bins").value) || 25 });
  });

  $("plot-cfg-btn").addEventListener("click", () => {
    const box = $("plot-cfg-box");
    const hide = !box.classList.contains("hidden");
    box.classList.toggle("hidden", hide);
    $("plot-cfg-btn").classList.toggle("active", !hide);
    drawAllPlots();
  });

  $("plot-collapse-btn").addEventListener("click", () => {
    const stack = $("center-stack");
    const c = stack.classList.toggle("plot-collapsed");
    $("plot-collapse-btn").textContent = c ? "Expand" : "Collapse";
    $("plot-stage").classList.toggle("hidden", c);
    $("plot-cfg-box").classList.toggle("hidden", c || !$("plot-cfg-btn").classList.contains("active"));
    if (!c) drawAllPlots();
  });

  function setFullscreen(on) {
    $("plotter-card").classList.toggle("fullscreen", on);
    $("center-stack").classList.toggle("plot-fullscreen", on);
    $("plot-fs-btn").textContent = on ? "Exit FS" : "Fullscreen";
    drawAllPlots();
  }
  $("plot-fs-btn").addEventListener("click", () => setFullscreen(!$("plotter-card").classList.contains("fullscreen")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if ($("plotter-card").classList.contains("fullscreen")) setFullscreen(false);
      else if (!$("pinout-drawer").classList.contains("closed")) togglePinout(false);
    }
  });

  function decodeBinaryFrame(bytes) {
    const type = $("plot-type").value;
    const little = $("plot-endian").value === "little";
    const off = Math.max(0, Number($("plot-offset").value) || 0);
    const chs = Math.min(6, Math.max(1, Number($("plot-channels").value) || 1));
    const scale = Number($("plot-scale").value) || 1;
    const stride = { uint8: 1, int8: 1, uint16: 2, int16: 2, uint24: 3, int24: 3, uint32: 4, int32: 4, float32: 4 }[type] || 2;
    const u8 = new Uint8Array(bytes);
    const dv = new DataView(u8.buffer);
    const out = [];
    for (let ch = 0; ch < chs; ch++) {
      const pos = off + ch * stride;
      if (pos + stride > u8.length) break;
      let val = 0;
      if (type === "uint8") val = dv.getUint8(pos);
      else if (type === "int8") val = dv.getInt8(pos);
      else if (type === "uint16") val = dv.getUint16(pos, little);
      else if (type === "int16") val = dv.getInt16(pos, little);
      else if (type === "uint24" || type === "int24") {
        let raw = little ? (u8[pos] | (u8[pos + 1] << 8) | (u8[pos + 2] << 16)) : ((u8[pos] << 16) | (u8[pos + 1] << 8) | u8[pos + 2]);
        if (type === "int24" && (raw & 0x800000)) raw -= 0x1000000;
        val = raw;
      } else if (type === "uint32") val = dv.getUint32(pos, little);
      else if (type === "int32") val = dv.getInt32(pos, little);
      else if (type === "float32") val = dv.getFloat32(pos, little);
      if (Number.isFinite(val)) out.push(val * scale);
    }
    return out;
  }

  function decodeAsciiNumbers(text) {
    const m = text.match(/-?\d+(?:\.\d+)?/g);
    return m ? m.slice(0, 6).map(Number).filter(Number.isFinite) : [];
  }

  function splitTopLevelCommas(str) {
    const parts = []; let depth = 0, start = 0;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === "(" || str[i] === "[") depth++;
      else if (str[i] === ")" || str[i] === "]") depth = Math.max(0, depth - 1);
      else if (str[i] === "," && depth === 0) { parts.push(str.slice(start, i).trim()); start = i + 1; }
    }
    parts.push(str.slice(start).trim());
    return parts.filter(Boolean);
  }

  function compileExprs(showErr = true) {
    const s = $("plot-expr").value.trim();
    if (!s) { state.plotEval = null; return true; }
    try {
      const fns = splitTopLevelCommas(s).slice(0, 6).map((ex) => new Function("ch0","ch1","ch2","ch3","ch4","ch5","b","abs","sqrt","pow","sin","cos","log","min","max","round","floor","ceil","PI", `"use strict"; return (${ex});`));
      state.plotEval = (vals, raw) => {
        const c = [vals[0] ?? 0, vals[1] ?? 0, vals[2] ?? 0, vals[3] ?? 0, vals[4] ?? 0, vals[5] ?? 0];
        return fns.map((fn) => {
          const r = Number(fn(c[0],c[1],c[2],c[3],c[4],c[5], raw || [], Math.abs, Math.sqrt, Math.pow, Math.sin, Math.cos, Math.log, Math.min, Math.max, Math.round, Math.floor, Math.ceil, Math.PI));
          return Number.isFinite(r) ? r : 0;
        });
      };
      return true;
    } catch (e) {
      state.plotEval = null;
      if (showErr) showToast("Math error: " + e.message, true);
      return false;
    }
  }
  $("plot-expr").addEventListener("change", () => compileExprs(true));

  function getUnits() { return $("plot-units").value.split(",").map((u) => u.trim()); }
  function getVisible() {
    if ($("plot-range-mode").value === "all") return state.plotSamples;
    const w = Math.min(2000, Math.max(20, Number($("plot-window").value) || 100));
    return state.plotSamples.length > w ? state.plotSamples.slice(-w) : state.plotSamples;
  }

  function pushSample(vals, rawBytes) {
    const out = state.plotEval ? state.plotEval(vals || [], rawBytes) : vals;
    if (!out || !out.length) return;
    const tsLabel = new Date().toLocaleTimeString("en-GB", { hour12: false, fractionalSecondDigits: 3 });
    const sample = { tsLabel, values: out };
    state.plotSamples.push(sample);
    if (state.plotSamples.length > 50000) state.plotSamples.shift();
    updatePlotCount();
    renderLegend(out);
    drawAllPlots();
    sendPopout({ type: "sample", sample, windowSize: Number($("plot-window").value) || 100, units: getUnits() });
  }

  function updatePlotCount() {
    const tot = state.plotSamples.length;
    if ($("plot-range-mode").value === "all") $("plot-sample-count").textContent = `${tot} samples (All)`;
    else {
      const w = Math.min(2000, Math.max(20, Number($("plot-window").value) || 100));
      $("plot-sample-count").textContent = tot > w ? `${w} / ${tot} samples` : `${tot} samples`;
    }
  }

  function renderLegend(latest) {
    const box = $("plot-legend");
    box.innerHTML = "";
    if (!latest) return;
    const units = getUnits();
    latest.forEach((v, i) => {
      const pill = document.createElement("button");
      pill.className = "ch-pill" + (state.plotHidden.has(i) ? " muted" : "");
      const fmt = Math.abs(v) >= 1000 || Number.isInteger(v) ? v.toFixed(0) : v.toFixed(3);
      const u = units[i] ? ` ${units[i]}` : "";
      pill.innerHTML = `<i class="ch-dot" style="background:${COLORS[i % 6]}"></i><span>CH${i}: ${fmt}${u}</span>`;
      pill.addEventListener("click", () => {
        if (state.plotHidden.has(i)) state.plotHidden.delete(i);
        else state.plotHidden.add(i);
        renderLegend(latest);
        drawAllPlots();
      });
      box.appendChild(pill);
    });
  }

  function fmtAxis(v) {
    if (Math.abs(v) >= 1000) return v.toFixed(0);
    if (Math.abs(v) >= 10) return v.toFixed(1);
    return v.toFixed(2);
  }

  function drawAllPlots() {
    if ($("center-stack").classList.contains("plot-collapsed")) return;
    const kind = $("plot-view-kind").value;
    if (kind === "wave" || kind === "both") drawWaveCanvas($("plot-canvas"));
    if (kind === "hist" || kind === "both") drawHistCanvas($("hist-canvas"));
  }

  function drawWaveCanvas(canvas) {
    const wrap = canvas.parentElement;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (w <= 10 || h <= 10) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const vis = getVisible();
    if (!vis.length) {
      ctx.fillStyle = "#64748b"; ctx.font = '12px "Segoe UI", sans-serif';
      ctx.fillText("Configure command & parser above, then click Start Plot", 16, h / 2);
      return;
    }
    let maxCh = 0; vis.forEach((s) => { maxCh = Math.max(maxCh, s.values.length); });
    const chs = []; for (let c = 0; c < maxCh; c++) if (!state.plotHidden.has(c)) chs.push(c);
    if (!chs.length) return;

    const padL = 56, padR = 12, gw = Math.max(10, w - padL - padR), n = vis.length;
    const xStep = n > 1 ? gw / (n - 1) : gw;
    const stride = Math.max(1, Math.floor(n / (gw * 2)));

    if ($("plot-scale-mode").value === "stacked") {
      const gap = 8, laneH = Math.max(28, (h - gap * (chs.length + 1)) / chs.length);
      chs.forEach((ch, idx) => {
        const top = gap + idx * (laneH + gap);
        let minV = Infinity, maxV = -Infinity;
        for (let i = 0; i < n; i++) {
          const v = vis[i].values[ch];
          if (v !== undefined) { if (v < minV) minV = v; if (v > maxV) maxV = v; }
        }
        if (!Number.isFinite(minV)) return;
        if (minV === maxV) { minV -= 1; maxV += 1; } else { const sp = maxV - minV; minV -= sp * 0.12; maxV += sp * 0.12; }

        // 50% softer grid (ultra subtle hairline)
        ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
        ctx.lineWidth = 1;
        for (let g = 0; g <= 2; g++) {
          const gy = top + (laneH * g) / 2;
          ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL + gw, gy); ctx.stroke();
        }
        for (let gx = 0; gx <= 6; gx++) {
          const x = padL + (gw * gx) / 6;
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + laneH); ctx.stroke();
        }

        const col = COLORS[ch % 6], fillCols = FILLS[ch % 6];
        ctx.fillStyle = col; ctx.font = '10px "Cascadia Code", monospace';
        ctx.fillText(`CH${ch}`, 4, top + laneH / 2 + 3);
        ctx.fillStyle = "#7c8ca6";
        ctx.fillText(fmtAxis(maxV), 4, top + 10);
        ctx.fillText(fmtAxis(minV), 4, top + laneH - 2);

        ctx.save();
        ctx.beginPath();
        ctx.rect(padL, top, gw, laneH);
        ctx.clip();

        const pts = [];
        for (let i = 0; i < n; i += stride) {
          const v = vis[i].values[ch];
          if (v === undefined) continue;
          pts.push([padL + (n > 1 ? i * xStep : gw / 2), top + laneH - ((v - minV) / (maxV - minV)) * laneH]);
        }
        if (pts.length > 0) {
          const grad = ctx.createLinearGradient(0, top, 0, top + laneH);
          grad.addColorStop(0, fillCols[0]); grad.addColorStop(1, fillCols[1]);
          ctx.beginPath();
          ctx.moveTo(pts[0][0], top + laneH);
          pts.forEach(([x, y]) => ctx.lineTo(x, y));
          ctx.lineTo(pts[pts.length - 1][0], top + laneH);
          ctx.closePath();
          ctx.fillStyle = grad;
          ctx.fill();

          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.shadowColor = col;
          ctx.shadowBlur = 7;
          ctx.beginPath();
          pts.forEach(([x, y], pi) => pi === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
          ctx.stroke();
        }
        ctx.restore();
      });
    } else {
      const padT = 12, padB = 14, gh = Math.max(10, h - padT - padB);
      let minV = Infinity, maxV = -Infinity;
      vis.forEach((s) => chs.forEach((ch) => { const v = s.values[ch]; if (v !== undefined) { if (v < minV) minV = v; if (v > maxV) maxV = v; } }));
      if (!Number.isFinite(minV)) return;
      if (minV === maxV) { minV -= 1; maxV += 1; } else { const sp = maxV - minV; minV -= sp * 0.1; maxV += sp * 0.1; }

      ctx.strokeStyle = "rgba(148, 163, 184, 0.08)"; ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = padT + (gh * i) / 4;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + gw, y); ctx.stroke();
      }
      for (let gx = 0; gx <= 6; gx++) {
        const x = padL + (gw * gx) / 6;
        ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + gh); ctx.stroke();
      }
      ctx.fillStyle = "#7c8ca6"; ctx.font = '10px "Cascadia Code", monospace';
      ctx.fillText(fmtAxis(maxV), 4, padT + 9);
      ctx.fillText(fmtAxis((maxV + minV) / 2), 4, padT + gh / 2 + 3);
      ctx.fillText(fmtAxis(minV), 4, padT + gh);

      chs.forEach((ch) => {
        const col = COLORS[ch % 6], fillCols = FILLS[ch % 6];
        const pts = [];
        for (let i = 0; i < n; i += stride) {
          const v = vis[i].values[ch];
          if (v !== undefined) pts.push([padL + (n > 1 ? i * xStep : gw / 2), padT + gh - ((v - minV) / (maxV - minV)) * gh]);
        }
        if (pts.length > 0) {
          ctx.save();
          const grad = ctx.createLinearGradient(0, padT, 0, padT + gh);
          grad.addColorStop(0, fillCols[0]); grad.addColorStop(1, fillCols[1]);
          ctx.beginPath(); ctx.moveTo(pts[0][0], padT + gh);
          pts.forEach(([x, y]) => ctx.lineTo(x, y));
          ctx.lineTo(pts[pts.length - 1][0], padT + gh); ctx.closePath();
          ctx.fillStyle = grad; ctx.fill();

          ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.shadowColor = col; ctx.shadowBlur = 6;
          ctx.beginPath(); pts.forEach(([x, y], pi) => pi === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    // Hover crosshair
    if (state.hoverX !== null && state.hoverX >= padL && state.hoverX <= padL + gw && n > 1) {
      const idx = Math.min(n - 1, Math.max(0, Math.round(((state.hoverX - padL) / gw) * (n - 1))));
      const cx = padL + idx * xStep;
      ctx.strokeStyle = "rgba(226, 232, 240, 0.25)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx, 4); ctx.lineTo(cx, h - 4); ctx.stroke();
    }
  }

  function computeHistogram(values, nBins) {
    if (!values.length) return null;
    let min = Infinity, max = -Infinity, sum = 0;
    values.forEach((v) => { if (v < min) min = v; if (v > max) max = v; sum += v; });
    const mean = sum / values.length;
    const std = Math.sqrt(values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length);
    const span = max - min;
    const counts = new Array(span <= 1e-12 ? 1 : nBins).fill(0);
    if (span <= 1e-12) counts[0] = values.length;
    else {
      values.forEach((v) => {
        let i = Math.floor(((v - min) / span) * nBins);
        if (i >= nBins) i = nBins - 1;
        if (i < 0) i = 0;
        counts[i]++;
      });
    }
    return { counts, min, max, mean, std };
  }

  function drawHistCanvas(canvas) {
    const wrap = canvas.parentElement;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (w <= 10 || h <= 10) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const vis = getVisible();
    if (!vis.length) return;
    let maxCh = 0; vis.forEach((s) => { maxCh = Math.max(maxCh, s.values.length); });
    const chs = []; for (let c = 0; c < maxCh; c++) if (!state.plotHidden.has(c)) chs.push(c);
    if (!chs.length) return;

    const bins = Math.min(100, Math.max(5, Number($("plot-bins").value) || 25));
    const units = getUnits();
    const gap = 8, laneH = Math.max(40, (h - gap * (chs.length + 1)) / chs.length);
    const padL = 32, padR = 8, gw = Math.max(20, w - padL - padR);

    chs.forEach((ch, idx) => {
      const vals = vis.map((s) => s.values[ch]).filter((v) => Number.isFinite(v));
      const hist = computeHistogram(vals, bins);
      if (!hist) return;

      const top = gap + idx * (laneH + gap);
      const col = COLORS[ch % 6], fillCols = FILLS[ch % 6];
      const u = units[ch] ? ` ${units[ch]}` : "";

      // Stats header
      ctx.fillStyle = col; ctx.font = '10.5px "Cascadia Code", monospace';
      ctx.fillText(`CH${ch} μ=${hist.mean.toFixed(2)}${u} σ=${hist.std.toFixed(2)}`, padL, top + 10);

      const barTop = top + 15, barH = Math.max(14, laneH - 28);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.08)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, barTop + barH); ctx.lineTo(padL + gw, barTop + barH); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, barTop + barH / 2); ctx.lineTo(padL + gw, barTop + barH / 2); ctx.stroke();

      const maxCount = Math.max(1, ...hist.counts);
      const bw = gw / hist.counts.length;
      const grad = ctx.createLinearGradient(0, barTop, 0, barTop + barH);
      grad.addColorStop(0, col + "bb"); grad.addColorStop(1, fillCols[0]);
      ctx.fillStyle = grad;
      hist.counts.forEach((c, bi) => {
        if (c === 0) return;
        const bh = (c / maxCount) * barH;
        const bx = padL + bi * bw + 0.5;
        const by = barTop + barH - bh;
        ctx.fillRect(bx, by, Math.max(1.5, bw - 1.5), bh);
      });

      ctx.fillStyle = "#7c8ca6"; ctx.font = '9.5px "Cascadia Code", monospace';
      ctx.fillText(String(maxCount), 2, barTop + 8);
      ctx.fillText(fmtAxis(hist.min), padL, top + laneH - 2);
      const maxStr = fmtAxis(hist.max);
      ctx.fillText(maxStr, padL + gw - ctx.measureText(maxStr).width, top + laneH - 2);
    });
  }

  $("plot-canvas").addEventListener("mousemove", (e) => {
    const r = $("plot-canvas").getBoundingClientRect();
    state.hoverX = e.clientX - r.left;
    drawAllPlots();
  });
  $("plot-canvas").addEventListener("mouseleave", () => { state.hoverX = null; drawAllPlots(); });

  // Plotter Polling
  function pollPlotOnce() {
    if (!state.plotRunning || !state.connected || state.plotBusy) return;
    if (state.mode === "uart") {
      const cmd = $("plot-poll-cmd").value.trim();
      if (cmd) sendIpc({ action: "uart_tx", mode: $("plot-parser").value === "binary" ? "hex" : "ascii", data: cmd, line_ending: $("plot-parser").value === "binary" ? "none" : "lf", is_plot: true });
    } else if (state.mode === "spi") {
      const cmd = $("plot-poll-cmd").value.trim();
      state.plotBusy = true;
      sendIpc({ action: "spi_transfer", op: cmd ? "wr" : "read", format: "hex", tx_data: cmd, read_len: Number($("plot-read-len").value) || 1, dummy: "0x00", hold_cs: false, is_plot: true });
    } else {
      const cmd = $("plot-poll-cmd").value.trim();
      state.plotBusy = true;
      sendIpc({ action: "i2c_transfer", op: cmd ? "wr" : "read", format: "hex", addr: $("plot-i2c-addr").value, tx_data: cmd, read_len: Number($("plot-read-len").value) || 1, nostop: false, is_plot: true });
    }
  }

  function startPlotter() {
    if (!state.connected || !compileExprs(true)) return;
    stopPlotter();
    state.plotUartBuf = "";
    const init = $("plot-init-hex").value.trim();
    if (state.mode === "uart" && !state.rxEn) sendIpc({ action: "uart_rx", enabled: true });
    else if (state.mode === "spi" && init) sendIpc({ action: "spi_transfer", op: "write", format: "hex", tx_data: init, read_len: 1, dummy: "0x00", hold_cs: false, is_plot: false });
    else if (state.mode === "i2c" && init) sendIpc({ action: "i2c_transfer", op: "write", format: "hex", addr: $("plot-i2c-addr").value, tx_data: init, read_len: 1, nostop: false, is_plot: false });

    state.plotRunning = true;
    document.querySelectorAll(".brand-logo").forEach((el) => el.classList.add("live"));
    $("plot-toggle-btn").textContent = "Stop Plot";
    $("plot-toggle-btn").className = "btn btn-danger";
    const ms = Math.max(20, Number($("plot-interval").value) || 100);
    if (state.mode !== "uart" || $("plot-poll-cmd").value.trim()) {
      pollPlotOnce();
      state.plotTimer = setInterval(pollPlotOnce, ms);
    }
  }

  function stopPlotter() {
    clearInterval(state.plotTimer); state.plotTimer = null;
    state.plotRunning = false; state.plotBusy = false;
    document.querySelectorAll(".brand-logo").forEach((el) => el.classList.remove("live"));
    $("plot-toggle-btn").textContent = "Start Plot";
    $("plot-toggle-btn").className = "btn btn-emerald";
  }

  $("plot-toggle-btn").addEventListener("click", () => state.plotRunning ? stopPlotter() : startPlotter());
  $("plot-clear-btn").addEventListener("click", () => {
    state.plotSamples = []; state.plotUartBuf = "";
    $("plot-sample-count").textContent = "0 samples"; $("plot-legend").innerHTML = "";
    drawAllPlots(); sendPopout({ type: "clear" });
  });
  $("plot-range-mode").addEventListener("change", () => { updatePlotCount(); drawAllPlots(); sendPopout({ type: "settings", rangeMode: $("plot-range-mode").value }); });
  $("plot-scale-mode").addEventListener("change", () => { drawAllPlots(); sendPopout({ type: "settings", scaleMode: $("plot-scale-mode").value }); });
  $("plot-window").addEventListener("input", () => { updatePlotCount(); drawAllPlots(); });
  $("plot-units").addEventListener("input", () => {
    if (state.plotSamples.length) renderLegend(state.plotSamples[state.plotSamples.length - 1].values);
    drawAllPlots();
    sendPopout({ type: "units", units: getUnits() });
  });
  $("plot-export-btn").addEventListener("click", () => {
    if (!state.plotSamples.length) return;
    const maxCh = Math.max(...state.plotSamples.map((s) => s.values.length));
    const units = getUnits();
    const header = ["timestamp", ...Array.from({ length: maxCh }, (_, i) => units[i] ? `CH${i} (${units[i]})` : `CH${i}`)].join(",");
    const rows = state.plotSamples.map((s) => [s.tsLabel, ...s.values].join(","));
    sendIpc({ action: "save_file", filename: `bitfrost_${state.mode}_plot.csv`, content: [header, ...rows].join("\n") });
  });
  $("plot-popout-btn").addEventListener("click", () => sendIpc({ action: "open_popout" }));

  $("plot-preset").addEventListener("change", () => {
    const map = {
      dps310_spi: { init: "07 80 07", poll: "80", len: 6, parser: "binary", type: "int24", endian: "big", ch: 2, expr: "", units: "raw P, raw T" },
      dps310_i2c: { addr: "0x77", init: "07 80 08 07", poll: "00", len: 6, parser: "binary", type: "int24", endian: "big", ch: 2, expr: "", units: "raw P, raw T" },
      icm_spi: { init: "06 01", poll: "AD", len: 6, parser: "binary", type: "int16", endian: "big", ch: 3, expr: "ch0/16384, ch1/16384, ch2/16384", units: "g, g, g" },
      icm_i2c: { addr: "0x69", init: "06 01", poll: "2D", len: 6, parser: "binary", type: "int16", endian: "big", ch: 3, expr: "ch0/16384, ch1/16384, ch2/16384", units: "g, g, g" },
      uart_ascii: { init: "", poll: "", len: 1, parser: "ascii", type: "int16", endian: "big", ch: 2, expr: "", units: "" },
    };
    const cfg = map[$("plot-preset").value];
    if (!cfg) return;
    if (cfg.addr) $("plot-i2c-addr").value = cfg.addr;
    $("plot-init-hex").value = cfg.init; $("plot-poll-cmd").value = cfg.poll;
    $("plot-read-len").value = String(cfg.len); $("plot-parser").value = cfg.parser;
    $("plot-type").value = cfg.type; $("plot-endian").value = cfg.endian;
    $("plot-channels").value = String(cfg.ch); $("plot-expr").value = cfg.expr;
    $("plot-units").value = cfg.units;
    compileExprs(false); updatePlotParserUI();
  });

  // Rust Worker Event Handler
  window.__bitfrostEvent = (msg) => {
    const ev = msg.event, d = msg.data;
    if (ev === "ports") {
      const sel = $("port-select"), prev = sel.value;
      sel.innerHTML = "";
      d.forEach((p) => {
        const opt = document.createElement("option");
        opt.value = p.device;
        opt.textContent = p.is_pico ? `★ ${p.description}` : p.description;
        sel.appendChild(opt);
      });
      if (d.some((p) => p.device === prev)) sel.value = prev;
    } else if (ev === "status") {
      setConnectedUI(d.connected, d.port, d.fw);
      if (d.connected) {
        if (d.uart) {
          $("uart-port").value = String(d.uart.port);
          syncUartPins(d.uart.tx, d.uart.rx);
          $("uart-baud").value = String(d.uart.baud);
          $("uart-actual-baud").textContent = `Actual: ${d.uart.actual_baud}`;
          $("uart-bits").value = String(d.uart.data_bits);
          $("uart-stop").value = String(d.uart.stop_bits);
          $("uart-parity").value = d.uart.parity;
          $("uart-tx-inv").checked = !!d.uart.tx_inv;
          $("uart-rx-inv").checked = !!d.uart.rx_inv;
          $("uart-rxbuf-val").value = String(d.uart.rx_buf_size || 64);
          state.rxEn = !!d.uart.rx_en;
          $("uart-rx-toggle").textContent = state.rxEn ? "Disable RX" : "Enable RX";
          $("uart-rx-toggle").className = "btn " + (state.rxEn ? "btn-danger" : "btn-emerald");
        }
        if (d.spi) {
          $("spi-port").value = String(d.spi.port);
          syncSpiPins(d.spi.miso, d.spi.cs, d.spi.sck, d.spi.mosi);
          $("spi-baud").value = String(d.spi.baud);
          $("spi-actual-baud").textContent = `Actual: ${d.spi.actual_baud}`;
          $("spi-mode").value = String((d.spi.cpol << 1) | d.spi.cpha);
          $("spi-cs-pol").value = String(d.spi.cs_act_high || 0);
          $("spi-cs-badge").textContent = d.spi.cs_held ? "CS: HELD" : "CS: Idle";
        }
        if (d.i2c) {
          $("i2c-port").value = String(d.i2c.port);
          syncI2cPins(d.i2c.sda, d.i2c.scl);
          $("i2c-baud").value = String(d.i2c.baud);
          $("i2c-actual-baud").textContent = `Actual: ${d.i2c.actual_baud}`;
          $("i2c-pullups").checked = !!d.i2c.pullups;
        }
        if (d.mode) switchModeUI(d.mode.toLowerCase(), false);
      }
    } else if (ev === "toast") {
      showToast(d.message, d.is_error);
    } else if (ev === "uart_rx") {
      const bytes = hexToBytes(d.hex);
      state.uartRxBytes += bytes.length;
      $("uart-rx-count").textContent = `${state.uartRxBytes} B`;
      state.uartLogs.push({ ts: (d.ts_us / 1000).toFixed(3), dir: "RX", bytes });
      if (state.uartLogs.length > 1500) state.uartLogs.shift();
      renderUartLogs();
      if (state.plotRunning && state.mode === "uart") {
        if ($("plot-parser").value === "binary") pushSample(decodeBinaryFrame(bytes), bytes);
        else {
          state.plotUartBuf += bytes.map((b) => b === 13 ? "\n" : String.fromCharCode(b)).join("");
          const lines = state.plotUartBuf.split("\n"); state.plotUartBuf = lines.pop() || "";
          lines.forEach((ln) => { const v = decodeAsciiNumbers(ln); if (v.length || state.plotEval) pushSample(v, bytes); });
        }
      }
    } else if (ev === "uart_tx_done") {
      if (!d.is_plot) {
        const bytes = hexToBytes(d.hex);
        state.uartTxBytes += bytes.length;
        $("uart-tx-count").textContent = `${state.uartTxBytes} B`;
        state.uartLogs.push({ ts: new Date().toLocaleTimeString("en-GB", { hour12: false }), dir: "TX", bytes });
        renderUartLogs();
      }
    } else if (ev === "spi_xfer") {
      const rx = hexToBytes(d.rx_hex);
      if (d.is_plot) {
        if (rx.length) pushSample($("plot-parser").value === "binary" ? decodeBinaryFrame(rx) : decodeAsciiNumbers(bytesToAscii(rx)), rx);
      } else {
        state.spiLogs.push({ ts: (d.ts_us / 1000).toFixed(3), cmd: d.cmd, tx: hexToBytes(d.tx_hex), rx });
        if (state.spiLogs.length > 1500) state.spiLogs.shift();
        $("spi-txn-count").textContent = `${state.spiLogs.length} txns`;
        renderSpiLogs();
      }
    } else if (ev === "spi_diag") {
      const box = $("spi-diag-out");
      box.classList.remove("hidden");
      box.textContent = `CS(idle=${d.cs.pad_idle},act=${d.cs.pad_asserted}) MISO=${d.miso.pad} SCK=${d.sck.pad} MOSI=${d.mosi.pad}`;
    } else if (ev === "i2c_scan") {
      $("i2c-bus-badge").textContent = `SDA=${d.sda_idle} SCL=${d.scl_idle} (${d.addrs.length})`;
      const bar = $("i2c-scan-bar"); bar.innerHTML = "";
      if (!d.addrs.length) bar.innerHTML = `<span style="color:var(--rose);font-size:11px">No I2C devices ACKed</span>`;
      d.addrs.forEach((a) => {
        const c = document.createElement("button"); c.className = "addr-chip mono"; c.textContent = `0x${a}`;
        c.addEventListener("click", () => { $("i2c-addr").value = `0x${a}`; $("plot-i2c-addr").value = `0x${a}`; });
        bar.appendChild(c);
      });
    } else if (ev === "i2c_xfer") {
      const rx = hexToBytes(d.rx_hex);
      if (d.is_plot) {
        if (rx.length) pushSample($("plot-parser").value === "binary" ? decodeBinaryFrame(rx) : decodeAsciiNumbers(bytesToAscii(rx)), rx);
      } else {
        state.i2cLogs.push({ ts: (d.ts_us / 1000).toFixed(3), cmd: d.cmd, addr: d.addr, tx: hexToBytes(d.tx_hex), rx });
        if (state.i2cLogs.length > 1500) state.i2cLogs.shift();
        $("i2c-txn-count").textContent = `${state.i2cLogs.length} txns`;
        renderI2cLogs();
      }
    } else if (ev === "plot_finished") {
      state.plotBusy = false;
      if (d.is_error) stopPlotter();
    }
  };

  window.__bitfrostFromPopout = (msg) => {
    if (msg.type === "request_sync") {
      sendPopout({
        type: "sync", mode: state.mode, samples: state.plotSamples,
        windowSize: Number($("plot-window").value) || 100, rangeMode: $("plot-range-mode").value,
        scaleMode: $("plot-scale-mode").value, viewKind: $("plot-view-kind").value,
        bins: Number($("plot-bins").value) || 25, units: getUnits(),
      });
    } else if (msg.type === "clear") {
      $("plot-clear-btn").click();
    }
  };

  window.addEventListener("resize", drawAllPlots);
  syncUartPins(4, 5);
  syncSpiPins(16, 17, 18, 19);
  syncI2cPins(8, 9);
  switchModeUI("uart", false);
  sendIpc({ action: "ready" });
})();
