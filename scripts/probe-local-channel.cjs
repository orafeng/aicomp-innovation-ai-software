const { app, safeStorage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

app.whenReady().then(async () => {
  try {
    const dataDir = path.join(app.getPath("appData"), "UniX");
    app.setPath("userData", dataDir);
    const settings = JSON.parse(fs.readFileSync(path.join(dataDir, "settings.json"), "utf8"));
    const active = settings.channels.find((channel) => channel.id === settings.activeChannelId);
    if (!active) throw new Error("active channel not found");
    const credentials = JSON.parse(fs.readFileSync(path.join(dataDir, "credentials.json"), "utf8"));
    const encoded = credentials.values?.[active.credentialKey];
    if (!encoded) throw new Error("active credential entry not found");
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Electron safeStorage unavailable");
    const apiKey = safeStorage.decryptString(Buffer.from(encoded, "base64"));
    const response = await fetch(`${active.baseUrl.replace(/\/+$/, "")}/models`, {
      headers: { authorization: `Bearer ${apiKey}` },
    });
    const body = await response.text();
    let modelCount = 0;
    let configuredModelListed = false;
    try {
      const parsed = JSON.parse(body);
      const ids = [
        ...(Array.isArray(parsed.data) ? parsed.data : []).map((model) => model?.id),
        ...(Array.isArray(parsed.models) ? parsed.models : []).map((model) => model?.id ?? model?.name),
      ].filter((id) => typeof id === "string");
      modelCount = ids.length;
      configuredModelListed = ids.includes(active.model);
    } catch {}
    console.log(JSON.stringify({
      baseUrl: active.baseUrl,
      apiFormat: active.apiFormat,
      model: active.model,
      status: response.status,
      contentType: response.headers.get("content-type"),
      modelCount,
      configuredModelListed,
      bodyPrefix: body.slice(0, 120).replace(/\s+/g, " "),
    }));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    app.quit();
  }
});
