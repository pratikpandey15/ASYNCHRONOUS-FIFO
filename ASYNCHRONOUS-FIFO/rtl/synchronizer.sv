// =============================================================================
// Module      : synchronizer
// Description : Parameterized multi-stage (default 2-FF) synchronizer for
//               crossing single-bit control signals or Gray-encoded pointers
//               into a destination clock domain.
//
// WARNING (CDC):
//   A multi-bit flip-flop synchronizer does NOT guarantee coherency for
//   arbitrary binary buses where multiple bits toggle simultaneously.
//   Only feed Gray-coded pointers (at most 1 bit changing per source clock)
//   or single-bit quasi-static signals into this module.
//
// Placement Note:
//   ASYNC_REG hints synthesis/P&R tools (e.g., Vivado) to co-locate stages
//   in the same slice to maximize MTBF and minimize interconnect delay.
// =============================================================================

`timescale 1ns/1ps

module synchronizer #(
    parameter int WIDTH  = 5,
    parameter int STAGES = 2
) (
    input  logic             clk,
    input  logic             rst_n,    // Active-low async assert, sync deassert
    input  logic [WIDTH-1:0] data_in,
    output logic [WIDTH-1:0] data_out
);
`ifndef SYNTHESIS
    initial begin
        if (STAGES < 2) begin
            $fatal(1, "synchronizer: STAGES (%0d) must be >= 2 for CDC safety.", STAGES);
        end
    end
`endif

    (* ASYNC_REG = "TRUE" *) logic [WIDTH-1:0] sync_pipe [0:STAGES-1];

    integer s;
    always_ff @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            for (s = 0; s < STAGES; s = s + 1) begin
                sync_pipe[s] <= '0;
            end
        end else begin
            sync_pipe[0] <= data_in;
            for (s = 1; s < STAGES; s = s + 1) begin
                sync_pipe[s] <= sync_pipe[s-1];
            end
        end
    end

    assign data_out = sync_pipe[STAGES-1];
endmodule
