#ifndef UART_CONTROLLER_H
#define UART_CONTROLLER_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

struct UartConfig {
    uint8_t port;          // 0 = uart0, 1 = uart1
    uint8_t tx_pin;        // RP2040 GPIO number
    uint8_t rx_pin;        // RP2040 GPIO number
    uint32_t baud;         // Requested baud rate
    uint32_t actual_baud;  // Actual achieved baud rate
    uint8_t data_bits;     // 5, 6, 7, or 8
    uint8_t stop_bits;     // 1 or 2
    char parity;           // 'N', 'E', or 'O'
    bool rx_en;            // Enable RX streaming
    bool tx_inv;           // Invert TX polarity
    bool rx_inv;           // Invert RX polarity
    uint16_t rx_buf_size;  // Receive framing buffer size (1..512 bytes)
};

// Error flag bitmask returned by uart_ctrl_poll_rx
enum UartErrFlags : uint8_t {
    UART_ERR_FE = (1u << 0),  // Framing error
    UART_ERR_PE = (1u << 1),  // Parity error
    UART_ERR_BE = (1u << 2),  // Break error
    UART_ERR_OE = (1u << 3),  // Overrun error
};

// Initialize UART controller with default settings (uart1, TX=4, RX=5, 115200 8N1, rx_en=false)
void uart_ctrl_init_default(void);

// Deinitialize active UART peripheral and release its GPIO pins
void uart_ctrl_deinit(void);

// Reinitialize UART peripheral using the last saved UartConfig
bool uart_ctrl_reinit(void);

// Validate and apply new UART configuration. Returns true on success.
bool uart_ctrl_configure(const UartConfig& req, UartConfig* out, const char** err_msg);

// Get current UART configuration
UartConfig uart_ctrl_get_config(void);

// Enable or disable RX streaming (clears stale RX data when enabling)
void uart_ctrl_set_rx_enable(bool en);

// Set software receive packet buffer size (1..512 bytes)
bool uart_ctrl_set_rx_buf_size(uint16_t size);

// Transmit raw bytes over the configured UART
void uart_ctrl_tx_bytes(const uint8_t* data, size_t len);

// Send a UART break condition for ms milliseconds (clamped 1..1000)
void uart_ctrl_send_break(uint32_t ms);

// Flush software ring buffer and hardware RX FIFO
void uart_ctrl_flush_rx(void);

// Pop up to max_len received bytes; returns count and OR'd UartErrFlags
size_t uart_ctrl_poll_rx(uint8_t* data_out, size_t max_len, uint8_t* err_flags_out);

#endif  // UART_CONTROLLER_H
