---
name: framefence-clock
description: FrameFence rule FF-CLOCK. Treat caption and edit coordinates as integer milliseconds on one explicit clock. Preserve fractional retimes until rounding at export.
---
# FF-CLOCK — Retiming without coordinate drift

For a source interval [a,b), a destination offset d, and speed p/q (source time per output time), map each boundary x to d + (x-a)q/p. All of a,b,d,p,q must be integers; p and q must be positive. Use integer rational arithmetic, rounding the start down and the end up to whole output milliseconds only at export. Input and output intervals are half-open: a caption ending at a cut is on the first side, not the second. Do not infer the clock or speed from the filename. HOLD an unknown, wrong, or unsafe clock. The reference planner accepts only explicit source_ms and output_ms clocks.
