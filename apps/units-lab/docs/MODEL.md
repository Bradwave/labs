# How Units Lab works

- **Exact numbers.** Values are digit strings with an exponent (BigInt), never floats. The result keeps the significant figures of the data; when it is not exact it is rounded half-up. Trailing zeros of an integer written without a decimal separator are not significant (`5200` has 2 figures, `5200,` has 4).
- **Both notations.** `5,2·10^3`, `5,2*10^3`, `5,2e3`; decimal comma in Italian, decimal point in English. A lone `1.000` is refused as ambiguous.
- **Two modes.** Guided: a prediction first (the sign of the final exponent), then one step at a time. In gym 3 this is the balance method used in class: ① change the unit (the unit is multiplied by 10ᵏ, the number by 10⁻ᵏ: the beam is level when the exponents cancel), ② one digit before the comma (the mantissa shrinks, the power compensates), ③ add the exponents; the result is written in the asked notation and the prediction is checked. A wrong step gets a one-line hint, after two tries the value is shown; any help leaves the climber where it is. Independent: the task only, with an optional hint. The app suggests a mode change after a few answers; it never penalizes a hint.
- **Diagnosis, not just right/wrong.** Typical misconceptions are modelled (wrong direction, exponent sign flipped, exponents added instead of subtracted, exponent not multiplied by 2 or 3, rounding at 5 versus √10, time treated as decimal, litre bridge, m/M/µ swap, forgotten or doubled shift, off by one, not normalized, wrong figures, truncation) and named in the feedback.
- **The climb.** Right answer: up one station. Wrong: down one, never below the last base camp (every 4 stations). Value right but form off (figures, normalization): stay.

## Link parameters

| Parameter | Effect |
|---|---|
| `lang=it` / `lang=en` | interface language |
| `level=1` / `level=3` | fixes the mode (1 guided, 3 independent; 2 counts as guided) and locks the selector |
| `modules=1,2,3` | only the listed gyms (1-7) |
| `tier=1..3` | unit difficulty: 1 SI and prefixes, 2 + common units, 3 + advanced units |
| `seed=N` | reproducible sequence of exercises |

Example: `index.html?lang=it&level=2&modules=1,2`.

## Adding contexts

Each entry in `data/contexts.js` has a module (3 prefixes, 4 area/volume/capacity, 5 composite), a natural unit, a plausible range (or a `fixed` written value for constants), the number of figures, and alternative units. Set `rev: true` once the values have been checked. The tests verify that every unit parses and has the right dimension.
