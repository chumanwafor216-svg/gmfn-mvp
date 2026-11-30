import {
  GSN_FEATURE_GUIDE,
  type GsnFeatureGuideEntry,
} from "./GsnFeatureGuide";

export type GsnMentorFeatureStatus = "live" | "limited" | "planned";

export type GsnMentorContext = {
  pathname?: string;
  hash?: string;
  role?: string;
};

export type GsnMentorFeature = GsnFeatureGuideEntry & {
  status: GsnMentorFeatureStatus;
  availableTo: "authenticated-member" | "shop-owner" | "community-member";
  commonDifficulties?: string[];
};

export type GsnMentorClarificationOption = {
  featureId: string;
  label: string;
  explanation: string;
};

export type GsnMentorResolution =
  | { kind: "match"; feature: GsnMentorFeature }
  | {
      kind: "clarify";
      question: string;
      options: GsnMentorClarificationOption[];
    }
  | { kind: "unknown" };

const REVIEWED_OVERRIDES: Record<string, Partial<GsnMentorFeature>> = {
  "market-wisdom": {
    name: "Legacy",
    answer:
      "Legacy is GSN's learning and mentoring space. It explains one useful lesson in simple words and gives you one practical step.",
    whyItMatters:
      "You can learn from useful business and life knowledge without needing to understand difficult terms first.",
    example:
      "A seller can learn why buyers need clear facts, then add one missing fact to one product today.",
    nextStep:
      "Next step: open your Dashboard and read or listen to today's Legacy lesson.",
    connectsTo: "your Dashboard, audio lessons and Focus Commitments",
    keywords: [
      "legacy",
      "market wisdom",
      "wisdom",
      "lesson",
      "learning",
      "mentor",
      "business guidance",
      "market advice",
    ],
  },
};

const ADDITIONAL_FEATURES: GsnMentorFeature[] = [
  {
    id: "protected-sales",
    name: "Protected sales",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "Protected sales keeps a buyer request, private conversation and agreed Trade Record together before payment or delivery continues.",
    whyItMatters:
      "The buyer and seller can check the same item, quantity, price and delivery or collection choice instead of relying on memory.",
    example:
      "A buyer requests two pairs of shoes, the seller replies, and both people review the same terms before either person reports payment.",
    nextStep:
      "Next step: open Demand Box and choose the request or conversation you want to continue.",
    connectsTo: "Demand Box, Trade Records, payment reporting and fulfilment",
    keywords: [
      "protected sale",
      "protected sales",
      "safe sale",
      "safe selling",
      "buyer protection",
      "seller protection",
    ],
    navigationId: "demand-box",
    commonDifficulties: [
      "The request must exist before a private sales conversation can continue.",
      "GSN records reported payment evidence; it does not pretend it checked a bank transfer.",
    ],
  },
  {
    id: "keep-gsn-nearby",
    name: "Keep GSN nearby",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "Keep GSN nearby means adding a GSN shortcut to your phone home screen or saving the page in your browser.",
    whyItMatters:
      "You can return to GSN quickly without searching for the website each time.",
    example:
      "On iPhone, open GSN in Safari, tap Share, then tap Add to Home Screen. On Android, open the browser menu and choose Add to Home screen or Bookmark.",
    nextStep:
      "Next step: use your browser's Share or menu button and follow the phone steps shown by GSN.",
    connectsTo: "the install help shown on GSN entry and member-guide screens",
    keywords: [
      "keep gsn nearby",
      "keep gsn on my phone",
      "install gsn",
      "add gsn to phone",
      "home screen",
      "phone shortcut",
      "save gsn",
    ],
    commonDifficulties: [
      "iPhone installation uses Safari's Share menu.",
      "Android wording differs by browser, so Bookmark is a safe fallback.",
    ],
  },
  {
    id: "loans",
    name: "Loan Support",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "Loan Support helps you check borrowing readiness, suggestions, guarantees and repayment records already available to you.",
    whyItMatters:
      "It keeps borrowing steps and evidence together without promising that a loan will be approved.",
    example:
      "A member can check what is missing before asking a community or lender for support.",
    nextStep:
      "Next step: open Loan Support and check the stage that needs your attention.",
    connectsTo: "Finance, guarantor support and repayment records",
    keywords: ["loan", "borrow", "borrowing", "repay", "repayment", "guarantor"],
    navigationId: "loans",
  },
  {
    id: "notifications",
    name: "Action Inbox",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "Action Inbox shows GSN notices and tasks that may need your attention.",
    whyItMatters:
      "You can find an invitation, request or follow-up without searching every page.",
    example:
      "A seller can open a new buyer request from the Action Inbox and continue it in Demand Box.",
    nextStep: "Next step: open your Action Inbox and choose one item.",
    connectsTo: "Community, Demand Box and other existing GSN tasks",
    keywords: ["action inbox", "notification", "notifications", "notice", "message"],
    navigationId: "notifications",
  },
  {
    id: "help",
    name: "Help Desk",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "Help Desk is where you can ask for support when a GSN step is not working or you need a person to review the problem.",
    whyItMatters:
      "A difficult account or workflow problem can be recorded clearly instead of being lost in a general message.",
    example:
      "If a buyer request is missing, explain what you expected, what happened and the phone or page where it happened.",
    nextStep: "Next step: open Help Desk and describe one problem at a time.",
    connectsTo: "existing GSN support records",
    keywords: ["help desk", "support", "complaint", "problem", "stuck", "not working"],
    navigationId: "help",
  },
];

export const GSN_MENTOR_FEATURES: GsnMentorFeature[] = [
  ...GSN_FEATURE_GUIDE.map((entry) => ({
    ...entry,
    status: "live" as const,
    availableTo: (["spotlight", "shop", "shop-reel", "vault"].includes(entry.id)
      ? "shop-owner"
      : entry.id === "community"
      ? "community-member"
      : "authenticated-member") as GsnMentorFeature["availableTo"],
    ...REVIEWED_OVERRIDES[entry.id],
  })),
  ...ADDITIONAL_FEATURES,
];

const INTENT_SIGNALS: Record<string, string[]> = {
  spotlight: [
    "advertise my",
    "advertise what i sell",
    "promote what i sell",
    "show one product",
    "show people my product",
    "people see my product",
    "sell more of my",
  ],
  "shop-reel": [
    "create a reel",
    "make a reel",
    "post a short video",
    "short product video",
    "video for my shop",
    "turn picture into reel",
  ],
  shop: [
    "put product in my shop",
    "add what i sell",
    "show all my products",
    "open my shop",
    "add a service",
  ],
  marketplace: [
    "find a seller",
    "find person selling",
    "where can i buy",
    "who sells",
    "browse products",
    "look for shoes",
  ],
  "demand-box": [
    "i need person to",
    "i need someone to",
    "repair my",
    "fix my",
    "looking for a service",
    "ask sellers for",
    "request what i need",
  ],
  "keep-gsn-nearby": [
    "keep gsn on my phone",
    "put gsn on my phone",
    "add gsn to home screen",
    "save gsn on phone",
    "install gsn",
    "phone shortcut",
  ],
  "protected-sales": [
    "sell safely",
    "buy safely",
    "protect my sale",
    "protect the buyer",
    "protect the seller",
    "continue buyer conversation",
  ],
  "trust-slip": [
    "send my trust paper",
    "show proof about me",
    "share only the information",
    "prepare trustslip",
  ],
  "gsn-invite": [
    "bring my friend",
    "invite someone",
    "send joining link",
    "add a member",
  ],
  finance: [
    "add bank details",
    "where are my bank details",
    "payment evidence",
    "money record",
    "report payment",
  ],
  loans: ["i need a loan", "how can i borrow", "repay my loan", "be a guarantor"],
  "market-wisdom": [
    "teach me business",
    "business lesson",
    "learn about business",
    "listen to legacy",
    "today lesson",
  ],
  onboarding: ["i am new", "first time", "show me around", "where do i start"],
  help: ["something is not working", "i am stuck", "report a problem", "contact support"],
};

const CONTEXT_FEATURES: Array<{ prefix: string; featureId: string }> = [
  { prefix: "/app/shop-control", featureId: "shop" },
  { prefix: "/app/shop/", featureId: "shop" },
  { prefix: "/app/demand-box", featureId: "demand-box" },
  { prefix: "/app/marketplace", featureId: "marketplace" },
  { prefix: "/app/trust-slip", featureId: "trust-slip" },
  { prefix: "/app/trust", featureId: "trust-passport" },
  { prefix: "/app/finance", featureId: "finance" },
  { prefix: "/app/loans", featureId: "loans" },
  { prefix: "/app/dashboard", featureId: "market-wisdom" },
];

export function normaliseGsnMentorText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\bwetin\b/g, "what")
    .replace(/\bdey\b/g, "is")
    .replace(/\bhow i go take\b/g, "how can i")
    .replace(/\bhow i fit\b/g, "how can i")
    .replace(/\bmake people see\b/g, "show people")
    .replace(/\bmy market\b/g, "what i sell")
    .replace(/\bsomebody\b/g, "person")
    .replace(/\bwan\b/g, "want")
    .replace(/\bfind person wey\b/g, "find person who")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function getGsnMentorFeature(featureId: string): GsnMentorFeature | null {
  return GSN_MENTOR_FEATURES.find((entry) => entry.id === featureId) || null;
}

function phraseMatches(value: string, phrase: string): boolean {
  const normalisedPhrase = normaliseGsnMentorText(phrase);
  return value === normalisedPhrase || value.includes(normalisedPhrase);
}

function levenshtein(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    let diagonal = previous[0];
    previous[0] = leftIndex;
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const above = previous[rightIndex];
      previous[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + 1,
        diagonal + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1)
      );
      diagonal = above;
    }
  }
  return previous[right.length];
}

function tokenMatches(queryToken: string, knownToken: string): boolean {
  if (queryToken === knownToken) return true;
  if (queryToken.length < 5 || knownToken.length < 5) return false;
  const allowance = Math.max(queryToken.length, knownToken.length) >= 9 ? 2 : 1;
  return levenshtein(queryToken, knownToken) <= allowance;
}

function scoreFeature(
  value: string,
  entry: GsnMentorFeature,
  context: GsnMentorContext
): number {
  const queryTokens = value.split(" ").filter((token) => token.length >= 3);
  const phrases = [entry.name, ...entry.keywords, ...(INTENT_SIGNALS[entry.id] || [])];
  const knownTokens = phrases
    .flatMap((phrase) => normaliseGsnMentorText(phrase).split(" "))
    .filter((token) => token.length >= 3);
  let score = 0;

  for (const phrase of phrases) {
    const normalisedPhrase = normaliseGsnMentorText(phrase);
    if (!normalisedPhrase) continue;
    if (value === normalisedPhrase) score = Math.max(score, 180 + normalisedPhrase.length);
    else if (value.includes(normalisedPhrase)) score = Math.max(score, 110 + normalisedPhrase.length);
  }

  for (const queryToken of queryTokens) {
    if (knownTokens.some((knownToken) => tokenMatches(queryToken, knownToken))) score += 18;
  }

  const activeFeature = CONTEXT_FEATURES.find((item) =>
    String(context.pathname || "").startsWith(item.prefix)
  )?.featureId;
  if (activeFeature === entry.id) score += 12;
  return score;
}

function clarification(
  question: string,
  options: Array<[string, string, string]>
): GsnMentorResolution {
  return {
    kind: "clarify",
    question,
    options: options.map(([featureId, label, explanation]) => ({
      featureId,
      label,
      explanation,
    })),
  };
}

export function resolveGsnMentorQuery(
  query: string,
  context: GsnMentorContext = {}
): GsnMentorResolution {
  const value = normaliseGsnMentorText(query);
  if (!value) return { kind: "unknown" };

  if (
    phraseMatches(value, "post a short video") ||
    phraseMatches(value, "show people what i sell") ||
    phraseMatches(value, "people see what i sell")
  ) {
    return clarification("What would you like people to see?", [
      ["shop-reel", "A short Reel", "Use a real Shop picture or short video."],
      ["spotlight", "One promoted item", "Prepare one product or service for Spotlight."],
      ["shop", "My full Shop", "Add or improve the products and services in your Shop."],
    ]);
  }

  if (
    (value.includes("find") || value.includes("where")) &&
    (value.includes("seller") || value.includes("selling") || value.includes("shoes"))
  ) {
    return clarification(
      "Do you want to browse sellers now, or tell GSN exactly what you need?",
      [
        ["marketplace", "Browse Marketplace", "Look through available products, services and sellers."],
        ["demand-box", "Post what I need", "Describe the item or service so a suitable seller can respond."],
      ]
    );
  }

  let best: { entry: GsnMentorFeature; score: number } | null = null;
  let runnerUp: { entry: GsnMentorFeature; score: number } | null = null;
  for (const entry of GSN_MENTOR_FEATURES) {
    const score = scoreFeature(value, entry, context);
    if (!best || score > best.score) {
      runnerUp = best;
      best = { entry, score };
    } else if (!runnerUp || score > runnerUp.score) {
      runnerUp = { entry, score };
    }
  }

  if (!best || best.score < 36) return { kind: "unknown" };
  if (runnerUp && runnerUp.score >= 54 && best.score - runnerUp.score < 14) {
    return clarification("I found two possible GSN places. Which one do you mean?", [
      [best.entry.id, best.entry.name, best.entry.answer],
      [runnerUp.entry.id, runnerUp.entry.name, runnerUp.entry.answer],
    ]);
  }
  return { kind: "match", feature: best.entry };
}

export function buildGsnMentorAnswer(feature: GsnMentorFeature): string {
  return [
    feature.answer,
    `Why it helps: ${feature.whyItMatters}`,
    `For example: ${feature.example}`,
    feature.nextStep,
  ].join(" ");
}
