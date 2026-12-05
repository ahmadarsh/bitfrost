#ifndef I2C_CONTROLLER_H
#define I2C_CONTROLLER_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

struct I2cConfig {
    uint8_t port;          // 0 = i2c0, 1 = i2c1
    uint8_t sda_pin;       // RP2040 GPIO number
    uint8_t scl_pin;       // RP2040 GPIO number
    uint32_t baud;         // Requested clock speed in Hz
    uint32_t actual_baud;  // Actual achieved clock speed in Hz
    bool pullups;          // Enable RP2040 internal pull-ups on SDA/SCL
};

// Initialize default I2C config (i2c0, SDA=8, SCL=9, 100 kHz, pullups=true)
void i2c_ctrl_init_default(void);

// Validate and apply new I2C Master configuration
bool i2c_ctrl_configure(const I2cConfig& req, I2cConfig* out, const char** err_msg);

// Deinitialize active I2C peripheral and release its GPIO pins
void i2c_ctrl_deinit(void);

// Reinitialize I2C peripheral using the last saved I2cConfig
bool i2c_ctrl_reinit(void);

// Get current I2C configuration
I2cConfig i2c_ctrl_get_config(void);

// Scan 7-bit addresses 0x08..0x77 and read idle SDA/SCL line levels
size_t i2c_ctrl_scan(uint8_t* found_addrs, size_t max_found, bool* sda_idle, bool* scl_idle);

// Master operations (50 ms timeout)
bool i2c_ctrl_write(uint8_t addr, const uint8_t* tx, size_t len, bool nostop, int* pico_err);
bool i2c_ctrl_read(uint8_t addr, uint8_t* rx, size_t len, bool nostop, int* pico_err);
bool i2c_ctrl_write_read(uint8_t addr, const uint8_t* tx, size_t tx_len, uint8_t* rx, size_t rx_len, int* pico_err);

#endif  // I2C_CONTROLLER_H
