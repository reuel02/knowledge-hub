# Gemini Text-to-Speech (TTS)

Knowledge Hub Stage 2 supports native Google Gemini TTS (`gemini-3.8-flash-lite-tts` default) alongside Stage 1 OpenAI and ElevenLabs providers.

## How It Works

1. `getTTSConfigurationStatus()` uses `TTS_PROVIDER=gemini` (or falls back to `gemini` automatically when `GEMINI_API_KEY` is configured and `TTS_PROVIDER` is unset).
2. Before calling Gemini TTS, `syncFlashcardAudio` checks:
   - `ai_settings.tts_enabled` & `auto_generate_audio` toggles
   - Composite SHA-256 hash (`normalizedText | lang | voice | model`) — visual highlight edits keep plain text intact and reuse existing audio at zero cost
   - Atomic budget reservation via `reserveBudgetAtomically`
3. If the daily or monthly budget limit is reached, cards are still saved with `audio_status = 'pending_budget'` so Stage 1 card creation is never blocked. Users can retry audio later with one click on **Audio pending budget**.
4. `GeminiTTSProvider` validates RIFF headers or wraps raw 24kHz PCM16 mono bytes in a standard 44-byte RIFF/WAVE header before uploading to the private `flashcard-audio` Supabase Storage bucket.
5. Batch synthesis (`syncBatchFlashcardAudio`) caps parallel generation at 2 workers.
