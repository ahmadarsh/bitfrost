#include "i2c_controller.h"

#include "hardware/gpio.h"
#include "hardware/i2c.h"
#include "pico/stdlib.h"

namespace {

constexpr uint I2C_SCAN_TIMEOUT_US = 5000;
constexpr uint I2C_XFER_TIMEOUT_US = 50000;

I2cConfig s_cfg = {};
bool s_initialized = false;

i2c_inst_t* get_i2c_inst(uint8_t port) {
    return (port == 0) ? i2c0 : i2c1;
}

bool is_valid_sda_pin(uint8_t port, uint8_t pin) {
    if (port == 0) {
        return pin == 0 || pin == 4 || pin == 8 || pin == 12 || pin == 16 || pin == 20;
    }
    if (port == 1) {
        return pin == 2 || pin == 6 || pin == 10 || pin == 14 || pin == 18 || pin == 26;
    }
    return false;
}

bool is_valid_scl_pin(uint8_t port, uint8_t pin) {
    if (port == 0) {
        return pin == 1 || pin == 5 || pin == 9 || pin == 13 || pin == 17 || pin == 21;
    }
    if (port == 1) {
        return pin == 3 || pin == 7 || pin == 11 || pin == 15 || pin == 19 || pin == 27;
    }
    return false;
}

void deinit_active_i2c(void) {
    if (!s_initialized) {
        return;
    }
    i2c_inst_t* inst = get_i2c_inst(s_cfg.port);
    i2c_deinit(inst);

    gpio_disable_pulls(s_cfg.sda_pin);
    gpio_disable_pulls(s_cfg.scl_pin);
    gpio_deinit(s_cfg.sda_pin);
    gpio_deinit(s_cfg.scl_pin);

    s_initialized = false;
}

}  // namespace

void i2c_ctrl_init_default(void) {
    I2cConfig def = {};
    def.port = 0;
    def.sda_pin = 8;
    def.scl_pin = 9;
    def.baud = 100000;
    def.actual_baud = 100000;
    def.pullups = true;

    const char* err = nullptr;
    i2c_ctrl_configure(def, nullptr, &err);
}

bool i2c_ctrl_configure(const I2cConfig& req, I2cConfig* out, const char** err_msg) {
    if (req.port > 1) {
        if (err_msg) *err_msg = "invalid i2c port (must be 0 or 1)";
        return false;
    }
    if (!is_valid_sda_pin(req.port, req.sda_pin)) {
        if (err_msg) *err_msg = "invalid SDA pin for selected i2c port";
        return false;
    }
    if (!is_valid_scl_pin(req.port, req.scl_pin)) {
        if (err_msg) *err_msg = "invalid SCL pin for selected i2c port";
        return false;
    }
    if (req.baud < 10000 || req.baud > 1000000) {
        if (err_msg) *err_msg = "invalid i2c speed (must be 10000..1000000 Hz)";
        return false;
    }

    deinit_active_i2c();

    s_cfg = req;
    i2c_inst_t* inst = get_i2c_inst(s_cfg.port);
    s_cfg.actual_baud = i2c_init(inst, s_cfg.baud);

    gpio_set_function(s_cfg.sda_pin, GPIO_FUNC_I2C);
    gpio_set_function(s_cfg.scl_pin, GPIO_FUNC_I2C);
    if (s_cfg.pullups) {
        gpio_pull_up(s_cfg.sda_pin);
        gpio_pull_up(s_cfg.scl_pin);
    } else {
        gpio_disable_pulls(s_cfg.sda_pin);
        gpio_disable_pulls(s_cfg.scl_pin);
    }

    s_initialized = true;

    if (out) {
        *out = s_cfg;
    }
    if (err_msg) {
        *err_msg = nullptr;
    }
    return true;
}

void i2c_ctrl_deinit(void) {
    deinit_active_i2c();
}

bool i2c_ctrl_reinit(void) {
    I2cConfig copy = s_cfg;
    const char* err = nullptr;
    return i2c_ctrl_configure(copy, nullptr, &err);
}

I2cConfig i2c_ctrl_get_config(void) {
    return s_cfg;
}

size_t i2c_ctrl_scan(uint8_t* found_addrs, size_t max_found, bool* sda_idle, bool* scl_idle) {
    if (!s_initialized) {
        if (sda_idle) *sda_idle = false;
        if (scl_idle) *scl_idle = false;
        return 0;
    }

    if (sda_idle) *sda_idle = gpio_get(s_cfg.sda_pin);
    if (scl_idle) *scl_idle = gpio_get(s_cfg.scl_pin);

    i2c_inst_t* inst = get_i2c_inst(s_cfg.port);
    size_t found_count = 0;

    for (uint8_t addr = 0x08; addr <= 0x77; ++addr) {
        uint8_t rx_byte = 0;
        int rc = i2c_read_timeout_us(inst, addr, &rx_byte, 1, false, I2C_SCAN_TIMEOUT_US);
        if (rc >= 0) {
            if (found_addrs && found_count < max_found) {
                found_addrs[found_count] = addr;
            }
            ++found_count;
        }
    }
    return found_count;
}

bool i2c_ctrl_write(uint8_t addr, const uint8_t* tx, size_t len, bool nostop, int* pico_err) {
    if (!s_initialized || !tx || len == 0 || addr > 0x77) {
        if (pico_err) *pico_err = PICO_ERROR_INVALID_ARG;
        return false;
    }
    i2c_inst_t* inst = get_i2c_inst(s_cfg.port);
    int rc = i2c_write_timeout_us(inst, addr, tx, len, nostop, I2C_XFER_TIMEOUT_US);
    if (rc == static_cast<int>(len)) {
        if (pico_err) *pico_err = 0;
        return true;
    }
    if (pico_err) *pico_err = rc;
    return false;
}

bool i2c_ctrl_read(uint8_t addr, uint8_t* rx, size_t len, bool nostop, int* pico_err) {
    if (!s_initialized || !rx || len == 0 || addr > 0x77) {
        if (pico_err) *pico_err = PICO_ERROR_INVALID_ARG;
        return false;
    }
    i2c_inst_t* inst = get_i2c_inst(s_cfg.port);
    int rc = i2c_read_timeout_us(inst, addr, rx, len, nostop, I2C_XFER_TIMEOUT_US);
    if (rc == static_cast<int>(len)) {
        if (pico_err) *pico_err = 0;
        return true;
    }
    if (pico_err) *pico_err = rc;
    return false;
}

bool i2c_ctrl_write_read(uint8_t addr, const uint8_t* tx, size_t tx_len, uint8_t* rx, size_t rx_len, int* pico_err) {
    if (!s_initialized || !tx || tx_len == 0 || !rx || rx_len == 0 || addr > 0x77) {
        if (pico_err) *pico_err = PICO_ERROR_INVALID_ARG;
        return false;
    }
    i2c_inst_t* inst = get_i2c_inst(s_cfg.port);
    int wrc = i2c_write_timeout_us(inst, addr, tx, tx_len, true, I2C_XFER_TIMEOUT_US);
    if (wrc != static_cast<int>(tx_len)) {
        if (pico_err) *pico_err = wrc;
        return false;
    }
    int rrc = i2c_read_timeout_us(inst, addr, rx, rx_len, false, I2C_XFER_TIMEOUT_US);
    if (rrc == static_cast<int>(rx_len)) {
        if (pico_err) *pico_err = 0;
        return true;
    }
    if (pico_err) *pico_err = rrc;
    return false;
}
