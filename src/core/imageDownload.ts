import { lookup } from "node:dns";
import type { ClientRequest, IncomingMessage } from "node:http";
import { isIP } from "node:net";
import { request, type RequestOptions } from "node:https";

const MAX_IMAGE_BYTES = 18 * 1024 * 1024;
const IMAGE_DOWNLOAD_TIMEOUT_MS = 60_000;

/** Download a provider-returned image URL without forwarding provider credentials. */
export async function downloadGeneratedImage(sourceUrl: string, signal: AbortSignal): Promise<Buffer> {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw new Error("图片 API 返回了无效的图片地址");
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("图片下载地址必须是无凭据的 HTTPS 地址");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(hostname)) assertPublicAddress(hostname);

  const guardedLookup: NonNullable<RequestOptions["lookup"]> = (host, options, callback) => {
    lookup(host, { all: true }, (error, addresses) => {
      if (error) {
        callback(error, "", 4);
        return;
      }
      try {
        if (addresses.length === 0) throw new Error("图片 CDN 域名没有解析到 IP 地址");
        for (const entry of addresses) assertPublicAddress(entry.address);
      } catch (lookupError) {
        callback(lookupError as NodeJS.ErrnoException, "", 4);
        return;
      }
      if (typeof options === "object" && options.all) callback(null, addresses);
      else callback(null, addresses[0]!.address, addresses[0]!.family);
    });
  };

  return new Promise<Buffer>((resolve, reject) => {
    let incoming: IncomingMessage | undefined;
    let outgoing: ClientRequest | undefined;
    let settled = false;
    const cleanup = () => signal.removeEventListener("abort", abort);
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      incoming?.destroy();
      outgoing?.destroy();
      reject(error);
    };
    const abort = () => fail(new Error("图片下载已取消或超时"));

    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });

    try {
      outgoing = request(url, {
        method: "GET",
        agent: false,
        lookup: guardedLookup,
        headers: { accept: "image/*" },
      }, (response) => {
        incoming = response;
        response.on("error", fail);
        const status = response.statusCode ?? 0;
        if (status < 200 || status >= 300) {
          fail(new Error(`图片下载失败：HTTP ${status}（不允许重定向）`));
          return;
        }
        const contentLength = Number(response.headers["content-length"]);
        if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
          fail(new Error("下载的图片超过 18 MB 限制"));
          return;
        }

        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.byteLength;
          if (size > MAX_IMAGE_BYTES) {
            fail(new Error("下载的图片超过 18 MB 限制"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("aborted", () => fail(new Error("图片下载未完整结束")));
        response.on("end", () => {
          if (settled) return;
          if (size === 0) {
            fail(new Error("图片下载结果为空"));
            return;
          }
          settled = true;
          cleanup();
          resolve(Buffer.concat(chunks, size));
        });
      });
      outgoing.setTimeout(IMAGE_DOWNLOAD_TIMEOUT_MS, () => fail(new Error("图片下载超时，请稍后重试")));
      outgoing.on("error", fail);
      outgoing.end();
    } catch (error) {
      fail(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

function assertPublicAddress(address: string): void {
  const family = isIP(address);
  if (family === 4) {
    const [a, b, c] = address.split(".").map(Number);
    const blocked = a === 0 || a === 10 || a === 127 || a! >= 224 ||
      (a === 100 && b! >= 64 && b! <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b! >= 16 && b! <= 31) ||
      (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113);
    if (blocked) throw new Error("图片下载已拦截非公网 IP 地址");
    return;
  }

  if (family === 6) {
    const normalized = new URL(`https://[${address}]/`).hostname.slice(1, -1);
    const first = Number.parseInt(normalized.split(":")[0]!, 16);
    const second = Number.parseInt(normalized.split(":")[1] ?? "0", 16);
    const globalUnicast = first >= 0x2000 && first <= 0x3fff;
    if (!globalUnicast || first === 0x2002 || (first === 0x2001 && (second === 0 || second === 0x0db8))) {
      throw new Error("图片下载已拦截非公网 IP 地址");
    }
    return;
  }

  throw new Error("图片 CDN 域名解析结果无效");
}

