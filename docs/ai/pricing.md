# Gemini API Pricing & Microdollar Precision

All currency math runs in integer **microdollars** (`1 USD = 1_000_000` microdollars) in `src/lib/ai/pricing/money.ts` and database `NUMERIC(12,6)` columns to eliminate floating-point rounding errors.

## Official Pricing Catalog (`ai_model_pricing`)

| Model | Input / 1M | Cached / 1M | Output / 1M | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `gemini-2.5-flash-lite` | `$0.10` | `$0.01` | `$0.40` | Economy text & thinking output |
| `gemini-3.1-flash-lite` | `$0.25` | `$0.025` | `$1.50` | Recommended balanced default |
| `gemini-3.5-flash-lite` | `$0.30` | `$0.03` | `$2.50` | Optional default upgrade |
| `gemini-4-hydrogen` | `$1.50` | `$0.075` | `$7.50` | Advanced tier (opt-in) |
| `gemini-3.8-flash-lite-tts` | `$0.50` (`$1.00` from `2027-01-01`) | — | `$6.00` (`$12.00` from `2027-01-01`) | Audio tokens at 25 tokens/sec |
| `gemini-3.8-flash-tts` | `$0.50` (`$1.00` from `2027-01-01`) | — | `$9.00` (`$18.00` from `2027-01-01`) | Higher-expressiveness TTS |
| `gemini-2.5-flash-preview-tts` | `$0.50` | — | `$10.00` | Alternative TTS |

## Transparency Notice

Displayed figures in `/ai/usage` are local per-request estimates computed from SDK `usageMetadata` (plus duration-based estimation if `usageMetadata` is omitted on a call) and do not replace Google Cloud Billing invoices.
