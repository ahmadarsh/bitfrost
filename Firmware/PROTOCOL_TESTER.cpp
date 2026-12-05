#include <cctype>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>

#include "i2c_controller.h"
#include "pico/stdlib.h"
#include "spi_controller.h"
#include "uart_controller.h"

namespace {

constexpr size_t CMD_BUF_SIZE = 1024;
constexpr size_t MAX_TX_BYTES = 256;
constexpr size_t MAX_SPI_BYTES = 256;
constexpr size_t MAX_I2C_BYTES = 256;
constexpr size_t MAX_RX_STAGE = 512;

enum ActiveMode {
    MODE_UART = 0,
    MODE_SPI = 1,
    MODE_I2C = 2,
};

ActiveMode s_active_mode = MODE_UART;

char s_cmd_buf[CMD_BUF_SIZE];
size_t s_cmd_len = 0;

uint8_t s_rx_stage[MAX_RX_STAGE];
size_t s_rx_stage_len = 0;
uint8_t s_rx_stage_err = 0;
uint64_t s_rx_stage_first_ts_us = 0;
uint64_t s_rx_stage_last_byte_us = 0;

void clear_rx_stage(void) {
    s_rx_stage_len = 0;
    s_rx_stage_err = 0;
    s_rx_stage_first_ts_us = 0;
    s_rx_stage_last_byte_us = 0;
}

const char* mode_name(ActiveMode m) {
    if (m == MODE_SPI) return "SPI";
    if (m == MODE_I2C) return "I2C";
    return "UART";
}

void print_uart_json(const UartConfig& c) {
    printf("{\"port\":%u,\"tx\":%u,\"rx\":%u,\"baud\":%lu,\"actual_baud\":%lu,"
           "\"data_bits\":%u,\"stop_bits\":%u,\"parity\":\"%c\","
           "\"rx_en\":%d,\"tx_inv\":%d,\"rx_inv\":%d,\"rx_buf_size\":%u}",
           static_cast<unsigned>(c.port),
           static_cast<unsigned>(c.tx_pin),
           static_cast<unsigned>(c.rx_pin),
           static_cast<unsigned long>(c.baud),
           static_cast<unsigned long>(c.actual_baud),
           static_cast<unsigned>(c.data_bits),
           static_cast<unsigned>(c.stop_bits),
           c.parity,
           c.rx_en ? 1 : 0,
           c.tx_inv ? 1 : 0,
           c.rx_inv ? 1 : 0,
           static_cast<unsigned>(c.rx_buf_size));
}

void print_spi_json(const SpiConfig& s) {
    printf("{\"port\":%u,\"miso\":%u,\"cs\":%u,\"sck\":%u,\"mosi\":%u,"
           "\"baud\":%lu,\"actual_baud\":%lu,\"cpol\":%u,\"cpha\":%u,"
           "\"cs_act_high\":%d,\"cs_held\":%d}",
           static_cast<unsigned>(s.port),
           static_cast<unsigned>(s.miso_pin),
           static_cast<unsigned>(s.cs_pin),
           static_cast<unsigned>(s.sck_pin),
           static_cast<unsigned>(s.mosi_pin),
           static_cast<unsigned long>(s.baud),
           static_cast<unsigned long>(s.actual_baud),
           static_cast<unsigned>(s.cpol),
           static_cast<unsigned>(s.cpha),
           s.cs_active_high ? 1 : 0,
           s.cs_held ? 1 : 0);
}

void print_i2c_json(const I2cConfig& c) {
    printf("{\"port\":%u,\"sda\":%u,\"scl\":%u,\"baud\":%lu,\"actual_baud\":%lu,\"pullups\":%d}",
           static_cast<unsigned>(c.port),
           static_cast<unsigned>(c.sda_pin),
           static_cast<unsigned>(c.scl_pin),
           static_cast<unsigned long>(c.baud),
           static_cast<unsigned long>(c.actual_baud),
           c.pullups ? 1 : 0);
}

void send_err(const char* msg) {
    printf("{\"type\":\"err\",\"msg\":\"%s\"}\n", msg);
    fflush(stdout);
}

int hex_nibble(char ch) {
    if (ch >= '0' && ch <= '9') return ch - '0';
    if (ch >= 'a' && ch <= 'f') return 10 + (ch - 'a');
    if (ch >= 'A' && ch <= 'F') return 10 + (ch - 'A');
    return -1;
}

bool decode_hex_bytes(const char* hex_str, uint8_t* out, size_t max_bytes, size_t* out_len, const char** err_msg) {
    if (!hex_str) {
        if (err_msg) *err_msg = "missing hex payload";
        return false;
    }
    while (*hex_str == ' ' || *hex_str == '\t') ++hex_str;
    size_t slen = std::strlen(hex_str);
    while (slen > 0 && (hex_str[slen - 1] == ' ' || hex_str[slen - 1] == '\t')) --slen;

    if (slen == 0 || (slen % 2) != 0) {
        if (err_msg) *err_msg = "hex length must be even and non-empty";
        return false;
    }
    size_t byte_len = slen / 2;
    if (byte_len > max_bytes) {
        if (err_msg) *err_msg = "payload exceeds 256 byte limit";
        return false;
    }
    for (size_t i = 0; i < byte_len; ++i) {
        int hi = hex_nibble(hex_str[i * 2]);
        int lo = hex_nibble(hex_str[i * 2 + 1]);
        if (hi < 0 || lo < 0) {
            if (err_msg) *err_msg = "invalid hex character";
            return false;
        }
        out[i] = static_cast<uint8_t>((hi << 4) | lo);
    }
    *out_len = byte_len;
    return true;
}

void encode_hex_bytes(const uint8_t* data, size_t len, char* hex_out) {
    static const char HEX_LUT[] = "0123456789ABCDEF";
    for (size_t i = 0; i < len; ++i) {
        hex_out[i * 2] = HEX_LUT[(data[i] >> 4) & 0x0Fu];
        hex_out[i * 2 + 1] = HEX_LUT[data[i] & 0x0Fu];
    }
    hex_out[len * 2] = '\0';
}

bool parse_uint32(const char* tok, uint32_t* out) {
    if (!tok || *tok == '\0') return false;
    char* end = nullptr;
    unsigned long val = std::strtoul(tok, &end, 10);
    if (*end != '\0') return false;
    *out = static_cast<uint32_t>(val);
    return true;
}

int split_tokens(char* str, char** tokens, int max_tokens) {
    int count = 0;
    char* tok = std::strtok(str, " \t");
    while (tok && count < max_tokens) {
        tokens[count++] = tok;
        tok = std::strtok(nullptr, " \t");
    }
    if (tok != nullptr) {
        return -1;
    }
    return count;
}

void switch_to_mode(ActiveMode target) {
    if (s_active_mode == target) {
        return;
    }
    if (s_active_mode == MODE_UART) {
        clear_rx_stage();
        uart_ctrl_deinit();
    } else if (s_active_mode == MODE_SPI) {
        spi_ctrl_deinit();
    } else if (s_active_mode == MODE_I2C) {
        i2c_ctrl_deinit();
    }

    if (target == MODE_UART) {
        clear_rx_stage();
        uart_ctrl_reinit();
    } else if (target == MODE_SPI) {
        spi_ctrl_reinit();
    } else if (target == MODE_I2C) {
        i2c_ctrl_reinit();
    }
    s_active_mode = target;
}

void handle_uart_cfg(char* args) {
    char* tokens[10] = {};
    if (split_tokens(args, tokens, 10) != 10) {
        send_err("UART CFG requires 10 arguments");
        return;
    }

    uint32_t port = 0, tx = 0, rx = 0, baud = 0, data_bits = 0, stop_bits = 0;
    uint32_t rx_en = 0, tx_inv = 0, rx_inv = 0;

    if (!parse_uint32(tokens[0], &port) ||
        !parse_uint32(tokens[1], &tx) ||
        !parse_uint32(tokens[2], &rx) ||
        !parse_uint32(tokens[3], &baud) ||
        !parse_uint32(tokens[4], &data_bits) ||
        !parse_uint32(tokens[5], &stop_bits) ||
        std::strlen(tokens[6]) != 1 ||
        !parse_uint32(tokens[7], &rx_en) ||
        !parse_uint32(tokens[8], &tx_inv) ||
        !parse_uint32(tokens[9], &rx_inv)) {
        send_err("invalid UART CFG argument format");
        return;
    }

    if (s_active_mode != MODE_UART) {
        if (s_active_mode == MODE_SPI) spi_ctrl_deinit();
        if (s_active_mode == MODE_I2C) i2c_ctrl_deinit();
        s_active_mode = MODE_UART;
    }

    UartConfig req = {};
    req.port = static_cast<uint8_t>(port);
    req.tx_pin = static_cast<uint8_t>(tx);
    req.rx_pin = static_cast<uint8_t>(rx);
    req.baud = baud;
    req.data_bits = static_cast<uint8_t>(data_bits);
    req.stop_bits = static_cast<uint8_t>(stop_bits);
    req.parity = tokens[6][0];
    req.rx_en = (rx_en != 0);
    req.tx_inv = (tx_inv != 0);
    req.rx_inv = (rx_inv != 0);

    UartConfig applied = {};
    const char* err_msg = nullptr;
    if (!uart_ctrl_configure(req, &applied, &err_msg)) {
        send_err(err_msg ? err_msg : "UART CFG failed");
        return;
    }

    printf("{\"type\":\"ok\",\"cmd\":\"UART CFG\",\"mode\":\"UART\",\"uart\":");
    print_uart_json(applied);
    printf("}\n");
    fflush(stdout);
}

void handle_uart_tx(const char* hex_str) {
    if (s_active_mode != MODE_UART) {
        send_err("device is not in UART mode");
        return;
    }
    uint8_t buf[MAX_TX_BYTES];
    size_t byte_len = 0;
    const char* err_msg = nullptr;
    if (!decode_hex_bytes(hex_str, buf, MAX_TX_BYTES, &byte_len, &err_msg)) {
        send_err(err_msg ? err_msg : "invalid UART TX payload");
        return;
    }

    uart_ctrl_tx_bytes(buf, byte_len);
    printf("{\"type\":\"ok\",\"cmd\":\"UART TX\",\"len\":%u}\n", static_cast<unsigned>(byte_len));
    fflush(stdout);
}

void handle_spi_cfg(char* args) {
    // Expected: <port> <miso> <cs> <sck> <mosi> <baud> <cpol> <cpha> <cs_act_high>
    char* tokens[9] = {};
    if (split_tokens(args, tokens, 9) != 9) {
        send_err("SPI CFG requires 9 arguments");
        return;
    }

    uint32_t port = 0, miso = 0, cs = 0, sck = 0, mosi = 0;
    uint32_t baud = 0, cpol = 0, cpha = 0, cs_act_high = 0;

    if (!parse_uint32(tokens[0], &port) ||
        !parse_uint32(tokens[1], &miso) ||
        !parse_uint32(tokens[2], &cs) ||
        !parse_uint32(tokens[3], &sck) ||
        !parse_uint32(tokens[4], &mosi) ||
        !parse_uint32(tokens[5], &baud) ||
        !parse_uint32(tokens[6], &cpol) ||
        !parse_uint32(tokens[7], &cpha) ||
        !parse_uint32(tokens[8], &cs_act_high)) {
        send_err("invalid SPI CFG argument format");
        return;
    }

    if (s_active_mode != MODE_SPI) {
        if (s_active_mode == MODE_UART) {
            clear_rx_stage();
            uart_ctrl_deinit();
        } else if (s_active_mode == MODE_I2C) {
            i2c_ctrl_deinit();
        }
        s_active_mode = MODE_SPI;
    }

    SpiConfig req = {};
    req.port = static_cast<uint8_t>(port);
    req.miso_pin = static_cast<uint8_t>(miso);
    req.cs_pin = static_cast<uint8_t>(cs);
    req.sck_pin = static_cast<uint8_t>(sck);
    req.mosi_pin = static_cast<uint8_t>(mosi);
    req.baud = baud;
    req.cpol = static_cast<uint8_t>(cpol);
    req.cpha = static_cast<uint8_t>(cpha);
    req.cs_active_high = (cs_act_high != 0);

    SpiConfig applied = {};
    const char* err_msg = nullptr;
    if (!spi_ctrl_configure(req, &applied, &err_msg)) {
        send_err(err_msg ? err_msg : "SPI CFG failed");
        return;
    }

    printf("{\"type\":\"ok\",\"cmd\":\"SPI CFG\",\"mode\":\"SPI\",\"spi\":");
    print_spi_json(applied);
    printf("}\n");
    fflush(stdout);
}

void print_spi_result(const char* cmd, const uint8_t* tx, size_t tx_len, const uint8_t* rx, size_t rx_len) {
    char tx_hex[MAX_SPI_BYTES * 2 + 1];
    char rx_hex[MAX_SPI_BYTES * 2 + 1];
    tx_hex[0] = '\0';
    rx_hex[0] = '\0';
    if (tx && tx_len > 0) encode_hex_bytes(tx, tx_len, tx_hex);
    if (rx && rx_len > 0) encode_hex_bytes(rx, rx_len, rx_hex);

    SpiConfig cfg = spi_ctrl_get_config();
    uint64_t ts_us = time_us_64();
    printf("{\"type\":\"ok\",\"cmd\":\"%s\",\"tx_hex\":\"%s\",\"rx_hex\":\"%s\","
           "\"tx_len\":%u,\"rx_len\":%u,\"ts_us\":%llu,\"cs_held\":%d}\n",
           cmd,
           tx_hex,
           rx_hex,
           static_cast<unsigned>(tx_len),
           static_cast<unsigned>(rx_len),
           static_cast<unsigned long long>(ts_us),
           cfg.cs_held ? 1 : 0);
    fflush(stdout);
}

void handle_spi_write(char* args) {
    if (s_active_mode != MODE_SPI) {
        send_err("device is not in SPI mode");
        return;
    }
    char* tokens[2] = {};
    if (split_tokens(args, tokens, 2) != 2) {
        send_err("SPI WRITE expects <hold_cs> <tx_hex>");
        return;
    }
    uint32_t hold_cs = 0;
    if (!parse_uint32(tokens[0], &hold_cs) || hold_cs > 1) {
        send_err("invalid hold_cs flag");
        return;
    }
    uint8_t tx_buf[MAX_SPI_BYTES];
    size_t tx_len = 0;
    const char* err_msg = nullptr;
    if (!decode_hex_bytes(tokens[1], tx_buf, MAX_SPI_BYTES, &tx_len, &err_msg)) {
        send_err(err_msg ? err_msg : "invalid SPI WRITE payload");
        return;
    }
    if (!spi_ctrl_write(tx_buf, tx_len, hold_cs != 0)) {
        send_err("SPI WRITE failed");
        return;
    }
    print_spi_result("SPI WRITE", tx_buf, tx_len, nullptr, 0);
}

void handle_spi_read(char* args) {
    if (s_active_mode != MODE_SPI) {
        send_err("device is not in SPI mode");
        return;
    }
    char* tokens[3] = {};
    if (split_tokens(args, tokens, 3) != 3) {
        send_err("SPI READ expects <hold_cs> <len> <dummy_hex>");
        return;
    }
    uint32_t hold_cs = 0, rx_len = 0;
    if (!parse_uint32(tokens[0], &hold_cs) || hold_cs > 1 ||
        !parse_uint32(tokens[1], &rx_len) || rx_len < 1 || rx_len > MAX_SPI_BYTES) {
        send_err("invalid SPI READ parameters (len 1..256)");
        return;
    }
    uint8_t dummy = 0xFF;
    size_t dummy_len = 0;
    const char* err_msg = nullptr;
    if (!decode_hex_bytes(tokens[2], &dummy, 1, &dummy_len, &err_msg) || dummy_len != 1) {
        send_err("invalid dummy byte hex");
        return;
    }
    uint8_t rx_buf[MAX_SPI_BYTES];
    if (!spi_ctrl_read(rx_buf, rx_len, dummy, hold_cs != 0)) {
        send_err("SPI READ failed");
        return;
    }
    print_spi_result("SPI READ", nullptr, 0, rx_buf, rx_len);
}

void handle_spi_wr(char* args) {
    if (s_active_mode != MODE_SPI) {
        send_err("device is not in SPI mode");
        return;
    }
    char* tokens[4] = {};
    if (split_tokens(args, tokens, 4) != 4) {
        send_err("SPI WR expects <hold_cs> <tx_hex> <read_len> <dummy_hex>");
        return;
    }
    uint32_t hold_cs = 0, rx_len = 0;
    if (!parse_uint32(tokens[0], &hold_cs) || hold_cs > 1 ||
        !parse_uint32(tokens[2], &rx_len) || rx_len < 1 || rx_len > MAX_SPI_BYTES) {
        send_err("invalid SPI WR parameters (read_len 1..256)");
        return;
    }
    uint8_t tx_buf[MAX_SPI_BYTES];
    size_t tx_len = 0;
    const char* err_msg = nullptr;
    if (!decode_hex_bytes(tokens[1], tx_buf, MAX_SPI_BYTES, &tx_len, &err_msg)) {
        send_err(err_msg ? err_msg : "invalid SPI WR tx payload");
        return;
    }
    uint8_t dummy = 0xFF;
    size_t dummy_len = 0;
    if (!decode_hex_bytes(tokens[3], &dummy, 1, &dummy_len, &err_msg) || dummy_len != 1) {
        send_err("invalid dummy byte hex");
        return;
    }
    uint8_t rx_buf[MAX_SPI_BYTES];
    if (!spi_ctrl_write_read(tx_buf, tx_len, rx_buf, rx_len, dummy, hold_cs != 0)) {
        send_err("SPI WR failed");
        return;
    }
    print_spi_result("SPI WR", tx_buf, tx_len, rx_buf, rx_len);
}

void handle_spi_xfer(char* args) {
    if (s_active_mode != MODE_SPI) {
        send_err("device is not in SPI mode");
        return;
    }
    char* tokens[2] = {};
    if (split_tokens(args, tokens, 2) != 2) {
        send_err("SPI XFER expects <hold_cs> <tx_hex>");
        return;
    }
    uint32_t hold_cs = 0;
    if (!parse_uint32(tokens[0], &hold_cs) || hold_cs > 1) {
        send_err("invalid hold_cs flag");
        return;
    }
    uint8_t tx_buf[MAX_SPI_BYTES];
    uint8_t rx_buf[MAX_SPI_BYTES];
    size_t len = 0;
    const char* err_msg = nullptr;
    if (!decode_hex_bytes(tokens[1], tx_buf, MAX_SPI_BYTES, &len, &err_msg)) {
        send_err(err_msg ? err_msg : "invalid SPI XFER payload");
        return;
    }
    if (!spi_ctrl_xfer(tx_buf, rx_buf, len, hold_cs != 0)) {
        send_err("SPI XFER failed");
        return;
    }
    print_spi_result("SPI XFER", tx_buf, len, rx_buf, len);
}

void send_i2c_pico_err(int pico_err) {
    if (pico_err == PICO_ERROR_TIMEOUT) {
        send_err("I2C timeout (check SDA/SCL pull-ups or bus short)");
    } else if (pico_err == PICO_ERROR_GENERIC) {
        send_err("I2C NACK (no device ACK at address)");
    } else {
        send_err("I2C transfer error");
    }
}

void print_i2c_result(const char* cmd, uint8_t addr, const uint8_t* tx, size_t tx_len, const uint8_t* rx, size_t rx_len) {
    char tx_hex[MAX_I2C_BYTES * 2 + 1];
    char rx_hex[MAX_I2C_BYTES * 2 + 1];
    tx_hex[0] = '\0';
    rx_hex[0] = '\0';
    if (tx && tx_len > 0) encode_hex_bytes(tx, tx_len, tx_hex);
    if (rx && rx_len > 0) encode_hex_bytes(rx, rx_len, rx_hex);

    uint64_t ts_us = time_us_64();
    printf("{\"type\":\"ok\",\"cmd\":\"%s\",\"addr\":\"%02X\",\"tx_hex\":\"%s\",\"rx_hex\":\"%s\","
           "\"tx_len\":%u,\"rx_len\":%u,\"ts_us\":%llu}\n",
           cmd,
           static_cast<unsigned>(addr),
           tx_hex,
           rx_hex,
           static_cast<unsigned>(tx_len),
           static_cast<unsigned>(rx_len),
           static_cast<unsigned long long>(ts_us));
    fflush(stdout);
}

void handle_i2c_cfg(char* args) {
    // Expected: <port> <sda> <scl> <baud> <pullups>
    char* tokens[5] = {};
    if (split_tokens(args, tokens, 5) != 5) {
        send_err("I2C CFG requires 5 arguments");
        return;
    }
    uint32_t port = 0, sda = 0, scl = 0, baud = 0, pullups = 0;
    if (!parse_uint32(tokens[0], &port) ||
        !parse_uint32(tokens[1], &sda) ||
        !parse_uint32(tokens[2], &scl) ||
        !parse_uint32(tokens[3], &baud) ||
        !parse_uint32(tokens[4], &pullups)) {
        send_err("invalid I2C CFG argument format");
        return;
    }

    if (s_active_mode != MODE_I2C) {
        if (s_active_mode == MODE_UART) {
            clear_rx_stage();
            uart_ctrl_deinit();
        } else if (s_active_mode == MODE_SPI) {
            spi_ctrl_deinit();
        }
        s_active_mode = MODE_I2C;
    }

    I2cConfig req = {};
    req.port = static_cast<uint8_t>(port);
    req.sda_pin = static_cast<uint8_t>(sda);
    req.scl_pin = static_cast<uint8_t>(scl);
    req.baud = baud;
    req.pullups = (pullups != 0);

    I2cConfig applied = {};
    const char* err_msg = nullptr;
    if (!i2c_ctrl_configure(req, &applied, &err_msg)) {
        send_err(err_msg ? err_msg : "I2C CFG failed");
        return;
    }

    printf("{\"type\":\"ok\",\"cmd\":\"I2C CFG\",\"mode\":\"I2C\",\"i2c\":");
    print_i2c_json(applied);
    printf("}\n");
    fflush(stdout);
}

void handle_i2c_scan(void) {
    if (s_active_mode != MODE_I2C) {
        send_err("device is not in I2C mode");
        return;
    }
    uint8_t addrs[112];
    bool sda_idle = false, scl_idle = false;
    size_t count = i2c_ctrl_scan(addrs, 112, &sda_idle, &scl_idle);

    printf("{\"type\":\"ok\",\"cmd\":\"I2C SCAN\",\"sda_idle\":%d,\"scl_idle\":%d,\"addrs\":[",
           sda_idle ? 1 : 0,
           scl_idle ? 1 : 0);
    for (size_t i = 0; i < count && i < 112; ++i) {
        if (i > 0) printf(",");
        printf("\"%02X\"", static_cast<unsigned>(addrs[i]));
    }
    printf("]}\n");
    fflush(stdout);
}

bool parse_i2c_addr_hex(const char* hex_str, uint8_t* addr_out) {
    uint8_t val = 0;
    size_t len = 0;
    const char* err = nullptr;
    if (!decode_hex_bytes(hex_str, &val, 1, &len, &err) || len != 1 || val < 0x08 || val > 0x77) {
        return false;
    }
    *addr_out = val;
    return true;
}

void handle_i2c_write(char* args) {
    if (s_active_mode != MODE_I2C) {
        send_err("device is not in I2C mode");
        return;
    }
    char* tokens[3] = {};
    if (split_tokens(args, tokens, 3) != 3) {
        send_err("I2C WRITE expects <addr_hex> <nostop> <tx_hex>");
        return;
    }
    uint8_t addr = 0;
    uint32_t nostop = 0;
    if (!parse_i2c_addr_hex(tokens[0], &addr) || !parse_uint32(tokens[1], &nostop) || nostop > 1) {
        send_err("invalid I2C address (08..77) or nostop");
        return;
    }
    uint8_t tx_buf[MAX_I2C_BYTES];
    size_t tx_len = 0;
    const char* err_msg = nullptr;
    if (!decode_hex_bytes(tokens[2], tx_buf, MAX_I2C_BYTES, &tx_len, &err_msg)) {
        send_err(err_msg ? err_msg : "invalid I2C WRITE payload");
        return;
    }
    int pico_err = 0;
    if (!i2c_ctrl_write(addr, tx_buf, tx_len, nostop != 0, &pico_err)) {
        send_i2c_pico_err(pico_err);
        return;
    }
    print_i2c_result("I2C WRITE", addr, tx_buf, tx_len, nullptr, 0);
}

void handle_i2c_read(char* args) {
    if (s_active_mode != MODE_I2C) {
        send_err("device is not in I2C mode");
        return;
    }
    char* tokens[3] = {};
    if (split_tokens(args, tokens, 3) != 3) {
        send_err("I2C READ expects <addr_hex> <nostop> <len>");
        return;
    }
    uint8_t addr = 0;
    uint32_t nostop = 0, rx_len = 0;
    if (!parse_i2c_addr_hex(tokens[0], &addr) ||
        !parse_uint32(tokens[1], &nostop) || nostop > 1 ||
        !parse_uint32(tokens[2], &rx_len) || rx_len < 1 || rx_len > MAX_I2C_BYTES) {
        send_err("invalid I2C READ parameters");
        return;
    }
    uint8_t rx_buf[MAX_I2C_BYTES];
    int pico_err = 0;
    if (!i2c_ctrl_read(addr, rx_buf, rx_len, nostop != 0, &pico_err)) {
        send_i2c_pico_err(pico_err);
        return;
    }
    print_i2c_result("I2C READ", addr, nullptr, 0, rx_buf, rx_len);
}

void handle_i2c_wr(char* args) {
    if (s_active_mode != MODE_I2C) {
        send_err("device is not in I2C mode");
        return;
    }
    char* tokens[3] = {};
    if (split_tokens(args, tokens, 3) != 3) {
        send_err("I2C WR expects <addr_hex> <tx_hex> <read_len>");
        return;
    }
    uint8_t addr = 0;
    uint32_t rx_len = 0;
    if (!parse_i2c_addr_hex(tokens[0], &addr) ||
        !parse_uint32(tokens[2], &rx_len) || rx_len < 1 || rx_len > MAX_I2C_BYTES) {
        send_err("invalid I2C WR parameters");
        return;
    }
    uint8_t tx_buf[MAX_I2C_BYTES];
    size_t tx_len = 0;
    const char* err_msg = nullptr;
    if (!decode_hex_bytes(tokens[1], tx_buf, MAX_I2C_BYTES, &tx_len, &err_msg)) {
        send_err(err_msg ? err_msg : "invalid I2C WR tx payload");
        return;
    }
    uint8_t rx_buf[MAX_I2C_BYTES];
    int pico_err = 0;
    if (!i2c_ctrl_write_read(addr, tx_buf, tx_len, rx_buf, rx_len, &pico_err)) {
        send_i2c_pico_err(pico_err);
        return;
    }
    print_i2c_result("I2C WR", addr, tx_buf, tx_len, rx_buf, rx_len);
}

void handle_command(char* line) {
    while (*line == ' ' || *line == '\t') ++line;
    size_t len = std::strlen(line);
    while (len > 0 && (line[len - 1] == ' ' || line[len - 1] == '\t')) {
        line[--len] = '\0';
    }
    if (len == 0) {
        return;
    }

    if (std::strcmp(line, "PING") == 0) {
        printf("{\"type\":\"pong\",\"fw\":\"protocol_tester\",\"ver\":\"0.3\",\"modes\":[\"UART\",\"SPI\",\"I2C\"]}\n");
        fflush(stdout);
        return;
    }

    if (std::strcmp(line, "STATUS") == 0) {
        UartConfig ucfg = uart_ctrl_get_config();
        SpiConfig scfg = spi_ctrl_get_config();
        I2cConfig icfg = i2c_ctrl_get_config();
        printf("{\"type\":\"status\",\"mode\":\"%s\",\"uart\":", mode_name(s_active_mode));
        print_uart_json(ucfg);
        printf(",\"spi\":");
        print_spi_json(scfg);
        printf(",\"i2c\":");
        print_i2c_json(icfg);
        printf("}\n");
        fflush(stdout);
        return;
    }

    if (std::strncmp(line, "MODE ", 5) == 0) {
        const char* arg = line + 5;
        while (*arg == ' ' || *arg == '\t') ++arg;
        if (std::strcmp(arg, "UART") == 0) {
            switch_to_mode(MODE_UART);
            UartConfig ucfg = uart_ctrl_get_config();
            printf("{\"type\":\"ok\",\"cmd\":\"MODE\",\"mode\":\"UART\",\"uart\":");
            print_uart_json(ucfg);
            printf("}\n");
            fflush(stdout);
        } else if (std::strcmp(arg, "SPI") == 0) {
            switch_to_mode(MODE_SPI);
            SpiConfig scfg = spi_ctrl_get_config();
            printf("{\"type\":\"ok\",\"cmd\":\"MODE\",\"mode\":\"SPI\",\"spi\":");
            print_spi_json(scfg);
            printf("}\n");
            fflush(stdout);
        } else if (std::strcmp(arg, "I2C") == 0) {
            switch_to_mode(MODE_I2C);
            I2cConfig icfg = i2c_ctrl_get_config();
            printf("{\"type\":\"ok\",\"cmd\":\"MODE\",\"mode\":\"I2C\",\"i2c\":");
            print_i2c_json(icfg);
            printf("}\n");
            fflush(stdout);
        } else {
            send_err("MODE expects UART, SPI, or I2C");
        }
        return;
    }

    if (std::strncmp(line, "UART CFG ", 9) == 0) {
        handle_uart_cfg(line + 9);
        return;
    }

    if (std::strncmp(line, "UART TX ", 8) == 0) {
        handle_uart_tx(line + 8);
        return;
    }

    if (std::strncmp(line, "UART RX ", 8) == 0) {
        if (s_active_mode != MODE_UART) {
            send_err("device is not in UART mode");
            return;
        }
        uint32_t en = 0;
        const char* arg = line + 8;
        while (*arg == ' ' || *arg == '\t') ++arg;
        if (!parse_uint32(arg, &en) || en > 1) {
            send_err("UART RX expects 0 or 1");
            return;
        }
        if (en == 0) {
            clear_rx_stage();
        }
        uart_ctrl_set_rx_enable(en != 0);
        printf("{\"type\":\"ok\",\"cmd\":\"UART RX\",\"rx_en\":%u}\n", static_cast<unsigned>(en));
        fflush(stdout);
        return;
    }

    if (std::strncmp(line, "UART RXBUF ", 11) == 0) {
        uint32_t size = 0;
        const char* arg = line + 11;
        while (*arg == ' ' || *arg == '\t') ++arg;
        if (!parse_uint32(arg, &size) || size < 1 || size > MAX_RX_STAGE) {
            send_err("UART RXBUF expects 1..512");
            return;
        }
        uart_ctrl_set_rx_buf_size(static_cast<uint16_t>(size));
        printf("{\"type\":\"ok\",\"cmd\":\"UART RXBUF\",\"rx_buf_size\":%lu}\n", static_cast<unsigned long>(size));
        fflush(stdout);
        return;
    }

    if (std::strncmp(line, "UART BREAK ", 11) == 0) {
        if (s_active_mode != MODE_UART) {
            send_err("device is not in UART mode");
            return;
        }
        uint32_t ms = 0;
        const char* arg = line + 11;
        while (*arg == ' ' || *arg == '\t') ++arg;
        if (!parse_uint32(arg, &ms) || ms < 1 || ms > 1000) {
            send_err("UART BREAK expects 1..1000 ms");
            return;
        }
        uart_ctrl_send_break(ms);
        printf("{\"type\":\"ok\",\"cmd\":\"UART BREAK\",\"ms\":%lu}\n", static_cast<unsigned long>(ms));
        fflush(stdout);
        return;
    }

    if (std::strcmp(line, "UART FLUSH") == 0) {
        clear_rx_stage();
        uart_ctrl_flush_rx();
        printf("{\"type\":\"ok\",\"cmd\":\"UART FLUSH\"}\n");
        fflush(stdout);
        return;
    }

    if (std::strncmp(line, "SPI CFG ", 8) == 0) {
        handle_spi_cfg(line + 8);
        return;
    }
    if (std::strncmp(line, "SPI WRITE ", 10) == 0) {
        handle_spi_write(line + 10);
        return;
    }
    if (std::strncmp(line, "SPI READ ", 9) == 0) {
        handle_spi_read(line + 9);
        return;
    }
    if (std::strncmp(line, "SPI WR ", 7) == 0) {
        handle_spi_wr(line + 7);
        return;
    }
    if (std::strncmp(line, "SPI XFER ", 9) == 0) {
        handle_spi_xfer(line + 9);
        return;
    }
    if (std::strncmp(line, "SPI CS ", 7) == 0) {
        if (s_active_mode != MODE_SPI) {
            send_err("device is not in SPI mode");
            return;
        }
        uint32_t asserted = 0;
        const char* arg = line + 7;
        while (*arg == ' ' || *arg == '\t') ++arg;
        if (!parse_uint32(arg, &asserted) || asserted > 1) {
            send_err("SPI CS expects 0 or 1");
            return;
        }
        spi_ctrl_set_cs(asserted != 0);
        printf("{\"type\":\"ok\",\"cmd\":\"SPI CS\",\"cs_held\":%u}\n", static_cast<unsigned>(asserted));
        fflush(stdout);
        return;
    }
    if (std::strcmp(line, "SPI DIAG") == 0) {
        if (s_active_mode != MODE_SPI) {
            send_err("device is not in SPI mode");
            return;
        }
        SpiDiagInfo diag = {};
        if (!spi_ctrl_diag(&diag)) {
            send_err("SPI DIAG failed");
            return;
        }
        printf("{\"type\":\"ok\",\"cmd\":\"SPI DIAG\","
               "\"cs\":{\"func\":%u,\"dir_out\":%d,\"out_idle\":%d,\"pad_idle\":%d,\"out_asserted\":%d,\"pad_asserted\":%d},"
               "\"miso\":{\"func\":%u,\"pad\":%d},\"sck\":{\"func\":%u,\"pad\":%d},\"mosi\":{\"func\":%u,\"pad\":%d}}\n",
               static_cast<unsigned>(diag.cs_func),
               diag.cs_dir_out ? 1 : 0,
               diag.cs_out_idle ? 1 : 0,
               diag.cs_pad_idle ? 1 : 0,
               diag.cs_out_asserted ? 1 : 0,
               diag.cs_pad_asserted ? 1 : 0,
               static_cast<unsigned>(diag.miso_func),
               diag.miso_pad ? 1 : 0,
               static_cast<unsigned>(diag.sck_func),
               diag.sck_pad ? 1 : 0,
               static_cast<unsigned>(diag.mosi_func),
               diag.mosi_pad ? 1 : 0);
        fflush(stdout);
        return;
    }

    if (std::strncmp(line, "I2C CFG ", 8) == 0) {
        handle_i2c_cfg(line + 8);
        return;
    }
    if (std::strcmp(line, "I2C SCAN") == 0) {
        handle_i2c_scan();
        return;
    }
    if (std::strncmp(line, "I2C WRITE ", 10) == 0) {
        handle_i2c_write(line + 10);
        return;
    }
    if (std::strncmp(line, "I2C READ ", 9) == 0) {
        handle_i2c_read(line + 9);
        return;
    }
    if (std::strncmp(line, "I2C WR ", 7) == 0) {
        handle_i2c_wr(line + 7);
        return;
    }

    send_err("unknown command");
}

void poll_usb_commands(void) {
    int ch;
    while ((ch = getchar_timeout_us(0)) != PICO_ERROR_TIMEOUT) {
        if (ch == '\r' || ch == '\n') {
            if (s_cmd_len > 0) {
                s_cmd_buf[s_cmd_len] = '\0';
                handle_command(s_cmd_buf);
                s_cmd_len = 0;
            }
        } else if (s_cmd_len < CMD_BUF_SIZE - 1) {
            s_cmd_buf[s_cmd_len++] = static_cast<char>(ch);
        } else {
            s_cmd_len = 0;
            send_err("command line too long");
        }
    }
}

void emit_rx_stage(void) {
    char hex_out[MAX_RX_STAGE * 2 + 1];
    encode_hex_bytes(s_rx_stage, s_rx_stage_len, hex_out);

    printf("{\"type\":\"uart_rx\",\"ts_us\":%llu,\"hex\":\"%s\","
           "\"err\":{\"fe\":%u,\"pe\":%u,\"be\":%u,\"oe\":%u}}\n",
           static_cast<unsigned long long>(s_rx_stage_first_ts_us),
           hex_out,
           (s_rx_stage_err & UART_ERR_FE) ? 1u : 0u,
           (s_rx_stage_err & UART_ERR_PE) ? 1u : 0u,
           (s_rx_stage_err & UART_ERR_BE) ? 1u : 0u,
           (s_rx_stage_err & UART_ERR_OE) ? 1u : 0u);
    fflush(stdout);
    clear_rx_stage();
}

void poll_uart_rx_stream(void) {
    if (s_active_mode != MODE_UART) {
        return;
    }
    UartConfig cfg = uart_ctrl_get_config();
    if (!cfg.rx_en) {
        return;
    }

    size_t target_size = cfg.rx_buf_size;
    if (target_size < 1) target_size = 1;
    if (target_size > MAX_RX_STAGE) target_size = MAX_RX_STAGE;

    if (s_rx_stage_len < target_size) {
        uint8_t err_flags = 0;
        size_t space = target_size - s_rx_stage_len;
        size_t n = uart_ctrl_poll_rx(s_rx_stage + s_rx_stage_len, space, &err_flags);
        if (n > 0) {
            uint64_t now = time_us_64();
            if (s_rx_stage_len == 0) {
                s_rx_stage_first_ts_us = now;
            }
            s_rx_stage_last_byte_us = now;
            s_rx_stage_len += n;
            s_rx_stage_err |= err_flags;
        }
    }

    if (s_rx_stage_len == 0) {
        return;
    }

    uint64_t baud = cfg.baud ? cfg.baud : 115200ULL;
    uint64_t byte_time_us = (10000000ULL + baud - 1ULL) / baud;
    uint64_t idle_timeout_us = (byte_time_us * 4ULL > 3000ULL) ? (byte_time_us * 4ULL) : 3000ULL;

    if (s_rx_stage_len >= target_size || (time_us_64() - s_rx_stage_last_byte_us) >= idle_timeout_us) {
        emit_rx_stage();
    }
}

}  // namespace

int main() {
    stdio_init_all();
    uart_ctrl_init_default();
    spi_ctrl_init_default();
    spi_ctrl_deinit();
    i2c_ctrl_init_default();
    i2c_ctrl_deinit();

    while (true) {
        poll_usb_commands();
        poll_uart_rx_stream();
        tight_loop_contents();
    }
}
