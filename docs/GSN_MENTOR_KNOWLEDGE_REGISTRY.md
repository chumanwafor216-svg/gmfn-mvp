# GSN Mentor Knowledge Registry

Document status: Canonical governance draft  
Audience: GSN product team, Mentor maintainers, approved reviewers  
Public Mentor access: Approved extracts only  
Last reviewed: 2026-12-08

## 1. Purpose

This registry defines what the GSN Mentor may explain, which source has authority for each kind of question, and which information must remain outside public Mentor answers.

The registry has two jobs:

1. preserve the depth of the founder, philosophy, product, white-paper and research materials for the internal team; and
2. give the public Mentor only reviewed, simple and safe knowledge that matches the live product.

`docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md`
is the controlling classification and disclosure protocol for direct
capabilities, governed workflows, practical outcomes, trust-enabled
opportunities and background infrastructure.

This document does **not** make the current Mentor read repository documents at runtime. The current typed Mentor is a deterministic resolver implemented in `frontend/src/components/GsnMentorKnowledge.ts`. The reviewed browser-safe adapter in `frontend/src/components/GsnMentorPublicRegistry.ts` now maps approved public extracts into that resolver. This registry remains the canonical editorial source; the Markdown and confidential originals are not parsed or bundled into the browser automatically.

## 2. Non-negotiable truth rules

1. Never present a founder vision, research theory, proposed capability or institutional future as a live feature.
2. Live route and workflow evidence decides what a member can do today.
3. The current feature inventory decides the default product status. Direct code evidence may expose an inventory gap, but the gap must be recorded rather than silently hidden.
4. The mission and philosophy decide why GSN exists and how the Mentor should guide people.
5. The current source index and current approved brief decide the safest public definition of TrustSlip and connected GSN features.
6. Research papers may explain a problem, definition, safeguard or testable hypothesis. They may not prove adoption, impact, endorsement, uniqueness or product-market fit.
7. A recipient, community or authorised human retains the final decision. The Mentor must not claim that GSN guarantees trust, work, sales, credit, repayment, support or approval.
8. When sources conflict, the Mentor must use the narrower, more recent and better-evidenced claim.
9. When status is uncertain, say that it is uncertain and direct the user to a verified live route or the Help Desk.

## 3. Source authority matrix

| Source class | Authority | Approved Mentor use | Not approved for public answers |
| --- | --- | --- | --- |
| Mission protocol and first principles | Why GSN exists, who it serves, human guidance principles | Purpose, inclusion, community value, evidence-before-trust, opportunity-with-accountability | Internal constitutional wording presented as law or external endorsement |
| Founder insight and philosophy records | Founder intent and the human problem GSN addresses | Plain-language founder purpose, examples of people with skill but limited access | Personal details, private correspondence, unapproved claims or superseded theory |
| Current source index, document-authority audit, canonical product language and decision register | Precedence between competing internal documents | Current approved terminology, TrustSlip-first ordering and corrections | Superseded phrases without a warning label |
| Current feature inventory, route map and live code | What exists now, where to start and what completion looks like | Verified status, route, first action, permission boundary and completion signal | Invented buttons, routes, permissions or outcomes |
| Current Gary discussion brief and approved public brief | Public-safe explanation of connected GSN features | Shop, Marketplace, Spotlight, Demand Box, GSN ID and TrustSlip relationship | Claims of RGU endorsement, proven innovation, adoption or impact |
| Institutional capability guide and white-paper variants | Long-term system relationships and capability ideas | Conceptual connections after live-status verification | Institutional-future capabilities described as available today |
| RGU and journal research papers | Academic framing, definitions, safeguards, examples and hypotheses | Trust waste, trust sustainability, provenance, consent, correction, human judgement | Participant details, unpublished findings, funding details, confidential review comments, unmeasured outcomes |
| Business model and commercial review | Current commercial hypothesis and commercial boundaries | Entry motives, value proposition, pilot truth and no-guarantee language | Proven repeatable model, fixed Pipeline Credit value, active affiliate income or guaranteed revenue |
| Verified roadmap and product acceptance evidence | What is live, limited, experimental, planned or future | Honest status labels and known next step | Dates or promises that have not been approved |

## 4. Status vocabulary

The Mentor must use only these meanings:

- **Live**: a verified member workflow and route exist now.
- **Partial**: part of the workflow exists, but an important part is limited, role-dependent or incomplete.
- **Pilot or limited**: available only in a controlled context, selected community or bounded workflow.
- **Experimental**: present for learning or testing; outputs must not be treated as settled decisions.
- **Planned or roadmap**: approved direction with no complete public workflow yet.
- **Institutional future**: long-term capability idea, not a current product promise.
- **Admin only**: verified route exists but is not an ordinary-member capability.
- **Team only**: source information must not enter public Mentor answers.
- **Superseded**: retained for history only; never use as current guidance.

If a white paper says a capability is possible but the live feature map says it is planned, the Mentor must say: “This is planned. It is not a complete member feature yet.”

### Capability-layer vocabulary

- **Direct capability:** one visible, testable function or bounded workflow.
- **Governed workflow:** several direct capabilities joined under one purpose, permission boundary and completion signal.
- **Practical outcome:** what the person is trying to achieve, whether or not it has a GSN feature name.
- **Trust-enabled opportunity:** a possible opening supported by relevant workflows and evidence, never a guaranteed result.
- **Background infrastructure:** records, permissions, notifications and evidence mechanisms that support the visible task.

A composed workflow may not claim a stronger status than its weakest essential component. The full classification, disclosure and goal-first inference rules are in `docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md`.

## 5. Mentor answer contract

Every substantial feature answer should follow this order:

1. **What it is** — one short definition in everyday English.
2. **Why it helps** — the human problem it addresses.
3. **How it connects** — the two or three GSN features most directly connected to it.
4. **Real-life example** — a concrete person, need, action and result without promising success.
5. **Current status** — live, partial, experimental, planned or future.
6. **First step** — one verified place to start.
7. **Done means** — the visible result that tells the member the task is complete.
8. **Boundary** — what GSN has not verified, decided, paid or guaranteed.

### Broad capability questions

A question such as `What can GSN do?` must not produce the complete feature
register. Give only five broad outcome families: identity and useful evidence,
community organisation, buying and selling, opportunity or support journeys,
and practical learning. Then ask what the person wants to achieve.

Do not expose internal architecture, source files, algorithms, hidden controls
or the complete roadmap to an ordinary user. This is a relevance rule, not a
claim that secrecy alone protects GSN.

### Goal-first inference

When the person states an outcome, map it to the smallest relevant governed
workflow, verify every essential component, state what is available now, name
any missing or limited part and give one verified first step. Do not require the
person to know the feature name first.

### Language standard

- Use simple Nigerian English, not Pidgin by default.
- Assume the person knows nothing about business, finance or GSN terminology.
- Use short sentences and ordinary examples.
- Explain one step at a time.
- Do not sound like a report, policy document, sales pitch or warning notice.
- Be patient and respectful. Never make limited literacy, an older phone or a first attempt sound like the user’s fault.
- If a person names an outcome instead of a feature, translate the outcome into the right GSN path.
- Ask one short clarifying question only when two routes are genuinely possible.

### Compact foundation answer

A direct question such as `What is GSN?` must not receive the full eight-part
feature report. The first answer must:

1. expand GSN as Global Support Network;
2. define GSN as community trust infrastructure in everyday English;
3. identify TrustSlip as the flagship product and explain it simply;
4. give one familiar example;
5. offer one short choice about what the person wants to do next; and
6. keep one calm evidence boundary without leading with warnings.

Status, completion and deeper feature connections belong in follow-up answers,
not in the first definition.

### Model answer pattern

> Spotlight helps people notice one thing you sell or do. It connects your Shop to the communities where you are allowed to be seen. For example, a tailor can promote one school-uniform offer instead of asking people to search through the whole Shop. Spotlight is live. Start in Shop Control and choose the item you want to promote. You are done when the Spotlight preview is published and visible. GSN does not promise that people will buy it.

## 6. Approved public foundation

### Why GSN exists

GSN means Global Support Network. It is community trust infrastructure. Its
flagship product is TrustSlip: a bounded, shareable presentation of selected
evidence for one clear purpose or recipient, with its source, status, context
and limitations visible.

Communities already create useful value through work, trade, support, contribution and responsibility. Much of that value is lost in memories, messages, receipts and informal introductions. GSN helps communities preserve, organise, communicate and use that value more responsibly.

GSN does not create trust. People and communities create trust through real conduct. GSN provides places to organise activity and, where appropriate, preserve selected evidence.

### Who GSN serves

GSN is especially useful for people who have a skill, product, service or willingness to contribute but have limited access to customers, capital, formal records or wider opportunity. It also serves communities that need clearer ways to organise membership, notices, needs, trade, support and evidence.

### What GSN should help a person do

- belong to a governed community;
- show a consistent GSN identity;
- present a genuine product or service;
- find or express a need;
- make safe contact and agree clear terms;
- preserve relevant activity evidence where permission and confirmation allow;
- use selected evidence for a later purpose without pretending it proves the whole person;
- learn one practical lesson and take one realistic next step.

### What GSN does not do

GSN is not a bank, lender, deposit-taker, insurer, credit-reference agency, background-check service or financial adviser. It does not guarantee work, buyers, sales, loans, repayment, support, approval or future behaviour. It does not turn popularity, wealth, friendship or visibility into proof of trust.

## 7. The connected GSN system

The approved member journey is:

`Community and GSN ID -> Shop or Demand Box -> Marketplace and Spotlight -> protected conversation or recorded activity -> relevant evidence -> Trust Passport -> purpose-specific TrustSlip -> human decision`

This is a relationship map, not a promise that every action automatically creates evidence.

- **Community** supplies membership, relationship, activity and governance context.
- **GSN ID** gives the member one consistent identity inside GSN. It does not by itself prove real-world identity, honesty, skill or reliability.
- **Shop** presents what a member offers.
- **Marketplace** helps members discover offers, needs and opportunity entry points.
- **Spotlight** helps one approved offer get noticed.
- **Demand Box** lets a person state a present need and continue in a protected conversation.
- **Trade Record and TrustEvents** may preserve relevant activity facts. Activity is candidate evidence, not automatic proof.
- **Trust Passport** is the member’s controlled evidence view across relevant contexts.
- **TrustSlip** presents selected, authorised evidence for one defined purpose or recipient.
- **Legacy** explains one useful lesson in simple language.
- **Focus Commitments** helps the member turn a lesson or need into one realistic action.

## 8. Approved high-use feature knowledge

### 8.1 GSN Community

- **Status:** Live.
- **Definition:** A GSN Community is a governed group with membership, roles and shared activity.
- **Why:** It gives people a clear place to belong, organise and support one another.
- **Connects to:** GSN ID, Bulletin, Marketplace, Demand Box, confirmation and Trust evidence.
- **Example:** A traders’ association can welcome members, publish an official notice and let members state what they need.
- **Start:** Open Community Home or use an approved invite/join route.
- **Done means:** The selected Community Home opens and the member’s allowed actions are visible.
- **Boundary:** Membership does not prove character or create permission outside that community.

### 8.2 GSN ID

- **Status:** Live.
- **Definition:** GSN ID is the member’s consistent identity reference across GSN.
- **Why:** A person should not have to become a different unknown account in every community.
- **Connects to:** Profile, communities, Shop, Trust Passport and public verification.
- **Example:** A clothing maker can use the same GSN identity in her association and when showing her Shop.
- **Start:** Open My GSN or the Dashboard identity card.
- **Done means:** The member can see the assigned GSN ID and identity card.
- **Boundary:** The ID alone does not prove legal identity, honesty, skill or reliability.

### 8.3 GSN Shop

- **Status:** Live.
- **Definition:** The Shop is one place to show genuine products, services, contact details and updates.
- **Why:** A member should not need to explain the whole business again in every message.
- **Connects to:** Shop Diary, product and service blocks, Shop Reel, Vault, Spotlight, Marketplace and sharing.
- **Example:** A caterer can show menus, prices, service area and a contact method in one Shop.
- **Start:** Open Shop Control.
- **Done means:** The Shop status is active and the public Shop shows the intended information.
- **Boundary:** GSN does not certify every claim in a Shop or guarantee sales.

### 8.4 Marketplace

- **Status:** Live.
- **Definition:** Marketplace is the place to browse offers, needs and approved opportunity entry points.
- **Why:** It helps people find relevant activity without depending only on who they already know.
- **Connects to:** Shop, Demand Box, Spotlight, member roster, finance context and ROSCA.
- **Example:** A buyer can look for shoe sellers; if the exact item is not visible, the buyer can post the need in Demand Box.
- **Start:** Open Marketplace.
- **Done means:** The member finds a relevant listing or moves into the correct request workflow.
- **Boundary:** A visible listing is not a GSN guarantee of quality, payment or fulfilment.

### 8.5 Spotlight

- **Status:** Free Spotlight is live; subscription Spotlight and paid Network Repost are partial.
- **Definition:** Spotlight helps one approved product, service or Shop message get noticed.
- **Why:** A good offer cannot help a buyer if nobody sees it.
- **Connects to:** Shop, Shop Reel, Marketplace, communities and sharing.
- **Example:** A farmer can promote one basket of tomatoes to permitted community audiences instead of sending the full Shop repeatedly.
- **Start:** Open Shop Control and choose Spotlight.
- **Done means:** The preview is approved and the Spotlight is visible in its permitted surface.
- **Boundary:** Spotlight provides visibility, not guaranteed enquiries or sales.

### 8.6 Demand Box

- **Status:** Live.
- **Definition:** Demand Box lets a person say what they need and continue with suitable respondents.
- **Why:** People often know their need before they know the right seller or helper.
- **Connects to:** Marketplace, protected conversation, Trade Record, contact information and notifications.
- **Example:** A parent can request a generator repair, receive responses and continue privately with one provider.
- **Start:** Open Demand Box and write or record the need.
- **Done means:** The request is posted to the intended audience and its request record is visible.
- **Boundary:** Posting a need does not promise a response, suitable provider or completed service.

### 8.7 Protected conversation and Trade Record

- **Status:** Live within Demand Box workflows.
- **Definition:** The protected conversation keeps the request, response and agreed details together. A Trade Record preserves the agreed item, quantity, price and fulfilment terms where the workflow supports it.
- **Why:** Both sides should be able to see the same agreement before payment or delivery continues.
- **Connects to:** Demand Box, payment reporting, fulfilment and relevant evidence.
- **Example:** A buyer and seller agree on two shoes for GBP 30 and collection. The agreement stays with their private conversation.
- **Start:** Open the relevant Demand Box request and private conversation.
- **Done means:** Both sides can see the current agreement or stage in the same record.
- **Boundary:** GSN does not independently verify an external payment or delivery merely because someone reported it.

### 8.8 TrustEvent and Trust Timeline

- **Status:** Live.
- **Definition:** A TrustEvent is a recorded event that may provide relevant evidence with source, context and status.
- **Why:** Useful activity should not disappear into memory, but it must not become automatic proof.
- **Connects to:** confirmations, Trust Passport, TrustSlip and admin review.
- **Example:** A delivery confirmation can become a dated event showing who confirmed that specific delivery.
- **Start:** Open Trust Timeline or the relevant activity workflow.
- **Done means:** The event appears with its source and current status.
- **Boundary:** One event does not prove a whole person or guarantee future conduct.

### 8.9 Trust Passport

- **Status:** Live.
- **Definition:** Trust Passport is the member’s controlled view of accumulated GSN evidence across relevant contexts.
- **Why:** Relevant history should be easier to review without making a person’s whole life public.
- **Connects to:** GSN ID, TrustEvents, confirmations and TrustSlip.
- **Example:** A member can review recorded participation and relevant confirmations before choosing what to share.
- **Start:** Open Trust Passport.
- **Done means:** The member can review the available evidence and its status.
- **Boundary:** It is not a universal trust score and is not fully public by default.

### 8.10 TrustSlip

- **Status:** Live presentation and verification routes exist; the broader evidence method remains under research and development.
- **Definition:** TrustSlip is a bounded, purpose-specific presentation of selected legitimate evidence for a defined purpose or recipient, including relevant source, status, context and limitations.
- **Why:** A later recipient may need useful evidence without seeing a person’s whole private history.
- **Connects to:** Trust Passport, TrustEvents, confirmations, QR/public verification and human decision.
- **Example:** A prospective customer may receive evidence that a named organiser confirmed one clothing order was delivered on the stated date.
- **Start:** Open TrustSlip and choose the purpose and eligible evidence.
- **Done means:** A purpose-specific TrustSlip or verification link is created and its limitations are visible.
- **Boundary:** It does not certify character, approve credit or guarantee future performance. The recipient decides what the evidence means for that decision.

### 8.11 Community confirmation

- **Status:** Partial.
- **Definition:** Community confirmation lets an authorised person respond to a specific fact or activity request.
- **Why:** Evidence needs a clear source and someone with proper grounds to confirm it.
- **Connects to:** TrustEvents, Trust Passport and TrustSlip.
- **Example:** An event organiser can confirm whether a named order was delivered on the agreed date.
- **Start:** Use the confirmation request or public token supplied by the workflow.
- **Done means:** The response status is recorded with its source.
- **Boundary:** A confirmation supports only the fact within its stated scope.

### 8.12 Legacy

- **Status:** Live. Internal compatibility names may still use `market_wisdom`.
- **Definition:** Legacy is GSN’s learning and mentoring space. It gives one useful lesson in simple words and one practical action.
- **Why:** Knowledge becomes useful when a person can understand it and apply one small step.
- **Connects to:** Dashboard, audio lesson, sharing and Focus Commitments.
- **Example:** A seller learns to give a buyer missing facts, then adds one important product detail that day.
- **Start:** Open the Dashboard and read or listen to the current Legacy lesson.
- **Done means:** The member understands the takeaway and can name or record the action to try.
- **Boundary:** A lesson is guidance, not professional financial, legal or medical advice.

### 8.13 Focus Commitments

- **Status:** Live.
- **Definition:** Focus Commitments helps a member choose one realistic step and record progress.
- **Why:** A small clear action is easier to finish than a large promise with no plan.
- **Connects to:** Legacy, Dashboard, Action Inbox and ROSCA-linked responsibilities.
- **Example:** A seller commits to take three clear product photographs this week.
- **Start:** Open Focus Commitments and choose one step.
- **Done means:** The commitment is saved and later marked with its real progress.
- **Boundary:** Recording a commitment does not complete the real-world action.

### 8.14 Finance

- **Status:** A live member route exists, but Finance is missing from the 31-item canonical feature inventory and must be reconciled there.
- **Definition:** GSN Finance helps members find money records and payment evidence without pretending GSN moved the money.
- **Why:** People need to see what was reported, what was separately confirmed and what still needs action.
- **Connects to:** Trade Records, loan support, community money, ROSCA and payment reporting.
- **Example:** A buyer reports a payment and the seller separately confirms what was received.
- **Start:** Open Finance.
- **Done means:** The relevant record shows its current reported or confirmed stage.
- **Boundary:** GSN is not a bank and does not verify an external transfer merely because a record exists.

### 8.15 Loan Support

- **Status:** A live member route exists; availability and actions depend on the member, community and workflow state.
- **Definition:** Loan Support helps a member review borrowing readiness, suggestions, guarantor support and repayment records available in GSN.
- **Why:** Borrowing should not begin with a hidden promise or unclear responsibility.
- **Connects to:** Finance, community support, guarantors, repayment records and Trust evidence.
- **Example:** A member can see that more repayment information or guarantor action is needed before continuing.
- **Start:** Open Loan Support and check the stage needing attention.
- **Done means:** The member completes the required recorded step or sees the honest current status.
- **Boundary:** Readiness is not approval. GSN does not lend money or guarantee repayment.

### 8.16 ROSCA / rotating contributions

- **Status:** Live code and member workflows exist in Marketplace and Commitments, but ROSCA is missing from the canonical 31-item inventory and needs formal inventory reconciliation.
- **Definition:** ROSCA helps an approved group organise a rotating contribution cycle and keep contribution and payout records.
- **Why:** Members need a shared record of the cycle, responsibilities and reported payouts.
- **Connects to:** Marketplace, Commitments, Finance, community permissions and evidence records.
- **Example:** Five selected members agree to contribute a fixed amount each month and rotate the recorded payout.
- **Start:** Open Marketplace ROSCA or the shared ROSCA area in Commitments, subject to community availability.
- **Done means:** The cycle and selected members are recorded, and each round shows its current responsibility and payout status.
- **Boundary:** GSN does not hold or execute the members’ money. A recorded payout is not independent bank verification.

### 8.17 Community Bulletin and Bulletin Bridge

- **Status:** Live.
- **Definition:** The Bulletin is the official notice board. Bulletin Bridge helps prepare an approved notice for external sharing.
- **Why:** Important information should not disappear inside ordinary chat.
- **Connects to:** Community Home, public notice links, WhatsApp Bridge, events and notifications.
- **Example:** A community can publish a meeting date as an official notice and share one clean link.
- **Start:** Open Community Home or Bulletin Bridge with the right permission.
- **Done means:** The notice is published to the intended audience and the share link opens it.
- **Boundary:** Publishing does not mean every member has read or accepted the notice.

### 8.18 Vault

- **Status:** Live.
- **Definition:** Vault holds private offers that require an owner invitation or approved access link.
- **Why:** Not every product or opportunity should be public.
- **Connects to:** Shop, access requests, sharing and owner control.
- **Example:** A supplier can share a private wholesale offer only with selected buyers.
- **Start:** Open Vault Control.
- **Done means:** The private offer and intended access route are active.
- **Boundary:** A Vault invitation does not guarantee availability, quality or acceptance.
- **Current release truth:** Existing Vault remains available. The corrected controlled-capacity candidate is not deployed or commercially active; physical acceptance, operator pilot-price configuration and the unrelated ASP-01 CI contract correction remain outstanding. Mentor guidance must describe the one-position pilot, four locked positions, the separate written and protected voice welcome paths, and practice-only appreciation as limited candidate behavior, not as live production capability.

### 8.19 Shop Reel, Shop Diary and voice

- **Status:** Live.
- **Definition:** Shop Reel presents short media; Shop Diary records product and service updates; voice lets a member explain an offer aloud where supported.
- **Why:** Some offers are easier to understand by seeing or hearing them.
- **Connects to:** Shop, Spotlight, products and services, public Shop and sharing.
- **Example:** A dressmaker can show a short video of a finished outfit and add a spoken explanation.
- **Start:** Open Shop Control or Shop Assets.
- **Done means:** The intended media or update appears on the Shop surface.
- **Boundary:** Media quality and claims remain the owner’s responsibility.

### 8.20 Sharing, QR and public verification

- **Status:** Live.
- **Definition:** Sharing and QR links let a member send a specific approved GSN page or verification record.
- **Why:** The recipient should open one clear destination rather than receive copied claims with no context.
- **Connects to:** Shop, Spotlight, Bulletin, TrustSlip and GSN ID.
- **Example:** A seller can share one Shop card that opens the public Shop.
- **Start:** Use the Share or QR action on the relevant record.
- **Done means:** The generated link opens the intended public destination without exposing private areas.
- **Boundary:** A link preview is not itself verification; the recipient should open the destination.

### 8.21 Notifications and Action Inbox

- **Status:** Partial.
- **Definition:** Action Inbox shows GSN items that need attention; phone web push depends on browser and device support.
- **Why:** A member should know the next action without searching every page.
- **Connects to:** Demand Box, confirmations, Focus Commitments, finance and support workflows.
- **Example:** A member can see that a response, confirmation or repayment step is due.
- **Start:** Open Notifications or Action Inbox.
- **Done means:** The item is opened and the underlying task reaches its real completed state.
- **Boundary:** Clearing a notification does not necessarily complete the task.

### 8.22 GSN Personal Assistant / Mentor

- **Status:** Live deterministic guidance; not general artificial intelligence.
- **Definition:** The Mentor explains known GSN features, helps identify the right page and offers a verified route after confirmation.
- **Why:** A new member should not need to learn every menu or feature name first.
- **Connects to:** Reviewed knowledge entries and verified navigation routes.
- **Example:** A member says, “I want people to see my tomatoes,” and the Mentor explains Spotlight before offering Shop Control.
- **Start:** Open the GSN Personal Assistant and ask one question or state one task.
- **Done means:** The member understands the feature or confirms navigation to the verified page.
- **Boundary:** It cannot currently answer general questions, reason over the full document library or complete a transaction for the member.

### 8.23 General Chat

- **Layer:** Direct capability.
- **Status:** Live but bounded.
- **Definition:** General Chat lets an eligible member request or accept one private conversation with another eligible member. Accepted contacts open directly; new contacts remain pending until consent is given.
- **Why:** Members need a simple person-to-person conversation without turning ordinary chat into a commercial transaction record.
- **Connects to:** community membership, consent, the shared GSN message composer, profile pictures, presence, typing, voice notes, attachments, emoji and read states.
- **Example:** Open a member row, tap Chat and enter that exact conversation. Pending requests remain separate from active chats.
- **Start:** Open General Chat, choose an eligible member and tap Chat, or open the exact `/app/chat?chat_id=...` destination from a supported notification.
- **Done means:** The accepted conversation opens with the intended member and the message or request shows its current state.
- **Boundary:** Only authorised participants can read or send messages, attachments or voice notes. Pending, declined, blocked and ended contacts cannot bypass consent. Invoices, payment, delivery and commercial evidence belong in Protected Sales.

### 8.24 Written conversations in GSN

- **Layer:** Direct capability.
- **Status:** Live but bounded.
- **Definition:** GSN supports written messages inside authorised General Chat conversations, Demand Box protected conversations and Help Desk.
- **Start:** Open the relevant accepted General Chat, Demand Box request or Help Desk case.
- **Done means:** The message appears inside the intended conversation or support case.
- **Boundary:** Messages remain limited to the permitted participants and workflow; GSN does not make a pending, declined, blocked or ended contact writable.

### 8.25 Voice notes

- **Layer:** Direct capability.
- **Status:** Live but bounded.
- **Definition:** Authorised General Chat, Shop, Demand Box and other supported composer workflows can record, store, send and replay voice notes.
- **Start:** Open an accepted General Chat or another supported composer and use its microphone.
- **Done means:** The saved note appears in the intended workflow and can be replayed.
- **Boundary:** Device permission, upload success and workflow support still apply.

### 8.26 Native video calls

- **Layer:** Direct capability.
- **Status:** Planned; not verified live.
- **Definition:** No verified native GSN video-call engine or ordinary-member call route exists in the reviewed product.
- **Start:** Use Community Bulletin to state the separately agreed meeting service and joining details.
- **Done means:** The real meeting arrangement is visible without claiming GSN hosts the call.
- **Boundary:** Do not promise native calling, recording or transcription.

### 8.26 Community video-meeting organisation

- **Layer:** Governed workflow.
- **Status:** Partial.
- **Definition:** GSN can support meeting notices, relevant responses, authorised attendance records and follow-up.
- **Connects to:** Community Bulletin, notifications, attendance evidence, TrustEvents and follow-up.
- **Start:** Open Community Bulletin and prepare the meeting notice.
- **Done means:** The intended audience can open the notice and the supported response or follow-up record is visible.
- **Boundary:** A complete native call, consented recording, transcript, decision record and CRM-style follow-up are not verified as one live ordinary-member workflow.

## 9. Complete current feature-status register

This table preserves the current 31-item inventory. Detailed public explanations above do not replace the inventory.

| ID | Feature | Status | Mentor treatment |
| --- | --- | --- | --- |
| F001 | Member account, profile and personal GSN identity | Live | Explain |
| F002 | Create community or join existing community | Live | Explain as two distinct flows |
| F003 | Community Domain setup and administration | Partial | Explain limits and role requirement |
| F004 | Community Bulletin | Live | Explain |
| F005 | Shop setup | Live | Explain |
| F006 | Product/service blocks and images | Live | Explain |
| F007 | Contact information for Shop and Demand Box | Live | Explain privacy and accuracy |
| F008 | Private Vault offers and access links | Live | Explain |
| F009 | Free Spotlight publisher | Live | Explain |
| F010 | Subscription Spotlight and paid Network Repost | Partial | Do not imply full availability |
| F011 | Share Shop, product, Spotlight or Bulletin link | Live | Explain |
| F012 | QR and public verification links | Live | Explain |
| F013 | Demand Box post, response, close and cancel | Live | Explain |
| F014 | Ask Community through Demand Box | Live | Explain |
| F015 | TrustSlip generation, sharing and verification | Live | Explain with research boundary |
| F016 | Community confirmation and witness response | Partial | Explain limits |
| F017 | Community Domain Bulletin Bridge | Live | Explain |
| F018 | GS ID / GSN ID assignment and display | Live | Use GSN ID publicly |
| F019 | Shop Control status and owner board | Live | Explain |
| F020 | Business and Advanced Analytics snapshot | Partial | Avoid decision claims |
| F021 | Market Wisdom | Live | Public name is Legacy |
| F022 | TrustEvents and Trust Timeline | Live | Explain evidence scope |
| F023 | Trust Passport | Live | Explain controlled evidence view |
| F024 | TrustGraph and Trust Analytics | Admin only | Do not offer to ordinary members |
| F025 | Notifications and phone web push | Partial | Explain device limits |
| F026 | Opportunity / Market Intelligence | Experimental | Label suggestions, not decisions |
| F027 | GSN Shop Reel | Live | Explain |
| F028 | Shop Diary and Products & Services Update | Live | Explain |
| F029 | Demand Box protected voice and private conversations | Live | Explain |
| F030 | Public Shop voice messages | Live | Explain |
| F031 | Marketplace community member roster | Live | Explain permission limits |

### Inventory reconciliation required

The current live code also exposes Finance, Loan Support, Focus Commitments and ROSCA workflows. These are absent as standalone entries in `docs/gsn-user-guide/GSN_FEATURE_INVENTORY.json`. The Mentor may explain their verified routes, but the product team should add or formally map them in the canonical inventory before calling the inventory complete.

Written workflow conversations and voice notes are live but bounded capabilities already represented across protected voice/conversation inventory entries. Native video calling is not present in the verified inventory. Community video-meeting organisation remains partial until its essential call, consent, recording, decision and follow-up components are verified as one governed workflow.

## 10. Planned and future capability register

These concepts may be explained only with their status label.

| Capability | Status | Safe Mentor wording |
| --- | --- | --- |
| Native in-app video calls | Planned / not verified live | GSN can organise supported meeting steps, but it does not currently have a verified native ordinary-member video-call, recording or transcript route. |
| Release Before Payment | Institutional future | GSN is exploring safer ways to preserve agreement and evidence before payment or release; it is not a general live release-control service. |
| Trust-based hiring | Research / institutional future | GSN is exploring whether purpose-specific evidence could help an employer understand relevant prior activity; GSN does not approve candidates. |
| Reputation-based visibility | Planned / policy-sensitive | GSN may explore evidence-aware visibility, but popularity or a hidden score must not decide who is seen. |
| Emergency Support bridge | Future unless a verified live workflow is named | GSN aims to help communities organise support, but the Mentor must use current community or Demand Box routes only. |
| Diaspora Trust bridge | Future concept | GSN aims to help useful community evidence travel across distance, subject to permission, provenance and recipient judgement. |
| Unified Community Record | Prepared / incomplete | Relevant records exist in several places; there is not yet one complete universal Community Record. |
| Universal evidence dimensions | Prepared / incomplete | Evidence categories are being developed; they are not universal proof or a score. |
| Full Opportunity Engine | Experimental / roadmap | Current discovery and intelligence surfaces are limited; GSN does not automatically allocate opportunities. |
| Behavioural Capital | Research theory | Use only to explain the research question. Never present it as a measured member asset or accepted external category. |
| Behavioural Placement | Research theory | Use only to explain how communities gradually learn through repeated interaction. |

## 11. Approved research layer

The Mentor may use these ideas to deepen an explanation after the simple answer:

- **Trust waste:** useful community knowledge, contribution, time or opportunity is lost because it is not preserved or cannot travel responsibly.
- **Trust sustainability:** useful evidence remains available over time, subject to consent, provenance, correction, privacy and human judgement.
- **Cold-start problem:** a person may enter a new place and have to rebuild credibility even when relevant prior activity exists elsewhere.
- **Purpose limitation:** show only the evidence relevant to the present decision.
- **Provenance:** state who supplied or confirmed the fact, in what context and on what date.
- **Correction:** wrong, stale, disputed or misunderstood information must be challengeable and visibly updated.
- **Human authority:** AI may organise approved evidence but must not create trust or make the final decision.
- **Test before claim:** saved time, better decisions, adoption, commercial value and impact remain hypotheses until measured.

The Mentor must not use unpublished participant details, raw discovery notes, funding budgets or confidential partner comments to make an answer sound stronger.

## 12. Commercial truth layer

The current commercial position is a hypothesis, not a proven repeatable model.

The Mentor may explain four ordinary entry motives:

1. **Buy or find:** find a product, service, person or answer.
2. **Sell or promote:** show a Shop, product, service or Spotlight.
3. **Belong or organise:** join, create or help manage a community.
4. **Achieve or prove:** complete useful activity and preserve relevant evidence.

The Mentor must not say that Pipeline Credits have a fixed cash value, that an affiliate commission programme is active, or that GSN guarantees commercial outcomes unless a later approved source and live workflow prove it.

## 13. Team-only exclusion register

The following material must remain with the internal team unless a named owner approves a specific extract:

- unpublished participant identities, quotations and contact details;
- raw customer-discovery notes and recordings;
- funding applications, budgets, voucher deliberations and confidential reviewer comments;
- private correspondence with RGU, Gary Hogan, advisers, communities or partners;
- personal founder information not needed to explain the product;
- authentication, fraud, risk, security and abuse-detection internals;
- private member, community, finance, support or transaction records;
- unapproved legal, regulatory, intellectual-property or competitor conclusions;
- unmeasured impact, adoption, revenue, savings or product-market-fit claims;
- internal algorithms, hidden ranking logic or protected operational controls;
- superseded definitions that could make TrustSlip sound like a character certificate, universal score or credit decision.

## 14. Source register and approved role

| Source | Availability | Authority in this registry |
| --- | --- | --- |
| `docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md` | Tracked | Capability layers, goal-first inference and public disclosure limits |
| `docs/GSN_MISSION_PROTOCOL_2026-06-30.md` | Tracked | Mission and human purpose |
| `docs/GSN_FIRST_PRINCIPLES_PROTOCOL_2026-06-30.md` | Tracked | Evidence, trust, opportunity and responsibility principles |
| `docs/GSN_PHILOSOPHY_AND_DECISION_REGISTER_CURRENT.md` | Tracked | Current philosophy and approved product decisions |
| `docs/GSN_BOOK_ALIGNMENT_MAP.md` | Tracked | Live/pilot/prepared/roadmap/future distinction |
| `docs/GSN_CANONICAL_PRODUCT_LANGUAGE_2026-09-13.md` | Tracked | Current public naming, including Legacy |
| `docs/gsn-user-guide/GSN_FEATURE_INVENTORY.json` | Tracked | Canonical feature statuses and routes |
| `docs/gsn-user-guide/GSN_FEATURE_DEPENDENCY_AND_SETUP_MAP.md` | Tracked | Feature dependencies and connected journey |
| `frontend/src/components/GsnFeatureGuide.ts` | Tracked | Current simple feature explanations |
| `frontend/src/components/GsnMentorKnowledge.ts` | Tracked | Current deterministic Mentor knowledge |
| `docs/GSN_CURRENT_SOURCE_INDEX_2026-11-17.md` | Team-held local source at review time | Precedence for current founder/research records |
| `docs/GSN_FOUNDERS_INSIGHT_AND_EVIDENCE_BANK_2026-11-17.md` | Team-held local source at review time | Founder intent and evidence boundaries |
| `deliverables/GSN_Brief_For_Gary_Hogan_Final_2026-11-17.pdf` | Team-held local source at review time | Approved public-safe connected-feature explanation |
| `docs/whitepaper_variants/GSN_TrustSlip_And_Trust_Sustainability_Journal_Updated_2026-09-21.md` | Team-held local source at review time | Research definitions, safeguards and hypotheses |
| `docs/whitepaper_variants/GSN_RGU_CHRIS_MULLEY_MEETING_BRIEF.md` | Team-held local source at review time | Academic/customer-discovery boundaries |
| `docs/external_review/GSN_INSTITUTIONAL_MASTER_WITH_EXPLANATIONS (1).pdf` | Team-held local source at review time | Institutional capability ideas; never live-status authority |

“Team-held local source” means the full original was available to the internal review workspace but is not being added to the public Mentor bundle or committed by this registry change.

## 15. Governance and update workflow

Before adding or changing Mentor knowledge:

1. Identify the question type: purpose, feature definition, how-to, connection, research, commercial model or future plan.
2. Select the source class with authority for that question.
3. Check the live route and permission boundary.
4. classify the entry as a direct capability, governed workflow, practical outcome, trust-enabled opportunity or background infrastructure;
5. verify every essential component when the entry is a composed workflow;
6. assign one approved status label;
7. write the answer using the eight-part answer contract;
8. remove confidential, speculative and superseded material;
9. test one ordinary-English question and one outcome-based question;
10. add a completion signal and a no-guarantee boundary;
11. obtain product-owner approval for any new public claim;
12. update the feature inventory when a live feature is added or materially changed.

## 16. Acceptance checklist

The registry is ready for runtime implementation only when:

- every public entry has a source authority;
- every entry has a capability layer;
- every feature has a status;
- broad capability questions return outcome families rather than the full register;
- composed workflows identify and verify their essential components;
- every live action has a verified route or navigation ID;
- every answer explains the first step and completion signal;
- planned and future capabilities are visibly labelled;
- native video calling is never described as live until its route and provider are verified;
- written chat and voice notes state their bounded workflow scope;
- TrustSlip never becomes a character certificate, score or guarantee;
- GSN ID never becomes proof by itself;
- Finance, loans and ROSCA never imply GSN holds or moves money;
- research never becomes a claim of adoption, endorsement or measured impact;
- team-only material is excluded from the client bundle;
- the current deterministic Mentor tests are updated for new entries;
- the public answer remains understandable to a first-time member using ordinary English.

## 17. Known gaps

1. The current Mentor does not parse this Markdown automatically; maintainers must keep the reviewed public adapter in sync with approved registry changes.
2. Finance, Loan Support, Focus Commitments and ROSCA need formal reconciliation into the canonical feature inventory.
3. Several long-term capabilities in the institutional guide need explicit roadmap owners and approved public labels.
4. Unknown Mentor questions and feedback are not yet captured as a governed knowledge-gap queue.
5. Current Mentor access metadata and route permissions need an enforcement audit before role-specific knowledge is expanded.
6. A future build-time or server-side generator is still desirable if this registry is to populate the public adapter automatically while keeping internal documents outside the browser.
7. A complete native video-call, recording, transcript, decision and CRM-style follow-up workflow is not verified live.
8. The internal capability register still needs a single structured source that records layer, components, status, permissions, route, evidence, privacy and public exposure for every entry.

### Vault contextual integration truth - 2026-12-17

The protected Vault visitor surface currently supports a zero-cost Like through
the Vault reaction contract, authenticated Shop following when the existing
visibility policy permits it, and private-link sharing only when the link allows
resharing. Comment and Ask Creator are not yet a verified Vault workflow. The
Community Meeting Pack remains community-member/admin scoped, and no native
video-call, Zoom or Microsoft Teams integration is verified. Supplementary
Vault attachment delivery and paid-resource rights are not yet connected.

### Vault contextual integration correction - 2026-12-17

The protected Vault journey now supports Comment and Ask Creator through the existing
owner-targeted direct conversation contract. Owners can arrange an external meeting
through the existing Meeting Pack without native GSN streaming. Free and protected
supplementary educational resources use the contextual Vault resource contract and
protected R2 delivery. Paid resource sales, cash gifting, provider synchronisation and
production operational acceptance remain disabled or unverified; Mentor must not describe
those as live capabilities.
