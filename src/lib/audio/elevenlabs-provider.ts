import type { TTSProvider, TTSSynthesisResult } from "./types";

export class ElevenLabsTTSProvider implements TTSProvider {
  public readonly name = "elevenlabs";

  constructor(
    private readonly apiKey: string,
    private readonly voiceId: string = "JBFqnCBsd6RMkjVDRZzb",
    private readonly modelId: string = "eleven_multilingual_v2",
  ) {}

  async synthesize(text: string): Promise<TTSSynthesisResult> {
    const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(this.voiceId)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "xi-api-key": this.apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: this.modelId,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `ElevenLabs TTS request failed (${response.status}): ${errText.slice(0, 200) || response.statusText}`,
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
