type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toCompletionChunk(value: unknown): JsonRecord | null {
  if (!isRecord(value) || !Array.isArray(value.choices) || isRecord(value.error)) return null;
  const choice = value.choices.find((item) => isRecord(item) && item.index === 0) ?? value.choices[0];
  if (!isRecord(choice) || !isRecord(choice.message) || typeof choice.finish_reason !== "string") return null;

  const message = choice.message;
  if (message.role !== undefined && message.role !== "assistant") return null;
  if (message.content !== undefined && message.content !== null && typeof message.content !== "string") return null;

  const delta: JsonRecord = { role: "assistant" };
  if (message.content !== undefined) delta.content = message.content;
  for (const field of ["reasoning_content", "reasoning", "reasoning_text"] as const) {
    if (typeof message[field] === "string") delta[field] = message[field];
  }
  if (Array.isArray(message.reasoning_details)) delta.reasoning_details = message.reasoning_details;

  if (Array.isArray(message.tool_calls)) {
    const toolCalls = message.tool_calls.map((item, index) => {
      if (!isRecord(item) || !isRecord(item.function)
        || typeof item.function.name !== "string"
        || typeof item.function.arguments !== "string") return null;
      return {
        index: typeof item.index === "number" ? item.index : index,
        ...(typeof item.id === "string" ? { id: item.id } : {}),
        type: "function",
        function: { name: item.function.name, arguments: item.function.arguments },
      };
    });
    if (toolCalls.some((item) => item === null)) return null;
    delta.tool_calls = toolCalls;
  }

  if (typeof message.refusal === "string" && delta.content === undefined) {
    delta.content = message.refusal;
  }

  return {
    ...(typeof value.id === "string" ? { id: value.id } : {}),
    object: "chat.completion.chunk",
    created: typeof value.created === "number" ? value.created : Math.floor(Date.now() / 1000),
    ...(typeof value.model === "string" ? { model: value.model } : {}),
    choices: [{
      index: typeof choice.index === "number" ? choice.index : 0,
      delta,
      finish_reason: choice.finish_reason,
    }],
    ...(isRecord(value.usage) ? { usage: value.usage } : {}),
  };
}

function protocolErrorResponse(response: Response, contentType: string): Response {
  const mediaType = contentType.split(";")[0]?.trim() || "未标注 Content-Type";
  const message =
    `OpenAI Chat Completions 协议不匹配：HTTP ${response.status} 返回 ${mediaType}，` +
    "但请求要求流式输出。响应不是有效的 Chat Completion JSON。请确认 Base URL 指向 API 接口而非网页首页，" +
    "并检查 /v1 路径、模型和中转站的流式兼容性。";
  return new Response(JSON.stringify({ error: { message, type: "protocol_error", code: "invalid_stream_response" } }), {
    status: 502,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

/**
 * Some OpenAI-compatible gateways ignore `stream: true` and return one complete
 * ChatCompletion JSON object. Adapt only that documented shape; never treat an
 * HTML page or an API error payload as a successful assistant response.
 */
export function createOpenAiChatStreamFetch(
  fetchImpl: typeof fetch = globalThis.fetch,
  onBufferedCompletion?: () => void,
): typeof fetch {
  return async (input, init) => {
    const response = await fetchImpl(input, init);
    if (!response.ok) return response;

    const contentType = response.headers.get("content-type") ?? "";
    if (/\btext\/event-stream\b/i.test(contentType)) return response;

    let payload: unknown;
    try {
      payload = JSON.parse(await response.text());
    } catch {
      return protocolErrorResponse(response, contentType);
    }

    const chunk = toCompletionChunk(payload);
    if (!chunk) return protocolErrorResponse(response, contentType);

    onBufferedCompletion?.();
    const headers = new Headers(response.headers);
    headers.set("content-type", "text/event-stream; charset=utf-8");
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("transfer-encoding");
    const body = `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`;
    return new Response(body, { status: response.status, statusText: response.statusText, headers });
  };
}
