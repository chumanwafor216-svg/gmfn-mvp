import React, { useEffect, useState } from "react";
import {
  GSN_ACTION_RESPONSE_EVENT,
  type ActionResponseEventDetail,
} from "../lib/actionResponseProtocol";

function responseTitle(tone: ActionResponseEventDetail["tone"]): string {
  if (tone === "success") return "Done";
  if (tone === "error") return "Not completed";
  return "Update";
}

export default function ActionResponseLayer(): React.ReactElement | null {
  const [response, setResponse] = useState<ActionResponseEventDetail | null>(null);

  useEffect(() => {
    const handleResponse = (event: Event) => {
      const detail = (event as CustomEvent<ActionResponseEventDetail>).detail;
      if (!detail?.text) return;

      setResponse(detail);
    };

    window.addEventListener(GSN_ACTION_RESPONSE_EVENT, handleResponse);
    return () => {
      window.removeEventListener(GSN_ACTION_RESPONSE_EVENT, handleResponse);
    };
  }, []);

  if (!response) return null;

  const isError = response.tone === "error";
  const isInfo = response.tone === "info";
  const accent = isError ? "#dc2626" : isInfo ? "#2563eb" : "#15803d";
  const background = isError ? "#fff7f7" : isInfo ? "#f5f9ff" : "#f4fff7";

  return (
    <div
      aria-live={isError ? "assertive" : "polite"}
      aria-atomic="true"
      role={isError ? "alert" : "status"}
      style={{
        position: "fixed",
        top: "calc(env(safe-area-inset-top, 0px) + 88px)",
        left: "max(12px, env(safe-area-inset-left, 0px) + 12px)",
        right: "max(12px, env(safe-area-inset-right, 0px) + 12px)",
        zIndex: 10000,
        display: "flex",
        alignItems: "flex-start",
        gap: 12,
        padding: "14px 16px",
        border: `2px solid ${accent}`,
        borderRadius: 18,
        background,
        color: "#0f172a",
        boxShadow: "0 12px 32px rgba(15, 23, 42, 0.24)",
        fontFamily: "inherit",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          flex: "0 0 auto",
          display: "grid",
          placeItems: "center",
          width: 30,
          height: 30,
          borderRadius: "50%",
          background: accent,
          color: "#fff",
          fontWeight: 800,
          fontSize: 12,
        }}
      >
        {isError ? "!" : isInfo ? "i" : "OK"}
      </span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ color: accent, fontWeight: 800, fontSize: 14 }}>
          {response.title || responseTitle(response.tone)}
        </div>
        <div style={{ marginTop: 3, fontSize: 15, lineHeight: 1.35, fontWeight: 600 }}>
          {response.text}
        </div>
      </div>
      <button
        type="button"
        aria-label="Dismiss result"
        onClick={() => setResponse(null)}
        style={{
          flex: "0 0 auto",
          border: 0,
          background: "transparent",
          color: "#475569",
          fontSize: 14,
          lineHeight: 1,
          cursor: "pointer",
          padding: "5px 0 5px 6px",
          fontWeight: 800,
        }}
      >
        X
      </button>
    </div>
  );
}
