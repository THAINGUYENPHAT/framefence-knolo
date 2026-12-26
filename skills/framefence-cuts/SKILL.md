---
name: framefence-cuts
description: FrameFence rule FF-CUT. Detect deleted or discontinuous subtitle spans without automatically inventing or splitting text.
---
# FF-CUT — Captions across edit cuts

A cue wholly inside one retained source segment can be retimed through that segment. A cue wholly deleted is not exported, but its omission remains visible in the review report. A cue partly retained or crossing multiple segments requires review, even if the retained pieces meet exactly on the destination timeline. Timing can prove the extent that survives; it cannot decide which words were spoken on each side of a cut. Never clone complete caption text onto multiple fragments, hallucinate missing dialogue, or silently join non-contiguous speech. Require a reviewer-approved new cue before export. Replay cues spanning duplicated source ranges are likewise ambiguous unless an explicit duplication decision exists; this reference demo rejects overlapping source segments.
