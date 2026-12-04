import type { AiProvider, FetchLike, GenerateRequest } from "./types";
import { generateWithRetry } from "./json";
import { RateLimitError } from "./openai-compatible";

export function geminiProvider(options: {
  apiKey: string;
  model?: string;
  fetch?: FetchLike;
}): AiProvider {
  const model = options.model ?? "gemini-2.5-flash";
  const doFetch: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));
  return {
    id: `gemini:${model}`,
    kind: "gemini",
    async generate<T>(request: GenerateRequest<T>): Promise<T> {
      return generateWithRetry(async (note) => {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const response = await doFetch(url.toString(), {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": options.apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: `${request.system}\nReturn one JSON object only.` }] },
            contents: [{ role: "user", parts: [{ text: JSON.stringify(request.input) + (note ? `\n\n${note}` : "") }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
          }),
        });
        if (response.status === 429) throw new RateLimitError();
        if (!response.ok) throw new Error(`Gemini returned ${response.status}`);
        const data = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
      }, request.schema);
    },
  };
}
