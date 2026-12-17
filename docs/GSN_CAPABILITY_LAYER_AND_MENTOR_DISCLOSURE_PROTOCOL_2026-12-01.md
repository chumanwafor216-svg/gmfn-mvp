# GSN Capability Layer and Mentor Disclosure Protocol

Date: 1 December 2026
Status: Current capability-classification and public-Mentor protocol
Audience: Product owner, product team, Mentor maintainers and approved reviewers

## 1. Purpose

GSN must understand more than isolated buttons. A useful result may come from
several GSN capabilities working together. The GSN Mentor must therefore know
both the direct capabilities and the wider journeys they can support without
turning every possible result into a separate live feature.

This protocol prevents two opposite failures:

1. giving a shallow answer because the user did not name the exact GSN feature;
2. exposing a long internal product inventory or promising an end-to-end result
   that the live product cannot yet deliver.

## 2. The five capability layers

### 2.1 Direct capability

A visible, testable function with a verified route or bounded workflow.

Examples: Shop, Spotlight, Demand Box, TrustSlip, written conversation inside a
supported workflow, and a persistent voice note inside a supported workflow.

### 2.2 Governed workflow

Two or more direct capabilities joined under one purpose, permission boundary
and completion signal.

Examples: protected selling, responding to a Demand Box request, or organising
the supported parts of a community meeting.

### 2.3 Practical outcome

The ordinary result a person is trying to achieve. It is not necessarily a
button or product name.

Examples: find a customer, announce a meeting, show prior work, ask for a
service, or keep a decision and its follow-up together.

### 2.4 Trust-enabled opportunity

A possible opportunity that may become easier because relevant GSN workflows
and evidence work together. It is never a guaranteed result.

Examples: a referral, a safer introduction, purpose-specific evidence for an
employer's own decision, or evidence-aware visibility.

### 2.5 Background infrastructure

The supporting records, permissions, notifications, provenance and controlled
evidence mechanisms that make visible capabilities more reliable.

Examples: TrustEvents, TrustGraph, role permissions, Action Inbox and evidence
status. These should be explained only when they help the user understand the
present task.

## 3. Capability record requirements

Every internal capability record should state:

- capability layer;
- simple public name and approved public explanation;
- ordinary user intentions, questions and synonyms;
- component capabilities when it is a governed workflow;
- current status: live, partial, pilot or limited, experimental, planned,
  institutional future, admin only, team only or superseded;
- account, role, community and permission requirements;
- verified route or an explicit statement that no direct route exists;
- first safe step and visible completion signal;
- evidence or record created, if any;
- privacy, consent, correction and retention boundaries;
- what GSN does not verify, decide, pay or guarantee;
- related capabilities that may help next; and
- public exposure classification: public summary, contextual only or team only.

A composed workflow may not claim a stronger status than its weakest essential component. If meeting notices and attendance are live but native
video calling is not verified, the complete video-meeting journey is partial.

## 4. Public Mentor disclosure rule

The complete capability register is an internal governance source. It is not a
public catalogue to be recited in one answer.

When asked `What can GSN do?`, `List all GSN features`, or an equivalent broad
question, the Mentor should give only these broad outcome families:

1. identity and purpose-specific evidence;
2. community organisation and communication;
3. buying, selling and finding what people need;
4. practical opportunity and support journeys; and
5. guided learning and responsible follow-through.

It should then ask what the person wants to achieve. It must not reveal internal
architecture, source files, algorithms, hidden controls, future-product maps or
the complete capability inventory to an ordinary user.

This is not a secrecy claim. GSN's defensible value is the integration of
governed communities, permissions, legitimate evidence, TrustSlip,
TrustPassport, real workflows and accumulated records. Hiding a list alone is
not a product moat and must not be used to make the Mentor unhelpful.

## 5. Goal-first inference rule

When the user states a goal rather than a feature name, the Mentor should:

1. identify the practical outcome;
2. map it to the smallest relevant governed workflow;
3. verify the status of each essential component;
4. explain what is available now in simple English;
5. state any missing or limited part;
6. give one verified first step; and
7. ask one short clarifying question only when two genuinely different routes
   remain possible.

The Mentor should not force a user to know names such as Spotlight, Demand Box,
TrustSlip or Bulletin before receiving help.

## 6. Communication capability truth register

| Capability | Layer | Current status | Approved truth |
| --- | --- | --- | --- |
| General Chat and written in-app conversation | Direct capability | Live but bounded | Eligible members can request or accept one private General Chat conversation. Accepted chats reuse the shared messaging composer; Demand Box protected conversations and Help Desk remain separate workflows. Consent, participant and community boundaries still apply. |
| Voice notes | Direct capability | Live but bounded | Authorised General Chat, Shop and Demand Box composer workflows can record, store, send and replay voice notes. Availability depends on the workflow, consent, upload success and device permission. |
| Native in-app video calls | Direct capability | Planned / not verified live | No verified native video-call engine or ordinary-member route is present in the reviewed product. The Mentor must not say GSN currently hosts video calls. |
| Community video-meeting organisation | Governed workflow | Partial | GSN can support notice publication, responses, attendance records and follow-up in relevant community workflows. A complete native call, consented recording, transcript, decision record and CRM-style follow-up journey is not yet verified as one live ordinary-member workflow. |

If a call opens through a separately agreed external provider, public wording
must say `open or join the meeting through the connected service`, not `GSN
hosts the video call`.

Recording requires explicit consent, controlled access, retention rules and a
verified storage path. Attendance evidence shows only what the recorded event
supports; it does not prove attention, agreement or participation quality.

## 7. Approved response examples

### Broad capability question

> GSN helps with five broad things: identity and useful evidence, community
> organisation, buying and selling, finding opportunities or support, and
> practical learning. Tell me what you want to do, and I will show you the
> shortest available path.

### Video-meeting question

> GSN can help organise parts of a community video meeting. You can publish the
> meeting notice, collect responses, record attendance and keep follow-up. A
> complete native GSN video-call and recording service is not verified live yet.
> Start from Community Bulletin. Are you organising this for a community?

### General Chat question

> General Chat lets eligible members request or accept one private conversation.
> An accepted contact opens directly, while a new request waits for consent.
> Pending, declined, blocked and ended contacts cannot send messages,
> attachments or voice notes. Use Protected Sales for invoices, payment,
> delivery and transaction records.

## 8. Acceptance rules

The capability registry and Mentor are ready only when:

- direct functions and composed outcomes are not confused;
- broad questions produce outcome families rather than a catalogue dump;
- specific goals resolve to the smallest relevant current workflow;
- every essential component has a verified status;
- partial journeys identify the missing part;
- planned video calling is never described as live;
- voice-note and chat answers state their bounded workflow scope;
- Trust-enabled opportunities remain possibilities rather than guarantees;
- team-only architecture and confidential sources remain outside public answers;
- at least one deterministic acceptance question covers each new public intent;
  and
- the full product register remains available internally for maintenance and
  review.

### Vault contextual integration status - 2026-12-17

Reuse status: Vault free reactions, Shop following and protected-link sharing
are connected through existing contracts on the protected Vault visitor page.
Partial status: Vault comments, Ask Creator, individual-creator meeting
organisation and supplementary educational attachments remain unconnected
because their existing contracts are scoped to public Marketplace enquiries,
community admins or other attachment contexts. They must not be described as
live Vault capabilities until contextual permission and customer-rights tests
exist. No duplicate engine or charging path is authorised.

### Vault contextual correction status - 2026-12-17

For the current non-production candidate, Comment and Ask Creator are connected to the
existing protected direct-conversation infrastructure with owner-derived recipients.
Vault owners can schedule an external meeting through the existing Meeting Pack using a
validated provider link; this does not provide native or synchronized live video. Free and
protected supplementary resources use existing protected storage and signed delivery.
Paid resource sales, real-money gifting, provider-native integration and production
acceptance remain disabled or unverified and must be described accordingly.
