/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const pageFile = "src/pages/DemandBoxPage.tsx";
const apiFile = "src/lib/api.ts";
const protectedVoiceFile = "src/components/ProtectedVoiceNotePlayer.tsx";
const recorderFile = "src/components/VoiceNoteRecorder.tsx";
const unifiedComposerFile = "src/components/UnifiedVoiceTextComposer.tsx";
const responsePanelFile = "src/components/DemandResponsePanel.tsx";
const tradeDocumentFile = "src/components/GsnTradeRecordDocument.tsx";
const paymentMessageFile = "src/lib/protectedTradePaymentMessage.ts";
const paymentCardFile = "src/components/DemandPaymentDetailsCard.tsx";
const appLayoutFile = "src/layout/AppLayout.tsx";
const companionBridgeFile = "src/components/WorkspaceCompanionBridge.tsx";
const protectedTradeServiceFile = "../gmfn_backend/app/services/protected_trade_service.py";
const source = readFileSync(join(frontendRoot, pageFile), "utf8");
const apiSource = readFileSync(join(frontendRoot, apiFile), "utf8");
const protectedVoiceSource = readFileSync(
  join(frontendRoot, protectedVoiceFile),
  "utf8"
);
const recorderSource = readFileSync(join(frontendRoot, recorderFile), "utf8");
const unifiedComposerSource = readFileSync(join(frontendRoot, unifiedComposerFile), "utf8");
const responsePanelSource = readFileSync(join(frontendRoot, responsePanelFile), "utf8");
const tradeDocumentSource = readFileSync(join(frontendRoot, tradeDocumentFile), "utf8");
const paymentMessageSource = readFileSync(join(frontendRoot, paymentMessageFile), "utf8");
const paymentCardSource = readFileSync(join(frontendRoot, paymentCardFile), "utf8");
const appLayoutSource = readFileSync(join(frontendRoot, appLayoutFile), "utf8");
const companionBridgeSource = readFileSync(join(frontendRoot, companionBridgeFile), "utf8");
const protectedTradeServiceSource = readFileSync(join(frontendRoot, protectedTradeServiceFile), "utf8");
const failures = [];

function requirePattern(input, file, pattern, message) {
  if (!pattern.test(input)) failures.push(file + ": " + message);
}

function forbidPattern(input, file, pattern, message) {
  if (pattern.test(input)) failures.push(file + ": " + message);
}

[
  [/demand-box-opportunity-hero-v2\.webp/, "the first surface must use the approved opportunity-led human marketplace image"],
  [/data-gsn-demand-front-door="simple"[\s\S]*?Find what you need[\s\S]*?Ask, request or get help from people in/, "the first surface must explain DemandBox in plain human language"],
  [/debugId="demand-box\.create"[\s\S]*?Post a need/, "the first surface must keep one clear Post a need action"],
  [/data-gsn-demand-hero-actions="post-search"[\s\S]*?debugId="demand-box\.create"[\s\S]*?data-gsn-demand-request-search="compact"[\s\S]*?placeholder=\{isCompact \? "Search" : "Search requests"\}/, "phone request search must stay compact beside Post a need while desktop keeps the descriptive placeholder"],
  [/const routeAskCommunityMode = \["ask_community", "ask-community", "market_need_pulse"\][\s\S]*?const isCreateMode = demandMode === "create" \|\| routeAskCommunityMode/, "legacy Ask Community modes must continue to enter the existing DemandBox create flow"],
  [/askCommunity: appendRouteQueryParam\([\s\S]*?"mode"[\s\S]*?"ask_community"/, "legacy Ask Community deep links must continue to resolve through the existing DemandBox route"],
  [/data-gsn-demand-facts="compact"[\s\S]*?All \{allOpenRows\.length\}[\s\S]*?Mine \{myOpenRows\.length\}/, "the first surface must keep the useful All and Mine counts"],
  [/debugId="demand-box\.community-selector"[\s\S]*?\{currentMarketplaceName\}/, "the compact front door must keep the selected marketplace identity above the human market image"],
  [/data-gsn-demand-human-hero="market"[\s\S]*?demandBoxOpportunityHero[\s\S]*?People helping people/, "the compact front door must keep the approved human marketplace image and GSN promise"],
  [/!showCreateWorkSurface && selectedClanId && canManageRelayPolicy/, "community search policy controls must stay hidden from ordinary members"],
  [/<span>Community search settings<\/span>/, "admin relay controls need a plain collapsed label"],
  [/data-gsn-demand-create-form="simple"/, "the create form must expose the simple-form contract"],
  [/data-gsn-demand-create-hero="text-first"[\s\S]*?What do you need\?[\s\S]*?Write or record\./, "the create hero must keep the short written-or-voice posting path"],
  [/function demandCreateFieldLabel\(label: string\)[\s\S]*?data-gsn-demand-field-label="text-only"[\s\S]*?<span>\{label\}<\/span>/, "create-form field headings must use the shared text-only label"],
  [/demandCreateFieldLabel\("Say or type what you need"\)[\s\S]*?<UnifiedVoiceTextComposer/, "the main form must keep one labelled text-and-voice composer"],
  [/DEMAND_CATEGORY_CHOICES[\s\S]*?Transport[\s\S]*?Repairs[\s\S]*?Food[\s\S]*?Books[\s\S]*?Housing[\s\S]*?Other/, "all governed need types must remain available"],
  [/debugId="demand-box\.more-options"[\s\S]*?data-gsn-demand-category-selector="true"/, "governed need types must remain reachable behind Add details"],
  [/<UnifiedVoiceTextComposer[\s\S]*?debugPrefix="demand-box\.request"/, "the main form must use the shared text-and-voice composer"],
  [/data-gsn-demand-default-audience="true"[\s\S]*?>\s*Change\s*</, "the compact composer must show the default audience without exposing settings"],
  [/debugId="demand-box\.more-options"[\s\S]*?<label htmlFor="demand-box-area"[\s\S]*?>Area<\/label>[\s\S]*?id="demand-box-area"/, "area must remain reachable behind Add details"],
  [/data-gsn-demand-privacy-route="true"[\s\S]*?demand-box\.visibility\.community[\s\S]*?Community[\s\S]*?demand-box\.visibility\.protected-target[\s\S]*?One person/, "the main form must keep an explicit community or one-person choice"],
  [/visibilityScope === DEMAND_VISIBILITY_PROTECTED[\s\S]*?htmlFor="demand-box-person"[\s\S]*?Choose person[\s\S]*?demand-box-gsn-member-handles/, "the person chooser must appear only for the private route"],
  [/debugId="demand-box\.more-options"[\s\S]*?Urgency[\s\S]*?Payment[\s\S]*?Proof needed[\s\S]*?Hours open[\s\S]*?Trust credit may be discussed[\s\S]*?Search one more community if needed/, "secondary create controls must remain reachable behind one disclosure"],
  [/onVoiceRecordingChange=\{setVoiceRecording\}/, "the request form must receive the shared composer recording state"],
  [/if \(voiceRecording\)[\s\S]*?Tap Stop and wait for Voice note ready before posting/, "request submission must reject an unfinished recording"],
  [/disabled=\{creating \|\| voiceRecording\}[\s\S]*?debugId="demand-box\.post"[\s\S]*?Stop recording first[\s\S]*?Post need/, "the post action must stay locked until recorded audio is ready"],
  [/visibilityScope === DEMAND_VISIBILITY_PROTECTED && !selectedTagMember[\s\S]*?Choose a matched GSN handle/, "private posting must still require a matched community member"],
  [/visibility_scope: visibilityScope/, "the selected privacy scope must still reach the API payload"],
  [/buildDemandDescription\(needDetails, responseEvidence, targetHandle\)/, "optional explanation, proof, and member tag must still reach the request"],
  [/allow_one_hop_relay:[\s\S]*?visibilityScope === DEMAND_VISIBILITY_COMMUNITY && allowOneHopRelay/, "one-hop search consent must stay community-only"],
  [/data-gsn-demand-queue="simple"[\s\S]*?data-gsn-demand-queue-lanes="true"/, "the simple queue and its primary filters must render"],
  [/data-gsn-demand-queue="simple"[\s\S]*?data-gsn-demand-request-search="desktop"[\s\S]*?data-gsn-demand-queue-lanes="true"/, "desktop must retain its existing descriptive request search above the queue tabs"],
  [/filter\(\(lane\) => \["open", "mine"\]\.includes\(lane\.key\)\)/, "only All requests and My requests may remain exposed as primary tabs"],
  [/const active = activeQueueLane === lane\.key;[\s\S]*?aria-pressed=\{active\}/, "queue selectors must expose their selected state accessibly"],
  [/data-gsn-demand-more-filters="true"[\s\S]*?More filters[\s\S]*?\["for_me", "tagged", "ask_community", "urgent", "categories"\]/, "Relevant, Tagged, Questions, Urgent, and Need types must remain behind More filters"],
  [/type DemandQueueLane = "open" \| "tagged" \| "for_me" \| "mine" \| "ask_community" \| "urgent" \| "categories"/, "all seven queue contracts must remain supported"],
  [/return \["open", "queue", "all", "tagged", "for_me", "community", "mine", "ask_community", "ask-community", "urgent", "categories"\]\.includes\(explicitQueueMode\)/, "direct queue links must remain supported"],
  [/data-gsn-demand-record=\{recordOpen \? "open" : "closed"\}/, "request cards must expose their compact open state"],
  [/openDemandRecordKey === rowKey[\s\S]*?setOpenDemandRecordKey\(recordOpen \? "" : rowKey\)/, "phone cards must use a single shared open key"],
  [/data-gsn-demand-request-preview=\{!recordOpen && isCompact \? "message-first" : undefined\}[\s\S]*?data-gsn-demand-preview-style=\{!recordOpen && isCompact \? "neon-paper" : undefined\}[\s\S]*?WebkitLineClamp: isCompact \? 2[\s\S]*?>\s*Open request\s*</, "closed phone cards must lead with the request message and the compact Open request action"],
  [/debugId=\{debugBase \+ "\.request-details"\}[\s\S]*?Request details[\s\S]*?Privacy/, "technical request metadata must remain behind a plain disclosure"],
  [/data-gsn-demand-request-hero="request"[\s\S]*?data-gsn-demand-request-icon="compact"[\s\S]*?demandCategoryChoice\(row\?\.category\)\.icon/, "opened phone requests must keep the bounded subject pictogram compact so the request remains dominant"],
  [/const compactProductEnquiry = Boolean\([\s\S]*?protectedTarget[\s\S]*?row\?\.product_context[\s\S]*?!row\?\.commercial_intent[\s\S]*?data-gsn-demand-product-enquiry-summary="merged"[\s\S]*?shop_name[\s\S]*?Listed price \{compactProductPrice\}[\s\S]*?data-gsn-demand-product-actions="complete-journey"[\s\S]*?data-gsn-demand-product-match-action="true"[\s\S]*?Possible match[\s\S]*?data-gsn-demand-product-buy-action="trade-record"[\s\S]*?Buy now[\s\S]*?data-gsn-demand-product-chat-action="gsn-complete"[\s\S]*?Chat/, "protected product enquiries must keep Possible match and add bounded Buy now plus GSN Chat actions inside the product card"],
  [/openProductConversation\(row: DemandRow, openTradeRecords: boolean\)[\s\S]*?getDemandSupplySellerContact[\s\S]*?setFocusedProductContact\(contact\)[\s\S]*?focusProductConversation\(demandId, openTradeRecords\)/, "Buy now and Chat must resolve the authenticated matched seller before opening the existing conversation"],
  [/preferredRecipientUserId=\{positiveNumber\(focusedContact\?\.seller_user_id\)\}[\s\S]*?supplyProductId=\{positiveNumber\(row\?\.product_context\?\.product_id\)\}[\s\S]*?supplyShopId=\{positiveNumber\(row\?\.product_context\?\.shop_id\)\}[\s\S]*?openTradeRecords=\{focusedTradeRequestId === rowId\}/, "the complete GSN chat must retain the seller, product, and Shop association while Buy now focuses its in-conversation Trade Records"],
  [/const directTradeRecords = useMemo[\s\S]*?params\.get\("trade"\)[\s\S]*?setFocusedTradeRequestId\(directTradeRecords \? directDemandId : 0\)/, "a validated payout return must reopen the exact conversation with its Trade Records expanded"],
  [/rowId && !sellerConversationExpanded && !focusedRequestDetailsOpen && \(!isCompact \|\| conversationFocused\)[\s\S]*?\{!isCompact \? \([\s\S]*?<StableDisclosureSummary[\s\S]*?Conversations/, "compact request cards must omit the redundant Conversations panel while preserving desktop and focused conversation entry"],
  [/!conversationFocused && !sellerConversationExpanded && \(!isCompact \|\| !compactProductEnquiry\)[\s\S]*?data-gsn-demand-request-options="compact"/, "product enquiries must suppress the redundant phone Request options row while preserving ordinary-request and desktop actions"],
  [/!focusedRequestDetailsOpen && \(!compactProductEnquiry \|\|[\s\S]*?data-gsn-demand-primary-message="true"[\s\S]*?!compactProductEnquiry && safeStr\(row\?\.description\)/, "the generated product-enquiry description must not render as a second phone block while ordinary request messages remain complete"],
  [/requester_profile_image_url[\s\S]*?data-gsn-demand-sender-identity="true"/, "request cards must keep the optional portrait-or-initials identity row"],
  [/data-gsn-demand-primary-message="true"[\s\S]*?safeStr\(row\?\.description\)[\s\S]*?No details yet\./, "opened requests must show the complete request message without another disclosure"],
  [/data-gsn-demand-primary-message="true"[\s\S]*?<ProtectedVoiceNotePlayer[\s\S]*?renderDemandMatchPanel\(row, matchState, debugBase\)[\s\S]*?data-gsn-demand-conversations="integrated"[\s\S]*?<DemandResponsePanel[\s\S]*?requestId=\{rowId\}/, "opened requests must order details, matches, and the integrated private conversation"],
  [/data-gsn-demand-past-requests="true"[\s\S]*?stableHeight=\{44\}[\s\S]*?Past requests[\s\S]*?<DemandHistoryCard/, "closed requests must remain reachable in a compact collapsed history row"],
  [/const \[showSenderPhoto, setShowSenderPhoto\] = useState\(true\)/, "request portraits must begin included when a saved profile photo exists"],
  [/data-gsn-demand-photo-consent="true"[\s\S]*?Include my current profile photo[\s\S]*?Turn this off before posting/, "request portraits must remain visibly disableable before posting"],
  [/data-gsn-demand-expand-search="true"[\s\S]*?Search one more community[\s\S]*?Stop expanded search[\s\S]*?One community only/, "the phone one-hop card must keep the approved compact search actions and boundary"],
  [/data-gsn-demand-request-options="compact"[\s\S]*?Request options[\s\S]*?fulfilled[\s\S]*?cancelled[\s\S]*?demandPaperAction\(row, scope, copyDebugId\)/, "opened owner requests must keep fulfil, cancel and copy behind compact Request options"],
  [/debugId=\{`\$\{debugBase\}\.whatsapp`\}/, "DemandBox contact actions must use one WhatsApp entry point rather than separate chat and call buttons"],
  [/showMoreQueueRows \? 12 : 1[\s\S]*?stableHeight=\{44\}[\s\S]*?debugId="demand-box\.queue\.view-more"[\s\S]*?demandActionStyle\(44\)[\s\S]*?View more needs/, "phone queues must start with one request and provide a compact deliberate view-more action"],
  [/directDemandId[\s\S]*?setActiveQueueLane\([\s\S]*?myOpenRows[\s\S]*?"mine"[\s\S]*?"open"[\s\S]*?setOpenDemandRecordKey\(String\(directDemandId\)\)/, "direct demand links must select My requests or All requests and open the requested card"],
  [/const directConversationMode = Boolean\([\s\S]*?directDemandId && directDemandFocus === "conversation"[\s\S]*?const directConversationRow = useMemo\([\s\S]*?positiveNumber\(row\?\.id\) === directDemandId/, "purchase and enquiry handoffs must resolve the exact saved request before rendering"],
  [/!showCreateWorkSurface && !directConversationMode \? \([\s\S]*?data-gsn-demand-front-door="simple"[\s\S]*?!showCreateWorkSurface && directConversationMode \? \([\s\S]*?data-gsn-demand-direct-continuation="conversation"/, "direct purchase continuation must replace the general DemandBox front door"],
  [/data-gsn-demand-direct-continuation="conversation"[\s\S]*?Continue with the seller[\s\S]*?renderDemandRecord\([\s\S]*?directConversationRow[\s\S]*?demand-box\.direct\.recover[\s\S]*?Open my requests/, "direct continuation must show one exact private conversation and a truthful recovery route"],
  [/!showCreateWorkSurface && !directConversationMode \? \([\s\S]*?id="demand-box-queue-board"[\s\S]*?!directConversationMode && myClosedRows\.length > 0/, "direct continuation must hide queue filters and past requests"],
  [/demandQueueIntentAppliedRef[\s\S]*?setActiveQueueLane\("open"\)/, "ordinary entry must default to All requests"],
  [/debugId=\{[^\n]*fulfilled[^\n]*\}[\s\S]*?debugId=\{[^\n]*cancelled[^\n]*\}/, "owner fulfil and cancel controls must remain available inside open cards"],
  [/demandPaperAction\(row, scope, copyDebugId\)[\s\S]*?demandContactActions\(row/, "copy and contact actions must remain inside open cards"],
  [/getDemandSupplyMatches/, "possible supply matching must remain server-driven"],
  [/const purchaseLabel = safeStr\(match\.listed_price\) \? "Request to buy" : "Request quote"[\s\S]*?data-gsn-demand-match-purchase="validated"[\s\S]*?data-gsn-demand-ask-seller="validated"/, "a reliable Shop-product match must lead with the explicit purchase or quote request while preserving enquiry as secondary"],
  [/data-gsn-demand-match-purchase-card="true"[\s\S]*?Quantity[\s\S]*?Fulfilment[\s\S]*?Sending this request is not an agreement[\s\S]*?Confirm request/, "matched-product purchase must use the compact truthful confirmation before any write"],
  [/createDemandSupplyPurchaseIntention[\s\S]*?client_request_id: draft\.clientRequestId[\s\S]*?await loadPage\(selectedClanId\)[\s\S]*?focusProductConversation\(demandId, false\)/, "confirmed match purchases must preserve retry identity, reload saved terms, and open the existing private conversation"],
  [/linkedPurchase[\s\S]*?Open purchase conversation/, "a saved matched-product purchase must reopen the existing transaction instead of creating another one"],
  [/getDemandSupplySellerContact[\s\S]*?setSellerContactHandoff[\s\S]*?function openMatchedSellerWhatsApp[\s\S]*?buildWhatsAppChatUrl[\s\S]*?prepared_message/, "Ask seller must use the authenticated handoff before the explicit WhatsApp alternative"],
  [/isMineRow\(row, me\)[\s\S]*?data-gsn-demand-ask-seller="validated"/, "direct seller contact must remain requester-only in the interface"],
  [/data-gsn-demand-ask-seller-card="expanded"[\s\S]*?data-gsn-demand-contact-channel="gsn-primary"[\s\S]*?data-gsn-demand-contact-channel="whatsapp-alternative"[\s\S]*?Continue on WhatsApp \(Alternative\)[\s\S]*?<DemandResponsePanel[\s\S]*?supplyProductId=\{positiveNumber\(match\.product_id\)\}[\s\S]*?supplyShopId=\{positiveNumber\(match\.shop_id\)\}/, "Ask Seller must place GSN chat first, WhatsApp as the alternative, and keep the matched product and Shop association in the conversation"],
  [/sellerConversationExpanded[\s\S]*?rowId && !sellerConversationExpanded[\s\S]*?data-gsn-demand-conversations="integrated"/, "Ask Seller must not mount a duplicate general conversation and polling controller"],
  [/uniqueDemandShopMatches[\s\S]*?seenShopKeys[\s\S]*?const shownMatches = uniqueDemandShopMatches\(reliableMatches\)\.slice\(0, 3\)/, "only one reliable product per shop and at most three shops may surface immediately"],
  [/data-gsn-demand-supply-intelligence="true"[\s\S]*?data-gsn-demand-match-row="compact"[\s\S]*?data-gsn-demand-match-description-card="true"[\s\S]*?data-gsn-demand-match-action="compact"[\s\S]*?View shop[\s\S]*?data-gsn-demand-ask-seller="validated"[\s\S]*?Ask seller[\s\S]*?supplyProductId=\{positiveNumber\(match\.product_id\)\}[\s\S]*?supplyShopId=\{positiveNumber\(match\.shop_id\)\}/, "each compact product description card must own Shop access before its matched private conversation and Trade Record progression"],
  [/gridTemplateColumns: isCompact \? "minmax\(0, 1fr\)" : "minmax\(0, 1fr\) auto"[\s\S]*?data-gsn-demand-match-description-card="true"[\s\S]*?justifySelf: "end"[\s\S]*?data-gsn-demand-match-actions="compact"[\s\S]*?minWidth: 0/, "phone match rows must keep View shop inside the full-width product description card before bounded seller actions"],
  [/data-gsn-demand-load-older="true"[\s\S]*?demand-box\.queue\.load-older/, "large queues must keep paged loading"],
  [/const DEMAND_BOX_PAGE_SIZE = 200/, "the backend-safe page size must remain explicit"],
  [/pulseDestination="demand_box"/, "Ask a question must still post into DemandBox"],
].forEach(([pattern, message]) => requirePattern(source, pageFile, pattern, message));
forbidPattern(source, pageFile, /data-gsn-demand-product-message-action="true"|>\s*Send message\s*<|Check each listing before agreeing\.|data-gsn-demand-match-evidence="true"|Community connection is context, not professional verification or guaranteed trust\.|demandMatchEvidenceSentence/, "removed direct-message and marked match-helper content must not return");

forbidPattern(source, pageFile, /data-gsn-demand-request-details="compact"|This request is private to the matched person|GSN records the request and contact path\./, "the marked compact request metadata block must not return");
forbidPattern(source, pageFile, /data-gsn-demand-detail-tabs="compact"|\.privacy-terms|demandIconText\("shield", "(?:Privacy|Details)"/, "the standalone phone Privacy or Details control must not return");
forbidPattern(source, pageFile, /WhatsApp available|WhatsApp not ready/, "WhatsApp state must not be presented as Privacy or Request Details metadata");
forbidPattern(source, pageFile, /data-gsn-demand-product-enquiry-summary="merged"[\s\S]*?Product:|data-gsn-demand-product-enquiry-summary="merged"[\s\S]*?Buyer note:/, "the merged product enquiry must not expose generated field labels or the stored buyer-note transcript");
forbidPattern(source, pageFile, /data-gsn-demand-product-context=/, "the opened request must not repeat its product and shop details in a second Product Enquiry card");
forbidPattern(source, pageFile, /data-gsn-demand-queue="simple"[\s\S]*?data-gsn-demand-request-search="compact"/, "request search must not return as an oversized row above the queue tabs");
forbidPattern(source, pageFile, /seller-contact\.view-shop/, "View shop must not be duplicated inside the expanded seller conversation");
forbidPattern(responsePanelSource, responsePanelFile, /manage-account-details/, "the full Finance account page must not remain a normal parallel send action");
forbidPattern(responsePanelSource, responsePanelFile, /data-gsn-demand-account-readiness="before-payment"|Check seller account details/, "seller account setup must not compete with the agreement step before payment is requested");

[
  [/queue_keys\?: string\[\] \| null/, "request types must keep saved queue keys"],
  [/mentioned_handles\?: string\[\] \| null/, "request types must keep member handles"],
  [/visibility_scope\?: string \| null/, "request types must keep privacy scope"],
  [/offset\?: number/, "request listing must keep offset paging"],
  [/createMarketplaceVoiceRequest/, "the API client must keep protected voice request creation"],
  [/fetchDemandAudioBlob/, "the API client must keep authenticated audio retrieval"],
  [/deleteDemandAudio/, "the API client must keep sender-controlled voice deletion"],
  [/DELETE VOICE NOTE/, "permanent deletion must keep the explicit server confirmation phrase"],
  [/getDemandSupplySellerContact[\s\S]*?\/seller-contact/, "the API client must keep the authenticated seller-contact authority"],
  [/createDemandSupplyPurchaseIntention[\s\S]*?client_request_id[\s\S]*?\/purchase-intention/, "the API client must keep the idempotent existing-demand purchase confirmation"],
  [/createMarketplaceRequestResponse/, "the API client must keep private replies"],
  [/getDemandResponseUnreadSummary[\s\S]*?\/responses\/unread-summary/, "the API client must keep durable request-level unread summaries"],
  [/markMarketplaceRequestResponsesRead[\s\S]*?\/responses\/read/, "the API client must keep durable read acknowledgement"],
  [/kind: "image" \| "video" \| "document" \| "link"/, "the API client must keep document attachments in the private composer"],
  [/repostMarketplaceRequest/, "the API client must keep linked reposting"],
].forEach(([pattern, message]) => requirePattern(apiSource, apiFile, pattern, message));

[
  [/data-gsn-demand-voice-delete-confirmation="true"/, "voice deletion must keep a distinct confirmation state"],
  [/Delete this recording permanently[?][^]*?This cannot be undone[.]/, "voice deletion must explain its irreversible effect"],
  [/GSN keeps the request or reply, sender, time, and deletion event/, "voice deletion must explain retained history"],
  [/Delete permanently/, "voice deletion must require a second explicit action"],
  [/data-gsn-demand-voice-deleted="true"/, "deleted voice notes must leave a truthful tombstone"],
  [/data-gsn-demand-voice-presentation="hero-removed"[^]*?<AudioWaveSignal mode=\{compact \? "inline" : "hero"\} \/>[^]*?Recording removed/, "deleted voice notes must make the crossed hero waveform their central visual"],
  [/data-gsn-demand-voice-presentation="hero-live"[^]*?<AudioWavePlayer/, "live voice notes must retain the dominant shared waveform player"],
].forEach(([pattern, message]) =>
  requirePattern(protectedVoiceSource, protectedVoiceFile, pattern, message)
);

[
  [/onRecordingChange\?: \(recording: boolean\) => void/, "the recorder must expose active recording state"],
  [/onChange\([\s\S]*?new File[\s\S]*?onRecordingChange\?\.\(false\)/, "the recorder must deliver the file before unlocking submission"],
  [/No voice was captured\. Record again before sending\./, "empty recordings must fail visibly"],
  [/data-gsn-voice-recording=\{recording \? "true" : "false"\}/, "the recorder must expose its runtime state for regression checks"],
  [/heroWaveform\?: boolean/, "the recorder must keep the hero waveform scoped to approved callers"],
  [/data-gsn-voice-recorder-waveform="hero"[\s\S]*?<AudioWaveSignal mode="hero" playing=\{recording\} \/>[\s\S]*?Tap to record/, "the approved composer must make the shared waveform the direct recording action"],
].forEach(([pattern, message]) => requirePattern(recorderSource, recorderFile, pattern, message));

[
  [/data-gsn-unified-voice-text-composer="true"/, "the shared composer must keep text and voice in one familiar box"],
  [/maxSeconds = 60[\s\S]*?maxSeconds=\{maxSeconds\}/, "the shared composer must keep the bounded 60-second voice limit"],
  [/embeddedComposer[\s\S]*?\.voice-start/, "the shared composer must keep one embedded recorder and microphone action"],
].forEach(([pattern, message]) =>
  requirePattern(unifiedComposerSource, unifiedComposerFile, pattern, message)
);

[
  [/SELLER_QUICK_REPLIES[\s\S]*?I can help\.[\s\S]*?Unavailable\.[\s\S]*?I need more details\./, "the private composer must keep the three optional seller response helpers"],
  [/!isOwner[\s\S]*?data-gsn-demand-preset-messages="collapsed"[\s\S]*?Preset messages[\s\S]*?setText\(reply\)[\s\S]*?textareaRef\.current\?\.focus/, "the three responder helpers must stay collapsed under one Preset messages control and populate editable text"],
  [/onRecordingChange=\{setVoiceRecording\}/, "private replies must receive the recorder''s active state"],
  [/if \(voiceRecording\)[\s\S]*?Tap Stop and wait for Voice note ready before sending/, "private reply submission must reject an unfinished recording"],
  [/aria-label="Send message"[\s\S]*?disabled=\{sending \|\| voiceRecording\}[\s\S]*?>\s*Send\s*</, "private reply sending must stay locked until recorded audio is ready"],
  [/data-gsn-demand-conversation="whatsapp-like"[\s\S]*?data-gsn-demand-message-direction=\{mine \? "outgoing" : "incoming"\}/, "private replies must keep the familiar alternating chat trail"],
  [/data-gsn-demand-message-avatar="portrait"[\s\S]*?data-gsn-demand-message-avatar="initials"/, "every reply must show the consented portrait or the privacy-safe initials fallback"],
  [/const visibleRows = useMemo[\s\S]*?authorId === ownerUserId && recipientId === recipientUserId[\s\S]*?authorId === recipientUserId && recipientId === ownerUserId/, "request owners must see one private participant exchange at a time"],
  [/Private conversation\. Only the requester and this member can read or play it\./, "the chat trail must retain its private-audience boundary"],
  [/data-gsn-demand-thread-list="true"[\s\S]*?data-gsn-demand-thread-row="true"[\s\S]*?Conversation with/, "owners must see compact private responder threads before one selected conversation"],
  [/data-gsn-demand-transaction-identity="reopened-sale"[\s\S]*?data-gsn-demand-transaction-item="true"[\s\S]*?data-gsn-demand-transaction-stage=\{tradeStateAccess\}[\s\S]*?data-gsn-demand-transaction-counterparty="true"/, "a reopened sale must identify the item, counterparty, and saved current stage before the chat trail"],
  [/function tradeConversationStage[\s\S]*?Saved stage needs checking[\s\S]*?Agreement not started[\s\S]*?Finished by both sides[\s\S]*?Buyer to review agreement[\s\S]*?Seller to confirm payment[\s\S]*?Buyer to confirm receipt/, "the reopen identity must translate saved Trade Record state into one plain next-stage label"],
  [/window\.setInterval\(refresh, 4000\)[\s\S]*?visibilitychange/, "open conversations must refresh without misclassifying hidden tabs"],
  [/markMarketplaceRequestResponsesRead\(requestId, activePeerUserId\)/, "opening a private thread must durably acknowledge only that peer's unread replies"],
  [/data-gsn-demand-new-message-indicator="true"[\s\S]*?new \{newMessageCount === 1 \? "message" : "messages"\}/, "new messages must not force a reader away from older history"],
  [/data-gsn-demand-composer-row="compact"[\s\S]*?aria-label="Add attachment"[\s\S]*?aria-label="Private message"[\s\S]*?aria-label="Record voice note"[\s\S]*?<GsnMicrophoneIcon size=\{22\} \/>/, "the private composer must keep compact attachment, text, and a true microphone control"],
  [/data-gsn-demand-composer-row="compact"[\s\S]*?<VoiceNoteRecorder[\s\S]*?data-gsn-demand-attachment-options="expanded"[\s\S]*?Recording continues here[\s\S]*?data-gsn-demand-preset-messages="collapsed"[\s\S]*?data-gsn-demand-trade-steps=\{tradeStepsOpen \? "open" : "collapsed"\}/, "the composer, voice recorder, and attachment controls must appear before Preset messages and Trade Records"],
  [/data-gsn-demand-preset-messages="collapsed"[\s\S]*?Preset messages/, "repeated response helpers must stay behind one compact disclosure"],
  [/openTradeRecords\?: boolean[\s\S]*?tradeStepsRef[\s\S]*?setTradeStepsOpen\(true\)[\s\S]*?data-gsn-demand-trade-steps=\{tradeStepsOpen \? "open" : "collapsed"\}[\s\S]*?data-gsn-demand-protected-trade="seller-issue"[\s\S]*?data-gsn-demand-trade-sequence="agreement-payment-dispatch"[\s\S]*?data-gsn-demand-commerce-next-action="seller"[\s\S]*?data-gsn-demand-account-details="seller-direct-reference"[\s\S]*?data-gsn-demand-credit-verification="release-before-payment"[\s\S]*?credit\.risk_accepted[\s\S]*?release\.recorded[\s\S]*?data-gsn-demand-commerce-next-action="buyer"[\s\S]*?receipt\.confirmed/, "Trade Records must keep coded direct payment, restrict buyer checks to release-before-payment, and finish release and receipt in the same conversation"],
  [/const merchantVerificationPath = withCommunityQuery\(APP_ROUTES\.MERCHANT_VERIFY[\s\S]*?data-gsn-demand-credit-check="trustslip"[\s\S]*?Enter buyer's TrustSlip code/, "the credit-only verification action must open the TrustSlip verifier rather than Shop Control"],
  [/getMerchantLink\(72, "standard"\)[\s\S]*?merchantReleaseDeskPath\(merchantLink\.path\)[\s\S]*?createDemandMediaAttachment\("response"[\s\S]*?event_type: "evidence\.attached"[\s\S]*?data-gsn-demand-credit-desk="buyer-share"[\s\S]*?Share Merchant Verification desk/, "the buyer must be able to share one signed Merchant Verification and tracking desk inside the private credit conversation"],
  [/Merchant Verification: buying on credit[\s\S]*?merchant_verification_scope: "release_before_payment"[\s\S]*?data-gsn-demand-credit-tracking="shared-merchant-desk"/, "Merchant Verification must stay limited to release-before-payment risk and reuse the shared desk for goods tracking"],
  [/const completionShareReady = mutuallyConfirmed && financiallySettled;[\s\S]*?const completedShopShareUrl = completedShopOwnerId \? completedShopRootUrl : "";[\s\S]*?if \(!url \|\| !isOwner \|\| !completionShareReady\)[\s\S]*?\{completionShareReady && completedShopShareUrl && !completionReferralDismissed \? \([\s\S]*?data-gsn-demand-referral-finish="available"/, "the completion share finish must require the buyer, mutual fulfilment, financial settlement and a canonical public Shop owner"],
  [/(?:derived_settlement_state|const deferredSettlementPending|Send bank details \+ payment code|Confirm payment received|I have paid)/, "deferred credit must continue after fulfilment through payment details, buyer report and seller acknowledgement"],
  [/Delivery or work is confirmed\. The buyer reported payment; the seller still needs to confirm receiving it[\s\S]*?Delivery or work is confirmed, but payment is still due[\s\S]*?This credit transaction is not settled/, "the conversation must distinguish fulfilled credit from reported and settled payment"],
  [/function tradeFinalOutcomePresentation[\s\S]*?outcome === "MUTUALLY_CONFIRMED"[\s\S]*?key: "mutually-confirmed"[\s\S]*?outcome === "REQUESTER_REPORTED_RECEIVED"[\s\S]*?Completion is not mutually confirmed[\s\S]*?\["received", "closed", "not_received", "disputed", "cancelled"\]\.includes\(status\)[\s\S]*?Completion is not mutually confirmed/, "derived evidence must be the sole authority for mutual completion and legacy final statuses must remain explicitly unconfirmed"],
  [/data-gsn-demand-trade-finish=\{presentation\.key\}[\s\S]*?matchedFinalOutcome \? \([\s\S]*?<TradeFinalOutcomeCard presentation=\{matchedFinalOutcome\} \/>[\s\S]*?data-gsn-demand-referral-finish="available"[\s\S]*?not a rating, recommendation, or GSN endorsement[\s\S]*?data-gsn-demand-referral-share="shop"[\s\S]*?Share this Shop[\s\S]*?data-gsn-demand-referral-share="product"[\s\S]*?Share this product\/service[\s\S]*?Not now/, "only an evidence-derived final outcome may render before the optional truthful Shop or product share finish"],
  [/PENDING_TRADE_CONVERSATION_NOTICE_KEY[\s\S]*?queueTradeConversationNotice[\s\S]*?clearTradeConversationNotice/, "saved Trade Record steps must retain a bounded local queue for a missing conversation notice"],
  [/if \(stageSaved\)[\s\S]*?queueTradeConversationNotice\([\s\S]*?Do not repeat the transaction action/, "a saved transaction step with a failed chat update must queue only the missing notice and forbid repeating the transaction"],
  [/async function repairTradeConversationUpdate[\s\S]*?createTradeConversationResponse\(notice\.text, notice\.clientResponseId[\s\S]*?Conversation updated\. Your transaction action was not repeated\./, "conversation recovery must resend only the stable chat notice and confirm that the transaction action was not repeated"],
  [/data-gsn-demand-trade-conversation-repair="pending"[\s\S]*?data-gsn-demand-trade-conversation-repair-action="notice-only"[\s\S]*?Update conversation/, "the conversation must expose one calm notice-only recovery action when the Trade Record step is already safe"],
  [/setPaymentAccountSetupRequired\(false\)[\s\S]*?createProtectedTradePaymentReference[\s\S]*?setPaymentAccountSetupRequired\([\s\S]*?data-gsn-demand-account-setup="missing-details-only"/, "the full account-setup page must appear only after the compact send action reports missing seller details"],
  [/new URLSearchParams\(\{[\s\S]*?return: "demand-trade"[\s\S]*?demand_id: String\(requestId\)[\s\S]*?APP_ROUTES\.PAYOUT_DETAILS/, "missing seller details must carry the current sale identity into Payout Details"],
  [/(?:data-gsn-demand-trade-payment-code="linked-evidence"|Send bank details \+ payment code|Only the compact bank-details card and shared payment code are sent in chat)/, "the seller must send one shared code that also appears on the Trade Record without attaching the Finance page"],
  [/function openVideoEvidenceAction[\s\S]*?revealElementWithoutJump\(target,[\s\S]*?data-gsn-demand-video-evidence-panel="true"/, "Video Evidence must open the existing protected inspection panel and reveal that panel instead of leaving the user at the TrustSlip tile"],
  [/function openBankDetailsAction[\s\S]*?Bank details attach only to an accepted protected Trade Record[\s\S]*?Create and accept the protected Trade Record first[\s\S]*?setAttachmentsOpen\(true\)/, "bank-details taps must explain the protected Trade Record boundary in the visible attachment tray before any bank data is shared"],
  [/data-gsn-demand-attachment-notice="true"[\s\S]*?conversationActionNotice/, "attachment action feedback must appear at the top of the open tray where the user tapped"],
  [/sourceDemandResponse[\s\S]*?hasBuyerReply[\s\S]*?unlistedTradeContextAvailable[\s\S]*?listedTradeContextAvailable \|\| unlistedTradeContextAvailable/, "ordinary private conversations must expose Trade Records only after a seller response and buyer reply"],
  [/trade\?\.source_demand_response_id[\s\S]*?tradeSourceResponseId === sourceDemandResponseId/, "reopened unlisted Trade Records must match the canonical private seller response"],
  [/createProtectedTradePaymentReference[\s\S]*?serializeSellerPaymentMessage[\s\S]*?createMarketplaceRequestResponse/, "seller payment details must receive a Trade Record code and send only the compact message"],
  [/parseSellerPaymentMessage\(row\.text\)[\s\S]*?<DemandPaymentDetailsCard details=\{sellerPaymentMessage\}/, "compact seller payment messages must render as a dedicated in-chat card"],
  [/Payment goes directly to the seller's saved account[\s\S]*?does not hold or automatically verify the money/, "the payment handoff must state the direct-seller and non-custodial boundary"],
  [/source_demand_id[\s\S]*?source_match_product_id[\s\S]*?source_match_shop_id[\s\S]*?participantIds\.includes\(currentUserId\)/, "reopened trade controls must match the original demand, product, shop, and participant association"],
  [/data-gsn-demand-protected-trade="waiting-for-seller"[\s\S]*?The seller reviews the GSN-prepared facts and sends them for your confirmation/, "the buyer must wait for the seller-confirmed prepared record"],
  [/transactionContext\?:[\s\S]*?quantity\?: number[\s\S]*?fulfilmentMethod[\s\S]*?unitPrice[\s\S]*?currency[\s\S]*?preparedTradeAmount\(transactionContext\?\.unitPrice, quantity\)/, "structured product, quantity, fulfilment, price, and currency must prepare the seller confirmation"],
  [/data-gsn-demand-protected-trade-form="prepared-confirmation"[\s\S]*?(?:Check the agreement|Review invoice)[\s\S]*?data-gsn-demand-agreement-summary="concise"[\s\S]*?data-gsn-demand-agreement-corrections="collapsed"[\s\S]*?data-gsn-demand-agreement-correction-fields="hidden-until-opened"[\s\S]*?data-gsn-demand-agreement-primary="send"[\s\S]*?(?:Send agreement|Send invoice)/, "the seller must see one concise prepared agreement, with corrections collapsed behind one disclosure and one primary send action"],
  [/data-gsn-demand-agreement-corrections="collapsed"[\s\S]*?Item or service[\s\S]*?Quantity or scope[\s\S]*?Final total[\s\S]*?Payment timing[\s\S]*?Terms to confirm[\s\S]*?<\/details>[\s\S]*?data-gsn-demand-agreement-primary="send"/, "all agreement corrections must stay behind the disclosure before the primary send action"],
  [/Nothing is created until you send this agreement\.[\s\S]*?The buyer must still accept it/, "opening the prepared agreement must remain write-free and buyer acceptance must remain explicit"],
  [/!requestId \|\| !supplyProductId \|\| !supplyShopId[\s\S]*?setProtectedTradeFormOpen\(false\)[\s\S]*?validated request, product, and Shop link[\s\S]*?catch \(err: any\)[\s\S]*?setProtectedTradeFormOpen\(false\)/, "missing or failed validated handoff must not expose a blank confirmation form"],
  [/data-gsn-demand-transaction-document="private"[\s\S]*?<GsnTradeRecordDocument[\s\S]*?trade=\{matchedProtectedTrade\}/, "the same conversation must expose one private official transaction document"],
  [/const sourcePayload = listedTradeContextAvailable[\s\S]*?source_demand_id: requestId[\s\S]*?source_match_product_id: supplyProductId[\s\S]*?source_match_shop_id: supplyShopId[\s\S]*?source_demand_response_id: sourceDemandResponseId[\s\S]*?participant_role: isGeneralChatTrade \? generalTransactionRole : "seller"[\s\S]*?\.\.\.sourcePayload/, "DemandBox Trade Records must remain seller-issued while using either the validated Shop match or canonical private response"],
  [/requestTitle \|\| transactionContext\?\.productTitle[\s\S]*?quantity: ""[\s\S]*?amount: ""[\s\S]*?Confirm the work or item, timing, completion method/, "unlisted Trade Records must reuse the request subject without inventing quantity, price, or fulfilment facts"],
  [/function stableTradeConversationKey[\s\S]*?requestId[\s\S]*?tradeId[\s\S]*?action/, "Trade Record conversation updates must keep a stable duplicate-safe identity"],
  [/refreshProtectedTradeState[\s\S]*?window\.setInterval\(refresh, 4000\)[\s\S]*?window\.addEventListener\("focus", refresh\)[\s\S]*?document\.addEventListener\("visibilitychange", refresh\)/, "open Trade Records must restore saved state on a timer, focus, and visibility return"],
  [/tradeStateAccess !== "available"[\s\S]*?Check the saved status before repeating anything[\s\S]*?Do not pay, release, confirm receipt, or create another record[\s\S]*?Check saved status/, "uncertain saved state must hide transaction actions and tell the member to check before repeating"],
  [/creatingProtectedTradeRef[\s\S]*?recordingTradeRef[\s\S]*?sendingPaymentDetailsRef[\s\S]*?if \(sendingPaymentDetailsRef\.current\) return[\s\S]*?if \(creatingProtectedTradeRef\.current\) return[\s\S]*?if \(recordingTradeRef\.current\) return/, "Trade Record creation, stage changes, and payment details must use immediate duplicate-tap locks"],
  [/createProtectedTradePaymentReference[\s\S]*?stableTradeConversationKey\([\s\S]*?"demand-seller-payment"[\s\S]*?details\.payment_reference[\s\S]*?GSN will reuse the same code and message/, "saved seller payment details must retry with the same code and duplicate-safe conversation identity"],
  [/function sendProtectedTradeAgreementCard[\s\S]*?shortStableTextKey\(agreementSignature\(agreement\)\)[\s\S]*?function restoreProtectedTradeAgreementCard[\s\S]*?data-gsn-demand-trade-recovery-action="restore-agreement-card"[\s\S]*?(?:Send agreement card|Send invoice)/, "a saved Trade Record with a missing current agreement card must expose one duplicate-safe resend action"],
  [/function createTradeConversationResponse[\s\S]*?targetRecipientUserId[\s\S]*?recipient_user_id: isOwner \? targetRecipientUserId : undefined[\s\S]*?supply_product_id: isOwner && Number\(target\.supplyProductId \|\| supplyProductId[\s\S]*?supply_shop_id: isOwner && Number\(target\.supplyShopId \|\| supplyShopId[\s\S]*?createMarketplaceRequestResponse\(requestId, payload\)[\s\S]*?createMarketplaceRequestResponse\(requestId, payload\)/, "buyer Trade Record decisions and payment reports must target the selected seller and retry with the same response identity"],
  [/recordAgreementDecision[\s\S]*?expectedStatus[\s\S]*?decisionSaved = true[\s\S]*?stableTradeConversationKey\([\s\S]*?eventType/, "agreement acceptance recovery must recognise an already-saved decision before completing its conversation update"],
  [/recordProtectedTradeStage[\s\S]*?conversationClientResponseId = stableTradeConversationKey\([\s\S]*?eventType[\s\S]*?expectedByEvent[\s\S]*?stageSaved = true[\s\S]*?createTradeConversationResponse\([\s\S]*?conversationClientResponseId/, "payment, credit-risk, release, receipt, and problem recovery must recognise an already-saved event before completing its conversation update"],
  [/Photo, video, document or link[\s\S]*?application\/pdf[\s\S]*?"document"/, "the private composer must keep photo, video, document, and link support"],
].forEach(([pattern, message]) => requirePattern(responsePanelSource, responsePanelFile, pattern, message));

[
  [/unresolvedTradeProblem[^]*?data-gsn-demand-problem-resolution="pending"[^]*?data-gsn-demand-problem-resolution-decision="counterparty-only"[^]*?Accept solution[^]*?Not agreed/, "a recorded problem must show one compact counterparty decision in the same conversation"],
  [/data-gsn-demand-problem-resolution="collapsed"[^]*?Resolve this problem[^]*?What will fix it[?][^]*?Continue trade[^]*?End trade[^]*?data-gsn-demand-problem-resolution-action="propose"/, "problem resolution must stay collapsed until needed and use one short proposal"],
  [/dispute[.]resolution_proposed[^]*?resolution_summary: resolutionSummary[.]trim[(][)][^]*?resolution_outcome: resolutionOutcome[^]*?The other person must accept before GSN resumes or ends this Trade Record/, "the proposal must state that the counterparty decision remains required"],
].forEach(([pattern, message]) => requirePattern(responsePanelSource, responsePanelFile, pattern, message));

[
  [/RESOLUTION_OUTCOMES[^]*?continue_trade[^]*?cancel_trade/, "the backend must keep the bounded continue-or-cancel resolution outcomes"],
  [/actor_id == _positive_int[^]*?proposed_by_user_id[^]*?The other person must accept or reject this solution/, "the backend must forbid self-approval of a proposed solution"],
  [/event_key == "dispute[.]resolved"[^]*?resolution_outcome == "cancel_trade"[^]*?trade[.]status = "cancelled"[^]*?trade[.]status = resume_status/, "accepted solutions must either cancel or restore the saved Trade Record stage"],
].forEach(([pattern, message]) =>
  requirePattern(protectedTradeServiceSource, protectedTradeServiceFile, pattern, message)
);

[
  [".populate_existing()", "trade transitions must refresh saved state before validation"],
  [".with_for_update()", "trade transitions must lock the saved row before mutation"],
  ["source_trade_identity", "Demand Box trade creation must preserve one canonical source identity"],
  ["_source_trade_code", "Demand Box trade creation must use deterministic duplicate protection"],
  ["except IntegrityError", "concurrent Demand Box trade creation must recover the saved record"],
  [
    "TRADE_ACTION_FINGERPRINT_META_KEY",
    "protected-trade retries must carry a server-derived action fingerprint",
  ],
].forEach(([needle, message]) => {
  if (!protectedTradeServiceSource.includes(needle)) {
    failures.push(protectedTradeServiceFile + ": " + message);
  }
});

forbidPattern(
  responsePanelSource,
  responsePanelFile,
  /async function repairTradeConversationUpdate[\s\S]*?addProtectedTradeEvent[\s\S]*?function scrollToLatest/,
  "conversation repair must never repeat a protected-trade event"
);
forbidPattern(
  responsePanelSource,
  responsePanelFile,
  /Reopen this conversation and retry the same action only/,
  "saved transaction recovery must not tell the user to repeat an action that already advanced"
);
forbidPattern(
  responsePanelSource,
  responsePanelFile,
  /mutuallyConfirmed\s*\|\|\s*matchedTradeStatus === "received"/,
  "raw received status must not claim mutual completion"
);

forbidPattern(responsePanelSource, responsePanelFile, /quantity: "1"[\s\S]*?currency: "NGN"/, "structured Trade Records must not fall back to one item and NGN");
forbidPattern(responsePanelSource, responsePanelFile, />\s*Issue Trade Record\s*</, "ordinary sellers must not receive the old blank-form action");
forbidPattern(responsePanelSource, responsePanelFile, /clientKey\("demand-(?:seller-payment|protected-trade)"\)/, "saved Trade Record and payment cards must not use random retry identities");

[
  [/data-gsn-trade-document="private-official-record"[\s\S]*?<GsnSnapshotPaperCard/, "the private record must use the established GSN headed-paper presentation"],
  [/GSN Proposed Trade Agreement[\s\S]*?GSN Payment Report[\s\S]*?GSN Payment Acknowledgement[\s\S]*?GSN Dispatch Record[\s\S]*?GSN Transaction Outcome Record/, "the document title must preserve in-progress stages and use a neutral final outcome title"],
  [/MUTUALLY_CONFIRMED[\s\S]*?PROVIDER_REPORTED_COMPLETED[\s\S]*?REQUESTER_REPORTED_RECEIVED[\s\S]*?NOT_RECEIVED[\s\S]*?DISPUTED[\s\S]*?CANCELLED/, "the document must translate every derived final outcome into truthful member language"],
  [/Evidence outcome:[\s\S]*?Seller evidence:[\s\S]*?Buyer evidence:/, "the document must show the evidence-derived outcome and each side's evidence separately"],
  [/does not create a TrustSlip, rating, score, endorsement, delivery guarantee, payment guarantee, or product warranty/, "the exported record must preserve the TrustSlip, rating, endorsement, and guarantee boundary"],
  [/Buyer reported payment; seller acknowledgement remains required[\s\S]*?Seller acknowledged receipt; GSN did not independently verify the bank transfer/, "payment reporting and seller acknowledgement must remain distinct"],
  [/Deferred payment remains due[\s\S]*?GSN Fulfilment Outcome Record[\s\S]*?Settlement state:/, "the private transaction document must separate fulfilment evidence from deferred-credit settlement"],
  [/The private conversation and seller bank details are not included[\s\S]*?not escrow, independent bank verification, or automatic proof of delivery/, "share copies must exclude private chat and preserve the non-custodial boundary"],
  [/data-gsn-trade-document-actions="true"[\s\S]*?Print or save PDF[\s\S]*?Share record copy/, "the private record must provide deliberate print/save and share actions"],
  [/navigator\.share[\s\S]*?safeCopy\(recordText\)/, "sharing must use the native sheet with a copy fallback"],
].forEach(([pattern, message]) => requirePattern(tradeDocumentSource, tradeDocumentFile, pattern, message));

forbidPattern(
  tradeDocumentSource,
  tradeDocumentFile,
  /GSN Fulfilment Record|status === "received" \|\| receiptStatus === "confirmed"/,
  "a raw received status or one-sided receipt report must not create a successful fulfilment document"
);

[
  [/GSN seller payment details[\s\S]*?Item:[\s\S]*?Amount:[\s\S]*?Account name:[\s\S]*?Account number:[\s\S]*?Bank \/ wallet:[\s\S]*?Payment code:/, "the seller payment message must contain only the compact trade and bank fields"],
  [/Payment goes directly to the seller\. GSN does not hold or automatically verify the money\./, "the serialized payment message must preserve the direct-seller boundary"],
  [/parseSellerPaymentMessage[\s\S]*?SELLER_PAYMENT_MESSAGE_TITLE/, "the compact payment format must remain readable after message storage"],
].forEach(([pattern, message]) => requirePattern(paymentMessageSource, paymentMessageFile, pattern, message));

[
  [/data-gsn-demand-payment-details="seller-direct"[\s\S]*?data-gsn-demand-payment-beneficiary="seller-direct"/, "the in-chat payment card must identify the seller as beneficiary"],
  [/data-gsn-demand-payment-reference="shared-evidence"[\s\S]*?Shared payment code:[\s\S]*?Copy code[\s\S]*?Buyer and seller see this same code/, "the in-chat payment card must give both parties the same copyable evidence code"],
].forEach(([pattern, message]) => requirePattern(paymentCardSource, paymentCardFile, pattern, message));

requirePattern(
  apiSource,
  apiFile,
  /protected-trades\/\$\{encodeURIComponent\(String\(tradeId\)\)\}\/payment-reference[\s\S]*?"POST"/,
  "the frontend must create the payment reference through the seller-only Trade Record endpoint"
);

[
  [/data-gsn-demand-box-shell=\{isDemandBoxRoute \? "neon" : undefined\}/, "the Demand Box neon shell must stay route-scoped"],
  [/pathname === "\/app\/marketplace" \|\| pathname === "\/app\/demand-box"/, "Demand Box must keep Marketplace active in the authenticated bottom rail"],
  [/function shouldKeepBottomRailInTaskMode[\s\S]*?pathname === "\/app\/demand-box"/, "Demand Box must keep the authenticated bottom rail visible"],
  [/if \(pathname === "\/app\/demand-box"\)[\s\S]*?page: "Demand Box"[\s\S]*?data-gmfn-mobile-top-title="true"/, "the compact shell must keep the approved Demand Box title"],
].forEach(([pattern, message]) => requirePattern(appLayoutSource, appLayoutFile, pattern, message));

requirePattern(
  companionBridgeSource,
  companionBridgeFile,
  /COMPANION_BLOCKED_PATH_PREFIXES[\s\S]*?"\/app\/demand-box"/,
  "the focused Demand Box route must not be interrupted by a global companion card"
);

[
  [/Current state/, "the repeated Current state card must not return"],
  [/Create demand/, "the old technical create label must not return"],
  [/Ask a question/, "the first surface must not restore the superseded Ask a question label"],
  [/demand-box\.hero-dashboard|demand-box\.bottom-dashboard|demand-box\.bottom-return/, "duplicate route buttons must not return"],
  [/demand-box\.open-notifications/, "Notifications must not compete with posting"],
  [/data-gsn-demand-routing-readiness="true"/, "technical routing readiness copy must stay off the member surface"],
  [/demandBoxAutoMechanicHero|demand-box-auto-mechanic-hero|data-gsn-demand-request-hero=\{/, "request heroes must not use category-specific mechanic photography"],
  [/width: 104,[\s\S]*?name=\{fromAskCommunity \? "community" : "megaphone"\}/, "the oversized request icon tile must not return"],
  [/<GsnLegacyIcon name="megaphone" size=\{isCompact \? 58 : 66\} \/>/, "the decorative megaphone tile must not return to the create hero"],
  [/demandCreateFieldLabel\("(?:image|megaphone|community|navigation)",/, "decorative icons must not return to create-form field headings"],
  [/demandIconText\("vault", "More options", 24\)/, "the More options heading must remain text-only"],
  [/minHeight: 82,\s*alignItems: "flex-start"/, "the seven tall queue tiles must not return"],
  [/activeDetailTab === "replies"|\.private-replies/, "a second reply-opening disclosure must not return"],
  [/data-gsn-demand-protected-trade-position="after-conversation"|Protected Trade \(if agreed\)/, "a duplicate Protected Trade button must not return outside the staged conversation control"],
  [/Possible matches[^\n]*\b(recommended|trusted|approved|best|guaranteed)\b/i, "possible matches must not imply endorsement"],
  [/currently available supply/i, "a listing must not be described as confirmed current availability"],
  [/toggleDemandMatches|openMatchDemandId|View matches|Hide matches/, "reliable matches must not require another expansion step"],
  [/<button|<summary|<a\s/, "DemandBox must keep shared stable action primitives"],
].forEach(([pattern, message]) => forbidPattern(source, pageFile, pattern, message));

if (failures.length) {
  console.error("DemandBox front package audit failed:");
  failures.forEach((failure) => console.error("- " + failure));
  process.exit(1);
}

console.log("DemandBox simple front package audit passed.");
