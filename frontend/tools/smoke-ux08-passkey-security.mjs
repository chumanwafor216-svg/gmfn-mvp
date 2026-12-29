import { chromium } from "playwright";

const baseUrl = process.env.UX08_BASE_URL ?? "http://localhost:5174";
const crossAccountToken = String(process.env.UX08_CROSS_ACCOUNT_TOKEN || "").trim();
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);

await cdp.send("WebAuthn.enable");
await cdp.send("WebAuthn.addVirtualAuthenticator", {
  options: {
    protocol: "ctap2",
    transport: "internal",
    hasResidentKey: true,
    hasUserVerification: true,
    isUserVerified: true,
    automaticPresenceSimulation: true,
  },
});

await page.goto(`${baseUrl}/login?force=1`, { waitUntil: "domcontentloaded" });
await page.getByLabel("Phone number, email, or GSN ID").fill("admin@test.com");
await page.getByRole("textbox", { name: "Password" }).fill("pass1234");
await page.getByRole("button", { name: "Sign in to GSN" }).click();
await page.waitForURL(/\/app\//, { timeout: 20_000 });

const api = async (path, init = {}) => page.evaluate(async ({ path, init }) => {
  const headers = { Accept: "application/json", ...(init.headers || {}) };
  if (init.body !== undefined && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
  });
  let body = null;
  try { body = await response.json(); } catch { body = await response.text(); }
  return { status: response.status, body };
}, { path, init });

const token = await page.evaluate(() => localStorage.getItem("access_token"));
if (!token) throw new Error("No authenticated bearer session was created.");

const authApi = (path, init = {}) => api(path, {
  ...init,
  headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
});

const b64ToBytes = (value) => {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (String(value || "").length % 4)) % 4);
  const binary = atob(normalized);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

const bytesToB64 = (value) => {
  const bytes = new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const serializeCredential = (credential) => ({
  id: credential.id,
  rawId: bytesToB64(credential.rawId),
  type: credential.type,
  response: Object.fromEntries(Object.entries(credential.response).map(([key, value]) => [key, bytesToB64(value)])),
});

const browserCredential = async (kind, options) => page.evaluate(async ({ kind, options }) => {
  const fromB64 = (value) => {
    const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (String(value || "").length % 4)) % 4);
    const binary = atob(normalized);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  };
  const publicKey = {
    ...options,
    challenge: fromB64(options.challenge),
  };
  if (publicKey.user?.id) publicKey.user = { ...publicKey.user, id: fromB64(publicKey.user.id) };
  if (Array.isArray(publicKey.excludeCredentials)) publicKey.excludeCredentials = publicKey.excludeCredentials.map((item) => ({ ...item, id: fromB64(item.id) }));
  if (Array.isArray(publicKey.allowCredentials)) publicKey.allowCredentials = publicKey.allowCredentials.map((item) => ({ ...item, id: fromB64(item.id) }));
  const credential = kind === "create"
    ? await navigator.credentials.create({ publicKey })
    : await navigator.credentials.get({ publicKey });
  if (!credential) throw new Error(`Browser returned no ${kind} credential.`);
  const response = credential.response;
  const toB64 = (value) => {
    const bytes = new Uint8Array(value);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const serialized = { id: credential.id, rawId: toB64(credential.rawId), type: credential.type, response: {} };
  for (const key of ["clientDataJSON", "attestationObject", "authenticatorData", "signature", "userHandle"]) {
    if (response[key] instanceof ArrayBuffer) serialized.response[key] = toB64(response[key]);
  }
  return serialized;
}, { kind, options });

const setup = await authApi("/identity-risk/recovery/setup", {
  method: "POST",
  body: JSON.stringify({ questions: [
    { prompt: "Security test one", answer: "answer one" },
    { prompt: "Security test two", answer: "answer two" },
    { prompt: "Security test three", answer: "answer three" },
  ] }),
});
if (setup.status >= 400) throw new Error(`Recovery setup failed: ${JSON.stringify(setup.body)}`);

const freshVerification = async () => {
  const result = await authApi("/identity-risk/recovery/verify", {
    method: "POST",
    body: JSON.stringify({ answers: ["answer one", "answer two", "answer three"], operation: "passkey_management" }),
  });
  if (result.status !== 200 || !result.body?.passkey_reverification_token) throw new Error(`Fresh passkey verification failed: ${JSON.stringify(result)}`);
  return result.body.passkey_reverification_token;
};

const getAuthenticationPayload = async () => {
  const options = await api("/auth/passkeys/authentication/options", { method: "POST", body: "{}" });
  if (options.status !== 200) throw new Error(`Authentication options failed: ${JSON.stringify(options.body)}`);
  return browserCredential("get", options.body);
};

const verifyAuthentication = async (credential) => api("/auth/passkeys/authentication/verify", {
  method: "POST",
  body: JSON.stringify({ credential }),
});

const initialRegistrationToken = await freshVerification();
const initialRegistrationOptions = await authApi("/auth/passkeys/registration/options", {
  method: "POST",
  headers: { "X-GSN-Passkey-Reverification": initialRegistrationToken },
  body: "{}",
});
if (initialRegistrationOptions.status !== 200) throw new Error(`Initial registration options failed: ${JSON.stringify(initialRegistrationOptions.body)}`);
const initialRegistrationCredential = await browserCredential("create", initialRegistrationOptions.body);
const initialRegistration = await authApi("/auth/passkeys/registration/verify", {
  method: "POST",
  headers: { "X-GSN-Passkey-Reverification": initialRegistrationToken },
  body: JSON.stringify({ credential: initialRegistrationCredential, label: "Security test device" }),
});
if (initialRegistration.status !== 200) throw new Error(`Initial registration failed: ${JSON.stringify(initialRegistration.body)}`);

const wrongOriginCredential = await getAuthenticationPayload();
const wrongOriginClientData = JSON.parse(new TextDecoder().decode(b64ToBytes(wrongOriginCredential.response.clientDataJSON)));
wrongOriginClientData.origin = "https://unapproved.example";
wrongOriginCredential.response.clientDataJSON = bytesToB64(new TextEncoder().encode(JSON.stringify(wrongOriginClientData)));
const wrongOrigin = await verifyAuthentication(wrongOriginCredential);
if (wrongOrigin.status !== 401) throw new Error(`Wrong-origin assertion was accepted: ${JSON.stringify(wrongOrigin.body)}`);

const replayCredential = await getAuthenticationPayload();
const replayFirst = await verifyAuthentication(replayCredential);
if (replayFirst.status !== 200) throw new Error(`Valid assertion failed: ${JSON.stringify(replayFirst.body)}`);
const replaySecond = await verifyAuthentication(replayCredential);
if (replaySecond.status !== 401) throw new Error(`Replayed assertion was accepted: ${JSON.stringify(replaySecond.body)}`);

const me = await api("/auth/me", { headers: { Authorization: `Bearer ${replayFirst.body.access_token}` } });
if (me.status !== 200 || String(me.body?.email || "").toLowerCase() !== "admin@test.com" || !String(me.body?.gmfn_id || "").trim()) {
  throw new Error(`Passkey identity mismatch: ${JSON.stringify(me.body)}`);
}

const reverifyToken = await freshVerification();
const passkeys = await authApi("/auth/passkeys");
const passkeyId = passkeys.body?.passkeys?.[0]?.id;
if (!passkeyId) throw new Error("No registered passkey was available for revocation proof.");
const revoked = await authApi(`/auth/passkeys/${encodeURIComponent(String(passkeyId))}`, {
  method: "DELETE",
  headers: { "X-GSN-Passkey-Reverification": reverifyToken },
});
if (revoked.status !== 200) throw new Error(`Passkey revocation failed: ${JSON.stringify(revoked.body)}`);
const revokedCredential = await getAuthenticationPayload();
const revokedAuthentication = await verifyAuthentication(revokedCredential);
if (revokedAuthentication.status !== 401) throw new Error(`Revoked credential authenticated: ${JSON.stringify(revokedAuthentication.body)}`);

const cancelOptions = await api("/auth/passkeys/authentication/options", { method: "POST", body: "{}" });
const cancellation = await page.evaluate(async (options) => {
  const fromB64 = (value) => {
    const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (String(value || "").length % 4)) % 4);
    const binary = atob(normalized);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  };
  const controller = new AbortController();
  controller.abort();
  try {
    await navigator.credentials.get({ publicKey: { ...options, challenge: fromB64(options.challenge) }, signal: controller.signal });
    return "accepted";
  } catch (error) {
    return error?.name || "unknown";
  }
}, cancelOptions.body);
if (cancellation !== "AbortError") throw new Error(`Cancellation did not abort the native request: ${cancellation}`);

let crossAccountRegistration = "blocked: UX08_CROSS_ACCOUNT_TOKEN was not supplied";
if (crossAccountToken) {
  const registrationToken = await freshVerification();
  const registrationOptions = await authApi("/auth/passkeys/registration/options", {
    method: "POST",
    headers: { "X-GSN-Passkey-Reverification": registrationToken },
    body: "{}",
  });
  if (registrationOptions.status !== 200) throw new Error(`Registration options failed: ${JSON.stringify(registrationOptions.body)}`);
  const registrationCredential = await browserCredential("create", registrationOptions.body);
  const crossAccount = await api("/auth/passkeys/registration/verify", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${crossAccountToken}`,
      "X-GSN-Passkey-Reverification": registrationToken,
    },
    body: JSON.stringify({ credential: registrationCredential }),
  });
  if (crossAccount.status !== 401 && crossAccount.status !== 403) throw new Error(`Cross-account registration was accepted: ${JSON.stringify(crossAccount.body)}`);
  crossAccountRegistration = "rejected";
}

console.log(JSON.stringify({
  wrong_origin: "rejected",
  replay: "rejected",
  revoked_credential: "rejected",
  cancellation,
  cross_account_registration: crossAccountRegistration,
  auth_me_identity: { email: me.body.email, gmfn_id: me.body.gmfn_id },
}));

await browser.close();
