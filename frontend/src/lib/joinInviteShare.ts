import { joinInviteSocialPreviewUrl } from "./joinLinks";

export type JoinInviteShareResult =
  | "billboard"
  | "link"
  | "unsupported"
  | "cancelled";

type JoinInviteShareArgs = {
  link: string;
  text: string;
  title: string;
};

function inviteCardUrl(rawLink: string): string {
  const previewUrl = joinInviteSocialPreviewUrl(rawLink);
  if (!previewUrl) return "";

  try {
    const url = new URL(previewUrl);
    url.pathname = `${url.pathname.replace(/\/$/, "")}/card.png`;
    return url.toString();
  } catch {
    return "";
  }
}

async function inviteBillboardFile(link: string): Promise<File | null> {
  const cardUrl = inviteCardUrl(link);
  if (!cardUrl || typeof fetch !== "function" || typeof File === "undefined") {
    return null;
  }

  try {
    const response = await fetch(cardUrl, { cache: "no-store" });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.size) return null;
    return new File([blob], "gsn-invite-billboard.png", {
      type: blob.type || "image/png",
    });
  } catch {
    return null;
  }
}

export async function shareJoinInviteWithBillboard(
  args: JoinInviteShareArgs
): Promise<JoinInviteShareResult> {
  if (typeof navigator === "undefined") return "unsupported";

  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };
  const billboard = await inviteBillboardFile(args.link);

  try {
    if (
      billboard &&
      typeof nav.canShare === "function" &&
      nav.canShare({ files: [billboard] })
    ) {
      await nav.share({ title: args.title, text: args.text, files: [billboard] });
      return "billboard";
    }

    if (typeof nav.share === "function") {
      await nav.share({ title: args.title, text: args.text, url: args.link });
      return "link";
    }
  } catch (error: any) {
    if (String(error?.name || "") === "AbortError") return "cancelled";
  }

  return "unsupported";
}