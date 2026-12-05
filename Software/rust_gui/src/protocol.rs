use serde::{Deserialize, Serialize};

pub const PICO_VID: u16 = 0x2E8A;

#[allow(dead_code)]
pub const VALID_CS_GPIOS: &[u8] = &[
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 26, 27, 28,
];

pub fn valid_uart_tx(port: u8) -> &'static [u8] {
    match port {
        0 => &[0, 12, 16],
        1 => &[4, 8],
        _ => &[],
    }
}

pub fn valid_uart_rx(port: u8) -> &'static [u8] {
    match port {
        0 => &[1, 13, 17],
        1 => &[5, 9],
        _ => &[],
    }
}

pub fn valid_spi_miso(port: u8) -> &'static [u8] {
    match port {
        0 => &[0, 4, 16],
        1 => &[8, 12],
        _ => &[],
    }
}

pub fn valid_spi_sck(port: u8) -> &'static [u8] {
    match port {
        0 => &[2, 6, 18],
        1 => &[10, 14],
        _ => &[],
    }
}

pub fn valid_spi_mosi(port: u8) -> &'static [u8] {
    match port {
        0 => &[3, 7, 19],
        1 => &[11, 15],
        _ => &[],
    }
}

pub fn valid_i2c_sda(port: u8) -> &'static [u8] {
    match port {
        0 => &[0, 4, 8, 12, 16, 20],
        1 => &[2, 6, 10, 14, 18, 26],
        _ => &[],
    }
}

pub fn valid_i2c_scl(port: u8) -> &'static [u8] {
    match port {
        0 => &[1, 5, 9, 13, 17, 21],
        1 => &[3, 7, 11, 15, 19, 27],
        _ => &[],
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ProtocolMode {
    #[serde(rename = "UART")]
    Uart,
    #[serde(rename = "SPI")]
    Spi,
    #[serde(rename = "I2C")]
    I2c,
}

impl ProtocolMode {
    pub fn as_str(self) -> &'static str {
        match self {
            ProtocolMode::Uart => "UART",
            ProtocolMode::Spi => "SPI",
            ProtocolMode::I2c => "I2C",
        }
    }

    pub fn from_str_loose(s: &str) -> Option<Self> {
        match s.trim().to_ascii_uppercase().as_str() {
            "UART" => Some(ProtocolMode::Uart),
            "SPI" => Some(ProtocolMode::Spi),
            "I2C" => Some(ProtocolMode::I2c),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct PortInfo {
    pub device: String,
    pub description: String,
    pub is_pico: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct FwInfo {
    #[serde(default)]
    pub fw: String,
    #[serde(default)]
    pub ver: String,
    #[serde(default)]
    pub modes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UartCfg {
    pub port: u8,
    pub tx: u8,
    pub rx: u8,
    pub baud: u32,
    #[serde(default)]
    pub actual_baud: u32,
    pub data_bits: u8,
    pub stop_bits: u8,
    pub parity: String,
    #[serde(default)]
    pub rx_en: u8,
    #[serde(default)]
    pub tx_inv: u8,
    #[serde(default)]
    pub rx_inv: u8,
    #[serde(default = "default_rx_buf_size")]
    pub rx_buf_size: u16,
}

fn default_rx_buf_size() -> u16 {
    64
}

impl Default for UartCfg {
    fn default() -> Self {
        Self {
            port: 1,
            tx: 4,
            rx: 5,
            baud: 115200,
            actual_baud: 115200,
            data_bits: 8,
            stop_bits: 1,
            parity: "N".to_string(),
            rx_en: 0,
            tx_inv: 0,
            rx_inv: 0,
            rx_buf_size: 64,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpiCfg {
    pub port: u8,
    pub miso: u8,
    pub cs: u8,
    pub sck: u8,
    pub mosi: u8,
    pub baud: u32,
    #[serde(default)]
    pub actual_baud: u32,
    pub cpol: u8,
    pub cpha: u8,
    #[serde(default)]
    pub cs_act_high: u8,
    #[serde(default)]
    pub cs_held: u8,
}

impl Default for SpiCfg {
    fn default() -> Self {
        Self {
            port: 0,
            miso: 16,
            cs: 17,
            sck: 18,
            mosi: 19,
            baud: 1_000_000,
            actual_baud: 1_000_000,
            cpol: 0,
            cpha: 0,
            cs_act_high: 0,
            cs_held: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct I2cCfg {
    pub port: u8,
    pub sda: u8,
    pub scl: u8,
    pub baud: u32,
    #[serde(default)]
    pub actual_baud: u32,
    #[serde(default = "default_one")]
    pub pullups: u8,
}

fn default_one() -> u8 {
    1
}

impl Default for I2cCfg {
    fn default() -> Self {
        Self {
            port: 0,
            sda: 8,
            scl: 9,
            baud: 100_000,
            actual_baud: 100_000,
            pullups: 1,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct DeviceStatus {
    pub connected: bool,
    pub port: Option<String>,
    pub fw: FwInfo,
    pub mode: ProtocolMode,
    pub uart: UartCfg,
    pub spi: SpiCfg,
    pub i2c: I2cCfg,
}

impl Default for DeviceStatus {
    fn default() -> Self {
        Self {
            connected: false,
            port: None,
            fw: FwInfo::default(),
            mode: ProtocolMode::Uart,
            uart: UartCfg::default(),
            spi: SpiCfg::default(),
            i2c: I2cCfg::default(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct UartErrFlags {
    #[serde(default)]
    pub fe: u8,
    #[serde(default)]
    pub pe: u8,
    #[serde(default)]
    pub be: u8,
    #[serde(default)]
    pub oe: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpiDiagResult {
    pub cs: SpiDiagCsSer,
    pub miso: SpiDiagPinSer,
    pub sck: SpiDiagPinSer,
    pub mosi: SpiDiagPinSer,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SpiDiagCsSer {
    #[serde(default)]
    pub func: u8,
    #[serde(default)]
    pub dir_out: u8,
    #[serde(default)]
    pub out_idle: u8,
    #[serde(default)]
    pub pad_idle: u8,
    #[serde(default)]
    pub out_asserted: u8,
    #[serde(default)]
    pub pad_asserted: u8,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SpiDiagPinSer {
    #[serde(default)]
    pub func: u8,
    #[serde(default)]
    pub pad: u8,
}

pub fn parse_hex_payload(input: &str) -> Result<Vec<u8>, String> {
    let mut cleaned = String::with_capacity(input.len());
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if i + 1 < chars.len() && chars[i] == '0' && (chars[i + 1] == 'x' || chars[i + 1] == 'X') {
            i += 2;
            continue;
        }
        let ch = chars[i];
        if ch.is_ascii_whitespace() || ch == ',' || ch == ';' || ch == ':' || ch == '-' {
            i += 1;
            continue;
        }
        if !ch.is_ascii_hexdigit() {
            return Err(format!("Invalid hex character '{}'", ch));
        }
        cleaned.push(ch);
        i += 1;
    }
    if cleaned.is_empty() {
        return Err("Hex payload is empty".to_string());
    }
    if cleaned.len() % 2 != 0 {
        return Err("Hex payload must have an even number of hex digits".to_string());
    }
    let mut out = Vec::with_capacity(cleaned.len() / 2);
    for pair in cleaned.as_bytes().chunks_exact(2) {
        let s = std::str::from_utf8(pair).map_err(|_| "UTF-8 error".to_string())?;
        let val = u8::from_str_radix(s, 16).map_err(|e| format!("Hex parse error: {}", e))?;
        out.push(val);
    }
    Ok(out)
}

#[allow(dead_code)]
pub fn bytes_to_hex(bytes: &[u8]) -> String {
    bytes
        .iter()
        .map(|b| format!("{:02X}", b))
        .collect::<Vec<_>>()
        .join(" ")
}

#[allow(dead_code)]
pub fn bytes_to_ascii(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len());
    for &b in bytes {
        match b {
            b'\r' => out.push_str("\\r"),
            b'\n' => out.push_str("\\n"),
            b'\t' => out.push_str("\\t"),
            0x20..=0x7E => out.push(b as char),
            _ => out.push('.'),
        }
    }
    out
}

pub fn parse_i2c_addr(input: &str) -> Result<u8, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("Missing 7-bit I2C address".to_string());
    }
    let hex_str = trimmed
        .strip_prefix("0x")
        .or_else(|| trimmed.strip_prefix("0X"))
        .unwrap_or(trimmed);
    let addr = u8::from_str_radix(hex_str, 16)
        .map_err(|_| format!("Invalid I2C address '{}'", trimmed))?;
    if !(0x08..=0x77).contains(&addr) {
        return Err("7-bit I2C address must be 0x08..0x77".to_string());
    }
    Ok(addr)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_hex_payload() {
        assert_eq!(parse_hex_payload("8D").unwrap(), vec![0x8D]);
        assert_eq!(
            parse_hex_payload("0x07, 0x80 07").unwrap(),
            vec![0x07, 0x80, 0x07]
        );
        assert_eq!(parse_hex_payload("80-AA:55").unwrap(), vec![0x80, 0xAA, 0x55]);
        assert!(parse_hex_payload("").is_err());
        assert!(parse_hex_payload("ABC").is_err());
        assert!(parse_hex_payload("ZZ").is_err());
    }

    #[test]
    fn test_bytes_formatting() {
        let data = [0x48, 0x69, 0x0D, 0x0A, 0x00];
        assert_eq!(bytes_to_hex(&data), "48 69 0D 0A 00");
        assert_eq!(bytes_to_ascii(&data), "Hi\\r\\n.");
    }

    #[test]
    fn test_parse_i2c_addr() {
        assert_eq!(parse_i2c_addr("0x77").unwrap(), 0x77);
        assert_eq!(parse_i2c_addr("69").unwrap(), 0x69);
        assert!(parse_i2c_addr("0x02").is_err());
        assert!(parse_i2c_addr("0x78").is_err());
    }

    #[test]
    fn test_pin_tables() {
        assert!(valid_uart_tx(0).contains(&0));
        assert!(valid_uart_rx(1).contains(&5));
        assert!(valid_spi_miso(0).contains(&16));
        assert!(valid_spi_mosi(0).contains(&19));
        assert!(valid_spi_sck(0).contains(&18));
        assert!(valid_i2c_sda(0).contains(&8));
        assert!(valid_i2c_scl(0).contains(&9));
    }
}
