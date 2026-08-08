interface AiEditApi {
  aiEditImage?: (args: { imageBase64: string; mimeType?: string; prompt: string; maskBase64?: string }) => Promise<{ dataUrl?: string } | null>;
}

function api(): AiEditApi | null {
  return (globalThis as { creator?: { library?: AiEditApi } }).creator?.library ?? null;
}

/** Gọi backend Vertex (Gemini 2.5 Flash Image) sửa ảnh theo prompt + mask. */
export async function aiEditImage(
  args: { imageBase64: string; mimeType?: string; prompt: string; maskBase64?: string },
  errors: { unavailable: string; missingResult: string },
): Promise<string> {
  const a = api();
  if (!a?.aiEditImage) throw new Error(errors.unavailable);
  const r = await a.aiEditImage(args);
  if (!r?.dataUrl) throw new Error(errors.missingResult);
  return r.dataUrl;
}
