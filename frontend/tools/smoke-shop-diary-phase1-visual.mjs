/* global console, process, localStorage, document, window, URL, getComputedStyle, HTMLDetailsElement, HTMLAudioElement, Buffer */

import { chromium } from "@playwright/test";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const distRoot = join(frontendRoot, "dist");
const screenshotDir = join(frontendRoot, "screenshots", "shop-diary-phase1");
const realProductPhotoRoot = join(
  frontendRoot,
  "..",
  "gmfn_backend_FREEZE_20260321_211413",
  "uploads",
  "marketplace",
  "images"
);
const realProductPhotoFiles = [
  "20260315160503_33ab1a18b4705989.jpg",
  "20260316065450_c201ff04e777e47e.jpg",
  "20260316065549_8eca7a53473a9c25.jpg",
  "20260316065730_f0cc4b8b487efab3.jpg",
].map((fileName) => join(realProductPhotoRoot, fileName));
const realProductPhotoBodies = realProductPhotoFiles.map((filePath) => {
  if (!existsSync(filePath)) {
    throw new Error(`Real Shop product photo is missing: ${filePath}`);
  }
  return readFileSync(filePath);
});
const approvedShopEntranceVideo = readFileSync(
  join(frontendRoot, "public", "branding", "gsn-shop-entrance-approved.mp4")
);
const portraitSpotlightVideo = readFileSync(
  join(frontendRoot, "tools", "fixtures", "shop-spotlight-portrait.mp4")
);
const portraitSpotlightVideoDataUrl = `data:video/mp4;base64,${portraitSpotlightVideo.toString("base64")}`;

const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".mp4", "video/mp4"],
]);

const imageSvg = encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b1f33"/><stop offset="0.55" stop-color="#2368a2"/><stop offset="1" stop-color="#e2c06a"/></linearGradient></defs>
  <rect width="1200" height="900" fill="url(#g)"/>
  <circle cx="930" cy="170" r="120" fill="#fff" opacity="0.28"/>
  <rect x="110" y="185" width="980" height="520" rx="56" fill="#ffffff" opacity="0.22"/>
  <text x="130" y="770" fill="#ffffff" font-size="76" font-family="Arial" font-weight="800">Diary activity image</text>
</svg>`);
const portraitSvg = encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 1200">
  <defs><linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#07172c"/><stop offset="0.58" stop-color="#1f6f9f"/><stop offset="1" stop-color="#f1d28a"/></linearGradient></defs>
  <rect width="760" height="1200" fill="url(#p)"/>
  <rect x="88" y="130" width="584" height="850" rx="60" fill="#ffffff" opacity="0.24"/>
  <text x="98" y="1080" fill="#ffffff" font-size="58" font-family="Arial" font-weight="800">Portrait creative</text>
</svg>`);
const imageDataUrl = `data:image/svg+xml;charset=utf-8,${imageSvg}`;
const portraitDataUrl = `data:image/svg+xml;charset=utf-8,${portraitSvg}`;
const videoDataUrl = "data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAARmbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAA5F0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAUAAAADwAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAEAAABAAAAAAMJbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAyAAAAMgBVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAACtG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAnRzdGJsAAAAwHN0c2QAAAAAAAAAAQAAALBhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAUAA8ABIAAAASAAAAAAAAAABFExhdmM2My4xLjEwMSBsaWJ4MjY0AAAAAAAAAAAAAAAAGP//AAAANmF2Y0MBZAAN/+EAGWdkAA2s2UFB+wEQAAADABAAAAMDIPFCmWABAAZo6+PLIsD9+PgAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAI/AAAAAAAAAAGHN0dHMAAAAAAAAAAQAAABkAAAIAAAAAFHN0c3MAAAAAAAAAAQAAAAEAAADYY3R0cwAAAAAAAAAZAAAAAQAABAAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAAcc3RzYwAAAAAAAAABAAAAAQAAABkAAAABAAAAeHN0c3oAAAAAAAAAAAAAABkAAAL2AAAAEQAAAA4AAAAOAAAADgAAABcAAAAQAAAADgAAAA4AAAAXAAAAEAAAAA4AAAAOAAAAFwAAABAAAAAOAAAADgAAABYAAAAQAAAADgAAAA4AAAAWAAAAEAAAAA4AAAAOAAAAFHN0Y28AAAAAAAAAAQAABJYAAABhdWR0YQAAAFltZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAACxpbHN0AAAAJKl0b28AAAAcZGF0YQAAAAEAAAAATGF2ZjYzLjEuMTAxAAAACGZyZWUAAASGbWRhdAAAAq4GBf//qtxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjUgcjMyMjMgMDQ4MGNiMCAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjUgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0xIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMTMgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz03IGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MyBiX3B5cmFtaWQ9MiBiX2FkYXB0PTEgYl9iaWFzPTAgZGlyZWN0PTEgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj0yNSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAEBliIQAO//+46v4FMx3oc8MPkt/E0Y0/PFJds8hM3HK/+B301YAAsYZb0KcZMlUbQASwAABLAzYYwmqnJPPr6V1AAAADUGaJGxDv/6plgAAb8AAAAAKQZ5CeIX/AACDgQAAAAoBnmF0Qr8AALaAAAAACgGeY2pCvwAAtoEAAAATQZpoSahBaJlMCHf//qmWAABvwQAAAAxBnoZFESwv/wAAg4EAAAAKAZ6ldEK/AAC2gQAAAAoBnqdqQr8AALaAAAAAE0GarEmoQWyZTAh3//6plgAAb8AAAAAMQZ7KRRUsL/8AAIOBAAAACgGe6XRCvwAAtoAAAAAKAZ7rakK/AAC2gAAAABNBmvBJqEFsmUwIb//+p4QAAN6BAAAADEGfDkUVLC//AACDgQAAAAoBny10Qr8AALaBAAAACgGfL2pCvwAAtoAAAAASQZs0SahBbJlMCGf//p4QAANmAAAADEGfUkUVLC//AACDgQAAAAoBn3F0Qr8AALaAAAAACgGfc2pCvwAAtoAAAAASQZt4SahBbJlMCFf//jhAAA1JAAAADEGflkUVLC//AACDgAAAAAoBn7V0Qr8AALaBAAAACgGft2pCvwAAtoE=";

function syntheticVoiceAudio(durationSeconds = 3) {
  const sampleRate = 8_000;
  const sampleCount = Math.round(sampleRate * durationSeconds);
  const dataLength = sampleCount * 2;
  const audio = Buffer.alloc(44 + dataLength);
  audio.write("RIFF", 0, "ascii");
  audio.writeUInt32LE(36 + dataLength, 4);
  audio.write("WAVE", 8, "ascii");
  audio.write("fmt ", 12, "ascii");
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(sampleRate, 24);
  audio.writeUInt32LE(sampleRate * 2, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write("data", 36, "ascii");
  audio.writeUInt32LE(dataLength, 40);
  for (let index = 0; index < sampleCount; index += 1) {
    const sample = Math.round(
      Math.sin((2 * Math.PI * 220 * index) / sampleRate) * 900
    );
    audio.writeInt16LE(sample, 44 + index * 2);
  }
  return audio;
}

function json(body, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

function product(id, block, title) {
  const imageUrl = `/test-product-photo-${((id - 1) % realProductPhotoBodies.length) + 1}.jpg`;
  return {
    id,
    shop_id: 77,
    clan_id: 12,
    seller_user_id: 410,
    seller_gmfn_id: "GMFN-U-DIARY",
    name: title,
    title,
    description: `[BLOCK:${block}] ${title}`,
    price: String(2500 + id),
    currency: "NGN",
    image_url: imageUrl,
    image_urls: id === 2 ? [imageUrl, "/test-product-photo-3.jpg"] : [imageUrl],
    video_url: id === 2 ? "/test-product-video.mp4" : null,
    visibility_mode: "community_visible",
    public_block_number: block,
    slot_number: block,
    is_active: true,
    created_at: `2026-10-0${Math.min(block, 9)}T09:00:00Z`,
    voice_attachment_id: id === 1 ? 901 : null,
    voice_duration_seconds: id === 1 ? 8 : null,
    voice_deleted_at: null,
    voice_speaker_name: id === 1 ? "Diary Owner" : null,
    voice_speaker_gmfn_id: id === 1 ? "GMFN-U-DIARY" : null,
  };
}

const products = [
  product(1, 1, "Fresh pastries"),
  product(2, 2, "Event catering"),
  product(3, 3, "Custom food tray"),
  product(4, 4, "Weekend delivery"),
  product(5, 5, "Bulk snack pack"),
  product(6, 6, "Community lunch service"),
  product(7, 7, "Celebration cake"),
  product(8, 8, "Office lunch tray"),
  product(9, 9, "Fresh juice pack"),
  product(10, 10, "Family meal plan"),
  product(11, 11, "Event snack box"),
];

const liveSpotlight = {
  id: 801,
  shop_id: 88,
  clan_id: 12,
  author_gmfn_id: "GMFN-U-MY-FAMILY",
  message: "Baby skin care set.",
  spotlight_title: "Baby skin care set.",
  spotlight_description: "Live from My Family My Pride.",
  source_product_title: "Baby skin care set.",
  source_product_description: "Live from My Family My Pride.",
  source_product_price: "20",
  source_product_currency: "NGN",
  source_product_image_url: portraitDataUrl,
  source_product_video_url: portraitSpotlightVideoDataUrl,
  campaign_source_kind: "gsn_house",
  source_shop_name: "My Family My Pride",
  source_shop_whatsapp_number: "+447900000002",
  source_clan_name: "Diary Community",
  source_clan_id: 12,
  created_at: new Date().toISOString(),
  expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
};

const shop = {
  id: 77,
  shop_id: 77,
  clan_id: 12,
  owner_user_id: 410,
  gmfn_id: "GMFN-U-DIARY",
  owner_gmfn_id: "GMFN-U-DIARY",
  owner_display_name: "Diary Owner",
  name: "Diary Kitchen",
  shop_name: "Diary Kitchen",
  description: "Welcome to Diary Kitchen. New community food orders are now open.",
  whatsapp_number: "+447900000001",
  image_url: imageDataUrl,
  is_active: true,
  shop_product_slots_total: 11,
  voice_attachment_id: 901,
  voice_duration_seconds: 18,
  voice_deleted_at: null,
  voice_speaker_name: "Diary Owner",
  voice_speaker_gmfn_id: "GMFN-U-DIARY",
};
function recentIso(hoursAgo) {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
}

const imageDiary = {
  id: 701,
  clan_id: 12,
  shop_id: 77,
  owner_user_id: 410,
  activity_type: "customer_delivery",
  activity_label: "Customer delivery",
  evidence_class: "owner_update",
  evidence_label: "Owner update",
  evidence_boundary: "The shop owner says this happened. It is not formal Trade Evidence by itself.",
  note: "Delivered a weekend food tray order for a community family gathering.",
  image_url: imageDataUrl,
  video_url: null,
  occurred_at: recentIso(2),
  product_id: 2,
  product_name: "Event catering",
  protected_trade_id: null,
  protected_trade_code: null,
  is_public: true,
  is_active: true,
  created_at: recentIso(2),
};

const confirmedDiary = {
  ...imageDiary,
  id: 702,
  activity_type: "work_completed",
  activity_label: "Work completed",
  evidence_class: "counterparty_confirmed",
  evidence_label: "Confirmed activity",
  evidence_boundary: "Linked Trade Evidence supports that this activity was confirmed by the trade parties.",
  note: "Completed a prepaid catering order and linked it to a confirmed Trade Evidence record.",
  protected_trade_id: 88,
  protected_trade_code: "TE-88",
  occurred_at: recentIso(1),
};

const videoDiary = {
  ...imageDiary,
  id: 703,
  activity_type: "event_activity",
  activity_label: "Event/activity",
  note: "Shared a short video update from a community food prep session.",
  image_url: portraitDataUrl,
  video_url: videoDataUrl,
  occurred_at: recentIso(1),
};

const textOnlyDiary = {
  ...imageDiary,
  id: 704,
  activity_type: "business_milestone",
  activity_label: "Business milestone",
  note: "Opened bookings for next week's community lunch service without adding media.",
  image_url: null,
  video_url: null,
  product_id: null,
  product_name: null,
  occurred_at: recentIso(1),
};

const expiredDiary = {
  ...textOnlyDiary,
  id: 707,
  note: "This update is outside the public Shop Diary window.",
  occurred_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
};

const voiceOnlyDiary = {
  ...imageDiary,
  id: 706,
  activity_type: "other_update",
  activity_label: "Voice update",
  note: "Voice update",
  image_url: null,
  video_url: null,
  product_id: null,
  product_name: null,
  voice_attachment_id: 901,
  voice_duration_seconds: 8,
  voice_speaker_name: "Diary Owner",
  voice_speaker_gmfn_id: "GMFN-U-DIARY",
  occurred_at: recentIso(1),
};

const weakDataDiary = {
  ...imageDiary,
  id: 705,
  activity_type: "other_update",
  activity_label: "Other update",
  note: "Short owner update with weak supporting media data and no linked product.",
  image_url: "",
  video_url: "",
  product_id: null,
  product_name: null,
  protected_trade_id: null,
  protected_trade_code: null,
  occurred_at: recentIso(1),
};

const scenarios = {
  none: [],
  image: [imageDiary, confirmedDiary],
  video: [videoDiary, imageDiary],
  text: [textOnlyDiary, imageDiary],
  expired: [expiredDiary],
  "voice-only": [voiceOnlyDiary],
  confirmed: [confirmedDiary, imageDiary],
  weak: [weakDataDiary, textOnlyDiary],
};
let activeScenario = "image";
let activeAuthenticated = true;
let activeSpotlight = false;
let activeShopName = shop.name;
let activeShopDescription = shop.description;
let activeShopVoiceAttachmentId = shop.voice_attachment_id;
let activeShopImageUrl = shop.image_url;
let activeShopGmfnId = "GMFN-U-DIARY";
let activeViewerGmfnId = "GMFN-U-DIARY";
const mockedLikedProductIds = new Set();

export function configureShopDiaryVisualFixture({
  scenario = "image",
  spotlight = false,
  shopName = shop.name,
  shopDescription = shop.description,
  shopVoiceAttachmentId = shop.voice_attachment_id,
  shopImageUrl = shop.image_url,
  viewerGmfnId = "GMFN-U-DIARY",
  authenticated = true,
} = {}) {
  activeScenario = scenario;
  activeSpotlight = Boolean(spotlight);
  activeShopName = shopName;
  activeShopDescription = shopDescription;
  activeShopVoiceAttachmentId = shopVoiceAttachmentId;
  activeShopImageUrl = shopImageUrl;
  activeViewerGmfnId = viewerGmfnId;
  activeAuthenticated = authenticated;
}

function currentShop() {
  return {
    ...shop,
    name: activeShopName,
    shop_name: activeShopName,
    image_url: activeShopImageUrl,
    gmfn_id: activeShopGmfnId,
    owner_gmfn_id: activeShopGmfnId,
    description: activeShopDescription,
    voice_attachment_id: activeShopVoiceAttachmentId,
    voice_duration_seconds: activeShopVoiceAttachmentId ? shop.voice_duration_seconds : null,
    voice_deleted_at: activeShopVoiceAttachmentId ? shop.voice_deleted_at : null,
    voice_speaker_name: activeShopVoiceAttachmentId ? shop.voice_speaker_name : null,
    voice_speaker_gmfn_id: activeShopVoiceAttachmentId ? shop.voice_speaker_gmfn_id : null,
  };
}

function serveDist() {
  if (!existsSync(join(distRoot, "index.html"))) {
    throw new Error("frontend/dist/index.html is missing. Run `npm --prefix frontend run build` first.");
  }
  const server = createServer((request, response) => {
    const parsedUrl = new URL(request.url || "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(parsedUrl.pathname);
    const requested = normalize(join(distRoot, pathname));
    const safePath = requested.startsWith(distRoot) ? requested : join(distRoot, "index.html");
    const filePath = existsSync(safePath) && statSync(safePath).isFile() ? safePath : join(distRoot, "index.html");
    response.setHeader("Content-Type", mimeTypes.get(extname(filePath)) || "application/octet-stream");
    createReadStream(filePath).pipe(response);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function installApiMocks(page) {
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, "");
    if (path === "/test-product-video.mp4") {
      await route.fulfill({
        status: 200,
        contentType: "video/mp4",
        body: approvedShopEntranceVideo,
      });
      return;
    }
    const productPhotoMatch = path.match(/^\/test-product-photo-(\d+)\.jpg$/);
    if (productPhotoMatch) {
      const photoIndex = Number(productPhotoMatch[1]) - 1;
      if (photoIndex >= 0 && photoIndex < realProductPhotoBodies.length) {
        await route.fulfill({
          status: 200,
          contentType: "image/jpeg",
          body: realProductPhotoBodies[photoIndex],
        });
        return;
      }
    }
    if (path === "/shop-voice/public/901") {
      await route.fulfill({
        status: 200,
        contentType: "audio/wav",
        body: syntheticVoiceAudio(),
      });
      return;
    }
    if (path === "/broken-shop-image.jpg") {
      await route.fulfill({ status: 404, contentType: "text/plain", body: "broken shop image" });
      return;
    }
    const backendPrefixes = [
      "/auth", "/clans", "/community-domains", "/identity-risk", "/marketplace",
      "/payment-instructions", "/rosca", "/community-meetings", "/trust-slips",
      "/vault", "/shop-diaries"
    ];
    if (!backendPrefixes.some((prefix) => path === prefix || path.startsWith(prefix))) {
      await route.continue();
      return;
    }
    if (path === "/auth/me") {
      if (!activeAuthenticated) {
        await route.fulfill(json({ detail: "Not authenticated" }, 401));
        return;
      }
      await route.fulfill(json({
        id: activeViewerGmfnId === activeShopGmfnId ? 410 : 411,
        user_id: activeViewerGmfnId === activeShopGmfnId ? 410 : 411,
        email: activeViewerGmfnId === activeShopGmfnId ? "diary-owner@gsn.local" : "shop-visitor@gsn.local",
        display_name: activeViewerGmfnId === activeShopGmfnId ? "Diary Owner" : "Shop Visitor",
        gmfn_id: activeViewerGmfnId,
        gsn_id: activeViewerGmfnId,
        role: "member",
      }));
      return;
    }
    if (path === "/identity-risk/me") {
      await route.fulfill(json({ continuity: { status: "ok", score: 98 } }));
      return;
    }
    if (path === "/clans/me") {
      await route.fulfill(json([{ id: 12, clan_id: 12, name: "Diary Community", marketplace_name: "Diary Marketplace", role: "admin" }]));
      return;
    }
    if (path === "/community-domains/my") {
      await route.fulfill(json({ items: [{ id: 12, clan_id: 12, name: "Diary Community", enabled_features: { marketplace_shops: true, shop_diary: true } }] }));
      return;
    }
    if (path === "/marketplace/shops/me") {
      const selectedShop = currentShop();
      await route.fulfill(json({ ok: true, item: selectedShop, shop: selectedShop, products, shop_diary_entries: scenarios[activeScenario] || [] }));
      return;
    }
    if (path === `/marketplace/shops/by-gmfn/${activeShopGmfnId}`) {
      const selectedShop = currentShop();
      await route.fulfill(json({ ok: true, item: selectedShop, shop: selectedShop, products, shop_diary_entries: scenarios[activeScenario] || [] }));
      return;
    }
    if (path === "/marketplace/shops/77/spotlight-status") {
      await route.fulfill(json({
        ok: true,
        owner_spotlight_inspection: {
          state: activeSpotlight ? "live" : "none",
          campaign: activeSpotlight
            ? { authorized_expires_at: liveSpotlight.expires_at }
            : null,
          item: activeSpotlight ? liveSpotlight : null,
          counts_as_delivery: false,
          counts_as_exposure: false,
        },
      }));
      return;
    }
    if (path === `/marketplace/public/shop/${activeShopGmfnId}/spotlight-opportunity`) {
      await route.fulfill(json({
        ok: true,
        item: activeSpotlight ? liveSpotlight : null,
        items: activeSpotlight ? [liveSpotlight] : [],
      }));
      return;
    }
    if (path === `/marketplace/public/shop/${activeShopGmfnId}`) {
      const selectedShop = currentShop();
      await route.fulfill(json({
        ok: true,
        item: selectedShop,
        shop: selectedShop,
        products,
        broadcasts: activeSpotlight ? [liveSpotlight] : [],
        primary_broadcast: activeSpotlight ? liveSpotlight : null,
        shop_diary_entries: scenarios[activeScenario] || [],
      }));
      return;
    }
    if (path === "/marketplace/products") {
      await route.fulfill(json({ ok: true, items: products, products }));
      return;
    }
    if (path === "/test-spotlight-portrait.mp4") {
      await route.fulfill({
        status: 200,
        contentType: "video/mp4",
        body: portraitSpotlightVideo,
      });
      return;
    }
    if (path === "/marketplace/products/liked" && route.request().method() === "GET") {
      await route.fulfill(
        json({
          ok: true,
          products: products.filter((item) => mockedLikedProductIds.has(Number(item.id))),
        })
      );
      return;
    }
    const productLikeMatch = path.match(/^\/marketplace\/products\/(\d+)\/like$/);
    if (productLikeMatch && (route.request().method() === "PUT" || route.request().method() === "DELETE")) {
      const productId = Number(productLikeMatch[1]);
      if (route.request().method() === "PUT") mockedLikedProductIds.add(productId);
      else mockedLikedProductIds.delete(productId);
      await route.fulfill(json({ ok: true, liked: route.request().method() === "PUT" }));
      return;
    }
    if (path === "/marketplace/broadcasts") {
      await route.fulfill(json({ ok: true, items: activeSpotlight ? [liveSpotlight] : [] }));
      return;
    }
    if (path === "/shop-diaries/me") {
      await route.fulfill(json({ items: scenarios[activeScenario] || [] }));
      return;
    }
    if (path === `/shop-diaries/public/${activeShopGmfnId}`) {
      const rows = scenarios[activeScenario] || [];
      const entryId = Number(url.searchParams.get("entry_id") || 0);
      await route.fulfill(json({
        items: entryId > 0 ? rows.filter((entry) => Number(entry.id) === entryId) : rows,
      }));
      return;
    }
    await route.fulfill(json({ ok: true, items: [], products: [], records: [] }));
  });
}

async function preparePage(
  browser,
  width,
  height = 844,
  authenticated = true,
  viewerGmfnId = "GMFN-U-DIARY"
) {
  activeAuthenticated = authenticated;
  activeViewerGmfnId = viewerGmfnId;
  const viewport = { width, height };
  const pageOptions = {
    viewport,
    deviceScaleFactor: width <= 520 ? 2 : 1,
    isMobile: width <= 520,
    hasTouch: width <= 520,
  };
  const recordingDirectory = process.env.GSN_SHOP_RECORD_VIDEO_DIR;
  const recordingContext = recordingDirectory
    ? await browser.newContext({
        ...pageOptions,
        recordVideo: { dir: recordingDirectory, size: { width, height } },
      })
    : null;
  const page = recordingContext
    ? await recordingContext.newPage()
    : await browser.newPage(pageOptions);
  page.__gsnRecordingContext = recordingContext;
  await installApiMocks(page);
  await page.addInitScript(({ isAuthenticated, viewerGmfnId }) => {
    if (isAuthenticated) {
      localStorage.setItem("access_token", "shop-diary-visual-token");
      localStorage.setItem("gmfn_selected_clan_id", "12");
      localStorage.setItem("gmfn_current_id", viewerGmfnId);
      return;
    }
    localStorage.removeItem("access_token");
    localStorage.removeItem("gmfn_selected_clan_id");
    localStorage.removeItem("gmfn_current_id");
  }, { isAuthenticated: authenticated, viewerGmfnId });
  return page;
}

async function capture(page, name) {
  const suffix = process.env.GSN_SHOP_VISUAL_SCREENSHOT_SUFFIX || "";
  const file = join(screenshotDir, `${name}${suffix}.png`);
  await page.screenshot({
    path: file,
    fullPage: process.env.GSN_SHOP_VISUAL_FULL_PAGE === "true",
  });
  return file.replace(frontendRoot + "\\", "frontend\\").replaceAll("\\", "/");
}

async function collectMetrics(page) {
  return page.evaluate(() => {
    const diary = document.getElementById("shop-diaries");
    const neonEnvironment = document.querySelector(
      '.public-shop-shell.theme-public-shop'
    );
    const neonInner = neonEnvironment?.querySelector(".public-shop-inner");
    const productHeading = Array.from(document.querySelectorAll("*"))
      .find((node) => (node.textContent || "").trim() === "Products & Services");
    const frame = document.querySelector(".public-shop-diary-featured video, .public-shop-diary-featured img");
    const section = document.querySelector(".public-shop-diary-featured");
    const diaryRect = diary?.getBoundingClientRect();
    const more = document.querySelector('[data-public-shop-more="secondary"]');
    const options = document.querySelector('[data-public-shop-options="secondary"]');
    const brandbar = document.querySelector('.public-shop-brandbar');
    const installPrompt = document.querySelector('[data-gsn-install-surface="public-shop"]');
    const secondaryFeatures = document.querySelector('[data-public-shop-secondary-features="spotlight-vault"]');
    const productToggle = document.querySelector('[data-product-card-toggle-symbol]');
    const productCard = productToggle?.closest('.shop-diary-card');
    const productSurface =
      productCard || document.querySelector('#products-services.public-shop-section');
    const productAudio = document.querySelector('.shop-diary-card button[data-cta-id="spotlight-media-frame.toggle-audio"]');
    const moreRect = more?.getBoundingClientRect();
    const optionsRect = options?.getBoundingClientRect();
    const brandDisplay = brandbar ? getComputedStyle(brandbar).display : null;
    const productRect = productHeading?.getBoundingClientRect();
    const frameRect = frame?.getBoundingClientRect();
    const sectionRect = section?.getBoundingClientRect();
    const productToggleRect = productToggle?.getBoundingClientRect();
    const productCardRect = productCard?.getBoundingClientRect();
    const visibleProductCards = Array.from(document.querySelectorAll('.shop-diary-card'))
      .filter((card) => getComputedStyle(card).display !== 'none')
      .map((card) => {
        const cardRect = card.getBoundingClientRect();
        const media = card.querySelector('[data-public-shop-product-image="true"]');
        const mediaRect = media?.getBoundingClientRect();
        const info = card.querySelector('[data-public-shop-product-info="true"]');
        const infoRect = info?.getBoundingClientRect();
        const purchase = card.querySelector('button[data-cta-id$=".commercial-action"]');
        const purchaseRect = purchase?.getBoundingClientRect();
        return {
          width: Math.round(cardRect.width),
          height: Math.round(cardRect.height),
          left: Math.round(cardRect.left),
          mediaWidth: mediaRect ? Math.round(mediaRect.width) : null,
          mediaHeight: mediaRect ? Math.round(mediaRect.height) : null,
          mediaImagePresent: Boolean(media?.querySelector("img")),
          mediaImageSource: media?.querySelector("img")?.getAttribute("src") || null,
          mediaUnavailable: (media?.textContent || "").includes("Image unavailable"),
          mediaIndicatorVisible: (() => {
            const indicator = media?.querySelector('[data-product-media-indicators="closed"]');
            if (!indicator) return false;
            const style = getComputedStyle(indicator);
            return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
          })(),
          mediaIndicatorKinds: Array.from(
            media?.querySelectorAll('[data-product-media-symbol]') || []
          ).map((node) => node.getAttribute("data-product-media-symbol")),
          mediaHasSpeaker: Boolean(media?.querySelector('[data-cta-id="spotlight-media-frame.toggle-audio"]')),
          mediaHasLike: Boolean(media?.querySelector('[data-cta-id$=".like"]')),
          mediaHasShare: Boolean(media?.querySelector('[data-cta-id$=".share"]')),
          mediaHasOwnerPlus: Boolean(media?.querySelector('[data-existing-workflow-plus]')),
          infoHeight: infoRect ? Math.round(infoRect.height) : null,
          purchaseTop: purchaseRect ? Math.round(purchaseRect.top) : null,
          purchaseLeft: purchaseRect ? Math.round(purchaseRect.left) : null,
          purchaseOffsetLeft:
            purchaseRect ? Math.round(purchaseRect.left - cardRect.left) : null,
          purchaseWidth: purchaseRect ? Math.round(purchaseRect.width) : null,
          purchaseHeight: purchaseRect ? Math.round(purchaseRect.height) : null,
          purchaseVisible: Boolean(
            purchaseRect && purchaseRect.width > 0 && purchaseRect.height > 0
          ),
        };
      });
    const productAudioRect = productAudio?.getBoundingClientRect();
    const productAudioStyle = productAudio ? getComputedStyle(productAudio) : null;
    const productRevealAction = document.querySelector(
      'button[data-cta-id="shop-gallery.toggle-all-products"]'
    );
    const spotlightRevealAction = document.querySelector(
      'button[data-cta-id="shop-gallery.more.compact-toggle"]'
    );
    const productRevealActionRect = productRevealAction?.getBoundingClientRect();
    const spotlightRevealActionRect = spotlightRevealAction?.getBoundingClientRect();
    const shareAction = document.querySelector('button[data-cta-id="shop-gallery.share-shop"]');
    const verifyAction = document.querySelector('button[data-cta-id="shop-gallery.verify-shop.toggle"]');
    const whatsappAction = document.querySelector('button[data-cta-id="shop-gallery.owner-contact.choose"]');
    const shareActionRect = shareAction?.getBoundingClientRect();
    const verifyActionRect = verifyAction?.getBoundingClientRect();
    const whatsappActionRect = whatsappAction?.getBoundingClientRect();
    const spotlight = document.querySelector(".public-shop-spotlight");
    const spotlightRect = spotlight?.getBoundingClientRect();
    const spotlightScreen = spotlight?.querySelector('[data-spotlight-screen="true"]');
    const spotlightLowerOverlay = spotlight?.querySelector(
      '[data-spotlight-information-overlay="true"]'
    );
    const spotlightActionRow = spotlight?.querySelector('[data-spotlight-action-row="true"]');
    const spotlightProductRail = spotlight?.querySelector('[data-spotlight-product-actions="true"]');
    const spotlightScreenRect = spotlightScreen?.getBoundingClientRect();
    const spotlightActionRowRect = spotlightActionRow?.getBoundingClientRect();
    const spotlightProductRailRect = spotlightProductRail?.getBoundingClientRect();
    const spotlightActionRects = Array.from(spotlightActionRow?.children || []).map(
      (node) => node.getBoundingClientRect()
    );
    const shopEntranceVideo = document.querySelector('[data-gsn-shop-entrance-video="true"]');
    const shopEntranceRect = shopEntranceVideo?.getBoundingClientRect();
    const shopEntranceStyle = shopEntranceVideo
      ? getComputedStyle(shopEntranceVideo)
      : null;
    const brightShopfrontName = document.querySelector(
      '[data-bright-shopfront-name="true"]'
    );
    const brightShopfrontNameStyle = brightShopfrontName
      ? getComputedStyle(brightShopfrontName)
      : null;
    const shopSignboard = document.querySelector(".public-shop-signboard");
    const shopSignboardStyle = shopSignboard ? getComputedStyle(shopSignboard) : null;
    const universalShopSignboard = document.querySelector(
      '[data-universal-shop-signboard="true"]'
    );
    const shopHero = document.querySelector('[data-public-shop-photo-hero="true"]');
    const shopHeroSource = shopHero?.getAttribute("data-shop-hero-source") || null;
    const shopHeroRect = shopHero?.getBoundingClientRect();
    const shopHeroStyle = shopHero ? getComputedStyle(shopHero) : null;
    const shopIdentityOverlay = document.querySelector('[data-public-shop-identity-overlay="true"]');
    const shopIdentityOverlayRect = shopIdentityOverlay?.getBoundingClientRect();
    const shopIdentityOverlayStyle = shopIdentityOverlay
      ? getComputedStyle(shopIdentityOverlay)
      : null;
    const shopIdentityActions = document.querySelector(
      '[data-public-shop-identity-actions="true"]'
    );
    const shopIdentityActionRect = shopIdentityActions?.getBoundingClientRect();
    const shopIdentityActionTops = Array.from(shopIdentityActions?.children || [])
      .map((node) => Math.round(node.getBoundingClientRect().top));
    const shopIdentityActionCenters = Array.from(
      shopIdentityActions?.children || []
    ).map((node) => {
      const rect = node.getBoundingClientRect();
      return Math.round(rect.top + rect.height / 2);
    });
    const shopIdentityName = shopIdentityOverlay?.querySelector("h1");
    const shopIdentityNameRect = shopIdentityName?.getBoundingClientRect();
    const shopConnectButton = document.querySelector(
      '[data-public-shop-photo-hero="true"] button[data-debug-id="shop-gallery.connect.toggle"]'
    );
    const shopConnectButtonRect = shopConnectButton?.getBoundingClientRect();
    const shopCategoryText = document.querySelector(
      '[data-public-shop-category-text="true"]'
    );
    const shopLoopCover = document.querySelector(
      '[data-gsn-shop-loop-cover="true"]'
    );
    const openShopPanel = document.querySelector('[data-public-shop-open-panel="true"]');
    const openShopPanelRect = openShopPanel?.getBoundingClientRect();
    const openShopAction = document.querySelector('a[data-cta-id="shop-gallery.open-shop"]');

    const productUpdateTicker = document.querySelector(
      '[data-public-shop-product-update-ticker="true"]'
    );
    const productUpdateTickerRect = productUpdateTicker?.getBoundingClientRect();
    const productUpdateTrack = productUpdateTicker?.querySelector(
      ".public-shop-product-update-track"
    );
    const returnMarketplaceAction = document.querySelector(
      'a[data-cta-id="shop-gallery.return-marketplace"]'
    );
    const returnMarketplaceRect = returnMarketplaceAction?.getBoundingClientRect();
    const inlineWelcomeVoice = document.querySelector(
      '[data-gsn-shop-voice-inline="true"]'
    );
    const inlineWelcomeVoiceAction = inlineWelcomeVoice?.querySelector(
      'button[data-cta-id="shop-gallery.welcome-voice.listen"]'
    );
    const inlineWelcomeVoiceRect = inlineWelcomeVoice?.getBoundingClientRect();
    const inlineWelcomeVoiceActionRect = inlineWelcomeVoiceAction?.getBoundingClientRect();
    const ownerShopUpdateShortcut = document.querySelector(
      'a[data-existing-workflow-plus="shop-diary"]'
    );
    const ownerShopUpdateShortcutRect = ownerShopUpdateShortcut?.getBoundingClientRect();
    const ownerShopUpdateShortcutVisual = ownerShopUpdateShortcut?.querySelector(
      'span[aria-hidden="true"]'
    );
    const ownerShopUpdateShortcutVisualRect = ownerShopUpdateShortcutVisual?.getBoundingClientRect();
    const productUpdateLabel = productUpdateTicker?.querySelector(
      ".public-shop-product-update-label"
    );
    const productUpdateLabelRect = productUpdateLabel?.getBoundingClientRect();
    return {
      href: window.location.href,
      body: (document.body.textContent || "").replace(/\s+/g, " ").slice(0, 5000),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      diaryTop: diaryRect ? Math.round(diaryRect.top) : null,
      productTop: productRect ? Math.round(productRect.top) : null,
      frameWidth: frameRect ? Math.round(frameRect.width) : null,
      frameHeight: frameRect ? Math.round(frameRect.height) : null,
      sectionHeight: sectionRect ? Math.round(sectionRect.height) : null,
      hasVideo: Boolean(document.querySelector(".public-shop-diary-featured video")),
      hasImage: Boolean(document.querySelector(".public-shop-diary-featured img")),
      diaryDisplay: diary ? getComputedStyle(diary).display : null,
      lowerDiaryBlockPresent: Boolean(section),
      neonEnvironmentPresent: Boolean(neonEnvironment),
      neonShellBackground: neonEnvironment
        ? getComputedStyle(neonEnvironment).backgroundImage
        : null,
      neonInnerBackground: neonInner
        ? getComputedStyle(neonInner).backgroundImage
        : null,
      neonInnerBackgroundColor: neonInner
        ? getComputedStyle(neonInner).backgroundColor
        : null,
      neonProductOutline: productSurface
        ? getComputedStyle(productSurface).outlineColor
        : null,
      moreTop: moreRect ? Math.round(moreRect.top) : null,
      moreOpen: more instanceof HTMLDetailsElement ? more.open : null,
      optionsTop: optionsRect ? Math.round(optionsRect.top) : null,
      optionsOpen: options instanceof HTMLDetailsElement ? options.open : null,
      brandDisplay,
      hasPublicShopInstallPrompt: Boolean(installPrompt),
      publicShopInstallPromptText: (installPrompt?.textContent || "").replace(/\s+/g, " ").trim(),
      secondaryFeaturesDisplay: secondaryFeatures ? getComputedStyle(secondaryFeatures).display : null,
      productToggleSymbol: productToggle?.getAttribute('data-product-card-toggle-symbol') || null,
      productToggleText: (productToggle?.textContent || '').trim() || null,
      productToggleTop: productToggleRect ? Math.round(productToggleRect.top) : null,
      productToggleBottom: productToggleRect ? Math.round(productToggleRect.bottom) : null,
      productCardBottom: productCardRect ? Math.round(productCardRect.bottom) : null,
      visibleProductCards,
      productAudioWidth: productAudioRect ? Math.round(productAudioRect.width) : null,
      productAudioHeight: productAudioRect ? Math.round(productAudioRect.height) : null,
      productAudioBackground: productAudioStyle?.backgroundColor || null,
      actionTops: [shareActionRect?.top, verifyActionRect?.top, whatsappActionRect?.top]
        .map((value) => typeof value === "number" ? Math.round(value) : null),
      actionHeights: [shareActionRect?.height, verifyActionRect?.height, whatsappActionRect?.height]
        .map((value) => typeof value === "number" ? Math.round(value) : null),
      liveSpotlight: more?.getAttribute("data-public-shop-live-spotlight") || null,
      spotlightDisplay: spotlight ? getComputedStyle(spotlight).display : null,
      spotlightHeight: spotlightRect ? Math.round(spotlightRect.height) : null,
      spotlightLayout: spotlight?.getAttribute("data-spotlight-layout") || null,
      spotlightInformationPanelPresent: Boolean(
        spotlight?.querySelector('[data-spotlight-information-panel="true"]')
      ),
      spotlightLowerOverlayPresent: Boolean(spotlightLowerOverlay),
      spotlightScreenTop: spotlightScreenRect ? Math.round(spotlightScreenRect.top) : null,
      spotlightScreenBottom: spotlightScreenRect ? Math.round(spotlightScreenRect.bottom) : null,
      spotlightScreenHeight: spotlightScreenRect ? Math.round(spotlightScreenRect.height) : null,
      spotlightActionRowTop: spotlightActionRowRect ? Math.round(spotlightActionRowRect.top) : null,
      spotlightActionRowBottom: spotlightActionRowRect ? Math.round(spotlightActionRowRect.bottom) : null,
      spotlightActionCount: spotlightActionRects.length,
      spotlightActionWidths: spotlightActionRects.map((rect) => Math.round(rect.width)),
      spotlightProductRailLeft: spotlightProductRailRect
        ? Math.round(spotlightProductRailRect.left)
        : null,
      revealActionTops: [productRevealActionRect?.top, spotlightRevealActionRect?.top]
        .map((value) => typeof value === "number" ? Math.round(value) : null),
      revealActionHeights: [productRevealActionRect?.height, spotlightRevealActionRect?.height]
        .map((value) => typeof value === "number" ? Math.round(value) : null),
      revealActionWidths: [productRevealActionRect?.width, spotlightRevealActionRect?.width]
        .map((value) => typeof value === "number" ? Math.round(value) : null),
      productUpdateTickerPresent: Boolean(productUpdateTicker),
      productUpdateTrackPresent: Boolean(productUpdateTrack),
      productUpdateTickerTop: productUpdateTickerRect
        ? Math.round(productUpdateTickerRect.top)
        : null,
      productUpdateTickerBottom: productUpdateTickerRect
        ? Math.round(productUpdateTickerRect.bottom)
        : null,
      productUpdateTickerHeight: productUpdateTickerRect
        ? Math.round(productUpdateTickerRect.height)
        : null,
      productUpdateTickerLabel:
        productUpdateTicker?.querySelector(".public-shop-product-update-label")
          ?.textContent?.replace(/\s+/g, " ")
          .trim() || null,
      productUpdateTickerAriaLabel: productUpdateTicker?.getAttribute("aria-label") || null,
      productUpdateTickerAnimationName: productUpdateTrack
        ? getComputedStyle(productUpdateTrack).animationName
        : null,
      spotlightScreenContainsTicker: Boolean(
        spotlightScreen &&
        productUpdateTicker &&
        spotlightScreen.contains(productUpdateTicker)
      ),
      returnMarketplacePresent: Boolean(returnMarketplaceAction),
      returnMarketplaceHeight: returnMarketplaceRect
        ? Math.round(returnMarketplaceRect.height)
        : null,
      returnMarketplaceHref:
        returnMarketplaceAction instanceof HTMLAnchorElement
          ? returnMarketplaceAction.getAttribute("href")
          : null,
      inlineWelcomeVoicePresent: Boolean(inlineWelcomeVoice),
      inlineWelcomeVoiceLabel:
        inlineWelcomeVoiceAction?.getAttribute("aria-label") || null,
      inlineWelcomeVoiceWavePresent: Boolean(
        inlineWelcomeVoiceAction?.querySelector('[data-gsn-audio-wave-bars="true"]')
      ),
      inlineWelcomeVoiceVisibleText: (inlineWelcomeVoiceAction?.textContent || "")
        .replace(/\s+/g, " ")
        .trim(),
      inlineWelcomeVoiceWidth: inlineWelcomeVoiceRect
        ? Math.round(inlineWelcomeVoiceRect.width)
        : null,
      inlineWelcomeVoiceActionHeight: inlineWelcomeVoiceActionRect
        ? Math.round(inlineWelcomeVoiceActionRect.height)
        : null,
      ownerShopUpdateShortcutPresent: Boolean(ownerShopUpdateShortcut),
      ownerShopUpdateShortcutWidth: ownerShopUpdateShortcutRect
        ? Math.round(ownerShopUpdateShortcutRect.width)
        : null,
      ownerShopUpdateShortcutVisualWidth: ownerShopUpdateShortcutVisualRect
        ? Math.round(ownerShopUpdateShortcutVisualRect.width)
        : null,
      ownerEnvironmentLabels: Array.from(
        document.querySelectorAll('[data-shop-diary-environment-nav="true"] [role="tab"]')
      ).map((node) => (node.textContent || "").replace(/\s+/g, " ").trim()),
      productUpdateLabelWidth: productUpdateLabelRect
        ? Math.round(productUpdateLabelRect.width)
        : null,
      shopEntranceVideoPresent: shopEntranceVideo instanceof HTMLVideoElement,
      shopEntranceWidth: shopEntranceRect ? Math.round(shopEntranceRect.width) : null,
      shopEntranceHeight: shopEntranceRect ? Math.round(shopEntranceRect.height) : null,
      shopEntranceReadyState:
        shopEntranceVideo instanceof HTMLVideoElement ? shopEntranceVideo.readyState : null,
      shopEntranceMuted:
        shopEntranceVideo instanceof HTMLVideoElement ? shopEntranceVideo.muted : null,
      shopEntranceLoop:
        shopEntranceVideo instanceof HTMLVideoElement ? shopEntranceVideo.loop : null,
      shopEntranceControls:
        shopEntranceVideo instanceof HTMLVideoElement ? shopEntranceVideo.controls : null,
      shopEntranceInline:
        shopEntranceVideo instanceof HTMLVideoElement ? shopEntranceVideo.playsInline : null,
      shopEntranceBottom: shopEntranceRect ? Math.round(shopEntranceRect.bottom) : null,
      shopEntranceObjectFit: shopEntranceStyle?.objectFit || null,
      brightShopfrontNamePresent: Boolean(brightShopfrontName),
      brightShopfrontNameText: (brightShopfrontName?.textContent || "").trim(),
      brightShopfrontNameWhiteSpace: brightShopfrontNameStyle?.whiteSpace || null,
      brightShopfrontNameOverflowWrap: brightShopfrontNameStyle?.overflowWrap || null,
      shopSignboardPadding: shopSignboardStyle?.padding || null,
      shopSignboardBorderWidth: shopSignboardStyle?.borderTopWidth || null,
      shopSignboardOutlineWidth: shopSignboardStyle?.outlineWidth || null,
      shopSignboardBackgroundImage: shopSignboardStyle?.backgroundImage || null,
      universalShopSignboardPresent: Boolean(universalShopSignboard),
      universalShopSignboardContext:
        universalShopSignboard?.getAttribute("data-shop-signboard-context") || null,
      universalShopSignboardArtwork:
        universalShopSignboard?.getAttribute("data-shop-signboard-artwork") || null,
      universalShopSignboardName:
        universalShopSignboard?.querySelector('[data-shop-signboard-name="true"]')
          ?.textContent?.trim() || null,
      shopHeroBoundary: shopHero?.getAttribute("data-shop-hero-boundary") || null,
      shopHeroWidth: shopHeroRect ? Math.round(shopHeroRect.width) : null,
      shopHeroHeight: shopHeroRect ? Math.round(shopHeroRect.height) : null,
      shopHeroSource,
      shopHeroTop: shopHeroRect ? Math.round(shopHeroRect.top) : null,
      shopHeroBorderLeftWidth: shopHeroStyle?.borderLeftWidth || null,
      shopHeroBorderRightWidth: shopHeroStyle?.borderRightWidth || null,
      shopHeroBorderTopWidth: shopHeroStyle?.borderTopWidth || null,
      shopHeroBorderBottomWidth: shopHeroStyle?.borderBottomWidth || null,
      shopIdentityOverlayHeight: shopIdentityOverlayRect
        ? Math.round(shopIdentityOverlayRect.height)
        : null,
      shopIdentityOverlayBackground: shopIdentityOverlayStyle?.backgroundImage || null,
      shopIdentityActionHeight: shopIdentityActionRect
        ? Math.round(shopIdentityActionRect.height)
        : null,
      shopIdentityActionTop: shopIdentityActionRect
        ? Math.round(shopIdentityActionRect.top)
        : null,
      shopIdentityActionTops,
      shopIdentityActionCenters,
      shopIdentityNameBottom: shopIdentityNameRect
        ? Math.round(shopIdentityNameRect.bottom)
        : null,
      shopConnectButtonTop: shopConnectButtonRect
        ? Math.round(shopConnectButtonRect.top)
        : null,
      shopConnectButtonBottom: shopConnectButtonRect
        ? Math.round(shopConnectButtonRect.bottom)
        : null,
      shopHeroBottom: shopHeroRect ? Math.round(shopHeroRect.bottom) : null,
      shopCategoryClientWidth:
        shopCategoryText instanceof HTMLElement ? shopCategoryText.clientWidth : null,
      shopCategoryScrollWidth:
        shopCategoryText instanceof HTMLElement ? shopCategoryText.scrollWidth : null,
      shopLoopCoverPresent: shopLoopCover instanceof HTMLImageElement,
      openShopPanelTop: openShopPanelRect ? Math.round(openShopPanelRect.top) : null,
      openShopPanelText: (openShopPanel?.textContent || "").replace(/\s+/g, " ").trim(),
      openShopNamePresent: Boolean(document.querySelector('[data-public-shop-open-panel-name="true"]')),
      openShopHref: openShopAction instanceof HTMLAnchorElement ? openShopAction.getAttribute("href") : null,
    };
  });
}

async function run() {
  mkdirSync(screenshotDir, { recursive: true });
  let server;
  let browser;
  const manifest = [];
  try {
    server = await serveDist();
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    browser = await chromium.launch({ headless: true });

    const cases = [
      { name: "01-shop-control-no-diary-360", scenario: "none", route: "/app/shop-control#shop-assets-diary", width: 360, expect: "No shop updates yet" },
      { name: "02-shop-control-image-diary-390", scenario: "image", route: "/app/shop-control#shop-assets-diary", width: 390, expect: "Delivered a weekend food tray" },
      { name: "03-public-shop-image-diary-360", scenario: "image", route: "/shop/GMFN-U-DIARY#shop-diaries", width: 360, expect: "P&S Update", authenticated: false },
      { name: "04-public-shop-video-diary-390", scenario: "video", route: "/shop/GMFN-U-DIARY#shop-diaries", width: 390, expect: "Shared a short video update", authenticated: false },
      { name: "05-public-shop-normal-visitor-430", scenario: "image", route: "/shop/GMFN-U-DIARY", width: 430, expect: "Products & Services", authenticated: false },
      { name: "06-public-shop-focused-product-390", scenario: "image", route: "/shop/GMFN-U-DIARY?product_id=2#product-2", width: 390, expect: "Shared item." },
      { name: "07-shop-control-video-diary-430", scenario: "video", route: "/app/shop-control#shop-assets-diary", width: 430, expect: "Shared a short video update" },
      { name: "08-shop-control-no-confirmed-evidence-360", scenario: "none", route: "/app/shop-control#shop-assets-diary", width: 360, expect: "No confirmed Trade Evidence is linked to this shop yet" },
      { name: "09-shop-control-promote-action-390", scenario: "image", route: "/app/shop-control#shop-assets-diary", width: 390, expect: "Promote this update" },
      { name: "10-public-shop-text-only-diary-360", scenario: "text", route: "/shop/GMFN-U-DIARY#shop-diaries", width: 360, expect: "without adding media", authenticated: false },
      { name: "11-public-shop-multiple-chronology-390", scenario: "text", route: "/shop/GMFN-U-DIARY#shop-diaries", width: 390, expect: "Opened bookings", authenticated: false },
      { name: "12-public-shop-confirmed-activity-430", scenario: "confirmed", route: "/shop/GMFN-U-DIARY#shop-diaries", width: 430, expect: "Completed a prepaid catering order", authenticated: false },
      { name: "13-public-shop-weak-data-diary-360", scenario: "weak", route: "/shop/GMFN-U-DIARY#shop-diaries", width: 360, expect: "weak supporting media", authenticated: false },
      { name: "14-public-shop-logged-out-open-product-390", scenario: "image", route: "/shop/GMFN-U-DIARY?product_id=2#product-2", width: 390, expect: "Diary Kitchen. Ask about stock.", authenticated: false },
      { name: "15-shop-control-share-update-390", scenario: "text", route: "/app/shop-control#shop-assets-diary", width: 390, expect: "My GSN Shop", openShare: true },
      { name: "16-public-shop-exact-update-390", scenario: "text", route: "/shop/GMFN-U-DIARY?diary_entry_id=704#shop-diaries", width: 390, expect: "Opened bookings" },
      { name: "17-public-shop-live-spotlight-360", scenario: "image", route: "/shop/GMFN-U-DIARY", width: 360, height: 780, expect: "Baby skin care set.", spotlight: true },
      { name: "17-public-shop-live-spotlight-390", scenario: "image", route: "/shop/GMFN-U-DIARY", width: 390, height: 844, expect: "Baby skin care set.", spotlight: true, viewerGmfnId: "GMFN-U-BUYER" },
      { name: "17-public-shop-live-spotlight-430", scenario: "image", route: "/shop/GMFN-U-DIARY", width: 430, height: 932, expect: "Baby skin care set.", spotlight: true },
      { name: "24-public-shop-long-owner-390", scenario: "image", route: "/shop/GMFN-U-DIARY", width: 390, expect: "Ardent Ebony Uplift LTD", shopName: "Ardent Ebony Uplift LTD" },
      { name: "25-public-shop-long-owner-430", scenario: "image", route: "/shop/GMFN-U-DIARY", width: 430, expect: "Ardent Ebony Uplift LTD", shopName: "Ardent Ebony Uplift LTD" },
      { name: "18-shop-picture-entrance-390", scenario: "image", route: "/app/shop-control#shop-assets-picture", width: 390, expect: "Every public shop uses the approved My GSN Shop entrance." },
      { name: "19-public-shop-alternate-owner-360", scenario: "image", route: "/shop/GMFN-U-DIARY", width: 360, expect: "Ardent Ebony Uplift LTD", shopName: "Ardent Ebony Uplift LTD" },
      { name: "20-public-shop-desktop-1024", scenario: "image", route: "/shop/GMFN-U-DIARY#shop-diaries", width: 1024, height: 900, expect: "P&S Update", authenticated: false },
      { name: "21-public-shop-verify-compact-390", scenario: "image", route: "/shop/GMFN-U-DIARY", width: 390, expect: "Products & Services", authenticated: false, openVerify: true },
      { name: "22-public-shop-signed-in-visitor-return-390", scenario: "image", route: "/shop/GMFN-U-DIARY?clan_id=44#shop-diaries", width: 390, expect: "Back to Marketplace", viewerGmfnId: "GMFN-U-VISITOR" },
      { name: "23-public-shop-horizontal-environments-390", scenario: "image", route: "/shop/GMFN-U-DIARY#public-shop-spotlight", width: 390, expect: "Spotlight", authenticated: false, environmentNavigation: true },
      { name: "26-public-shop-empty-generic-description-360", scenario: "none", route: "/shop/GMFN-U-DIARY", width: 360, expect: "P&S Update", shopDescription: "Public GSN shop face for visible product records.", shopVoiceAttachmentId: null, authenticated: false },
      { name: "27-public-shop-permanent-welcome-360", scenario: "none", route: "/shop/GMFN-U-DIARY", width: 360, expect: "Welcome to Diary Kitchen", shopDescription: "Welcome to Diary Kitchen. New community food orders are now open.", authenticated: false },
      { name: "28-public-shop-expired-update-360", scenario: "expired", route: "/shop/GMFN-U-DIARY", width: 360, expect: "P&S Update", shopDescription: "Public GSN shop face for visible product records.", shopVoiceAttachmentId: null, authenticated: false },
      { name: "29-public-shop-voice-only-390", scenario: "voice-only", route: "/shop/GMFN-U-DIARY", width: 390, expect: "Recorded message", shopDescription: "", shopVoiceAttachmentId: null, authenticated: false },
      { name: "30-public-shop-arinze-no-image-390", scenario: "none", route: "/shop/GMFN-U-DIARY", width: 390, expect: "Arinze's Shop", shopName: "Arinze's Shop", shopDescription: "Arinze's shop welcome", shopVoiceAttachmentId: null, shopImageUrl: null, authenticated: false },
      { name: "31-public-shop-same-name-broken-image-390", scenario: "none", route: "/shop/GMFN-U-DIARY", width: 390, expect: "Blessed Satch family Marketplace", shopName: "Blessed Satch family Marketplace", shopDescription: "Same display name, different verified shop", shopVoiceAttachmentId: null, shopImageUrl: "/broken-shop-image.jpg", authenticated: false },
      { name: "32-public-shop-cbuk-owner-390", scenario: "none", route: "/shop/GMFN-U-250E5C03", width: 390, expect: "CBUK Green Energy", shopGmfnId: "GMFN-U-250E5C03", shopName: "CBUK Green Energy", shopDescription: "CBUK Green Energy welcome", shopVoiceAttachmentId: null, shopImageUrl: null, viewerGmfnId: "GMFN-U-250E5C03" },
      { name: "33-public-shop-cbuk-visitor-390", scenario: "none", route: "/shop/GMFN-U-250E5C03", width: 390, expect: "CBUK Green Energy", shopGmfnId: "GMFN-U-250E5C03", shopName: "CBUK Green Energy", shopDescription: "CBUK Green Energy welcome", shopVoiceAttachmentId: null, shopImageUrl: null, authenticated: false },
      { name: "34-public-shop-diary-action-four-points-390", scenario: "none", route: "/shop/GMFN-U-DIARY", width: 390, expect: "Diary Kitchen", shopName: "Diary Kitchen", shopImageUrl: null },
      { name: "35-public-shop-aeu-owner-390", scenario: "none", route: "/shop/GMFN-U-AEU", width: 390, expect: "AEU LTD", shopGmfnId: "GMFN-U-AEU", shopName: "AEU LTD", shopDescription: "AEU LTD welcome", shopVoiceAttachmentId: null, shopImageUrl: null, viewerGmfnId: "GMFN-U-AEU" },
    ];
    const requestedCases = String(process.env.GSN_SHOP_VISUAL_CASES || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const casesToRun = requestedCases.length
      ? cases.filter((item) => requestedCases.includes(item.name))
      : cases;

    for (const item of casesToRun) {
      if (process.env.GSN_SHOP_VISUAL_LIKE_PROOF === "true") mockedLikedProductIds.clear();
      activeScenario = item.scenario;
      activeSpotlight = Boolean(item.spotlight);
      activeShopName = item.shopName || shop.name;
      activeShopDescription = Object.prototype.hasOwnProperty.call(item, "shopDescription")
        ? item.shopDescription
        : shop.description;
      activeShopVoiceAttachmentId = Object.prototype.hasOwnProperty.call(item, "shopVoiceAttachmentId")
        ? item.shopVoiceAttachmentId
        : shop.voice_attachment_id;
      activeShopImageUrl = Object.prototype.hasOwnProperty.call(item, "shopImageUrl")
        ? item.shopImageUrl
        : shop.image_url;
      activeShopGmfnId = item.shopGmfnId || "GMFN-U-DIARY";
      const page = await preparePage(
        browser,
        item.width,
        item.height || 844,
        item.authenticated !== false,
        item.viewerGmfnId || "GMFN-U-DIARY"
      );
      await page.goto(`${baseUrl}${item.route}`, { waitUntil: "networkidle", timeout: 60000 });
      await page.waitForTimeout(900);
      if (item.route.startsWith("/app/shop-control")) {
        await page.getByText("Latest activity").first().scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => undefined);
        await page.waitForTimeout(300);
      }
      if (item.openShare) {
        const recentUpdates = page.getByText(/Recent updates \(/).first();
        await recentUpdates.click();
        const shareUpdate = page.getByRole("button", { name: "Share update" }).first();
        await shareUpdate.scrollIntoViewIfNeeded();
        await shareUpdate.click();
        await page.getByRole("dialog", { name: "Choose share channel" }).waitFor();
        for (const channel of ["X", "LinkedIn", "Facebook", "Copy message"]) {
          if (!(await page.getByRole("button", { name: channel, exact: true }).isVisible())) {
            throw new Error(`${item.name} did not expose ${channel} in the one-touch share chooser.`);
          }
        }
        const whatsAppAction = page.getByRole("button", { name: /^WhatsApp(?: link)?$/ }).first();
        if (!(await whatsAppAction.isVisible()) || (await whatsAppAction.getAttribute("data-cta-id")) !== "social-tag-share.whatsapp") {
          throw new Error(`${item.name} did not expose the safeguarded WhatsApp share action.`);
        }
      }
      if (item.openVerify) {
        const optionsPanel = page.locator('[data-public-shop-options="secondary"]');
        const verifyToggle = page.locator('button[data-cta-id="shop-gallery.verify-shop.toggle"]');
        if ((await optionsPanel.isVisible()) || (await verifyToggle.isVisible())) {
          throw new Error("The retired compact Shop Options and Verify panel became visible again.");
        }
      }
      if (item.name === "34-public-shop-diary-action-four-points-390") {
        const demandEntry = page.locator('button[data-public-shop-demand-entry="true"]');
        await demandEntry.waitFor({ state: "visible", timeout: 20_000 });
        const demandBox = await demandEntry.boundingBox();
        if (!demandBox || demandBox.width < 200 || demandBox.height < 40) {
          throw new Error(`${item.name} did not expose a usable full-card demand action.`);
        }
        const tapPoints = [
          { label: "headset", x: 22 },
          { label: "wording", x: Math.round(demandBox.width * 0.38) },
          { label: "centre", x: Math.round(demandBox.width * 0.58) },
          { label: "arrow", x: Math.round(demandBox.width - 22) },
        ];
        for (const point of tapPoints) {
          await page.touchscreen.tap(
            Math.round(demandBox.x + point.x),
            Math.round(demandBox.y + demandBox.height / 2)
          );
          await page.waitForTimeout(120);
          const destination = new URL(page.url());
          if (
            destination.pathname !== "/app/chat" ||
            destination.searchParams.get("member_gmfn_id") !== "GMFN-U-DIARY" ||
            destination.searchParams.get("clan_id") !== "12"
          ) {
            throw new Error(
              `${item.name} ${point.label} tap did not open the same General Chat action: ${destination.pathname}${destination.search}`
            );
          }
          await page.goto(`${baseUrl}${item.route}`, { waitUntil: "networkidle", timeout: 60_000 });
          await page.waitForTimeout(400);
          await demandEntry.waitFor({ state: "visible", timeout: 20_000 });
          const refreshedBox = await demandEntry.boundingBox();
          if (!refreshedBox) {
            throw new Error(`${item.name} did not restore the demand action after the ${point.label} tap.`);
          }
          demandBox.x = refreshedBox.x;
          demandBox.y = refreshedBox.y;
          demandBox.width = refreshedBox.width;
          demandBox.height = refreshedBox.height;
        }
      }
      let focusedMetrics = null;
      if (item.name === "06-public-shop-focused-product-390") {
        const focusedPhoto = page.locator('[data-product-focused-view="true"] img').first();
        const focusedPhotoSwipeSurface = page.locator('[data-product-media-swipe="true"]').first();
        const focusedPhotoSwipeBox = await focusedPhotoSwipeSurface.boundingBox();
        if (!focusedPhotoSwipeBox) {
          throw new Error(`${item.name} did not expose a measurable focused product media surface.`);
        }
        const touchSession = await page.context().newCDPSession(page);
        await touchSession.send("Emulation.setTouchEmulationEnabled", {
          enabled: true,
          configuration: "mobile",
        });
        const touchSwipe = async (startX, startY, endX, endY) => {
          const steps = 8;
          await touchSession.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [{ x: startX, y: startY, id: 1 }],
          });
          for (let step = 1; step <= steps; step += 1) {
            const progress = step / steps;
            await touchSession.send("Input.dispatchTouchEvent", {
              type: "touchMove",
              touchPoints: [{
                x: Math.round(startX + (endX - startX) * progress),
                y: Math.round(startY + (endY - startY) * progress),
                id: 1,
              }],
            });
          }
          await touchSession.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
        };
        const swipeX = Math.round(focusedPhotoSwipeBox.x + focusedPhotoSwipeBox.width / 2);
        const swipeY = Math.round(focusedPhotoSwipeBox.y + focusedPhotoSwipeBox.height / 2);
        const photoBeforeSwipe = await focusedPhoto.getAttribute("src");
        await touchSwipe(swipeX + 90, swipeY, swipeX - 90, swipeY);
        await page.waitForTimeout(100);
        const photoAfterLeftSwipe = await focusedPhoto.getAttribute("src");
        if (!photoBeforeSwipe || !photoAfterLeftSwipe || photoBeforeSwipe === photoAfterLeftSwipe) {
          throw new Error(
            `${item.name} did not advance the focused product photograph on a leftward emulated touch swipe: ` +
              JSON.stringify({ photoBeforeSwipe, photoAfterLeftSwipe })
          );
        }
        await touchSwipe(swipeX - 90, swipeY, swipeX + 90, swipeY);
        await page.waitForTimeout(100);
        const photoAfterRightSwipe = await focusedPhoto.getAttribute("src");
        const focusedProductCard = page.locator('article[data-product-open="true"]').first();
        const main = page.locator('main[data-shop-diary-environment]');
        if (
          photoAfterRightSwipe !== photoBeforeSwipe ||
          (await focusedProductCard.getAttribute("data-product-media-attention-id")) !== "2" ||
          !page.url().includes("/shop/GMFN-U-DIARY") ||
          (await main.getAttribute("data-shop-diary-environment")) !== "0"
        ) {
          throw new Error(
            `${item.name} did not return to the original photograph without leaving the same product or Shop page: ` +
              JSON.stringify({
                photoBeforeSwipe,
                photoAfterLeftSwipe,
                photoAfterRightSwipe,
                productId: await focusedProductCard.getAttribute("data-product-media-attention-id"),
                url: page.url(),
                environment: await main.getAttribute("data-shop-diary-environment"),
              })
          );
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        const scrollBefore = await page.evaluate(() => window.scrollY);
        await touchSwipe(swipeX, swipeY + 80, swipeX, swipeY - 180);
        await page.waitForTimeout(100);
        const scrollAfter = await page.evaluate(() => window.scrollY);
        if (
          scrollAfter <= scrollBefore ||
          (await focusedPhoto.getAttribute("src")) !== photoBeforeSwipe ||
          (await main.getAttribute("data-shop-diary-environment")) !== "0"
        ) {
          throw new Error(
            `${item.name} did not preserve vertical scrolling without changing focused media or Diary environment: ` +
              JSON.stringify({
                scrollBefore,
                scrollAfter,
                photo: await focusedPhoto.getAttribute("src"),
                environment: await main.getAttribute("data-shop-diary-environment"),
              })
          );
        }
        const playVideo = page.getByRole("button", { name: /Play video for/i }).first();
        await playVideo.waitFor({ state: "visible", timeout: 20_000 });
        await playVideo.click();
        await page.waitForTimeout(250);
        focusedMetrics = await collectMetrics(page);
        await capture(page, "06-public-shop-focused-product-390-cdp-touch");
        await page.getByRole("button", { name: /Close Event catering/i }).click();
        await page.waitForTimeout(100);
        const outerSwipePoint = await page.evaluate(() => {
          const root = document.querySelector('main[data-shop-diary-environment]');
          if (!root) return null;
          const rect = root.getBoundingClientRect();
          const candidates = [
            [rect.left + rect.width / 2, 120],
            [rect.left + rect.width / 2, Math.min(window.innerHeight - 24, 700)],
            [rect.left + rect.width / 2, Math.round(window.innerHeight / 2)],
          ];
          for (const [x, y] of candidates) {
            const startX = Math.min(window.innerWidth - 8, x + 40);
            const endX = Math.max(8, x - 40);
            const startTarget = document.elementFromPoint(startX, y);
            const endTarget = document.elementFromPoint(endX, y);
            if (
              startTarget &&
              endTarget &&
              startTarget.closest('main[data-shop-diary-environment]') === root &&
              endTarget.closest('main[data-shop-diary-environment]') === root &&
              !startTarget.closest("button, a, input, textarea, select, summary, video, [data-shop-diary-environment-nav]") &&
              !endTarget.closest("button, a, input, textarea, select, summary, video, [data-shop-diary-environment-nav]")
            ) {
              return { startX: Math.round(startX), endX: Math.round(endX), y: Math.round(y) };
            }
          }
          return null;
        });
        if (!outerSwipePoint) {
          throw new Error(`${item.name} did not expose a safe non-control surface for the outer Diary swipe.`);
        }
        await page.evaluate(() => {
          const root = document.querySelector('main[data-shop-diary-environment]');
          window.__gsnOuterPointerEvents = [];
          root?.addEventListener("pointerdown", (event) => {
            window.__gsnOuterPointerEvents.push({
              type: event.type,
              pointerType: event.pointerType,
              x: event.clientX,
              y: event.clientY,
              target: event.target instanceof Element ? event.target.tagName : "unknown",
              interactive: event.target instanceof Element && Boolean(event.target.closest("button, a, input, textarea, select, summary, video, [data-shop-diary-environment-nav], [data-product-media-swipe='true']")),
            });
          }, true);
          root?.addEventListener("pointerup", (event) => {
            window.__gsnOuterPointerEvents.push({
              type: event.type,
              pointerType: event.pointerType,
              x: event.clientX,
              y: event.clientY,
              target: event.target instanceof Element ? event.target.tagName : "unknown",
            });
          }, true);
          root?.addEventListener("pointercancel", (event) => {
            window.__gsnOuterPointerEvents.push({
              type: event.type,
              pointerType: event.pointerType,
              x: event.clientX,
              y: event.clientY,
              target: event.target instanceof Element ? event.target.tagName : "unknown",
            });
          }, true);
        });
        await touchSwipe(outerSwipePoint.startX, outerSwipePoint.y, outerSwipePoint.endX, outerSwipePoint.y);
        await page.waitForTimeout(100);
        if ((await main.getAttribute("data-shop-diary-environment")) !== "1") {
          throw new Error(
            `${item.name} did not preserve the outer Shop-to-Spotlight Diary swipe: ` +
              JSON.stringify({
                point: outerSwipePoint,
                environment: await main.getAttribute("data-shop-diary-environment"),
                events: await page.evaluate(() => window.__gsnOuterPointerEvents),
                diagnostics: await page.evaluate(() => {
                  const root = document.querySelector('main[data-shop-diary-environment]');
                  const point = { x: 235, y: 120 };
                  const target = document.elementFromPoint(point.x, point.y);
                  return {
                    rootTouchAction: root ? getComputedStyle(root).touchAction : null,
                    target: target instanceof Element ? `${target.tagName}.${target.className}` : null,
                    targetTouchAction: target instanceof Element ? getComputedStyle(target).touchAction : null,
                    bodyTouchAction: getComputedStyle(document.body).touchAction,
                    scrollY: window.scrollY,
                  };
                }),
            })
          );
        }
      }
      if (item.environmentNavigation) {
        const environmentNav = page.locator('[data-shop-diary-environment-nav="true"]');
        const environmentTabs = environmentNav.locator('[role="tab"]');
        if (await environmentTabs.count() !== 3) {
          throw new Error(`${item.name} did not expose exactly three Shop Diary environment selectors.`);
        }
        const main = page.locator('main[data-shop-diary-environment]');
        if (await main.getAttribute("data-shop-diary-environment") !== "1") {
          throw new Error(`${item.name} did not honour the Spotlight deep link.`);
        }
        await environmentTabs.nth(0).click();
        if (await main.getAttribute("data-shop-diary-environment") !== "0") {
          throw new Error(`${item.name} did not select Shop.`);
        }
        if (!(await page.locator("#products-services").isVisible())) {
          throw new Error(`${item.name} did not show Products & Services in Shop.`);
        }
        await main.dispatchEvent("pointerdown", { pointerType: "touch", clientX: 220, clientY: 420 });
        await main.dispatchEvent("pointerup", { pointerType: "touch", clientX: 80, clientY: 420 });
        await page.waitForTimeout(150);
        if (await main.getAttribute("data-shop-diary-environment") !== "1") {
          throw new Error(`${item.name} did not move from Shop to Spotlight on a horizontal swipe.`);
        }
        await environmentTabs.nth(2).click();
        if (await main.getAttribute("data-shop-diary-environment") !== "2") {
          throw new Error(`${item.name} did not select Vault.`);
        }
        const vaultDisplay = await page.locator("#private-vault").evaluate((node) => getComputedStyle(node).display);
        const spotlightDisplay = await page.locator("#public-shop-spotlight").evaluate((node) => getComputedStyle(node).display);
        const productsDisplay = await page.locator("#products-services").evaluate((node) => getComputedStyle(node).display);
        if (vaultDisplay !== "grid" || spotlightDisplay !== "none" || productsDisplay !== "none") {
          throw new Error(`${item.name} did not isolate Vault from Shop and Spotlight: ${JSON.stringify({ vaultDisplay, spotlightDisplay, productsDisplay })}`);
        }
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        if (await main.getAttribute("data-shop-diary-environment") !== "2") {
          throw new Error(`${item.name} changed environment during vertical scrolling.`);
        }
        await environmentTabs.nth(1).click();
      }
      if (item.spotlight) {
        const details = page.locator('[data-public-shop-more="secondary"]');
        const productRevealAction = page.locator(
          'button[data-cta-id="shop-gallery.toggle-all-products"]'
        );
        if (!(await details.evaluate((node) => node.open))) {
          throw new Error("The live Spotlight disclosure was not open by default.");
        }
        if (!(await productRevealAction.isVisible())) {
          throw new Error("The compact product reveal control was not visible.");
        }
        const environmentNav = page.locator('[data-shop-diary-environment-nav="true"]');
        const environmentTabs = environmentNav.locator('[role="tab"]');
        const environmentTabLabels = await environmentTabs.allTextContents();
        if (
          (await environmentTabs.count()) !== 3 ||
          !environmentTabLabels[1]?.includes("Spotlight")
        ) {
          throw new Error(
            `The live Spotlight environment navigation was not available: ${JSON.stringify(environmentTabLabels)}`
          );
        }
        await environmentTabs.nth(1).click();
        await page.waitForTimeout(150);
        if (await page.locator('main[data-shop-diary-environment]').getAttribute("data-shop-diary-environment") !== "1") {
          throw new Error("The live Spotlight environment did not become active after selection.");
        }
        const spotlightBox = await page.locator(".public-shop-spotlight").boundingBox();
        if (!spotlightBox || spotlightBox.height < 400) {
          throw new Error("The open-by-default live Spotlight billboard did not render.");
        }
      }
      if (item.name === "34-public-shop-diary-action-four-points-390") {
        if (await page.locator('button[data-cta-id$=".closed-like-overlay"]:visible').count()) {
          throw new Error(`${item.name} exposed a closed-card Like control to the authenticated owner.`);
        }
        await page.locator('[data-public-shop-product-image="true"]:visible').first().dblclick();
        await page.waitForTimeout(250);
        if (await page.locator('article[data-product-open="true"] button[data-cta-id$=".like"]:visible').count()) {
          throw new Error(`${item.name} exposed an opened-card Like control to the authenticated owner.`);
        }
      }
      if (process.env.GSN_SHOP_VISUAL_LIKE_PROOF === "true" && item.name === "17-public-shop-live-spotlight-390") {
        const shopEnvironmentTab = page.locator('[data-shop-diary-environment-nav="true"] [role="tab"]').nth(0);
        await shopEnvironmentTab.click();
        await page.waitForTimeout(150);
        const closedLike = page.locator('button[data-cta-id$=".closed-like-overlay"]:visible').first();
        await closedLike.scrollIntoViewIfNeeded();
        await closedLike.click();
        const closedBlossomStateHandle = await page.waitForFunction(() => {
          const like = Array.from(document.querySelectorAll('button[data-cta-id$=".closed-like-overlay"]'))
            .find((node) => {
              const rect = node.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            });
          const node = like?.closest("article")?.querySelector(".public-shop-like-blossom");
          if (!(node instanceof HTMLElement)) return false;
          const style = getComputedStyle(node);
          const matrix = new DOMMatrixReadOnly(style.transform);
          if (style.opacity === "0" || style.transform === "none") return false;
          return { opacity: style.opacity, transform: style.transform, scale: matrix.a };
        }, undefined, { timeout: 3_000 });
        const closedBlossomState = await closedBlossomStateHandle.jsonValue();
        await capture(page, "17-public-shop-like-closed-active-390");
        if (closedBlossomState.opacity === "0" || closedBlossomState.transform === "none") {
          throw new Error(`Closed product Like blossom was not visibly enlarged: ${JSON.stringify(closedBlossomState)}`);
        }
        await page.waitForTimeout(560);
        const closedBlossomLateState = await page.evaluate(() => {
          const like = Array.from(document.querySelectorAll('button[data-cta-id$=".closed-like-overlay"]'))
            .find((node) => {
              const rect = node.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            });
          const node = like?.closest("article")?.querySelector(".public-shop-like-blossom");
          if (!(node instanceof HTMLElement)) return { opacity: "0", transform: "none", scale: 0 };
          const style = getComputedStyle(node);
          const matrix = new DOMMatrixReadOnly(style.transform);
          return { opacity: style.opacity, transform: style.transform, scale: matrix.a };
        });
        if (!(closedBlossomLateState.scale < closedBlossomState.scale)) {
          throw new Error(`Closed product Like blossom faded without shrinking: ${JSON.stringify({ early: closedBlossomState, late: closedBlossomLateState })}`);
        }
        await page.waitForTimeout(400);
        if (await page.locator('button[data-cta-id$=".closed-like-overlay"]:visible').first().evaluate((node) => Boolean(node.closest("article")?.querySelector(".public-shop-like-blossom")))) {
          throw new Error("Closed product Like blossom did not complete its return animation.");
        }
        await page.reload({ waitUntil: "networkidle", timeout: 60_000 });
        await page.waitForTimeout(500);
        const closedAfterReload = page.locator('button[data-cta-id$=".closed-like-overlay"]').first();
        if (!(await closedAfterReload.getAttribute("aria-label"))?.startsWith("Unlike ")) {
          throw new Error("Closed product Like state did not persist after reload.");
        }
        await page.goto(`${baseUrl}${item.route}`, { waitUntil: "networkidle", timeout: 60_000 });
        await page.waitForTimeout(500);
        const unlikedClosedLike = page.locator('button[data-cta-id$=".closed-like-overlay"][aria-label^="Like "]:visible').first();
        const unlikedCard = unlikedClosedLike.locator("xpath=ancestor::article[1]");
        await unlikedCard.locator('button[data-public-shop-product-image="true"]:visible').dblclick();
        await page.waitForTimeout(250);
        const openLike = page.locator('article[data-product-open="true"] button[data-cta-id$=".like"]').first();
        if ((await openLike.getAttribute("aria-label"))?.startsWith("Unlike ")) {
          await openLike.click();
          await page.waitForFunction(() => {
            const node = document.querySelector('article[data-product-open="true"] button[data-cta-id$=".like"]');
            return node?.getAttribute("aria-label")?.startsWith("Like ") === true;
          }, undefined, { timeout: 5_000 });
        }
        await openLike.click();
        await page.waitForFunction(() => {
          const node = document.querySelector('article[data-product-open="true"] button[data-cta-id$=".like"]');
          return node?.getAttribute("aria-label")?.startsWith("Unlike ") === true;
        }, undefined, { timeout: 5_000 });
        let openBlossomState = null;
        for (let attempt = 0; attempt < 100; attempt += 1) {
          openBlossomState = await page.evaluate(() => {
            const node = Array.from(document.querySelectorAll('.public-shop-like-blossom'))
              .find((candidate) => {
                const rect = candidate.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0;
              });
            if (!(node instanceof HTMLElement)) return null;
            const style = getComputedStyle(node);
            const matrix = new DOMMatrixReadOnly(style.transform);
            return { opacity: style.opacity, transform: style.transform, scale: matrix.a };
          });
          if (openBlossomState && openBlossomState.opacity !== "0" && openBlossomState.transform !== "none") break;
          await page.waitForTimeout(50);
        }
        await capture(page, "17-public-shop-like-open-active-390");
        if (!openBlossomState || openBlossomState.opacity === "0" || openBlossomState.transform === "none") {
          throw new Error(`Opened product Like blossom was not visibly enlarged: ${JSON.stringify(openBlossomState)}`);
        }
        await page.waitForTimeout(560);
        const openBlossomLateState = await page.evaluate(() => {
          const node = Array.from(document.querySelectorAll('.public-shop-like-blossom'))
            .find((candidate) => {
              const rect = candidate.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            });
          if (!(node instanceof HTMLElement)) return { opacity: "0", transform: "none", scale: 0 };
          const style = getComputedStyle(node);
          const matrix = new DOMMatrixReadOnly(style.transform);
          return { opacity: style.opacity, transform: style.transform, scale: matrix.a };
        });
        if (!(openBlossomLateState.scale < openBlossomState.scale)) {
          throw new Error(`Opened product Like blossom faded without shrinking: ${JSON.stringify({ early: openBlossomState, late: openBlossomLateState })}`);
        }
        await page.waitForTimeout(400);
        await page.reload({ waitUntil: "networkidle", timeout: 60_000 });
        await page.waitForTimeout(500);
        const openedAfterReload = page.locator('article[data-product-open="true"] button[data-cta-id$=".like"]:visible').first();
        const closedAfterOpenReload = page.locator('button[data-cta-id$=".closed-like-overlay"]:visible').first();
        const openedLikeAfterReload = (await openedAfterReload.count()) > 0 ? openedAfterReload : closedAfterOpenReload;
        if (!(await openedLikeAfterReload.getAttribute("aria-label"))?.startsWith("Unlike ")) {
          throw new Error("Opened product Like state did not persist after reload.");
        }
      }
      let spotlightPlaybackEvidence = null;
      if (item.spotlight && process.env.GSN_SHOP_VISUAL_SCROLL_SPOTLIGHT === "true") {
        const closeOpenProduct = page.locator('[data-product-media-close-controls="true"] button[title="Close"]:visible').first();
        if (await closeOpenProduct.count()) {
          await closeOpenProduct.click();
          await page.waitForTimeout(200);
        }
        const spotlightEnvironmentTab = page.locator('[data-shop-diary-environment-nav="true"] [role="tab"]').nth(1);
        if (await spotlightEnvironmentTab.count()) {
          await spotlightEnvironmentTab.click();
          await page.waitForTimeout(150);
        }
        await page.locator(".public-shop-spotlight").scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        const spotlightVideo = page.locator('.public-shop-spotlight video').first();
        await spotlightVideo.waitFor({ state: "visible", timeout: 10_000 });
        await spotlightVideo.evaluate((video) => {
          video.muted = true;
          void video.play();
        });
        await page.waitForFunction(() => {
          const video = document.querySelector('.public-shop-spotlight video');
          return video instanceof HTMLVideoElement &&
            video.readyState >= 3 &&
            video.videoWidth === 320 &&
            video.videoHeight === 568 &&
            !video.paused &&
            video.currentTime > 0;
        }, undefined, { timeout: 15_000 });
        const shopNow = page.getByRole("button", { name: "Shop now", exact: true });
        if (await shopNow.count() !== 1 || !(await shopNow.isVisible())) {
          throw new Error(`${item.name} did not show exactly one visible red Shop now action beside the playing portrait video.`);
        }
        spotlightPlaybackEvidence = await page.evaluate(() => {
          const video = document.querySelector('.public-shop-spotlight video');
          const action = document.querySelector('.public-shop-spotlight .spotlight-shop-now-button');
          const videoRect = video?.getBoundingClientRect();
          const actionRect = action?.getBoundingClientRect();
          const actionStyle = action ? getComputedStyle(action) : null;
          return {
            videoWidth: video instanceof HTMLVideoElement ? video.videoWidth : null,
            videoHeight: video instanceof HTMLVideoElement ? video.videoHeight : null,
            currentTime: video instanceof HTMLVideoElement ? video.currentTime : null,
            paused: video instanceof HTMLVideoElement ? video.paused : null,
            videoRect: videoRect ? { width: Math.round(videoRect.width), height: Math.round(videoRect.height) } : null,
            actionRect: actionRect ? { top: Math.round(actionRect.top), bottom: Math.round(actionRect.bottom) } : null,
            actionBackground: actionStyle?.backgroundImage || actionStyle?.backgroundColor || null,
          };
        });
        if (
          spotlightPlaybackEvidence.videoRect?.height < 400 ||
          !String(spotlightPlaybackEvidence.actionBackground || "").includes("rgb(242, 74, 79)")
        ) {
          throw new Error(`${item.name} did not keep the full portrait media and red Shop now together: ${JSON.stringify(spotlightPlaybackEvidence)}`);
        }
      }
      const metrics = focusedMetrics || await collectMetrics(page);
      if (spotlightPlaybackEvidence) metrics.spotlightPlaybackEvidence = spotlightPlaybackEvidence;
      let postPlaybackVoiceReplayable = false;
      if (item.name === "05-public-shop-normal-visitor-430") {
        const welcomeVoiceAction = page.locator(
          'button[data-cta-id="shop-gallery.welcome-voice.listen"]'
        );
        const welcomeVoiceAudio = page.locator(
          '[data-gsn-shop-voice-inline="true"] audio'
        );
        await welcomeVoiceAction.click();
        await page.waitForFunction(() => {
          const audio = document.querySelector(
            '[data-gsn-shop-voice-inline="true"] audio'
          );
          return audio instanceof HTMLAudioElement && audio.src.startsWith("blob:");
        });
        if (await welcomeVoiceAudio.evaluate((audio) => audio.paused)) {
          await welcomeVoiceAction.click();
        }
        await page.waitForFunction(() => {
          const audio = document.querySelector(
            '[data-gsn-shop-voice-inline="true"] audio'
          );
          return audio instanceof HTMLAudioElement && !audio.paused;
        });
        await welcomeVoiceAudio.dispatchEvent("ended");
        await page.waitForFunction(() => {
          const voice = document.querySelector(
            '[data-gsn-shop-voice-inline="true"]'
          );
          const track = document.querySelector(
            ".public-shop-product-update-track"
          );
          const action = voice?.querySelector(
            'button[data-cta-id="shop-gallery.welcome-voice.listen"]'
          );
          const wave = action?.querySelector('[data-gsn-audio-wave-bars="true"]');
          return Boolean(
            voice &&
              action &&
              wave &&
              /^Play Shop welcome voice/.test(action.getAttribute("aria-label") || "") &&
              track &&
              getComputedStyle(track).animationPlayState === "running"
          );
        });
        postPlaybackVoiceReplayable = true;
      }
      let loopStability = null;
      if (item.name === "19-public-shop-alternate-owner-360") {
        loopStability = await page.evaluate(
          () =>
            new Promise((resolve) => {
              const video = document.querySelector(
                '[data-gsn-shop-entrance-video="true"]'
              );
              const cover = document.querySelector(
                '[data-gsn-shop-loop-cover="true"]'
              );
              if (
                !(video instanceof HTMLVideoElement) ||
                !(cover instanceof HTMLImageElement)
              ) {
                resolve({ ok: false, reason: "missing-video-or-cover" });
                return;
              }

              let seekingOpacity = "";
              let seekSeen = false;
              let playingSeenAfterSeek = false;
              let settled = false;
              const finishWhenReady = () => {
                if (!seekingOpacity || !playingSeenAfterSeek || settled) return;
                window.setTimeout(() => {
                  if (settled) return;
                  settled = true;
                  window.clearTimeout(timeout);
                  resolve({
                    ok: true,
                    seekingOpacity,
                    playingOpacity: getComputedStyle(cover).opacity,
                    sameVideo:
                      video ===
                      document.querySelector(
                        '[data-gsn-shop-entrance-video="true"]'
                      ),
                  });
                }, 100);
              };
              const timeout = window.setTimeout(() => {
                if (settled) return;
                settled = true;
                resolve({
                  ok: false,
                  reason: "loop-seek-timeout",
                  seekingOpacity,
                });
              }, 12000);

              video.addEventListener(
                "seeking",
                () => {
                  seekSeen = true;
                  window.requestAnimationFrame(() => {
                    seekingOpacity = getComputedStyle(cover).opacity;
                    finishWhenReady();
                  });
                },
                { once: true }
              );
              video.addEventListener("playing", () => {
                if (!seekSeen) return;
                playingSeenAfterSeek = true;
                finishWhenReady();
              });
            })
        );
      }
      const screenshot = await capture(page, item.name);
      if (item.route.startsWith("/shop/")) {
        const connect = page.locator(
          '[data-public-shop-photo-hero="true"] button[data-debug-id="shop-gallery.connect.toggle"]'
        );
        if ((await connect.count()) !== 1) {
          throw new Error(`${item.name} did not render exactly one Connect control.`);
        }
        await connect.click();
        if ((await connect.getAttribute("aria-expanded")) !== "true") {
          throw new Error(`${item.name} rendered Connect but it did not open its existing panel.`);
        }
      }
      let returnMarketplaceUrl = null;
      if (item.name === "22-public-shop-signed-in-visitor-return-390") {
        await page.locator('a[data-cta-id="shop-gallery.return-marketplace"]').click();
        await page.waitForTimeout(800);
        returnMarketplaceUrl = page.url();
      }
      await page.close();
      if (page.__gsnRecordingContext) {
        await page.__gsnRecordingContext.close();
      }
      if (!metrics.body.includes(item.expect)) {
        throw new Error(`${item.name} did not render expected text: ${item.expect}. Body: ${metrics.body}`);
      }
      if (metrics.scrollWidth > metrics.innerWidth) {
        throw new Error(`${item.name} widened horizontally: ${metrics.scrollWidth} > ${metrics.innerWidth}`);
      }
      if (item.route.startsWith("/shop/") || item.route.includes("#shop-assets-picture")) {
        if (metrics.shopHeroSource === "fallback" && !metrics.universalShopSignboardPresent) {
          throw new Error(`${item.name} did not render the shared universal shop signboard.`);
        }
        if (
          metrics.universalShopSignboardPresent &&
          metrics.universalShopSignboardArtwork !== "universal-template"
        ) {
          throw new Error(`${item.name} did not use the enforced Blessed Satch universal signboard template.`);
        }
      }
      if (item.name.includes("public-shop")) {
        const maximumIdentityOverlayHeight = item.width <= 520
          ? metrics.shopHeroSource === "fallback"
            ? 130
            : 170
          : 240;
        if (
          metrics.shopConnectButtonTop === null ||
          metrics.shopConnectButtonBottom === null ||
          metrics.shopHeroTop === null ||
          metrics.shopHeroBottom === null ||
          metrics.shopConnectButtonTop < metrics.shopHeroTop ||
          metrics.shopConnectButtonBottom > metrics.shopHeroBottom
        ) {
          throw new Error(
            `${item.name} clipped or displaced the Connect control outside the dynamic signboard: ` +
              JSON.stringify({
                heroTop: metrics.shopHeroTop,
                heroBottom: metrics.shopHeroBottom,
                connectTop: metrics.shopConnectButtonTop,
                connectBottom: metrics.shopConnectButtonBottom,
              })
          );
        }
        if (
          metrics.shopHeroBoundary !== null ||
          metrics.shopSignboardPadding !== "0px" ||
          metrics.shopSignboardBorderWidth !== "0px" ||
          metrics.shopSignboardOutlineWidth !== "0px" ||
          metrics.shopSignboardBackgroundImage !== "none" ||
          metrics.shopHeroBorderLeftWidth !== metrics.shopHeroBorderRightWidth ||
          metrics.shopHeroBorderTopWidth !== metrics.shopHeroBorderBottomWidth ||
          metrics.shopHeroBorderLeftWidth !== "1px"
        ) {
          throw new Error(
            `${item.name} restored an artificial Shop frame or asymmetric hero boundary: ` +
              JSON.stringify({
                boundary: metrics.shopHeroBoundary,
                objectFit: metrics.shopEntranceObjectFit,
                signboardPadding: metrics.shopSignboardPadding,
                signboardBorder: metrics.shopSignboardBorderWidth,
                signboardOutline: metrics.shopSignboardOutlineWidth,
                signboardBackground: metrics.shopSignboardBackgroundImage,
                heroWidth: metrics.shopHeroWidth,
                heroHeight: metrics.shopHeroHeight,
                heroBorders: [
                  metrics.shopHeroBorderTopWidth,
                  metrics.shopHeroBorderRightWidth,
                  metrics.shopHeroBorderBottomWidth,
                  metrics.shopHeroBorderLeftWidth,
                ],
              })
          );
        }
        if (
          !metrics.neonEnvironmentPresent ||
          metrics.neonShellBackground !== "none" ||
          metrics.neonInnerBackground !== "none" ||
          metrics.neonInnerBackgroundColor !== "rgb(7, 23, 44)" ||
          !String(metrics.neonProductOutline || "").startsWith("rgb")
        ) {
          throw new Error(
            `${item.name} did not retain the approved neutral Shop shell: ` +
              JSON.stringify({
                present: metrics.neonEnvironmentPresent,
                shell: metrics.neonShellBackground,
                inner: metrics.neonInnerBackground,
                productOutline: metrics.neonProductOutline,
              })
          );
        }
        const expectsRecipientShortcut =
          item.authenticated === false ||
          (item.viewerGmfnId && item.viewerGmfnId !== (item.shopGmfnId || "GMFN-U-DIARY"));
        if (expectsRecipientShortcut && (!metrics.hasPublicShopInstallPrompt || !metrics.publicShopInstallPromptText.includes("Save My GSN Shop"))) {
          throw new Error(`${item.name} did not preserve the recipient Save My GSN Shop shortcut guidance.`);
        }
        if (!expectsRecipientShortcut && metrics.hasPublicShopInstallPrompt) {
          throw new Error(`${item.name} exposed recipient-only Save My GSN Shop guidance to the owner.`);
        }
        if (item.width <= 520 && metrics.brandDisplay !== "none") {
          throw new Error(`${item.name} restored the duplicate Public Shop phone brand bar.`);
        }
        if (metrics.openShopPanelTop !== null || metrics.openShopHref !== null) {
          throw new Error(`${item.name} restored the redundant Open Shop panel.`);
        }
        if (
          !metrics.universalShopSignboardPresent ||
          metrics.universalShopSignboardArtwork !== "universal-template" ||
          metrics.universalShopSignboardName !== (item.shopName || shop.name) ||
          metrics.shopIdentityOverlayHeight !== null
        ) {
          throw new Error(
            `${item.name} did not keep the merchant-bound universal billboard: ` +
              JSON.stringify({
                signboardPresent: metrics.universalShopSignboardPresent,
                artwork: metrics.universalShopSignboardArtwork,
                dynamicName: metrics.universalShopSignboardName,
                retiredCaptionHeight: metrics.shopIdentityOverlayHeight,
              })
          );
        }
      }
      if (item.name === "05-public-shop-normal-visitor-430") {
        if (!metrics.moreOpen || metrics.optionsOpen) {
          throw new Error(`${item.name} did not keep Spotlight open and Shop options closed by default.`);
        }
        if (
          !metrics.productUpdateTickerPresent ||
          metrics.returnMarketplacePresent ||
          metrics.productUpdateTickerHeight !== 44 ||
          !metrics.inlineWelcomeVoicePresent ||
          metrics.inlineWelcomeVoiceWidth > 100 ||
          metrics.inlineWelcomeVoiceActionHeight !== 40 ||
          !metrics.inlineWelcomeVoiceWavePresent ||
          /listen|audio|voice note/i.test(metrics.inlineWelcomeVoiceVisibleText || "") ||
          metrics.ownerShopUpdateShortcutPresent ||
          !String(metrics.inlineWelcomeVoiceLabel || "").includes("Play Shop welcome voice") ||
          !["none", "grid"].includes(metrics.diaryDisplay) ||
          !postPlaybackVoiceReplayable
        ) {
          throw new Error(
            `${item.name} did not keep the visitor waveform and rotating update in one compact replayable strip without the lower duplicate: ` +
              JSON.stringify({
                ticker: metrics.productUpdateTickerPresent,
                marketplace: metrics.returnMarketplacePresent,
                tickerHeight: metrics.productUpdateTickerHeight,
                voice: metrics.inlineWelcomeVoicePresent,
                voiceWidth: metrics.inlineWelcomeVoiceWidth,
                voiceActionHeight: metrics.inlineWelcomeVoiceActionHeight,
                voiceWave: metrics.inlineWelcomeVoiceWavePresent,
                voiceVisibleText: metrics.inlineWelcomeVoiceVisibleText,
                voiceLabel: metrics.inlineWelcomeVoiceLabel,
                ownerShortcut: metrics.ownerShopUpdateShortcutPresent,
                diaryDisplay: metrics.diaryDisplay,
                replayableAfterPlayback: postPlaybackVoiceReplayable,
              })
          );
        }
        if (metrics.productTop === null || metrics.moreTop === null || metrics.productTop >= metrics.moreTop) {
          throw new Error(`${item.name} did not place Products & Services before More from this shop.`);
        }
        if (
          metrics.productToggleSymbol !== "open" ||
          !/Details\s*\+/.test(metrics.productToggleText || "")
        ) {
          throw new Error(
            `${item.name} did not preserve the current closed-card Details + control contract: ` +
              JSON.stringify({
                symbol: metrics.productToggleSymbol,
                text: metrics.productToggleText,
              })
          );
        }
        const visibleCards = metrics.visibleProductCards || [];
        if (visibleCards.length < 2) {
          throw new Error(`${item.name} did not render at least two visible product cards.`);
        }
        const cardWidths = new Set(visibleCards.map((card) => card.width));
        const cardHeights = new Set(visibleCards.map((card) => card.height));
        if (cardWidths.size !== 1 || cardHeights.size !== 1) {
          throw new Error(
            `${item.name} rendered unequal closed product cards: ` +
              JSON.stringify({ widths: [...cardWidths], heights: [...cardHeights] })
          );
        }
        const mediaRatios = visibleCards.map((card) =>
          card.mediaHeight && card.height ? card.mediaHeight / card.height : null
        );
        if (
          mediaRatios.some((ratio) => typeof ratio !== "number" || ratio < 0.74 || ratio > 0.76)
        ) {
          throw new Error(
            `${item.name} did not keep product media within the 74–76% card proportion: ` +
              JSON.stringify({ cards: visibleCards, ratios: mediaRatios })
          );
        }
        const purchaseCards = visibleCards.filter((card) => card.purchaseVisible);
        const purchaseRows = new Map();
        purchaseCards.forEach((card) => {
          const row = purchaseRows.get(card.purchaseTop) || [];
          row.push(card);
          purchaseRows.set(card.purchaseTop, row);
        });
        if (
          purchaseCards.length !== visibleCards.length ||
          [...purchaseRows.values()].some((row) => {
            const lefts = new Set(row.map((card) => card.purchaseOffsetLeft));
            const widths = new Set(row.map((card) => card.purchaseWidth));
            const heights = new Set(row.map((card) => card.purchaseHeight));
            return lefts.size !== 1 || widths.size !== 1 || heights.size !== 1;
          })
        ) {
          throw new Error(
            `${item.name} did not align visible Shop now buttons within each product row: ` +
              JSON.stringify({ cards: visibleCards })
          );
        }
        const validActionMetrics = [...metrics.actionTops, ...metrics.actionHeights].every(
          (value) => typeof value === "number"
        );
        if (
          !validActionMetrics ||
          Math.max(...metrics.actionTops) - Math.min(...metrics.actionTops) > 1 ||
          Math.max(...metrics.actionHeights) - Math.min(...metrics.actionHeights) > 1
        ) {
          throw new Error(
            "Public Shop actions are not aligned: " +
              JSON.stringify({ tops: metrics.actionTops, heights: metrics.actionHeights })
          );
        }
      }
      if (item.name === "22-public-shop-signed-in-visitor-return-390") {
        if (
          !metrics.returnMarketplacePresent ||
          metrics.returnMarketplaceHeight !== 40 ||
          !String(metrics.returnMarketplaceHref || "").includes(
            "/app/marketplace?community=44#marketplace-members-shops"
          ) ||
          !String(returnMarketplaceUrl || "").includes(
            "/app/marketplace?community=44"
          ) ||
          !metrics.productUpdateTickerPresent ||
          metrics.ownerShopUpdateShortcutPresent
        ) {
          throw new Error(
            `${item.name} did not keep one visitor-only return to the originating Marketplace: ` +
              JSON.stringify({
                present: metrics.returnMarketplacePresent,
                height: metrics.returnMarketplaceHeight,
                href: metrics.returnMarketplaceHref,
                navigatedTo: returnMarketplaceUrl,
                ticker: metrics.productUpdateTickerPresent,
                ownerShortcut: metrics.ownerShopUpdateShortcutPresent,
              })
          );
        }
      }
      if (item.name === "19-public-shop-alternate-owner-360") {
        if (
          !metrics.productUpdateTickerPresent ||
          !String(metrics.productUpdateTickerLabel || "").includes("P&S Update") ||
          !String(metrics.productUpdateTickerAriaLabel || "").includes("Delivered a weekend food tray") ||
          !metrics.ownerShopUpdateShortcutPresent
        ) {
          throw new Error(
            `${item.name} did not expose the owner Products & Services message in the existing ticker: ` +
              JSON.stringify({
                present: metrics.productUpdateTickerPresent,
                label: metrics.productUpdateTickerLabel,
                ariaLabel: metrics.productUpdateTickerAriaLabel,
                ownerShortcut: metrics.ownerShopUpdateShortcutPresent,
              })
          );
        }
        const validOwnerActionMetrics = [...metrics.actionTops, ...metrics.actionHeights].every(
          (value) => typeof value === "number"
        );
        if (
          !validOwnerActionMetrics ||
          Math.max(...metrics.actionTops) - Math.min(...metrics.actionTops) > 1 ||
          Math.max(...metrics.actionHeights) - Math.min(...metrics.actionHeights) > 1
        ) {
          throw new Error(
            "Owner Share, Verify, and WhatsApp actions are not aligned: " +
              JSON.stringify({ tops: metrics.actionTops, heights: metrics.actionHeights })
          );
        }
        if (metrics.openShopPanelTop !== null || metrics.openShopNamePresent) {
          throw new Error(
            `${item.name} showed the redundant external Open Shop panel to the signed-in owner.`
          );
        }
        if (
          metrics.shopIdentityActionTops.length !== 2 ||
          Math.max(...metrics.shopIdentityActionCenters) -
            Math.min(...metrics.shopIdentityActionCenters) >
            1 ||
          metrics.shopIdentityActionHeight > 40 ||
          metrics.shopIdentityNameBottom > metrics.shopIdentityActionTop ||
          metrics.shopCategoryClientWidth < metrics.shopCategoryScrollWidth
        ) {
          throw new Error(
            `${item.name} did not keep category and Edit shop on one compact line below the shop name: ` +
              JSON.stringify({
                actionTops: metrics.shopIdentityActionTops,
                actionCenters: metrics.shopIdentityActionCenters,
                actionHeight: metrics.shopIdentityActionHeight,
                nameBottom: metrics.shopIdentityNameBottom,
                actionTop: metrics.shopIdentityActionTop,
                categoryClientWidth: metrics.shopCategoryClientWidth,
                categoryScrollWidth: metrics.shopCategoryScrollWidth,
              })
          );
        }
        if (
          metrics.shopHeroSource === "fallback" && (
            !metrics.shopLoopCoverPresent ||
            !loopStability?.ok ||
            loopStability.seekingOpacity !== "1" ||
            loopStability.playingOpacity !== "0" ||
            !loopStability.sameVideo
          )
        ) {
          throw new Error(
            `${item.name} did not cover the decoder gap without remounting the approved video: ` +
              JSON.stringify(loopStability)
          );
        }
      }
      if (item.name === "05-public-shop-normal-visitor-430") {
        const closedCardsUseRealPhotos = metrics.visibleProductCards
          .filter((card) => card.mediaHeight > 0)
          .every(
            (card) =>
              card.mediaImagePresent &&
              !card.mediaUnavailable &&
              String(card.mediaImageSource || "").includes("/test-product-photo-")
          );
        if (!closedCardsUseRealPhotos) {
          throw new Error(
            `${item.name} rendered an unavailable or non-archive product photo: ` +
              JSON.stringify(metrics.visibleProductCards)
          );
        }
        const firstClosedCard = metrics.visibleProductCards[0];
        const secondClosedCard = metrics.visibleProductCards[1];
        if (
          firstClosedCard?.mediaIndicatorVisible ||
          secondClosedCard?.mediaIndicatorVisible ||
          firstClosedCard?.mediaHasSpeaker ||
          firstClosedCard?.mediaHasLike ||
          firstClosedCard?.mediaHasShare ||
          firstClosedCard?.mediaHasOwnerPlus ||
          secondClosedCard?.mediaHasSpeaker ||
          secondClosedCard?.mediaHasLike ||
          secondClosedCard?.mediaHasShare ||
          secondClosedCard?.mediaHasOwnerPlus
        ) {
          throw new Error(
            `${item.name} exposed a closed-card media or owner control: ` +
              JSON.stringify({ firstClosedCard, secondClosedCard })
          );
        }
      }
      if (item.name === "06-public-shop-focused-product-390") {
        if (metrics.productToggleSymbol !== "close" || metrics.productToggleText !== "×") {
          throw new Error(`${item.name} did not replace the ambiguous globe with the literal close symbol.`);
        }
        if (
          metrics.productAudioWidth === null ||
          metrics.productAudioHeight === null ||
          metrics.productAudioWidth > 38 ||
          metrics.productAudioHeight > 38 ||
          Math.abs(metrics.productAudioWidth - metrics.productAudioHeight) > 1
        ) {
          throw new Error(`${item.name} did not keep the video speaker inside a compact circle: ${JSON.stringify({ width: metrics.productAudioWidth, height: metrics.productAudioHeight, background: metrics.productAudioBackground })}`);
        }
        if (!String(metrics.productAudioBackground || "").includes("6, 24, 39")) {
          throw new Error(`${item.name} restored the large white speaker background.`);
        }
      }
      if (item.name === "26-public-shop-empty-generic-description-360") {
        if (
          metrics.productUpdateTickerAriaLabel !== "P&S Update" ||
          metrics.productUpdateTrackPresent ||
          metrics.inlineWelcomeVoicePresent
        ) {
          throw new Error(
            `${item.name} exposed a technical description as a merchant message: ` +
              JSON.stringify({
                ariaLabel: metrics.productUpdateTickerAriaLabel,
                track: metrics.productUpdateTrackPresent,
                voice: metrics.inlineWelcomeVoicePresent,
              })
          );
        }
      }
      if (item.name === "27-public-shop-permanent-welcome-360") {
        if (
          !String(metrics.productUpdateTickerAriaLabel || "").includes(
            "Welcome to Diary Kitchen"
          ) ||
          !metrics.inlineWelcomeVoicePresent
        ) {
          throw new Error(
            `${item.name} allowed the 24-hour Diary window to hide the permanent shop message: ` +
              JSON.stringify({
                ariaLabel: metrics.productUpdateTickerAriaLabel,
                voice: metrics.inlineWelcomeVoicePresent,
              })
          );
        }
      }
      if (item.name === "28-public-shop-expired-update-360") {
        if (
          metrics.productUpdateTickerAriaLabel !== "P&S Update" ||
          metrics.productUpdateTrackPresent ||
          metrics.inlineWelcomeVoicePresent
        ) {
          throw new Error(
            `${item.name} allowed an expired update into the public message surface: ` +
              JSON.stringify({
                ariaLabel: metrics.productUpdateTickerAriaLabel,
                track: metrics.productUpdateTrackPresent,
                voice: metrics.inlineWelcomeVoicePresent,
              })
          );
        }
      }
      if (item.name === "29-public-shop-voice-only-390") {
        if (
          !String(metrics.productUpdateTickerAriaLabel || "").includes(
            "recorded message"
          ) ||
          !metrics.inlineWelcomeVoicePresent ||
          String(metrics.productUpdateTickerAriaLabel || "").includes(
            "currently listed"
          )
        ) {
          throw new Error(
            `${item.name} did not render the voice-only owner message without a misleading generic availability override: ` +
              JSON.stringify({
                ariaLabel: metrics.productUpdateTickerAriaLabel,
                voice: metrics.inlineWelcomeVoicePresent,
              })
          );
        }
      }
      if (item.name === "16-public-shop-exact-update-390") {
        if (metrics.secondaryFeaturesDisplay !== "none") {
          throw new Error(`${item.name} exposed unrelated Spotlight or Vault content beside the shared update.`);
        }
        if (metrics.diaryTop === null || metrics.diaryTop < 0 || metrics.diaryTop > 180) {
          throw new Error(`${item.name} did not focus the exact shared Shop Update near the top of the phone viewport (top=${metrics.diaryTop}).`);
        }
        if (metrics.moreTop === null || metrics.productTop === null || metrics.moreTop >= metrics.productTop) {
          throw new Error(`${item.name} did not place the exact shared Shop Update before Products & Services.`);
        }
      }
      if (item.spotlight) {
        if (!metrics.moreOpen || metrics.liveSpotlight !== "true") {
          throw new Error("A resolved live Spotlight did not remain open until intentionally closed.");
        }
        if (metrics.lowerDiaryBlockPresent) {
          throw new Error("The owner Public Shop still rendered the retired lower Shop Update block.");
        }
        const isOwnerSpotlightFixture =
          !item.viewerGmfnId ||
          item.viewerGmfnId === (item.shopGmfnId || "GMFN-U-DIARY");
        const environmentLabelsMatch = isOwnerSpotlightFixture
          ? metrics.ownerEnvironmentLabels.length === 3 &&
            metrics.ownerEnvironmentLabels[0]?.startsWith("My Shop") &&
            metrics.ownerEnvironmentLabels[0]?.includes("Products and services") &&
            metrics.ownerEnvironmentLabels[1]?.startsWith("My Spotlight") &&
            metrics.ownerEnvironmentLabels[1]?.includes("What is being promoted") &&
            metrics.ownerEnvironmentLabels[2]?.startsWith("My Vault") &&
            metrics.ownerEnvironmentLabels[2]?.includes("Protected business space")
          : metrics.ownerEnvironmentLabels.length === 3 &&
            metrics.ownerEnvironmentLabels[0]?.startsWith("Shop") &&
            metrics.ownerEnvironmentLabels[0]?.includes("Products and services") &&
            metrics.ownerEnvironmentLabels[1]?.startsWith("Spotlight") &&
            metrics.ownerEnvironmentLabels[1]?.includes("What is being promoted") &&
            metrics.ownerEnvironmentLabels[2]?.startsWith("Vault") &&
            metrics.ownerEnvironmentLabels[2]?.includes("Protected business space");
        if (!environmentLabelsMatch) {
          throw new Error(
            `The owner environment navigation labels were not preserved: ${JSON.stringify(metrics.ownerEnvironmentLabels)}`
          );
        }
        if (
          process.env.GSN_SHOP_VISUAL_LIKE_PROOF !== "true" &&
          (
            metrics.spotlightLayout !== "unified-spotlight-stage" ||
            metrics.spotlightInformationPanelPresent ||
            metrics.spotlightLowerOverlayPresent ||
            metrics.spotlightScreenHeight === null ||
            metrics.spotlightScreenHeight < 320 ||
            metrics.spotlightScreenHeight > 680 ||
            metrics.spotlightScreenTop === null ||
            metrics.spotlightScreenBottom === null ||
            metrics.spotlightActionRowTop === null ||
            Math.abs(metrics.spotlightActionRowTop - metrics.spotlightScreenBottom) > 1 ||
            metrics.spotlightActionCount < 2 ||
            metrics.spotlightActionWidths.some((width) => width < 44) ||
            metrics.scrollWidth > metrics.innerWidth
          )
        ) {
          throw new Error(
            `${item.name} did not preserve the approved unified Spotlight geometry: ` +
              JSON.stringify({
                layout: metrics.spotlightLayout,
                separatePanel: metrics.spotlightInformationPanelPresent,
                lowerOverlay: metrics.spotlightLowerOverlayPresent,
                tickerTop: metrics.productUpdateTickerTop,
                tickerBottom: metrics.productUpdateTickerBottom,
                screenTop: metrics.spotlightScreenTop,
                screenBottom: metrics.spotlightScreenBottom,
                screenHeight: metrics.spotlightScreenHeight,
                productRailLeft: metrics.spotlightProductRailLeft,
                actionRowTop: metrics.spotlightActionRowTop,
                actionRowBottom: metrics.spotlightActionRowBottom,
                actionCount: metrics.spotlightActionCount,
                actionWidths: metrics.spotlightActionWidths,
                scrollWidth: metrics.scrollWidth,
                innerWidth: metrics.innerWidth,
              })
          );
        }
      }
      if (item.route.includes("#shop-diaries") && !item.route.includes("diary_entry_id=")) {
        if (!metrics.moreOpen) {
          throw new Error(`${item.name} did not open More from this shop for the Shop Update deep link.`);
        }
        if (metrics.productTop === null || metrics.moreTop === null || metrics.productTop >= metrics.moreTop) {
          throw new Error(`${item.name} did not keep Products & Services before the expanded secondary lane.`);
        }
      }
      if (
        item.name.includes("focused") &&
        metrics.diaryDisplay !== null &&
        metrics.diaryDisplay !== "none"
      ) {
        throw new Error(`${item.name} did not hide Shop Diary during focused product mode.`);
      }
      manifest.push({ ...item, screenshot, metrics });
    }

    writeFileSync(join(screenshotDir, "metrics.json"), JSON.stringify(manifest, null, 2));
    console.log(JSON.stringify({ ok: true, screenshots: manifest.map((item) => item.screenshot), metrics: "frontend/screenshots/shop-diary-phase1/metrics.json" }, null, 2));
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(err?.stack || err?.message || String(err));
    process.exit(1);
  });
}

export { installApiMocks, preparePage, serveDist };
