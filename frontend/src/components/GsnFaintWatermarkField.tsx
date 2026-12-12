import React from "react";

type WatermarkVariant = "single" | "composer" | "panel" | "conversation";

type Props = {
  variant?: WatermarkVariant;
  tone?: "blue" | "white";
};

type MarkPlacement = {
  left?: string;
  right?: string;
  top?: string;
  bottom?: string;
  width: number;
  opacity: number;
  offset?: number;
};

const placements: Record<WatermarkVariant, MarkPlacement[]> = {
  single: [{ right: "5%", top: "8%", width: 86, opacity: 0.065 }],
  composer: [
    { left: "7%", top: "14%", width: 68, opacity: 0.052 },
    { left: "38%", top: "23%", width: 126, opacity: 0.064 },
    { right: "5%", top: "17%", width: 70, opacity: 0.052 },
    { left: "8%", bottom: "4%", width: 72, opacity: 0.05 },
  ],
  panel: [
    { right: "5%", top: "4%", width: 88, opacity: 0.055 },
    { left: "9%", top: "36%", width: 72, opacity: 0.048 },
    { right: "8%", bottom: "7%", width: 76, opacity: 0.05 },
  ],
  conversation: Array.from({ length: 24 }, (_, index) => ({
    width: index % 3 === 0 ? 62 : index % 3 === 1 ? 54 : 58,
    opacity: index % 4 === 0 ? 0.058 : index % 2 === 0 ? 0.05 : 0.046,
    offset: index % 2 === 0 ? -5 : 9,
  })),
};

function CrispGsnWatermark({ color }: { color: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 138"
      width="100%"
      height="auto"
      focusable="false"
      style={{ display: "block", shapeRendering: "geometricPrecision" }}
    >
      <path
        d="M90 7 145 26v39c0 30-19 52-55 67-36-15-55-37-55-67V26L90 7Z"
        fill="none"
        stroke={color}
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <circle cx="90" cy="43" r="10" fill={color} />
      <circle cx="66" cy="52" r="7" fill={color} />
      <circle cx="114" cy="52" r="7" fill={color} />
      <path
        d="M70 78c2-15 9-22 20-22s18 7 20 22M50 76c1-11 6-16 15-16M130 76c-1-11-6-16-15-16"
        fill="none"
        stroke={color}
        strokeWidth="7"
        strokeLinecap="round"
      />
      <text
        x="90"
        y="108"
        textAnchor="middle"
        fill={color}
        fontFamily="Arial, sans-serif"
        fontSize="29"
        fontWeight="900"
        letterSpacing="1"
      >
        GSN
      </text>
      <text
        x="90"
        y="125"
        textAnchor="middle"
        fill={color}
        fontFamily="Arial, sans-serif"
        fontSize="8.5"
        fontWeight="800"
      >
        Global Support Network
      </text>
    </svg>
  );
}

export default function GsnFaintWatermarkField({
  variant = "single",
  tone = "blue",
}: Props) {
  const color = tone === "white" ? "#FFFFFF" : "#0B5E9B";

  return (
    <div
      aria-hidden="true"
      data-gsn-faint-watermark-field={variant}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        overflow: "hidden",
        pointerEvents: "none",
        userSelect: "none",
        display: variant === "conversation" ? "grid" : undefined,
        gridTemplateColumns: variant === "conversation" ? "repeat(4, minmax(0, 1fr))" : undefined,
        gridTemplateRows: variant === "conversation" ? "repeat(6, minmax(42px, 1fr))" : undefined,
        gap: variant === "conversation" ? "3px 2px" : undefined,
        padding: variant === "conversation" ? "8px 6px" : undefined,
        boxSizing: "border-box",
      }}
    >
      {placements[variant].map((placement, index) => (
        <div
          key={`${variant}-${index}`}
          style={{
            position: variant === "conversation" ? "relative" : "absolute",
            left: placement.left,
            right: placement.right,
            top: placement.top,
            bottom: placement.bottom,
            width: placement.width,
            maxWidth: variant === "conversation" ? "78%" : "34%",
            opacity: placement.opacity,
            justifySelf: variant === "conversation" ? "center" : undefined,
            alignSelf: variant === "conversation" ? "center" : undefined,
            transform: variant === "conversation" ? `translateY(${placement.offset || 0}px)` : undefined,
          }}
        >
          <CrispGsnWatermark color={color} />
        </div>
      ))}
    </div>
  );
}
