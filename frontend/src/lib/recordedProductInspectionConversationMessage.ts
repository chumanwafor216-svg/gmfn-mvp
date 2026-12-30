export type RecordedProductInspectionConversationMessage = {
  inspectionId: number;
  kind: "request" | "response";
};

export const RECORDED_PRODUCT_INSPECTION_CONVERSATION_PREFIX =
  "GSN_VIDEO_EVIDENCE_V1:";

export function serializeRecordedProductInspectionConversationMessage(
  message: RecordedProductInspectionConversationMessage,
): string {
  return `${RECORDED_PRODUCT_INSPECTION_CONVERSATION_PREFIX}${JSON.stringify({
    inspectionId: Number(message.inspectionId),
    kind: message.kind,
  })}`;
}

export function parseRecordedProductInspectionConversationMessage(
  value: unknown,
): RecordedProductInspectionConversationMessage | null {
  const text = String(value || "").trim();
  if (!text.startsWith(RECORDED_PRODUCT_INSPECTION_CONVERSATION_PREFIX)) return null;
  try {
    const parsed = JSON.parse(
      text.slice(RECORDED_PRODUCT_INSPECTION_CONVERSATION_PREFIX.length),
    );
    const inspectionId = Number(parsed?.inspectionId || 0);
    const kind = parsed?.kind === "response" ? "response" : parsed?.kind === "request" ? "request" : null;
    if (!Number.isInteger(inspectionId) || inspectionId <= 0 || !kind) return null;
    return { inspectionId, kind };
  } catch {
    return null;
  }
}
