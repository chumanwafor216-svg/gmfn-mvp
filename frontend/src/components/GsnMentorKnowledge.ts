import {
  GSN_MENTOR_PUBLIC_REGISTRY,
  type GsnMentorFeature,
  type GsnMentorJourneyStage,
} from "./GsnMentorPublicRegistry";

export type {
  GsnMentorCapabilityLayer,
  GsnMentorFeature,
  GsnMentorFeatureStatus,
  GsnMentorJourneyStage,
  GsnMentorReleaseState,
  GsnMentorSourceAuthority,
} from "./GsnMentorPublicRegistry";

export type GsnMentorContext = {
  pathname?: string;
  hash?: string;
  role?: string;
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

export const GSN_MENTOR_FEATURES: GsnMentorFeature[] =
  GSN_MENTOR_PUBLIC_REGISTRY;

const INTENT_SIGNALS: Record<string, string[]> = {
  "capability-overview": [
    "what can gsn do",
    "what are gsn capabilities",
    "show me gsn capabilities",
    "list all gsn features",
    "everything gsn can do",
  ],
  gsn: [
    "why gsn exists",
    "who gsn serves",
    "who is gsn for",
    "what problem does gsn solve",
    "founder vision",
  ],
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
  "first-circle": [
    "first circle",
    "first community",
    "create a circle",
    "join a circle",
    "build my circle",
    "start with trusted people",
    "invite trusted people",
    "community first",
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
  rosca: ["start a rosca", "join a rosca", "ajo contribution", "susu contribution", "money pool"],
  "community-bulletin": ["post an announcement", "official community notice", "community bulletin"],
  "general-chat": [
    "general chat",
    "chat with a member",
    "message a member",
    "talk to a member",
    "send chat request",
    "chat request",
    "my chats",
    "member chat",
  ],
  "in-app-chat": ["chat inside gsn", "send a written message", "private conversation"],
  "voice-notes": ["send a voice note", "record my voice", "voice message", "audio message"],
  "video-calls": ["start a video call", "join a video call", "call face to face"],
  "meeting-organisation": [
    "organise a video meeting",
    "organize a video meeting",
    "community video meeting",
    "schedule an online meeting",
    "meeting attendance and follow up",
  ],
  "trust-events": ["what is a trust event", "show activity evidence", "trust timeline"],
  "community-confirmation": ["confirm an activity", "confirm evidence", "witness response"],
  "shop-diary": ["post a shop update", "shop diary", "products and services update"],
  sharing: ["share my shop", "send my shop link", "share a gsn page"],
  "opportunity-engine": ["opportunity engine", "market intelligence", "find opportunities for me"],
  "release-before-payment": ["release before payment", "hold goods before payment"],
  "trust-based-hiring": ["trust based hiring", "use trustslip for a job"],
  onboarding: ["i am new", "first time", "show me around", "where do i start"],
  help: ["something is not working", "i am stuck", "report a problem", "contact support"],
};

const CONTEXT_FEATURES: Array<{ prefix: string; featureId: string }> = [
  { prefix: "/app/build-first-circle", featureId: "first-circle" },
  { prefix: "/app/shop-control", featureId: "shop" },
  { prefix: "/app/shop/", featureId: "shop" },
  { prefix: "/app/demand-box", featureId: "demand-box" },
  { prefix: "/app/marketplace", featureId: "marketplace" },
  { prefix: "/app/trust-slip", featureId: "trust-slip" },
  { prefix: "/app/trust", featureId: "trust-passport" },
  { prefix: "/app/finance", featureId: "finance" },
  { prefix: "/app/loans", featureId: "loans" },
  { prefix: "/app/dashboard", featureId: "market-wisdom" },
  { prefix: "/app/commitments", featureId: "focus-commitments" },
  { prefix: "/app/notifications", featureId: "notifications" },
  { prefix: "/app/chat", featureId: "general-chat" },
];

export function normaliseGsnMentorText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\bwetin\b/g, "what")
    .replace(/\bdey\b/g, "is")
    .replace(/\bhow i go take\b/g, "how can i")
    .replace(/\bhow i fit\b/g, "how can i")
    .replace(/\bcreat\b/g, "create")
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

function isBroadCapabilityQuestion(value: string): boolean {
  return [
    "what can gsn do",
    "what are gsn capabilities",
    "show me gsn capabilities",
    "list all gsn features",
    "list gsn features",
    "everything gsn can do",
  ].some((phrase) => phraseMatches(value, phrase));
}

function directFeatureResolution(featureId: string): GsnMentorResolution {
  const feature = getGsnMentorFeature(featureId);
  return feature ? { kind: "match", feature } : { kind: "unknown" };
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

  if (isBroadCapabilityQuestion(value)) {
    return directFeatureResolution("capability-overview");
  }

  const asksAboutMeetingOrganisation =
    value.includes("video meeting") ||
    value.includes("online meeting") ||
    (value.includes("meeting") &&
      ["organise", "organize", "schedule", "announce", "attendance", "follow up"].some(
        (token) => value.includes(token)
      ));
  if (asksAboutMeetingOrganisation) {
    return directFeatureResolution("meeting-organisation");
  }

  if (value.includes("video call") || value.includes("call face to face")) {
    return directFeatureResolution("video-calls");
  }

  if (
    (value.includes("claim") || value.includes("take ownership")) &&
    (value.includes("guest") || value.includes("enquiry") || value.includes("conversation"))
  ) {
    return directFeatureResolution("guest-identity-claiming");
  }

  if (
    (value.includes("guest") || value.includes("visitor")) &&
    (value.includes("notification") || value.includes("notify") || value.includes("repl"))
  ) {
    return directFeatureResolution("guest-reply-notifications");
  }

  if (
    (value.includes("private") || value.includes("restricted")) &&
    value.includes("demand")
  ) {
    return directFeatureResolution("private-demand-privacy");
  }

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

function mentorStatusSentence(feature: GsnMentorFeature): string {
  const releaseState = feature.releaseState;
  if (releaseState) {
    const acceptance =
      releaseState.operationalAcceptance === "accepted"
        ? "accepted"
        : releaseState.operationalAcceptance === "not-applicable"
        ? "not applicable"
        : "not operationally accepted";
    return [
      `Current status: ${feature.status === "live" ? "available in the product" : "limited or conditional"}.`,
      `Release evidence: implemented ${releaseState.implemented}; deployed ${releaseState.deployed}; enabled ${releaseState.enabled}; operational acceptance ${acceptance}.`,
      releaseState.note,
    ].join(" ");
  }
  if (feature.status === "live") return "Current status: available now.";
  if (feature.status === "partial") {
    return "Current status: available in a limited form, so the page may depend on your role, community or device.";
  }
  if (feature.status === "experimental") {
    return "Current status: being tested. Use the live connected features and treat suggestions as guidance, not decisions.";
  }
  if (feature.status === "planned") {
    return "Current status: planned. It is not a complete member feature yet.";
  }
  return "Current status: an institutional future idea, not a complete member feature today.";
}

function journeyStageLabel(stage: GsnMentorJourneyStage | undefined): string {
  switch (stage) {
    case "visibility":
      return "being seen and making a useful offer";
    case "trust":
      return "checking and protecting an exchange";
    case "learning":
      return "learning and improving through practice";
    case "integrity":
      return "building your identity and useful record";
    default:
      return "starting with people and a clear place to belong";
  }
}

function mentorStageSentence(
  feature: GsnMentorFeature,
  context: GsnMentorContext = {}
): string {
  const activeFeature = CONTEXT_FEATURES.find((item) =>
    String(context.pathname || "").startsWith(item.prefix)
  )?.featureId;
  const stage = journeyStageLabel(feature.journeyStage);
  if (activeFeature === feature.id) {
    return "Stage check: you are currently at the " + stage + " stage.";
  }
  return "Where this fits: this is part of " + stage + ".";
}

export function buildGsnMentorAnswer(
  feature: GsnMentorFeature,
  context: GsnMentorContext = {}
): string {
  if (feature.id === "capability-overview") {
    return [
      feature.answer,
      "The practical path is: start with a trusted circle, make a useful offer visible, check and protect the exchange, learn through practice, then keep your identity and records clear.",
      feature.nextStep,
      `Remember: ${feature.boundary}.`,
    ].join(" ");
  }

  if (feature.id === "gsn") {
    return [
      feature.answer,
      "A member normally moves from community and First Circle, to Shop and visibility, to Trust, then to Legacy and useful records.",
      `For example: ${feature.example}`,
      feature.nextStep,
      `Remember: ${feature.boundary}.`,
    ].join(" ");
  }

  return [
    feature.answer,
    mentorStageSentence(feature, context),
    `Why it helps: ${feature.whyItMatters}`,
    feature.connectsTo ? `How it connects: ${feature.connectsTo}.` : "",
    `For example: ${feature.example}`,
    mentorStatusSentence(feature),
    feature.nextStep,
    `You are done when ${feature.completionSignal}.`,
    `Remember: ${feature.boundary}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
