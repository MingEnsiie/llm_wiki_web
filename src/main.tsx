import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import "@/i18n";
import { CompatGate } from "@/browser-compat/compat-check";
import { announceToExtension } from "@/adapters/clip/extension-bridge";
import { registerAssetServiceWorker } from "@/adapters/fs/asset-bridge";

// Register with any installed Chrome Extension as soon as the app loads.
void announceToExtension();
// Register the asset service worker so <img>/<video> with file paths work.
void registerAssetServiceWorker();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <CompatGate>
      <App />
    </CompatGate>
  </React.StrictMode>
);
