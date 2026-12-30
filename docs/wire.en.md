# Game Lag Code wire format v1

[Reference codec](../src/codec.js) · [C encoder](../native/frame_code.h) · [Golden vectors](../test/vectors.json) · [Example catalog](../examples/catalog.json)

The 1.2.0 sampler adds session highlights without changing the wire format. A report may include a hitch or slow run from before the rolling window. The longest age bucket means at least 120 active seconds ago. Route minis omit age, and slow runs carry duration only. The order of points does not indicate chronology.

A code contains 63, 86, 109 or 132 bits. Write unsigned fields most significant bit first. The header is 22 bits. Its fields in order are type (2), release (15), OS family (3) and RAM bucket (2). Append the event payload, then the 16 check bits.

Release IDs range from 1 to 32767 and are scoped to the publisher's catalog. The OS codes 0–7 mean unknown, Android, iPhone or iPad, Windows, macOS, Linux, console, other. RAM codes 0–3 mean unknown, up to 4 GB, over 4 through 8 GB, over 8 GB.

## Event payload

| Type | Bits | Ordered fields |
|---|---:|---|
| 0 | 25 | scene (10), rate (4), profile (4), baseline fps index (6), 0 (1) |
| 0 | 25 | preset mini (24), 1 (1) |
| 1 | 48 | full event (47), 0 (1) |
| 1 | 48 | preset mini (24), preset mini with 4-bit index (23), 1 (1) |
| 2 | 71 | full event (47), route mini (24) |
| 3 | 94 | full event (47), full event (47) |

The last payload bit disambiguates types 0 and 1. A mini stores lookup index (5 bits, or 4 as shown), phase (4), gap (8), cost (7). A preset row is `[scene, action, profile, rate]`. Use a preset only for a single hitch under five active seconds old. For a pair of presets, the second index must fit in four bits. Otherwise prefer the full single event or type 2. A route row is `[scene, action]`. A route mini stores a single hitch, inherits rate and profile from the first event, and omits age. Use type 3 if those conditions fail. Never combine a baseline with another event.

Both lookup arrays use zero-based indices and hold at most 32 entries. They belong to the specific release. Without a matching catalog, preserve unresolved indices and the numeric timings. Do not infer missing labels. The checksum does not cover the catalog.

| Full event field | Bits | Hitch | Slow run |
|---|---:|---|---|
| Kind | 1 | 0 | 1 |
| Context | 10, 3, 4, 4 | scene, action, rate, profile | same order |
| Phase | 4 | dominant phase or evidence flag | same |
| Measurement | 8 | gap index | fps rounded to nearest integer, halves up, capped at 255 |
| Cost | 7 | phase duration index | mean phase duration index over representative slow frames |
| Extent | 3 | hit count from 1 through 7, saturating | span index |
| Detail | 3 | age index | share index |

## Tables

For lower-bound tables choose the greatest entry no larger than the reading, with a numerical tolerance of `1e-7`. Values above the last entry saturate. All sequences include both endpoints.

- Rate indices 0–12 are unknown, 24, 30, 40, 45, 50, 60, 72, 90, 120, 144, 165, 240 fps. Indices 13–15 are inferred 60, 90, 120 fps. A slow run requires a nonzero rate.
- Phases 0–15 are uninstrumented, input, logic, background, draw submission, loading, UI, effects, physics, audio, storage, scripts, garbage collection, graphics context loss, mixed, insufficient evidence. Phase 0 requires zero cost.
- Gap in ms uses 0–127 by 1, 128–254 by 2, 256–504 by 8, 512–992 by 32, then 1000, 1250, 1500, 1750, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 8000, 10000, 30000.
- Cost in ms uses 0–95 by 1, 96–126 by 2, 128–184 by 8, 192–240 by 16, then 256, 384, 512, 1024.
- Age in active seconds uses 0, 2, 5, 10, 20, 45, 90, 120. Span in seconds uses 0, 0.5, 1, 2, 3, 5, 10, 30. Share in percent uses 0, 10, 20, 33, 50, 75, 90, 100.
- For baseline fps use the nearest entry, ties down. Index 0 indicates less than one second of data. Otherwise use 1–30 by 1, 32–60 by 2, then 64, 68, 72, 75, 80, 84, 90, 96, 100, 105, 110, 115, 120, 130, 144, 165, 200, 240.

## Check bits and text

Compute CRC-16/CCITT-FALSE with polynomial `0x1021`, initial value `0xffff`, no reflection, no final XOR. Feed bytes `0x46 0x31` first, then the header and payload, padding their last byte with zero bits on the right for the checksum only. Append the result to the unpadded bitstream. This detects accidental changes and gives no assurance of origin.

Start with the letter `F` and the decimal digit `1 + type + 4 × h`, where `h` is the high bit of the release. Encode the remaining 14 release bits as three characters. Encode each following 23-bit chunk as five characters. Separate five-character groups with one ASCII space.

A 1 in a pattern selects the alphabet `BCDFGHJKMNPQRSTVWXYZ`, a 0 selects `0123456789`. Use the patterns in exactly this order.

```text
101 010 100 110 011 001
10101 01010 10010 01001 10110 01101 11010 01011 10011 11001 00100 00101 00110 01100 10100 11011
```

Each pattern has a capacity equal to the product of the radices of its positions. Subtract capacities in sequence until the remainder fits the current pattern. From right to left, use the remainder modulo the radix to pick a character, then divide by the radix and discard the fraction. Reverse those steps to decode. Reject unused values at or above 16384 for three characters and 8388608 for five. Check length, checksum and field consistency before returning data.

The reader accepts case differences, Unicode compatibility forms, whitespace, hyphen variants, underscores and middle dots. It treats `O` as `0` and `I` or `L` as `1`. Canonical output uses none of those letters. Keep the canonical form for copying and deduplication.
