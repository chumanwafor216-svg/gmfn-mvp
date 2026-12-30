import { configuredPublicFrontendOrigin } from "./publicLinks";

export type IdentityCardConversationMessage = {
  url: string;
  memberId: string;
};

const IDENTITY_CARD_CONVERSATION_PREFIX = "GSN_ID_CARD_SHARE_V1:";
const TRUSTED_LEGACY_PUBLIC_FRONTEND_ORIGINS = new Set([
  "https://gmfn-frontend.onrender.com",
]);

export function isBoundPublicIdentityUrl(url: string, memberId: string): boolean {
  const normalizedUrl = String(url || "").trim();
  const normalizedMemberId = String(memberId || "").trim();
  if (!normalizedUrl || !normalizedMemberId) return false;

  try {
    const parsed = new URL(normalizedUrl);
    const path = parsed.pathname.replace(/\/+$/, "");
    const expectedPath = `/id/${encodeURIComponent(normalizedMemberId)}`;
    const trustedOrigin =
      parsed.origin === configuredPublicFrontendOrigin() ||
      TRUSTED_LEGACY_PUBLIC_FRONTEND_ORIGINS.has(parsed.origin);
    return trustedOrigin && path === expectedPath;
  } catch {
    return false;
  }
}

export function serializeIdentityCardConversationMessage(
  message: IdentityCardConversationMessage
): string {
  return `${IDENTITY_CARD_CONVERSATION_PREFIX}${JSON.stringify({
    url: String(message.url || "").trim(),
    memberId: String(message.memberId || "").trim(),
  })}`;
}

export function parseIdentityCardConversationMessage(
  value: unknown
): IdentityCardConversationMessage | null {
  const text = String(value || "").trim();
  if (!text.startsWith(IDENTITY_CARD_CONVERSATION_PREFIX)) return null;
  try {
    const parsed = JSON.parse(text.slice(IDENTITY_CARD_CONVERSATION_PREFIX.length));
    const url = String(parsed?.url || "").trim();
    const memberId = String(parsed?.memberId || "").trim();
    if (!url || !/^https?:\/\//i.test(url) || url.length > 2048) return null;
    if (!isBoundPublicIdentityUrl(url, memberId)) return null;
    return { url, memberId };
  } catch {
    return null;
  }
}
