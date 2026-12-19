// =============================================================================
// Module      : async_fifo
// Description : Parameterized Dual-Clock Asynchronous FIFO using Gray-code
//               pointers, two-stage CDC synchronizers, async-assert/sync-
//               deassert per-domain resets, registered read output,
//               overflow/underflow protection, and conservative local
//               occupancy / almost-full / almost-empty flags.
//
// Parameter Restrictions:
//   - DATA_WIDTH >= 1
//   - FIFO_DEPTH >= 4 and MUST be a power of 2 (e.g. 4, 8, 16, 32, 64, ...).
//     Power-of-2 depth is required for reflected Gray-code continuity across
//     pointer wrap-around. Depth >= 4 ensures PTR_WIDTH >= 3 so the standard
//     two-MSB inversion full check slice [PTR_WIDTH-3:0] is valid.
//   - 0 <= ALMOST_FULL_MARGIN  < FIFO_DEPTH
//   - 0 <= ALMOST_EMPTY_MARGIN < FIFO_DEPTH
//
// Read Latency & Memory Behavior:
//   - Synchronous registered read: when (rd_en && !empty) is sampled on
//     posedge rd_clk, rd_data updates with mem[rbin[ADDR_WIDTH-1:0]] on that
//     same rising edge (1 rd_clk cycle latency from asserting rd_en to valid
//     data on rd_data).
//   - Memory array is intentionally NOT reset so synthesis tools can infer
//     FPGA block RAM (BRAM) or distributed dual-port RAM cleanly.
//
// CDC Guarantees & Assumptions:
//   - Only Gray-encoded pointers (1 bit transition per source edge) cross
//     clock domains, each through a dedicated 2-stage synchronizer.
//   - Write domain sees a synchronized (potentially stale/behind) read pointer:
//     full may stay asserted slightly longer than true occupancy (safe/
//     conservative), never deasserting prematurely to cause overflow.
//   - Read domain sees a synchronized (potentially stale/behind) write pointer:
//     empty may stay asserted slightly longer than true occupancy (safe/
//     conservative), never deasserting prematurely to cause underflow.
//   - Reset deassertion must allow at least 2 cycles in both domains before
//     normal traffic starts; assertions clear both domains immediately.
// =============================================================================

`timescale 1ns/1ps

module async_fifo #(
    parameter int DATA_WIDTH          = 8,
    parameter int FIFO_DEPTH          = 16,
    parameter int ALMOST_FULL_MARGIN  = 2,
    parameter int ALMOST_EMPTY_MARGIN = 2,
    parameter int SYNC_STAGES         = 2,
    parameter bit USE_RESET_SYNC      = 1'b1
) (
    // Write clock domain
    input  logic                              wr_clk,
    input  logic                              wr_rst_n,
    input  logic                              wr_en,
    input  logic [DATA_WIDTH-1:0]             wr_data,
    output logic                              full,
    output logic                              almost_full,
    output logic                              wr_overflow,
    output logic [$clog2(FIFO_DEPTH):0]       wr_count,

    // Read clock domain
    input  logic                              rd_clk,
    input  logic                              rd_rst_n,
    input  logic                              rd_en,
    output logic [DATA_WIDTH-1:0]             rd_data,
    output logic                              empty,
    output logic                              almost_empty,
    output logic                              rd_underflow,
    output logic [$clog2(FIFO_DEPTH):0]       rd_count
);
    localparam int ADDR_WIDTH = $clog2(FIFO_DEPTH);
    localparam int PTR_WIDTH  = ADDR_WIDTH + 1;

    // -------------------------------------------------------------------------
    // Parameter validation (simulation-time safety checks)
    // -------------------------------------------------------------------------
`ifndef SYNTHESIS
    initial begin
        if (DATA_WIDTH < 1) begin
            $fatal(1, "async_fifo: DATA_WIDTH (%0d) must be >= 1.", DATA_WIDTH);
        end
        if ((FIFO_DEPTH < 4) || ((FIFO_DEPTH & (FIFO_DEPTH - 1)) != 0)) begin
            $fatal(1, "async_fifo: FIFO_DEPTH (%0d) must be a power of 2 and >= 4.", FIFO_DEPTH);
        end
        if (ALMOST_FULL_MARGIN < 0 || ALMOST_FULL_MARGIN >= FIFO_DEPTH) begin
            $fatal(1, "async_fifo: ALMOST_FULL_MARGIN (%0d) out of range [0, %0d).",
                   ALMOST_FULL_MARGIN, FIFO_DEPTH);
        end
        if (ALMOST_EMPTY_MARGIN < 0 || ALMOST_EMPTY_MARGIN >= FIFO_DEPTH) begin
            $fatal(1, "async_fifo: ALMOST_EMPTY_MARGIN (%0d) out of range [0, %0d).",
                   ALMOST_EMPTY_MARGIN, FIFO_DEPTH);
        end
    end
`endif

    // -------------------------------------------------------------------------
    // Per-domain reset synchronization (async assert, sync deassert)
    // -------------------------------------------------------------------------
    logic wr_rst_sync_n;
    logic rd_rst_sync_n;

    generate
        if (USE_RESET_SYNC) begin : gen_rst_sync
            reset_sync #(.STAGES(2)) u_wr_rst_sync (
                .clk         (wr_clk),
                .rst_n_async (wr_rst_n),
                .rst_n_sync  (wr_rst_sync_n)
            );
            reset_sync #(.STAGES(2)) u_rd_rst_sync (
                .clk         (rd_clk),
                .rst_n_async (rd_rst_n),
                .rst_n_sync  (rd_rst_sync_n)
            );
        end else begin : gen_no_rst_sync
            assign wr_rst_sync_n = wr_rst_n;
            assign rd_rst_sync_n = rd_rst_n;
        end
    endgenerate

    // -------------------------------------------------------------------------
    // Internal pointers & synchronized buses
    // -------------------------------------------------------------------------
    logic [PTR_WIDTH-1:0]  wbin, wbin_next;
    logic [PTR_WIDTH-1:0]  wgray, wgray_next;
    logic [PTR_WIDTH-1:0]  wq2_rgray, wq2_rbin;

    logic [PTR_WIDTH-1:0]  rbin, rbin_next;
    logic [PTR_WIDTH-1:0]  rgray, rgray_next;
    logic [PTR_WIDTH-1:0]  rq2_wgray, rq2_wbin;

    logic [ADDR_WIDTH-1:0] waddr, raddr;
    logic                  wr_fire, rd_fire;
    logic                  wfull_val, rempty_val;
    logic [PTR_WIDTH-1:0]  wr_count_next, rd_count_next;
    logic                  almost_full_val, almost_empty_val;

    // -------------------------------------------------------------------------
    // Dual-clock FIFO storage (simple dual-port RAM)
    // Intentionally omits reset to preserve FPGA BRAM/LUTRAM inference.
    // -------------------------------------------------------------------------
    logic [DATA_WIDTH-1:0] mem [0:FIFO_DEPTH-1];

    assign waddr   = wbin[ADDR_WIDTH-1:0];
    assign raddr   = rbin[ADDR_WIDTH-1:0];
    assign wr_fire = wr_en & ~full;
    assign rd_fire = rd_en & ~empty;

    always_ff @(posedge wr_clk) begin
        if (wr_fire) begin
            mem[waddr] <= wr_data;
        end
    end

    always_ff @(posedge rd_clk or negedge rd_rst_sync_n) begin
        if (!rd_rst_sync_n) begin
            rd_data <= '0;
        end else if (rd_fire) begin
            rd_data <= mem[raddr];
        end
    end

    // -------------------------------------------------------------------------
    // Binary <-> Gray conversion helpers
    // -------------------------------------------------------------------------
    bin_to_gray #(.WIDTH(PTR_WIDTH)) u_wbin2gray (
        .bin_in   (wbin_next),
        .gray_out (wgray_next)
    );

    bin_to_gray #(.WIDTH(PTR_WIDTH)) u_rbin2gray (
        .bin_in   (rbin_next),
        .gray_out (rgray_next)
    );

    gray_to_bin #(.WIDTH(PTR_WIDTH)) u_rgray2bin_wr (
        .gray_in (wq2_rgray),
        .bin_out (wq2_rbin)
    );

    gray_to_bin #(.WIDTH(PTR_WIDTH)) u_wgray2bin_rd (
        .gray_in (rq2_wgray),
        .bin_out (rq2_wbin)
    );

    // -------------------------------------------------------------------------
    // Clock-domain-crossing two-stage pointer synchronizers
    // -------------------------------------------------------------------------
    synchronizer #(
        .WIDTH  (PTR_WIDTH),
        .STAGES (SYNC_STAGES)
    ) u_sync_r2w (
        .clk      (wr_clk),
        .rst_n    (wr_rst_sync_n),
        .data_in  (rgray),
        .data_out (wq2_rgray)
    );

    synchronizer #(
        .WIDTH  (PTR_WIDTH),
        .STAGES (SYNC_STAGES)
    ) u_sync_w2r (
        .clk      (rd_clk),
        .rst_n    (rd_rst_sync_n),
        .data_in  (wgray),
        .data_out (rq2_wgray)
    );

    // -------------------------------------------------------------------------
    // Write clock domain: pointer update, full check, almost_full & occupancy
    // -------------------------------------------------------------------------
    assign wbin_next = wbin + {{(PTR_WIDTH-1){1'b0}}, wr_fire};

    // Standard Cummings full condition in Gray code:
    //   MSBs [PTR_WIDTH-1:PTR_WIDTH-2] inverted, lower bits identical.
    assign wfull_val = (wgray_next == {~wq2_rgray[PTR_WIDTH-1:PTR_WIDTH-2],
                                        wq2_rgray[PTR_WIDTH-3:0]});

    // Conservative write-domain occupancy (modulo 2*FIFO_DEPTH subtraction)
    assign wr_count_next   = wbin_next - wq2_rbin;
    assign almost_full_val = (wr_count_next >= (FIFO_DEPTH - ALMOST_FULL_MARGIN));

    always_ff @(posedge wr_clk or negedge wr_rst_sync_n) begin
        if (!wr_rst_sync_n) begin
            wbin        <= '0;
            wgray       <= '0;
            full        <= 1'b0;
            almost_full <= 1'b0;
            wr_overflow <= 1'b0;
            wr_count    <= '0;
        end else begin
            wbin        <= wbin_next;
            wgray       <= wgray_next;
            full        <= wfull_val;
            almost_full <= almost_full_val;
            wr_overflow <= wr_en & full;
            wr_count    <= wr_count_next;
        end
    end

    // -------------------------------------------------------------------------
    // Read clock domain: pointer update, empty check, almost_empty & occupancy
    // -------------------------------------------------------------------------
    assign rbin_next = rbin + {{(PTR_WIDTH-1){1'b0}}, rd_fire};

    // Standard Cummings empty condition in Gray code: exact equality.
    assign rempty_val = (rgray_next == rq2_wgray);

    // Conservative read-domain occupancy (modulo 2*FIFO_DEPTH subtraction)
    assign rd_count_next    = rq2_wbin - rbin_next;
    assign almost_empty_val = (rd_count_next <= ALMOST_EMPTY_MARGIN);

    always_ff @(posedge rd_clk or negedge rd_rst_sync_n) begin
        if (!rd_rst_sync_n) begin
            rbin         <= '0;
            rgray        <= '0;
            empty        <= 1'b1;
            almost_empty <= 1'b1;
            rd_underflow <= 1'b0;
            rd_count     <= '0;
        end else begin
            rbin         <= rbin_next;
            rgray        <= rgray_next;
            empty        <= rempty_val;
            almost_empty <= almost_empty_val;
            rd_underflow <= rd_en & empty;
            rd_count     <= rd_count_next;
        end
    end

endmodule
