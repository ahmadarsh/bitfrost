#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod protocol;
mod serial_worker;

use std::borrow::Cow;
use std::rc::Rc;

use protocol::{I2cCfg, ProtocolMode, SpiCfg, UartCfg};
use serde_json::Value;
use serial_worker::{worker_event_to_json, SerialHandle, WorkerCmd, WorkerEvent};
use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy};
use tao::window::{Icon, Window, WindowBuilder, WindowId};
use wry::http::Response;
use wry::{WebView, WebViewBuilder};

const INDEX_HTML: &str = include_str!("../ui/index.html");
const PLOTTER_HTML: &str = include_str!("../ui/plotter.html");
const STYLE_CSS: &str = include_str!("../ui/style.css");
const APP_JS: &str = include_str!("../ui/app.js");
const LOGO_JPG: &[u8] = include_bytes!("../assets/bitfrost_logo.jpg");

enum UserEvent {
    Worker(WorkerEvent),
    IpcMain(String),
    IpcPopout(String),
}

fn load_logo_icon(size: u32) -> Option<Icon> {
    let img = image::load_from_memory(LOGO_JPG).ok()?;
    let resized = img
        .resize_exact(size, size, image::imageops::FilterType::Lanczos3)
        .to_rgba8();
    let mut raw = resized.into_raw();

    let s = size as f32;
    let radius = s * 0.22;
    let half = s * 0.5;
    let inner_half = half - radius;
    for y in 0..size {
        for x in 0..size {
            let px = (x as f32 + 0.5 - half).abs();
            let py = (y as f32 + 0.5 - half).abs();
            let dx = (px - inner_half).max(0.0);
            let dy = (py - inner_half).max(0.0);
            let dist = (dx * dx + dy * dy).sqrt() - radius;
            let alpha = (0.75 - dist).clamp(0.0, 1.0);
            let idx = ((y * size + x) * 4 + 3) as usize;
            raw[idx] = (raw[idx] as f32 * alpha).round() as u8;
        }
    }

    Icon::from_rgba(raw, size, size).ok()
}

fn serve_asset(uri_path: &str) -> Response<Cow<'static, [u8]>> {
    let path = uri_path.split('?').next().unwrap_or("/");
    let (mime, body): (&str, Cow<'static, [u8]>) = match path {
        "/" | "/index.html" => ("text/html; charset=utf-8", Cow::Borrowed(INDEX_HTML.as_bytes())),
        "/plotter" | "/plotter.html" => {
            ("text/html; charset=utf-8", Cow::Borrowed(PLOTTER_HTML.as_bytes()))
        }
        "/style.css" => ("text/css; charset=utf-8", Cow::Borrowed(STYLE_CSS.as_bytes())),
        "/app.js" => (
            "application/javascript; charset=utf-8",
            Cow::Borrowed(APP_JS.as_bytes()),
        ),
        "/logo.jpg" => ("image/jpeg", Cow::Borrowed(LOGO_JPG)),
        _ => ("text/plain; charset=utf-8", Cow::Borrowed(b"Not Found")),
    };

    Response::builder()
        .header("Content-Type", mime)
        .header("Access-Control-Allow-Origin", "*")
        .status(if path == "/" || matches!(path, "/index.html" | "/plotter" | "/plotter.html" | "/style.css" | "/app.js" | "/logo.jpg") {
            200
        } else {
            404
        })
        .body(body)
        .unwrap()
}

fn send_to_webview(wv: &WebView, fn_name: &str, payload: &Value) {
    if let Ok(json_str) = serde_json::to_string(payload) {
        let script = format!("window.{} && window.{}({});", fn_name, fn_name, json_str);
        let _ = wv.evaluate_script(&script);
    }
}

fn build_bitfrost_webview(
    window: &Window,
    url: &str,
    proxy: EventLoopProxy<UserEvent>,
    is_popout: bool,
) -> wry::Result<WebView> {
    WebViewBuilder::new()
        .with_custom_protocol("bitfrost".to_string(), move |_webview_id, request| {
            serve_asset(request.uri().path())
        })
        .with_url(url)
        .with_ipc_handler(move |req| {
            let body = req.body().to_string();
            let ev = if is_popout {
                UserEvent::IpcPopout(body)
            } else {
                UserEvent::IpcMain(body)
            };
            let _ = proxy.send_event(ev);
        })
        .build(window)
}

fn main() {
    let event_loop = EventLoopBuilder::<UserEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();

    let icon = load_logo_icon(128);
    let mut main_builder = WindowBuilder::new()
        .with_title("BITFROST")
        .with_inner_size(LogicalSize::new(1460.0, 900.0))
        .with_min_inner_size(LogicalSize::new(1024.0, 680.0));
    if let Some(ic) = icon.clone() {
        main_builder = main_builder.with_window_icon(Some(ic));
    }
    let main_window = Rc::new(main_builder.build(&event_loop).expect("Failed to create window"));

    let main_webview = build_bitfrost_webview(
        &main_window,
        "http://bitfrost.localhost/",
        proxy.clone(),
        false,
    )
    .expect("Failed to initialize WebView2");

    let worker_proxy = proxy.clone();
    let serial = SerialHandle::spawn(Box::new(move |ev| {
        let _ = worker_proxy.send_event(UserEvent::Worker(ev));
    }));

    let mut popout_win: Option<(WindowId, Window, WebView)> = None;

    event_loop.run(move |event, elwt, control_flow| {
        *control_flow = ControlFlow::Wait;

        match event {
            Event::WindowEvent {
                window_id,
                event: WindowEvent::CloseRequested,
                ..
            } => {
                if window_id == main_window.id() {
                    popout_win = None;
                    *control_flow = ControlFlow::Exit;
                } else if let Some((pid, _, _)) = &popout_win {
                    if window_id == *pid {
                        popout_win = None;
                    }
                }
            }
            Event::UserEvent(user_ev) => match user_ev {
                UserEvent::Worker(ev) => {
                    let payload = worker_event_to_json(&ev);
                    send_to_webview(&main_webview, "__bitfrostEvent", &payload);
                }
                UserEvent::IpcMain(raw) => {
                    let Ok(msg) = serde_json::from_str::<Value>(&raw) else {
                        return;
                    };
                    let action = msg.get("action").and_then(|v| v.as_str()).unwrap_or("");
                    match action {
                        "ready" | "refresh_ports" => {
                            serial.send(WorkerCmd::RefreshPorts);
                        }
                        "connect" => {
                            if let Some(port) = msg.get("port").and_then(|v| v.as_str()) {
                                serial.send(WorkerCmd::Connect(port.to_string()));
                            }
                        }
                        "disconnect" => serial.send(WorkerCmd::Disconnect),
                        "set_mode" => {
                            if let Some(m) = msg
                                .get("mode")
                                .and_then(|v| v.as_str())
                                .and_then(ProtocolMode::from_str_loose)
                            {
                                serial.send(WorkerCmd::SetMode(m));
                            }
                        }
                        "uart_cfg" => {
                            if let Ok(cfg) = serde_json::from_value::<UartCfg>(msg["cfg"].clone()) {
                                serial.send(WorkerCmd::ApplyUartCfg(cfg));
                            }
                        }
                        "uart_tx" => {
                            serial.send(WorkerCmd::UartTx {
                                mode: msg["mode"].as_str().unwrap_or("ascii").to_string(),
                                data: msg["data"].as_str().unwrap_or("").to_string(),
                                line_ending: msg["line_ending"]
                                    .as_str()
                                    .unwrap_or("none")
                                    .to_string(),
                                is_plot: msg["is_plot"].as_bool().unwrap_or(false),
                            });
                        }
                        "uart_rx" => {
                            serial.send(WorkerCmd::UartRxEnable(
                                msg["enabled"].as_bool().unwrap_or(false),
                            ));
                        }
                        "uart_rxbuf" => {
                            let sz = msg["size"].as_u64().unwrap_or(64) as u16;
                            serial.send(WorkerCmd::UartRxBuf(sz));
                        }
                        "uart_break" => {
                            let ms = msg["ms"].as_u64().unwrap_or(10) as u32;
                            serial.send(WorkerCmd::UartBreak(ms));
                        }
                        "uart_flush" => serial.send(WorkerCmd::UartFlush),
                        "spi_cfg" => {
                            if let Ok(cfg) = serde_json::from_value::<SpiCfg>(msg["cfg"].clone()) {
                                serial.send(WorkerCmd::ApplySpiCfg(cfg));
                            }
                        }
                        "spi_transfer" => {
                            serial.send(WorkerCmd::SpiTransfer {
                                op: msg["op"].as_str().unwrap_or("wr").to_string(),
                                format: msg["format"].as_str().unwrap_or("hex").to_string(),
                                tx_data: msg["tx_data"].as_str().unwrap_or("").to_string(),
                                read_len: msg["read_len"].as_u64().unwrap_or(1) as usize,
                                dummy: msg["dummy"].as_str().unwrap_or("0x00").to_string(),
                                hold_cs: msg["hold_cs"].as_bool().unwrap_or(false),
                                is_plot: msg["is_plot"].as_bool().unwrap_or(false),
                            });
                        }
                        "spi_cs" => {
                            serial.send(WorkerCmd::SpiSetCs(
                                msg["asserted"].as_bool().unwrap_or(false),
                            ));
                        }
                        "spi_diag" => serial.send(WorkerCmd::SpiDiag),
                        "i2c_cfg" => {
                            if let Ok(cfg) = serde_json::from_value::<I2cCfg>(msg["cfg"].clone()) {
                                serial.send(WorkerCmd::ApplyI2cCfg(cfg));
                            }
                        }
                        "i2c_scan" => serial.send(WorkerCmd::I2cScan),
                        "i2c_transfer" => {
                            serial.send(WorkerCmd::I2cTransfer {
                                op: msg["op"].as_str().unwrap_or("wr").to_string(),
                                format: msg["format"].as_str().unwrap_or("hex").to_string(),
                                addr: msg["addr"].as_str().unwrap_or("0x77").to_string(),
                                tx_data: msg["tx_data"].as_str().unwrap_or("").to_string(),
                                read_len: msg["read_len"].as_u64().unwrap_or(1) as usize,
                                nostop: msg["nostop"].as_bool().unwrap_or(false),
                                is_plot: msg["is_plot"].as_bool().unwrap_or(false),
                            });
                        }
                        "save_file" => {
                            let filename = msg["filename"].as_str().unwrap_or("export.txt");
                            let content = msg["content"].as_str().unwrap_or("");
                            let ext = if filename.ends_with(".csv") { "csv" } else { "txt" };
                            if let Some(path) = rfd::FileDialog::new()
                                .set_file_name(filename)
                                .add_filter(ext.to_uppercase(), &[ext])
                                .save_file()
                            {
                                let _ = std::fs::write(&path, content);
                            }
                        }
                        "open_popout" => {
                            if let Some((_, w, _)) = &popout_win {
                                w.set_focus();
                            } else {
                                let mut pb = WindowBuilder::new()
                                    .with_title("BITFROST — Live Plotter")
                                    .with_inner_size(LogicalSize::new(1160.0, 700.0));
                                if let Some(ic) = icon.clone() {
                                    pb = pb.with_window_icon(Some(ic));
                                }
                                if let Ok(pw) = pb.build(elwt) {
                                    if let Ok(pwv) = build_bitfrost_webview(
                                        &pw,
                                        "http://bitfrost.localhost/plotter",
                                        proxy.clone(),
                                        true,
                                    ) {
                                        popout_win = Some((pw.id(), pw, pwv));
                                    }
                                }
                            }
                        }
                        "popout_msg" => {
                            if let Some((_, _, pwv)) = &popout_win {
                                send_to_webview(pwv, "__bitfrostPopoutMsg", &msg["payload"]);
                            }
                        }
                        _ => {}
                    }
                }
                UserEvent::IpcPopout(raw) => {
                    let Ok(msg) = serde_json::from_str::<Value>(&raw) else {
                        return;
                    };
                    let action = msg.get("action").and_then(|v| v.as_str()).unwrap_or("");
                    match action {
                        "save_file" => {
                            let filename = msg["filename"].as_str().unwrap_or("plot.csv");
                            let content = msg["content"].as_str().unwrap_or("");
                            if let Some(path) = rfd::FileDialog::new()
                                .set_file_name(filename)
                                .add_filter("CSV", &["csv"])
                                .save_file()
                            {
                                let _ = std::fs::write(&path, content);
                            }
                        }
                        "to_main" => {
                            send_to_webview(&main_webview, "__bitfrostFromPopout", &msg["payload"]);
                        }
                        _ => {}
                    }
                }
            },
            _ => {}
        }
    });
}
