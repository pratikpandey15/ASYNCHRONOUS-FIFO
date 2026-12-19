// =============================================================================
// Module      : scoreboard
// Description : Self-checking SystemVerilog reference queue scoreboard for
//               asynchronous FIFO verification. Compares every received word
//               against the expected FIFO order written on the write interface
//               and tracks pass/fail counts, mismatches, and occupancy errors.
// Note        : Verification-only (non-synthesizable). Uses a ring buffer for
//               maximum compatibility with Icarus Verilog (-g2012).
// =============================================================================

`timescale 1ns/1ps

module scoreboard #(
    parameter int DATA_WIDTH = 8,
    parameter int MAX_DEPTH  = 256
) (
    input  logic                  clk_reset_n,
    output int                    pass_count,
    output int                    fail_count,
    output int                    pending_count
);
    logic [DATA_WIDTH-1:0] ref_q [0:MAX_DEPTH-1];
    int head_idx;
    int tail_idx;

    task automatic reset_model();
        begin
            head_idx      = 0;
            tail_idx      = 0;
            pending_count = 0;
        end
    endtask

    task automatic clear_all();
        begin
            reset_model();
            pass_count = 0;
            fail_count = 0;
        end
    endtask

    task automatic record_write(input logic [DATA_WIDTH-1:0] data, input string tag);
        begin
            if (pending_count >= MAX_DEPTH) begin
                fail_count++;
                $display("[SCOREBOARD FAIL] %s | Reference queue overflow writing 0x%0h", tag, data);
            end else begin
                ref_q[tail_idx] = data;
                tail_idx        = (tail_idx + 1) % MAX_DEPTH;
                pending_count++;
            end
        end
    endtask

    task automatic check_read(input logic [DATA_WIDTH-1:0] actual, input string tag);
        logic [DATA_WIDTH-1:0] expected;
        begin
            if (pending_count <= 0) begin
                fail_count++;
                $display("[SCOREBOARD FAIL] %s | Unexpected read 0x%0h when model is empty", tag, actual);
            end else begin
                expected      = ref_q[head_idx];
                head_idx      = (head_idx + 1) % MAX_DEPTH;
                pending_count--;
                if (actual === expected) begin
                    pass_count++;
                end else begin
                    fail_count++;
                    $display("[SCOREBOARD FAIL] %s | Expected 0x%0h, Got 0x%0h (t=%0t)",
                             tag, expected, actual, $time);
                end
            end
        end
    endtask

    initial begin
        clear_all();
    end

    always @(negedge clk_reset_n) begin
        reset_model();
    end
endmodule
