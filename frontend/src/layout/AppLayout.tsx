import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { getCurrentClan, getMe, getStoredGmfnId, logout } from "../lib/api";
import {
  getDashboardAppUsageEntryFromLocation,
  recordDashboardAppUsage,
} from "../lib/dashboardAppUsage";
import { StableButton, StableCtaLink } from "../components/StableButton";
import { GsnRealisticIcon, type Gsn3DIconKey } from "../components/GsnRealisticIcon";
import WorkspaceSettingsBridge from "../components/WorkspaceSettingsBridge";
import WorkspaceCompanionBridge from "../components/WorkspaceCompanionBridge";
import GsnPersonalAssistant from "../components/GsnPersonalAssistant";
import { currentPath, isSafeInternalPath } from "../lib/nav";
import { APP_ROUTES, routeWithCommunity } from "../lib/appRoutes";
import { communityIdFromSearch } from "../lib/communityRouteContext";
import { publicShopPath } from "../lib/publicLinks";
import { preloadCoreAppRoutes, preloadRouteForPath } from "../lib/routePreload";
import { gmfnBrand } from "../styles/gmfnBrand";
import { isCompactAppViewport } from "../lib/responsiveLayout";
import { authenticatedStaticNeonAction } from "../design/authenticatedNeon";
import {
  getCurrentGsnAppBadgeCount,
  GSN_APP_BADGE_COUNT_CHANGED_EVENT,
  refreshGsnAppBadge,
} from "../lib/appBadge";

type NavLinkItem = {
  label: string;
  to: string;
  disabled?: boolean;
  match?: (pathname: string, search: string) => boolean;
};

type NavGroup = {
  key: string;
  label: string;
  hint?: string;
  items: NavLinkItem[];
};

type MobileDrawerGroup = {
  title: string;
  debugKey: string;
  items: NavLinkItem[];
  variant?: "main" | "tools" | "quick";
};

type RouteMeta = {
  section: string;
  page: string;
};

type TaskModeMeta = {
  title: string;
  hint: string;
  actions: NavLinkItem[];
};

type TrustSlipSharePurposeKey = "work" | "housing" | "trade" | "support";

type TrustSlipSharePurpose = {
  key: TrustSlipSharePurposeKey;
  label: string;
  decisionPack: string;
  purpose: string;
  recordSummary: string;
};

const TRUST_SLIP_SHARE_PURPOSES: TrustSlipSharePurpose[] = [
  {
    key: "work",
    label: "For work",
    decisionPack: "employment_decision",
    purpose: "Help someone decide if you are ready for work.",
    recordSummary: "work activity, shop or DemandBox records, and community support",
  },
  {
    key: "housing",
    label: "For housing",
    decisionPack: "housing_decision",
    purpose: "Help a landlord or agent decide if you can be trusted as a tenant.",
    recordSummary: "payment behaviour, promise keeping, community conduct, and issue handling",
  },
  {
    key: "trade",
    label: "For trade",
    decisionPack: "trade_check",
    purpose: "Help someone decide if they can trade or do business with you.",
    recordSummary: "shop activity, adverts, requests, completed work, and community witnesses",
  },
  {
    key: "support",
    label: "For support",
    decisionPack: "guarantor_decision",
    purpose: "Help someone decide if they should support or stand for you.",
    recordSummary: "repayment, contributions, responsibility, and people who have stood with you",
  },
];

const COMMUNITY_CONTEXT_ROUTE_PREFIXES = [
  "/app/community",
  "/app/marketplace",
  "/app/finance",
  "/app/loans",
  "/app/payment",
  "/app/payment-rails",
  "/app/payout-details",
  "/app/shop-control",
  "/app/shop/me",
  "/app/trust",
  "/app/trust-slip",
  "/app/community-confirmations",
  "/app/institution-verification-tasks",
  "/app/institution-claim",
  "/app/institution-officer-authority",
  "/app/vault-control",
  "/app/demand-box",
  "/app/whatsapp-bridge",
  "/app/help",
];

function shouldCarryCommunityContext(to: string): boolean {
  const path = String(to || "").split(/[?#]/)[0];
  return COMMUNITY_CONTEXT_ROUTE_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

function contextualizeAppNavTarget(to: string, communityId: number): string {
  if (!communityId || !shouldCarryCommunityContext(to)) return to;
  return routeWithCommunity(to, communityId);
}

function trustSlipPurposePath(
  purpose: TrustSlipSharePurpose,
  communityId: number,
  hash = "trust-slip-purpose-selection"
): string {
  const search = new URLSearchParams();
  search.set("decision_pack", purpose.decisionPack);
  const base = contextualizeAppNavTarget(`/app/trust-slip?${search.toString()}`, communityId);
  return `${base}#${hash.replace(/^#/, "")}`;
}

function readRole(): string {
  try {
    if (typeof window === "undefined") return "";
    return String(window.localStorage.getItem("gmfn_role") || "")
      .trim()
      .toLowerCase();
  } catch {
    return "";
  }
}

function writeRole(role: string): void {
  try {
    if (typeof window === "undefined") return;
    const next = String(role || "").trim().toLowerCase();

    if (!next) {
      window.localStorage.removeItem("gmfn_role");
      return;
    }

    window.localStorage.setItem("gmfn_role", next);
  } catch {
    // ignore storage write issues
  }
}

const PILOT_ADMIN_GMFN_IDS = new Set(["GMFN-U-63655DE6"]);

function normalizeShellGmfnId(value: unknown): string {
  const raw = String(value ?? "").trim().toUpperCase();
  if (!raw) return "";
  const gmfn = raw.replace(/^GSN-/, "GMFN-");
  return /^GMFN-[A-Z]-[A-Z0-9-]+$/.test(gmfn) ? gmfn : "";
}

function isPilotAdminGmfnId(value: unknown): boolean {
  const gmfnId = normalizeShellGmfnId(value);
  return Boolean(gmfnId && PILOT_ADMIN_GMFN_IDS.has(gmfnId));
}

function readPayloadRole(source: any): string {
  return String(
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
}

function cachedNonAdminRole(): string {
  const role = readRole();
  return role === "admin" ? "" : role;
}

function pathOnly(to: string): string {
  return String(to || "").split("?")[0].split("#")[0] || "/";
}

function routeParts(to: string): { pathname: string; search: string } {
  const raw = String(to || "").trim();
  const hashless = raw.split("#")[0] || "/";
  const [pathnameRaw, searchRaw = ""] = hashless.split("?");
  return {
    pathname: pathnameRaw || "/",
    search: searchRaw ? `?${searchRaw}` : "",
  };
}

function originPathFromState(
  location: ReturnType<typeof useLocation>
): string {
  const current = currentPath(location);
  const raw =
    location.state && typeof location.state === "object"
      ? String(
          (location.state as any).originPath || (location.state as any).from || ""
        ).trim()
      : "";

  if (!raw || raw === current || !isSafeInternalPath(raw)) return "";
  return raw;
}

function isItemActive(
  item: NavLinkItem,
  pathname: string,
  search: string
): boolean {
  if (item.disabled) return false;

  if (item.match) {
    return item.match(pathname, search);
  }

  const base = pathOnly(item.to);
  return pathname === base || pathname.startsWith(`${base}/`);
}

function makeDashboardItem(): NavLinkItem {
  return {
    label: "Dashboard",
    to: "/app/dashboard",
    match: (pathname) => pathname === "/app/dashboard",
  };
}

function makeCommunityItem(): NavLinkItem {
  return {
    label: "Community Home",
    to: "/app/community",
    match: (pathname) =>
      pathname === "/app/community" || pathname.startsWith("/app/community/"),
  };
}

function makeMarketplaceItem(): NavLinkItem {
  return {
    label: "Marketplace",
    to: "/app/marketplace",
    match: (pathname) =>
      pathname === "/app/marketplace" || pathname === "/app/demand-box",
  };
}

function makeFinanceItem(): NavLinkItem {
  return {
    label: "Finance",
    to: "/app/finance",
    match: (pathname) =>
      pathname === "/app/finance" ||
      pathname === "/app/payment/pool" ||
      pathname === "/app/payment-rails" ||
      pathname === "/app/payout-details" ||
      pathname === "/app/withdrawal-instructions" ||
      pathname.startsWith("/app/payment/loans/"),
  };
}

function makeLoansItem(label = "Loan Support"): NavLinkItem {
  return {
    label,
    to: "/app/loans",
    match: (pathname) =>
      pathname === "/app/loans" ||
      pathname === "/app/loan-readiness" ||
      pathname === "/app/loan-suggestions" ||
      pathname === "/app/loan-workbench" ||
      pathname.startsWith("/app/loan-summary/") ||
      pathname === "/app/guarantor-earnings" ||
      pathname === "/app/guarantor-inbox" ||
      pathname.startsWith("/app/loans/"),
  };
}

function makeTrustPassportItem(): NavLinkItem {
  return {
    label: "Trust Passport",
    to: "/app/trust",
    match: (pathname) =>
      pathname === "/app/trust" ||
      pathname === "/app/open-trust-reading" ||
      pathname === "/app/trust-slip" ||
      pathname.startsWith("/app/trust-slip/"),
  };
}

function makeShopGalleryItem(
  myShopGalleryTo: string,
  disabled = false
): NavLinkItem {
  return {
    label: "Public Shop",
    to: myShopGalleryTo,
    disabled,
    match: (pathname) =>
      pathname.startsWith("/shop/") ||
      pathname === "/app/shop-assets" ||
      pathname.startsWith("/app/shop-gallery") ||
      pathname === "/app/shop/me",
  };
}

function makeShopControlItem(): NavLinkItem {
  return {
    label: "Shop Control",
    to: "/app/shop-control",
    match: (pathname) => pathname === "/app/shop-control",
  };
}

function makeHelpDeskItem(): NavLinkItem {
  return {
    label: "Help Desk",
    to: "/app/help",
    match: (pathname) =>
      pathname === "/app/help" || pathname === "/app/support-desk",
  };
}

function makeSettingsItem(): NavLinkItem {
  return {
    label: "Settings",
    to: "/app/my-gmfn-and-i?tab=settings",
    match: (pathname, search) =>
      (pathname === "/app/my-gmfn-and-i" && routeSearchTab(search) === "settings") ||
      pathname === "/app/settings",
  };
}

function routeSearchTab(search: string): string {
  try {
    return String(new URLSearchParams(search || "").get("tab") || "")
      .trim()
      .toLowerCase();
  } catch {
    return "";
  }
}

function makeGuideItem(): NavLinkItem {
  return {
    label: "Guide / Help",
    to: "/app/my-gmfn-and-i?tab=guide",
    match: (pathname, search) =>
      pathname === "/app/my-gmfn-and-i" && routeSearchTab(search) === "guide",
  };
}

function makeProfileItem(): NavLinkItem {
  return {
    label: "Profile",
    to: APP_ROUTES.PROFILE,
    match: (pathname, search) => {
      const tab = routeSearchTab(search);
      return (
        (pathname === "/app/my-gmfn-and-i" && tab !== "guide" && tab !== "settings") ||
        pathname === "/app/profile"
      );
    },
  };
}

function makeAdminItem(): NavLinkItem {
  return {
    label: "Admin Tools",
    to: "/app/command-center",
    match: (pathname) =>
      pathname.startsWith("/app/command-center") ||
      pathname.startsWith("/app/trust-command-centre") ||
      pathname.startsWith("/app/trust-analytics") ||
      pathname.startsWith("/app/trust-events") ||
      pathname.startsWith("/app/system-operations") ||
      pathname.startsWith("/app/admin/exposure") ||
      pathname.startsWith("/app/admin/trust-graph"),
  };
}

function buildPrimaryItems(
  canUseAdminTools: boolean,
  myShopGalleryTo: string,
  myShopGalleryDisabled = false
): NavLinkItem[] {
  const items: NavLinkItem[] = [
    makeDashboardItem(),
    makeCommunityItem(),
    makeMarketplaceItem(),
    makeShopGalleryItem(myShopGalleryTo, myShopGalleryDisabled),
    makeShopControlItem(),
    makeFinanceItem(),
    makeLoansItem(),
    makeTrustPassportItem(),
  ];

  if (canUseAdminTools) {
    items.push(makeAdminItem());
  }

  return items;
}

function buildTrustPassportItems(): NavLinkItem[] {
  return [{ label: "TrustSlip", to: "/app/trust-slip" }];
}

function buildCommerceItems(): NavLinkItem[] {
  return [makeShopControlItem()];
}

function buildIdentityItems(): NavLinkItem[] {
  return [
    { label: "Identity Integrity", to: "/app/identity" },
    { label: "Notifications", to: "/app/notifications" },
    makeHelpDeskItem(),
    makeGuideItem(),
    makeSettingsItem(),
  ];
}

function buildFinanceToolsItems(): NavLinkItem[] {
  return [
    { label: "Money In", to: "/app/payment/pool" },
    { label: "Money Out", to: "/app/withdrawal-instructions" },
    { label: "Payment Rails", to: "/app/payment-rails" },
    { label: "Payout Details", to: "/app/payout-details" },
  ];
}

function buildLoansItems(): NavLinkItem[] {
  return [makeLoansItem()];
}

// Open the guided support workspace first. Deeper tools stay inside the support flow.

function uniqueNavItems(items: NavLinkItem[]): NavLinkItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${pathOnly(item.to)}::${item.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getTaskModeMeta(pathname: string): TaskModeMeta | null {
  if (pathname === "/app/whatsapp-bridge") {
    return {
      title: "WhatsApp Bridge",
      hint:
        "Prepare the WhatsApp signpost, then send members into the right GSN action.",
      actions: [
        makeCommunityItem(),
        { label: "DemandBox", to: "/app/demand-box" },
        makeMarketplaceItem(),
      ],
    };
  }

  if (pathname === "/app/demand-box") {
    return {
      title: "Demand Box",
      hint:
        "Post or finish this need first. You can return to Marketplace when you are done.",
      actions: [
        makeCommunityItem(),
        makeMarketplaceItem(),
        makeDashboardItem(),
      ],
    };
  }

  if (pathname === "/app/institution-certificate-verification") {
    return {
      title: "Certificate check",
      hint:
        "Ask the issuing institution to check one certificate record, then follow the recorded answer.",
      actions: [
        makeTrustPassportItem(),
        { label: "Notifications", to: "/app/notifications" },
        makeDashboardItem(),
      ],
    };
  }

  if (pathname === "/app/institution-verification-tasks") {
    return {
      title: "Certificate tasks",
      hint:
        "Check one institution record carefully, then send one final response.",
      actions: [
        { label: "Notifications", to: "/app/notifications" },
        makeTrustPassportItem(),
        makeDashboardItem(),
      ],
    };
  }

  if (pathname === APP_ROUTES.INSTITUTION_CLAIM) {
    return { title: "Institution claim", hint: "Connect one institution and submit evidence of your authority.", actions: [{ label: "Certificate officers", to: APP_ROUTES.INSTITUTION_OFFICER_AUTHORITY }, { label: "Notifications", to: APP_ROUTES.NOTIFICATIONS }, makeDashboardItem()] };
  }

  if (pathname === APP_ROUTES.INSTITUTION_OFFICER_AUTHORITY) {
    return { title: "Certificate authority", hint: "Accept an invitation or appoint one certificate verification officer.", actions: [{ label: "Institution claim", to: APP_ROUTES.INSTITUTION_CLAIM }, { label: "Certificate tasks", to: APP_ROUTES.INSTITUTION_VERIFICATION_TASKS }, makeDashboardItem()] };
  }

  if (pathname === "/app/build-first-circle") {
    return {
      title: "First Circle",
      hint:
        "Add trusted people first. You can return to Community Home when you are done.",
      actions: [
        makeCommunityItem(),
        { label: "Notifications", to: "/app/notifications" },
        makeDashboardItem(),
      ],
    };
  }

  if (pathname === "/app/shop-control") {
    return {
      title: "Shop Control",
      hint:
        "Finish this shop update first. You can return to Marketplace when you are done.",
      actions: [
        makeCommunityItem(),
        makeMarketplaceItem(),
        makeDashboardItem(),
      ],
    };
  }

  if (pathname === "/app/vault-control") {
    return {
      title: "Private offers",
      hint:
        "Create one private offer and share it through a link you control. Return to Shop Control when you are done.",
      actions: [
        makeShopControlItem(),
        makeCommunityItem(),
        makeMarketplaceItem(),
        makeDashboardItem(),
      ],
    };
  }

  if (pathname === "/app/shop-control/subscription-spotlight") {
    return {
      title: "Paid promotion",
      hint:
        "Complete the next payment or publishing step for your shop.",
      actions: [
        makeShopControlItem(),
        makeCommunityItem(),
        makeMarketplaceItem(),
        makeDashboardItem(),
      ],
    };
  }

  if (pathname === "/app/payment/pool") {
    return {
      title: "Money In",
      hint:
        "Generate the reference, pay the account, then wait for bank match or add proof.",
      actions: [
        makeFinanceItem(),
        makeMarketplaceItem(),
        { label: "Notifications", to: "/app/notifications" },
        makeCommunityItem(),
        makeDashboardItem(),
      ],
    };
  }

  if (pathname === "/app/withdrawal-instructions") {
    return {
      title: "Money Out",
      hint:
        "Enter amount, check the path, then continue directly or with support.",
      actions: [
        makeFinanceItem(),
        makeMarketplaceItem(),
        makeCommunityItem(),
        makeDashboardItem(),
      ],
    };
  }

  if (
    pathname === "/app/payment-rails" ||
    pathname === "/app/payout-details"
  ) {
    return {
      title: "Finance task",
      hint:
        "Finish this money step first, or leave it intentionally before moving on.",
      actions: [
        makeFinanceItem(),
        makeMarketplaceItem(),
        makeCommunityItem(),
        makeDashboardItem(),
      ],
    };
  }

  if (
    pathname === "/app/loans" ||
    pathname === "/app/loan-readiness" ||
    pathname === "/app/loan-suggestions" ||
    pathname === "/app/loan-workbench" ||
    pathname === "/app/guarantor-earnings" ||
    pathname.startsWith("/app/payment/loans/")
  ) {
    return {
      title: "Loan Support",
      hint:
        "Finish this money or support step first, or leave it intentionally before moving on.",
      actions: [
        makeMarketplaceItem(),
        makeCommunityItem(),
        makeDashboardItem(),
      ],
    };
  }

  if (
    pathname.startsWith("/app/community/") &&
    pathname.includes("/join-requests")
  ) {
    return {
      title: "Join Requests",
      hint:
        "Finish this community decision first. You can return to Community Home when you are done.",
      actions: [
        makeCommunityItem(),
        makeMarketplaceItem(),
        makeDashboardItem(),
      ],
    };
  }

  return null;
}

function shouldKeepBottomRailInTaskMode(pathname: string): boolean {
  return (
    pathname === "/app/demand-box" ||
    pathname === "/app/institution-certificate-verification" ||
    pathname === "/app/institution-verification-tasks" ||
    pathname === "/app/shop-control" ||
    pathname === "/app/loans" ||
    pathname === "/app/loan-readiness" ||
    pathname === "/app/loan-suggestions" ||
    pathname === "/app/loan-workbench" ||
    pathname.startsWith("/app/loan-summary/") ||
    pathname === "/app/guarantor-inbox" ||
    pathname === "/app/guarantor-earnings" ||
    pathname === "/app/revenue-allocation" ||
    pathname === "/app/borrower-preflight" ||
    pathname === "/app/loan-decision" ||
    pathname.startsWith("/app/payment/loans/")
  );
}

function getSpecialRouteMeta(
  pathname: string,
  search: string,
  canUseAdminTools: boolean
): RouteMeta | null {
  if (pathname.startsWith("/app/shop/")) {
    return {
      section: "Main",
      page: "Shop",
    };
  }

  if (pathname === "/app/shop-control") {
    return {
      section: "Focused task",
      page: "Shop Control",
    };
  }

  if (pathname === "/app/shop-assets") {
    return {
      section: "Shop tools",
      page: "Shop Assets",
    };
  }

  if (pathname === "/app/vault-control") {
    return {
      section: "Focused task",
      page: "Private offers",
    };
  }

  if (pathname === "/app/shop-control/subscription-spotlight") {
    return {
      section: "Focused task",
      page: "Paid promotion",
    };
  }

  if (pathname === "/app/build-first-circle") {
    return {
      section: "Focused task",
      page: "First Circle",
    };
  }

  if (pathname === "/app/clans") {
    return {
      section: "Community",
      page: "Create Community",
    };
  }

  if (
    pathname === "/app/community-domain" ||
    pathname === "/app/community-domains" ||
    pathname.startsWith("/app/community-domain/") ||
    pathname.startsWith("/app/community-domains/")
  ) {
    return {
      section: "Community",
      page: "Community Domain",
    };
  }

  if (pathname === "/app/whatsapp-bridge") {
    return {
      section: "Focused task",
      page: "WhatsApp Bridge",
    };
  }

  if (pathname === "/app/demand-box") {
    return {
      section: "Focused task",
      page: "Demand Box",
    };
  }

  if (pathname === "/app/help" || pathname === "/app/support-desk") {
    return {
      section: "Account",
      page: "Help Desk",
    };
  }

  if (pathname === "/app/notifications") {
    return {
      section: "Account",
      page: "Action Inbox",
    };
  }

  if (pathname === "/app/trust-slip" || pathname.startsWith("/app/trust-slip/")) {
    return {
      section: "Trust",
      page: pathname.startsWith("/app/trust-slip/verify")
        ? "TrustSlip verify"
        : "TrustSlip",
    };
  }

  if (pathname === "/app/my-gmfn-and-i" && routeSearchTab(search) === "settings") {
    return {
      section: "Account",
      page: "Settings",
    };
  }

  if (pathname === "/app/my-gmfn-and-i" && routeSearchTab(search) === "guide") {
    return {
      section: "Account",
      page: "My GSN Identity",
    };
  }

  if (pathname === "/app/my-gmfn-and-i") {
    return {
      section: "Account",
      page: "My GSN",
    };
  }

  if (pathname === "/app/profile") {
    return {
      section: "Account",
      page: "My GSN Identity",
    };
  }

  if (canUseAdminTools && pathname.startsWith("/app/command-center")) {
    if (pathname.startsWith(APP_ROUTES.INSTITUTION_CLAIM_REVIEWS)) {
      return { section: "Main", page: "Institution Claims" };
    }
    if (
      pathname.startsWith(
        APP_ROUTES.INSTITUTION_VERIFICATION_REVIEWS
      )
    ) {
      return {
        section: "Main",
        page: "Certificate Reviews",
      };
    }

    if (pathname.startsWith("/app/command-center/trust-analytics")) {
      return {
        section: "Main",
        page: "Trust Analytics",
      };
    }

    if (pathname.startsWith("/app/command-center/trust-events")) {
      return {
        section: "Main",
        page: "Trust Events",
      };
    }

    if (pathname.startsWith("/app/command-center/system-operations")) {
      return {
        section: "Main",
        page: "System Operations",
      };
    }

    if (pathname.startsWith("/app/command-center/exposure")) {
      return {
        section: "Main",
        page: "Exposure Admin",
      };
    }

    if (pathname.startsWith("/app/command-center/support")) {
      return {
        section: "Main",
        page: "Support Queue",
      };
    }

    if (pathname.startsWith("/app/command-center/trust-graph")) {
      return {
        section: "Main",
        page: "Trust Graph",
      };
    }

    return {
      section: "Main",
      page: "Admin Tools",
    };
  }

  if (
    pathname.startsWith("/app/community/") &&
    pathname.includes("/join-requests")
  ) {
    return {
      section: "Community",
      page: "Join Requests",
    };
  }

  return null;
}

function findCurrentRouteMeta(
  pathname: string,
  search: string,
  groups: NavGroup[],
  canUseAdminTools: boolean,
  taskMode: TaskModeMeta | null
): RouteMeta {
  if (taskMode) {
    return {
      section: "Focused task",
      page: taskMode.title,
    };
  }

  const special = getSpecialRouteMeta(pathname, search, canUseAdminTools);
  if (special) return special;

  for (const group of groups) {
    for (const item of group.items) {
      if (isItemActive(item, pathname, search)) {
        return {
          section: group.label,
          page: item.label,
        };
      }
    }
  }

  return {
    section: "GSN",
    page: "Workspace",
  };
}

function getPageActions(
  pathname: string,
  search: string,
  myShopGalleryTo: string,
  isPlatformAdmin: boolean,
  myShopGalleryDisabled = false
): NavLinkItem[] {
  if (pathname === "/app/dashboard") {
    return uniqueNavItems([
      makeCommunityItem(),
      makeMarketplaceItem(),
      makeShopGalleryItem(myShopGalleryTo, myShopGalleryDisabled),
      { label: "Finance", to: "/app/finance" },
      { label: "Notifications", to: "/app/notifications" },
      makeHelpDeskItem(),
      { label: "Trust Passport", to: "/app/trust" },
    ]);
  }

  if (pathname === "/app/build-first-circle") {
    return uniqueNavItems([
      makeCommunityItem(),
      { label: "Notifications", to: "/app/notifications" },
      makeDashboardItem(),
      makeGuideItem(),
    ]);
  }

  if (pathname === "/app/shop-control") {
    return uniqueNavItems([
      makeCommunityItem(),
      makeMarketplaceItem(),
      makeShopControlItem(),
      makeDashboardItem(),
    ]);
  }

  if (pathname === "/app/vault-control") {
    return uniqueNavItems([
      makeShopControlItem(),
      makeCommunityItem(),
      makeMarketplaceItem(),
      makeDashboardItem(),
    ]);
  }

  if (pathname === "/app/shop-control/subscription-spotlight") {
    return uniqueNavItems([
      makeShopControlItem(),
      makeCommunityItem(),
      makeMarketplaceItem(),
      makeDashboardItem(),
    ]);
  }

  if (pathname.startsWith("/app/community")) {
    return uniqueNavItems([
      makeShopGalleryItem(myShopGalleryTo, myShopGalleryDisabled),
      makeShopControlItem(),
      { label: "DemandBox", to: "/app/demand-box" },
      { label: "Finance", to: "/app/finance" },
      { label: "Notifications", to: "/app/notifications" },
      makeHelpDeskItem(),
    ]);
  }

  if (pathname === "/app/marketplace") {
    return uniqueNavItems([
      makeShopGalleryItem(myShopGalleryTo, myShopGalleryDisabled),
      { label: "Support Requests", to: "/app/loans" },
      makeShopControlItem(),
      {
        label: "Marketplace Rails",
        to: `/app/marketplace${search || ""}#marketplace-money-routes`,
      },
      { label: "Notifications", to: "/app/notifications" },
    ]);
  }

  if (pathname.startsWith("/app/shop/")) {
    return uniqueNavItems([
      makeShopControlItem(),
      makeMarketplaceItem(),
      makeCommunityItem(),
      { label: "Notifications", to: "/app/notifications" },
    ]);
  }

  if (
    pathname.startsWith("/app/loans") ||
    pathname.startsWith("/app/loan-readiness") ||
    pathname.startsWith("/app/loan-suggestions") ||
    pathname.startsWith("/app/loan-workbench") ||
    pathname.startsWith("/app/payment") ||
    pathname.startsWith("/app/payment-rails") ||
    pathname.startsWith("/app/payout-details") ||
    pathname.startsWith("/app/withdrawal-instructions") ||
    pathname.startsWith("/app/guarantor-earnings")
  ) {
    return uniqueNavItems([
      makeMarketplaceItem(),
      makeCommunityItem(),
      { label: "Payment Rails", to: "/app/payment-rails" },
      { label: "Payout Details", to: "/app/payout-details" },
      { label: "Notifications", to: "/app/notifications" },
      makeDashboardItem(),
    ]);
  }

  if (pathname.startsWith("/app/help") || pathname.startsWith("/app/support-desk")) {
    return uniqueNavItems([
      makeDashboardItem(),
      { label: "Action Inbox", to: "/app/notifications" },
      makeCommunityItem(),
      { label: "Loan Support", to: "/app/loans" },
    ]);
  }

  if (pathname.startsWith("/app/notifications")) {
    return uniqueNavItems([
      makeDashboardItem(),
      makeMarketplaceItem(),
      makeCommunityItem(),
      { label: "Loan Support", to: "/app/loans" },
      { label: "DemandBox", to: "/app/demand-box" },
      makeHelpDeskItem(),
    ]);
  }

  if (
    pathname.startsWith("/app/trust") ||
    pathname.startsWith("/app/trust-slip") ||
    pathname.startsWith("/app/identity")
  ) {
    return uniqueNavItems([
      { label: "Notifications", to: "/app/notifications" },
      makeCommunityItem(),
      makeMarketplaceItem(),
      makeGuideItem(),
    ]);
  }

  if (pathname === "/app/my-gmfn-and-i" && routeSearchTab(search) === "settings") {
    return uniqueNavItems([
      makeDashboardItem(),
      makeCommunityItem(),
      makeMarketplaceItem(),
      { label: "Notifications", to: "/app/notifications" },
      makeHelpDeskItem(),
    ]);
  }

  if (pathname.startsWith("/app/my-gmfn-and-i")) {
    return uniqueNavItems([
      makeCommunityItem(),
      makeMarketplaceItem(),
      { label: "Notifications", to: "/app/notifications" },
      makeHelpDeskItem(),
      { label: "Trust Passport", to: "/app/trust" },
    ]);
  }

  if (pathname.startsWith("/app/command-center")) {
    if (!isPlatformAdmin) {
      return uniqueNavItems([
        makeDashboardItem(),
        makeCommunityItem(),
        makeHelpDeskItem(),
      ]);
    }

    return uniqueNavItems([
      makeDashboardItem(),
      makeCommunityItem(),
      { label: "Trust Events", to: "/app/command-center/trust-events" },
      { label: "Support Queue", to: "/app/command-center/support" },
      makeMarketplaceItem(),
    ]);
  }

  return uniqueNavItems([
    makeCommunityItem(),
    makeMarketplaceItem(),
    { label: "Notifications", to: "/app/notifications" },
    makeHelpDeskItem(),
    { label: "Loan Support", to: "/app/loans" },
  ]);
}

function desktopShell(): React.CSSProperties {
  return {
    minHeight: "100vh",
    display: "grid",
    gridTemplateColumns: "286px minmax(0, 1fr)",
    background: gmfnBrand.gradients.pageWash,
  };
}

function mobileShell(): React.CSSProperties {
  return {
    minHeight: "100svh",
    height: "100dvh",
    width: "100%",
    background: gmfnBrand.gradients.pageWash,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  };
}

function sidebar(): React.CSSProperties {
  return {
    position: "sticky",
    top: 0,
    height: "100vh",
    overflowY: "auto",
    padding: 18,
    color: gmfnBrand.colors.darkText,
    background: gmfnBrand.gradients.heroSidebar,
    display: "flex",
    flexDirection: "column",
    gap: 14,
  };
}

function brandCard(): React.CSSProperties {
  return {
    borderRadius: 22,
    padding: 18,
    background: gmfnBrand.gradients.glass,
    border: "1px solid rgba(255,255,255,0.10)",
    boxShadow: gmfnBrand.shadows.glass,
  };
}

function drawerBrandCard(): React.CSSProperties {
  return {
    borderRadius: 18,
    padding: "10px 12px",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.105) 0%, rgba(255,255,255,0.055) 100%)",
    border: "1px solid rgba(255,255,255,0.12)",
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.12), 0 16px 34px rgba(7,16,28,0.16)",
  };
}

function brandEyebrow(): React.CSSProperties {
  return {
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    color: "rgba(248,251,255,0.78)",
  };
}

function brandTitle(): React.CSSProperties {
  return {
    marginTop: 8,
    fontSize: 22,
    fontWeight: 900,
    lineHeight: 1.15,
    color: gmfnBrand.colors.darkText,
  };
}

function brandText(): React.CSSProperties {
  return {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 1.7,
    color: "rgba(248,251,255,0.78)",
  };
}

function noteCard(): React.CSSProperties {
  return {
    borderRadius: 18,
    padding: 14,
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.08)",
  };
}

function noteTitle(): React.CSSProperties {
  return {
    fontSize: 12,
    fontWeight: 900,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "rgba(248,251,255,0.72)",
  };
}

function noteText(): React.CSSProperties {
  return {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 1.7,
    color: "rgba(248,251,255,0.78)",
  };
}

function groupCard(): React.CSSProperties {
  return {
    borderRadius: 16,
    padding: 9,
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.08)",
  };
}

function groupHeader(active = false): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 42,
    border: active
      ? "1px solid rgba(255,255,255,0.14)"
      : "1px solid rgba(255,255,255,0.08)",
    background: active
      ? "rgba(29,78,216,0.28)"
      : "rgba(255,255,255,0.03)",
    color: gmfnBrand.colors.darkText,
    borderRadius: 13,
    padding: "9px 11px",
    fontWeight: 800,
    fontSize: 14,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    cursor: "pointer",
    textAlign: "left",
  };
}

function groupHint(): React.CSSProperties {
  return {
    marginTop: 8,
    padding: "0 4px",
    fontSize: 12,
    lineHeight: 1.55,
    color: "rgba(255,255,255,0.72)",
  };
}

function navItem(active = false, disabled = false): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: 42,
    minHeight: 42,
    maxHeight: 42,
    padding: "9px 12px",
    borderRadius: 12,
    textDecoration: "none",
    fontWeight: 800,
    fontSize: 14,
    lineHeight: 1.16,
    textAlign: "center",
    color: disabled ? "rgba(255,255,255,0.48)" : "#FFFFFF",
    background: active ? "#0B63D1" : "rgba(255,255,255,0.04)",
    border: active
      ? "1px solid rgba(255,255,255,0.14)"
      : "1px solid rgba(255,255,255,0.06)",
    pointerEvents: "auto",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.7 : 1,
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
  };
}

function mainContent(
  isMobile: boolean,
  taskMode: boolean,
  reserveBottomRail: boolean
): React.CSSProperties {
  const mobileBottomPadding = reserveBottomRail
    ? "calc(108px + env(safe-area-inset-bottom, 0px))"
    : "calc(16px + env(safe-area-inset-bottom, 0px))";

  return {
    minWidth: 0,
    padding: isMobile
      ? taskMode
        ? `16px 16px ${mobileBottomPadding}`
        : `16px 16px ${mobileBottomPadding}`
      : "24px 28px 34px",
    overflowX: "hidden",
    overflowY: isMobile ? "auto" : undefined,
    WebkitOverflowScrolling: isMobile ? "touch" : undefined,
    overscrollBehaviorY: isMobile ? "auto" : undefined,
    touchAction: isMobile ? "pan-y pinch-zoom" : undefined,
    flex: isMobile ? "1 1 auto" : undefined,
    minHeight: isMobile ? 0 : undefined,
  };
}

function mobileTopBar(): React.CSSProperties {
  return {
    position: "sticky",
    top: 0,
    zIndex: 20,
    display: "grid",
    gridTemplateColumns: "minmax(82px, auto) minmax(0, 1fr) minmax(82px, auto)",
    alignItems: "center",
    gap: 8,
    padding: "10px 12px",
    background: "rgba(255,255,255,0.97)",
    backdropFilter: "blur(10px)",
    borderBottom: "1px solid rgba(48,202,255,0.34)",
    boxShadow:
      "0 6px 18px rgba(31,203,255,0.10), 0 10px 26px rgba(117,73,255,0.06)",
  };
}

function mobileIconButton(): React.CSSProperties {
  return {
    width: "100%",
    height: 44,
    minHeight: 44,
    maxHeight: 44,
    borderRadius: 11,
    border: "1px solid rgba(35,184,241,0.58)",
    background:
      "linear-gradient(180deg, rgba(255,255,255,1) 0%, rgba(239,248,255,0.98) 100%)",
    color: "#0B1F33",
    fontSize: 11.5,
    fontWeight: 900,
    cursor: "pointer",
    gap: 5,
    padding: "8px 10px",
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
    ...authenticatedStaticNeonAction("cyanViolet"),
  };
}

function MobileTopIcon({ name }: { name: "menu" | "tools" }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 2.4,
  };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="17"
      height="17"
      style={{ display: "block", flex: "0 0 auto" }}
    >
      {name === "menu" ? (
        <>
          <path {...common} d="M4 7h16" />
          <path {...common} d="M4 12h16" />
          <path {...common} d="M4 17h16" />
        </>
      ) : (
        <>
          <path {...common} d="M14.7 5.3 18.7 9.3" />
          <path {...common} d="M4.7 19.3 15.6 8.4" />
          <path {...common} d="M15.6 4.4 19.6 8.4 17.7 10.3 13.7 6.3 15.6 4.4Z" />
          <path {...common} d="m7.4 5.1 2.2 2.2" />
          <path {...common} d="M4.3 8.2 8.6 4" />
          <path {...common} d="m15.8 16.7 2.5 2.5" />
          <path {...common} d="M14.2 19.8 19.8 14.2" />
        </>
      )}
    </svg>
  );
}

function mobileTopMeta(): React.CSSProperties {
  return {
    minWidth: 0,
  };
}

function mobileTopEyebrow(): React.CSSProperties {
  return {
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "#6B7A88",
  };
}

function mobileTopTitle(): React.CSSProperties {
  return {
    marginTop: 2,
    fontSize: 16,
    fontWeight: 900,
    color: "#0B1F33",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  };
}

function overlayBackdrop(open: boolean, zIndex: number): React.CSSProperties {
  return {
    position: "fixed",
    inset: 0,
    background: "rgba(11,31,51,0.34)",
    opacity: open ? 1 : 0,
    pointerEvents: open ? "auto" : "none",
    transition: "none",
    zIndex,
  };
}

function drawerPanel(open: boolean): React.CSSProperties {
  return {
    position: "fixed",
    top: 0,
    left: 0,
    bottom: 0,
    width: "min(94vw, 390px)",
    maxWidth: 390,
    padding: "14px 14px max(14px, env(safe-area-inset-bottom))",
    background:
      "radial-gradient(circle at 18% 0%, rgba(47,126,214,0.22), transparent 34%), linear-gradient(180deg, #061827 0%, #08233A 54%, #061827 100%)",
    color: "#FFFFFF",
    overflowY: "auto",
    WebkitOverflowScrolling: "touch",
    overscrollBehaviorY: "contain",
    touchAction: "pan-y pinch-zoom",
    transform: open ? "translateX(0)" : "translateX(-100%)",
    pointerEvents: open ? "auto" : "none",
    transition: "none",
    zIndex: 1300,
    borderRight: "1px solid rgba(116,170,226,0.24)",
    boxShadow: "18px 0 46px rgba(2,12,27,0.38)",
  };
}

function drawerHeader(): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 10,
  };
}

function overlayCloseButton(dark = false): React.CSSProperties {
  return {
    width: 46,
    height: 46,
    minWidth: 46,
    minHeight: 46,
    borderRadius: 18,
    border: dark
      ? "1px solid rgba(255,255,255,0.12)"
      : "1px solid rgba(11,31,51,0.10)",
    background: dark ? "rgba(255,255,255,0.08)" : "#FFFFFF",
    color: dark ? "#FFFFFF" : "#0B1F33",
    fontSize: 24,
    fontWeight: 900,
    cursor: "pointer",
  };
}

function drawerSectionTitle(): React.CSSProperties {
  return {
    margin: "14px 0 8px",
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    color: "rgba(255,255,255,0.72)",
  };
}

function drawerLink(active = false, disabled = false): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 10,
    height: 48,
    minHeight: 48,
    maxHeight: 48,
    padding: "0 14px",
    borderRadius: 14,
    textDecoration: "none",
    fontWeight: 900,
    fontSize: 14.2,
    lineHeight: 1.15,
    textAlign: "left",
    color: disabled ? "rgba(255,255,255,0.48)" : "#FFFFFF",
    background: active
      ? "linear-gradient(135deg, rgba(11,99,209,0.96) 0%, rgba(8,35,58,0.96) 100%)"
      : "rgba(255,255,255,0.06)",
    border: active
      ? "1px solid rgba(116,170,226,0.52)"
      : "1px solid rgba(255,255,255,0.11)",
    pointerEvents: "auto",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.7 : 1,
    overflow: "hidden",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
    textOverflow: "ellipsis",
    boxShadow: active
      ? "0 14px 28px rgba(11,99,209,0.24), inset 0 1px 0 rgba(255,255,255,0.14)"
      : "inset 0 1px 0 rgba(255,255,255,0.06)",
  };
}

function drawerLinkGrid(): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: 7,
    alignItems: "stretch",
  };
}

function navIconForLabel(label: string): Gsn3DIconKey {
  const normalized = label.toLowerCase();
  if (normalized.includes("dashboard")) return "public-globe";
  if (normalized.includes("community")) return "community-building";
  if (normalized.includes("marketplace")) return "market-stall";
  if (normalized.includes("public shop")) return "shop-storefront";
  if (normalized.includes("shop")) return "shop-storefront";
  if (normalized.includes("finance") || normalized.includes("money")) {
    return "finance-bank-building";
  }
  if (normalized.includes("loan") || normalized.includes("support")) {
    return "repayment-schedule";
  }
  if (normalized.includes("trust")) return "trust-shield";
  if (normalized.includes("identity") || normalized.includes("settings")) {
    return "identity-card";
  }
  if (normalized.includes("notification")) return "records-folder";
  if (normalized.includes("admin")) return "records-folder";
  return "certificate-seal";
}

function actionsPanel(open: boolean): React.CSSProperties {
  return {
    position: "fixed",
    top: 12,
    right: 12,
    width: "min(92vw, 360px)",
    maxHeight: "min(78vh, 620px)",
    overflowY: "auto",
    WebkitOverflowScrolling: "touch",
    overscrollBehaviorY: "contain",
    touchAction: "pan-y pinch-zoom",
    padding: 16,
    borderRadius: 22,
    background: "#FFFFFF",
    border: "1px solid rgba(11,31,51,0.08)",
    boxShadow: "0 22px 54px rgba(15,23,42,0.16)",
    transform: open ? "translateY(0)" : "translateY(-12px)",
    opacity: open ? 1 : 0,
    visibility: open ? "visible" : "hidden",
    pointerEvents: open ? "auto" : "none",
    transition: "none",
    zIndex: 1300,
  };
}

function actionsTitle(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#64748B",
    fontWeight: 900,
    letterSpacing: 0.32,
    textTransform: "uppercase",
  };
}

function actionsLink(active = false, disabled = false): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: 44,
    minHeight: 44,
    maxHeight: 44,
    padding: "10px 12px",
    borderRadius: 13,
    textDecoration: "none",
    fontWeight: 800,
    fontSize: 14,
    lineHeight: 1.16,
    textAlign: "center",
    color: disabled ? "#94A3B8" : active ? "#0B63D1" : "#0B1F33",
    background: active ? "rgba(11,99,209,0.08)" : "#F8FBFF",
    border: active
      ? "1px solid rgba(11,99,209,0.14)"
      : "1px solid rgba(11,31,51,0.08)",
    pointerEvents: "auto",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.7 : 1,
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
  };
}

function bottomNav(): React.CSSProperties {
  return {
    position: "fixed",
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%",
    maxWidth: "100vw",
    boxSizing: "border-box",
    zIndex: 180,
    flexShrink: 0,
    display: "grid",
    gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
    gap: 4,
    justifyContent: "stretch",
    overflowX: "hidden",
    overflowY: "hidden",
    padding: "7px 7px calc(9px + env(safe-area-inset-bottom, 0px))",
    background:
      "linear-gradient(180deg, rgba(2,28,48,0.995) 0%, rgba(1,22,39,0.998) 100%)",
    borderTop: "1px solid rgba(85,232,255,0.58)",
    boxShadow:
      "0 -8px 24px rgba(31,203,255,0.18), 0 -12px 32px rgba(117,73,255,0.10), inset 0 1px 0 rgba(255,255,255,0.12), inset 0 10px 24px rgba(8,67,105,0.14)",
    overscrollBehaviorX: "none",
    overscrollBehaviorY: "none",
    touchAction: "manipulation",
    pointerEvents: "none",
    scrollbarWidth: "none",
    msOverflowStyle: "none",
  };
}

function bottomNavItem(active = false, disabled = false): React.CSSProperties {
  return {
    width: "100%",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    height: 76,
    minHeight: 76,
    maxHeight: 76,
    padding: "4px 2px 5px",
    borderRadius: 18,
    textDecoration: "none",
    textAlign: "center",
    fontSize: 10.5,
    fontWeight: active ? 900 : 800,
    color: disabled ? "#70869A" : active ? "#FFFFFF" : "#E6F0F8",
    background: active
      ? "linear-gradient(145deg, rgba(10,79,145,0.96) 0%, rgba(49,38,145,0.96) 100%)"
      : "transparent",
    whiteSpace: "normal",
    overflow: "hidden",
    pointerEvents: "auto",
    touchAction: "manipulation",
    cursor: disabled ? "not-allowed" : "pointer",
    textShadow: active ? "0 1px 8px rgba(0,0,0,0.36)" : "none",
    opacity: disabled ? 0.7 : 1,
    ...authenticatedStaticNeonAction(
      "cyanViolet",
      active ? "strong" : "quiet"
    ),
  };
}

function bottomNavIcon(active = false, disabled = false): React.CSSProperties {
  return {
    width: 40,
    height: 40,
    minWidth: 40,
    minHeight: 40,
    maxWidth: 40,
    maxHeight: 40,
    display: "grid",
    placeItems: "center",
    borderRadius: 15,
    background: active
      ? "linear-gradient(180deg, #FFFDF7 0%, #F7EBCB 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(222,230,237,0.94) 100%)",
    border: active
      ? "1px solid rgba(214,170,69,0.72)"
      : "1px solid rgba(255,255,255,0.62)",
    boxShadow: active
      ? "0 5px 14px rgba(0,0,0,0.28), 0 0 13px rgba(85,232,255,0.40)"
      : "0 4px 10px rgba(0,0,0,0.24), 0 0 8px rgba(85,232,255,0.18)",
    opacity: disabled ? 0.62 : 1,
    overflow: "hidden",
    flexShrink: 0,
  };
}

function bottomNavLabel(): React.CSSProperties {
  return {
    width: "100%",
    minWidth: 0,
    lineHeight: 1.05,
    maxHeight: 24,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    textAlign: "center",
    overflowWrap: "normal",
    wordBreak: "normal",
  };
}

function sourceReturnStrip(isMobile: boolean): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: isMobile ? "1fr" : "minmax(0, 1fr) auto",
    gap: isMobile ? 0 : 12,
    alignItems: "center",
    marginBottom: isMobile ? 10 : 16,
    padding: isMobile ? 6 : "12px 14px",
    borderRadius: isMobile ? 14 : 16,
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(247,251,255,0.98) 100%)",
    border: "1px solid rgba(29,95,212,0.12)",
    boxShadow: isMobile
      ? "0 7px 16px rgba(15,23,42,0.06)"
      : "0 10px 22px rgba(15,23,42,0.07)",
    overflow: "hidden",
    overflowAnchor: "none",
    transition: "none",
  };
}

function sourceReturnCopy(): React.CSSProperties {
  return {
    minWidth: 0,
    display: "grid",
    gap: 2,
  };
}

function sourceReturnEyebrow(): React.CSSProperties {
  return {
    color: "#64748B",
    fontSize: 11,
    fontWeight: 900,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
  };
}

function sourceReturnTitle(): React.CSSProperties {
  return {
    color: "#0B1F33",
    fontSize: 15,
    fontWeight: 900,
    lineHeight: 1.16,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  };
}

function sourceReturnButton(isMobile: boolean): React.CSSProperties {
  return {
    width: isMobile ? "100%" : undefined,
    minHeight: isMobile ? 44 : 40,
    height: isMobile ? 44 : 40,
    maxHeight: isMobile ? 44 : 40,
    borderRadius: 12,
    padding: "9px 12px",
    whiteSpace: "nowrap",
    fontSize: 13,
  };
}

type AppLayoutInitialAuthContext = {
  me: any;
  currentClan: any;
};

type AppLayoutProps = {
  initialAuthContext?: AppLayoutInitialAuthContext;
};

export default function AppLayout({ initialAuthContext }: AppLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const activeCommunityId = useMemo(
    () => communityIdFromSearch(location.search),
    [location.search]
  );

  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return isCompactAppViewport();
  });

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isActionsOpen, setIsActionsOpen] = useState(false);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(() =>
    getCurrentGsnAppBadgeCount()
  );
  const [trustSlipShareOpen, setTrustSlipShareOpen] = useState(false);
  const [trustSlipSharePurpose, setTrustSlipSharePurpose] =
    useState<TrustSlipSharePurposeKey>("work");
  const [trustSlipShareNotice, setTrustSlipShareNotice] = useState("");
  const [myGmfnId, setMyGmfnId] = useState<string>(() => getStoredGmfnId() || "");
  const [myRole, setMyRole] = useState<string>(() => cachedNonAdminRole());
  const [myClanRole, setMyClanRole] = useState<string>("");
  const [hasVerifiedAdminContext, setHasVerifiedAdminContext] = useState(false);

  const isAdmin = useMemo(() => {
    const role = String(myRole || "").trim().toLowerCase();
    return hasVerifiedAdminContext && role === "admin";
  }, [hasVerifiedAdminContext, myRole]);

  const isClanAdmin = useMemo(() => {
    const role = String(myClanRole || "").trim().toLowerCase();
    return hasVerifiedAdminContext && role === "admin";
  }, [hasVerifiedAdminContext, myClanRole]);

  const isPilotAdminIdentity = useMemo(
    () => hasVerifiedAdminContext && isPilotAdminGmfnId(myGmfnId),
    [hasVerifiedAdminContext, myGmfnId]
  );

  const canUseAdminTools = useMemo(
    () => isAdmin || isClanAdmin || isPilotAdminIdentity,
    [isAdmin, isClanAdmin, isPilotAdminIdentity]
  );

  const refreshIdentityContext = useCallback(
    async (shouldApply: () => boolean = () => true) => {
      const cachedRole = cachedNonAdminRole();
      if (cachedRole && shouldApply()) {
        setMyRole(cachedRole);
      }

      const hasInitialContext = Boolean(initialAuthContext);
      const [me, currentClan] = hasInitialContext
        ? [initialAuthContext?.me || null, initialAuthContext?.currentClan || null]
        : await Promise.all([
            getMe().catch(() => null),
            getCurrentClan().catch(() => null),
          ]);
      if (!shouldApply()) return;

      const fetchedGmfnId = normalizeShellGmfnId(
        me?.gmfn_id || me?.gmfnId || me?.gmfnID
      );
      const gmfnId = fetchedGmfnId || normalizeShellGmfnId(getStoredGmfnId());
      const fetchedRole = readPayloadRole(me);
      const verifiedPilotAdmin = isPilotAdminGmfnId(fetchedGmfnId);
      const role = fetchedRole || (verifiedPilotAdmin ? "admin" : cachedRole);
      const clanRole = String(
        currentClan?.role ||
          currentClan?.member_role ||
          currentClan?.membership_role ||
          currentClan?.participant_role ||
          ""
      )
        .trim()
        .toLowerCase();

      setMyGmfnId(gmfnId);
      setMyRole(role);
      setMyClanRole(clanRole);
      setHasVerifiedAdminContext(
        Boolean(me) &&
          (fetchedRole === "admin" || clanRole === "admin" || verifiedPilotAdmin)
      );
      if (fetchedRole || verifiedPilotAdmin) {
        writeRole(role);
      } else if (readRole() === "admin") {
        writeRole("");
      }
    },
    [initialAuthContext]
  );

  useEffect(() => {
    let alive = true;

    void refreshIdentityContext(() => alive);

    return () => {
      alive = false;
    };
  }, [refreshIdentityContext]);

  useEffect(() => {
    preloadCoreAppRoutes();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleBadgeCountChanged(event: Event) {
      const detail = (event as CustomEvent<{ unreadCount?: number }>).detail;
      const nextCount = Number(
        detail?.unreadCount ?? getCurrentGsnAppBadgeCount()
      );
      setUnreadNotificationCount(
        Number.isFinite(nextCount) && nextCount > 0 ? Math.floor(nextCount) : 0
      );
    }

    window.addEventListener(
      GSN_APP_BADGE_COUNT_CHANGED_EVENT,
      handleBadgeCountChanged
    );
    void refreshGsnAppBadge();

    return () => {
      window.removeEventListener(
        GSN_APP_BADGE_COUNT_CHANGED_EVENT,
        handleBadgeCountChanged
      );
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleResize() {
      setIsMobile(isCompactAppViewport());
    }

    handleResize();
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    window.addEventListener("pageshow", handleResize);
    window.visualViewport?.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
      window.removeEventListener("pageshow", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
    };
  }, []);

  const myShopGalleryTo = useMemo(() => {
    if (location.pathname.startsWith("/shop/")) {
      return `${location.pathname}${location.search || ""}${location.hash || ""}`;
    }

    if (myGmfnId) {
      return publicShopPath(myGmfnId);
    }

    return `${location.pathname}${location.search || ""}${location.hash || ""}`;
  }, [location.hash, location.pathname, location.search, myGmfnId]);

  const myShopGalleryDisabled = !location.pathname.startsWith("/shop/") && !myGmfnId;

  const taskMode = useMemo(
    () => getTaskModeMeta(location.pathname),
    [location.pathname]
  );

  const primaryItems = useMemo(
    () =>
      buildPrimaryItems(
        canUseAdminTools,
        myShopGalleryTo,
        myShopGalleryDisabled
      ),
    [canUseAdminTools, myShopGalleryDisabled, myShopGalleryTo]
  );

  const trustPassportItems = useMemo(() => buildTrustPassportItems(), []);
  const commerceItems = useMemo(() => buildCommerceItems(), []);
  const identityItems = useMemo(() => buildIdentityItems(), []);
  const financeToolsItems = useMemo(() => buildFinanceToolsItems(), []);
  const loansItems = useMemo(() => buildLoansItems(), []);

  const groups = useMemo<NavGroup[]>(() => {
    return [
      {
        key: "primary",
        label: "Main",
        hint:
          canUseAdminTools
            ? "Start with Dashboard, Community Home, Marketplace, Shop, Finance, Trust, and Support. Admin appears only when allowed."
            : "Start with Dashboard, Community Home, Marketplace, Shop, Finance, Trust, and Support.",
        items: primaryItems,
      },
      {
        key: "commerce",
        label: "Shop",
        hint:
          "Shop Control is the owner workspace. The public shop remains in the main area.",
        items: commerceItems,
      },
      {
        key: "finance-tools",
        label: "Money",
        hint:
          "Money In, Money Out, rails, and payout details stay together.",
        items: financeToolsItems,
      },
      {
        key: "trust-passport",
        label: "Trust",
        hint:
          "TrustSlip and deeper trust records stay together.",
        items: trustPassportItems,
      },
      {
        key: "identity",
        label: "Account",
        hint:
          "Identity, notifications, help, guide, and settings live here.",
        items: identityItems,
      },
      {
        key: "support",
        label: "Support",
        hint:
          "Open support when money or account issues need attention.",
        items: loansItems,
      },
    ];
  }, [
    primaryItems,
    canUseAdminTools,
    commerceItems,
    financeToolsItems,
    trustPassportItems,
    identityItems,
    loansItems,
  ]);

  const displayedGroups = useMemo(() => {
    if (!taskMode) return groups;
    return groups.filter((group) => group.key === "primary");
  }, [groups, taskMode]);

  const firstOpenGroup = useMemo(() => {
    const found = displayedGroups.find((group) =>
      group.items.some((item) =>
        isItemActive(item, location.pathname, location.search)
      )
    );
    return found?.key || "primary";
  }, [displayedGroups, location.pathname, location.search]);

  const [openGroup, setOpenGroup] = useState<string>(firstOpenGroup);

  useEffect(() => {
    if (!openGroup) {
      setOpenGroup(firstOpenGroup);
      return;
    }

    const stillExists = displayedGroups.some((group) => group.key === openGroup);
    if (!stillExists) {
      setOpenGroup(firstOpenGroup);
    }
  }, [displayedGroups, firstOpenGroup, openGroup]);

  useEffect(() => {
    setIsDrawerOpen(false);
    setIsActionsOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!isMobile) {
      setIsDrawerOpen(false);
      setIsActionsOpen(false);
    }
  }, [isMobile]);

  useEffect(() => {
    const usageEntry = getDashboardAppUsageEntryFromLocation(
      location.pathname,
      location.search
    );
    if (!usageEntry) return;

    recordDashboardAppUsage(usageEntry);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!isMobile) return;

    const previousOverflow = document.body.style.overflow;
    const shouldLock = isDrawerOpen || isActionsOpen;
    document.body.style.overflow = shouldLock ? "hidden" : "";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isDrawerOpen, isActionsOpen, isMobile]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isDrawerOpen && !isActionsOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsDrawerOpen(false);
        setIsActionsOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDrawerOpen, isActionsOpen]);

  function toggleGroup(key: string) {
    setOpenGroup((prev) => (prev === key ? "" : key));
  }

  function openDrawer() {
    const cachedRole = cachedNonAdminRole();
    if (cachedRole) {
      setMyRole(cachedRole);
    }
    const cachedGmfnId = getStoredGmfnId();
    if (cachedGmfnId) {
      setMyGmfnId(cachedGmfnId);
    }
    void refreshIdentityContext();
    setIsActionsOpen(false);
    setIsDrawerOpen(true);
  }

  function closeDrawer() {
    setIsDrawerOpen(false);
  }

  function openActions() {
    const cachedRole = cachedNonAdminRole();
    if (cachedRole) {
      setMyRole(cachedRole);
    }
    const cachedGmfnId = getStoredGmfnId();
    if (cachedGmfnId) {
      setMyGmfnId(cachedGmfnId);
    }
    void refreshIdentityContext();
    setIsDrawerOpen(false);
    setIsActionsOpen(true);
  }

  function closeActions() {
    setIsActionsOpen(false);
  }

  function closeDrawerAfterNavigation() {
    window.setTimeout(() => setIsDrawerOpen(false), 0);
  }

  function closeActionsAfterNavigation() {
    window.setTimeout(() => setIsActionsOpen(false), 0);
  }

  function warmRouteBeforeNavigation(to: string): void {
    preloadRouteForPath(contextualizeAppNavTarget(to, activeCommunityId));
  }

  function handleLogout() {
    logout();
    setHasVerifiedAdminContext(false);
    setMyRole("");
    setMyClanRole("");
    setIsDrawerOpen(false);
    setIsActionsOpen(false);
    navigate("/login?force=1", { replace: true });
  }

  const routeMeta = findCurrentRouteMeta(
    location.pathname,
    location.search,
    groups,
    canUseAdminTools,
    taskMode
  );
  const originPath = originPathFromState(location);
  const originRoute = originPath ? routeParts(originPath) : null;
  const originMeta = originRoute
    ? findCurrentRouteMeta(
        originRoute.pathname,
        originRoute.search,
        groups,
        canUseAdminTools,
        null
      )
    : null;

  const pageActions = useMemo(
    () =>
      taskMode
        ? taskMode.actions
        : getPageActions(
            location.pathname,
            location.search,
            myShopGalleryTo,
            canUseAdminTools,
            myShopGalleryDisabled
          ),
    [
      taskMode,
      location.pathname,
      location.search,
      myShopGalleryTo,
      canUseAdminTools,
      myShopGalleryDisabled,
    ]
  );

  const mobileBottomItems = useMemo<NavLinkItem[]>(() => {
    const items: NavLinkItem[] = [
      {
        ...makeShopGalleryItem(myShopGalleryTo, myShopGalleryDisabled),
        label: "Shop",
      },
      {
        label: "Community Home",
        to: "/app/community",
        match: (pathname) =>
          pathname === "/app/community" ||
          pathname.startsWith("/app/community/"),
      },
      makeMarketplaceItem(),
      makeDashboardItem(),
      makeProfileItem(),
    ];

    return items;
  }, [myShopGalleryDisabled, myShopGalleryTo]);

  const mobileDrawerGroups = useMemo<MobileDrawerGroup[]>(() => {
    if (taskMode) {
      return [
        {
          title: "Focused task",
          debugKey: "focused-task",
          items: taskMode.actions,
          variant: "main",
        },
      ];
    }

    return [
      {
        title: "Main",
        debugKey: "main-movement",
        items: primaryItems,
        variant: "main",
      },
      {
        title: "Shop",
        debugKey: "tools-resources",
        items: commerceItems,
        variant: "tools",
      },
      {
        title: "Money",
        debugKey: "finance-tools",
        items: financeToolsItems,
        variant: "tools",
      },
      {
        title: "Trust",
        debugKey: "trust-detail",
        items: trustPassportItems,
        variant: "tools",
      },
      {
        title: "Account",
        debugKey: "identity-settings",
        items: identityItems,
        variant: "tools",
      },
      {
        title: "Support",
        debugKey: "quick-actions",
        items: loansItems,
        variant: "quick",
      },
    ];
  }, [
    taskMode,
    primaryItems,
    commerceItems,
    financeToolsItems,
    trustPassportItems,
    identityItems,
    loansItems,
  ]);

  const selectedTrustSlipSharePurpose = useMemo(
    () =>
      TRUST_SLIP_SHARE_PURPOSES.find(
        (purpose) => purpose.key === trustSlipSharePurpose
      ) || TRUST_SLIP_SHARE_PURPOSES[0],
    [trustSlipSharePurpose]
  );
  const selectedTrustSlipPurposePath = useMemo(
    () =>
      trustSlipPurposePath(
        selectedTrustSlipSharePurpose,
        activeCommunityId,
        "trust-slip-purpose-selection"
      ),
    [activeCommunityId, selectedTrustSlipSharePurpose]
  );
  const selectedTrustSlipSharePath = useMemo(
    () =>
      trustSlipPurposePath(
        selectedTrustSlipSharePurpose,
        activeCommunityId,
        "public-decision-pack-share"
      ),
    [activeCommunityId, selectedTrustSlipSharePurpose]
  );

  const showMobileBottomRail =
    isMobile && (!taskMode || shouldKeepBottomRailInTaskMode(location.pathname));
  const isDemandBoxRoute = isMobile && location.pathname === "/app/demand-box";

  async function shareSelectedTrustSlipPurpose() {
    setTrustSlipShareNotice(
      "Open TrustSlip, choose the community, refresh the record, then copy the final public link."
    );
    navigate(selectedTrustSlipSharePath);
    setIsActionsOpen(false);
  }

  return (
    <div
      data-gmfn-shell-mode={isMobile ? "compact" : "desktop"}
      data-gsn-demand-box-shell={isDemandBoxRoute ? "neon" : undefined}
      style={{
        ...(isMobile ? mobileShell() : desktopShell()),
        ...(isDemandBoxRoute
          ? {
              background:
                "radial-gradient(circle at 8% 24%, rgba(0,219,255,0.14) 0%, rgba(0,219,255,0) 30%), radial-gradient(circle at 92% 54%, rgba(220,38,255,0.14) 0%, rgba(220,38,255,0) 32%), #02182B",
            }
          : {}),
      }}
    >
      {!isMobile ? (
        <aside style={sidebar()}>
          <StableCtaLink
            to="/app/dashboard"
            kind="soft"
            fullWidth
            debugId="app-layout.brand.dashboard"
            style={{
              display: "block",
              padding: 0,
              minHeight: 0,
              border: "none",
              background: "transparent",
              boxShadow: "none",
              textDecoration: "none",
              color: "inherit",
              textAlign: "left",
            }}
          >
            <div style={brandCard()}>
              <div style={brandEyebrow()}>GSN</div>
              <div style={brandTitle()}>Member workspace</div>
              <div style={brandText()}>
                A guided, calmer workspace for community movement, marketplace,
                finance, trust, identity, and support.
              </div>
            </div>
          </StableCtaLink>

          <div style={noteCard()}>
            <div style={noteTitle()}>
              {taskMode ? "Task focus mode" : "Movement order"}
            </div>
            <div style={noteText()}>
                {taskMode
                  ? taskMode.hint
                  : "Dashboard leads to Community Home. Community Home leads to Marketplace. Marketplace leads to Shop, Finance, and Trust Passport when deeper work is needed."}
            </div>
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {displayedGroups.map((group) => {
              const groupActive = group.items.some((item) =>
                isItemActive(item, location.pathname, location.search)
              );
              const expanded = openGroup === group.key || groupActive;

              return (
                <div key={group.key} style={groupCard()}>
                  <StableButton
                    onClick={() => toggleGroup(group.key)}
                    aria-expanded={expanded}
                    kind="soft"
                    debugId={`app-layout.desktop-group.${group.key}.toggle`}
                    style={groupHeader(groupActive)}
                  >
                    <span>{group.label}</span>
                    <span style={{ fontSize: 16, lineHeight: 1 }}>
                      {expanded ? "-" : "+"}
                    </span>
                  </StableButton>

                  {expanded ? (
                    <>
                      {group.hint ? (
                        <div style={groupHint()}>{group.hint}</div>
                      ) : null}

                      <div
                        style={{
                          marginTop: 10,
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                        }}
                      >
                        {group.items.map((item) => (
                          <StableCtaLink
                            key={`${group.key}-${item.label}-${item.to}`}
                            to={contextualizeAppNavTarget(
                              item.to,
                              activeCommunityId
                            )}
                            kind="soft"
                            disabled={!!item.disabled}
                            onFocus={() => warmRouteBeforeNavigation(item.to)}
                            onPointerDown={() => warmRouteBeforeNavigation(item.to)}
                            onPointerEnter={() => warmRouteBeforeNavigation(item.to)}
                            debugId={`app-layout.desktop-nav.${group.key}.${item.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                            style={navItem(
                              isItemActive(item, location.pathname, location.search),
                              !!item.disabled
                            )}
                          >
                            {item.label}
                          </StableCtaLink>
                        ))}
                      </div>
                    </>
                  ) : null}
                </div>
              );
            })}
          </nav>

          <div style={{ marginTop: "auto", paddingTop: 16 }}>
            <StableButton
              onClick={handleLogout}
              kind="soft"
              debugId="app-layout.desktop.logout"
              style={groupHeader(false)}
            >
              <span>Log out</span>
              <span style={{ fontSize: 16, lineHeight: 1 }}>&rarr;</span>
            </StableButton>
            <div style={groupHint()}>
              Leave the workspace cleanly and return to the sign-in screen.
            </div>
          </div>
        </aside>
      ) : (
        <>
          <header
            style={{
              ...mobileTopBar(),
              ...(isDemandBoxRoute
                ? {
                    padding: "12px 14px 10px",
                    background: "rgba(2,24,43,0.98)",
                    borderBottom: "1px solid rgba(0,220,255,0.18)",
                    boxShadow: "0 8px 24px rgba(0,0,0,0.24)",
                  }
                : {}),
            }}
          >
            <StableButton
              onClick={openDrawer}
              aria-label={
                unreadNotificationCount > 0
                  ? `Open navigation, ${unreadNotificationCount} unread notification${
                      unreadNotificationCount === 1 ? "" : "s"
                    }`
                  : "Open navigation"
              }
              kind="secondary"
              debugId="app-layout.mobile.open-navigation"
              style={{
                ...mobileIconButton(),
                position: "relative",
                ...(isDemandBoxRoute
                  ? {
                      color: "#F8FBFF",
                      background: "rgba(4,39,68,0.92)",
                      border: "1px solid #55E8FF",
                      boxShadow:
                        "0 0 0 1px rgba(255,255,255,0.18) inset, 0 0 10px rgba(0,224,255,0.82), 0 0 18px rgba(221,43,255,0.50)",
                    }
                  : {}),
              }}
            >
              <MobileTopIcon name="menu" />
              Menu
              {unreadNotificationCount > 0 ? (
                <span
                  data-gsn-shell-notification-badge="menu"
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    top: -7,
                    right: -7,
                    minWidth: 23,
                    height: 23,
                    padding: "0 6px",
                    borderRadius: 999,
                    display: "grid",
                    placeItems: "center",
                    background: "#E53935",
                    border: "2px solid #FFFFFF",
                    color: "#FFFFFF",
                    fontSize: 11,
                    fontWeight: 1000,
                    lineHeight: 1,
                    boxShadow: "0 4px 10px rgba(138,18,18,0.34)",
                  }}
                >
                  {unreadNotificationCount > 99
                    ? "99+"
                    : unreadNotificationCount}
                </span>
              ) : null}
            </StableButton>

            <div style={mobileTopMeta()}>
              <div
                data-gmfn-mobile-top-eyebrow="true"
                style={{
                  ...mobileTopEyebrow(),
                  ...(isDemandBoxRoute ? { display: "none" } : {}),
                }}
              >
                {routeMeta.section}
              </div>
              <div
                data-gmfn-mobile-top-title="true"
                style={{
                  ...mobileTopTitle(),
                  ...(isDemandBoxRoute
                    ? {
                        color: "#FFFFFF",
                        fontSize: 25,
                        textShadow: "0 0 14px rgba(111,224,255,0.26)",
                      }
                    : {}),
                }}
              >
                {routeMeta.page}
              </div>
            </div>

            <StableButton
              onClick={openActions}
              aria-label="Open page actions"
              kind="secondary"
              debugId="app-layout.mobile.open-tools"
              style={{
                ...mobileIconButton(),
                ...(isDemandBoxRoute
                  ? {
                      color: "#F8FBFF",
                      background: "rgba(4,39,68,0.92)",
                      border: "1px solid #55E8FF",
                      boxShadow:
                        "0 0 0 1px rgba(255,255,255,0.18) inset, 0 0 10px rgba(0,224,255,0.82), 0 0 18px rgba(221,43,255,0.50)",
                    }
                  : {}),
              }}
            >
              <MobileTopIcon name="tools" />
              Tools
            </StableButton>
          </header>

          <div
            style={overlayBackdrop(isDrawerOpen, 1290)}
            onClick={closeDrawer}
          />

          <aside
            style={drawerPanel(isDrawerOpen)}
            aria-hidden={!isDrawerOpen}
            data-gmfn-mobile-overlay="drawer"
            data-gmfn-mobile-overlay-open={isDrawerOpen ? "true" : "false"}
          >
            <div style={drawerHeader()}>
              <div>
                <div style={brandEyebrow()}>GSN</div>
                <div
                  style={{
                    marginTop: 5,
                    fontSize: 18,
                    fontWeight: 900,
                    letterSpacing: 0.2,
                  }}
                >
                  Navigation
                </div>
              </div>

              <StableButton
                onClick={closeDrawer}
                aria-label="Close navigation"
                kind="soft"
                debugId="app-layout.mobile.close-navigation"
                style={overlayCloseButton(true)}
              >
                x
              </StableButton>
            </div>

            <div style={drawerBrandCard()}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  gap: 12,
                  alignItems: "center",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={brandEyebrow()}>
                    {taskMode ? "Focused task" : "You are here"}
                  </div>
                  <div
                    style={{
                      marginTop: 5,
                      fontSize: 20,
                      fontWeight: 1000,
                      lineHeight: 1.1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {taskMode ? taskMode.title : routeMeta.page}
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 999,
                    background: "#74AAE2",
                    boxShadow: "0 0 0 6px rgba(116,170,226,0.14)",
                  }}
                />
              </div>
              {taskMode ? (
                <div
                  style={{
                    ...brandText(),
                    marginTop: 7,
                    fontSize: 12,
                    lineHeight: 1.36,
                  }}
                >
                  {taskMode.hint}
                </div>
              ) : null}
            </div>

            {unreadNotificationCount > 0 ? (
              <StableCtaLink
                to={APP_ROUTES.NOTIFICATIONS}
                kind="soft"
                onClick={closeDrawerAfterNavigation}
                onFocus={() => warmRouteBeforeNavigation(APP_ROUTES.NOTIFICATIONS)}
                onPointerDown={() => warmRouteBeforeNavigation(APP_ROUTES.NOTIFICATIONS)}
                onPointerEnter={() => warmRouteBeforeNavigation(APP_ROUTES.NOTIFICATIONS)}
                debugId="app-layout.drawer.unread-notifications"
                data-gsn-shell-notification-shortcut="true"
                style={{
                  ...drawerLink(false, false),
                  marginTop: 12,
                  height: 62,
                  minHeight: 62,
                  maxHeight: 62,
                  display: "grid",
                  gridTemplateColumns: "42px minmax(0, 1fr) auto",
                  gap: 10,
                  background:
                    "linear-gradient(135deg, rgba(11,99,209,0.98) 0%, rgba(8,35,58,0.98) 100%)",
                  border: "1px solid rgba(116,202,255,0.66)",
                }}
              >
                <GsnRealisticIcon
                  name="records-folder"
                  size={38}
                  decorative
                />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14.5, fontWeight: 1000 }}>
                    Notifications
                  </span>
                  <span
                    style={{
                      display: "block",
                      marginTop: 3,
                      color: "rgba(255,255,255,0.78)",
                      fontSize: 11.5,
                      fontWeight: 760,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Open your unread items and their next steps
                  </span>
                </span>
                <span
                  aria-label={`${unreadNotificationCount} unread`}
                  style={{
                    minWidth: 34,
                    height: 34,
                    padding: "0 8px",
                    borderRadius: 999,
                    display: "grid",
                    placeItems: "center",
                    background: "#E53935",
                    border: "2px solid rgba(255,255,255,0.9)",
                    color: "#FFFFFF",
                    fontSize: 13,
                    fontWeight: 1000,
                  }}
                >
                  {unreadNotificationCount > 99
                    ? "99+"
                    : unreadNotificationCount}
                </span>
              </StableCtaLink>
            ) : null}

            {mobileDrawerGroups.map((group) => (
              <div key={group.title}>
                <div style={drawerSectionTitle()}>{group.title}</div>

                <div
                  style={drawerLinkGrid()}
                >
                  {group.items.map((item) => (
                    <StableCtaLink
                      key={`${group.title}-${item.label}-${item.to}`}
                      to={contextualizeAppNavTarget(
                        item.to,
                        activeCommunityId
                      )}
                      kind="soft"
                      disabled={!!item.disabled}
                      onClick={closeDrawerAfterNavigation}
                      onFocus={() => warmRouteBeforeNavigation(item.to)}
                      onPointerDown={() => warmRouteBeforeNavigation(item.to)}
                      onPointerEnter={() => warmRouteBeforeNavigation(item.to)}
                      debugId={`app-layout.drawer.${group.debugKey}.${item.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                      style={drawerLink(
                              isItemActive(item, location.pathname, location.search),
                              !!item.disabled
                            )}
                    >
                      <span
                        style={{
                          width: "100%",
                          minWidth: 0,
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <span
                          style={{
                            minWidth: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {item.label}
                        </span>
                        {item.to === APP_ROUTES.NOTIFICATIONS &&
                        unreadNotificationCount > 0 ? (
                          <span
                            aria-label={`${unreadNotificationCount} unread`}
                            style={{
                              marginLeft: "auto",
                              minWidth: 28,
                              height: 28,
                              padding: "0 7px",
                              borderRadius: 999,
                              display: "grid",
                              placeItems: "center",
                              background: "#E53935",
                              color: "#FFFFFF",
                              fontSize: 11.5,
                              fontWeight: 1000,
                            }}
                          >
                            {unreadNotificationCount > 99
                              ? "99+"
                              : unreadNotificationCount}
                          </span>
                        ) : null}
                      </span>
                    </StableCtaLink>
                  ))}
                </div>
              </div>
            ))}

            <div style={{ marginTop: 18 }}>
              <div style={drawerSectionTitle()}>Session</div>
              <StableButton
                onClick={handleLogout}
                kind="soft"
                debugId="app-layout.drawer.logout"
                style={drawerLink(false, false)}
              >
                Log out
              </StableButton>
            </div>
          </aside>

          <div
            style={overlayBackdrop(isActionsOpen, 1290)}
            onClick={closeActions}
          />

          <div
            style={{
              ...actionsPanel(isActionsOpen),
              pointerEvents:
                isActionsOpen ? "auto" : "none",
            }}
            aria-hidden={!isActionsOpen}
            data-gmfn-mobile-overlay="tools"
            data-gmfn-mobile-overlay-open={isActionsOpen ? "true" : "false"}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 14,
              }}
            >
              <div>
                <div style={actionsTitle()}>
                  {taskMode ? "Current action" : "Tools and verification"}
                </div>
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 18,
                    fontWeight: 900,
                    color: "#0B1F33",
                  }}
                >
                  {taskMode ? taskMode.title : "Share TrustSlip"}
                </div>
              </div>

              <StableButton
                onClick={closeActions}
                aria-label="Close page actions"
                kind="soft"
                debugId="app-layout.mobile.close-tools"
                style={overlayCloseButton(false)}
              >
                x
              </StableButton>
            </div>

            <div
              style={{
                color: "#5D7389",
                fontSize: 14,
                lineHeight: 1.55,
                marginBottom: 12,
              }}
            >
              {taskMode
                ? "Finish this step first, or choose where you want to go next."
                : "Choose why you are sharing. Refresh if needed, then share."}
            </div>

            {taskMode ? (
              <div style={{ display: "grid", gap: 8 }}>
                {pageActions.map((item) => (
                  <StableCtaLink
                    key={`page-action-${item.label}-${item.to}`}
                    to={contextualizeAppNavTarget(item.to, activeCommunityId)}
                    kind="secondary"
                    disabled={!!item.disabled}
                    onClick={closeActionsAfterNavigation}
                    onFocus={() => warmRouteBeforeNavigation(item.to)}
                    onPointerDown={() => warmRouteBeforeNavigation(item.to)}
                    onPointerEnter={() => warmRouteBeforeNavigation(item.to)}
                    debugId={`app-layout.page-action.${item.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                    style={actionsLink(
                      isItemActive(item, location.pathname, location.search),
                      !!item.disabled
                    )}
                  >
                    {item.label}
                  </StableCtaLink>
                ))}
              </div>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                <StableButton
                  type="button"
                  onClick={() => setTrustSlipShareOpen((open) => !open)}
                  kind="secondary"
                  debugId="app-layout.tools.share-trustslip.toggle"
                  aria-expanded={trustSlipShareOpen}
                  style={{
                    ...actionsLink(false, false),
                    height: 54,
                    minHeight: 54,
                    maxHeight: 54,
                    justifyContent: "space-between",
                    background:
                      "linear-gradient(180deg, #0B1F33 0%, #123A5A 100%)",
                    color: "#FFF8DC",
                    border: "1px solid rgba(214,170,69,0.30)",
                  }}
                >
                  <span>Share TrustSlip</span>
                  <span aria-hidden="true">{trustSlipShareOpen ? "-" : "+"}</span>
                </StableButton>

                {trustSlipShareOpen ? (
                  <div
                    style={{
                      borderRadius: 16,
                      border: "1px solid rgba(214,170,69,0.20)",
                      background:
                        "linear-gradient(180deg, #FFFDF7 0%, #F8FBFF 100%)",
                      padding: 10,
                      display: "grid",
                      gap: 9,
                    }}
                  >
                    <div style={actionsTitle()}>Choose reason</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
                      {TRUST_SLIP_SHARE_PURPOSES.map((purpose) => {
                        const active = purpose.key === selectedTrustSlipSharePurpose.key;
                        return (
                          <StableButton
                            key={purpose.key}
                            type="button"
                            kind="secondary"
                            aria-pressed={active}
                            onClick={() => setTrustSlipSharePurpose(purpose.key)}
                            debugId={`app-layout.tools.trustslip-purpose.${purpose.key}`}
                            style={{
                              ...actionsLink(active, false),
                              height: 48,
                              minHeight: 48,
                              maxHeight: 48,
                              fontSize: 12.5,
                              whiteSpace: "normal",
                              lineHeight: 1.12,
                              background: active ? "#EAF4FF" : "#FFFFFF",
                            }}
                          >
                            {purpose.label}
                          </StableButton>
                        );
                      })}
                    </div>

                    <div
                      style={{
                        borderRadius: 13,
                        border: "1px solid rgba(11,99,209,0.10)",
                        background: "#FFFFFF",
                        padding: "9px 10px",
                        display: "grid",
                        gap: 6,
                      }}
                    >
                      <div style={{ color: "#0B1F33", fontWeight: 950, fontSize: 13 }}>
                        {selectedTrustSlipSharePurpose.label}
                      </div>
                      <div style={{ color: "#5D7389", fontWeight: 750, fontSize: 12, lineHeight: 1.35 }}>
                        {selectedTrustSlipSharePurpose.purpose}
                      </div>
                      <div style={{ color: "#254E77", fontWeight: 850, fontSize: 11.5, lineHeight: 1.35 }}>
                        Evidence focus: {selectedTrustSlipSharePurpose.recordSummary}.
                      </div>
                    </div>

                    {trustSlipShareNotice ? (
                      <div
                        style={{
                          borderRadius: 12,
                          background: "#F0F7FF",
                          border: "1px solid rgba(11,99,209,0.12)",
                          color: "#254E77",
                          fontSize: 12,
                          fontWeight: 800,
                          lineHeight: 1.35,
                          padding: "8px 9px",
                        }}
                      >
                        {trustSlipShareNotice}
                      </div>
                    ) : null}

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <StableCtaLink
                        to={selectedTrustSlipPurposePath}
                        kind="secondary"
                        onClick={closeActionsAfterNavigation}
                        onFocus={() => warmRouteBeforeNavigation(selectedTrustSlipPurposePath)}
                        onPointerDown={() => warmRouteBeforeNavigation(selectedTrustSlipPurposePath)}
                        onPointerEnter={() => warmRouteBeforeNavigation(selectedTrustSlipPurposePath)}
                        debugId="app-layout.tools.trustslip-refresh"
                        style={actionsLink(false, false)}
                      >
                        Refresh
                      </StableCtaLink>
                      <StableButton
                        type="button"
                        kind="secondary"
                        onClick={() => void shareSelectedTrustSlipPurpose()}
                        debugId="app-layout.tools.trustslip-share"
                        style={{
                          ...actionsLink(false, false),
                          background: "#0B63D1",
                          border: "1px solid rgba(11,99,209,0.22)",
                          color: "#FFFFFF",
                        }}
                      >
                        Open share
                      </StableButton>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </>
      )}

      <main
        data-gmfn-mobile-scroll-root={isMobile ? "true" : undefined}
        style={{
          ...mainContent(isMobile, !!taskMode, showMobileBottomRail),
          ...(isDemandBoxRoute
            ? {
                padding: showMobileBottomRail
                  ? "0 16px calc(108px + env(safe-area-inset-bottom, 0px))"
                  : "0 16px calc(16px + env(safe-area-inset-bottom, 0px))",
                background: "transparent",
              }
            : {}),
        }}
      >
        {originPath && originMeta ? (
          <section
            aria-label="Return to previous page"
            data-source-return-mode={isMobile ? "compact" : "full"}
            style={sourceReturnStrip(isMobile)}
          >
            {!isMobile ? (
              <div style={sourceReturnCopy()}>
                <div style={sourceReturnEyebrow()}>Return path</div>
                <div style={sourceReturnTitle()}>
                  Back to {originMeta.page}
                </div>
              </div>
            ) : null}
            <StableCtaLink
              to={originPath}
              preserveOrigin={false}
              kind="secondary"
              stableHeight={isMobile ? 44 : 40}
              debugId="app-layout.source-return"
              style={sourceReturnButton(isMobile)}
            >
              {isMobile ? `Back to ${originMeta.page}` : "Back"}
            </StableCtaLink>
          </section>
        ) : null}
        <WorkspaceCompanionBridge />
        <WorkspaceSettingsBridge />
        <Outlet context={{ myShopGalleryTo, myShopGalleryDisabled }} />
      </main>

      <GsnPersonalAssistant
        key={myGmfnId || String(initialAuthContext?.me?.id || "authenticated-member")}
        communityId={activeCommunityId || null}
        isCompact={isMobile}
        memberKey={myGmfnId || String(initialAuthContext?.me?.id || "")}
        memberRole={myClanRole || myRole || "member"}
      />

      {showMobileBottomRail ? (
        <nav
          data-gmfn-bottom-nav="true"
          data-gsn-authenticated-tab-standard="realistic-3d-neon-v1"
          aria-label="Primary navigation"
          style={bottomNav()}
        >
          {mobileBottomItems.map((item) => {
            const active = isItemActive(
              item,
              location.pathname,
              location.search
            );
            return (
              <StableCtaLink
                key={`bottom-${item.label}-${item.to}`}
                to={contextualizeAppNavTarget(item.to, activeCommunityId)}
                kind="soft"
                disabled={!!item.disabled}
                aria-current={active ? "page" : undefined}
                onFocus={() => warmRouteBeforeNavigation(item.to)}
                onPointerDown={() => warmRouteBeforeNavigation(item.to)}
                onPointerEnter={() => warmRouteBeforeNavigation(item.to)}
                data-gmfn-bottom-nav-item="true"
                data-bottom-nav-active={active ? "true" : "false"}
                debugId={`app-layout.bottom-nav.${item.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                style={bottomNavItem(active, !!item.disabled)}
              >
                <span
                  aria-hidden="true"
                  style={bottomNavIcon(active, !!item.disabled)}
                >
                  <GsnRealisticIcon
                    name={navIconForLabel(item.label)}
                    size={36}
                    decorative
                  />
                </span>
                <span style={bottomNavLabel()}>{item.label}</span>
              </StableCtaLink>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
