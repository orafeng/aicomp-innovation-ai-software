import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Channel } from "./models";
import { resolveWithinRoots } from "./paths";
import { downloadGeneratedImage as downloadImageFile } from "./imageDownload";

const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 18 * 1024 * 1024;
const IMAGE_REQUEST_TIMEOUT_MS = 10 * 60 * 1000;
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const OFFICIAL_GPT_IMAGE_MODELS = new Set([
  "gpt-image-1",
  "gpt-image-1-mini",
  "gpt-image-1.5",
  "gpt-image-2",
  "gpt-image-2-2026-04-21",
  "gpt-image-2.5-sunburst",
  "gpt-image-2.5-sunburst-2026-09-08",
  "gpt-image-2.5-flare",
  "gpt-image-2.5-flare-2026-09-08",
  "chatgpt-image-latest",
]);

export type ImageReference = { name: string; mediaType: string; data: string };
export type ImageGenerationResult = { path: string; mediaType: string; dataUrl: string };
export type ImageGenerationDependencies = {
  downloadImage?: (sourceUrl: string, signal: AbortSignal) => Promise<Buffer>;
};

export async function generateImage(
  input: {
    channel: Channel;
    prompt: string;
    /** Workspace root for workspace-scoped agents. */
    workspace: string;
    /** App-owned output directory, used when the agent has no workspace. */
    outputDir?: string;
    apiKey?: string;
    reference?: ImageReference;
  },
  fetchImpl: typeof fetch = fetch,
  dependencies: ImageGenerationDependencies = {},
): Promise<ImageGenerationResult> {
  const imageConfig = input.channel.image;
  const prompt = input.prompt.trim();
  if (!imageConfig?.enabled || !imageConfig.model) throw new Error("此模型渠道尚未启用图片生成");
  if (!prompt || prompt.length > 4000) throw new Error("图片描述不能为空，且不能超过 4000 个字符");
  if (!input.apiKey) throw new Error("图片 API Key 未配置");

  const reference = input.reference ? decodeReference(input.reference) : null;
  const baseUrl = imageConfig.baseUrl?.trim() || input.channel.baseUrl;
  const signal = AbortSignal.timeout(IMAGE_REQUEST_TIMEOUT_MS);
  const media = imageConfig.protocol === "gemini_native"
    ? await requestGemini({ baseUrl, model: imageConfig.model, prompt, apiKey: input.apiKey, reference }, fetchImpl, signal)
    : await requestOpenAiImages({ baseUrl, model: imageConfig.model, prompt, apiKey: input.apiKey, reference }, fetchImpl, signal, dependencies.downloadImage);

  const extension = media.mediaType === "image/jpeg" ? "jpg" : media.mediaType.slice("image/".length);
  const fileName = `image-${Date.now()}-${randomUUID()}.${extension}`;

  if (input.outputDir) {
    // Workspace-free agents still need a real file the renderer can download.
    const output = path.resolve(input.outputDir);
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(path.join(output, fileName), media.bytes, { flag: "wx" });
    return {
      path: fileName,
      mediaType: media.mediaType,
      dataUrl: `data:${media.mediaType};base64,${media.bytes.toString("base64")}`,
    };
  }

  const workspace = path.resolve(input.workspace);
  let workspaceStat: fs.Stats;
  try {
    workspaceStat = fs.statSync(workspace);
  } catch {
    throw new Error("工作区目录不存在或不可访问");
  }
  if (!workspaceStat.isDirectory()) throw new Error("工作区路径不是目录");

  const relative = path.join("generated-images", fileName);
  const initial = resolveWithinRoots(relative, [workspace]);
  if (!initial.ok) throw new Error("生成图片路径超出了工作区范围");
  fs.mkdirSync(path.dirname(initial.path), { recursive: true });
  const checked = resolveWithinRoots(relative, [workspace]);
  if (!checked.ok) throw new Error("生成图片路径超出了工作区范围");
  fs.writeFileSync(checked.path, media.bytes, { flag: "wx" });

  return {
    path: relative.split(path.sep).join("/"),
    mediaType: media.mediaType,
    dataUrl: `data:${media.mediaType};base64,${media.bytes.toString("base64")}`,
  };
}

function decodeReference(reference: ImageReference): { mediaType: string; bytes: Buffer } {
  const mediaType = reference.mediaType.toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(mediaType)) throw new Error("参考图仅支持 PNG、JPEG 或 WebP 格式");
  const raw = reference.data.replace(/^data:[^;,]+;base64,/i, "");
  if (!raw || raw.length > Math.ceil(MAX_INPUT_BYTES * 4 / 3) + 8 || !/^[A-Za-z0-9+/]*={0,2}$/.test(raw)) {
    throw new Error("参考图数据无效或超过 12 MB");
  }
  const bytes = Buffer.from(raw, "base64");
  if (!bytes.length || bytes.length > MAX_INPUT_BYTES) throw new Error("参考图数据无效或超过 12 MB");
  assertImageSignature(bytes, mediaType);
  return { mediaType, bytes };
}

function apiEndpoint(baseUrl: string, operation: "generations" | "edits"): URL {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    throw new Error("图片 API 地址无效");
  }
  if ((base.protocol !== "https:" && base.protocol !== "http:") || base.username || base.password) {
    throw new Error("图片 API 地址必须是有效的 HTTP(S) 地址");
  }
  const pathname = base.pathname.replace(/\/+$/, "");
  if (/\/images\/(?:generations|edits)$/i.test(pathname)) {
    base.pathname = pathname.replace(/(?:generations|edits)$/i, operation);
  } else if (/\/images$/i.test(pathname)) {
    base.pathname = `${pathname}/${operation}`;
  } else if (/\/(?:v1|v1beta\/openai)$/i.test(pathname)) {
    base.pathname = `${pathname}/images/${operation}`;
  } else {
    // Providers commonly expose the model-list endpoint at /v1/models while
    // allowing users to configure the shorter origin (for example o10.top).
    base.pathname = `${pathname}/v1/images/${operation}`;
  }
  return base;
}

function endpoint(baseUrl: string, suffix: string): URL {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    throw new Error("图片 API 地址无效");
  }
  if ((base.protocol !== "https:" && base.protocol !== "http:") || base.username || base.password) {
    throw new Error("图片 API 地址必须是有效的 HTTP(S) 地址");
  }
  const pathname = base.pathname.replace(/\/+$/, "");
  base.pathname = pathname.endsWith(suffix) ? pathname : `${pathname}${suffix}`;
  return base;
}

async function postJson(url: URL, body: unknown, fetchImpl: typeof fetch, apiKey?: string, signal?: AbortSignal): Promise<any> {
  const response = await requestWithTimeout(fetchImpl, url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify(body),
  }, signal);
  return readResponse(response, apiKey);
}

async function requestOpenAiImages(input: {
  baseUrl: string;
  model: string;
  prompt: string;
  apiKey: string;
  reference: { mediaType: string; bytes: Buffer } | null;
}, fetchImpl: typeof fetch, signal: AbortSignal, downloadImage?: ImageGenerationDependencies["downloadImage"]) {
  const url = apiEndpoint(input.baseUrl, input.reference ? "edits" : "generations");
  const reference = input.reference;
  if (reference) {
    if (/^dall-e-3$/i.test(input.model)) {
      throw new Error("DALL-E 3 不支持参考图编辑，请改用 DALL-E 2 或 GPT Image 模型");
    }
    const body = new FormData();
    body.set("model", input.model);
    body.set("prompt", input.prompt);
    if (!isOfficialGptImageEndpoint(url, input.model)) body.set("response_format", "b64_json");
    body.set("image", new Blob([new Uint8Array(reference.bytes)], { type: reference.mediaType }), "reference-image");
    const result = await requestWithTimeout(fetchImpl, url, {
      method: "POST",
      headers: { authorization: `Bearer ${input.apiKey}` },
      body,
    }, signal).then((response) => readResponse(response, input.apiKey));
    return resolveGeneratedImage(result, signal, downloadImage);
  }

  // OpenAI-compatible relays generally need the explicit b64_json contract.
  // Official GPT Image endpoints reject this legacy field and return Base64 by
  // default, so mirror cc-haha's host-aware exception.
  const payload: Record<string, unknown> = {
    model: input.model,
    prompt: input.prompt,
    response_format: "b64_json",
  };
  if (isOfficialGptImageEndpoint(url, input.model)) delete payload.response_format;
  const result = await postJson(url, payload, fetchImpl, input.apiKey, signal);
  return resolveGeneratedImage(result, signal, downloadImage);
}

async function requestGemini(input: {
  baseUrl: string;
  model: string;
  prompt: string;
  apiKey: string;
  reference: { mediaType: string; bytes: Buffer } | null;
}, fetchImpl: typeof fetch, signal: AbortSignal) {
  const url = geminiEndpoint(input.baseUrl, input.model);
  url.searchParams.set("key", input.apiKey);
  const parts: Record<string, unknown>[] = [{ text: input.prompt }];
  if (input.reference) {
    parts.push({ inlineData: { mimeType: input.reference.mediaType, data: input.reference.bytes.toString("base64") } });
  }
  const result = await postJson(url, {
    contents: [{ parts }],
    generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
  }, fetchImpl, undefined, signal);
  const part = result?.candidates?.flatMap((candidate: any) => candidate?.content?.parts ?? [])
    .find((item: any) => typeof (item?.inlineData?.data ?? item?.inline_data?.data) === "string");
  const inlineData = part?.inlineData ?? part?.inline_data;
  return decodeGeneratedImage(inlineData?.data, inlineData?.mimeType ?? inlineData?.mime_type);
}

function geminiEndpoint(baseUrl: string, model: string): URL {
  const url = endpoint(baseUrl, "");
  const pathname = url.pathname.replace(/\/+$/, "");
  const modelName = encodeURIComponent(model.trim().replace(/^models\//, ""));
  const modelAction = `/models/${modelName}:generateContent`;
  if (/\/models\/.+:(?:generateContent|streamGenerateContent)$/i.test(pathname)) {
    url.pathname = pathname.replace(/\/models\/.+:(?:generateContent|streamGenerateContent)$/i, modelAction);
  } else if (/\/models$/i.test(pathname)) {
    url.pathname = `${pathname}/${modelName}:generateContent`;
  } else if (/\/v1(?:beta)?\/openai$/i.test(pathname)) {
    url.pathname = `${pathname.replace(/\/v1(?:beta)?\/openai$/i, "/v1beta")}${modelAction}`;
  } else if (/\/v1(?:beta)?$/i.test(pathname)) {
    url.pathname = `${pathname.replace(/\/v1$/i, "/v1beta")}${modelAction}`;
  } else {
    url.pathname = `${pathname}/v1beta${modelAction}`;
  }
  if (url.searchParams.get("alt") === "sse") url.searchParams.delete("alt");
  return url;
}

async function requestWithTimeout(fetchImpl: typeof fetch, url: URL, init: RequestInit, signal?: AbortSignal): Promise<Response> {
  try {
    const response = await fetchImpl(url, { ...init, signal: signal ?? AbortSignal.timeout(IMAGE_REQUEST_TIMEOUT_MS) });
    const length = Number(response.headers.get("content-length"));
    if (Number.isFinite(length) && length > MAX_OUTPUT_BYTES * 2) throw new Error("图片 API 返回内容超过 18 MB 限制");
    return response;
  } catch (error) {
    if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
      throw new Error("图片生成超时，请稍后重试");
    }
    throw error;
  }
}

async function readResponse(response: Response, apiKey?: string): Promise<any> {
  const text = await readTextLimited(response, MAX_OUTPUT_BYTES * 2);
  let payload: any;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new Error("图片 API 返回了无法识别的数据");
  }
  if (!response.ok) {
    const message = payload?.error?.message ?? payload?.message ?? `HTTP ${response.status}`;
    const safeMessage = String(message).replaceAll(apiKey ?? "\u0000", "[redacted]");
    throw new Error(`图片生成失败：${safeMessage.slice(0, 500)}`);
  }
  return payload;
}

function decodeGeneratedImage(data: unknown, declaredType?: unknown): { bytes: Buffer; mediaType: string } {
  if (typeof data !== "string" || !data) {
    throw new Error("图片 API 没有返回可用的 Base64 图片，请确认该模型支持 b64_json / inlineData 输出");
  }
  const dataUrl = /^data:/i.test(data) ? parseImageDataUrl(data) : null;
  const encoded = dataUrl?.payload ?? data;
  if (
    !encoded ||
    encoded.length > Math.ceil(MAX_OUTPUT_BYTES * 4 / 3) + 8 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) ||
    encoded.length % 4 === 1 ||
    (encoded.includes("=") && encoded.length % 4 !== 0)
  ) {
    throw new Error("图片 API 返回的 Base64 图片格式无效");
  }
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "")) {
    throw new Error("图片 API 返回的 Base64 图片格式无效");
  }
  if (!bytes.length || bytes.length > MAX_OUTPUT_BYTES) throw new Error("图片 API 返回内容无效或超过 18 MB");
  const declared = typeof declaredType === "string" ? declaredType.toLowerCase() : undefined;
  const detected = detectImageType(bytes);
  if (!detected) throw new Error("图片 API 返回的数据不是支持的图片格式");
  const mediaType = dataUrl?.mediaType ?? (declared && ALLOWED_IMAGE_TYPES.has(declared) ? declared : detected);
  if (detected !== mediaType) throw new Error("图片 API 返回的数据与图片格式不匹配");
  return { bytes, mediaType };
}

function parseImageDataUrl(value: string): { mediaType: string; payload: string } {
  const match = value.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]*={0,2})$/i);
  if (!match) throw new Error("图片 API 返回了不受支持的图片 Data URL");
  return { mediaType: match[1]!.toLowerCase(), payload: match[2]! };
}

function isOfficialGptImageEndpoint(url: URL, model: string): boolean {
  return url.hostname.toLowerCase() === "api.openai.com" && OFFICIAL_GPT_IMAGE_MODELS.has(model.trim().toLowerCase());
}

async function resolveGeneratedImage(
  payload: any,
  signal: AbortSignal,
  downloadImage?: ImageGenerationDependencies["downloadImage"],
): Promise<{ bytes: Buffer; mediaType: string }> {
  const item = Array.isArray(payload?.data)
    ? payload.data.find((candidate: any) => candidate && (typeof candidate.b64_json === "string" || typeof candidate.url === "string"))
    : undefined;
  if (!item) {
    throw new Error("图片 API 没有返回可用图片，请确认该模型支持图片生成");
  }
  if (typeof item.b64_json === "string" && item.b64_json.length > 0) {
    return decodeGeneratedImage(item.b64_json, item.mime_type);
  }
  if (typeof item.url !== "string" || !item.url.trim()) {
    throw new Error("图片 API 返回了空的图片地址");
  }
  if (/^data:/i.test(item.url)) return decodeGeneratedImage(item.url, item.mime_type);
  const downloaded = await (downloadImage ?? downloadImageFile)(item.url, signal);
  const mediaType = detectImageType(downloaded);
  if (!mediaType) throw new Error("图片下载成功，但返回内容不是支持的图片格式");
  return { bytes: downloaded, mediaType };
}

function detectImageType(bytes: Buffer): string | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

async function readTextLimited(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let result = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return result + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error("图片 API 返回内容超过大小限制");
    }
    result += decoder.decode(value, { stream: true });
  }
}

function assertImageSignature(bytes: Buffer, mediaType: string): void {
  const isPng = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp = bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (
    (mediaType === "image/png" && !isPng) ||
    (mediaType === "image/jpeg" && !isJpeg) ||
    (mediaType === "image/webp" && !isWebp)
  ) throw new Error("图片 API 返回的数据与图片格式不匹配");
}
