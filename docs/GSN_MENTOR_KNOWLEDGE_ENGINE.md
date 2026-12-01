# GSN Mentor Knowledge Engine

## Purpose

The authenticated GSN Mentor must understand what an ordinary member is trying to achieve, explain the relevant live GSN feature in simple English, and offer only a verified existing route. It must not require the member to know GSN feature names first.

## Confirmed architecture

- Typed questions do **not** call OpenAI. They use the reviewed deterministic resolver in `frontend/src/components/GsnMentorKnowledge.ts`.
- Voice uses the existing bounded server transcription route, then sends the transcript through the same deterministic resolver.
- The resolver does not invent URLs. Route targets remain in the reviewed `NAVIGATION_ITEMS` contract in `GsnPersonalAssistant.tsx`.
- `Take me there` is still required before navigation.
- Navigation performs no publication, payment, purchase, agreement, trust, permission or transaction-state write.
- The destination retains its existing authentication, role, ownership, community, validation and confirmation rules.

This design avoids new per-message model spending while solving the current keyword-only failure. It is not general artificial intelligence and must not be described as one.

## Capability and disclosure model

The Mentor follows `docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md`. Every registry entry is classified as a direct capability, governed workflow, practical outcome, trust-enabled opportunity or background infrastructure.

For a broad question such as `What can GSN do?`, the Mentor gives only five useful outcome families and asks what the person wants to achieve. It does not dump the complete capability register. For an outcome question, it maps the goal to the smallest relevant current workflow, verifies the essential components, states any limitation and gives one first step.

A composed workflow may not claim a stronger status than its weakest essential component. Written chat and voice notes are live only inside supported workflows. Native GSN video calling is not verified live, while community video-meeting organisation is partial.

## Knowledge governance source

`docs/GSN_MENTOR_KNOWLEDGE_REGISTRY.md` is the canonical editorial and governance source for deeper Mentor knowledge. It defines:

- which source has authority for mission, live behavior, research, commercial and roadmap questions;
- the approved public extracts and team-only exclusions;
- the required live, partial, experimental, planned and institutional-future labels;
- how Shop, Spotlight, Demand Box, Trust Passport, TrustSlip, Legacy, Focus Commitments, Finance, Loan Support and ROSCA connect; and
- the answer structure, completion signals and no-guarantee boundaries required before knowledge enters the public Mentor.

The deterministic resolver does not consume that Markdown file automatically. Approved public extracts are copied through the reviewed `frontend/src/components/GsnMentorPublicRegistry.ts` adapter, which is now the resolver's runtime source. No internal source document is bundled into the browser merely because it appears in the registry's provenance list.

## Reviewed member-facing knowledge inventory

| Knowledge ID | Member-facing name | Status | Verified destination |
| --- | --- | --- | --- |
| `gsn` | GSN | Live | GSN guide |
| `capability-overview` | What GSN can help with | Live | No direct route; asks for the member's goal |
| `in-app-chat` | Written conversations in GSN | Live but bounded | Relevant Demand Box request or Help Desk case |
| `voice-notes` | Voice notes | Live but bounded | Supported Demand Box or Shop composer |
| `video-calls` | Native video calls | Planned / not verified live | No direct route |
| `meeting-organisation` | Community video-meeting organisation | Partial | Community Bulletin |
| `trust-slip` | TrustSlip | Live | TrustSlip purpose selection |
| `trust-passport` | Trust Passport | Live | Trust Passport |
| `trust` | Trust in GSN | Live | Trust Passport |
| `spotlight` | Spotlight | Live | Shop Control Spotlight |
| `shop` | GSN Shop | Live | Shop Control |
| `shop-reel` | GSN Shop Reel | Live | Shop Reel tools |
| `gsn-id-card` | GSN ID Card | Live | Identity card |
| `gsn-invite` | GSN Invite | Live | Build First Circle |
| `onboarding` | GSN Onboarding | Live | GSN guide |
| `demand-box` | Demand Box | Live | Demand Box |
| `marketplace` | Marketplace | Live | Marketplace |
| `vault` | Vault | Live | Shop Control |
| `trade-record` | Trade Record | Live | Demand Box conversation |
| `market-wisdom` | Legacy | Live | Dashboard Legacy lesson |
| `focus-commitments` | Focus Commitments | Live | Focus Commitments |
| `community` | Community | Live | Community Home |
| `finance` | Finance | Live | Finance |
| `assistant` | GSN Personal Assistant | Live | Current mentor panel |
| `protected-sales` | Protected sales | Live | Demand Box conversation |
| `keep-gsn-nearby` | Keep GSN nearby | Live | Browser-specific install guidance; no invented route |
| `loans` | Loan Support | Live | Loan Support |
| `notifications` | Action Inbox | Live | Notifications |
| `help` | Help Desk | Live | Help Desk |

Admin command-centre tools are intentionally outside this ordinary-member inventory. They must be added only with verified admin permissions and reviewed guidance; absence here does not mean those routes do not exist.

## Intent behaviour

The resolver combines:

1. reviewed feature names and aliases;
2. outcome phrases such as `advertise my tomatoes`, `repair my generator`, and `keep GSN on my phone`;
3. controlled Nigerian-English/Pidgin normalisation such as `How I go take show people my market?`;
4. bounded spelling tolerance for longer known words;
5. the member's current authenticated page as a small relevance signal;
6. explicit clarification when more than one live feature could reasonably help.

The current page and role may improve relevance only. They never bypass destination permissions.

Broad capability questions receive five outcome families, not the complete internal register. Goal-first questions are resolved without requiring the member to know the GSN feature name.

## Ambiguity rule

Do not guess when two or more actions are reasonable.

Examples:

- `I want to post a short video` asks whether the member wants a Shop Reel, one promoted Spotlight item, or the full Shop.
- `Where can I find somebody selling shoes?` asks whether the member wants to browse Marketplace or post the exact need in Demand Box.
- Choosing an option explains the feature first, then offers the existing `Take me there` confirmation.

## Required language standard

- Explain the result in simple everyday English.
- Say what the feature does, why it helps, one ordinary example, and the first step.
- Do not assume the member knows business, finance or platform terminology.
- Do not use Pidgin as the default answer merely because Pidgin input was understood.
- Do not claim GSN verified a payment, sale, delivery, identity fact or future outcome when it did not.

## Maintenance rule

A member-facing feature is not complete until its Mentor knowledge is reviewed.

Every new or materially changed feature must update:

1. the feature definition and status;
2. ordinary-English aliases and realistic outcome phrases;
3. verified route or an explicit statement that no direct route exists;
4. permission and confirmation boundaries;
5. common first-timer difficulties;
6. at least one acceptance utterance in `smoke-gsn-mentor-intent-knowledge.mjs` when the intent is new or ambiguous;
7. this inventory when the feature name, route or status changes.

## Acceptance evidence

The permanent phone smoke covers:

- `How do I create a Reel?`
- `I want to post a short video.`
- `How can people see what I sell?`
- `I want to advertise my tomatoes.`
- `Where can I find somebody selling shoes?`
- `I need somebody to repair my generator.`
- `How do I keep GSN on my phone?`
- `How I go take show people my market?`
- `How do I creat a Reel?`
- `What can GSN do?` without exposing the complete register.
- `Can I chat inside GSN?` with the bounded-workflow boundary.
- `Can I send a voice note?` with device and workflow limits.
- `Can GSN organise a video meeting?` as a partial composed workflow.
- `Can I start a video call in GSN?` with no false live route.
- selecting a clarification choice and receiving the correct verified route confirmation.

Run:

```powershell
npm run audit:global-personal-assistant
npm run smoke:gsn-mentor-intent
npm run build
```
