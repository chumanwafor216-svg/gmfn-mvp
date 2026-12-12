/* global console, process, URL, localStorage, document, window, HTMLDetailsElement, getComputedStyle */

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const screenshotDir = join(frontendRoot, "screenshots");
mkdirSync(screenshotDir, { recursive: true });

function json(body, status = 200) {
  return {
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  };
}

async function installApiMocks(page, baseURL, captured) {
  const me = {
    id: 216,
    user_id: 216,
    display_name: "Nwafor Chuma",
    name: "Nwafor Chuma",
    gmfn_id: "GMFN-U-63655DE6",
    gsn_id: "GMFN-U-63655DE6",
    role: "owner",
  };
  const clan = {
    id: 8,
    clan_id: 8,
    name: "Builders Community",
    display_name: "Builders Community",
    community_name: "Builders Community",
    marketplace_name: "Builders Community Marketplace",
    description: "A trusted community marketplace.",
    marketplace_description: "A trusted community marketplace.",
    community_code: "GSN-C-000008",
    clan_code: "GSN-C-000008",
    gmfn_id: "GSN-C-000008",
    role: "owner",
    membership_role: "owner",
    member_count: 2,
    public_shop_count: 0,
  };
  const members = [
    {
      id: 216,
      user_id: 216,
      display_name: "Nwafor Chuma",
      name: "Nwafor Chuma",
      gmfn_id: "GMFN-U-63655DE6",
      role: "owner",
    },
    {
      id: 217,
      user_id: 217,
      display_name: "Chikadili Nwafor",
      name: "Chikadili Nwafor",
      gmfn_id: "GMFN-U-52BAB992",
      role: "member",
      marketplace_shop: {
        id: 801,
        owner_user_id: 217,
        clan_id: 8,
        name: "Chikadili Shop",
        description: "A community shop",
        is_active: true,
      },
    },
    {
      id: 223,
      user_id: 223,
      display_name: "Tail Shop Member",
      name: "Tail Shop Member",
      gmfn_id: "GMFN-U-TAILSHOP",
      role: "member",
      marketplace_shop: {
        id: 807,
        owner_user_id: 223,
        clan_id: 8,
        name: "Tail Shop",
        description: "A shop beyond the first directory page",
        is_active: true,
      },
    },
    {
      id: 270,
      user_id: 270,
      display_name: "Fifty-first Shop Member",
      name: "Fifty-first Shop Member",
      gmfn_id: "GMFN-U-FIFTYFIRST",
      role: "member",
      marketplace_shop: {
        id: 851,
        owner_user_id: 270,
        clan_id: 8,
        name: "Fifty-first Shop",
        description: "A shop beyond the fiftieth directory position",
        is_active: true,
      },
    },
  ];
  const directoryItems = Array.from({ length: 51 }, (_, index) => ({
    id: 801 + index,
    clan_id: 8,
    owner_user_id: index === 6 ? 223 : index === 50 ? 270 : 216 + index,
    owner_name:
      index === 6
        ? "Tail Shop Member"
        : index === 50
          ? "Fifty-first Shop Member"
          : "Shop owner " + (index + 1),
    gmfn_id:
      index === 6
        ? "GMFN-U-TAILSHOP"
        : index === 50
          ? "GMFN-U-FIFTYFIRST"
          : "GMFN-U-SHOP" + (index + 1),
    shop_name:
      index === 6
        ? "Tail Shop"
        : index === 50
          ? "Fifty-first Shop"
          : "Community Shop " + (index + 1),
    visibility_mode: "community_visible",
    is_active: true,
    offer_count: 1,
  }));

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, "");

    if (path === "/auth/me") return route.fulfill(json(me));
    if (path === "/clans/me") return route.fulfill(json([clan]));
    if (path === "/clans/8/members") return route.fulfill(json(members));
    if (path === "/community-domains/my") return route.fulfill(json({ items: [] }));
    if (path === "/clans/8/invite-link") {
      return route.fulfill(
        json({ invite_url: baseURL + "/join/BUILDERS8", code: "BUILDERS8" })
      );
    }
    if (path === "/clans/8/member-verifications" && request.method() === "POST") {
      captured.recordPayload = request.postDataJSON();
      return route.fulfill(
        json({
          message: "Member witness confirmation recorded.",
          subject_user_id: 217,
          verification_count: 1,
          items: [],
        })
      );
    }
    if (/^\/marketplace\/shops\/mine/.test(path)) {
      return route.fulfill(json({ shop: null, products: [] }));
    }
    if (path === "/marketplace/shops/directory") {
      return route.fulfill(
        json({
          items: directoryItems.slice(
            0,
            Math.min(6, Math.max(1, Number(url.searchParams.get("limit") || 20)))
          ),
          total: directoryItems.length,
          limit: Math.min(6, Math.max(1, Number(url.searchParams.get("limit") || 20))),
          has_more:
            Math.min(6, Number(url.searchParams.get("limit") || 20)) < directoryItems.length,
          next_cursor: null,
          clan_id: 8,
          scope: "selected_community",
        })
      );
    }
    if (/^\/marketplace\/shops/.test(path)) {
      return route.fulfill(json({ items: [], shops: [] }));
    }
    if (/^\/marketplace\/products/.test(path)) {
      return route.fulfill(json({ items: [], products: [] }));
    }
    if (path === "/marketplace/requests") return route.fulfill(json([]));
    if (/^\/pool\/me/.test(path)) {
      return route.fulfill(json({ balance: 0, available_balance: 0, items: [] }));
    }
    if (/^\/loans/.test(path)) return route.fulfill(json({ items: [], loans: [] }));
    if (/^\/trust-slips\/me/.test(path)) {
      return route.fulfill(
        json({
          open_trust_class: "E",
          open_trust_band: "E",
          cross_community_integrity_class: "E",
          cross_community_integrity_score: 12,
        })
      );
    }
    if (/^\/trust-score\/clan/.test(path) || /^\/trust/.test(path)) {
      return route.fulfill(
        json({ score: 12, grade: "E", band: "E", counts: { recorded: 1 } })
      );
    }
    if (/^\/protected-trades/.test(path)) {
      return route.fulfill(json({ items: [], records: [] }));
    }
    if (/^\/payment-instructions\/community-package\/status/.test(path)) {
      return route.fulfill(json({ items: [] }));
    }
    if (/^\/marketplace\/repost/.test(path)) {
      return route.fulfill(
        json({ items: [], targets: [], available_paid_credits: 0 })
      );
    }

    if (
      url.pathname.startsWith("/api/") ||
      url.origin === "http://127.0.0.1:8012"
    ) {
      return route.fulfill(json({ items: [], results: [], status: "ok" }));
    }

    return route.continue();
  });
}

function fail(message, details) {
  console.error(message, details || "");
  process.exitCode = 1;
}

async function run() {
  let server;
  let browser;
  const captured = {};

  try {
    server = await createServer({
      root: frontendRoot,
      configFile: join(frontendRoot, "vite.config.ts"),
      server: { host: "127.0.0.1", port: 0, strictPort: false },
      logLevel: "silent",
    });
    await server.listen();
    const port = server.httpServer.address().port;
    const baseURL = "http://127.0.0.1:" + port;

    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });

    await installApiMocks(page, baseURL, captured);
    await page.addInitScript(() => {
      localStorage.setItem(
        "access_token",
        "marketplace-community-members-phone-token"
      );
      localStorage.setItem("gmfn_selected_clan_id", "8");
      localStorage.setItem(
        "gmfn.marketplace.sections.8",
        JSON.stringify({
          money: false,
          rosca: false,
          tools: false,
          members: false,
          demand: false,
          support: false,
        })
      );
    });

    await page.goto(baseURL + "/app/marketplace?community=8", {
      waitUntil: "networkidle",
      timeout: 60000,
    });
    await page.waitForSelector(
      '[data-cta-id="marketplace.job.find-people-services"]',
      { timeout: 30000 }
    );
    await page
      .locator('[data-cta-id="marketplace.job.find-people-services"]')
      .click();
    await page.waitForSelector('[data-gsn-marketplace-member-focus="true"]', {
      timeout: 30000,
    });
    await page.waitForSelector(
      '[data-gsn-marketplace-member-row="217"]',
      { timeout: 30000 }
    );
    await page.waitForSelector(
      '[data-cta-id="marketplace.members.member.223.shop"]',
      { timeout: 30000 }
    );
    await page.waitForSelector(
      '[data-cta-id="marketplace.members.member.270.shop"]',
      { timeout: 30000 }
    );

    const listState = await page.evaluate(() => {
      const focus = document.querySelector(
        '[data-gsn-marketplace-member-focus="true"]'
      );
      const front = document.querySelector(
        '[data-gsn-marketplace-front="stepped-back"]'
      );
      const directory = document.querySelector(
        '[data-gsn-marketplace-shop-directory="secondary"]'
      );
      const search = document.querySelector(
        '[data-gmfn-debug-id="marketplace.members.member-search"]'
      );
      const rect = focus?.getBoundingClientRect();
      return {
        focusVisible: Boolean(
          focus && rect && rect.bottom > 0 && rect.top < window.innerHeight
        ),
        frontHidden: Boolean(
          front && getComputedStyle(front).display === "none"
        ),
        directoryClosed:
          directory instanceof HTMLDetailsElement ? !directory.open : false,
        searchVisible: Boolean(search),
        hasMembersTitle: (focus?.textContent || "").includes("Members"),
        tailShopVisible: Boolean(
          document.querySelector(
            '[data-cta-id="marketplace.members.member.223.shop"]'
          )
        ),
        tailShopStatusCount: document.querySelectorAll(
          '[data-gsn-marketplace-member-row="223"] [data-gsn-marketplace-member-status="true"]'
        ).length,
        tailShopHref:
          document
            .querySelector('[data-cta-id="marketplace.members.member.223.shop"]')
            ?.getAttribute("href") || "",
        fiftyFirstShopVisible: Boolean(
          document.querySelector(
            '[data-cta-id="marketplace.members.member.270.shop"]'
          )
        ),
        fiftyFirstShopStatusCount: document.querySelectorAll(
          '[data-gsn-marketplace-member-row="270"] [data-gsn-marketplace-member-status="true"]'
        ).length,
        fiftyFirstShopHref:
          document
            .querySelector('[data-cta-id="marketplace.members.member.270.shop"]')
            ?.getAttribute("href") || "",
        overflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      };
    });

    if (
      !listState.focusVisible ||
      !listState.frontHidden ||
      !listState.directoryClosed ||
      !listState.searchVisible ||
      !listState.hasMembersTitle ||
      !listState.tailShopVisible ||
      listState.tailShopStatusCount !== 1 ||
      !listState.tailShopHref.startsWith("/shop/GMFN-U-TAILSHOP?clan_id=8") ||
      !listState.fiftyFirstShopVisible ||
      listState.fiftyFirstShopStatusCount !== 1 ||
      !listState.fiftyFirstShopHref.startsWith("/shop/GMFN-U-FIFTYFIRST?clan_id=8") ||
      listState.overflow > 1
    ) {
      fail("Marketplace member list phone smoke failed:", listState);
      return;
    }

    await page.screenshot({
      path: join(
        screenshotDir,
        "marketplace-community-members-phone-list.png"
      ),
      fullPage: false,
    });

    await page
      .locator('[data-gsn-marketplace-member-row="217"]')
      .getByRole("button", { name: "Open details for Chikadili Nwafor" })
      .click();
    await page.waitForSelector(
      '[data-gsn-marketplace-member-detail="focused"]',
      { timeout: 30000 }
    );

    const detailState = await page.evaluate(() => {
      const detail = document.querySelector(
        '[data-gsn-marketplace-member-detail="focused"]'
      );
      return {
        hasMember: (detail?.textContent || "").includes("Chikadili Nwafor"),
        hasConfirm: Boolean(
          detail?.querySelector(
            '[data-cta-id="marketplace.members.member.confirm-known"]'
          )
        ),
        hasAsk: Boolean(
          detail?.querySelector(
            '[data-cta-id="marketplace.members.member.ask-confirmation"]'
          )
        ),
        searchHidden: !document.querySelector(
          '[data-gmfn-debug-id="marketplace.members.member-search"]'
        ),
        listHidden:
          document.querySelectorAll('[data-gsn-marketplace-member-row]').length === 0,
        overflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      };
    });

    if (
      !detailState.hasMember ||
      !detailState.hasConfirm ||
      !detailState.hasAsk ||
      !detailState.searchHidden ||
      !detailState.listHidden ||
      detailState.overflow > 1
    ) {
      fail("Marketplace focused member detail smoke failed:", detailState);
      return;
    }

    await page.screenshot({
      path: join(
        screenshotDir,
        "marketplace-community-members-phone-detail.png"
      ),
      fullPage: false,
    });

    await page
      .locator('[data-cta-id="marketplace.members.member.confirm-known"]')
      .click();
    await page.waitForSelector(
      '[data-gsn-member-confirmation-selected="true"]',
      { timeout: 30000 }
    );

    const confirmationState = await page.evaluate(() => {
      const focused = document.querySelector(
        '[data-gsn-member-confirmation-selected="true"]'
      );
      const action = document.querySelector(
        '[data-cta-id="community-confirmation-policy.member-witness.record-focused"]'
      );
      const actionRect = action?.getBoundingClientRect();
      const bodyText = document.body.innerText || "";
      const back = Array.from(document.querySelectorAll("a")).find((link) => {
        const href = link.getAttribute("href") || "";
        return (
          href.includes("/app/marketplace") &&
          href.includes("#marketplace-members-shops")
        );
      });
      const backUrl = back ? new URL(back.href) : null;
      const backCommunityId = backUrl
        ? backUrl.searchParams.get("community") ||
          backUrl.searchParams.get("community_id") ||
          backUrl.searchParams.get("clan_id")
        : "";
      const managerLabels = [
        "People who can answer",
        "Request settings",
        "Cases to review",
        "Requests to this domain",
        "Privacy rule",
      ].filter((label) => bodyText.includes(label));
      return {
        hasMember: (focused?.textContent || "").includes("Chikadili Nwafor"),
        hasGsnId: (focused?.textContent || "").includes("GMFN-U-52BAB992"),
        actionVisible: Boolean(
          actionRect &&
            actionRect.bottom > 0 &&
            actionRect.top < window.innerHeight
        ),
        hasMarketplaceReturn: Boolean(back && backCommunityId === "8"),
        managerLabels,
        overflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      };
    });

    if (
      !confirmationState.hasMember ||
      !confirmationState.hasGsnId ||
      !confirmationState.actionVisible ||
      !confirmationState.hasMarketplaceReturn ||
      confirmationState.managerLabels.length ||
      confirmationState.overflow > 1
    ) {
      fail(
        "Focused member confirmation phone smoke failed:",
        confirmationState
      );
      return;
    }

    await page.screenshot({
      path: join(
        screenshotDir,
        "marketplace-community-members-phone-confirm.png"
      ),
      fullPage: false,
    });

    await page
      .locator(
        '[data-cta-id="community-confirmation-policy.member-witness.record-focused"]'
      )
      .click();
    await page.waitForFunction(
      () =>
        (document.body.textContent || "").includes(
          "Member witness confirmation recorded."
        ),
      null,
      { timeout: 30000 }
    );

    if (Number(captured.recordPayload?.subject_user_id) !== 217) {
      fail(
        "Member confirmation submitted the wrong subject:",
        captured.recordPayload
      );
      return;
    }

    console.log(
      "Marketplace community members phone smoke passed: focused list, selected-member detail, standalone confirmation, Marketplace return, and subject payload verified."
    );
  } finally {
    if (browser) await browser.close();
    if (server) await server.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
