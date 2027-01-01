import { configuredPublicApiOrigin, isPrivateFrontendHost } from "./publicLinks";
import { markRecognisedReturningMember } from "./returningMember";

const API_BASE_URL_RAW: string =
  (typeof import.meta !== "undefined" &&
    (import.meta as any)?.env &&
    (import.meta as any).env.VITE_API_BASE_URL) ||
  "/api";

function normalizeApiBaseUrl(raw: unknown): string {
  const base = String(raw || "").trim().replace(/\/+$/, "");
  if (!base) return "";

  if (/^https?:\/\//i.test(base)) {
    try {
      const url = new URL(base);
      const path = url.pathname.replace(/\/+$/, "");

      if (path.toLowerCase() === "/api") {
        return url.origin;
      }

      url.search = "";
      url.hash = "";
      url.pathname = path;
      return url.toString().replace(/\/+$/, "");
    } catch {
      return base;
    }
  }

  return base;
}

function localBackendOrigin(): string {
  if (typeof window === "undefined") return "";

  const hostname = String(window.location?.hostname || "").trim().toLowerCase();
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1"
  ) {
    return "http://127.0.0.1:5192";
  }

  return "";
}

function resolveApiBaseUrl(raw: unknown): string {
  const normalized = normalizeApiBaseUrl(raw);

  if (normalized === "/api" && typeof window !== "undefined") {
    const port = String(window.location?.port || "").trim();
    const hostname = String(window.location?.hostname || "").trim().toLowerCase();

    if (port && port !== "5173") {
      return localBackendOrigin() || normalized;
    }

    if (hostname && !isPrivateFrontendHost(hostname)) {
      return configuredPublicApiOrigin();
    }
  }

  return normalized;
}

const API_BASE_URL = resolveApiBaseUrl(API_BASE_URL_RAW);

export type EntryMode =
  | "general"
  | "create"
  | "invite"
  | "approved"
  | "existing";

export type WelcomeIntent = "invited" | "founder" | "approved" | "existing";

type RequestOptions = {
  header_clan_id?: number | null;
  includeAuth?: boolean;
  keepalive?: boolean;
  quiet?: boolean;
  timeoutMs?: number;
  headers?: Record<string, string>;
  cache?: RequestCache;
};

class HttpStatusError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpStatusError";
    this.status = status;
  }
}

const DEFAULT_JSON_TIMEOUT_MS = 30000;
const DEFAULT_MULTIPART_TIMEOUT_MS = 60000;
const MARKETPLACE_IMAGE_UPLOAD_TIMEOUT_MS = 180000;
const VAULT_MEDIA_UPLOAD_TIMEOUT_MS = 10 * 60 * 1000;
const PUBLIC_VERIFY_MINIMAL_TIMEOUT_MS = 12000;
const PUBLIC_VERIFY_STANDARD_TIMEOUT_MS = 30000;
const TRUSTSLIP_VERIFY_MINIMAL_TIMEOUT_MS = 18000;
const TRUSTSLIP_VERIFY_STANDARD_TIMEOUT_MS = 30000;
const TRUSTSLIP_VERIFY_DETAILED_TIMEOUT_MS = 65000;
const STARTUP_READ_CACHE_MS = 15000;
const STARTUP_SECTION_CACHE_MS = 15000;
const DAILY_INSIGHT_CACHE_MS = 5 * 60 * 1000;

function mediaUploadTransportError(
  operation: string,
  endpoint: string,
  error: unknown
): Error {
  const detail = error instanceof Error ? error.message : String(error || "network failure");
  return new Error(`${operation} could not reach the API endpoint ${endpoint}: ${detail}`);
}

type TimedCache<T> = {
  key: string;
  value: T;
  storedAt: number;
};

let getMeInFlight: Promise<any> | null = null;
let getMeCache: TimedCache<any> | null = null;
let getMeFreshInFlight:
  | {
      key: string;
      promise: Promise<any>;
    }
  | null = null;
let myClansInFlight: Promise<any> | null = null;
let myClansCache: TimedCache<any> | null = null;
let dailyInsightInFlight: Promise<any> | null = null;
let dailyInsightCache: TimedCache<any> | null = null;
const startupSectionInFlight = new Map<string, Promise<any>>();
const startupSectionCache = new Map<string, TimedCache<any>>();
const startupSectionInvalidatedAt = new Map<string, number>();

function readTimedCacheWithin<T>(
  cache: TimedCache<T> | null,
  key: string,
  maxAgeMs: number
): T | null {
  if (!cache || cache.key !== key) return null;
  return Date.now() - cache.storedAt <= maxAgeMs ? cache.value : null;
}

function readTimedCache<T>(cache: TimedCache<T> | null, key: string): T | null {
  return readTimedCacheWithin(cache, key, STARTUP_READ_CACHE_MS);
}

function stableCacheValue(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableCacheValue(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const source = value as Record<string, unknown>;
    return `{${Object.keys(source)
      .sort()
      .map((key) => `${key}:${stableCacheValue(source[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function startupSectionCacheKey(label: string, payload?: unknown): string {
  return `${label}:${stableCacheValue(payload ?? {})}`;
}

function startupSectionLabelFromKey(key: string): string {
  const marker = key.indexOf(":");
  return marker >= 0 ? key.slice(0, marker) : key;
}

async function cachedStartupSectionRead<T>(
  key: string,
  loader: () => Promise<T>
): Promise<T> {
  const cached = readTimedCacheWithin(
    startupSectionCache.get(key) || null,
    key,
    STARTUP_SECTION_CACHE_MS
  );
  if (cached) return cached as T;

  const current = startupSectionInFlight.get(key);
  if (current) return current as Promise<T>;

  const loadStartedAt = Date.now();
  const next = loader()
    .then((out) => {
      const label = startupSectionLabelFromKey(key);
      const invalidatedAt = startupSectionInvalidatedAt.get(label) || 0;
      if (invalidatedAt <= loadStartedAt) {
        startupSectionCache.set(key, {
          key,
          value: out,
          storedAt: Date.now(),
        });
      }
      return out;
    })
    .finally(() => {
      startupSectionInFlight.delete(key);
    });

  startupSectionInFlight.set(key, next);
  return next;
}

function clearStartupSectionCacheByLabel(label: string): void {
  const prefix = `${label}:`;
  startupSectionInvalidatedAt.set(label, Date.now());
  for (const key of Array.from(startupSectionCache.keys())) {
    if (key.startsWith(prefix)) startupSectionCache.delete(key);
  }
  for (const key of Array.from(startupSectionInFlight.keys())) {
    if (key.startsWith(prefix)) startupSectionInFlight.delete(key);
  }
}

function clearStartupReadCache(): void {
  getMeInFlight = null;
  getMeCache = null;
  getMeFreshInFlight = null;
  myClansInFlight = null;
  myClansCache = null;

  const invalidatedAt = Date.now();
  const activeSectionLabels = new Set(
    [...startupSectionCache.keys(), ...startupSectionInFlight.keys()].map(
      startupSectionLabelFromKey
    )
  );
  activeSectionLabels.forEach((label) => {
    startupSectionInvalidatedAt.set(label, invalidatedAt);
  });
  startupSectionCache.clear();
  startupSectionInFlight.clear();
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(
        "The server did not finish this request. Please check your connection and try again."
      );
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function canUseStorage(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.localStorage !== "undefined"
  );
}

function readStorage(key: string): string | null {
  try {
    if (!canUseStorage()) return null;
    const value = window.localStorage.getItem(key);
    return value == null ? null : String(value);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (!canUseStorage()) return;

    if (value == null || String(value).trim() === "") {
      window.localStorage.removeItem(key);
      return;
    }

    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage writes are best-effort only.
  }
}

function buildUrl(path: string): string {
  const p = String(path || "").startsWith("/")
    ? String(path)
    : `/${String(path || "")}`;

  if (!API_BASE_URL) return p;

  return `${API_BASE_URL}${p}`;
}

const ACCESS_TOKEN_KEY = "access_token";
const GMFN_CURRENT_ID_KEY = "gmfn_current_id";
const GMFN_SELECTED_CLAN_ID_KEY = "gmfn_selected_clan_id";
const GMFN_ENTRY_MODE_KEY = "gmfn_entry_mode";
const GMFN_ENTRY_INVITE_CODE_KEY = "gmfn_entry_invite_code";
const GMFN_ENTRY_CREATE_CODE_KEY = "gmfn_entry_create_code";
const GMFN_MY_SETTINGS_KEY = "gmfn_my_settings";
const GMFN_ROLE_KEY = "gmfn_role";

export function getAccessToken(): string | null {
  return readStorage(ACCESS_TOKEN_KEY);
}

function dispatchGsnAuthSessionChanged(): void {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("GSN_AUTH_SESSION_CHANGED"));
    }
  } catch {
    // Auth storage must not fail because badge refresh is unavailable.
  }
}

export function setAccessToken(tok: string | null) {
  clearStartupReadCache();
  writeStorage(ACCESS_TOKEN_KEY, tok);
  dispatchGsnAuthSessionChanged();
}

function normalizeGmfnId(value: unknown): string {
  const raw = String(value ?? "").trim().toUpperCase();
  if (!raw) return "";
  const gmfn = raw.replace(/^GSN-/, "GMFN-");
  return /^GMFN-[A-Z0-9]+(?:-[A-Z0-9]+)+$/.test(gmfn) ? gmfn : "";
}

export function getStoredGmfnId(): string | null {
  const gmfnId = normalizeGmfnId(readStorage(GMFN_CURRENT_ID_KEY));
  return gmfnId || null;
}

export function setStoredGmfnId(value: unknown): void {
  const gmfnId = normalizeGmfnId(value);
  writeStorage(GMFN_CURRENT_ID_KEY, gmfnId || null);
  if (gmfnId) markRecognisedReturningMember();
}

function rememberGmfnIdFrom(value: unknown): void {
  if (typeof value === "string") {
    const gmfnId = normalizeGmfnId(value);
    if (gmfnId) setStoredGmfnId(gmfnId);
    return;
  }

  const source = value as any;
  const gmfnId = normalizeGmfnId(
    source?.gmfn_id || source?.gmfnId || source?.gmfnID
  );
  if (gmfnId) setStoredGmfnId(gmfnId);
}

function rememberRoleFrom(value: unknown): void {
  const source = value as any;
  const role = String(
    source?.role ||
      source?.account_role ||
      source?.user_role ||
      (source?.is_admin === true || source?.isAdmin === true ? "admin" : "") ||
      (Array.isArray(source?.permissions) &&
      source.permissions.includes("admin")
        ? "admin"
        : "")
  )
    .trim()
    .toLowerCase();

  if (role) writeStorage(GMFN_ROLE_KEY, role);
}

export function isAuthenticated(): boolean {
  return Boolean(String(getAccessToken() || "").trim());
}

export function getSelectedClanId(): number | null {
  try {
    const raw = readStorage(GMFN_SELECTED_CLAN_ID_KEY);
    const n = Number(raw || "");
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function setSelectedClanId(clanId: number | null): void {
  try {
    myClansInFlight = null;
    if (clanId == null) writeStorage(GMFN_SELECTED_CLAN_ID_KEY, null);
    else writeStorage(GMFN_SELECTED_CLAN_ID_KEY, String(clanId));
  } catch {
    // Selected community persistence is best-effort only.
  }
}

export function getEntryMode(): EntryMode | null {
  const raw = String(readStorage(GMFN_ENTRY_MODE_KEY) || "")
    .trim()
    .toLowerCase();

  if (
    raw === "general" ||
    raw === "create" ||
    raw === "invite" ||
    raw === "approved" ||
    raw === "existing"
  ) {
    return raw as EntryMode;
  }

  return null;
}

export function setEntryMode(mode: EntryMode | null): void {
  writeStorage(GMFN_ENTRY_MODE_KEY, mode);
}

export function clearEntryMode(): void {
  writeStorage(GMFN_ENTRY_MODE_KEY, null);
}

export function getInviteCode(): string | null {
  const raw = String(readStorage(GMFN_ENTRY_INVITE_CODE_KEY) || "").trim();
  return raw || null;
}

export function setInviteCode(code: string | null): void {
  writeStorage(GMFN_ENTRY_INVITE_CODE_KEY, code);
}

export function clearInviteCode(): void {
  writeStorage(GMFN_ENTRY_INVITE_CODE_KEY, null);
}

export function getCreateCode(): string | null {
  const raw = String(readStorage(GMFN_ENTRY_CREATE_CODE_KEY) || "").trim();
  return raw || null;
}

export function setCreateCode(code: string | null): void {
  writeStorage(GMFN_ENTRY_CREATE_CODE_KEY, code);
}

export function clearCreateCode(): void {
  writeStorage(GMFN_ENTRY_CREATE_CODE_KEY, null);
}

export function getInviteToken(): string | null {
  return getInviteCode();
}

export function setInviteToken(token: string | null): void {
  setInviteCode(token);
}

export function clearInviteToken(): void {
  clearInviteCode();
}

export function getCreateToken(): string | null {
  return getCreateCode();
}

export function setCreateToken(token: string | null): void {
  setCreateCode(token);
}

export function clearCreateToken(): void {
  clearCreateCode();
}

export function clearPublicEntryState(): void {
  clearEntryMode();
  clearInviteCode();
  clearCreateCode();
}

export function hasIssuedGmfnId(
  user: { gmfn_id?: string | null } | null | undefined
): boolean {
  return Boolean(String(user?.gmfn_id || "").trim());
}

export function logout(): void {
  setAccessToken(null);
  setStoredGmfnId(null);
  setSelectedClanId(null);
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(GMFN_ROLE_KEY);
    }
  } catch {
    // ignore storage cleanup issues during logout
  }
  clearPublicEntryState();
  dispatchGsnAuthSessionChanged();
}

async function readTextSafe(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return "";
  }
}

async function readJsonOrTextSafe(res: Response): Promise<any> {
  const txt = await readTextSafe(res);
  if (!txt) return null;

  try {
    return JSON.parse(txt);
  } catch {
    return txt;
  }
}

export async function parseError(res: Response): Promise<string> {
  const text = await readTextSafe(res);

  try {
    const j = JSON.parse(text);

    if (Array.isArray(j?.detail)) {
      const parts = j.detail
        .map((item: any) => {
          const loc = Array.isArray(item?.loc) ? item.loc.join(".") : "";
          const msg = String(item?.msg || item?.message || "").trim();
          return [loc, msg].filter(Boolean).join(": ");
        })
        .filter(Boolean);

      return parts.join(" | ") || text || `HTTP ${res.status}`;
    }

    if (j?.detail && typeof j.detail === "object") {
      const detailMessage = String(
        j.detail.message || j.detail.explanation || j.detail.error || ""
      ).trim();
      if (detailMessage) return detailMessage;
      return JSON.stringify(j.detail);
    }

    return String(j?.detail || j?.message || text || `HTTP ${res.status}`);
  } catch {
    return text || `HTTP ${res.status}`;
  }
}

function buildQuery(params: Record<string, any> | undefined | null): string {
  if (!params) return "";
  const q: string[] = [];

  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item === undefined || item === null || String(item).trim() === "") {
          continue;
        }
        q.push(
          `${encodeURIComponent(k)}=${encodeURIComponent(String(item))}`
        );
      }
      continue;
    }

    if (v === undefined || v === null || String(v).trim() === "") continue;
    q.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  }

  return q.length ? `?${q.join("&")}` : "";
}

function rowsFromApi<T = any>(input: any): T[] {
  if (Array.isArray(input)) return input as T[];
  if (Array.isArray(input?.items)) return input.items as T[];
  if (Array.isArray(input?.data?.items)) return input.data.items as T[];
  if (Array.isArray(input?.results)) return input.results as T[];
  if (Array.isArray(input?.rows)) return input.rows as T[];
  return [];
}

function buildMarketplaceReadOptions(params?: {
  clan_id?: number | null;
  header_clan_id?: number | null;
}): RequestOptions | undefined {
  if (!params) return undefined;

  if (Object.prototype.hasOwnProperty.call(params, "header_clan_id")) {
    return { header_clan_id: params.header_clan_id ?? null };
  }

  if (Object.prototype.hasOwnProperty.call(params, "clan_id")) {
    return { header_clan_id: params.clan_id ?? null };
  }

  return undefined;
}

async function httpJson(
  path: string,
  method: string,
  body?: any,
  options?: RequestOptions
): Promise<any> {
  const headers: Record<string, string> = { Accept: "application/json" };
  Object.assign(headers, options?.headers || {});

  const tok = options?.includeAuth === false ? null : getAccessToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;

  const hasExplicitHeaderClanId =
    !!options &&
    Object.prototype.hasOwnProperty.call(options, "header_clan_id");

  const effectiveHeaderClanId = hasExplicitHeaderClanId
    ? options?.header_clan_id ?? null
    : getSelectedClanId();

  if (
    effectiveHeaderClanId != null &&
    Number.isFinite(Number(effectiveHeaderClanId)) &&
    Number(effectiveHeaderClanId) > 0
  ) {
    headers["X-Clan-Id"] = String(effectiveHeaderClanId);
  }

  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetchWithTimeout(
    buildUrl(path),
    {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive: options?.keepalive === true,
      cache: options?.cache,
    },
    options?.timeoutMs ?? DEFAULT_JSON_TIMEOUT_MS
  );

  if (!res.ok) {
    const message = await parseError(res);

    if (!options?.quiet) {
      console.error(`[API ${method} ${path}] ${res.status}: ${message}`);
    }

    throw new HttpStatusError(res.status, message);
  }

  if (res.status === 204) return null;
  return readJsonOrTextSafe(res);
}

async function httpJsonPaths(
  paths: string[],
  method: string,
  body?: any,
  options?: RequestOptions
): Promise<any> {
  let lastError: unknown = null;

  for (const path of paths) {
    try {
      return await httpJson(path, method, body, options);
    } catch (err) {
      lastError = err;

      if (
        err instanceof HttpStatusError &&
        (err.status === 404 || err.status === 405)
      ) {
        continue;
      }

      throw err;
    }
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error("Request failed");
}

async function httpForm(path: string, form: Record<string, any>): Promise<any> {
  const fd = new URLSearchParams();

  for (const [k, v] of Object.entries(form)) {
    if (v === undefined || v === null) continue;
    fd.set(k, String(v));
  }

  const res = await fetchWithTimeout(
    buildUrl(path),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: fd.toString(),
    },
    DEFAULT_JSON_TIMEOUT_MS
  );

  if (!res.ok) throw new HttpStatusError(res.status, await parseError(res));
  return readJsonOrTextSafe(res);
}

async function httpMultipart(
  path: string,
  form: FormData,
  options?: RequestOptions
): Promise<any> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  const tok = getAccessToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;

  const res = await fetchWithTimeout(
    buildUrl(path),
    {
      method: "POST",
      headers,
      body: form,
    },
    options?.timeoutMs ?? DEFAULT_MULTIPART_TIMEOUT_MS
  );

  if (!res.ok) throw new HttpStatusError(res.status, await parseError(res));
  return readJsonOrTextSafe(res);
}

/* =========================
   AUTH
   ========================= */

export async function login(
  username: string,
  password: string
): Promise<{ access_token: string; token_type: string; gmfn_id?: string | null }> {
  return httpForm("/auth/login", {
    grant_type: "",
    username,
    password,
    scope: "",
    client_id: "",
    client_secret: "",
  });
}

export async function loginAndStore(username: string, password: string) {
  const out = await login(username, password);
  if (out?.access_token) {
    setAccessToken(out.access_token);
    setStoredGmfnId(null);
  }
  rememberGmfnIdFrom(out);
  rememberRoleFrom(out);
  rememberGmfnIdFrom(username);
  return out;
}

function passkeyBufferToBase64Url(value: ArrayBuffer | ArrayBufferView): string {
  const bytes = value instanceof ArrayBuffer
    ? new Uint8Array(value)
    : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function passkeyBase64UrlToBuffer(value: string): ArrayBuffer {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

function preparePasskeyCreationOptions(options: any): any {
  return {
    ...options,
    challenge: passkeyBase64UrlToBuffer(options.challenge),
    user: { ...options.user, id: passkeyBase64UrlToBuffer(options.user.id) },
    excludeCredentials: Array.isArray(options.excludeCredentials)
      ? options.excludeCredentials.map((item: any) => ({ ...item, id: passkeyBase64UrlToBuffer(item.id) }))
      : undefined,
  };
}

function preparePasskeyRequestOptions(options: any, discoverable = false): any {
  const prepared = {
    ...options,
    challenge: passkeyBase64UrlToBuffer(options.challenge),
    allowCredentials: Array.isArray(options.allowCredentials)
      ? options.allowCredentials.map((item: any) => ({ ...item, id: passkeyBase64UrlToBuffer(item.id) }))
      : undefined,
  };

  if (discoverable) {
    delete prepared.allowCredentials;
  }

  return prepared;
}

function serializePasskeyCredential(credential: any): Record<string, any> {
  const response = credential?.response || {};
  const serialized: Record<string, any> = {
    id: String(credential?.id || ""),
    rawId: passkeyBufferToBase64Url(credential.rawId),
    type: String(credential?.type || "public-key"),
    response: {
      clientDataJSON: passkeyBufferToBase64Url(response.clientDataJSON),
    },
  };
  if (response.attestationObject) {
    serialized.response.attestationObject = passkeyBufferToBase64Url(response.attestationObject);
  }
  if (response.authenticatorData) {
    serialized.response.authenticatorData = passkeyBufferToBase64Url(response.authenticatorData);
  }
  if (response.signature) {
    serialized.response.signature = passkeyBufferToBase64Url(response.signature);
  }
  if (response.userHandle) {
    serialized.response.userHandle = passkeyBufferToBase64Url(response.userHandle);
  }
  if (credential?.authenticatorAttachment) {
    serialized.authenticatorAttachment = credential.authenticatorAttachment;
  }
  return serialized;
}

function assertPasskeySupport(): void {
  if (typeof window === "undefined" || !window.isSecureContext || !navigator.credentials || !(window as any).PublicKeyCredential) {
    throw new Error("Passkeys need a supported browser on the secure GSN site. Use password or recovery sign-in here.");
  }
}

const PASSKEY_REVERIFICATION_KEY = "gsn.passkey.reverification";

function passkeyReverificationHeader(): Record<string, string> {
  try {
    const token = String(window.sessionStorage.getItem(PASSKEY_REVERIFICATION_KEY) || "").trim();
    return token ? { "X-GSN-Passkey-Reverification": token } : {};
  } catch {
    return {};
  }
}

export async function getPasskeyAvailability(): Promise<boolean> {
  if (typeof window === "undefined" || !window.isSecureContext || !navigator.credentials || !(window as any).PublicKeyCredential) {
    return false;
  }
  try {
    const publicKeyCredential = (window as any).PublicKeyCredential;
    if (typeof publicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function") {
      const nativeAvailable = await publicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!nativeAvailable) return false;
    }
    const result = await httpJson("/auth/passkeys/config", "GET", undefined, {
      includeAuth: false,
      quiet: true,
      timeoutMs: 5000,
    });
    return Boolean(result?.available && String(result?.origin || "") === window.location.origin);
  } catch {
    return false;
  }
}

function rememberPasskeyReverificationGrant(result: any): any {
  if (result?.passkey_reverification_token) {
    try {
      window.sessionStorage.setItem(
        PASSKEY_REVERIFICATION_KEY,
        String(result.passkey_reverification_token)
      );
    } catch {
      // The server still enforces the grant; storage failure requires confirmation again.
    }
  }
  return result;
}

export async function requestPasskeyEnrollmentGrant(): Promise<any> {
  return rememberPasskeyReverificationGrant(
    await httpJson("/auth/passkeys/enrollment/grant", "POST", {})
  );
}

export async function confirmPasskeyEnrollmentPassword(password: string): Promise<any> {
  return rememberPasskeyReverificationGrant(
    await httpJson("/auth/passkeys/enrollment/confirm-password", "POST", { password })
  );
}

export async function listPasskeys(): Promise<{ ok: boolean; passkeys: any[] }> {
  return httpJson("/auth/passkeys", "GET");
}

export async function enrollPasskey(label?: string): Promise<any> {
  assertPasskeySupport();
  const options = await httpJson("/auth/passkeys/registration/options", "POST", {}, { headers: passkeyReverificationHeader() });
  const credential = await navigator.credentials.create({
    publicKey: preparePasskeyCreationOptions(options),
  } as any);
  if (!credential) throw new Error("Passkey setup was cancelled.");
  const result = await httpJson("/auth/passkeys/registration/verify", "POST", {
    credential: serializePasskeyCredential(credential),
    label: String(label || "").trim() || undefined,
  }, { headers: passkeyReverificationHeader() });
  try { window.sessionStorage.removeItem(PASSKEY_REVERIFICATION_KEY); } catch { /* ignore storage cleanup issues */ }
  return result;
}

export async function removePasskey(passkeyId: number): Promise<any> {
  const result = await httpJson(`/auth/passkeys/${encodeURIComponent(String(passkeyId))}`, "DELETE", undefined, { headers: passkeyReverificationHeader() });
  try { window.sessionStorage.removeItem(PASSKEY_REVERIFICATION_KEY); } catch { /* ignore storage cleanup issues */ }
  return result;
}

export async function loginWithPasskey(options: {
  mediation?: "optional" | "conditional";
} = {}): Promise<any> {
  assertPasskeySupport();
  const requestOptions = await httpJson("/auth/passkeys/authentication/options", "POST", {});
  const credential = await navigator.credentials.get({
    publicKey: preparePasskeyRequestOptions(requestOptions, true),
    mediation: options.mediation || "optional",
  } as any);
  if (!credential) throw new Error("Passkey sign-in was cancelled.");
  const out = await httpJson("/auth/passkeys/authentication/verify", "POST", {
    credential: serializePasskeyCredential(credential),
  });
  if (out?.access_token) {
    setAccessToken(out.access_token);
    setStoredGmfnId(null);
  }
  rememberGmfnIdFrom(out);
  rememberRoleFrom(out);
  return out;
}

export async function startPasswordRecovery(payload: {
  gmfn_id: string;
  phone_e164: string;
}): Promise<{
  ok: boolean;
  gmfn_id?: string | null;
  phone_mask?: string | null;
  prompts?: string[];
}> {
  return httpJson("/auth/password-recovery/start", "POST", {
    gmfn_id: String(payload?.gmfn_id || "").trim(),
    phone_e164: String(payload?.phone_e164 || "").trim(),
  });
}

export async function resetPasswordWithRecovery(payload: {
  gmfn_id: string;
  phone_e164: string;
  answers: string[];
  new_password: string;
  confirm_password: string;
}): Promise<{ access_token: string; token_type: string; gmfn_id?: string | null }> {
  const out = await httpJson("/auth/password-recovery/reset", "POST", {
    gmfn_id: String(payload?.gmfn_id || "").trim(),
    phone_e164: String(payload?.phone_e164 || "").trim(),
    answers: Array.isArray(payload?.answers)
      ? payload.answers.map((item) => String(item || "").trim())
      : [],
    new_password: String(payload?.new_password || ""),
    confirm_password: String(payload?.confirm_password || ""),
  });
  if (out?.access_token) {
    setAccessToken(out.access_token);
    setStoredGmfnId(null);
  }
  rememberGmfnIdFrom(out);
  rememberRoleFrom(out);
  return out;
}

export async function getMe(options?: { timeoutMs?: number }) {
  const cacheKey = String(getAccessToken() || "");
  const cached = readTimedCache(getMeCache, cacheKey);
  if (cached) return cached;

  if (!getMeInFlight) {
    getMeInFlight = httpJson("/auth/me", "GET", undefined, {
      timeoutMs: options?.timeoutMs,
    })
      .then((out) => {
        rememberGmfnIdFrom(out);
        rememberRoleFrom(out);
        getMeCache = { key: cacheKey, value: out, storedAt: Date.now() };
        return out;
      })
      .finally(() => {
        getMeInFlight = null;
      });
  }

  const out = await getMeInFlight;
  rememberGmfnIdFrom(out);
  rememberRoleFrom(out);
  return out;
}

export async function updateMyProfile(payload: {
  display_name: string;
  professional_headline?: string | null;
  professional_summary?: string | null;
  public_professional_profile_enabled?: boolean;
}): Promise<any> {
  const body: Record<string, unknown> = {
    display_name: String(payload?.display_name || "").trim(),
  };
  if (Object.prototype.hasOwnProperty.call(payload, "professional_headline")) {
    body.professional_headline = String(payload.professional_headline || "").trim();
  }
  if (Object.prototype.hasOwnProperty.call(payload, "professional_summary")) {
    body.professional_summary = String(payload.professional_summary || "").trim();
  }
  if (Object.prototype.hasOwnProperty.call(payload, "public_professional_profile_enabled")) {
    body.public_professional_profile_enabled = Boolean(
      payload.public_professional_profile_enabled
    );
  }
  const out = await httpJson("/auth/me/profile", "PATCH", body);
  rememberGmfnIdFrom(out);
  rememberRoleFrom(out);
  getMeInFlight = null;
  getMeCache = { key: String(getAccessToken() || ""), value: out, storedAt: Date.now() };
  return out;
}

export async function getMeWithToken(
  token: string,
  options?: { fresh?: boolean; timeoutMs?: number }
) {
  const cleaned = String(token || "").trim();
  if (!cleaned) {
    throw new Error("Session token is missing.");
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_JSON_TIMEOUT_MS;
  const freshKey = `${cleaned}:${timeoutMs}`;
  if (options?.fresh && getMeFreshInFlight?.key === freshKey) {
    return getMeFreshInFlight.promise;
  }

  const path = options?.fresh
    ? `/auth/me?session_check=${encodeURIComponent(String(Date.now()))}`
    : "/auth/me";
  const request = fetchWithTimeout(
    buildUrl(path),
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${cleaned}`,
      },
    },
    timeoutMs
  )
    .then(async (res) => {
      if (!res.ok) throw new HttpStatusError(res.status, await parseError(res));
      const out = await readJsonOrTextSafe(res);
      rememberGmfnIdFrom(out);
      rememberRoleFrom(out);
      if (String(getAccessToken() || "") === cleaned) {
        getMeCache = { key: cleaned, value: out, storedAt: Date.now() };
      }
      return out;
    })
    .finally(() => {
      if (getMeFreshInFlight?.promise === request) {
        getMeFreshInFlight = null;
      }
    });

  if (options?.fresh) {
    getMeFreshInFlight = { key: freshKey, promise: request };
  }
  return request;
}

export async function uploadMyProfileImageFile(file: File): Promise<any> {
  const tok = getAccessToken();
  if (!tok) {
    throw new Error("Sign in again before uploading your dashboard picture.");
  }

  const fd = new FormData();
  fd.append("file", file);

  const res = await fetchWithTimeout(
    buildUrl("/auth/me/profile-image/upload"),
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${tok}`,
      },
      body: fd,
    },
    DEFAULT_MULTIPART_TIMEOUT_MS
  );

  if (!res.ok) throw new HttpStatusError(res.status, await parseError(res));
  return readJsonOrTextSafe(res);
}

export async function removeMyProfileImage(): Promise<any> {
  return httpJson("/auth/me/profile-image", "DELETE");
}

export async function activateApprovedMember(payload: {
  gmfn_id?: string | null;
  request_id?: string | number | null;
  activation_token: string;
  password: string;
  confirm_password?: string | null;
}): Promise<any> {
  const cleaned: Record<string, any> = {
    activation_token: String(payload?.activation_token || ""),
    password: String(payload?.password || ""),
  };

  const gmfnId = String(payload?.gmfn_id || "").trim().toUpperCase();
  const requestId =
    payload?.request_id == null ? "" : String(payload?.request_id).trim();
  const confirmPassword = String(payload?.confirm_password || "");

  if (gmfnId) cleaned.gmfn_id = gmfnId;
  if (requestId) cleaned.request_id = requestId;
  if (confirmPassword) cleaned.confirm_password = confirmPassword;

  if (!cleaned.gmfn_id && !cleaned.request_id) {
    throw new Error("gmfn_id or request_id is required");
  }

  const out = await httpJson("/auth/activate-approved-member", "POST", cleaned);
  if (out?.access_token) setAccessToken(out.access_token);
  rememberGmfnIdFrom(out);
  return out;
}

export async function activateMembership(payload: {
  gmfn_id: string;
  activation_token: string;
  password: string;
  confirm_password: string;
  request_id?: string | number | null;
}) {
  const requestId =
    payload?.request_id == null ? "" : String(payload.request_id).trim();
  const cleaned = {
    gmfn_id: String(payload?.gmfn_id || "").trim().toUpperCase(),
    activation_token: String(payload?.activation_token || ""),
    password: String(payload?.password || ""),
    confirm_password: String(payload?.confirm_password || ""),
    ...(requestId ? { request_id: requestId } : {}),
  };

  const out = await httpJsonPaths(
    ["/auth/activate-membership", "/entry/activate"],
    "POST",
    cleaned
  );

  if (out?.access_token) setAccessToken(out.access_token);
  rememberGmfnIdFrom(out);
  rememberGmfnIdFrom(cleaned.gmfn_id);
  return out;
}

export async function getActivationEntryStatus(payload: {
  gmfn_id: string;
  request_id: string | number;
}): Promise<any> {
  return httpJson(
    "/auth/activation-entry-status",
    "POST",
    {
      gmfn_id: String(payload?.gmfn_id || "").trim().toUpperCase(),
      request_id: Number(payload?.request_id || 0),
    },
    { quiet: true }
  );
}

export async function markJoinRequestActivationOpened(
    requestId: string | number,
  gmfnId: string,
  activationToken: string
): Promise<any> {
  const cleanedRequestId = String(requestId || "").trim();
  const cleanedGmfnId = String(gmfnId || "").trim().toUpperCase();
  const cleanedActivationToken = String(activationToken || "").trim();
  if (!cleanedRequestId || !cleanedGmfnId || !cleanedActivationToken) {
    return { ok: false, skipped: true };
  }

  return httpJson(
    `/clans/join-requests/${encodeURIComponent(cleanedRequestId)}/activation-opened`,
    "POST",
    { gmfn_id: cleanedGmfnId, activation_token: cleanedActivationToken },
    { quiet: true }
  );
}

export async function getApprovedMemberStatus(gmfnId: string): Promise<any> {
  return httpJson(
    `/auth/approved-member/${encodeURIComponent(String(gmfnId))}`,
    "GET"
  );
}

export async function founderSignupWithInvite(payload: {
  invite_code: string;
  email: string;
  password: string;
  display_name?: string | null;
  clan_name: string;
  clan_description?: string | null;
}): Promise<any> {
  const out = await httpJson("/auth/signup-with-invite", "POST", payload);
  if (out?.access_token) setAccessToken(out.access_token);
  return out;
}

/* =========================
   PUBLIC GUIDE / ENTRY FLOW
   ========================= */

export async function getPublicGuide(): Promise<any> {
  try {
    return await httpJsonPaths(["/public/guide", "/guide"], "GET");
  } catch {
    return {
      title: "My GSN and I",
      detail:
        "The guide is available from the app content.",
      sections: [],
    };
  }
}

export async function getEntryContext(params?: {
  mode?: EntryMode | string;
  code?: string | null;
  invite_code?: string | null;
  create_code?: string | null;
}): Promise<any> {
  const query = buildQuery({
    mode: params?.mode,
    code: params?.code,
    invite_code: params?.invite_code,
    create_code: params?.create_code,
  });

  try {
    return await httpJsonPaths(
      ["/entry/context" + query, "/public/entry/context" + query],
      "GET"
    );
  } catch {
    return {
      entry_mode: params?.mode || getEntryMode() || "general",
      invite_code: params?.invite_code || params?.code || getInviteCode(),
      create_code: params?.create_code || params?.code || getCreateCode(),
      guide_to: "/guide",
      login_to: "/login",
    };
  }
}

export async function createEntry(payload: Record<string, any>): Promise<any> {
  const out = await httpJsonPaths(
    ["/entry/create", "/auth/signup-with-invite"],
    "POST",
    payload
  );

  if (out?.access_token) setAccessToken(out.access_token);
  return out;
}

export async function establishEntryIdentity(
  payload: Record<string, any>
): Promise<any> {
  return httpJson("/entry/identity/establish", "POST", payload);
}

export async function createCommunityAfterIdentity(
  payload: Record<string, any>
): Promise<any> {
  return httpJson("/entry/identity/community", "POST", payload);
}

export async function searchJoinableCommunities(
  query: string,
  limit: number = 12
): Promise<any> {
  return httpJson(
    `/clans/join-search${buildQuery({ query: String(query || "").trim(), limit })}`,
    "GET"
  );
}

export async function getJoinableCommunity(communityId: number): Promise<any> {
  return httpJson(`/clans/join-search/${Number(communityId)}`, "GET");
}

export async function createSearchJoinRequest(
  payload: Record<string, any>
): Promise<any> {
  return httpJson("/clans/search-join-requests", "POST", payload);
}

export async function checkEntryCommunityName(clanName: string): Promise<any> {
  return httpJson(
    `/entry/community-name/check${buildQuery({ clan_name: clanName })}`,
    "GET"
  );
}

function detectBrowserLocale(): string | undefined {
  try {
    if (typeof navigator === "undefined") return undefined;
    const candidate =
      String((navigator as any)?.languages?.[0] || "") ||
      String((navigator as any)?.language || "");
    return candidate.trim() || undefined;
  } catch {
    return undefined;
  }
}

function detectBrowserTimezone(): string | undefined {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return String(tz || "").trim() || undefined;
  } catch {
    return undefined;
  }
}

const GMFN_ENTRY_DEVICE_FINGERPRINT_KEY = "gmfn_entry_device_fingerprint:v1";

function detectEntryDeviceFingerprint(): string | undefined {
  try {
    const existing = String(readStorage(GMFN_ENTRY_DEVICE_FINGERPRINT_KEY) || "").trim();
    if (existing) return existing;

    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `entry-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    writeStorage(GMFN_ENTRY_DEVICE_FINGERPRINT_KEY, generated);
    return generated;
  } catch {
    return undefined;
  }
}

function detectEntryDeviceLabel(): string | undefined {
  try {
    if (typeof navigator === "undefined") return undefined;
    const platform = String((navigator as any)?.platform || "").trim();
    const language = String((navigator as any)?.language || "").trim();
    const ua = String((navigator as any)?.userAgent || "").trim().slice(0, 80);
    return [platform, language, ua].filter(Boolean).join(" | ") || undefined;
  } catch {
    return undefined;
  }
}

export async function startEntryPhoneVerification(payload: {
  display_name: string;
  phone_e164: string;
  email?: string | null;
  country?: string | null;
  date_of_birth?: string | null;
  birth_country?: string | null;
  birth_place?: string | null;
  country_of_origin?: string | null;
  residential_area?: string | null;
}): Promise<any> {
    return httpJson("/entry/phone/start", "POST", {
      display_name: String(payload?.display_name || "").trim(),
      phone_e164: String(payload?.phone_e164 || "").trim(),
      email: String(payload?.email || "").trim() || undefined,
      country: String(payload?.country || "").trim() || undefined,
      date_of_birth: String(payload?.date_of_birth || "").trim() || undefined,
      birth_country: String(payload?.birth_country || "").trim() || undefined,
      birth_place: String(payload?.birth_place || "").trim() || undefined,
      country_of_origin: String(payload?.country_of_origin || "").trim() || undefined,
      residential_area: String(payload?.residential_area || "").trim() || undefined,
      browser_locale: detectBrowserLocale(),
      browser_timezone: detectBrowserTimezone(),
      client_fingerprint: detectEntryDeviceFingerprint(),
      device_label: detectEntryDeviceLabel(),
    });
  }

export async function confirmEntryPhoneVerification(payload: {
  verification_id: number | string;
  code: string;
}): Promise<any> {
  return httpJson("/entry/phone/confirm", "POST", {
    verification_id: Number(payload?.verification_id || 0),
    code: String(payload?.code || "").trim(),
  });
}

export async function resendEntryPhoneVerification(payload: {
  verification_id: number | string;
  phone_e164: string;
}): Promise<any> {
  return httpJson("/entry/phone/resend", "POST", {
    verification_id: Number(payload?.verification_id || 0),
    phone_e164: String(payload?.phone_e164 || "").trim(),
  });
}

export async function resumeEntryPhoneVerification(payload: {
  verification_id: number | string;
  phone_e164: string;
}): Promise<any> {
  return httpJson("/entry/phone/resume", "POST", {
    verification_id: Number(payload?.verification_id || 0),
    phone_e164: String(payload?.phone_e164 || "").trim(),
  });
}

export async function saveEntryBankDetails(payload: {
  verification_id: number | string;
  destination_name: string;
  bank_name: string;
  account_number: string;
  phone_number?: string | null;
  country?: string | null;
  currency?: string | null;
  note?: string | null;
  driver_licence_number?: string | null;
  driver_licence_country?: string | null;
  driver_licence_note?: string | null;
}): Promise<any> {
  return httpJson("/entry/bank-details", "POST", {
    verification_id: Number(payload?.verification_id || 0),
    destination_name: String(payload?.destination_name || "").trim(),
    bank_name: String(payload?.bank_name || "").trim(),
    account_number: String(payload?.account_number || "").trim(),
    phone_number: String(payload?.phone_number || "").trim() || undefined,
    country: String(payload?.country || "").trim() || undefined,
    currency: String(payload?.currency || "").trim() || undefined,
    note: String(payload?.note || "").trim() || undefined,
    driver_licence_number:
      String(payload?.driver_licence_number || "").trim() || undefined,
    driver_licence_country:
      String(payload?.driver_licence_country || "").trim() || undefined,
    driver_licence_note:
      String(payload?.driver_licence_note || "").trim() || undefined,
  });
}

export async function verifyEntryBankDetails(payload: {
  verification_id: number | string;
  destination_name: string;
  bank_name: string;
  account_number: string;
  sort_code?: string | null;
  iban?: string | null;
  phone_number?: string | null;
  country?: string | null;
  currency?: string | null;
  note?: string | null;
}): Promise<any> {
  return httpJson("/entry/bank/verify", "POST", {
    verification_id: Number(payload?.verification_id || 0),
    destination_name: String(payload?.destination_name || "").trim(),
    bank_name: String(payload?.bank_name || "").trim(),
    account_number: String(payload?.account_number || "").trim(),
    sort_code: String(payload?.sort_code || "").trim() || undefined,
    iban: String(payload?.iban || "").trim() || undefined,
    phone_number: String(payload?.phone_number || "").trim() || undefined,
    country: String(payload?.country || "").trim() || undefined,
    currency: String(payload?.currency || "").trim() || undefined,
    note: String(payload?.note || "").trim() || undefined,
  });
}

export async function verifyEntryDriversLicence(payload: {
  verification_id: number | string;
  licence_number: string;
  country: string;
  note?: string | null;
}): Promise<any> {
  return httpJson("/entry/licence/verify", "POST", {
    verification_id: Number(payload?.verification_id || 0),
    licence_number: String(payload?.licence_number || "").trim(),
    country: String(payload?.country || "").trim(),
    note: String(payload?.note || "").trim() || undefined,
  });
}

export async function recordEntryOfficialId(payload: {
  verification_id: number | string;
  document_type: string;
  document_reference: string;
  country: string;
  note?: string | null;
}): Promise<any> {
  return httpJson("/entry/official-id/record", "POST", {
    verification_id: Number(payload?.verification_id || 0),
    document_type: String(payload?.document_type || "").trim(),
    document_reference: String(payload?.document_reference || "").trim(),
    country: String(payload?.country || "").trim(),
    note: String(payload?.note || "").trim() || undefined,
  });
}

export async function recordEntryIdentityPhoto(payload: {
  verification_id: number | string;
  file: File;
  document_type?: string | null;
  note?: string | null;
}): Promise<any> {
  const form = new FormData();
  form.append("verification_id", String(Number(payload?.verification_id || 0)));
  form.append("document_type", String(payload?.document_type || "selfie").trim() || "selfie");
  const note = String(payload?.note || "").trim();
  if (note) form.append("note", note);
  form.append("file", payload.file);
  return httpMultipart("/entry/identity-photo/record", form);
}

export async function getEntryVerificationCheck(
  verificationCheckId: number | string
): Promise<any> {
  return httpJson(
    `/entry/verification/${encodeURIComponent(
      String(Number(verificationCheckId || 0))
    )}`,
    "GET"
  );
}

export async function startSignedInPhoneVerification(payload: {
  phone_e164: string;
  country?: string | null;
}): Promise<any> {
  return httpJson("/entry/signed-in/phone/start", "POST", {
    phone_e164: String(payload?.phone_e164 || "").trim(),
    country: String(payload?.country || "").trim() || undefined,
  });
}

export async function confirmSignedInPhoneVerification(payload: {
  verification_id: number | string;
  code: string;
}): Promise<any> {
  return httpJson("/entry/signed-in/phone/confirm", "POST", {
    verification_id: Number(payload?.verification_id || 0),
    code: String(payload?.code || "").trim(),
  });
}

export async function resendSignedInPhoneVerification(payload: {
  verification_id: number | string;
}): Promise<any> {
  return httpJson("/entry/signed-in/phone/resend", "POST", {
    verification_id: Number(payload?.verification_id || 0),
  });
}

export async function recordSignedInOfficialId(payload: {
  document_type: string;
  document_reference: string;
  country: string;
  note?: string | null;
}): Promise<any> {
  return httpJson("/entry/signed-in/official-id/record", "POST", {
    document_type: String(payload?.document_type || "").trim(),
    document_reference: String(payload?.document_reference || "").trim(),
    country: String(payload?.country || "").trim(),
    note: String(payload?.note || "").trim() || undefined,
  });
}

export async function recordSignedInIdentityPhoto(payload: {
  file: File;
  document_type?: string | null;
  note?: string | null;
}): Promise<any> {
  const form = new FormData();
  form.append("document_type", String(payload?.document_type || "selfie").trim() || "selfie");
  const note = String(payload?.note || "").trim();
  if (note) form.append("note", note);
  form.append("file", payload.file);
  return httpMultipart("/entry/signed-in/identity-photo/record", form, {
    timeoutMs: 60000,
  });
}

export async function submitJoinEntry(payload: Record<string, any>): Promise<any> {
  return httpJsonPaths(
    ["/entry/join", "/clans/join-requests"],
    "POST",
    payload
  );
}

export async function getPendingApprovalStatus(
  requestId?: number | string | null
): Promise<any> {
  const id = String(requestId ?? "").trim();

  if (!id) {
    return httpJsonPaths(["/entry/pending", "/pending-entry"], "GET");
  }

  return httpJsonPaths(
    [
      `/entry/pending/${encodeURIComponent(id)}`,
      `/clans/join-requests/${encodeURIComponent(id)}/status`,
    ],
    "GET"
  );
}

/* =========================
   CLANS / COMMUNITY
   ========================= */

export async function listMyClans(options?: { timeoutMs?: number }): Promise<any> {
  const cacheKey = String(getAccessToken() || "");
  const cached = readTimedCache(myClansCache, cacheKey);
  if (cached) return cached;

  if (!myClansInFlight) {
    myClansInFlight = httpJson("/clans/me", "GET", undefined, {
      timeoutMs: options?.timeoutMs,
    })
      .then((res) => {
        const rows = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
        const normalizedRows = normalizeVisibleMyClans(rows);

        const out = Array.isArray(res)
          ? normalizedRows
          : {
              ...(res && typeof res === "object" ? res : {}),
              items: normalizedRows,
              total: normalizedRows.length,
            };

        myClansCache = { key: cacheKey, value: out, storedAt: Date.now() };
        return out;
      })
      .finally(() => {
        myClansInFlight = null;
      });
  }

  return myClansInFlight;
}

export async function getCurrentClan(options?: { timeoutMs?: number }): Promise<any> {
  const selectedClanId = getSelectedClanId();
  const res = await listMyClans({ timeoutMs: options?.timeoutMs }).catch(() => ({ items: [] }));
  const rows = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];

  if (!rows.length) return null;

  if (selectedClanId) {
    const match = rows.find(
      (x: any) => Number(x?.id || x?.clan_id || 0) === Number(selectedClanId)
    );
    if (match) return match;
  }

  const fallback = rows[0] || null;
  const fallbackId = Number(fallback?.id || fallback?.clan_id || 0);

  if (fallbackId > 0 && fallbackId !== Number(selectedClanId || 0)) {
    setSelectedClanId(fallbackId);
  }

  return fallback;
}

export async function listCommunityMeetings(params: {
  clan_id: number;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/community-meetings${buildQuery({
      clan_id: params.clan_id,
      limit: params.limit ?? 5,
    })}`,
    "GET"
  );
}

export async function listCommunityNotices(params: {
  clan_id?: number;
  limit?: number;
  scope?: "selected" | "my_communities";
}): Promise<any> {
  return httpJson(
    `/community-notices${buildQuery({
      clan_id: params.clan_id,
      limit: params.limit ?? 10,
      scope: params.scope,
    })}`,
    "GET"
  );
}

export async function createCommunityNotice(payload: {
  clan_id: number;
  body: string;
  expiry_policy?: "standard" | "urgent" | "event" | "pinned";
  expires_at?: string;
  availability_enabled?: boolean;
  public_qr_enabled?: boolean;
  full_body?: string | null;
  attachment_url?: string | null;
  attachment_label?: string | null;
  attachment_kind?: "link" | "video" | "poster" | "document" | null;
  poll_question?: string | null;
  poll_options?: string[] | null;
  poll_selection_mode?: "single" | "multiple";
  poll_audience?: "members" | "public_link";
  notice_mode?: "notice" | "market_need_pulse";
}): Promise<any> {
  return httpJson("/community-notices", "POST", payload);
}

export type CommunityNoticeVoiceMetadata = {
  voice_attachment_id?: number | null;
  voice_duration_seconds?: number | null;
  voice_deleted_at?: string | null;
  voice_speaker_name?: string | null;
  voice_speaker_gmfn_id?: string | null;
  voice_can_delete?: boolean;
};

export async function createCommunityNoticeVoice(
  payload: {
    clan_id: number;
    body?: string;
    expiry_policy?: "standard" | "urgent" | "event" | "pinned";
    expires_at?: string;
    availability_enabled?: boolean;
    public_qr_enabled?: boolean;
    full_body?: string | null;
    attachment_url?: string | null;
    attachment_label?: string | null;
    attachment_kind?: "link" | "video" | "poster" | "document" | null;
    poll_question?: string | null;
    poll_options?: string[] | null;
    poll_selection_mode?: "single" | "multiple";
    poll_audience?: "members" | "public_link";
    notice_mode?: "notice" | "market_need_pulse";
  },
  audio: File
): Promise<any> {
  const form = new FormData();
  form.append("payload_json", JSON.stringify(payload));
  form.append("audio", audio, audio.name || "community-announcement-voice.webm");
  return httpMultipart("/community-notices/voice", form);
}

export async function fetchCommunityNoticeVoiceBlob(
  attachmentId: number,
  publicAccess: boolean
): Promise<Blob> {
  const headers: Record<string, string> = { Accept: "audio/*" };
  if (!publicAccess) {
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const scope = publicAccess ? "public" : "protected";
  const response = await fetchWithTimeout(
    buildUrl(
      `/community-notices/voice/${scope}/${encodeURIComponent(String(attachmentId))}`
    ),
    { method: "GET", headers },
    DEFAULT_MULTIPART_TIMEOUT_MS
  );
  if (!response.ok) {
    throw new HttpStatusError(response.status, await parseError(response));
  }
  return response.blob();
}

export async function deleteCommunityNoticeVoice(
  attachmentId: number
): Promise<{
  attachment_id: number;
  status: "deleted" | "already_deleted";
  deleted_at: string;
}> {
  return httpJson(
    `/community-notices/voice/${encodeURIComponent(String(attachmentId))}/delete`,
    "POST",
    { confirmation: "DELETE VOICE NOTE" }
  );
}

export async function listCommunityNoticeReviewQueue(params: {
  clan_id: number;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/community-notices/review-queue${buildQuery({
      clan_id: params.clan_id,
      limit: params.limit ?? 10,
    })}`,
    "GET"
  );
}

export async function decideCommunityNoticeReviewSubmission(
  submissionEventId: number | string,
  payload: {
    clan_id: number;
    decision: "approve" | "reject";
    reviewer_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-notices/review-queue/${encodeURIComponent(String(submissionEventId))}/decision`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}
export async function listCommunityNoticeAcknowledgements(
  noticeEventId: number | string,
  params: { clan_id: number }
): Promise<any> {
  return httpJson(
    `/community-notices/${encodeURIComponent(String(noticeEventId))}/acknowledgements${buildQuery({
      clan_id: params.clan_id,
    })}`,
    "GET"
  );
}
export async function listCommunityNoticePollRollCall(
  noticeEventId: number | string,
  params: { clan_id: number }
): Promise<any> {
  return httpJson(
    `/community-notices/${encodeURIComponent(String(noticeEventId))}/poll-roll-call${buildQuery({
      clan_id: params.clan_id,
    })}`,
    "GET"
  );
}
export async function acknowledgeCommunityNotice(
  noticeEventId: number | string,
  payload: { clan_id: number }
): Promise<any> {
  return httpJson(
    `/community-notices/${encodeURIComponent(String(noticeEventId))}/acknowledgements`,
    "POST",
    payload
  );
}

export async function recordCommunityNoticeAvailability(
  noticeEventId: number | string,
  payload: { clan_id: number; response: "yes" | "maybe" | "no" }
): Promise<any> {
  return httpJson(
    `/community-notices/${encodeURIComponent(String(noticeEventId))}/availability`,
    "POST",
    payload
  );
}
export async function recordCommunityNoticePollResponse(
  noticeEventId: number | string,
  payload: { clan_id: number; option?: string; options?: string[] }
): Promise<any> {
  return httpJson(
    `/community-notices/${encodeURIComponent(String(noticeEventId))}/poll-response`,
    "POST",
    payload
  );
}
export async function recordPublicCommunityNoticePollResponse(
  publicCode: string,
  payload: {
    response_token: string;
    option?: string;
    options?: string[];
  }
): Promise<any> {
  return httpJson(
    `/community-notices/public/${encodeURIComponent(publicCode)}/poll-response`,
    "POST",
    payload
  );
}
export async function recordCommunityMeetingInterest(
  meetingId: number | string,
  payload: {
    clan_id: number;
    response: "yes" | "maybe" | "no";
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-meetings/${encodeURIComponent(String(meetingId))}/interest`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}
export async function updateCommunityNoticeSettings(
  clanId: number,
  payload: { posting_policy: "members" | "admins" }
): Promise<any> {
  return httpJson(
    `/community-notices/settings${buildQuery({ clan_id: clanId })}`,
    "PATCH",
    payload
  );
}

export async function listCommunityDomainNotices(
  communityDomainId: number | string,
  params: { limit?: number } = {}
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/notices${buildQuery({
      limit: params.limit ?? 5,
    })}`,
    "GET"
  );
}

export async function createCommunityDomainNotice(
  communityDomainId: number | string,
  payload: {
    body: string;
    expiry_policy?: "standard" | "urgent" | "event" | "pinned";
    expires_at?: string;
    public_qr_enabled?: boolean;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(String(communityDomainId))}/notices`,
    "POST",
    payload
  );
}

export async function getPublicCommunityNotice(publicCode: number | string): Promise<any> {
  return httpJson(
    `/community-notices/public/${encodeURIComponent(String(publicCode))}`,
    "GET",
    undefined,
    { includeAuth: false }
  );
}

export async function getPublicCommunityDomainNotice(publicCode: number | string): Promise<any> {
  return httpJson(
    `/community-domains/public/notices/${encodeURIComponent(String(publicCode))}`,
    "GET",
    undefined,
    { includeAuth: false }
  );
}

export async function listCommunityDomainNoticeAcknowledgements(
  communityDomainId: number | string,
  noticeEventId: number | string
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/notices/${encodeURIComponent(String(noticeEventId))}/acknowledgements`,
    "GET"
  );
}

export async function acknowledgeCommunityDomainNotice(
  communityDomainId: number | string,
  noticeEventId: number | string,
  payload: { note?: string | null } = {}
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/notices/${encodeURIComponent(String(noticeEventId))}/acknowledgements`,
    "POST",
    payload
  );
}
export type CommunityDomainAttendanceMethod = "qr" | "rotating_qr" | "short_code" | "bluetooth_proximity" | "staff_scan";

export async function listCommunityDomainAttendanceSessions(
  communityDomainId: number | string,
  params: { limit?: number } = {}
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/attendance-sessions${buildQuery({
      limit: params.limit ?? 10,
    })}`,
    "GET"
  );
}

export async function createCommunityDomainAttendanceSession(
  communityDomainId: number | string,
  payload: {
    programme_label: string;
    scheduled_at?: string | null;
    community_node_id?: number | null;
    method?: CommunityDomainAttendanceMethod;
    window_minutes?: number;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(String(communityDomainId))}/attendance-sessions`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function recordAdminCommunityDomainAttendanceCheckin(
  communityDomainId: number | string,
  attendanceSessionEventId: number | string,
  payload: {
    subject_user_id: number | string;
    method?: CommunityDomainAttendanceMethod;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/attendance-sessions/${encodeURIComponent(
      String(attendanceSessionEventId)
    )}/admin-check-ins`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function recordAdminCommunityDomainAttendanceCardCheckin(
  communityDomainId: number | string,
  attendanceSessionEventId: number | string,
  payload: {
    card_code: string;
    method?: CommunityDomainAttendanceMethod;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/attendance-sessions/${encodeURIComponent(
      String(attendanceSessionEventId)
    )}/admin-card-check-ins`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}
export async function listCommunityDomainAttendanceParentNotificationLogs(
  communityDomainId: number | string,
  attendanceSessionEventId: number | string,
  params: { limit?: number } = {}
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/attendance-sessions/${encodeURIComponent(
      String(attendanceSessionEventId)
    )}/parent-notification-logs${buildQuery({ limit: params.limit ?? 50 })}`,
    "GET"
  );
}

export async function createCommunityDomainAttendanceParentNotificationLog(
  communityDomainId: number | string,
  attendanceSessionEventId: number | string,
  payload: {
    subject_user_id: number | string;
    channel?: "gsn" | "whatsapp" | "email" | "sms" | "phone" | "paper" | "manual" | string;
    delivery_status?: "prepared" | "sent_outside_gsn" | "acknowledged_by_parent" | "failed" | "not_sent" | string;
    destination_reference_status?: string;
    destination_reference_label?: string | null;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/attendance-sessions/${encodeURIComponent(
      String(attendanceSessionEventId)
    )}/parent-notification-logs`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function listCommunityDomainSchoolGuardianContacts(
  communityDomainId: number | string,
  params: { subject_user_id?: number | string; limit?: number } = {}
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/school-roster/guardian-contacts${buildQuery({
      subject_user_id: params.subject_user_id || undefined,
      limit: params.limit ?? 50,
    })}`,
    "GET"
  );
}

export async function createCommunityDomainSchoolGuardianContact(
  communityDomainId: number | string,
  subjectUserId: number | string,
  payload: {
    guardian_label?: string;
    relationship?: string;
    channel?: string;
    destination_reference_status?: string;
    destination_reference_label?: string | null;
    contact_status?: string;
    consent_basis?: string;
    notification_scope?: string;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/school-roster/${encodeURIComponent(String(subjectUserId))}/guardian-contacts`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function listCommunityDomainSchoolFeeExpectedPayments(
  communityDomainId: number | string,
  params: { status?: string; limit?: number } = {}
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/school-fees/expected-payments${buildQuery({
      status: params.status || undefined,
      limit: params.limit ?? 50,
    })}`,
    "GET"
  );
}

export async function createCommunityDomainSchoolFeeExpectedPayment(
  communityDomainId: number | string,
  payload: {
    subject_user_id: number | string;
    amount: string | number;
    currency?: string;
    term_label?: string;
    fee_label?: string;
    due_at?: string | null;
    campus_label?: string | null;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/school-fees/expected-payments`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function bulkOpenCommunityDomainSchoolFeeExpectedPayments(
  communityDomainId: number | string,
  payload: {
    amount: string | number;
    currency?: string;
    term_label?: string;
    fee_label?: string;
    due_at?: string | null;
    campus_label?: string | null;
    note?: string | null;
    max_members?: number;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/school-fees/expected-payments/bulk-open-missing`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function createCommunityDomainSchoolFeePaymentProofLog(
  communityDomainId: number | string,
  expectedPaymentId: number | string,
  payload: {
    proof_source?: string;
    proof_status?: string;
    proof_reference?: string | null;
    amount_reported?: string | number | null;
    received_at?: string | null;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/school-fees/expected-payments/${encodeURIComponent(
      String(expectedPaymentId)
    )}/proof-logs`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function getPublicCommunityDomainAttendanceSession(publicCode: number | string): Promise<any> {
  return httpJson(
    `/community-domains/public/attendance-sessions/${encodeURIComponent(String(publicCode))}`,
    "GET",
    undefined,
    { includeAuth: false }
  );
}

export async function recordPublicCommunityDomainAttendanceCheckin(
  publicCode: number | string,
  payload: {
    method?: CommunityDomainAttendanceMethod;
    note?: string | null;
  } = {}
): Promise<any> {
  return httpJson(
    `/community-domains/public/attendance-sessions/${encodeURIComponent(String(publicCode))}/check-ins`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export type CommunityDomainResponseSourceKind =
  | "meeting"
  | "church_service"
  | "programme"
  | "workshop"
  | "announcement"
  | "demand_box"
  | "other";

export type CommunityDomainResponseType =
  | "question"
  | "comment"
  | "need_request"
  | "pastoral_follow_up"
  | "suggestion"
  | "concern"
  | "testimony_benefit"
  | "meeting_feedback"
  | "other";

export async function listCommunityDomainResponseChannels(
  communityDomainId: number | string,
  params: { limit?: number } = {}
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(
      String(communityDomainId)
    )}/response-channels${buildQuery({
      limit: params.limit ?? 10,
    })}`,
    "GET"
  );
}

export async function createCommunityDomainResponseChannel(
  communityDomainId: number | string,
  payload: {
    title: string;
    source_kind?: CommunityDomainResponseSourceKind;
    prompt?: string | null;
    related_label?: string | null;
    related_public_code?: string | null;
    community_node_id?: number | null;
    window_days?: number;
    allow_private_follow_up?: boolean;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/${encodeURIComponent(String(communityDomainId))}/response-channels`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function getPublicCommunityDomainResponseChannel(publicCode: number | string): Promise<any> {
  return httpJson(
    `/community-domains/public/response-channels/${encodeURIComponent(String(publicCode))}`,
    "GET",
    undefined,
    { includeAuth: false }
  );
}

export async function recordPublicCommunityDomainResponse(
  publicCode: number | string,
  payload: {
    response_type: CommunityDomainResponseType;
    body: string;
    wants_private_follow_up?: boolean;
    preferred_follow_up_channel?: "gsn" | "whatsapp" | "phone" | "none";
  }
): Promise<any> {
  return httpJson(
    `/community-domains/public/response-channels/${encodeURIComponent(String(publicCode))}/responses`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}
function normalizeVisibleMyClans(rows: any[]): any[] {
  if (!Array.isArray(rows)) return [];

  const realRows = rows.filter((row: any) => {
    const name = String(row?.name ?? row?.clan_name ?? "").trim().toLowerCase();
    return name !== "default clan" && name !== "gmfn default clan";
  });

  return realRows;
}

export async function createClan(payload: {
  name: string;
  description?: string | null;
  country?: string | null;
  marketplace_name?: string | null;
  marketplace_description?: string | null;
}): Promise<any> {
  return httpJson("/clans/", "POST", payload);
}

export async function selectClan(clanId: number): Promise<any> {
  setSelectedClanId(clanId);
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/select`,
    "POST"
  );
}

export async function devBootstrapClan(): Promise<any> {
  return httpJson("/clans/dev/bootstrap", "POST");
}

export async function getClanInviteLink(
  clanId: number,
  params: { qr_policy_key?: string | null } = {}
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/invite-link${buildQuery({
      qr_policy_key: params.qr_policy_key,
    })}`,
    "GET",
    undefined,
    { header_clan_id: clanId }
  );
}

export type ClanInviteRelationshipEvidencePayload = {
  evidence_source?: string | null;
  invitation_context?: string | null;
  relationship_type?: string | null;
  known_duration?: string | null;
  confidence_level?: string | null;
  relationship_context?: string | null;
  first_circle_role?: string | null;
  first_circle_ready_count?: number | null;
  first_circle_selected_count?: number | null;
};

export async function createClanInvite(
  clanId: number,
  payload?: {
    relationship_evidence?: ClanInviteRelationshipEvidencePayload | null;
    qr_policy_key?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/invite`,
    "POST",
    payload,
    { header_clan_id: clanId }
  );
}

export type ClanQrPreApprovalPayload = {
  display_name?: string | null;
  phone_e164?: string | null;
  email?: string | null;
  gmfn_id?: string | null;
  approval_note?: string | null;
};

export async function listClanQrPreApprovals(clanId: number): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/qr-preapprovals`,
    "GET",
    undefined,
    { header_clan_id: clanId }
  );
}

export async function createClanQrPreApproval(
  clanId: number,
  payload: ClanQrPreApprovalPayload
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/qr-preapprovals`,
    "POST",
    payload,
    { header_clan_id: clanId }
  );
}

export async function bulkCreateClanQrPreApprovals(
  clanId: number,
  entries: ClanQrPreApprovalPayload[]
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/qr-preapprovals/bulk`,
    "POST",
    { entries },
    { header_clan_id: clanId }
  );
}

export async function updateClanQrPreApprovalStatus(
  clanId: number,
  preapprovalId: number,
  status: "active" | "inactive"
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/qr-preapprovals/${encodeURIComponent(
      String(preapprovalId)
    )}`,
    "PATCH",
    { status },
    { header_clan_id: clanId }
  );
}
export async function listClanMembers(
  clanId: number,
  params?: { limit?: number }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/members${buildQuery({
      limit: params?.limit,
    })}`,
    "GET",
    undefined,
    { header_clan_id: clanId }
  );
}
export async function submitJoinRequest(
  payload: {
    invite_code: string;
    existing_gmfn_id?: string | null;
    first_name?: string | null;
    surname?: string | null;
    phone_e164?: string | null;
    country?: string | null;
    date_of_birth?: string | null;
    birth_country?: string | null;
    birth_place?: string | null;
    country_of_origin?: string | null;
    residential_area?: string | null;
    business_name?: string | null;
    note?: string | null;
    rules_accepted?: boolean | null;
    governance_preset_key_acknowledged?: string | null;
    commerce_profile?: {
      capabilities?: Array<{
        description: string;
        role_code?: string;
        availability_status?: string;
        coverage_scope_type?: string;
      }>;
      recurring_needs?: Array<{
        title: string;
        description?: string | null;
        category?: string | null;
        area?: string | null;
        cadence?: string | null;
        seeking_suppliers?: boolean;
      }>;
      demand_opportunity_alerts_enabled?: boolean;
    };
  },
  options?: { includeAuth?: boolean }
): Promise<any> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  const tok = options?.includeAuth === false ? null : getAccessToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;

  const res = await fetchWithTimeout(
    buildUrl("/clans/join-requests"),
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    },
    DEFAULT_JSON_TIMEOUT_MS
  );

  if (res.ok) {
    if (res.status === 204) return null;
    return readJsonOrTextSafe(res);
  }

  const parsed = await readJsonOrTextSafe(res);
  const detail =
    parsed && typeof parsed === "object" ? (parsed as any).detail ?? null : null;

  if (
    res.status === 409 &&
    detail &&
    typeof detail === "object"
  ) {
    const code = String((detail as any).code || "").trim().toLowerCase();
    if (/_request_exists$/.test(code)) {
      return {
        ok: false,
        existing_request: true,
        existing_pending_request: code === "pending_request_exists",
        request_id: (detail as any).request_id,
        status: (detail as any).status,
        community_id: (detail as any).community_id,
        community_code: (detail as any).community_code,
        community_name: (detail as any).community_name,
        marketplace_name: (detail as any).marketplace_name,
        submitted_at: (detail as any).submitted_at,
        pending_status_path: (detail as any).pending_status_path,
        approval_path: (detail as any).approval_path,
        activation_path: (detail as any).activation_path,
        activation_link: (detail as any).activation_link,
        activation_delivery_status: (detail as any).activation_delivery_status,
        activation_delivered_at: (detail as any).activation_delivered_at,
        activation_required: (detail as any).activation_required,
        existing_identity: (detail as any).existing_identity,
        identity_reused: (detail as any).identity_reused,
        result_channel: (detail as any).result_channel,
        result_path: (detail as any).result_path,
        gmfn_id: (detail as any).gmfn_id,
        message:
          String((detail as any).message || "").trim() ||
          "A previous join request already exists for this invite.",
      };
    }
  }

  const message =
    parsed && typeof parsed === "object"
      ? typeof (parsed as any).detail === "string"
        ? String((parsed as any).detail)
        : typeof (parsed as any).message === "string"
          ? String((parsed as any).message)
          : await parseError(
              new Response(JSON.stringify(parsed), { status: res.status })
            )
      : await parseError(
          new Response(typeof parsed === "string" ? parsed : "", {
            status: res.status,
          })
        );

  throw new HttpStatusError(res.status, message || `HTTP ${res.status}`);
}

export async function getJoinInvitePreview(
  code: string,
  options?: {
    community_code?: string | null;
    qr_policy?: string | null;
    entry_policy?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/clans/join-invite/preview${buildQuery({
      code,
      community_code: options?.community_code ?? undefined,
      qr_policy: options?.qr_policy ?? undefined,
      entry_policy: options?.entry_policy ?? undefined,
    })}`,
    "GET",
    undefined,
    { quiet: true }
  );
}

export async function getJoinInviteRequestStatus(
  code: string,
  phone_e164: string,
  options?: {
    community_code?: string | null;
    qr_policy?: string | null;
    entry_policy?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/clans/join-invite/request-status${buildQuery({
      code,
      phone_e164,
      community_code: options?.community_code ?? undefined,
      qr_policy: options?.qr_policy ?? undefined,
      entry_policy: options?.entry_policy ?? undefined,
    })}`,
    "GET",
    undefined,
    { quiet: true }
  );
}

export async function listJoinRequests(clanId: number): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/join-requests`,
    "GET",
    undefined,
    { header_clan_id: clanId }
  );
}

export async function getJoinRequestStatus(requestId: number | string): Promise<any> {
  return httpJson(
    `/clans/join-requests/${encodeURIComponent(String(requestId))}/status`,
    "GET"
  );
}

export async function getInvitePreview(code: string): Promise<any> {
  return httpJson(
    `/invites/preview/${encodeURIComponent(String(code))}`,
    "GET"
  );
}

export async function voteJoinRequest(
  clanId: number,
  joinRequestId: number,
  vote: "approve" | "reject" | "neutral",
  reason?: { reason_code?: string | null; reason_text?: string | null }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/join-requests/${encodeURIComponent(
      String(joinRequestId)
    )}/vote`,
    "POST",
    {
      vote,
      reason_code: String(reason?.reason_code || "").trim() || `${vote}_reason`,
      reason_text: String(reason?.reason_text || "").trim() || undefined,
    },
    { header_clan_id: clanId }
  );
}

/* =========================
   LOANS / POOL
   ========================= */

export async function listMyLoans(options?: {
  clan_id?: number | null;
}): Promise<any> {
  const requestOptions =
    options && Object.prototype.hasOwnProperty.call(options, "clan_id")
      ? { header_clan_id: options.clan_id ?? null }
      : undefined;

  return cachedStartupSectionRead(
    startupSectionCacheKey("listMyLoans", {
      clan_id: requestOptions?.header_clan_id ?? "implicit",
    }),
    () => httpJson("/loans", "GET", undefined, requestOptions)
  );
}

export async function getLoan(loanId: number): Promise<any> {
  return httpJson(`/loans/${encodeURIComponent(String(loanId))}`, "GET");
}

export async function getLoanSummary(loanId: number): Promise<any> {
  return httpJson(
    `/loans/${encodeURIComponent(String(loanId))}/summary`,
    "GET"
  );
}

export async function repayLoan(
  loanId: number,
  payload: { amount: string; currency?: string | null; note?: string | null }
): Promise<any> {
  return httpJson(
    `/loans/${encodeURIComponent(String(loanId))}/repayments`,
    "POST",
    payload
  );
}

export async function createRepaymentClaim(
  loanId: number,
  payload: { payment_reference: string; note?: string | null }
): Promise<any> {
  return httpJson(
    `/loans/${encodeURIComponent(String(loanId))}/repayment-claim`,
    "POST",
    {
      payment_reference: String(payload.payment_reference || "").trim(),
      note: String(payload.note || "").trim() || undefined,
    }
  );
}

export async function createLoanRequest(payload: {
  clan_id?: number | null;
  amount: string;
  currency?: string | null;
  duration_days?: number | null;
  repayment_cadence?: string | null;
  purpose?: string | null;
  note?: string | null;
}): Promise<any> {
  const effectiveClanId =
    payload?.clan_id === undefined ? getSelectedClanId() : payload?.clan_id;

  const cleaned: Record<string, any> = {
    amount: String(payload?.amount ?? "").trim(),
  };

  const clanId = Number(effectiveClanId || 0);
  const currency = String(payload?.currency || "").trim();
  const durationDays = Number(payload?.duration_days || 0);
  const repaymentCadence = String(payload?.repayment_cadence || "").trim();
  const purpose = String(payload?.purpose || "").trim();
  const note = String(payload?.note || "").trim();

  if (!cleaned.amount) {
    throw new Error("amount is required");
  }

  if (clanId > 0) {
    cleaned.clan_id = clanId;
    cleaned.community_id = clanId;
  }

  if (currency) {
    cleaned.currency = currency;
  }

  if (durationDays > 0) {
    cleaned.duration_days = durationDays;
    cleaned.term_days = durationDays;
    cleaned.duration = durationDays;
  }

  if (repaymentCadence) {
    cleaned.repayment_cadence = repaymentCadence;
    cleaned.cadence = repaymentCadence;
  }

  if (purpose) {
    cleaned.purpose = purpose;
    cleaned.title = purpose;
  }

  if (note) {
    cleaned.note = note;
  }

  const options =
    payload && Object.prototype.hasOwnProperty.call(payload, "clan_id")
      ? { header_clan_id: payload.clan_id ?? null }
      : undefined;

  return httpJsonPaths(
    [
      "/loans",
      "/loans/request",
      "/loan-requests",
      "/support/loans",
      "/support/loan-requests",
    ],
    "POST",
    cleaned,
    options
  );
}

export async function requestLoanGuarantor(payload: {
  loan_id: number;
  guarantor_user_id?: number | null;
  guarantor_gmfn_id?: string | null;
  note?: string | null;
}): Promise<any> {
  const loanId = Number(payload?.loan_id || 0);
  const guarantorUserId = Number(payload?.guarantor_user_id || 0);
  const guarantorGmfnId = String(payload?.guarantor_gmfn_id || "").trim();
  const note = String(payload?.note || "").trim();

  if (!loanId) {
    throw new Error("loan_id is required");
  }

  if (!guarantorUserId && !guarantorGmfnId) {
    throw new Error("supporter user id or GSN id is required");
  }

  const cleaned: Record<string, any> = {
    loan_id: loanId,
  };

  if (guarantorUserId > 0) {
    cleaned.guarantor_user_id = guarantorUserId;
    cleaned.user_id = guarantorUserId;
  }

  if (guarantorGmfnId) {
    cleaned.guarantor_gmfn_id = guarantorGmfnId;
    cleaned.gmfn_id = guarantorGmfnId;
  }

  if (note) {
    cleaned.note = note;
  }

  return httpJsonPaths(
    [
      `/loans/${encodeURIComponent(String(loanId))}/guarantors`,
      `/loans/${encodeURIComponent(String(loanId))}/guarantors/request`,
      `/loans/${encodeURIComponent(String(loanId))}/guarantor-requests`,
      "/loan-guarantor-requests",
      "/guarantor-requests",
    ],
    "POST",
    cleaned
  );
}

export async function getLoanSupportSuggestions(params?: {
  clan_id?: number | null;
  amount?: string | number | null;
  duration_days?: number | null;
  limit?: number;
}): Promise<any> {
  const effectiveClanId =
    params?.clan_id === undefined ? getSelectedClanId() : params?.clan_id;

  const durationDays = Number(params?.duration_days || 0);

  const query = buildQuery({
    clan_id: effectiveClanId ?? undefined,
    community_id: effectiveClanId ?? undefined,
    amount:
      params?.amount == null || String(params.amount).trim() === ""
        ? undefined
        : params.amount,
    duration_days: durationDays > 0 ? durationDays : undefined,
    term_days: durationDays > 0 ? durationDays : undefined,
    limit: params?.limit ?? 8,
  });

  return httpJsonPaths(
    [
      `/loans/suggestions${query}`,
      `/loan-suggestions${query}`,
      `/support/suggestions${query}`,
      `/support/loans/suggestions${query}`,
    ],
    "GET"
  );
}

export async function getPoolMe(
  currency: string = "NGN",
  limit: number = 20,
  options?: {
    clan_id?: number | null;
  }
): Promise<any> {
  const requestOptions =
    options && Object.prototype.hasOwnProperty.call(options, "clan_id")
      ? { header_clan_id: options.clan_id ?? null }
      : undefined;

  return httpJson(
    `/pool/me${buildQuery({ currency, limit })}`,
    "GET",
    undefined,
    requestOptions
  );
}

export async function getPoolMeSummary(
  currency: string = "NGN",
  options?: { include_all_currencies?: boolean }
): Promise<any> {
  return httpJson(
    `/pool/me/summary${buildQuery({
      currency,
      include_all_currencies: options?.include_all_currencies || undefined,
    })}`,
    "GET"
  );
}

export async function createPoolInstruction(payload: {
  clan_id: number;
  amount: string;
  currency?: string;
}): Promise<any> {
  return httpJson(
    "/payment-instructions/pool",
    "POST",
    {
      clan_id: payload.clan_id,
      amount: payload.amount,
      currency: payload.currency || "NGN",
    },
    { header_clan_id: payload.clan_id }
  );
}

export async function createLoanInstruction(payload: {
  clan_id: number;
  loan_id: number;
  amount: string;
  currency?: string;
}): Promise<any> {
  return httpJson(
    "/payment-instructions/loan",
    "POST",
    {
      clan_id: payload.clan_id,
      loan_id: payload.loan_id,
      amount: payload.amount,
      currency: payload.currency || "NGN",
    },
    { header_clan_id: payload.clan_id }
  );
}

export async function getLoanWithdrawalInstruction(
  loanId: number
): Promise<any> {
  return httpJson(
    `/withdrawal-instructions/loan/${encodeURIComponent(String(loanId))}`,
    "GET"
  );
}

export async function addLoanGuarantorRequest(payload: {
  loan_id: number;
  guarantor_user_id: number;
  pledge_amount: string;
  clan_id?: number | null;
}): Promise<any> {
  const loanId = Number(payload?.loan_id || 0);
  const guarantorUserId = Number(payload?.guarantor_user_id || 0);
  const pledgeAmount = String(payload?.pledge_amount ?? "").trim();

  if (!loanId) {
    throw new Error("loan_id is required");
  }

  if (!guarantorUserId) {
    throw new Error("supporter user id is required");
  }

  if (!pledgeAmount) {
    throw new Error("pledge_amount is required");
  }

  const options =
    payload && Object.prototype.hasOwnProperty.call(payload, "clan_id")
      ? { header_clan_id: payload.clan_id ?? null }
      : undefined;

  return httpJson(
    `/loans/${encodeURIComponent(String(loanId))}/guarantors`,
    "POST",
    {
      guarantor_user_id: guarantorUserId,
      pledge_amount: pledgeAmount,
    },
    options
  );
}

export async function getLoanGuarantorSuggestions(
  loanId: number,
  params?: {
    clan_id?: number | null;
    limit?: number;
  }
): Promise<any> {
  const options =
    params && Object.prototype.hasOwnProperty.call(params, "clan_id")
      ? { header_clan_id: params.clan_id ?? null }
      : undefined;

  const query = buildQuery({
    limit: params?.limit ?? 8,
  });

  return httpJsonPaths(
    [
      `/loans/${encodeURIComponent(String(loanId))}/guarantor-suggestions${query}`,
      `/loans/${encodeURIComponent(String(loanId))}/guarantors/suggestions${query}`,
    ],
    "GET",
    undefined,
    options
  );
}

export type LoanGuarantorRow = {
  id?: number;
  loan_id?: number;
  clan_id?: number;
  guarantor_user_id?: number;
  pledge_amount?: string | number | null;
  status?: string | null;
  responded_at?: string | null;
  is_locked?: boolean;
  locked_amount?: string | number | null;
  released_amount?: string | number | null;
};

export async function getLoanGuarantors(
  loanId: number,
  params?: {
    clan_id?: number | null;
  }
): Promise<{ items: LoanGuarantorRow[]; total: number }> {
  const options =
    params && Object.prototype.hasOwnProperty.call(params, "clan_id")
      ? { header_clan_id: params.clan_id ?? null }
      : undefined;

  return httpJson(
    `/loans/${encodeURIComponent(String(loanId))}/guarantors`,
    "GET",
    undefined,
    options
  );
}

export type LoanGuarantorInboxItem = {
  id?: number;
  loan_id?: number;
  clan_id?: number;
  guarantor_user_id?: number;
  pledge_amount?: string | number | null;
  status?: string | null;
  responded_at?: string | null;
  is_locked?: boolean;
  locked_amount?: string | number | null;
  released_amount?: string | number | null;
};

export async function getLoanGuarantorInbox(params?: {
  clan_id?: number | null;
  status?: string;
  limit?: number;
}): Promise<{ items: LoanGuarantorInboxItem[]; total: number }> {
  const options =
    params && Object.prototype.hasOwnProperty.call(params, "clan_id")
      ? { header_clan_id: params.clan_id ?? null }
      : undefined;

  const requestedStatus = String(params?.status || "").trim().toLowerCase();

  const queryParams = {
    status:
      requestedStatus && requestedStatus !== "all"
        ? requestedStatus
        : undefined,
    limit: params?.limit ?? 50,
  };

  return cachedStartupSectionRead(
    startupSectionCacheKey("getLoanGuarantorInbox", {
      ...queryParams,
      clan_id: options?.header_clan_id ?? "implicit",
    }),
    () =>
      httpJson(
        `/loans/guarantors/inbox${buildQuery(queryParams)}`,
        "GET",
        undefined,
        options
      )
  );
}

export async function getGuarantorInbox(
  status: "pending" | "approved" | "declined" | "all" = "pending",
  limit: number = 50
): Promise<{ items: LoanGuarantorInboxItem[]; total: number }> {
  return getLoanGuarantorInbox({
    clan_id: getSelectedClanId() ?? undefined,
    status: status === "all" ? undefined : status,
    limit,
  });
}

export async function decideLoanGuarantor(
  loanId: number,
  guarantorId: number,
  payload: {
    status: "approved" | "declined";
    clan_id?: number | null;
    reason?: string | null;
    note?: string | null;
  }
): Promise<any> {
  const options =
    payload && Object.prototype.hasOwnProperty.call(payload, "clan_id")
      ? { header_clan_id: payload.clan_id ?? null }
      : undefined;

  return httpJson(
    `/loans/${encodeURIComponent(String(loanId))}/guarantors/${encodeURIComponent(
      String(guarantorId)
    )}`,
    "PATCH",
    {
      status: payload.status,
      reason: payload.reason ?? undefined,
      note: payload.note ?? undefined,
    },
    options
  );
}

export async function cancelLoanRequest(
  loanId: number,
  params?: {
    clan_id?: number | null;
  }
): Promise<any> {
  const options =
    params && Object.prototype.hasOwnProperty.call(params, "clan_id")
      ? { header_clan_id: params.clan_id ?? null }
      : undefined;

  return httpJson(
    `/loans/${encodeURIComponent(String(loanId))}/cancel`,
    "POST",
    undefined,
    options
  );
}

function normalizeWithdrawalDestinationPayload(payload: {
  clan_id?: number | null;
  gmfn_id?: string | null;
  destination_name?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  sort_code?: string | null;
  bank_sort_code?: string | null;
  routing_number?: string | null;
  iban?: string | null;
  swift_bic?: string | null;
  country?: string | null;
  phone_number?: string | null;
  currency?: string | null;
  note?: string | null;
}): Record<string, any> {
  const cleaned: Record<string, any> = {};

  const clanId = Number(payload?.clan_id || 0);
  const gmfnId = String(payload?.gmfn_id || "").trim();
  const destinationName = String(payload?.destination_name || "").trim();
  const bankName = String(payload?.bank_name || "").trim();
  const accountNumber = String(payload?.account_number || "").trim();
  const sortCode = String(
    payload?.sort_code || payload?.bank_sort_code || ""
  ).trim();
  const routingNumber = String(payload?.routing_number || "").trim();
  const iban = String(payload?.iban || "").trim();
  const swiftBic = String(payload?.swift_bic || "").trim();
  const phoneNumber = String(payload?.phone_number || "").trim();
  const country = String(payload?.country || "").trim();
  const currency = String(payload?.currency || "").trim().toUpperCase();
  const note = String(payload?.note || "").trim();

  if (clanId > 0) {
    cleaned.clan_id = clanId;
    cleaned.community_id = clanId;
  }

  if (gmfnId) {
    cleaned.gmfn_id = gmfnId;
  }

  if (destinationName) {
    cleaned.destination_name = destinationName;
    cleaned.account_name = destinationName;
  }

  if (bankName) {
    cleaned.bank_name = bankName;
    cleaned.bank = bankName;
  }

  if (accountNumber) {
    cleaned.account_number = accountNumber;
    cleaned.bank_account_number = accountNumber;
  }

  if (sortCode) {
    cleaned.sort_code = sortCode;
    cleaned.bank_sort_code = sortCode;
  }

  if (routingNumber) cleaned.routing_number = routingNumber;
  if (iban) cleaned.iban = iban;
  if (swiftBic) cleaned.swift_bic = swiftBic;

  if (phoneNumber) {
    cleaned.phone_number = phoneNumber;
    cleaned.phone = phoneNumber;
  }

  if (country) {
    cleaned.country = country;
  }

  if (currency) {
    cleaned.currency = currency;
  }

  if (note) {
    cleaned.note = note;
    cleaned.description = note;
  }

  return cleaned;
}

export async function getMyWithdrawalDestination(params?: {
  clan_id?: number | null;
  gmfn_id?: string | null;
}): Promise<any> {
  const requestOptions =
    params && Object.prototype.hasOwnProperty.call(params, "clan_id")
      ? { header_clan_id: params.clan_id ?? null }
      : undefined;

  const query = buildQuery({
    clan_id: params?.clan_id ?? undefined,
    community_id: params?.clan_id ?? undefined,
    gmfn_id: params?.gmfn_id ?? undefined,
  });

  return httpJsonPaths(
    [
      `/withdrawal-destinations/me${query}`,
      `/withdrawal-destination/me${query}`,
      `/pool/withdrawal-destination${query}`,
      `/pool/payout-destination${query}`,
      `/payment-destinations/me${query}`,
    ],
    "GET",
    undefined,
    requestOptions
  );
}

export async function saveWithdrawalDestination(payload: {
  clan_id?: number | null;
  gmfn_id?: string | null;
  destination_name?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  sort_code?: string | null;
  bank_sort_code?: string | null;
  routing_number?: string | null;
  iban?: string | null;
  swift_bic?: string | null;
  phone_number?: string | null;
  country?: string | null;
  currency?: string | null;
  note?: string | null;
}): Promise<any> {
  const requestOptions =
    payload && Object.prototype.hasOwnProperty.call(payload, "clan_id")
      ? { header_clan_id: payload.clan_id ?? null }
      : undefined;

  const cleaned = normalizeWithdrawalDestinationPayload(payload);

  return httpJsonPaths(
    [
      "/withdrawal-destinations/me",
      "/withdrawal-destination/me",
      "/pool/withdrawal-destination",
      "/pool/payout-destination",
      "/payment-destinations/me",
    ],
    "POST",
    cleaned,
    requestOptions
  );
}

export async function updateWithdrawalDestination(payload: {
  clan_id?: number | null;
  gmfn_id?: string | null;
  destination_name?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  sort_code?: string | null;
  bank_sort_code?: string | null;
  routing_number?: string | null;
  iban?: string | null;
  swift_bic?: string | null;
  phone_number?: string | null;
  country?: string | null;
  currency?: string | null;
  note?: string | null;
}): Promise<any> {
  const requestOptions =
    payload && Object.prototype.hasOwnProperty.call(payload, "clan_id")
      ? { header_clan_id: payload.clan_id ?? null }
      : undefined;

  const cleaned = normalizeWithdrawalDestinationPayload(payload);

  return httpJsonPaths(
    [
      "/withdrawal-destinations/me",
      "/withdrawal-destination/me",
      "/pool/withdrawal-destination",
      "/pool/payout-destination",
      "/payment-destinations/me",
    ],
    "PATCH",
    cleaned,
    requestOptions
  );
}

/* =========================
   TRUST / IDENTITY / NOTIFICATIONS
   ========================= */

export async function getTrustScoreExplained(): Promise<any> {
  return httpJson("/trust/score/explained", "GET");
}

export async function getClanTrustScoreExplained(params?: {
  clan_id?: number | null;
  limit?: number;
  include_global_events?: boolean;
}): Promise<any> {
  const queryParams = {
      limit: params?.limit || 25,
      include_global_events: params?.include_global_events ? true : undefined,
    };
  const options =
    params && Object.prototype.hasOwnProperty.call(params, "clan_id")
      ? { header_clan_id: params.clan_id ?? null }
      : undefined;

  return cachedStartupSectionRead(
    startupSectionCacheKey("getClanTrustScoreExplained", {
      ...queryParams,
      clan_id: options?.header_clan_id ?? "implicit",
    }),
    () =>
      httpJson(
        `/trust/score/explained-clan${buildQuery(queryParams)}`,
        "GET",
        undefined,
        options
      )
  );
}

export async function getMyTrustSlip(params?: { fresh?: boolean }): Promise<any> {
  if (params?.fresh) clearStartupSectionCacheByLabel("getMyTrustSlip");
  return cachedStartupSectionRead(
    startupSectionCacheKey("getMyTrustSlip"),
    () => httpJson("/trust-slips/me", "GET")
  );
}

export async function getMyTrustSlipFeatureSummary(params?: {
  fresh?: boolean;
}): Promise<any> {
  if (params?.fresh) {
    clearStartupSectionCacheByLabel("getMyTrustSlipFeatureSummary");
  }
  return cachedStartupSectionRead(
    startupSectionCacheKey("getMyTrustSlipFeatureSummary"),
    () => httpJson("/trust-slips/me/feature-summary", "GET")
  );
}

export async function reissueMyTrustSlip(params?: {
  reason?: string;
  force?: boolean;
  community_id?: number | string | null;
  clan_id?: number | string | null;
}): Promise<any> {
  const rawSelectedCommunityId = params?.community_id ?? params?.clan_id ?? null;
  const selectedCommunityId = Number(rawSelectedCommunityId ?? 0);
  const hasSelectedCommunityId =
    Number.isFinite(selectedCommunityId) && selectedCommunityId > 0;
  const result = await httpJson("/trust-slips/me/reissue", "POST", {
    reason: params?.reason || "holder_requested_fresh_public_trustslip",
    force: params?.force ?? true,
    community_id: hasSelectedCommunityId ? selectedCommunityId : undefined,
  });
  clearStartupSectionCacheByLabel("getMyTrustSlip");
  return result;
}

export async function getMyTrustSlipDecisionPackAccesses(limit = 12): Promise<any> {
  return httpJson(
    `/trust-slips/me/decision-pack-accesses${buildQuery({ limit })}`,
    "GET"
  );
}
export async function getMyTrustSlipDecisionPackEvidence(
  decisionPack = "community_standing",
  limit = 80
): Promise<any> {
  return httpJson(
    `/trust-slips/me/decision-pack-evidence${buildQuery({
      decision_pack: decisionPack,
      limit,
    })}`,
    "GET"
  );
}
export async function getMyTrustSlipDecisionPackConsentShares(limit = 12): Promise<any> {
  return httpJson(
    `/trust-slips/me/decision-pack-consent-shares${buildQuery({ limit })}`,
    "GET"
  );
}

export async function recordMyTrustSlipDecisionPackConsentShare(params?: {
  decision_pack?: string;
  export_format?: "summary" | "json" | string;
  category_count?: number;
  event_ref_count?: number;
}): Promise<any> {
  return httpJson("/trust-slips/me/decision-pack-consent-shares", "POST", {
    decision_pack: params?.decision_pack || "community_standing",
    export_format: params?.export_format || "summary",
    category_count: params?.category_count ?? 0,
    event_ref_count: params?.event_ref_count ?? 0,
  });
}
export async function createTrustSlipShareInvitation(params?: {
  decision_pack?: string;
  access_scope?: string;
  verification_scope?: string;
  verification_community_id?: number | string | null;
  verification_community_ref?: string | null;
}): Promise<any> {
  return httpJson("/trust-slips/me/share-invitations", "POST", {
    decision_pack: params?.decision_pack || "community_standing",
    access_scope: params?.access_scope || "public_decision_pack",
    verification_scope: params?.verification_scope || params?.access_scope || "public_decision_pack",
    verification_community_id: params?.verification_community_id || undefined,
    verification_community_ref: params?.verification_community_ref || undefined,
  });
}

export async function getTrustSlipShareInvitation(
  shareToken: string,
  level?: "minimal" | "standard" | "detailed"
): Promise<any> {
  return httpJson(
    `/trust-slips/share-invitations/${encodeURIComponent(String(shareToken))}${buildQuery({
      level: level || undefined,
    })}`,
    "GET",
    undefined,
    { includeAuth: false, header_clan_id: null, quiet: true, timeoutMs: TRUSTSLIP_VERIFY_STANDARD_TIMEOUT_MS }
  );
}

export async function verifyTrustSlip(
  code: string,
  level?: "minimal" | "standard" | "detailed"
): Promise<any> {
  const timeoutMs =
    level === "minimal"
      ? TRUSTSLIP_VERIFY_MINIMAL_TIMEOUT_MS
      : level === "detailed"
        ? TRUSTSLIP_VERIFY_DETAILED_TIMEOUT_MS
        : TRUSTSLIP_VERIFY_STANDARD_TIMEOUT_MS;

  return httpJson(
    `/trust-slips/verify/${encodeURIComponent(String(code))}${buildQuery({
      level: level || undefined,
    })}`,
    "GET",
    undefined,
    { includeAuth: false, header_clan_id: null, quiet: true, timeoutMs }
  );
}

export async function getPublicIdentityByGmfnId(gmfnId: string): Promise<any> {
  return httpJson(
    `/trust-slips/public-identity/${encodeURIComponent(String(gmfnId))}`,
    "GET",
    undefined,
    {
      includeAuth: false,
      header_clan_id: null,
      quiet: true,
      timeoutMs: TRUSTSLIP_VERIFY_STANDARD_TIMEOUT_MS,
    }
  );
}

export async function getTrustSlipShareBundle(
  code: string,
  level?: "minimal" | "standard" | "detailed"
): Promise<any> {
  return httpJson(
    `/trust-slips/${encodeURIComponent(String(code))}/share${buildQuery({
      level: level || undefined,
    })}`,
    "GET"
  );
}

export async function requestCommunityConfirmation(payload: {
  trust_slip_code?: string | null;
  subject_user_id?: number | string | null;
  community_id?: number | string | null;
  requester_external_label?: string | null;
  requester_callback_channel?: "sms" | "whatsapp" | "none" | string | null;
  requester_callback_contact?: string | null;
  requester_callback_consent?: boolean | null;
  reason_type?: string | null;
  risk_level?: string | null;
  mode?: "relay" | "instant_pulse" | string | null;
}): Promise<any> {
  return httpJson("/community-confirmations/request", "POST", {
    trust_slip_code: payload.trust_slip_code || undefined,
    subject_user_id: payload.subject_user_id || undefined,
    community_id: payload.community_id || undefined,
    requester_external_label: payload.requester_external_label || undefined,
    requester_callback_channel: payload.requester_callback_channel || undefined,
    requester_callback_contact: payload.requester_callback_contact || undefined,
    requester_callback_consent: Boolean(payload.requester_callback_consent),
    reason_type: payload.reason_type || "merchant_trust_check",
    risk_level: payload.risk_level || "low",
    mode: payload.mode || "instant_pulse",
  });
}

export async function getPublicCommunityConfirmation(
  publicToken: string
): Promise<any> {
  return httpJson(
    `/community-confirmations/public/${encodeURIComponent(String(publicToken))}`,
    "GET",
    undefined,
    { includeAuth: false, header_clan_id: null, quiet: true }
  );
}

export type PublicVerificationLevel = "minimal" | "standard";

export async function getPublicCommunityVerification(
  communityKey: string | number,
  level: PublicVerificationLevel = "standard"
): Promise<any> {
  const timeoutMs =
    level === "minimal"
      ? PUBLIC_VERIFY_MINIMAL_TIMEOUT_MS
      : PUBLIC_VERIFY_STANDARD_TIMEOUT_MS;

  return httpJson(
    `/verify/community/${encodeURIComponent(String(communityKey))}${buildQuery({
      level: level === "minimal" ? level : undefined,
    })}`,
    "GET",
    undefined,
    { includeAuth: false, header_clan_id: null, quiet: true, timeoutMs }
  );
}

export async function getPublicCommunityMemberVerification(
  communityKey: string | number,
  memberKey: string | number,
  level: PublicVerificationLevel = "standard"
): Promise<any> {
  const timeoutMs =
    level === "minimal"
      ? PUBLIC_VERIFY_MINIMAL_TIMEOUT_MS
      : PUBLIC_VERIFY_STANDARD_TIMEOUT_MS;

  return httpJson(
    `/verify/community/${encodeURIComponent(String(communityKey))}/member/${encodeURIComponent(
      String(memberKey)
    )}${buildQuery({ level: level === "minimal" ? level : undefined })}`,
    "GET",
    undefined,
    { includeAuth: false, header_clan_id: null, quiet: true, timeoutMs }
  );
}

export async function requestPublicCommunityVerificationConfirmation(
  communityKey: string | number,
  payload: {
    requester_external_label?: string | null;
  } = {}
): Promise<any> {
  return httpJson(
    `/verify/community/${encodeURIComponent(String(communityKey))}/confirmation-request`,
    "POST",
    {
      requester_external_label: payload.requester_external_label || undefined,
    }
  );
}

export type CommunityDomainDraftPayload = {
  domain_name: string;
  display_name: string;
  domain_type?: string | null;
  template_key?: string | null;
  country?: string | null;
  state?: string | null;
  public_profile?: string | null;
  setup_preferences?: Record<string, boolean> | null;
};

export type CommunityDomainCollectionInstructionPayload = {
  collection_type?: string | null;
  collection_mode?: string | null;
  purpose_label: string;
  amount_label?: string | null;
  currency?: string | null;
  external_payment_url?: string | null;
  receiving_account_label?: string | null;
  visibility_scope?: string | null;
  approval_status?: string | null;
  note?: string | null;
};

export type CommunityDomainNodePayload = {
  parent_node_id?: number | string | null;
  name: string;
  node_type?: string | null;
  node_kind?: string | null;
  description?: string | null;
  sort_order?: number | string | null;
  visibility_policy?: string | null;
  inherits_parent_policy?: boolean | null;
  status?: string | null;
};

export type CommunityDomainMembershipPayload = {
  user_id: number | string;
  role?: string | null;
  title?: string | null;
  status?: string | null;
};

export type CommunityDomainMembershipStatusPayload = {
  status: string;
  status_note?: string | null;
};

export type CommunityDomainMembershipRequestPayload = {
  request_note?: string | null;
  title?: string | null;
};

export type CommunityDomainPolicyPayload = {
  policy_key: string;
  action_key: string;
  community_node_id?: number | string | null;
  scope_type?: string | null;
  review_mode?: string | null;
  required_role?: string | null;
  status?: string | null;
  policy_summary?: string | null;
  config?: Record<string, any> | null;
};

export type CommunityDomainGovernancePackageLockPayload = {
  package_summary?: string | null;
};

export type CommunityDomainActionReviewPayload = {
  policy_id?: number | string | null;
  community_node_id?: number | string | null;
  action_key: string;
  subject_user_id?: number | string | null;
  target_type?: string | null;
  target_id?: string | number | null;
  request_note?: string | null;
  payload?: Record<string, any> | null;
};

export type CommunityDomainActionReviewRevisionPayload = {
  subject_user_id?: number | string | null;
  target_type?: string | null;
  target_id?: string | number | null;
  request_note?: string | null;
  payload?: Record<string, any> | null;
};

export type CommunityDomainReviewDecision =
  | "approve"
  | "reject"
  | "needs_changes"
  | "recuse";

export type CommunityDomainReviewDecisionPayload = {
  decision: CommunityDomainReviewDecision;
  decision_note?: string | null;
};

export type CommunityDomainReviewEvidencePayload = {
  evidence_type?: string | null;
  title: string;
  description?: string | null;
  file_name?: string | null;
  content_type?: string | null;
  storage_key?: string | null;
  external_reference?: string | null;
  checksum?: string | null;
};

function communityDomainPath(
  communityDomainId: number | string,
  suffix: string = ""
): string {
  const base = `/community-domains/${encodeURIComponent(String(communityDomainId))}`;
  return suffix ? `${base}${suffix}` : base;
}

function communityDomainNodePath(
  communityDomainId: number | string,
  communityNodeId: number | string,
  suffix: string = ""
): string {
  return `${communityDomainPath(
    communityDomainId,
    `/nodes/${encodeURIComponent(String(communityNodeId))}`
  )}${suffix}`;
}

function communityDomainReviewPath(
  communityDomainId: number | string,
  reviewId: number | string,
  suffix: string = ""
): string {
  return `${communityDomainPath(
    communityDomainId,
    `/action-reviews/${encodeURIComponent(String(reviewId))}`
  )}${suffix}`;
}

export async function checkCommunityDomainAvailability(
  domainName: string
): Promise<any> {
  return httpJson(
    `/community-domains/availability${buildQuery({ domain_name: domainName })}`,
    "GET"
  );
}

export async function listCommunityDomainTemplates(): Promise<any> {
  return httpJson("/community-domains/templates", "GET");
}

export async function getCommunityDomainTemplateOperatingBlueprint(
  templateKey: string
): Promise<any> {
  return httpJson(
    `/community-domains/templates/${encodeURIComponent(templateKey)}/operating-blueprint`,
    "GET"
  );
}

export async function createCommunityDomainDraft(
  payload: CommunityDomainDraftPayload
): Promise<any> {
  return httpJson("/community-domains/drafts", "POST", {
    domain_name: payload.domain_name,
    display_name: payload.display_name,
    domain_type: payload.domain_type || undefined,
    template_key: payload.template_key || undefined,
    country: payload.country || undefined,
    state: payload.state || undefined,
    public_profile: payload.public_profile || undefined,
    setup_preferences: payload.setup_preferences || undefined,
  });
}

export async function updateCommunityDomainProfile(
  communityDomainId: number | string,
  payload: CommunityDomainDraftPayload
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/profile"), "PATCH", {
    domain_name: payload.domain_name,
    display_name: payload.display_name,
    domain_type: payload.domain_type || undefined,
    template_key: payload.template_key || undefined,
    country: payload.country || undefined,
    state: payload.state || undefined,
    public_profile: payload.public_profile || undefined,
    setup_preferences: payload.setup_preferences || undefined,
  });
}

export async function getCommunityDomainInviteTemplate(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/invite-template"), "GET");
}

export async function updateCommunityDomainInviteTemplate(
  communityDomainId: number | string,
  payload: {
    message: string;
    group_type?: string | null;
    inviter_name?: string | null;
  }
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/invite-template"),
    "PATCH",
    {
      message: payload.message,
      group_type: payload.group_type || undefined,
      inviter_name: payload.inviter_name || undefined,
    }
  );
}

export async function createCommunityDomainPackageQuote(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/package-quote"), "POST");
}

export async function createCommunityDomainPaymentInstruction(
  communityDomainId: number | string,
  payload: {
    clan_id: number;
    amount: string | number;
    currency?: string;
    billing_cycle?: string;
    quote_note?: string;
    settlement_country?: string;
  }
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/payment-instruction"),
    "POST",
    payload,
    { header_clan_id: payload.clan_id }
  );
}

export async function listCommunityDomainCollectionInstructions(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/collection-instructions"),
    "GET"
  );
}

export async function createCommunityDomainCollectionInstruction(
  communityDomainId: number | string,
  payload: CommunityDomainCollectionInstructionPayload
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/collection-instructions"),
    "POST",
    {
      collection_type: payload.collection_type || undefined,
      collection_mode: payload.collection_mode || undefined,
      purpose_label: payload.purpose_label,
      amount_label: payload.amount_label || undefined,
      currency: payload.currency || undefined,
      external_payment_url: payload.external_payment_url || undefined,
      receiving_account_label: payload.receiving_account_label || undefined,
      visibility_scope: payload.visibility_scope || undefined,
      approval_status: payload.approval_status || undefined,
      note: payload.note || undefined,
    }
  );
}

export async function getPublicCommunityDomainCollectionInstruction(
  publicCode: string
): Promise<any> {
  return httpJson(
    `/community-domains/public/collection-instructions/${encodeURIComponent(
      String(publicCode)
    )}`,
    "GET",
    undefined,
    { includeAuth: false }
  );
}

export async function getCommunityDomainSetupEvidence(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/setup-evidence"), "GET");
}

export async function submitCommunityDomainSetupEvidence(
  communityDomainId: number | string,
  payload: {
    evidence_type?: string;
    title: string;
    description?: string;
    external_reference?: string;
    file?: File | null;
  }
): Promise<any> {
  const form = new FormData();
  form.set("evidence_type", payload.evidence_type || "authority_document");
  form.set("title", payload.title);
  if (payload.description) form.set("description", payload.description);
  if (payload.external_reference) {
    form.set("external_reference", payload.external_reference);
  }
  if (payload.file) form.set("file", payload.file);
  return httpMultipart(
    communityDomainPath(communityDomainId, "/setup-evidence"),
    form
  );
}

export async function delegateCommunityDomainSetupEditor(
  communityDomainId: number | string,
  payload: {
    subject: string;
    action?: "appoint" | "revoke" | "request";
    title?: string;
    note?: string;
  }
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/setup-editor"), "POST", {
    subject: payload.subject,
    action: payload.action || "appoint",
    title: payload.title || undefined,
    note: payload.note || undefined,
  });
}

export async function listMyCommunityDomains(): Promise<any> {
  return httpJson("/community-domains/my", "GET");
}

export async function lookupCommunityDomainByName(domainName: string): Promise<any> {
  return httpJson(
    `/community-domains/lookup${buildQuery({ domain_name: domainName })}`,
    "GET"
  );
}

export async function getCommunityDomain(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId), "GET");
}

export async function getCommunityDomainDashboard(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/dashboard"), "GET");
}

export async function getCommunityDomainOperatingMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/operating-map"), "GET");
}

export async function getCommunityDomainTemplateFit(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/template-fit"), "GET");
}

export async function getCommunityDomainSetupPlan(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/setup-plan"), "GET");
}

export async function getCommunityDomainCapacityPlan(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/capacity-plan"), "GET");
}

export async function getCommunityDomainRolloutPlan(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/rollout-plan"), "GET");
}

export async function getCommunityDomainRolloutTree(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/rollout-tree"), "GET");
}

export async function getCommunityDomainNodeAutonomyMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-autonomy-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeEconomicMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-economic-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeActivityMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-activity-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeTrustMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-trust-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeParticipationMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-participation-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeServiceMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-service-map"),
    "GET"
  );
}

export async function getCommunityDomainNodePrivacyMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-privacy-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeAnalyticsMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-analytics-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeDomainBoundaryMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-domain-boundary-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeEvidenceAuthorityMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-evidence-authority-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeCommunicationMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-communication-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeVaultMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-vault-map"),
    "GET"
  );
}

export async function getCommunityDomainNodeScheduledActivityMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-scheduled-activity-map"),
    "GET"
  );
}

export async function getCommunityDomainNodePaidActivityMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/node-paid-activity-map"),
    "GET"
  );
}

export async function getCommunityDomainGovernanceCoverage(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/governance-coverage"),
    "GET"
  );
}

export async function getCommunityDomainPeriodSummary(
  communityDomainId: number | string,
  params: {
    period_start?: string | null;
    period_end?: string | null;
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
    visibility_mode?: "admin_only" | "director_safe" | "sponsor_safe" | "public_safe";
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/period-summary")}${buildQuery({
      period_start: params.period_start || undefined,
      period_end: params.period_end || undefined,
      community_node_id: params.community_node_id || undefined,
      include_descendants:
        params.include_descendants == null ? undefined : params.include_descendants,
      visibility_mode: params.visibility_mode || undefined,
    })}`,
    "GET"
  );
}

export async function getCommunityDomainActivityCatalogue(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/activity-catalogue"), "GET");
}

export async function listCommunityDomainActivities(
  communityDomainId: number | string,
  params: {
    period_start?: string | null;
    period_end?: string | null;
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
    limit?: number | string | null;
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/activities")}${buildQuery({
      period_start: params.period_start || undefined,
      period_end: params.period_end || undefined,
      community_node_id: params.community_node_id || undefined,
      include_descendants:
        params.include_descendants == null ? undefined : params.include_descendants,
      limit: params.limit || undefined,
    })}`,
    "GET"
  );
}

export async function listCommunityDomainActivityFollowUps(
  communityDomainId: number | string,
  params: {
    due_on_or_before?: string | null;
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
    limit?: number | string | null;
    scan_limit?: number | string | null;
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/activities/follow-ups")}${buildQuery({
      due_on_or_before: params.due_on_or_before || undefined,
      community_node_id: params.community_node_id || undefined,
      include_descendants:
        params.include_descendants == null ? undefined : params.include_descendants,
      limit: params.limit || undefined,
      scan_limit: params.scan_limit || undefined,
    })}`,
    "GET"
  );
}

export async function recordCommunityDomainActivity(
  communityDomainId: number | string,
  payload: {
    subject_user_id: number | string;
    community_node_id?: number | string | null;
    activity_type: string;
    activity_label?: string | null;
    quantity?: string | number | null;
    measurement_unit?: string | null;
    occurred_at?: string | null;
    evidence_strength?: string | null;
    visibility?: "admin_only" | "director_safe" | "sponsor_safe" | "public_safe";
    note?: string | null;
    evidence_reference?: string | null;
    baseline_value?: string | null;
    after_value?: string | null;
    follow_up_due_at?: string | null;
  }
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/activities"), "POST", {
    subject_user_id: Number(payload.subject_user_id),
    community_node_id: payload.community_node_id
      ? Number(payload.community_node_id)
      : undefined,
    activity_type: payload.activity_type,
    activity_label: payload.activity_label || undefined,
    quantity: payload.quantity ?? undefined,
    measurement_unit: payload.measurement_unit || undefined,
    occurred_at: payload.occurred_at || undefined,
    evidence_strength: payload.evidence_strength || undefined,
    visibility: payload.visibility || undefined,
    note: payload.note || undefined,
    evidence_reference: payload.evidence_reference || undefined,
    baseline_value: payload.baseline_value || undefined,
    after_value: payload.after_value || undefined,
    follow_up_due_at: payload.follow_up_due_at || undefined,
  });
}

export async function listCommunityDomainBeneficiaryOutcomes(
  communityDomainId: number | string,
  params: {
    period_start?: string | null;
    period_end?: string | null;
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
    limit?: number | string | null;
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/beneficiary-outcomes")}${buildQuery({
      period_start: params.period_start || undefined,
      period_end: params.period_end || undefined,
      community_node_id: params.community_node_id || undefined,
      include_descendants:
        params.include_descendants == null ? undefined : params.include_descendants,
      limit: params.limit || undefined,
    })}`,
    "GET"
  );
}

export async function recordCommunityDomainBeneficiaryOutcome(
  communityDomainId: number | string,
  payload: {
    subject_user_id: number | string;
    community_node_id?: number | string | null;
    programme_label?: string | null;
    outcome_indicator: string;
    baseline_value: string;
    after_value: string;
    support_received?: string | null;
    follow_up_state?: string | null;
    outcome_state?: string | null;
    beneficiary_confirmation?: string | null;
    admin_confirmation?: string | null;
    challenge_status?: string | null;
    occurred_at?: string | null;
    follow_up_due_at?: string | null;
    evidence_strength?: string | null;
    visibility?: "admin_only" | "director_safe" | "sponsor_safe" | "public_safe";
    note?: string | null;
    evidence_reference?: string | null;
  }
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/beneficiary-outcomes"),
    "POST",
    {
      subject_user_id: Number(payload.subject_user_id),
      community_node_id: payload.community_node_id
        ? Number(payload.community_node_id)
        : undefined,
      programme_label: payload.programme_label || undefined,
      outcome_indicator: payload.outcome_indicator,
      baseline_value: payload.baseline_value,
      after_value: payload.after_value,
      support_received: payload.support_received || undefined,
      follow_up_state: payload.follow_up_state || undefined,
      outcome_state: payload.outcome_state || undefined,
      beneficiary_confirmation: payload.beneficiary_confirmation || undefined,
      admin_confirmation: payload.admin_confirmation || undefined,
      challenge_status: payload.challenge_status || undefined,
      occurred_at: payload.occurred_at || undefined,
      follow_up_due_at: payload.follow_up_due_at || undefined,
      evidence_strength: payload.evidence_strength || undefined,
      visibility: payload.visibility || undefined,
      note: payload.note || undefined,
      evidence_reference: payload.evidence_reference || undefined,
    }
  );
}

export async function getCommunityDomainSponsorSummary(
  communityDomainId: number | string,
  params: {
    period_start?: string | null;
    period_end?: string | null;
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/sponsor-summary")}${buildQuery({
      period_start: params.period_start || undefined,
      period_end: params.period_end || undefined,
      community_node_id: params.community_node_id || undefined,
      include_descendants:
        params.include_descendants == null ? undefined : params.include_descendants,
    })}`,
    "GET"
  );
}
export type CommunityDomainValueReportAudience = "director_admin" | "sponsor_safe" | "church_memory";

export async function downloadCommunityDomainValueReportPdf(
  communityDomainId: number | string,
  params: {
    period_start?: string | null;
    period_end?: string | null;
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
    audience?: CommunityDomainValueReportAudience | null;
  } = {}
): Promise<Blob> {
  const headers: Record<string, string> = { Accept: "application/pdf" };
  const tok = getAccessToken();
  if (tok) headers.Authorization = `Bearer ${tok}`;

  const res = await fetchWithTimeout(
    buildUrl(
      `${communityDomainPath(communityDomainId, "/community-value-report.pdf")}${buildQuery({
        period_start: params.period_start || undefined,
        period_end: params.period_end || undefined,
        community_node_id: params.community_node_id || undefined,
        include_descendants:
          params.include_descendants == null ? undefined : params.include_descendants,
        audience: params.audience || undefined,
      })}`
    ),
    {
      method: "GET",
      headers,
      cache: "no-store",
    },
    DEFAULT_JSON_TIMEOUT_MS
  );

  if (!res.ok) throw new HttpStatusError(res.status, await parseError(res));
  return res.blob();
}

export async function createCommunityDomainOutcomeConfirmationLink(
  communityDomainId: number | string,
  outcomeEventId: number | string,
  payload: {
    responder_type?: string | null;
    expires_in_days?: number | string | null;
    note?: string | null;
  } = {}
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/beneficiary-outcomes/${outcomeEventId}/confirmation-links`
    ),
    "POST",
    {
      responder_type: payload.responder_type || undefined,
      expires_in_days: payload.expires_in_days
        ? Number(payload.expires_in_days)
        : undefined,
      note: payload.note || undefined,
    }
  );
}

export async function recordCommunityDomainOutcomeConfirmationDeliveryReceipt(
  communityDomainId: number | string,
  outcomeEventId: number | string,
  deliveryEventId: number | string,
  payload: {
    channel: string;
    delivery_status?: string | null;
    consent_basis?: string | null;
    recipient_label?: string | null;
    delivered_at?: string | null;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/beneficiary-outcomes/${outcomeEventId}/confirmation-deliveries/${deliveryEventId}/receipts`
    ),
    "POST",
    {
      channel: payload.channel,
      delivery_status: payload.delivery_status || undefined,
      consent_basis: payload.consent_basis || undefined,
      recipient_label: payload.recipient_label || undefined,
      delivered_at: payload.delivered_at || undefined,
      note: payload.note || undefined,
    }
  );
}

export async function correctCommunityDomainOutcomeConfirmationDeliveryReceipt(
  communityDomainId: number | string,
  outcomeEventId: number | string,
  deliveryEventId: number | string,
  receiptEventId: number | string,
  payload: {
    decision?: string | null;
    correction_note?: string | null;
    corrected_delivery_status?: string | null;
    corrected_channel?: string | null;
    corrected_consent_basis?: string | null;
  } = {}
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/beneficiary-outcomes/${outcomeEventId}/confirmation-deliveries/${deliveryEventId}/receipts/${receiptEventId}/corrections`
    ),
    "POST",
    {
      decision: payload.decision || undefined,
      correction_note: payload.correction_note || undefined,
      corrected_delivery_status: payload.corrected_delivery_status || undefined,
      corrected_channel: payload.corrected_channel || undefined,
      corrected_consent_basis: payload.corrected_consent_basis || undefined,
    }
  );
}

export async function recordCommunityDomainOutcomeContactConsent(
  communityDomainId: number | string,
  outcomeEventId: number | string,
  payload: {
    channel: string;
    destination_reference_status?: string | null;
    destination_reference_label?: string | null;
    consent_basis?: string | null;
    consent_scope?: string | null;
    consent_recorded_at?: string | null;
    evidence_reference?: string | null;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/beneficiary-outcomes/${outcomeEventId}/contact-consent-records`
    ),
    "POST",
    {
      channel: payload.channel,
      destination_reference_status:
        payload.destination_reference_status || undefined,
      destination_reference_label:
        payload.destination_reference_label || undefined,
      consent_basis: payload.consent_basis || undefined,
      consent_scope: payload.consent_scope || undefined,
      consent_recorded_at: payload.consent_recorded_at || undefined,
      evidence_reference: payload.evidence_reference || undefined,
      note: payload.note || undefined,
    }
  );
}

export async function withdrawCommunityDomainOutcomeContactConsent(
  communityDomainId: number | string,
  outcomeEventId: number | string,
  contactConsentEventId: number | string,
  payload: {
    withdrawal_reason?: string | null;
    withdrawn_at?: string | null;
    replacement_required?: boolean | null;
    note?: string | null;
  } = {}
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/beneficiary-outcomes/${outcomeEventId}/contact-consent-records/${contactConsentEventId}/withdrawals`
    ),
    "POST",
    {
      withdrawal_reason: payload.withdrawal_reason || undefined,
      withdrawn_at: payload.withdrawn_at || undefined,
      replacement_required:
        payload.replacement_required == null
          ? undefined
          : Boolean(payload.replacement_required),
      note: payload.note || undefined,
    }
  );
}

export async function attemptCommunityDomainOutcomeConfirmationProviderSend(
  communityDomainId: number | string,
  outcomeEventId: number | string,
  deliveryEventId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/beneficiary-outcomes/${outcomeEventId}/confirmation-deliveries/${deliveryEventId}/provider-send-attempts`
    ),
    "POST"
  );
}

export async function listCommunityDomainOutcomeCorrectionReviews(
  communityDomainId: number | string,
  params: {
    outcome_event_id?: number | string | null;
    period_start?: string | null;
    period_end?: string | null;
    limit?: number | string | null;
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(
      communityDomainId,
      "/beneficiary-outcomes/correction-reviews"
    )}${buildQuery({
      outcome_event_id: params.outcome_event_id || undefined,
      period_start: params.period_start || undefined,
      period_end: params.period_end || undefined,
      limit: params.limit || undefined,
    })}`,
    "GET"
  );
}

export async function reviewCommunityDomainOutcomeCorrection(
  communityDomainId: number | string,
  outcomeEventId: number | string,
  payload: {
    confirmation_response_event_id?: number | string | null;
    decision: string;
    review_note?: string | null;
    corrected_outcome_state?: string | null;
    corrected_after_value?: string | null;
    corrected_support_received?: string | null;
    corrected_beneficiary_confirmation?: string | null;
  }
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/beneficiary-outcomes/${outcomeEventId}/correction-reviews`
    ),
    "POST",
    {
      confirmation_response_event_id: payload.confirmation_response_event_id
        ? Number(payload.confirmation_response_event_id)
        : undefined,
      decision: payload.decision,
      review_note: payload.review_note || undefined,
      corrected_outcome_state: payload.corrected_outcome_state || undefined,
      corrected_after_value: payload.corrected_after_value || undefined,
      corrected_support_received: payload.corrected_support_received || undefined,
      corrected_beneficiary_confirmation:
        payload.corrected_beneficiary_confirmation || undefined,
    }
  );
}

export async function getPublicBeneficiaryOutcomeConfirmation(
  publicToken: string
): Promise<any> {
  return httpJson(
    `/community-domains/public/beneficiary-outcome-confirmations/${encodeURIComponent(
      String(publicToken)
    )}`,
    "GET",
    undefined,
    { includeAuth: false }
  );
}

export async function respondPublicBeneficiaryOutcomeConfirmation(
  publicToken: string,
  payload: {
    response_type: string;
    responder_name?: string | null;
    note?: string | null;
    correction_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-domains/public/beneficiary-outcome-confirmations/${encodeURIComponent(
      String(publicToken)
    )}/responses`,
    "POST",
    {
      response_type: payload.response_type,
      responder_name: payload.responder_name || undefined,
      note: payload.note || undefined,
      correction_note: payload.correction_note || undefined,
    },
    { includeAuth: false }
  );
}

export async function getCommunityDomainAnalytics(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/analytics"), "GET");
}

export async function getCommunityDomainEvidenceMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/evidence-map"), "GET");
}

export async function getCommunityDomainEvidenceRecordReadiness(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/evidence-record-readiness"),
    "GET"
  );
}

export async function getCommunityDomainEvidenceReleaseReadiness(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/evidence-release-readiness"),
    "GET"
  );
}

export async function getCommunityDomainTrustRelayReadiness(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/trust-relay-readiness"),
    "GET"
  );
}

export async function getCommunityDomainNotificationScopeReadiness(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/notification-scope-readiness"),
    "GET"
  );
}

export async function getCommunityDomainTrustMobility(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/trust-mobility"),
    "GET"
  );
}

export async function getCommunityDomainSubscriptionLifecycle(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/subscription-lifecycle"),
    "GET"
  );
}

export async function getCommunityDomainSocialBridge(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/social-bridge"), "GET");
}

export async function getCommunityDomainAffiliationReadiness(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/affiliation-readiness"),
    "GET"
  );
}

export async function getCommunityDomainInstitutionalProfile(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/institutional-profile"),
    "GET"
  );
}

export async function getCommunityDomainDelegationMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/delegation-map"), "GET");
}

export async function getCommunityDomainIdentityContext(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/identity-context"), "GET");
}

export async function getCommunityDomainActivityMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/activity-map"), "GET");
}

export async function getCommunityDomainActivityGroupReadiness(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/activity-group-readiness"),
    "GET"
  );
}

export async function getCommunityDomainMemberVerificationMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/member-verification-map"),
    "GET"
  );
}

export async function getCommunityDomainNetworkExchangeMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/network-exchange-map"),
    "GET"
  );
}

export async function getCommunityDomainRecordPrivacyMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/record-privacy-map"),
    "GET"
  );
}

export async function getCommunityDomainConfigurationMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/configuration-map"),
    "GET"
  );
}

export async function getCommunityDomainComplianceMap(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/compliance-map"),
    "GET"
  );
}

export async function getCommunityDomainAppealReadiness(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/appeal-readiness"),
    "GET"
  );
}

export async function listCommunityDomainServiceSettings(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/service-settings"), "GET");
}

export async function getCommunityDomainModuleScopeReadiness(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/module-scope-readiness"),
    "GET"
  );
}

export async function getCommunityDomainEconomicParticipation(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/economic-participation"),
    "GET"
  );
}

export async function getCommunityDomainNetworkPresence(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/network-presence"),
    "GET"
  );
}

export async function listCommunityDomainRoles(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/roles"), "GET");
}

export async function getCommunityDomainGovernanceModel(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/governance-model"), "GET");
}

export async function getCommunityDomainReadiness(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/readiness"), "GET");
}

export async function getCommunityDomainVerificationRequirements(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/verification-requirements"),
    "GET"
  );
}

export async function getCommunityDomainActivationRequirements(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/activation-requirements"),
    "GET"
  );
}

export async function listCommunityDomainNodes(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/nodes"), "GET");
}

export async function listCommunityDomainNodeTree(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/nodes/tree"), "GET");
}

export async function getCommunityDomainNodeOperatingSummary(
  communityDomainId: number | string,
  communityNodeId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/nodes/${encodeURIComponent(String(communityNodeId))}/operating-summary`
    ),
    "GET"
  );
}

export async function createCommunityDomainNode(
  communityDomainId: number | string,
  payload: CommunityDomainNodePayload
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/nodes"), "POST", {
    parent_node_id: payload.parent_node_id || undefined,
    name: payload.name,
    node_type: payload.node_type || undefined,
    node_kind: payload.node_kind || undefined,
    description: payload.description || undefined,
    sort_order: payload.sort_order ?? undefined,
    visibility_policy: payload.visibility_policy || undefined,
    inherits_parent_policy:
      payload.inherits_parent_policy == null
        ? undefined
        : Boolean(payload.inherits_parent_policy),
    status: payload.status || undefined,
  });
}

export async function getCommunityDomainNodeStatusImpact(
  communityDomainId: number | string,
  communityNodeId: number | string
): Promise<any> {
  return httpJson(
    communityDomainNodePath(communityDomainId, communityNodeId, "/status-impact"),
    "GET"
  );
}

export async function updateCommunityDomainNodeStatus(
  communityDomainId: number | string,
  communityNodeId: number | string,
  payload: { status: string; status_note?: string | null }
): Promise<any> {
  return httpJson(
    communityDomainNodePath(communityDomainId, communityNodeId, "/status"),
    "PATCH",
    {
      status: payload.status,
      status_note: payload.status_note || undefined,
    }
  );
}

export async function listCommunityDomainMembers(
  communityDomainId: number | string
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/members"), "GET");
}

export async function getCommunityDomainMemberPlacementSummary(
  communityDomainId: number | string,
  userId: number | string
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/members/${encodeURIComponent(String(userId))}/placement-summary`
    ),
    "GET"
  );
}

export async function requestCommunityDomainMembership(
  communityDomainId: number | string,
  payload: CommunityDomainMembershipRequestPayload = {}
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/membership-requests"),
    "POST",
    {
      request_note: payload.request_note || undefined,
      title: payload.title || undefined,
    }
  );
}

export async function listMyCommunityDomainMembershipRequests(
  communityDomainId: number | string,
  params: { status?: string | null } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/membership-requests/my")}${buildQuery({
      status: params.status || undefined,
    })}`,
    "GET"
  );
}

export async function upsertCommunityDomainMember(
  communityDomainId: number | string,
  payload: CommunityDomainMembershipPayload
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/members"), "POST", {
    user_id: Number(payload.user_id),
    role: payload.role || undefined,
    title: payload.title || undefined,
    status: payload.status || undefined,
  });
}

export async function updateCommunityDomainMemberStatus(
  communityDomainId: number | string,
  userId: number | string,
  payload: CommunityDomainMembershipStatusPayload
): Promise<any> {
  return httpJson(
    communityDomainPath(
      communityDomainId,
      `/members/${encodeURIComponent(String(userId))}/status`
    ),
    "PATCH",
    {
      status: payload.status,
      status_note: payload.status_note || undefined,
    }
  );
}

export async function deactivateCommunityDomainMember(
  communityDomainId: number | string,
  userId: number | string,
  statusNote?: string | null
): Promise<any> {
  const query = buildQuery({ status_note: statusNote || undefined });
  return httpJson(
    `${communityDomainPath(
      communityDomainId,
      `/members/${encodeURIComponent(String(userId))}`
    )}${query}`,
    "DELETE"
  );
}

export async function listCommunityDomainNodeMembers(
  communityDomainId: number | string,
  communityNodeId: number | string
): Promise<any> {
  return httpJson(
    communityDomainNodePath(communityDomainId, communityNodeId, "/members"),
    "GET"
  );
}

export async function upsertCommunityDomainNodeMember(
  communityDomainId: number | string,
  communityNodeId: number | string,
  payload: CommunityDomainMembershipPayload
): Promise<any> {
  return httpJson(
    communityDomainNodePath(communityDomainId, communityNodeId, "/members"),
    "POST",
    {
      user_id: Number(payload.user_id),
      role: payload.role || undefined,
      title: payload.title || undefined,
      status: payload.status || undefined,
    }
  );
}

export async function listCommunityDomainPolicies(
  communityDomainId: number | string,
  params: { community_node_id?: number | string | null } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/policies")}${buildQuery({
      community_node_id: params.community_node_id || undefined,
    })}`,
    "GET"
  );
}

export async function upsertCommunityDomainPolicy(
  communityDomainId: number | string,
  payload: CommunityDomainPolicyPayload
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/policies"), "POST", {
    policy_key: payload.policy_key,
    action_key: payload.action_key,
    community_node_id: payload.community_node_id || undefined,
    scope_type: payload.scope_type || undefined,
    review_mode: payload.review_mode || undefined,
    required_role: payload.required_role || undefined,
    status: payload.status || undefined,
    policy_summary: payload.policy_summary || undefined,
    config: payload.config || undefined,
  });
}

export async function lockCommunityDomainGovernancePackage(
  communityDomainId: number | string,
  payload: CommunityDomainGovernancePackageLockPayload = {}
): Promise<any> {
  return httpJson(
    communityDomainPath(communityDomainId, "/governance-package/lock"),
    "POST",
    {
      package_summary: payload.package_summary || undefined,
    }
  );
}

export async function listCommunityDomainActionReviews(
  communityDomainId: number | string,
  params: {
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
    user_id?: number | string | null;
    status?: string | null;
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/action-reviews")}${buildQuery({
      community_node_id: params.community_node_id || undefined,
      include_descendants: params.include_descendants ? true : undefined,
      user_id: params.user_id || undefined,
      status: params.status || undefined,
    })}`,
    "GET"
  );
}

export async function createCommunityDomainActionReview(
  communityDomainId: number | string,
  payload: CommunityDomainActionReviewPayload
): Promise<any> {
  return httpJson(communityDomainPath(communityDomainId, "/action-reviews"), "POST", {
    policy_id: payload.policy_id || undefined,
    community_node_id: payload.community_node_id || undefined,
    action_key: payload.action_key,
    subject_user_id: payload.subject_user_id || undefined,
    target_type: payload.target_type || undefined,
    target_id: payload.target_id == null ? undefined : String(payload.target_id),
    request_note: payload.request_note || undefined,
    payload: payload.payload || undefined,
  });
}

export async function listMyCommunityDomainActionReviews(
  communityDomainId: number | string,
  params: { status?: string | null } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/action-reviews/my-requests")}${buildQuery({
      status: params.status || undefined,
    })}`,
    "GET"
  );
}

export async function getCommunityDomainReviewerQueue(
  communityDomainId: number | string,
  params: {
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
    include_decided?: boolean | null;
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/action-reviews/reviewer-queue")}${buildQuery({
      community_node_id: params.community_node_id || undefined,
      include_descendants: params.include_descendants ? true : undefined,
      include_decided: params.include_decided ? true : undefined,
    })}`,
    "GET"
  );
}

export async function getCommunityDomainActionReviewSummary(
  communityDomainId: number | string,
  params: {
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/action-reviews/summary")}${buildQuery({
      community_node_id: params.community_node_id || undefined,
      include_descendants: params.include_descendants ? true : undefined,
    })}`,
    "GET"
  );
}

export async function listCommunityDomainActionReviewActivity(
  communityDomainId: number | string,
  params: {
    community_node_id?: number | string | null;
    include_descendants?: boolean | null;
    status?: string | null;
    event_type?: string | null;
    limit?: number | string | null;
  } = {}
): Promise<any> {
  return httpJson(
    `${communityDomainPath(communityDomainId, "/action-reviews/activity")}${buildQuery({
      community_node_id: params.community_node_id || undefined,
      include_descendants: params.include_descendants ? true : undefined,
      status: params.status || undefined,
      event_type: params.event_type || undefined,
      limit: params.limit || undefined,
    })}`,
    "GET"
  );
}

export async function getCommunityDomainActionReview(
  communityDomainId: number | string,
  reviewId: number | string
): Promise<any> {
  return httpJson(communityDomainReviewPath(communityDomainId, reviewId), "GET");
}

export async function decideCommunityDomainActionReview(
  communityDomainId: number | string,
  reviewId: number | string,
  payload: CommunityDomainReviewDecisionPayload
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/decision"),
    "POST",
    {
      decision: payload.decision,
      decision_note: payload.decision_note || undefined,
    }
  );
}

export async function cancelCommunityDomainActionReview(
  communityDomainId: number | string,
  reviewId: number | string,
  payload: { cancel_note?: string | null } = {}
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/cancel"),
    "POST",
    {
      cancel_note: payload.cancel_note || undefined,
    }
  );
}

export async function reviseCommunityDomainActionReview(
  communityDomainId: number | string,
  reviewId: number | string,
  payload: CommunityDomainActionReviewRevisionPayload
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/revision"),
    "POST",
    {
      subject_user_id: payload.subject_user_id || undefined,
      target_type: payload.target_type || undefined,
      target_id: payload.target_id == null ? undefined : String(payload.target_id),
      request_note: payload.request_note || undefined,
      payload: payload.payload || undefined,
    }
  );
}

export async function applyCommunityDomainActionReview(
  communityDomainId: number | string,
  reviewId: number | string
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/apply"),
    "POST"
  );
}

export async function getCommunityDomainActionReviewLineage(
  communityDomainId: number | string,
  reviewId: number | string
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/lineage"),
    "GET"
  );
}

export async function getCommunityDomainActionReviewActivity(
  communityDomainId: number | string,
  reviewId: number | string
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/activity"),
    "GET"
  );
}

export async function listCommunityDomainActionReviewComments(
  communityDomainId: number | string,
  reviewId: number | string
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/comments"),
    "GET"
  );
}

export async function addCommunityDomainActionReviewComment(
  communityDomainId: number | string,
  reviewId: number | string,
  payload: { body: string }
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/comments"),
    "POST",
    { body: payload.body }
  );
}

export async function listCommunityDomainActionReviewEvidence(
  communityDomainId: number | string,
  reviewId: number | string
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/evidence"),
    "GET"
  );
}

export async function addCommunityDomainActionReviewEvidence(
  communityDomainId: number | string,
  reviewId: number | string,
  payload: CommunityDomainReviewEvidencePayload
): Promise<any> {
  return httpJson(
    communityDomainReviewPath(communityDomainId, reviewId, "/evidence"),
    "POST",
    {
      evidence_type: payload.evidence_type || undefined,
      title: payload.title,
      description: payload.description || undefined,
      file_name: payload.file_name || undefined,
      content_type: payload.content_type || undefined,
      storage_key: payload.storage_key || undefined,
      external_reference: payload.external_reference || undefined,
      checksum: payload.checksum || undefined,
    }
  );
}

export async function getCommunityDomainAffiliations(
  communityId: number | string
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/domain-affiliations`,
    "GET",
    undefined,
    { header_clan_id: Number(communityId) || undefined }
  );
}

export async function requestCommunityDomainAffiliation(
  affiliateCommunityId: number | string,
  payload: {
    parent_community_key: string;
    request_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(affiliateCommunityId))}/domain-affiliation-requests`,
    "POST",
    {
      parent_community_key: payload.parent_community_key,
      request_note: payload.request_note || undefined,
    },
    { header_clan_id: Number(affiliateCommunityId) || undefined }
  );
}

export async function decideCommunityDomainAffiliation(
  parentCommunityId: number | string,
  affiliationId: number | string,
  payload: {
    decision: "approve" | "reject" | "revoke";
    decision_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(
      String(parentCommunityId)
    )}/domain-affiliation-requests/${encodeURIComponent(String(affiliationId))}/decision`,
    "POST",
    {
      decision: payload.decision,
      decision_note: payload.decision_note || undefined,
    },
    { header_clan_id: Number(parentCommunityId) || undefined }
  );
}

export type CommunityExternalRegistrationEvidencePayload = {
  registration_type?: string | null;
  registration_reference?: string | null;
  registered_name?: string | null;
  issuing_body?: string | null;
  note?: string | null;
};

export async function listCommunityExternalRegistrationEvidence(
  communityId: number | string,
  limit?: number
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/external-registration-records${buildQuery({
      limit: limit || undefined,
    })}`,
    "GET",
    undefined,
    { header_clan_id: Number(communityId) || undefined }
  );
}

export async function recordCommunityExternalRegistrationEvidence(
  communityId: number | string,
  payload: CommunityExternalRegistrationEvidencePayload
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/external-registration-records`,
    "POST",
    {
      registration_type: payload.registration_type || undefined,
      registration_reference: payload.registration_reference || undefined,
      registered_name: payload.registered_name || undefined,
      issuing_body: payload.issuing_body || undefined,
      note: payload.note || undefined,
    },
    { header_clan_id: Number(communityId) || undefined }
  );
}

export async function getCommunityMemberVerificationSummary(
  communityId: number | string,
  subjectUserId: number | string
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/member-verifications/summary${buildQuery({
      subject_user_id: subjectUserId,
    })}`,
    "GET",
    undefined,
    { header_clan_id: Number(communityId) || undefined }
  );
}

export async function recordCommunityMemberVerification(
  communityId: number | string,
  payload: {
    subject_user_id: number | string;
    claim_label?: string | null;
    verification_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/member-verifications`,
    "POST",
    {
      subject_user_id: Number(payload.subject_user_id),
      claim_label: payload.claim_label || undefined,
      verification_note: payload.verification_note || undefined,
    },
    { header_clan_id: Number(communityId) || undefined }
  );
}

export async function withdrawCommunityMemberVerification(
  communityId: number | string,
  verificationId: number | string,
  payload: {
    reason?: string | null;
  } = {}
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(
      String(communityId)
    )}/member-verifications/${encodeURIComponent(String(verificationId))}/withdraw`,
    "POST",
    {
      reason: payload.reason || undefined,
    },
    { header_clan_id: Number(communityId) || undefined }
  );
}

export async function createCommunityMemberVerificationRequest(
  communityId: number | string,
  payload: {
    verifier_user_id: number | string;
    claim_label?: string | null;
    request_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/member-verification-requests`,
    "POST",
    {
      verifier_user_id: Number(payload.verifier_user_id),
      claim_label: payload.claim_label || undefined,
      request_note: payload.request_note || undefined,
    },
    { header_clan_id: Number(communityId) || undefined }
  );
}

export async function getCommunityMemberVerificationRequest(
  communityId: number | string,
  publicToken: string
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(
      String(communityId)
    )}/member-verification-requests/${encodeURIComponent(String(publicToken))}`,
    "GET",
    undefined,
    { header_clan_id: Number(communityId) || undefined }
  );
}

export async function decideCommunityMemberVerificationRequest(
  communityId: number | string,
  publicToken: string,
  payload: {
    decision: "approve" | "decline" | string;
    one_time_code?: string | null;
    response_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(
      String(communityId)
    )}/member-verification-requests/${encodeURIComponent(String(publicToken))}/decision`,
    "POST",
    {
      decision: payload.decision,
      one_time_code: payload.one_time_code || undefined,
      response_note: payload.response_note || undefined,
    },
    { header_clan_id: Number(communityId) || undefined }
  );
}

export async function getCommunityConfirmationInbox(): Promise<any> {
  return httpJson("/community-confirmations/inbox", "GET");
}

export async function getPublicCommunityVerificationTask(payload: {
  request_event_id?: number | string | null;
  community_id?: number | string | null;
}): Promise<any> {
  return httpJson(
    `/community-confirmations/community-verification-task${buildQuery({
      request_event_id: payload.request_event_id || undefined,
      community_id: payload.community_id || undefined,
    })}`,
    "GET"
  );
}

export async function respondToPublicCommunityVerificationTask(
  requestEventId: number | string,
  responseType: "confirm" | "not_sure" | "cannot_confirm"
): Promise<any> {
  return httpJson(
    `/community-confirmations/community-verification-task/${encodeURIComponent(
      String(requestEventId)
    )}/respond`,
    "POST",
    { response_type: responseType }
  );
}

export async function getMyCommunityConfirmationContactSettings(
  communityId?: number | string | null
): Promise<any> {
  return httpJson(
    `/community-confirmations/my-contact-settings${buildQuery({
      community_id: communityId || undefined,
    })}`,
    "GET"
  );
}

export async function updateMyCommunityConfirmationContactSetting(
  communityId: number | string,
  payload: {
    can_receive_relay_requests?: boolean | null;
    can_receive_instant_pulse?: boolean | null;
    opted_out?: boolean | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/my-contact-settings/${encodeURIComponent(String(communityId))}`,
    "PATCH",
    {
      can_receive_relay_requests:
        payload.can_receive_relay_requests === null
          ? undefined
          : payload.can_receive_relay_requests,
      can_receive_instant_pulse:
        payload.can_receive_instant_pulse === null
          ? undefined
          : payload.can_receive_instant_pulse,
      opted_out: payload.opted_out === null ? undefined : payload.opted_out,
    }
  );
}

export async function getCommunityFollowerCount(
  communityId: number | string
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/followers/count`,
    "GET",
    undefined,
    { header_clan_id: null, quiet: true }
  );
}

export async function getCommunityFollowStatus(
  communityId: number | string
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/follow-status`,
    "GET",
    undefined,
    { header_clan_id: null, quiet: true }
  );
}

export async function followCommunity(communityId: number | string): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/follow`,
    "POST",
    {},
    { header_clan_id: null }
  );
}

export async function unfollowCommunity(
  communityId: number | string
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(communityId))}/follow`,
    "DELETE",
    undefined,
    { header_clan_id: null }
  );
}

export async function respondToCommunityConfirmation(
  requestId: number | string,
  payload: {
    response_type: string;
    response_reason?: string | null;
    response_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/${encodeURIComponent(String(requestId))}/respond`,
    "POST",
    payload
  );
}

export async function recordCommunityConfirmationDecision(
  requestId: number | string,
  payload: {
    decision: string;
    amount_band?: string | null;
    issue_reported?: boolean | null;
    settled?: boolean | null;
    decision_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/${encodeURIComponent(String(requestId))}/decision`,
    "POST",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function getCommunityConfirmationDecision(
  requestId: number | string
): Promise<any> {
  return httpJson(
    `/community-confirmations/${encodeURIComponent(String(requestId))}/decision`,
    "GET"
  );
}

export async function updateCommunityConfirmationDecisionStatus(
  decisionId: number | string,
  payload: {
    status: string;
    issue_reported?: boolean | null;
    settled?: boolean | null;
    decision_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/decisions/${encodeURIComponent(String(decisionId))}`,
    "PATCH",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function updateCommunityConfirmationRequestStatus(
  requestId: number | string,
  payload: {
    status: string;
    status_reason?: string | null;
    status_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/${encodeURIComponent(String(requestId))}/status`,
    "PATCH",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function getCommunityConfirmationReviewCase(
  requestId: number | string
): Promise<any> {
  return httpJson(
    `/community-confirmations/${encodeURIComponent(String(requestId))}/review-case`,
    "GET"
  );
}

export async function getCommunityConfirmationReviewCaseInbox(payload?: {
  status?: string | null;
  scope?: string | null;
  sort?: string | null;
  community_id?: number | string | null;
  limit?: number | null;
  offset?: number | null;
}): Promise<any> {
  return httpJson(
    `/community-confirmations/review-cases/inbox${buildQuery({
      status: payload?.status || "open",
      scope: payload?.scope || undefined,
      sort: payload?.sort || undefined,
      community_id: payload?.community_id || undefined,
      limit: payload?.limit || undefined,
      offset: payload?.offset || undefined,
    })}`,
    "GET"
  );
}

export async function scanCommunityConfirmationReviewSlaEvents(payload?: {
  community_id?: number | string | null;
  limit?: number | null;
}): Promise<any> {
  return httpJson(
    `/community-confirmations/review-cases/scan-sla-events${buildQuery({
      community_id: payload?.community_id || undefined,
      limit: payload?.limit || undefined,
    })}`,
    "POST"
  );
}

export async function assignCommunityConfirmationReviewCase(
  reviewCaseId: number | string,
  payload: {
    assigned_to_user_id?: number | string | null;
    assignment_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/review-cases/${encodeURIComponent(String(reviewCaseId))}/assignment`,
    "PATCH",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function getCommunityConfirmationReviewEvidence(
  reviewCaseId: number | string
): Promise<any> {
  return httpJson(
    `/community-confirmations/review-cases/${encodeURIComponent(String(reviewCaseId))}/evidence`,
    "GET"
  );
}

export async function addCommunityConfirmationReviewEvidence(
  reviewCaseId: number | string,
  payload: {
    evidence_type?: string | null;
    title: string;
    body?: string | null;
    external_ref?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/review-cases/${encodeURIComponent(String(reviewCaseId))}/evidence`,
    "POST",
    Object.fromEntries(
      Object.entries({
        evidence_type: payload.evidence_type || "note",
        title: payload.title,
        body: payload.body,
        external_ref: payload.external_ref,
      }).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function updateCommunityConfirmationReviewCase(
  reviewCaseId: number | string,
  payload: {
    status: string;
    resolution?: string | null;
    trust_impact?: string | null;
    resolution_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/review-cases/${encodeURIComponent(String(reviewCaseId))}`,
    "PATCH",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function getCommunityConfirmationSummary(
  communityId: number | string,
  subjectUserId?: number | string | null
): Promise<any> {
  return httpJson(
    `/community-confirmations/community/${encodeURIComponent(String(communityId))}/summary${buildQuery({
      subject_user_id: subjectUserId || undefined,
    })}`,
    "GET"
  );
}

export async function getCommunityConfirmationPolicy(
  communityId: number | string
): Promise<any> {
  return httpJson(
    `/community-confirmations/community/${encodeURIComponent(String(communityId))}/policy`,
    "GET"
  );
}

export async function updateCommunityConfirmationPolicy(
  communityId: number | string,
  payload: {
    relay_enabled?: boolean | null;
    instant_pulse_enabled?: boolean | null;
    minimum_positive_responses?: number | null;
    maximum_relay_contacts?: number | null;
    response_window_seconds?: number | null;
    review_attention_after_hours?: number | null;
    review_overdue_after_hours?: number | null;
    allow_admin_contacts?: boolean | null;
    allow_sponsor_contacts?: boolean | null;
    allow_voting_member_contacts?: boolean | null;
    allow_subject_nominated_contacts?: boolean | null;
    public_confirmation_enabled?: boolean | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/community/${encodeURIComponent(String(communityId))}/policy`,
    "PATCH",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function updateCommunityConfirmationContact(
  communityId: number | string,
  targetUserId: number | string,
  payload: {
    active?: boolean | null;
    can_receive_relay_requests?: boolean | null;
    can_receive_instant_pulse?: boolean | null;
    role_type?: string | null;
    standing_status?: string | null;
    priority_order?: number | null;
  }
): Promise<any> {
  return httpJson(
    `/community-confirmations/community/${encodeURIComponent(String(communityId))}/contacts/${encodeURIComponent(String(targetUserId))}`,
    "PATCH",
    Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== null && value !== undefined)
    )
  );
}

export async function logTrustSlipRelease(
  code: string,
  payload: {
    supplier_name?: string | null;
    supplier_phone?: string | null;
    amount_released?: string | null;
    note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/trust-slips/${encodeURIComponent(String(code))}/release`,
    "POST",
    payload
  );
}

export async function observeIdentityRisk(
  clientFingerprint?: string
): Promise<any> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  const tok = getAccessToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;

  const provided = String(clientFingerprint || "").trim();
  const fallbackFingerprint = (() => {
    try {
      if (typeof navigator === "undefined") return "";
      const language = String((navigator as any)?.language || "").trim();
      const platform = String((navigator as any)?.platform || "").trim();
      const userAgent = String((navigator as any)?.userAgent || "").trim();
      const timezone = detectBrowserTimezone() || "";
      return [language, platform, timezone, userAgent].filter(Boolean).join(" | ");
    } catch {
      return "";
    }
  })();

  const effectiveFingerprint = provided || fallbackFingerprint;
  if (effectiveFingerprint) {
    headers["X-Client-Fingerprint"] = effectiveFingerprint;
  }

  const res = await fetchWithTimeout(
    buildUrl("/identity-risk/observe"),
    {
      method: "POST",
      headers,
    },
    DEFAULT_JSON_TIMEOUT_MS
  );

  if (!res.ok) {
    throw new HttpStatusError(res.status, await parseError(res));
  }

  if (res.status === 204) return null;
  return readJsonOrTextSafe(res);
}

export async function getMyIdentityRisk(): Promise<any> {
  return httpJson("/identity-risk/me", "GET");
}

export async function getMyIdentityRecovery(): Promise<any> {
  return httpJson("/identity-risk/recovery/me", "GET");
}

export async function setupIdentityRecovery(payload: {
  questions: Array<{ prompt: string; answer: string }>;
}): Promise<any> {
  return httpJson("/identity-risk/recovery/setup", "POST", payload);
}

export async function verifyIdentityRecovery(payload: {
  answers: string[];
  operation?: "passkey_management";
}): Promise<any> {
  const result = await httpJson("/identity-risk/recovery/verify", "POST", payload);
  if (payload.operation === "passkey_management" && result?.passkey_reverification_token) {
    try {
      window.sessionStorage.setItem(PASSKEY_REVERIFICATION_KEY, String(result.passkey_reverification_token));
    } catch {
      // The server still enforces the grant; storage failure only requires re-verification.
    }
  }
  return result;
}

export async function getAdminIdentityRisk(limit: number = 100): Promise<any> {
  return httpJson(`/identity-risk/admin${buildQuery({ limit })}`, "GET");
}

export async function getAdminPhoneIdentityLineage(phoneE164: string): Promise<any> {
  return httpJson(
    `/identity-risk/admin/phone-lineage${buildQuery({ phone_e164: phoneE164 })}`,
    "GET"
  );
}

export async function postAdminIdentityReconciliation(payload: {
  canonical_user_id?: number | null;
  canonical_gmfn_id?: string | null;
  duplicate_user_id?: number | null;
  duplicate_gmfn_id?: string | null;
  owner_confirmed?: boolean;
  execute?: boolean;
  reviewer_note?: string | null;
}): Promise<any> {
  return httpJson("/identity-risk/admin/reconcile-duplicate", "POST", payload);
}

export async function postAdminManualRecoveryReset(payload: {
  gmfn_id: string;
  phone_e164?: string | null;
  owner_proof_confirmed: boolean;
  stale_phone_review_confirmed?: boolean;
  reviewer_note: string;
}): Promise<any> {
  return httpJson("/identity-risk/admin/manual-recovery-reset", "POST", payload);
}

export async function getAdminCommunityOwnershipLookup(params: {
  community_name?: string | null;
  owner_query?: string | null;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/admin/community-ownership/lookup${buildQuery({
      community_name: params.community_name || undefined,
      owner_query: params.owner_query || undefined,
      limit: params.limit || 10,
    })}`,
    "GET"
  );
}

export async function postAdminCommunityOwnershipReconciliation(payload: {
  community_name?: string | null;
  clan_id?: number | null;
  entry_verification_id?: number | null;
  owner_user_id?: number | null;
  owner_gmfn_id?: string | null;
  owner_email?: string | null;
  owner_phone_e164?: string | null;
  owner_proof_confirmed?: boolean;
  execute?: boolean;
  reviewer_note?: string | null;
}): Promise<any> {
  return httpJson("/admin/community-ownership/reconcile", "POST", payload);
}

export async function postAdminCommunityStewardSetup(payload: {
  community_name: string;
  description?: string | null;
  marketplace_name?: string | null;
  marketplace_description?: string | null;
  representative_reference?: string | null;
  setup_confirmed?: boolean;
  execute?: boolean;
  reviewer_note?: string | null;
}): Promise<any> {
  return httpJson("/admin/community-steward-setup", "POST", payload);
}

export async function postAdminPilotDataCleanup(payload: {
  community_name?: string | null;
  clan_id?: number | null;
  scrub_public_fields?: boolean;
  close_community?: boolean;
  deactivate_marketplace_items?: boolean;
  cleanup_confirmed?: boolean;
  execute?: boolean;
  reviewer_note?: string | null;
}): Promise<any> {
  return httpJson("/admin/pilot-data-cleanup", "POST", payload);
}

export async function postAdminCommunityLifecycle(payload: {
  community_name?: string | null;
  clan_id?: number | null;
  status: "active" | "dormant" | "closed" | string;
  lifecycle_confirmed?: boolean;
  execute?: boolean;
  reviewer_note?: string | null;
}): Promise<any> {
  return httpJson("/admin/community-lifecycle", "POST", payload);
}
export async function postAdminCommunityDomainOwnershipReconciliation(payload: {
  domain_name?: string | null;
  community_domain_id?: number | null;
  owner_user_id?: number | null;
  owner_gmfn_id?: string | null;
  owner_email?: string | null;
  owner_phone_e164?: string | null;
  owner_proof_confirmed?: boolean;
  execute?: boolean;
  reviewer_note?: string | null;
}): Promise<any> {
  return httpJson("/admin/community-domain-ownership/reconcile", "POST", payload);
}

export async function postAdminCommunityDomainLifecycle(payload: {
  domain_name?: string | null;
  community_domain_id?: number | null;
  status: "active" | "suspended" | "closed" | string;
  lifecycle_confirmed?: boolean;
  execute?: boolean;
  reviewer_note?: string | null;
}): Promise<any> {
  return httpJson("/admin/community-domain-lifecycle", "POST", payload);
}

export async function getMyNotifications(
  limit: number = 20,
  unreadOnly: boolean = false,
  options?: { fresh?: boolean }
): Promise<any> {
  const queryParams = { limit, unread_only: unreadOnly };
  if (options?.fresh) {
    clearStartupSectionCacheByLabel("getMyNotifications");
  }
  return cachedStartupSectionRead(
    startupSectionCacheKey("getMyNotifications", queryParams),
    () =>
      httpJson(
        `/notifications/me${buildQuery(queryParams)}`,
        "GET"
      )
  );
}

export async function getMyUnreadNotificationCount(options?: {
  fresh?: boolean;
}): Promise<any> {
  if (options?.fresh) {
    clearStartupSectionCacheByLabel("getMyUnreadNotificationCount");
  }
  return cachedStartupSectionRead(
    startupSectionCacheKey("getMyUnreadNotificationCount"),
    () => httpJson("/notifications/me/unread-count", "GET")
  );
}

export async function acceptOpportunityRelayOffer(offerId: number | string): Promise<any> {
  return httpJson(
    `/opportunity-relays/offers/${encodeURIComponent(String(offerId))}/accept`,
    "POST"
  );
}

export async function declineOpportunityRelayOffer(
  offerId: number | string,
  payload?: { decline_reason?: string | null }
): Promise<any> {
  return httpJson(
    `/opportunity-relays/offers/${encodeURIComponent(String(offerId))}/decline`,
    "POST",
    { decline_reason: payload?.decline_reason ?? "Not now" }
  );
}

export async function getMyAttentionSpine(params?: {
  clan_id?: number | null;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/attention-spine/me${buildQuery({
      clan_id: params?.clan_id || undefined,
      limit: params?.limit || 30,
    })}`,
    "GET"
  );
}

export async function getWebPushStatus(): Promise<any> {
  return httpJson("/web-push/status", "GET", undefined, { quiet: true });
}

export async function registerWebPushSubscription(payload: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  permission_state?: string;
}): Promise<any> {
  return httpJson("/web-push/subscriptions", "POST", payload, { quiet: true });
}

export async function unregisterWebPushSubscription(payload: {
  endpoint: string;
}): Promise<any> {
  return httpJson("/web-push/subscriptions", "DELETE", payload, { quiet: true });
}

export async function sendWebPushTestNotification(): Promise<any> {
  return httpJson("/web-push/test", "POST", undefined, { quiet: true });
}

export async function getPublicWebPushStatus(): Promise<any> {
  return httpJson("/web-push/public-status", "GET", undefined, {
    includeAuth: false,
    header_clan_id: null,
    quiet: true,
    cache: "no-store",
  });
}

export async function registerPublicGuestWebPushSubscription(
  publicId: string,
  guestToken: string,
  payload: {
    endpoint: string;
    p256dh: string;
    auth: string;
    permission_state?: string;
  }
): Promise<any> {
  return httpJson(
    `/marketplace/public-discovery/guest/${encodeURIComponent(publicId)}/notifications/web-push`,
    "POST",
    payload,
    {
      includeAuth: false,
      header_clan_id: null,
      quiet: true,
      headers: { "X-GSN-Guest-Token": guestToken },
    }
  );
}

export async function unregisterPublicGuestWebPushSubscription(
  publicId: string,
  guestToken: string,
  payload: { endpoint: string }
): Promise<any> {
  return httpJson(
    `/marketplace/public-discovery/guest/${encodeURIComponent(publicId)}/notifications/web-push`,
    "DELETE",
    payload,
    {
      includeAuth: false,
      header_clan_id: null,
      quiet: true,
      headers: { "X-GSN-Guest-Token": guestToken },
    }
  );
}


/* =========================
   HELP DESK / USER SUPPORT
   ========================= */

export type SupportCaseStatus = "waiting_admin" | "waiting_user" | "resolved";
export type SupportCaseIssueType =
  | "sign_in"
  | "payment"
  | "community"
  | "shop"
  | "marketplace"
  | "trust"
  | "technical"
  | "other";

export async function createSupportCase(payload: {
  issue_type: SupportCaseIssueType;
  subject: string;
  message: string;
  clan_id?: number | null;
  source_path?: string | null;
}): Promise<any> {
  return httpJson("/support-cases", "POST", payload);
}

export async function getMySupportCases(params?: {
  status?: SupportCaseStatus | "all" | "";
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/support-cases/me${buildQuery({
      status: params?.status && params.status !== "all" ? params.status : undefined,
      limit: params?.limit || 50,
    })}`,
    "GET"
  );
}

export async function getSupportCase(caseId: number | string): Promise<any> {
  return httpJson(`/support-cases/${encodeURIComponent(String(caseId))}`, "GET");
}

export async function addSupportCaseMessage(
  caseId: number | string,
  payload: { body: string }
): Promise<any> {
  return httpJson(
    `/support-cases/${encodeURIComponent(String(caseId))}/messages`,
    "POST",
    payload
  );
}

export async function uploadSupportCaseAttachment(
  caseId: number | string,
  file: File
): Promise<any> {
  const fd = new FormData();
  fd.set("file", file);
  return httpMultipart(
    `/support-cases/${encodeURIComponent(String(caseId))}/attachments`,
    fd
  );
}

export async function getAdminSupportCases(params?: {
  status?: SupportCaseStatus | "all" | "";
  q?: string;
  clan_id?: number | null;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/support-cases/admin/queue${buildQuery({
      status: params?.status && params.status !== "all" ? params.status : undefined,
      q: params?.q || undefined,
      clan_id: params?.clan_id || undefined,
      limit: params?.limit || 80,
    })}`,
    "GET"
  );
}

export async function updateAdminSupportCaseStatus(
  caseId: number | string,
  payload: { status: SupportCaseStatus; note?: string | null }
): Promise<any> {
  return httpJson(
    `/support-cases/admin/${encodeURIComponent(String(caseId))}/status`,
    "POST",
    payload
  );
}

/* =========================
   SETTINGS
   ========================= */

export type ThemePreset =
  | "professional-blue"
  | "cooperative-warm"
  | "enterprise-green";

export type MySettingsPayload = {
  tonePreset: ThemePreset;
  textSize: "standard" | "large";
  contrast: "standard" | "high";
  motion: "normal" | "reduced";
  density: "comfortable" | "compact";
  preferredLanguage: string;
  preferredCurrency: string;
  trustShareLevel: "minimal" | "standard" | "detailed";
  showPhonePublic: boolean;
  showWhatsAppPublic: boolean;
  showTelegramPublic: boolean;
  showShopPublic: boolean;
  preferredCommunityId: string;
  preferredLandingTab: "guide" | "settings";
  notificationsMode: "summary" | "detailed";
  quietNotifications: boolean;
  demandOpportunityAlertsEnabled: boolean;
  whatsappAlertsEnabled: boolean;
  soundEnabled: boolean;
  unreadFirst: boolean;
  openActionsDirectly: boolean;
};

const DEFAULT_MY_SETTINGS: MySettingsPayload = {
  tonePreset: "professional-blue",
  textSize: "standard",
  contrast: "standard",
  motion: "normal",
  density: "comfortable",
  preferredLanguage: "English",
  preferredCurrency: "NGN",
  trustShareLevel: "standard",
  showPhonePublic: false,
  showWhatsAppPublic: true,
  showTelegramPublic: false,
  showShopPublic: true,
  preferredCommunityId: "",
  preferredLandingTab: "guide",
  notificationsMode: "summary",
  quietNotifications: false,
  demandOpportunityAlertsEnabled: false,
  whatsappAlertsEnabled: false,
  soundEnabled: false,
  unreadFirst: true,
  openActionsDirectly: true,
};

function normalizeBooleanSetting(value: any, fallback: boolean): boolean {
  if (value === undefined || value === null || String(value).trim() === "") {
    return fallback;
  }

  if (typeof value === "boolean") return value;

  const raw = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  if (["0", "false", "no", "off"].includes(raw)) return false;

  return fallback;
}

function normalizeEnum<T extends string>(
  value: any,
  allowed: readonly T[],
  fallback: T
): T {
  const raw = String(value ?? "").trim() as T;
  return allowed.includes(raw) ? raw : fallback;
}

function normalizeMySettingsPayload(input: any): MySettingsPayload {
  const src = input || {};

  return {
    tonePreset: normalizeEnum<ThemePreset>(
      src.tonePreset ?? src.tone_preset,
      ["professional-blue", "cooperative-warm", "enterprise-green"] as const,
      DEFAULT_MY_SETTINGS.tonePreset
    ),
    textSize: normalizeEnum<"standard" | "large">(
      src.textSize ?? src.text_size,
      ["standard", "large"] as const,
      DEFAULT_MY_SETTINGS.textSize
    ),
    contrast: normalizeEnum<"standard" | "high">(
      src.contrast,
      ["standard", "high"] as const,
      DEFAULT_MY_SETTINGS.contrast
    ),
    motion: normalizeEnum<"normal" | "reduced">(
      src.motion,
      ["normal", "reduced"] as const,
      DEFAULT_MY_SETTINGS.motion
    ),
    density: normalizeEnum<"comfortable" | "compact">(
      src.density,
      ["comfortable", "compact"] as const,
      DEFAULT_MY_SETTINGS.density
    ),
    preferredLanguage: String(
      src.preferredLanguage ??
        src.preferred_language ??
        DEFAULT_MY_SETTINGS.preferredLanguage
    ).trim(),
    preferredCurrency: String(
      src.preferredCurrency ??
        src.preferred_currency ??
        DEFAULT_MY_SETTINGS.preferredCurrency
    ).trim(),
    trustShareLevel: normalizeEnum<"minimal" | "standard" | "detailed">(
      src.trustShareLevel ?? src.trust_share_level,
      ["minimal", "standard", "detailed"] as const,
      DEFAULT_MY_SETTINGS.trustShareLevel
    ),
    showPhonePublic: normalizeBooleanSetting(
      src.showPhonePublic ?? src.show_phone_public,
      DEFAULT_MY_SETTINGS.showPhonePublic
    ),
    showWhatsAppPublic: normalizeBooleanSetting(
      src.showWhatsAppPublic ?? src.show_whatsapp_public,
      DEFAULT_MY_SETTINGS.showWhatsAppPublic
    ),
    showTelegramPublic: normalizeBooleanSetting(
      src.showTelegramPublic ?? src.show_telegram_public,
      DEFAULT_MY_SETTINGS.showTelegramPublic
    ),
    showShopPublic: normalizeBooleanSetting(
      src.showShopPublic ?? src.show_shop_public,
      DEFAULT_MY_SETTINGS.showShopPublic
    ),
    preferredCommunityId: String(
      src.preferredCommunityId ??
        src.preferred_community_id ??
        DEFAULT_MY_SETTINGS.preferredCommunityId
    ).trim(),
    preferredLandingTab: normalizeEnum<"guide" | "settings">(
      src.preferredLandingTab ?? src.preferred_landing_tab,
      ["guide", "settings"] as const,
      DEFAULT_MY_SETTINGS.preferredLandingTab
    ),
    notificationsMode: normalizeEnum<"summary" | "detailed">(
      src.notificationsMode ?? src.notifications_mode,
      ["summary", "detailed"] as const,
      DEFAULT_MY_SETTINGS.notificationsMode
    ),
    quietNotifications: normalizeBooleanSetting(
      src.quietNotifications ?? src.quiet_notifications,
      DEFAULT_MY_SETTINGS.quietNotifications
    ),
    demandOpportunityAlertsEnabled: normalizeBooleanSetting(
      src.demandOpportunityAlertsEnabled ?? src.demand_opportunity_alerts_enabled,
      DEFAULT_MY_SETTINGS.demandOpportunityAlertsEnabled
    ),
    whatsappAlertsEnabled: normalizeBooleanSetting(
      src.whatsappAlertsEnabled ?? src.whatsapp_alerts_enabled,
      DEFAULT_MY_SETTINGS.whatsappAlertsEnabled
    ),
    soundEnabled: normalizeBooleanSetting(
      src.soundEnabled ?? src.sound_enabled,
      DEFAULT_MY_SETTINGS.soundEnabled
    ),
    unreadFirst: normalizeBooleanSetting(
      src.unreadFirst ?? src.unread_first,
      DEFAULT_MY_SETTINGS.unreadFirst
    ),
    openActionsDirectly: normalizeBooleanSetting(
      src.openActionsDirectly ?? src.open_actions_directly,
      DEFAULT_MY_SETTINGS.openActionsDirectly
    ),
  };
}

function readLocalMySettings(): MySettingsPayload {
  try {
    const raw = readStorage(GMFN_MY_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_MY_SETTINGS };

    const parsed = JSON.parse(raw);
    return normalizeMySettingsPayload(parsed);
  } catch {
    return { ...DEFAULT_MY_SETTINGS };
  }
}

function writeLocalMySettings(settings: MySettingsPayload): void {
  try {
    writeStorage(GMFN_MY_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Local settings persistence is best-effort only.
  }
}

export async function getMySettings(): Promise<MySettingsPayload> {
  try {
    const remote = await httpJson("/settings/me", "GET", undefined, {
      quiet: true,
    });
    const next = normalizeMySettingsPayload(remote);
    writeLocalMySettings(next);
    return next;
  } catch {
    return readLocalMySettings();
  }
}

export async function updateMySettings(
  payload: Partial<MySettingsPayload>
): Promise<MySettingsPayload> {
  const next = normalizeMySettingsPayload({
    ...readLocalMySettings(),
    ...payload,
  });

  const remote = await httpJson("/settings/me", "PATCH", payload);
  const saved = normalizeMySettingsPayload(remote || next);
  writeLocalMySettings(saved);
  return saved;
}

export async function resetMySettings(): Promise<MySettingsPayload> {
  const next = { ...DEFAULT_MY_SETTINGS };
  writeLocalMySettings(next);
  return next;
}

export type MemberCommerceCapability = {
  id: number;
  public_id: string;
  clan_id: number;
  description: string;
  role_code: string;
  concept_id?: number | null;
  concept_public_id?: string | null;
  category_label?: string | null;
  mapping_status?: string | null;
  taxonomy_release_id?: number | null;
  availability_status: string;
  coverage_scope_type: string;
  country_code?: string | null;
  region_name?: string | null;
  locality_name?: string | null;
  lifecycle_status: string;
  is_active: boolean;
};

export type MemberRecurringNeed = {
  id: number;
  public_id: string;
  clan_id: number;
  title: string;
  description?: string | null;
  category?: string | null;
  area?: string | null;
  cadence?: string | null;
  seeking_suppliers: boolean;
  status: string;
};

export type MemberCommerceProfile = {
  capabilities: MemberCommerceCapability[];
  recurring_needs: MemberRecurringNeed[];
  demand_opportunity_alerts_enabled: boolean;
};

export async function getMyMemberCommerceProfile(): Promise<MemberCommerceProfile> {
  return httpJson("/member-commerce-profile/me", "GET");
}

export async function updateMyMemberCommerceProfile(
  payload: Record<string, unknown>
): Promise<MemberCommerceProfile> {
  return httpJson("/member-commerce-profile/me", "PATCH", payload);
}

export type PublishedCommerceTaxonomy = {
  release_public_id: string;
  version_number: number;
  concepts: Array<{
    public_id: string;
    canonical_label: string;
    description?: string | null;
    concept_kind?: string | null;
    sensitivity?: string | null;
    credential_notice?: string | null;
    lifecycle_status?: string | null;
    sort_order?: number;
  }>;
};

export async function getPublishedCommerceTaxonomy(): Promise<PublishedCommerceTaxonomy | null> {
  const response = await httpJson("/commerce-taxonomy/published", "GET");
  return response?.item || null;
}

export async function confirmRecurringNeedSupplierSearch(
  needId: number | string,
  seekingSuppliers: boolean
): Promise<Record<string, unknown>> {
  return httpJson(
    `/member-commerce-profile/me/recurring-needs/${encodeURIComponent(String(needId))}/seek-suppliers`,
    "POST",
    { seeking_suppliers: Boolean(seekingSuppliers) }
  );
}

export type MemberCreditLedgerEntry = {
  id: number;
  units_delta: number;
  balance_after: number;
  entry_type: string;
  reference_type: string;
  reference_id: string;
  created_at: string;
};

export type MemberCreditSelf = {
  member_user_id: number;
  account_status: string;
  balance_units: number;
  entries: MemberCreditLedgerEntry[];
};

export type MemberCreditPackCatalogueItem = {
  pack_version_id: number;
  pack_code: string;
  catalog_version: number;
  credit_units: number;
  amount_minor: number;
  currency: string;
  terms_json?: string | null;
};

export type MemberCreditServiceCatalogueItem = {
  service_version_id: number;
  service_code: string;
  catalog_version: number;
  service_name: string;
  scope: string;
  workflow_url: string;
  credit_cost: number;
  duration_seconds: number;
  permission_enabled: boolean;
  spending_enabled: boolean;
  balance_units: number;
  resulting_balance_units: number;
  has_sufficient_balance: boolean;
};

export type MemberCreditCatalogue = {
  member_user_id: number;
  balance_units: number;
  purchase_operations_enabled: boolean;
  spending_operations_enabled: boolean;
  catalogue_mode: string;
  packs: MemberCreditPackCatalogueItem[];
  services: MemberCreditServiceCatalogueItem[];
};

export type MemberCreditPurchaseQuote = {
  quote_key: string;
  pack_code: string;
  catalog_version: number;
  credit_units: number;
  amount_minor: number;
  currency: string;
  terms_json?: string | null;
  status: string;
  expires_at: string;
  created_at: string;
};

export type MemberCreditPaymentReceipt = {
  provider_transaction_id: string;
  amount_minor: number;
  currency: string;
  verification_status: string;
  exception_code?: string | null;
  received_at: string;
  settled_at?: string | null;
};

export type MemberCreditPurchaseStatus = {
  order_key: string;
  status: string;
  amount_minor: number;
  currency: string;
  credit_units: number;
  funded_minor: number;
  collection_reference?: string | null;
  provider_session_id?: string | null;
  collection_action_url?: string | null;
  award_error?: string | null;
  balance_units: number;
  receipts: MemberCreditPaymentReceipt[];
};

export async function getMyMemberCredits(limit: number = 20): Promise<MemberCreditSelf> {
  return httpJson(`/member-credits/me${buildQuery({ limit })}`, "GET", undefined, {
    header_clan_id: null,
  });
}

export async function getMyMemberCreditCatalogue(): Promise<MemberCreditCatalogue> {
  return httpJson("/member-credits/catalogue", "GET", undefined, {
    header_clan_id: null,
  });
}

export async function listMyMemberCreditPurchases(): Promise<MemberCreditPurchaseStatus[]> {
  return httpJson("/member-credits/me/purchases", "GET", undefined, {
    header_clan_id: null,
  });
}

export async function createMyMemberCreditPurchaseQuote(
  packVersionId: number,
  idempotencyKey: string
): Promise<MemberCreditPurchaseQuote> {
  return httpJson(
    "/member-credits/purchase-quotes",
    "POST",
    { pack_version_id: packVersionId, idempotency_key: idempotencyKey },
    { header_clan_id: null }
  );
}

export async function confirmMyMemberCreditPurchase(
  quoteKey: string,
  idempotencyKey: string
): Promise<MemberCreditPurchaseStatus> {
  return httpJson(
    "/member-credits/purchases",
    "POST",
    { quote_key: quoteKey, idempotency_key: idempotencyKey },
    { header_clan_id: null }
  );
}

export async function checkMyMemberCreditPurchase(
  orderKey: string
): Promise<MemberCreditPurchaseStatus> {
  return httpJson(
    `/member-credits/purchases/${encodeURIComponent(orderKey)}/check-payment`,
    "POST",
    undefined,
    { header_clan_id: null }
  );
}

export async function setMyMemberCreditServicePermission(
  serviceCode: string,
  enabled: boolean
): Promise<{ service_code: string; enabled: boolean }> {
  return httpJson(
    `/member-credits/service-permissions/${encodeURIComponent(serviceCode)}`,
    "PATCH",
    { enabled },
    { header_clan_id: null }
  );
}

export async function markNotificationRead(notificationId: number): Promise<any> {
  const updated = await httpJson(
    `/notifications/me/${encodeURIComponent(String(notificationId))}/read`,
    "POST"
  );
  clearStartupSectionCacheByLabel("getMyNotifications");
  clearStartupSectionCacheByLabel("getMyUnreadNotificationCount");
  return updated;
}

let markAllNotificationsReadInFlight: Promise<any> | null = null;

export async function markAllNotificationsRead(): Promise<any> {
  if (markAllNotificationsReadInFlight) {
    return markAllNotificationsReadInFlight;
  }

  const request = (async () => {
    const updated = await httpJson("/notifications/me/read-all", "POST");
    clearStartupSectionCacheByLabel("getMyNotifications");
    clearStartupSectionCacheByLabel("getMyUnreadNotificationCount");
    return updated;
  })();

  markAllNotificationsReadInFlight = request;
  try {
    return await request;
  } finally {
    if (markAllNotificationsReadInFlight === request) {
      markAllNotificationsReadInFlight = null;
    }
  }
}

export async function seedAssistantNotifications(): Promise<any> {
  return httpJson("/notifications/me/seed-assistant", "POST");
}

/* =========================
   ADMIN / OPS / ANALYTICS
   ========================= */

export async function adminRecentTrustEvents(limit: number = 50): Promise<any> {
  return httpJson(`/admin/trust-events/recent${buildQuery({ limit })}`, "GET");
}

export async function getTrustEvents(params?: {
  clan_id?: number;
  user_id?: number;
  loan_id?: number;
  limit?: number;
}): Promise<any> {
  const limit = Number(params?.limit || 200);
  const queryParams = {
    limit,
    clan_id: params?.clan_id,
    user_id: params?.user_id,
    loan_id: params?.loan_id,
  };

  return cachedStartupSectionRead(
    startupSectionCacheKey("getTrustEvents", queryParams),
    () =>
      httpJson(
        `/admin/trust-events/recent${buildQuery(queryParams)}`,
        "GET"
      )
  );
}

export async function getCommunityCommandIntelligence(
  clanId: number | string
): Promise<any> {
  return httpJson(
    `/analytics/clans/${encodeURIComponent(String(clanId))}/command-intelligence`,
    "GET"
  );
}

export async function getAdminPilotIntake(limit: number = 50): Promise<any> {
  return httpJson(`/admin/pilot-intake${buildQuery({ limit })}`, "GET");
}

export async function reviewIdentityVerificationCheck(
  checkId: number,
  payload: { decision: "verify" | "reject" | "needs_more"; reviewer_note?: string }
): Promise<any> {
  return httpJson(
    `/admin/identity-verification-checks/${encodeURIComponent(String(checkId))}/decision`,
    "POST",
    payload
  );
}

export async function fetchIdentityVerificationEvidenceBlob(
  checkId: number
): Promise<Blob> {
  const headers: Record<string, string> = { Accept: "*/*" };
  const tok = getAccessToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;

  const res = await fetchWithTimeout(
    buildUrl(
      `/admin/identity-verification-checks/${encodeURIComponent(String(checkId))}/evidence`
    ),
    {
      method: "GET",
      headers,
      cache: "no-store",
    },
    DEFAULT_JSON_TIMEOUT_MS
  );

  if (!res.ok) throw new HttpStatusError(res.status, await parseError(res));
  return res.blob();
}

export async function correctIdentityVerificationCheck(
  checkId: number,
  payload: { reason: string }
): Promise<any> {
  return httpJson(
    `/admin/identity-verification-checks/${encodeURIComponent(String(checkId))}/correction`,
    "POST",
    payload
  );
}

export async function adminConfirmPoolEvent(
  eventId: number,
  note?: string
): Promise<any> {
  return httpJson(
    `/admin/pool/events/${encodeURIComponent(String(eventId))}/confirm${buildQuery({
      note,
    })}`,
    "POST"
  );
}

export async function getAdminTrustGraph(
  userId: string | number,
  opts?: { include_clans?: boolean; limit_events?: number }
): Promise<any> {
  return httpJson(
    `/admin/trust-graph/${encodeURIComponent(String(userId))}${buildQuery({
      include_clans: opts?.include_clans ?? true,
      limit_events: opts?.limit_events ?? 500,
    })}`,
    "GET"
  );
}

export async function getExposureAdmin(clanId?: number): Promise<any> {
  return httpJson(`/exposure/admin${buildQuery({ clan_id: clanId })}`, "GET");
}

export async function getAdminIncompleteLoans(
  clanId?: number,
  limit: number = 50
): Promise<any> {
  return httpJson(
    `/admin/loans/incomplete${buildQuery({ clan_id: clanId, limit })}`,
    "GET"
  );
}

export async function getCciScore(
  clanId: number,
  userId: number
): Promise<any> {
  return httpJson(
    `/exposure/admin/cci-scores${buildQuery({ clan_id: clanId, user_id: userId })}`,
    "GET"
  );
}

export async function runOverdueDetector(payload: {
  dry_run?: boolean;
  grace_days?: number;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/loans/overdue/run${buildQuery({
      dry_run: payload?.dry_run,
      grace_days: payload?.grace_days,
      limit: payload?.limit,
    })}`,
    "POST"
  );
}

export async function getRevenueAllocation(loanId: number): Promise<any> {
  return httpJson(
    `/revenue-allocation/loan/${encodeURIComponent(String(loanId))}`,
    "GET"
  );
}

export async function getMyGuarantorEarnings(
  limit: number = 100,
  currency?: string
): Promise<any> {
  return httpJson(
    `/guarantor-earnings/me${buildQuery({ limit, currency })}`,
    "GET"
  );
}

export async function getSettlementConfig(country?: string): Promise<any> {
  return httpJson(`/settlement-config${buildQuery({ country })}`, "GET");
}

export async function getPaymentRails(): Promise<any> {
  return httpJson("/payment-rails", "GET");
}

export async function getPublicConfig(): Promise<any> {
  return httpJson("/public/config", "GET");
}

export async function getSystemHealth(): Promise<any> {
  return httpJson("/system-health", "GET");
}

export async function getProtocolStatus(): Promise<any> {
  return httpJson("/protocol-status", "GET");
}

export async function getPilotReadiness(): Promise<any> {
  return httpJson("/pilot-readiness", "GET");
}

export async function getSystemDiagnostics(): Promise<any> {
  return httpJson("/system/diagnostics", "GET");
}

export async function listAdminPoolPending(
  clanId?: number | null,
  limit: number = 50
): Promise<any> {
  const effectiveClanId =
    clanId === undefined ? getSelectedClanId() : clanId;

  const options =
    clanId !== undefined
      ? { header_clan_id: clanId ?? null }
      : undefined;

  return httpJson(
    `/admin/pool/pending${buildQuery({ limit })}`,
    "GET",
    undefined,
    options ?? (effectiveClanId ? { header_clan_id: effectiveClanId } : undefined)
  );
}

/* =========================
   BANK / RECONCILIATION
   ========================= */

export async function bankIngestEvent(payload: {
  clan_id: number;
  amount: string;
  currency?: string;
  direction: "credit" | "debit";
  reference?: string | null;
  description?: string | null;
}): Promise<any> {
  return httpJson(
    "/bank/ingest",
    "POST",
    {
      amount: payload.amount,
      currency: payload.currency || "NGN",
      direction: payload.direction,
      reference: payload.reference ?? null,
      description: payload.description ?? null,
    },
    { header_clan_id: payload.clan_id }
  );
}

export async function listRecentBankEvents(clanId: number): Promise<any> {
  return httpJson(
    `/bank/recent${buildQuery({ clan_id: clanId })}`,
    "GET",
    undefined,
    { header_clan_id: clanId }
  );
}

export async function listUnmatchedBankEvents(clanId: number): Promise<any> {
  return httpJson(
    `/bank/unmatched${buildQuery({ clan_id: clanId })}`,
    "GET",
    undefined,
    { header_clan_id: clanId }
  );
}

export async function listBankCredits(payload: {
  clan_id: number;
  user_id?: number;
  currency?: string;
}): Promise<any> {
  return httpJson(
    `/bank/credits${buildQuery({
      clan_id: payload.clan_id,
      user_id: payload.user_id,
      currency: payload.currency,
    })}`,
    "GET",
    undefined,
    { header_clan_id: payload.clan_id }
  );
}

export async function listExpectedPayments(payload?: {
  clan_id?: number;
  user_id?: number;
  expected_type?: string;
  status?: string;
  currency?: string;
  limit?: number;
}): Promise<any> {
  const primaryClanId = Number(payload?.clan_id || 0);
  const query = buildQuery({
    clan_id: primaryClanId > 0 ? primaryClanId : undefined,
    user_id: payload?.user_id ?? undefined,
    expected_type: payload?.expected_type ?? undefined,
    status: payload?.status ?? undefined,
    currency: payload?.currency ?? undefined,
    limit: payload?.limit ?? 100,
  });

  return httpJson(
    `/bank/expected${query}`,
    "GET",
    undefined,
    primaryClanId > 0 ? { header_clan_id: primaryClanId } : undefined
  );
}

export async function reviewExpectedPaymentProof(payload: {
  expected_payment_id: number;
  clan_id?: number | null;
  decision: "approve" | "reject";
  note?: string | null;
}): Promise<any> {
  return httpJson(
    `/admin/bank/expected-payments/${encodeURIComponent(
      String(payload.expected_payment_id)
    )}/finance-review`,
    "POST",
    {
      decision: payload.decision,
      note: payload.note ?? null,
    },
    payload.clan_id ? { header_clan_id: payload.clan_id } : undefined
  );
}

export async function recordFocusCommitmentTrustEvent(payload: {
  clan_id?: number;
  local_commitment_id: string;
  local_event_id: string;
  event_kind: string;
  title: string;
  category?: string | null;
  target_value?: number | null;
  current_value?: number | null;
  progress_value?: number | null;
  unit?: string | null;
  due_date?: string | null;
  cadence?: string | null;
  note?: string | null;
}): Promise<any> {
  return httpJson("/trust-events/me/focus-commitment", "POST", payload);
}

export async function runBankReconciliation(payload: {
  clan_id: number;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/bank/reconcile${buildQuery({
      clan_id: payload.clan_id,
      limit: payload.limit ?? 200,
    })}`,
    "POST",
    undefined,
    { header_clan_id: payload.clan_id }
  );
}

/* =========================
   MARKETPLACE
   ========================= */

function normalizeApiDateTime(value: any): string | undefined {
  const raw = String(value ?? "").trim();
  if (!raw) return undefined;

  const dt = new Date(raw);
  if (!Number.isFinite(dt.getTime())) return undefined;

  return dt.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export async function createMarketplaceShop(payload: {
  clan_id?: number | null;
  name: string;
  description?: string | null;
  whatsapp_number?: string | null;
  telegram_handle?: string | null;
}): Promise<any> {
  return httpJson("/marketplace/shops", "POST", payload);
}

export async function getMarketplaceShops(params?: {
  clan_id?: number | null;
  header_clan_id?: number | null;
  only_active?: boolean;
  limit?: number;
}): Promise<any> {
  const options = buildMarketplaceReadOptions(params);

  return httpJson(
    `/marketplace/shops${buildQuery({
      clan_id: params?.clan_id ?? undefined,
      only_active: params?.only_active ?? true,
      limit: params?.limit ?? 50,
    })}`,
    "GET",
    undefined,
    options
  );
}

export type MarketplaceShopDirectoryItem = {
  id: number;
  clan_id: number;
  owner_user_id: number;
  owner_name: string;
  gmfn_id?: string | null;
  shop_name: string;
  name: string;
  description?: string | null;
  service_summary?: string | null;
  image_url?: string | null;
  contact_ready: boolean;
  offer_count: number;
  is_active: boolean;
  created_at?: string | null;
};

export type MarketplaceShopDirectoryResponse = {
  items: MarketplaceShopDirectoryItem[];
  total: number | null;
  limit: number;
  has_more: boolean;
  next_cursor?: string | null;
  clan_id: number;
  scope: "selected_community";
  sort: "name_ascending" | "relevance_then_name";
};

export async function getMarketplaceShopDirectory(params: {
  clan_id: number;
  q?: string;
  contact_ready?: boolean;
  offers_listed?: boolean;
  cursor?: string | null;
  limit?: number;
}): Promise<MarketplaceShopDirectoryResponse> {
  return httpJson(
    `/marketplace/shops/directory${buildQuery({
      clan_id: params.clan_id,
      q: params.q?.trim() || undefined,
      contact_ready: params.contact_ready,
      offers_listed: params.offers_listed,
      cursor: params.cursor || undefined,
      limit: params.limit ?? 20,
    })}`,
    "GET",
    undefined,
    { header_clan_id: params.clan_id }
  );
}
export async function getMarketplaceShopByGmfnId(
  gmfnId: string,
  params?: {
    clan_id?: number | null;
    header_clan_id?: number | null;
  }
): Promise<any> {
  const options = buildMarketplaceReadOptions(params);

  return httpJson(
    `/marketplace/shops/by-gmfn/${encodeURIComponent(String(gmfnId))}${buildQuery({
      clan_id: params?.clan_id ?? undefined,
    })}`,
    "GET",
    undefined,
    options
  );
}

export async function getMyMarketplaceShop(params?: {
  clan_id?: number | null;
  header_clan_id?: number | null;
  product_limit?: number;
}): Promise<any> {
  const options = buildMarketplaceReadOptions(params);

  return httpJson(
    `/marketplace/shops/me${buildQuery({
      clan_id: params?.clan_id ?? undefined,
      product_limit: params?.product_limit ?? 300,
    })}`,
    "GET",
    undefined,
    options
  );
}

export async function getPublicMarketplaceShopByGmfnId(
  gmfnId: string,
  params?: {
    clan_id?: number | null;
    product_id?: number | null;
    product_limit?: number;
    broadcast_limit?: number;
  }
): Promise<any> {
  return httpJson(
    `/marketplace/public/shop/${encodeURIComponent(String(gmfnId))}${buildQuery({
      clan_id: params?.clan_id ?? undefined,
      product_id: params?.product_id ?? undefined,
      product_limit: params?.product_limit ?? 100,
      broadcast_limit: params?.broadcast_limit ?? 24,
    })}`,
    "GET"
  );
}

export type PublicVaultPreviewLesson = {
  id: number;
  block_id: number;
  slot_number: number;
  title: string;
  description?: string | null;
  cover_url?: string | null;
  preview_video_url?: string | null;
  full_lesson_available: boolean;
  access_mode: "public_preview";
  price?: string | null;
  currency?: string | null;
  duration_seconds?: number | null;
  created_at?: string | null;
};

export type PublicVaultPreview = {
  lessons: PublicVaultPreviewLesson[];
  upcoming_session: {
    meeting_id?: string | null;
    title: string;
    purpose?: string | null;
    scheduled_at?: string | null;
    status?: string | null;
    join_url?: string | null;
    poster_url?: string | null;
    teaser_video_url?: string | null;
  } | null;
  public_projection?: string;
  protected_media_exposed?: boolean;
};

export async function getPublicVaultPreview(
  gmfnId: string,
  params?: { clan_id?: number | null }
): Promise<PublicVaultPreview> {
  return httpJson(
    `/marketplace/public/shop/${encodeURIComponent(String(gmfnId))}/vault-preview${buildQuery({
      clan_id: params?.clan_id ?? undefined,
    })}`,
    "GET"
  );
}

export async function listSavedMarketplaceProducts(): Promise<any> {
  return httpJson(
    "/marketplace/products/saved",
    "GET",
    undefined,
    { header_clan_id: null }
  );
}


export async function saveMarketplaceProduct(productId: number): Promise<any> {
  return httpJson(
    `/marketplace/products/${encodeURIComponent(String(productId))}/save`,
    "POST",
    undefined,
    { header_clan_id: null }
  );
}

export async function unsaveMarketplaceProduct(productId: number): Promise<any> {
  return httpJson(
    `/marketplace/products/${encodeURIComponent(String(productId))}/save`,
    "DELETE",
    undefined,
    { header_clan_id: null }
  );
}

export async function listLikedMarketplaceProducts(): Promise<any> {
  return httpJson(
    "/marketplace/products/liked",
    "GET",
    undefined,
    { header_clan_id: null }
  );
}

export async function likeMarketplaceProduct(productId: number): Promise<any> {
  return httpJson(
    `/marketplace/products/${encodeURIComponent(String(productId))}/like`,
    "PUT",
    undefined,
    { header_clan_id: null }
  );
}

export async function unlikeMarketplaceProduct(productId: number): Promise<any> {
  return httpJson(
    `/marketplace/products/${encodeURIComponent(String(productId))}/like`,
    "DELETE",
    undefined,
    { header_clan_id: null }
  );
}

export async function getSpotlightAdvertPreferences(): Promise<any> {
  return httpJson(
    "/marketplace/spotlight-adverts/preferences",
    "GET",
    undefined,
    { header_clan_id: null }
  );
}

export async function saveSpotlightAdvert(campaignId: number): Promise<any> {
  return httpJson(
    `/marketplace/spotlight-adverts/${encodeURIComponent(String(campaignId))}/save`,
    "POST",
    undefined,
    { header_clan_id: null }
  );
}

export async function unsaveSpotlightAdvert(campaignId: number): Promise<any> {
  return httpJson(
    `/marketplace/spotlight-adverts/${encodeURIComponent(String(campaignId))}/save`,
    "DELETE",
    undefined,
    { header_clan_id: null }
  );
}

export async function likeSpotlightAdvert(campaignId: number): Promise<any> {
  return httpJson(
    `/marketplace/spotlight-adverts/${encodeURIComponent(String(campaignId))}/like`,
    "PUT",
    undefined,
    { header_clan_id: null }
  );
}

export async function unlikeSpotlightAdvert(campaignId: number): Promise<any> {
  return httpJson(
    `/marketplace/spotlight-adverts/${encodeURIComponent(String(campaignId))}/like`,
    "DELETE",
    undefined,
    { header_clan_id: null }
  );
}

export type SpotlightAdvertReportReason =
  | "misleading"
  | "spam"
  | "unsafe"
  | "not_relevant"
  | "other";

export async function hideSpotlightAdvert(campaignId: number): Promise<any> {
  return httpJson(
    `/marketplace/spotlight-adverts/${encodeURIComponent(String(campaignId))}/hide`,
    "POST",
    undefined,
    { header_clan_id: null }
  );
}

export async function reportSpotlightAdvert(
  campaignId: number,
  payload: {
    reason: SpotlightAdvertReportReason;
    details?: string;
    idempotency_key: string;
    broadcast_id: number;
    content_version: number;
  }
): Promise<any> {
  return httpJson(
    `/marketplace/spotlight-adverts/${encodeURIComponent(String(campaignId))}/report`,
    "POST",
    payload,
    { header_clan_id: null }
  );
}
export type ShopDiaryEvidenceClass =
  | "owner_update"
  | "system_recorded"
  | "counterparty_confirmed"
  | "gsn_insight";

export type ShopDiaryActivityType =
  | "work_completed"
  | "sale_order"
  | "product_update"
  | "business_milestone"
  | "event_activity"
  | "customer_delivery"
  | "other_update";

export type ShopDiaryEntryRecord = {
  id: number;
  clan_id?: number | null;
  shop_id: number;
  owner_user_id: number;
  activity_type: ShopDiaryActivityType | string;
  activity_label?: string | null;
  evidence_class: ShopDiaryEvidenceClass | string;
  evidence_label?: string | null;
  evidence_boundary?: string | null;
  note: string;
  image_url?: string | null;
  video_url?: string | null;
  occurred_at?: string | null;
  product_id?: number | null;
  product_name?: string | null;
  protected_trade_id?: number | null;
  protected_trade_code?: string | null;
  protected_trade_outcome?: Record<string, any> | null;
  is_public?: boolean;
  is_active?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
  voice_attachment_id?: number | null;
  voice_duration_seconds?: number | null;
  voice_deleted_at?: string | null;
  voice_speaker_name?: string | null;
  voice_speaker_gmfn_id?: string | null;
};

export type ShopVoiceMetadata = {
  voice_attachment_id?: number | null;
  voice_duration_seconds?: number | null;
  voice_deleted_at?: string | null;
  voice_speaker_name?: string | null;
  voice_speaker_gmfn_id?: string | null;
};

export async function getMyShopDiaryEntries(params: {
  shop_id: number;
  include_inactive?: boolean;
  limit?: number;
}): Promise<{ items: ShopDiaryEntryRecord[] }> {
  return httpJson(
    `/shop-diaries/me${buildQuery({
      shop_id: params.shop_id,
      include_inactive: params.include_inactive ?? false,
      limit: params.limit ?? 30,
    })}`,
    "GET"
  );
}

export async function getPublicShopDiaryEntries(
  gmfnId: string,
  params?: { clan_id?: number | null; entry_id?: number | null; limit?: number }
): Promise<{ items: ShopDiaryEntryRecord[] }> {
  return httpJson(
    `/shop-diaries/public/${encodeURIComponent(String(gmfnId))}${buildQuery({
      clan_id: params?.clan_id ?? undefined,
      entry_id: params?.entry_id ?? undefined,
      limit: params?.limit ?? 12,
    })}`,
    "GET"
  );
}

export async function createShopDiaryEntry(payload: {
  clan_id?: number | null;
  shop_id: number;
  activity_type: ShopDiaryActivityType | string;
  note: string;
  occurred_at?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  product_id?: number | null;
  protected_trade_id?: number | null;
  evidence_class?: ShopDiaryEvidenceClass | string;
  is_public?: boolean;
}): Promise<ShopDiaryEntryRecord> {
  return httpJson("/shop-diaries", "POST", payload);
}

export async function listSocialPublicationProviders(): Promise<any> {
  return httpJson("/social-publication/providers", "GET");
}

export async function beginSocialProviderConnection(provider: string): Promise<{ authorization_url: string }> {
  return httpJson(`/social-publication/connect/${encodeURIComponent(provider)}`, "GET");
}

export async function getSocialOAuthSession(provider: string, sessionId: number): Promise<any> {
  return httpJson(
    `/social-publication/oauth/${encodeURIComponent(provider)}/sessions/${Number(sessionId)}`,
    "GET"
  );
}

export async function selectSocialOAuthDestination(
  provider: string,
  payload: { session_id: number; destination_id: string; destination_name?: string }
): Promise<any> {
  return httpJson(`/social-publication/oauth/${encodeURIComponent(provider)}/select`, "POST", payload);
}

export async function listSocialPublicationConnections(): Promise<{ connections: any[] }> {
  return httpJson("/social-publication/connections", "GET");
}

export async function listSocialPublicationCommunities(): Promise<{ communities: any[] }> {
  return httpJson("/social-publication/communities", "GET");
}

export async function createSocialPublicationQuote(payload: {
  connection_ids: number[];
  community_ids: number[];
  source_type?: "public_shop" | "shop_diary" | "demand_box";
  source_id?: number;
  source_reference?: string;
  timezone_name?: string;
  commitment_days?: number;
  run_until_paused?: boolean;
  idempotency_key: string;
}): Promise<any> {
  return httpJson("/social-publication/quotes", "POST", payload);
}

export async function disconnectSocialPublicationConnection(connectionId: number): Promise<{ ok: boolean }> {
  return httpJson(`/social-publication/connections/${Number(connectionId)}`, "DELETE");
}

export async function publishSocialPublicShop(payload: {
  connection_ids: number[];
  community_ids?: number[];
  timezone_name?: string;
  quote_key?: string;
  idempotency_key: string;
  message?: string;
  confirm_credit_cost: boolean;
}): Promise<any> {
  return httpJson("/social-publication/publish", "POST", payload);
}

export async function publishSocialShopDiary(payload: {
  entry_id: number;
  connection_ids: number[];
  community_ids?: number[];
  timezone_name?: string;
  quote_key?: string;
  idempotency_key: string;
  message?: string;
  confirm_credit_cost: boolean;
}): Promise<any> {
  return httpJson("/social-publication/publish/shop-diary", "POST", payload);
}

export async function publishSocialPublicDemand(payload: {
  request_id: number;
  connection_ids: number[];
  community_ids?: number[];
  timezone_name?: string;
  quote_key?: string;
  idempotency_key: string;
  message?: string;
  confirm_credit_cost: boolean;
}): Promise<any> {
  return httpJson("/social-publication/publish/demand-box", "POST", payload);
}

export async function createSocialPublicationSchedule(payload: {
  connection_ids: number[];
  community_ids?: number[];
  timezone_name?: string;
  commitment_days?: number;
  run_until_paused?: boolean;
  quote_key?: string;
  frequency_minutes: number;
  next_run_at: string;
  enabled: boolean;
  confirm_credit_cost: boolean;
  source_type?: "public_shop" | "shop_diary" | "demand_box";
  source_id?: number;
}): Promise<any> {
  return httpJson("/social-publication/schedules", "POST", payload);
}

export async function listSocialPublicationSchedules(): Promise<{ schedules: any[] }> {
  return httpJson("/social-publication/schedules", "GET");
}

export async function listSocialPublications(): Promise<{ publications: any[] }> {
  return httpJson("/social-publication/publications", "GET");
}

export async function updateSocialPublicationSchedule(
  scheduleId: number,
  payload: { enabled: boolean; confirm_credit_cost?: boolean }
): Promise<any> {
  return httpJson(`/social-publication/schedules/${Number(scheduleId)}`, "PATCH", payload);
}

export type ShopUpdateWritingAssistanceResult = {
  attempt_id: number;
  client_request_id: string;
  source_fingerprint: string;
  status: "reserved" | "succeeded" | "rejected" | "failed" | "unknown" | "expired" | string;
  original_text?: string | null;
  suggestion_text?: string | null;
  rejection_code?: string | null;
  provider: string;
  provider_attempt_count: number;
  logical_attempt_count: number;
  provider_submissions: number;
  simulated: boolean;
  duplicate: boolean;
  publishes_automatically: false;
  member_charge?: null;
  expires_at?: string | null;
};

export async function requestShopUpdateWritingAssistance(payload: {
  shop_id: number;
  client_request_id: string;
  original_text: string;
}): Promise<ShopUpdateWritingAssistanceResult> {
  return httpJson("/shop-diaries/writing-assistance", "POST", payload);
}

export async function requestProductDescriptionAssistance(payload: {
  shop_id: number;
  client_request_id: string;
  original_text: string;
}): Promise<ShopUpdateWritingAssistanceResult> {
  return httpJson("/ai-assistance/product-description", "POST", payload);
}

export type BoundedAIAssistanceResult = ShopUpdateWritingAssistanceResult;

export async function requestShopAnalyticsGuidance(payload: {
  shop_id: number;
  client_request_id: string;
  context_text: string;
}): Promise<BoundedAIAssistanceResult> {
  return httpJson("/ai-assistance/shop-analytics-guidance", "POST", payload);
}

export async function requestSpotlightValueCoaching(payload: {
  shop_id: number;
  client_request_id: string;
  context_text: string;
}): Promise<BoundedAIAssistanceResult> {
  return httpJson("/ai-assistance/spotlight-value-coaching", "POST", payload);
}

export async function requestSpotlightTranscription(payload: {
  shop_id: number;
  client_request_id: string;
  duration_seconds: number;
  audio: File;
}): Promise<BoundedAIAssistanceResult> {
  const form = new FormData();
  form.append("shop_id", String(payload.shop_id));
  form.append("client_request_id", payload.client_request_id);
  form.append("duration_seconds", String(payload.duration_seconds));
  form.append("audio", payload.audio, payload.audio.name || "spotlight-answer.webm");
  return httpMultipart("/ai-assistance/spotlight-transcriptions", form, {
    timeoutMs: 45_000,
  });
}

export async function requestPersonalAssistantTranscription(payload: {
  client_request_id: string;
  duration_seconds: number;
  clan_id?: number | null;
  audio: File;
}): Promise<BoundedAIAssistanceResult> {
  const form = new FormData();
  form.append("client_request_id", payload.client_request_id);
  form.append("duration_seconds", String(payload.duration_seconds));
  if (payload.clan_id) form.append("clan_id", String(payload.clan_id));
  form.append("audio", payload.audio, payload.audio.name || "assistant-request.webm");
  return httpMultipart("/ai-assistance/personal-assistant-transcriptions", form, {
    timeoutMs: 45_000,
  });
}

async function uploadShopVoice(
  path: string,
  audio: File
): Promise<ShopVoiceMetadata> {
  const form = new FormData();
  form.append("audio", audio, audio.name || "voice-note.webm");
  return httpMultipart(path, form);
}

export async function uploadShopWelcomeVoice(
  shopId: number,
  audio: File
): Promise<ShopVoiceMetadata> {
  return uploadShopVoice(
    `/shop-voice/shops/${encodeURIComponent(String(shopId))}/welcome`,
    audio
  );
}

export async function uploadVaultWelcomeVoice(
  shopId: number,
  audio: File
): Promise<ShopVoiceMetadata> {
  return uploadShopVoice(
    `/shop-voice/shops/${encodeURIComponent(String(shopId))}/vault-welcome`,
    audio
  );
}

export async function uploadShopUpdateVoice(
  entryId: number,
  audio: File
): Promise<ShopVoiceMetadata> {
  return uploadShopVoice(
    `/shop-voice/updates/${encodeURIComponent(String(entryId))}`,
    audio
  );
}

export async function uploadProductVoice(
  productId: number,
  audio: File
): Promise<ShopVoiceMetadata> {
  return uploadShopVoice(
    `/shop-voice/products/${encodeURIComponent(String(productId))}`,
    audio
  );
}

export async function createShopDiaryVoiceEntry(
  payload: {
    clan_id?: number | null;
    shop_id: number;
    activity_type: ShopDiaryActivityType | string;
    note?: string;
    occurred_at?: string | null;
    product_id?: number | null;
    protected_trade_id?: number | null;
    evidence_class?: ShopDiaryEvidenceClass | string;
    is_public?: boolean;
  },
  audio: File
): Promise<ShopDiaryEntryRecord> {
  const form = new FormData();
  form.append("payload_json", JSON.stringify(payload));
  form.append("audio", audio, audio.name || "shop-update-voice.webm");
  return httpMultipart("/shop-voice/updates", form);
}

export async function fetchShopVoiceBlob(
  attachmentId: number,
  publicAccess: boolean
): Promise<Blob> {
  const headers: Record<string, string> = { Accept: "audio/*" };
  if (!publicAccess) {
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const scope = publicAccess ? "public" : "protected";
  const response = await fetchWithTimeout(
    buildUrl(
      `/shop-voice/${scope}/${encodeURIComponent(String(attachmentId))}`
    ),
    { method: "GET", headers },
    DEFAULT_MULTIPART_TIMEOUT_MS
  );
  if (!response.ok) {
    throw new HttpStatusError(response.status, await parseError(response));
  }
  return response.blob();
}

export async function fetchVaultShopVoiceBlob(
  token: string,
  attachmentId: number
): Promise<Blob> {
  const response = await fetchWithTimeout(
    buildUrl(
      `/shop-voice/vault/${encodeURIComponent(String(token))}/${encodeURIComponent(String(attachmentId))}`
    ),
    { method: "GET", headers: { Accept: "audio/*" } },
    DEFAULT_MULTIPART_TIMEOUT_MS
  );
  if (!response.ok) {
    throw new HttpStatusError(response.status, await parseError(response));
  }
  return response.blob();
}

export async function deleteShopVoice(
  attachmentId: number
): Promise<{
  attachment_id: number;
  status: "deleted" | "already_deleted";
  deleted_at: string;
}> {
  return httpJson(
    `/shop-voice/${encodeURIComponent(String(attachmentId))}/delete`,
    "POST",
    { confirmation: "DELETE VOICE NOTE" }
  );
}

export async function followMarketplaceShop(shopId: number): Promise<any> {
  return httpJson(
    `/marketplace/shops/${encodeURIComponent(String(shopId))}/follow`,
    "POST",
    {}
  );
}

export async function unfollowMarketplaceShop(shopId: number): Promise<any> {
  return httpJson(
    `/marketplace/shops/${encodeURIComponent(String(shopId))}/follow`,
    "DELETE"
  );
}

export async function getMarketplaceShopFollowerCount(shopId: number): Promise<any> {
  return httpJson(
    `/marketplace/shops/${encodeURIComponent(String(shopId))}/followers/count`,
    "GET"
  );
}

export async function getMarketplaceShopFollowStatus(shopId: number): Promise<any> {
  return httpJson(
    `/marketplace/shops/${encodeURIComponent(String(shopId))}/follow-status`,
    "GET"
  );
}

export type PublicDiscoveryResult = {
  publication_id: string;
  shop_path: string;
  shop_gsn_id: string;
  shop_name: string;
  shop_description?: string | null;
  offer_id: number;
  offer_name: string;
  offer_description?: string | null;
  price?: string | null;
  currency?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  categories: string[];
  capability_terms: string[];
  service_areas: string[];
  remote_available: boolean;
  availability: "available" | "on_request" | "unspecified";
  contact_available: boolean;
  expires_at?: string | null;
};

export async function searchPublicMerchantDiscovery(params: {
  q?: string;
  category?: string;
  area?: string;
  cursor?: number;
  limit?: number;
}): Promise<{
  items: PublicDiscoveryResult[];
  count: number;
  total: number;
  next_cursor?: number | null;
  suggestions: string[];
  scan_limit_reached: boolean;
  coverage_complete: boolean;
  total_is_complete: boolean;
  scanned_publication_count: number;
  evaluated_publication_count: number;
  scan_limit: number;
}> {
  return httpJson(
    `/marketplace/public-discovery${buildQuery({
      q: params.q || undefined,
      category: params.category || undefined,
      area: params.area || undefined,
      cursor: params.cursor ?? 0,
      limit: params.limit ?? 20,
    })}`,
    "GET",
    undefined,
    { includeAuth: false, header_clan_id: null, quiet: true }
  );
}

export type PublicDiscoveryGuestEnquiryInput = {
  publication_id: string;
  buyer_name: string;
  buyer_contact: string;
  quantity: string;
  buyer_area: string;
  message?: string;
};

export async function createPublicDiscoveryGuestEnquiry(
  payload: PublicDiscoveryGuestEnquiryInput
): Promise<{
  enquiry_id: string;
  status: string;
  shop_name: string;
  offer_name: string;
  quantity: string;
  buyer_area: string;
  guest_access_url: string;
  guest_access_expires_at: string;
}> {
  return httpJson(
    "/marketplace/public-discovery/enquiries",
    "POST",
    payload,
    { includeAuth: false, header_clan_id: null, quiet: true }
  );
}

export type PublicDiscoveryGuestDemandInput = {
  query: string;
  category?: string;
  shop_id?: number;
  buyer_name: string;
  buyer_contact: string;
  quantity: string;
  buyer_area: string;
  message?: string;
  client_request_id?: string;
};

export async function createPublicDiscoveryGuestDemand(
  payload: PublicDiscoveryGuestDemandInput
): Promise<{
  status: string;
  enquiry_ids: string[];
  recipient_count: number;
  recipient_shops: string[];
  query: string;
  buyer_area: string;
  guest_access: Array<{
    enquiry_id: string;
    guest_access_url: string;
    guest_access_expires_at: string;
  }>;
}> {
  return httpJson(
    "/marketplace/public-discovery/demands",
    "POST",
    payload,
    { includeAuth: false, header_clan_id: null, quiet: true }
  );
}

export type PublicGuestEnquiryView = {
  enquiry_id: string;
  shop_name: string;
  offer_name: string;
  quantity: string;
  buyer_area: string;
  message?: string | null;
  status: string;
  claimed: boolean;
  guest_access_expires_at?: string | null;
  messages: Array<{
    id: number;
    direction: "guest" | "merchant";
    text: string;
    created_at: string | null;
  }>;
};

export async function renewPublicGuestEnquiryAccess(
  publicId: string,
  guestToken: string
): Promise<{ guest_access_url: string; guest_access_expires_at: string }> {
  return httpJson(
    `/marketplace/public-discovery/guest/${encodeURIComponent(publicId)}/renew`,
    "POST",
    {},
    {
      includeAuth: false,
      header_clan_id: null,
      quiet: true,
      headers: { "X-GSN-Guest-Token": guestToken },
    }
  );
}

export async function recoverPublicGuestEnquiryAccess(
  publicId: string
): Promise<{ guest_access_url: string; guest_access_expires_at: string }> {
  return httpJson(
    `/marketplace/public-discovery/guest/${encodeURIComponent(publicId)}/recover`,
    "POST",
    {},
    { header_clan_id: null, quiet: true }
  );
}

export async function getPublicGuestEnquiry(
  publicId: string,
  guestToken: string
): Promise<PublicGuestEnquiryView> {
  return httpJson(
    `/marketplace/public-discovery/guest/${encodeURIComponent(publicId)}`,
    "GET",
    undefined,
    {
      includeAuth: false,
      header_clan_id: null,
      quiet: true,
      cache: "no-store",
      headers: { "X-GSN-Guest-Token": guestToken },
    }
  );
}

export async function sendPublicGuestMessage(
  publicId: string,
  guestToken: string,
  payload: { client_message_id: string; text: string }
): Promise<any> {
  return httpJson(
    `/marketplace/public-discovery/guest/${encodeURIComponent(publicId)}/messages`,
    "POST",
    payload,
    {
      includeAuth: false,
      header_clan_id: null,
      quiet: true,
      headers: { "X-GSN-Guest-Token": guestToken },
    }
  );
}

export async function claimPublicGuestEnquiry(
  publicId: string,
  guestToken: string
): Promise<{
  status: string;
  enquiry_id: string;
  conversation_request_id: number;
  conversation_path: string;
}> {
  return httpJson(
    `/marketplace/public-discovery/guest/${encodeURIComponent(publicId)}/claim`,
    "POST",
    {},
    { header_clan_id: null, quiet: true, headers: { "X-GSN-Guest-Token": guestToken } }
  );
}

export async function getPublicDiscoveryOwnerEnquiries(params?: {
  status?: "new" | "opened" | "replied" | "closed";
  limit?: number;
}): Promise<{ items: any[]; count: number }> {
  return httpJson(
    "/marketplace/public-discovery/owner/enquiries" +
      buildQuery({ status: params?.status, limit: params?.limit ?? 30 }),
    "GET",
    undefined,
    { header_clan_id: null, cache: "no-store" }
  );
}

export async function sendPublicDiscoveryOwnerMessage(
  publicId: string,
  payload: { client_message_id: string; text: string }
): Promise<any> {
  return httpJson(
    `/marketplace/public-discovery/owner/enquiries/${encodeURIComponent(publicId)}/messages`,
    "POST",
    payload,
    { header_clan_id: null }
  );
}

export async function getPublicDiscoveryOwnerPreview(): Promise<any> {
  return httpJson(
    "/marketplace/public-discovery/owner/preview",
    "GET",
    undefined,
    { header_clan_id: null, cache: "no-store" }
  );
}

export async function updatePublicDiscoveryPublication(
  productId: number,
  payload: {
    state: "published" | "hidden" | "paused" | "withdrawn";
    confirm_publication?: boolean;
    authority_version?: string;
    notice_version?: string;
    expires_at?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/marketplace/public-discovery/owner/products/${encodeURIComponent(String(productId))}`,
    "PUT",
    payload,
    { header_clan_id: null }
  );
}

const MARKETPLACE_ATTENTION_SESSION_KEY = "gsn_marketplace_attention_session_v1";

function marketplaceAttentionSessionKey(): string {
  const existing = readStorage(MARKETPLACE_ATTENTION_SESSION_KEY);
  if (existing) return existing;

  const randomPart =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const next = `marketplace-${randomPart}`;
  writeStorage(MARKETPLACE_ATTENTION_SESSION_KEY, next);
  return next;
}

export async function recordMarketplaceAttentionEvent(payload: {
  event_type:
    | "shop_visit"
    | "product_open"
    | "spotlight_impression"
    | "spotlight_shop_click"
    | "contact_tap"
    | "product_saved"
    | "product_unsaved"
    | "share_action"
    | "recommendation_actioned"
    | "match_available"
    | "matches_opened"
    | "supply_opened";
  shop_id?: number | null;
  product_id?: number | null;
  broadcast_id?: number | null;
  clan_id?: number | null;
  source?: string | null;
  source_path?: string | null;
  client_event_id?: string | null;
  visible_ms?: number | null;
  visible_ratio?: number | null;
  document_visible?: boolean | null;
}): Promise<any> {
  const sourcePath =
    payload.source_path ??
    (typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}${window.location.hash}`
      : undefined);

  return httpJson(
    "/marketplace/analytics/attention",
    "POST",
    {
      ...payload,
      source: payload.source || "public_shop",
      source_path: sourcePath,
      session_key: marketplaceAttentionSessionKey(),
    },
    { header_clan_id: null, keepalive: true, quiet: true, timeoutMs: 8000 }
  );
}

export async function getPublicShopSpotlightOpportunity(
  gmfnId: string,
  presentationRequestId: string,
  visibilityWindow = 0,
  rotationSeenCampaignIds: number[] = []
): Promise<any> {
  const seenCampaignIds = Array.from(
    new Set(
      rotationSeenCampaignIds
        .map((campaignId) => Math.floor(Number(campaignId) || 0))
        .filter((campaignId) => campaignId > 0)
    )
  ).slice(0, 256);

  return httpJson(
    `/marketplace/public/shop/${encodeURIComponent(String(gmfnId))}/spotlight-opportunity`,
    "GET",
    undefined,
    {
      header_clan_id: null,
      quiet: true,
      timeoutMs: 8000,
      headers: {
        'X-Spotlight-Visibility-Window': String(
          Math.max(0, Math.floor(Number(visibilityWindow) || 0))
        ),
        ...(seenCampaignIds.length > 0
          ? {
              'X-Spotlight-Rotation-Seen-Campaign-Ids': seenCampaignIds.join(','),
            }
          : {}),
        "X-Spotlight-Presentation-Request-Id": presentationRequestId,
      },
    }
  );
}

export async function revalidateSpotlightPresentation(
  presentationToken: string
): Promise<any> {
  return httpJson(
    "/marketplace/spotlight-presentations/revalidate",
    "POST",
    { presentation_token: presentationToken },
    { header_clan_id: null, quiet: true, timeoutMs: 8000 }
  );
}

export async function qualifySpotlightPresentation(payload: {
  presentation_token: string;
  qualification_key?: string | null;
  visible_ms: number;
  visible_ratio: number;
  document_visible: boolean;
  owner_preview?: boolean;
}): Promise<any> {
  return httpJson(
    "/marketplace/spotlight-presentations/qualify",
    "POST",
    payload,
    { header_clan_id: null, keepalive: true, quiet: true, timeoutMs: 8000 }
  );
}
export async function getMarketplaceShopAttentionSummary(
  shopId: number,
  params?: { days?: number }
): Promise<any> {
  return httpJson(
    `/marketplace/analytics/shops/${encodeURIComponent(String(shopId))}/summary${buildQuery({
      days: params?.days ?? 30,
    })}`,
    "GET",
    undefined,
    { header_clan_id: null }
  );
}

export async function createMarketplaceProduct(payload: {
  clan_id?: number | null;
  shop_id: number;
  name: string;
  description?: string | null;
  price?: string | null;
  currency?: string | null;
  pipeline_credit_price?: string | null;
  image_url?: string | null;
  video_url?: string | null;
}): Promise<any> {
  return httpJson("/marketplace/products", "POST", payload);
}

export async function listMarketplaceListingReviewQueue(params: {
  clan_id: number;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/marketplace/listing-review-queue${buildQuery({
      clan_id: params.clan_id,
      limit: params.limit ?? 10,
    })}`,
    "GET",
    undefined,
    { header_clan_id: params.clan_id }
  );
}

export async function decideMarketplaceListingReviewSubmission(
  submissionEventId: number | string,
  payload: {
    clan_id: number;
    decision: "approve" | "reject";
    reviewer_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/marketplace/listing-review-queue/${encodeURIComponent(
      String(submissionEventId)
    )}/decision`,
    "POST",
    payload,
    { header_clan_id: payload.clan_id }
  );
}
export async function getMarketplaceProducts(params?: {
  clan_id?: number | null;
  header_clan_id?: number | null;
  shop_id?: number | null;
  only_active?: boolean;
  include_reposted?: boolean;
  include_private_manage?: boolean;
  limit?: number;
}): Promise<any> {
  const options = buildMarketplaceReadOptions(params);

  return httpJson(
    `/marketplace/products${buildQuery({
      clan_id: params?.clan_id ?? undefined,
      shop_id: params?.shop_id ?? undefined,
      only_active: params?.only_active ?? true,
      include_reposted: params?.include_reposted ?? true,
      include_private_manage: params?.include_private_manage ?? undefined,
      limit: params?.limit ?? 100,
    })}`,
    "GET",
    undefined,
    options
  );
}

export type ProtectedTradeCreatePayload = {
  clan_id?: number | null;
  participant_role?: "seller" | "buyer";
  seller_user_id?: number | null;
  buyer_user_id?: number | null;
  shop_id?: number | null;
  product_id?: number | null;
  vault_access_link_id?: number | null;
  trust_slip_code?: string | null;
  expected_payment_id?: number | null;
  shipment_pack_id?: string | null;
  evidence_pack_id?: string | null;
  item_title?: string | null;
  terms_summary?: string | null;
  amount?: string | null;
  currency?: string | null;
  meta?: Record<string, any> | null;
  source_demand_id?: number | null;
  source_demand_response_id?: number | null;
  source_match_product_id?: number | null;
  source_match_shop_id?: number | null;
  source_match_reason_codes?: string[] | null;
};

export type ProtectedTradeEventPayload = {
  event_type: string;
  note?: string | null;
  agreement_version?: string | null;
  expected_payment_id?: number | null;
  shipment_pack_id?: string | null;
  evidence_pack_id?: string | null;
  trust_slip_code?: string | null;
  meta?: Record<string, any> | null;
};

export type ProtectedTradeEventRecord = {
  id?: number;
  trade_id?: number;
  event_type?: string | null;
  actor_user_id?: number | null;
  status_from?: string | null;
  status_to?: string | null;
  trust_event_id?: number | null;
  note?: string | null;
  meta?: Record<string, any> | null;
  created_at?: string | null;
};

export type ProtectedTradeRecord = {
  id?: number;
  trade_code?: string | null;
  clan_id?: number | null;
  creator_user_id?: number | null;
  seller_user_id?: number | null;
  buyer_user_id?: number | null;
  shop_id?: number | null;
  product_id?: number | null;
  source_demand_response_id?: number | null;
  vault_access_link_id?: number | null;
  trust_slip_code?: string | null;
  expected_payment_id?: number | null;
  shipment_pack_id?: string | null;
  evidence_pack_id?: string | null;
  item_title?: string | null;
  agreement_version?: string | null;
  terms_summary?: string | null;
  amount?: string | number | null;
  currency?: string | null;
  status?: string | null;
  payment_status?: string | null;
  release_status?: string | null;
  receipt_status?: string | null;
  dispute_status?: string | null;
  meta?: Record<string, any> | null;
  created_at?: string | null;
  updated_at?: string | null;
  closed_at?: string | null;
  derived_outcome_state?: string | null;
  derived_outcome_label?: string | null;
  evidence_basis?: string[];
  has_provider_release_event?: boolean;
  has_requester_receipt_event?: boolean;
  has_unresolved_dispute?: boolean;
  has_resolved_dispute_history?: boolean;
  derived_outcome_boundary_note?: string | null;
  derived_settlement_state?: string | null;
  derived_settlement_label?: string | null;
  settlement_evidence_basis?: string[];
  is_financially_settled?: boolean;
  payment_due_after_fulfilment?: boolean;
  derived_settlement_boundary_note?: string | null;
  resolution_proposal_pending?: boolean;
  resolution_proposal_summary?: string | null;
  resolution_proposal_outcome?: "continue_trade" | "cancel_trade" | null;
  resolution_proposed_by_user_id?: number | null;
  events?: ProtectedTradeEventRecord[];
  boundary_note?: string | null;
};

export type VaultVideoEntitlement = {
  id?: number;
  protected_trade_id?: number;
  pipeline_credit_ledger_entry_id?: number | null;
  product_id?: number;
  purchase_amount?: string | null;
  purchase_currency?: string | null;
  status?:
    | "not_created"
    | "awaiting_media"
    | "paid_pending_delivery"
    | "active"
    | "refunded"
    | "revoked"
    | "expired"
    | string;
  delivery_ready?: boolean;
  delivery_started?: boolean;
  delivery_started_at?: string | null;
  refund_ledger_entry_id?: number | null;
  refunded_at?: string | null;
  refund_reason?: string | null;
  refund_eligible?: boolean;
  filename?: string | null;
  content_type?: string | null;
  byte_size?: number | null;
  granted_at?: string | null;
  expires_at?: string | null;
  download_count?: number;
  last_downloaded_at?: string | null;
  boundary_note?: string | null;
  delivery_url?: string | null;
  delivery_url_expires_in_seconds?: number;
};

export async function getVaultVideoEntitlement(
  tradeId: number | string
): Promise<VaultVideoEntitlement> {
  return httpJson(
    `/marketplace/vault-video/trades/${encodeURIComponent(String(Number(tradeId || 0)))}`,
    "GET"
  );
}

export async function getVaultVideoDownloadUrl(
  tradeId: number | string
): Promise<VaultVideoEntitlement> {
  return httpJson(
    `/marketplace/vault-video/trades/${encodeURIComponent(String(Number(tradeId || 0)))}\/download`,
    "GET"
  );
}

export async function purchaseVaultVideoWithPipelineCredit(payload: {
  product_id: number | string;
  idempotency_key: string;
  vault_purchase_access_token: string;
}): Promise<VaultVideoEntitlement> {
  return httpJson(
    `/marketplace/vault-video/products/${encodeURIComponent(String(Number(payload.product_id || 0)))}/purchase`,
    "POST",
    {
      idempotency_key: payload.idempotency_key,
      vault_purchase_access_token: payload.vault_purchase_access_token,
    }
  );
}

export async function getVaultVideoProductEntitlement(payload: {
  product_id: number | string;
  vault_purchase_access_token: string;
}): Promise<VaultVideoEntitlement> {
  return httpJson(
    `/marketplace/vault-video/products/${encodeURIComponent(String(Number(payload.product_id || 0)))}/entitlement${buildQuery({
      vault_purchase_access_token: payload.vault_purchase_access_token,
    })}`,
    "GET"
  );
}

export async function getVaultVideoProductDownloadUrl(payload: {
  product_id: number | string;
  vault_purchase_access_token: string;
}): Promise<VaultVideoEntitlement> {
  return httpJson(
    `/marketplace/vault-video/products/${encodeURIComponent(String(Number(payload.product_id || 0)))}/download${buildQuery({
      vault_purchase_access_token: payload.vault_purchase_access_token,
    })}`,
    "GET"
  );
}

export async function refundVaultVideoBeforeDelivery(payload: {
  product_id: number | string;
  vault_purchase_access_token: string;
  reason?: "bought_by_mistake";
}): Promise<VaultVideoEntitlement> {
  return httpJson(
    `/marketplace/vault-video/products/${encodeURIComponent(String(Number(payload.product_id || 0)))}/refund${buildQuery({
      vault_purchase_access_token: payload.vault_purchase_access_token,
    })}`,
    "POST",
    { reason: payload.reason || "bought_by_mistake" }
  );
}

export type VaultPreviewLease = {
  lease_id: number;
  status: string;
  filename?: string | null;
  content_type?: string | null;
  requested_size_bytes?: number | null;
  actual_size_bytes?: number | null;
  expected_duration_seconds?: number | null;
  actual_duration_seconds?: number | null;
  retention_days?: number | null;
  quoted_credit_cost?: string | null;
  upload_url?: string | null;
  upload_expires_at?: string | null;
  uploaded_at?: string | null;
  expires_at?: string | null;
  preview_product_id?: number | null;
  auto_renew_enabled?: boolean;
}

export type VaultPreviewQuote = {
  quote_key: string;
  service_code: "vault.preview_hosting";
  total_credit_cost: string;
  balance: string;
  resulting_balance: string;
  has_sufficient_balance: boolean;
  expires_at?: string | null;
  storage_pricing?: Record<string, string> | null;
}

export async function createVaultPreviewQuote(input: {
  product_id: number;
  block_id?: number | null;
  retention_days: 1 | 7 | 14 | 30 | 365;
  auto_renew_enabled?: boolean;
  idempotency_key: string;
  file: File;
}): Promise<{ quote: VaultPreviewQuote; validation: Record<string, any> }> {
  const form = new FormData();
  form.set("product_id", String(input.product_id));
  if (input.block_id) form.set("block_id", String(input.block_id));
  form.set("retention_days", String(input.retention_days));
  form.set("auto_renew_enabled", input.auto_renew_enabled ? "true" : "false");
  form.set("idempotency_key", input.idempotency_key);
  form.set("file", input.file, input.file.name || "vault-preview.mp4");
  return httpMultipart("/marketplace/vault-preview/quotes", form);
}

export async function prepareVaultPreviewFile(input: { file: File }): Promise<File> {
  const form = new FormData();
  form.set("file", input.file, input.file.name || "vault-preview.mp4");
  const headers: Record<string, string> = { Accept: "video/mp4" };
  const tok = getAccessToken();
  if (tok) headers.Authorization = `Bearer ${tok}`;
  const response = await fetchWithTimeout(
    buildUrl("/marketplace/vault-preview/prepare"),
    { method: "POST", headers, body: form },
    DEFAULT_MULTIPART_TIMEOUT_MS,
  );
  if (!response.ok) throw new HttpStatusError(response.status, await parseError(response));
  const blob = await response.blob();
  return new File([blob], "gsn-vault-preview.mp4", {
    type: blob.type || "video/mp4",
    lastModified: Date.now(),
  });
}

export async function spendVaultPreviewQuote(input: {
  quote_key: string;
  idempotency_key: string;
}): Promise<{ spend: { result: VaultPreviewLease } }> {
  return httpJson(
    `/marketplace/vault-preview/quotes/${encodeURIComponent(input.quote_key)}/spend`,
    "POST",
    { idempotency_key: input.idempotency_key, confirmed: true },
  );
}

export async function uploadVaultPreviewToPermit(input: {
  upload_url: string;
  file: File;
  content_type?: string | null;
}): Promise<void> {
  const response = await fetchWithTimeout(
    input.upload_url,
    {
      method: "PUT",
      headers: { "Content-Type": input.content_type || input.file.type || "video/mp4" },
      body: input.file,
    },
    DEFAULT_MULTIPART_TIMEOUT_MS,
  );
  if (!response.ok) throw new HttpStatusError(response.status, "Vault preview upload failed");
}

export async function completeVaultPreviewUpload(leaseId: number): Promise<{ lease: VaultPreviewLease }> {
  return httpJson(
    `/marketplace/vault-preview/leases/${encodeURIComponent(String(leaseId))}/complete`,
    "POST",
  );
}

export async function createVaultPreviewRenewalQuote(input: {
  lease_id: number;
  idempotency_key: string;
}): Promise<{ quote: VaultPreviewQuote }> {
  return httpJson(
    `/marketplace/vault-preview/leases/${encodeURIComponent(String(input.lease_id))}/renewal-quote`,
    "POST",
    { idempotency_key: input.idempotency_key },
  );
}

export async function renewVaultPreview(input: {
  lease_id: number;
  quote_key: string;
  idempotency_key: string;
}): Promise<{ spend: { result: VaultPreviewLease } }> {
  return httpJson(
    `/marketplace/vault-preview/leases/${encodeURIComponent(String(input.lease_id))}/renew`,
    "POST",
    { quote_key: input.quote_key, idempotency_key: input.idempotency_key, confirmed: true },
  );
}

export type ProtectedTradePaymentReference = {
  expected_payment_id: number;
  protected_trade_id: number;
  trade_code: string;
  payment_reference: string;
  item_title: string;
  amount: string | number;
  currency: string;
  account_name: string;
  account_number: string;
  bank_name: string;
  sort_code?: string | null;
  routing_number?: string | null;
  iban?: string | null;
  swift_bic?: string | null;
  country?: string | null;
  direct_to_seller: true;
  automatic_bank_reconciliation: false;
  boundary_note: string;
  due_at?: string | null;
};

export async function previewProtectedTradePaymentReference(
  tradeId: number
): Promise<ProtectedTradePaymentReference> {
  return httpJson(
    `/protected-trades/${encodeURIComponent(String(tradeId))}/payment-reference/preview`,
    "POST"
  );
}

export async function createProtectedTradePaymentReference(
  tradeId: number
): Promise<ProtectedTradePaymentReference> {
  return httpJson(
    `/protected-trades/${encodeURIComponent(String(tradeId))}/payment-reference`,
    "POST"
  );
}

export async function createProtectedTrade(
  payload: ProtectedTradeCreatePayload
): Promise<ProtectedTradeRecord> {
  return httpJson("/protected-trades", "POST", payload);
}

export async function listProtectedTrades(params?: {
  status?: string | null;
  limit?: number;
}): Promise<ProtectedTradeRecord[]> {
  const out = await httpJson(
    `/protected-trades${buildQuery({
      status: params?.status ?? undefined,
      limit: params?.limit ?? 20,
    })}`,
    "GET"
  );
  return Array.isArray(out) ? out : rowsFromApi(out);
}

export async function getProtectedTrade(
  tradeId: number | string
): Promise<ProtectedTradeRecord> {
  return httpJson(
    `/protected-trades/${encodeURIComponent(String(Number(tradeId || 0)))}`,
    "GET"
  );
}

export async function addProtectedTradeEvent(
  tradeId: number,
  payload: ProtectedTradeEventPayload
): Promise<ProtectedTradeEventRecord> {
  return httpJson(
    `/protected-trades/${encodeURIComponent(String(tradeId))}/events`,
    "POST",
    payload
  );
}

export type MerchantStripeReadiness = {
  configured: boolean;
  merchant_user_id: number;
  connected_account_id?: string | null;
  country?: string | null;
  default_currency?: string | null;
  stripe_mode: string;
  onboarding_status: string;
  details_submitted: boolean;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  eligible: boolean;
  boundary: string;
};

export type MerchantPaymentAttempt = {
  attempt_id: number;
  trade_id: number;
  trade_code: string;
  payment_method: "stripe" | "bank_transfer" | string;
  status: string;
  amount_minor: number;
  currency: string;
  checkout_url?: string | null;
  bank_transfer_next_step?: string | null;
  payment_confirmation_separate_from_delivery: boolean;
  boundary: string;
};

export async function getMerchantStripeReadiness(): Promise<MerchantStripeReadiness> {
  return httpJson("/merchant-checkout/me/stripe/readiness", "GET");
}

export async function beginMerchantStripeOnboarding(input: {
  country?: string;
  return_url: string;
  refresh_url: string;
}): Promise<MerchantStripeReadiness & { onboarding_url: string }> {
  return httpJson("/merchant-checkout/me/stripe/onboarding", "POST", {
    country: input.country || "GB",
    return_url: input.return_url,
    refresh_url: input.refresh_url,
  });
}

export async function syncMerchantStripeReadiness(): Promise<MerchantStripeReadiness> {
  return httpJson("/merchant-checkout/me/stripe/readiness/sync", "POST");
}

export async function createMerchantCheckout(input: {
  product_id?: number | null;
  shop_id?: number | null;
  trade_id?: number | null;
  quantity?: number;
  checkout_channel: "shop" | "conversation";
  conversation_id?: number | null;
  payment_method: "stripe" | "bank_transfer";
  fulfilment_method: "collection" | "delivery" | "on_request";
  agreed_product_amount?: string | null;
  delivery_amount?: string;
  idempotency_key: string;
}): Promise<MerchantPaymentAttempt> {
  return httpJson("/merchant-checkout/orders", "POST", {
    ...input,
    quantity: input.quantity || 1,
    delivery_amount: input.delivery_amount || "0.00",
  });
}

export type GsnHouseCampaignDestination = {
  clan_id: number;
  community_name: string;
  community_code?: string | null;
  community_domain_id?: number | null;
  community_domain_name?: string | null;
  eligible: boolean;
  reason_code: string;
  reason: string;
  addressable_active_member_accounts?: number;
  placement_broadcast_id?: number | null;
  placement_serving_status?: string | null;
  placement_authorized_expires_at?: string | null;
  policy_eligible?: boolean;
  delivery_eligible?: boolean;
  destination_withdrawal_audit?: {
    event_id: number;
    actor_user_id: number;
    clan_id: number;
    placement_broadcast_id?: number | null;
    reason?: string | null;
    invalidated_presentation_count: number;
    remaining_serving_destination_count: number;
    created_at?: string | null;
  } | null;
};

export type GsnHouseCampaignGovernanceBoundary = {
  publisher?: string;
  publisher_gmfn_id?: string;
  duration_hours?: number;
  community_endorsement?: boolean;
  trust_signal?: boolean;
  member_advertising_credit_consumed?: boolean;
  [key: string]: unknown;
};

export type GsnHouseCampaignDestinationCatalogue = {
  items: GsnHouseCampaignDestination[];
  returned_count: number;
  matching_total: number;
  eligible_count: number;
  excluded_count: number;
  offset: number;
  limit: number;
  has_more: boolean;
  next_offset?: number | null;
  previous_offset?: number | null;
  query?: string | null;
  governance_boundary?: GsnHouseCampaignGovernanceBoundary;
};

export type GsnHouseCampaignSchedule = {
  mode: 'normal' | 'timed_interval' | string;
  timed: boolean;
  state?: 'upcoming' | 'active' | 'ended' | string;
  starts_at?: string | null;
  ends_at?: string | null;
  interval_minutes?: number | null;
  timezone_label?: string | null;
  requested_slot_count?: number;
  due_slot_count?: number;
  qualified_slot_count?: number;
  unfilled_due_slot_count?: number;
  guarantee?: string;
  premium_pricing_status?: string;
};

export type GsnHouseCampaignPreview = {
  requested_clan_ids: number[];
  eligible_clan_ids: number[];
  eligible_destinations: GsnHouseCampaignDestination[];
  eligible_count: number;
  excluded_destinations: GsnHouseCampaignDestination[];
  excluded_count: number;
  governance_boundary?: GsnHouseCampaignGovernanceBoundary;
  schedule?: GsnHouseCampaignSchedule;
  audience?: {
    metric: string;
    distinct_accounts: number;
    connected_now?: number | null;
    connected_now_status?: string;
  };
  commercial_equivalence?: {
    status: string;
    promotion_count: number;
    eligible_destination_count: number;
    chargeable_days: number;
    scheduled_opportunities_per_promotion?: number;
    repost_equivalent_credits: number;
    quoted_amount_gbp: string;
    formula?: string;
    financial_effect: string;
    peak_time_surcharge_status?: string;
  };
};

export type GsnHouseCampaignPublication = {
  ok: boolean;
  item?: Record<string, any> | null;
  items?: Array<Record<string, any>>;
  propagated_clan_ids?: number[];
  propagated_count?: number;
  eligible_destinations?: GsnHouseCampaignDestination[];
  excluded_destinations?: GsnHouseCampaignDestination[];
  excluded_count?: number;
  governance_boundary?: GsnHouseCampaignGovernanceBoundary;
  idempotent_replay?: boolean;
  member_advertising_credit_consumed?: boolean;
  schedule?: GsnHouseCampaignSchedule;
};

export type GsnHouseCampaignReport = {
  campaign_id: number;
  state: "live" | "on_hold" | "stopped" | "expired" | string;
  status?: string | null;
  serving_status?: string | null;
  source_kind?: string | null;
  publisher: string;
  publisher_gmfn_id: string;
  created_at?: string | null;
  activated_at?: string | null;
  expires_at?: string | null;
  ended_at?: string | null;
  can_stop: boolean;
  content: {
    message: string;
    image_url?: string | null;
    video_url?: string | null;
    advertiser_contact_phone?: string | null;
  };
  delivery: {
    placement_count: number;
    currently_eligible_destination_count: number;
    currently_excluded_destination_count: number;
    currently_policy_eligible_destination_count?: number;
    withdrawn_destination_count?: number;
    max_delivery_rounds: number;
    consumed_delivery_rounds: number;
    remaining_delivery_rounds: number;
    issued_presentation_count: number;
    qualified_presentation_count: number;
    unique_qualified_viewer_accounts: number;
  };
  schedule?: GsnHouseCampaignSchedule;
  destinations: GsnHouseCampaignDestination[];
  audience?: GsnHouseCampaignPreview['audience'];
  commercial_equivalence?: GsnHouseCampaignPreview['commercial_equivalence'];
  withdrawal_audit?: {
    event_id: number;
    actor_user_id: number;
    reason?: string | null;
    invalidated_presentation_count: number;
    created_at?: string | null;
  } | null;
  reporting_boundary: string;
  governance_boundary?: GsnHouseCampaignGovernanceBoundary;
};

export type GsnHouseCampaignOperations = {
  ok: boolean;
  current?: GsnHouseCampaignReport | null;
  active: GsnHouseCampaignReport[];
  active_count: number;
  active_offset: number;
  active_limit: number;
  active_has_more: boolean;
  active_next_offset?: number | null;
  active_previous_offset?: number | null;
  active_inventory_limit: number;
  active_inventory_remaining: number;
  history: GsnHouseCampaignReport[];
  history_count: number;
  history_offset: number;
  history_limit: number;
  history_has_more: boolean;
  history_next_offset?: number | null;
  history_previous_offset?: number | null;
  items: GsnHouseCampaignReport[];
  returned_count: number;
  reporting_boundary: string;
};

export type SpotlightSimulationProgramme = {
  plan_id: string;
  booking_id: string;
  draft_reference?: string | null;
  programme_type: "house_campaign" | "merchant_purchase" | "sponsor_programme";
  advert: {
    advert_id: string;
    media_ids: string[];
    selected_media_count: number;
    one_advert_identity: boolean;
  };
  authorised_audience: {
    community_ids: number[];
    selected_community_count: number;
    fixed_person_target?: number | null;
    fixed_person_ceiling?: number | null;
  };
  quote: {
    quote_id: string;
    service_code: string;
    protocol_version: string;
    credits: number;
    unit_price_gbp: string;
    quoted_amount_gbp: string;
    funding_classification: "paid" | "sponsored" | "gifted" | "waived" | "house";
    collection_status: string;
    live_pipeline_credit_debit: string;
    simulated_pipeline_credit_commitment: string;
  };
  entitlement: {
    total_opportunities: number;
    by_daypart: Record<string, number>;
    selection_does_not_multiply_entitlement: boolean;
    per_media_outcomes: Array<{
      media_id: string;
      allocated_opportunities: number;
      by_daypart: Record<string, number>;
    }>;
  };
  schedule: {
    service_date: string;
    timezone: string;
    region: string;
    starts_at: string;
    expires_at: string;
    service_ends_at?: string;
    permitted_windows?: string[];
    dayparts: Array<{
      code: string;
      starts_at: string;
      ends_at: string;
      allocated_opportunities: number;
    }>;
    inactive_windows?: Array<{
      code: string;
      starts_at: string;
      ends_at: string;
      allocated_opportunities: number;
      policy: string;
    }>;
    authoritative_timezone_source?: string;
    browser_timezone_authoritative?: boolean;
  };
  capacity: {
    status: string;
    has_conflict: boolean;
    by_daypart: Record<string, any>;
    conflicts: Array<{ code: string; message: string }>;
    live_capacity_changed: boolean;
    unknown_capacity_is_unlimited?: boolean;
  };
  lifecycle: {
    state: string;
    reversible_pause_authority: string;
    serving_authority: string;
    permanent_stop_authority: string;
    pause_is_permanent_stop: boolean;
    general_pause_resume_available?: boolean;
    correction_hold_is_general_pause?: boolean;
  };
  actual_delivery?: {
    state: string;
    purchased_opportunities: number;
    supplied_opportunities: number;
    supplied_by_daypart?: Record<string, number>;
    considered_by_selection_system?: number;
    considered_counts_as_supplied?: boolean;
    missed_opportunities?: number;
    missed_by_daypart?: Record<string, number>;
    shortfall_reason?: string | null;
    qualifying_impressions: number;
    recognised_unique_reach: number;
    remedy?: Record<string, any>;
    reporting_equation_balanced?: boolean;
    note?: string;
  };
};

export type SpotlightSimulationBoard = {
  ok: boolean;
  simulation: boolean;
  preview_fingerprint?: string;
  settings: Record<string, any>;
  programmes: SpotlightSimulationProgramme[];
  batch_summary: Record<string, any>;
  programme_board?: {
    default_view: "day" | "week";
    available_views: string[];
    accessible_list: SpotlightSimulationProgramme[];
    programme_count: number;
    source_classifications: string[];
    filters?: Record<string, string[]>;
    day_view?: {
      service_date: string;
      authoritative_timezone: string;
      rows: Array<{
        code: string;
        starts_at: string;
        ends_at: string;
        policy: string;
        programmes: Array<{
          plan_id: string;
          allocated_opportunities: number;
          status: string;
          capacity_status: string;
        }>;
      }>;
    };
    week_overview?: {
      starts_on: string;
      days: Array<{
        service_date: string;
        programme_count: number;
        planned_opportunities: number;
        plan_ids: string[];
      }>;
    };
    overnight_policy?: string;
  };
  interrupted_batch_recovery?: Record<string, any>;
  frequency_continuity_proof?: Record<string, any>;
  contract_change_rejection_proof?: Record<string, any>;
  authority_reuse?: Record<string, string>;
  remaining_live_decisions?: string[];
};

export type SpotlightCommercialBoard = {
  ok: boolean;
  enabled: boolean;
  live_collection_enabled: boolean;
  contract_version: string;
  bookings: Array<{
    booking_id: number;
    booking_key: string;
    campaign_id: number;
    funding_classification: string;
    status: string;
    schedule: { community_id: number; region_code: string; timezone: string; service_date: string; starts_at: string; ends_at: string };
    opportunities: {
      purchased: number;
      reserved: number;
      scheduled: number;
      supplied: number;
      made_available: number;
      visible_presentations: number;
      missed: number;
      outstanding: number;
    };
    measurement: {
      qualifying_impressions: number;
      recognised_unique_viewers: number | null;
      reach_privacy_suppressed: boolean;
      no_sales_claim: string;
      attribution_scope: string;
    };
    finance: Record<string, any>;
    remedy?: Record<string, any> | null;
    restored_service_credit_obligations?: Array<Record<string, any>>;
  }>;
  audit_history: Array<{ id: number; booking_id?: number | null; event_type: string; actor_user_id?: number | null; detail: Record<string, any>; created_at: string }>;
  boundaries: Record<string, string>;
};

export async function listAdminGsnHouseCampaigns(
  params: { limit?: number; active_offset?: number; history_offset?: number } = {}
): Promise<GsnHouseCampaignOperations> {
  const limit = Number(params.limit || 20);
  const activeOffset = Number(params.active_offset || 0);
  const historyOffset = Number(params.history_offset || 0);
  const out = await httpJson(
    `/marketplace/admin/gsn-house-campaigns${buildQuery({
      limit,
      active_offset: activeOffset,
      history_offset: historyOffset,
    })}`,
    "GET",
    undefined,
    { header_clan_id: null }
  );
  return {
    ...out,
    current: out?.current || null,
    active: Array.isArray(out?.active) ? out.active : out?.current ? [out.current] : [],
    active_count: Number(out?.active_count || (out?.current ? 1 : 0)),
    active_offset: Number(out?.active_offset || 0),
    active_limit: Number(out?.active_limit || limit),
    active_has_more: Boolean(out?.active_has_more),
    active_next_offset: out?.active_next_offset == null ? null : Number(out.active_next_offset),
    active_previous_offset: out?.active_previous_offset == null ? null : Number(out.active_previous_offset),
    active_inventory_limit: Number(out?.active_inventory_limit || 0),
    active_inventory_remaining: Number(out?.active_inventory_remaining || 0),
    history: Array.isArray(out?.history) ? out.history : [],
    history_count: Number(out?.history_count || 0),
    history_offset: Number(out?.history_offset || 0),
    history_limit: Number(out?.history_limit || limit),
    history_has_more: Boolean(out?.history_has_more),
    history_next_offset: out?.history_next_offset == null ? null : Number(out.history_next_offset),
    history_previous_offset: out?.history_previous_offset == null ? null : Number(out.history_previous_offset),
    items: Array.isArray(out?.items) ? out.items : [],
  };
}

export async function stopAdminGsnHouseCampaign(
  campaignId: number,
  payload: { reason: string; confirm_withdrawal: boolean }
): Promise<{ ok: boolean; idempotent_replay: boolean; campaign: GsnHouseCampaignReport }> {
  return httpJson(
    `/marketplace/admin/gsn-house-campaigns/${encodeURIComponent(String(campaignId))}/stop`,
    "POST",
    payload,
    { header_clan_id: null }
  );
}

export async function stopAdminGsnHouseCampaignDestination(
  campaignId: number,
  clanId: number,
  payload: { reason: string; confirm_withdrawal: boolean }
): Promise<{
  ok: boolean;
  idempotent_replay: boolean;
  destination_withdrawal_audit?: GsnHouseCampaignDestination["destination_withdrawal_audit"];
  campaign: GsnHouseCampaignReport;
}> {
  return httpJson(
    `/marketplace/admin/gsn-house-campaigns/${encodeURIComponent(String(campaignId))}/destinations/${encodeURIComponent(String(clanId))}/stop`,
    "POST",
    payload,
    { header_clan_id: null }
  );
}

export async function discardAdminGsnHouseCampaignReviewMedia(
  mediaUrl: string
): Promise<{ ok: boolean; status: string; provider?: string | null; boundary?: string }> {
  return httpJson(
    "/marketplace/admin/gsn-house-campaigns/media/discard",
    "POST",
    { media_url: mediaUrl },
    { header_clan_id: null }
  );
}

export async function listAdminGsnHouseCampaignDestinations(params?: {
  q?: string | null;
  limit?: number;
  offset?: number;
}): Promise<GsnHouseCampaignDestinationCatalogue> {
  const out = await httpJson(
    `/marketplace/admin/gsn-house-campaigns/destinations${buildQuery({
      q: String(params?.q || "").trim() || undefined,
      limit: params?.limit ?? 100,
      offset: params?.offset ?? 0,
    })}`,
    "GET",
    undefined,
    { header_clan_id: null }
  );

  return {
    ...out,
    items: Array.isArray(out?.items) ? out.items : [],
  };
}

export async function previewAdminGsnHouseCampaign(payload: {
  clan_ids: number[];
  promotion_count?: number;
  expires_at?: string | null;
  schedule?: {
    starts_at: string;
    ends_at: string;
    interval_minutes: number;
    timezone_label?: string | null;
  } | null;
}): Promise<GsnHouseCampaignPreview> {
  return httpJson(
    "/marketplace/admin/gsn-house-campaigns/preview",
    "POST",
    payload,
    { header_clan_id: null }
  );
}

export async function createAdminGsnHouseCampaign(payload: {
  clan_ids: number[];
  message: string;
  image_url?: string | null;
  video_url?: string | null;
  advertiser_contact_phone: string;
  expires_at: string;
  schedule?: {
    starts_at: string;
    ends_at: string;
    interval_minutes: number;
    timezone_label?: string | null;
  } | null;
  idempotency_key: string;
}): Promise<GsnHouseCampaignPublication> {
  return httpJson(
    "/marketplace/admin/gsn-house-campaigns",
    "POST",
    payload,
    { header_clan_id: null }
  );
}

export async function createMarketplaceBroadcast(payload: {
  clan_id?: number | null;
  shop_id?: number | null;
  message: string;
  image_url?: string | null;
  video_url?: string | null;
  expires_at?: string | null;
  priority_mode?: string | null;
  visibility_scope?: string | null;
  source_product_id?: number | null;
  idempotency_key?: string | null;
}): Promise<any> {
  const effectiveClanId =
    payload?.clan_id === undefined ? getSelectedClanId() : payload?.clan_id;

  const clanId = Number(effectiveClanId || 0);
  const shopId = Number(payload?.shop_id || 0);
  const message = String(payload?.message || "").trim();
  const imageUrl = String(payload?.image_url || "").trim();
  const videoUrl = String(payload?.video_url || "").trim();
  const expiresAt = normalizeApiDateTime(payload?.expires_at);
  const priorityMode = String(payload?.priority_mode || "").trim();
  const visibilityScope = String(payload?.visibility_scope || "").trim();
  const sourceProductId = Number(payload?.source_product_id || 0);
  const idempotencyKey =
    String(payload?.idempotency_key || "").trim() ||
    globalThis.crypto?.randomUUID?.() ||
    `spotlight-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  if (!message && !imageUrl && !videoUrl) {
    throw new Error("message, image_url, or video_url is required");
  }

  const baseBody: Record<string, any> = {
    message: message || "Spotlight update",
    idempotency_key: idempotencyKey,
  };

  if (imageUrl) {
    baseBody.image_url = imageUrl;
  }

  if (videoUrl) {
    baseBody.video_url = videoUrl;
  }

  if (expiresAt) {
    baseBody.expires_at = expiresAt;
  }

  if (priorityMode) {
    baseBody.priority_mode = priorityMode;
  }

  if (visibilityScope) {
    baseBody.visibility_scope = visibilityScope;
  }

  if (shopId > 0) {
    baseBody.shop_id = shopId;
  }

  if (sourceProductId > 0) {
    baseBody.source_product_id = sourceProductId;
  }

  const options =
    payload && Object.prototype.hasOwnProperty.call(payload, "clan_id")
      ? { header_clan_id: payload.clan_id ?? null }
      : undefined;

  const attempts: Record<string, any>[] = [
    clanId > 0 ? { ...baseBody, clan_id: clanId } : { ...baseBody },
    { ...baseBody },
    {
      ...baseBody,
      content: baseBody.message,
      text: baseBody.message,
    },
  ];

  let lastError: unknown = null;

  for (const body of attempts) {
    try {
      const created = await httpJson(
        "/marketplace/broadcasts",
        "POST",
        body,
        options
      );
      clearStartupSectionCacheByLabel("getMarketplaceBroadcasts");
      return created;
    } catch (err) {
      lastError = err;
      if (!(err instanceof HttpStatusError) || err.status !== 400) {
        throw err;
      }
    }
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error("Marketplace broadcast creation failed");
}

export async function getMarketplaceBroadcasts(params?: {
  clan_id?: number | null;
  active_only?: boolean;
  limit?: number;
  offset?: number;
  fresh?: boolean;
}): Promise<any> {
  if (params?.fresh) {
    clearStartupSectionCacheByLabel("getMarketplaceBroadcasts");
  }
  const effectiveClanId =
    params?.clan_id === undefined ? getSelectedClanId() : params?.clan_id;
  const clanWasImplicit =
    params?.clan_id === undefined &&
    Number.isFinite(Number(effectiveClanId)) &&
    Number(effectiveClanId) > 0;

  const options =
    params && Object.prototype.hasOwnProperty.call(params, "clan_id")
      ? { header_clan_id: params.clan_id ?? null }
      : undefined;

  const attempts = [
    {
      clan_id: effectiveClanId ?? undefined,
      active_only:
        typeof params?.active_only === "boolean"
          ? params.active_only
          : undefined,
      limit: params?.limit ?? 100,
      offset: params?.offset ?? 0,
    },
    {
      clan_id: effectiveClanId ?? undefined,
      limit: params?.limit ?? 100,
      offset: params?.offset ?? 0,
    },
    {
      limit: params?.limit ?? 100,
      offset: params?.offset ?? 0,
    },
  ];

  return cachedStartupSectionRead(
    startupSectionCacheKey("getMarketplaceBroadcasts", {
      clan_id: effectiveClanId ?? "none",
      active_only:
        typeof params?.active_only === "boolean" ? params.active_only : "any",
      limit: params?.limit ?? 100,
      offset: params?.offset ?? 0,
      header_clan_id: options?.header_clan_id ?? "implicit",
    }),
    async () => {
      let lastError: unknown = null;

      for (const queryParams of attempts) {
        try {
          return await httpJson(
            `/marketplace/broadcasts${buildQuery(queryParams)}`,
            "GET",
            undefined,
            options
          );
        } catch (err) {
          lastError = err;
          const tryingClanScopedAttempt =
            Object.prototype.hasOwnProperty.call(queryParams, "clan_id") &&
            Number.isFinite(Number((queryParams as any)?.clan_id)) &&
            Number((queryParams as any)?.clan_id) > 0;
          const canRecoverFromImplicitStaleClan =
            clanWasImplicit &&
            tryingClanScopedAttempt &&
            err instanceof HttpStatusError &&
            err.status === 403;

          if (
            !(err instanceof HttpStatusError) ||
            (err.status !== 400 && !canRecoverFromImplicitStaleClan)
          ) {
            throw err;
          }
        }
      }

      if (lastError instanceof Error) throw lastError;
      throw new Error("Marketplace broadcasts request failed");
    }
  );
}

export async function createMarketplaceFeed(payload: {
  clan_id?: number | null;
  message: string;
  image_url?: string | null;
  expires_at?: string | null;
}): Promise<any> {
  return createMarketplaceBroadcast(payload);
}

export async function getMarketplaceFeed(params?: {
  clan_id?: number | null;
  active_only?: boolean;
  limit?: number;
}): Promise<any> {
  return getMarketplaceBroadcasts(params);
}

export async function createMarketplaceRepost(payload: {
  product_id: number;
  target_clan_id?: number;
  target_community_code?: string;
  duration_days?: number;
  idempotency_key?: string | null;
}): Promise<any> {
  const idempotencyKey =
    String(payload?.idempotency_key || "").trim() ||
    globalThis.crypto?.randomUUID?.() ||
    `spotlight-repost-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return httpJson(
    `/marketplace/products/${encodeURIComponent(
      String(payload.product_id)
    )}/repost`,
    "POST",
    {
      target_clan_id: payload.target_clan_id,
      target_community_code: payload.target_community_code,
      duration_days: payload.duration_days,
      idempotency_key: idempotencyKey,
    }
  );
}

export async function getMarketplaceRepostTargetSuggestions(
  productId: number,
  params?: {
    limit?: number;
  }
): Promise<any> {
  return httpJson(
    `/marketplace/products/${encodeURIComponent(
      String(productId)
    )}/repost-targets${buildQuery({
      limit: params?.limit ?? 6,
    })}`,
    "GET"
  );
}

export async function createSpotlightPaymentInstruction(payload: {
  clan_id: number;
  shop_id: number;
  quantity_total: number;
  amount?: string | null;
  currency?: string;
  visibility_scope?: string;
}): Promise<any> {
  return httpJson("/payment-instructions/spotlight", "POST", {
    clan_id: payload.clan_id,
    shop_id: payload.shop_id,
    quantity_total: payload.quantity_total,
    amount: payload.amount ?? undefined,
    currency: payload.currency || "GBP",
    visibility_scope: payload.visibility_scope || "direct_communities",
  });
}

export async function createCommunityPackagePaymentInstruction(payload: {
  clan_id: number;
  package_code: string;
  quantity_total?: number;
  shop_id?: number | null;
  amount?: string | null;
  currency?: string;
}): Promise<any> {
  return httpJson("/payment-instructions/community-package", "POST", {
    clan_id: payload.clan_id,
    package_code: payload.package_code,
    quantity_total: payload.quantity_total ?? 1,
    shop_id: payload.shop_id ?? undefined,
    amount: payload.amount ?? undefined,
    currency: payload.currency || "GBP",
  });
}

export async function createPipelineCreditTopupPaymentInstruction(payload: {
  clan_id: number;
  amount: string;
  currency?: string;
  note?: string | null;
}): Promise<any> {
  return httpJson("/payment-instructions/pipeline-credit-topup", "POST", {
    clan_id: payload.clan_id,
    amount: payload.amount,
    currency: payload.currency || "GBP",
    note: payload.note ?? undefined,
  });
}
export async function getCommunityPipelineCreditStatus(payload: {
  clan_id: number;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/pipeline-credits/community-status${buildQuery({
      clan_id: payload.clan_id,
      limit: payload.limit ?? 10,
    })}`,
    "GET"
  );
}
export async function getPipelineCreditProviderGates(): Promise<any> {
  return httpJson("/pipeline-credits/provider-gates", "GET");
}

export async function getCommunityPipelineCreditProviderGates(payload: {
  clan_id: number;
}): Promise<any> {
  return httpJson(
    `/pipeline-credits/community-provider-gates${buildQuery({
      clan_id: payload.clan_id,
    })}`,
    "GET"
  );
}

export async function acknowledgeSpotlightPresentationSupply(payload: {
  presentation_token: string;
  visible_ratio: number;
  document_visible: boolean;
  owner_preview?: boolean;
}): Promise<any> {
  return httpJson(
    "/marketplace/spotlight-presentations/supplied",
    "POST",
    payload,
    { header_clan_id: null, keepalive: true, quiet: true, timeoutMs: 8000 }
  );
}

export async function getAdminSpotlightSimulationProgrammeBoard(): Promise<SpotlightSimulationBoard> {
  return httpJson(
    "/marketplace/admin/gsn-house-campaigns/programme-board",
    "GET",
    undefined,
    { header_clan_id: null }
  );
}

export async function getAdminSpotlightCommercialProgrammeBoard(): Promise<SpotlightCommercialBoard> {
  return httpJson(
    "/marketplace/admin/gsn-house-campaigns/programme-board/commercial",
    "GET",
    undefined,
    { header_clan_id: null }
  );
}

export async function previewAdminSpotlightCommercialProgramme(payload: {
  campaign_id: number;
  clan_id: number;
  quantity: number;
  funding_classification: "merchant_paid" | "sponsor_funded" | "gifted" | "waived" | "house";
  region_code: string;
  timezone: string;
  service_date: string;
  booking_key?: string | null;
}): Promise<any> {
  return httpJson(
    "/marketplace/admin/gsn-house-campaigns/programme-board/commercial/preview",
    "POST",
    payload,
    { header_clan_id: null }
  );
}

export async function previewAdminSpotlightSimulationProgrammes(payload: {
  programmes: Array<{
    plan_id: string;
    advert_id: string;
    media_ids: string[];
    community_ids: number[];
    credits: number;
    funding_classification: "paid" | "sponsored" | "gifted" | "waived" | "house";
    service_date: string;
    timezone: string;
    region: string;
    draft_reference?: string | null;
    permitted_windows?: Array<"morning" | "afternoon" | "evening">;
    expires_at?: string | null;
  }>;
  existing_reservations?: Record<string, number>;
}): Promise<SpotlightSimulationBoard> {
  return httpJson(
    "/marketplace/admin/gsn-house-campaigns/programme-board/preview",
    "POST",
    payload,
    { header_clan_id: null }
  );
}

export async function getPipelineCreditPricingCatalogue(payload?: {
  region_code?: string;
  currency?: string;
}): Promise<any> {
  return httpJson(
    `/pipeline-credits/admin/pricing-catalogue${buildQuery({
      region_code: payload?.region_code || "global",
      currency: payload?.currency || "GBP",
    })}`,
    "GET"
  );
}

export async function previewPipelineCreditSpotlightTerms(payload: {
  terms: Record<string, any>;
  credit_market?: string;
}): Promise<any> {
  return httpJson("/pipeline-credits/admin/spotlight-terms/preview", "POST", {
    terms: payload.terms,
    credit_market: payload.credit_market || "global",
  });
}

export async function updatePipelineCreditSpotlightTerms(payload: {
  terms: Record<string, any>;
  credit_market?: string;
}): Promise<any> {
  return httpJson("/pipeline-credits/admin/spotlight-terms", "PUT", {
    terms: payload.terms,
    credit_market: payload.credit_market || "global",
  });
}

export async function updatePipelineCreditPricingPolicy(payload: {
  region_code?: string;
  currency?: string;
  credits_per_currency_unit: string;
}): Promise<any> {
  return httpJson("/pipeline-credits/admin/pricing-policy", "PUT", {
    region_code: payload.region_code || "global",
    currency: payload.currency || "GBP",
    credits_per_currency_unit: payload.credits_per_currency_unit,
  });
}

export async function updatePipelineCreditCommercialControl(payload: {
  lifecycle_status:
    | "research"
    | "draft"
    | "shadow"
    | "pilot"
    | "enforced"
    | "suspended";
  decision_note?: string | null;
}): Promise<any> {
  return httpJson("/pipeline-credits/admin/commercial-control", "PUT", {
    lifecycle_status: payload.lifecycle_status,
    decision_note: payload.decision_note ?? null,
  });
}

export async function updatePipelineCreditAcquisitionPack(
  profileCode: string,
  payload: {
    profile_label: string;
    country_codes: string[];
    currency: string;
    pack_code: string;
    credit_quantity: string;
    cash_amount: string;
    lifecycle_status:
      | "research"
      | "draft"
      | "shadow"
      | "pilot"
      | "enforced"
      | "suspended"
      | "retired";
    decision_note?: string | null;
  }
): Promise<any> {
  return httpJson(
    `/pipeline-credits/admin/acquisition-packs/${encodeURIComponent(profileCode)}`,
    "PUT",
    {
      profile_label: payload.profile_label,
      country_codes: payload.country_codes,
      currency: payload.currency,
      pack_code: payload.pack_code,
      credit_quantity: payload.credit_quantity,
      cash_amount: payload.cash_amount,
      lifecycle_status: payload.lifecycle_status,
      decision_note: payload.decision_note ?? null,
    }
  );
}

export async function updatePipelineCreditServicePrice(
  serviceCode: string,
  payload: {
    region_code?: string;
    pricing_mode: "fixed_credits" | "conversion" | "storage_byte_retention";
    credit_cost?: string | null;
    cash_reference_amount?: string | null;
    cash_reference_currency?: string;
    duration_days?: number | null;
    unit_label?: string | null;
    credit_market?: string | null;
    terms?: Record<string, unknown> | null;
  }
): Promise<any> {
  return httpJson(
    `/pipeline-credits/admin/service-prices/${encodeURIComponent(serviceCode)}`,
    "PUT",
    {
      region_code: payload.region_code || "global",
      pricing_mode: payload.pricing_mode,
      credit_cost: payload.credit_cost || undefined,
      cash_reference_amount: payload.cash_reference_amount || undefined,
      cash_reference_currency: payload.cash_reference_currency || "GBP",
      duration_days: payload.duration_days || undefined,
      unit_label: payload.unit_label || undefined,
      credit_market: payload.credit_market || undefined,
      terms: payload.terms || undefined,
    }
  );
}

export async function getPipelineCreditServiceCatalogue(payload?: {
  region_code?: string;
  currency?: string;
}): Promise<any> {
  return httpJson(
    `/pipeline-credits/service-catalogue${buildQuery({
      region_code: payload?.region_code || "global",
      currency: payload?.currency || "GBP",
    })}`,
    "GET"
  );
}

export type PipelineCreditAcquisitionPack = {
  id: number;
  profile_code: string;
  profile_label: string;
  country_codes: string[];
  currency: string;
  pack_code: string;
  version: number;
  credit_quantity: string;
  cash_amount: string;
  lifecycle_status: string;
  decision_note?: string | null;
  payment_methods?: { bank_transfer?: boolean; stripe?: boolean };
};

export type PipelineCreditCustomerAcquisition = {
  id: number;
  acquisition_key: string;
  pack_version_id: number;
  credit_market: string;
  expected_payment_id: number;
  reference: string | null;
  due_at: string | null;
  payment_status: string | null;
  customer_state: string;
  application_status: string;
  payment_exception?: string | null;
  cash_amount: string;
  currency: string;
  credit_quantity: string;
  allocated_credit_amount: string;
  remaining_credit_amount: string;
  refund_cash_classified: string;
  funding_classification: string;
  status: string;
  payment_method?: "bank_transfer" | "stripe";
  provider_payment_status?: string | null;
  provider_session_id?: string | null;
  provider_checkout_url?: string | null;
  settlement?: Record<string, unknown> | null;
  settlement_country?: string | null;
  reference_max_length?: number | null;
  real_collection_performed_by_this_endpoint: boolean;
};

export async function createPipelineCreditCustomerAcquisition(payload: {
  clan_id: number;
  pack_version_id: number;
  country_code: string;
  idempotency_key: string;
  payment_method?: "bank_transfer" | "stripe";
}): Promise<{
  ok: boolean;
  acquisition: PipelineCreditCustomerAcquisition;
  settlement: Record<string, unknown> | null;
  payment_method?: "bank_transfer" | "stripe";
  payment_attempt?: {
    id: number;
    status: string;
    provider_session_id?: string | null;
    checkout_url?: string | null;
  } | null;
}> {
  return httpJson("/pipeline-credits/acquisitions/customer", "POST", {
    ...payload,
    payment_method: payload.payment_method || "bank_transfer",
  });
}

export async function listMyPipelineCreditCustomerAcquisitions(
  limit: number = 20
): Promise<{
  ok: boolean;
  acquisitions: PipelineCreditCustomerAcquisition[];
  recoverable_after_app_close: boolean;
}> {
  return httpJson(
    `/pipeline-credits/acquisitions/customer${buildQuery({ limit })}`,
    "GET"
  );
}

export async function getMyPipelineCreditServiceBalance(
  regionCode: string = "global"
): Promise<any> {
  return httpJson(
    `/pipeline-credits/me-service-balance${buildQuery({ region_code: regionCode })}`,
    "GET"
  );
}

export async function createPipelineCreditServiceQuote(payload: {
  service_code: string;
  quantity: number;
  region_code?: string;
  context?: Record<string, unknown>;
  idempotency_key: string;
}): Promise<any> {
  return httpJson("/pipeline-credits/service-quotes", "POST", {
    service_code: payload.service_code,
    quantity: payload.quantity,
    region_code: payload.region_code || "global",
    context: payload.context || {},
    idempotency_key: payload.idempotency_key,
  });
}

export async function spendPipelineCreditServiceQuote(payload: {
  quote_key: string;
  idempotency_key: string;
}): Promise<any> {
  return httpJson("/pipeline-credits/service-spends", "POST", payload);
}
export async function getCommunityPackageStatus(payload: {
  clan_id: number;
  shop_id?: number | null;
}): Promise<any> {
  return httpJson(
    `/payment-instructions/community-package/status${buildQuery({
      clan_id: payload.clan_id,
      shop_id: payload.shop_id ?? undefined,
    })}`,
    "GET",
    undefined,
    { header_clan_id: payload.clan_id }
  );
}

export async function listMyPaymentInstructionExpectedPayments(payload: {
  clan_id: number;
  expected_type?: string;
  status?: string;
  currency?: string;
  limit?: number;
}): Promise<any> {
  return httpJson(
    `/payment-instructions/my/expected${buildQuery({
      clan_id: payload.clan_id,
      expected_type: payload.expected_type,
      status: payload.status,
      currency: payload.currency,
      limit: payload.limit ?? 100,
    })}`,
    "GET",
    undefined,
    { header_clan_id: payload.clan_id }
  );
}

export async function getMyRoscaObligations(payload?: {
  clan_id?: number | null;
  limit?: number;
}): Promise<any> {
  const queryParams = {
      clan_id: payload?.clan_id ?? undefined,
      limit: payload?.limit ?? 20,
    };
  return cachedStartupSectionRead(
    startupSectionCacheKey("getMyRoscaObligations", queryParams),
    () =>
      httpJson(
        `/rosca/obligations/me${buildQuery(queryParams)}`,
        "GET"
      )
  );
}

export async function getRoscaCycles(payload: {
  clan_id: number;
}): Promise<any> {
  return httpJson(
    `/rosca/cycles${buildQuery({
      clan_id: payload.clan_id,
    })}`,
    "GET",
    undefined,
    { header_clan_id: payload.clan_id }
  );
}

export async function createRoscaCycle(payload: {
  clan_id: number;
  title?: string | null;
  contribution_amount: string;
  currency?: string | null;
  interval_days?: number | null;
  member_user_ids?: number[] | null;
  payout_order_user_ids?: number[] | null;
  note?: string | null;
}): Promise<any> {
  return httpJson(
    "/rosca/cycles",
    "POST",
    {
      clan_id: payload.clan_id,
      title: payload.title || "Community ROSCA cycle",
      contribution_amount: payload.contribution_amount,
      currency: payload.currency || "GBP",
      interval_days: payload.interval_days ?? 30,
      member_user_ids: payload.member_user_ids ?? undefined,
      payout_order_user_ids: payload.payout_order_user_ids ?? undefined,
      note: payload.note ?? undefined,
    },
    { header_clan_id: payload.clan_id }
  );
}

export async function recordRoscaCyclePayout(payload: {
  clan_id: number;
  cycle_id: string;
  round_number: number;
  note?: string | null;
}): Promise<any> {
  return httpJson(
    `/rosca/cycles/${encodeURIComponent(
      payload.cycle_id
    )}/rounds/${encodeURIComponent(String(payload.round_number))}/payout${buildQuery({
      clan_id: payload.clan_id,
    })}`,
    "POST",
    {
      note: payload.note ?? undefined,
    },
    { header_clan_id: payload.clan_id }
  );
}

export type ParticipantRoscaRunOut = {
  id: number;
  public_id: string;
  status: string;
  name: string;
  amount: string | number;
  currency: string;
  frequency_unit: string;
  frequency_interval: number;
  participant_count_required: number;
  round_count: number;
  start_rule: string;
  start_at?: string | null;
  rotation_method: string;
  terms_version: number;
  terms_hash: string;
  origin_clan_id?: number | null;
  created_by_user_id: number;
  coordinator_user_id: number;
  external_money_moved_by_gsn: boolean;
  activated_at?: string | null;
  cancelled_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
  participants: ParticipantRoscaParticipantOut[];
  obligations: ParticipantRoscaObligationOut[];
  boundary_note?: string;
};

export type ParticipantRoscaParticipantOut = {
  id: number;
  user_id: number;
  role: string;
  status: string;
  rotation_position?: number | null;
  accepted_terms_version?: number | null;
  accepted_terms_hash?: string | null;
  accepted_at?: string | null;
  acceptance_source?: string | null;
  invited_at?: string | null;
  responded_at?: string | null;
};

export type ParticipantRoscaObligationOut = {
  id: number;
  rosca_run_id: number;
  participant_id: number;
  user_id: number;
  round_number: number;
  obligation_type: string;
  amount: string | number;
  currency: string;
  amount_recorded: string | number;
  amount_outstanding: string | number;
  due_at?: string | null;
  state: string;
  external_reference?: string | null;
  reported_by_user_id?: number | null;
  reported_at?: string | null;
  confirmed_by_user_id?: number | null;
  confirmed_at?: string | null;
};

export async function listMyParticipantRoscaRuns(): Promise<{
  count: number;
  runs: ParticipantRoscaRunOut[];
}> {
  return httpJson("/rosca-runs/me", "GET");
}

export async function getParticipantRoscaRun(runId: number | string): Promise<ParticipantRoscaRunOut> {
  return httpJson(`/rosca-runs/${encodeURIComponent(String(runId))}`, "GET");
}

export async function createParticipantRoscaDraft(payload: {
  name: string;
  amount: string;
  currency?: string | null;
  frequency_unit?: string | null;
  frequency_interval?: number | null;
  participant_count_required: number;
  round_count: number;
  start_rule?: string | null;
  start_at?: string | null;
  rotation_method?: string | null;
  origin_clan_id?: number | null;
  note?: string | null;
}): Promise<ParticipantRoscaRunOut> {
  return httpJson("/rosca-runs/drafts", "POST", {
    name: payload.name,
    amount: payload.amount,
    currency: payload.currency || "GBP",
    frequency_unit: payload.frequency_unit || "monthly",
    frequency_interval: payload.frequency_interval ?? 1,
    participant_count_required: payload.participant_count_required,
    round_count: payload.round_count,
    start_rule: payload.start_rule || "on_all_acceptance",
    start_at: payload.start_at || null,
    rotation_method: payload.rotation_method || "explicit_order",
    origin_clan_id: payload.origin_clan_id ?? null,
    note: payload.note ?? null,
  });
}

export async function inviteParticipantRoscaParticipant(payload: {
  run_id: number;
  invitee_gsn_id: string;
  rotation_position: number;
  role?: string | null;
}): Promise<ParticipantRoscaParticipantOut> {
  return httpJson(`/rosca-runs/${encodeURIComponent(String(payload.run_id))}/invitations`, "POST", {
    invitee_gsn_id: payload.invitee_gsn_id,
    rotation_position: payload.rotation_position,
    role: payload.role || "participant",
  });
}

export async function acceptParticipantRoscaInvitation(payload: {
  run_id: number;
  terms_version: number;
  terms_hash: string;
}): Promise<ParticipantRoscaParticipantOut> {
  return httpJson(`/rosca-runs/${encodeURIComponent(String(payload.run_id))}/participants/me/accept`, "POST", {
    terms_version: payload.terms_version,
    terms_hash: payload.terms_hash,
    acceptance_source: "app",
  });
}

export async function declineParticipantRoscaInvitation(payload: {
  run_id: number;
  reason?: string | null;
}): Promise<ParticipantRoscaParticipantOut> {
  return httpJson(`/rosca-runs/${encodeURIComponent(String(payload.run_id))}/participants/me/decline`, "POST", {
    reason: payload.reason ?? null,
  });
}

export async function activateParticipantRoscaRun(runId: number | string): Promise<ParticipantRoscaRunOut> {
  return httpJson(`/rosca-runs/${encodeURIComponent(String(runId))}/activate`, "POST");
}

export async function recordParticipantRoscaContribution(payload: {
  run_id: number;
  obligation_id: number;
  amount_recorded: string;
  external_reference?: string | null;
  note?: string | null;
}): Promise<ParticipantRoscaObligationOut> {
  return httpJson(
    `/rosca-runs/${encodeURIComponent(String(payload.run_id))}/obligations/${encodeURIComponent(
      String(payload.obligation_id)
    )}/contribution-records`,
    "POST",
    {
      amount_recorded: payload.amount_recorded,
      external_reference: payload.external_reference ?? null,
      note: payload.note ?? null,
    }
  );
}

export async function getMarketplaceShopSpotlightStatus(shopId: number): Promise<any> {
  return httpJson(
    `/marketplace/shops/${encodeURIComponent(String(shopId))}/spotlight-status`,
    "GET"
  );
}

export async function getMarketplaceProductReposts(
  productId: number
): Promise<any> {
  return httpJson(
    `/marketplace/products/${encodeURIComponent(String(productId))}/reposts`,
    "GET"
  );
}

export async function createMarketplaceReview(_payload: {
  clan_id?: number | null;
  product_id?: number | null;
  shop_id?: number | null;
  rating: number;
  review_text?: string | null;
}): Promise<any> {
  void _payload;
  return {
    ok: false,
    detail: "Marketplace reviews are not open for this item right now.",
  };
}

/* =========================
   LIGHTWEIGHT INSIGHT
   ========================= */

export async function getDailyInsight(): Promise<any> {
  const cacheKey = "public-daily-insight";
  const cached = readTimedCacheWithin(
    dailyInsightCache,
    cacheKey,
    DAILY_INSIGHT_CACHE_MS
  );
  if (cached) return cached;

  if (!dailyInsightInFlight) {
    dailyInsightInFlight = httpJsonPaths(
      ["/public/daily-insight", "/daily-insight"],
      "GET",
      undefined,
      {
        includeAuth: false,
        quiet: true,
      }
    )
      .then((out) => {
        dailyInsightCache = { key: cacheKey, value: out, storedAt: Date.now() };
        return out;
      })
      .finally(() => {
        dailyInsightInFlight = null;
      });
  }

  try {
    return await dailyInsightInFlight;
  } catch {
    return {
      text: "Stay consistent. Small positive actions strengthen long-term trust.",
      source: "GSN Market Wisdom",
    };
  }
}

export async function getMarketWisdomRecommendation(params: {
  context?: string | null;
  clan_id?: number | string | null;
  signals?: string[];
} = {}): Promise<any> {
  const query = new URLSearchParams();
  const context = String(params.context || "").trim();
  const clanId = String(params.clan_id || "").trim();
  if (context) query.set("context", context);
  if (clanId) query.set("clan_id", clanId);
  for (const signal of params.signals || []) {
    const value = String(signal || "").trim();
    if (value) query.append("signals", value);
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return httpJson(`/market-wisdom/recommendation${suffix}`, "GET");
}

export async function recordMarketWisdomExposure(payload: {
  public_id: string;
  action?: "shown" | "opened" | "dismissed" | "acted_on";
  clan_id?: number | string | null;
  feedback?: string | null;
  outcome_signal?: string | null;
}): Promise<any> {
  return httpJson("/market-wisdom/exposures", "POST", payload);
}

export async function sendMarketWisdomFeedback(payload: {
  exposure_id: number;
  public_id: string;
  clan_id?: number | string | null;
  feedback: "helpful" | "already_doing" | "not_relevant" | "wrong_context";
  outcome_signal?: string | null;
}): Promise<any> {
  return httpJson("/market-wisdom/feedback", "POST", payload);
}

/* =========================
   UTIL
   ========================= */

export async function safeCopy(text: string): Promise<boolean> {
  const t = String(text || "").trim();
  if (!t) return false;

  if (
    typeof navigator !== "undefined" &&
    (navigator as any)?.clipboard?.writeText
  ) {
    try {
      await (navigator as any).clipboard.writeText(t);
      return true;
    } catch {
      return tryLegacyCopy(t);
    }
  }

  return tryLegacyCopy(t);
}

function tryLegacyCopy(text: string): boolean {
  try {
    if (typeof document === "undefined") return false;
    const win = document.defaultView;
    const scrollX = win?.scrollX ?? 0;
    const scrollY = win?.scrollY ?? 0;
    const restoreScroll = () => win?.scrollTo(scrollX, scrollY);
    const activeElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const selection = document.getSelection();
    const selectedRanges =
      selection && selection.rangeCount > 0
        ? Array.from({ length: selection.rangeCount }, (_unused, index) =>
            selection.getRangeAt(index).cloneRange()
          )
        : [];

    const ta = document.createElement("textarea");
    ta.value = text;
    ta.readOnly = true;
    ta.setAttribute("readonly", "true");
    ta.setAttribute("aria-hidden", "true");
    ta.setAttribute("inputmode", "none");
    ta.tabIndex = -1;
    ta.style.position = "fixed";
    ta.style.left = "1px";
    ta.style.top = "1px";
    ta.style.width = "1px";
    ta.style.height = "1px";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    ta.style.zIndex = "-1";
    ta.style.fontSize = "16px";
    ta.style.caretColor = "transparent";
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true });
    restoreScroll();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);

    try {
      return document.execCommand("copy");
    } catch {
      // Legacy copy can fail in restricted browser contexts.
      return false;
    } finally {
      ta.remove();
      activeElement?.focus({ preventScroll: true });
      if (selection && selectedRanges.length > 0) {
        selection.removeAllRanges();
        selectedRanges.forEach((range) => selection.addRange(range));
      }
      restoreScroll();
      win?.requestAnimationFrame(restoreScroll);
    }
  } catch {
    // Copy is best-effort only.
    return false;
  }
}

/* =========================
   BEHAVIOUR / TRUST COMMAND CENTRE
   ========================= */

export async function getBehaviourMetrics(userId: number): Promise<any> {
  return httpJson(
    `/admin/behaviour/metrics/${encodeURIComponent(String(userId))}`,
    "GET"
  );
}

/* =========================
   TRUST COMMAND CENTRE / ADMIN ANALYTICS
   ========================= */

export async function getAdminTrustWhy(userId: number): Promise<any> {
  return httpJson(
    `/admin/trust/why/${encodeURIComponent(String(userId))}`,
    "GET"
  );
}

export async function getAdminTrustEvidenceSnapshot(
  userId: number
): Promise<any> {
  return httpJson(
    `/admin/trust/evidence/${encodeURIComponent(String(userId))}`,
    "GET"
  );
}

export async function getAdminTrustRecompute(userId: number): Promise<any> {
  return httpJson(
    `/admin/trust/recompute/${encodeURIComponent(String(userId))}`,
    "GET"
  );
}

export async function applyAdminTrustRecompute(userId: number): Promise<any> {
  return httpJson(
    `/admin/trust/recompute/${encodeURIComponent(String(userId))}/apply`,
    "POST"
  );
}

export async function getTrustWhyMe(params?: {
  limit?: number;
  event_type?: string;
  include_policy_timeline?: boolean;
}): Promise<any> {
  const queryParams = {
      limit: params?.limit,
      event_type: params?.event_type,
      include_policy_timeline: params?.include_policy_timeline,
    };
  return cachedStartupSectionRead(
    startupSectionCacheKey("getTrustWhyMe", queryParams),
    () =>
      httpJson(
        `/trust/me/why${buildQuery(queryParams)}`,
        "GET"
      )
  );
}

export async function getTrustWhyUser(userId: number): Promise<any> {
  return httpJson(`/trust/why/${encodeURIComponent(String(userId))}`, "GET");
}

export async function deleteMarketplaceBroadcast(
  broadcastId: number
): Promise<any> {
  return httpJson(
    `/marketplace/broadcasts/${encodeURIComponent(String(broadcastId))}`,
    "DELETE"
  );
}

export async function holdSpotlightForCorrection(campaignId: number): Promise<any> {
  return httpJson(
    `/marketplace/spotlight-campaigns/${encodeURIComponent(String(campaignId))}/correction-hold`,
    "POST",
    {}
  );
}

export async function replaceSpotlightContent(
  campaignId: number,
  payload: {
    message: string;
    image_url?: string | null;
    video_url?: string | null;
    source_product_id?: number | null;
  }
): Promise<any> {
  return httpJson(
    `/marketplace/spotlight-campaigns/${encodeURIComponent(String(campaignId))}/replace`,
    "POST",
    payload
  );
}

export async function withdrawSpotlightPermanently(campaignId: number): Promise<any> {
  return httpJson(
    `/marketplace/spotlight-campaigns/${encodeURIComponent(String(campaignId))}/withdraw`,
    "POST",
    {}
  );
}

export async function uploadPaymentInstructionProofFile(
  expectedPaymentId: number,
  file: File,
  clanId: number,
  reference: string
): Promise<unknown> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("clan_id", String(clanId));
  fd.append("reference", String(reference || ""));

  return httpMultipart(
    `/payment-instructions/expected/${encodeURIComponent(String(expectedPaymentId))}/proof`,
    fd
  );
}

export type MarketplaceR2UploadUrlInput = {
  filename: string;
  content_type: string;
  media_type: "image" | "video";
  clan_id?: number | null;
  expires?: number | null;
};

export type MarketplaceR2UploadUrlResponse = {
  ok: boolean;
  storage_provider: "cloudflare_r2";
  media_type: "image" | "video";
  object_key: string;
  upload_url: string;
  public_url: string;
  max_bytes: number;
  pipeline_credit_gate?: any;
  spend_account_scope?: "community" | "configured_provider_account" | string;
  boundary?: string;
};

export async function createMarketplaceR2UploadUrl(
  input: MarketplaceR2UploadUrlInput
): Promise<MarketplaceR2UploadUrlResponse> {
  const effectiveClanId = Number(input.clan_id ?? getSelectedClanId() ?? 0);
  const body: Record<string, any> = {
    filename: String(input.filename || ""),
    content_type: String(input.content_type || ""),
    media_type: input.media_type,
  };

  if (effectiveClanId > 0) {
    body.clan_id = effectiveClanId;
  }

  if (input.expires != null) {
    body.expires = Number(input.expires);
  }

  return httpJson("/marketplace/media/r2-upload-url", "POST", body, {
    header_clan_id: effectiveClanId > 0 ? effectiveClanId : null,
  });
}

export type MarketplaceR2FileUploadInput = {
  file: File;
  media_type?: "image" | "video";
  clan_id?: number | null;
  expires?: number | null;
};

export async function uploadMarketplaceFileToR2(
  input: MarketplaceR2FileUploadInput
): Promise<MarketplaceR2UploadUrlResponse> {
  const file = input.file;
  const contentType = String(file.type || "application/octet-stream");
  const mediaType =
    input.media_type ?? (contentType.toLowerCase().startsWith("video/") ? "video" : "image");
  const presign = await createMarketplaceR2UploadUrl({
    filename: file.name || "upload.bin",
    content_type: contentType,
    media_type: mediaType,
    clan_id: input.clan_id ?? null,
    expires: input.expires ?? null,
  });

  const maxBytes = Number(presign.max_bytes || 0);
  if (maxBytes > 0 && file.size > maxBytes) {
    throw new Error(
      `File is too large. Maximum allowed is ${Math.floor(maxBytes / (1024 * 1024))}MB.`
    );
  }

  const uploadRes = await fetchWithTimeout(
    presign.upload_url,
    {
      method: "PUT",
      headers: {
        "Content-Type": contentType,
      },
      body: file,
    },
    DEFAULT_MULTIPART_TIMEOUT_MS
  );

  if (!uploadRes.ok) {
    throw new HttpStatusError(uploadRes.status, await parseError(uploadRes));
  }

  return presign;
}

export async function uploadMarketplaceImageFile(
  file: File,
  clanId?: number | null,
  deliveryProfile?: "marketplace" | "spotlight" | "vault",
  originalFile?: File | null,
  paidVaultPreview?: { leaseId: number; productId: number } | null,
  finishProfile?: "conservative" | "studio",
): Promise<any> {
  const fd = new FormData();
  fd.append("file", file);
  if (originalFile) fd.append("original_file", originalFile);
  if (deliveryProfile) fd.append("delivery_profile", deliveryProfile);
  if (finishProfile) fd.append("finish_profile", finishProfile);
  if (paidVaultPreview) {
    fd.append("vault_preview_lease_id", String(paidVaultPreview.leaseId));
    fd.append("vault_product_id", String(paidVaultPreview.productId));
  }

  const effectiveClanId = Number(clanId ?? getSelectedClanId() ?? 0);
  if (effectiveClanId > 0) {
    fd.append("clan_id", String(effectiveClanId));
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  const tok = getAccessToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;

  if (effectiveClanId > 0) {
    headers["X-Clan-Id"] = String(effectiveClanId);
  }

  let res: Response;
  try {
    res = await fetchWithTimeout(
      buildUrl("/marketplace/media/image"),
      {
        method: "POST",
        headers,
        body: fd,
      },
      deliveryProfile === "vault"
        ? VAULT_MEDIA_UPLOAD_TIMEOUT_MS
        : MARKETPLACE_IMAGE_UPLOAD_TIMEOUT_MS
    );
  } catch (error) {
    throw mediaUploadTransportError(
      deliveryProfile === "vault" ? "Vault cover upload" : "Marketplace image upload",
      "/marketplace/media/image",
      error
    );
  }

  if (!res.ok) throw new HttpStatusError(res.status, await parseError(res));
  return readJsonOrTextSafe(res);
}

export type MarketplaceVideoFinishOptions = {
  profile: 'gsn_natural';
  durationSeconds: 5 | 10;
  shopId: number;
  title?: string;
};

export type MarketplaceVideoSoundMode = "mix" | "replace";

export type MarketplaceVideoSoundOptions = {
  file: File;
  mode: MarketplaceVideoSoundMode;
  rightsConfirmed: boolean;
  source: "file" | "recording";
};

export async function uploadMarketplaceImageReelFile(
  file: File,
  clanId: number | null | undefined,
  finish: MarketplaceVideoFinishOptions,
  sound?: MarketplaceVideoSoundOptions | null
): Promise<any> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("duration_seconds", String(finish.durationSeconds));
  fd.append("shop_id", String(finish.shopId));
  if (finish.title?.trim()) fd.append("title", finish.title.trim());

  if (sound) {
    fd.append("sound_file", sound.file);
    fd.append("sound_mode", "replace");
    fd.append("sound_rights_confirmed", String(sound.rightsConfirmed));
  }


  const effectiveClanId = Number(clanId ?? getSelectedClanId() ?? 0);
  if (effectiveClanId > 0) {
    fd.append("clan_id", String(effectiveClanId));
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  const tok = getAccessToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;
  if (effectiveClanId > 0) headers["X-Clan-Id"] = String(effectiveClanId);

  const res = await fetchWithTimeout(
    buildUrl("/marketplace/media/image-reel"),
    {
      method: "POST",
      headers,
      body: fd,
    },
    DEFAULT_MULTIPART_TIMEOUT_MS
  );

  if (!res.ok) throw new HttpStatusError(res.status, await parseError(res));
  return readJsonOrTextSafe(res);
}

export async function uploadMarketplaceVideoFile(
  file: File,
  durationSeconds?: number | null,
  clanId?: number | null,
  finish?: MarketplaceVideoFinishOptions | null,
  sound?: MarketplaceVideoSoundOptions | null,
  deliveryProfile?: "marketplace" | "spotlight" | "vault",
  vaultLessonScope?: string | null,
  vaultUploadOperationId?: string | null
): Promise<any> {
  const fd = new FormData();
  fd.append("file", file);

  if (durationSeconds != null) {
    fd.append("duration_seconds", String(durationSeconds));
  }

  const effectiveClanId = Number(clanId ?? getSelectedClanId() ?? 0);
  if (effectiveClanId > 0) {
    fd.append("clan_id", String(effectiveClanId));
  }

  if (finish) {
    fd.append("finish_profile", finish.profile);
    fd.append("finish_duration_seconds", String(finish.durationSeconds));
    fd.append("finish_shop_id", String(finish.shopId));
    if (finish.title?.trim()) fd.append("finish_title", finish.title.trim());
  }

  if (sound) {
    fd.append("sound_file", sound.file);
    fd.append("sound_mode", sound.mode);
    fd.append("sound_rights_confirmed", String(sound.rightsConfirmed));
  }

  if (deliveryProfile) {
    fd.append("delivery_profile", deliveryProfile);
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  const tok = getAccessToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;

  if (effectiveClanId > 0) {
    headers["X-Clan-Id"] = String(effectiveClanId);
  }

  if (deliveryProfile === "vault") {
    if (vaultLessonScope?.trim()) {
      fd.append("vault_lesson_scope", vaultLessonScope.trim());
    }
    if (vaultUploadOperationId?.trim()) {
      fd.append("vault_upload_operation_id", vaultUploadOperationId.trim());
      headers["Idempotency-Key"] = vaultUploadOperationId.trim();
    }
  }

  let res: Response;
  try {
    res = await fetchWithTimeout(
      buildUrl("/marketplace/media/video"),
      {
        method: "POST",
        headers,
        body: fd,
      },
      deliveryProfile === "vault"
        ? VAULT_MEDIA_UPLOAD_TIMEOUT_MS
        : DEFAULT_MULTIPART_TIMEOUT_MS
    );
  } catch (error) {
    throw mediaUploadTransportError(
      deliveryProfile === "vault" ? "Vault video upload" : "Marketplace video upload",
      "/marketplace/media/video",
      error
    );
  }

  if (!res.ok) throw new HttpStatusError(res.status, await parseError(res));
  return readJsonOrTextSafe(res);
}

/* =========================
   COMMUNITY PROFILE IMAGE
   ========================= */

function pickFirstCommunityImageText(...values: any[]): string {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

function resolveCommunityProfileImageClanId(arg1: any, arg2?: any): number | null {
  const candidates = [
    arg1?.clan_id,
    arg1?.community_id,
    arg1?.id,
    typeof arg1 === "number" || typeof arg1 === "string" ? arg1 : null,
    arg2,
    getSelectedClanId(),
  ];

  for (const candidate of candidates) {
    const n = Number(candidate || 0);
    if (Number.isFinite(n) && n > 0) return n;
  }

  return null;
}

function resolveCommunityProfileImageUrl(arg1: any, arg2?: any): string {
  return pickFirstCommunityImageText(
    arg1?.image_url,
    arg1?.profile_image_url,
    arg1?.community_image_url,
    arg1?.marketplace_image_url,
    arg1?.cover_image_url,
    arg1?.banner_url,
    arg1?.url,
    typeof arg2 === "string" ? arg2 : null
  );
}

function shouldTryNextCommunityImageAttempt(err: unknown): boolean {
  return (
    err instanceof HttpStatusError &&
    (err.status === 400 ||
      err.status === 404 ||
      err.status === 405 ||
      err.status === 409 ||
      err.status === 422)
  );
}

async function readCommunityImageResponseSafe(res: Response): Promise<any> {
  const text = await readTextSafe(res);
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function normalizeCommunityImageUploadPayload(payload: any): any {
  const imageUrl = pickFirstCommunityImageText(
    payload?.image_url,
    payload?.url,
    payload?.file_url,
    payload?.path,
    payload?.location,
    payload?.media_url,
    payload?.item?.image_url,
    payload?.item?.url,
    payload?.item?.file_url,
    payload?.item?.path,
    payload?.data?.image_url,
    payload?.data?.url,
    payload?.data?.file_url,
    payload?.data?.path,
    typeof payload === "string" ? payload : null
  );

  if (!imageUrl) {
    return payload;
  }

  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    return {
      ...payload,
      image_url: imageUrl,
      profile_image_url: imageUrl,
      community_image_url: imageUrl,
      url: imageUrl,
    };
  }

  return {
    ok: true,
    image_url: imageUrl,
    profile_image_url: imageUrl,
    community_image_url: imageUrl,
    url: imageUrl,
  };
}

async function postCommunityImageFileToPath(
  path: string,
  file: File,
  clanId?: number | null
): Promise<any> {
  const fd = new FormData();
  fd.append("file", file);

  const effectiveClanId = Number(clanId ?? getSelectedClanId() ?? 0);
  if (effectiveClanId > 0) {
    fd.append("clan_id", String(effectiveClanId));
    fd.append("community_id", String(effectiveClanId));
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  const tok = getAccessToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;

  if (effectiveClanId > 0) {
    headers["X-Clan-Id"] = String(effectiveClanId);
  }

  const res = await fetchWithTimeout(
    buildUrl(path),
    {
      method: "POST",
      headers,
      body: fd,
    },
    DEFAULT_MULTIPART_TIMEOUT_MS
  );

  if (!res.ok) {
    throw new HttpStatusError(res.status, await parseError(res));
  }

  return readCommunityImageResponseSafe(res);
}

export async function uploadCommunityProfileImageFile(
  file: File,
  clanId?: number | null
): Promise<any> {
  const effectiveClanId = Number(clanId ?? getSelectedClanId() ?? 0);

  const paths = [
    "/marketplace/media/image",
    "/marketplace/media/upload-image",
    "/marketplace/upload/image",
    "/media/image",
    "/media/upload/image",
    "/uploads/image",
    effectiveClanId > 0
      ? `/clans/${encodeURIComponent(String(effectiveClanId))}/profile-image/upload`
      : "",
    effectiveClanId > 0
      ? `/clans/${encodeURIComponent(
          String(effectiveClanId)
        )}/community-profile-image/upload`
      : "",
    effectiveClanId > 0
      ? `/clans/${encodeURIComponent(String(effectiveClanId))}/image/upload`
      : "",
  ].filter(Boolean);

  let lastError: unknown = null;

  for (const path of paths) {
    try {
      const out = await postCommunityImageFileToPath(
        path,
        file,
        effectiveClanId || undefined
      );
      return normalizeCommunityImageUploadPayload(out);
    } catch (err) {
      lastError = err;
      if (shouldTryNextCommunityImageAttempt(err)) {
        continue;
      }
      throw err;
    }
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error("Community profile image upload failed.");
}

export async function setCommunityProfileImage(
  arg1: any,
  arg2?: any
): Promise<any> {
  const clanId = resolveCommunityProfileImageClanId(arg1, arg2);
  const imageUrl = resolveCommunityProfileImageUrl(arg1, arg2);

  if (!clanId) {
    throw new Error("clan_id is required");
  }

  if (!imageUrl) {
    throw new Error("image_url is required");
  }

  const options: RequestOptions = { header_clan_id: clanId };

  const paths = [
    `/clans/${encodeURIComponent(String(clanId))}/profile-image`,
    `/clans/${encodeURIComponent(String(clanId))}/community-profile-image`,
    `/clans/${encodeURIComponent(String(clanId))}/image`,
    `/clans/${encodeURIComponent(String(clanId))}`,
    `/marketplace/communities/${encodeURIComponent(
      String(clanId)
    )}/profile-image`,
    `/marketplace/clans/${encodeURIComponent(String(clanId))}/profile-image`,
  ];

  const bodies = [
    { image_url: imageUrl },
    { profile_image_url: imageUrl },
    { community_image_url: imageUrl },
    { marketplace_image_url: imageUrl },
    { cover_image_url: imageUrl },
    { banner_url: imageUrl },
    { url: imageUrl },
    { clan_id: clanId, image_url: imageUrl },
    { clan_id: clanId, profile_image_url: imageUrl },
    { clan_id: clanId, community_image_url: imageUrl },
    { clan_id: clanId, marketplace_image_url: imageUrl },
  ];

  const methods: Array<"PATCH" | "POST" | "PUT"> = ["PATCH", "POST", "PUT"];

  let lastError: unknown = null;

  for (const path of paths) {
    for (const method of methods) {
      for (const body of bodies) {
        try {
          return await httpJson(path, method, body, options);
        } catch (err) {
          lastError = err;
          if (shouldTryNextCommunityImageAttempt(err)) {
            continue;
          }
          throw err;
        }
      }
    }
  }

  if (
    lastError instanceof HttpStatusError &&
    shouldTryNextCommunityImageAttempt(lastError)
  ) {
    return {
      ok: true,
      detail:
        "Image uploaded, but GSN could not save it permanently yet. Keep this image here until permanent saving is ready.",
      image_url: imageUrl,
      profile_image_url: imageUrl,
      community_image_url: imageUrl,
      url: imageUrl,
    };
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error("Community profile image could not be set.");
}

export async function removeCommunityProfileImage(arg1?: any): Promise<any> {
  const clanId = resolveCommunityProfileImageClanId(arg1);

  if (!clanId) {
    throw new Error("clan_id is required");
  }

  const options: RequestOptions = { header_clan_id: clanId };

  const paths = [
    `/clans/${encodeURIComponent(String(clanId))}/profile-image`,
    `/clans/${encodeURIComponent(String(clanId))}/community-profile-image`,
    `/clans/${encodeURIComponent(String(clanId))}/image`,
    `/clans/${encodeURIComponent(String(clanId))}`,
    `/marketplace/communities/${encodeURIComponent(
      String(clanId)
    )}/profile-image`,
    `/marketplace/clans/${encodeURIComponent(String(clanId))}/profile-image`,
  ];

  let lastError: unknown = null;

  for (const path of paths) {
    try {
      return await httpJson(path, "DELETE", undefined, options);
    } catch (err) {
      lastError = err;
      if (!shouldTryNextCommunityImageAttempt(err)) {
        throw err;
      }
    }
  }

  const clearBodies = [
    { image_url: null },
    { profile_image_url: null },
    { community_image_url: null },
    { marketplace_image_url: null },
    { cover_image_url: null },
    { banner_url: null },
    { remove: true },
    { clear: true },
    { delete_image: true },
    { clan_id: clanId, image_url: null },
    { clan_id: clanId, profile_image_url: null },
    { clan_id: clanId, community_image_url: null },
  ];

  const clearMethods: Array<"PATCH" | "POST" | "PUT"> = ["PATCH", "POST", "PUT"];

  for (const path of paths) {
    for (const method of clearMethods) {
      for (const body of clearBodies) {
        try {
          return await httpJson(path, method, body, options);
        } catch (err) {
          lastError = err;
          if (shouldTryNextCommunityImageAttempt(err)) {
            continue;
          }
          throw err;
        }
      }
    }
  }

  if (
    lastError instanceof HttpStatusError &&
    shouldTryNextCommunityImageAttempt(lastError)
  ) {
    return {
      ok: true,
      detail:
        "GSN could not remove the saved image permanently yet, but this page can clear the current image.",
    };
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error("Community profile image could not be removed.");
}

export async function getJoinApprovalStatus(
  requestId: number | string,
  statusToken?: string | null
) {
  const token = String(statusToken || "").trim();
  return httpJson(
    `/clans/join-requests/${encodeURIComponent(String(requestId))}/status`,
    "GET",
    undefined,
    {
      headers: token ? { "X-Join-Status-Token": token } : undefined,
    }
  );
}

export async function refreshJoinActivationContinuation(
  requestId: number | string,
  statusToken: string
): Promise<any> {
  const token = String(statusToken || "").trim();
  if (!token) throw new Error("Protected approval status is required");
  return httpJson(
    `/clans/join-requests/${encodeURIComponent(String(requestId))}/activation-continuation`,
    "POST",
    undefined,
    { headers: { "X-Join-Status-Token": token }, quiet: true }
  );
}

export async function issueJoinActivationAssistance(
  clanId: number | string,
  requestId: number | string,
  payload: { confirmed_identity: true; verification_note: string }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/join-requests/${encodeURIComponent(
      String(requestId)
    )}/activation-assistance`,
    "POST",
    {
      confirmed_identity: payload?.confirmed_identity === true,
      verification_note: String(payload?.verification_note || "").trim(),
    },
    { header_clan_id: Number(clanId) }
  );
}

export async function confirmJoinActivationAssistance(
  requestId: number | string,
  payload: { gmfn_id: string; code: string }
): Promise<any> {
  return httpJson(
    `/clans/join-requests/${encodeURIComponent(
      String(requestId)
    )}/activation-assistance/confirm`,
    "POST",
    {
      gmfn_id: String(payload?.gmfn_id || "").trim().toUpperCase(),
      code: String(payload?.code || "").trim(),
    }
  );
}

export async function startJoinActivationPhoneRecovery(
  requestId: number | string,
  payload: { gmfn_id: string; phone_e164: string }
): Promise<any> {
  return httpJson(
    `/clans/join-requests/${encodeURIComponent(String(requestId))}/activation-phone/start`,
    "POST",
    {
      gmfn_id: String(payload?.gmfn_id || "").trim().toUpperCase(),
      phone_e164: String(payload?.phone_e164 || "").trim(),
    }
  );
}

export async function confirmJoinActivationPhoneRecovery(
  requestId: number | string,
  payload: { gmfn_id: string; verification_id: number; code: string }
): Promise<any> {
  return httpJson(
    `/clans/join-requests/${encodeURIComponent(String(requestId))}/activation-phone/confirm`,
    "POST",
    {
      gmfn_id: String(payload?.gmfn_id || "").trim().toUpperCase(),
      verification_id: Number(payload?.verification_id || 0),
      code: String(payload?.code || "").trim(),
    }
  );
}

export async function getCommunityJoinRequests(clanId: number): Promise<any> {
  return cachedStartupSectionRead(
    startupSectionCacheKey("getCommunityJoinRequests", { clan_id: clanId }),
    () =>
      httpJson(
        `/clans/${encodeURIComponent(String(clanId))}/join-requests`,
        "GET",
        undefined,
        { header_clan_id: clanId }
      )
  );
}

function clearJoinReviewReadCaches(): void {
  clearStartupSectionCacheByLabel("getCommunityJoinRequests");
  clearStartupSectionCacheByLabel("getMyNotifications");
  clearStartupSectionCacheByLabel("getMyUnreadNotificationCount");
}

export type CommunityAdmissionMode =
  | "instant_invite"
  | "admin_approval"
  | "community_vote";

export type CommunitySearchJoinMode =
  | "instant_invite"
  | "community_vote";

export async function getCommunityAdmissionPolicy(clanId: number): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/admission-policy`,
    "GET",
    undefined,
    { header_clan_id: clanId }
  );
}

export async function updateCommunityAdmissionPolicy(
  clanId: number,
  payload: {
    admission_mode: CommunityAdmissionMode;
    voting_admin_override?: boolean;
  }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/admission-policy`,
    "PATCH",
    payload,
    { header_clan_id: clanId }
  );
}

export async function getCommunitySearchJoinSettings(clanId: number): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/search-join-settings`,
    "GET",
    undefined,
    { header_clan_id: clanId }
  );
}

export async function updateCommunitySearchJoinSettings(
  clanId: number,
  payload: {
    admission_mode: CommunitySearchJoinMode;
    admin_override?: boolean;
  }
): Promise<any> {
  return httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/search-join-settings`,
    "PATCH",
    payload,
    { header_clan_id: clanId }
  );
}

export async function voteOnJoinRequest(
  id: number,
  vote: "approve" | "reject" | "neutral",
  reason?: { reason_code?: string | null; reason_text?: string | null }
): Promise<any> {
  const clanId = getSelectedClanId();

  if (!clanId) {
    throw new Error("No selected community");
  }

  const updated = await httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/join-requests/${encodeURIComponent(
      String(id)
    )}/vote`,
    "POST",
    {
      vote,
      reason_code: String(reason?.reason_code || "").trim() || `${vote}_reason`,
      reason_text: String(reason?.reason_text || "").trim() || undefined,
    },
    { header_clan_id: clanId }
  );
  clearJoinReviewReadCaches();
  return updated;
}

export async function pilotApproveJoinRequest(id: number): Promise<any> {
  const clanId = getSelectedClanId();

  if (!clanId) {
    throw new Error("No selected community");
  }

  const updated = await httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/join-requests/${encodeURIComponent(
      String(id)
    )}/pilot-approve`,
    "POST",
    undefined,
    { header_clan_id: clanId }
  );
  clearJoinReviewReadCaches();
  return updated;
}

export async function adminApproveJoinRequest(id: number): Promise<any> {
  const clanId = getSelectedClanId();

  if (!clanId) {
    throw new Error("No selected community");
  }

  const updated = await httpJson(
    `/clans/${encodeURIComponent(String(clanId))}/join-requests/${encodeURIComponent(
      String(id)
    )}/admin-approve`,
    "POST",
    undefined,
    { header_clan_id: clanId }
  );
  clearJoinReviewReadCaches();
  return updated;
}

export type MarketplaceRequestAttachmentItem = {
  id: number;
  kind: "image" | "video" | "link" | string;
  url: string;
  original_filename?: string | null;
  mime_type?: string | null;
  byte_size?: number | null;
  duration_seconds?: number | null;
  created_by_user_id: number;
  created_at: string;
};
export type MarketplaceRequestItem = {
  id: number;
  clan_id?: number | null;
  community_code?: string | null;
  clan_name?: string | null;
  marketplace_name?: string | null;
  user_id: number;
  title: string;
  description?: string | null;
  category?: string | null;
  urgency?: string | null;
  area?: string | null;
  whatsapp_number?: string | null;
  payment_mode?: string | null;
  allow_trust_credit?: boolean;
  status: string;
  created_at: string;
  expires_at?: string | null;

  requester_display_name?: string | null;
  requester_name?: string | null;
  requester_nickname?: string | null;
  requester_gmfn_id?: string | null;
  requester_email?: string | null;
  requester_profile_image_url?: string | null;
  requester_trust_score?: number | null;
  requester_trust_band?: string | null;

  is_mine?: boolean;
  mine?: boolean;
  source?: string | null;
  source_label?: string | null;
  need_type?: string | null;
  queue_keys?: string[] | null;
  mentioned_handles?: string[] | null;
  mentioned_member_count?: number | null;
  is_tagged_for_me?: boolean | null;
  routing_status?: string | null;
  routing_hint?: string | null;
  visibility_scope?: string | null;
  reposted_from_request_id?: number | null;
  client_request_id?: string | null;
  audio_attachment_id?: number | null;
  audio_duration_seconds?: number | null;
  audio_deleted_at?: string | null;
  media_attachments?: MarketplaceRequestAttachmentItem[];
  product_context?: {
    product_id: number;
    shop_id: number;
    product_title: string;
    shop_name: string;
    listed_price?: string | null;
    currency?: string | null;
    shop_path?: string | null;
  } | null;
  commercial_intent?: {
    intent_type: "buy_now" | "book_now" | "request_quote" | "notify_me";
    quantity: number;
    fulfilment_method: "collection" | "delivery" | "on_request";
    origin_source: "shop" | "spotlight" | "vault" | "demand_box" | "business_demand";
    status: string;
    unit_price?: string | null;
    currency?: string | null;
  } | null;
  purchase_continuation?: {
    reused_existing: boolean;
    current_stage: string;
  } | null;
};

export async function listMarketplaceRequests(params?: {
  status?: string;
  category?: string;
  urgency?: string;
  area?: string;
  mine_only?: boolean;
  clan_id?: number | null;
  limit?: number;
  offset?: number;
  fresh?: boolean;
}): Promise<MarketplaceRequestItem[]> {
  if (params?.fresh) {
    clearStartupSectionCacheByLabel("listMarketplaceRequests");
  }
  const effectiveClanId =
    params?.clan_id === undefined ? getSelectedClanId() : params?.clan_id;

  const queryParams = {
      status: params?.status,
      category: params?.category,
      urgency: params?.urgency,
      area: params?.area,
      mine_only:
        typeof params?.mine_only === "boolean" ? params.mine_only : undefined,
      clan_id: effectiveClanId ?? undefined,
      limit: params?.limit ?? 100,
      offset: params?.offset ?? undefined,
    };

  return cachedStartupSectionRead(
    startupSectionCacheKey("listMarketplaceRequests", queryParams),
    () =>
      httpJson(
        `/marketplace/requests${buildQuery(queryParams)}`,
        "GET"
      )
  );
}

export async function getMarketplaceRequests(params?: {
  status?: string;
  category?: string;
  urgency?: string;
  area?: string;
  mine_only?: boolean;
  clan_id?: number | null;
  limit?: number;
  offset?: number;
}): Promise<MarketplaceRequestItem[]> {
  return listMarketplaceRequests(params);
}

export async function createMarketplaceRequest(payload: {
  title: string;
  description?: string;
  category?: string;
  urgency?: string;
  area?: string;
  whatsapp_number?: string;
  expires_in_hours?: number;
  payment_mode?: string;
  allow_trust_credit?: boolean;
  allow_one_hop_relay?: boolean;
  visibility_scope?: string;
  client_request_id?: string;
  show_sender_photo?: boolean;
  clan_id?: number | null;
}): Promise<MarketplaceRequestItem> {
  const effectiveClanId =
    payload?.clan_id === undefined ? getSelectedClanId() : payload?.clan_id;

  const created = await httpJson("/marketplace/requests", "POST", {
    ...payload,
    clan_id: effectiveClanId ?? undefined,
  });
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return created;
}

export async function createMarketplaceProductEnquiry(payload: {
  product_id: number;
  shop_id: number;
  clan_id?: number | null;
  client_request_id: string;
  note?: string;
}): Promise<MarketplaceRequestItem> {
  const effectiveClanId =
    payload?.clan_id === undefined ? getSelectedClanId() : payload?.clan_id;
  const created = await httpJson("/marketplace/requests/product-enquiries", "POST", {
    ...payload,
    clan_id: effectiveClanId ?? undefined,
  });
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return created;
}

export async function createMarketplaceSpotlightShopNow(payload: {
  broadcast_id: number;
  campaign_id?: number | null;
  client_request_id: string;
}): Promise<MarketplaceRequestItem> {
  const created = await httpJson(
    "/marketplace/requests/spotlight-shop-now",
    "POST",
    payload,
  );
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return created;
}

export async function createMarketplacePurchaseIntention(payload: {
  product_id: number;
  shop_id: number;
  clan_id?: number | null;
  client_request_id: string;
  intent_type: "buy_now" | "book_now" | "request_quote" | "notify_me";
  quantity: number;
  fulfilment_method: "collection" | "delivery" | "on_request";
  origin_source: "shop" | "spotlight" | "vault" | "demand_box" | "business_demand";
  origin_campaign_id?: number | null;
  origin_broadcast_id?: number | null;
  vault_purchase_access_token?: string | null;
  start_new_transaction?: boolean;
  note?: string;
}): Promise<MarketplaceRequestItem> {
  const effectiveClanId =
    payload?.clan_id === undefined ? getSelectedClanId() : payload?.clan_id;
  const created = await httpJson(
    "/marketplace/requests/product-purchase-intentions",
    "POST",
    {
      ...payload,
      clan_id: effectiveClanId ?? undefined,
    }
  );
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return created;
}

export async function createMarketplaceVoiceRequest(
  payload: {
    title: string;
    description?: string;
    category?: string;
    urgency?: string;
    area?: string;
    whatsapp_number?: string;
    expires_in_hours?: number;
    payment_mode?: string;
    allow_trust_credit?: boolean;
    allow_one_hop_relay?: boolean;
    visibility_scope?: string;
    client_request_id: string;
    show_sender_photo?: boolean;
    clan_id?: number | null;
  },
  audio: File
): Promise<MarketplaceRequestItem> {
  const effectiveClanId =
    payload?.clan_id === undefined ? getSelectedClanId() : payload?.clan_id;
  const form = new FormData();
  form.set(
    "payload_json",
    JSON.stringify({
      ...payload,
      clan_id: effectiveClanId ?? undefined,
    })
  );
  form.set("audio", audio, audio.name || "demand-voice.webm");
  const created = await httpMultipart("/demand-box/requests/voice", form);
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return created;
}

export type MarketplaceRequestResponseItem = {
  id: number;
  marketplace_request_id: number;
  author_user_id: number;
  recipient_user_id: number;
  author_display_name: string;
  author_gmfn_id?: string | null;
  author_profile_image_url?: string | null;
  recipient_display_name?: string | null;
  recipient_gmfn_id?: string | null;
  text?: string | null;
  audio_attachment_id?: number | null;
  audio_duration_seconds?: number | null;
  audio_deleted_at?: string | null;
  media_attachments?: MarketplaceRequestAttachmentItem[];
  reactions?: MarketplaceRequestResponseReaction[];
  created_at: string;
  delivered_at?: string | null;
  read_at?: string | null;
  recipient_voice_played_at?: string | null;
  is_unread?: boolean;
  is_mine?: boolean;
};

export type CapabilityMatchOutcome = {
  demand_id: number;
  matched_recipient_count: number;
  responded_recipient_count: number;
  response_rate: number;
  buyer_received_non_empty_response: boolean;
  useful_response_confirmed: boolean;
  match_status: "matched" | "no_match";
  reply_status: "reply_received" | "no_reply";
  buyer_outcome: "helpful" | "still_looking" | null;
  buyer_outcome_response_id?: number | null;
  transaction_status: "open" | "completed" | "cancelled" | "expired" | "unknown";
  completed_transaction: boolean;
  measurement_note?: string;
};

export async function getCapabilityMatchOutcome(requestId: number): Promise<CapabilityMatchOutcome> {
  return httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/capability-match-outcome`,
    "GET",
  );
}

export async function recordCapabilityMatchOutcome(
  requestId: number,
  outcome: "helpful" | "still_looking",
  responseId?: number,
): Promise<CapabilityMatchOutcome> {
  return httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/capability-match-outcome`,
    "POST",
    { outcome, ...(responseId ? { response_id: responseId } : {}) },
  );
}

export type MarketplaceRequestResponseReaction = {
  emoji: string;
  count: number;
  reacted_by_me?: boolean;
};

export type DemandResponseUnreadSummary = {
  total_unread: number;
  requests: Array<{
    marketplace_request_id: number;
    unread_count: number;
  }>;
};

export async function listMarketplaceRequestResponses(
  requestId: number
): Promise<MarketplaceRequestResponseItem[]> {
  return httpJson(
    `/demand-box/requests/${encodeURIComponent(String(requestId))}/responses`,
    "GET"
  );
}

export async function getDemandResponseUnreadSummary(): Promise<DemandResponseUnreadSummary> {
  return httpJson("/demand-box/responses/unread-summary", "GET");
}

export async function markMarketplaceRequestResponsesRead(
  requestId: number,
  peerUserId?: number,
): Promise<{ marketplace_request_id: number; peer_user_id?: number | null; marked_read: number }> {
  return httpJson(
    `/demand-box/requests/${encodeURIComponent(String(requestId))}/responses/read`,
    "POST",
    peerUserId ? { peer_user_id: peerUserId } : {},
  );
}

export async function markMarketplaceRequestResponseVoicePlayed(
  responseId: number,
): Promise<{ response_id: number; played_at: string }> {
  return httpJson(
    "/demand-box/responses/" + encodeURIComponent(String(responseId)) + "/voice-played",
    "POST",
  );
}

export async function setMarketplaceRequestResponseReaction(
  responseId: number,
  emoji: string,
): Promise<MarketplaceRequestResponseItem> {
  return httpJson(
    "/demand-box/responses/" + encodeURIComponent(String(responseId)) + "/reaction",
    "PUT",
    { emoji },
  );
}

export async function removeMarketplaceRequestResponseReaction(
  responseId: number,
): Promise<MarketplaceRequestResponseItem> {
  return httpJson(
    "/demand-box/responses/" + encodeURIComponent(String(responseId)) + "/reaction",
    "DELETE",
  );
}

export type RecordedProductInspectionItem = {
  id: number;
  marketplace_request_id: number;
  source_response_id?: number | null;
  product_id?: number | null;
  protected_trade_id?: number | null;
  requesting_user_id: number;
  seller_user_id: number;
  client_request_id: string;
  instruction?: string | null;
  status: "requested" | "submitted" | "accepted" | "rejected" | "cancelled";
  media_status: "unavailable" | "available" | "expired" | "deleted";
  media_url?: string | null;
  original_filename?: string | null;
  mime_type?: string | null;
  byte_size?: number | null;
  duration_seconds?: number | null;
  sha256?: string | null;
  submitted_at?: string | null;
  decided_at?: string | null;
  expires_at?: string | null;
  created_at: string;
};

export async function listRecordedProductInspections(
  requestId: number,
  protectedTradeId?: number,
): Promise<RecordedProductInspectionItem[]> {
  return httpJson(
    `/protected-sales/inspections/requests/${encodeURIComponent(String(requestId))}${protectedTradeId ? `?protected_trade_id=${encodeURIComponent(String(protectedTradeId))}` : ""}`,
    "GET",
  );
}

export async function createRecordedProductInspection(
  payload: {
    request_id: number;
    client_request_id: string;
    response_id?: number;
    product_id?: number;
    protected_trade_id?: number;
    instruction?: string;
  },
): Promise<RecordedProductInspectionItem> {
  return httpJson("/protected-sales/inspections/requests", "POST", payload);
}

export async function submitRecordedProductInspectionRecording(
  inspectionId: number,
  recording: Blob,
): Promise<RecordedProductInspectionItem> {
  const form = new FormData();
  form.set("capture_mode", "browser_mediarecorder");
  form.set("file", recording, "gsn-product-inspection.webm");
  return httpMultipart(
    `/protected-sales/inspections/${encodeURIComponent(String(inspectionId))}/recording`,
    form,
  );
}

export async function acceptRecordedProductInspection(
  inspectionId: number,
): Promise<RecordedProductInspectionItem> {
  return httpJson(
    `/protected-sales/inspections/${encodeURIComponent(String(inspectionId))}/accept`,
    "POST",
  );
}

export async function rejectRecordedProductInspection(
  inspectionId: number,
  reason?: string,
): Promise<RecordedProductInspectionItem> {
  return httpJson(
    `/protected-sales/inspections/${encodeURIComponent(String(inspectionId))}/reject`,
    "POST",
    reason ? { reason } : {},
  );
}

export async function cancelRecordedProductInspection(
  inspectionId: number,
): Promise<RecordedProductInspectionItem> {
  return httpJson(
    `/protected-sales/inspections/${encodeURIComponent(String(inspectionId))}/cancel`,
    "POST",
  );
}

export async function fetchRecordedProductInspectionBlob(
  inspectionId: number,
): Promise<Blob> {
  const headers: Record<string, string> = { Accept: "video/*" };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetchWithTimeout(
    buildUrl(`/protected-sales/inspections/${encodeURIComponent(String(inspectionId))}/media`),
    { method: "GET", headers, cache: "no-store" },
    DEFAULT_MULTIPART_TIMEOUT_MS,
  );
  if (!response.ok) throw new HttpStatusError(response.status, await parseError(response));
  return response.blob();
}

export type MarketplaceConversationActivityStatus =
  | "typing"
  | "in_chat"
  | "offline"
  | "unavailable";

export async function publishMarketplaceConversationActivity(
  requestId: number,
  peerUserId: number,
  state: "active" | "typing" | "offline",
): Promise<{ request_id: number; state: string; expires_at: string }> {
  return httpJson(
    `/demand-box/requests/${encodeURIComponent(String(requestId))}/activity`,
    "POST",
    { peer_user_id: peerUserId, state },
  );
}

export async function getMarketplaceConversationActivity(
  requestId: number,
  peerUserId: number,
): Promise<{
  request_id: number;
  peer_user_id: number;
  status: MarketplaceConversationActivityStatus;
}> {
  return httpJson(
    `/demand-box/requests/${encodeURIComponent(String(requestId))}/activity?peer_user_id=${encodeURIComponent(String(peerUserId))}`,
    "GET",
  );
}

export async function createMarketplaceRequestResponse(
  requestId: number,
  payload: {
    text?: string;
    client_response_id: string;
    recipient_user_id?: number;
    supply_product_id?: number;
    supply_shop_id?: number;
    show_sender_photo?: boolean;
  },
  audio?: File | null
): Promise<MarketplaceRequestResponseItem> {
  const form = new FormData();
  form.set("payload_json", JSON.stringify(payload));
  if (audio) {
    form.set("audio", audio, audio.name || "demand-reply.webm");
  }
  return httpMultipart(
    `/demand-box/requests/${encodeURIComponent(String(requestId))}/responses`,
    form
  );
}

export type DirectChatItem = {
  id: number;
  clan_id?: number | null;
  user_id: number;
  direct_recipient_user_id: number;
  status: "pending" | "accepted" | "declined" | "blocked" | "terminated";
  role: "sender" | "recipient";
  peer_user_id: number;
  peer_display_name: string;
  peer_gmfn_id?: string | null;
  peer_profile_image_url?: string | null;
  unread_count?: number;
  created_at: string;
  title: string;
};

export type PrivateConversationContextItem = {
  request_id: number;
  kind: "conversation" | "spotlight" | "lesson" | "product" | "need" | string;
  title: string;
  category?: string | null;
  conversation_kind?: string | null;
  path: string;
};

export type PrivateConversationItem = DirectChatItem & {
  private_conversation_id: number;
  root_request_id: number;
  direct_chat_id?: number | null;
  context_request_ids: number[];
  latest_message?: string;
  latest_message_at?: string;
  contexts: PrivateConversationContextItem[];
};

export async function listDirectChats(): Promise<DirectChatItem[]> {
  return httpJson("/direct-chats", "GET");
}

export async function listPrivateConversations(): Promise<PrivateConversationItem[]> {
  return httpJson("/private-conversations", "GET");
}

export async function listPrivateConversationMessages(
  conversationId: number,
): Promise<MarketplaceRequestResponseItem[]> {
  return httpJson(
    `/private-conversations/${encodeURIComponent(String(conversationId))}/messages`,
    "GET",
  );
}

export async function markPrivateConversationRead(
  conversationId: number,
): Promise<{ private_conversation_id: number; marked_read: number }> {
  return httpJson(
    `/private-conversations/${encodeURIComponent(String(conversationId))}/read`,
    "POST",
    {},
  );
}

export async function createDirectChat(payload: {
  recipient_gmfn_id: string;
  clan_id?: number | null;
  client_request_id?: string;
}): Promise<DirectChatItem> {
  return httpJson("/direct-chats", "POST", payload);
}

export async function acceptDirectChat(chatId: number): Promise<DirectChatItem> {
  return httpJson(
    "/direct-chats/" + encodeURIComponent(String(chatId)) + "/accept",
    "POST",
    {},
  );
}

export async function declineDirectChat(chatId: number): Promise<DirectChatItem> {
  return httpJson(
    "/direct-chats/" + encodeURIComponent(String(chatId)) + "/decline",
    "POST",
    {},
  );
}

export async function blockDirectChat(chatId: number): Promise<DirectChatItem> {
  return httpJson(
    "/direct-chats/" + encodeURIComponent(String(chatId)) + "/block",
    "POST",
    {},
  );
}

export async function terminateDirectChat(chatId: number): Promise<DirectChatItem> {
  return httpJson(
    "/direct-chats/" + encodeURIComponent(String(chatId)) + "/terminate",
    "POST",
    {},
  );
}

export async function reportDirectChat(chatId: number, reason?: string): Promise<{ reported: boolean; chat_id: number }> {
  return httpJson(
    "/direct-chats/" + encodeURIComponent(String(chatId)) + "/report",
    "POST",
    reason ? { reason } : {},
  );
}
export async function createDemandMediaAttachment(
  parent: "request" | "response",
  parentId: number,
  input: { kind: "image" | "video" | "document" | "link"; file?: File | null; link?: string },
): Promise<MarketplaceRequestAttachmentItem> {
  const form = new FormData();
  form.set("kind", input.kind);
  if (input.link) form.set("link", input.link);
  if (input.file) form.set("file", input.file, input.file.name || "demand-attachment");
  const endpoint = parent === "request"
    ? `/demand-box/requests/${encodeURIComponent(String(parentId))}/media`
    : `/demand-box/responses/${encodeURIComponent(String(parentId))}/media`;
  const created = await httpMultipart(endpoint, form);
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return created;
}

export async function fetchDemandMediaBlob(attachmentId: number): Promise<Blob> {
  const headers: Record<string, string> = { Accept: "image/*,video/*,*/*" };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetchWithTimeout(
    buildUrl(`/demand-box/media/${encodeURIComponent(String(attachmentId))}`),
    { method: "GET", headers, cache: "no-store" },
    DEFAULT_MULTIPART_TIMEOUT_MS,
  );
  if (!response.ok) {
    throw new HttpStatusError(response.status, await parseError(response));
  }
  return response.blob();
}

export async function deleteDemandMediaAttachment(
  attachmentId: number,
): Promise<{ attachment_id: number; status: "deleted" | "already_deleted" }> {
  return httpJson(
    `/demand-box/media/${encodeURIComponent(String(attachmentId))}/delete`,
    "POST",
  );
}
export type MarketplaceRequestActivityItem = {
  id: number;
  event_type: string;
  actor_user_id?: number | null;
  detail?: string | null;
  created_at: string;
};

export async function getMarketplaceRequestHistory(
  requestId: number
): Promise<{
  request: MarketplaceRequestItem;
  activities: MarketplaceRequestActivityItem[];
}> {
  return httpJson(
    `/demand-box/requests/${encodeURIComponent(String(requestId))}/history`,
    "GET"
  );
}

export async function repostMarketplaceRequest(
  requestId: number,
  clientRequestId: string
): Promise<MarketplaceRequestItem> {
  const created = await httpJson(
    `/demand-box/requests/${encodeURIComponent(String(requestId))}/repost`,
    "POST",
    { client_request_id: clientRequestId }
  );
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return created;
}

export async function fetchDemandAudioBlob(attachmentId: number): Promise<Blob> {
  const headers: Record<string, string> = { Accept: "audio/*" };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetchWithTimeout(
    buildUrl(`/demand-box/audio/${encodeURIComponent(String(attachmentId))}`),
    { method: "GET", headers },
    DEFAULT_MULTIPART_TIMEOUT_MS
  );
  if (!response.ok) {
    throw new HttpStatusError(response.status, await parseError(response));
  }
  return response.blob();
}

export type DemandAudioDeleteResult = {
  attachment_id: number;
  status: "deleted" | "already_deleted";
  deleted_at: string;
};

export async function deleteDemandAudio(
  attachmentId: number
): Promise<DemandAudioDeleteResult> {
  const result = await httpJson(
    "/demand-box/audio/" + encodeURIComponent(String(attachmentId)) + "/delete",
    "POST",
    { confirmation: "DELETE VOICE NOTE" }
  );
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return result;
}

export type MarketplaceRelayPolicy = {
  clan_id: number;
  version: number;
  outbound_enabled: boolean;
  inbound_enabled: boolean;
  issued_at?: string | null;
  issued_by_user_id?: number | null;
  defaulted?: boolean;
};

export async function getMarketplaceRelayPolicy(
  clanId: number
): Promise<MarketplaceRelayPolicy> {
  return httpJson(
    `/opportunity-relays/policies/${encodeURIComponent(String(clanId))}`,
    "GET"
  );
}

export async function updateMarketplaceRelayPolicy(
  clanId: number,
  payload: { outbound_enabled: boolean; inbound_enabled: boolean }
): Promise<MarketplaceRelayPolicy> {
  return httpJson(
    `/opportunity-relays/policies/${encodeURIComponent(String(clanId))}`,
    "PUT",
    payload
  );
}

export async function setMarketplaceRequestRelayConsent(
  requestId: number,
  granted: boolean
): Promise<any> {
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/relay-consent`,
    "POST",
    { granted }
  );
}

export async function getMarketplaceRequestRelayCandidates(
  requestId: number
): Promise<{ request_id: number; has_relay_candidate: boolean; boundary_note?: string }> {
  return httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/relay-candidates`,
    "GET"
  );
}

export async function createMarketplaceRequestRelayRun(requestId: number): Promise<any> {
  return httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/relay-runs`,
    "POST"
  );
}
export async function getMarketplaceRequest(
  requestId: number,
  clanId?: number | null
): Promise<MarketplaceRequestItem> {
  const effectiveClanId = clanId === undefined ? getSelectedClanId() : clanId;

  return httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}${buildQuery({
      clan_id: effectiveClanId ?? undefined,
    })}`,
    "GET"
  );
}

export type DemandSupplyMatchItem = {
  demand_id: number;
  product_id: number;
  shop_id: number;
  clan_id: number;
  demand_category?: string | null;
  demand_area?: string | null;
  product_title: string;
  shop_name: string;
  listed_price?: string | null;
  currency?: string | null;
  availability_status?: string | null;
  seller_user_id: number;
  seller_is_gsn_member?: boolean;
  reason_codes?: string[] | null;
  relationship_kind?: "exact" | "substitute" | "complement" | string;
  public_shop_path?: string | null;
  image_url?: string | null;
  image_urls?: string[] | null;
  availability_area?: string[] | null;
};

export type DemandSupplyMatchesResponse = {
  request_id: number;
  count: number;
  matches: DemandSupplyMatchItem[];
  exact_matches?: DemandSupplyMatchItem[];
  substitute_matches?: DemandSupplyMatchItem[];
  complement_matches?: DemandSupplyMatchItem[];
  boundary_note?: string | null;
};

export type SupplyDemandMatchesResponse = {
  product_id: number;
  count: number;
  matches: DemandSupplyMatchItem[];
  boundary_note?: string | null;
};

export type DemandSupplyTradeHandoffResponse = {
  demand_id: number;
  product_id: number;
  shop_id: number;
  clan_id: number;
  demand_title: string;
  product_title: string;
  shop_name: string;
  reason_codes?: string[] | null;
  participant_role?: "buyer" | "seller" | null;
  item_title: string;
  source_marker?: string | null;
  boundary_metadata?: Record<string, boolean> | null;
  boundary_note?: string | null;
};

export type DemandSupplySellerContactResponse = {
  demand_id: number;
  product_id: number;
  shop_id: number;
  clan_id: number;
  demand_title: string;
  demand_description?: string | null;
  demand_area?: string | null;
  product_title: string;
  shop_name: string;
  listed_price?: string | null;
  currency?: string | null;
  seller_user_id: number;
  seller_is_gsn_member?: boolean;
  whatsapp_number?: string | null;
  contact_available: boolean;
  public_shop_path?: string | null;
  back_to_request_path: string;
  prepared_message: string;
  boundary_note: string;
};

export async function getDemandSupplySellerContact(
  requestId: number,
  productId: number,
  params: { shop_id: number }
): Promise<DemandSupplySellerContactResponse> {
  return httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/supply-matches/${encodeURIComponent(String(productId))}/seller-contact${buildQuery({
      shop_id: params.shop_id,
    })}`,
    "GET"
  );
}
export async function getDemandSupplyTradeHandoff(
  requestId: number,
  productId: number,
  params: { shop_id: number }
): Promise<DemandSupplyTradeHandoffResponse> {
  return httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/supply-matches/${encodeURIComponent(String(productId))}/trade-handoff${buildQuery({
      shop_id: params.shop_id,
    })}`,
    "GET"
  );
}
export async function createDemandSupplyPurchaseIntention(
  requestId: number,
  productId: number,
  payload: {
    shop_id: number;
    client_request_id: string;
    intent_type: "buy_now" | "request_quote";
    quantity: number;
    fulfilment_method: "collection" | "delivery" | "on_request";
  }
): Promise<MarketplaceRequestItem> {
  const created = await httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/supply-matches/${encodeURIComponent(String(productId))}/purchase-intention`,
    "POST",
    payload
  );
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return created;
}
export async function getDemandSupplyMatches(
  requestId: number,
  params?: { limit?: number }
): Promise<DemandSupplyMatchesResponse> {
  return httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/supply-matches${buildQuery({
      limit: params?.limit ?? 6,
    })}`,
    "GET"
  );
}

export async function getSupplyDemandMatches(
  productId: number,
  params?: { limit?: number }
): Promise<SupplyDemandMatchesResponse> {
  return httpJson(
    `/marketplace/requests/supply/${encodeURIComponent(String(productId))}/demand-matches${buildQuery({
      limit: params?.limit ?? 6,
    })}`,
    "GET"
  );
}

export async function getSurfaceSupplyMatches(params: {
  query: string;
  surface: "shop" | "spotlight" | "direct" | "vault";
  clan_id?: number | null;
  context_id?: number | null;
  vault_access_token?: string | null;
  area?: string | null;
  relationship_kind?: "exact" | "substitute" | "complement";
  limit?: number;
}): Promise<DemandSupplyMatchesResponse & {
  source_surface: "shop" | "spotlight" | "direct" | "vault";
  source_context_id?: number | null;
  read_only: boolean;
}> {
  return httpJson(
    `/marketplace/requests/surface-supply-matches${buildQuery({
      query: params.query,
      surface: params.surface,
      clan_id: params.clan_id ?? undefined,
      context_id: params.context_id ?? undefined,
      vault_access_token: params.vault_access_token ?? undefined,
      area: params.area ?? undefined,
      relationship_kind: params.relationship_kind ?? undefined,
      limit: params.limit ?? 25,
    })}`,
    "GET",
  );
}
export async function updateMarketplaceRequestStatus(
  requestId: number,
  status: "fulfilled" | "cancelled"
): Promise<MarketplaceRequestItem> {
  const updated = await httpJson(
    `/marketplace/requests/${encodeURIComponent(String(requestId))}/status`,
    "POST",
    { status }
  );
  clearStartupSectionCacheByLabel("listMarketplaceRequests");
  return updated;
}
export type TrustEventsQuery = {
  clan_id?: number;
  user_id?: number;
  actor_user_id?: number;
  subject_user_id?: number;
  loan_id?: number;
  event_type?: string;
  limit?: number;
};

export async function listTrustEvents(params?: TrustEventsQuery): Promise<any> {
  return getTrustEvents({
    clan_id: params?.clan_id,
    user_id:
      params?.user_id ??
      params?.actor_user_id ??
      params?.subject_user_id,
    loan_id: params?.loan_id,
    limit: params?.limit ?? 200,
  });
}

export async function getMyTrustGraph(): Promise<any> {
  const me = await getMe();
  const userId = Number(me?.id || 0);

  if (!userId) {
    throw new Error("Unable to resolve current user for trust graph");
  }

  return getAdminTrustGraph(userId, {
    include_clans: true,
    limit_events: 500,
  });
}

export async function getTrustGraphByUserId(userId: number): Promise<any> {
  return getAdminTrustGraph(userId, {
    include_clans: true,
    limit_events: 500,
  });
}

export async function getTrustGraphByGmfnId(gmfnId: string): Promise<any> {
  const cleaned = String(gmfnId || "").trim();

  if (!cleaned) {
    throw new Error("GSN ID is required");
  }

  const me = await getMe();
  const myGmfnId = String(me?.gmfn_id || "").trim();

  if (myGmfnId && myGmfnId.toUpperCase() === cleaned.toUpperCase()) {
    return getMyTrustGraph();
  }

  throw new Error(
    "Use User ID search for this admin view."
  );
}

export type TrustGraphNodeOut = any;

export type TrustGraphEdgeOut = {
  edge_type?: string | null;
  source_gmfn_id?: string | null;
  target_gmfn_id?: string | null;
  source_user_id?: number | null;
  target_user_id?: number | null;
  clan_id?: number | null;
  loan_id?: number | null;
  first_seen_at?: string | null;
  last_seen_at?: string | null;
  weight?: number | string | null;
  confidence?: number | string | null;
  event_count?: number | string | null;
  provenance?: any[] | null;
  meta?: any;
};

export type TrustGraphSummaryOut = {
  cci_score?: number | string | null;
  graph_score?: number | string | null;
  active_clan_count?: number | string | null;
  sponsor_count?: number | string | null;
  unique_counterparties?: number | string | null;
  inbound_trust_edges?: number | string | null;
  outbound_trust_edges?: number | string | null;
  repayment_edge_count?: number | string | null;
  guarantee_edge_count?: number | string | null;
  invite_edge_count?: number | string | null;
  risk_flags?: any[] | null;
};
// ==============================
// Vault Shops / Lock-Up Shops
// ==============================

export type ShopVisibilityMode = "community_visible" | "vault_private";

export type VaultAccessPolicy = {
  expires_at?: string | null;
  max_views?: number | null;
  views_used?: number | null;
  allow_download?: boolean;
  allow_print?: boolean;
  allow_reshare?: boolean;
  watermark_enabled?: boolean;
  revoked_at?: string | null;
};

export type VaultLinkItem = {
  id: number | string;
  shop_id: number | string;
  product_id?: number | string | null;
  block_id?: number | string | null;
  access_url: string;
  token: string;
  expires_at?: string | null;
  max_views?: number | null;
  views_used?: number | null;
  allow_download?: boolean;
  allow_print?: boolean;
  allow_reshare?: boolean;
  watermark_enabled?: boolean;
  revoked_at?: string | null;
  created_at?: string | null;
  last_opened_at?: string | null;
  status?: "active" | "expired" | "revoked" | "exhausted" | "product_inactive" | "block_inactive";
};

export type CreateVaultShopAccessLinkInput = {
  shop_id: number | string;
  product_id?: number | string | null;
  vault_shop_id?: number | string;
  visibility_mode?: ShopVisibilityMode;
  expires_at?: string | null;
  max_views?: number | null;
  allow_download?: boolean;
  allow_print?: boolean;
  allow_reshare?: boolean;
  watermark_enabled?: boolean;
};

export type ExtendVaultShopAccessLinkInput = {
  link_id: number | string;
  expires_at: string;
};

export type VaultShopAccessProduct = {
  id?: number | string;
  shop_id?: number | string;
  clan_id?: number | string;
  seller_user_id?: number | string;
  block_id?: number | string | null;
  vault_block_id?: number | string | null;
  name?: string | null;
  description?: string | null;
  pipeline_credit_price?: string | null;
  image_url?: string | null;
  video_url?: string | null;
};

export type VaultBlockItem = {
  id: number | string;
  shop_id?: number | string;
  slot_number: number;
  state: string;
  product_id?: number | string | null;
  product?: VaultShopAccessProduct | null;
  activated_at?: string | null;
  expires_at?: string | null;
  content_status?: string | null;
};

export type VaultShopStatus = {
  ok?: boolean;
  shop_id?: number | string;
  pilot_enabled?: boolean;
  max_slots?: number;
  pilot_available?: boolean;
  active_paid_slots?: number;
  private_offers_count?: number;
  active_links_count?: number;
  blocks?: VaultBlockItem[];
  orders?: any[];
  vault_welcome_message?: string | null;
  voice?: ShopVoiceMetadata | null;
};

export type VaultShopAccessView = {
  token?: string;
  status?:
    | "active"
    | "expired"
    | "revoked"
    | "exhausted"
    | "product_inactive"
    | "block_inactive"
    | "subscription_inactive"
    | "domain_vault_disabled"
    | "shop_inactive"
    | "not_found"
    | "invalid";
  shop_id?: number | string;
  vault_shop_id?: number | string;
  product_id?: number | string | null;
  block_id?: number | string | null;
  business_name?: string | null;
  shop_name?: string | null;
  shop_description?: string | null;
  vault_welcome_message?: string | null;
  owner_name?: string | null;
  gmfn_id?: string | null;
  community_name?: string | null;
  banner_url?: string | null;
  image_url?: string | null;
  products?: VaultShopAccessProduct[];
  policy?: VaultAccessPolicy;
  disclaimer?: string | null;
  watermark_text?: string | null;
  transaction_continuation_token?: string | null;
  transaction_continuation_expires_at?: string | null;
  purchase_access_token?: string | null;
  purchase_access_expires_at?: string | null;
  voice?: ShopVoiceMetadata | null;
  raw?: any;
};

function vaultSafeStr(x: any): string {
  return String(x ?? "").trim();
}

function vaultFirstTruthy(...values: any[]): string {
  for (const value of values) {
    const text = vaultSafeStr(value);
    if (text) return text;
  }
  return "";
}

function vaultNumberLike(value: any): number | null {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function vaultRowsOf<T = any>(input: any): T[] {
  if (Array.isArray(input)) return input as T[];
  if (Array.isArray(input?.items)) return input.items as T[];
  if (Array.isArray(input?.data?.items)) return input.data.items as T[];
  if (Array.isArray(input?.results)) return input.results as T[];
  if (Array.isArray(input?.rows)) return input.rows as T[];
  return [];
}

function vaultApiBase(): string {
  const raw =
    (typeof import.meta !== "undefined" &&
      (import.meta as any)?.env &&
      (import.meta as any).env.VITE_API_BASE_URL) ||
    "/api";

  return String(raw || "").trim().replace(/\/+$/, "");
}

function vaultJoinUrl(root: string, path: string): string {
  const cleanRoot = vaultSafeStr(root).replace(/\/+$/, "");
  const cleanPath = vaultSafeStr(path).startsWith("/")
    ? vaultSafeStr(path)
    : `/${vaultSafeStr(path)}`;

  return `${cleanRoot}${cleanPath}`;
}

async function vaultReadError(res: Response): Promise<string> {
  const text = await res.text();
  try {
    const j = JSON.parse(text);
    return j?.detail || j?.message || text || `HTTP ${res.status}`;
  } catch {
    return text || `HTTP ${res.status}`;
  }
}

const VAULT_JSON_TIMEOUT_MS = DEFAULT_JSON_TIMEOUT_MS;

async function vaultTryJson<T = any>(
  attempts: Array<{
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    path: string;
    body?: any;
  }>,
  includeAuth = true
): Promise<T> {
  const roots = [vaultApiBase()];

  if (typeof window !== "undefined") {
    roots.push(`${window.location.origin}/api`);
  }

  const uniqueRoots = Array.from(new Set(roots.map((x) => vaultSafeStr(x)).filter(Boolean)));

  const token =
    includeAuth && typeof getAccessToken === "function"
      ? getAccessToken()
      : "";

  let lastError = "Vault Shops request failed.";

  for (const root of uniqueRoots) {
    for (const attempt of attempts) {
      try {
        const headers: Record<string, string> = {
          Accept: "application/json",
        };

        if (attempt.body !== undefined) {
          headers["Content-Type"] = "application/json";
        }

        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }

        const res = await fetchWithTimeout(
          vaultJoinUrl(root, attempt.path),
          {
            method: attempt.method,
            headers,
            credentials: "include",
            cache: "no-store",
            body:
              attempt.body === undefined ? undefined : JSON.stringify(attempt.body),
          },
          VAULT_JSON_TIMEOUT_MS
        );

        if (res.status === 404 || res.status === 405) {
          continue;
        }

        if (!res.ok) {
          lastError = await vaultReadError(res);
          continue;
        }

        const contentType = String(res.headers.get("content-type") || "").toLowerCase();

        if (!contentType.includes("application/json")) {
          return {} as T;
        }

        return (await res.json()) as T;
      } catch (err: any) {
        lastError = vaultSafeStr(err?.message || err) || lastError;
      }
    }
  }

  throw new Error(lastError);
}

function normalizeVaultLinkItem(raw: any): VaultLinkItem {
  const src = raw?.item || raw?.link || raw?.data || raw || {};

  const expiresAt = vaultFirstTruthy(src?.expires_at);
  const revokedAt = vaultFirstTruthy(src?.revoked_at);
  const maxViews = vaultNumberLike(src?.max_views);
  const viewsUsed = vaultNumberLike(src?.views_used);

  const rawStatus = vaultFirstTruthy(src?.status).toLowerCase();
  let status: VaultLinkItem["status"] =
    rawStatus === "revoked" ||
    rawStatus === "expired" ||
    rawStatus === "exhausted" ||
    rawStatus === "product_inactive" ||
    rawStatus === "block_inactive"
      ? (rawStatus as VaultLinkItem["status"])
      : "active";

  if (revokedAt) {
    status = "revoked";
  } else if (expiresAt) {
    const d = new Date(expiresAt);
    if (Number.isFinite(d.getTime()) && d.getTime() < Date.now()) {
      status = "expired";
    }
  }

  if (
    status === "active" &&
    maxViews !== null &&
    viewsUsed !== null &&
    viewsUsed >= maxViews
  ) {
    status = "exhausted";
  }

  return {
    id: src?.id ?? src?.link_id ?? "",
    shop_id: src?.shop_id ?? src?.vault_shop_id ?? "",
    product_id: src?.product_id ?? src?.marketplace_product_id ?? null,
    block_id: src?.block_id ?? src?.vault_block_id ?? null,
    access_url: vaultFirstTruthy(src?.access_url, src?.url),
    token: vaultFirstTruthy(src?.token, src?.code),
    expires_at: expiresAt || null,
    max_views: maxViews,
    views_used: viewsUsed,
    allow_download: Boolean(src?.allow_download),
    allow_print: Boolean(src?.allow_print),
    allow_reshare: Boolean(src?.allow_reshare),
    watermark_enabled: Boolean(src?.watermark_enabled),
    revoked_at: revokedAt || null,
    created_at: vaultFirstTruthy(src?.created_at) || null,
    last_opened_at: vaultFirstTruthy(src?.last_opened_at) || null,
    status,
  };
}

function normalizeVaultAccessProduct(raw: any): VaultShopAccessProduct {
  const src = raw?.item || raw?.product || raw || {};

  return {
    id: src?.id ?? src?.product_id,
    shop_id: src?.shop_id,
    clan_id: src?.clan_id,
    seller_user_id: src?.seller_user_id,
    block_id: src?.block_id ?? src?.vault_block_id ?? src?.vault_block?.id ?? null,
    vault_block_id: src?.vault_block_id ?? src?.block_id ?? src?.vault_block?.id ?? null,
    name: vaultFirstTruthy(src?.name, src?.title, src?.product_name),
    description: vaultFirstTruthy(
      src?.description,
      src?.detail,
      src?.summary,
      src?.product_description
    ),
    pipeline_credit_price: vaultFirstTruthy(src?.pipeline_credit_price),
    image_url: vaultFirstTruthy(
      src?.image_url,
      src?.photo_url,
      src?.thumbnail_url,
      src?.cover_image_url
    ),
    video_url: vaultFirstTruthy(
      src?.video_url,
      src?.media_video_url,
      src?.clip_url,
      src?.story_video_url
    ),
  };
}

function normalizeVaultAccessView(raw: any): VaultShopAccessView {
  const src = raw?.item || raw?.view || raw?.data || raw || {};
  const shop = src?.shop || src?.shop_summary || src;
  const policySrc = src?.policy || src?.access_policy || src?.link || src;
  const restrictionsSrc = src?.restrictions || policySrc;
  const viewProductId = src?.product_id ?? policySrc?.product_id ?? null;
  const viewBlockId = src?.block_id ?? policySrc?.block_id ?? null;

  const expiresAt = vaultFirstTruthy(policySrc?.expires_at, shop?.expires_at, src?.expires_at);
  const revokedAt = vaultFirstTruthy(policySrc?.revoked_at, shop?.revoked_at, src?.revoked_at);
  const maxViews = vaultNumberLike(
    policySrc?.max_views ?? shop?.max_views ?? src?.max_views
  );
  const viewsUsed = vaultNumberLike(
    policySrc?.views_used ?? shop?.views_used ?? src?.views_used
  );

  let status: VaultShopAccessView["status"] = "invalid";
  const rawStatus = vaultFirstTruthy(src?.status, policySrc?.status, shop?.status).toLowerCase();
  const knownStatuses = new Set<VaultShopAccessView["status"]>([
    "active",
    "expired",
    "revoked",
    "exhausted",
    "product_inactive",
    "block_inactive",
    "subscription_inactive",
    "domain_vault_disabled",
    "shop_inactive",
    "not_found",
    "invalid",
  ]);
  if (knownStatuses.has(rawStatus as VaultShopAccessView["status"])) {
    status = rawStatus as VaultShopAccessView["status"];
  }

  if (revokedAt) {
    status = "revoked";
  } else if (expiresAt) {
    const d = new Date(expiresAt);
    if (Number.isFinite(d.getTime()) && d.getTime() < Date.now()) {
      status = "expired";
    }
  }

  const rawProductRows = vaultRowsOf<any>(
    src?.products || src?.items || shop?.products || src?.shop_products
  ).map((item) => normalizeVaultAccessProduct(item));
  const productRows = rawProductRows
    .filter((item) => {
      if (viewProductId) return vaultSafeStr(item.id) === vaultSafeStr(viewProductId);
      if (viewBlockId) {
        return (
          vaultSafeStr(item.block_id) === vaultSafeStr(viewBlockId) ||
          vaultSafeStr(item.vault_block_id) === vaultSafeStr(viewBlockId)
        );
      }
      return rawProductRows.length <= 1;
    })
    .filter((item, index, rows) => {
      const key = vaultFirstTruthy(item.id, item.block_id, item.vault_block_id, index);
      return rows.findIndex((candidate, candidateIndex) => {
        const candidateKey = vaultFirstTruthy(candidate.id, candidate.block_id, candidate.vault_block_id, candidateIndex);
        return candidateKey === key;
      }) === index;
    });
  if (!viewProductId && !viewBlockId && rawProductRows.length > 1) {
    status = "invalid";
  }

  return {
    token: vaultFirstTruthy(src?.token, policySrc?.token, src?.code),
    product_id: viewProductId,
    block_id: viewBlockId,
    status,
    shop_id: shop?.id ?? shop?.shop_id ?? src?.shop_id,
    vault_shop_id: src?.vault_shop_id ?? shop?.vault_shop_id,
    shop_name: vaultFirstTruthy(shop?.name, shop?.shop_name, src?.shop_name),
    shop_description: vaultFirstTruthy(
      shop?.description,
      shop?.shop_description,
      src?.description
    ),
    vault_welcome_message: vaultFirstTruthy(
      shop?.vault_welcome_message,
      src?.vault_welcome_message
    ) || null,
    owner_name: vaultFirstTruthy(
      shop?.owner_name,
      shop?.owner_display_name,
      src?.owner_name
    ),
    gmfn_id: vaultFirstTruthy(shop?.gmfn_id, src?.gmfn_id),
    community_name: vaultFirstTruthy(
      shop?.community_name,
      shop?.clan_name,
      src?.community_name
    ),
    banner_url: vaultFirstTruthy(
      shop?.banner_url,
      shop?.image_url,
      shop?.cover_image_url,
      src?.banner_url
    ),
    image_url: vaultFirstTruthy(
      shop?.image_url,
      shop?.cover_image_url,
      src?.image_url
    ),
    products: productRows,
    policy: {
      expires_at: expiresAt || null,
      max_views: maxViews,
      views_used: viewsUsed,
      allow_download: Boolean(restrictionsSrc?.allow_download),
      allow_print: Boolean(restrictionsSrc?.allow_print),
      allow_reshare: Boolean(restrictionsSrc?.allow_reshare),
      watermark_enabled: restrictionsSrc?.watermark_enabled !== false,
      revoked_at: revokedAt || null,
    },
    disclaimer: vaultFirstTruthy(src?.disclaimer, shop?.disclaimer),
    watermark_text: vaultFirstTruthy(
      src?.watermark_text,
      shop?.watermark_text,
      vaultFirstTruthy(shop?.name, src?.code, src?.token)
    ),
    transaction_continuation_token:
      vaultFirstTruthy(src?.transaction_continuation_token) || null,
    transaction_continuation_expires_at:
      vaultFirstTruthy(src?.transaction_continuation_expires_at) || null,
    purchase_access_token:
      vaultFirstTruthy(src?.purchase_access_token) || null,
    purchase_access_expires_at:
      vaultFirstTruthy(src?.purchase_access_expires_at) || null,
    voice: src?.voice || null,
    raw: raw,
  };
}

export async function createVaultShopAccessLink(
  input: CreateVaultShopAccessLinkInput
): Promise<VaultLinkItem> {
  const shopId = String(input.shop_id);
  const nestedBody = {
    ...input,
  };
  delete (nestedBody as any).shop_id;

  const res = await vaultTryJson<any>(
    [
      {
        method: "POST",
        path: `/marketplace/shops/${encodeURIComponent(shopId)}/vault-access-links`,
        body: nestedBody,
      },
      {
        method: "POST",
        path: `/marketplace/shops/${encodeURIComponent(shopId)}/vault-links`,
        body: nestedBody,
      },
      {
        method: "POST",
        path: `/marketplace/vault-access-links`,
        body: input,
      },
      {
        method: "POST",
        path: `/marketplace/vault-links`,
        body: input,
      },
      {
        method: "POST",
        path: `/vault-access-links`,
        body: input,
      },
      {
        method: "POST",
        path: `/vault-links`,
        body: input,
      },
    ],
    true
  );

  return normalizeVaultLinkItem(res);
}

export async function listVaultShopAccessLinks(
  shopId: number | string
): Promise<VaultLinkItem[]> {
  const safeShopId = String(shopId);

  const res = await vaultTryJson<any>(
    [
      {
        method: "GET",
        path: `/marketplace/shops/${encodeURIComponent(safeShopId)}/vault-access-links`,
      },
      {
        method: "GET",
        path: `/marketplace/shops/${encodeURIComponent(safeShopId)}/vault-links`,
      },
      {
        method: "GET",
        path: `/marketplace/vault-access-links?shop_id=${encodeURIComponent(safeShopId)}`,
      },
      {
        method: "GET",
        path: `/marketplace/vault-links?shop_id=${encodeURIComponent(safeShopId)}`,
      },
      {
        method: "GET",
        path: `/vault-access-links?shop_id=${encodeURIComponent(safeShopId)}`,
      },
      {
        method: "GET",
        path: `/vault-links?shop_id=${encodeURIComponent(safeShopId)}`,
      },
    ],
    true
  );

  return vaultRowsOf<any>(res).map((row) => normalizeVaultLinkItem(row));
}

export async function getVaultShopStatus(
  shopId: number | string
): Promise<VaultShopStatus> {
  const safeShopId = String(shopId);

  return vaultTryJson<VaultShopStatus>(
    [
      {
        method: "GET",
        path: `/vault/shops/${encodeURIComponent(safeShopId)}/status`,
      },
      {
        method: "GET",
        path: `/marketplace/shops/${encodeURIComponent(safeShopId)}/vault-status`,
      },
      {
        method: "GET",
        path: `/marketplace/shops/${encodeURIComponent(safeShopId)}/vault-blocks`,
      },
      {
        method: "GET",
        path: `/vault-shops/${encodeURIComponent(safeShopId)}/status`,
      },
    ],
    true
  );
}

export async function revokeVaultShopAccessLink(
  linkId: number | string
): Promise<VaultLinkItem> {
  const safeLinkId = String(linkId);

  const res = await vaultTryJson<any>(
    [
      {
        method: "POST",
        path: `/marketplace/vault-access-links/${encodeURIComponent(safeLinkId)}/revoke`,
      },
      {
        method: "POST",
        path: `/marketplace/vault-links/${encodeURIComponent(safeLinkId)}/revoke`,
      },
      {
        method: "POST",
        path: `/vault-access-links/${encodeURIComponent(safeLinkId)}/revoke`,
      },
      {
        method: "POST",
        path: `/vault-links/${encodeURIComponent(safeLinkId)}/revoke`,
      },
    ],
    true
  );

  return normalizeVaultLinkItem(res);
}

export async function extendVaultShopAccessLink(
  linkId: number | string,
  expiresAt: string
): Promise<VaultLinkItem> {
  const safeLinkId = String(linkId);

  const res = await vaultTryJson<any>(
    [
      {
        method: "POST",
        path: `/marketplace/vault-access-links/${encodeURIComponent(safeLinkId)}/extend`,
        body: { expires_at: expiresAt },
      },
      {
        method: "POST",
        path: `/marketplace/vault-links/${encodeURIComponent(safeLinkId)}/extend`,
        body: { expires_at: expiresAt },
      },
      {
        method: "POST",
        path: `/vault-access-links/${encodeURIComponent(safeLinkId)}/extend`,
        body: { expires_at: expiresAt },
      },
      {
        method: "POST",
        path: `/vault-links/${encodeURIComponent(safeLinkId)}/extend`,
        body: { expires_at: expiresAt },
      },
    ],
    true
  );

  return normalizeVaultLinkItem(res);
}

export async function getVaultShopAccessView(
  token: string
): Promise<VaultShopAccessView> {
  const safeToken = vaultSafeStr(token);

  const res = await vaultTryJson<any>(
    [
      {
        method: "GET",
        path: `/marketplace/vault-access/${encodeURIComponent(safeToken)}`,
      },
      {
        method: "GET",
        path: `/marketplace/vault-access/${encodeURIComponent(safeToken)}/view`,
      },
      {
        method: "GET",
        path: `/marketplace/vault-shops/access/${encodeURIComponent(safeToken)}`,
      },
      {
        method: "GET",
        path: `/marketplace/vault-shops/access/${encodeURIComponent(safeToken)}/view`,
      },
      {
        method: "GET",
        path: `/vault-access/${encodeURIComponent(safeToken)}`,
      },
      {
        method: "GET",
        path: `/vault-access/${encodeURIComponent(safeToken)}/view`,
      },
      {
        method: "GET",
        path: `/vault-shops/access/${encodeURIComponent(safeToken)}`,
      },
      {
        method: "GET",
        path: `/vault-shops/access/${encodeURIComponent(safeToken)}/view`,
      },
    ],
    false
  );

  return normalizeVaultAccessView(res);
}

export async function recordVaultShopAccessOpen(
  token: string
): Promise<VaultShopAccessView> {
  const safeToken = vaultSafeStr(token);

  const res = await vaultTryJson<any>(
    [
      {
        method: "POST",
        path: `/marketplace/vault-access/${encodeURIComponent(safeToken)}/open`,
      },
      {
        method: "POST",
        path: `/marketplace/vault-shops/access/${encodeURIComponent(safeToken)}/open`,
      },
      {
        method: "POST",
        path: `/vault-access/${encodeURIComponent(safeToken)}/open`,
      },
      {
        method: "POST",
        path: `/vault-shops/access/${encodeURIComponent(safeToken)}/open`,
      },
    ],
    false
  );

  return normalizeVaultAccessView(res);
}

export async function resumeVaultShopAccess(
  token: string,
  continuationToken: string
): Promise<VaultShopAccessView> {
  const safeToken = vaultSafeStr(token);
  const res = await vaultTryJson<any>(
    [
      {
        method: "POST",
        path: `/marketplace/vault-access/${encodeURIComponent(safeToken)}/resume`,
        body: { continuation_token: continuationToken },
      },
    ],
    true
  );
  return normalizeVaultAccessView(res);
}

export async function updateVaultWelcomeMessage(
  shopId: number | string,
  message: string
): Promise<{ ok: boolean; vault_welcome_message: string | null }> {
  return vaultTryJson<{ ok: boolean; vault_welcome_message: string | null }>(
    [
      {
        method: "PATCH",
        path: `/marketplace/shops/${encodeURIComponent(String(shopId))}/vault-welcome`,
        body: { message },
      },
    ],
    true
  );
}

export type VaultEducationalResource = {
  id: number;
  title: string;
  description?: string | null;
  resource_kind: string;
  access_mode: "free" | "protected";
  status: string;
  original_filename?: string | null;
  mime_type?: string | null;
  byte_size?: number | null;
  allow_download: boolean;
  delivery_url?: string | null;
  download_url?: string | null;
  created_at?: string | null;
};

export type VaultComment = {
  id: number;
  message: string;
  author_display_name: string;
  created_at?: string | null;
  responses: Array<{
    id: number;
    message: string;
    author_display_name: string;
    created_at?: string | null;
  }>;
};

export async function createVaultCreatorConversation(input: {
  token: string;
  action: "comment" | "ask_creator";
  message: string;
  client_request_id: string;
}): Promise<{
  ok: boolean;
  chat_id?: number;
  comment_id?: number;
  response_id?: number | null;
  reused?: boolean;
  shared?: boolean;
}> {
  return httpJson(
    `/vault/${encodeURIComponent(vaultSafeStr(input.token))}/creator-conversations`,
    "POST",
    {
      action: input.action,
      message: input.message,
      client_request_id: input.client_request_id,
    },
  );
}

export async function listVaultComments(
  token: string,
): Promise<{
  ok: boolean;
  comments: VaultComment[];
  visibility: string;
  private_ask_creator_is_excluded: boolean;
}> {
  return httpJson(
    `/vault/${encodeURIComponent(vaultSafeStr(token))}/comments`,
    "GET",
    undefined,
    { includeAuth: false },
  );
}

export async function listVaultEducationalResources(
  token: string,
): Promise<{ ok: boolean; resources: VaultEducationalResource[]; paid_sales_enabled: boolean }> {
  return httpJson(
    `/vault/${encodeURIComponent(vaultSafeStr(token))}/resources`,
    "GET",
    undefined,
    { includeAuth: false },
  );
}

export async function publishVaultEducationalResource(input: {
  token: string;
  shopId?: number | null;
  blockId?: number | null;
  metadata: {
    title: string;
    description?: string;
    resource_kind: string;
    access_mode?: "free" | "protected";
    external_url?: string;
    allow_download?: boolean;
  };
  file?: File | null;
}): Promise<{ ok: boolean; resource: VaultEducationalResource; paid_sales_enabled: boolean }> {
  const form = new FormData();
  form.set("payload_json", JSON.stringify(input.metadata));
  if (input.shopId) form.set("shop_id", String(input.shopId));
  if (input.blockId) form.set("block_id", String(input.blockId));
  if (input.file) form.set("file", input.file, input.file.name || "vault-resource");
  return httpMultipart(
    `/vault/${encodeURIComponent(vaultSafeStr(input.token))}/resources`,
    form,
  );
}

export async function createVaultExternalMeeting(input: {
  token: string;
  shopId?: number | null;
  blockId?: number | null;
  title: string;
  scheduled_at?: string | null;
  purpose?: string;
  attendee_user_ids?: number[];
  provider?: "external_link" | "zoom" | "microsoft_teams";
  provider_url: string;
  poster_url?: string | null;
  teaser_video_url?: string | null;
  note?: string;
}): Promise<any> {
  const { token, shopId, blockId, ...body } = input;
  return httpJson(
    `/vault/${encodeURIComponent(vaultSafeStr(token))}/meetings${buildQuery({ shop_id: shopId, block_id: blockId })}`,
    "POST",
    body,
  );
}

export async function listVaultMeetings(
  input: string | { token: string; shopId?: number | null; blockId?: number | null },
): Promise<{ ok: boolean; meetings: any[] }> {
  const context = typeof input === "string" ? { token: input } : input;
  return httpJson(
    `/vault/${encodeURIComponent(vaultSafeStr(context.token))}/meetings${buildQuery({ shop_id: context.shopId, block_id: context.blockId })}`,
    "GET",
  );
}

export async function bookVaultMeeting(input: {
  token: string;
  meetingId: string;
  reminderOptIn?: boolean;
}): Promise<any> {
  return httpJson(
    `/vault/${encodeURIComponent(vaultSafeStr(input.token))}/meetings/${encodeURIComponent(input.meetingId)}/book`,
    "POST",
    { reminder_opt_in: input.reminderOptIn !== false },
  );
}

export async function cancelVaultMeeting(input: { token: string; meetingId: string; shopId?: number | null; blockId?: number | null }): Promise<any> {
  return httpJson(
    `/vault/${encodeURIComponent(vaultSafeStr(input.token))}/meetings/${encodeURIComponent(input.meetingId)}/cancel${buildQuery({ shop_id: input.shopId, block_id: input.blockId })}`,
    "POST",
  );
}

export async function rescheduleVaultMeeting(input: {
  token: string;
  meetingId: string;
  shopId?: number | null;
  blockId?: number | null;
  scheduled_at: string;
  provider_url?: string;
  note?: string;
}): Promise<any> {
  return httpJson(
    `/vault/${encodeURIComponent(vaultSafeStr(input.token))}/meetings/${encodeURIComponent(input.meetingId)}/reschedule${buildQuery({ shop_id: input.shopId, block_id: input.blockId })}`,
    "POST",
    {
      scheduled_at: input.scheduled_at,
      provider_url: input.provider_url,
      note: input.note,
    },
  );
}

export type DigitalAppreciationEmblem = {
  code: string;
  label: string;
  icon_key: string;
  grade?: number;
  category?: string;
  credit_price: string;
  status: string;
};

export type DigitalAppreciationCatalogue = {
  practice_enabled: boolean;
  emblems: DigitalAppreciationEmblem[];
  cash_redemption_enabled: boolean;
};

export type DigitalGiftAccount = {
  owner_user_id: number;
  status: string;
  total_gifts: number;
  gifts: Array<{ emblem_code: string; quantity: number }>;
  history?: Array<{
    emblem_code: string;
    quantity: number;
    context_id?: string | null;
    session_key?: string | null;
    historical_value: string;
    reconciled_value?: string | null;
    reconciliation_status: string;
    created_at?: string | null;
  }>;
  reconciliation_status: string;
  reconciled_value: string;
  cash_redemption_enabled: boolean;
};

export async function getDigitalAppreciationCatalogue(): Promise<DigitalAppreciationCatalogue> {
  return httpJson("/digital-appreciation/catalogue", "GET", undefined, { includeAuth: false });
}

export async function getDigitalPracticeBalance(): Promise<{ balance: string; practice_only: boolean }> {
  return httpJson("/digital-appreciation/practice-balance", "GET");
}

export async function sendDigitalVaultAppreciationGift(input: {
  vault_access_token: string;
  emblem_code: string;
  quantity?: number;
  idempotency_key: string;
}): Promise<any> {
  return httpJson("/digital-appreciation/gifts", "POST", {
    ...input,
    quantity: input.quantity || 1,
    context_type: "vault",
  });
}

export async function recordDigitalVaultReaction(input: {
  vault_access_token: string;
  reaction_code: string;
  idempotency_key: string;
}): Promise<any> {
  return httpJson("/digital-appreciation/reactions", "POST", {
    ...input,
    context_type: "vault",
  });
}

export async function getMyDigitalGiftAccount(sessionKey?: string): Promise<{ account: DigitalGiftAccount }> {
  const query = sessionKey ? `?session_key=${encodeURIComponent(sessionKey)}` : "";
  return httpJsonPaths(
    [`/digital-appreciation/gift-account${query}`, `/api/digital-appreciation/gift-account${query}`],
    "GET"
  );
}

export async function reconcileMyDigitalGiftAccount(sessionKey?: string): Promise<any> {
  const query = sessionKey ? `?session_key=${encodeURIComponent(sessionKey)}` : "";
  return httpJsonPaths(
    [
      `/digital-appreciation/gift-account/reconcile${query}`,
      `/api/digital-appreciation/gift-account/reconcile${query}`,
    ],
    "POST"
  );
}
