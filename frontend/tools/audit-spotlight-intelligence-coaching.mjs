import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const coachingPath = path.join(root, "src", "lib", "spotlightValueCoaching.ts");
const workflowPath = path.join(root, "src", "pages", "shopControl", "ShopControlSpotlightWorkflow.tsx");
const coachPath = path.join(root, "src", "pages", "shopControl", "SpotlightValueCoach.tsx");
const apiPath = path.join(root, "src", "lib", "api.ts");

const source = fs.readFileSync(coachingPath, "utf8");
const runtimeSource = source
  .replace(/^export type [^\r\n]+;\r?$/gm, "")
  .replace(/export type[\s\S]*?\r?\n};\r?\n/g, "")
  .replace("function clean(value: unknown): string", "function clean(value)")
  .replace(
    "function lowerFacts(input: SpotlightValueCoachingInput): string",
    "function lowerFacts(input)"
  )
  .replace("function nextStep(value: unknown): string", "function nextStep(value)")
  .replace(
    "function wording(productName: string, valueLine: string, goal: string): string",
    "function wording(productName, valueLine, goal)"
  )
  .replace(
    /export function buildSpotlightValueCoaching\(\s*input: SpotlightValueCoachingInput\s*\): SpotlightValueCoaching/,
    "export function buildSpotlightValueCoaching(input)"
  )
  .replace(
    /export function spotlightCoachingContext\(\s*input: SpotlightValueCoachingInput,\s*coaching: SpotlightValueCoaching\s*\): string/,
    "export function spotlightCoachingContext(input, coaching)"
  );
const temporaryModule = path.join(root, "tools", ".tmp-spotlight-value-coaching-audit.mjs");
fs.writeFileSync(temporaryModule, runtimeSource, "utf8");

try {
  const { buildSpotlightValueCoaching, spotlightCoachingContext } = await import(
    `${pathToFileURL(temporaryModule).href}?audit=${Date.now()}`
  );

  const examples = [
    {
      label: "soap",
      input: { productName: "Mama Ada liquid soap", productDescription: "For household cleaning", commercialGoal: "Message me to ask about sizes.", mediaKind: "video" },
      expects: ["greasy cooking pot", "real result", "germ-killing"],
    },
    {
      label: "tailoring",
      input: { productName: "Ankara tailoring", productDescription: "Custom dresses", commercialGoal: "Ask about measurements.", mediaKind: "picture" },
      expects: ["being worn", "permission", "full-length photograph"],
    },
    {
      label: "catering",
      input: { productName: "Mama Put catering", productDescription: "Food and event servings", commercialGoal: "Message to discuss your event.", mediaKind: "picture" },
      expects: ["actual food", "packaging", "photograph"],
    },
    {
      label: "hairdressing",
      input: { productName: "Braids and hair styling", commercialGoal: "Ask for available times.", mediaKind: "video" },
      expects: ["permission", "finished hairstyle", "identical result"],
    },
    {
      label: "plumbing",
      input: { productName: "Plumbing repair", productDescription: "Leaking taps and pipes", commercialGoal: "Message to explain the fault.", mediaKind: "video" },
      expects: ["working outcome", "without inventing damage", "permanent"],
    },
  ];

  for (const example of examples) {
    const result = buildSpotlightValueCoaching(example.input);
    const joined = Object.values(result).join(" ").toLowerCase();
    for (const expected of example.expects) {
      assert.ok(joined.includes(expected.toLowerCase()), `${example.label} should include ${expected}`);
    }
    assert.ok(result.shortMessage.includes(example.input.productName));
    assert.ok(result.shortMessage.includes(example.input.commercialGoal));
    const reapplied = buildSpotlightValueCoaching({
      ...example.input,
      commercialGoal: result.shortMessage,
    });
    assert.equal(
      reapplied.shortMessage,
      result.shortMessage,
      `${example.label} wording should remain stable after explicit application`
    );
  }

  const liquidSoapPhoto = buildSpotlightValueCoaching({
    productName: "Mama Ada liquid soap",
    productDescription: "",
    commercialGoal: "",
    mediaKind: "picture",
  });
  assert.match(liquidSoapPhoto.show, /one genuinely cleaned greasy cooking pot/i);
  assert.match(liquidSoapPhoto.show, /beside the product/i);
  assert.match(liquidSoapPhoto.mediaFit, /one clear result photograph/i);
  assert.match(liquidSoapPhoto.shortMessage, /Message the shop to ask about availability and terms/i);
  assert.doesNotMatch(liquidSoapPhoto.shortMessage, /guarantee|kills germs|available today/i);

  const liquidSoapVideo = buildSpotlightValueCoaching({
    productName: "Mama Ada liquid soap",
    productDescription: "For washing greasy cooking pots",
    commercialGoal: "Message me to ask about sizes.",
    mediaKind: "video",
  });
  assert.match(liquidSoapVideo.show, /being used on a genuinely greasy cooking pot/i);
  assert.match(liquidSoapVideo.show, /real result/i);
  assert.match(liquidSoapVideo.mediaFit, /first 10 seconds/i);
  assert.match(liquidSoapVideo.improvement, /good daylight/i);

  const incompleteDescription = buildSpotlightValueCoaching({
    productName: "Handmade beaded bag",
    productDescription: "",
    commercialGoal: "Ask me about colours.",
    mediaKind: "picture",
  });
  assert.match(incompleteDescription.show, /real item in good light/i);
  assert.match(incompleteDescription.mediaFit, /sharp photograph/i);
  assert.match(incompleteDescription.truthBoundary, /has not stated/i);
  assert.doesNotMatch(incompleteDescription.shortMessage, /leather|guaranteed|in stock/i);

  const noviceContext = spotlightCoachingContext(
    {
      productName: "Mama Ada liquid soap",
      productDescription: "",
      commercialGoal: "",
      mediaKind: "picture",
    },
    liquidSoapPhoto
  );
  assert.match(noviceContext, /Saved product detail: none supplied/);
  assert.match(noviceContext, /Current seller message: none supplied/);
  assert.match(noviceContext, /selected media has not been inspected or verified by AI/i);
  assert.doesNotMatch(liquidSoapPhoto.show, /conversion|engagement rate|creative asset|call to action/i);

  const workflow = fs.readFileSync(workflowPath, "utf8");
  const coach = fs.readFileSync(coachPath, "utf8");
  const api = fs.readFileSync(apiPath, "utf8");
  assert.ok(workflow.indexOf("<SpotlightValueCoach") > workflow.indexOf("Saved video ready"));
  assert.ok(workflow.indexOf("<SpotlightValueCoach") < workflow.indexOf("Add a short description and next step"));
  assert.match(coach, /GSN has not inspected the file or verified what it proves/);
  assert.match(coach, /Apply to my draft/);
  assert.match(coach, /Restore my previous wording/);
  assert.match(coach, /currentContextRef\.current !== requestContext/);
  assert.match(coach, /cannot change your media, submit the advert or publish it/);
  assert.match(coach, /does not establish what caused the result/);
  assert.match(coach, /reviewed-fallback-with-optional-ai/);
  assert.match(coach, /Refine the short wording \(optional\)/);
  assert.match(coach, /Local test suggestion .* not live AI/);
  assert.match(api, /\/ai-assistance\/spotlight-value-coaching/);
  assert.doesNotMatch(coach, /handleCreateSpotlight|publishSpotlight|createSpotlight/);
  assert.equal((workflow.match(/<SpotlightGuidedAssistant/g) || []).length, 1);
  assert.equal((workflow.match(/<SpotlightValueCoach/g) || []).length, 1);
  assert.doesNotMatch(workflow, /SpotlightIntelligencePage|SpotlightCoachingPage/);

  console.log("Spotlight intelligence coaching audit passed for 5 business categories and 4 founder-acceptance scenarios.");
} finally {
  fs.rmSync(temporaryModule, { force: true });
}
