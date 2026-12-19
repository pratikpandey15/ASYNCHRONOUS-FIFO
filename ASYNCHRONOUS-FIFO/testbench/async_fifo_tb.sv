// =============================================================================
// Module      : async_fifo_tb
// Description : Comprehensive self-checking SystemVerilog testbench covering
//               all 18 required verification scenarios across multiple
//               parameterized FIFO configurations and unrelated clock ratios.
// Simulator   : Icarus Verilog (iverilog -g2012) + GTKWave VCD dump
// =============================================================================

`timescale 1ns/1ps

module async_fifo_tb;
    localparam int DATA_WIDTH          = 8;
    localparam int FIFO_DEPTH          = 16;
    localparam int ALMOST_FULL_MARGIN  = 2;
    localparam int ALMOST_EMPTY_MARGIN = 2;
    localparam int PTR_WIDTH           = $clog2(FIFO_DEPTH) + 1;

    // Primary DUT signals (8-bit x 16-deep)
    logic                  wr_clk = 1'b0;
    logic                  rd_clk = 1'b0;
    logic                  wr_rst_n = 1'b0;
    logic                  rd_rst_n = 1'b0;
    logic                  wr_en = 1'b0;
    logic                  rd_en = 1'b0;
    logic [DATA_WIDTH-1:0] wr_data = '0;
    logic [DATA_WIDTH-1:0] rd_data;
    logic                  full, almost_full, wr_overflow;
    logic                  empty, almost_empty, rd_underflow;
    logic [PTR_WIDTH-1:0]  wr_count, rd_count;

    // Adjustable half-periods (ns) for unrelated clock frequency sweeps
    real wr_half_ns = 5.0;    // 100.0 MHz default
    real rd_half_ns = 12.5;   //  40.0 MHz default

    always #(wr_half_ns) wr_clk = ~wr_clk;
    always #(rd_half_ns) rd_clk = ~rd_clk;

    // Scoreboard counters
    int sb_pass, sb_fail, sb_pending;
    int test_pass = 0;
    int test_fail = 0;
    int i;
    logic [DATA_WIDTH-1:0] rand_word;

    // Primary DUT instance
    async_fifo #(
        .DATA_WIDTH          (DATA_WIDTH),
        .FIFO_DEPTH          (FIFO_DEPTH),
        .ALMOST_FULL_MARGIN  (ALMOST_FULL_MARGIN),
        .ALMOST_EMPTY_MARGIN (ALMOST_EMPTY_MARGIN),
        .SYNC_STAGES         (2),
        .USE_RESET_SYNC      (1'b1)
    ) dut (
        .wr_clk       (wr_clk),
        .wr_rst_n     (wr_rst_n),
        .wr_en        (wr_en),
        .wr_data      (wr_data),
        .full         (full),
        .almost_full  (almost_full),
        .wr_overflow  (wr_overflow),
        .wr_count     (wr_count),
        .rd_clk       (rd_clk),
        .rd_rst_n     (rd_rst_n),
        .rd_en        (rd_en),
        .rd_data      (rd_data),
        .empty        (empty),
        .almost_empty (almost_empty),
        .rd_underflow (rd_underflow),
        .rd_count     (rd_count)
    );

    scoreboard #(
        .DATA_WIDTH (DATA_WIDTH),
        .MAX_DEPTH  (512)
    ) sb (
        .clk_reset_n   (wr_rst_n & rd_rst_n),
        .pass_count    (sb_pass),
        .fail_count    (sb_fail),
        .pending_count (sb_pending)
    );

    // Secondary configuration instance (16-bit x 8-deep) for parameter coverage
    localparam int DW2 = 16;
    localparam int FD2 = 8;
    logic            wr_en2 = 1'b0, rd_en2 = 1'b0;
    logic [DW2-1:0]  wr_data2 = '0, rd_data2;
    logic            full2, af2, ovf2, empty2, ae2, udf2;
    logic [$clog2(FD2):0] wc2, rc2;

    async_fifo #(
        .DATA_WIDTH (DW2),
        .FIFO_DEPTH (FD2),
        .ALMOST_FULL_MARGIN  (2),
        .ALMOST_EMPTY_MARGIN (2)
    ) dut_16x8 (
        .wr_clk(wr_clk), .wr_rst_n(wr_rst_n), .wr_en(wr_en2), .wr_data(wr_data2),
        .full(full2), .almost_full(af2), .wr_overflow(ovf2), .wr_count(wc2),
        .rd_clk(rd_clk), .rd_rst_n(rd_rst_n), .rd_en(rd_en2), .rd_data(rd_data2),
        .empty(empty2), .almost_empty(ae2), .rd_underflow(udf2), .rd_count(rc2)
    );

    // -------------------------------------------------------------------------
    // Verification helpers
    // -------------------------------------------------------------------------
    task automatic check_cond(input logic cond, input string name);
        begin
            if (cond) begin
                test_pass++;
                $display("[PASS] %s", name);
            end else begin
                test_fail++;
                $display("[FAIL] %s (t=%0t)", name, $time);
            end
        end
    endtask

    task automatic apply_reset();
        begin
            wr_en    <= 1'b0;
            rd_en    <= 1'b0;
            wr_en2   <= 1'b0;
            rd_en2   <= 1'b0;
            wr_rst_n <= 1'b0;
            rd_rst_n <= 1'b0;
            repeat (3) @(posedge wr_clk);
            repeat (3) @(posedge rd_clk);
            @(negedge wr_clk);
            wr_rst_n <= 1'b1;
            @(negedge rd_clk);
            rd_rst_n <= 1'b1;
            // Wait for 2-FF reset synchronizer release in both domains
            repeat (4) @(posedge wr_clk);
            repeat (4) @(posedge rd_clk);
            sb.reset_model();
        end
    endtask

    task automatic write_one(input logic [DATA_WIDTH-1:0] data, input string tag);
        logic was_full;
        begin
            @(negedge wr_clk);
            was_full = full;
            wr_en    = 1'b1;
            wr_data  = data;
            @(posedge wr_clk);
            if (!was_full) sb.record_write(data, tag);
            @(negedge wr_clk);
            wr_en = 1'b0;
        end
    endtask

    task automatic read_one_check(input string tag);
        logic was_empty;
        begin
            @(negedge rd_clk);
            was_empty = empty;
            rd_en     = 1'b1;
            @(posedge rd_clk);
            #1; // Registered rd_data valid right after posedge rd_clk
            if (!was_empty) begin
                sb.check_read(rd_data, tag);
            end
            @(negedge rd_clk);
            rd_en = 1'b0;
        end
    endtask

    task automatic wait_for_not_empty(input int max_cycles);
        int c;
        begin
            c = 0;
            while (empty && c < max_cycles) begin
                @(posedge rd_clk);
                c++;
            end
        end
    endtask

    // -------------------------------------------------------------------------
    // Main test sequence (18 scenarios)
    // -------------------------------------------------------------------------
    initial begin
        $dumpfile("waveforms/async_fifo.vcd");
        $dumpvars(0, async_fifo_tb);

        $display("============================================================");
        $display(" ASYNCHRONOUS FIFO SELF-CHECKING VERIFICATION SUITE");
        $display(" Config: DATA_WIDTH=%0d, FIFO_DEPTH=%0d, PTR_WIDTH=%0d",
                 DATA_WIDTH, FIFO_DEPTH, PTR_WIDTH);
        $display("============================================================");

        // 1. Reset initialization
        apply_reset();
        check_cond(empty === 1'b1 && full === 1'b0 && almost_empty === 1'b1 &&
                   almost_full === 1'b0 && wr_count === 0 && rd_count === 0,
                   "S01: Reset initialization (empty=1, full=0, counts=0)");

        // 2 & 3. Write single word & Read single word
        write_one(8'hA5, "S02");
        wait_for_not_empty(10);
        check_cond(empty === 1'b0, "S02: Single word write clears empty after sync");
        read_one_check("S03");
        check_cond(empty === 1'b1, "S03: Single word read re-asserts empty");

        // 4 & 5. Write multiple words & Read multiple words
        for (i = 0; i < 6; i++) begin
            write_one(8'h10 + i[7:0], "S04");
        end
        wait_for_not_empty(10);
        for (i = 0; i < 6; i++) begin
            wait_for_not_empty(10);
            read_one_check("S05");
        end
        check_cond(sb_pending == 0 && sb_fail == 0,
                   "S04/S05: Multi-word burst write and ordered readback");

        // 6, 7, 8. Fill FIFO completely, verify full, attempt write while full
        apply_reset();
        for (i = 0; i < FIFO_DEPTH; i++) begin
            write_one(8'hC0 + i[7:0], "S06");
        end
        check_cond(full === 1'b1, "S06/S07: Full flag asserted after FIFO_DEPTH writes");

        // Attempt overflow write
        @(negedge wr_clk);
        wr_en   = 1'b1;
        wr_data = 8'hFF;
        @(posedge wr_clk);
        #1;
        check_cond(wr_overflow === 1'b1 && full === 1'b1,
                   "S08: Write while full blocked and wr_overflow pulsed");
        @(negedge wr_clk);
        wr_en = 1'b0;

        // 9, 10, 11. Empty FIFO completely, verify empty, attempt read while empty
        wait_for_not_empty(10);
        for (i = 0; i < FIFO_DEPTH; i++) begin
            wait_for_not_empty(10);
            read_one_check("S09");
        end
        check_cond(empty === 1'b1 && sb_pending == 0 && sb_fail == 0,
                   "S09/S10: Empty flag asserted after draining all FIFO_DEPTH words");

        @(negedge rd_clk);
        rd_en = 1'b1;
        @(posedge rd_clk);
        #1;
        check_cond(rd_underflow === 1'b1 && empty === 1'b1,
                   "S11: Read while empty blocked and rd_underflow pulsed");
        @(negedge rd_clk);
        rd_en = 1'b0;

        // 12 & 13. Simultaneous R/W with fast write / slow read and fast read / slow write
        apply_reset();
        wr_half_ns = 4.0;   // 125.0 MHz
        rd_half_ns = 13.7;  // ~36.5 MHz
        fork
            begin
                for (i = 0; i < 40; i++) begin
                    if (!full) write_one((i * 3 + 7) & 8'hFF, "S12_fast_wr");
                    else @(posedge wr_clk);
                end
            end
            begin
                for (i = 0; i < 40; i++) begin
                    wait_for_not_empty(20);
                    if (!empty) read_one_check("S12_slow_rd");
                end
            end
        join
        while (sb_pending > 0) begin
            wait_for_not_empty(20);
            if (!empty) read_one_check("S12_drain");
            else break;
        end
        check_cond(sb_fail == 0 && sb_pending == 0,
                   "S12/S13a: Simultaneous R/W (125 MHz wr / 36.5 MHz rd)");

        // Swap clock ratio: slow write / fast read
        wr_half_ns = 11.3;  // ~44.2 MHz
        rd_half_ns = 3.5;   // ~142.8 MHz
        fork
            begin
                for (i = 0; i < 32; i++) begin
                    write_one((8'h5A ^ i[7:0]), "S13_slow_wr");
                end
            end
            begin
                repeat (160) begin
                    if (!empty) read_one_check("S13_fast_rd");
                    else @(posedge rd_clk);
                end
            end
        join
        check_cond(sb_fail == 0 && sb_pending == 0,
                   "S13b: Slow write / fast read (~44 MHz wr / ~143 MHz rd)");

        // 14 & 15. Randomized R/W + back-to-back transactions
        wr_half_ns = 5.0;
        rd_half_ns = 7.3;
        fork
            begin
                for (i = 0; i < 80; i++) begin
                    rand_word = $urandom_range(0, 255);
                    if ($urandom_range(0, 99) < 65 && !full) begin
                        write_one(rand_word, "S14_rand_wr");
                    end else begin
                        @(posedge wr_clk);
                    end
                end
            end
            begin
                for (i = 0; i < 120; i++) begin
                    if ($urandom_range(0, 99) < 60 && !empty) begin
                        read_one_check("S14_rand_rd");
                    end else begin
                        @(posedge rd_clk);
                    end
                end
            end
        join
        while (sb_pending > 0) begin
            wait_for_not_empty(20);
            if (!empty) read_one_check("S14_drain");
            else break;
        end
        check_cond(sb_fail == 0 && sb_pending == 0,
                   "S14/S15/S17: Randomized & back-to-back data integrity check");

        // 16. Reset during active operation
        for (i = 0; i < 5; i++) write_one(8'hE0 + i[7:0], "S16_pre");
        apply_reset();
        check_cond(empty === 1'b1 && full === 1'b0 && wr_count === 0 && rd_count === 0,
                   "S16: Mid-operation reset returns both domains to clean empty state");
        write_one(8'h42, "S16_post");
        wait_for_not_empty(10);
        read_one_check("S16_post");
        check_cond(sb_fail == 0 && sb_pending == 0,
                   "S16b: Clean operation resumes after mid-flight reset");

        // 18. Secondary configuration test (16-bit x 8-deep)
        apply_reset();
        @(negedge wr_clk);
        wr_en2   = 1'b1;
        wr_data2 = 16'hBEEF;
        @(posedge wr_clk);
        @(negedge wr_clk);
        wr_en2   = 1'b0;
        repeat (6) @(posedge rd_clk);
        @(negedge rd_clk);
        rd_en2 = 1'b1;
        @(posedge rd_clk);
        #1;
        check_cond(rd_data2 === 16'hBEEF && empty2 === 1'b1,
                   "S18: Secondary parameterized instance (16-bit x 8-deep) integrity");
        @(negedge rd_clk);
        rd_en2 = 1'b0;

        $display("============================================================");
        $display(" CHECKS PASSED: %0d | CHECKS FAILED: %0d", test_pass, test_fail);
        $display(" SCOREBOARD   : PASS=%0d | FAIL=%0d | PENDING=%0d",
                 sb_pass, sb_fail, sb_pending);
        $display("============================================================");

        if (test_fail != 0 || sb_fail != 0 || sb_pending != 0) begin
            $fatal(1, "ASYNC_FIFO VERIFICATION FAILED");
        end
        $finish;
    end
endmodule
