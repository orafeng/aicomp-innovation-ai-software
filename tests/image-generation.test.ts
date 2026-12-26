import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServer, type Server } from "node:http";
import { generateImage } from "../src/core/imageGeneration";
import type { Channel } from "../src/core/models";

const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PNG_BASE64 = PNG.toString("base64");
let server: Server;
let baseUrl = "";
let workspace = "";
let responsePayload: unknown = { data: [{ b64_json: PNG_BASE64 }] };
let request: { method?: string; url?: string; headers?: Record<string, string | string[] | undefined>; body?: string } = {};

beforeAll(async () => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), "unix-image-test-"));
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      request = {
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(responsePayload));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("test server did not bind");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  fs.rmSync(workspace, { recursive: true, force: true });
});

beforeEach(() => {
  responsePayload = { data: [{ b64_json: PNG_BASE64 }] };
  request = {};
});

function channel(protocol: "openai_images" | "gemini_native" = "openai_images"): Channel {
  return {
    id: "ch-1",
    presetId: "custom",
    name: "Test channel",
    baseUrl: `${baseUrl}${protocol === "gemini_native" ? "/v1beta" : "/v1"}`,
    apiFormat: "openai_chat",
    auth: "bearer",
    credentialKey: "channel:ch-1",
    model: "text-model",
    image: { enabled: true, model: protocol === "gemini_native" ? "gemini-2.5-flash-image" : "dall-e-2", protocol },
  };
}

describe("image generation requests", () => {
  it("calls OpenAI Images and writes the returned image into the workspace", async () => {
    const result = await generateImage({ channel: channel(), prompt: "A campus library", workspace, apiKey: "image-secret" });
    expect(request.method).toBe("POST");
    expect(new URL(request.url!, baseUrl).pathname).toBe("/v1/images/generations");
    expect(request.headers?.authorization).toBe("Bearer image-secret");
    expect(JSON.parse(request.body!)).toMatchObject({ model: "dall-e-2", prompt: "A campus library", response_format: "b64_json" });
    expect(fs.readFileSync(path.join(workspace, result.path))).toEqual(PNG);
    expect(result.dataUrl).toBe(`data:image/png;base64,${PNG_BASE64}`);
  });

  it("normalizes an origin-only relay URL and requests Base64 without an n field", async () => {
    const relayChannel = channel();
    relayChannel.baseUrl = baseUrl;
    relayChannel.image = { enabled: true, model: "gpt-image-2.5", protocol: "openai_images" };
    await generateImage({ channel: relayChannel, prompt: "A campus library", workspace, apiKey: "image-secret" });

    expect(new URL(request.url!, baseUrl).pathname).toBe("/v1/images/generations");
    const body = JSON.parse(request.body!);
    expect(body).toMatchObject({ model: "gpt-image-2.5", response_format: "b64_json" });
    expect(body.n).toBeUndefined();
  });

  it("omits the legacy response_format for the official GPT Image endpoint", async () => {
    const officialChannel = channel();
    officialChannel.baseUrl = "https://api.openai.com/v1";
    officialChannel.image = { enabled: true, model: "gpt-image-2", protocol: "openai_images" };
    await generateImage({ channel: officialChannel, prompt: "A campus library", workspace, apiKey: "image-secret" }, async (_input, init) => {
      expect(JSON.parse(String(init?.body)).response_format).toBeUndefined();
      return Response.json({ data: [{ b64_json: PNG_BASE64 }] });
    });
  });

  it("omits response_format from official GPT Image edit requests", async () => {
    const officialChannel = channel();
    officialChannel.baseUrl = "https://api.openai.com/v1";
    officialChannel.image = { enabled: true, model: "gpt-image-2", protocol: "openai_images" };
    await generateImage({
      channel: officialChannel,
      prompt: "Edit the reference",
      workspace,
      apiKey: "image-secret",
      reference: { name: "ref.png", mediaType: "image/png", data: PNG_BASE64 },
    }, async (_input, init) => {
      expect((init?.body as FormData).has("response_format")).toBe(false);
      return Response.json({ data: [{ b64_json: PNG_BASE64 }] });
    });
  });

  it("accepts a data URL returned in the OpenAI-compatible url field", async () => {
    responsePayload = { data: [{ url: `data:image/png;base64,${PNG_BASE64}` }] };
    const result = await generateImage({ channel: channel(), prompt: "A campus library", workspace, apiKey: "image-secret" });
    expect(fs.readFileSync(path.join(workspace, result.path))).toEqual(PNG);
  });

  it("downloads a provider CDN URL without exposing the API key to the downloader", async () => {
    responsePayload = { data: [{ url: "https://cdn.example.test/generated.png?signature=temporary" }] };
    const downloaded: string[] = [];
    const result = await generateImage(
      { channel: channel(), prompt: "A campus library", workspace, apiKey: "image-secret" },
      fetch,
      { downloadImage: async (url, signal) => {
        signal.throwIfAborted();
        downloaded.push(url);
        return PNG;
      } },
    );
    expect(downloaded).toEqual(["https://cdn.example.test/generated.png?signature=temporary"]);
    expect(fs.readFileSync(path.join(workspace, result.path))).toEqual(PNG);
  });

  it("rejects an insecure provider-returned image URL", async () => {
    responsePayload = { data: [{ url: "http://cdn.example.test/generated.png" }] };
    await expect(generateImage({ channel: channel(), prompt: "A campus library", workspace, apiKey: "image-secret" }))
      .rejects.toThrow("HTTPS");
  });

  it("blocks a provider-returned image URL that targets loopback", async () => {
    responsePayload = { data: [{ url: "https://127.0.0.1/private.png" }] };
    await expect(generateImage({ channel: channel(), prompt: "A campus library", workspace, apiKey: "image-secret" }))
      .rejects.toThrow("非公网 IP");
  });

  it("uses multipart image edits when a reference image is supplied", async () => {
    const result = await generateImage({
      channel: channel(),
      prompt: "Change the sky to sunset",
      workspace,
      apiKey: "image-secret",
      reference: { name: "ref.png", mediaType: "image/png", data: PNG_BASE64 },
    });
    expect(new URL(request.url!, baseUrl).pathname).toBe("/v1/images/edits");
    expect(request.headers?.authorization).toBe("Bearer image-secret");
    expect(request.headers?.["content-type"]).toContain("multipart/form-data; boundary=");
    expect(request.body).toContain("Change the sky to sunset");
    expect(request.body).toContain("name=\"image\"; filename=\"reference-image\"");
    expect(fs.existsSync(path.join(workspace, result.path))).toBe(true);
  });

  it("uses the Gemini native image response and API key query parameter", async () => {
    responsePayload = { candidates: [{ content: { parts: [{ inline_data: { mime_type: "image/png", data: PNG_BASE64 } }] } }] };
    const geminiChannel = channel("gemini_native");
    geminiChannel.baseUrl = baseUrl;
    const result = await generateImage({ channel: geminiChannel, prompt: "A campus library", workspace, apiKey: "gemini-secret" });
    const url = new URL(request.url!, baseUrl);
    expect(url.pathname).toBe("/v1beta/models/gemini-2.5-flash-image:generateContent");
    expect(url.searchParams.get("key")).toBe("gemini-secret");
    expect(request.headers?.authorization).toBeUndefined();
    expect(JSON.parse(request.body!)).toMatchObject({ generationConfig: { responseModalities: ["TEXT", "IMAGE"] } });
    expect(fs.existsSync(path.join(workspace, result.path))).toBe(true);
  });

  it("rejects non-image bytes and missing credentials", async () => {
    await expect(generateImage({ channel: channel(), prompt: "x", workspace })).rejects.toThrow("API Key 未配置");
    await expect(generateImage({
      channel: channel(), prompt: "x", workspace, apiKey: "key",
      reference: { name: "bad.png", mediaType: "image/png", data: Buffer.from("not an image").toString("base64") },
    })).rejects.toThrow("格式不匹配");
  });
});
