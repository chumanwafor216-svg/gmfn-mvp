export type SpotlightCoachingMediaKind = "picture" | "video" | "both";

export type SpotlightValueCoachingInput = {
  productName: string;
  productDescription?: string | null;
  commercialGoal?: string | null;
  mediaKind: SpotlightCoachingMediaKind;
};

export type SpotlightValueCoaching = {
  category: string;
  problem: string;
  show: string;
  shortMessage: string;
  improvement: string;
  mediaFit: string;
  truthBoundary: string;
};

function clean(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

function lowerFacts(input: SpotlightValueCoachingInput): string {
  return `${clean(input.productName)} ${clean(input.productDescription)}`.toLowerCase();
}

function nextStep(value: unknown): string {
  const current = clean(value);
  if (current) return current;
  return "Message the shop to ask about availability and terms.";
}

function wording(productName: string, valueLine: string, goal: string): string {
  const normalizedGoal = goal.toLowerCase();
  if (
    normalizedGoal.startsWith(`${productName.toLowerCase()}:`) ||
    normalizedGoal.includes(valueLine.toLowerCase())
  ) {
    return goal;
  }
  return `${productName}: ${valueLine} ${goal}`.trim();
}

export function buildSpotlightValueCoaching(
  input: SpotlightValueCoachingInput
): SpotlightValueCoaching {
  const productName = clean(input.productName) || "This offer";
  const facts = lowerFacts(input);
  const goal = nextStep(input.commercialGoal);
  const pictureSelected = input.mediaKind === "picture";

  if (/\b(soap|detergent|washing liquid|cleaner)\b/.test(facts)) {
    return {
      category: "cleaning",
      problem: "Customers need to understand the real cleaning task this product is meant for.",
      show: pictureSelected
        ? "Photograph one genuinely cleaned greasy cooking pot beside the product in good daylight. Do not stage or exaggerate the result."
        : "Show the product being used on a genuinely greasy cooking pot or another honest everyday cleaning task, then show the real result.",
      shortMessage: wording(productName, "see it used on a real everyday cleaning task.", goal),
      improvement: "Use good daylight, keep the pot and product in the same view, and avoid claims the demonstration does not prove.",
      mediaFit: pictureSelected
        ? "One clear result photograph can work. A short steady video is better when the cleaning action matters."
        : "Keep the useful action inside the first 10 seconds and hold the phone steady.",
      truthBoundary: "Do not invent germ-killing, medical, speed or guarantee claims.",
    };
  }

  if (/\b(tailor|tailoring|dress|garment|fashion|sewing|ankara)\b/.test(facts)) {
    return {
      category: "tailoring",
      problem: "Customers need to see the real fit, finish or transformation they may receive.",
      show: "Show the finished garment being worn with permission, or show a genuine before-and-after transformation.",
      shortMessage: wording(productName, "see the real fit and finishing.", goal),
      improvement: "Use a plain background and show the stitching, fit or finishing customers usually ask about.",
      mediaFit: pictureSelected
        ? "A well-lit full-length photograph is suitable when fit and finishing are clear."
        : "Use a slow turn or close view; do not make the person perform for the camera.",
      truthBoundary: "Use only real work and consented images; do not imply a result every customer is guaranteed to receive.",
    };
  }

  if (/\b(cater|catering|food|meal|cake|snack|restaurant|mama put|fish)\b/.test(facts)) {
    return {
      category: "food",
      problem: "Customers need to see the real food, portion, packaging or serving experience.",
      show: "Show the actual food in good light, then show the real packaging or serving experience if that helps the customer decide.",
      shortMessage: wording(productName, "see the real food and how it is presented.", goal),
      improvement: "Remove visual clutter, show the portion clearly, and state only the price or availability you can honour.",
      mediaFit: pictureSelected
        ? "A sharp photograph is often better than a demonstration when appearance and portion are the main proof."
        : "Use a short steady movement across the real food and packaging; avoid filters that change its appearance.",
      truthBoundary: "Do not invent freshness, ingredients, availability, delivery time or health claims.",
    };
  }

  if (/\b(hair|hairdress|barber|braid|salon|hairstyle|wig)\b/.test(facts)) {
    return {
      category: "hair",
      problem: "Customers need to see a real finished style and the quality of the visible work.",
      show: "Show a real finished hairstyle from useful angles, only with the person's clear permission.",
      shortMessage: wording(productName, "see a real finished style and the visible detail.", goal),
      improvement: "Use daylight, keep the background simple, and show the front, side or finishing detail customers ask about.",
      mediaFit: pictureSelected
        ? "A clear consented photograph is suitable when the finished style is the main evidence."
        : "A slow, short view around the finished style can show detail without complicated editing.",
      truthBoundary: "Do not use an unconsented client image or promise an identical result for everyone.",
    };
  }

  if (/\b(plumb|pipe|leak|tap|toilet|drain|repair)\b/.test(facts)) {
    return {
      category: "repair",
      problem: "Customers need to understand the real fault addressed and the visible outcome of the repair.",
      show: "Show the real repair area and the working outcome, without inventing damage or staging evidence.",
      shortMessage: wording(productName, "see the real repair and working outcome.", goal),
      improvement: "Keep private details out of view and show the outcome safely from one clear angle.",
      mediaFit: pictureSelected
        ? "Use an honest before-and-after pair when movement is not needed to prove the outcome."
        : "A short video is useful when running water or another working result needs to be seen.",
      truthBoundary: "Do not claim a repair is permanent, certified or guaranteed unless that is genuinely established.",
    };
  }

  if (/\b(shoe|sandals|bag|jewellery|jewelry|art|drawing|craft)\b/.test(facts)) {
    return {
      category: "made product",
      problem: "Customers need to see the real material, finish, size or useful detail of this item.",
      show: "Show the real item in good light, including one close detail and one view that makes its size or use understandable.",
      shortMessage: wording(productName, "see the real item, finish and useful detail.", goal),
      improvement: "Use a plain background and include a familiar object, hand or worn view when scale matters.",
      mediaFit: pictureSelected
        ? "A sharp photograph is suitable when shape, finish and detail are the main evidence."
        : "Use a slow turn around the item; avoid fast movement or decorative effects that hide the product.",
      truthBoundary: "Do not imply materials, durability, stock or guarantees that the seller has not stated.",
    };
  }

  return {
    category: "general",
    problem: `Customers need to understand what ${productName} helps them do or receive.`,
    show: "Show the real item in use or the real outcome a customer receives. If that is unsafe or unsuitable, use one clear photograph of the item and its most useful detail.",
    shortMessage: wording(productName, "see the real item or outcome clearly.", goal),
    improvement: "Use daylight, remove clutter, keep the phone steady, and show one useful detail instead of making many claims.",
    mediaFit: pictureSelected
      ? "A photograph is suitable when appearance, condition or detail explains the value clearly."
      : "Use video only when movement, use or a visible outcome helps the customer understand more.",
    truthBoundary: "GSN is using the seller's words and selected media type; it has not verified the product or inspected what the media proves.",
  };
}

export function spotlightCoachingContext(
  input: SpotlightValueCoachingInput,
  coaching: SpotlightValueCoaching
): string {
  return [
    `Product: ${clean(input.productName) || "This offer"}`,
    clean(input.productDescription)
      ? `Saved product detail: ${clean(input.productDescription)}`
      : "Saved product detail: none supplied",
    clean(input.commercialGoal)
      ? `Current seller message: ${clean(input.commercialGoal)}`
      : "Current seller message: none supplied",
    `Selected media type: ${input.mediaKind}`,
    `Reviewed short wording: ${coaching.shortMessage}`,
    "The selected media has not been inspected or verified by AI.",
  ].join("\n");
}
