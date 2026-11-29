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
  .replace(/export type[\s\S]*?\n};\n/g, "")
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
  const { buildSpotlightValueCoaching } = await import(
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
  assert.match(api, /\/ai-assistance\/spotlight-value-coaching/);
  assert.doesNotMatch(coach, /handleCreateSpotlight|publishSpotlight|createSpotlight/);

  console.log("Spotlight intelligence coaching audit passed for 5 realistic business examples.");
} finally {
  fs.rmSync(temporaryModule, { force: true });
}
