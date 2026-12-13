# Gemini Integration

Stage 2 standardizes on Google's official [`@google/genai`](https://www.npmjs.com/package/@google/genai) SDK (`src/lib/ai/providers/gemini/client.ts`).

## Capabilities Used

- **Streaming Chat & Function Calling**: `client.models.generateContentStream` with `systemInstruction`, `tools: [{ functionDeclarations }]`, `maxOutputTokens`, and `abortSignal`. Raw model `Content` objects (including `thoughtSignature` parts) are preserved across tool hops.
- **Structured JSON Output**: `generateContent` with `responseMimeType: "application/json"` and `responseJsonSchema` validated server-side with Zod (`src/lib/ai/schemas/flashcards.ts`).
- **Native Text-to-Speech (TTS)**: `generateContent` with `responseModalities: ["AUDIO"]` and `speechConfig.voiceConfig.prebuiltVoiceConfig`. Output bytes are wrapped in a valid 44-byte RIFF/WAVE PCM16 mono 24kHz header if raw PCM is returned.

## Server-Only Configuration

Only `GEMINI_API_KEY` (without `NEXT_PUBLIC_`) is required. If absent:
- AI routes cleanly return `503 AI_UNCONFIGURED`.
- AI Settings & AI Usage show `API Status: Not Configured`.
- Every Stage 1 workflow continues functioning normally.
