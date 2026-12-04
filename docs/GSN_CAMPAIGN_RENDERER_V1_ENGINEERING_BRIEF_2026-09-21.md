# GSN Campaign Renderer V1 Engineering Brief

Status: Prototype implementation brief  
Date recorded: 2026-09-21  
Purpose: Automate production of GSN campaign assets while keeping campaign strategy and final publishing approval outside coders.

## Objective

Build a reusable GSN Campaign Renderer capable of converting an approved structured campaign package into ready-to-review branded social-media assets.

Coders are not responsible for deciding campaign messaging, targeting or publication. Campaign strategy, copy, targeting and approval remain part of the GSN campaign workflow. The renderer is only the production engine.

## V1 Inputs

- Campaign ID
- Campaign title/theme
- Main headline
- Scene-by-scene script
- On-screen text
- Narration text
- Optional narration/audio file
- GSN logo/shield
- Campaign images/visual assets
- CTA text
- CTA URL
- Platform/output requirements

Default CTA:

```text
Join the GSN Community Pilot
https://globalsupportnetwork.org/pilot/
```

## V1 Outputs

Required video output:

- vertical 1080 x 1920;
- 9:16;
- MP4;
- approximately 30-45 seconds;
- suitable for YouTube Shorts, Instagram Reels, Facebook Reels and compatible vertical-video channels.

Where practical, also generate:

- 1080 x 1350 poster;
- 1080 x 1080 square image;
- video thumbnail;
- campaign end card;
- captions/subtitles;
- render manifest.

## Human Approval Boundary

Do not implement automatic publishing in V1.

Required workflow:

```text
Campaign prepared -> Renderer generates assets -> Human review -> Founder approval -> Publish
```

The Founder remains the final publishing authority.

## Campaign 001 Test Case

Title: Your Community Already Has Trust

Campaign scenes:

1. 0-4 seconds: `YOUR COMMUNITY ALREADY HAS TRUST.`
2. 4-10 seconds: community participation/contribution visuals.
3. 10-16 seconds: `BUT WHERE DOES THAT EVIDENCE GO?`
4. 16-22 seconds: reveal GSN identity/shield.
5. 22-28 seconds: `PEOPLE`, `OPPORTUNITIES`, `SUPPORT`, `TRUST`.
6. 28-35 seconds: final GSN shield and pilot CTA.

## Architecture Boundary

Keep the Campaign Renderer separate from GSN's core trust infrastructure. It may integrate with the campaign-record system where appropriate, but experimental rendering dependencies must not create risk for the production GSN application.

## V1 Success Condition

V1 succeeds when an approved structured campaign specification can produce a usable branded MP4 with minimal manual editing.

First milestone: successfully render Campaign 001.

Devil truth: a rendered asset is not a campaign, not outreach and not traction. It becomes operational only after human review, Founder approval, publication and recorded response evidence.