function firstMeaningful(...values: unknown[]): string {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

export async function preparePublicShopSharePosterFile(
  sourceUrl: string,
  shopName: string,
  signal: AbortSignal
): Promise<File> {
  if (!sourceUrl) throw new Error("Shop picture is not ready.");

  const response = await fetch(sourceUrl, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Shop picture could not be opened.");

  const sourceBlob = await response.blob();
  const fileBase =
    firstMeaningful(shopName, "My GSN Shop")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "") || "My-GSN-Shop";
  const sourceFile = new File([sourceBlob], fileBase + "-GSN-Shop.png", {
    type: "image/png",
  });

  if (typeof createImageBitmap !== "function") return sourceFile;

  const bitmap = await createImageBitmap(sourceBlob);
  try {
    if (signal.aborted) throw new DOMException("Share cancelled.", "AbortError");

    const cropWidth = Math.min(
      bitmap.width,
      Math.round(bitmap.height * (660 / 630))
    );
    if (cropWidth >= bitmap.width) return sourceFile;

    const canvas = document.createElement("canvas");
    canvas.width = cropWidth;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) return sourceFile;

    const cropLeft = Math.max(0, Math.round((bitmap.width - cropWidth) / 2));
    context.drawImage(
      bitmap,
      cropLeft,
      0,
      cropWidth,
      bitmap.height,
      0,
      0,
      cropWidth,
      bitmap.height
    );

    const croppedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Shop picture could not be prepared."));
      }, "image/png");
    });

    return new File([croppedBlob], fileBase + "-GSN-Shop.png", {
      type: "image/png",
    });
  } finally {
    bitmap.close();
  }
}
