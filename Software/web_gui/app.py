import json
import queue
import re
from typing import Any, Dict

from flask import Flask, Response, jsonify, render_template, request, stream_with_context

from serial_manager import SerialManager, SerialManagerError

app = Flask(__name__)
serial_mgr = SerialManager()

VALID_UART_PINS = {
    0: {"tx": {0, 12, 16}, "rx": {1, 13, 17}},
    1: {"tx": {4, 8}, "rx": {5, 9}},
}

VALID_SPI_PINS = {
    0: {"miso": {0, 4, 16}, "sck": {2, 6, 18}, "mosi": {3, 7, 19}},
    1: {"miso": {8, 12}, "sck": {10, 14}, "mosi": {11, 15}},
}

VALID_I2C_PINS = {
    0: {"sda": {0, 4, 8, 12, 16, 20}, "scl": {1, 5, 9, 13, 17, 21}},
    1: {"sda": {2, 6, 10, 14, 18, 26}, "scl": {3, 7, 11, 15, 19, 27}},
}


def parse_hex_payload(data: str) -> bytes:
    cleaned = re.sub(r"0x", "", data, flags=re.IGNORECASE)
    cleaned = re.sub(r"[\s,;:-]+", "", cleaned)
    if not cleaned:
        raise ValueError("Hex payload is empty")
    if len(cleaned) % 2 != 0 or not re.fullmatch(r"[0-9a-fA-F]+", cleaned):
        raise ValueError("Invalid hex payload (must be even count of hex digits)")
    return bytes.fromhex(cleaned)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/plotter")
def plotter_popout():
    return render_template("plotter.html")


@app.route("/api/ports", methods=["GET"])
def api_ports():
    return jsonify({"ports": serial_mgr.list_ports()})


@app.route("/api/connect", methods=["POST"])
def api_connect():
    body = request.get_json(silent=True) or {}
    port = (body.get("port") or "").strip()
    if not port:
        return jsonify({"error": "Missing 'port'"}), 400
    try:
        status = serial_mgr.connect(port)
        return jsonify(status)
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/disconnect", methods=["POST"])
def api_disconnect():
    serial_mgr.disconnect()
    return jsonify(serial_mgr.get_status())


@app.route("/api/status", methods=["GET"])
def api_status():
    if serial_mgr.is_connected():
        try:
            resp = serial_mgr.send_command("STATUS", timeout=1.5)
            status = serial_mgr.get_status()
            if isinstance(resp.get("uart"), dict):
                status["uart"] = resp["uart"]
            return jsonify(status)
        except SerialManagerError as exc:
            return jsonify({"error": str(exc), **serial_mgr.get_status()}), 502
    return jsonify(serial_mgr.get_status())


@app.route("/api/uart/config", methods=["POST"])
def api_uart_config():
    body: Dict[str, Any] = request.get_json(silent=True) or {}
    try:
        port = int(body["port"])
        tx = int(body["tx"])
        rx = int(body["rx"])
        baud = int(body["baud"])
        data_bits = int(body["data_bits"])
        stop_bits = int(body["stop_bits"])
        parity = str(body["parity"]).strip().upper()
        rx_en = 1 if body.get("rx_en") else 0
        tx_inv = 1 if body.get("tx_inv") else 0
        rx_inv = 1 if body.get("rx_inv") else 0
    except (KeyError, TypeError, ValueError):
        return jsonify({"error": "Invalid or missing UART configuration fields"}), 400

    if port not in VALID_UART_PINS:
        return jsonify({"error": "UART port must be 0 or 1"}), 400
    if tx not in VALID_UART_PINS[port]["tx"]:
        return jsonify({"error": f"Invalid TX pin GPIO{tx} for UART{port}"}), 400
    if rx not in VALID_UART_PINS[port]["rx"]:
        return jsonify({"error": f"Invalid RX pin GPIO{rx} for UART{port}"}), 400
    if baud < 300 or baud > 3000000:
        return jsonify({"error": "Baud rate must be between 300 and 3000000"}), 400
    if data_bits not in (5, 6, 7, 8):
        return jsonify({"error": "Data bits must be 5, 6, 7, or 8"}), 400
    if stop_bits not in (1, 2):
        return jsonify({"error": "Stop bits must be 1 or 2"}), 400
    if parity not in ("N", "E", "O"):
        return jsonify({"error": "Parity must be N, E, or O"}), 400

    cmd = f"UART CFG {port} {tx} {rx} {baud} {data_bits} {stop_bits} {parity} {rx_en} {tx_inv} {rx_inv}"
    try:
        resp = serial_mgr.send_command(cmd, timeout=2.0)
        return jsonify({"ok": True, "uart": resp.get("uart", {})})
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/uart/tx", methods=["POST"])
def api_uart_tx():
    body = request.get_json(silent=True) or {}
    mode = str(body.get("mode", "ascii")).lower()
    data = str(body.get("data", ""))
    line_ending = str(body.get("line_ending", "none")).lower()

    if mode == "ascii":
        suffix = {"none": "", "lf": "\n", "cr": "\r", "crlf": "\r\n"}.get(line_ending)
        if suffix is None:
            return jsonify({"error": "Invalid line_ending"}), 400
        raw_bytes = (data + suffix).encode("utf-8")
    elif mode == "hex":
        try:
            raw_bytes = parse_hex_payload(data)
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
    else:
        return jsonify({"error": "Mode must be 'ascii' or 'hex'"}), 400

    if not raw_bytes:
        return jsonify({"error": "Payload is empty"}), 400

    total_sent = 0
    try:
        for offset in range(0, len(raw_bytes), 256):
            chunk = raw_bytes[offset : offset + 256]
            resp = serial_mgr.send_command(f"UART TX {chunk.hex().upper()}", timeout=2.0)
            total_sent += int(resp.get("len", len(chunk)))
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400

    return jsonify({
        "ok": True,
        "len": total_sent,
        "hex": raw_bytes.hex().upper(),
    })


@app.route("/api/uart/rx", methods=["POST"])
def api_uart_rx():
    body = request.get_json(silent=True) or {}
    if "enabled" not in body:
        return jsonify({"error": "Missing 'enabled' boolean"}), 400
    enabled = 1 if body["enabled"] else 0
    try:
        resp = serial_mgr.send_command(f"UART RX {enabled}", timeout=2.0)
        return jsonify({"ok": True, "rx_en": resp.get("rx_en", enabled)})
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/uart/rxbuf", methods=["POST"])
def api_uart_rxbuf():
    body = request.get_json(silent=True) or {}
    try:
        size = int(body.get("size", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid 'size' value"}), 400
    if size < 1 or size > 512:
        return jsonify({"error": "RX buffer size must be 1..512 bytes"}), 400
    try:
        resp = serial_mgr.send_command(f"UART RXBUF {size}", timeout=2.0)
        return jsonify({"ok": True, "rx_buf_size": resp.get("rx_buf_size", size)})
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/uart/break", methods=["POST"])
def api_uart_break():
    body = request.get_json(silent=True) or {}
    try:
        ms = int(body.get("ms", 10))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid 'ms' value"}), 400
    if ms < 1 or ms > 1000:
        return jsonify({"error": "Break duration must be 1..1000 ms"}), 400
    try:
        resp = serial_mgr.send_command(f"UART BREAK {ms}", timeout=2.5)
        return jsonify({"ok": True, "ms": resp.get("ms", ms)})
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/uart/flush", methods=["POST"])
def api_uart_flush():
    try:
        serial_mgr.send_command("UART FLUSH", timeout=2.0)
        return jsonify({"ok": True})
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/mode", methods=["POST"])
def api_mode():
    body = request.get_json(silent=True) or {}
    mode = str(body.get("mode", "")).strip().upper()
    if mode not in ("UART", "SPI", "I2C"):
        return jsonify({"error": "Mode must be 'UART', 'SPI', or 'I2C'"}), 400
    try:
        resp = serial_mgr.send_command(f"MODE {mode}", timeout=2.0)
        status = serial_mgr.get_status()
        return jsonify({"ok": True, "mode": resp.get("mode", mode), **status})
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/spi/config", methods=["POST"])
def api_spi_config():
    body: Dict[str, Any] = request.get_json(silent=True) or {}
    try:
        port = int(body["port"])
        miso = int(body["miso"])
        cs = int(body["cs"])
        sck = int(body["sck"])
        mosi = int(body["mosi"])
        baud = int(body["baud"])
        cpol = int(body["cpol"])
        cpha = int(body["cpha"])
        cs_act_high = 1 if body.get("cs_act_high") else 0
    except (KeyError, TypeError, ValueError):
        return jsonify({"error": "Invalid or missing SPI configuration fields"}), 400

    if port not in VALID_SPI_PINS:
        return jsonify({"error": "SPI port must be 0 or 1"}), 400
    if miso not in VALID_SPI_PINS[port]["miso"]:
        return jsonify({"error": f"Invalid MISO pin GPIO{miso} for SPI{port}"}), 400
    if sck not in VALID_SPI_PINS[port]["sck"]:
        return jsonify({"error": f"Invalid SCK pin GPIO{sck} for SPI{port}"}), 400
    if mosi not in VALID_SPI_PINS[port]["mosi"]:
        return jsonify({"error": f"Invalid MOSI pin GPIO{mosi} for SPI{port}"}), 400
    if cs < 0 or cs > 28 or cs in (23, 24, 25):
        return jsonify({"error": f"Invalid CS pin GPIO{cs}"}), 400
    if cs in (miso, sck, mosi):
        return jsonify({"error": "CS pin must be distinct from MISO, SCK, and MOSI"}), 400
    if baud < 10000 or baud > 25000000:
        return jsonify({"error": "SPI clock must be between 10000 and 25000000 Hz"}), 400
    if cpol not in (0, 1) or cpha not in (0, 1):
        return jsonify({"error": "CPOL and CPHA must be 0 or 1"}), 400

    cmd = f"SPI CFG {port} {miso} {cs} {sck} {mosi} {baud} {cpol} {cpha} {cs_act_high}"
    try:
        resp = serial_mgr.send_command(cmd, timeout=2.0)
        return jsonify({"ok": True, "spi": resp.get("spi", {})})
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/spi/transfer", methods=["POST"])
def api_spi_transfer():
    body = request.get_json(silent=True) or {}
    op = str(body.get("op", "wr")).strip().lower()
    fmt = str(body.get("format", "hex")).strip().lower()
    tx_data = str(body.get("tx_data", ""))
    hold_cs = 1 if body.get("hold_cs") else 0

    if op not in ("write", "read", "wr", "xfer"):
        return jsonify({"error": "Operation must be 'write', 'read', 'wr', or 'xfer'"}), 400
    if fmt not in ("hex", "ascii"):
        return jsonify({"error": "Format must be 'hex' or 'ascii'"}), 400

    dummy_raw = body.get("dummy", 0xFF)
    try:
        if isinstance(dummy_raw, str):
            dummy_val = int(dummy_raw.strip(), 0)
        else:
            dummy_val = int(dummy_raw)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid dummy byte"}), 400
    if dummy_val < 0 or dummy_val > 255:
        return jsonify({"error": "Dummy byte must be 0x00..0xFF"}), 400
    dummy_hex = f"{dummy_val:02X}"

    tx_bytes = b""
    if op in ("write", "wr", "xfer"):
        if fmt == "ascii":
            tx_bytes = tx_data.encode("utf-8")
            if not tx_bytes:
                return jsonify({"error": "TX payload is empty"}), 400
        else:
            try:
                tx_bytes = parse_hex_payload(tx_data)
            except ValueError as exc:
                return jsonify({"error": str(exc)}), 400
        if len(tx_bytes) > 256:
            return jsonify({"error": "SPI TX payload exceeds 256 byte limit"}), 400

    read_len = 0
    if op in ("read", "wr"):
        try:
            read_len = int(body.get("read_len", 1))
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid read_len"}), 400
        if read_len < 1 or read_len > 256:
            return jsonify({"error": "Read length must be 1..256 bytes"}), 400

    tx_hex = tx_bytes.hex().upper()
    if op == "write":
        cmd = f"SPI WRITE {hold_cs} {tx_hex}"
    elif op == "read":
        cmd = f"SPI READ {hold_cs} {read_len} {dummy_hex}"
    elif op == "wr":
        cmd = f"SPI WR {hold_cs} {tx_hex} {read_len} {dummy_hex}"
    else:
        cmd = f"SPI XFER {hold_cs} {tx_hex}"

    try:
        resp = serial_mgr.send_command(cmd, timeout=3.0)
        return jsonify({
            "ok": True,
            "op": op,
            "cmd": resp.get("cmd", ""),
            "tx_hex": resp.get("tx_hex", ""),
            "rx_hex": resp.get("rx_hex", ""),
            "tx_len": resp.get("tx_len", 0),
            "rx_len": resp.get("rx_len", 0),
            "ts_us": resp.get("ts_us", 0),
            "cs_held": resp.get("cs_held", 0),
        })
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/spi/cs", methods=["POST"])
def api_spi_cs():
    body = request.get_json(silent=True) or {}
    if "asserted" not in body:
        return jsonify({"error": "Missing 'asserted' boolean"}), 400
    asserted = 1 if body["asserted"] else 0
    try:
        resp = serial_mgr.send_command(f"SPI CS {asserted}", timeout=2.0)
        return jsonify({"ok": True, "cs_held": resp.get("cs_held", asserted)})
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/i2c/config", methods=["POST"])
def api_i2c_config():
    body: Dict[str, Any] = request.get_json(silent=True) or {}
    try:
        port = int(body["port"])
        sda = int(body["sda"])
        scl = int(body["scl"])
        baud = int(body["baud"])
        pullups = 1 if body.get("pullups", True) else 0
    except (KeyError, TypeError, ValueError):
        return jsonify({"error": "Invalid or missing I2C configuration fields"}), 400

    if port not in VALID_I2C_PINS:
        return jsonify({"error": "I2C port must be 0 or 1"}), 400
    if sda not in VALID_I2C_PINS[port]["sda"]:
        return jsonify({"error": f"Invalid SDA pin GPIO{sda} for I2C{port}"}), 400
    if scl not in VALID_I2C_PINS[port]["scl"]:
        return jsonify({"error": f"Invalid SCL pin GPIO{scl} for I2C{port}"}), 400
    if baud < 10000 or baud > 1000000:
        return jsonify({"error": "I2C clock must be between 10000 and 1000000 Hz"}), 400

    cmd = f"I2C CFG {port} {sda} {scl} {baud} {pullups}"
    try:
        resp = serial_mgr.send_command(cmd, timeout=2.0)
        return jsonify({"ok": True, "i2c": resp.get("i2c", {})})
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/i2c/scan", methods=["POST"])
def api_i2c_scan():
    try:
        resp = serial_mgr.send_command("I2C SCAN", timeout=4.0)
        return jsonify({
            "ok": True,
            "sda_idle": resp.get("sda_idle", 0),
            "scl_idle": resp.get("scl_idle", 0),
            "addrs": resp.get("addrs", []),
        })
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/i2c/transfer", methods=["POST"])
def api_i2c_transfer():
    body = request.get_json(silent=True) or {}
    op = str(body.get("op", "wr")).strip().lower()
    fmt = str(body.get("format", "hex")).strip().lower()
    tx_data = str(body.get("tx_data", ""))
    nostop = 1 if body.get("nostop") else 0

    if op not in ("write", "read", "wr"):
        return jsonify({"error": "Operation must be 'write', 'read', or 'wr'"}), 400
    if fmt not in ("hex", "ascii"):
        return jsonify({"error": "Format must be 'hex' or 'ascii'"}), 400

    addr_raw = body.get("addr")
    if addr_raw is None or str(addr_raw).strip() == "":
        return jsonify({"error": "Missing 7-bit I2C address"}), 400
    try:
        if isinstance(addr_raw, str):
            addr_str = addr_raw.strip().lower()
            if addr_str.startswith("0x"):
                addr_str = addr_str[2:]
            addr_val = int(addr_str, 16)
        else:
            addr_val = int(addr_raw)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid 7-bit I2C address"}), 400
    if addr_val < 0x08 or addr_val > 0x77:
        return jsonify({"error": "7-bit I2C address must be 0x08..0x77"}), 400
    addr_hex = f"{addr_val:02X}"

    tx_bytes = b""
    if op in ("write", "wr"):
        if fmt == "ascii":
            tx_bytes = tx_data.encode("utf-8")
            if not tx_bytes:
                return jsonify({"error": "TX payload is empty"}), 400
        else:
            try:
                tx_bytes = parse_hex_payload(tx_data)
            except ValueError as exc:
                return jsonify({"error": str(exc)}), 400
        if len(tx_bytes) > 256:
            return jsonify({"error": "I2C TX payload exceeds 256 byte limit"}), 400

    read_len = 0
    if op in ("read", "wr"):
        try:
            read_len = int(body.get("read_len", 1))
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid read_len"}), 400
        if read_len < 1 or read_len > 256:
            return jsonify({"error": "Read length must be 1..256 bytes"}), 400

    tx_hex = tx_bytes.hex().upper()
    if op == "write":
        cmd = f"I2C WRITE {addr_hex} {nostop} {tx_hex}"
    elif op == "read":
        cmd = f"I2C READ {addr_hex} {nostop} {read_len}"
    else:
        cmd = f"I2C WR {addr_hex} {tx_hex} {read_len}"

    try:
        resp = serial_mgr.send_command(cmd, timeout=3.0)
        return jsonify({
            "ok": True,
            "op": op,
            "cmd": resp.get("cmd", ""),
            "addr": resp.get("addr", addr_hex),
            "tx_hex": resp.get("tx_hex", ""),
            "rx_hex": resp.get("rx_hex", ""),
            "tx_len": resp.get("tx_len", 0),
            "rx_len": resp.get("rx_len", 0),
            "ts_us": resp.get("ts_us", 0),
        })
    except SerialManagerError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/events", methods=["GET"])
def api_events():
    sub_queue = serial_mgr.subscribe()

    @stream_with_context
    def event_stream():
        try:
            initial = json.dumps(serial_mgr.get_status())
            yield f"event: status\ndata: {initial}\n\n"
            while True:
                try:
                    msg = sub_queue.get(timeout=15.0)
                    ev = msg["event"]
                    data = json.dumps(msg["data"])
                    yield f"event: {ev}\ndata: {data}\n\n"
                except queue.Empty:
                    yield ": keepalive\n\n"
        finally:
            serial_mgr.unsubscribe(sub_queue)

    return Response(
        event_stream(),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=True)
