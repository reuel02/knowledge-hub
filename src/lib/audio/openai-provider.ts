import type { TTSProvider, TTSSynthesisResult } from "./types";

export class OpenAITTSProvider implements TTSProvider {
  public readonly name = "openai";

  constructor(
    private readonly apiKey: string,
    private readonly model: string = "gpt-4o-mini-tts",
    private readonly voice: string = "alloy",
  ) {}

  async synthesize(text: string): Promise<TTSSynthesisResult> {
    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        voice: this.voice,
        input: text,
        response_format: "mp3",
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `OpenAI TTS request failed (${response.status}): ${errText.slice(0, 200) || response.statusText}`,
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    return {
      audioBuffer: new Uint8Array(arrayBuffer),
      contentType: "audio/mpeg",
      extension: "mp3",
      providerName: this.name,
    };
  }
}
