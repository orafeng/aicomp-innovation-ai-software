import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { createWebBridge } from "./bridge";
import "./themes.css";
import "./styles.css";
import "./layout.css";
import "./ui-polish.css";
import "./figure-library.css";

/**
 * Entry point.
 *
 * In Electron the preload script has already installed `window.unix` over IPC.
 * In a plain browser nothing has, so the HTTP bridge is installed here before
 * React mounts — components then use one API in both builds.
 */
if (typeof window !== "undefined" && !window.unix) {
  window.unix = createWebBridge();
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
