#include "spi_controller.h"

#include <cstring>

#include "hardware/gpio.h"
#include "hardware/spi.h"
#include "pico/stdlib.h"

namespace {

SpiConfig s_cfg = {};
bool s_initialized = false;

spi_inst_t* get_spi_inst(uint8_t port) {
    return (port == 0) ? spi0 : spi1;
}

bool is_valid_miso_pin(uint8_t port, uint8_t pin) {
    if (port == 0) return pin == 0 || pin == 4 || pin == 16;
    if (port == 1) return pin == 8 || pin == 12;
    return false;
}

bool is_valid_sck_pin(uint8_t port, uint8_t pin) {
    if (port == 0) return pin == 2 || pin == 6 || pin == 18;
    if (port == 1) return pin == 10 || pin == 14;
    return false;
}

bool is_valid_mosi_pin(uint8_t port, uint8_t pin) {
    if (port == 0) return pin == 3 || pin == 7 || pin == 19;
    if (port == 1) return pin == 11 || pin == 15;
    return false;
}

bool is_valid_cs_pin(uint8_t pin) {
    // Allow standard RP2040 user GPIOs 0..28 (excluding 23..25 internal Pico pins)
    if (pin > 28) return false;
    if (pin >= 23 && pin <= 25) return false;
    return true;
}

void drive_cs(bool asserted) {
    if (!s_initialized) return;
    bool level = asserted ? s_cfg.cs_active_high : !s_cfg.cs_active_high;
    gpio_put(s_cfg.cs_pin, level ? 1 : 0);
    s_cfg.cs_held = asserted;
}

void deinit_active_spi(void) {
    if (!s_initialized) {
        return;
    }
    drive_cs(false);
    spi_inst_t* s = get_spi_inst(s_cfg.port);
    spi_deinit(s);

    gpio_deinit(s_cfg.miso_pin);
    gpio_deinit(s_cfg.cs_pin);
    gpio_deinit(s_cfg.sck_pin);
    gpio_deinit(s_cfg.mosi_pin);

    s_cfg.cs_held = false;
    s_initialized = false;
}

}  // namespace

void spi_ctrl_init_default(void) {
    SpiConfig def = {};
    def.port = 0;
    def.miso_pin = 16;
    def.cs_pin = 17;
    def.sck_pin = 18;
    def.mosi_pin = 19;
    def.baud = 1000000;
    def.actual_baud = 1000000;
    def.cpol = 0;
    def.cpha = 0;
    def.cs_active_high = false;
    def.cs_held = false;

    const char* err = nullptr;
    spi_ctrl_configure(def, nullptr, &err);
}

bool spi_ctrl_configure(const SpiConfig& req, SpiConfig* out, const char** err_msg) {
    if (req.port > 1) {
        if (err_msg) *err_msg = "invalid spi port (must be 0 or 1)";
        return false;
    }
    if (!is_valid_miso_pin(req.port, req.miso_pin)) {
        if (err_msg) *err_msg = "invalid MISO pin for selected spi port";
        return false;
    }
    if (!is_valid_sck_pin(req.port, req.sck_pin)) {
        if (err_msg) *err_msg = "invalid SCK pin for selected spi port";
        return false;
    }
    if (!is_valid_mosi_pin(req.port, req.mosi_pin)) {
        if (err_msg) *err_msg = "invalid MOSI pin for selected spi port";
        return false;
    }
    if (!is_valid_cs_pin(req.cs_pin)) {
        if (err_msg) *err_msg = "invalid CS pin (must be valid RP2040 GPIO)";
        return false;
    }
    if (req.cs_pin == req.miso_pin || req.cs_pin == req.sck_pin || req.cs_pin == req.mosi_pin) {
        if (err_msg) *err_msg = "CS pin must be distinct from MISO, SCK, and MOSI";
        return false;
    }
    if (req.baud < 10000 || req.baud > 25000000) {
        if (err_msg) *err_msg = "invalid spi baud (must be 10000..25000000 Hz)";
        return false;
    }
    if (req.cpol > 1 || req.cpha > 1) {
        if (err_msg) *err_msg = "invalid CPOL/CPHA (must be 0 or 1)";
        return false;
    }

    deinit_active_spi();

    s_cfg = req;
    s_cfg.cs_held = false;

    spi_inst_t* s = get_spi_inst(s_cfg.port);
    s_cfg.actual_baud = spi_init(s, s_cfg.baud);
    spi_set_format(
        s,
        8,
        s_cfg.cpol ? SPI_CPOL_1 : SPI_CPOL_0,
        s_cfg.cpha ? SPI_CPHA_1 : SPI_CPHA_0,
        SPI_MSB_FIRST
    );

    gpio_set_function(s_cfg.miso_pin, GPIO_FUNC_SPI);
    gpio_set_function(s_cfg.sck_pin, GPIO_FUNC_SPI);
    gpio_set_function(s_cfg.mosi_pin, GPIO_FUNC_SPI);

    // Software-controlled CS stays asserted across multi-byte frames
    gpio_init(s_cfg.cs_pin);
    gpio_set_dir(s_cfg.cs_pin, GPIO_OUT);
    s_initialized = true;
    drive_cs(false);

    if (out) {
        *out = s_cfg;
    }
    if (err_msg) {
        *err_msg = nullptr;
    }
    return true;
}

void spi_ctrl_deinit(void) {
    deinit_active_spi();
}

bool spi_ctrl_reinit(void) {
    SpiConfig copy = s_cfg;
    const char* err = nullptr;
    return spi_ctrl_configure(copy, nullptr, &err);
}

SpiConfig spi_ctrl_get_config(void) {
    return s_cfg;
}

void spi_ctrl_set_cs(bool asserted) {
    drive_cs(asserted);
}

bool spi_ctrl_diag(SpiDiagInfo* out) {
    if (!s_initialized || !out) {
        return false;
    }
    drive_cs(false);
    sleep_us(10);
    out->cs_func = static_cast<uint8_t>(gpio_get_function(s_cfg.cs_pin));
    out->cs_dir_out = gpio_is_dir_out(s_cfg.cs_pin);
    out->cs_out_idle = gpio_get_out_level(s_cfg.cs_pin);
    out->cs_pad_idle = gpio_get(s_cfg.cs_pin);

    drive_cs(true);
    sleep_us(10);
    out->cs_out_asserted = gpio_get_out_level(s_cfg.cs_pin);
    out->cs_pad_asserted = gpio_get(s_cfg.cs_pin);

    drive_cs(false);
    sleep_us(10);

    out->miso_func = static_cast<uint8_t>(gpio_get_function(s_cfg.miso_pin));
    out->miso_pad = gpio_get(s_cfg.miso_pin);
    out->sck_func = static_cast<uint8_t>(gpio_get_function(s_cfg.sck_pin));
    out->sck_pad = gpio_get(s_cfg.sck_pin);
    out->mosi_func = static_cast<uint8_t>(gpio_get_function(s_cfg.mosi_pin));
    out->mosi_pad = gpio_get(s_cfg.mosi_pin);
    return true;
}

bool spi_ctrl_write(const uint8_t* tx, size_t len, bool hold_cs) {
    if (!s_initialized || !tx || len == 0) {
        return false;
    }
    spi_inst_t* s = get_spi_inst(s_cfg.port);
    drive_cs(true);
    busy_wait_us_32(1);
    spi_write_blocking(s, tx, len);
    if (!hold_cs) {
        busy_wait_us_32(1);
        drive_cs(false);
    }
    return true;
}

bool spi_ctrl_read(uint8_t* rx, size_t len, uint8_t dummy, bool hold_cs) {
    if (!s_initialized || !rx || len == 0) {
        return false;
    }
    spi_inst_t* s = get_spi_inst(s_cfg.port);
    drive_cs(true);
    busy_wait_us_32(1);
    spi_read_blocking(s, dummy, rx, len);
    if (!hold_cs) {
        busy_wait_us_32(1);
        drive_cs(false);
    }
    return true;
}

bool spi_ctrl_write_read(const uint8_t* tx, size_t tx_len, uint8_t* rx, size_t rx_len, uint8_t dummy, bool hold_cs) {
    if (!s_initialized || !tx || tx_len == 0 || !rx || rx_len == 0) {
        return false;
    }
    spi_inst_t* s = get_spi_inst(s_cfg.port);
    drive_cs(true);
    busy_wait_us_32(1);
    size_t total = tx_len + rx_len;
    if (total <= 512) {
        uint8_t tx_full[512];
        uint8_t rx_full[512];
        std::memcpy(tx_full, tx, tx_len);
        std::memset(tx_full + tx_len, dummy, rx_len);
        spi_write_read_blocking(s, tx_full, rx_full, total);
        std::memcpy(rx, rx_full + tx_len, rx_len);
    } else {
        spi_write_blocking(s, tx, tx_len);
        spi_read_blocking(s, dummy, rx, rx_len);
    }
    if (!hold_cs) {
        busy_wait_us_32(1);
        drive_cs(false);
    }
    return true;
}

bool spi_ctrl_xfer(const uint8_t* tx, uint8_t* rx, size_t len, bool hold_cs) {
    if (!s_initialized || !tx || !rx || len == 0) {
        return false;
    }
    spi_inst_t* s = get_spi_inst(s_cfg.port);
    drive_cs(true);
    busy_wait_us_32(1);
    spi_write_read_blocking(s, tx, rx, len);
    if (!hold_cs) {
        busy_wait_us_32(1);
        drive_cs(false);
    }
    return true;
}
