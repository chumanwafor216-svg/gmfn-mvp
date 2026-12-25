/* global console, process */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (relative) => readFileSync(join(root, relative), "utf8");
const page = read("src/pages/GeneralChatPage.tsx");
const panel = read("src/components/DemandResponsePanel.tsx");
const layout = read("src/layout/AppLayout.tsx");
const composerStart = panel.indexOf('data-gsn-demand-reply-composer="true"');
const attachmentStart = panel.indexOf('data-gsn-demand-attachment-options="expanded"');
const tradeStepsStart = panel.indexOf('data-gsn-demand-trade-steps=');
const composer = composerStart >= 0 ? panel.slice(composerStart, attachmentStart >= 0 ? attachmentStart : undefined) : "";
const composerUsesKeyboardSafePosition =
  composer.includes('position: "sticky"') ||
  composer.includes('position: focusedPresentation ? "relative" : "sticky"');

const checks = [
  [page.includes('data-gsn-general-chat-focused="true"'), "General Chat has a dedicated focused-conversation shell"],
  [page.includes('presentationMode="focused"'), "General Chat consumes the shared panel in focused mode"],
  [page.includes('Back to My Chats'), "Focused chat has an explicit return to My Chats"],
  [page.includes('data-gsn-general-chat-controls="true"'), "Chat controls are behind the focused three-dot menu"],
  [page.includes('onPresenceChange={setPresenceStatus}'), "Presence is rendered in the focused header"],
  [panel.includes('presentationMode?: "commercial" | "focused"'), "Shared panel exposes a presentation-only mode"],
  [panel.includes('generalConversationTradeContextAvailable') && !panel.includes('!focusedPresentation && (listedTradeContextAvailable || unlistedTradeContextAvailable)'), "Accepted focused chats can enter the protected agreement flow"],
  [panel.includes('!focusedPresentation && isOwner && participantThreads.length > 0'), "Focused General Chat hides commercial thread selection"],
  [panel.includes('{!isOwner && !focusedPresentation ? ('), "Focused General Chat hides DemandBox preset responses"],
  [panel.includes('data-gsn-demand-presentation={presentationMode}'), "Shared panel exposes its presentation mode for route audits"],
  [panel.includes('<GsnFaintWatermarkField variant="panel" />'), "Shared conversation retains the GSN watermark"],
  [panel.includes('aria-label="Add attachment"') && panel.includes('<VoiceNoteRecorder'), "Shared composer keeps attachments and voice recording"],
  [composer.includes('display: "flex"') && composer.includes('flex: "1 1 0"') && composer.includes('data-gsn-demand-message-input="true"'), "Shared composer gives the message input the available mobile width"],
  [composerUsesKeyboardSafePosition && composer.includes('resize: "none"') && composer.includes('overflowY: "hidden"'), "Shared composer is keyboard-safe and auto-grows without a manual resize handle"],
  [composer.includes('aria-label="Add emoji"') && composer.indexOf('data-gsn-demand-message-input="true"') < composer.indexOf('aria-label="Add emoji"'), "Emoji control is inside the shared message input container"],
  [layout.includes('const isFocusedGeneralChat') && layout.includes('{!isFocusedGeneralChat ? <GsnPersonalAssistant'), "Global floating controls are hidden in focused chat"],
  [layout.includes('{!isFocusedGeneralChat ? <GeneralChatFloatingButton'), "General Chat launcher is hidden in focused chat"],
  [panel.includes('presentationMode = "commercial"'), "DemandBox remains commercial by default"],
  [panel.includes('data-gsn-demand-trade-steps'), "Protected Sales trade controls remain in the shared commercial panel"],
  [attachmentStart >= 0 && tradeStepsStart > attachmentStart, "Trade Records actions remain inside the expanded attachment menu"],
  [panel.includes('data-gsn-demand-attachment-menu="attachment-options"') && panel.includes('gridTemplateColumns: "repeat(3, minmax(0, 1fr))') && ['Photos', 'Camera', 'Media', 'Documents', 'Links', 'GSN ID card', 'Location', 'Bank details', 'Invoice &amp; Agreement', 'TrustSlip'].every((label) => panel.includes(label)), "Attachment tray exposes the reference media, identity, commerce, and TrustSlip options"],
  [panel.includes('shareLocationInConversation') && read('src/components/LocationConversationCard.tsx').includes('data-gsn-demand-location-card'), "Location shares as a rounded conversation card"],
  [panel.includes('data-gsn-demand-trustslip-preview="true"') && panel.includes('Share in conversation') && panel.includes('serializeTrustSlipConversationMessage'), "TrustSlip preview and conversation share reuse authorised infrastructure"],
  [panel.includes('parseIdentityCardConversationMessage') && panel.includes('<IdentityCardConversationCard') && panel.includes('serializeIdentityCardConversationMessage'), "ID card shares render as a conversation card instead of navigating away"],
  [panel.includes('parseTrustSlipConversationMessage') && panel.includes('<TrustSlipConversationCard'), "TrustSlip shares render as a conversation card instead of raw transcript text"],
  [panel.includes('openBankDetailsAction') && panel.includes('tradeAgreementAccepted'), "Bank details remain gated behind the accepted unified record"],
  [!panel.includes('onClick={openTradeRecordsAction}'), "Attachment tray does not duplicate the unified invoice as a separate Trade Records tile"],
  [read('src/components/GsnTradeRecordDocument.tsx').includes('Invoice & Transaction Agreement') && read('src/components/GsnTradeRecordDocument.tsx').includes('data-gsn-invoice-document="unified-agreement"'), "Protected trade document is presented as the unified invoice"],
  [!panel.includes('>Agreement</button>'), "Attachment tray does not expose a separate Agreement option"],
];

const failures = checks.filter(([passed]) => !passed).map(([, label]) => label);
if (failures.length) {
  console.error(`General Chat focused audit failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log(`General Chat focused audit passed (${checks.length} checks).`);
