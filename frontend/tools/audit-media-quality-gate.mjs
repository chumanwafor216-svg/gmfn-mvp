/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const toolDir = dirname(fileURLToPath(import.meta.url));
const frontendRoot = join(toolDir, "..");
const repoRoot = join(frontendRoot, "..");
const findings = [];

function readFrontend(path) {
  return readFileSync(join(frontendRoot, path), "utf8");
}

function readRepo(path) {
  return readFileSync(join(repoRoot, path), "utf8");
}

function requirePattern(source, pattern, message) {
  if (!pattern.test(source)) findings.push(message);
}

function forbidPattern(source, pattern, message) {
  if (pattern.test(source)) findings.push(message);
}

const service = readRepo(
  "gmfn_backend/app/services/marketplace_media_quality_service.py"
);
const serviceTests = readRepo(
  "gmfn_backend/tests/test_marketplace_media_quality.py"
);
const mediaRoute = readRepo("gmfn_backend/app/api/routes/marketplace_media.py");
const marketplaceRoute = readRepo("gmfn_backend/app/api/routes/marketplace.py");
const screenSpecs = readRepo("docs/SCREEN_SPECS.md");
const freezePolicy = readRepo("docs/FREEZE_POLICY.md");
const requirements = readRepo("gmfn_backend/requirements.txt");
const prep = readFrontend("src/lib/spotlightMediaPrep.ts");
const videoPreparationTest = readFrontend("tools/test-spotlight-video-preparation.mjs");
const threePlusSmoke = readFrontend("tools/smoke-three-plus-shortcuts.mjs");
const pilot = readFrontend("src/lib/spotlightPilot.ts");
const shopGalleryMediaProtocol = readFrontend("src/lib/shopGalleryMediaProtocol.ts");
const api = readFrontend("src/lib/api.ts");
const shopAssets = readFrontend("src/pages/ShopAssetsPage.tsx");
const vault = readFrontend("src/pages/VaultControlPage.tsx");
const shopControl = readFrontend("src/pages/ShopControlPage.tsx");
const shopControlSpotlightWorkflow = readFrontend(
  "src/pages/shopControl/ShopControlSpotlightWorkflow.tsx"
);
const subscription = readFrontend("src/pages/SubscriptionSpotlightPage.tsx");

requirePattern(requirements, /^imageio-ffmpeg==0\.6\.0$/m, "The bundled FFmpeg dependency must stay pinned.");
requirePattern(service, /MAX_IMAGE_LONG_EDGE = 1920[\s\S]*?MAX_NORMALIZED_IMAGE_BYTES = 4 \* 1024 \* 1024[\s\S]*?def normalize_marketplace_image/, "The server must retain the bounded conservative image finish.");
requirePattern(mediaRoute, /@router\.post\("\/image"\)[\s\S]*?normalize_marketplace_image[\s\S]*?quality_verified": True[\s\S]*?"finish": "gsn_clear"/, "The authenticated image endpoint must prepare and mark only verified output.");
requirePattern(service, /MIN_VIDEO_SHORT_EDGE = 360[\s\S]*?MIN_VIDEO_FPS = 15\.0[\s\S]*?MAX_VIDEO_ASPECT_RATIO = 2\.4[\s\S]*?MAX_VIDEO_DURATION_SECONDS = 10\.0/, "The server must keep a practical hard-rejection floor without restoring the rigid 720p gate.");
requirePattern(service, /visual_preparation: str = "gsn_clear"[\s\S]*?hqdn3d=1\.0:0\.8:1\.5:1\.0[\s\S]*?eq=brightness=0\.01:contrast=1\.02:saturation=1\.015[\s\S]*?unsharp=5:5:0\.20:3:3:0/, "Every verified video must retain the conservative non-generative Clear Finish.");
requirePattern(service, /MAX_SOURCE_VIDEO_BYTES = 100 \* 1024 \* 1024[\s\S]*?MAX_NORMALIZED_VIDEO_BYTES = 15 \* 1024 \* 1024/, "Large phone sources and bounded published outputs must retain separate ceilings.");
requirePattern(pilot, /SPOTLIGHT_MAX_SOURCE_VIDEO_BYTES = 300 \* 1024 \* 1024[\s\S]*?SPOTLIGHT_MAX_SERVER_PREPARATION_VIDEO_BYTES = 100 \* 1024 \* 1024/, "Phone-side Spotlight preparation may accept a 300 MB source while server fallback stays at the safe 100 MB ceiling.");
requirePattern(prep, /maxSourceBytes = Number\(options\?\.maxSourceBytes \|\| 100 \* 1024 \* 1024\)[\s\S]*?file\.size \|\| 0\) > maxSourceBytes/, "Failed phone-side preparation must never upload a raw source above the 100 MB server ceiling.");
requirePattern(service, /"-t", str\(finish_seconds\)[\s\S]*?"libx264"[\s\S]*?"yuv420p"[\s\S]*?"\+faststart"/, "The server must physically trim to the bounded target and produce web-safe H.264 MP4.");
requirePattern(service, /"aac"[\s\S]*?"loudnorm=I=-16:TP=-1\.5:LRA=11"/, "Existing audio must keep modest AAC loudness normalisation.");
requirePattern(service, /sound_mode[\s\S]*?\{"mix", "replace"\}[\s\S]*?amix=inputs=2[\s\S]*?output_has_audio/, "User sound must support bounded mix or replace and verify that the output contains audio.");
requirePattern(mediaRoute, /sound_rights_confirmed[\s\S]*?sound_rights_confirmation_required[\s\S]*?MAX_SOURCE_AUDIO_BYTES/, "The video endpoint must require sound-rights confirmation and bound audio uploads.");
requirePattern(mediaRoute, /@router\.post\("\/video"\)[\s\S]*?Depends\(get_current_user\)[\s\S]*?normalize_marketplace_video[\s\S]*?quality_verified": True/, "The authenticated video endpoint must inspect and mark only verified output.");
requirePattern(mediaRoute, /@router\.post\("\/image-reel"\)[\s\S]*?Depends\(get_current_user\)[\s\S]*?owner_user_id[\s\S]*?normalize_marketplace_image[\s\S]*?render_marketplace_image_reel[\s\S]*?source_kind": "image"[\s\S]*?quality_verified": True/, "The image Reel endpoint must authenticate the owner, prepare the still image, and return only a verified managed video.");
requirePattern(mediaRoute, /@router\.post\("\/image-reel"\)[\s\S]*?sound_rights_confirmed[\s\S]*?sound_rights_confirmation_required[\s\S]*?MAX_SOURCE_AUDIO_BYTES[\s\S]*?render_marketplace_image_reel/, "The image Reel endpoint must reuse bounded owner-sound and rights controls.");
requirePattern(service, /def render_marketplace_image_reel[\s\S]*?sound_path[\s\S]*?sound_unreadable[\s\S]*?loudnorm=I=-16:TP=-1\.5:LRA=11\[prepared_audio\][\s\S]*?sound_output_missing/, "Picture Reel sound must be decoded, bounded, normalised, and verified in the output.");
requirePattern(service, /SHOP_REEL_BRAND_SEGMENT_SECONDS = 2\.0[\s\S]*?APPROVED_SHOPFRONT_REEL_PATH[\s\S]*?assets[\s\S]*?gsn-shop-entrance-approved\.mp4/, "Reels must package the exact approved shopfront and keep its closing segment bounded to two seconds.");
requirePattern(service, /def normalize_marketplace_video[\s\S]*?_approved_shopfront_reel_path\(\)[\s\S]*?_approved_shopfront_filter[\s\S]*?\[owner_finished\]\[shop_brand_segment\]concat=n=2:v=1:a=0\[finished\]/, "Video Reels must retain owner video first and append the approved shopfront closing segment.");
requirePattern(service, /def render_marketplace_image_reel[\s\S]*?_approved_shopfront_reel_path\(\)[\s\S]*?\[shop_content\]\[shop_brand_segment\]concat=n=2:v=1:a=0\[finished\]/, "Picture Reels must retain owner media first and append the approved shopfront closing segment.");
requirePattern(mediaRoute, /"branding_segment": reel\.branding_segment[\s\S]*?owner's picture remains the primary content[\s\S]*?"branding_segment": normalized\.branding_segment[\s\S]*?owner's video remains the primary content/, "Reel API responses must expose the approved closing segment while stating that owner content remains primary.");
requirePattern(serviceTests, /test_approved_shopfront_reel_asset_is_packaged_exactly[\s\S]*?f7fef6f29627aec2a72687f14fa5e741f1951bc8e05f0508392b688a118f0284[\s\S]*?branding_segment == ['"]approved_shopfront_closing['"]/, "Backend regression coverage must pin the exact approved asset and branded Reel metadata.");
requirePattern(service, /def _build_finish_overlay[\s\S]*?outer_frame_width[\s\S]*?outline=\(6, 21, 42, 255\)[\s\S]*?outline=\(199, 158, 59, 255\)[\s\S]*?def render_marketplace_image_reel[\s\S]*?media_frame_box[\s\S]*?fill=\(6, 21, 42, 252\)/, "Picture and video Reels must retain the standard navy-and-gold GSN frame, with the still picture visibly housed inside it.");
requirePattern(mediaRoute, /_write_limited_upload\([\s\S]*?MAX_SOURCE_VIDEO_BYTES[\s\S]*?normalize_marketplace_video/, "The server must stream a bounded large source before normalising it.");
requirePattern(mediaRoute, /verified_video_upload_required/g, "Direct video upload bypasses must remain closed.");
requirePattern(marketplaceRoute, /def _require_verified_marketplace_video[\s\S]*?is_verified_marketplace_video_url/, "Marketplace writes must retain the verified managed-video guard.");
requirePattern(prep, /file\.size \|\| 0\) <= maxBytes[\s\S]*?durationSeconds <= maxDurationSeconds[\s\S]*?createSpotlightReadyClip/, "The browser may keep an original only when both size and duration pass; otherwise it must create a real clip.");
requirePattern(shopGalleryMediaProtocol, /SHOP_GALLERY_IMAGE_UPLOAD_TARGET_BYTES = 4 \* 1024 \* 1024/, "Shop Gallery phone pictures must target the server's four-megabyte published-image bound before upload.");
requirePattern(shopAssets, /prepareSpotlightImageFile\(file, \{[\s\S]*?maxBytes: SHOP_GALLERY_IMAGE_UPLOAD_TARGET_BYTES/, "Shop Gallery must prepare heavy phone pictures to its bounded upload target before posting.");
requirePattern(api, /MARKETPLACE_IMAGE_UPLOAD_TIMEOUT_MS = 180000[\s\S]*?uploadMarketplaceImageFile[\s\S]*?MARKETPLACE_IMAGE_UPLOAD_TIMEOUT_MS/, "Verified Marketplace image uploads must allow slow phone connections to finish without weakening validation.");
forbidPattern(shopAssets, /reopen GSN if needed/, "Shop Gallery must not tell a member to discard the still-open form after a recoverable upload failure.");
requirePattern(prep, /This is not a quality-gate bypass[\s\S]*?server inspects,[\s\S]*?trims and normalises/, "Unsupported phone-side preparation must fall back to the authoritative server gate.");
requirePattern(prep, /SpotlightVideoInspectionError[\s\S]*?allowServerPreparation[\s\S]*?browserInspectionNeedsServer[\s\S]*?requiresServerPreparation: true[\s\S]*?not a published or delivered advert yet/, "Unknown or delayed browser metadata must defer to bounded authenticated server preparation without claiming publication or exposure.");
requirePattern(shopControl, /prepared\.requiresServerPreparation[\s\S]*?uploadMarketplaceVideoFile[\s\S]*?securely verified and prepared this video[\s\S]*?no advert or exposure has been created yet[\s\S]*?Your video and Spotlight words are still here/, "Shop Control must prepare uncertain video before review, preserve the draft across interruption, and explain retry without false publication.");
requirePattern(shopControl, /spotlightVideoFile &&[\s\S]*?!manualVideoUrl \|\| Boolean\(spotlightVideoSound\)/, "Publishing must reuse the verified prepared preview unless a chosen sound requires a new verified output.");
requirePattern(videoPreparationTest, /known-good[\s\S]*?reported-portrait[\s\S]*?delayed-metadata[\s\S]*?metadata-error[\s\S]*?low-resolution[\s\S]*?requiresServerPreparation/, "Focused browser coverage must distinguish the reported 570x1280 portrait, known-good video, recoverable metadata uncertainty, and proven unusable video.");
requirePattern(threePlusSmoke, /videoUploadFailuresRemaining: 1[\s\S]*?videoUploadAttempts !== 2[\s\S]*?publicationCount !== 1[\s\S]*?GSN_SMOKE_SPOTLIGHT_VIDEO_RECOVERY_ONLY/, "Phone smoke must prove interrupted preparation preserves the draft and retry creates exactly one publication.");
requirePattern(pilot, /clean the lens[\s\S]*?good light[\s\S]*?quiet place[\s\S]*?opening 12 seconds[\s\S]*?540 pixels[\s\S]*?24 frames per second/, "Spotlight guidance must state the corrected practical premium source floor and 12-second preparation maximum.");
requirePattern(service, /SPOTLIGHT_MIN_VIDEO_SHORT_EDGE = 540[\s\S]*?SPOTLIGHT_MIN_VIDEO_FPS = 24\.0[\s\S]*?SPOTLIGHT_MAX_VIDEO_DURATION_SECONDS = 12\.0[\s\S]*?delivery_profile[\s\S]*?is_spotlight_delivery/, "Spotlight standards must remain separate from the practical shared marketplace floor without falsely rejecting the reported portrait.");
requirePattern(serviceTests, /accepts_reported_570x1280_spotlight_portrait[\s\S]*?size="570x1280"[\s\S]*?delivery_profile="spotlight"/, "Backend regression coverage must prove the reported 570x1280 Spotlight portrait video is accepted and prepared.");
requirePattern(serviceTests, /adds_sound_to_a_silent_video[\s\S]*?mixes_added_sound_with_original_audio[\s\S]*?rejects_sound_without_rights_confirmation/, "Backend regression coverage must prove sound insertion, mixing, and rights enforcement.");
requirePattern(serviceTests, /test_gsn_finish_overlay_has_standard_navy_and_gold_frame[\s\S]*?\(6, 21, 42\)[\s\S]*?\(199, 158, 59\)/, "Backend regression coverage must prove the standard Reel frame colours are encoded in the finish overlay.");
requirePattern(api, /sound_file[\s\S]*?sound_mode[\s\S]*?sound_rights_confirmed/, "The shared frontend upload helper must send all sound controls.");
requirePattern(shopControlSpotlightWorkflow, /shop-control\.reel\.picture-sound[\s\S]*?silentSource/, "The picture Reel must expose the shared owner-sound editor without video mix controls.");
requirePattern(shopControlSpotlightWorkflow, /shop-control\.reel\.choose-video[\s\S]*?shop-control\.reel\.video-sound[\s\S]*?shop-control\.reel\.create-from-video[\s\S]*?shop-control-reel-video-file[\s\S]*?handleSpotlightVideoPicked/, "The Reel card must reuse the existing video picker and sound controls, preserving original audio unless the owner chooses mix or replace.");
requirePattern(shopControlSpotlightWorkflow, /approved My GSN Shop entrance closes every Reel[\s\S]*?autoPlayVideo=\{false\}[\s\S]*?mutedVideo[\s\S]*?showAudioUnlock[\s\S]*?real shop content remains primary[\s\S]*?does not auto-post or autoplay sound/, "The Reel card must explain the approved closing segment and keep public-style preview sound muted until the owner unlocks it.");
requirePattern(shopControlSpotlightWorkflow, /debugId="shop-control\.reel\.edit-sound"[\s\S]*?Edit Reel or sound[\s\S]*?setSpotlightFinishedVideoUrl\(""\)[\s\S]*?clearPreparedShopReel/, "A prepared Reel must provide a direct route back to its source and sound controls instead of trapping a stale silent result.");
requirePattern(shopControl, /spotlightVideoSound[\s\S]*?uploadRes\?\.sound\?\.added !== true[\s\S]*?uploadRes\?\.sound\?\.output_has_audio !== true[\s\S]*?shopReelPictureSound[\s\S]*?uploadRes\?\.sound\?\.added !== true[\s\S]*?uploadRes\?\.sound\?\.output_has_audio !== true/, "Shop Control must refuse false Reel success when requested sound is not confirmed in the prepared output.");
for (const [source, name] of [
  [shopAssets, "Shop Assets"],
  [vault, "Vault Control"],
  [shopControlSpotlightWorkflow, "Shop Control"],
  [subscription, "Subscription Spotlight"],
]) {
  requirePattern(source, /VideoSoundEditor/, name + " must expose the shared Add sound editor.");
}
requirePattern(screenSpecs, /practical hard-rejection floor[\s\S]*?576x1296[\s\S]*?must not require 720p/, "Screen specs must record the owner-approved usable-social-video correction.");
requirePattern(screenSpecs, /GSN Clear Finish[\s\S]*?EXIF orientation correction[\s\S]*?under 4 MB[\s\S]*?must not generate or invent detail/, "Screen specs must record the owner-approved non-generative image finish.");
requirePattern(freezePolicy, /Media Quality Gate v1 usable-social-video correction[\s\S]*?576x1296[\s\S]*?must not require 720p/, "Freeze policy must record the owner-approved quality-gate correction.");
requirePattern(api, /j\.detail\.message \|\| j\.detail\.explanation \|\| j\.detail\.error/, "Structured server rejections must surface their plain corrective message.");
requirePattern(shopAssets, /shop-assets\.product\.remove-video[\s\S]*?New pasted video links are not accepted/, "Shop Assets must keep removal and reject pasted video links.");
requirePattern(vault, /vault-control\.editor\.remove-video[\s\S]*?New pasted video links are not accepted/, "Vault Control must keep removal and reject pasted video links.");
forbidPattern(shopAssets, /placeholder="Paste video link"/, "Shop Assets restored the pasted-video bypass.");
forbidPattern(vault, /placeholder="Paste video link"/, "Vault Control restored the pasted-video bypass.");
forbidPattern(shopControl, /canUseOriginalForPilot/, "Shop Control restored the untrimmed original-file fallback.");
forbidPattern(subscription, /canUseOriginalForPilot/, "Subscription Spotlight restored the untrimmed original-file fallback.");

if (findings.length) {
  console.error("Media quality gate audit failed:");
  findings.forEach((finding) => console.error("- " + finding));
  process.exit(1);
}

console.log("Media quality gate audit passed.");
