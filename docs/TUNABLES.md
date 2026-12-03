# Tunables

Every value in `mixers/*/engine.json` or `mixers/*/surface.json` with `"source": "assumed"` is listed here. An assumed value is a placeholder chosen for a working trainer. It is not a manufacturer specification and must not be presented as one.

For each entry, record:

- **Value**: the number or setting used, with units.
- **Why chosen**: the reasoning behind the value.
- **How to measure on a real unit**: a procedure a contributor with access to the hardware can follow to replace the assumption with a measured value.

No mixer data files are committed yet, so the entries below are the defaults to be confirmed. Entries are added here as mixer definitions are added.

| Item                             | Default                                           | Field path | How to measure                                   |
| -------------------------------- | ------------------------------------------------- | ---------- | ------------------------------------------------ |
| Kill depth                       | full (gain 0)                                     | TBD (M1)   | Tone at each band centre, kill, measure residual |
| Filter slope                     | 12 dB/oct (2-pole SVF)                            | TBD (M1)   | Sweep tone across cutoff, fit slope              |
| Resonance max Q                  | 12, tanh-limited                                  | TBD (M1)   | Peak height at max resonance                     |
| Crossfader fast-cut point        | 3% of travel                                      | TBD (M1)   | Tone on X, step fader, find full-level position  |
| Crossfader curve laws            | cos/sin, linear                                   | TBD (M1)   | Level at 10% steps                               |
| Channel fader taper              | [[0,-inf],[0.1,-60],[0.5,-20],[0.75,-8],[1,0]] dB | TBD (M1)   | Level at 10% steps                               |
| Signal order                     | trim → iso → vcf → fader → xf                     | TBD (M1)   | Block diagram in user guide                      |
| Cue / X:FX tap point             | post-iso, pre-fader                               | TBD (M1)   | Block diagram                                    |
| Meter segments, 0 dB = −18 dBFS  | 12 segments                                       | TBD (M1)   | Count on unit; design choice                     |
| Panel size and control positions | provisional grid                                  | TBD (M1)   | Ruler/calipers on real unit                      |
