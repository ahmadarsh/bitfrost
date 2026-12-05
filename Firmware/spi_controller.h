#ifndef SPI_CONTROLLER_H
#define SPI_CONTROLLER_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

struct SpiConfig {
    uint8_t port;          // 0 = spi0, 1 = spi1
    uint8_t miso_pin;      // RP2040 GPIO number (SPI RX)
    uint8_t cs_pin;        // RP2040 GPIO number (software CS)
    uint8_t sck_pin;       // RP2040 GPIO number
    uint8_t mosi_pin;      // RP2040 GPIO number (SPI TX)
    uint32_t baud;         // Requested clock speed in Hz
    uint32_t actual_baud;  // Actual achieved clock speed in Hz
    uint8_t cpol;          // 0 or 1
    uint8_t cpha;          // 0 or 1
    bool cs_active_high;   // false = active low (default), true = active high
    bool cs_held;          // true if CS is currently held asserted
};

// Initialize default SPI config (spi0, MISO=16, CS=17, SCK=18, MOSI=19, 1 MHz, Mode 0)
void spi_ctrl_init_default(void);

// Validate and apply new SPI Master configuration
bool spi_ctrl_configure(const SpiConfig& req, SpiConfig* out, const char** err_msg);

// Deinitialize active SPI peripheral and release its GPIO pins
void spi_ctrl_deinit(void);

// Reinitialize SPI peripheral using the last saved SpiConfig
bool spi_ctrl_reinit(void);

// Get current SPI configuration
SpiConfig spi_ctrl_get_config(void);

// Manually assert or deassert CS
void spi_ctrl_set_cs(bool asserted);

struct SpiDiagInfo {
    uint8_t cs_func;
    bool cs_dir_out;
    bool cs_out_idle;
    bool cs_pad_idle;
    bool cs_out_asserted;
    bool cs_pad_asserted;
    uint8_t miso_func;
    bool miso_pad;
    uint8_t sck_func;
    bool sck_pad;
    uint8_t mosi_func;
    bool mosi_pad;
};

// Inspect GPIO functions, direction, and physical pad readbacks
bool spi_ctrl_diag(SpiDiagInfo* out);

// Master operations (all assert CS before transfer, deassert after unless hold_cs is true)
bool spi_ctrl_write(const uint8_t* tx, size_t len, bool hold_cs);
bool spi_ctrl_read(uint8_t* rx, size_t len, uint8_t dummy, bool hold_cs);
bool spi_ctrl_write_read(const uint8_t* tx, size_t tx_len, uint8_t* rx, size_t rx_len, uint8_t dummy, bool hold_cs);
bool spi_ctrl_xfer(const uint8_t* tx, uint8_t* rx, size_t len, bool hold_cs);

#endif  // SPI_CONTROLLER_H
