// =============================================================================
// Module      : bin_to_gray / gray_to_bin
// Description : Parameterized combinational Binary <-> Gray code converters
//               used to safely encode FIFO pointers prior to clock-domain
//               crossing (CDC). In Gray code, consecutive values differ by
//               exactly one bit, preventing multi-bit sampling skew across
//               asynchronous clock domains.
// Compatibility: Synthesizable SystemVerilog-2012 (Icarus Verilog, Yosys, Vivado)
// =============================================================================

`timescale 1ns/1ps

module bin_to_gray #(
    parameter int WIDTH = 5
) (
    input  logic [WIDTH-1:0] bin_in,
    output logic [WIDTH-1:0] gray_out
);
    // Standard reflected binary Gray code: G = (B >> 1) ^ B
    assign gray_out = (bin_in >> 1) ^ bin_in;
endmodule

module gray_to_bin #(
    parameter int WIDTH = 5
) (
    input  logic [WIDTH-1:0] gray_in,
    output logic [WIDTH-1:0] bin_out
);
    // MSB is identical; each lower bit is the XOR prefix of higher Gray bits:
    // B[i] = B[i+1] ^ G[i]
    // Using a generate loop avoids variable-bound procedural loops in older
    // synthesis and simulation tools.
    assign bin_out[WIDTH-1] = gray_in[WIDTH-1];

    genvar i;
    generate
        for (i = WIDTH - 2; i >= 0; i = i - 1) begin : gen_g2b
            assign bin_out[i] = bin_out[i+1] ^ gray_in[i];
        end
    endgenerate
endmodule
