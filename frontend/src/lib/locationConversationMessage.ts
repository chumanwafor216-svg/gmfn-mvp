export type LocationConversationMessage = {
  latitude: number;
  longitude: number;
  label: string;
};

const LOCATION_CONVERSATION_PREFIX = "GSN_LOCATION_SHARE_V1:";

function roundedCoordinate(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) / 100 : NaN;
}

export function serializeLocationConversationMessage(
  message: Pick<LocationConversationMessage, "latitude" | "longitude"> & Partial<Pick<LocationConversationMessage, "label">>
): string {
  const latitude = roundedCoordinate(message.latitude);
  const longitude = roundedCoordinate(message.longitude);
  return `${LOCATION_CONVERSATION_PREFIX}${JSON.stringify({
    latitude,
    longitude,
    label: String(message.label || "Approximate location").trim() || "Approximate location",
  })}`;
}

export function parseLocationConversationMessage(
  value: unknown
): LocationConversationMessage | null {
  const text = String(value || "").trim();
  if (!text.startsWith(LOCATION_CONVERSATION_PREFIX)) return null;
  try {
    const parsed = JSON.parse(text.slice(LOCATION_CONVERSATION_PREFIX.length));
    const latitude = roundedCoordinate(parsed?.latitude);
    const longitude = roundedCoordinate(parsed?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
    return {
      latitude,
      longitude,
      label: String(parsed?.label || "Approximate location").trim() || "Approximate location",
    };
  } catch {
    return null;
  }
}

export function locationMapUrl(message: LocationConversationMessage): string {
  const latitude = encodeURIComponent(String(message.latitude));
  const longitude = encodeURIComponent(String(message.longitude));
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=12/${message.latitude}/${message.longitude}`;
}