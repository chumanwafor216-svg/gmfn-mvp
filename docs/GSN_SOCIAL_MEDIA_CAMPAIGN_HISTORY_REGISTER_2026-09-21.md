# GSN Social Media Campaign History Register

Status: Active register template  
Started: 2026-09-21  
Companion protocol: `docs/GSN_SOCIAL_MEDIA_CAMPAIGN_AND_COMMUNITY_ACQUISITION_PROTOCOL_2026-09-21.md`

## Purpose

This register records GSN social-media and community-acquisition campaigns after Founder approval and publication.

It exists to connect:

```text
Campaign -> Platform -> Region -> Message -> Creative -> Pilot enquiry -> Qualified community -> Discovery -> Pilot outcome
```

Devil truth: this register is evidence discipline, not evidence by itself. A planned post is not traction. A published post is not acquisition. A serious pilot signal requires a named community, real decision path, dated next action, and eventually a qualified pilot or a clear lesson learned.

## URL Convention

Use the shortest public pilot route by default:

```text
https://globalsupportnetwork.org/pilot/
```

Where campaign attribution is practical, use:

```text
https://globalsupportnetwork.org/pilot/?campaign=GSN-SM-YYYYMMDD-XXX&platform=linkedin&region=uk&creative=poster-a
```

Supported public-site parameters:

- `campaign` or `campaign_id`
- `platform` or `source`
- `medium`
- `region`
- `creative` or `version`

Current implementation boundary: the public static pilot form can carry these values into the generated email body. This is not yet database-backed analytics, session tracking, CRM storage, or proof that the visitor came from that platform.


## Prepared Packages Awaiting Founder Decision

These packages are prepared for review only. They are not published campaigns and must not be counted as outreach, traction or acquisition evidence.

| Campaign ID | Date prepared | Status | Package file | Theme | Intended platforms | Target geography | CTA/source URL | Founder decision | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GSN-SM-20260921-001 | 2026-09-21 | Prepared, not published | `docs/GSN_DAILY_SOCIAL_MEDIA_CAMPAIGN_PACKAGE_2026-09-21_001.md` | Community value disappears when records are scattered. | LinkedIn, Facebook, WhatsApp, Instagram-ready | Wave B - Africa / United Kingdom / Europe | `https://globalsupportnetwork.org/pilot/?campaign=GSN-SM-20260921-001&platform=linkedin&region=wave-b&creative=community-value-record` | Pending | Poster SVG source: `docs/campaign_assets/GSN-SM-20260921-001-community-value-record-poster.svg`; PNG draft: `docs/campaign_assets/GSN-SM-20260921-001-community-value-record-poster.png`; QR draft: `docs/campaign_assets/GSN-SM-20260921-001-community-value-record-qr.png`. Phone visual review, QR test scan, and Founder decision still required before any send. |


## Renderer Drafts Awaiting Human Review

These are generated media assets only. They are not published campaigns and must not be counted as outreach, traction or acquisition evidence.

| Campaign ID | Renderer case | Date generated | Status | Theme | Output directory | Video | Static outputs | CTA/source URL | Review status | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GSN-SM-20260921-002 | campaign-001 | 2026-09-21 07:26:33 UTC | Rendered for human review, not published | Community trust evidence is already present but poorly preserved. | `campaign_renderer/renders/GSN-SM-20260921-002_v1-draft_20260921T072633Z` | `GSN-SM-20260921-002_vertical_1080x1920.mp4` | poster, square, thumbnail, end card, captions, manifest | `https://globalsupportnetwork.org/pilot/?campaign=GSN-SM-20260921-002&platform=video&region=global&creative=trust-renderer-v1` | Visual/human review pending | Silent MP4 with on-screen captions; no auto-publishing, no traction claim. |
| GSN-SM-20260921-002 | campaign-001 | 2026-09-21 07:45:37 UTC | V2 rendered for human review, not published | Community trust evidence is already present but poorly preserved. | `campaign_renderer/renders/GSN-SM-20260921-002_v2-audio-image-led_20260921T074537Z` | `GSN-SM-20260921-002_vertical_1080x1920_with_audio.mp4` | poster, square, thumbnail, end card, captions, manifest, narration WAV/text | `https://globalsupportnetwork.org/pilot/?campaign=GSN-SM-20260921-002&platform=video&region=global&creative=trust-renderer-v2` | Human visual/listening review pending | Image-led V2 with AAC audio stream, FFmpeg flite synthetic narration fallback, and generated low-volume music bed. This is more usable than V1 but still not final YouTube campaign standard without human voice/music review. |

## Campaign Register

| Campaign ID | Date | Status | Theme | Pillar | Platform | Target geography | Creative/version | CTA/source URL | Published URL | Reach | Engagement | Pilot visits/clicks | Pilot enquiries | Qualified communities | Discovery conversations | Pilot accepted | Lessons learned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| _No published campaign recorded yet._ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |

## Enquiry Qualification Notes

Record a pilot enquiry as qualified only when at least some of these are known:

- community or organisation name;
- approximate membership or branch structure;
- decision-maker or authorised representative;
- real workflow pain;
- preferred next step;
- privacy or governance constraints;
- date for follow-up or discovery conversation.

## Metrics Boundary

Use social metrics as supporting context only.

Primary acquisition sequence:

```text
Reach -> Engagement -> Pilot visit -> Pilot enquiry -> Qualified community -> Discovery -> Pilot
```

A low-reach campaign that produces one serious community pilot can be more valuable than a high-reaction campaign that produces no qualified community conversation.
