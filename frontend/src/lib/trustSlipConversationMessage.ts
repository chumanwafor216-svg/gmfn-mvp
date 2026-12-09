export type TrustSlipConversationMessage = {
  code: string;
  url: string;
};

const TRUST_SLIP_CONVERSATION_PREFIX = "GSN_TRUSTSLIP_SHARE_V1:";

export function serializeTrustSlipConversationMessage(
  message: TrustSlipConversationMessage
): string {
  return `${TRUST_SLIP_CONVERSATION_PREFIX}${JSON.stringify({
    code: String(message.code || "").trim(),
    url: String(message.url || "").trim(),
  })}`;
}

export function parseTrustSlipConversationMessage(
  value: unknown
): TrustSlipConversationMessage | null {
  const text = String(value || "").trim();
  if (!text.startsWith(TRUST_SLIP_CONVERSATION_PREFIX)) {
    const legacyMatch = text.match(
      /^GSN TrustSlip\s+Authorised public verification link:\s*(https?:\/\/\S+)\s+This share excludes private conversation, bank details, and protected transaction records\.?$/is
    );
    if (!legacyMatch?.[1]) return null;
    return { code: "Public verification link", url: legacyMatch[1] };
  }
  try {
    const parsed = JSON.parse(text.slice(TRUST_SLIP_CONVERSATION_PREFIX.length));
    const code = String(parsed?.code || "").trim();
    const url = String(parsed?.url || "").trim();
    if (!code || !url || code.length > 128 || url.length > 2048) return null;
    return { code, url };
  } catch {
    return null;
  }
}

