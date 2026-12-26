---
name: framefence-duration
description: FrameFence rule FF-DURATION. Verify retimed subtitle cue boundaries and flag unreadable or overlapping output cues.
---
# FF-DURATION — Boundary checks

The example delivery profile requires each output cue to be 500–7000 milliseconds, within the output duration, with no overlap. These are fixed editorial thresholds in this reference example, not universal legal or platform standards. After outward rounding, two neighboring captions can overlap by a millisecond; report this instead of automatically trimming or changing meaning. A short/long cue is a review item, not authorization to edit its text. Unknown duration, empty text or reversed boundaries are invalid. An exact shared boundary is fine. Report all conflicts using stable source cue identifiers.
