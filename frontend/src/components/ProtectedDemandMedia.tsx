import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { fetchDemandMediaBlob, type MarketplaceRequestAttachmentItem } from "../lib/api";
import OriginLink from "./OriginLink";
import { SubtleButton } from "./StableButton";

type ViewerPoint = { x: number; y: number };

function distanceBetween(first: ViewerPoint, second: ViewerPoint): number {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function midpointBetween(first: ViewerPoint, second: ViewerPoint): ViewerPoint {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

function clampScale(value: number): number {
  return Math.min(4, Math.max(1, value));
}

const viewerControlStyle: CSSProperties = {
  minWidth: 38,
  height: 38,
  border: "1px solid rgba(255,255,255,.42)",
  borderRadius: 12,
  background: "rgba(7, 30, 54, .86)",
  color: "#fff",
  fontWeight: 850,
  cursor: "pointer",
};

function ImageViewer({
  source,
  alt,
  onClose,
}: {
  source: string;
  alt: string;
  onClose: (fromHistory?: boolean) => void;
}) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState<ViewerPoint>({ x: 0, y: 0 });
  const [loaded, setLoaded] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const pointersRef = useRef(new Map<number, ViewerPoint>());
  const gestureRef = useRef<{
    mode: "pan" | "pinch";
    startScale: number;
    startOffset: ViewerPoint;
    startDistance: number;
    startMidpoint: ViewerPoint;
  } | null>(null);
  const previousBodyOverflowRef = useRef("");
  const scrollYRef = useRef(0);

  useEffect(() => {
    scrollYRef.current = window.scrollY;
    previousBodyOverflowRef.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "+" || event.key === "=") setScale((current) => clampScale(current + 0.5));
      if (event.key === "-") setScale((current) => clampScale(current - 0.5));
      if (event.key === "0") {
        setScale(1);
        setOffset({ x: 0, y: 0 });
      }
    };
    const handlePopState = () => onClose(true);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("popstate", handlePopState);
      document.body.style.overflow = previousBodyOverflowRef.current;
      window.scrollTo({ top: scrollYRef.current, behavior: "auto" });
    };
  }, [onClose]);

  const reset = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const toggleZoom = () => {
    if (scale > 1) reset();
    else setScale(2);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLImageElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const nextPointers = new Map(pointersRef.current).set(event.pointerId, { x: event.clientX, y: event.clientY });
    pointersRef.current = nextPointers;
    if (nextPointers.size >= 2) {
      const [first, second] = Array.from(nextPointers.values());
      gestureRef.current = {
        mode: "pinch",
        startScale: scale,
        startOffset: offset,
        startDistance: distanceBetween(first, second),
        startMidpoint: midpointBetween(first, second),
      };
    } else if (scale > 1) {
      gestureRef.current = {
        mode: "pan",
        startScale: scale,
        startOffset: offset,
        startDistance: 0,
        startMidpoint: { x: event.clientX, y: event.clientY },
      };
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    const nextPointers = new Map(pointersRef.current).set(event.pointerId, { x: event.clientX, y: event.clientY });
    pointersRef.current = nextPointers;
    const gesture = gestureRef.current;
    if (!gesture) return;
    if (gesture.mode === "pinch" && nextPointers.size >= 2) {
      const [first, second] = Array.from(nextPointers.values());
      const currentDistance = distanceBetween(first, second);
      const currentMidpoint = midpointBetween(first, second);
      const ratio = gesture.startDistance > 0 ? currentDistance / gesture.startDistance : 1;
      setScale(clampScale(gesture.startScale * ratio));
      setOffset({
        x: gesture.startOffset.x + currentMidpoint.x - gesture.startMidpoint.x,
        y: gesture.startOffset.y + currentMidpoint.y - gesture.startMidpoint.y,
      });
    } else if (gesture.mode === "pan" && nextPointers.size === 1) {
      const point = Array.from(nextPointers.values())[0];
      setOffset({
        x: gesture.startOffset.x + point.x - gesture.startMidpoint.x,
        y: gesture.startOffset.y + point.y - gesture.startMidpoint.y,
      });
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLImageElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size === 0) gestureRef.current = null;
    else if (pointersRef.current.size === 1 && scale > 1) {
      const point = Array.from(pointersRef.current.values())[0];
      gestureRef.current = {
        mode: "pan",
        startScale: scale,
        startOffset: offset,
        startDistance: 0,
        startMidpoint: point,
      };
    }
  };

  const dialog = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
      data-gsn-image-viewer="true"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "72px 18px 28px",
        background: "rgba(4, 18, 34, 0.96)",
      }}
    >
      <div style={{ position: "absolute", top: "max(14px, env(safe-area-inset-top, 0px))", right: 14, display: "flex", gap: 8, alignItems: "center" }}>
        <SubtleButton type="button" debugId="demand-media.viewer.zoom-out" aria-label="Zoom out" onClick={() => setScale((current) => clampScale(current - 0.5))} style={viewerControlStyle}>−</SubtleButton>
        <SubtleButton type="button" debugId="demand-media.viewer.reset-zoom" aria-label="Reset image zoom" onClick={reset} style={{ ...viewerControlStyle, width: "auto", padding: "0 12px", fontSize: 12 }}>Reset</SubtleButton>
        <SubtleButton type="button" debugId="demand-media.viewer.zoom-in" aria-label="Zoom in" onClick={() => setScale((current) => clampScale(current + 0.5))} style={viewerControlStyle}>+</SubtleButton>
        <SubtleButton type="button" debugId="demand-media.viewer.close" aria-label="Close image viewer" buttonRef={closeButtonRef} onClick={() => onClose()} style={{ ...viewerControlStyle, marginLeft: 4, width: 42, fontSize: 24 }}>×</SubtleButton>
      </div>
      <div style={{ maxWidth: "100%", maxHeight: "100%", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <img
          src={source}
          alt={alt}
          draggable={false}
          onLoad={() => setLoaded(true)}
          onDoubleClick={(event) => {
            event.preventDefault();
            toggleZoom();
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            display: "block",
            maxWidth: "calc(100vw - 36px)",
            maxHeight: "calc(100vh - 110px)",
            objectFit: "contain",
            touchAction: "none",
            cursor: scale > 1 ? "grab" : "zoom-in",
            userSelect: "none",
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transformOrigin: "center center",
            transition: pointersRef.current.size ? "none" : "transform 120ms ease-out",
            opacity: loaded ? 1 : 0.01,
          }}
        />
      </div>
      <p style={{ position: "absolute", bottom: "max(10px, env(safe-area-inset-bottom, 0px))", left: 18, right: 18, margin: 0, color: "rgba(255,255,255,.76)", textAlign: "center", fontSize: 11 }}>
        Double-tap or pinch to zoom. Drag the enlarged image to pan.
      </p>
    </div>
  );
  return createPortal(dialog, document.body);
}

export default function ProtectedDemandMedia({
  attachment,
  compact = false,
}: {
  attachment: MarketplaceRequestAttachmentItem;
  compact?: boolean;
}) {
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [retryToken, setRetryToken] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const viewerHistoryKeyRef = useRef<string | null>(null);
  const pressStartedAtRef = useRef(0);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    if (attachment.kind === "link") return undefined;
    setSource("");
    setError("");
    void fetchDemandMediaBlob(Number(attachment.id))
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSource(objectUrl);
      })
      .catch(() => {
        if (active) setError("Attachment unavailable");
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id, attachment.kind, retryToken]);

  useEffect(() => () => {
    const historyKey = viewerHistoryKeyRef.current;
    viewerHistoryKeyRef.current = null;
    if (historyKey && window.history.state?.gsnImageViewer === historyKey) {
      window.history.back();
    }
  }, []);

  const closeViewer = useCallback((fromHistory = false) => {
    setViewerOpen(false);
    const historyKey = viewerHistoryKeyRef.current;
    viewerHistoryKeyRef.current = null;
    if (!fromHistory && historyKey && window.history.state?.gsnImageViewer === historyKey) {
      window.history.back();
    }
  }, []);

  const openViewer = useCallback(() => {
    if (!source || viewerOpen) return;
    const historyKey = `gsn-image-viewer-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.history.pushState({ ...(window.history.state || {}), gsnImageViewer: historyKey }, "", window.location.href);
    viewerHistoryKeyRef.current = historyKey;
    setViewerOpen(true);
  }, [source, viewerOpen]);

  if (attachment.kind === "link") {
    return (
      <OriginLink
        to={attachment.url || ""}
        target="_blank"
        rel="noreferrer"
        data-cta-id={`demand-media.${attachment.id}.external`}
        style={{ color: "#0B4FA8", fontSize: compact ? 11 : 12, overflowWrap: "anywhere" }}
      >
        Open attached link
      </OriginLink>
    );
  }
  if (error) {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "#7C3218", fontSize: 11 }}>
        <span>{error}</span>
        <SubtleButton
          type="button"
          onClick={() => setRetryToken((current) => current + 1)}
          stableHeight={34}
          style={{ minHeight: 34, padding: "6px 9px", fontSize: 11, color: "#7C3218" }}
        >
          Retry
        </SubtleButton>
      </span>
    );
  }
  if (!source) return <span style={{ color: "#587087", fontSize: 11 }}>Loading attachment…</span>;
  if (attachment.kind === "video") {
    return (
      <video
        src={source}
        controls
        preload="metadata"
        style={{ width: "100%", maxHeight: compact ? 180 : 280, borderRadius: 12, background: "#0B1F33" }}
      />
    );
  }
  if (attachment.kind === "document") {
    return (
      <SubtleButton
        type="button"
        debugId={`demand-media.${attachment.id}.document`}
        onClick={() => {
          const download = document.createElement("a");
          download.href = source;
          download.download = attachment.original_filename || "GSN attachment";
          download.click();
        }}
        stableHeight={40}
        style={{ color: "#0B4FA8", fontSize: compact ? 11 : 12, fontWeight: 850 }}
      >
        Open {attachment.original_filename || "attached document"}
      </SubtleButton>
    );
  }
  const alt = attachment.original_filename || "Attached photo";
  return (
    <>
      <SubtleButton
        type="button"
        debugId={`demand-media.${attachment.id}.open-image`}
        aria-label={`Open ${alt} full screen`}
        data-gsn-received-image="true"
        onPointerDown={() => { pressStartedAtRef.current = Date.now(); }}
        onClick={(event) => {
          if (event.detail > 0 && Date.now() - pressStartedAtRef.current >= 500) return;
          openViewer();
        }}
        style={{ display: "block", width: "100%", padding: 0, border: 0, background: "transparent", cursor: "zoom-in", textAlign: "left" }}
      >
        <img
          src={source}
          alt={alt}
          style={{ display: "block", width: "100%", maxHeight: compact ? 180 : 280, objectFit: "contain", borderRadius: 12, background: "#F4F8FC" }}
        />
      </SubtleButton>
      {viewerOpen ? <ImageViewer source={source} alt={alt} onClose={closeViewer} /> : null}
    </>
  );
}
