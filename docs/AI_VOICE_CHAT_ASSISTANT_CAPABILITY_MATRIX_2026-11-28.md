# GSN Voice and Chat Assistant Capability Matrix

Updated: 29 November 2026

Implementation successor: `0d706d6f4030379783282a71d2ae057bd34b63b9`

## Capability matrix

| Capability | Existing capability reused | Connection completed | Evidence | Honest status |
|---|---|---|---|---|
| Global authenticated access | Existing `AppLayout` shell and stable actions | Compact `Ask GSN` launcher is available across authenticated pages and absent from pre-authentication entry | Shell contract audit and production build | Implemented locally; physical-phone layout acceptance outstanding |
| Deterministic GSN navigation | Existing route registry and `NextActionGuide` matcher | Ordinary requests such as `I want to send my TrustSlip` resolve to reviewed existing destinations and require `Take me there` | TrustSlip route/anchor audit and global-assistant audit | Implemented locally; no action is executed by the assistant |
| Cross-page assistant continuity | Existing browser session state | Recent assistant messages and the editable draft persist across authenticated route changes in the same session | Shell contract audit | Implemented locally; not durable cross-device memory |
| Global typed/voice input | Existing editable guide pattern, recorder and transcription adapter | A member can type or load a transcript into the same editable request without owning a Shop | Route tests, nullable-scope migration and production build | Implemented locally; real phone microphone acceptance outstanding |
| Typed Spotlight goal | Existing Spotlight workflow and draft setters | Optional guide places typed answers into the existing workflow | Frontend audit and build | Implemented locally |
| Spoken Spotlight goal | Existing voice recorder | Recorded file goes to bounded transcription route and returns into the same editable answer field | Mocked multipart HTTP and frontend audit | Implemented with fake provider; live voice unaccepted |
| Correct misunderstood speech | Existing editable text controls | Transcript is never applied automatically; member edits before `Use this answer` | Frontend audit | Implemented locally |
| Switch voice and typing | Same answer field and deterministic stage | Voice result can be edited or replaced by typing without resetting stage | Frontend audit and session-state contract | Implemented locally |
| Preserve task context | Existing Shop, product and Spotlight state | Session state stores matching Shop/community, stage, history, product, draft, message, media and flow | Frontend audit | Implemented locally |
| Follow-up questions | Existing product selector and workflow facts | Deterministic stages ask goal, product, item/price, message and media questions | Frontend audit | Implemented locally |
| Deterministic permissions | Existing active Shop, owner, clan membership and feature-policy checks | New routes revalidate all authorities before provider work | Explicit non-owner test returns `403` | Implemented locally |
| No automatic publication | Existing Spotlight review and publish controls | Assistant changes only draft inputs; preview and publish stay explicit | Spotlight controls/completion audits | Preserved |
| Reviewed post-media value coaching | Existing Free Spotlight composer and selected-media state | One compact deterministic suggestion appears after picture/video selection and before the description | Five-business audit and build | Implemented locally; no media understanding claimed |
| Optional Spotlight wording refinement | Existing backend provider, attempt and allowance path | Refines only reviewed short wording, requires explicit apply, supports restore and preserves separate product/price facts | Route, fidelity, duplicate and frontend audits | Fake provider only; live disabled |
| One evidence-bounded experiment | Existing Shop Analytics wisdom | Medium/high-confidence existing evidence may supply one practical experiment with an explicit non-causal boundary | Frontend audit | Implemented locally |
| Practical analytics guidance | Existing Shop Analytics summary and deterministic wisdom builder | Optional explanation receives the exact observation, uncertainty, explanations, next action and review point | Route test and integration audit | Implemented locally |
| Bounded writing assistance | Existing Shop Update composer | Real/fake adapter, fidelity gate, apply/restore and newer-edit protection retained | Existing writing suite and audit | Implemented locally |
| Shared pilot control | Existing attempt and allowance tables | Writing, guidance and speech use one atomic member/global/pilot reservation path | Cumulative allowance tests | Implemented locally |
| Genuine-vs-simulated disclosure | Existing result status | Fake results carry `simulated=true` and UI labels them as local tests | Route and frontend tests | Implemented locally |
| Live transcription | Backend adapter and disabled real-provider gate | Multipart OpenAI transcription boundary implemented | Mocked HTTP only | Disabled; separate activation and physical acceptance required |

## Complete existing-task demonstration

The bounded demonstration is `Set up Spotlight for my shop`.

1. Open the existing Shop Control Spotlight workflow for an authorised owner.
2. Type `Set up Spotlight for my shop` or record the same phrase.
3. A fake or later authorised transcription appears in the same editable answer box. It is labelled as simulated when fake.
4. Correct any misunderstood words before selecting `Use this answer`.
5. Answer the product follow-up using the existing Shop product list, or type the general offer details when no product is linked.
6. Choose a real picture or video through the existing media controls. The composer presents one reviewed problem/proof/message/improvement suggestion before the short-description field.
7. Continue without AI, use the reviewed wording, or request optional wording refinement. Nothing is applied automatically; the previous wording can be restored.
8. Switch between recording and typing at any guided stage, then close and reopen the optional guide for the same Shop/community. Product, draft, message, media and workflow stage remain in bounded session state.
9. Review through the existing Spotlight preview. Publication still requires the existing explicit publish action and is not part of the assistant request.

This demonstrates code and mocked-provider continuity. It does not claim a real microphone, real provider or physical-phone pass.

## Market Wisdom and analytics demonstration

The deterministic layer supplies an authorised observation, its source/confidence, possible explanations explicitly marked as unproven, one achievable next action and a review point. Optional model assistance may restate that same context more plainly. It cannot replace the reading, add external facts, alter analytics, change ranking or take the action.

Example contract:

- Observation: `5 people opened this product.`
- Uncertainty: `The cause is not proven.`
- Possible explanation: `The picture may be unclear.`
- Achievable action: `Replace one picture.`
- Review: `Check again after 24 hours.`

## Explicit exclusions

- No autonomous execution engine, new task engine or new analytics engine. The
  personal-assistant shell explains and navigates; it does not perform the
  destination action.
- No purchase, publication, payment, transaction-state or permission decision by a model.
- This local batch makes no live provider call, production-data write,
  external post or member charge. Provider availability follows the existing
  separately controlled deployment configuration.
- No claim that fake output is genuine AI output.
- No image/video understanding: the coaching adapter receives only the media type and seller-authorised text.
