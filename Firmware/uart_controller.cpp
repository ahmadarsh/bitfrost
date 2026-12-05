#include "uart_controller.h"

#include "hardware/gpio.h"
#include "hardware/irq.h"
#include "hardware/regs/uart.h"
#include "hardware/sync.h"
#include "hardware/uart.h"
#include "pico/stdlib.h"

namespace {

constexpr size_t RX_RING_SIZE = 2048;
constexpr size_t RX_RING_MASK = RX_RING_SIZE - 1;

static_assert((RX_RING_SIZE & RX_RING_MASK) == 0, "RX_RING_SIZE must be a power of 2");

UartConfig s_cfg = {};
bool s_initialized = false;

volatile uint16_t s_rx_ring[RX_RING_SIZE];
volatile size_t s_rx_head = 0;
volatile size_t s_rx_tail = 0;
volatile bool s_soft_overrun = false;

uart_inst_t* get_uart_inst(uint8_t port) {
    return (port == 0) ? uart0 : uart1;
}

uint get_uart_irq(uint8_t port) {
    return (port == 0) ? UART0_IRQ : UART1_IRQ;
}

bool is_valid_tx_pin(uint8_t port, uint8_t pin) {
    if (port == 0) {
        return pin == 0 || pin == 12 || pin == 16;
    }
    if (port == 1) {
        return pin == 4 || pin == 8;
    }
    return false;
}

bool is_valid_rx_pin(uint8_t port, uint8_t pin) {
    if (port == 0) {
        return pin == 1 || pin == 13 || pin == 17;
    }
    if (port == 1) {
        return pin == 5 || pin == 9;
    }
    return false;
}

uart_parity_t to_pico_parity(char p) {
    switch (p) {
        case 'E':
            return UART_PARITY_EVEN;
        case 'O':
            return UART_PARITY_ODD;
        default:
            return UART_PARITY_NONE;
    }
}

void uart_rx_irq_handler(void) {
    uart_inst_t* u = get_uart_inst(s_cfg.port);
    uart_hw_t* hw = uart_get_hw(u);

    while (uart_is_readable(u)) {
        uint16_t dr = static_cast<uint16_t>(hw->dr & 0x0FFFu);
        if (!s_cfg.rx_en) {
            continue;
        }
        size_t next_head = (s_rx_head + 1u) & RX_RING_MASK;
        if (next_head == s_rx_tail) {
            s_soft_overrun = true;
            continue;
        }
        s_rx_ring[s_rx_head] = dr;
        __dmb();
        s_rx_head = next_head;
    }
}

void deinit_active_uart(void) {
    if (!s_initialized) {
        return;
    }
    uart_inst_t* u = get_uart_inst(s_cfg.port);
    uint irq_num = get_uart_irq(s_cfg.port);

    uart_tx_wait_blocking(u);
    uart_set_irq_enables(u, false, false);
    irq_set_enabled(irq_num, false);
    irq_remove_handler(irq_num, uart_rx_irq_handler);
    uart_deinit(u);

    gpio_set_outover(s_cfg.tx_pin, GPIO_OVERRIDE_NORMAL);
    gpio_set_inover(s_cfg.rx_pin, GPIO_OVERRIDE_NORMAL);
    gpio_deinit(s_cfg.tx_pin);
    gpio_deinit(s_cfg.rx_pin);

    s_initialized = false;
}

void clear_rx_buffers(void) {
    uint32_t irq_state = save_and_disable_interrupts();
    s_rx_head = 0;
    s_rx_tail = 0;
    s_soft_overrun = false;
    if (s_initialized) {
        uart_inst_t* u = get_uart_inst(s_cfg.port);
        uart_hw_t* hw = uart_get_hw(u);
        while (uart_is_readable(u)) {
            (void)hw->dr;
        }
        hw->rsr = 0;
    }
    restore_interrupts(irq_state);
}

}  // namespace

void uart_ctrl_init_default(void) {
    UartConfig def = {};
    def.port = 1;
    def.tx_pin = 4;
    def.rx_pin = 5;
    def.baud = 115200;
    def.actual_baud = 115200;
    def.data_bits = 8;
    def.stop_bits = 1;
    def.parity = 'N';
    def.rx_en = false;
    def.tx_inv = false;
    def.rx_inv = false;
    def.rx_buf_size = 64;

    const char* err = nullptr;
    uart_ctrl_configure(def, nullptr, &err);
}

void uart_ctrl_deinit(void) {
    deinit_active_uart();
    s_cfg.rx_en = false;
}

bool uart_ctrl_reinit(void) {
    UartConfig copy = s_cfg;
    const char* err = nullptr;
    return uart_ctrl_configure(copy, nullptr, &err);
}

bool uart_ctrl_configure(const UartConfig& req, UartConfig* out, const char** err_msg) {
    if (req.port > 1) {
        if (err_msg) *err_msg = "invalid port (must be 0 or 1)";
        return false;
    }
    if (!is_valid_tx_pin(req.port, req.tx_pin)) {
        if (err_msg) *err_msg = "invalid tx pin for selected uart port";
        return false;
    }
    if (!is_valid_rx_pin(req.port, req.rx_pin)) {
        if (err_msg) *err_msg = "invalid rx pin for selected uart port";
        return false;
    }
    if (req.baud < 300 || req.baud > 3000000) {
        if (err_msg) *err_msg = "invalid baud (must be 300..3000000)";
        return false;
    }
    if (req.data_bits < 5 || req.data_bits > 8) {
        if (err_msg) *err_msg = "invalid data_bits (must be 5..8)";
        return false;
    }
    if (req.stop_bits != 1 && req.stop_bits != 2) {
        if (err_msg) *err_msg = "invalid stop_bits (must be 1 or 2)";
        return false;
    }
    char parity_upper = req.parity;
    if (parity_upper >= 'a' && parity_upper <= 'z') {
        parity_upper = static_cast<char>(parity_upper - ('a' - 'A'));
    }
    if (parity_upper != 'N' && parity_upper != 'E' && parity_upper != 'O') {
        if (err_msg) *err_msg = "invalid parity (must be N, E, or O)";
        return false;
    }

    deinit_active_uart();

    uint16_t prev_rx_buf_size = s_cfg.rx_buf_size ? s_cfg.rx_buf_size : 64;
    s_cfg = req;
    s_cfg.parity = parity_upper;
    if (s_cfg.rx_buf_size < 1 || s_cfg.rx_buf_size > 512) {
        s_cfg.rx_buf_size = prev_rx_buf_size;
    }

    uart_inst_t* u = get_uart_inst(s_cfg.port);
    uint irq_num = get_uart_irq(s_cfg.port);

    s_cfg.actual_baud = uart_init(u, s_cfg.baud);
    uart_set_hw_flow(u, false, false);
    uart_set_format(u, s_cfg.data_bits, s_cfg.stop_bits, to_pico_parity(s_cfg.parity));
    uart_set_fifo_enabled(u, true);
    uart_set_translate_crlf(u, false);

    gpio_set_function(s_cfg.tx_pin, GPIO_FUNC_UART);
    gpio_set_function(s_cfg.rx_pin, GPIO_FUNC_UART);
    gpio_pull_up(s_cfg.rx_pin);
    gpio_set_outover(s_cfg.tx_pin, s_cfg.tx_inv ? GPIO_OVERRIDE_INVERT : GPIO_OVERRIDE_NORMAL);
    gpio_set_inover(s_cfg.rx_pin, s_cfg.rx_inv ? GPIO_OVERRIDE_INVERT : GPIO_OVERRIDE_NORMAL);

    s_initialized = true;
    clear_rx_buffers();

    irq_set_exclusive_handler(irq_num, uart_rx_irq_handler);
    irq_set_enabled(irq_num, true);
    uart_set_irq_enables(u, true, false);

    if (out) {
        *out = s_cfg;
    }
    if (err_msg) {
        *err_msg = nullptr;
    }
    return true;
}

UartConfig uart_ctrl_get_config(void) {
    return s_cfg;
}

void uart_ctrl_set_rx_enable(bool en) {
    if (en && !s_cfg.rx_en) {
        clear_rx_buffers();
    }
    s_cfg.rx_en = en;
}

bool uart_ctrl_set_rx_buf_size(uint16_t size) {
    if (size < 1 || size > 512) {
        return false;
    }
    s_cfg.rx_buf_size = size;
    return true;
}

void uart_ctrl_tx_bytes(const uint8_t* data, size_t len) {
    if (!s_initialized || !data || len == 0) {
        return;
    }
    uart_inst_t* u = get_uart_inst(s_cfg.port);
    for (size_t i = 0; i < len; ++i) {
        uart_putc_raw(u, static_cast<char>(data[i]));
    }
    uart_tx_wait_blocking(u);
}

void uart_ctrl_send_break(uint32_t ms) {
    if (!s_initialized) {
        return;
    }
    if (ms < 1) ms = 1;
    if (ms > 1000) ms = 1000;

    uart_inst_t* u = get_uart_inst(s_cfg.port);
    uart_tx_wait_blocking(u);
    uart_set_break(u, true);
    sleep_ms(ms);
    uart_set_break(u, false);
}

void uart_ctrl_flush_rx(void) {
    clear_rx_buffers();
}

size_t uart_ctrl_poll_rx(uint8_t* data_out, size_t max_len, uint8_t* err_flags_out) {
    if (!data_out || max_len == 0) {
        if (err_flags_out) *err_flags_out = 0;
        return 0;
    }

    size_t count = 0;
    uint8_t err_flags = 0;

    if (s_soft_overrun) {
        s_soft_overrun = false;
        err_flags |= UART_ERR_OE;
    }

    while (count < max_len && s_rx_tail != s_rx_head) {
        uint16_t dr = s_rx_ring[s_rx_tail];
        __dmb();
        s_rx_tail = (s_rx_tail + 1u) & RX_RING_MASK;

        data_out[count++] = static_cast<uint8_t>(dr & 0xFFu);
        if (dr & UART_UARTDR_FE_BITS) err_flags |= UART_ERR_FE;
        if (dr & UART_UARTDR_PE_BITS) err_flags |= UART_ERR_PE;
        if (dr & UART_UARTDR_BE_BITS) err_flags |= UART_ERR_BE;
        if (dr & UART_UARTDR_OE_BITS) err_flags |= UART_ERR_OE;
    }

    if (err_flags_out) {
        *err_flags_out = err_flags;
    }
    return count;
}
