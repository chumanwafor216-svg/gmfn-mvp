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

const GSN_SHOP_INVITE_POSTER_URL =
  "/branding/gsn-shop-entrance-approved-poster.jpg";

async function inviteBillboardFile(): Promise<File | null> {
  if (typeof fetch !== "function" || typeof File === "undefined") {
    return null;
  }

  try {
    const response = await fetch(GSN_SHOP_INVITE_POSTER_URL, {
      cache: "no-store",
    });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.size) return null;
    return new File([blob], "gsn-shop-invite-billboard.jpg", {
      type: blob.type || "image/jpeg",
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
  const billboard = await inviteBillboardFile();
  const previewLink = joinInviteSocialPreviewUrl(args.link) || args.link;
  const shareText = args.text.includes(previewLink)
    ? args.text
    : args.text.includes(args.link)
      ? args.text.replace(args.link, previewLink)
      : `${args.text}\n${previewLink}`.trim();
  const shareCaption = shareText
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  try {
    if (typeof nav.share === "function") {
      await nav.share({ title: args.title, text: shareCaption, url: previewLink });
      return "link";
    }

    if (
      billboard &&
      typeof nav.canShare === "function" &&
      nav.canShare({ files: [billboard] })
    ) {
      await nav.share({ title: args.title, text: shareText, files: [billboard] });
      return "billboard";
    }
  } catch (error: any) {
    if (String(error?.name || "") === "AbortError") return "cancelled";
  }

  return "unsupported";
}
