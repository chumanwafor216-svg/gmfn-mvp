import {
  GSN_FEATURE_GUIDE,
  type GsnFeatureGuideEntry,
} from "./GsnFeatureGuide";

export const GSN_MENTOR_REGISTRY_VERSION = "2026-12-15.1";

export type GsnMentorFeatureStatus =
  | "live"
  | "partial"
  | "experimental"
  | "planned"
  | "institutional-future";

export type GsnMentorReleaseState = {
  implemented: "yes" | "partial" | "no";
  deployed: "yes" | "no" | "unknown";
  enabled: "enabled" | "restricted" | "disabled" | "conditional";
  operationalAcceptance: "accepted" | "not-accepted" | "not-applicable";
  note: string;
};

export type GsnMentorSourceAuthority =
  | "mission"
  | "canonical-product-language"
  | "live-product"
  | "approved-public-brief"
  | "research"
  | "commercial"
  | "roadmap";

export type GsnMentorCapabilityLayer =
  | "direct"
  | "workflow"
  | "outcome"
  | "trust-enabled-opportunity"
  | "infrastructure";

export type GsnMentorJourneyStage =
  | "start"
  | "visibility"
  | "trust"
  | "learning"
  | "integrity";

export type GsnMentorFeature = GsnFeatureGuideEntry & {
  status: GsnMentorFeatureStatus;
  capabilityLayer: GsnMentorCapabilityLayer;
  journeyStage?: GsnMentorJourneyStage;
  availableTo:
    | "public-visitor"
    | "authenticated-member"
    | "shop-owner"
    | "community-member"
    | "community-admin";
  completionSignal: string;
  boundary: string;
  sourceAuthority: GsnMentorSourceAuthority[];
  componentFeatureIds?: string[];
  publicExposure?: "public-summary" | "context-only";
  commonDifficulties?: string[];
  releaseState?: GsnMentorReleaseState;
};

const APPROVED_OVERRIDES: Record<string, Partial<GsnFeatureGuideEntry>> = {
  gsn: {
    answer:
      "GSN means Global Support Network. It is trusted-community commerce and community trust infrastructure that helps people and communities organise real work, trade, support and participation, then preserve useful evidence from those actions. Its flagship product is TrustSlip, a shareable paper that shows selected evidence for one clear purpose and states its limits.",
    whyItMatters:
      "People should not lose every useful record and start from zero when they enter a new community or opportunity.",
    example:
      "A caterer can show her food in a Shop, answer a buyer request and later share selected confirmed evidence through a TrustSlip.",
    nextStep:
      "Tell me what you want to do first: sell something, ask for help, find a service or understand TrustSlip.",
    connectsTo:
      "Community, GSN ID, Shop, Marketplace, DemandBox, TrustPassport and TrustSlip",
    keywords: [
      "gsn",
      "global support network",
      "what is this app",
      "what can gsn do",
      "why gsn exists",
      "who is gsn for",
      "founder vision",
      "gsn purpose",
    ],
  },
  onboarding: {
    answer:
      "GSN onboarding helps a new member take the right first step without learning every page first. Full member use starts with a community: you can create one or join an existing one, then build your First Circle.",
    whyItMatters:
      "A small trusted starting group gives your Shop, requests, trust records and learning a place to work together.",
    example:
      "A new member can create a community for a local group, or request to join one that already exists, then invite or meet the first people there.",
    nextStep:
      "Next step: open the GSN guide, choose create or join a community, and continue to First Circle. Public visitors should use only an owner-approved Shop link while public discovery and guest enquiries remain restricted in current production.",
    connectsTo: "sign-up, create-community, join-community, First Circle and Community Home",
    keywords: [
      "onboarding",
      "onboard",
      "getting started",
      "new user",
      "new member",
      "start gsn",
    ],
  },
  "first-circle": {
    answer:
      "Your First Circle is the first community of people you trust on GSN. It gives your work a real place to begin, where people can join, respond, support one another and build useful records together.",
    whyItMatters:
      "GSN is more useful when your Shop, requests, trust records and learning are connected to people you actually know. Starting with a small trusted circle is easier than trying to organise everyone at once.",
    example:
      "Invite three people you already know, such as a customer, neighbour, colleague or family member, then use Community Home to decide what to do together.",
    nextStep:
      "Next step: open First Circle, choose whether to create a community or join an existing one, then invite the first people you trust.",
    connectsTo:
      "onboarding, Community Home, GSN ID, Shop, Demand Box, TrustSlip, Trust Passport, Legacy and Focus Commitments",
    keywords: [
      "first circle",
      "first community",
      "create a circle",
      "join a circle",
      "build my circle",
      "start with people",
      "invite trusted people",
      "community first",
      "how do i start my community",
    ],
  },
  "trust-slip": {
    answer:
      "TrustSlip is a purpose-specific paper that presents selected GSN evidence for one clear reason or recipient.",
    whyItMatters:
      "You can share relevant evidence without exposing your whole private history or pretending the evidence proves everything about you.",
    example:
      "A customer may receive a dated confirmation about one completed clothing order, together with what that confirmation does and does not prove.",
    nextStep:
      "Next step: open TrustSlip, choose the purpose and review the eligible evidence and limits before sharing.",
    connectsTo:
      "Trust Passport, TrustEvents, confirmations, public verification and the recipient's own decision",
  },
  "trust-passport": {
    answer:
      "Trust Passport is your controlled view of relevant GSN evidence across your activities and communities.",
    whyItMatters:
      "Useful history can remain available without turning your whole life into one public score.",
    example:
      "A member can review recorded participation and confirmations before choosing what belongs in a TrustSlip.",
    nextStep:
      "Next step: open Trust Passport and check the source and status of the evidence shown there.",
    connectsTo: "GSN ID, TrustEvents, community confirmations and TrustSlip",
  },
  trust: {
    answer:
      "In GSN, trust comes from relevant evidence with a source, context, status and clear limit.",
    whyItMatters:
      "Popularity, friendship or wealth should not be treated as proof of responsible action.",
    example:
      "A delivery confirmation may support that one delivery, but it does not guarantee how the person will act tomorrow.",
    nextStep:
      "Next step: open Trust Passport and check what each record actually supports.",
    connectsTo: "GSN ID, TrustEvents, Trust Passport and TrustSlip",
  },
  spotlight: {
    answer:
      "Spotlight helps people notice one real product, service or Shop message.",
    whyItMatters:
      "A useful offer cannot help a buyer if nobody sees or understands it.",
    example:
      "A tomato seller can promote one basket with a clear picture, quantity and price instead of repeatedly sending the whole Shop.",
    nextStep:
      "Next step: open Spotlight and choose the real product or service you want people to notice.",
    connectsTo: "GSN Shop, Shop Reel, Marketplace, communities and sharing",
  },
  shop: {
    answer:
      "Your GSN Shop is one place to show genuine products, services, useful details and contact choices. Permitted Shop visitors can hear the merchant's approved Shop introduction without autoplay; a separate owner-controlled Vault introduction stays protected by Vault access. Shop Control can prepare a conservative media finish for your review while keeping the original picture available.",
    whyItMatters:
      "A customer can understand what you offer without asking you to repeat the whole business in every message.",
    example:
      "A shoe maker can show one pair with its real price, size, condition and collection or delivery choices.",
    nextStep:
      "Next step: open Shop Control and improve one product, service or contact detail. Approve a prepared picture only after comparing it with the original; use Vault only through its protected access route. Spotlight has no merchant voice introduction, and public discovery and external social publication remain restricted.",
    connectsTo:
      "products and services, Shop Diary, Shop Reel, Vault, Spotlight, Marketplace and sharing",
  },
  "demand-box": {
    answer:
      "Demand Box helps a person say what they need and continue with a suitable seller or helper.",
    whyItMatters:
      "People often know the problem they need solved before they know the right provider.",
    example:
      "A parent can request a generator repair, receive responses and continue privately with one provider.",
    nextStep:
      "Next step: open Demand Box and write or record one clear need.",
    connectsTo:
      "Marketplace, protected conversation, Trade Record, contact information and Action Inbox",
  },
  marketplace: {
    answer:
      "Marketplace helps members browse offers, needs and approved opportunity entry points.",
    whyItMatters:
      "A person can find the right starting place without treating every view or message as a completed sale.",
    example:
      "A buyer can browse shoe sellers or move to Demand Box when the exact item is not visible.",
    nextStep:
      "Next step: authenticated members can open Marketplace. A public visitor should use only an owner-approved Shop link while public discovery and guest enquiries remain restricted in current production; the protected Demand Box path still requires an account.",
    connectsTo: "GSN Shop, Demand Box, Spotlight, ROSCA and Finance context",
  },
  "protected-sales": {
    answer:
      "Protected sales keeps an authenticated buyer request, private conversation and agreed Trade Record together before payment or delivery continues.",
    nextStep:
      "Next step: sign in, open Demand Box and choose the request or conversation you want to continue. A guest link never bypasses account, privacy or transaction permissions.",
  },
  "market-wisdom": {
    name: "Legacy",
    answer:
      "Legacy is GSN's learning and mentoring space. It explains one useful lesson in simple words and gives one practical action.",
    whyItMatters:
      "Knowledge becomes useful when a person can understand it and try one realistic step.",
    example:
      "A seller learns why buyers need clear facts, then adds one missing fact to one product that day.",
    nextStep:
      "Next step: open your Dashboard and read or listen to today's Legacy lesson.",
    connectsTo: "Dashboard, audio lessons, sharing and Focus Commitments",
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
  "focus-commitments": {
    answer:
      "Focus Commitments helps you choose one realistic step and record your progress.",
    whyItMatters:
      "A small clear step is easier to finish than a large promise with no plan.",
    example:
      "A seller can commit to take three clear product pictures this week and later record the real progress.",
    nextStep:
      "Next step: open Focus Commitments and choose one step that feels possible.",
    connectsTo: "Legacy, Dashboard, Action Inbox and ROSCA-linked responsibilities",
  },
  finance: {
    answer:
      "GSN Finance helps you find money records and payment evidence without pretending GSN moved the money.",
    whyItMatters:
      "You can see what was reported, what was separately confirmed and what still needs attention.",
    example:
      "A buyer reports a payment and the seller separately confirms what was received.",
    nextStep:
      "Next step: open Finance and choose the record you want to check.",
    connectsTo: "Trade Records, Loan Support, community money and ROSCA",
  },
  assistant: {
    answer:
      "The GSN Mentor explains reviewed GSN features, helps you find the right page and guides one step at a time.",
    whyItMatters:
      "A new member can ask in everyday words instead of learning every feature name first.",
    example:
      "You can say, 'I want people to see my tomatoes,' and the Mentor can explain Spotlight before offering the verified page.",
    nextStep: "Next step: tell me one thing you want to understand or do.",
    connectsTo: "approved public knowledge and verified GSN routes",
  },
};

const COMPLETION_SIGNALS: Record<string, string> = {
  gsn: "you understand the available starting choices and select one real task",
  "trust-slip": "the purpose, selected evidence, source and limitations are visible before sharing",
  "trust-passport": "you can see the available evidence and its current status",
  trust: "you can explain what one record supports and what remains outside its scope",
  spotlight: "the approved Spotlight preview is published on its permitted surface",
  shop: "the public Shop shows the intended product, service or contact information",
  "shop-reel": "the checked Reel is saved or shared with its Shop link",
  "gsn-id-card": "your current card opens and its share or verification route works",
  "gsn-invite": "the official invite link is created and ready for the intended person",
  onboarding: "you reach the correct sign-up, create-community or join-community path and continue to the first-circle step",
  "first-circle": "the first trusted people are selected and the official invite or join path is ready",
  "demand-box": "the need is posted to the intended audience and its request record is visible",
  marketplace: "you find a relevant offer or move into the correct request workflow",
  vault: "the private offer and intended access route are active",
  "trade-record": "both sides can see the same current agreement and stage",
  "market-wisdom": "you understand the takeaway and can name the action to try",
  "focus-commitments": "the commitment is saved and later updated with real progress",
  community: "the selected Community Home opens and your permitted actions are visible",
  finance: "the relevant money record shows its honest reported or confirmed stage",
  assistant: "you understand the feature or confirm navigation to the verified page",
};

const BOUNDARIES: Record<string, string> = {
  gsn: "GSN presents evidence with its source and limits; it does not decide who is trustworthy or guarantee an opportunity",
  "trust-slip": "TrustSlip does not certify character, approve credit or guarantee future performance",
  "trust-passport": "Trust Passport is not a universal trust score and is not fully public by default",
  trust: "one record cannot prove the whole person or guarantee future conduct",
  spotlight: "Spotlight provides visibility, not guaranteed enquiries or sales",
  shop: "GSN does not certify every Shop claim or guarantee a sale",
  "shop-reel": "the owner remains responsible for the media and product claims",
  "gsn-id-card": "a GSN ID alone does not prove legal identity, honesty, skill or reliability",
  "gsn-invite": "an invite starts a membership request; it does not bypass community approval",
  onboarding: "create-community and join-community are separate flows with their own checks; public guest buying remains separate",
  "first-circle": "a First Circle does not make every person trustworthy, guarantee sales or remove community approval",
  "demand-box": "posting a need does not promise a response, suitable provider or completed service",
  marketplace: "a visible listing is not a GSN guarantee of quality, payment or fulfilment",
  "protected-sales":
    "GSN records reported evidence; it does not independently verify an external bank transfer or delivery, and guest claiming is not currently enabled in production",
  vault: "private access does not guarantee availability, quality or acceptance",
  "trade-record": "GSN does not independently verify an external payment or delivery merely because someone reported it",
  "market-wisdom": "Legacy is guidance, not professional financial, legal or medical advice",
  "focus-commitments": "recording a commitment does not complete the real-world action",
  community: "community membership does not prove character or create permission outside that community",
  finance: "GSN is not a bank and a record does not independently verify an external transfer",
  assistant: "the current Mentor is deterministic guidance, not general artificial intelligence and cannot complete a transaction for you",
};

const SOURCE_AUTHORITIES: Record<string, GsnMentorSourceAuthority[]> = {
  gsn: ["mission", "canonical-product-language", "approved-public-brief"],
  "trust-slip": ["approved-public-brief", "research", "live-product"],
  "trust-passport": ["research", "live-product"],
  trust: ["mission", "research", "live-product"],
  spotlight: ["approved-public-brief", "live-product"],
  shop: ["approved-public-brief", "live-product"],
  onboarding: ["mission", "canonical-product-language", "live-product"],
  "first-circle": ["mission", "canonical-product-language", "live-product"],
  "market-wisdom": ["mission", "live-product"],
  finance: ["live-product", "commercial"],
};

const CAPABILITY_LAYERS: Record<string, GsnMentorCapabilityLayer> = {
  gsn: "infrastructure",
  trust: "infrastructure",
  "trust-passport": "infrastructure",
  "trade-record": "workflow",
  community: "infrastructure",
  onboarding: "workflow",
  "first-circle": "workflow",
  finance: "infrastructure",
  assistant: "infrastructure",
  "protected-sales": "workflow",
  notifications: "infrastructure",
  rosca: "workflow",
  "trust-events": "infrastructure",
  "opportunity-engine": "trust-enabled-opportunity",
  "release-before-payment": "trust-enabled-opportunity",
  "trust-based-hiring": "trust-enabled-opportunity",
};

const RELEASE_STATES: Record<string, GsnMentorReleaseState> = {
  marketplace: {
    implemented: "yes",
    deployed: "yes",
    enabled: "enabled",
    operationalAcceptance: "not-accepted",
    note: "Authenticated Marketplace remains available; public discovery is separately restricted.",
  },
  "protected-sales": {
    implemented: "yes",
    deployed: "yes",
    enabled: "enabled",
    operationalAcceptance: "not-accepted",
    note: "The protected authenticated journey is available; physical commercial acceptance is still outstanding.",
  },
  notifications: {
    implemented: "yes",
    deployed: "yes",
    enabled: "enabled",
    operationalAcceptance: "not-accepted",
    note: "Action Inbox is available; phone push still depends on supported-browser permission and provider configuration.",
  },
  "shop-diary": {
    implemented: "yes",
    deployed: "yes",
    enabled: "enabled",
    operationalAcceptance: "not-accepted",
    note: "The owner route is available; public presentation remains subject to the Shop owner's visibility controls.",
  },
  shop: {
    implemented: "yes",
    deployed: "yes",
    enabled: "enabled",
    operationalAcceptance: "not-accepted",
    note: "The existing Shop and Products & Services enhancement are deployed for permitted users; physical acceptance remains outstanding and public discovery stays restricted.",
  },
  "public-discovery": {
    implemented: "yes",
    deployed: "yes",
    enabled: "disabled",
    operationalAcceptance: "not-accepted",
    note: "The deployed code is present, but unrestricted public discovery and pilot activation remain off.",
  },
  "guest-enquiries": {
    implemented: "yes",
    deployed: "yes",
    enabled: "restricted",
    operationalAcceptance: "not-accepted",
    note: "The deployed continuity path is gated by public-discovery and pilot configuration; it is not a generally available guest route.",
  },
  "guest-continuity": {
    implemented: "yes",
    deployed: "yes",
    enabled: "restricted",
    operationalAcceptance: "not-accepted",
    note: "The 14-day link and 90-day unclaimed-message rules are implemented, but retention activation and physical acceptance remain disabled.",
  },
  "guest-identity-claiming": {
    implemented: "yes",
    deployed: "yes",
    enabled: "restricted",
    operationalAcceptance: "not-accepted",
    note: "Claiming requires genuine verified-phone matching and approved provider configuration; it is not enabled in current production.",
  },
  "guest-reply-notifications": {
    implemented: "yes",
    deployed: "yes",
    enabled: "restricted",
    operationalAcceptance: "not-accepted",
    note: "Guest Web Push is implemented with failure reporting, but browser permission, provider configuration and physical delivery are not accepted evidence yet.",
  },
  "private-demand-privacy": {
    implemented: "yes",
    deployed: "yes",
    enabled: "enabled",
    operationalAcceptance: "not-accepted",
    note: "Private and community-restricted demands remain excluded from public discovery and external publication by fail-closed checks.",
  },
  "external-social-publication": {
    implemented: "yes",
    deployed: "yes",
    enabled: "disabled",
    operationalAcceptance: "not-applicable",
    note: "The existing publication engine remains disabled and requires explicit authorisation; Mentor must not direct members to it.",
  },
};

const JOURNEY_STAGES: Record<string, GsnMentorJourneyStage> = {
  onboarding: "start",
  "first-circle": "start",
  "gsn-invite": "start",
  community: "start",
  shop: "visibility",
  "shop-reel": "visibility",
  spotlight: "visibility",
  marketplace: "visibility",
  "demand-box": "visibility",
  "protected-sales": "trust",
  "trust-slip": "trust",
  "trust-passport": "trust",
  trust: "trust",
  "trust-events": "trust",
  "community-confirmation": "trust",
  "trade-record": "trust",
  "market-wisdom": "learning",
  "focus-commitments": "learning",
  rosca: "learning",
  "gsn-id-card": "integrity",
  finance: "integrity",
};

function publicFeature(entry: GsnFeatureGuideEntry): GsnMentorFeature {
  const approved = { ...entry, ...APPROVED_OVERRIDES[entry.id] };
  return {
    ...approved,
    status: "live",
    capabilityLayer: CAPABILITY_LAYERS[entry.id] || "direct",
    journeyStage: JOURNEY_STAGES[entry.id] || "start",
    availableTo: ["spotlight", "shop", "shop-reel", "vault"].includes(entry.id)
      ? "shop-owner"
      : entry.id === "community"
      ? "community-member"
      : "authenticated-member",
    completionSignal:
      COMPLETION_SIGNALS[entry.id] ||
      `the ${approved.name} page shows the result you intended`,
    boundary:
      BOUNDARIES[entry.id] ||
      "the destination keeps its own permission, confirmation and evidence rules",
    sourceAuthority: SOURCE_AUTHORITIES[entry.id] || ["live-product"],
    releaseState: RELEASE_STATES[entry.id],
  };
}

const ADDITIONAL_PUBLIC_FEATURES: Array<
  Omit<GsnMentorFeature, "capabilityLayer"> & {
    capabilityLayer?: GsnMentorCapabilityLayer;
  }
> = [
  {
    id: "capability-overview",
    name: "What GSN can help with",
    status: "live",
    capabilityLayer: "outcome",
    availableTo: "authenticated-member",
    answer:
      "GSN helps with five broad things: identity and useful evidence, community organisation, buying and selling, finding opportunities or support, and practical learning.",
    whyItMatters:
      "You should not need to learn a long list of GSN feature names before asking for help.",
    example:
      "You can say that you want to organise a meeting, find a customer or show evidence of completed work, and the Mentor should connect the relevant current steps.",
    nextStep:
      "Tell me what you want to achieve, and I will show you the shortest available path.",
    connectsTo:
      "the smallest relevant current GSN workflow rather than the complete internal capability register",
    completionSignal: "you identify one real outcome and receive the relevant current path",
    boundary:
      "the Mentor gives relevant public guidance, not internal architecture, hidden controls or a guarantee that an outcome will happen",
    sourceAuthority: ["mission", "canonical-product-language", "live-product"],
    publicExposure: "public-summary",
    keywords: [
      "what can gsn do",
      "gsn capabilities",
      "all gsn features",
      "list gsn features",
      "everything gsn can do",
    ],
  },
  {
    id: "general-chat",
    name: "General Chat",
    status: "live",
    capabilityLayer: "direct",
    availableTo: "community-member",
    answer:
      "General Chat lets an eligible GSN member start or accept one private conversation with another eligible member. An accepted contact opens directly; a new contact stays pending until the other member accepts.",
    whyItMatters:
      "Members can contact one another without mixing an ordinary personal conversation with a commercial transaction record.",
    example:
      "Open the member profile row, tap Chat and enter that exact conversation. If the member has not accepted yet, GSN shows the request separately from active chats.",
    nextStep:
      "Next step: open General Chat, choose an eligible member and tap Chat. For a new contact, wait for consent before sending anything.",
    connectsTo:
      "community membership, consent, the shared GSN message composer, voice notes, attachments, presence, typing and read states",
    completionSignal:
      "the exact accepted conversation opens and a sent message appears there with its current read state",
    boundary:
      "only authorised participants can read or send messages, attachments or voice notes; pending, declined, blocked and ended contacts cannot bypass consent, and commercial invoice or payment decisions belong in Protected Sales",
    sourceAuthority: ["live-product"],
    componentFeatureIds: ["in-app-chat", "voice-notes", "notifications"],
    keywords: [
      "general chat",
      "chat with a member",
      "message a member",
      "talk to a member",
      "send chat request",
      "chat request",
      "my chats",
      "member chat",
    ],
    navigationId: "general-chat",
  },
  {
    id: "in-app-chat",
    name: "Written conversations in GSN",
    status: "live",
    capabilityLayer: "direct",
    availableTo: "authenticated-member",
    answer:
      "GSN supports consent-protected written conversations in General Chat, protected Demand Box conversations and Help Desk support.",
    whyItMatters:
      "The messages stay inside the permitted conversation or support case they belong to, with the correct access boundary.",
    example:
      "A buyer can continue one Demand Box request privately with a seller after the seller responds.",
    nextStep:
      "Next step: open the relevant Demand Box request or Help Desk case.",
    connectsTo: "Demand Box, protected sales, Trade Record and Help Desk",
    completionSignal: "the written message appears inside the intended request or support case",
    boundary:
      "GSN does not currently provide a universal private messenger between any two members",
    sourceAuthority: ["live-product"],
    componentFeatureIds: ["demand-box", "protected-sales", "help"],
    keywords: [
      "in app chat",
      "chat inside gsn",
      "send written message",
      "message another member",
      "private conversation",
    ],
    navigationId: "demand-box",
  },
  {
    id: "voice-notes",
    name: "Voice notes",
    status: "live",
    capabilityLayer: "direct",
    availableTo: "authenticated-member",
    answer:
      "Supported GSN workflows let you record, send and replay a voice note when speaking is easier than typing. Shop and Vault merchant introductions are separate owner-controlled recordings; Shop playback does not autoplay and Vault playback requires protected access.",
    whyItMatters:
      "A person can explain a need, product or reply in their own voice and the intended recipient can listen later.",
    example:
      "A buyer can add a voice note to a Demand Box conversation, while a Shop owner can attach a voice message where that Shop workflow allows it.",
    nextStep:
      "Next step: open an authorised General Chat, Shop or Demand Box composer and tap its microphone.",
    connectsTo: "General Chat, Demand Box protected conversations, Shop updates and device microphone permission",
    completionSignal: "the saved voice note appears in the intended workflow and can be replayed",
    boundary:
      "voice-note availability depends on the specific workflow, device permission and successful upload; Shop and Vault introductions do not make Spotlight a voice surface, and this is not a general audio broadcast",
    sourceAuthority: ["live-product"],
    componentFeatureIds: ["demand-box", "shop", "shop-diary"],
    keywords: [
      "voice note",
      "voice message",
      "audio message",
      "record my voice",
      "send spoken message",
    ],
    navigationId: "demand-box",
  },
  {
    id: "video-calls",
    name: "Native video calls",
    status: "planned",
    capabilityLayer: "direct",
    availableTo: "authenticated-member",
    answer:
      "A native GSN video-call service is not verified as a live member feature yet.",
    whyItMatters:
      "The Mentor must not send you to a call button or promise recording when the complete service is not available.",
    example:
      "A community may organise the notice and follow-up in GSN while using a separately agreed meeting service for the call itself.",
    nextStep:
      "Next step: use Community Bulletin for the meeting notice and clearly state the separately agreed way members will join the call.",
    connectsTo: "Community Bulletin and the partial community meeting workflow",
    completionSignal: "the live GSN notice states the real meeting arrangement without claiming GSN hosts the call",
    boundary:
      "GSN does not currently have a verified native ordinary-member video-call, recording or transcript route",
    sourceAuthority: ["live-product", "roadmap"],
    componentFeatureIds: ["community-bulletin"],
    publicExposure: "context-only",
    keywords: [
      "video call",
      "call face to face",
      "start a video call",
      "join a video call",
      "host video call",
    ],
  },
  {
    id: "meeting-organisation",
    name: "Community video-meeting organisation",
    status: "partial",
    capabilityLayer: "workflow",
    availableTo: "community-member",
    answer:
      "GSN can help organise parts of a community video meeting: publish the notice, collect relevant responses, record attendance where the authorised workflow exists, and keep follow-up.",
    whyItMatters:
      "A meeting is more useful when the announcement, responses, attendance and next actions do not disappear into separate messages.",
    example:
      "A community can publish Saturday's meeting, tell members how to join through the agreed service, record authorised attendance and keep the follow-up notice in GSN.",
    nextStep:
      "Next step: open Community Bulletin and prepare the meeting notice for the intended members.",
    connectsTo:
      "Community Bulletin, responses, authorised attendance records, notifications and follow-up",
    completionSignal:
      "the intended audience can open the meeting notice and the supported response or follow-up record is visible",
    boundary:
      "the complete native call, consented recording, transcript, decision record and CRM-style follow-up are not verified as one live ordinary-member GSN workflow",
    sourceAuthority: ["live-product", "roadmap"],
    componentFeatureIds: [
      "community-bulletin",
      "notifications",
      "video-calls",
      "trust-events",
    ],
    keywords: [
      "organise video meeting",
      "organize video meeting",
      "community video meeting",
      "schedule online meeting",
      "announce online meeting",
      "meeting attendance and follow up",
      "hold community meeting",
    ],
    navigationId: "community",
  },
  {
    id: "public-discovery",
    name: "Public discovery",
    status: "partial",
    capabilityLayer: "direct",
    availableTo: "public-visitor",
    answer:
      "Public discovery is implemented in the deployed GSN application, but it is disabled in current production while the restricted pilot remains unconfigured.",
    whyItMatters:
      "Public search must show only deliberately published offers and must not expose private, community-restricted or historical demands.",
    example:
      "A future approved pilot may let a visitor find an owner-published offer; today, do not treat GSN as an unrestricted public directory.",
    nextStep:
      "Next step: use an owner-approved Shop link if you have one. Do not look for or rely on a public discovery search while it is disabled.",
    connectsTo: "published Shops, privacy controls, pilot allowlist and guest enquiries",
    completionSignal: "not applicable while public discovery is disabled",
    boundary:
      "public discovery is not general availability, does not publish private demands and does not authorise external social publication",
    sourceAuthority: ["live-product", "commercial"],
    publicExposure: "public-summary",
    keywords: [
      "public discovery",
      "find products and services",
      "public search",
      "search public shops",
      "find a public seller",
    ],
  },
  {
    id: "guest-enquiries",
    name: "Guest enquiries",
    status: "partial",
    capabilityLayer: "workflow",
    availableTo: "public-visitor",
    answer:
      "Guest enquiries are implemented in the deployed continuity path, but current production keeps the public route restricted until the approved pilot and provider controls are configured.",
    whyItMatters:
      "A visitor may need to ask about an owner-published offer without losing the link to the protected GSN journey.",
    example:
      "A future pilot visitor may ask an approved Shop about one listed offer, but that is not a generally available public message service today.",
    nextStep:
      "Next step: use only an approved Shop link and follow the availability shown there. Do not enter contact details into an unapproved or assumed guest route.",
    connectsTo: "public Shop, guest continuity, verified phone claiming and protected Demand Box",
    completionSignal: "a permitted enquiry receives an explicit in-app status; no public route is promised while restricted",
    boundary:
      "guest enquiries do not open private demands, bypass community permissions or create a protected transaction without an account",
    sourceAuthority: ["live-product", "commercial"],
    publicExposure: "public-summary",
    keywords: [
      "guest enquiry",
      "guest inquiry",
      "ask a shop without signing up",
      "contact a seller as a guest",
      "public enquiry",
    ],
  },
  {
    id: "guest-continuity",
    name: "Guest conversation continuity",
    status: "partial",
    capabilityLayer: "workflow",
    availableTo: "public-visitor",
    answer:
      "Guest conversation continuity preserves a permitted guest enquiry through its short-lived link and into the existing protected journey when the person is genuinely verified and claims it.",
    whyItMatters:
      "A real enquiry should not be lost just because the visitor later creates or claims a GSN identity.",
    example:
      "The approved policy uses a 14-day guest link and keeps unclaimed guest messages for up to 90 days, while legitimate claimed or transaction-linked records remain protected.",
    nextStep:
      "Next step: do not rely on this path in current production; guest continuity is restricted until the pilot, phone provider and acceptance gates are complete.",
    connectsTo: "guest enquiries, verified phone claiming, protected conversation and notifications",
    completionSignal: "a verified claim preserves the same conversation and permitted transaction linkage",
    boundary:
      "link expiry blocks new unauthorised access; it does not destroy legitimate claimed conversations or protected transaction records",
    sourceAuthority: ["live-product", "commercial"],
    publicExposure: "public-summary",
    keywords: [
      "guest continuity",
      "guest link expiry",
      "14 day guest link",
      "90 day guest messages",
      "keep my guest enquiry",
    ],
  },
  {
    id: "guest-identity-claiming",
    name: "Verified guest identity claiming",
    status: "partial",
    capabilityLayer: "workflow",
    availableTo: "public-visitor",
    answer:
      "Verified guest identity claiming is the controlled hand-off from an approved guest enquiry to a GSN account whose phone identity genuinely matches the enquiry.",
    whyItMatters:
      "Claiming must preserve the right conversation without allowing an unrelated person to take it over.",
    example:
      "A matching verified phone identity may claim its own enquiry; a different person must not receive the conversation or its protected transaction history.",
    nextStep:
      "Next step: no action is available in current production. Do not treat a phone number, code or link as proof unless GSN reports genuine verification.",
    connectsTo: "guest continuity, phone verification, protected conversations and transaction records",
    completionSignal: "GSN confirms a genuine phone match and the existing conversation remains linked",
    boundary:
      "identity claiming is restricted, cannot transfer an unrelated enquiry and does not prove character, payment or fulfilment",
    sourceAuthority: ["live-product", "commercial"],
    publicExposure: "public-summary",
    keywords: [
      "claim guest enquiry",
      "claim my guest conversation",
      "verify guest phone",
      "guest identity",
      "claim guest link",
    ],
  },
  {
    id: "guest-reply-notifications",
    name: "Guest reply notifications",
    status: "partial",
    capabilityLayer: "infrastructure",
    availableTo: "public-visitor",
    answer:
      "Guest reply notifications use the existing notification path and supported browser Web Push to tell a permitted guest when a reply needs attention.",
    whyItMatters:
      "A guest should not have to keep reopening a link to discover whether the merchant replied.",
    example:
      "A supported browser may ask for notification permission, then show a reply alert when the approved guest conversation receives a response.",
    nextStep:
      "Next step: notifications are restricted in current production; never assume delivery, and use the Action Inbox or approved link only when GSN provides it.",
    connectsTo: "guest enquiries, Web Push permission, Action Inbox and notification failure reporting",
    completionSignal: "the notification path reports an explicit success or recoverable failure",
    boundary:
      "browser permission and provider configuration are required; a local prompt or saved subscription is not proof that a phone received the reply",
    sourceAuthority: ["live-product", "commercial"],
    publicExposure: "public-summary",
    keywords: [
      "guest reply notification",
      "notify me when seller replies",
      "seller replied",
      "guest push notification",
      "web push guest",
    ],
  },
  {
    id: "private-demand-privacy",
    name: "Private and community-restricted demands",
    status: "live",
    capabilityLayer: "infrastructure",
    availableTo: "community-admin",
    answer:
      "Private and community-restricted demands stay inside their permitted GSN audience and are excluded from public discovery and external publication.",
    whyItMatters:
      "A demand being useful does not make it public, and a community boundary is not removed by a search or share request.",
    example:
      "A community administrator can keep a member need restricted while eligible participants continue the protected response inside GSN.",
    nextStep:
      "Next step: keep the demand in its existing community or protected workflow and use only explicit publication controls for any approved public offer.",
    connectsTo: "Demand Box privacy, community permissions, protected conversations and publication checks",
    completionSignal: "the demand remains visible only to its authorised audience",
    boundary:
      "Mentor cannot make a private demand public, and external social publication remains disabled",
    sourceAuthority: ["live-product", "commercial"],
    keywords: [
      "private demand",
      "community restricted demand",
      "keep demand private",
      "publish private demand",
      "share demand publicly",
    ],
  },
  {
    id: "external-social-publication",
    name: "External social publication",
    status: "planned",
    capabilityLayer: "workflow",
    availableTo: "community-admin",
    answer:
      "External social publication is a controlled existing engine, but it is disabled in current production and is not a normal member action.",
    whyItMatters:
      "Publishing outside GSN can expose people or offers, so it needs explicit authority, provider readiness and review.",
    example:
      "An authorised operator may later review an approved publication attempt; Mentor must not treat a draft or internal record as a live post.",
    nextStep:
      "Next step: do not attempt external publication. Use the approved in-GSN Shop or Spotlight surfaces while this control remains disabled.",
    connectsTo: "Shop, Spotlight, publication authority, provider configuration and audit records",
    completionSignal: "not applicable while external publication is disabled",
    boundary:
      "a saved draft, preview or provider record is not a published external post and does not authorise publication",
    sourceAuthority: ["live-product", "commercial"],
    keywords: [
      "publish to social media",
      "external publication",
      "post to facebook",
      "post to linkedin",
      "social publication",
    ],
  },
  {
    id: "protected-sales",
    name: "Protected sales",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "Protected sales keeps an authenticated buyer request, private conversation and agreed Trade Record together before payment or delivery continues.",
    whyItMatters:
      "The buyer and seller can check the same item, quantity, price and delivery or collection choice instead of relying on memory.",
    example:
      "A buyer requests two pairs of shoes, the seller replies and both people review the same terms before reporting payment.",
    nextStep:
      "Next step: sign in, open Demand Box and choose the request or conversation you want to continue. A guest link never bypasses account, privacy or transaction permissions.",
    connectsTo: "Demand Box, Trade Record, payment reporting and fulfilment",
    completionSignal: "both people can see the same current agreement and stage",
    boundary:
      "GSN records reported evidence; it does not independently verify an external bank transfer or delivery, and guest claiming is not currently enabled in production.",
    sourceAuthority: ["live-product", "approved-public-brief"],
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
      "Payment and fulfilment reports keep separate confirmation stages.",
    ],
  },
  {
    id: "keep-gsn-nearby",
    name: "Keep GSN nearby",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "Keep GSN nearby means adding a browser shortcut to your phone home screen or saving the page in your browser.",
    whyItMatters:
      "You can return to GSN quickly without searching for the website each time.",
    example:
      "On Android, choose Create shortcut or Add to Home screen, then look on the phone home-screen pages rather than the All Apps list.",
    nextStep:
      "Next step: use the browser Share or menu button and follow the exact phone guidance shown by GSN.",
    connectsTo: "the install help on GSN entry and member-guide screens",
    completionSignal: "the new GSN shortcut opens the canonical GSN entry page",
    boundary:
      "browser and launcher wording differs by phone, and a shortcut is not always shown in the installed-app list",
    sourceAuthority: ["live-product"],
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
      "iPhone uses Safari's Share menu and Add to Home Screen.",
      "Android may say Create shortcut, Add to Home screen, Add to Desktop or Bookmark.",
    ],
  },
  {
    id: "loans",
    name: "Loan Support",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "Loan Support helps you review borrowing readiness, suggestions, guarantor support and repayment records available in GSN.",
    whyItMatters:
      "Borrowing should not begin with a hidden promise or an unclear responsibility.",
    example:
      "A member can see that more repayment information or guarantor action is needed before continuing.",
    nextStep:
      "Next step: open Loan Support and check the stage that needs your attention.",
    connectsTo: "Finance, community support, guarantors and repayment records",
    completionSignal:
      "the required recorded step is complete or the honest current status is visible",
    boundary:
      "readiness is not approval; GSN does not lend money or guarantee repayment",
    sourceAuthority: ["live-product", "commercial"],
    keywords: ["loan", "borrow", "borrowing", "repay", "repayment", "guarantor"],
    navigationId: "loans",
  },
  {
    id: "notifications",
    name: "Action Inbox",
    status: "partial",
    availableTo: "authenticated-member",
    answer:
      "Action Inbox shows GSN notices and tasks that may need your attention.",
    whyItMatters:
      "You can find an invitation, request or follow-up without searching every page.",
    example:
      "A seller can open a new buyer request from Action Inbox and continue it in Demand Box.",
    nextStep: "Next step: open Action Inbox and choose one item.",
    connectsTo: "Community, Demand Box, confirmations, Finance and commitments",
    completionSignal: "the underlying task reaches its real completed state",
    boundary:
      "clearing a notice does not necessarily complete the task, and phone push depends on browser support",
    sourceAuthority: ["live-product"],
    keywords: ["action inbox", "notification", "notifications", "notice", "message"],
    navigationId: "notifications",
  },
  {
    id: "help",
    name: "Help Desk",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "Help Desk is where you can record one GSN problem for support when a normal step is not working.",
    whyItMatters:
      "A difficult account or workflow problem can be reviewed clearly instead of being lost in a general message.",
    example:
      "If a buyer request is missing, explain what you expected, what happened and the phone or page where it happened.",
    nextStep: "Next step: open Help Desk and describe one problem at a time.",
    connectsTo: "existing GSN support records",
    completionSignal: "the support request is recorded with enough detail for review",
    boundary: "Help Desk records the problem; it does not promise an immediate resolution",
    sourceAuthority: ["live-product"],
    keywords: ["help desk", "support", "complaint", "problem", "stuck", "not working"],
    navigationId: "help",
  },
  {
    id: "rosca",
    name: "ROSCA",
    status: "live",
    availableTo: "community-member",
    answer:
      "ROSCA helps an approved group organise a rotating contribution cycle and keep contribution and payout records.",
    whyItMatters:
      "Members need one shared record of the cycle, responsibilities and reported payouts.",
    example:
      "Five selected members agree to contribute a fixed amount each month and rotate the recorded payout.",
    nextStep:
      "Next step: open Marketplace and choose ROSCA, subject to your community's availability and rules.",
    connectsTo: "Marketplace, Focus Commitments, Finance and community permissions",
    completionSignal:
      "the cycle and selected members are recorded and each round shows its current status",
    boundary:
      "GSN does not hold or execute the members' money, and a payout record is not independent bank verification",
    sourceAuthority: ["live-product", "commercial"],
    keywords: ["rosca", "ajo", "susu", "rotating contribution", "money pool", "contribution cycle"],
    navigationId: "marketplace",
  },
  {
    id: "community-bulletin",
    name: "Community Bulletin",
    status: "live",
    availableTo: "community-member",
    answer:
      "Community Bulletin is the official notice board for important community information.",
    whyItMatters:
      "A meeting, decision or opportunity should not disappear inside ordinary chat.",
    example:
      "A community can publish a meeting date as an official notice and share one clean link.",
    nextStep:
      "Next step: open Community Home and choose the Bulletin action available to your role.",
    connectsTo: "Community Home, public notice links, Bulletin Bridge and notifications",
    completionSignal: "the notice is published to the intended audience and its link opens",
    boundary: "publishing does not mean every member has read or accepted the notice",
    sourceAuthority: ["live-product"],
    keywords: ["bulletin", "announcement", "official notice", "community notice", "post notice"],
    navigationId: "community",
  },
  {
    id: "trust-events",
    name: "TrustEvents",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "A TrustEvent is a recorded event that may provide relevant evidence with a source, context and status.",
    whyItMatters:
      "Useful activity should not disappear into memory, but it must not become automatic proof.",
    example:
      "A delivery confirmation can become a dated event showing who confirmed that specific delivery.",
    nextStep:
      "Next step: open Trust Passport to review the evidence connected to your current activity.",
    connectsTo: "community confirmations, Trust Passport and TrustSlip",
    completionSignal: "the event appears with its source and current status",
    boundary: "one event does not prove the whole person or guarantee future conduct",
    sourceAuthority: ["live-product", "research"],
    keywords: ["trust event", "trust events", "trust timeline", "activity evidence"],
    navigationId: "trust",
  },
  {
    id: "community-confirmation",
    name: "Community confirmation",
    status: "partial",
    availableTo: "community-member",
    answer:
      "Community confirmation lets an authorised person respond to a specific fact or activity request.",
    whyItMatters:
      "Evidence needs a clear source and someone with proper grounds to confirm it.",
    example:
      "An event organiser can confirm whether one named order was delivered on the agreed date.",
    nextStep:
      "Next step: open the confirmation request supplied by the activity or community workflow.",
    connectsTo: "TrustEvents, Trust Passport and TrustSlip",
    completionSignal: "the response is recorded with its source and status",
    boundary: "a confirmation supports only the fact inside its stated scope",
    sourceAuthority: ["live-product", "research"],
    keywords: ["community confirmation", "confirm activity", "witness response", "confirm evidence"],
  },
  {
    id: "shop-diary",
    name: "Shop Diary",
    status: "live",
    availableTo: "shop-owner",
    answer:
      "Shop Diary lets a Shop owner publish a genuine written update or recorded voice message. The public Products & Services surface shows one shared flowing update using the existing Shop Diary publication rules.",
    whyItMatters:
      "Customers can see what the owner actually published, listen when a recording exists, and understand when a temporary update was published without confusing it with the shop's permanent welcome message.",
    example:
      "A basket maker can post a new stock update with a picture and short explanation, or record the same message for customers to play on request.",
    nextStep:
      "Next step: open Shop Control and choose the Shop Diary or products update action.",
    connectsTo: "GSN Shop, products and services, public Shop and sharing",
    completionSignal: "the intended update appears on the permitted Shop surface",
    boundary: "temporary Shop Diary updates remain subject to the existing 24-hour public window; a permanent shop welcome remains separate. Private, deleted, inactive, and non-public recordings must not appear to customers.",
    sourceAuthority: ["live-product"],
    keywords: ["shop diary", "product update", "products update", "services update", "shop update"],
    navigationId: "shop",
  },
  {
    id: "sharing",
    name: "GSN sharing",
    status: "live",
    availableTo: "authenticated-member",
    answer:
      "GSN sharing sends one approved page or record so the recipient can open the current source.",
    whyItMatters:
      "One clear destination is safer than copied claims or an old screenshot with no context.",
    example:
      "A seller can share one Shop card that opens the current products and services page.",
    nextStep: "Next step: open the item you want to send and use its Share action.",
    connectsTo: "Shop, Spotlight, Bulletin, GSN ID and TrustSlip",
    completionSignal: "the shared link opens the intended public destination",
    boundary: "a link preview is not verification; the recipient should open the destination",
    sourceAuthority: ["live-product"],
    keywords: ["share gsn", "share shop", "share spotlight", "send link", "qr code"],
  },
  {
    id: "opportunity-engine",
    name: "Opportunity Engine",
    status: "experimental",
    availableTo: "authenticated-member",
    answer:
      "Opportunity Engine is the developing GSN connection between relevant needs, offers and approved evidence.",
    whyItMatters:
      "Useful people and opportunities are often separated even when a reasonable connection may exist.",
    example:
      "A service provider may notice a relevant Demand Box need after presenting the service clearly in a Shop.",
    nextStep:
      "Next step: use the live Marketplace, Shop and Demand Box paths while the wider intelligence capability is tested.",
    connectsTo: "Marketplace, Shop, Demand Box, Spotlight and evidence-aware suggestions",
    completionSignal: "you use a current live route rather than waiting for an automatic allocation",
    boundary:
      "GSN does not automatically allocate work, customers, support or approval",
    sourceAuthority: ["roadmap", "live-product", "research"],
    keywords: ["opportunity engine", "opportunity intelligence", "market intelligence", "find opportunity"],
  },
  {
    id: "release-before-payment",
    name: "Release Before Payment",
    status: "institutional-future",
    availableTo: "authenticated-member",
    answer:
      "Release Before Payment is a future GSN capability idea for clearer agreement and evidence before goods, services or money move.",
    whyItMatters:
      "A buyer and seller should understand the agreed terms and current evidence before taking a risky next step.",
    example:
      "A future workflow may help both sides review an agreed item, price and release condition before continuing.",
    nextStep:
      "Next step: use the live Demand Box conversation and Trade Record for current agreements.",
    connectsTo: "Demand Box, Trade Record, payment reporting and fulfilment evidence",
    completionSignal: "you use the current Trade Record without assuming a future control exists",
    boundary: "this is not a complete general member feature today",
    sourceAuthority: ["roadmap", "research"],
    keywords: ["release before payment", "hold goods", "release goods", "payment release"],
  },
  {
    id: "trust-based-hiring",
    name: "Trust-based hiring",
    status: "institutional-future",
    availableTo: "authenticated-member",
    answer:
      "Trust-based hiring is a research and future idea about using relevant purpose-specific evidence to support an employer's own decision.",
    whyItMatters:
      "A person may have useful prior activity that is difficult for a new employer to understand.",
    example:
      "A future employer may review evidence relevant to one role without receiving a universal score or the person's whole private history.",
    nextStep:
      "Next step: use current Trust Passport and TrustSlip only for the purposes they presently offer.",
    connectsTo: "Trust Passport, TrustSlip, purpose limitation and human decision",
    completionSignal: "you use only a currently supported TrustSlip purpose",
    boundary: "GSN does not approve candidates or guarantee employment",
    sourceAuthority: ["roadmap", "research"],
    keywords: ["trust based hiring", "hiring", "employment evidence", "job trust"],
  },
];

export const GSN_MENTOR_PUBLIC_REGISTRY: GsnMentorFeature[] = [
  ...GSN_FEATURE_GUIDE.map(publicFeature),
  ...ADDITIONAL_PUBLIC_FEATURES.map(
    (entry): GsnMentorFeature => ({
      ...entry,
      capabilityLayer: entry.capabilityLayer || CAPABILITY_LAYERS[entry.id] || "direct",
      releaseState: entry.releaseState || RELEASE_STATES[entry.id],
    })
  ),
];
