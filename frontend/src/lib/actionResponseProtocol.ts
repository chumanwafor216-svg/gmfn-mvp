export type ActionResponseTone = "success" | "error" | "info";

export type ActionResponse = {
  tone: ActionResponseTone;
  text?: string;
  message?: string;
  title?: string;
};

export const GSN_ACTION_RESPONSE_EVENT = "gsn:action-response";

export type ActionResponseEventDetail = ActionResponse & {
  id?: string;
  title?: string;
};

export function emitActionResponse(
  response: ActionResponse,
  options?: Pick<ActionResponseEventDetail, "id" | "title">
): void {
  if (typeof window === "undefined") return;

  const text = clean(response.text ?? response.message);
  if (!text) return;

  window.dispatchEvent(
    new CustomEvent<ActionResponseEventDetail>(GSN_ACTION_RESPONSE_EVENT, {
      detail: {
        tone: response.tone,
        text,
        ...(response.title ? { title: clean(response.title) } : {}),
        ...(options?.id ? { id: options.id } : {}),
        ...(options?.title ? { title: options.title } : {}),
      },
    })
  );
}

export function emitActionSuccess(
  text: string,
  options?: Pick<ActionResponseEventDetail, "id" | "title">
): void {
  emitActionResponse({ tone: "success", text }, options);
}

export function emitActionError(
  text: string,
  options?: Pick<ActionResponseEventDetail, "id" | "title">
): void {
  emitActionResponse({ tone: "error", text }, options);
}

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

export function buildActionBlockedMessage(args: {
  actionLabel: string;
  missing?: Array<string | null | undefined | false>;
  firstStep?: string;
  retryStep?: string;
  fallback?: string;
}): string {
  const actionLabel = clean(args.actionLabel) || "This action";
  const missing = (args.missing || []).map(clean).filter(Boolean);

  if (!missing.length) {
    return (
      clean(args.fallback) ||
      `${actionLabel} cannot continue yet. Check the last step, then try again.`
    );
  }

  const missingText = missing.join(", ");
  const firstStep = clean(args.firstStep);
  const retryStep = clean(args.retryStep);

  if (firstStep) {
    return `${actionLabel} is not ready yet. First ${firstStep}. Still needed: ${missingText}.`;
  }

  if (retryStep) {
    return `${actionLabel} is not ready yet. GSN still needs: ${missingText}. ${retryStep}`;
  }

  return `${actionLabel} is not ready yet. GSN still needs: ${missingText}.`;
}

export function buildActionSuccessMessage(args: {
  prefix?: string;
  message?: string;
  nextStep?: string;
}): string {
  const prefix = clean(args.prefix) || "Done.";
  const message = clean(args.message);
  const nextStep = clean(args.nextStep);

  return [prefix, message, nextStep].filter(Boolean).join(" ");
}
