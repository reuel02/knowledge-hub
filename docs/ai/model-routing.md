# Deterministic Model Routing

Model routing lives in `src/lib/ai/models/router.ts` (`selectModelForFeature`). Every feature avoids defaulting to expensive models so small budgets stretch across the full month.

## Tiers & Defaults

| Tier | Default Env Model | Typical Use |
| :--- | :--- | :--- |
| **Economy** | `gemini-2.5-flash-lite` | Notes Assist micro-actions, auto-downgraded low-headroom calls |
| **Default** | `gemini-3.1-flash-lite` | General Assistant, English Tutor, Flashcard Generator, Study Analyst, Study Planner |
| **Advanced** | `gemini-4-hydrogen` | Complex reasoning (disabled by default via `advanced_model_enabled = false`) |
| **TTS** | `gemini-3.8-flash-lite-tts` | Flashcard audio & Tutor pronunciation playback |

## Automatic Budget Downgrades

- Requesting `advanced` while `advanced_model_enabled = false` falls back to `default`.
- If daily usage reaches `>= 85%` (or remaining today `< $0.03`) or monthly usage hits `>= 90%`, `auto` and `advanced` selections automatically downgrade to `economy` and surface `wasDowngraded` badges in the UI.
