import React from "react"

/**
 * Feature detection gate. Renders a friendly explanation when the user
 * is on a browser that lacks the File System Access API (e.g. Firefox,
 * Safari) and refuses to render the rest of the app.
 */
export function CompatGate({ children }: { children: React.ReactNode }) {
  const [supported] = React.useState(() => {
    if (typeof window === "undefined") return false
    if (!("showDirectoryPicker" in window)) return false
    if (!("indexedDB" in window)) return false
    if (!window.crypto?.subtle) return false
    return true
  })

  if (!supported) {
    return (
      <div
        style={{
          fontFamily: "system-ui, sans-serif",
          maxWidth: 640,
          margin: "10vh auto",
          padding: "32px",
          lineHeight: 1.6,
          color: "#1f2328",
        }}
      >
        <h1 style={{ fontSize: 24, marginBottom: 12 }}>
          Browser not supported
        </h1>
        <p>
          LLM Wiki Cloud needs the <strong>File System Access API</strong> so
          the wiki can be stored as a real folder on your machine that
          Obsidian and any other tool can read/write.
        </p>
        <p>
          Please open this site in <strong>Chrome, Edge, Brave, Arc</strong>{" "}
          or any other Chromium-based browser version 86+. Firefox and
          Safari currently do not support this API.
        </p>
        <p style={{ color: "#888", marginTop: 24 }}>
          Tip: if you're on a corporate browser policy that disables FSA,
          contact your IT to enable the <code>FileSystemAccessAPI</code>{" "}
          feature flag.
        </p>
      </div>
    )
  }

  return <>{children}</>
}
