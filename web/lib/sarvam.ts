// Every call to Sarvam goes through here. Only server code may import this file.
import type { Language } from "./story";

const BASE = "https://api.sarvam.ai";

/** Carries the status only. Sarvam's own message may name the secret model, so it's left out. */
export class SarvamError extends Error {
  constructor(public status: number) {
    super(status ? `Sarvam returned ${status}` : "Sarvam didn't answer");
  }
}

type Options = { key: string; performedModel: string; fastModel: string; fetch?: typeof fetch };
export type Sarvam = ReturnType<typeof makeSarvam>;

export function makeSarvam({ key, performedModel, fastModel, fetch: send = fetch }: Options) {
  async function post<T>(path: string, body: FormData | object, signal: AbortSignal): Promise<T> {
    const form = body instanceof FormData;
    let reply: Response;
    try {
      reply = await send(BASE + path, {
        method: "POST",
        headers: { "api-subscription-key": key, ...(form ? {} : { "content-type": "application/json" }) },
        body: form ? body : JSON.stringify(body),
        signal,
      });
    } catch {
      throw new SarvamError(0);
    }
    if (!reply.ok) throw new SarvamError(reply.status);
    return (await reply.json()) as T;
  }

  /** The same, for several questions about one thing in a single call. */
  async function yesEach(state: Record<string, string>, questions: Record<string, string>): Promise<Record<string, number>> {
    const reply = await post<{ answers: Record<string, { noul: number }> }>("/v2/systemone", {
      model: "sarvam-prism",
      state,
      questions: Object.fromEntries(Object.entries(questions).map(([k, instructions]) => [k, { type: "noul", instructions }])),
    }, AbortSignal.timeout(10_000));
    return Object.fromEntries(Object.entries(reply.answers).map(([k, a]) => [k, a.noul]));
  }

  return {
    async transcribe(audio: Blob, mode: "transcribe" | "translate", language: "unknown" | "hi-IN" | "en-IN" = "unknown"): Promise<string> {
      const form = new FormData();
      form.set("model", "saaras:v4");
      form.set("mode", mode);
      form.set("language_code", language);
      form.set("file", audio, "speech.wav");
      const { transcript } = await post<{ transcript: string | null }>("/speech-to-text", form, AbortSignal.timeout(10_000));
      return transcript ?? "";
    },

    /** Now and then a reply rambles until it's cut off, so a broken one is asked for once more. */
    async askJson<T>(system: string, user: string, schema: object, maxTokens = 2000): Promise<T> {
      const ask = () => post<{ choices: { message: { content: string | null } }[] }>("/v1/chat/completions", {
        model: "sarvam-105b",
        temperature: 0.3,
        reasoning_effort: "low",
        max_tokens: maxTokens,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        response_format: { type: "json_schema", json_schema: { name: "reply", schema, strict: true } },
      }, AbortSignal.timeout(20_000));
      const read = async () => JSON.parse((await ask()).choices[0].message.content ?? "") as T;
      return read().catch(e => {
        if (e instanceof SarvamError) throw e;
        return read();
      });
    },

    /** How likely the answer to one question is yes, from 0 to 1. */
    async yes(state: Record<string, string>, question: string): Promise<number> {
      return (await yesEach(state, { q: question })).q;
    },

    yesEach,

    /** Returns an MP3 in base64. The fast voice would read acting tags aloud, so it gets the plain words. */
    async speak(line: { text: string; plain: string; language?: Language }, speaker: string, voice: "performed" | "fast", signal?: AbortSignal): Promise<string> {
      const performed = voice === "performed";
      const { audios } = await post<{ audios: string[] }>("/text-to-speech", {
        text: performed ? line.text : line.plain,
        language_code: `${line.language ?? "hi"}-IN`,
        speaker,
        model: performed ? performedModel : fastModel,
        output_audio_codec: "mp3",
      }, signal ?? AbortSignal.timeout(40_000));
      return audios[0];
    },
  };
}
