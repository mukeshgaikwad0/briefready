/**
 * Backwards-compatible re-export for the official Gemini extraction engine
 * now implemented under src/lib/ai/gemini.ts.
 */
export {
  GeminiIntegrationError,
  extractRequirementsWithGemini,
  parseAndValidateGeminiPayload,
  type GeminiClientOptions,
  type GeminiExtractionResult,
} from "./ai/gemini";
