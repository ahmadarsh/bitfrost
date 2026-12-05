import json
import queue
import threading
import time
from typing import Any, Dict, List, Optional

import serial
import serial.tools.list_ports


PICO_VID = 0x2E8A
CMD_RESPONSE_TYPES = {"ok", "err", "pong", "status"}


class SerialManagerError(Exception):
    pass


class SerialManager:
    def __init__(self) -> None:
        self._ser: Optional[serial.Serial] = None
        self._port: Optional[str] = None
        self._fw_info: Dict[str, Any] = {}
        self._mode: str = "UART"
        self._uart_cfg: Dict[str, Any] = {
            "port": 1,
            "tx": 4,
            "rx": 5,
            "baud": 115200,
            "actual_baud": 115200,
            "data_bits": 8,
            "stop_bits": 1,
            "parity": "N",
            "rx_en": 0,
            "tx_inv": 0,
            "rx_inv": 0,
            "rx_buf_size": 64,
        }
        self._spi_cfg: Dict[str, Any] = {
            "port": 0,
            "miso": 16,
            "cs": 17,
            "sck": 18,
            "mosi": 19,
            "baud": 1000000,
            "actual_baud": 1000000,
            "cpol": 0,
            "cpha": 0,
            "cs_act_high": 0,
            "cs_held": 0,
        }
        self._i2c_cfg: Dict[str, Any] = {
            "port": 0,
            "sda": 8,
            "scl": 9,
            "baud": 100000,
            "actual_baud": 100000,
            "pullups": 1,
        }

        self._state_lock = threading.Lock()
        self._cmd_lock = threading.Lock()
        self._resp_cond = threading.Condition()
        self._pending_resp: Optional[Dict[str, Any]] = None
        self._waiting_resp = False

        self._stop_event = threading.Event()
        self._reader_thread: Optional[threading.Thread] = None

        self._sub_lock = threading.Lock()
        self._subscribers: List[queue.Queue] = []

    @staticmethod
    def list_ports() -> List[Dict[str, Any]]:
        ports = []
        for p in serial.tools.list_ports.comports():
            ports.append({
                "device": p.device,
                "description": p.description or p.device,
                "hwid": p.hwid or "",
                "is_pico": (p.vid == PICO_VID),
            })
        ports.sort(key=lambda item: (not item["is_pico"], item["device"]))
        return ports

    def is_connected(self) -> bool:
        with self._state_lock:
            return self._ser is not None and self._ser.is_open

    def get_status(self) -> Dict[str, Any]:
        with self._state_lock:
            return {
                "connected": self._ser is not None and self._ser.is_open,
                "port": self._port,
                "fw": dict(self._fw_info),
                "mode": self._mode,
                "uart": dict(self._uart_cfg),
                "spi": dict(self._spi_cfg),
                "i2c": dict(self._i2c_cfg),
            }

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=500)
        with self._sub_lock:
            self._subscribers.append(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._sub_lock:
            if q in self._subscribers:
                self._subscribers.remove(q)

    def _publish(self, event_type: str, payload: Dict[str, Any]) -> None:
        msg = {"event": event_type, "data": payload}
        with self._sub_lock:
            for q in self._subscribers:
                if q.full():
                    try:
                        q.get_nowait()
                    except queue.Empty:
                        pass
                try:
                    q.put_nowait(msg)
                except queue.Full:
                    pass

    def connect(self, port: str) -> Dict[str, Any]:
        if not port:
            raise SerialManagerError("Port name is required")

        self.disconnect()

        try:
            ser = serial.Serial(
                port=port,
                baudrate=115200,
                timeout=0.05,
                write_timeout=1.0,
            )
            ser.dtr = True
            ser.rts = False
            time.sleep(0.08)
            ser.reset_input_buffer()
        except serial.SerialException as exc:
            raise SerialManagerError(f"Failed to open {port}: {exc}") from exc

        with self._state_lock:
            self._ser = ser
            self._port = port
            self._stop_event.clear()

        self._reader_thread = threading.Thread(
            target=self._reader_loop,
            name="rp2040-serial-reader",
            daemon=True,
        )
        self._reader_thread.start()

        try:
            pong = self.send_command("PING", timeout=2.0)
            if pong.get("type") != "pong":
                raise SerialManagerError("Unexpected PING response from device")
            status = self.send_command("STATUS", timeout=2.0)
            if status.get("type") != "status":
                raise SerialManagerError("Unexpected STATUS response from device")
        except Exception:
            self.disconnect()
            raise

        with self._state_lock:
            self._fw_info = {
                "fw": pong.get("fw", "unknown"),
                "ver": pong.get("ver", ""),
                "modes": pong.get("modes", ["UART"]),
            }
            if isinstance(status.get("mode"), str):
                self._mode = status["mode"]
            if isinstance(status.get("uart"), dict):
                self._uart_cfg = status["uart"]
            if isinstance(status.get("spi"), dict):
                self._spi_cfg = status["spi"]
            if isinstance(status.get("i2c"), dict):
                self._i2c_cfg = status["i2c"]

        snapshot = self.get_status()
        self._publish("status", snapshot)
        return snapshot

    def disconnect(self) -> None:
        self._stop_event.set()
        ser_to_close: Optional[serial.Serial] = None

        with self._state_lock:
            ser_to_close = self._ser
            self._ser = None
            self._port = None
            self._fw_info = {}

        if ser_to_close is not None:
            try:
                if ser_to_close.is_open:
                    ser_to_close.close()
            except serial.SerialException:
                pass

        if self._reader_thread is not None and threading.current_thread() is not self._reader_thread:
            self._reader_thread.join(timeout=1.0)
        self._reader_thread = None

        with self._resp_cond:
            self._pending_resp = None
            self._waiting_resp = False
            self._resp_cond.notify_all()

        self._publish("status", self.get_status())

    def send_command(self, cmd: str, timeout: float = 2.0) -> Dict[str, Any]:
        with self._cmd_lock:
            with self._state_lock:
                ser = self._ser
            if ser is None or not ser.is_open:
                raise SerialManagerError("Device is not connected")

            with self._resp_cond:
                self._pending_resp = None
                self._waiting_resp = True

            try:
                ser.write((cmd.strip() + "\n").encode("ascii"))
                ser.flush()
            except serial.SerialException as exc:
                with self._resp_cond:
                    self._waiting_resp = False
                raise SerialManagerError(f"Serial write failed: {exc}") from exc

            deadline = time.monotonic() + timeout
            with self._resp_cond:
                while self._pending_resp is None:
                    remaining = deadline - time.monotonic()
                    if remaining <= 0 or not self.is_connected():
                        self._waiting_resp = False
                        raise SerialManagerError(f"Timeout waiting for response to: {cmd}")
                    self._resp_cond.wait(timeout=remaining)
                resp = self._pending_resp
                self._pending_resp = None
                self._waiting_resp = False

            with self._state_lock:
                if isinstance(resp.get("mode"), str):
                    self._mode = resp["mode"]
                if isinstance(resp.get("uart"), dict):
                    self._uart_cfg = resp["uart"]
                if isinstance(resp.get("spi"), dict):
                    self._spi_cfg = resp["spi"]
                if isinstance(resp.get("i2c"), dict):
                    self._i2c_cfg = resp["i2c"]
                if resp.get("type") == "ok":
                    cmd_name = resp.get("cmd", "")
                    if cmd_name == "UART RX":
                        self._uart_cfg["rx_en"] = int(resp.get("rx_en", 0))
                    elif cmd_name == "UART RXBUF":
                        self._uart_cfg["rx_buf_size"] = int(resp.get("rx_buf_size", 64))
                    elif cmd_name.startswith("SPI ") and "cs_held" in resp:
                        self._spi_cfg["cs_held"] = int(resp.get("cs_held", 0))

            if resp.get("type") == "err":
                raise SerialManagerError(resp.get("msg", "Device returned an error"))

            return resp

    def _reader_loop(self) -> None:
        while not self._stop_event.is_set():
            with self._state_lock:
                ser = self._ser
            if ser is None or not ser.is_open:
                break

            try:
                raw_line = ser.readline()
            except (serial.SerialException, OSError, ValueError):
                if not self._stop_event.is_set():
                    self._handle_unexpected_disconnect()
                break

            if not raw_line:
                continue

            line = raw_line.decode("utf-8", errors="replace").strip()
            if not line:
                continue

            try:
                msg = json.loads(line)
            except json.JSONDecodeError:
                continue

            msg_type = msg.get("type")
            if msg_type == "uart_rx":
                self._publish("uart_rx", msg)
            elif msg_type in CMD_RESPONSE_TYPES:
                with self._resp_cond:
                    if self._waiting_resp:
                        self._pending_resp = msg
                        self._resp_cond.notify_all()

    def _handle_unexpected_disconnect(self) -> None:
        self._stop_event.set()
        with self._state_lock:
            if self._ser is not None:
                try:
                    self._ser.close()
                except serial.SerialException:
                    pass
                self._ser = None
            self._port = None
            self._fw_info = {}

        with self._resp_cond:
            self._resp_cond.notify_all()

        status = self.get_status()
        status["error"] = "Serial connection lost"
        self._publish("status", status)
