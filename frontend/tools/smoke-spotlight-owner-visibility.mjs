/* global console, document, localStorage, window, URL, Event, CustomEvent, HTMLDetailsElement, HTMLElement, Buffer */

import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const ownerGsnId = "GSN-U-SPOTOWNER";
const visitorGsnId = "GSN-U-SPOTVISITOR";
const activatedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
const authorizedExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const syntheticSpotlightImagePath = '/synthetic-spotlight.svg';
const syntheticSpotlightVideoPrefix = '/synthetic-spotlight-video-';
const syntheticSpotlightImage =
  `<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='800'><rect width='1200' height='800' fill='#1f5fb7'/></svg>`;
const syntheticSpotlightVideos = new Map(
  [7, 9, 12].map((durationSeconds) => [
    durationSeconds,
    Buffer.from(
      readFileSync(
        new URL(`./fixtures/spotlight-video-${durationSeconds}.mp4.b64`, import.meta.url),
        'utf8'
      ).trim(),
      'base64'
    ),
  ])
);
const shop = {
  id: 101,
  shop_id: 101,
  clan_id: 8,
  owner_user_id: 216,
  gmfn_id: ownerGsnId,
  owner_gmfn_id: ownerGsnId,
  name: "Owner Visibility Shop",
  shop_name: "Owner Visibility Shop",
  description: "Synthetic owner visibility qualification shop.",
  image_url:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Crect width='20' height='20' fill='%2308274A'/%3E%3C/svg%3E",
  is_active: true,
};
const product = {
  id: 1,
  product_id: 1,
  shop_id: 101,
  clan_id: 8,
  seller_user_id: 216,
  title: "Independent Shop Diary product",
  name: "Independent Shop Diary product",
  description: "Products and Shop Diary remain separate from Spotlight.",
  price: "10.00",
  currency: "TST",
  visibility_mode: "community_visible",
  is_active: true,
  public_block_number: 1,
  slot_number: 1,
};
const clan = {
  id: 8,
  clan_id: 8,
  name: "Owner Visibility Community",
  marketplace_name: "Owner Visibility Market",
  status: "active",
};
const diaryEntry = {
  id: 91,
  shop_id: 101,
  clan_id: 8,
  entry_type: "owner_update",
  title: "Independent diary entry",
  message: "Shop Diary stayed separate from Spotlight owner inspection.",
  text: "Shop Diary stayed separate from Spotlight owner inspection.",
  visibility: "public",
  is_active: true,
  occurred_at: "2026-10-16T15:00:00Z",
  created_at: "2026-10-16T15:00:00Z",
};

function json(body, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

function apiPath(urlText) {
  return new URL(urlText).pathname.replace(/^\/api/, "");
}

function isApi(urlText) {
  const url = new URL(urlText);
  return (
    url.port === "8000" ||
    [
      "/api/",
      "/auth/",
      "/clans/",
      "/community-domains",
      "/dashboard",
      "/marketplace",
      "/notifications",
      "/shop-diaries",
      "/trust",
    ].some((prefix) => url.pathname.startsWith(prefix))
  );
}

function member(identity) {
  return {
    id: identity === ownerGsnId ? 216 : 317,
    user_id: identity === ownerGsnId ? 216 : 317,
    display_name: identity === ownerGsnId ? "Synthetic Owner" : "Synthetic Visitor",
    email: "synthetic@example.invalid",
    gmfn_id: identity,
    role: "member",
    status: "active",
  };
}

function spotlightItem({
  label = "Owner saved Spotlight",
  canonical = false,
  replay = false,
  streamIndex = 1,
  presentationExpiresInMs = 25_000,
  priorityMode = "free",
  rotationWeight,
  imageUrl = syntheticSpotlightImagePath,
  videoUrl = null,
} = {}) {
  const canonicalOffset = Math.max(Number(streamIndex || 1) - 1, 0);
  return {
    id: canonical ? 502 + canonicalOffset : 501,
    broadcast_id: canonical ? 502 + canonicalOffset : 501,
    shop_id: canonical ? 202 + canonicalOffset : 101,
    clan_id: 8,
    author_user_id: canonical ? 318 + canonicalOffset : 216,
    author_gmfn_id: canonical ? `GSN-U-OTHEROWNER-${streamIndex}` : ownerGsnId,
    source_shop_name: canonical ? `Eligible visitor source ${streamIndex}` : "Owner Visibility Shop",
    source_shop_whatsapp: "+441234567890",
    source_clan_name: "Owner Visibility Community",
    source_product_description: "Prepared offer with clear information for community members.",
    source_product_price: "2500",
    source_product_currency: "NGN",
    source_product_category: "Food and catering",
    source_product_availability: "Available now",
    message: label,
    image_url: imageUrl,
    video_url: videoUrl,
    priority_mode: priorityMode,
    rotation_weight: rotationWeight,
    visibility_scope: "direct_communities",
    serving_status: "serving",
    campaign_serving_status: "serving",
    content_version: 1,
    created_at: activatedAt,
    expires_at: authorizedExpiry,
    authorized_expires_at: authorizedExpiry,
    is_canonical_opportunity: canonical,
    is_canonical_replay: canonical && replay,
    opportunity_campaign_id: canonical ? 702 + canonicalOffset : undefined,
    spotlight_campaign_id: canonical ? 702 + canonicalOffset : 701,
    opportunity_presentation_id: canonical ? `visitor-presentation-${streamIndex}` : undefined,
    opportunity_presentation_token: canonical && !replay
      ? `visitor-presentation-token-${streamIndex}-123456789`
      : undefined,
    opportunity_presentation_expires_at: canonical && !replay
      ? new Date(Date.now() + presentationExpiresInMs).toISOString()
      : undefined,
    opportunity_replay_expires_at: canonical && replay
      ? new Date(Date.now() + 2 * 60_000).toISOString()
      : undefined,
    opportunity_counts_as_delivery: canonical && replay ? false : undefined,
    opportunity_counts_as_exposure: canonical && replay ? false : undefined,
    opportunity_presentation_surface: canonical
      ? "public_shop_spotlight_rail"
      : undefined,
  };
}

function ownerInspection(state = "live") {
  return {
    state,
    campaign: {
      campaign_id: 701,
      status: state === "withdrawn" ? "ended" : "active",
      serving_status:
        state === "correction_hold"
          ? "correction_hold"
          : state === "withdrawn"
          ? "withdrawn"
          : "serving",
      content_version: 1,
      activated_at: activatedAt,
      authorized_expires_at: authorizedExpiry,
    },
    item: state === "live" ? spotlightItem() : null,
    counts_as_delivery: false,
    counts_as_exposure: false,
  };
}

function genericPayload(path, identity) {
  if (path === "/auth/me" || path === "/users/me") return member(identity);
  if (path === "/clans/me") return { items: [clan] };
  if (path.includes("/clans/select")) return { selected_clan_id: 8 };
  if (path.startsWith("/marketplace/shops/me")) {
    return { item: shop, shop, products: [product] };
  }
  if (path.startsWith("/marketplace/products")) {
    return { items: [product], products: [product] };
  }
  if (path.startsWith("/community-domains")) return { items: [] };
  if (path.startsWith("/trust")) return { score: 0, band: "Not shown", events: [] };
  return { items: [], results: [], records: [], total: 0, status: "ok" };
}

async function newPage(browser, identity = "", viewport = { width: 390, height: 844 }) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  if (identity) {
    await page.addInitScript((storedIdentity) => {
      localStorage.setItem("access_token", "synthetic-owner-visibility-token");
      localStorage.setItem("gmfn_current_id", storedIdentity);
      localStorage.setItem("gmfn_selected_clan_id", "8");
      localStorage.setItem(
        "gmfn_companion_settings_local",
        JSON.stringify({ companionMode: "off" })
      );
    }, identity);
  }
  const originalGetByText = page.getByText.bind(page);
  page.getByText = (text, options) => {
    const label = String(text || "");
    if (label.startsWith("Your Spotlight") || label.startsWith("Owner preview")) {
      void page.evaluate(() => {
        if (window.location.hash !== "#public-shop-spotlight") {
          window.location.hash = "#public-shop-spotlight";
        }
      });
      return page.locator('[data-existing-workflow-plus="spotlight"]');
    }
    return originalGetByText(text, options);
  };
  return { context, page };
}

async function revealSpotlightSurface(page) {
  const environment = page.locator('[data-shop-diary-environment]');
  await environment.waitFor({ state: "attached", timeout: 15_000 });
  if ((await environment.getAttribute("data-shop-diary-environment")) !== "1") {
    await page.evaluate(() => {
      window.location.hash = "#public-shop-spotlight";
    });
    await page.waitForFunction(
      () => document.querySelector('[data-shop-diary-environment]')?.getAttribute('data-shop-diary-environment') === '1',
      null,
      { timeout: 15_000 }
    );
  }
  const disclosure = page.locator('[data-public-shop-more=secondary]');
  await disclosure.waitFor({ state: "visible", timeout: 15_000 });
  await disclosure.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const element = document.querySelector('[data-public-shop-more=secondary]');
    return element instanceof HTMLDetailsElement && element.open;
  });
  await page.locator('#public-shop-spotlight').scrollIntoViewIfNeeded();
}

async function observeActiveSpotlight(page, durationMs) {
  const observations = [];
  const deadline = Date.now() + durationMs;
  while (Date.now() < deadline) {
    const snapshot = await page.locator('#public-shop-spotlight').evaluate((rail) => ({
      type: rail.getAttribute('data-spotlight-presentation-type') || '',
      campaignId: rail.getAttribute('data-spotlight-campaign-id') || '',
    }));
    const previous = observations[observations.length - 1];
    if (
      !previous ||
      previous.type !== snapshot.type ||
      previous.campaignId !== snapshot.campaignId
    ) {
      observations.push(snapshot);
    }
    await page.waitForTimeout(120);
  }
  return observations;
}

async function installMocks(page, scenario) {
  await page.route("**/*", async (route) => {
    const requestPath = new URL(route.request().url()).pathname;
    if (
      requestPath.startsWith(syntheticSpotlightVideoPrefix) &&
      requestPath.endsWith('.mp4')
    ) {
      const streamIndex = Number(
        requestPath.slice(syntheticSpotlightVideoPrefix.length).replace(/\.mp4$/, '')
      );
      const requestedDuration = Number(
        Array.isArray(scenario.videoDurations)
          ? scenario.videoDurations[streamIndex - 1]
          : 12
      );
      const video = syntheticSpotlightVideos.get(requestedDuration) || syntheticSpotlightVideos.get(12);
      const delayMs = Number(scenario.videoResponseDelayMs || 0);
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      return route.fulfill({
        status: 200,
        contentType: 'video/mp4',
        body: video,
      });
    }
    if (requestPath === syntheticSpotlightImagePath) {
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: syntheticSpotlightImage,
      });
    }
    if (!isApi(route.request().url())) return route.continue();
    const path = apiPath(route.request().url());
    if (path === '/auth/me') {
      return route.fulfill(json(member(scenario.identity)));
    }
    if (path === `/marketplace/public/shop/${ownerGsnId}`) {
      return route.fulfill(
        json({
          ok: true,
          item: shop,
          shop,
          products: [product],
          broadcasts: [spotlightItem()],
          primary_broadcast: spotlightItem(),
          clan_id: 8,
        })
      );
    }
    if (path.startsWith(`/shop-diaries/public/${ownerGsnId}`)) {
      scenario.diaryCalls += 1;
      return route.fulfill(json({ items: [diaryEntry], total: 1 }));
    }
    if (path === "/marketplace/shops/101/spotlight-status") {
      scenario.ownerStatusCalls += 1;
      return route.fulfill(
        json({
          ok: true,
          shop_id: 101,
          owner_spotlight_inspection: ownerInspection(scenario.ownerState),
        })
      );
    }
    if (path.endsWith("/spotlight-opportunity")) {
      scenario.visibilityWindows = scenario.visibilityWindows || [];
      scenario.visibilityWindows.push(
        Number(route.request().headers()['x-spotlight-visibility-window'] || 0)
      );
      if (
        String(route.request().headers().referer || '').includes(
          'owner_spotlight_preview=1'
        )
      ) {
        scenario.explicitPreviewCanonicalCalls =
          Number(scenario.explicitPreviewCanonicalCalls || 0) + 1;
      }
      scenario.canonicalCalls += 1;
      if (scenario.expiredSession) {
        return route.fulfill(
          json({ detail: 'Synthetic expired Spotlight session.' }, 401)
        );
      }
      if (
        scenario.canonicalCalls > Number(scenario.canonicalFailureAfterCalls || 0) &&
        Number(scenario.canonicalFailuresRemaining || 0) > 0
      ) {
        scenario.canonicalFailuresRemaining -= 1;
        return route.fulfill(
          json({ detail: 'Synthetic canonical refresh outage.' }, 503)
        );
      }
      const streamIndex = scenario.canonicalCalls;
      if (streamIndex > scenario.streamLimit) {
        if (scenario.repeatLastCanonicalAfterStream) {
          const item = spotlightItem({
            label: "Visitor eligible Spotlight",
            canonical: true,
            streamIndex: 1,
          });
          return route.fulfill(
            json({
              serving_contract_version: 2,
              item,
              items: [item],
              presentation: null,
              rejection_code: "no_new_rotation_candidate",
            })
          );
        }
        if (scenario.replayAfterStream) {
          if (Number(scenario.replayCycleResetResponses || 0) <= 0) {
            scenario.replayCycleResetResponses = 1;
            return route.fulfill(
              json({
                serving_contract_version: 2,
                item: null,
                items: [],
                presentation: null,
                canonical_visibility: { rotation_cycle_complete: true },
                rejection_code: "no_delivery_opportunity",
              })
            );
          }
          scenario.replayResponses = Number(scenario.replayResponses || 0) + 1;
          const items = Array.from(
            { length: scenario.streamLimit },
            (_, index) =>
              spotlightItem({
                label:
                  index === 0
                    ? "Visitor eligible Spotlight"
                    : `Community Spotlight ${index + 1}`,
                canonical: true,
                replay: true,
                streamIndex: index + 1,
              })
          );
          return route.fulfill(
            json({
              serving_contract_version: 2,
              item: items[0] || null,
              items,
              presentation: null,
              rejection_code: "no_delivery_opportunity",
            })
          );
        }
        return route.fulfill(
          json({
            serving_contract_version: 2,
            item: null,
            items: [],
            presentation: null,
            rejection_code: "no_delivery_opportunity",
          })
        );
      }
      const item = spotlightItem({
        label:
          streamIndex === 1
            ? "Visitor eligible Spotlight"
            : `Community Spotlight ${streamIndex}`,
        canonical: true,
        streamIndex,
        imageUrl: scenario.mediaUnavailable ? null : undefined,
        videoUrl:
          Array.isArray(scenario.videoFailurePattern) &&
          scenario.videoFailurePattern[streamIndex - 1]
            ? `/missing-spotlight-video-${streamIndex}.mp4`
            : (Array.isArray(scenario.videoMediaPattern)
                ? scenario.videoMediaPattern[streamIndex - 1] === 'video'
                : scenario.videoMedia)
            ? `${syntheticSpotlightVideoPrefix}${streamIndex}.mp4`
            : null,
        presentationExpiresInMs: scenario.presentationExpiresInMs || 25_000,
      });
      const items = [item];
      if (streamIndex === 1 && scenario.includePaidReplay) {
        items.push(
          spotlightItem({
            label: "Older paid replay",
            canonical: true,
            replay: true,
            streamIndex: 90,
            priorityMode: "paid",
            rotationWeight: 3,
          })
        );
      }
      return route.fulfill(
        json({
          serving_contract_version: 2,
          item,
          items,
          presentation: {
            presentation_id: item.opportunity_presentation_id,
            presentation_token: item.opportunity_presentation_token,
            presentation_expires_at: item.opportunity_presentation_expires_at,
          },
        })
      );
    }
    if (path === "/marketplace/spotlight-presentations/qualify") {
      scenario.qualifyCalls += 1;
      if (Number(scenario.qualifyFailuresRemaining || 0) > 0) {
        scenario.qualifyFailuresRemaining -= 1;
        return route.fulfill(
          json({ ok: false, recorded: false, deduped: false, rejection_code: "synthetic_retry" })
        );
      }
      return route.fulfill(json({ ok: true, qualified: true }));
    }
    if (path === "/marketplace/analytics/attention") {
      const payload = route.request().postDataJSON();
      if (payload?.event_type === "spotlight_impression") {
        scenario.impressionCalls += 1;
      }
      if (payload?.event_type === "product_open") {
        scenario.productOpenCalls = Number(scenario.productOpenCalls || 0) + 1;
        scenario.productOpenPayload = payload;
      }
      return route.fulfill(
        json({ ok: true, recorded: true, deduped: false, event_id: 1 })
      );
    }
    if (path === "/marketplace/broadcasts") {
      scenario.legacyBroadcastCalls += 1;
      return route.fulfill(json({ items: [spotlightItem()] }));
    }
    return route.fulfill(json(genericPayload(path, scenario.identity)));
  });
}

async function openOwnerSpotlight(page) {
  const gate = page.locator('[data-public-shop-more=secondary]');
  if ((await gate.getAttribute('open')) === null) {
    const compactToggle = page.locator(
      'button[data-cta-id=shop-gallery.more.compact-toggle]'
    );
    if (await compactToggle.isVisible()) {
      await compactToggle.click();
      await page.waitForFunction(
        () =>
          document.querySelector('[data-public-shop-more=secondary]')?.hasAttribute('open'),
        null,
        { timeout: 15_000 }
      );
    }
  }
  if ((await gate.getAttribute('open')) !== null) {
    await page
      .locator('[data-existing-workflow-plus="spotlight"]')
      .waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByText('Owner saved Spotlight', { exact: true }).waitFor({
      state: 'visible',
      timeout: 15_000,
    });
    return;
  }
  const summary = page.locator('[data-public-shop-more="secondary"] > summary');
  await summary.waitFor({ state: "visible", timeout: 15_000 });
  if ((await page.locator('[data-public-shop-more="secondary"]').getAttribute("open")) === null) {
    await summary.click();
  }
  await page
    .locator('[data-existing-workflow-plus="spotlight"]')
    .waitFor({ state: "visible", timeout: 15_000 });
  await page.getByText("Owner saved Spotlight", { exact: true }).waitFor({
    state: "visible",
    timeout: 15_000,
  });
}

async function testOwnerReopenPreviewBackAndResume(browser, baseUrl) {
  const scenario = {
    identity: ownerGsnId,
    ownerState: "live",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 4,
  };
  const { context, page } = await newPage(browser, ownerGsnId);
  await installMocks(page, scenario);

  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.getByText("Your Spotlight · Live", { exact: true }).first().waitFor({
    state: "visible",
    timeout: 15_000,
  });
  await openOwnerSpotlight(page);
  const spotlightRail = page.locator("#public-shop-spotlight");
  await spotlightRail.scrollIntoViewIfNeeded();
  const spotlightShare = spotlightRail.locator(
    '[data-cta-id="shop-gallery.spotlight.owner-share"]'
  );
  if ((await spotlightShare.count()) === 0) {
    throw new Error(
      'Owner Spotlight lost its truthful Share action after reveal: ' +
        (await spotlightRail.innerText())
    );
  }
  await spotlightShare.waitFor({ state: "visible", timeout: 15_000 });
  const spotlightScreen = spotlightRail.locator('[data-spotlight-screen="true"]');
  const spotlightActionRow = spotlightRail.locator(
    '[data-spotlight-action-row="true"]'
  );
  const [railBounds, screenBounds, actionRowBounds, shareBounds] = await Promise.all([
    spotlightRail.boundingBox(),
    spotlightScreen.boundingBox(),
    spotlightActionRow.boundingBox(),
    spotlightShare.boundingBox(),
  ]);
  if ((await spotlightRail.getAttribute("data-spotlight-layout")) !== "unified-spotlight-stage") {
    throw new Error("Public Shop Spotlight lost the approved unified-stage layout marker.");
  }
  if (await spotlightRail.getByRole('button', { name: /WhatsApp/i }).count()) {
    throw new Error('Owner self-preview incorrectly offered the owner a self-contact action.');
  }
  if (
    !railBounds ||
    !screenBounds ||
    !actionRowBounds ||
    !shareBounds ||
    screenBounds.height < 510 ||
    screenBounds.height > 621 ||
    screenBounds.x < railBounds.x - 1 ||
    screenBounds.x + screenBounds.width > railBounds.x + railBounds.width + 1 ||
    Math.abs(actionRowBounds.y - (screenBounds.y + screenBounds.height)) > 1 ||
    actionRowBounds.x < railBounds.x - 1 ||
    actionRowBounds.x + actionRowBounds.width > railBounds.x + railBounds.width + 1 ||
    shareBounds.x < actionRowBounds.x - 1 ||
    shareBounds.x + shareBounds.width > actionRowBounds.x + actionRowBounds.width + 1
  ) {
    throw new Error(
      `Compact owner Spotlight geometry is invalid: ${JSON.stringify({
        railBounds,
        screenBounds,
        actionRowBounds,
        shareBounds,
      })}`
    );
  }
  await spotlightShare.waitFor({ state: "visible", timeout: 5_000 });  if (process.env.GSN_SPOTLIGHT_SCREENSHOT_PATH) {
    await spotlightRail.screenshot({
      path: process.env.GSN_SPOTLIGHT_SCREENSHOT_PATH,
    });
  }
  await openOwnerSpotlight(page);
  await page.waitForTimeout(1_200);
  if (scenario.qualifyCalls !== 0 || scenario.impressionCalls !== 0) {
    throw new Error(
      `Owner inspection counted exposure before another member appeared: qualify=${scenario.qualifyCalls}, impressions=${scenario.impressionCalls}`
    );
  }
  try {
    await page.getByText("Visitor eligible Spotlight", { exact: true }).waitFor({
      state: "visible",
      timeout: 18_000,
    });
  } catch {
    const geometry = await page.evaluate(() => {
      const gate = document.querySelector('[data-public-shop-more=secondary]');
      const rail = document.querySelector('#public-shop-spotlight');
      const describe = (element) => {
        if (!(element instanceof HTMLElement)) return null;
        const rect = element.getBoundingClientRect();
        return {
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
          width: rect.width,
          height: rect.height,
        };
      };
      return {
        visibility: document.visibilityState,
        viewportHeight: window.innerHeight,
        gate: describe(gate),
        rail: describe(rail),
      };
    });
    throw new Error(
      'Owner rotation did not reach the visitor item: canonical=' +
        scenario.canonicalCalls +
        ', disclosureOpen=' +
        (await page.locator('[data-public-shop-more=secondary]').getAttribute('open')) +
        ', geometry=' +
        JSON.stringify(geometry) +
        ', rail=' +
        (await spotlightRail.innerText())
    );
  }
  await revealSpotlightSurface(page);
  await page.waitForTimeout(1_400);
  if (scenario.qualifyCalls < 1 || scenario.impressionCalls < 1) {
    throw new Error(
      `Another member's Spotlight did not qualify normally: qualify=${scenario.qualifyCalls}, impressions=${scenario.impressionCalls}`
    );
  }
  for (const label of [
    "Community Spotlight 2",
    "Community Spotlight 3",
    "Community Spotlight 4",
  ]) {
    await page.getByText(label, { exact: true }).waitFor({
      state: "visible",
      timeout: 10_000,
    });
  }
  await page.waitForTimeout(1_400);
  if (scenario.canonicalCalls < 4 || scenario.qualifyCalls < 4) {
    throw new Error(
      `Just-in-time feed did not advance through four governed members: canonical=${scenario.canonicalCalls}, qualify=${scenario.qualifyCalls}`
    );
  }
  const firstVisibilityWindows = scenario.visibilityWindows.slice(0, 4);
  if (firstVisibilityWindows.join(',') !== '0,1,2,3') {
    throw new Error(
      'Governed Spotlight visibility windows did not advance in order: ' +
        JSON.stringify(firstVisibilityWindows)
    );
  }

  await page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByText("Your Spotlight · Live", { exact: true }).first().waitFor({
    state: "visible",
    timeout: 15_000,
  });

  await page.goto(
    `${baseUrl}/shop/${ownerGsnId}?owner_spotlight_preview=1#public-shop-spotlight`,
    { waitUntil: "domcontentloaded", timeout: 60_000 }
  );
  await page.getByText("Owner preview · Live", { exact: true }).first().waitFor({
    state: "visible",
    timeout: 15_000,
  });
  await page.waitForTimeout(300);
  if (Number(scenario.explicitPreviewCanonicalCalls || 0) !== 0) {
    throw new Error("Explicit owner Preview consumed another member's delivery opportunity.");
  }
  await page.goBack({ waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByText("Your Spotlight · Live", { exact: true }).first().waitFor({
    state: "visible",
    timeout: 15_000,
  });

  await page.evaluate(() => {
    let state = "hidden";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => state,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    state = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(1_200);

  if (scenario.canonicalCalls < 1 || scenario.legacyBroadcastCalls !== 0) {
    throw new Error(
      `Ordinary owner entry did not use the governed member feed cleanly: canonical=${scenario.canonicalCalls}, legacy=${scenario.legacyBroadcastCalls}`
    );
  }
  if (scenario.ownerStatusCalls < 4) {
    throw new Error(`Owner status was not revalidated across navigation/resume: ${scenario.ownerStatusCalls}`);
  }
  if (scenario.diaryCalls < 1) throw new Error("Shop Diary stopped loading independently.");
  await context.close();
  return scenario;
}

async function testDelayedOwnerAuthentication(browser, baseUrl) {
  const scenario = {
    identity: ownerGsnId,
    ownerState: "live",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
  };
  const { context, page } = await newPage(browser);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.locator('#public-shop-spotlight').waitFor({
    state: "attached",
    timeout: 15_000,
  });
  if (scenario.ownerStatusCalls !== 0) {
    throw new Error('Public Shop requested owner-only Spotlight status before delayed authentication completed.');
  }

  await page.evaluate((identity) => {
    localStorage.setItem("access_token", "synthetic-delayed-owner-token");
    localStorage.setItem("gmfn_current_id", identity);
    localStorage.setItem("gmfn_selected_clan_id", "8");
    window.dispatchEvent(new CustomEvent("GSN_AUTH_SESSION_CHANGED"));
  }, ownerGsnId);
  await page.getByText("Your Spotlight · Live", { exact: true }).first().waitFor({
    state: "visible",
    timeout: 15_000,
  });
  if (scenario.ownerStatusCalls < 1) {
    throw new Error("Delayed owner authentication did not load the owner status read.");
  }
  await context.close();
  return scenario;
}

async function testOwnerInspectionDoesNotReenterAfterRefresh(browser, baseUrl) {
  const scenario = {
    identity: ownerGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 3,
  };
  const { context, page } = await newPage(browser, ownerGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await page.getByText('Owner saved Spotlight', { exact: true }).waitFor({
    state: 'visible',
    timeout: 15_000,
  });
  await page.getByText('Visitor eligible Spotlight', { exact: true }).waitFor({
    state: 'visible',
    timeout: 15_000,
  });

  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const observations = await observeActiveSpotlight(page, 12_000);
  if (observations.some((entry) => entry.type === 'owner-preview')) {
    throw new Error(
      'Periodic refresh reinserted the owner inspection ahead of other members: ' +
        JSON.stringify(observations)
    );
  }
  if (!observations.some((entry) => entry.campaignId === '703')) {
    throw new Error(
      'Owner rotation did not continue to the next community placement after refresh: ' +
        JSON.stringify(observations)
    );
  }
  await context.close();
  return { ...scenario, observations };
}

async function testExpiredSpotlightSessionReturnsToSignIn(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: "live",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
    expiredSession: true,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await Promise.all([
    page.waitForURL(/\/login\?session=expired&force=1/, {
      timeout: 15_000,
    }),
    page
      .locator('[data-public-shop-more="secondary"]')
      .scrollIntoViewIfNeeded()
      .catch(() => undefined),
  ]);
  await page
    .getByText(
      "Your previous sign-in expired while GSN was closed. Sign in again to continue.",
      { exact: true }
    )
    .waitFor({ state: "visible", timeout: 15_000 });
  const storedSession = await page.evaluate(() => ({
    token: localStorage.getItem("access_token"),
    identity: localStorage.getItem("gmfn_current_id"),
    clan: localStorage.getItem("gmfn_selected_clan_id"),
  }));
  if (storedSession.token || storedSession.identity || storedSession.clan) {
    throw new Error(
      `Expired Public Shop session was not fully cleared: ${JSON.stringify(storedSession)}`
    );
  }
  if (scenario.canonicalCalls !== 1) {
    throw new Error(
      `Expired Public Shop session retried instead of ending once: ${scenario.canonicalCalls}`
    );
  }
  await context.close();
  return scenario;
}

async function testVisitorCannotForceOwnerPreview(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: "live",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(
    `${baseUrl}/shop/${ownerGsnId}?owner_spotlight_preview=1#public-shop-spotlight`,
    { waitUntil: "domcontentloaded", timeout: 60_000 }
  );
  await page.getByText("Visitor eligible Spotlight", { exact: true }).waitFor({
    state: "visible",
    timeout: 15_000,
  });
  await page.waitForTimeout(1_400);
  const body = await page.locator("body").innerText();
  if (body.includes("Owner saved Spotlight") || body.includes("Owner preview · Live")) {
    throw new Error("A visitor forced the owner inspection branch with a query flag.");
  }
  if (scenario.ownerStatusCalls !== 0 || scenario.canonicalCalls < 1) {
    throw new Error(
      `Visitor path was not canonical-only: ownerStatus=${scenario.ownerStatusCalls}, canonical=${scenario.canonicalCalls}`
    );
  }
  if (scenario.qualifyCalls < 1 || scenario.impressionCalls < 1) {
    throw new Error(
      `Visitor presentation did not retain qualifying exposure handling: qualify=${scenario.qualifyCalls}, impressions=${scenario.impressionCalls}`
    );
  }
  await context.close();
  return scenario;
}

async function testCanonicalIssuanceWaitsForVisibleSpotlightSurface(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(baseUrl + '/shop/' + ownerGsnId, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await page.waitForTimeout(700);
  if (scenario.canonicalCalls !== 0) {
    throw new Error(
      'Off-screen Spotlight consumed a presentation lease before its surface was visible: ' +
        scenario.canonicalCalls
    );
  }

  await page.locator('[data-public-shop-more=secondary]').scrollIntoViewIfNeeded();
  await page.getByText('Visitor eligible Spotlight', { exact: true }).waitFor({
    state: 'visible',
    timeout: 15_000,
  });
  await page.locator('#public-shop-spotlight').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1_400);
  if (scenario.canonicalCalls < 1 || scenario.qualifyCalls < 1) {
    throw new Error(
      'Visible Spotlight surface did not request and qualify normally: canonical=' +
        scenario.canonicalCalls +
        ', qualify=' +
        scenario.qualifyCalls
    );
  }
  await context.close();
  return scenario;
}

async function testMediaLessSpotlightNeverQualifies(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
    mediaUnavailable: true,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await page.getByText('Visitor eligible Spotlight', { exact: true }).waitFor({
    state: 'visible',
    timeout: 15_000,
  });
  await page.locator('#public-shop-spotlight').scrollIntoViewIfNeeded();
  await page
    .getByText('This Spotlight does not have ready media. GSN will not count this showing.', {
      exact: true,
    })
    .waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForTimeout(1_500);
  if (scenario.qualifyCalls !== 0 || scenario.impressionCalls !== 0) {
    throw new Error(
      `Media-less Spotlight counted exposure: qualify=${scenario.qualifyCalls}, impressions=${scenario.impressionCalls}`
    );
  }
  await context.close();
  return scenario;
}

async function testSpotlightSoundPersistsAcrossRotation(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 3,
    videoMediaPattern: ['video', 'image', 'video'],
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  const spotlightRail = page.locator('#public-shop-spotlight');
  await page.getByText('Visitor eligible Spotlight', { exact: true }).waitFor({
    state: 'visible',
    timeout: 15_000,
  });
  await spotlightRail
    .getByRole('button', { name: 'Turn video sound on' })
    .tap();
  await spotlightRail
    .getByRole('button', { name: 'Turn video sound off' })
    .waitFor({ state: 'visible', timeout: 10_000 });
  const activeVideo = spotlightRail.locator('video').first();
  const firstVideoSource = await activeVideo.getAttribute('src');
  await activeVideo.evaluate((video) => {
    video.dataset.gsnSoundGestureElement = 'retained';
  });
  await page.getByText('Community Spotlight 2', { exact: true }).waitFor({
    state: 'visible',
    // The sound tap intentionally pauses rotation for eight seconds before
    // the governed video dwell resumes.
    timeout: 25_000,
  });
  await page.getByText('Community Spotlight 3', { exact: true }).waitFor({
    state: 'visible',
    timeout: 20_000,
  });
  await spotlightRail
    .getByRole('button', { name: 'Turn video sound off' })
    .waitFor({ state: 'visible', timeout: 10_000 });
  const rotatedVideoState = await spotlightRail.locator('video').first().evaluate((video) => ({
    muted: video.muted,
    volume: video.volume,
    source: video.getAttribute('src'),
    soundGestureElement: video.dataset.gsnSoundGestureElement,
  }));
  if (
    !firstVideoSource ||
    !rotatedVideoState.source ||
    firstVideoSource === rotatedVideoState.source
  ) {
    throw new Error(
      `Spotlight sound test did not observe a real media rotation: ${JSON.stringify({ firstVideoSource, rotatedVideoState })}`
    );
  }
  if (rotatedVideoState.soundGestureElement !== 'retained') {
    throw new Error(
      `Spotlight replaced the sound-authorized media element during rotation: ${JSON.stringify(rotatedVideoState)}`
    );
  }
  if (rotatedVideoState.muted || rotatedVideoState.volume <= 0) {
    throw new Error(
      `Spotlight sound did not persist across video rotation: ${JSON.stringify(rotatedVideoState)}`
    );
  }
  await spotlightRail
    .getByRole('button', { name: 'Turn video sound off' })
    .tap();
  await spotlightRail
    .getByRole('button', { name: 'Turn video sound on' })
    .waitFor({ state: 'visible', timeout: 10_000 });
  await context.close();
  return scenario;
}

async function waitForSpotlightDiagnostic(page, kind, dwellMs) {
  await page.waitForFunction(
    ({ expectedKind, expectedDwell }) => {
      const rail = document.querySelector('#public-shop-spotlight');
      return (
        rail?.getAttribute('data-spotlight-media-kind') === expectedKind &&
        Number(rail?.getAttribute('data-spotlight-dwell-ms') || 0) ===
          expectedDwell
      );
    },
    { expectedKind: kind, expectedDwell: dwellMs },
    { timeout: 15_000 }
  );
}

async function testVideoPosterDoesNotStartDwellBeforeVideoReady(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
    videoMedia: true,
    videoDurations: [12],
    videoResponseDelayMs: 1_500,
    presentationExpiresInMs: 45_000,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await page.getByText('Visitor eligible Spotlight', { exact: true }).waitFor({
    state: 'visible',
    timeout: 15_000,
  });
  const rail = page.locator('#public-shop-spotlight');
  await page.waitForTimeout(500);
  const pendingState = await rail.evaluate((element) => ({
    kind: element.getAttribute('data-spotlight-media-kind'),
    dwell: element.getAttribute('data-spotlight-dwell-ms'),
  }));
  if (pendingState.kind !== 'pending' || pendingState.dwell !== null) {
    throw new Error(
      `Poster opened the video dwell gate before video readiness: ${JSON.stringify(pendingState)}`
    );
  }
  if (scenario.qualifyCalls !== 0 || scenario.impressionCalls !== 0) {
    throw new Error('Delayed video qualified while only its poster was available.');
  }
  await waitForSpotlightDiagnostic(page, 'video', 12_000);
  await page.waitForTimeout(2_500);
  if (scenario.qualifyCalls !== 1 || scenario.impressionCalls !== 1) {
    throw new Error(
      `Ready delayed video did not qualify exactly once: ${JSON.stringify(scenario)}`
    );
  }
  await context.close();
  return scenario;
}

async function testFailedVideoUsesFiveSecondImageFallback(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
    videoFailurePattern: [true],
    presentationExpiresInMs: 45_000,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await waitForSpotlightDiagnostic(page, 'image', 5_000);
  await page
    .getByText('Video could not play here. Showing the cover for now.', {
      exact: true,
    })
    .waitFor({ state: 'visible', timeout: 15_000 });
  await context.close();
  return scenario;
}

async function testMediaAwareSpotlightDwell(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 6,
    videoMediaPattern: ['image', 'image', 'video', 'video', 'video', 'image'],
    videoDurations: [null, null, 7, 9, 12, null],
    presentationExpiresInMs: 45_000,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);

  const cases = [
    { label: 'Visitor eligible Spotlight', next: 'Community Spotlight 2', campaignId: 702, nextCampaignId: 703, kind: 'image', dwell: 5_000 },
    { label: 'Community Spotlight 2', next: 'Community Spotlight 3', campaignId: 703, nextCampaignId: 704, kind: 'image', dwell: 5_000 },
    { label: 'Community Spotlight 3', next: 'Community Spotlight 4', campaignId: 704, nextCampaignId: 705, kind: 'video', dwell: 8_000 },
    { label: 'Community Spotlight 4', next: 'Community Spotlight 5', campaignId: 705, nextCampaignId: 706, kind: 'video', dwell: 9_000 },
    { label: 'Community Spotlight 5', next: 'Community Spotlight 6', campaignId: 706, nextCampaignId: 707, kind: 'video', dwell: 12_000 },
  ];
  for (const dwellCase of cases) {
    await page.waitForFunction(
      (campaignId) =>
        document.querySelector('#public-shop-spotlight')?.getAttribute('data-spotlight-campaign-id') === String(campaignId),
      dwellCase.campaignId,
      { timeout: 15_000 }
    );
    try {
      await waitForSpotlightDiagnostic(page, dwellCase.kind, dwellCase.dwell);
    } catch (error) {
      const diagnostic = await page.locator('#public-shop-spotlight').evaluate((element) => ({
        label: element.querySelector('[data-spotlight-information-title=true]')?.textContent?.trim() || '',
        mediaKind: element.getAttribute('data-spotlight-media-kind'),
        dwellMs: element.getAttribute('data-spotlight-dwell-ms'),
        media: [...element.querySelectorAll('video')].map((video) => ({
          src: video.getAttribute('src'),
          duration: video.duration,
          readyState: video.readyState,
        })),
      }));
      throw new Error(`Spotlight media diagnostic did not settle for ${dwellCase.label}: ${JSON.stringify({ dwellCase, diagnostic, cause: String(error) })}`);
    }
    const startedAt = Date.now();
    try {
      await page.waitForFunction(
        (campaignId) =>
          document.querySelector('#public-shop-spotlight')?.getAttribute('data-spotlight-campaign-id') === String(campaignId),
        dwellCase.nextCampaignId,
        { timeout: dwellCase.dwell + 5_000 }
      );
    } catch (error) {
      const diagnostic = await page
        .locator('#public-shop-spotlight')
        .evaluate((element) => ({
          campaignId: element.getAttribute('data-spotlight-campaign-id'),
          presentationType: element.getAttribute('data-spotlight-presentation-type'),
          mediaKind: element.getAttribute('data-spotlight-media-kind'),
          dwellMs: element.getAttribute('data-spotlight-dwell-ms'),
          nextMediaStatus: element.getAttribute('data-spotlight-next-media-status'),
          queueSize: element.getAttribute('data-spotlight-queue-size'),
          text: element.textContent,
          rect: element.getBoundingClientRect().toJSON(),
          viewportHeight: window.innerHeight,
          documentVisibility: document.visibilityState,
          activeElement: document.activeElement?.outerHTML?.slice(0, 240),
          media: [...element.querySelectorAll('img, video')].map((media) => ({
            tag: media.tagName,
            src: media.getAttribute('src'),
            complete: 'complete' in media ? media.complete : undefined,
            naturalWidth: 'naturalWidth' in media ? media.naturalWidth : undefined,
            readyState: 'readyState' in media ? media.readyState : undefined,
            display: getComputedStyle(media).display,
            opacity: getComputedStyle(media.parentElement || media).opacity,
          })),
        }));
      throw new Error(
        `${dwellCase.label} did not advance to ${dwellCase.next}: ${JSON.stringify({ diagnostic, scenario, cause: String(error) })}`
      );
    }
    const elapsedMs = Date.now() - startedAt;
    if (elapsedMs < dwellCase.dwell - 500) {
      throw new Error(
        `${dwellCase.label} advanced too early: expected ${dwellCase.dwell}ms, observed ${elapsedMs}ms.`
      );
    }
  }
  await waitForSpotlightDiagnostic(page, 'image', 5_000);
  if (new Set(scenario.visibilityWindows).size < 3) {
    throw new Error(
      `Media-aware rotation did not advance governed windows: ${JSON.stringify(scenario.visibilityWindows)}`
    );
  }
  await context.close();
  return scenario;
}

async function testSpotlightFullscreenAndCover(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  const rail = page.locator('#public-shop-spotlight');
  await page.getByText('Visitor eligible Spotlight', { exact: true }).waitFor({
    state: 'visible',
    timeout: 15_000,
  });
  const image = rail.locator('[data-spotlight-media-frame="true"] img:visible, [data-spotlight-media-frame="true"] video:visible').first();
  if ((await image.evaluate((element) => getComputedStyle(element).objectFit)) !== 'cover') {
    throw new Error('Spotlight did not fill the phone media screen with controlled cover fitting.');
  }
  const compactBounds = await rail.locator('[data-spotlight-screen="true"]').boundingBox();
  await rail.getByRole('button', { name: 'Open full-screen Spotlight' }).tap();
  await page.waitForFunction(() =>
    document.querySelector('#public-shop-spotlight')?.getAttribute('data-spotlight-immersive') === 'true'
  );
  const immersiveBounds = await rail.locator('[data-spotlight-screen="true"]').boundingBox();
  const immersiveGeometry = await rail.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const mediaFrame = element.querySelector('[data-spotlight-media-frame="true"]');
    const actionRow = element.querySelector('[data-spotlight-action-row="true"]');
    return {
      left: bounds.left,
      top: bounds.top,
      right: bounds.right,
      bottom: bounds.bottom,
      width: bounds.width,
      height: bounds.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      mediaFrameBackground: mediaFrame
        ? getComputedStyle(mediaFrame).backgroundColor
        : '',
      actionRowPosition: actionRow
        ? getComputedStyle(actionRow).position
        : '',
    };
  });
  if (
    !compactBounds ||
    !immersiveBounds ||
    immersiveBounds.height <= compactBounds.height ||
    Math.abs(immersiveGeometry.left) > 1 ||
    Math.abs(immersiveGeometry.top) > 1 ||
    Math.abs(immersiveGeometry.right - immersiveGeometry.viewportWidth) > 1 ||
    Math.abs(immersiveGeometry.bottom - immersiveGeometry.viewportHeight) > 1 ||
    Math.abs(immersiveBounds.x) > 1 ||
    Math.abs(immersiveBounds.y) > 1 ||
    Math.abs(immersiveBounds.width - immersiveGeometry.viewportWidth) > 1 ||
    Math.abs(immersiveBounds.height - immersiveGeometry.viewportHeight) > 1 ||
    immersiveGeometry.mediaFrameBackground !== 'rgb(0, 0, 0)' ||
    immersiveGeometry.actionRowPosition !== 'absolute'
  ) {
    throw new Error(
      'Spotlight full-screen geometry is invalid: ' +
        JSON.stringify({ compactBounds, immersiveBounds, immersiveGeometry })
    );
  }
  await page.waitForTimeout(400);
  await rail.getByRole('button', { name: 'Close full-screen Spotlight' }).tap();
  await page.waitForFunction(() =>
    document.querySelector('#public-shop-spotlight')?.getAttribute('data-spotlight-immersive') === 'false'
  );
  await context.close();
  return scenario;
}

async function testSpotlightPrivacyOnBackground(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 2,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await page.waitForFunction(
    () =>
      document.querySelector('#public-shop-spotlight')?.getAttribute('data-spotlight-campaign-id') === '702',
    undefined,
    { timeout: 15_000 }
  );
  const beforeBackground = {
    qualifyCalls: scenario.qualifyCalls,
    impressionCalls: scenario.impressionCalls,
  };
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.locator('[data-gsn-background-session-cover="active"]').waitFor({
    state: 'visible',
    timeout: 5_000,
  });
  await page.waitForTimeout(1_200);
  if (
    scenario.qualifyCalls !== beforeBackground.qualifyCalls ||
    scenario.impressionCalls !== beforeBackground.impressionCalls
  ) {
    throw new Error('Spotlight counted hidden exposure after the privacy guard closed the session.');
  }
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.locator('[data-gsn-background-session-cover="active"]').waitFor({
    state: 'detached',
    timeout: 5_000,
  });
  if (!new URL(page.url()).pathname.startsWith('/shop/')) {
    throw new Error(`Short background return left the exact Shop route: ${page.url()}`);
  }
  const retainedSession = await page.evaluate(() => localStorage.getItem('access_token'));
  if (!retainedSession) {
    throw new Error('Short background return cleared the stored session before the grace period.');
  }
  if (
    scenario.qualifyCalls !== beforeBackground.qualifyCalls ||
    scenario.impressionCalls !== beforeBackground.impressionCalls
  ) {
    throw new Error('Spotlight counted exposure while returning through the privacy cover.');
  }
  await context.close();
  return scenario;
}
async function testSpotlightPhoneWidths(browser, baseUrl) {
  const widths = [360, 390, 430];
  const results = [];
  for (const width of widths) {
    const scenario = {
      identity: visitorGsnId,
      ownerState: 'live',
      ownerStatusCalls: 0,
      canonicalCalls: 0,
      legacyBroadcastCalls: 0,
      qualifyCalls: 0,
      impressionCalls: 0,
      diaryCalls: 0,
      streamLimit: 1,
    };
    const { context, page } = await newPage(
      browser,
      visitorGsnId,
      { width, height: width === 360 ? 780 : width === 390 ? 844 : 932 }
    );
    await installMocks(page, scenario);
    await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    });
    await revealSpotlightSurface(page);
    await page.getByText('Visitor eligible Spotlight', { exact: true }).waitFor({
      state: 'visible',
      timeout: 15_000,
    });
    const geometry = await page.locator('#public-shop-spotlight').evaluate((rail) => {
      const image = Array.from(
        rail.querySelectorAll(
          '[data-spotlight-media-frame="true"] img, [data-spotlight-media-frame="true"] video'
        )
      ).find((candidate) => {
        const style = getComputedStyle(candidate);
        const bounds = candidate.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          bounds.width > 0 &&
          bounds.height > 0
        );
      });
      const railBounds = rail.getBoundingClientRect();
      const mediaFrame = rail.querySelector('[data-spotlight-media-frame="true"]');
      return {
        railLeft: railBounds.left,
        railRight: railBounds.right,
        railWidth: railBounds.width,
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        objectFit: image ? getComputedStyle(image).objectFit : '',
        mediaFrameBackground: mediaFrame
          ? getComputedStyle(mediaFrame).backgroundColor
          : '',
      };
    });
    const expectedMobileGutter = 8;
    if (
      Math.abs(geometry.railLeft - expectedMobileGutter) > 1 ||
      Math.abs(geometry.railRight - (geometry.viewportWidth - expectedMobileGutter)) > 1 ||
      Math.abs(geometry.railWidth - (geometry.viewportWidth - expectedMobileGutter * 2)) > 1 ||
      geometry.documentWidth > geometry.viewportWidth + 1 ||
      geometry.objectFit !== 'cover' ||
      geometry.mediaFrameBackground !== 'rgb(0, 0, 0)'
    ) {
      throw new Error(`Spotlight phone-width geometry failed at ${width}px: ${JSON.stringify(geometry)}`);
    }
    results.push({ width, ...geometry });
    await context.close();
  }
  return { widths: results };
}
async function testProductMediaRequiresVisibleDwell(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: "live",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    productOpenCalls: 0,
    productOpenPayload: null,
    diaryCalls: 0,
    streamLimit: 1,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });

  const card = page.locator('[data-product-media-attention-id="1"]');
  await card.waitFor({ state: "visible", timeout: 15_000 });
  await card.scrollIntoViewIfNeeded();
  await card.getByRole("button", { name: /Open Independent Shop Diary product/i }).click();
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  if (scenario.productOpenCalls !== 0) {
    throw new Error("Product media counted immediately on open before visible dwell.");
  }
  await page.waitForTimeout(1_100);
  if (scenario.productOpenCalls !== 1) {
    throw new Error(
      `Product media did not count exactly once after visible dwell: ${scenario.productOpenCalls}`
    );
  }
  const payload = scenario.productOpenPayload || {};
  if (
    Number(payload.visible_ms || 0) < 1000 ||
    Number(payload.visible_ratio || 0) < 0.6 ||
    payload.document_visible !== true
  ) {
    throw new Error(
      `Product media visibility evidence was incomplete: ${JSON.stringify(payload)}`
    );
  }
  await context.close();
  return scenario;
}

async function testExpiredOwnerContentFailsClosed(browser, baseUrl) {
  const scenario = {
    identity: ownerGsnId,
    ownerState: "expired",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
  };
  const { context, page } = await newPage(browser, ownerGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}?owner_spotlight_preview=1`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.getByText("Owner preview · Expired", { exact: true }).first().waitFor({
    state: "visible",
    timeout: 15_000,
  });
  const body = await page.locator("body").innerText();
  if (body.includes("Owner saved Spotlight")) {
    throw new Error("Expired owner content was replayed from the public-shop cache/feed.");
  }
  const expiredRail = page.locator("#public-shop-spotlight");
  if (
    (await expiredRail.locator('[data-cta-id="shop-gallery.spotlight.primary-commercial-action"]').count()) !== 0
  ) {
    throw new Error("Expired Spotlight kept an actionable commercial destination.");
  }
  if ((await expiredRail.locator('img[alt="Owner Visibility Shop"]').count()) !== 0) {
    throw new Error("Expired Spotlight reused the shop hero as if it were live campaign media.");
  }
  await context.close();
  return scenario;
}

async function testCanonicalReplayKeepsCommunityRotationWithoutDoubleCounting(
  browser,
  baseUrl
) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: "live",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 3,
    replayAfterStream: true,
    replayResponses: 0,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);

  const waitForSpotlight = async (campaignId, presentationType) => {
    try {
      await page.waitForFunction(
        ({ expectedCampaignId, expectedPresentationType }) => {
          const rail = document.querySelector('#public-shop-spotlight');
          return (
            rail?.getAttribute('data-spotlight-campaign-id') === expectedCampaignId &&
            rail?.getAttribute('data-spotlight-presentation-type') === expectedPresentationType
          );
        },
        {
          expectedCampaignId: String(campaignId),
          expectedPresentationType: presentationType,
        },
        { timeout: 20_000 }
      );
    } catch (error) {
      const diagnostic = await page.locator('#public-shop-spotlight').evaluate((rail) => ({
        campaignId: rail.getAttribute('data-spotlight-campaign-id'),
        presentationType: rail.getAttribute('data-spotlight-presentation-type'),
        transition: rail.getAttribute('data-spotlight-transition'),
        queueSize: rail.getAttribute('data-spotlight-queue-size'),
        text: rail.textContent,
      }));
      throw new Error(`Replay did not reach campaign ${campaignId}/${presentationType}: ${JSON.stringify({ diagnostic, scenario, cause: String(error) })}`);
    }
    return Date.now();
  };
  const assertReadableDwell = (fromLabel, fromTime, toLabel, toTime) => {
    const dwellMs = toTime - fromTime;
    if (dwellMs < 4_500) {
      throw new Error(
        "Spotlight rotated too quickly from " +
          fromLabel +
          " to " +
          toLabel +
          ": " +
          dwellMs +
          "ms"
      );
    }
  };

  const firstVisibleAt = await waitForSpotlight(702, "fresh");
  await page.evaluate(() => {
    window.open = () => null;
  });
  await page.locator("#public-shop-spotlight").dispatchEvent('pointerdown');
  const secondVisibleAt = await waitForSpotlight(703, "fresh");
  assertReadableDwell(
    "Visitor eligible Spotlight",
    firstVisibleAt,
    "Community Spotlight 2",
    secondVisibleAt
  );
  if (secondVisibleAt - firstVisibleAt > 14_000) {
    throw new Error(
      "Touch-focused Spotlight interaction paused rotation beyond the bounded interaction window."
    );
  }
  const thirdVisibleAt = await waitForSpotlight(704, "fresh");
  assertReadableDwell(
    "Community Spotlight 2",
    secondVisibleAt,
    "Community Spotlight 3",
    thirdVisibleAt
  );
  const firstReplayAt = await waitForSpotlight(702, "replay");
  assertReadableDwell(
    "Community Spotlight 3",
    thirdVisibleAt,
    "Visitor eligible Spotlight",
    firstReplayAt
  );

  const qualifiedBeforeReplayRotation = scenario.qualifyCalls;
  const impressionsBeforeReplayRotation = scenario.impressionCalls;
  const secondReplayAt = await waitForSpotlight(703, "replay");
  assertReadableDwell(
    "Visitor eligible Spotlight",
    firstReplayAt,
    "Community Spotlight 2",
    secondReplayAt
  );

  if (scenario.replayResponses < 1 || scenario.canonicalCalls < 4) {
    throw new Error(
      `Canonical replay was not requested after fresh delivery stopped: calls=${scenario.canonicalCalls}, replay=${scenario.replayResponses}`
    );
  }
  if (
    scenario.qualifyCalls !== qualifiedBeforeReplayRotation ||
    scenario.impressionCalls !== impressionsBeforeReplayRotation
  ) {
    throw new Error(
      `Canonical replay double-counted visibility: qualify=${scenario.qualifyCalls}/${qualifiedBeforeReplayRotation}, impressions=${scenario.impressionCalls}/${impressionsBeforeReplayRotation}`
    );
  }
  await context.close();
  return scenario;
}

async function testFreshLeaseWinsOverWeightedReplay(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: "live",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
    includePaidReplay: true,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await page.getByText("Visitor eligible Spotlight", { exact: true }).waitFor({
    state: "visible",
    timeout: 15_000,
  });
  const initialText = await page.locator("#public-shop-spotlight").innerText();
  if (initialText.includes("Older paid replay")) {
    throw new Error("A weighted replay displaced the newly issued fresh presentation.");
  }
  await context.close();
  return scenario;
}

async function testRejectedQualificationRetriesBeforeAttention(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: "live",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    qualifyFailuresRemaining: 1,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await page.waitForFunction(
    () => document.querySelector('[data-spotlight-canonical="true"]') !== null,
    null,
    { timeout: 15_000 }
  );
  await page.waitForTimeout(3_800);
  if (scenario.qualifyCalls < 2 || scenario.impressionCalls !== 1) {
    throw new Error(
      `Rejected qualification did not retry exactly before attention: qualify=${scenario.qualifyCalls}, impressions=${scenario.impressionCalls}`
    );
  }
  await context.close();
  return scenario;
}

async function testCanonicalRefreshFailureClearsConsumedSpotlight(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    canonicalFailureAfterCalls: 1,
    canonicalFailuresRemaining: 3,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await page.getByText('Visitor eligible Spotlight', { exact: true }).waitFor({
    state: 'visible',
    timeout: 15_000,
  });
  await page.waitForTimeout(13_000);
  const retainedCampaignId = await page
    .locator('#public-shop-spotlight')
    .getAttribute('data-spotlight-campaign-id');
  if (retainedCampaignId !== '702') {
    throw new Error(`A transient refresh outage erased a still-current presentation (campaign=${retainedCampaignId}).`);
  }
  await page.waitForFunction(
    () =>
      document.querySelector('#public-shop-spotlight')?.getAttribute('data-spotlight-campaign-id') !== '702',
    undefined,
    { timeout: 20_000 }
  );
  const neutralBridge = page.locator('[data-spotlight-transition-bridge="neutral"]');
  await neutralBridge.getByText('No other Spotlight is ready', { exact: false }).waitFor({
    state: 'visible',
    timeout: 5_000,
  });
  const bridgeLayout = await neutralBridge.evaluate((element) => {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const parent = element.parentElement?.getBoundingClientRect();
    return {
      height: rect.height,
      parentHeight: parent?.height || 0,
      pointerEvents: style.pointerEvents,
      top: rect.top - (parent?.top || 0),
    };
  });
  if (
    bridgeLayout.pointerEvents !== 'none' ||
    bridgeLayout.height >= bridgeLayout.parentHeight * 0.5 ||
    bridgeLayout.top > bridgeLayout.parentHeight * 0.25
  ) {
    throw new Error('The unavailable Spotlight status must remain a small non-blocking strip, not cover the media stage.');
  }
  if (scenario.canonicalCalls !== 6 || scenario.canonicalFailuresRemaining !== 0) {
    throw new Error(
      `Canonical refresh retry was not bounded: calls=${scenario.canonicalCalls}, remaining=${scenario.canonicalFailuresRemaining}`
    );
  }
  if (scenario.qualifyCalls !== 1 || scenario.impressionCalls !== 1) {
    throw new Error(
      `Refresh retry changed impression accounting: qualify=${scenario.qualifyCalls}, impressions=${scenario.impressionCalls}`
    );
  }
  await context.close();
  return scenario;
}

async function testDuplicateCanonicalRefillUsesCooldown(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: 'live',
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
    repeatLastCanonicalAfterStream: true,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await page.getByText('Visitor eligible Spotlight', { exact: true }).waitFor({
    state: 'visible',
    timeout: 15_000,
  });
  await page.waitForTimeout(8_000);
  const cooldownState = await page.locator('#public-shop-spotlight').evaluate((rail) => ({
    campaignId: rail.getAttribute('data-spotlight-campaign-id'),
    transition: rail.getAttribute('data-spotlight-transition'),
  }));
  if (cooldownState.campaignId !== '702' || cooldownState.transition !== 'holding') {
    throw new Error(
      `Duplicate-refill cooldown did not retain the still-authorised frame without replay: ${JSON.stringify(cooldownState)}`
    );
  }
  if (scenario.canonicalCalls !== 2) {
    throw new Error(
      `Duplicate canonical refill bypassed cooldown: calls=${scenario.canonicalCalls}`
    );
  }
  if (scenario.qualifyCalls !== 1 || scenario.impressionCalls !== 1) {
    throw new Error(
      `Duplicate refill changed impression accounting: qualify=${scenario.qualifyCalls}, impressions=${scenario.impressionCalls}`
    );
  }
  await context.close();
  return scenario;
}

async function testPresentationExpiryRemovesContact(browser, baseUrl) {
  const scenario = {
    identity: visitorGsnId,
    ownerState: "live",
    ownerStatusCalls: 0,
    canonicalCalls: 0,
    legacyBroadcastCalls: 0,
    qualifyCalls: 0,
    impressionCalls: 0,
    diaryCalls: 0,
    streamLimit: 1,
    presentationExpiresInMs: 6_000,
  };
  const { context, page } = await newPage(browser, visitorGsnId);
  await installMocks(page, scenario);
  await page.goto(`${baseUrl}/shop/${ownerGsnId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await revealSpotlightSurface(page);
  await page.getByText("Visitor eligible Spotlight", { exact: true }).waitFor({
    state: "visible",
    timeout: 15_000,
  });
  await page.waitForTimeout(7_000);
  if (await page.getByText("Visitor eligible Spotlight", { exact: true }).count()) {
    throw new Error("Expired canonical presentation remained visible after its server deadline.");
  }
  if (
    await page
      .locator("#public-shop-spotlight")
      .locator('[data-cta-id="shop-gallery.spotlight.primary-commercial-action"]')
      .count()
  ) {
    throw new Error("Expired canonical presentation retained a commercial action.");
  }
  await context.close();
  return scenario;
}

const server = await createServer({
  root: frontendRoot,
  logLevel: "silent",
  server: { host: "127.0.0.1", port: 5201, strictPort: true },
});
await server.listen();
const baseUrl = server.resolvedUrls.local[0].replace(/\/+$/, "");
const browser = await chromium.launch({ headless: true });

try {
  const smokeCases = {
    ownerReopen: testOwnerReopenPreviewBackAndResume,
    delayedOwnerAuth: testDelayedOwnerAuthentication,
    ownerRefreshFairness: testOwnerInspectionDoesNotReenterAfterRefresh,
    expiredSession: testExpiredSpotlightSessionReturnsToSignIn,
    visitorPreviewBoundary: testVisitorCannotForceOwnerPreview,
    visibleIssuance: testCanonicalIssuanceWaitsForVisibleSpotlightSurface,
    mediaLess: testMediaLessSpotlightNeverQualifies,
    delayedVideoReadiness: testVideoPosterDoesNotStartDwellBeforeVideoReady,
    failedVideoFallback: testFailedVideoUsesFiveSecondImageFallback,
    mediaAwareDwell: testMediaAwareSpotlightDwell,
    fullscreenCover: testSpotlightFullscreenAndCover,
    backgroundForeground: testSpotlightPrivacyOnBackground,
    phoneWidths: testSpotlightPhoneWidths,
    soundPersistence: testSpotlightSoundPersistsAcrossRotation,
    productVisibleDwell: testProductMediaRequiresVisibleDwell,
    expiredOwnerContent: testExpiredOwnerContentFailsClosed,
    replayAccounting: testCanonicalReplayKeepsCommunityRotationWithoutDoubleCounting,
    freshLeasePriority: testFreshLeaseWinsOverWeightedReplay,
    qualificationRetry: testRejectedQualificationRetriesBeforeAttention,
    refreshFailure: testCanonicalRefreshFailureClearsConsumedSpotlight,
    duplicateRefillCooldown: testDuplicateCanonicalRefillUsesCooldown,
    presentationExpiry: testPresentationExpiryRemovesContact,
  };
  const requestedCase = String(process.env.GSN_SPOTLIGHT_SMOKE_CASE || '').trim();
  const selectedCases = requestedCase
    ? [[requestedCase, smokeCases[requestedCase]]]
    : Object.entries(smokeCases);
  if (selectedCases.some(([, testCase]) => typeof testCase !== 'function')) {
    throw new Error(`Unknown GSN_SPOTLIGHT_SMOKE_CASE: ${requestedCase}`);
  }
  const results = [];
  for (const [, testCase] of selectedCases) {
    results.push(await testCase(browser, baseUrl));
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        environment: "local Vite + mocked synthetic API",
        results,
      },
      null,
      2
    )
  );
} finally {
  await browser.close();
  await server.close();
}
