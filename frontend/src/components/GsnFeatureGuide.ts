export type GsnFeatureGuideEntry = {
  id: string;
  name: string;
  answer: string;
  whyItMatters: string;
  example: string;
  nextStep: string;
  connectsTo?: string;
  keywords: string[];
  navigationId?: string;
};

export const GSN_FEATURE_GUIDE: GsnFeatureGuideEntry[] = [
  {
    id: "gsn",
    name: "GSN",
    answer:
      "GSN means Global Support Network. It is trusted-community commerce and community trust infrastructure that helps people and communities organise real activity and preserve useful evidence. Its flagship product is TrustSlip, a shareable paper for one clear purpose.",
    whyItMatters:
      "People should not lose every useful record and start from zero when they enter a new community or opportunity.",
    example:
      "A caterer can show her food in a Shop, answer a buyer request and later share selected confirmed evidence through a TrustSlip.",
    nextStep:
      "Tell me what you want to do first: sell something, ask for help, find a service or understand TrustSlip.",
    connectsTo: "Community, GSN Shop, DemandBox, TrustPassport and TrustSlip",
    keywords: ["gsn", "global support network", "what is this app", "what can gsn do"],
    navigationId: "onboarding-guide",
  },
  {
    id: "first-circle",
    name: "First Circle",
    answer:
      "Your First Circle is the first community of people you trust on GSN. It gives your work a real place to begin: people can join, respond, support one another and build useful records together.",
    whyItMatters:
      "GSN is more useful when your Shop, requests, trust records and learning are connected to people you actually know. Starting with a small trusted circle is easier than trying to organise everyone at once.",
    example:
      "Invite three people you already know, such as a customer, neighbour, colleague or family member, then use the Community Home to decide what to do together.",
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
    navigationId: "invite-friend",
  },
  {
    id: "trust-slip",
    name: "TrustSlip",
    answer:
      "TrustSlip lets you share the GSN information that fits one clear reason.",
    whyItMatters:
      "You do not need to send your whole private record when someone needs only the information for one decision.",
    example:
      "A landlord may need a different TrustSlip from a customer who wants to check a seller.",
    nextStep: "Next step: open TrustSlip, choose the reason for sharing and check the paper.",
    connectsTo: "Trust Passport and your GSN ID",
    keywords: ["trustslip", "trust slip", "trust paper", "trust document"],
    navigationId: "trust-slip",
  },
  {
    id: "trust-passport",
    name: "Trust Passport",
    answer:
      "Trust Passport is your fuller GSN trust record.",
    whyItMatters:
      "It keeps approved information about your identity, relationships and actions together without reducing you to one public score.",
    example:
      "A member can check which identity and community records are ready before sharing a TrustSlip.",
    nextStep: "Next step: open your Trust Passport and check which information is ready.",
    connectsTo: "TrustSlip and the GSN ID card",
    keywords: ["trust passport", "trust record", "trust profile"],
    navigationId: "trust",
  },
  {
    id: "trust",
    name: "Trust in GSN",
    answer:
      "In GSN, trust means useful information that shows where it came from and what it can prove.",
    whyItMatters:
      "People can make a better choice without treating popularity or wealth as proof of good behaviour.",
    example:
      "A completed community activity can be useful evidence, but it does not promise how someone will act tomorrow.",
    nextStep: "Next step: open your Trust Passport to see your current evidence.",
    connectsTo: "Trust Passport, TrustSlip and Trade Records",
    keywords: ["trust", "how trust works", "trust score"],
    navigationId: "trust",
  },
  {
    id: "spotlight",
    name: "Spotlight",
    answer:
      "Spotlight helps you show one real product or service clearly.",
    whyItMatters:
      "A simple picture, video and short message can help customers understand the value of what you sell.",
    example:
      "A liquid-soap maker can show the soap cleaning a greasy pot instead of only showing the bottle.",
    nextStep: "Next step: open Spotlight and choose the real product or service you want to show.",
    connectsTo: "GSN Shop, Shop Reel and the protected sales journey",
    keywords: ["spotlight", "advert", "advertising", "promotion", "promote"],
    navigationId: "spotlight",
  },
  {
    id: "shop",
    name: "GSN Shop",
    answer:
      "Your GSN Shop is where you show real products and services.",
    whyItMatters:
      "Customers can see what you offer and can ask a question or send a purchase request.",
    example:
      "A shoe maker can list one pair with its real price, picture and collection or delivery choices.",
    nextStep: "Next step: open your Shop and check one product or service.",
    connectsTo: "Spotlight, Shop Reel and Demand Box",
    keywords: ["shop", "my shop", "product", "service", "shop update"],
    navigationId: "shop",
  },
  {
    id: "shop-reel",
    name: "GSN Shop Reel",
    answer:
      "GSN Shop Reel turns one real Shop picture or short video into a simple Reel that keeps your Shop link.",
    whyItMatters:
      "It gives a small seller an easy way to show a product without professional equipment.",
    example:
      "A baker can choose a clear cake picture, create a short Reel and share it after checking the result.",
    nextStep: "Next step: open Shop Reel and choose a real picture or video.",
    connectsTo: "GSN Shop and Spotlight media",
    keywords: ["shop reel", "gsn reel", "reel", "create reel"],
    navigationId: "shop-reel",
  },
  {
    id: "gsn-id-card",
    name: "GSN ID Card",
    answer:
      "Your GSN ID card shows your GSN identity in a clear card that you can view or share.",
    whyItMatters:
      "It gives another person a simple way to open your current public GSN identity instead of trusting an old screenshot alone.",
    example:
      "A customer can scan the card code or open its link to check the current card.",
    nextStep: "Next step: open your GSN ID card and choose whether to view or share it.",
    connectsTo: "Trust Passport and TrustSlip",
    keywords: ["gsn id card", "id card", "identity card", "my card"],
    navigationId: "view-id-card",
  },
  {
    id: "gsn-invite",
    name: "GSN Invite",
    answer:
      "A GSN invite gives someone an official link to ask to join a community.",
    whyItMatters:
      "The person enters through the proper membership path instead of being added without the right approval.",
    example:
      "You can send a friend the link, and the community can review the request under its normal rules.",
    nextStep: "Next step: open Build First Circle and prepare the invite.",
    connectsTo: "Community membership and Build First Circle",
    keywords: ["invite", "invite a friend", "community invite", "gsn invite"],
    navigationId: "invite-friend",
  },
  {
    id: "onboarding",
    name: "GSN Onboarding",
    answer:
      "GSN onboarding helps a new member understand where to start and how to join or create a community.",
    whyItMatters:
      "A person can take the right first step without learning every page and menu.",
    example:
      "A new member can choose to start a community or find an existing community to join.",
    nextStep: "Next step: open the GSN guide if you are signed in, or use Sign up from the welcome page if you are new.",
    connectsTo: "sign-up, Community and the GSN guide",
    keywords: ["onboarding", "onboard", "getting started", "new user", "new member"],
    navigationId: "onboarding-guide",
  },
  {
    id: "demand-box",
    name: "Demand Box",
    answer:
      "Demand Box helps people say what they need and find a seller or helper.",
    whyItMatters:
      "A buyer and seller can move from a clear need into one private conversation without pretending a sale is already complete.",
    example:
      "Someone who needs two pairs of shoes can send the quantity and collection choice to the seller.",
    nextStep: "Next step: open Demand Box and check the request or match that needs your attention.",
    connectsTo: "GSN Shop, private conversations and Trade Records",
    keywords: ["demand box", "demand", "need", "purchase request", "request to buy"],
    navigationId: "demand-box",
  },
  {
    id: "marketplace",
    name: "Marketplace",
    answer:
      "Marketplace brings GSN buying, selling, needs and opportunities together.",
    whyItMatters:
      "It helps you find the right place to start without turning every view or message into a sale.",
    example:
      "A member can browse a product, ask the seller a question or open Demand Box when they need something specific.",
    nextStep: "Next step: open Marketplace and choose whether you want to buy, sell or meet a need.",
    connectsTo: "GSN Shop, Demand Box and protected sales",
    keywords: ["marketplace", "market", "buying", "selling", "opportunity"],
    navigationId: "marketplace",
  },
  {
    id: "vault",
    name: "Vault",
    answer:
      "Vault lets a Shop owner share selected private offers with chosen people.",
    whyItMatters:
      "A private offer can be shown without putting every product in the public Shop.",
    example:
      "A tailor can share a private uniform offer with one group and let an interested buyer send a protected request.",
    nextStep: "Next step: open the private offer and check the item before sending a request.",
    connectsTo: "GSN Shop, Demand Box and Trade Records",
    keywords: ["vault", "private offer", "private product", "private link"],
    navigationId: "shop",
  },
  {
    id: "trade-record",
    name: "Trade Record",
    answer:
      "A Trade Record keeps the terms that the buyer and seller agree.",
    whyItMatters:
      "Both people can see the same item, quantity, price and fulfilment terms before payment or delivery continues.",
    example:
      "A buyer accepts two shoes for GBP 30 and collection; that agreement stays with the private conversation.",
    nextStep: "Next step: open the private conversation and check the current Trade Record stage.",
    connectsTo: "Demand Box, payment reporting and fulfilment",
    keywords: ["trade record", "agreement", "transaction record", "receipt"],
    navigationId: "demand-box",
  },
  {
    id: "market-wisdom",
    name: "Market Wisdom",
    answer:
      "Market Wisdom uses approved GSN activity and reviewed lessons to give practical guidance.",
    whyItMatters:
      "It can turn numbers into one small action instead of leaving a member to guess what the numbers mean.",
    example:
      "If people open a product but do not ask questions, GSN may suggest making the price or customer message clearer.",
    nextStep: "Next step: open your Dashboard and choose one small action from the current reading.",
    connectsTo: "Shop activity, Spotlight results and Focus Commitments",
    keywords: ["market wisdom", "wisdom", "business guidance", "market advice"],
    navigationId: "dashboard",
  },
  {
    id: "focus-commitments",
    name: "Focus Commitments",
    answer:
      "Focus Commitments helps you choose one realistic step and record your progress.",
    whyItMatters:
      "A small clear step is easier to finish than a large promise with no plan.",
    example:
      "A seller can choose to take three clear product pictures this week and update GSN when it is done.",
    nextStep: "Next step: open Focus Commitments and choose one step that feels possible.",
    connectsTo: "Market Wisdom and your Dashboard",
    keywords: ["focus commitment", "focus commitments", "commitment", "goal", "promise"],
    navigationId: "commitments",
  },
  {
    id: "community",
    name: "Community",
    answer:
      "A GSN Community is a group with clear membership, roles and shared activities.",
    whyItMatters:
      "People know where they belong, what they can do and who can approve important actions.",
    example:
      "A local traders group can welcome members, share opportunities and support a community project.",
    nextStep: "Next step: open Community Home and check what you can do there.",
    connectsTo: "invites, Marketplace, community projects and Trust",
    keywords: ["community", "community home", "my people", "membership"],
    navigationId: "community",
  },
  {
    id: "finance",
    name: "Finance",
    answer:
      "GSN Finance helps you find your money records and payment evidence.",
    whyItMatters:
      "You can see the recorded stage without GSN pretending it has checked a bank transfer.",
    example:
      "A buyer can report a payment and the seller can separately confirm what they received.",
    nextStep: "Next step: open Finance and choose the record you want to check.",
    connectsTo: "Trade Records and payment reporting",
    keywords: ["finance", "money", "payment", "bank details", "payment evidence"],
    navigationId: "finance",
  },
  {
    id: "assistant",
    name: "GSN Personal Assistant",
    answer:
      "The GSN Personal Assistant helps you understand GSN, find the right page and take a task one step at a time.",
    whyItMatters:
      "A new member can ask in everyday words instead of learning every menu first.",
    example:
      "You can say, 'I want to send my TrustSlip,' and the assistant can explain it and take you to the right page.",
    nextStep: "Next step: tell me one thing you want to understand or do.",
    connectsTo: "the approved GSN guide and existing feature routes",
    keywords: ["assistant", "personal assistant", "ai", "how can you help"],
  },
];

function normalise(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function isFeatureExplanationRequest(query: string): boolean {
  const value = normalise(query);
  return /^(what is|what are|what does|who is|explain|tell me about|how does|how do|why is|why do|help me understand)\b/.test(value);
}

export function matchGsnFeature(query: string): GsnFeatureGuideEntry | null {
  const value = normalise(query);
  if (!value) return null;

  let best: { entry: GsnFeatureGuideEntry; score: number } | null = null;
  for (const entry of GSN_FEATURE_GUIDE) {
    const names = [entry.name, ...entry.keywords].map(normalise);
    let score = 0;
    for (const name of names) {
      if (value === name) score = Math.max(score, 100 + name.length);
      else if (value.includes(name)) score = Math.max(score, 60 + name.length);
    }
    if (!best || score > best.score) best = { entry, score };
  }
  return best && best.score >= 60 ? best.entry : null;
}
