use std::io::{Read, Write};
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};

use crate::protocol::{
    parse_hex_payload, parse_i2c_addr, valid_i2c_scl, valid_i2c_sda, valid_spi_miso,
    valid_spi_mosi, valid_spi_sck, valid_uart_rx, valid_uart_tx, DeviceStatus, FwInfo, I2cCfg,
    PortInfo, ProtocolMode, SpiCfg, SpiDiagResult, UartCfg, UartErrFlags, PICO_VID,
};

#[derive(Debug)]
pub enum WorkerCmd {
    RefreshPorts,
    Connect(String),
    Disconnect,
    SetMode(ProtocolMode),
    ApplyUartCfg(UartCfg),
    UartTx {
        mode: String,
        data: String,
        line_ending: String,
        is_plot: bool,
    },
    UartRxEnable(bool),
    UartRxBuf(u16),
    UartBreak(u32),
    UartFlush,
    ApplySpiCfg(SpiCfg),
    SpiTransfer {
        op: String,
        format: String,
        tx_data: String,
        read_len: usize,
        dummy: String,
        hold_cs: bool,
        is_plot: bool,
    },
    SpiSetCs(bool),
    SpiDiag,
    ApplyI2cCfg(I2cCfg),
    I2cScan,
    I2cTransfer {
        op: String,
        format: String,
        addr: String,
        tx_data: String,
        read_len: usize,
        nostop: bool,
        is_plot: bool,
    },
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "event", content = "data")]
pub enum WorkerEvent {
    #[serde(rename = "ports")]
    Ports(Vec<PortInfo>),
    #[serde(rename = "status")]
    Status(DeviceStatus),
    #[serde(rename = "toast")]
    Toast { message: String, is_error: bool },
    #[serde(rename = "uart_rx")]
    UartRx {
        ts_us: u64,
        hex: String,
        err: UartErrFlags,
    },
    #[serde(rename = "uart_tx_done")]
    UartTxDone {
        hex: String,
        len: usize,
        is_plot: bool,
    },
    #[serde(rename = "spi_xfer")]
    SpiXfer {
        cmd: String,
        tx_hex: String,
        rx_hex: String,
        ts_us: u64,
        cs_held: u8,
        is_plot: bool,
    },
    #[serde(rename = "spi_diag")]
    SpiDiag(SpiDiagResult),
    #[serde(rename = "i2c_scan")]
    I2cScan {
        sda_idle: u8,
        scl_idle: u8,
        addrs: Vec<String>,
    },
    #[serde(rename = "i2c_xfer")]
    I2cXfer {
        cmd: String,
        addr: String,
        tx_hex: String,
        rx_hex: String,
        ts_us: u64,
        is_plot: bool,
    },
    #[serde(rename = "plot_finished")]
    PlotFinished { is_error: bool },
}

pub struct SerialHandle {
    tx: Sender<WorkerCmd>,
}

impl SerialHandle {
    pub fn spawn(on_event: Box<dyn Fn(WorkerEvent) + Send>) -> Self {
        let (cmd_tx, cmd_rx) = mpsc::channel::<WorkerCmd>();

        thread::Builder::new()
            .name("bitfrost-serial-worker".to_string())
            .spawn(move || {
                let mut worker = WorkerState {
                    port: None,
                    line_buf: String::new(),
                    status: DeviceStatus::default(),
                    on_event,
                };
                worker.send_ports();
                worker.emit(WorkerEvent::Status(worker.status.clone()));
                worker.run_loop(cmd_rx);
            })
            .expect("Failed to spawn serial worker thread");

        Self { tx: cmd_tx }
    }

    pub fn send(&self, cmd: WorkerCmd) {
        let _ = self.tx.send(cmd);
    }
}

struct WorkerState {
    port: Option<Box<dyn serialport::SerialPort>>,
    line_buf: String,
    status: DeviceStatus,
    on_event: Box<dyn Fn(WorkerEvent) + Send>,
}

impl WorkerState {
    fn emit(&self, ev: WorkerEvent) {
        (self.on_event)(ev);
    }

    fn toast(&self, msg: impl Into<String>, is_error: bool) {
        self.emit(WorkerEvent::Toast {
            message: msg.into(),
            is_error,
        });
    }

    fn send_ports(&self) {
        let mut ports = Vec::new();
        if let Ok(list) = serialport::available_ports() {
            for p in list {
                let (is_pico, desc) = match &p.port_type {
                    serialport::SerialPortType::UsbPort(usb) => {
                        let pico = usb.vid == PICO_VID;
                        let name = usb
                            .product
                            .as_deref()
                            .unwrap_or(if pico { "RP2040 USB Serial" } else { "USB Serial" });
                        (pico, format!("{} ({})", p.port_name, name))
                    }
                    _ => (false, p.port_name.clone()),
                };
                ports.push(PortInfo {
                    device: p.port_name,
                    description: desc,
                    is_pico,
                });
            }
        }
        ports.sort_by(|a, b| b.is_pico.cmp(&a.is_pico).then(a.device.cmp(&b.device)));
        self.emit(WorkerEvent::Ports(ports));
    }

    fn run_loop(&mut self, cmd_rx: Receiver<WorkerCmd>) {
        loop {
            while let Ok(cmd) = cmd_rx.try_recv() {
                self.handle_cmd(cmd);
            }

            self.poll_incoming_idle();

            let wait = if self.port.is_some() {
                Duration::from_millis(4)
            } else {
                Duration::from_millis(25)
            };
            if let Ok(cmd) = cmd_rx.recv_timeout(wait) {
                self.handle_cmd(cmd);
            }
        }
    }

    fn handle_cmd(&mut self, cmd: WorkerCmd) {
        match cmd {
            WorkerCmd::RefreshPorts => self.send_ports(),
            WorkerCmd::Connect(port_name) => self.connect(&port_name),
            WorkerCmd::Disconnect => {
                self.disconnect(false);
                self.toast("Disconnected", false);
            }
            WorkerCmd::SetMode(mode) => {
                let line = format!("MODE {}", mode.as_str());
                if let Ok(resp) = self.send_command(&line, Duration::from_secs(2)) {
                    self.update_status_from_val(&resp);
                    self.emit(WorkerEvent::Status(self.status.clone()));
                }
            }
            WorkerCmd::ApplyUartCfg(cfg) => {
                if cfg.port > 1
                    || !valid_uart_tx(cfg.port).contains(&cfg.tx)
                    || !valid_uart_rx(cfg.port).contains(&cfg.rx)
                    || !(300..=3_000_000).contains(&cfg.baud)
                    || ![5, 6, 7, 8].contains(&cfg.data_bits)
                    || ![1, 2].contains(&cfg.stop_bits)
                    || !["N", "E", "O"].contains(&cfg.parity.as_str())
                {
                    self.toast("Invalid UART configuration parameters", true);
                    return;
                }
                let line = format!(
                    "UART CFG {} {} {} {} {} {} {} {} {} {}",
                    cfg.port,
                    cfg.tx,
                    cfg.rx,
                    cfg.baud,
                    cfg.data_bits,
                    cfg.stop_bits,
                    cfg.parity,
                    cfg.rx_en,
                    cfg.tx_inv,
                    cfg.rx_inv
                );
                if let Ok(resp) = self.send_command(&line, Duration::from_secs(2)) {
                    self.update_status_from_val(&resp);
                    self.emit(WorkerEvent::Status(self.status.clone()));
                    self.toast("UART settings applied", false);
                }
            }
            WorkerCmd::UartTx {
                mode,
                data,
                line_ending,
                is_plot,
            } => {
                let raw_bytes = if mode.eq_ignore_ascii_case("hex") {
                    match parse_hex_payload(&data) {
                        Ok(b) => b,
                        Err(e) => {
                            self.toast(e, true);
                            return;
                        }
                    }
                } else {
                    let suffix = match line_ending.as_str() {
                        "lf" => "\n",
                        "cr" => "\r",
                        "crlf" => "\r\n",
                        _ => "",
                    };
                    let mut v = data.into_bytes();
                    v.extend_from_slice(suffix.as_bytes());
                    v
                };
                if raw_bytes.is_empty() {
                    self.toast("UART TX payload is empty", true);
                    return;
                }
                let mut sent_ok = true;
                for chunk in raw_bytes.chunks(256) {
                    let hex: String = chunk.iter().map(|b| format!("{:02X}", b)).collect();
                    if self
                        .send_command(&format!("UART TX {}", hex), Duration::from_secs(2))
                        .is_err()
                    {
                        sent_ok = false;
                        break;
                    }
                }
                if sent_ok {
                    let full_hex: String = raw_bytes.iter().map(|b| format!("{:02X}", b)).collect();
                    self.emit(WorkerEvent::UartTxDone {
                        hex: full_hex,
                        len: raw_bytes.len(),
                        is_plot,
                    });
                }
            }
            WorkerCmd::UartRxEnable(en) => {
                let val = if en { 1 } else { 0 };
                if let Ok(resp) =
                    self.send_command(&format!("UART RX {}", val), Duration::from_secs(2))
                {
                    if let Some(v) = resp.get("rx_en").and_then(|v| v.as_u64()) {
                        self.status.uart.rx_en = v as u8;
                    } else {
                        self.status.uart.rx_en = val;
                    }
                    self.emit(WorkerEvent::Status(self.status.clone()));
                }
            }
            WorkerCmd::UartRxBuf(size) => {
                if !(1..=512).contains(&size) {
                    self.toast("RX buffer size must be 1..512", true);
                    return;
                }
                if let Ok(resp) =
                    self.send_command(&format!("UART RXBUF {}", size), Duration::from_secs(2))
                {
                    if let Some(v) = resp.get("rx_buf_size").and_then(|v| v.as_u64()) {
                        self.status.uart.rx_buf_size = v as u16;
                    }
                    self.emit(WorkerEvent::Status(self.status.clone()));
                    self.toast(format!("UART RX buffer set to {} bytes", size), false);
                }
            }
            WorkerCmd::UartBreak(ms) => {
                let clamped = ms.clamp(1, 1000);
                if self
                    .send_command(&format!("UART BREAK {}", clamped), Duration::from_secs(3))
                    .is_ok()
                {
                    self.toast(format!("Sent {} ms UART BREAK", clamped), false);
                }
            }
            WorkerCmd::UartFlush => {
                if self.send_command("UART FLUSH", Duration::from_secs(2)).is_ok() {
                    self.toast("RP2040 UART RX buffer flushed", false);
                }
            }
            WorkerCmd::ApplySpiCfg(cfg) => {
                if cfg.port > 1
                    || !valid_spi_miso(cfg.port).contains(&cfg.miso)
                    || !valid_spi_mosi(cfg.port).contains(&cfg.mosi)
                    || !valid_spi_sck(cfg.port).contains(&cfg.sck)
                    || cfg.cs > 28
                    || [23, 24, 25].contains(&cfg.cs)
                    || cfg.cs == cfg.miso
                    || cfg.cs == cfg.mosi
                    || cfg.cs == cfg.sck
                    || !(10_000..=25_000_000).contains(&cfg.baud)
                {
                    self.toast("Invalid SPI configuration parameters", true);
                    return;
                }
                let line = format!(
                    "SPI CFG {} {} {} {} {} {} {} {} {}",
                    cfg.port,
                    cfg.miso,
                    cfg.cs,
                    cfg.sck,
                    cfg.mosi,
                    cfg.baud,
                    cfg.cpol,
                    cfg.cpha,
                    cfg.cs_act_high
                );
                if let Ok(resp) = self.send_command(&line, Duration::from_secs(2)) {
                    self.update_status_from_val(&resp);
                    self.emit(WorkerEvent::Status(self.status.clone()));
                    self.toast("SPI settings applied", false);
                }
            }
            WorkerCmd::SpiTransfer {
                op,
                format,
                tx_data,
                read_len,
                dummy,
                hold_cs,
                is_plot,
            } => {
                let op_lc = op.trim().to_ascii_lowercase();
                let dummy_val = parse_u8_loose(&dummy).unwrap_or(0xFF);
                let dummy_hex = format!("{:02X}", dummy_val);
                let hold = if hold_cs { 1 } else { 0 };
                let rlen = read_len.clamp(1, 256);

                let tx_hex = if op_lc != "read" {
                    let bytes = if format.eq_ignore_ascii_case("ascii") {
                        tx_data.into_bytes()
                    } else {
                        match parse_hex_payload(&tx_data) {
                            Ok(b) => b,
                            Err(e) => {
                                self.toast(e, true);
                                if is_plot {
                                    self.emit(WorkerEvent::PlotFinished { is_error: true });
                                }
                                return;
                            }
                        }
                    };
                    if bytes.is_empty() || bytes.len() > 256 {
                        self.toast("SPI TX payload must be 1..256 bytes", true);
                        if is_plot {
                            self.emit(WorkerEvent::PlotFinished { is_error: true });
                        }
                        return;
                    }
                    bytes.iter().map(|b| format!("{:02X}", b)).collect::<String>()
                } else {
                    String::new()
                };

                let cmd_line = match op_lc.as_str() {
                    "write" => format!("SPI WRITE {} {}", hold, tx_hex),
                    "read" => format!("SPI READ {} {} {}", hold, rlen, dummy_hex),
                    "wr" => format!("SPI WR {} {} {} {}", hold, tx_hex, rlen, dummy_hex),
                    "xfer" => format!("SPI XFER {} {}", hold, tx_hex),
                    _ => {
                        self.toast("Invalid SPI operation", true);
                        if is_plot {
                            self.emit(WorkerEvent::PlotFinished { is_error: true });
                        }
                        return;
                    }
                };

                match self.send_command(&cmd_line, Duration::from_secs(3)) {
                    Ok(resp) => {
                        let cs_held = resp.get("cs_held").and_then(|x| x.as_u64()).unwrap_or(0) as u8;
                        if self.status.spi.cs_held != cs_held {
                            self.status.spi.cs_held = cs_held;
                            self.emit(WorkerEvent::Status(self.status.clone()));
                        }
                        self.emit(WorkerEvent::SpiXfer {
                            cmd: resp.get("cmd").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                            tx_hex: resp.get("tx_hex").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                            rx_hex: resp.get("rx_hex").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                            ts_us: resp.get("ts_us").and_then(|x| x.as_u64()).unwrap_or(0),
                            cs_held,
                            is_plot,
                        });
                        if is_plot {
                            self.emit(WorkerEvent::PlotFinished { is_error: false });
                        }
                    }
                    Err(_) => {
                        if is_plot {
                            self.emit(WorkerEvent::PlotFinished { is_error: true });
                        }
                    }
                }
            }
            WorkerCmd::SpiSetCs(asserted) => {
                let val = if asserted { 1 } else { 0 };
                if let Ok(resp) =
                    self.send_command(&format!("SPI CS {}", val), Duration::from_secs(2))
                {
                    self.status.spi.cs_held =
                        resp.get("cs_held").and_then(|x| x.as_u64()).unwrap_or(val as u64) as u8;
                    self.emit(WorkerEvent::Status(self.status.clone()));
                }
            }
            WorkerCmd::SpiDiag => {
                if let Ok(resp) = self.send_command("SPI DIAG", Duration::from_secs(2)) {
                    if let Ok(diag) = serde_json::from_value::<SpiDiagResult>(resp) {
                        self.emit(WorkerEvent::SpiDiag(diag));
                    }
                }
            }
            WorkerCmd::ApplyI2cCfg(cfg) => {
                if cfg.port > 1
                    || !valid_i2c_sda(cfg.port).contains(&cfg.sda)
                    || !valid_i2c_scl(cfg.port).contains(&cfg.scl)
                    || !(10_000..=1_000_000).contains(&cfg.baud)
                {
                    self.toast("Invalid I2C configuration parameters", true);
                    return;
                }
                let line = format!(
                    "I2C CFG {} {} {} {} {}",
                    cfg.port, cfg.sda, cfg.scl, cfg.baud, cfg.pullups
                );
                if let Ok(resp) = self.send_command(&line, Duration::from_secs(2)) {
                    self.update_status_from_val(&resp);
                    self.emit(WorkerEvent::Status(self.status.clone()));
                    self.toast("I2C settings applied", false);
                }
            }
            WorkerCmd::I2cScan => {
                if let Ok(resp) = self.send_command("I2C SCAN", Duration::from_secs(4)) {
                    let sda_idle = resp.get("sda_idle").and_then(|v| v.as_u64()).unwrap_or(0) as u8;
                    let scl_idle = resp.get("scl_idle").and_then(|v| v.as_u64()).unwrap_or(0) as u8;
                    let addrs = resp
                        .get("addrs")
                        .and_then(|v| v.as_array())
                        .map(|arr| {
                            arr.iter()
                                .filter_map(|x| x.as_str().map(|s| s.to_string()))
                                .collect::<Vec<_>>()
                        })
                        .unwrap_or_default();
                    self.emit(WorkerEvent::I2cScan {
                        sda_idle,
                        scl_idle,
                        addrs,
                    });
                }
            }
            WorkerCmd::I2cTransfer {
                op,
                format,
                addr,
                tx_data,
                read_len,
                nostop,
                is_plot,
            } => {
                let addr_val = match parse_i2c_addr(&addr) {
                    Ok(a) => a,
                    Err(e) => {
                        self.toast(e, true);
                        if is_plot {
                            self.emit(WorkerEvent::PlotFinished { is_error: true });
                        }
                        return;
                    }
                };
                let addr_hex = format!("{:02X}", addr_val);
                let op_lc = op.trim().to_ascii_lowercase();
                let ns = if nostop { 1 } else { 0 };
                let rlen = read_len.clamp(1, 256);

                let tx_hex = if op_lc != "read" {
                    let bytes = if format.eq_ignore_ascii_case("ascii") {
                        tx_data.into_bytes()
                    } else {
                        match parse_hex_payload(&tx_data) {
                            Ok(b) => b,
                            Err(e) => {
                                self.toast(e, true);
                                if is_plot {
                                    self.emit(WorkerEvent::PlotFinished { is_error: true });
                                }
                                return;
                            }
                        }
                    };
                    if bytes.is_empty() || bytes.len() > 256 {
                        self.toast("I2C TX payload must be 1..256 bytes", true);
                        if is_plot {
                            self.emit(WorkerEvent::PlotFinished { is_error: true });
                        }
                        return;
                    }
                    bytes.iter().map(|b| format!("{:02X}", b)).collect::<String>()
                } else {
                    String::new()
                };

                let cmd_line = match op_lc.as_str() {
                    "write" => format!("I2C WRITE {} {} {}", addr_hex, ns, tx_hex),
                    "read" => format!("I2C READ {} {} {}", addr_hex, ns, rlen),
                    "wr" => format!("I2C WR {} {} {}", addr_hex, tx_hex, rlen),
                    _ => {
                        self.toast("Invalid I2C operation", true);
                        if is_plot {
                            self.emit(WorkerEvent::PlotFinished { is_error: true });
                        }
                        return;
                    }
                };

                match self.send_command(&cmd_line, Duration::from_secs(3)) {
                    Ok(resp) => {
                        self.emit(WorkerEvent::I2cXfer {
                            cmd: resp.get("cmd").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                            addr: resp
                                .get("addr")
                                .and_then(|x| x.as_str())
                                .unwrap_or(&addr_hex)
                                .to_string(),
                            tx_hex: resp.get("tx_hex").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                            rx_hex: resp.get("rx_hex").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                            ts_us: resp.get("ts_us").and_then(|x| x.as_u64()).unwrap_or(0),
                            is_plot,
                        });
                        if is_plot {
                            self.emit(WorkerEvent::PlotFinished { is_error: false });
                        }
                    }
                    Err(_) => {
                        if is_plot {
                            self.emit(WorkerEvent::PlotFinished { is_error: true });
                        }
                    }
                }
            }
        }
    }

    fn connect(&mut self, port_name: &str) {
        self.disconnect(true);
        let builder = serialport::new(port_name, 115_200).timeout(Duration::from_millis(20));
        let mut ser = match builder.open() {
            Ok(s) => s,
            Err(e) => {
                self.toast(format!("Failed to open {}: {}", port_name, e), true);
                return;
            }
        };

        let _ = ser.write_data_terminal_ready(true);
        let _ = ser.write_request_to_send(false);
        thread::sleep(Duration::from_millis(80));
        let _ = ser.clear(serialport::ClearBuffer::Input);

        self.port = Some(ser);
        self.line_buf.clear();

        let pong = match self.send_command("PING", Duration::from_secs(2)) {
            Ok(v) if v.get("type").and_then(|x| x.as_str()) == Some("pong") => v,
            Ok(_) => {
                self.disconnect(true);
                self.toast("Unexpected PING response from device", true);
                return;
            }
            Err(_) => {
                self.disconnect(true);
                return;
            }
        };

        let status = match self.send_command("STATUS", Duration::from_secs(2)) {
            Ok(v) if v.get("type").and_then(|x| x.as_str()) == Some("status") => v,
            Ok(_) => {
                self.disconnect(true);
                self.toast("Unexpected STATUS response from device", true);
                return;
            }
            Err(_) => {
                self.disconnect(true);
                return;
            }
        };

        self.status.connected = true;
        self.status.port = Some(port_name.to_string());
        self.status.fw = serde_json::from_value::<FwInfo>(pong).unwrap_or_default();
        self.update_status_from_val(&status);
        self.emit(WorkerEvent::Status(self.status.clone()));
        self.toast(
            format!(
                "Connected to {} (FW {} v{})",
                port_name, self.status.fw.fw, self.status.fw.ver
            ),
            false,
        );
    }

    fn disconnect(&mut self, silent: bool) {
        self.port = None;
        self.line_buf.clear();
        self.status.connected = false;
        self.status.port = None;
        self.status.fw = FwInfo::default();
        if !silent {
            self.emit(WorkerEvent::Status(self.status.clone()));
        }
    }

    fn update_status_from_val(&mut self, val: &Value) {
        if let Some(m) = val.get("mode").and_then(|x| x.as_str()) {
            if let Some(pm) = ProtocolMode::from_str_loose(m) {
                self.status.mode = pm;
            }
        }
        if let Some(u) = val.get("uart") {
            if let Ok(cfg) = serde_json::from_value::<UartCfg>(u.clone()) {
                self.status.uart = cfg;
            }
        }
        if let Some(s) = val.get("spi") {
            if let Ok(cfg) = serde_json::from_value::<SpiCfg>(s.clone()) {
                self.status.spi = cfg;
            }
        }
        if let Some(i) = val.get("i2c") {
            if let Ok(cfg) = serde_json::from_value::<I2cCfg>(i.clone()) {
                self.status.i2c = cfg;
            }
        }
    }

    fn send_command(&mut self, cmd: &str, timeout: Duration) -> Result<Value, String> {
        let Some(ser) = self.port.as_mut() else {
            let msg = "Device is not connected".to_string();
            self.toast(&msg, true);
            return Err(msg);
        };

        let wire = format!("{}\n", cmd.trim());
        if let Err(e) = ser.write_all(wire.as_bytes()).and_then(|_| ser.flush()) {
            let msg = format!("Serial write failed: {}", e);
            self.disconnect(false);
            self.toast(&msg, true);
            return Err(msg);
        }

        let deadline = Instant::now() + timeout;
        loop {
            if let Some(line) = self.pop_line() {
                if let Ok(val) = serde_json::from_str::<Value>(&line) {
                    match val.get("type").and_then(|v| v.as_str()) {
                        Some("uart_rx") => {
                            self.dispatch_uart_rx(&val);
                            continue;
                        }
                        Some("err") => {
                            let msg = val
                                .get("msg")
                                .and_then(|v| v.as_str())
                                .unwrap_or("Device returned an error")
                                .to_string();
                            self.toast(&msg, true);
                            return Err(msg);
                        }
                        Some("ok") | Some("pong") | Some("status") => return Ok(val),
                        _ => continue,
                    }
                }
                continue;
            }

            if Instant::now() >= deadline {
                let msg = format!("Timeout waiting for response to: {}", cmd);
                self.toast(&msg, true);
                return Err(msg);
            }

            if !self.read_serial_chunk() {
                thread::sleep(Duration::from_millis(2));
            }
        }
    }

    fn poll_incoming_idle(&mut self) {
        if self.port.is_none() {
            return;
        }
        let avail = self
            .port
            .as_ref()
            .and_then(|p| p.bytes_to_read().ok())
            .unwrap_or(0);
        if avail > 0 {
            self.read_serial_chunk();
        }
        while let Some(line) = self.pop_line() {
            if let Ok(val) = serde_json::from_str::<Value>(&line) {
                if val.get("type").and_then(|v| v.as_str()) == Some("uart_rx") {
                    self.dispatch_uart_rx(&val);
                }
            }
        }
    }

    fn read_serial_chunk(&mut self) -> bool {
        let Some(ser) = self.port.as_mut() else {
            return false;
        };
        let mut buf = [0u8; 2048];
        match ser.read(&mut buf) {
            Ok(0) => false,
            Ok(n) => {
                let s = String::from_utf8_lossy(&buf[..n]);
                self.line_buf.push_str(&s);
                true
            }
            Err(ref e)
                if e.kind() == std::io::ErrorKind::TimedOut
                    || e.kind() == std::io::ErrorKind::WouldBlock =>
            {
                false
            }
            Err(e) => {
                let msg = format!("Serial read error: {}", e);
                self.disconnect(false);
                self.toast(msg, true);
                false
            }
        }
    }

    fn pop_line(&mut self) -> Option<String> {
        let pos = self.line_buf.find('\n')?;
        let line = self.line_buf[..pos].trim().to_string();
        self.line_buf.drain(..=pos);
        if line.is_empty() {
            self.pop_line()
        } else {
            Some(line)
        }
    }

    fn dispatch_uart_rx(&self, val: &Value) {
        let hex = val.get("hex").and_then(|v| v.as_str()).unwrap_or("");
        if hex.is_empty() {
            return;
        }
        let ts_us = val.get("ts_us").and_then(|v| v.as_u64()).unwrap_or(0);
        let err = val
            .get("err")
            .and_then(|e| serde_json::from_value::<UartErrFlags>(e.clone()).ok())
            .unwrap_or_default();
        self.emit(WorkerEvent::UartRx {
            ts_us,
            hex: hex.to_string(),
            err,
        });
    }
}

fn parse_u8_loose(s: &str) -> Option<u8> {
    let t = s.trim();
    if let Some(hex) = t.strip_prefix("0x").or_else(|| t.strip_prefix("0X")) {
        u8::from_str_radix(hex, 16).ok()
    } else {
        t.parse::<u8>().ok()
    }
}

pub fn worker_event_to_json(ev: &WorkerEvent) -> Value {
    serde_json::to_value(ev).unwrap_or_else(|_| json!({ "event": "noop" }))
}
