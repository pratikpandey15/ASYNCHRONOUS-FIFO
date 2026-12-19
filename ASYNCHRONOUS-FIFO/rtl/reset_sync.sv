// =============================================================================
// Module      : reset_sync
// Description : Asynchronous-assert, synchronous-deassert reset bridge.
//               Asserting rst_n_async immediately clears both flip-flops so
//               the domain enters reset even if clk is stopped. Deasserting
//               rst_n_async shifts logic '1' through two flip-flops clocked by
//               clk, eliminating recovery/removal timing violations across
//               asynchronous clock domains.
// =============================================================================

`timescale 1ns/1ps

module reset_sync #(
    parameter int STAGES = 2
) (
    input  logic clk,
    input  logic rst_n_async,
    output logic rst_n_sync
);
    (* ASYNC_REG = "TRUE" *) logic [STAGES-1:0] sync_ff;

    always_ff @(posedge clk or negedge rst_n_async) begin
        if (!rst_n_async) begin
            sync_ff <= '0;
        end else begin
            sync_ff <= {sync_ff[STAGES-2:0], 1'b1};
        end
    end

    assign rst_n_sync = sync_ff[STAGES-1];
endmodule
