import { useEffect, useState } from "react";
import type { GeneratedArtifact } from "../../core/sessionTypes";

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function isImage(artifact: GeneratedArtifact): boolean {
  return artifact.mediaType.startsWith("image/");
}

async function readArtifact(
  artifact: GeneratedArtifact,
  workspace: string | undefined,
  purpose: "preview" | "download",
) {
  if (artifact.source === "workspace") {
    const root = artifact.workspace ?? workspace;
    if (!root) throw new Error("原工作区不可用，请重新选择该会话的工作区后再查看");
    return window.unix.readWorkspaceFile(root, artifact.path, purpose);
  }
  return window.unix.readGeneratedArtifact(artifact.path);
}

/**
 * Inline preview for a generated image.
 *
 * The chat is where the user asked for the picture, so the picture belongs
 * there. The previous build only offered a download row, which made a successful
 * image generation look like a failed one until the user opened a file manager.
 *
 * The preview is loaded lazily and failures are silent: the download row below
 * is still the authoritative action, and a missing workspace should not turn the
 * whole transcript red.
 */
export function ArtifactImage({
  artifact,
  workspace,
  className = "",
}: {
  artifact: GeneratedArtifact;
  workspace?: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    let alive = true;
    setSrc(null);
    void (async () => {
      try {
        const file = await readArtifact(artifact, workspace, "preview");
        if (alive) setSrc(file.dataUrl);
      } catch {
        // Preview unavailable (missing workspace, oversized file): keep the card.
      }
    })();
    return () => {
      alive = false;
    };
  }, [artifact.path, artifact.source, artifact.workspace, workspace]);

  if (!src) return null;

  return (
    <>
      <button
        type="button"
        className={`artifact-image${className ? ` ${className}` : ""}`}
        onClick={() => setZoomed(true)}
        aria-label={`查看图片 ${artifact.name}`}
      >
        <img src={src} alt={artifact.name} loading="lazy" />
      </button>
      {zoomed && (
        <div
          className="artifact-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={artifact.name}
          onClick={() => setZoomed(false)}
        >
          <img src={src} alt={artifact.name} onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </>
  );
}

export default function GeneratedArtifactCard({
  artifact,
  workspace,
}: {
  artifact: GeneratedArtifact;
  workspace?: string;
}) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const type = artifact.name.split(".").at(-1)?.toUpperCase() ?? "FILE";

  async function download() {
    if (downloading) return;
    setDownloading(true);
    setError("");
    try {
      const file = await readArtifact(artifact, workspace, "download");
      const link = document.createElement("a");
      link.href = file.dataUrl;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "下载失败，请重试");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="generated-artifact-wrap">
      {isImage(artifact) && <ArtifactImage artifact={artifact} workspace={workspace} />}
      <button
        type="button"
        className="generated-artifact"
        onClick={() => void download()}
        disabled={downloading}
        title={`下载 ${artifact.name}`}
        aria-label={`下载 ${artifact.name}`}
      >
        <span className="generated-artifact-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6M8 13h8M8 17h5" />
          </svg>
        </span>
        <span className="generated-artifact-info">
          <span className="generated-artifact-name">{artifact.name}</span>
          <span className="generated-artifact-meta">{type} · {formatBytes(artifact.size)}</span>
        </span>
        <span className="generated-artifact-download" aria-hidden="true">
          {downloading ? "…" : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="m7 10 5 5 5-5M12 15V3" />
            </svg>
          )}
        </span>
      </button>
      {error && <p className="generated-artifact-error" role="alert">{error}</p>}
    </div>
  );
}
