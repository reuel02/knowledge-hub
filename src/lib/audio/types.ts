import type { TokenUsageBreakdown } from "@/types/ai";

export interface TTSSynthesisResult {
  audioBuffer: Uint8Array;
  contentType: string;
  extension: "mp3" | "wav" | "ogg";
  providerName: string;
  usage?: TokenUsageBreakdown;
}

export interface TTSProvider {
  readonly name: string;
  synthesize(text: string): Promise<TTSSynthesisResult>;
}
